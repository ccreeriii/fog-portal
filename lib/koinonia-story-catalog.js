'use strict';

/**
 * FOG Portal v228 — Koinonia Story Rescue Catalog (Full 7-Story / 35-Diorama Hard-Mode
 * Challenge Rollout: The Good Samaritan, The Lost Sheep, Loaves & Fishes, Road to Emmaus,
 * Parable of the Sower, Daniel's Steady Light & David & the Smooth Stones + Backward-Safe
 * Archived Metadata)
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Explore the wooden pier, moored boats, and woven nets to gather shoreline baskets and water jugs, find hidden Clue Stones, and unlock the Shore Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 240,
        parSeconds: 165,
        goldTargetScore: 860,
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
            Object.freeze({ id: 'gate1', label: 'Unlock Uphill Shore Letter Cipher', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'climb', label: 'Climb the hillside trail above Galilee', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'loaves1-r1', label: 'Galilee Net Float', x: 6.2, z: -24.0 }),
            Object.freeze({ id: 'loaves1-r2', label: 'Mariner Shell Token', x: -6.2, z: -58.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'John 6:1–5',
            title: 'A Great Crowd Across the Sea of Galilee',
            excerpt: 'Some time after this, Jesus crossed to the far shore of the Sea of Galilee, also known as the Sea of Tiberias. A huge crowd of people followed him because they had seen the healing signs he performed for the sick. Jesus went up onto a grassy mountainside and sat down there with his disciples as the Passover festival drew near. Looking up and seeing the great crowd coming toward him, he asked Philip where they could buy bread for all these people to eat.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'loaves1-cs1',
                x: -7.8,
                z: -28.0,
                label: 'Harbor Waystone',
                hint: 'John 6:1 opens beside the great freshwater lake in northern Israel where fishermen worked.'
            }),
            Object.freeze({
                id: 'loaves1-cs2',
                x: 8.0,
                z: -60.0,
                label: 'Pier Marker Stone',
                hint: 'Seven letters starting with G and ending with double E — the Sea of ____.'
            })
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
                gateType: 'letter_cipher',
                progressFrac: 0.72,
                gateStyle: 'timber_gate',
                prompt: 'Spell the sea Jesus crossed.',
                cluePrompt: 'Spell the seven-letter name of the sea Jesus crossed before climbing the hillside.',
                answerWord: 'GALILEE',
                decoyLetters: Object.freeze(['M', 'N', 'R', 'S', 'T']),
                verseRef: 'John 6:1',
                echoLine: 'Crowds followed Jesus eagerly up the sunlit Galilean hillside.',
                clueHint: 'Starts with GAL and ends with double E.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Search walled outdoor tents and carts to gather 5 barley loaves and 2 fish tokens while skipping decoy coins, and solve a 4-Choice Lock and 8-Word Lock.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 245,
        parSeconds: 175,
        goldTargetScore: 1080,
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
            Object.freeze({ id: 'gate1', label: 'Solve Camp Tent 4-Choice Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lunch', label: 'Gather 5 barley loaves & 2 fish tokens', targetType: 'supply' }),
            Object.freeze({ id: 'gate2', label: 'Unlock Andrew’s Hillside 8-Word Lock', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'bring', label: 'Carry the shared basket up the ridge', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'loaves2-r1', label: 'Barley Sheaf Pin', x: 6.4, z: -28.0 }),
            Object.freeze({ id: 'loaves2-r2', label: 'Camp Olive Jar', x: -6.5, z: -62.0 }),
            Object.freeze({ id: 'loaves2-r3', label: 'Woven Lunch Cloth', x: 6.0, z: -90.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'John 6:6–9',
            title: 'A Humble Boy’s Barley Loaves & Fish',
            excerpt: 'Jesus asked Philip only to test him, for he already had in mind what he was going to do. Philip answered that more than half a year’s wages would not buy enough bread for each person to have even a bite. Then Andrew, Simon Peter’s brother, spoke up and pointed to a young boy in the crowd. "Here is a boy with five small barley loaves and two small fish," Andrew said, "but how far will they go among so many?"'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'loaves2-cs1',
                x: -8.0,
                z: -30.0,
                label: 'Terrace Ledger Stone',
                hint: 'Simon Peter’s brother Andrew was the disciple who brought the boy’s lunch to Jesus.'
            }),
            Object.freeze({
                id: 'loaves2-cs2',
                x: 8.2,
                z: -66.0,
                label: 'Grain Sack Marker',
                hint: 'The boy’s five small loaves were baked from humble barley grain rather than costly wheat.'
            })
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
                gateType: 'hard_choice',
                progressFrac: 0.38,
                gateStyle: 'stone_arch',
                prompt: 'Which disciple pointed out the boy’s lunch?',
                choices: Object.freeze([
                    'Andrew, Simon Peter’s brother',
                    'Philip from Bethsaida',
                    'A village baker near the pier',
                    'A Roman tax official'
                ]),
                correctIndex: 0,
                verseRef: 'John 6:8–9',
                echoLine: 'Andrew noticed one young boy ready to share his humble meal.',
                clueHint: 'He is introduced in John 6:8 as Simon Peter’s brother.'
            }),
            Object.freeze({
                id: 'loaves-2-2',
                gateType: 'word_bank',
                progressFrac: 0.78,
                gateStyle: 'hinged_door',
                prompt: 'Complete John 6:9 from the word bank.',
                blankSentence: 'Here is a boy with five small _____ loaves and two small fish.',
                wordBank: Object.freeze(['barley', 'wheat', 'spiced', 'honey', 'salted', 'golden', 'roasted', 'baked']),
                answerWord: 'barley',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([2, 3, 5, 6]),
                verseRef: 'John 6:9',
                echoLine: 'Five barley loaves and two small fish became an abundant feast.',
                clueHint: 'An everyday humble grain baked into simple family loaves in Galilee.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Walk across tiered hillside seating rings, pull 2 aisle divider levers to welcome families onto the grass, and crack an 8-Word Lock and Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 255,
        parSeconds: 185,
        goldTargetScore: 1220,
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
            Object.freeze({ id: 'gate1', label: 'Unlock Amphitheater 8-Word Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lever2', label: 'Pull Upper Divider Lever for family circles', targetType: 'lever', leverIndex: 1 }),
            Object.freeze({ id: 'seat', label: 'Solve Summit Gate Cipher & seat circles', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'loaves3-r1', label: 'Hillside Olive Branch', x: 6.6, z: -42.0 }),
            Object.freeze({ id: 'loaves3-r2', label: 'Campfire Mat Medallion', x: -6.6, z: -72.0 }),
            Object.freeze({ id: 'loaves3-r3', label: 'Meadow Bell', x: 6.4, z: -104.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'John 6:10',
            title: 'Room for Five Thousand on the Green Grass',
            excerpt: 'Jesus smiled and instructed his disciples, "Have the people sit down." Because it was spring, there was plenty of green grass in that place, so families settled comfortably across the slope. All across the hillside amphitheater, the men sat down, about five thousand in number, along with women and children. Orderly hospitality turned a restless multitude into a peaceful shared table.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'loaves3-cs1',
                x: -8.2,
                z: -44.0,
                label: 'Meadow Terrace Stone',
                hint: 'John 6:10 specifically notes there was plenty of green grass in that hillside place.'
            }),
            Object.freeze({
                id: 'loaves3-cs2',
                x: 8.2,
                z: -96.0,
                label: 'Seating Ring Tablet',
                hint: 'Eight letters starting with TH — about five ____ men sat down together.'
            })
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
                gateType: 'word_bank',
                progressFrac: 0.44,
                gateStyle: 'timber_gate',
                prompt: 'Complete John 6:10 from the word bank.',
                blankSentence: 'Jesus had the people sit down, and there was plenty of _____ in that place.',
                wordBank: Object.freeze(['grass', 'shade', 'stone', 'sand', 'moss', 'timber', 'reeds', 'clover']),
                answerWord: 'grass',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([2, 3, 5, 6]),
                verseRef: 'John 6:10a',
                echoLine: 'Everyone rested together on the soft green hillside grass.',
                clueHint: 'A five-letter word for the green meadow covering the springtime hill.'
            }),
            Object.freeze({
                id: 'loaves-3-2',
                gateType: 'letter_cipher',
                progressFrac: 0.80,
                gateStyle: 'timber_gate',
                prompt: 'Spell the scale of the seated crowd.',
                cluePrompt: 'Spell the eight-letter number word completing "about five ____ men sat down."',
                answerWord: 'THOUSAND',
                decoyLetters: Object.freeze(['E', 'I', 'L', 'R']),
                verseRef: 'John 6:10b',
                echoLine: 'Thousands of hungry neighbors found room at the hillside table.',
                clueHint: 'Ten hundreds — starts with THOU.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Carry blessed loaves across 3 serving aisles past brisk watch beams and solve a Letter Cipher, 4-Choice Lock, and 8-Word Lock.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 260,
        parSeconds: 195,
        goldTargetScore: 1420,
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
            Object.freeze({ id: 'east', label: 'Crack East Terrace Letter Cipher & serve', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'south', label: 'Solve South Shade 4-Choice Lock & share', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'north', label: 'Unlock North Ridge 8-Word Lock & serve', targetType: 'station', stationIndex: 2 }),
            Object.freeze({ id: 'meadow', label: 'Walk into the golden sunset meadow', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'loaves4-r1', label: 'Blessing Cup Token', x: -7.4, z: -28.0 }),
            Object.freeze({ id: 'loaves4-r2', label: 'Steward Apron Pin', x: 7.4, z: -84.0 }),
            Object.freeze({ id: 'loaves4-r3', label: 'Golden Wheat Crest', x: -6.8, z: -112.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'John 6:11–12a',
            title: 'Giving Thanks & Sharing Without Waste',
            excerpt: 'Jesus then took the loaves, gave thanks to God, and distributed them to those who were seated as much as they wanted. He did the exact same thing with the two small fish until every family had eaten their fill. When they had all had enough to eat, he told his disciples to gather the leftover pieces carefully so that nothing would be wasted.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'loaves4-cs1',
                x: -8.6,
                z: -54.0,
                label: 'Blessing Table Plaque',
                hint: 'Before distributing a single loaf, Jesus gave thanks to God — six letters starting with TH.'
            }),
            Object.freeze({
                id: 'loaves4-cs2',
                x: 8.4,
                z: -102.0,
                label: 'Steward Care Stone',
                hint: 'After everyone had plenty, Jesus asked them to gather leftovers so nothing would be wasted.'
            })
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
                gateType: 'letter_cipher',
                progressFrac: 0.26,
                gateStyle: 'hinged_door',
                prompt: 'Spell what Jesus gave to God.',
                cluePrompt: 'Spell the six-letter word describing what Jesus gave to God before sharing the loaves.',
                answerWord: 'THANKS',
                decoyLetters: Object.freeze(['E', 'I', 'L', 'O', 'R']),
                verseRef: 'John 6:11a',
                echoLine: 'Gratitude turns even small gifts into abundant shared blessings.',
                clueHint: 'Begins with TH — expressing gratitude before a meal.'
            }),
            Object.freeze({
                id: 'loaves-4-2',
                gateType: 'hard_choice',
                progressFrac: 0.54,
                gateStyle: 'drawbridge',
                prompt: 'How much bread and fish did people receive?',
                choices: Object.freeze([
                    'As much as they wanted',
                    'Exactly one slice per family',
                    'Only a small handful of crumbs',
                    'Half a loaf for every ten people'
                ]),
                correctIndex: 0,
                verseRef: 'John 6:11b',
                echoLine: 'God’s generosity satisfies every hungry heart around the hillside.',
                clueHint: 'John 6:11 says no one went away hungry — everyone ate their fill.'
            }),
            Object.freeze({
                id: 'loaves-4-3',
                gateType: 'word_bank',
                progressFrac: 0.80,
                gateStyle: 'timber_gate',
                prompt: 'Complete John 6:12 from the word bank.',
                blankSentence: 'Gather the pieces that are left over. Let nothing be _____.',
                wordBank: Object.freeze(['wasted', 'hidden', 'sold', 'forgotten', 'dropped', 'stored', 'divided', 'scattered']),
                answerWord: 'wasted',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([1, 2, 5, 6]),
                verseRef: 'John 6:12',
                echoLine: 'Good stewardship honors every blessing and wastes nothing.',
                clueHint: 'A six-letter word meaning thrown away carelessly.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Cross the golden-hour meadow into the Storehouse pavilion, gather all 12 leftover baskets across 3 clusters, and solve the Finale Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 270,
        parSeconds: 205,
        goldTargetScore: 1580,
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
            Object.freeze({ id: 'finale', label: 'Solve Finale Storehouse Cipher & rejoice', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'loaves5-r1', label: 'Golden Barley Seal', x: -6.4, z: -24.0 }),
            Object.freeze({ id: 'loaves5-r2', label: 'Storehouse Lantern Key', x: 6.5, z: -52.0 }),
            Object.freeze({ id: 'loaves5-r3', label: 'Twelve-Basket Emblem', x: -6.2, z: -76.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'John 6:12b–14',
            title: 'Twelve Baskets of Overflowing Abundance',
            excerpt: 'So the disciples walked across the sunset meadow and gathered every remaining crust from the five barley loaves left by those who had eaten. To their amazement, they filled twelve whole baskets to the brim—far more than what they had started with! Seeing this miraculous sign of abundance, the people began to say that Jesus was surely the Prophet who was to come into the world.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'loaves5-cs1',
                x: -8.0,
                z: -50.0,
                label: 'Meadow Tally Stone',
                hint: 'One full basket of leftover barley bread was gathered for each of the twelve tribes.'
            }),
            Object.freeze({
                id: 'loaves5-cs2',
                x: 8.2,
                z: -110.0,
                label: 'Pavilion Harvest Tablet',
                hint: 'Six letters starting with TW — the exact count of overflowing baskets in John 6:13.'
            })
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
                gateType: 'letter_cipher',
                progressFrac: 0.90,
                gateStyle: 'hinged_door',
                prompt: 'Spell how many baskets were filled.',
                cluePrompt: 'Spell the exact number of baskets filled with leftover pieces of the five barley loaves.',
                answerWord: 'TWELVE',
                decoyLetters: Object.freeze(['A', 'N', 'O', 'R', 'S']),
                verseRef: 'John 6:12–13',
                echoLine: 'Twelve overflowing baskets showed nothing shared in love is wasted.',
                clueHint: 'A dozen — six letters starting with TW.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Explore the walled archway courtyard to gather 3 travel clues, discover hidden Clue Stones, and solve the Valley Road Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 240,
        parSeconds: 165,
        goldTargetScore: 860,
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
            Object.freeze({ id: 'gate1', label: 'Solve Valley Road Letter Cipher', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'depart', label: 'Step out onto the Emmaus valley road', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'emmaus1-r1', label: 'Gatekeeper Clay Lamp', x: 6.2, z: -24.0 }),
            Object.freeze({ id: 'emmaus1-r2', label: 'Wayfarer Bronze Pin', x: -6.2, z: -58.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 24:13–16',
            title: 'Seven Miles Toward Emmaus',
            excerpt: 'That same Easter afternoon, two of the followers were walking out from Jerusalem toward a quiet village called Emmaus, about seven miles away. As they walked, they talked deeply with each other about everything that had happened over the past three days. While they were conversing, the risen Jesus himself came up and walked along beside them, though their eyes were kept from recognizing him.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'emmaus1-cs1',
                x: -7.8,
                z: -28.0,
                label: 'Seven-Mile Waystone',
                hint: 'Luke 24:13 names a peaceful village roughly seven miles outside Jerusalem.'
            }),
            Object.freeze({
                id: 'emmaus1-cs2',
                x: 8.0,
                z: -60.0,
                label: 'Archway Signpost',
                hint: 'Six letters with double M in the middle, beginning with E and ending in US.'
            })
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
                gateType: 'letter_cipher',
                progressFrac: 0.72,
                gateStyle: 'stone_arch',
                prompt: 'Spell the seven-mile village name.',
                cluePrompt: 'Spell the six-letter village about seven miles from Jerusalem where the two friends walked.',
                answerWord: 'EMMAUS',
                decoyLetters: Object.freeze(['I', 'L', 'N', 'O', 'R']),
                verseRef: 'Luke 24:13',
                echoLine: 'Two friends walked seven miles from Jerusalem, sharing hopes and questions.',
                clueHint: 'Starts with EMM and ends with US.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Follow the winding stone-post road, collect question scrolls, skip decoy rumor tokens, and crack a 4-Choice Lock and 8-Word Lock.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 245,
        parSeconds: 175,
        goldTargetScore: 1080,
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
            Object.freeze({ id: 'gate1', label: 'Solve First Waystone 4-Choice Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'scrolls', label: 'Collect wandering question scrolls in olive alcoves', targetType: 'supply' }),
            Object.freeze({ id: 'gate2', label: 'Unlock Shaded Olive 8-Word Lock', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'continue', label: 'Walk beside your companion toward the terrace', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'emmaus2-r1', label: 'Carved Waystone Seal', x: 6.4, z: -28.0 }),
            Object.freeze({ id: 'emmaus2-r2', label: 'Olive Leaf Medallion', x: -6.5, z: -62.0 }),
            Object.freeze({ id: 'emmaus2-r3', label: 'Traveler Staff Ring', x: 6.0, z: -90.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 24:17–24',
            title: 'Honest Questions Along the Road',
            excerpt: 'The quiet companion asked them, "What are you discussing together as you walk along?" They stood still, their faces downcast, and one of them named Cleopas asked if he was the only visitor in Jerusalem who had not heard the news. They shared how Jesus of Nazareth had been a powerful prophet, how they had hoped he would redeem Israel, and how women from their group had found the tomb empty that very morning.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'emmaus2-cs1',
                x: -8.2,
                z: -30.0,
                label: 'Traveler’s Bench Stone',
                hint: 'Luke 24:18 gives the name of only one of the two travelers — Cleopas.'
            }),
            Object.freeze({
                id: 'emmaus2-cs2',
                x: 8.2,
                z: -66.0,
                label: 'Olive Shade Marker',
                hint: 'Jesus began by gently asking what they were discussing together on the trail.'
            })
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
                gateType: 'hard_choice',
                progressFrac: 0.38,
                gateStyle: 'timber_gate',
                prompt: 'Which traveler is named in Luke 24:18?',
                choices: Object.freeze(['Cleopas', 'Barnabas', 'Nicodemus', 'Zacchaeus']),
                correctIndex: 0,
                verseRef: 'Luke 24:18',
                echoLine: 'Even before recognition, the risen Jesus walked gently beside Cleopas.',
                clueHint: 'A seven-letter name starting with CL.'
            }),
            Object.freeze({
                id: 'emmaus-2-2',
                gateType: 'word_bank',
                progressFrac: 0.78,
                gateStyle: 'stone_arch',
                prompt: 'Complete Luke 24:17 from the word bank.',
                blankSentence: 'Jesus asked them, "What are you _____ together as you walk along?"',
                wordBank: Object.freeze(['discussing', 'carrying', 'counting', 'singing', 'writing', 'planning', 'hiding', 'searching']),
                answerWord: 'discussing',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([1, 2, 4, 6]),
                verseRef: 'Luke 24:17',
                echoLine: 'Christ welcomes our honest questions and listens patiently along the road.',
                clueHint: 'Talking thoughtfully back and forth about recent events.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Explore the 3 lectern shrines (Law, Psalms, Prophets), pull 2 shutter levers, and crack an 8-Word Lock and Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 255,
        parSeconds: 185,
        goldTargetScore: 1220,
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
            Object.freeze({ id: 'gate1', label: 'Unlock Psalms Lectern 8-Word Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lever2', label: 'Pull Upper Shutter Lever for Prophets', targetType: 'lever', leverIndex: 1 }),
            Object.freeze({ id: 'terrace', label: 'Solve Prophets’ Terrace Cipher onto dusk ridge', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'emmaus3-r1', label: 'Brass Lectern Finial', x: 6.6, z: -42.0 }),
            Object.freeze({ id: 'emmaus3-r2', label: 'Cedar Scroll Case', x: -6.6, z: -72.0 }),
            Object.freeze({ id: 'emmaus3-r3', label: 'Illuminated Inkwell', x: 6.4, z: -104.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 24:25–27',
            title: 'Opening the Law & the Prophets',
            excerpt: 'Jesus encouraged them to trust all that the prophets had spoken about the Messiah entering his glory through suffering. Beginning with Moses and all the Prophets, he patiently explained every passage of scripture concerning himself. Step by step along the garden terrace, ancient promises began to shine together, warming their discouraged hearts with fresh hope.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'emmaus3-cs1',
                x: -8.2,
                z: -44.0,
                label: 'Law Lectern Stone',
                hint: 'Jesus began his Bible walkthrough with Moses, author of the five books of the Law.'
            }),
            Object.freeze({
                id: 'emmaus3-cs2',
                x: 8.2,
                z: -96.0,
                label: 'Prophets Scroll Tablet',
                hint: 'Nine letters starting with SCR — the sacred writings Jesus opened along the road.'
            })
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
                gateType: 'word_bank',
                progressFrac: 0.44,
                gateStyle: 'hinged_door',
                prompt: 'Complete Luke 24:27 from the word bank.',
                blankSentence: 'Beginning with _____ and all the Prophets, Jesus explained the promises.',
                wordBank: Object.freeze(['Moses', 'David', 'Elijah', 'Samuel', 'Jonah', 'Daniel', 'Gideon', 'Joshua']),
                answerWord: 'Moses',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([3, 4, 6, 7]),
                verseRef: 'Luke 24:27',
                echoLine: 'Starting with Moses and all the Prophets, Jesus illuminated every promise.',
                clueHint: 'The leader associated with the Books of the Law.'
            }),
            Object.freeze({
                id: 'emmaus-3-2',
                gateType: 'letter_cipher',
                progressFrac: 0.80,
                gateStyle: 'stone_arch',
                prompt: 'Spell the sacred writings opened.',
                cluePrompt: 'Spell the nine-letter singular word for the sacred writings Jesus explained on the road.',
                answerWord: 'SCRIPTURE',
                decoyLetters: Object.freeze(['A', 'L', 'N', 'O']),
                verseRef: 'Luke 24:27, 32',
                echoLine: 'Listening to Scripture together rekindles quiet joy and fresh hope.',
                clueHint: 'Starts with SCRIP and ends with URE.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Navigate 3 dusk lantern lanes past sweeping watch beams and solve a 4-Choice Lock, 8-Word Lock, and Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 260,
        parSeconds: 195,
        goldTargetScore: 1420,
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
            Object.freeze({ id: 'lane1', label: 'Solve Inn Approach 4-Choice Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lane2', label: 'Unlock Ridge Detour 8-Word Lock', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'lane3', label: 'Crack Quiet Orchard Letter Cipher', targetType: 'gate', gateIndex: 2 }),
            Object.freeze({ id: 'stay', label: 'Invite the traveler into Emmaus village', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'emmaus4-r1', label: 'Crossroad Brass Lantern', x: -7.2, z: -28.0 }),
            Object.freeze({ id: 'emmaus4-r2', label: 'Orchard Olive Press Seal', x: 7.2, z: -84.0 }),
            Object.freeze({ id: 'emmaus4-r3', label: 'Village Hospitality Key', x: -6.8, z: -112.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 24:28–29',
            title: 'Stay With Us, for It Is Nearly Evening',
            excerpt: 'As they approached the village to which they were going, the quiet stranger acted as if he were going farther along the dusk road. Not wanting the conversation to end, the two disciples urged him strongly, "Stay with us, for it is nearly evening; the day is almost over." Moved by their warm hospitality, he went in to stay with them as lantern light filled the village.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'emmaus4-cs1',
                x: -8.6,
                z: -54.0,
                label: 'Crossroad Lantern Stone',
                hint: 'Their simple, heartfelt invitation began with one four-letter word: "Stay with us."'
            }),
            Object.freeze({
                id: 'emmaus4-cs2',
                x: 8.4,
                z: -102.0,
                label: 'Orchard Hospitality Plaque',
                hint: 'Eight letters starting with STR — the unrecognized guest welcomed in at dusk.'
            })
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
                gateType: 'hard_choice',
                progressFrac: 0.26,
                gateStyle: 'timber_gate',
                prompt: 'Why did the friends urge him to stay?',
                choices: Object.freeze([
                    'Because it was nearly evening and the day was almost over',
                    'Because a storm flooded the village bridge',
                    'Because the city gates locked at noon',
                    'Because they needed help carrying heavy packs'
                ]),
                correctIndex: 0,
                verseRef: 'Luke 24:29',
                echoLine: 'Warm hospitality invited the risen Lord right into their evening.',
                clueHint: 'Luke 24:29 mentions the fading daylight as evening drew near.'
            }),
            Object.freeze({
                id: 'emmaus-4-2',
                gateType: 'word_bank',
                progressFrac: 0.54,
                gateStyle: 'drawbridge',
                prompt: 'Complete Luke 24:29 from the word bank.',
                blankSentence: 'They urged him strongly, "_____ with us, for it is nearly evening."',
                wordBank: Object.freeze(['Stay', 'Walk', 'Wait', 'Ride', 'Speak', 'Teach', 'Hurry', 'Sing']),
                answerWord: 'Stay',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([3, 5, 6, 7]),
                verseRef: 'Luke 24:29',
                echoLine: 'Christ gladly enters wherever an open door and warm welcome await.',
                clueHint: 'Four-letter invitation to remain overnight as a welcomed guest.'
            }),
            Object.freeze({
                id: 'emmaus-4-3',
                gateType: 'letter_cipher',
                progressFrac: 0.80,
                gateStyle: 'hinged_door',
                prompt: 'Spell the unrecognized fellow traveler.',
                cluePrompt: 'Spell the eight-letter word for the unrecognized guest whom the friends warmly welcomed.',
                answerWord: 'STRANGER',
                decoyLetters: Object.freeze(['I', 'L', 'O', 'M']),
                verseRef: 'Luke 24:28–29',
                echoLine: 'Welcoming a stranger opens our hearts to recognize grace.',
                clueHint: 'Starts with STRANG — someone whose face you do not yet know.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Enter the timber-framed dining room, complete 4 hospitality table stations as golden light blooms, and crack the Finale Recognition Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 270,
        parSeconds: 205,
        goldTargetScore: 1580,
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
            Object.freeze({ id: 'finale', label: 'Solve Final Recognition Cipher & carry joy', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'emmaus5-r1', label: 'Hearth Ember Sconce', x: -6.4, z: -24.0 }),
            Object.freeze({ id: 'emmaus5-r2', label: 'Carved Oak Blessing Cup', x: 6.5, z: -52.0 }),
            Object.freeze({ id: 'emmaus5-r3', label: 'Emmaus Table Cloth Pin', x: -6.2, z: -76.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 24:30–35',
            title: 'Recognized in the Breaking of the Bread',
            excerpt: 'When Jesus sat at the table with them, he took bread, gave thanks, broke it, and began to hand it to them. At that very instant their eyes were opened and they recognized him, and he disappeared from their sight. They asked each other, "Were not our hearts burning within us while he talked with us on the road?" That very hour they hurried back to Jerusalem and told how they knew Jesus in the breaking of the bread.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'emmaus5-cs1',
                x: -8.0,
                z: -50.0,
                label: 'Hearthstone Carving',
                hint: 'Their eyes opened at the exact moment Jesus took the loaf, gave thanks, and broke it.'
            }),
            Object.freeze({
                id: 'emmaus5-cs2',
                x: 8.2,
                z: -110.0,
                label: 'Oak Table Medallion',
                hint: 'Eight letters starting with BR and ending in ING — known in the ____ of the bread.'
            })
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
                gateType: 'letter_cipher',
                progressFrac: 0.90,
                gateStyle: 'hinged_door',
                prompt: 'Spell how they recognized Jesus.',
                cluePrompt: 'Spell the eight-letter action with bread in which the disciples recognized the risen Jesus.',
                answerWord: 'BREAKING',
                decoyLetters: Object.freeze(['L', 'M', 'O', 'S', 'T']),
                verseRef: 'Luke 24:30–31, 35',
                echoLine: 'They knew him in breaking bread and hurried back with joyful news.',
                clueHint: 'Luke 24:35 — "how Jesus was recognized by them in the ____ of the bread."'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Gather seed satchel, trowel, and watering jug from the timber shed, discover hidden Clue Stones, and unlock the Starter Plot 8-Word Lock.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 240,
        parSeconds: 165,
        goldTargetScore: 860,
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
            Object.freeze({ id: 'gate1', label: 'Unlock Starter Plot 8-Word Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'field', label: 'Step out onto the sunlit farm lanes', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sower1-r1', label: 'Cedar Seed Scoop', x: 6.2, z: -24.0 }),
            Object.freeze({ id: 'sower1-r2', label: 'Lakeside Reed Twine', x: -6.2, z: -58.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Matthew 13:1–3',
            title: 'Teaching Parables Beside the Lake',
            excerpt: 'That same day Jesus went out of the house and sat beside the lake to rest and teach. Such large crowds gathered around him that he got into a boat and sat in it, while all the people stood along the shore listening closely. Then he told them many things in parables, beginning with a picture every villager knew well: a farmer went out to sow his seed.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sower1-cs1',
                x: -7.8,
                z: -28.0,
                label: 'Shed Doorpost Stone',
                hint: 'To help the whole shoreline crowd hear clearly over the water, Jesus sat offshore.'
            }),
            Object.freeze({
                id: 'sower1-cs2',
                x: 8.0,
                z: -60.0,
                label: 'Shoreline Fence Marker',
                hint: 'A four-letter floating vessel from Matthew 13:2 that served as Jesus’ teaching seat.'
            })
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
                gateType: 'word_bank',
                progressFrac: 0.72,
                gateStyle: 'timber_gate',
                prompt: 'Complete Matthew 13:2 from the word bank.',
                blankSentence: 'Because the crowd was so large, Jesus got into a _____ and sat down to teach.',
                wordBank: Object.freeze(['boat', 'cart', 'tower', 'tent', 'wagon', 'courtyard', 'hall', 'barn']),
                answerWord: 'boat',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([2, 3, 5, 7]),
                verseRef: 'Matt 13:1–3',
                echoLine: 'Jesus taught from a boat so every shoreline listener could hear.',
                clueHint: 'Floating wooden craft used by fishermen on the lake.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Cross compact farm lanes, skip decoy chaff, protect seed markers past brisk gusts, and solve a 4-Choice Lock and Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 245,
        parSeconds: 175,
        goldTargetScore: 1080,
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
            Object.freeze({ id: 'gate1', label: 'Solve Farm Lane 4-Choice Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'markers', label: 'Protect seed markers & skip decoy chaff', targetType: 'supply' }),
            Object.freeze({ id: 'gate2', label: 'Crack Bare Plot Letter Cipher', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'ridge', label: 'Reach the stepped limestone quarry terrace', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sower2-r1', label: 'Clay Seed Bell', x: 6.4, z: -28.0 }),
            Object.freeze({ id: 'sower2-r2', label: 'Farm Boundary Stone', x: -6.5, z: -62.0 }),
            Object.freeze({ id: 'sower2-r3', label: 'Linen Seed Ribbon', x: 6.0, z: -90.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Matthew 13:4, 19',
            title: 'Seed Scattered Along the Hard Pathway',
            excerpt: 'As the farmer scattered his seed widely across the field, some fell along the hard-packed pathway where feet walked every day. Because the ground could not receive it, birds swooped down quickly and devoured it. Jesus later explained that this pictures hearing the message of the kingdom without pausing to understand it, letting distractions snatch away what was sown in the heart.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sower2-cs1',
                x: -8.2,
                z: -30.0,
                label: 'Furrow Edge Stone',
                hint: 'In Matthew 13:4, passing birds quickly devoured the exposed seeds lying on the hard ground.'
            }),
            Object.freeze({
                id: 'sower2-cs2',
                x: 8.2,
                z: -66.0,
                label: 'Footpath Milepost',
                hint: 'Seven letters combining PATH + WAY — the packed walking trail beside the field.'
            })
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
                gateType: 'hard_choice',
                progressFrac: 0.38,
                gateStyle: 'timber_gate',
                prompt: 'What happened to seed on the hard path?',
                choices: Object.freeze([
                    'Birds swooped down and devoured it',
                    'Rain washed it into a deep pond',
                    'Travelers gathered it into baskets',
                    'Spring frost froze it overnight'
                ]),
                correctIndex: 0,
                verseRef: 'Matt 13:4',
                echoLine: 'A rushed path leaves little room for God’s word to root.',
                clueHint: 'Winged visitors came down quickly before the seeds could sink in.'
            }),
            Object.freeze({
                id: 'sower-2-2',
                gateType: 'letter_cipher',
                progressFrac: 0.78,
                gateStyle: 'stone_arch',
                prompt: 'Spell the packed ground by the field.',
                cluePrompt: 'Spell the seven-letter word for the hard-packed walking trail where the first seeds fell.',
                answerWord: 'PATHWAY',
                decoyLetters: Object.freeze(['E', 'I', 'L', 'R', 'S']),
                verseRef: 'Matt 13:4, 19',
                echoLine: 'Pausing to understand Scripture helps the seed take lasting root.',
                clueHint: 'Compound word combining PATH + WAY.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Climb stepped limestone plots, pull 2 shade-canopy & water-sluice levers so sprouts rise, and crack an 8-Word Lock and Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 255,
        parSeconds: 185,
        goldTargetScore: 1220,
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
            Object.freeze({ id: 'gate1', label: 'Unlock Limestone Terrace 8-Word Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lever2', label: 'Pull Water-Sluice Lever to nourish deep roots', targetType: 'lever', leverIndex: 1 }),
            Object.freeze({ id: 'terrace', label: 'Solve Quarry Crest Cipher toward the orchard', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sower3-r1', label: 'Limestone Cistern Cup', x: 6.6, z: -42.0 }),
            Object.freeze({ id: 'sower3-r2', label: 'Sun-Shade Cloth Pin', x: -6.6, z: -72.0 }),
            Object.freeze({ id: 'sower3-r3', label: 'Deep Root Token', x: 6.4, z: -104.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Matthew 13:5–6, 20–21',
            title: 'Shallow Sprouts on Rocky Places',
            excerpt: 'Other seed fell on rocky places where there was not much soil beneath the surface. The shoots sprang up quickly because the earth was shallow, yet when the hot sun came up, the young plants were scorched and withered because they had no root. In the same way, joyful excitement needs quiet daily habits so faith grows deep enough to endure hard days.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sower3-cs1',
                x: -8.2,
                z: -44.0,
                label: 'Cistern Terrace Stone',
                hint: 'Matthew 13:6 explains the scorched plants withered because they had no deep root.'
            }),
            Object.freeze({
                id: 'sower3-cs2',
                x: 8.2,
                z: -96.0,
                label: 'Quarry Ledge Tablet',
                hint: 'Five letters ending in Y — describing shallow stone-filled ground in Matthew 13:5.'
            })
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
                gateType: 'word_bank',
                progressFrac: 0.44,
                gateStyle: 'stone_arch',
                prompt: 'Complete Matthew 13:6 from the word bank.',
                blankSentence: 'The plants were scorched by the sun and withered because they had no _____.',
                wordBank: Object.freeze(['root', 'shade', 'fence', 'dew', 'leaves', 'wind', 'rain', 'shelter']),
                answerWord: 'root',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([2, 5, 6, 7]),
                verseRef: 'Matt 13:5–6',
                echoLine: 'Daily habits of prayer and community help our roots grow deep.',
                clueHint: 'The underground anchor that draws water up into a plant.'
            }),
            Object.freeze({
                id: 'sower-3-2',
                gateType: 'letter_cipher',
                progressFrac: 0.80,
                gateStyle: 'timber_gate',
                prompt: 'Spell the shallow stony ground.',
                cluePrompt: 'Spell the five-letter adjective describing the shallow stone-filled places in Matthew 13:5.',
                answerWord: 'ROCKY',
                decoyLetters: Object.freeze(['A', 'E', 'L', 'N', 'T']),
                verseRef: 'Matt 13:5, 20–21',
                echoLine: 'Deeply rooted hearts stay peaceful even under midday heat.',
                clueHint: 'ROCK + Y — shallow ground filled with limestone.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Explore 3 tangled hedge wings, skip decoy worry-coins, and solve a 4-Choice Lock, 8-Word Lock, and Letter Cipher to prune paths open.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 260,
        parSeconds: 195,
        goldTargetScore: 1420,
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
            Object.freeze({ id: 'wing1', label: 'Solve East Hedge 4-Choice Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'wing2', label: 'Skip worry-coins & unlock West 8-Word Lock', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'wing3', label: 'Crack North Orchard Letter Cipher', targetType: 'gate', gateIndex: 2 }),
            Object.freeze({ id: 'harvest', label: 'Step into the sunlit Good Soil wheat field', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sower4-r1', label: 'Brass Orchard Shears', x: -7.2, z: -28.0 }),
            Object.freeze({ id: 'sower4-r2', label: 'Sunlit Vine Seal', x: 7.2, z: -84.0 }),
            Object.freeze({ id: 'sower4-r3', label: 'Calm Garden Emblem', x: -6.8, z: -112.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Matthew 13:7, 22',
            title: 'Clearing Space Among the Thorns',
            excerpt: 'Other seed fell among tangled thorns, which grew up fast and choked the young plants before they could mature. Explaining this picture to his friends, Jesus said the seed among thorns is like someone who hears the word, yet the worries of this life and the deceitfulness of wealth crowd in and make it unfruitful. Pruning away anxious clutter keeps room for peace and steady growth.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sower4-cs1',
                x: -8.6,
                z: -54.0,
                label: 'Orchard Trellis Stone',
                hint: 'Matthew 13:7 uses a six-letter verb showing how thick brambles choked the sprouts.'
            }),
            Object.freeze({
                id: 'sower4-cs2',
                x: 8.4,
                z: -102.0,
                label: 'Pruned Gate Plaque',
                hint: 'Six letters starting with TH — prickly weeds symbolizing worries and chasing wealth.'
            })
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
                gateType: 'hard_choice',
                progressFrac: 0.26,
                gateStyle: 'timber_gate',
                prompt: 'In Matthew 13:22, what do the thorns picture?',
                choices: Object.freeze([
                    'The worries of this life and the deceitfulness of wealth',
                    'Long journeys across unfamiliar hills',
                    'Rainy weather during autumn planting',
                    'Forgetting to carry garden tools'
                ]),
                correctIndex: 0,
                verseRef: 'Matt 13:22',
                echoLine: 'Crowded worries and chasing wealth can quietly choke out joy.',
                clueHint: 'Jesus named two everyday distractions: anxious worries and chasing riches.'
            }),
            Object.freeze({
                id: 'sower-4-2',
                gateType: 'word_bank',
                progressFrac: 0.54,
                gateStyle: 'drawbridge',
                prompt: 'Complete Matthew 13:7 from the word bank.',
                blankSentence: 'Other seed fell among thorns, which grew up and _____ the plants.',
                wordBank: Object.freeze(['choked', 'shaded', 'guarded', 'lifted', 'watered', 'warmed', 'helped', 'guided']),
                answerWord: 'choked',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([2, 3, 5, 7]),
                verseRef: 'Matt 13:7',
                echoLine: 'Choosing peace and gratitude keeps room for healthy growth.',
                clueHint: 'Six letters meaning crowded out air and sunlight.'
            }),
            Object.freeze({
                id: 'sower-4-3',
                gateType: 'letter_cipher',
                progressFrac: 0.80,
                gateStyle: 'hinged_door',
                prompt: 'Spell what crowded out the plants.',
                cluePrompt: 'Spell the six-letter plural word for the prickly weeds that crowded out the growing grain.',
                answerWord: 'THORNS',
                decoyLetters: Object.freeze(['A', 'E', 'I', 'L', 'M']),
                verseRef: 'Matt 13:7, 22',
                echoLine: 'An open, attentive heart welcomes grace to grow abundantly.',
                clueHint: 'Starts with TH and ends with NS.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Walk through golden wheat into the Harvest Barn, tend 4 sequential growth stations, and solve the Finale Harvest Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 270,
        parSeconds: 205,
        goldTargetScore: 1580,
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
            Object.freeze({ id: 'finale', label: 'Solve Harvest Barn Cipher & celebrate', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sower5-r1', label: 'Golden Wheat Sheaf', x: -6.4, z: -24.0 }),
            Object.freeze({ id: 'sower5-r2', label: 'Barn Rafter Lantern', x: 6.5, z: -52.0 }),
            Object.freeze({ id: 'sower5-r3', label: 'Hundredfold Harvest Seal', x: -6.2, z: -76.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Matthew 13:8, 23',
            title: 'Good Soil & a Hundredfold Harvest',
            excerpt: 'Still other seed fell on rich, good soil, where it grew tall and produced a joyful harvest—thirty, sixty, or even a hundred times what was sown. Jesus explained that the good soil represents the person who hears the word, understands it, and lets it guide their daily life. With steady patience and open hands, one small seed multiplies into abundant blessing for the whole community.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sower5-cs1',
                x: -8.0,
                z: -50.0,
                label: 'Wheat Field Milestone',
                hint: 'Matthew 13:8 lists three harvest multiples: thirty, sixty, and the largest — one hundred.'
            }),
            Object.freeze({
                id: 'sower5-cs2',
                x: 8.2,
                z: -110.0,
                label: 'Barn Beam Inscription',
                hint: 'Seven letters starting with HUN — ten times ten.'
            })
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
                gateType: 'letter_cipher',
                progressFrac: 0.90,
                gateStyle: 'hinged_door',
                prompt: 'Spell the greatest harvest multiple.',
                cluePrompt: 'Spell the highest harvest number promised for good soil in Matthew 13:8 (thirty, sixty, or a ____).',
                answerWord: 'HUNDRED',
                decoyLetters: Object.freeze(['A', 'I', 'L', 'O', 'S']),
                verseRef: 'Matt 13:8, 23',
                echoLine: 'Open, generous hearts bear a joyful harvest that feeds many.',
                clueHint: 'Seven letters starting with HUN and ending in RED.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Explore the marble-columned administrative hall to gather 3 fair-stewardship seals, find hidden Clue Stones, and unlock the Royal Courtroom Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 240,
        parSeconds: 165,
        goldTargetScore: 860,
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
            Object.freeze({ id: 'gate1', label: 'Unlock Royal Courtroom Letter Cipher', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'ascend', label: 'Step toward the upper prayer stairs', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'daniel1-r1', label: 'Golden Wax Stamp', x: 6.4, z: -28.0 }),
            Object.freeze({ id: 'daniel1-r2', label: 'Scribe Inkwell Charm', x: -6.4, z: -56.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Daniel 6:1–5',
            title: 'A Trustworthy Servant in Babylon',
            excerpt: 'In the royal courts of Babylon under King Darius, one hundred twenty governors helped oversee the kingdom, with three chief administrators above them. Daniel so distinguished himself by his extraordinary spirit and honest work that the king planned to set him over the entire realm. Jealous rivals searched his records for corruption or negligence, yet they could find no fault because Daniel was completely trustworthy.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'daniel1-cs1',
                x: -7.8,
                z: -30.0,
                label: 'Marble Ledger Stone',
                hint: 'Daniel served faithfully as a high administrator in the ancient empire centered at Babylon.'
            }),
            Object.freeze({
                id: 'daniel1-cs2',
                x: 8.0,
                z: -62.0,
                label: 'Archive Seal Plaque',
                hint: 'Seven letters starting with BAB — the famous Mesopotamian capital where Daniel lived.'
            })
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
                gateType: 'letter_cipher',
                progressFrac: 0.72,
                gateStyle: 'stone_arch',
                prompt: 'Spell the great empire capital.',
                cluePrompt: 'Spell the seven-letter capital city where Daniel served faithfully in the royal court.',
                answerWord: 'BABYLON',
                decoyLetters: Object.freeze(['E', 'I', 'M', 'R', 'S']),
                verseRef: 'Dan 6:1–4',
                echoLine: 'Quiet honesty and faithful work shine clearly even under scrutiny.',
                clueHint: 'Starts with BAB and ends with LON.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Walk the upstairs chamber, skip decoy edict banners, pull 2 light-shutter levers, and crack an 8-Word Lock and Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 245,
        parSeconds: 175,
        goldTargetScore: 1080,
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
            Object.freeze({ id: 'gate1', label: 'Unlock Prayer Rug 8-Word Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lever2', label: 'Pull East Light-Shutter Lever', targetType: 'lever', leverIndex: 1 }),
            Object.freeze({ id: 'gate2', label: 'Crack Skyline Arch Letter Cipher', targetType: 'gate', gateIndex: 1 })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'daniel2-r1', label: 'Woven Prayer Tassel', x: 6.2, z: -26.0 }),
            Object.freeze({ id: 'daniel2-r2', label: 'Brass Shutter Pin', x: -6.4, z: -60.0 }),
            Object.freeze({ id: 'daniel2-r3', label: 'Skyline Oil Wick', x: 6.0, z: -92.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Daniel 6:6–10',
            title: 'Giving Thanks by the Open Window',
            excerpt: 'When Daniel learned that the jealous officials had convinced King Darius to sign a thirty-day law forbidding prayer to anyone but the king, he went home to his upstairs room. Its open window looked out toward Jerusalem. Three times every day he got down on his knees and prayed, giving thanks to his God, just as he had always done before.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'daniel2-cs1',
                x: -8.2,
                z: -30.0,
                label: 'Prayer Rug Stone',
                hint: 'Even under pressure, Daniel knelt three times daily giving thanks to God.'
            }),
            Object.freeze({
                id: 'daniel2-cs2',
                x: 8.2,
                z: -66.0,
                label: 'Skyline Shutter Marker',
                hint: 'Six letters starting with WIN — the open frame facing toward Jerusalem.'
            })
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
                gateType: 'word_bank',
                progressFrac: 0.44,
                gateStyle: 'hinged_door',
                prompt: 'Complete Daniel 6:10 from the word bank.',
                blankSentence: 'Three times a day Daniel got down on his knees and prayed, giving _____ to his God.',
                wordBank: Object.freeze(['thanks', 'silver', 'orders', 'scrolls', 'speeches', 'banners', 'gifts', 'reports']),
                answerWord: 'thanks',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([1, 2, 5, 7]),
                verseRef: 'Dan 6:10',
                echoLine: 'Daniel kept praying and thanking God three times every day.',
                clueHint: 'Six-letter word expressing gratitude to God.'
            }),
            Object.freeze({
                id: 'daniel-2-2',
                gateType: 'letter_cipher',
                progressFrac: 0.80,
                gateStyle: 'stone_arch',
                prompt: 'Spell what opened toward Jerusalem.',
                cluePrompt: 'Spell the six-letter opening in Daniel’s upstairs room that faced toward Jerusalem.',
                answerWord: 'WINDOW',
                decoyLetters: Object.freeze(['A', 'E', 'L', 'R', 'S']),
                verseRef: 'Dan 6:10',
                echoLine: 'Daily gratitude anchors the heart in calm courage when pressure rises.',
                clueHint: 'Starts with WIN and lets in sunlight and breeze.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Cross the colonnaded courtyard using Prayer Pulse calm rings past shadow patrols, and crack a 4-Choice Lock and Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 255,
        parSeconds: 185,
        goldTargetScore: 1220,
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
            Object.freeze({ id: 'gate1', label: 'Solve Central Fountain 4-Choice Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'scroll2', label: 'Gather courtyard lamps past watch-lantern beams', targetType: 'supply', supplyIndex: 1 }),
            Object.freeze({ id: 'gate2', label: 'Crack Courtyard Arch Letter Cipher', targetType: 'gate', gateIndex: 1 })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'daniel3-r1', label: 'Fountain Mosaic Tile', x: 6.8, z: -26.0 }),
            Object.freeze({ id: 'daniel3-r2', label: 'Golden Pillar Ring', x: -6.8, z: -56.0 }),
            Object.freeze({ id: 'daniel3-r3', label: 'Courtyard Amber Seal', x: 6.8, z: -108.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Daniel 6:11–15',
            title: 'The Unchanging Royal Decree',
            excerpt: 'The scheming officials hurried to King Darius and reported that Daniel still prayed to his God three times every day. Hearing this, the king was greatly distressed and made up his mind to rescue Daniel, striving until sunset to find a way out. Yet the officials reminded him that according to the law of the Medes and Persians, no royal decree or edict signed by the king could ever be changed.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'daniel3-cs1',
                x: -8.2,
                z: -44.0,
                label: 'Colonnade Pillar Stone',
                hint: 'King Darius treasured Daniel and worked all day until sunset trying to rescue him.'
            }),
            Object.freeze({
                id: 'daniel3-cs2',
                x: 8.2,
                z: -94.0,
                label: 'Fountain Seal Tablet',
                hint: 'Six letters ending in double E — the official royal order the king could not repeal.'
            })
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
                gateType: 'hard_choice',
                progressFrac: 0.42,
                gateStyle: 'stone_arch',
                prompt: 'How did King Darius react to the trap?',
                choices: Object.freeze([
                    'He was greatly distressed and worked until sunset to rescue him',
                    'He celebrated the edict with a courtyard banquet',
                    'He ignored the report and departed on a journey',
                    'He ordered Daniel to leave the kingdom quietly'
                ]),
                correctIndex: 0,
                verseRef: 'Dan 6:14',
                echoLine: 'King Darius worked until sunset trying to rescue his faithful friend.',
                clueHint: 'Daniel 6:14 shows the king deeply cared for Daniel and tried all day to save him.'
            }),
            Object.freeze({
                id: 'daniel-3-2',
                gateType: 'letter_cipher',
                progressFrac: 0.82,
                gateStyle: 'hinged_door',
                prompt: 'Spell the unchangeable royal order.',
                cluePrompt: 'Spell the six-letter official order signed by King Darius that could not be changed.',
                answerWord: 'DECREE',
                decoyLetters: Object.freeze(['A', 'I', 'L', 'M', 'S']),
                verseRef: 'Dan 6:15',
                echoLine: 'Even under a harsh decree, Daniel held fast to steady faithfulness.',
                clueHint: 'Starts with DEC and ends with double E.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Walk the circular stone pit, use Prayer Pulse to calm shadow-lions inside peace rings, light 3 beacons, and solve 3 Hard-Mode Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 260,
        parSeconds: 195,
        goldTargetScore: 1420,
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
            Object.freeze({ id: 'gate1', label: 'Solve First Den Terrace 4-Choice Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'beacons', label: 'Light all 3 stone alcove beacons with Prayer Pulse', targetType: 'station' }),
            Object.freeze({ id: 'gate2', label: 'Unlock Stone Arch 8-Word Lock', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'gate3', label: 'Crack Night Watch Letter Cipher', targetType: 'gate', gateIndex: 2 })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'daniel4-r1', label: 'Peace Ring Medallion', x: 6.8, z: -30.0 }),
            Object.freeze({ id: 'daniel4-r2', label: 'Torch Sconce Ember', x: -6.8, z: -72.0 }),
            Object.freeze({ id: 'daniel4-r3', label: 'Night Watch Lantern', x: 6.6, z: -108.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Daniel 6:16–20',
            title: 'Peace Inside the Stone-Sealed Den',
            excerpt: 'Before Daniel entered the den, King Darius blessed him, saying, "May your God, whom you serve continually, rescue you!" A heavy stone was placed over the mouth of the den, and the king sealed it with his own signet ring. That night the king returned to his palace without eating, with no entertainment, and unable to sleep, while Daniel rested peacefully in quiet prayer beneath God’s watchful care.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'daniel4-cs1',
                x: -8.6,
                z: -54.0,
                label: 'Signet Seal Stone',
                hint: 'Daniel 6:17 notes the king pressed his royal signet ring into the wax sealing the stone.'
            }),
            Object.freeze({
                id: 'daniel4-cs2',
                x: 8.4,
                z: -100.0,
                label: 'Night Watch Tablet',
                hint: 'Six letters starting with PR — Daniel’s daily conversation with God that steadied his heart.'
            })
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
                gateType: 'hard_choice',
                progressFrac: 0.24,
                gateStyle: 'stone_arch',
                prompt: 'How did King Darius spend that night?',
                choices: Object.freeze([
                    'Without eating, with no entertainment, and unable to sleep',
                    'Writing new decrees in the marble courtroom',
                    'Feasting with musicians in the royal garden',
                    'Standing watch beside the outer city wall'
                ]),
                correctIndex: 0,
                verseRef: 'Dan 6:18',
                echoLine: 'The king fasted awake all night and hurried to the den at dawn.',
                clueHint: 'Daniel 6:18 says he refused food and music and could not sleep.'
            }),
            Object.freeze({
                id: 'daniel-4-2',
                gateType: 'word_bank',
                progressFrac: 0.56,
                gateStyle: 'stone_arch',
                prompt: 'Complete Daniel 6:17 from the word bank.',
                blankSentence: 'A stone was placed over the den, and the king sealed it with his signet _____.',
                wordBank: Object.freeze(['ring', 'crown', 'staff', 'lantern', 'cloak', 'sword', 'scroll', 'key']),
                answerWord: 'ring',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([1, 3, 4, 5]),
                verseRef: 'Dan 6:17',
                echoLine: 'No human seal could shut out God’s peaceful presence overnight.',
                clueHint: 'A four-letter royal band worn on a finger to stamp official seals.'
            }),
            Object.freeze({
                id: 'daniel-4-3',
                gateType: 'letter_cipher',
                progressFrac: 0.86,
                gateStyle: 'hinged_door',
                prompt: 'Spell Daniel’s steady daily habit.',
                cluePrompt: 'Spell the six-letter daily habit of talking with God that anchored Daniel’s heart in peace.',
                answerWord: 'PRAYER',
                decoyLetters: Object.freeze(['I', 'L', 'N', 'O', 'S']),
                verseRef: 'Dan 6:10, 20',
                echoLine: 'Trusting God in steady prayer replaces fear with deep, quiet peace.',
                clueHint: 'Starts with PRAY and ends with ER.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Raise 3 sunrise braziers, sustain Prayer Pulse through shadow waves, solve an 8-Word Lock, and crack the Rolling Seal Stone Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 270,
        parSeconds: 205,
        goldTargetScore: 1580,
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
            Object.freeze({ id: 'gate1', label: 'Unlock First Ascent 8-Word Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'braziers', label: 'Raise all 3 sunrise light braziers', targetType: 'station' }),
            Object.freeze({ id: 'gate2', label: 'Solve Rolling Seal Stone Letter Cipher', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'veranda', label: 'Step out onto the golden dawn veranda', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'daniel5-r1', label: 'Dawn Watch Signet', x: 6.4, z: -28.0 }),
            Object.freeze({ id: 'daniel5-r2', label: 'Golden Sunrise Coin', x: -6.4, z: -58.0 }),
            Object.freeze({ id: 'daniel5-r3', label: 'Veranda Peace Crest', x: 6.2, z: -86.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Daniel 6:21–24, 26–27',
            title: 'Lifted Unharmed at First Light',
            excerpt: 'At the first light of dawn, King Darius hurried to the den and called out anxiously. Daniel answered calmly that God had sent his angel to shut the lions’ mouths so they had not hurt him. Overjoyed, the king ordered Daniel lifted out, and no wound was found on him because he had trusted in his God. Darius then wrote to all nations praising the living God who is forever faithful and rescues those who trust him.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'daniel5-cs1',
                x: -8.0,
                z: -50.0,
                label: 'Dawn Stair Stone',
                hint: 'Daniel 6:23 says no wound was found on Daniel because he had trusted in his God.'
            }),
            Object.freeze({
                id: 'daniel5-cs2',
                x: 8.2,
                z: -106.0,
                label: 'Seal Stone Inscription',
                hint: 'Eight letters starting with FAITH — steadfast, loyal, and true through every trial.'
            })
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
                gateType: 'word_bank',
                progressFrac: 0.44,
                gateStyle: 'stone_arch',
                prompt: 'Complete Daniel 6:23 from the word bank.',
                blankSentence: 'No wound was found on Daniel, because he had _____ in his God.',
                wordBank: Object.freeze(['trusted', 'hidden', 'argued', 'waited', 'marched', 'studied', 'fasted', 'knelt']),
                answerWord: 'trusted',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([1, 2, 4, 5]),
                verseRef: 'Dan 6:23',
                echoLine: 'Not one scratch touched Daniel because he trusted his God.',
                clueHint: 'Past tense of trust — placing full confidence in God.'
            }),
            Object.freeze({
                id: 'daniel-5-2',
                gateType: 'letter_cipher',
                progressFrac: 0.88,
                gateStyle: 'rolling_stone',
                prompt: 'Spell God’s enduring character.',
                cluePrompt: 'Spell the eight-letter word describing both Daniel’s devotion and God’s steadfast rescue.',
                answerWord: 'FAITHFUL',
                decoyLetters: Object.freeze(['E', 'M', 'N', 'O', 'R']),
                verseRef: 'Dan 6:26–27',
                echoLine: 'The stone rolled back and all heard of God’s faithful rescue.',
                clueHint: 'FAITH + FUL — loyal and unwavering.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0F172A', mid: '#312E81', bottom: '#D97706', fogColor: '#1E2442' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#F59E0B', bottom: '#FEF9C3', fogColor: '#8B6834' })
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Explore the pasture fence and provision cart to gather bread, roasted grain, and cheese, find Clue Stones, and solve the 8-Word Pasture Lock.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 240,
        parSeconds: 165,
        goldTargetScore: 860,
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
            Object.freeze({ id: 'gate1', label: 'Unlock Pasture Fence 8-Word Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'depart', label: 'Set out toward the ridge camp with provisions', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'david1-r1', label: 'Carved Shepherd Harp', x: 6.2, z: -28.0 }),
            Object.freeze({ id: 'david1-r2', label: 'Wool Fleece Ribbon', x: -6.2, z: -56.0 })
        ]),
        storyScroll: Object.freeze({
            ref: '1 Samuel 17:12–20',
            title: 'A Faithful Errand from the Pasture',
            excerpt: 'Young David was the youngest of Jesse’s eight sons, tending his father’s sheep back home in the hills of Judah while his three oldest brothers served in King Saul’s camp. One morning Jesse asked David to carry roasted grain, ten loaves of bread, and ten cheeses to his brothers at the camp and check on how they were doing. Early the next day David left the flock with a shepherd, loaded up the provisions, and set out faithfully.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'david1-cs1',
                x: -7.8,
                z: -30.0,
                label: 'Pasture Cart Marker',
                hint: 'David’s three oldest family members were stationed at the hillside camp in the Valley of Elah.'
            }),
            Object.freeze({
                id: 'david1-cs2',
                x: 8.0,
                z: -62.0,
                label: 'Sheepfold Fence Stone',
                hint: 'Eight letters starting with BR — Jesse’s older sons whom David visited with food.'
            })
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
                gateType: 'word_bank',
                progressFrac: 0.72,
                gateStyle: 'timber_gate',
                prompt: 'Complete 1 Samuel 17:17 from the word bank.',
                blankSentence: 'Jesse asked David to carry roasted grain, bread, and cheeses to his _____ at the camp.',
                wordBank: Object.freeze(['brothers', 'shepherds', 'merchants', 'neighbors', 'guards', 'teachers', 'builders', 'messengers']),
                answerWord: 'brothers',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([2, 5, 6, 7]),
                verseRef: '1 Sam 17:17–20',
                echoLine: 'David began his journey simply by carrying food faithfully for his family.',
                clueHint: 'Eliab, Abinadab, and Shammah — David’s older siblings.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Step light past heavy bronze armor racks, gather your shepherd staff and sling, and solve a 4-Choice Lock and Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 245,
        parSeconds: 175,
        goldTargetScore: 1080,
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
            Object.freeze({ id: 'gate1', label: 'Solve Ridge Tent 4-Choice Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'sling', label: 'Collect Shepherd Pouch & Woven Sling', targetType: 'supply', supplyIndex: 2 }),
            Object.freeze({ id: 'gate2', label: 'Crack Valley Trailhead Letter Cipher', targetType: 'gate', gateIndex: 1 })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'david2-r1', label: 'Camp Lantern Hook', x: 6.4, z: -26.0 }),
            Object.freeze({ id: 'david2-r2', label: 'Oak Staff Carving', x: -6.4, z: -60.0 }),
            Object.freeze({ id: 'david2-r3', label: 'Woven Cord Charm', x: 6.2, z: -90.0 })
        ]),
        storyScroll: Object.freeze({
            ref: '1 Samuel 17:38–40a',
            title: 'Setting Aside Heavy Bronze Armor',
            excerpt: 'When David volunteered to face the intimidating challenger, King Saul dressed him in his own heavy coat of bronze armor and placed a bronze helmet on his head. David strapped on the gear and tried walking around, yet he could not move freely because he was not used to it. Taking off the heavy bronze, he picked up his familiar shepherd staff and woven sling instead.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'david2-cs1',
                x: -8.2,
                z: -30.0,
                label: 'Armor Rack Stone',
                hint: 'In 1 Samuel 17:39, David took off Saul’s armor simply because he was not used to wearing it.'
            }),
            Object.freeze({
                id: 'david2-cs2',
                x: 8.2,
                z: -66.0,
                label: 'Shepherd Tent Plaque',
                hint: 'Five letters starting with SL — the woven shepherd cord David carried in his hand.'
            })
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
                gateType: 'hard_choice',
                progressFrac: 0.40,
                gateStyle: 'timber_gate',
                prompt: 'Why did David take off Saul’s armor?',
                choices: Object.freeze([
                    'He could not walk well because he was not used to it',
                    'The bronze clasps had rusted shut in the rain',
                    'Saul asked him to give it to his oldest brother',
                    'The helmet blocked his view of the sunrise'
                ]),
                correctIndex: 0,
                verseRef: '1 Sam 17:38–39',
                echoLine: 'Courage grows when we serve faithfully as who God made us.',
                clueHint: '1 Samuel 17:39 explains the armor was unfamiliar and weighed down his stride.'
            }),
            Object.freeze({
                id: 'david-2-2',
                gateType: 'letter_cipher',
                progressFrac: 0.80,
                gateStyle: 'stone_arch',
                prompt: 'Spell David’s woven shepherd tool.',
                cluePrompt: 'Spell the five-letter woven shepherd tool David carried alongside his staff instead of heavy armor.',
                answerWord: 'SLING',
                decoyLetters: Object.freeze(['A', 'E', 'O', 'R', 'T']),
                verseRef: '1 Sam 17:40',
                echoLine: 'God equips humble hearts with familiar everyday gifts for service.',
                clueHint: 'Starts with SL and rhymes with RING.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Gather all 5 smooth Virtue Stones (Trust, Calm, Truth, Brave, Humble), pull 2 stepping-stone levers, and crack an 8-Word Lock and Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 255,
        parSeconds: 185,
        goldTargetScore: 1220,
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
            Object.freeze({ id: 'gate1', label: 'Unlock Reed Bank 8-Word Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'gate2', label: 'Crack Brook Crossing Letter Cipher', targetType: 'gate', gateIndex: 1 })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'david3-r1', label: 'River Quartz Pebble', x: 6.6, z: -26.0 }),
            Object.freeze({ id: 'david3-r2', label: 'Reed Whistle Charm', x: -6.6, z: -64.0 }),
            Object.freeze({ id: 'david3-r3', label: 'Clear Brook Shell', x: 6.4, z: -102.0 })
        ]),
        storyScroll: Object.freeze({
            ref: '1 Samuel 17:40',
            title: 'Five Smooth Stones from the Brook',
            excerpt: 'Walking calmly down into the valley floor, David knelt beside the clear running brook and looked carefully through the shallow water. He chose five smooth stones from the stream, tucked them neatly into the pouch of his shepherd’s bag, and held his sling ready in his hand. Remembering how the Lord had protected him while guarding sheep, he stepped steadily forward.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'david3-cs1',
                x: -8.2,
                z: -38.0,
                label: 'Stream Bank Stone',
                hint: '1 Samuel 17:40 tells how David selected five water-polished stones for his pouch.'
            }),
            Object.freeze({
                id: 'david3-cs2',
                x: 8.2,
                z: -78.0,
                label: 'Stepping-Stone Marker',
                hint: 'Five letters with double O in the middle — another word for a clear shallow stream.'
            })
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
                gateType: 'word_bank',
                progressFrac: 0.50,
                gateStyle: 'drawbridge',
                prompt: 'Complete 1 Samuel 17:40 from the word bank.',
                blankSentence: 'David chose five smooth _____ from the stream and tucked them into his pouch.',
                wordBank: Object.freeze(['stones', 'reeds', 'sticks', 'shells', 'arrows', 'coins', 'seeds', 'planks']),
                answerWord: 'stones',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([1, 3, 5, 7]),
                verseRef: '1 Sam 17:40',
                echoLine: 'David chose five smooth stones from the stream for his pouch.',
                clueHint: 'Six-letter plural word for water-smoothed pebbles.'
            }),
            Object.freeze({
                id: 'david-3-2',
                gateType: 'letter_cipher',
                progressFrac: 0.84,
                gateStyle: 'stone_arch',
                prompt: 'Spell the clear valley stream.',
                cluePrompt: 'Spell the five-letter word for the clear valley stream where David gathered five smooth stones.',
                answerWord: 'BROOK',
                decoyLetters: Object.freeze(['A', 'E', 'L', 'N', 'S']),
                verseRef: '1 Sam 17:37, 40',
                echoLine: 'Remembering God’s faithfulness fills small steps with steady trust.',
                clueHint: 'Starts with BR and contains double O.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Shelter behind boulders past brisk fear-shadow waves and solve a 4-Choice Lock, 8-Word Lock, and Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 260,
        parSeconds: 195,
        goldTargetScore: 1420,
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
            Object.freeze({ id: 'gate1', label: 'Solve West Ridge 4-Choice Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'banners', label: 'Gather 3 steadfast ridge markers between shadow waves', targetType: 'supply', supplyIndex: 1 }),
            Object.freeze({ id: 'gate2', label: 'Unlock Ravine Amphitheater 8-Word Lock', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'gate3', label: 'Crack Valley Clearing Letter Cipher', targetType: 'gate', gateIndex: 2 })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'david4-r1', label: 'Cliffside Amber Stone', x: 6.8, z: -28.0 }),
            Object.freeze({ id: 'david4-r2', label: 'Echo Ridge Compass', x: -6.8, z: -60.0 }),
            Object.freeze({ id: 'david4-r3', label: 'Sunlit Ravine Pin', x: 6.6, z: -92.0 })
        ]),
        storyScroll: Object.freeze({
            ref: '1 Samuel 17:41–47',
            title: 'Calm Courage in the Name of the Lord',
            excerpt: 'When the towering Philistine shouted loud insults across the ravine, David did not panic or trade harsh boasts. With calm courage, he replied, "You come against me with sword and spear and javelin, but I come against you in the name of the Lord Almighty." David declared that everyone gathered in the valley would see that it is not by sword or spear that the Lord saves, for the battle belongs to God.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'david4-cs1',
                x: -8.6,
                z: -50.0,
                label: 'Shelter Boulder Stone',
                hint: '1 Samuel 17:47 states it is not by sword or spear that the Lord saves his people.'
            }),
            Object.freeze({
                id: 'david4-cs2',
                x: 8.4,
                z: -100.0,
                label: 'Ravine Overlook Plaque',
                hint: 'Seven letters starting with COUR — steady bravery rooted in trusting God.'
            })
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
                gateType: 'hard_choice',
                progressFrac: 0.24,
                gateStyle: 'stone_arch',
                prompt: 'How did David answer the loud intimidation?',
                choices: Object.freeze([
                    'I come against you in the name of the Lord Almighty',
                    'I trained for years with royal bronze shields',
                    'Wait until my older brothers arrive on the ridge',
                    'Let us settle this dispute after sunset'
                ]),
                correctIndex: 0,
                verseRef: '1 Sam 17:45',
                echoLine: 'David answered loud intimidation with calm confidence in God’s name.',
                clueHint: '1 Samuel 17:45 — he stepped forward in the name of the Lord.'
            }),
            Object.freeze({
                id: 'david-4-2',
                gateType: 'word_bank',
                progressFrac: 0.56,
                gateStyle: 'stone_arch',
                prompt: 'Complete 1 Samuel 17:47 from the word bank.',
                blankSentence: 'All those gathered here will know that it is not by sword or spear that the Lord _____.',
                wordBank: Object.freeze(['saves', 'travels', 'builds', 'watches', 'waits', 'speaks', 'marches', 'writes']),
                answerWord: 'saves',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([1, 2, 6, 7]),
                verseRef: '1 Sam 17:47',
                echoLine: 'The assembly learned that the Lord saves through faithful, humble hearts.',
                clueHint: 'Five-letter verb meaning rescues and delivers.'
            }),
            Object.freeze({
                id: 'david-4-3',
                gateType: 'letter_cipher',
                progressFrac: 0.86,
                gateStyle: 'hinged_door',
                prompt: 'Spell the steady bravery David showed.',
                cluePrompt: 'Spell the seven-letter virtue of steady bravery grounded in trusting God.',
                answerWord: 'COURAGE',
                decoyLetters: Object.freeze(['I', 'L', 'N', 'S', 'T']),
                verseRef: '1 Sam 17:45–47',
                echoLine: 'Calm courage outlasts noisy fear and brings peace to the community.',
                clueHint: 'Starts with COUR and ends with AGE.'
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
        scriptureRef: '1 Sam 17:48–51',
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Gather all 5 Virtue Stones, trigger 3 Courage Pulse rings to shatter the fear-shadow barrier, and solve an 8-Word Lock and Finale Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 270,
        parSeconds: 205,
        goldTargetScore: 1580,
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
            Object.freeze({ id: 'gate1', label: 'Unlock Valley Approach 8-Word Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'courage_rings', label: 'Trigger 3 Courage Pulse rings to shatter fear-shadow barrier', targetType: 'station' }),
            Object.freeze({ id: 'gate2', label: 'Solve Elah Sunrise Finale Letter Cipher', targetType: 'gate', gateIndex: 1 })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'david5-r1', label: 'Elah Dawn Crest', x: 6.4, z: -28.0 }),
            Object.freeze({ id: 'david5-r2', label: 'Five-Stone Pouch Emblem', x: -6.4, z: -58.0 }),
            Object.freeze({ id: 'david5-r3', label: 'Sunrise Peace Banner', x: 6.2, z: -84.0 })
        ]),
        storyScroll: Object.freeze({
            ref: '1 Samuel 17:48–51',
            title: 'Humble Trust & Victory in the Valley of Elah',
            excerpt: 'When the towering challenger moved closer, David ran quickly toward the line with steady trust in God rather than heavy armor. Reaching into his shepherd’s bag, he took out a single smooth stone and slung it cleanly—bringing an immediate end to days of paralyzing fear. Relief and joy swept across the Valley of Elah as God granted an unmistakable victory through one humble, faithful heart.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'david5-cs1',
                x: -8.0,
                z: -50.0,
                label: 'Elah Approach Stone',
                hint: 'David stepped forward without sword or heavy armor, relying on five-letter steady trust in God.'
            }),
            Object.freeze({
                id: 'david5-cs2',
                x: 8.2,
                z: -106.0,
                label: 'Sunrise Banner Plaque',
                hint: 'Seven letters starting with VIC — joyful triumph won through humble faith.'
            })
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
                gateType: 'word_bank',
                progressFrac: 0.44,
                gateStyle: 'stone_arch',
                prompt: 'Complete the lesson of 1 Samuel 17:48–50.',
                blankSentence: 'David ran forward to meet the challenge with steady _____ in God.',
                wordBank: Object.freeze(['trust', 'armor', 'pride', 'haste', 'anger', 'gold', 'noise', 'doubt']),
                answerWord: 'trust',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([1, 2, 5, 7]),
                verseRef: '1 Sam 17:48–50',
                echoLine: 'Trusting God, David stepped forward calmly while fear gave way to hope.',
                clueHint: 'Five-letter virtue — also the very first of David’s five smooth stones.'
            }),
            Object.freeze({
                id: 'david-5-2',
                gateType: 'letter_cipher',
                progressFrac: 0.88,
                gateStyle: 'hinged_door',
                prompt: 'Spell what humble faith brought the valley.',
                cluePrompt: 'Spell the seven-letter word for the joyful triumph God granted in the Valley of Elah.',
                answerWord: 'VICTORY',
                decoyLetters: Object.freeze(['A', 'E', 'L', 'N', 'S']),
                verseRef: '1 Sam 17:50–51',
                echoLine: 'Humble courage grounded in God lifts fear and unites the community.',
                clueHint: 'Starts with VIC and ends with ORY.'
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        levels: LOAVES_AND_FISHES_LEVELS,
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        levels: EMMAUS_LEVELS,
        template: 'escort_mercy',
        parSeconds: 185,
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        levels: SOWER_LEVELS,
        template: 'gather_multiply',
        parSeconds: 185,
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        levels: DANIEL_LEVELS,
        template: 'search_shepherd',
        parSeconds: 185,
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        levels: DAVID_LEVELS,
        template: 'search_shepherd',
        parSeconds: 185,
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
