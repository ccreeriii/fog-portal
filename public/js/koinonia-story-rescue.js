/* ==========================================================================
   FOG Portal v174 — Koinonia Story Rescue Engine (Wave 1: 4 Playable 3D Stories)
   public/js/koinonia-story-rescue.js

   Self-contained, mobile-first low-poly 3D Bible & Catechism Story Engine:
   - Vendored Three.js (/vendor/three/three.module.min.js) — zero external CDNs.
   - 3 reusable multi-zone 3D templates:
     * escort_mercy     (Journey to Bethlehem, The Good Samaritan)
     * search_shepherd  (The Lost Sheep — 99 InstancedMesh sheep + chime search)
     * gather_multiply  (Loaves & Fishes — hillside crowds + basket multiplication)
   - Live player KoinoniaAvatar (buildAvatarParts / disposeAvatarParts) honoring
     guitar back clearance & opposite-hand lantern mirroring.
   - Eco Graphics Mode (DPR <= 1.25, shadows off), Starry Rest Mode atmosphere,
     Audio ON/OFF sync, Hidden Ember Sprite for Silver stamp, Gold par-time stamp.
   - Strict pastoral & youth safety: <= 8-word in-game micro-cues, zero free-text
     inputs, zero PII, optional post-run Story Card with plain-English Catholic
     Catechism echo & expandable "Read the Full Story" drawer.
   - Complete GPU dispose(), listener cleanup & rAF cancellation on close().
     Uses default WebGL backbuffer for 60 FPS mobile GPU hygiene.
   ========================================================================== */

import * as THREE from '/vendor/three/three.module.min.js';

const STORY_OVERLAY_ID = 'koinoniaStoryRescueOverlay';
const MUTE_STORAGE_KEY = 'fog_ember_haven_muted';
const PASTORAL_DISCLAIMER = 'Stories and stamps celebrate curiosity and participation — never a holiness score.';
const LEADERBOARD_DISCLAIMER = 'Story Game Best — celebrates fun, focus & participation, not a holiness score.';

const ROBE_HEX_MAP = Object.freeze({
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
});

const FALLBACK_BETHLEHEM_LEVELS = Object.freeze([
    Object.freeze({
        levelNum: 1,
        title: 'The Decree',
        scriptureRef: 'Luke 2:1–4',
        goalSummary: 'Walk the departure trail with Mary & Joseph, gather 3 warmth embers, and clear the Echo Gate.',
        timeLimitSeconds: 240,
        parSeconds: 185,
        goldTargetScore: 760,
        trailLengthUnits: 112,
        hazardsCount: 1,
        hazardTypes: Object.freeze(['wind_gust']),
        collectiblesCount: 3,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Check the quiet olive alcove tucked off the left bend.',
        hiddenSpritePos: Object.freeze({ x: -12.5, y: 1.15, z: -46.0, hint: 'Check the quiet olive alcove tucked off the left bend.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Nazareth Ridge', progressFrac: 0.30, cue: 'Gather warmth embers along the trail.' }),
            Object.freeze({ index: 2, label: 'Census Crossroads', progressFrac: 0.65, cue: 'Answer the Decree Echo Gate ahead.' }),
            Object.freeze({ index: 3, label: 'Evening Camp', progressFrac: 0.98, cue: 'Reach the ridge camp together safely.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'beth-1-1',
                progressFrac: 0.62,
                prompt: 'Why did Joseph travel to Bethlehem?',
                choices: Object.freeze(['For Caesar’s census', 'For a harvest fair']),
                correctIndex: 0,
                verseRef: 'Luke 2:1–4',
                echoLine: 'God works quietly through ordinary roads and faithful obedience.'
            })
        ]),
        skyStart: Object.freeze({ top: '#172554', mid: '#312E81', bottom: '#D97706', fogColor: '#1E293B' }),
        skyEnd: Object.freeze({ top: '#0F172A', mid: '#1E3A8A', bottom: '#F59E0B', fogColor: '#172044' })
    }),
    Object.freeze({
        levelNum: 2,
        title: 'The Crowded Road',
        scriptureRef: 'Luke 2:4–5',
        goalSummary: 'Skip tempting shortcut coins, stay with tired travelers past moving gusts, and clear 2 Echo Gates.',
        timeLimitSeconds: 245,
        parSeconds: 195,
        goldTargetScore: 980,
        trailLengthUnits: 128,
        hazardsCount: 2,
        hazardTypes: Object.freeze(['wind_gust', 'wind_gust']),
        collectiblesCount: 4,
        hasDetourCoins: true,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Peek behind the sandstone well off the right trail curve.',
        hiddenSpritePos: Object.freeze({ x: 13.0, y: 1.15, z: -64.0, hint: 'Peek behind the sandstone well off the right trail curve.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Caravan Bend', progressFrac: 0.30, cue: 'Slow down beside weary road travelers.' }),
            Object.freeze({ index: 2, label: 'Windy Pass', progressFrac: 0.65, cue: 'Brace against gusts and stay together.' }),
            Object.freeze({ index: 3, label: 'Judean Overlook', progressFrac: 0.98, cue: 'Guide everyone safely to the overlook.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'beth-2-1',
                progressFrac: 0.42,
                prompt: 'What matters most on a crowded road?',
                choices: Object.freeze(['Rushing ahead alone', 'Staying with the weary']),
                correctIndex: 1,
                verseRef: 'Luke 2:4–5',
                echoLine: 'Love slows down so nobody gets left behind.'
            }),
            Object.freeze({
                id: 'beth-2-2',
                progressFrac: 0.78,
                prompt: 'Which town was called the town of David?',
                choices: Object.freeze(['Bethlehem', 'Jericho', 'Capernaum']),
                correctIndex: 0,
                verseRef: 'Luke 2:4',
                echoLine: 'Bethlehem was small, yet chosen for a mighty promise.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E1B4B', mid: '#3B2F63', bottom: '#EA580C', fogColor: '#272042' }),
        skyEnd: Object.freeze({ top: '#0F172A', mid: '#1E2A5E', bottom: '#FBBF24', fogColor: '#1B2244' })
    }),
    Object.freeze({
        levelNum: 3,
        title: 'No Room at the Inn',
        scriptureRef: 'Luke 2:6–7a',
        goalSummary: 'Pass closed glowing inn doors and sweeping night-watch beams while clearing 2 Echo Gates.',
        timeLimitSeconds: 255,
        parSeconds: 205,
        goldTargetScore: 1120,
        trailLengthUnits: 146,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['watch_beam', 'wind_gust', 'watch_beam']),
        collectiblesCount: 4,
        hasDetourCoins: false,
        hasClosedInns: true,
        hasWatchBeams: true,
        slowerEscort: false,
        spriteHint: 'Check the quiet courtyard alcove beyond the second closed inn.',
        hiddenSpritePos: Object.freeze({ x: -13.5, y: 1.15, z: -86.0, hint: 'Check the quiet courtyard alcove beyond the second closed inn.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Town Gate', progressFrac: 0.30, cue: 'Check the crowded glowing inn doors.' }),
            Object.freeze({ index: 2, label: 'Watchtower Square', progressFrac: 0.66, cue: 'Step calmly past sweeping night beams.' }),
            Object.freeze({ index: 3, label: 'Quiet Back Lane', progressFrac: 0.98, cue: 'Follow the gentle glow past town.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'beth-3-1',
                progressFrac: 0.40,
                prompt: 'Why did Mary and Joseph keep walking?',
                choices: Object.freeze(['No room at the inn', 'They missed the gate']),
                correctIndex: 0,
                verseRef: 'Luke 2:7a',
                echoLine: 'Closed doors cannot stop God from making room for grace.'
            }),
            Object.freeze({
                id: 'beth-3-2',
                progressFrac: 0.76,
                prompt: 'How can we welcome others today?',
                choices: Object.freeze(['Ignore newcomers', 'Make room with kindness', 'Keep doors shut']),
                correctIndex: 1,
                verseRef: 'Luke 2:7a',
                echoLine: 'Simple hospitality turns ordinary places into welcoming homes.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0B1120', mid: '#1E293B', bottom: '#B45309', fogColor: '#141B34' }),
        skyEnd: Object.freeze({ top: '#090D20', mid: '#1E2A5E', bottom: '#F59E0B', fogColor: '#172044' })
    }),
    Object.freeze({
        levelNum: 4,
        title: 'Discern the Signs',
        scriptureRef: 'Luke 2:7',
        goalSummary: 'Navigate the canyon trail and read 3 rapid Truth Echo Gates accurately under clock pressure.',
        timeLimitSeconds: 260,
        parSeconds: 210,
        goldTargetScore: 1320,
        trailLengthUnits: 164,
        hazardsCount: 4,
        hazardTypes: Object.freeze(['wind_gust', 'watch_beam', 'wind_gust', 'watch_beam']),
        collectiblesCount: 4,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: true,
        slowerEscort: false,
        spriteHint: 'Check the starlit canyon niche between the second and third gates.',
        hiddenSpritePos: Object.freeze({ x: 13.8, y: 1.15, z: -108.0, hint: 'Check the starlit canyon niche between the second and third gates.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'First Canyon Arch', progressFrac: 0.30, cue: 'Read each Echo Gate with focus.' }),
            Object.freeze({ index: 2, label: 'Starlight Narrows', progressFrac: 0.65, cue: 'Keep your streak through canyon winds.' }),
            Object.freeze({ index: 3, label: 'Shepherd Ridge', progressFrac: 0.98, cue: 'Step out toward the Bethlehem hills.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'beth-4-1',
                progressFrac: 0.28,
                prompt: 'Where did Mary lay newborn Jesus?',
                choices: Object.freeze(['A golden palace', 'A humble manger', 'A marble hall']),
                correctIndex: 1,
                verseRef: 'Luke 2:7',
                echoLine: 'Jesus entered the world in humility, close to everyone.'
            }),
            Object.freeze({
                id: 'beth-4-2',
                progressFrac: 0.56,
                prompt: 'What wrapped the baby Jesus warmly?',
                choices: Object.freeze(['Soft strips of cloth', 'Royal purple silk']),
                correctIndex: 0,
                verseRef: 'Luke 2:7',
                echoLine: 'Gentle care shines brighter than outward wealth or status.'
            }),
            Object.freeze({
                id: 'beth-4-3',
                progressFrac: 0.82,
                prompt: 'Where does God often meet us?',
                choices: Object.freeze(['Only in grand palaces', 'In humble, open hearts', 'Only when we are perfect']),
                correctIndex: 1,
                verseRef: 'Luke 2:7',
                echoLine: 'God delights in meeting us right where we are.'
            })
        ]),
        skyStart: Object.freeze({ top: '#090D22', mid: '#1E1B4B', bottom: '#9A3412', fogColor: '#131838' }),
        skyEnd: Object.freeze({ top: '#172554', mid: '#3730A3', bottom: '#FDE047', fogColor: '#1E2A5E' })
    }),
    Object.freeze({
        levelNum: 5,
        title: 'Under the Star',
        scriptureRef: 'Luke 2:7b',
        goalSummary: 'Climb from dusk to golden starlight past shadow gusts and guide travelers to the humble Stable.',
        timeLimitSeconds: 270,
        parSeconds: 220,
        goldTargetScore: 1480,
        trailLengthUnits: 188,
        hazardsCount: 5,
        hazardTypes: Object.freeze(['wind_gust', 'shadow_wave', 'watch_beam', 'shadow_wave', 'wind_gust']),
        collectiblesCount: 5,
        hasDetourCoins: false,
        hasClosedInns: true,
        hasWatchBeams: true,
        slowerEscort: false,
        hasDawnFlare: true,
        spriteHint: 'Look in the cedar alcove off the left ridge before the final starlight climb.',
        hiddenSpritePos: Object.freeze({ x: -14.2, y: 1.15, z: -136.0, hint: 'Look in the cedar alcove off the left ridge before the final starlight climb.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Dusk Foothills', progressFrac: 0.30, cue: 'Begin the steady climb toward starlight.' }),
            Object.freeze({ index: 2, label: 'Starlit Ridge', progressFrac: 0.66, cue: 'Stay close through sweeping shadow gusts.' }),
            Object.freeze({ index: 3, label: 'Bethlehem Stable', progressFrac: 0.98, cue: 'Reach the humble stable under the Star!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'beth-5-1',
                progressFrac: 0.32,
                prompt: 'What light guides the climb tonight?',
                choices: Object.freeze(['Quiet hope in God', 'Fame and noise']),
                correctIndex: 0,
                verseRef: 'Luke 2:7b',
                echoLine: 'Steady hope lights the dark even one step at a time.'
            }),
            Object.freeze({
                id: 'beth-5-2',
                progressFrac: 0.62,
                prompt: 'Who belongs near the Bethlehem manger?',
                choices: Object.freeze(['Only the powerful', 'Every humble, seeking heart', 'Nobody from afar']),
                correctIndex: 1,
                verseRef: 'Luke 2:7b',
                echoLine: 'Everyone is invited near the light of Bethlehem.'
            }),
            Object.freeze({
                id: 'beth-5-3',
                progressFrac: 0.86,
                prompt: 'What does the manger reveal to us?',
                choices: Object.freeze(['God stays far away', 'God comes close in love']),
                correctIndex: 1,
                verseRef: 'Luke 2:7b',
                echoLine: 'In Bethlehem, God comes close with humble, enduring love.'
            })
        ]),
        skyStart: Object.freeze({ top: '#050816', mid: '#1E1B4B', bottom: '#7C2D12', fogColor: '#0F172A' }),
        skyEnd: Object.freeze({ top: '#1E3A8A', mid: '#D97706', bottom: '#FEF08A', fogColor: '#3B2F4A' })
    })
]);

const FALLBACK_SAMARITAN_LEVELS = Object.freeze([
    Object.freeze({
        levelNum: 1,
        title: 'The Jericho Road',
        scriptureRef: 'Luke 10:30',
        goalSummary: 'Walk the winding hillside trail, gather oil & water supplies, dodge a gust, and clear the Echo Gate.',
        timeLimitSeconds: 240,
        parSeconds: 185,
        goldTargetScore: 760,
        trailLengthUnits: 112,
        hazardsCount: 1,
        hazardTypes: Object.freeze(['wind_gust']),
        collectiblesCount: 3,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Check the red sandstone alcove off the left hillside bend.',
        hiddenSpritePos: Object.freeze({ x: -12.2, y: 1.15, z: -48.0, hint: 'Check the red sandstone alcove off the left hillside bend.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Jerusalem Pass', progressFrac: 0.30, cue: 'Gather oil and cool spring water.' }),
            Object.freeze({ index: 2, label: 'Canyon Turn', progressFrac: 0.65, cue: 'Pass the Jericho Road Echo Gate.' }),
            Object.freeze({ index: 3, label: 'Valley Lookout', progressFrac: 0.98, cue: 'Reach the bend overlooking the valley.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sam-1-1',
                progressFrac: 0.62,
                prompt: 'Where was the wounded traveler walking?',
                choices: Object.freeze(['From Jerusalem to Jericho', 'Across Lake Galilee']),
                correctIndex: 0,
                verseRef: 'Luke 10:30',
                echoLine: 'The steep Jericho road was lonely and full of hidden hazards.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1D4ED8', mid: '#D97706', bottom: '#FDE68A', fogColor: '#6B3D2E' }),
        skyEnd: Object.freeze({ top: '#1E40AF', mid: '#EA580C', bottom: '#FEF3C7', fogColor: '#7C432B' })
    }),
    Object.freeze({
        levelNum: 2,
        title: 'Who Walks By?',
        scriptureRef: 'Luke 10:31–32',
        goalSummary: 'Skip tempting speed-boost detours, choose to stop and care, and clear 2 Echo Gates.',
        timeLimitSeconds: 245,
        parSeconds: 195,
        goldTargetScore: 980,
        trailLengthUnits: 128,
        hazardsCount: 2,
        hazardTypes: Object.freeze(['wind_gust', 'wind_gust']),
        collectiblesCount: 4,
        hasDetourCoins: true,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Look behind the red canyon pillar off the right side alcove.',
        hiddenSpritePos: Object.freeze({ x: 13.0, y: 1.15, z: -66.0, hint: 'Look behind the red canyon pillar off the right side alcove.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Detour Fork', progressFrac: 0.30, cue: 'Skip the rush and choose compassion.' }),
            Object.freeze({ index: 2, label: 'Dusty Bend', progressFrac: 0.65, cue: 'Brave desert gusts without turning away.' }),
            Object.freeze({ index: 3, label: 'Roadside Pause', progressFrac: 0.98, cue: 'Stop beside the traveler in need.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sam-2-1',
                progressFrac: 0.42,
                prompt: 'What did the first two passersby do?',
                choices: Object.freeze(['Stopped right away', 'Passed on the other side']),
                correctIndex: 1,
                verseRef: 'Luke 10:31–32',
                echoLine: 'Being busy can make us miss someone hurting right beside us.'
            }),
            Object.freeze({
                id: 'sam-2-2',
                progressFrac: 0.78,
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
        title: 'Moved with Compassion',
        scriptureRef: 'Luke 10:33–34',
        goalSummary: 'Carry oil & bandages in a steady escort past patrolling dust gusts and 2 Echo Gates.',
        timeLimitSeconds: 255,
        parSeconds: 205,
        goldTargetScore: 1120,
        trailLengthUnits: 146,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['shadow_wave', 'wind_gust', 'shadow_wave']),
        collectiblesCount: 4,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: true,
        spriteHint: 'Check the shaded olive spring alcove off the left canyon wall.',
        hiddenSpritePos: Object.freeze({ x: -13.4, y: 1.15, z: -84.0, hint: 'Check the shaded olive spring alcove off the left canyon wall.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Oil & Bandages', progressFrac: 0.30, cue: 'Tend wounds gently and stay close.' }),
            Object.freeze({ index: 2, label: 'Patrolling Gusts', progressFrac: 0.66, cue: 'Shield your neighbor past canyon winds.' }),
            Object.freeze({ index: 3, label: 'Shaded Oasis', progressFrac: 0.98, cue: 'Rest safely at the oasis ridge.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sam-3-1',
                progressFrac: 0.40,
                prompt: 'How did the Samaritan tend the wounds?',
                choices: Object.freeze(['With oil, wine, and bandages', 'With hurried words only']),
                correctIndex: 0,
                verseRef: 'Luke 10:34',
                echoLine: 'Compassion shows up with practical, hands-on kindness.'
            }),
            Object.freeze({
                id: 'sam-3-2',
                progressFrac: 0.76,
                prompt: 'How did the traveler ride to safety?',
                choices: Object.freeze(['Walked alone behind', 'On the Samaritan’s donkey', 'Left by the road']),
                correctIndex: 1,
                verseRef: 'Luke 10:34',
                echoLine: 'True care shares our own strength to carry someone forward.'
            })
        ]),
        skyStart: Object.freeze({ top: '#312E81', mid: '#9A3412', bottom: '#F59E0B', fogColor: '#4F2D27' }),
        skyEnd: Object.freeze({ top: '#1E40AF', mid: '#EA580C', bottom: '#FDE68A', fogColor: '#6B3D2E' })
    }),
    Object.freeze({
        levelNum: 4,
        title: 'Who Is My Neighbor?',
        scriptureRef: 'Luke 10:29, 36–37a',
        goalSummary: 'Clear 3 rapid real-life Neighbor Echo Gates under clock pressure along the canyon trail.',
        timeLimitSeconds: 260,
        parSeconds: 210,
        goldTargetScore: 1320,
        trailLengthUnits: 164,
        hazardsCount: 4,
        hazardTypes: Object.freeze(['wind_gust', 'shadow_wave', 'wind_gust', 'shadow_wave']),
        collectiblesCount: 4,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Search the sunlit cliff alcove between the second and third gates.',
        hiddenSpritePos: Object.freeze({ x: 13.8, y: 1.15, z: -108.0, hint: 'Search the sunlit cliff alcove between the second and third gates.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Echo Ridge', progressFrac: 0.30, cue: 'Apply mercy to everyday life.' }),
            Object.freeze({ index: 2, label: 'Crossroads Pass', progressFrac: 0.65, cue: 'Keep your streak through all gates.' }),
            Object.freeze({ index: 3, label: 'High Overlook', progressFrac: 0.98, cue: 'Reach the overlook above the Inn.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sam-4-1',
                progressFrac: 0.28,
                prompt: 'A classmate sits left out at lunch.',
                choices: Object.freeze(['Walk past quietly', 'Invite them to sit', 'Wait for others']),
                correctIndex: 1,
                verseRef: 'Luke 10:36–37a',
                echoLine: 'Making space at the table is everyday neighborly love.'
            }),
            Object.freeze({
                id: 'sam-4-2',
                progressFrac: 0.56,
                prompt: 'A newcomer looks lost at youth night.',
                choices: Object.freeze(['Greet and guide them', 'Stay only with friends']),
                correctIndex: 0,
                verseRef: 'Luke 10:29, 36',
                echoLine: 'Welcoming newcomers reflects the heart of the Good Samaritan.'
            }),
            Object.freeze({
                id: 'sam-4-3',
                progressFrac: 0.82,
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
        title: 'Go and Do Likewise',
        scriptureRef: 'Luke 10:37b',
        goalSummary: 'Escort your neighbor from canyon dusk to the sunrise Inn past gusts and 3 Echo Gates.',
        timeLimitSeconds: 270,
        parSeconds: 220,
        goldTargetScore: 1480,
        trailLengthUnits: 188,
        hazardsCount: 5,
        hazardTypes: Object.freeze(['wind_gust', 'shadow_wave', 'wind_gust', 'shadow_wave', 'wind_gust']),
        collectiblesCount: 5,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: true,
        hasDawnFlare: true,
        spriteHint: 'Check the warm sandstone arch alcove just before the sunrise Inn.',
        hiddenSpritePos: Object.freeze({ x: -14.2, y: 1.15, z: -136.0, hint: 'Check the warm sandstone arch alcove just before the sunrise Inn.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Canyon Descent', progressFrac: 0.30, cue: 'Keep your neighbor close through gusts.' }),
            Object.freeze({ index: 2, label: 'Sunrise Terrace', progressFrac: 0.66, cue: 'Watch dawn break over the road.' }),
            Object.freeze({ index: 3, label: 'Roadside Inn', progressFrac: 0.98, cue: 'Reach safe shelter at the sunrise Inn!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sam-5-1',
                progressFrac: 0.32,
                prompt: 'Who proved to be a true neighbor?',
                choices: Object.freeze(['The one who showed mercy', 'The fastest traveler']),
                correctIndex: 0,
                verseRef: 'Luke 10:36–37',
                echoLine: 'Being a neighbor is measured by compassion in action.'
            }),
            Object.freeze({
                id: 'sam-5-2',
                progressFrac: 0.62,
                prompt: 'How did the Samaritan ensure ongoing care?',
                choices: Object.freeze(['Paid the innkeeper kindly', 'Left at the doorstep', 'Asked for a reward']),
                correctIndex: 0,
                verseRef: 'Luke 10:35',
                echoLine: 'Generous care stays faithful even after the first moment.'
            }),
            Object.freeze({
                id: 'sam-5-3',
                progressFrac: 0.86,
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

// Embedded offline-ready Wave 1 fallback catalog (mirrors lib/koinonia-story-catalog.js)
const FALLBACK_STORIES = Object.freeze({
    'journey-to-bethlehem': Object.freeze({
        slug: 'journey-to-bethlehem',
        icon: '⭐',
        title: 'Journey to Bethlehem',
        subtitle: 'The Quiet Night Road',
        scriptureRef: 'Luke 2:1–7',
        seasonTag: 'christmas',
        playable: true,
        mode: 'five_level',
        levelCount: 5,
        levels: FALLBACK_BETHLEHEM_LEVELS,
        template: 'escort_mercy',
        parSeconds: 190,
        requiredBeats: 3,
        sparkHook: 'Walk the twilight road to Bethlehem, where humble doors open to wonder.',
        goalSummary: 'Guide Mary & Joseph to the lit Stable under the Star · 3 Checkpoints',
        stepObjectives: Object.freeze([
            'Gather warm embers along the Hillside Trail',
            'Check the crowded Bethlehem inns',
            'Reach the lit Stable under the Star'
        ]),
        controlsHint: 'Walk with thumbstick or WASD/Arrows · Tap Guide to keep close',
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
        hiddenSpritePos: Object.freeze({ x: -11.5, y: 1.15, z: -14.0 }),
        zones: Object.freeze([
            Object.freeze({ index: 1, label: 'Hillside Trail', x: 0, z: -8, cue: 'Gather warm embers along the trail.' }),
            Object.freeze({ index: 2, label: 'Crowded Inns', x: 3.5, z: -22, cue: 'Check the crowded inns together.' }),
            Object.freeze({ index: 3, label: 'Bethlehem Stable', x: 0, z: -36, cue: 'Reach the glowing stable under the star.' })
        ])
    }),
    'good-samaritan': Object.freeze({
        slug: 'good-samaritan',
        icon: '🫒',
        title: 'The Good Samaritan',
        subtitle: 'Mercy on the Jericho Road',
        scriptureRef: 'Luke 10:25–37',
        seasonTag: 'ordinary',
        playable: true,
        mode: 'five_level',
        levelCount: 5,
        levels: FALLBACK_SAMARITAN_LEVELS,
        template: 'escort_mercy',
        parSeconds: 195,
        requiredBeats: 3,
        sparkHook: 'On the Jericho road, mercy slows down to help a hurting neighbor.',
        goalSummary: 'Help the wounded neighbor and escort them to the Roadside Inn · 3 Checkpoints',
        stepObjectives: Object.freeze([
            'Stop beside the wounded traveler',
            'Gather oil & cool water along the road',
            'Escort your neighbor safely to the Inn'
        ]),
        controlsHint: 'Walk with thumbstick or WASD/Arrows · Tap Guide to stay steady',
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
        hiddenSpritePos: Object.freeze({ x: 11.8, y: 1.15, z: -16.5 }),
        zones: Object.freeze([
            Object.freeze({ index: 1, label: 'Rocky Pass', x: 0, z: -8, cue: 'Stop beside the wounded traveler.' }),
            Object.freeze({ index: 2, label: 'Spring & Olive Jar', x: -3.5, z: -22, cue: 'Gather oil and cool water.' }),
            Object.freeze({ index: 3, label: 'Roadside Inn', x: 0, z: -36, cue: 'Escort your neighbor to the inn.' })
        ])
    }),
    'lost-sheep': Object.freeze({
        slug: 'lost-sheep',
        icon: '🐑',
        title: 'The Lost Sheep',
        subtitle: 'One Voice in the Mist',
        scriptureRef: 'Luke 15:1–7',
        seasonTag: 'lent',
        playable: true,
        mode: 'single',
        levelCount: 1,
        levels: Object.freeze([]),
        template: 'search_shepherd',
        parSeconds: 180,
        requiredBeats: 3,
        sparkHook: 'Ninety-nine rest safely, while one lost sheep calls from misty hills.',
        goalSummary: 'Follow the golden chime to find the 100th sheep & bring it home · 3 Checkpoints',
        stepObjectives: Object.freeze([
            'Step out of the Meadow Pen into the misty hills',
            'Follow the golden chime to find the lost sheep',
            'Guide the sheep back to the Homecoming Pen'
        ]),
        controlsHint: 'Walk with thumbstick or WASD/Arrows · Tap Listen for a chime pulse',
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
        hiddenSpritePos: Object.freeze({ x: 13.5, y: 1.15, z: -24.5 }),
        zones: Object.freeze([
            Object.freeze({ index: 1, label: 'Meadow Pen (99)', x: 0, z: 0, cue: 'Follow the distant golden chime.' }),
            Object.freeze({ index: 2, label: 'Misty Ridge', x: -8.5, z: -26, cue: 'Find the hundredth sheep safely.' }),
            Object.freeze({ index: 3, label: 'Homecoming Pen', x: 0, z: 0, cue: 'Guide the sheep home to rejoice.' })
        ])
    }),
    'loaves-and-fishes': Object.freeze({
        slug: 'loaves-and-fishes',
        icon: '🍞',
        title: 'Loaves & Fishes',
        subtitle: 'Generosity on the Hillside',
        scriptureRef: 'John 6:1–14',
        seasonTag: 'easter',
        playable: true,
        mode: 'single',
        levelCount: 1,
        levels: Object.freeze([]),
        template: 'gather_multiply',
        parSeconds: 185,
        requiredBeats: 3,
        sparkHook: 'Five loaves and two fish multiply when shared with hungry crowds.',
        goalSummary: 'Share 5 loaves & 2 fish with all 6 hillside groups · 3 Checkpoints',
        stepObjectives: Object.freeze([
            'Share with the first 2 hillside groups',
            'Keep sharing as the basket multiplies (4/6)',
            'Feed all 6 groups to fill 12 celebration baskets'
        ]),
        controlsHint: 'Walk into glowing circles or tap Share when nearby',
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
        hiddenSpritePos: Object.freeze({ x: -13.0, y: 1.15, z: -21.0 }),
        zones: Object.freeze([
            Object.freeze({ index: 1, label: 'Lower Meadow', x: -7, z: -10, cue: 'Share with the first hillside groups.' }),
            Object.freeze({ index: 2, label: 'Center Terrace', x: 7, z: -20, cue: 'Watch your basket grow as you give.' }),
            Object.freeze({ index: 3, label: 'Upper Overlook', x: 0, z: -30, cue: 'Fill twelve baskets for the crowd.' })
        ])
    })
});

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatClock(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getTrailCenterX(z, trailLen, curveSeed = 0) {
    const frac = Math.max(0, Math.min(1, (6 - z) / Math.max(40, trailLen)));
    const envelope = Math.sin(frac * Math.PI);
    return Math.sin(frac * Math.PI * 3.0 + curveSeed) * 8.5 * envelope;
}

function computeClientLevelScore({
    levelNum = 1,
    timeLimitSeconds = 240,
    durationSeconds = 240,
    echoFirstTryCount = 0,
    maxStreak = 0,
    spriteFound = false,
    echoGateCount = 3
} = {}) {
    const lv = Math.max(1, Math.min(5, Math.floor(Number(levelNum) || 1)));
    const limit = Math.max(60, Math.floor(Number(timeLimitSeconds) || 240));
    const dur = Math.max(0, Math.floor(Number(durationSeconds) || 0));
    const echoCount = Math.max(0, Math.min(Math.max(0, echoGateCount), Math.floor(Number(echoFirstTryCount) || 0)));
    const streak = Math.max(0, Math.min(20, Math.floor(Number(maxStreak) || 0)));
    const baseScore = 300 + lv * 100;
    const remainingSeconds = Math.max(0, limit - dur);
    const timeBonus = remainingSeconds * 2;
    const echoBonus = echoCount * 120;
    const streakBonus = streak * 40;
    const spriteBonus = spriteFound ? 200 : 0;
    return {
        baseScore,
        timeBonus,
        remainingSeconds,
        echoBonus,
        streakBonus,
        spriteBonus,
        totalScore: baseScore + timeBonus + echoBonus + streakBonus + spriteBonus
    };
}

function generateIdempotencyKey(slug) {
    const rand = Math.random().toString(36).slice(2, 10);
    return `fog-story-${slug}-${Date.now()}-${rand}`;
}

function disposeMaterial(mat) {
    if (!mat) return;
    if (Array.isArray(mat)) {
        for (let i = 0; i < mat.length; i += 1) disposeMaterial(mat[i]);
        return;
    }
    const texProps = ['map', 'alphaMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'normalMap', 'bumpMap'];
    for (let i = 0; i < texProps.length; i += 1) {
        const tex = mat[texProps[i]];
        if (tex && typeof tex.dispose === 'function') tex.dispose();
    }
    if (typeof mat.dispose === 'function') mat.dispose();
}

function disposeObjectTree(root) {
    if (!root) return;
    const seenGeo = new Set();
    const seenMat = new Set();
    root.traverse((obj) => {
        if (obj.geometry && typeof obj.geometry.dispose === 'function' && !seenGeo.has(obj.geometry)) {
            seenGeo.add(obj.geometry);
            obj.geometry.dispose();
        }
        if (obj.material) {
            const list = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (let i = 0; i < list.length; i += 1) {
                const m = list[i];
                if (m && !seenMat.has(m)) {
                    seenMat.add(m);
                    disposeMaterial(m);
                }
            }
        }
    });
}

function createGradientSkyDome(palette, isRestMode) {
    const radius = 110;
    const geom = new THREE.SphereGeometry(radius, 20, 14);
    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const topC = new THREE.Color(isRestMode ? '#090D22' : (palette.top || '#0A1026'));
    const midC = new THREE.Color(isRestMode ? '#1A1F4A' : (palette.mid || '#1E2A5E'));
    const botC = new THREE.Color(isRestMode ? '#2B2B5E' : (palette.bottom || '#D97706'));
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i += 1) {
        const y = pos.getY(i) / radius;
        if (y >= 0) {
            tmp.copy(midC).lerp(topC, Math.pow(y, 0.72));
        } else {
            tmp.copy(midC).lerp(botC, Math.min(1, Math.abs(y) * 1.4));
        }
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
    }
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false
    });
    return new THREE.Mesh(geom, mat);
}

class StoryAudio {
    constructor() {
        this.ctx = null;
        this.muted = false;
        this.syncFromStorage();
    }

    syncFromStorage() {
        try {
            this.muted = localStorage.getItem(MUTE_STORAGE_KEY) === '1';
        } catch (_err) {
            this.muted = false;
        }
    }

    setMuted(flag) {
        this.muted = Boolean(flag);
        try {
            localStorage.setItem(MUTE_STORAGE_KEY, this.muted ? '1' : '0');
        } catch (_err) {}
    }

    toggleMute() {
        this.setMuted(!this.muted);
        return this.muted;
    }

    ensureContext() {
        if (this.muted) return null;
        if (this.ctx) {
            if (this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }
            return this.ctx;
        }
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        try {
            this.ctx = new AudioCtx();
            return this.ctx;
        } catch (_err) {
            return null;
        }
    }

    playTone(freq, duration = 0.22, type = 'sine', gainPeak = 0.08, delay = 0) {
        const ctx = this.ensureContext();
        if (!ctx) return;
        try {
            const now = ctx.currentTime + delay;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.025);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + duration + 0.03);
        } catch (_err) {}
    }

    playSoftClick() {
        this.playTone(540, 0.09, 'triangle', 0.05);
    }

    playPulse() {
        this.playTone(440, 0.28, 'sine', 0.07, 0);
        this.playTone(660, 0.32, 'sine', 0.05, 0.06);
    }

    playDistantChime(distanceRatio = 0.5) {
        const vol = Math.max(0.02, Math.min(0.09, 0.09 * (1 - distanceRatio * 0.65)));
        this.playTone(587.33, 0.35, 'sine', vol, 0);
        this.playTone(880, 0.4, 'sine', vol * 0.7, 0.12);
    }

    playPickup() {
        this.playTone(523.25, 0.16, 'triangle', 0.07, 0);
        this.playTone(783.99, 0.22, 'triangle', 0.06, 0.07);
    }

    playSpriteFound() {
        this.playTone(659.25, 0.18, 'sine', 0.08, 0);
        this.playTone(880, 0.22, 'sine', 0.08, 0.08);
        this.playTone(1174.66, 0.34, 'sine', 0.09, 0.16);
    }

    playBeatReached() {
        this.playTone(523.25, 0.22, 'sine', 0.07, 0);
        this.playTone(659.25, 0.24, 'sine', 0.07, 0.08);
        this.playTone(783.99, 0.32, 'sine', 0.08, 0.16);
    }

    playVictory() {
        this.playTone(523.25, 0.24, 'sine', 0.08, 0);
        this.playTone(659.25, 0.24, 'sine', 0.08, 0.1);
        this.playTone(783.99, 0.28, 'sine', 0.08, 0.2);
        this.playTone(1046.5, 0.5, 'sine', 0.09, 0.3);
    }

    playGateCorrect(streak = 1) {
        const lift = Math.min(220, Math.max(0, (streak - 1) * 45));
        this.playTone(587.33 + lift * 0.5, 0.16, 'sine', 0.08, 0);
        this.playTone(880 + lift * 0.6, 0.26, 'triangle', 0.08, 0.08);
    }

    playGentleBounce() {
        this.playTone(260, 0.18, 'triangle', 0.06, 0);
        this.playTone(210, 0.22, 'sine', 0.05, 0.08);
    }

    playTimeUp() {
        this.playTone(440, 0.22, 'sine', 0.07, 0);
        this.playTone(392, 0.24, 'sine', 0.07, 0.14);
        this.playTone(329.63, 0.36, 'sine', 0.07, 0.28);
    }

    dispose() {
        if (this.ctx) {
            try {
                this.ctx.close().catch(() => {});
            } catch (_err) {}
            this.ctx = null;
        }
    }
}

// Reusable scratch vectors & colors (zero per-frame allocations)
const _tmpMove = new THREE.Vector3();
const _tmpCamTarget = new THREE.Vector3();
const _tmpCamLook = new THREE.Vector3();
const _tmpDummy = new THREE.Object3D();
const _tmpFogStart = new THREE.Color();
const _tmpFogEnd = new THREE.Color();
const _tmpFogCur = new THREE.Color();

const KoinoniaStoryRescueEngine = {
    isOpenFlag: false,
    options: {},
    story: null,
    activeLevel: null,
    levelNum: 1,
    checkpointState: null,

    overlayEl: null,
    canvasHostEl: null,
    hudEl: null,
    sparkEl: null,
    cardEl: null,

    renderer: null,
    scene: null,
    camera: null,
    rafId: null,
    lastFrameMs: 0,
    audio: new StoryAudio(),

    world: null,
    handlers: null,

    input: {
        keys: new Set(),
        joyPointerId: null,
        joyOriginX: 0,
        joyOriginY: 0,
        joyX: 0,
        joyY: 0
    },

    runState: {
        phase: 'spark', // 'spark' | 'playing' | 'summary'
        summaryReason: 'completed', // 'completed' | 'saved' | 'stopped' | 'time_up' | 'standings'
        prevPhaseBeforeStandings: 'spark',
        elapsedSec: 0,
        timeLimitSec: 240,
        remainingSec: 240,
        penaltySec: 0,
        currentScore: 0,
        currentStreak: 0,
        maxStreak: 0,
        echoFirstTryCount: 0,
        echoGatesCleared: 0,
        activeEchoGateIndex: -1,
        echoFeedbackText: '',
        echoFeedbackKind: 'info', // 'good' | 'warn' | 'info'
        echoFeedbackTimer: 0,
        hazardCooldown: 0,
        spriteHintCooldown: 2.5,
        completedBeats: 0,
        spriteFound: false,
        microCue: '',
        cueTimer: 0,
        pulseCooldown: 0,
        pulseWaveAge: 99,
        actionLabel: 'Guide',
        loavesCount: 5,
        fishCount: 2,
        fedClusters: 0,
        totalClusters: 6,
        companionJoined: false,
        suppliesCollected: 0,
        totalSupplies: 3,
        innsChecked: 0,
        lostSheepFound: false,
        chimeCooldown: 2.2,
        submitting: false,
        submitResult: null,
        submitError: '',
        offlineQueued: false,
        rankingData: null,
        rankingLoading: false,
        rankingOfflineNote: '',
        storyCardOpen: false,
        fullStoryExpanded: false,
        lastHudSecond: -1
    },

    isOpen() {
        return Boolean(this.isOpenFlag);
    },

    isFiveLevelMode() {
        return Boolean(this.story && this.story.mode === 'five_level' && this.activeLevel);
    },

    resolveStory(slug, providedStory) {
        const cleanSlug = String(slug || (providedStory && providedStory.slug) || 'journey-to-bethlehem').trim().toLowerCase();
        const fallback = FALLBACK_STORIES[cleanSlug] || FALLBACK_STORIES['journey-to-bethlehem'];
        if (providedStory && typeof providedStory === 'object') {
            const mergedLevels = Array.isArray(providedStory.levels) && providedStory.levels.length > 0
                ? providedStory.levels
                : (Array.isArray(fallback.levels) ? fallback.levels : []);
            const resolvedMode = providedStory.mode || fallback.mode || (mergedLevels.length >= 5 ? 'five_level' : 'single');
            return {
                ...fallback,
                ...providedStory,
                slug: providedStory.slug || fallback.slug,
                mode: resolvedMode,
                levelCount: Number.isFinite(Number(providedStory.levelCount))
                    ? Number(providedStory.levelCount)
                    : (fallback.levelCount || (mergedLevels.length || 1)),
                levels: mergedLevels,
                template: providedStory.template || fallback.template,
                parSeconds: Number.isFinite(Number(providedStory.parSeconds)) ? Number(providedStory.parSeconds) : fallback.parSeconds,
                requiredBeats: Number.isFinite(Number(providedStory.requiredBeats)) ? Number(providedStory.requiredBeats) : fallback.requiredBeats,
                goalSummary: providedStory.goalSummary || fallback.goalSummary,
                stepObjectives: Array.isArray(providedStory.stepObjectives) && providedStory.stepObjectives.length > 0
                    ? providedStory.stepObjectives
                    : fallback.stepObjectives,
                controlsHint: providedStory.controlsHint || fallback.controlsHint,
                microCues: Array.isArray(providedStory.microCues) && providedStory.microCues.length > 0
                    ? providedStory.microCues
                    : fallback.microCues,
                fullStorySummary: Array.isArray(providedStory.fullStorySummary) && providedStory.fullStorySummary.length > 0
                    ? providedStory.fullStorySummary
                    : fallback.fullStorySummary,
                skyPalette: {
                    ...fallback.skyPalette,
                    ...(providedStory.skyPalette && typeof providedStory.skyPalette === 'object' ? providedStory.skyPalette : {})
                },
                hiddenSpritePos: {
                    ...fallback.hiddenSpritePos,
                    ...(providedStory.hiddenSpritePos && typeof providedStory.hiddenSpritePos === 'object' ? providedStory.hiddenSpritePos : {})
                },
                zones: Array.isArray(providedStory.zones) && providedStory.zones.length > 0
                    ? providedStory.zones
                    : fallback.zones
            };
        }
        return fallback;
    },

    open(slugOrOpts, maybeOpts) {
        if (this.isOpenFlag) {
            this.close();
        }
        let slug = '';
        let opts = {};
        if (typeof slugOrOpts === 'string') {
            slug = slugOrOpts;
            opts = maybeOpts && typeof maybeOpts === 'object' ? { ...maybeOpts } : {};
        } else if (slugOrOpts && typeof slugOrOpts === 'object') {
            opts = { ...slugOrOpts };
            slug = opts.slug || (opts.story && opts.story.slug) || 'journey-to-bethlehem';
        }

        const story = this.resolveStory(slug, opts.story);
        if (!story || story.playable === false) {
            return false;
        }

        this.isOpenFlag = true;
        this.options = opts;
        this.story = story;
        this.checkpointState = (opts.checkpoint && typeof opts.checkpoint === 'object')
            ? { ...opts.checkpoint }
            : (story.checkpoint && typeof story.checkpoint === 'object' ? { ...story.checkpoint } : null);

        if (story.mode === 'five_level' && Array.isArray(story.levels) && story.levels.length > 0) {
            const maxUnlocked = this.checkpointState
                ? Math.max(1, Math.min(story.levels.length, Number(this.checkpointState.highestUnlockedLevel) || 1))
                : 1;
            const requestedLv = Number.isInteger(Number(opts.levelNum)) && Number(opts.levelNum) >= 1
                ? Number(opts.levelNum)
                : (this.checkpointState ? Number(this.checkpointState.currentLevel) || 1 : 1);
            this.levelNum = Math.max(1, Math.min(story.levels.length, opts.allowAnyLevel ? requestedLv : Math.min(maxUnlocked, requestedLv)));
            this.activeLevel = story.levels[this.levelNum - 1] || story.levels[0];
        } else {
            this.levelNum = 1;
            this.activeLevel = null;
        }

        try {
            this.audio.syncFromStorage();
            if (typeof opts.muted === 'boolean') {
                this.audio.setMuted(opts.muted);
            }

            this.resetRunState();
            this.ensureOverlayDOM();
            this.overlayEl.hidden = false;
            this.overlayEl.setAttribute('aria-hidden', 'false');

            this.initRenderer();
            this.buildStoryScene();
            if (this.renderer && this.scene && this.camera) {
                this.renderer.render(this.scene, this.camera);
            }
            this.renderSparkOverlay();
            this.renderHUD();
            this.bindListeners();
            this.startLoop();

            if (opts.openStandingsOnly) {
                void this.openStandingsView();
            }
            return true;
        } catch (err) {
            this.isOpenFlag = false;
            try {
                this.dispose();
            } catch (_disposeErr) {}
            console.error('[StoryRescue]', err);
            throw err;
        }
    },

    close(extra = null) {
        if (!this.isOpenFlag && !this.overlayEl) return;
        const onCloseCb = this.options && typeof this.options.onClose === 'function' ? this.options.onClose : null;
        const openTreasuryCb = extra && extra.openTreasury && this.options && typeof this.options.onOpenTreasury === 'function'
            ? this.options.onOpenTreasury
            : null;
        const resultSnapshot = this.runState.submitResult || null;
        this.isOpenFlag = false;
        this.dispose();
        if (onCloseCb) {
            try {
                onCloseCb(resultSnapshot);
            } catch (_err) {}
        }
        if (openTreasuryCb) {
            try {
                openTreasuryCb();
            } catch (_err) {}
        }
    },

    dispose() {
        this.stopLoop();
        this.unbindListeners();
        this.teardownScene();
        this.disposeRenderer();
        this.audio.dispose();

        this.input.keys.clear();
        this.input.joyPointerId = null;
        this.input.joyX = 0;
        this.input.joyY = 0;

        if (this.overlayEl) {
            if (this.canvasHostEl) this.canvasHostEl.innerHTML = '';
            if (this.hudEl) this.hudEl.innerHTML = '';
            if (this.sparkEl) this.sparkEl.innerHTML = '';
            if (this.cardEl) this.cardEl.innerHTML = '';
            if (this.overlayEl.parentNode) {
                this.overlayEl.parentNode.removeChild(this.overlayEl);
            }
            this.overlayEl = null;
            this.canvasHostEl = null;
            this.hudEl = null;
            this.sparkEl = null;
            this.cardEl = null;
        }
        this.options = {};
        this.story = null;
        this.activeLevel = null;
        this.levelNum = 1;
        this.checkpointState = null;
    },

    resetRunState() {
        const s = this.story;
        const lv = this.activeLevel;
        const rs = this.runState;
        const limitSec = lv ? Math.max(60, Number(lv.timeLimitSeconds) || 240) : (Number(s && s.parSeconds) || 190);
        rs.phase = 'spark';
        rs.summaryReason = 'completed';
        rs.prevPhaseBeforeStandings = 'spark';
        rs.elapsedSec = 0;
        rs.timeLimitSec = limitSec;
        rs.remainingSec = limitSec;
        rs.penaltySec = 0;
        rs.currentScore = 0;
        rs.currentStreak = 0;
        rs.maxStreak = 0;
        rs.echoFirstTryCount = 0;
        rs.echoGatesCleared = 0;
        rs.activeEchoGateIndex = -1;
        rs.echoFeedbackText = '';
        rs.echoFeedbackKind = 'info';
        rs.echoFeedbackTimer = 0;
        rs.hazardCooldown = 0;
        rs.spriteHintCooldown = 2.5;
        rs.completedBeats = 0;
        rs.spriteFound = false;
        rs.microCue = (lv && Array.isArray(lv.checkpoints) && lv.checkpoints[0] && lv.checkpoints[0].cue)
            || (s && Array.isArray(s.microCues) && s.microCues[0])
            || 'Follow the warm path ahead.';
        rs.cueTimer = 6;
        rs.pulseCooldown = 0;
        rs.pulseWaveAge = 99;
        rs.actionLabel = s && s.template === 'gather_multiply'
            ? 'Share'
            : (s && s.template === 'search_shepherd' ? 'Listen' : 'Guide');
        rs.loavesCount = 5;
        rs.fishCount = 2;
        rs.fedClusters = 0;
        rs.totalClusters = 6;
        rs.companionJoined = Boolean(
            (s && s.slug === 'journey-to-bethlehem')
            || (lv && s && s.slug === 'good-samaritan' && lv.levelNum >= 3)
        );
        rs.suppliesCollected = 0;
        rs.totalSupplies = lv ? Math.max(3, Number(lv.collectiblesCount) || 3) : 3;
        rs.innsChecked = 0;
        rs.lostSheepFound = false;
        rs.chimeCooldown = 1.8;
        rs.submitting = false;
        rs.submitResult = null;
        rs.submitError = '';
        rs.offlineQueued = false;
        rs.rankingData = null;
        rs.rankingLoading = false;
        rs.rankingOfflineNote = '';
        rs.storyCardOpen = false;
        rs.fullStoryExpanded = false;
        rs.lastHudSecond = -1;
    },

    ensureOverlayDOM() {
        let el = document.getElementById(STORY_OVERLAY_ID);
        if (!el) {
            el = document.createElement('div');
            el.id = STORY_OVERLAY_ID;
            el.className = 'ksr-overlay';
            el.setAttribute('role', 'dialog');
            el.setAttribute('aria-modal', 'true');
            el.setAttribute('aria-label', 'Koinonia 3D Story Rescue');
            el.innerHTML = `
                <div class="ksr-canvas-host" data-ksr-canvas-host="1"></div>
                <div class="ksr-hud" data-ksr-hud="1"></div>
                <div class="ksr-spark-backdrop" data-ksr-spark="1"></div>
                <div class="ksr-card-backdrop" data-ksr-card="1" hidden></div>
            `;
            document.body.appendChild(el);
        }
        // Guarantee stacking above #emberHavenOverlay (z-index: 12000) even under SWR CSS refresh
        if (el.style) {
            el.style.zIndex = '13300';
        }
        this.overlayEl = el;
        this.canvasHostEl = el.querySelector('[data-ksr-canvas-host]');
        this.hudEl = el.querySelector('[data-ksr-hud]');
        this.sparkEl = el.querySelector('[data-ksr-spark]');
        this.cardEl = el.querySelector('[data-ksr-card]');
    },

    initRenderer() {
        this.disposeRenderer();
        const isEco = String(this.options.graphicsMode || 'standard') === 'eco';
        // Strictly omit preserveDrawingBuffer for 60 FPS mobile GPU hygiene
        const renderer = new THREE.WebGLRenderer({
            antialias: !isEco,
            powerPreference: 'high-performance'
        });
        const maxDpr = isEco ? 1.25 : 2;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.shadowMap.enabled = !isEco;
        if (!isEco) {
            renderer.shadowMap.type = THREE.PCFShadowMap;
        }
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        renderer.outputColorSpace = THREE.SRGBColorSpace;

        this.canvasHostEl.innerHTML = '';
        this.canvasHostEl.appendChild(renderer.domElement);
        this.renderer = renderer;
    },

    disposeRenderer() {
        if (this.renderer) {
            try {
                this.renderer.dispose();
                if (typeof this.renderer.forceContextLoss === 'function') {
                    this.renderer.forceContextLoss();
                }
            } catch (_err) {}
            if (this.renderer.domElement && this.renderer.domElement.parentNode) {
                this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
            }
            this.renderer = null;
        }
    },

    teardownScene() {
        if (this.world && this.world.avatarParts) {
            const parts = this.world.avatarParts;
            if (parts.parent) parts.parent.remove(parts);
            const avatarApi = typeof window !== 'undefined' ? window.KoinoniaAvatar : null;
            if (avatarApi && typeof avatarApi.disposeAvatarParts === 'function') {
                avatarApi.disposeAvatarParts(parts);
            } else {
                disposeObjectTree(parts);
            }
            this.world.avatarParts = null;
        }
        if (this.scene) {
            disposeObjectTree(this.scene);
            this.scene = null;
        }
        this.camera = null;
        this.world = null;
    },

    buildPlayerAvatar(scene, isEco) {
        const playerGroup = new THREE.Group();
        playerGroup.name = 'story-player';
        const avatarApi = typeof window !== 'undefined' ? window.KoinoniaAvatar : null;
        const savedAvatarConfig = avatarApi && typeof avatarApi.sanitize === 'function'
            ? avatarApi.sanitize(this.options.avatarConfig || null)
            : (this.options.avatarConfig || { robeColor: 'ember-orange', hairStyle: 'short', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'none' });

        let avatarParts = null;
        if (avatarApi && typeof avatarApi.buildAvatarParts === 'function') {
            avatarParts = avatarApi.buildAvatarParts(THREE, savedAvatarConfig, {
                castShadow: !isEco,
                receiveShadow: false,
                scale: 1.65
            });
            avatarParts.position.set(0, 0.02, 0);
            playerGroup.add(avatarParts);
        } else {
            const cloak = new THREE.Mesh(
                new THREE.ConeGeometry(0.46, 1.25, 7),
                new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.78, flatShading: true })
            );
            cloak.position.y = 0.65;
            playerGroup.add(cloak);
            const head = new THREE.Mesh(
                new THREE.SphereGeometry(0.24, 10, 8),
                new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.7 })
            );
            head.position.y = 1.42;
            playerGroup.add(head);
        }

        // Mirror story lantern to opposite side whenever right-hand prop or back-shoulder guitar is equipped
        const staffGroup = new THREE.Group();
        staffGroup.name = 'story-lantern-staff';
        const mirrorStaffSide = Boolean(
            savedAvatarConfig
            && (savedAvatarConfig.accessory === 'pilgrim-staff'
                || savedAvatarConfig.accessory === 'lantern'
                || savedAvatarConfig.accessory === 'compass'
                || savedAvatarConfig.accessory === 'guitar')
        );
        staffGroup.position.set(mirrorStaffSide ? -0.48 : 0.48, 0.88, 0.2);

        const stick = new THREE.Mesh(
            new THREE.CylinderGeometry(0.035, 0.042, 1.65, 6),
            new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.88 })
        );
        staffGroup.add(stick);

        const lanternBulb = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.16, 0),
            new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
        );
        lanternBulb.position.set(0, 0.66, 0.18);
        staffGroup.add(lanternBulb);

        const lanternLight = new THREE.PointLight(0xffb85c, 2.2, 12);
        lanternLight.position.set(0, 0.72, 0.22);
        staffGroup.add(lanternLight);

        playerGroup.add(staffGroup);

        // Soft pulse ring under feet
        const pulseRing = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.92, 28),
            new THREE.MeshBasicMaterial({
                color: 0xfde047,
                transparent: true,
                opacity: 0,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        pulseRing.rotation.x = -Math.PI / 2;
        pulseRing.position.y = 0.09;
        playerGroup.add(pulseRing);

        scene.add(playerGroup);
        return { playerGroup, avatarParts, staffGroup, lanternLight, pulseRing };
    },

    buildStoryScene() {
        this.teardownScene();
        const story = this.story;
        const lv = this.activeLevel;
        const isFiveLevel = this.isFiveLevelMode();
        const isEco = String(this.options.graphicsMode || 'standard') === 'eco';
        const isRestMode = Boolean(this.options.isRestMode);
        const basePalette = story.skyPalette || {};
        const palette = isFiveLevel && lv && lv.skyStart
            ? { ...basePalette, ...lv.skyStart }
            : basePalette;

        const scene = new THREE.Scene();
        const fogHex = isRestMode ? '#141937' : (palette.fogColor || '#1e293b');
        const fogDensity = isFiveLevel
            ? (isEco ? 0.008 : 0.010)
            : (isEco ? (palette.fogDensity || 0.015) * 0.8 : (palette.fogDensity || 0.015));
        scene.fog = new THREE.FogExp2(new THREE.Color(fogHex), fogDensity);

        const aspect = Math.max(0.4, window.innerWidth / Math.max(1, window.innerHeight));
        const camera = new THREE.PerspectiveCamera(50, aspect, 0.2, isFiveLevel ? 240 : 180);

        // Sky dome
        scene.add(createGradientSkyDome(palette, isRestMode));

        // Warm low-poly lighting
        const hemi = new THREE.HemisphereLight(
            isRestMode ? 0x6366f1 : 0xfff3d6,
            0x2d241c,
            isRestMode ? 0.65 : 0.92
        );
        scene.add(hemi);

        const dir = new THREE.DirectionalLight(isRestMode ? 0x93c5fd : 0xffdf9e, isRestMode ? 0.7 : 1.05);
        dir.position.set(16, 28, 12);
        if (!isEco) {
            dir.castShadow = true;
            dir.shadow.mapSize.width = 512;
            dir.shadow.mapSize.height = 512;
            dir.shadow.camera.near = 2;
            dir.shadow.camera.far = 90;
            dir.shadow.camera.left = -28;
            dir.shadow.camera.right = 28;
            dir.shadow.camera.top = 28;
            dir.shadow.camera.bottom = -48;
        }
        scene.add(dir);

        // Ground terrain
        const trailLen = isFiveLevel ? Math.max(96, Number(lv.trailLengthUnits) || 120) : 44;
        const groundMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(palette.groundColor || '#4d6b47'),
            roughness: 0.94,
            flatShading: true
        });
        const ground = isFiveLevel
            ? new THREE.Mesh(new THREE.BoxGeometry(116, 0.2, trailLen + 70), groundMat)
            : new THREE.Mesh(new THREE.CircleGeometry(62, 32), groundMat);
        if (isFiveLevel) {
            ground.position.set(0, -0.1, 6 - trailLen * 0.5);
        } else {
            ground.rotation.x = -Math.PI / 2;
            ground.position.set(0, 0, -16);
        }
        ground.receiveShadow = !isEco;
        scene.add(ground);

        // Instanced environmental props for single-stage stories (5-level builder places its own trail-aligned props)
        if (!isFiveLevel) {
            const treeCount = isEco ? 18 : 34;
            const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.5, 5);
            const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.9 });
            const crownGeo = new THREE.DodecahedronGeometry(0.95, 0);
            const crownMat = new THREE.MeshStandardMaterial({
                color: story.slug === 'good-samaritan' ? 0x8b6b43 : 0x3b6e4c,
                roughness: 0.88,
                flatShading: true
            });
            const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
            const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
            for (let i = 0; i < treeCount; i += 1) {
                const side = i % 2 === 0 ? -1 : 1;
                const ringR = 12 + ((i * 7) % 16);
                const zPos = 4 - (i * 1.45);
                const xPos = side * (ringR * 0.65 + ((i * 3) % 5));
                const sc = 0.8 + ((i * 13) % 5) * 0.14;
                _tmpDummy.position.set(xPos, 0.75 * sc, zPos);
                _tmpDummy.rotation.set(0, i * 0.9, 0);
                _tmpDummy.scale.set(sc, sc, sc);
                _tmpDummy.updateMatrix();
                trunks.setMatrixAt(i, _tmpDummy.matrix);

                _tmpDummy.position.set(xPos, 1.85 * sc, zPos);
                _tmpDummy.scale.set(sc * 1.1, sc * 0.95, sc * 1.1);
                _tmpDummy.updateMatrix();
                crowns.setMatrixAt(i, _tmpDummy.matrix);
            }
            trunks.instanceMatrix.needsUpdate = true;
            crowns.instanceMatrix.needsUpdate = true;
            scene.add(trunks);
            scene.add(crowns);
        }

        // Player with live KoinoniaAvatar
        const player = this.buildPlayerAvatar(scene, isEco);
        player.playerGroup.position.set(0, 0, 5.5);

        // Directional Path Beacon Arrow (floating gently above/ahead of player toward active objective)
        const beaconGroup = new THREE.Group();
        const beaconCone = new THREE.Mesh(
            new THREE.ConeGeometry(0.24, 0.68, 6),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.88 })
        );
        beaconCone.rotation.x = Math.PI / 2;
        beaconGroup.add(beaconCone);
        beaconGroup.position.set(0, 2.3, 5.5);
        scene.add(beaconGroup);

        // Bright Vertical Golden Beacon Pillar + Pulsing Target Ring at active objective
        const targetBeaconGroup = new THREE.Group();
        targetBeaconGroup.name = 'story-target-beacon';
        const beamOuter = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.56, 13.5, 10, 1, true),
            new THREE.MeshBasicMaterial({
                color: 0xfde047,
                transparent: true,
                opacity: 0.30,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        beamOuter.position.y = 6.75;
        targetBeaconGroup.add(beamOuter);

        const beamCore = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.16, 12.8, 8, 1, true),
            new THREE.MeshBasicMaterial({
                color: 0xfef9c3,
                transparent: true,
                opacity: 0.58,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        beamCore.position.y = 6.4;
        targetBeaconGroup.add(beamCore);

        const targetBaseRing = new THREE.Mesh(
            new THREE.RingGeometry(0.95, 1.48, 28),
            new THREE.MeshBasicMaterial({
                color: 0xfde047,
                transparent: true,
                opacity: 0.86,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        targetBaseRing.rotation.x = -Math.PI / 2;
        targetBaseRing.position.y = 0.11;
        targetBeaconGroup.add(targetBaseRing);

        const targetCrown = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.42, 0),
            new THREE.MeshBasicMaterial({ color: 0xfef08a })
        );
        targetCrown.position.y = 3.6;
        targetBeaconGroup.add(targetCrown);
        scene.add(targetBeaconGroup);

        // Glowing golden path rings guiding the player toward the active objective (zero per-frame allocations)
        const pathRings = [];
        const pathRingGeo = new THREE.RingGeometry(0.26, 0.42, 16);
        for (let i = 0; i < 3; i += 1) {
            const rMat = new THREE.MeshBasicMaterial({
                color: 0xfde047,
                transparent: true,
                opacity: 0.52,
                side: THREE.DoubleSide,
                depthWrite: false
            });
            const rMesh = new THREE.Mesh(pathRingGeo, rMat);
            rMesh.rotation.x = -Math.PI / 2;
            rMesh.position.y = 0.1;
            scene.add(rMesh);
            pathRings.push(rMesh);
        }

        // Hidden Ember Sprite (Silver stamp Easter egg in side alcove)
        const sp = (isFiveLevel && lv && lv.hiddenSpritePos)
            ? lv.hiddenSpritePos
            : (story.hiddenSpritePos || { x: -11, y: 1.15, z: -15 });
        const spriteGroup = new THREE.Group();
        spriteGroup.position.set(sp.x, sp.y || 1.15, sp.z);
        const spriteCore = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.42, 0),
            new THREE.MeshBasicMaterial({ color: 0xfef08a })
        );
        const spriteHalo = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.95, 22),
            new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
        );
        spriteHalo.rotation.x = -Math.PI / 2;
        spriteHalo.position.y = -0.95;
        spriteGroup.add(spriteCore);
        spriteGroup.add(spriteHalo);
        scene.add(spriteGroup);

        // Build template-specific props, checkpoints, and mechanics
        const world = {
            template: story.template,
            slug: story.slug,
            isFiveLevel,
            trailLen,
            curveSeed: isFiveLevel ? ((lv.levelNum - 1) * 0.9 + (story.slug === 'good-samaritan' ? 1.4 : 0)) : 0,
            goalZ: isFiveLevel ? (6 - trailLen) : -36,
            fogStartHex: isRestMode ? '#141937' : ((lv && lv.skyStart && lv.skyStart.fogColor) || fogHex),
            fogEndHex: isRestMode ? '#1A1F4A' : ((lv && lv.skyEnd && lv.skyEnd.fogColor) || fogHex),
            dirLight: dir,
            playerGroup: player.playerGroup,
            avatarParts: player.avatarParts,
            staffGroup: player.staffGroup,
            lanternLight: player.lanternLight,
            pulseRing: player.pulseRing,
            beaconGroup,
            targetBeaconGroup,
            targetBaseRing,
            targetCrown,
            beamOuter,
            pathRings,
            spriteGroup,
            spriteHalo,
            spriteCollected: false,
            activeTarget: new THREE.Vector3(0, 0, -8),
            // Template-specific collections
            collectibles: [],
            inns: [],
            goalMarker: null,
            dawnFlareMesh: null,
            companionGroup: null,
            detourGems: [],
            hazards: [],
            echoGates: [],
            checkpointArches: [],
            sheepInstanced: null,
            sheepBaseData: [],
            lostSheepGroup: null,
            chimeRing: null,
            chimeRingAge: 0,
            crowdClusters: [],
            orbitBreadGroup: null,
            twelveBasketsGroup: null,
            bounds: isFiveLevel
                ? { minX: -28, maxX: 28, minZ: 6 - trailLen - 6, maxZ: 12 }
                : { minX: -22, maxX: 22, minZ: -42, maxZ: 12 }
        };

        if (isFiveLevel) {
            this.populateFiveLevelTrailScene(scene, world, story, lv, isEco);
        } else if (story.template === 'escort_mercy') {
            this.populateEscortMercyScene(scene, world, story);
        } else if (story.template === 'search_shepherd') {
            this.populateSearchShepherdScene(scene, world, story, isEco);
        } else if (story.template === 'gather_multiply') {
            this.populateGatherMultiplyScene(scene, world, story);
        }

        // Position vertical beacon & path rings immediately for Frame 1 clarity
        if (world.targetBeaconGroup) {
            world.targetBeaconGroup.position.set(world.activeTarget.x, 0, world.activeTarget.z);
        }

        // Initial camera behind player
        camera.position.set(0, 8.8, 15.2);
        camera.lookAt(0, 1.1, 2.0);

        this.scene = scene;
        this.camera = camera;
        this.world = world;
    },

    populateFiveLevelTrailScene(scene, world, story, lv, isEco) {
        const isBethlehem = story.slug === 'journey-to-bethlehem';
        const trailLen = world.trailLen;
        const curveSeed = world.curveSeed;
        const goalZ = world.goalZ;

        // 1. Instanced parametric S-curve winding road slabs (1 draw call!)
        const slabStep = 2.6;
        const slabCount = Math.ceil(trailLen / slabStep) + 3;
        const slabGeo = new THREE.BoxGeometry(5.6, 0.1, 3.3);
        const slabMat = new THREE.MeshStandardMaterial({
            color: isBethlehem ? 0x6b6052 : 0xc29563,
            roughness: 0.94
        });
        const roadInstanced = new THREE.InstancedMesh(slabGeo, slabMat, slabCount);
        for (let i = 0; i < slabCount; i += 1) {
            const z = 7 - i * slabStep;
            const cx = getTrailCenterX(z, trailLen, curveSeed);
            const nextCx = getTrailCenterX(z - slabStep, trailLen, curveSeed);
            const yaw = Math.atan2(nextCx - cx, -slabStep);
            _tmpDummy.position.set(cx, 0.04, z);
            _tmpDummy.rotation.set(0, yaw, 0);
            _tmpDummy.scale.set(1, 1, 1);
            _tmpDummy.updateMatrix();
            roadInstanced.setMatrixAt(i, _tmpDummy.matrix);
        }
        roadInstanced.instanceMatrix.needsUpdate = true;
        scene.add(roadInstanced);

        // 2. Instanced olive/pine trees & canyon boulders framing the winding S-curve trail
        const propCount = isEco ? 36 : 72;
        const trunkGeo = new THREE.CylinderGeometry(0.15, 0.24, 1.7, 5);
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.9 });
        const crownGeo = new THREE.DodecahedronGeometry(1.05, 0);
        const crownMat = new THREE.MeshStandardMaterial({
            color: isBethlehem ? 0x3b6e4c : 0x9a6b44,
            roughness: 0.88,
            flatShading: true
        });
        const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, propCount);
        const crowns = new THREE.InstancedMesh(crownGeo, crownMat, propCount);
        const rockGeo = new THREE.DodecahedronGeometry(1.35, 0);
        const rockMat = new THREE.MeshStandardMaterial({
            color: isBethlehem ? 0x64748b : 0xa1623d,
            roughness: 0.92,
            flatShading: true
        });
        const rockCount = isEco ? 24 : 46;
        const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);

        for (let i = 0; i < propCount; i += 1) {
            const frac = (i + 0.5) / propCount;
            const z = 6 - frac * trailLen;
            const side = i % 2 === 0 ? -1 : 1;
            const cx = getTrailCenterX(z, trailLen, curveSeed);
            const offset = 7.6 + ((i * 5) % 9);
            const sc = 0.85 + ((i * 11) % 5) * 0.16;
            _tmpDummy.position.set(cx + side * offset, 0.85 * sc, z);
            _tmpDummy.rotation.set(0, i * 0.7, 0);
            _tmpDummy.scale.set(sc, sc, sc);
            _tmpDummy.updateMatrix();
            trunks.setMatrixAt(i, _tmpDummy.matrix);

            _tmpDummy.position.set(cx + side * offset, 2.05 * sc, z);
            _tmpDummy.scale.set(sc * 1.15, sc * 0.95, sc * 1.15);
            _tmpDummy.updateMatrix();
            crowns.setMatrixAt(i, _tmpDummy.matrix);
        }
        trunks.instanceMatrix.needsUpdate = true;
        crowns.instanceMatrix.needsUpdate = true;
        scene.add(trunks);
        scene.add(crowns);

        for (let i = 0; i < rockCount; i += 1) {
            const frac = (i + 0.3) / rockCount;
            const z = 4 - frac * trailLen;
            const side = i % 2 === 0 ? 1 : -1;
            const cx = getTrailCenterX(z, trailLen, curveSeed);
            const offset = 6.2 + ((i * 7) % 12);
            const sc = 0.7 + ((i * 9) % 5) * 0.25;
            _tmpDummy.position.set(cx + side * offset, 0.65 * sc, z);
            _tmpDummy.rotation.set(0, i * 1.1, 0);
            _tmpDummy.scale.set(sc * 1.3, sc * 0.9, sc);
            _tmpDummy.updateMatrix();
            rocks.setMatrixAt(i, _tmpDummy.matrix);
        }
        rocks.instanceMatrix.needsUpdate = true;
        scene.add(rocks);

        // 3. Place Hidden Ember Sprite inside a clear, discoverable side alcove along the S-curve
        const spriteFrac = 0.48 + ((lv.levelNum % 2) * 0.08);
        const spriteZ = 6 - trailLen * spriteFrac;
        const spriteSide = lv.levelNum % 2 === 1 ? -1 : 1;
        const spriteX = Math.max(-22, Math.min(22, getTrailCenterX(spriteZ, trailLen, curveSeed) + spriteSide * 10.5));
        if (world.spriteGroup) {
            world.spriteGroup.position.set(spriteX, 1.15, spriteZ);
        }
        const alcoveGroup = new THREE.Group();
        alcoveGroup.position.set(spriteX, 0, spriteZ);
        const pillarMat = new THREE.MeshStandardMaterial({ color: isBethlehem ? 0x7c6a58 : 0xb45309, roughness: 0.88 });
        const leftPil = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 2.6, 6), pillarMat);
        leftPil.position.set(-1.7, 1.3, -0.8);
        const rightPil = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 2.6, 6), pillarMat);
        rightPil.position.set(1.7, 1.3, -0.8);
        const alcoveGlow = new THREE.Mesh(
            new THREE.RingGeometry(1.4, 2.1, 24),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false })
        );
        alcoveGlow.rotation.x = -Math.PI / 2;
        alcoveGlow.position.y = 0.08;
        alcoveGroup.add(leftPil, rightPil, alcoveGlow);
        scene.add(alcoveGroup);

        // 4. Companion (Mary & Joseph in Bethlehem; Wounded Neighbor in Good Samaritan)
        const companion = new THREE.Group();
        const compRobe = new THREE.Mesh(
            new THREE.ConeGeometry(0.42, 1.18, 7),
            new THREE.MeshStandardMaterial({ color: isBethlehem ? 0x2563eb : 0x94a3b8, roughness: 0.78, flatShading: true })
        );
        compRobe.position.y = 0.6;
        companion.add(compRobe);
        const compHead = new THREE.Mesh(
            new THREE.SphereGeometry(0.22, 8, 7),
            new THREE.MeshStandardMaterial({ color: 0xe2b48b, roughness: 0.7 })
        );
        compHead.position.y = 1.34;
        companion.add(compHead);
        const compHalo = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.75, 20),
            new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
        );
        compHalo.rotation.x = -Math.PI / 2;
        compHalo.position.y = 0.07;
        companion.add(compHalo);
        if (isBethlehem) {
            const joseph = new THREE.Mesh(
                new THREE.ConeGeometry(0.38, 1.22, 7),
                new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82, flatShading: true })
            );
            joseph.position.set(0.76, 0.62, 0.25);
            companion.add(joseph);
            const jHead = new THREE.Mesh(
                new THREE.SphereGeometry(0.21, 8, 7),
                new THREE.MeshStandardMaterial({ color: 0xd99b6c, roughness: 0.7 })
            );
            jHead.position.set(0.76, 1.36, 0.25);
            companion.add(jHead);
            companion.position.set(-1.1, 0, 4.4);
        } else if (lv.levelNum >= 3) {
            companion.position.set(-1.1, 0, 4.4);
        } else {
            const meetZ = 6 - trailLen * 0.14;
            companion.position.set(getTrailCenterX(meetZ, trailLen, curveSeed) + 1.8, 0, meetZ);
        }
        scene.add(companion);
        world.companionGroup = companion;

        // 5. Supplies / Warmth Embers spaced along the winding trail
        const itemCount = Math.max(3, Number(lv.collectiblesCount) || 3);
        const itemMat = new THREE.MeshStandardMaterial({
            color: isBethlehem ? 0xf97316 : 0x38bdf8,
            emissive: isBethlehem ? 0xea580c : 0x0284c7,
            emissiveIntensity: 0.65,
            roughness: 0.3
        });
        for (let i = 0; i < itemCount; i += 1) {
            const frac = 0.12 + (i / itemCount) * 0.76;
            const z = 6 - trailLen * frac;
            const cx = getTrailCenterX(z, trailLen, curveSeed);
            const x = cx + (i % 2 === 0 ? -1.9 : 1.9);
            const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), itemMat);
            mesh.position.set(x, 0.92, z);
            scene.add(mesh);
            world.collectibles.push({ mesh, collected: false, x, z });
        }

        // 6. Optional tempting shortcut coins (Lv 2)
        if (lv.hasDetourCoins) {
            const gemMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
            const detFracs = [0.24, 0.54, 0.72];
            for (let i = 0; i < detFracs.length; i += 1) {
                const z = 6 - trailLen * detFracs[i];
                const x = getTrailCenterX(z, trailLen, curveSeed) + (i % 2 === 0 ? 7.4 : -7.4);
                const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), gemMat);
                gem.position.set(x, 0.95, z);
                scene.add(gem);
                world.detourGems.push({ mesh: gem, collected: false, x, z });
            }
        }

        // 7. Closed glowing inns along town road (Bethlehem Lv 3 & Lv 5)
        if (lv.hasClosedInns) {
            const innFracs = [0.22, 0.46, 0.68];
            for (let i = 0; i < innFracs.length; i += 1) {
                const z = 6 - trailLen * innFracs[i];
                const side = i % 2 === 0 ? -1 : 1;
                const x = getTrailCenterX(z, trailLen, curveSeed) + side * 6.2;
                const inn = new THREE.Group();
                const body = new THREE.Mesh(
                    new THREE.BoxGeometry(3.6, 2.6, 3.0),
                    new THREE.MeshStandardMaterial({ color: 0x8a6d4b, roughness: 0.86 })
                );
                body.position.y = 1.3;
                inn.add(body);
                const door = new THREE.Mesh(
                    new THREE.BoxGeometry(0.95, 1.6, 0.14),
                    new THREE.MeshStandardMaterial({ color: 0x451a03, emissive: 0xf59e0b, emissiveIntensity: 0.45 })
                );
                door.position.set(0, 0.8, 1.52);
                inn.add(door);
                inn.position.set(x, 0, z);
                inn.rotation.y = side < 0 ? 0.55 : -0.55;
                scene.add(inn);
                world.inns.push({ group: inn, checked: false, x, z });
            }
        }

        // 8. Glowing Checkpoint Arches (Beats 1 & 2 along the trail)
        const checkpoints = Array.isArray(lv.checkpoints) ? lv.checkpoints : [];
        for (let i = 0; i < Math.min(2, checkpoints.length); i += 1) {
            const cp = checkpoints[i];
            const z = 6 - trailLen * (cp.progressFrac || (i === 0 ? 0.30 : 0.65));
            const cx = getTrailCenterX(z, trailLen, curveSeed);
            const arch = new THREE.Group();
            const archMat = new THREE.MeshStandardMaterial({
                color: 0xf59e0b,
                emissive: 0xd97706,
                emissiveIntensity: 0.35,
                roughness: 0.5
            });
            const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.4, 8), archMat);
            pL.position.set(-3.1, 1.7, 0);
            const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.4, 8), archMat);
            pR.position.set(3.1, 1.7, 0);
            const topBar = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.28, 0.32), archMat);
            topBar.position.set(0, 3.4, 0);
            arch.add(pL, pR, topBar);
            arch.position.set(cx, 0, z);
            scene.add(arch);
            world.checkpointArches.push({ index: i + 1, group: arch, mat: archMat, x: cx, z, reached: false, cue: cp.cue });
        }

        // 9. Multi-Lane 3D Echo Gates spanning the trail
        const laneColors = [0xf59e0b, 0x38bdf8, 0x34d399];
        const gates = Array.isArray(lv.echoGates) ? lv.echoGates : [];
        for (let i = 0; i < gates.length; i += 1) {
            const g = gates[i];
            const z = 6 - trailLen * (g.progressFrac || 0.55);
            const cx = getTrailCenterX(z, trailLen, curveSeed);
            const choiceCount = Math.max(2, Math.min(3, Array.isArray(g.choices) ? g.choices.length : 2));
            const laneWidth = 3.4;
            const totalW = choiceCount * laneWidth;
            const gateGroup = new THREE.Group();
            gateGroup.position.set(cx, 0, z);

            const laneMeshes = [];
            for (let cIdx = 0; cIdx < choiceCount; cIdx += 1) {
                const lx = -totalW / 2 + laneWidth * (cIdx + 0.5);
                const lColor = laneColors[cIdx % laneColors.length];
                const lMat = new THREE.MeshStandardMaterial({
                    color: lColor,
                    emissive: lColor,
                    emissiveIntensity: 0.42,
                    roughness: 0.4
                });
                const leftPost = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 3.6, 7), lMat);
                leftPost.position.set(lx - laneWidth * 0.45, 1.8, 0);
                const rightPost = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 3.6, 7), lMat);
                rightPost.position.set(lx + laneWidth * 0.45, 1.8, 0);
                const lintel = new THREE.Mesh(new THREE.BoxGeometry(laneWidth * 0.92, 0.34, 0.38), lMat);
                lintel.position.set(lx, 3.65, 0);
                const strip = new THREE.Mesh(
                    new THREE.BoxGeometry(laneWidth * 0.82, 0.08, 1.4),
                    new THREE.MeshBasicMaterial({ color: lColor, transparent: true, opacity: 0.58 })
                );
                strip.position.set(lx, 0.08, 0);
                gateGroup.add(leftPost, rightPost, lintel, strip);
                laneMeshes.push({ lMat, strip, lx });
            }

            const flareRing = new THREE.Mesh(
                new THREE.RingGeometry(1.2, 2.2, 24),
                new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
            );
            flareRing.rotation.x = -Math.PI / 2;
            flareRing.position.set(0, 0.14, 0);
            gateGroup.add(flareRing);

            scene.add(gateGroup);
            world.echoGates.push({
                index: i,
                data: g,
                group: gateGroup,
                laneMeshes,
                flareRing,
                flareAge: 99,
                x: cx,
                z,
                laneWidth,
                choiceCount,
                cleared: false,
                hadWrongAttempt: false
            });
        }

        // 10. Escalating Hazards (wind gusts, sweeping night-watch beams, patrolling shadow waves)
        const hazardTypes = Array.isArray(lv.hazardTypes) && lv.hazardTypes.length > 0
            ? lv.hazardTypes
            : ['wind_gust'];
        const hazardCount = Math.max(1, Number(lv.hazardsCount) || hazardTypes.length);
        for (let i = 0; i < hazardCount; i += 1) {
            const hType = hazardTypes[i % hazardTypes.length];
            const frac = 0.18 + ((i + 0.5) / hazardCount) * 0.68;
            const z = 6 - trailLen * frac;
            const cx = getTrailCenterX(z, trailLen, curveSeed);
            const hGroup = new THREE.Group();
            let radius = 1.65;

            if (hType === 'watch_beam') {
                const tower = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.28, 0.36, 3.8, 7),
                    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 })
                );
                tower.position.set(0, 1.9, 0);
                const beam = new THREE.Mesh(
                    new THREE.BoxGeometry(5.8, 0.25, 0.9),
                    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.55 })
                );
                beam.position.set(0, 0.35, 0);
                hGroup.add(tower, beam);
                radius = 2.1;
            } else if (hType === 'shadow_wave') {
                const wave = new THREE.Mesh(
                    new THREE.TorusGeometry(1.45, 0.32, 8, 20),
                    new THREE.MeshBasicMaterial({ color: 0x6366f1, transparent: true, opacity: 0.62 })
                );
                wave.rotation.x = Math.PI / 2;
                wave.position.y = 0.7;
                const core = new THREE.Mesh(
                    new THREE.OctahedronGeometry(0.55, 0),
                    new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.75 })
                );
                core.position.y = 1.1;
                hGroup.add(wave, core);
                radius = 1.85;
            } else {
                const swirl = new THREE.Mesh(
                    new THREE.TorusGeometry(1.3, 0.24, 7, 18),
                    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.55 })
                );
                swirl.rotation.x = Math.PI / 2;
                swirl.position.y = 0.85;
                const gustCone = new THREE.Mesh(
                    new THREE.ConeGeometry(0.85, 2.0, 8),
                    new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.4 })
                );
                gustCone.position.y = 1.1;
                hGroup.add(swirl, gustCone);
                radius = 1.7;
            }

            hGroup.position.set(cx, 0, z);
            scene.add(hGroup);
            world.hazards.push({
                type: hType,
                group: hGroup,
                baseX: cx,
                z,
                amp: hType === 'watch_beam' ? 3.2 : 4.2,
                speed: 1.15 + lv.levelNum * 0.16 + (i % 3) * 0.2,
                phase: i * 1.6,
                radius
            });
        }

        // 11. Destination Sanctuary (Bethlehem Stable + Bright Star + Lv 5 Dawn Flare OR Jericho Sunrise Inn)
        const goalX = getTrailCenterX(goalZ, trailLen, curveSeed);
        const goal = new THREE.Group();
        goal.position.set(goalX, 0, goalZ);

        const shelterBody = new THREE.Mesh(
            new THREE.BoxGeometry(5.6, 3.0, 4.0),
            new THREE.MeshStandardMaterial({ color: isBethlehem ? 0x6b4423 : 0xb48a5a, roughness: 0.86 })
        );
        shelterBody.position.y = 1.5;
        goal.add(shelterBody);

        const roof = new THREE.Mesh(
            new THREE.ConeGeometry(4.5, 2.0, 4),
            new THREE.MeshStandardMaterial({ color: isBethlehem ? 0x452b14 : 0x92400e, roughness: 0.9 })
        );
        roof.position.y = 3.8;
        roof.rotation.y = Math.PI / 4;
        goal.add(roof);

        const warmGlow = new THREE.PointLight(0xfde047, 3.4, 22);
        warmGlow.position.set(0, 2.4, 2.4);
        goal.add(warmGlow);

        const goalRing = new THREE.Mesh(
            new THREE.RingGeometry(2.6, 3.4, 28),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
        );
        goalRing.rotation.x = -Math.PI / 2;
        goalRing.position.set(0, 0.09, 2.4);
        goal.add(goalRing);

        if (isBethlehem) {
            const star = new THREE.Mesh(
                new THREE.OctahedronGeometry(lv.levelNum === 5 ? 1.2 : 0.88, 0),
                new THREE.MeshBasicMaterial({ color: 0xfef08a })
            );
            star.position.set(0, 8.2, 0);
            goal.add(star);
        }

        if (lv.hasDawnFlare || lv.levelNum === 5) {
            const dawnBeam = new THREE.Mesh(
                new THREE.CylinderGeometry(0.6, 2.8, 22, 12, 1, true),
                new THREE.MeshBasicMaterial({
                    color: 0xfef08a,
                    transparent: true,
                    opacity: 0.24,
                    side: THREE.DoubleSide,
                    depthWrite: false
                })
            );
            dawnBeam.position.set(0, 11, 0);
            goal.add(dawnBeam);
            world.dawnFlareMesh = dawnBeam;
        }

        scene.add(goal);
        world.goalMarker = goal;
        world.goalX = goalX;
        const firstTarget = world.collectibles[0] || { x: goalX, z: goalZ };
        world.activeTarget.set(
            !this.runState.companionJoined && world.companionGroup ? world.companionGroup.position.x : firstTarget.x,
            0,
            !this.runState.companionJoined && world.companionGroup ? world.companionGroup.position.z : firstTarget.z
        );
    },

    populateEscortMercyScene(scene, world, story) {
        const isBethlehem = story.slug === 'journey-to-bethlehem';

        // Warm winding path slabs from z = 6 to z = -36
        const pathGeo = new THREE.BoxGeometry(3.4, 0.08, 44);
        const pathMat = new THREE.MeshStandardMaterial({
            color: isBethlehem ? 0x6b6052 : 0xc29563,
            roughness: 0.95
        });
        const pathMesh = new THREE.Mesh(pathGeo, pathMat);
        pathMesh.position.set(0, 0.02, -15);
        scene.add(pathMesh);

        // Companion (Mary & Joseph in Bethlehem; Wounded Traveler waiting at Zone 1 in Good Samaritan)
        const companion = new THREE.Group();
        const compRobe = new THREE.Mesh(
            new THREE.ConeGeometry(0.42, 1.15, 7),
            new THREE.MeshStandardMaterial({ color: isBethlehem ? 0x2563eb : 0x94a3b8, roughness: 0.78, flatShading: true })
        );
        compRobe.position.y = 0.6;
        companion.add(compRobe);
        const compHead = new THREE.Mesh(
            new THREE.SphereGeometry(0.22, 8, 7),
            new THREE.MeshStandardMaterial({ color: 0xe2b48b, roughness: 0.7 })
        );
        compHead.position.y = 1.32;
        companion.add(compHead);
        const compHalo = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.75, 20),
            new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
        );
        compHalo.rotation.x = -Math.PI / 2;
        compHalo.position.y = 0.07;
        companion.add(compHalo);

        if (isBethlehem) {
            // Second companion silhouette beside Mary
            const joseph = new THREE.Mesh(
                new THREE.ConeGeometry(0.38, 1.2, 7),
                new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82, flatShading: true })
            );
            joseph.position.set(0.75, 0.62, 0.25);
            companion.add(joseph);
            const jHead = new THREE.Mesh(
                new THREE.SphereGeometry(0.21, 8, 7),
                new THREE.MeshStandardMaterial({ color: 0xd99b6c, roughness: 0.7 })
            );
            jHead.position.set(0.75, 1.35, 0.25);
            companion.add(jHead);
            companion.position.set(-1.1, 0, 4.4);
        } else {
            // Wounded traveler resting on roadside at Zone 1 (z = -8)
            companion.position.set(1.6, 0, -8.0);
        }
        scene.add(companion);
        world.companionGroup = companion;

        // Collectibles (Warmth embers in Bethlehem; Oil & Water jars in Good Samaritan)
        const supplyCoords = isBethlehem
            ? [{ x: -1.8, z: -5.5 }, { x: 2.2, z: -13.5 }, { x: -1.5, z: -25.0 }]
            : [{ x: -2.4, z: -14.5 }, { x: 2.2, z: -21.0 }, { x: -1.6, z: -27.5 }];

        const itemMat = new THREE.MeshStandardMaterial({
            color: isBethlehem ? 0xf97316 : 0x38bdf8,
            emissive: isBethlehem ? 0xea580c : 0x0284c7,
            emissiveIntensity: 0.65,
            roughness: 0.3
        });
        for (let i = 0; i < supplyCoords.length; i += 1) {
            const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), itemMat);
            mesh.position.set(supplyCoords[i].x, 0.9, supplyCoords[i].z);
            scene.add(mesh);
            world.collectibles.push({ mesh, collected: false, x: supplyCoords[i].x, z: supplyCoords[i].z });
        }

        // Optional tempting speed/gem detours off the side of the road (teaches slowing down vs rushing)
        const gemMat = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
        const gemCoords = [{ x: 8.5, z: -9.5 }, { x: -8.5, z: -23.0 }];
        for (let i = 0; i < gemCoords.length; i += 1) {
            const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), gemMat);
            gem.position.set(gemCoords[i].x, 0.9, gemCoords[i].z);
            scene.add(gem);
            world.detourGems.push({ mesh: gem, collected: false, x: gemCoords[i].x, z: gemCoords[i].z });
        }

        // Closed glowing Inns along Zone 2 for Bethlehem
        if (isBethlehem) {
            const innCoords = [{ x: -5.2, z: -18.5 }, { x: 5.2, z: -24.5 }];
            for (let i = 0; i < innCoords.length; i += 1) {
                const inn = new THREE.Group();
                const body = new THREE.Mesh(
                    new THREE.BoxGeometry(3.4, 2.4, 2.8),
                    new THREE.MeshStandardMaterial({ color: 0x8a6d4b, roughness: 0.85 })
                );
                body.position.y = 1.2;
                inn.add(body);
                const door = new THREE.Mesh(
                    new THREE.BoxGeometry(0.9, 1.5, 0.14),
                    new THREE.MeshStandardMaterial({ color: 0x451a03, emissive: 0xd97706, emissiveIntensity: 0.35 })
                );
                door.position.set(0, 0.75, 1.42);
                inn.add(door);
                inn.position.set(innCoords[i].x, 0, innCoords[i].z);
                inn.rotation.y = innCoords[i].x < 0 ? 0.5 : -0.5;
                scene.add(inn);
                world.inns.push({ group: inn, checked: false, x: innCoords[i].x, z: innCoords[i].z });
            }
        }

        // Destination Sanctuary (Bethlehem Stable + Radiant Star OR Jericho Roadside Inn) at z = -36
        const goal = new THREE.Group();
        goal.position.set(0, 0, -36);

        const shelterBody = new THREE.Mesh(
            new THREE.BoxGeometry(5.2, 2.8, 3.8),
            new THREE.MeshStandardMaterial({ color: isBethlehem ? 0x6b4423 : 0xb48a5a, roughness: 0.86 })
        );
        shelterBody.position.y = 1.4;
        goal.add(shelterBody);

        const roof = new THREE.Mesh(
            new THREE.ConeGeometry(4.2, 1.8, 4),
            new THREE.MeshStandardMaterial({ color: isBethlehem ? 0x452b14 : 0x92400e, roughness: 0.9 })
        );
        roof.position.y = 3.5;
        roof.rotation.y = Math.PI / 4;
        goal.add(roof);

        const warmGlow = new THREE.PointLight(0xfde047, 3.0, 16);
        warmGlow.position.set(0, 2.2, 2.0);
        goal.add(warmGlow);

        const goalRing = new THREE.Mesh(
            new THREE.RingGeometry(2.4, 3.1, 28),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
        );
        goalRing.rotation.x = -Math.PI / 2;
        goalRing.position.set(0, 0.08, 2.2);
        goal.add(goalRing);

        if (isBethlehem) {
            const star = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.85, 0),
                new THREE.MeshBasicMaterial({ color: 0xfef08a })
            );
            star.position.set(0, 7.2, 0);
            goal.add(star);
        }

        scene.add(goal);
        world.goalMarker = goal;
        world.activeTarget.set(
            isBethlehem ? supplyCoords[0].x : companion.position.x,
            0,
            isBethlehem ? supplyCoords[0].z : companion.position.z
        );
    },

    populateSearchShepherdScene(scene, world, _story, isEco) {
        // Meadow Pen at (0, 0, 1.5) holding 99 InstancedMesh low-poly sheep!
        const penRing = new THREE.Mesh(
            new THREE.TorusGeometry(6.8, 0.14, 6, 28),
            new THREE.MeshStandardMaterial({ color: 0x7c4a22, roughness: 0.9 })
        );
        penRing.rotation.x = Math.PI / 2;
        penRing.position.set(0, 0.55, 0);
        scene.add(penRing);

        const penLight = new THREE.PointLight(0xfde68a, 2.4, 15);
        penLight.position.set(0, 3.0, 0);
        scene.add(penLight);

        const sheepCount = 99;
        const sheepGeo = new THREE.DodecahedronGeometry(0.36, 0);
        const sheepMat = new THREE.MeshStandardMaterial({
            color: 0xf8fafc,
            roughness: 0.9,
            flatShading: true
        });
        const instancedSheep = new THREE.InstancedMesh(sheepGeo, sheepMat, sheepCount);
        const baseData = [];
        for (let i = 0; i < sheepCount; i += 1) {
            const angle = (i * 2.39996) % (Math.PI * 2);
            const r = 1.1 + Math.sqrt(i / sheepCount) * 4.9;
            const x = Math.cos(angle) * r;
            const z = Math.sin(angle) * r;
            const phase = (i % 17) * 0.4;
            baseData.push({ x, z, phase });
            _tmpDummy.position.set(x, 0.36, z);
            _tmpDummy.rotation.set(0, angle, 0);
            _tmpDummy.scale.set(1.15, 0.85, 0.95);
            _tmpDummy.updateMatrix();
            instancedSheep.setMatrixAt(i, _tmpDummy.matrix);
        }
        instancedSheep.instanceMatrix.needsUpdate = true;
        scene.add(instancedSheep);
        world.sheepInstanced = instancedSheep;
        world.sheepBaseData = baseData;

        // Soft misty hills scattered across the search basin
        const hillGeo = new THREE.ConeGeometry(4.5, 2.8, 7);
        const hillMat = new THREE.MeshStandardMaterial({ color: 0x2f4f42, roughness: 0.95, flatShading: true });
        const hillCount = isEco ? 6 : 10;
        const hills = new THREE.InstancedMesh(hillGeo, hillMat, hillCount);
        const hillSpots = [
            [-11, -10], [10, -12], [-4, -18], [9, -22], [-13, -24],
            [2, -31], [-10, -34], [12, -32], [0, -13], [-14, -15]
        ];
        for (let i = 0; i < hillCount; i += 1) {
            const spot = hillSpots[i];
            _tmpDummy.position.set(spot[0], 1.1, spot[1]);
            _tmpDummy.rotation.set(0, i * 0.8, 0);
            _tmpDummy.scale.set(1, 0.8 + (i % 3) * 0.25, 1);
            _tmpDummy.updateMatrix();
            hills.setMatrixAt(i, _tmpDummy.matrix);
        }
        hills.instanceMatrix.needsUpdate = true;
        scene.add(hills);

        // The 100th Lost Sheep deep in the mist at (-8.5, 0, -26)
        const lost = new THREE.Group();
        lost.position.set(-8.5, 0, -26.0);
        const lostBody = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.42, 0),
            new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfde047, emissiveIntensity: 0.35, roughness: 0.7 })
        );
        lostBody.position.y = 0.44;
        lostBody.scale.set(1.2, 0.9, 1.0);
        lost.add(lostBody);
        const lostHead = new THREE.Mesh(
            new THREE.SphereGeometry(0.2, 8, 6),
            new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 })
        );
        lostHead.position.set(0, 0.56, 0.42);
        lost.add(lostHead);
        const lostLight = new THREE.PointLight(0xfde047, 1.8, 10);
        lostLight.position.set(0, 1.2, 0);
        lost.add(lostLight);
        scene.add(lost);
        world.lostSheepGroup = lost;

        // Expanding golden sound-pulse ring emanating from the 100th sheep
        const chimeRing = new THREE.Mesh(
            new THREE.RingGeometry(0.7, 1.15, 32),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false })
        );
        chimeRing.rotation.x = -Math.PI / 2;
        chimeRing.position.set(-8.5, 0.12, -26.0);
        scene.add(chimeRing);
        world.chimeRing = chimeRing;

        world.playerGroup.position.set(0, 0, 7.8);
        world.activeTarget.set(-8.5, 0, -26.0);
    },

    populateGatherMultiplyScene(scene, world) {
        // 6 hungry hillside traveler clusters (rendered via InstancedMesh seated figures!)
        const clusterCenters = [
            { x: -7.5, z: -8.5 },
            { x: 7.2, z: -10.5 },
            { x: -6.8, z: -19.5 },
            { x: 7.5, z: -20.5 },
            { x: -5.2, z: -29.5 },
            { x: 5.5, z: -30.5 }
        ];
        const peoplePerCluster = 6;
        const totalPeople = clusterCenters.length * peoplePerCluster;
        const personGeo = new THREE.ConeGeometry(0.32, 0.92, 6);
        const personMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.82, flatShading: true });
        const peopleInstanced = new THREE.InstancedMesh(personGeo, personMat, totalPeople);
        const paletteHex = [0xd97706, 0x0284c7, 0x15803d, 0x7c3aed, 0xe11d48, 0x0d9488];
        const tmpColor = new THREE.Color();

        let idx = 0;
        for (let c = 0; c < clusterCenters.length; c += 1) {
            const center = clusterCenters[c];
            for (let p = 0; p < peoplePerCluster; p += 1) {
                const ang = (p / peoplePerCluster) * Math.PI * 2;
                const rad = 1.35 + (p % 2) * 0.45;
                _tmpDummy.position.set(center.x + Math.cos(ang) * rad, 0.46, center.z + Math.sin(ang) * rad);
                _tmpDummy.rotation.set(0, -ang, 0);
                _tmpDummy.scale.set(1, 0.95 + (p % 3) * 0.08, 1);
                _tmpDummy.updateMatrix();
                peopleInstanced.setMatrixAt(idx, _tmpDummy.matrix);
                tmpColor.setHex(paletteHex[(c + p) % paletteHex.length]);
                peopleInstanced.setColorAt(idx, tmpColor);
                idx += 1;
            }

            const ringMat = new THREE.MeshBasicMaterial({
                color: 0xfb923c,
                transparent: true,
                opacity: 0.72,
                side: THREE.DoubleSide
            });
            const ring = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.35, 24), ringMat);
            ring.rotation.x = -Math.PI / 2;
            ring.position.set(center.x, 0.08, center.z);
            scene.add(ring);

            const basketMesh = new THREE.Mesh(
                new THREE.CylinderGeometry(0.42, 0.32, 0.36, 8),
                new THREE.MeshStandardMaterial({ color: 0xb45309, emissive: 0xf59e0b, emissiveIntensity: 0.45, roughness: 0.7 })
            );
            basketMesh.position.set(center.x, 0.22, center.z);
            basketMesh.visible = false;
            scene.add(basketMesh);

            world.crowdClusters.push({
                x: center.x,
                z: center.z,
                fed: false,
                ring,
                ringMat,
                basketMesh
            });
        }
        peopleInstanced.instanceMatrix.needsUpdate = true;
        if (peopleInstanced.instanceColor) peopleInstanced.instanceColor.needsUpdate = true;
        scene.add(peopleInstanced);

        // Orbiting 5 loaves & 2 fish around the player
        const orbitGroup = new THREE.Group();
        const loafMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.4, roughness: 0.6 });
        const fishMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4, roughness: 0.4 });
        for (let i = 0; i < 7; i += 1) {
            const isFish = i >= 5;
            const m = new THREE.Mesh(
                isFish ? new THREE.OctahedronGeometry(0.16, 0) : new THREE.SphereGeometry(0.15, 7, 6),
                isFish ? fishMat : loafMat
            );
            const a = (i / 7) * Math.PI * 2;
            m.position.set(Math.cos(a) * 1.15, 1.25, Math.sin(a) * 1.15);
            if (!isFish) m.scale.set(1.3, 0.75, 0.9);
            orbitGroup.add(m);
        }
        world.playerGroup.add(orbitGroup);
        world.orbitBreadGroup = orbitGroup;

        // 12 celebration baskets ring at upper overlook (revealed when all fed)
        const baskets = new THREE.Group();
        baskets.position.set(0, 0, -24);
        baskets.visible = false;
        const bGeo = new THREE.CylinderGeometry(0.36, 0.28, 0.34, 8);
        const bMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xfde047, emissiveIntensity: 0.5 });
        const bInst = new THREE.InstancedMesh(bGeo, bMat, 12);
        for (let i = 0; i < 12; i += 1) {
            const a = (i / 12) * Math.PI * 2;
            _tmpDummy.position.set(Math.cos(a) * 3.2, 0.2, Math.sin(a) * 3.2);
            _tmpDummy.rotation.set(0, a, 0);
            _tmpDummy.scale.set(1, 1, 1);
            _tmpDummy.updateMatrix();
            bInst.setMatrixAt(i, _tmpDummy.matrix);
        }
        bInst.instanceMatrix.needsUpdate = true;
        baskets.add(bInst);
        scene.add(baskets);
        world.twelveBasketsGroup = baskets;

        world.activeTarget.set(clusterCenters[0].x, 0, clusterCenters[0].z);
    },

    getActiveObjective() {
        const s = this.story;
        const lv = this.activeLevel;
        const rs = this.runState;
        if (!s) {
            return { stepNum: 1, totalSteps: 3, label: 'Follow the golden beacon' };
        }
        if (this.isFiveLevelMode() && lv) {
            const cps = Array.isArray(lv.checkpoints) ? lv.checkpoints : [];
            const totalSteps = 3;
            const stepIdx = Math.min(2, Math.max(0, rs.completedBeats));
            const cp = cps[stepIdx];
            if (cp) {
                return { stepNum: stepIdx + 1, totalSteps, label: `${cp.label} · ${cp.cue}` };
            }
            return { stepNum: stepIdx + 1, totalSteps, label: lv.goalSummary || lv.title };
        }
        const totalSteps = Number(s.requiredBeats) || 3;
        if (s.slug === 'journey-to-bethlehem') {
            if (rs.completedBeats < 1) {
                return { stepNum: 1, totalSteps, label: 'Walk Hillside Trail · Gather Embers' };
            }
            if (rs.completedBeats < 2) {
                return { stepNum: 2, totalSteps, label: 'Check the Crowded Bethlehem Inn' };
            }
            return { stepNum: 3, totalSteps, label: 'Reach the Lit Stable Under the Star' };
        }
        if (s.slug === 'good-samaritan') {
            if (!rs.companionJoined) {
                return { stepNum: 1, totalSteps, label: 'Reach the Wounded Traveler' };
            }
            if (rs.completedBeats < 2) {
                return { stepNum: 2, totalSteps, label: `Gather Oil & Water (${Math.min(2, rs.suppliesCollected)}/2)` };
            }
            return { stepNum: 3, totalSteps, label: 'Escort Neighbor to Roadside Inn' };
        }
        if (s.template === 'search_shepherd') {
            if (rs.completedBeats < 1 && !rs.lostSheepFound) {
                return { stepNum: 1, totalSteps, label: 'Step Out Into the Misty Hills' };
            }
            if (!rs.lostSheepFound) {
                return { stepNum: 2, totalSteps, label: 'Follow Golden Chime · Find Sheep' };
            }
            return { stepNum: 3, totalSteps, label: 'Guide Lost Sheep Back to Pen' };
        }
        if (s.template === 'gather_multiply') {
            if (rs.fedClusters < 2) {
                return { stepNum: 1, totalSteps, label: `Share with Hillside Groups (${rs.fedClusters}/${rs.totalClusters})` };
            }
            if (rs.fedClusters < 4) {
                return { stepNum: 2, totalSteps, label: `Multiply the Basket (${rs.fedClusters}/${rs.totalClusters})` };
            }
            return { stepNum: 3, totalSteps, label: `Fill 12 Baskets (${rs.fedClusters}/${rs.totalClusters})` };
        }
        const stepIdx = Math.min(totalSteps - 1, Math.max(0, rs.completedBeats));
        const fallbackLabel = (Array.isArray(s.stepObjectives) && s.stepObjectives[stepIdx])
            || (Array.isArray(s.zones) && s.zones[stepIdx] && s.zones[stepIdx].label)
            || 'Follow the golden beacon';
        return { stepNum: stepIdx + 1, totalSteps, label: fallbackLabel };
    },

    setMicroCue(text) {
        if (!text) return;
        this.runState.microCue = String(text);
        this.runState.cueTimer = 6.5;
        const pill = this.hudEl && this.hudEl.querySelector('[data-ksr-cue]');
        if (pill) pill.textContent = this.runState.microCue;
    },

    advanceBeat(nextBeat, cueText) {
        if (nextBeat > this.runState.completedBeats) {
            this.runState.completedBeats = nextBeat;
            this.audio.playBeatReached();
            this.updateHudDynamic();
        }
        if (cueText) this.setMicroCue(cueText);
    },

    triggerContextAction() {
        if (this.runState.phase !== 'playing' || !this.world) return;
        if (this.runState.pulseCooldown > 0) return;

        this.runState.pulseCooldown = 1.6;
        this.runState.pulseWaveAge = 0;
        this.audio.playPulse();

        const world = this.world;
        const p = world.playerGroup.position;

        if (world.template === 'gather_multiply') {
            let fedOne = false;
            for (let i = 0; i < world.crowdClusters.length; i += 1) {
                const cl = world.crowdClusters[i];
                if (cl.fed) continue;
                const d = Math.hypot(p.x - cl.x, p.z - cl.z);
                if (d <= 4.4) {
                    this.feedHillsideCluster(cl);
                    fedOne = true;
                    break;
                }
            }
            if (!fedOne) {
                this.setMicroCue('Walk closer to a hungry group.');
            }
        } else if (world.template === 'search_shepherd') {
            if (!this.runState.lostSheepFound && world.lostSheepGroup) {
                world.chimeRingAge = 0;
                const dist = Math.hypot(
                    p.x - world.lostSheepGroup.position.x,
                    p.z - world.lostSheepGroup.position.z
                );
                this.audio.playDistantChime(Math.min(1, dist / 34));
                this.setMicroCue(dist < 10 ? 'The lost sheep is very close!' : 'Follow the golden chime ring.');
            } else {
                this.setMicroCue('Guide the sheep back home!');
            }
        } else if (world.template === 'escort_mercy') {
            if (world.companionGroup && this.runState.companionJoined) {
                // Gently draw companion closer when pulsing Guide
                world.companionGroup.position.x += (p.x - world.companionGroup.position.x) * 0.25;
                world.companionGroup.position.z += (p.z - world.companionGroup.position.z) * 0.25;
            }
            this.setMicroCue(world.slug === 'journey-to-bethlehem'
                ? 'Follow the bright Bethlehem star.'
                : 'Guide your neighbor with steady care.');
        }
    },

    feedHillsideCluster(cluster) {
        if (!cluster || cluster.fed) return;
        cluster.fed = true;
        cluster.ringMat.color.setHex(0x4ade80);
        cluster.ringMat.opacity = 0.85;
        if (cluster.basketMesh) cluster.basketMesh.visible = true;

        this.runState.fedClusters += 1;
        const growthLoaves = [5, 9, 16, 26, 40, 60, 84];
        const growthFish = [2, 4, 7, 12, 18, 24, 36];
        const idx = Math.min(growthLoaves.length - 1, this.runState.fedClusters);
        this.runState.loavesCount = growthLoaves[idx];
        this.runState.fishCount = growthFish[idx];
        this.audio.playPickup();

        if (this.runState.fedClusters === 2) {
            this.advanceBeat(1, 'Your shared basket keeps multiplying!');
        } else if (this.runState.fedClusters === 4) {
            this.advanceBeat(2, 'Keep sharing across the hillside.');
        } else if (this.runState.fedClusters >= this.runState.totalClusters) {
            if (this.world && this.world.twelveBasketsGroup) {
                this.world.twelveBasketsGroup.visible = true;
            }
            this.advanceBeat(3, 'Twelve baskets overflow with joyful plenty!');
            this.completeStoryRun();
        } else {
            this.setMicroCue('Shared! Watch the loaves multiply.');
            this.updateHudDynamic();
        }
    },

    beginPlaying() {
        if (this.runState.phase !== 'spark') return;
        this.audio.playSoftClick();
        this.runState.phase = 'playing';
        if (this.sparkEl) {
            this.sparkEl.hidden = true;
            this.sparkEl.innerHTML = '';
        }
        if (this.cardEl) {
            this.cardEl.hidden = true;
            this.cardEl.innerHTML = '';
        }
        this.renderHUD();
    },

    resumePlayingFromPopup() {
        if (!this.isFiveLevelMode()) return;
        this.audio.playSoftClick();
        this.runState.phase = 'playing';
        if (this.cardEl) {
            this.cardEl.hidden = true;
            this.cardEl.innerHTML = '';
        }
        this.renderHUD();
    },

    completeStoryRun() {
        if (this.runState.phase === 'summary') return;
        this.runState.phase = 'summary';
        this.runState.summaryReason = 'completed';
        this.runState.completedBeats = Math.max(this.story.requiredBeats || 3, this.runState.completedBeats);
        this.input.keys.clear();
        this.input.joyPointerId = null;
        this.input.joyX = 0;
        this.input.joyY = 0;
        this.audio.playVictory();
        this.renderHUD();
        if (this.isFiveLevelMode()) {
            void this.submitFiveLevelCompletion();
        } else {
            void this.submitStoryCompletion();
        }
    },

    handleTimeUp() {
        if (this.runState.phase !== 'playing') return;
        this.runState.phase = 'summary';
        this.runState.summaryReason = 'time_up';
        this.runState.remainingSec = 0;
        this.input.keys.clear();
        this.input.joyPointerId = null;
        this.input.joyX = 0;
        this.input.joyY = 0;
        this.audio.playTimeUp();
        this.renderHUD();
        void this.saveCheckpointAndShowRanking('time_up');
    },

    async saveCheckpointAndShowRanking(reason = 'saved') {
        if (!this.isFiveLevelMode() || !this.story || !this.activeLevel) {
            this.close();
            return;
        }
        const rs = this.runState;
        const story = this.story;
        rs.phase = 'summary';
        rs.summaryReason = reason;
        rs.storyCardOpen = false;
        this.input.keys.clear();
        this.input.joyPointerId = null;
        this.input.joyX = 0;
        this.input.joyY = 0;
        rs.submitting = true;
        rs.rankingLoading = true;
        rs.rankingOfflineNote = '';
        rs.submitError = '';
        this.renderHUD();
        this.renderSummaryCard();

        const payload = {
            currentLevel: this.levelNum,
            secondsLeft: Math.max(0, Math.floor(rs.remainingSec))
        };
        const endpoint = `/api/koinonia/stories/${encodeURIComponent(story.slug)}/save-checkpoint`;
        const idemKey = generateIdempotencyKey(`${story.slug}-cp-${this.levelNum}`);

        try {
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-Idempotency-Key': idemKey
                },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                if (data.checkpoint) this.checkpointState = data.checkpoint;
                if (data.ranking) rs.rankingData = data.ranking;
                if (this.options && typeof this.options.onProgressUpdated === 'function') {
                    try { this.options.onProgressUpdated({ slug: story.slug, checkpoint: data.checkpoint, ranking: data.ranking }); } catch (_cbErr) {}
                }
            } else if (data && data.queued) {
                rs.offlineQueued = true;
                rs.rankingOfflineNote = 'Rankings sync when back online';
            } else {
                rs.rankingOfflineNote = 'Rankings sync when back online';
            }
        } catch (_err) {
            if (typeof window !== 'undefined' && window.FogOfflineOutbox && typeof window.FogOfflineOutbox.enqueue === 'function') {
                try {
                    await window.FogOfflineOutbox.enqueue({
                        url: endpoint,
                        method: 'POST',
                        body: payload,
                        idempotencyKey: idemKey
                    });
                    rs.offlineQueued = true;
                } catch (_qErr) {}
            } else {
                rs.offlineQueued = true;
            }
            rs.rankingOfflineNote = 'Rankings sync when back online';
        } finally {
            rs.submitting = false;
            rs.rankingLoading = false;
            this.renderSummaryCard();
        }
    },

    async openStandingsView() {
        if (!this.story) return;
        const rs = this.runState;
        rs.prevPhaseBeforeStandings = rs.phase === 'summary' ? 'spark' : rs.phase;
        rs.phase = 'summary';
        rs.summaryReason = 'standings';
        rs.rankingLoading = true;
        rs.rankingOfflineNote = '';
        if (this.sparkEl) {
            this.sparkEl.hidden = true;
        }
        this.renderSummaryCard();

        try {
            const res = await fetch(`/api/koinonia/stories/${encodeURIComponent(this.story.slug)}/leaderboard`, {
                method: 'GET',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                rs.rankingData = data;
            } else {
                rs.rankingOfflineNote = 'Rankings sync when back online';
            }
        } catch (_err) {
            rs.rankingOfflineNote = 'Rankings sync when back online';
        } finally {
            rs.rankingLoading = false;
            this.renderSummaryCard();
        }
    },

    async submitFiveLevelCompletion() {
        const story = this.story;
        const lv = this.activeLevel;
        const rs = this.runState;
        const rawSec = Math.round(rs.elapsedSec + rs.penaltySec);
        const durationSeconds = Math.max(30, Math.min(1800, rawSec));
        const gateCount = Array.isArray(lv.echoGates) ? lv.echoGates.length : 0;
        const payload = {
            durationSeconds,
            spriteFound: Boolean(rs.spriteFound),
            echoFirstTryCount: Math.max(0, Math.min(gateCount, rs.echoFirstTryCount)),
            maxStreak: Math.max(0, Math.min(20, rs.maxStreak)),
            completedBeatCount: 3
        };

        rs.submitting = true;
        rs.rankingLoading = true;
        rs.submitError = '';
        rs.offlineQueued = false;
        rs.rankingOfflineNote = '';
        this.renderSummaryCard();

        const endpoint = `/api/koinonia/stories/${encodeURIComponent(story.slug)}/levels/${encodeURIComponent(String(this.levelNum))}/complete`;
        const idemKey = generateIdempotencyKey(`${story.slug}-lv${this.levelNum}`);

        try {
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-Idempotency-Key': idemKey
                },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                rs.submitResult = data;
                if (data.checkpoint) this.checkpointState = data.checkpoint;
                if (data.ranking) rs.rankingData = data.ranking;
                if (this.options && typeof this.options.onProgressUpdated === 'function') {
                    try { this.options.onProgressUpdated({ slug: story.slug, levelNum: this.levelNum, checkpoint: data.checkpoint, ranking: data.ranking }); } catch (_cbErr) {}
                }
                rs.submitting = false;
                rs.rankingLoading = false;
                this.renderSummaryCard();
                return;
            }
            if (data && data.queued) {
                rs.offlineQueued = true;
                rs.rankingOfflineNote = 'Rankings sync when back online';
                rs.submitResult = this.buildOfflineFiveLevelResult(story, lv, payload);
                rs.submitting = false;
                rs.rankingLoading = false;
                this.renderSummaryCard();
                return;
            }
            rs.submitError = (data && (data.message || data.error)) || 'Could not sync level completion right now.';
            rs.rankingOfflineNote = 'Rankings sync when back online';
            rs.submitResult = this.buildOfflineFiveLevelResult(story, lv, payload);
        } catch (_err) {
            if (typeof window !== 'undefined' && window.FogOfflineOutbox && typeof window.FogOfflineOutbox.enqueue === 'function') {
                try {
                    await window.FogOfflineOutbox.enqueue({
                        url: endpoint,
                        method: 'POST',
                        body: payload,
                        idempotencyKey: idemKey
                    });
                    rs.offlineQueued = true;
                } catch (_qErr) {}
            } else {
                rs.offlineQueued = true;
            }
            rs.rankingOfflineNote = 'Rankings sync when back online';
            rs.submitResult = this.buildOfflineFiveLevelResult(story, lv, payload);
        } finally {
            rs.submitting = false;
            rs.rankingLoading = false;
            this.renderSummaryCard();
        }
    },

    buildOfflineFiveLevelResult(story, lv, payload) {
        const gateCount = Array.isArray(lv.echoGates) ? lv.echoGates.length : 0;
        const scoreBreakdown = computeClientLevelScore({
            levelNum: lv.levelNum,
            timeLimitSeconds: lv.timeLimitSeconds,
            durationSeconds: payload.durationSeconds,
            echoFirstTryCount: payload.echoFirstTryCount,
            maxStreak: payload.maxStreak,
            spriteFound: payload.spriteFound,
            echoGateCount: gateCount
        });
        const gold = (payload.durationSeconds <= lv.parSeconds) || (scoreBreakdown.totalScore >= lv.goldTargetScore);
        const prevCampaign = this.checkpointState ? Math.max(0, Number(this.checkpointState.campaignScore) || 0) : 0;
        const highestNext = Math.min(5, Math.max(this.checkpointState ? Number(this.checkpointState.highestUnlockedLevel) || 1 : 1, lv.levelNum + 1));
        return {
            ok: true,
            offlinePreview: true,
            storySlug: story.slug,
            levelNum: lv.levelNum,
            levelTitle: lv.title,
            scriptureRef: lv.scriptureRef,
            levelResult: {
                levelNum: lv.levelNum,
                title: lv.title,
                scriptureRef: lv.scriptureRef,
                durationSeconds: payload.durationSeconds,
                parSeconds: lv.parSeconds,
                timeLimitSeconds: lv.timeLimitSeconds,
                goldTargetScore: lv.goldTargetScore,
                spriteFound: payload.spriteFound,
                echoFirstTryCount: payload.echoFirstTryCount,
                echoGateCount: gateCount,
                maxStreak: payload.maxStreak,
                isFirstLevelClear: true,
                isNewPersonalBest: true,
                bestScore: scoreBreakdown.totalScore,
                bestSeconds: payload.durationSeconds,
                stamps: {
                    bronze: true,
                    silver: Boolean(payload.spriteFound),
                    gold: Boolean(gold)
                }
            },
            scoreBreakdown,
            rewards: {
                livingWater: 10,
                emberSparks: 10,
                lifePoints: lv.levelNum === 5 ? 15 : 0
            },
            checkpoint: {
                currentLevel: Math.min(5, lv.levelNum + 1),
                highestUnlockedLevel: highestNext,
                campaignScore: prevCampaign + scoreBreakdown.totalScore,
                levelsCleared: Math.max(1, lv.levelNum)
            },
            nextLevelUnlocked: lv.levelNum < 5 ? lv.levelNum + 1 : null,
            storyCard: {
                slug: story.slug,
                icon: story.icon,
                title: story.title,
                subtitle: story.subtitle,
                scriptureRef: story.scriptureRef,
                storyCardEcho: story.storyCardEcho,
                catechismEcho: story.catechismEcho,
                fullStorySummary: story.fullStorySummary
            },
            disclaimer: PASTORAL_DISCLAIMER,
            leaderboardDisclaimer: LEADERBOARD_DISCLAIMER
        };
    },

    async submitStoryCompletion() {
        const story = this.story;
        const rs = this.runState;
        const rawSec = Math.round(rs.elapsedSec);
        // Clamp client display duration to valid server floor only if player finished naturally
        const durationSeconds = Math.max(25, Math.min(1800, rawSec));
        const payload = {
            durationSeconds,
            spriteFound: Boolean(rs.spriteFound),
            completedBeatCount: Math.max(story.requiredBeats || 3, rs.completedBeats),
            template: story.template
        };

        rs.submitting = true;
        rs.submitError = '';
        rs.offlineQueued = false;
        this.renderSummaryCard();

        const endpoint = `/api/koinonia/stories/${encodeURIComponent(story.slug)}/complete`;
        const idemKey = generateIdempotencyKey(story.slug);

        try {
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-Idempotency-Key': idemKey
                },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                rs.submitResult = data;
                rs.submitting = false;
                this.renderSummaryCard();
                return;
            }
            if (data && data.queued) {
                rs.offlineQueued = true;
                rs.submitResult = this.buildOfflineOptimisticResult(story, payload);
                rs.submitting = false;
                this.renderSummaryCard();
                return;
            }
            rs.submitError = (data && (data.message || data.error)) || 'Could not sync story completion right now.';
            rs.submitResult = this.buildOfflineOptimisticResult(story, payload);
        } catch (_err) {
            if (typeof window !== 'undefined' && window.FogOfflineOutbox && typeof window.FogOfflineOutbox.enqueue === 'function') {
                try {
                    await window.FogOfflineOutbox.enqueue({
                        url: endpoint,
                        method: 'POST',
                        body: payload,
                        idempotencyKey: idemKey
                    });
                    rs.offlineQueued = true;
                } catch (_qErr) {}
            } else {
                rs.offlineQueued = true;
            }
            rs.submitResult = this.buildOfflineOptimisticResult(story, payload);
        } finally {
            rs.submitting = false;
            this.renderSummaryCard();
        }
    },

    buildOfflineOptimisticResult(story, payload) {
        const metParTime = payload.durationSeconds <= (story.parSeconds || 190);
        return {
            ok: true,
            offlinePreview: true,
            storySlug: story.slug,
            durationSeconds: payload.durationSeconds,
            spriteFound: payload.spriteFound,
            metParTime,
            stamps: {
                bronze: true,
                silver: Boolean(payload.spriteFound),
                gold: Boolean(metParTime),
                newlyUnlocked: { bronze: true, silver: Boolean(payload.spriteFound), gold: Boolean(metParTime) }
            },
            rewards: {
                livingWater: 20,
                emberSparks: 15 + (payload.spriteFound ? 10 : 0) + (metParTime ? 10 : 0),
                lifePoints: 15
            },
            storyCard: {
                slug: story.slug,
                icon: story.icon,
                title: story.title,
                subtitle: story.subtitle,
                scriptureRef: story.scriptureRef,
                storyCardEcho: story.storyCardEcho,
                catechismEcho: story.catechismEcho,
                fullStorySummary: story.fullStorySummary
            },
            disclaimer: PASTORAL_DISCLAIMER
        };
    },

    startLoop() {
        this.stopLoop();
        this.lastFrameMs = performance.now();
        const tick = (nowMs) => {
            if (!this.isOpenFlag) return;
            const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
            this.lastFrameMs = nowMs;
            this.updateSimulation(dt, nowMs * 0.001);
            if (this.renderer && this.scene && this.camera) {
                this.renderer.render(this.scene, this.camera);
            }
            this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
    },

    stopLoop() {
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    },

    updateSimulation(dt, tSec) {
        const world = this.world;
        if (!world) return;
        const rs = this.runState;

        // Animate Hidden Ember Sprite (safe against missing hiddenSpritePos)
        if (world.spriteGroup && !world.spriteCollected) {
            const baseY = (this.story && this.story.hiddenSpritePos && Number.isFinite(this.story.hiddenSpritePos.y))
                ? this.story.hiddenSpritePos.y
                : 1.15;
            world.spriteGroup.rotation.y = tSec * 1.8;
            world.spriteGroup.position.y = baseY + Math.sin(tSec * 3.1) * 0.16;
        }

        // Animate vertical golden target beacon & glowing path rings even on Spark preview
        if (world.targetBeaconGroup) {
            world.targetBeaconGroup.position.set(world.activeTarget.x, 0, world.activeTarget.z);
            if (world.targetBaseRing) {
                const pulse = 1 + Math.sin(tSec * 3.6) * 0.16;
                world.targetBaseRing.scale.set(pulse, pulse, 1);
            }
            if (world.targetCrown) {
                world.targetCrown.rotation.y = tSec * 2.2;
                world.targetCrown.position.y = 3.5 + Math.sin(tSec * 2.8) * 0.25;
            }
            if (world.beamOuter && world.beamOuter.material) {
                world.beamOuter.material.opacity = 0.24 + Math.sin(tSec * 2.8) * 0.08;
            }
        }
        if (Array.isArray(world.pathRings) && world.pathRings.length > 0 && world.playerGroup) {
            const pp = world.playerGroup.position;
            const dxPath = world.activeTarget.x - pp.x;
            const dzPath = world.activeTarget.z - pp.z;
            const distPath = Math.hypot(dxPath, dzPath);
            for (let i = 0; i < world.pathRings.length; i += 1) {
                const ring = world.pathRings[i];
                if (distPath <= 3.6) {
                    ring.visible = false;
                } else {
                    ring.visible = true;
                    const frac = ((i + 1) / (world.pathRings.length + 1) + ((tSec * 0.22) % 0.25)) % 0.92;
                    const clampedFrac = Math.max(0.14, Math.min(0.88, frac));
                    ring.position.set(pp.x + dxPath * clampedFrac, 0.1, pp.z + dzPath * clampedFrac);
                    const ringScale = 0.9 + Math.sin(tSec * 4 + i * 1.4) * 0.15;
                    ring.scale.set(ringScale, ringScale, 1);
                }
            }
        }

        // Gentle grazing bob on 99 InstancedMesh sheep (zero allocations)
        if (world.sheepInstanced && world.sheepBaseData.length > 0) {
            for (let i = 0; i < world.sheepBaseData.length; i += 1) {
                const sd = world.sheepBaseData[i];
                _tmpDummy.position.set(sd.x, 0.35 + Math.sin(tSec * 2.1 + sd.phase) * 0.04, sd.z);
                _tmpDummy.rotation.set(0, sd.phase, 0);
                _tmpDummy.scale.set(1.15, 0.85, 0.95);
                _tmpDummy.updateMatrix();
                world.sheepInstanced.setMatrixAt(i, _tmpDummy.matrix);
            }
            world.sheepInstanced.instanceMatrix.needsUpdate = true;
        }

        // Orbiting loaves & fish
        if (world.orbitBreadGroup) {
            world.orbitBreadGroup.rotation.y = tSec * 1.4;
        }

        // Pulse ring animation
        if (rs.pulseCooldown > 0) {
            rs.pulseCooldown = Math.max(0, rs.pulseCooldown - dt);
        }
        if (rs.pulseWaveAge < 1.2) {
            rs.pulseWaveAge += dt;
            const prog = Math.min(1, rs.pulseWaveAge / 1.2);
            const sc = 1 + prog * 6.5;
            world.pulseRing.scale.set(sc, sc, 1);
            world.pulseRing.material.opacity = (1 - prog) * 0.7;
        } else if (world.pulseRing.material.opacity > 0) {
            world.pulseRing.material.opacity = 0;
        }

        if (rs.phase !== 'playing') {
            // Calm scenic camera orbit during Spark / Summary
            if (this.camera) {
                const p = world.playerGroup.position;
                this.camera.position.set(p.x + Math.sin(tSec * 0.25) * 4.5, 7.6, p.z + 10.5);
                this.camera.lookAt(p.x, 1.2, p.z - 4.0);
            }
            return;
        }

        rs.elapsedSec += dt;
        if (world.isFiveLevel) {
            rs.remainingSec = Math.max(0, rs.timeLimitSec - rs.elapsedSec - rs.penaltySec);
            if (rs.remainingSec <= 0) {
                this.handleTimeUp();
                return;
            }
            if (rs.hazardCooldown > 0) rs.hazardCooldown = Math.max(0, rs.hazardCooldown - dt);
            if (rs.echoFeedbackTimer > 0) {
                rs.echoFeedbackTimer = Math.max(0, rs.echoFeedbackTimer - dt);
                if (rs.echoFeedbackTimer === 0) {
                    rs.echoFeedbackText = '';
                    this.updateEchoBanner();
                }
            }
        }
        const wholeSec = world.isFiveLevel ? Math.ceil(rs.remainingSec) : Math.floor(rs.elapsedSec);
        if (wholeSec !== rs.lastHudSecond) {
            rs.lastHudSecond = wholeSec;
            this.updateHudTimer();
        }

        // Player movement from keyboard + virtual thumbstick
        let mx = this.input.joyX;
        let mz = this.input.joyY;
        if (this.input.keys.has('KeyA') || this.input.keys.has('ArrowLeft')) mx -= 1;
        if (this.input.keys.has('KeyD') || this.input.keys.has('ArrowRight')) mx += 1;
        if (this.input.keys.has('KeyW') || this.input.keys.has('ArrowUp')) mz -= 1;
        if (this.input.keys.has('KeyS') || this.input.keys.has('ArrowDown')) mz += 1;

        const mag = Math.hypot(mx, mz);
        const p = world.playerGroup.position;
        if (mag > 0.05) {
            const norm = Math.min(1, mag);
            const baseSpeed = world.isFiveLevel
                ? (this.activeLevel && this.activeLevel.slowerEscort ? 5.6 : 6.8)
                : 6.2;
            _tmpMove.set((mx / mag) * norm * baseSpeed * dt, 0, (mz / mag) * norm * baseSpeed * dt);
            p.x = Math.max(world.bounds.minX, Math.min(world.bounds.maxX, p.x + _tmpMove.x));
            p.z = Math.max(world.bounds.minZ, Math.min(world.bounds.maxZ, p.z + _tmpMove.z));
            world.playerGroup.rotation.y = Math.atan2(_tmpMove.x, _tmpMove.z);
            if (world.avatarParts) {
                world.avatarParts.position.y = 0.02 + Math.abs(Math.sin(tSec * 9.5)) * 0.09;
            }
        } else if (world.avatarParts) {
            world.avatarParts.position.y = 0.02;
        }

        // Hidden Ember Sprite check (Silver stamp + fair proximity shimmer/chime in 5-level mode)
        if (!world.spriteCollected && world.spriteGroup) {
            const dSprite = Math.hypot(p.x - world.spriteGroup.position.x, p.z - world.spriteGroup.position.z);
            if (world.isFiveLevel && dSprite < 18.0) {
                if (world.spriteHalo && world.spriteHalo.material) {
                    world.spriteHalo.material.opacity = 0.55 + Math.sin(tSec * 5.2) * 0.35;
                }
                rs.spriteHintCooldown -= dt;
                if (rs.spriteHintCooldown <= 0) {
                    rs.spriteHintCooldown = 4.2;
                    this.audio.playDistantChime(Math.min(1, dSprite / 22));
                }
            }
            if (dSprite < (world.isFiveLevel ? 2.6 : 2.2)) {
                world.spriteCollected = true;
                world.spriteGroup.visible = false;
                rs.spriteFound = true;
                if (world.isFiveLevel) {
                    rs.currentScore += 200;
                }
                this.audio.playSpriteFound();
                this.setMicroCue('Hidden Ember Sprite found! ✨ Silver unlocked!');
                this.updateHudDynamic();
            }
        }

        // Template-specific step logic
        if (world.isFiveLevel) {
            this.stepFiveLevelTrail(dt, tSec, world);
        } else if (world.template === 'escort_mercy') {
            this.stepEscortMercy(dt, tSec, world);
        } else if (world.template === 'search_shepherd') {
            this.stepSearchShepherd(dt, tSec, world);
        } else if (world.template === 'gather_multiply') {
            this.stepGatherMultiply(dt, tSec, world);
        }

        // Update floating path beacon arrow toward activeTarget
        if (world.beaconGroup) {
            const dx = world.activeTarget.x - p.x;
            const dz = world.activeTarget.z - p.z;
            const dist = Math.hypot(dx, dz);
            world.beaconGroup.visible = dist > 2.2;
            world.beaconGroup.position.set(p.x, 2.55 + Math.sin(tSec * 4) * 0.12, p.z);
            world.beaconGroup.rotation.y = Math.atan2(dx, dz);
        }

        // Smooth follow camera (zero allocations)
        if (this.camera) {
            _tmpCamTarget.set(p.x * 0.85, 8.6, p.z + 10.6);
            this.camera.position.lerp(_tmpCamTarget, Math.min(1, dt * 5.2));
            _tmpCamLook.set(p.x, 1.15, p.z - 2.4);
            this.camera.lookAt(_tmpCamLook);
        }
    },

    stepFiveLevelTrail(dt, tSec, world) {
        const rs = this.runState;
        const lv = this.activeLevel;
        const p = world.playerGroup.position;
        const isBethlehem = world.slug === 'journey-to-bethlehem';
        const progressFrac = Math.max(0, Math.min(1, (6 - p.z) / Math.max(40, world.trailLen)));

        // Smooth sky/fog transition from dusk to golden starlight/sunrise (zero per-frame allocations)
        if (this.scene && this.scene.fog && this.scene.fog.color && typeof this.scene.fog.color.copy === 'function') {
            _tmpFogStart.set(world.fogStartHex);
            _tmpFogEnd.set(world.fogEndHex);
            _tmpFogCur.copy(_tmpFogStart).lerp(_tmpFogEnd, progressFrac);
            this.scene.fog.color.copy(_tmpFogCur);
        }
        if (world.dawnFlareMesh && world.dawnFlareMesh.material) {
            world.dawnFlareMesh.material.opacity = 0.18 + progressFrac * 0.34 + Math.sin(tSec * 3.0) * 0.06;
        }

        // 1. Collectibles (warmth embers / oil & water)
        for (let i = 0; i < world.collectibles.length; i += 1) {
            const c = world.collectibles[i];
            if (c.collected) continue;
            c.mesh.rotation.y = tSec * 2.3 + i;
            c.mesh.position.y = 0.92 + Math.sin(tSec * 3.2 + i) * 0.14;
            if (Math.hypot(p.x - c.x, p.z - c.z) < 2.2) {
                c.collected = true;
                c.mesh.visible = false;
                rs.suppliesCollected += 1;
                rs.currentStreak = Math.min(20, rs.currentStreak + 1);
                if (rs.currentStreak > rs.maxStreak) rs.maxStreak = rs.currentStreak;
                rs.currentScore += 40;
                this.audio.playPickup();
                this.setMicroCue(isBethlehem ? 'Warmth ember gathered!' : 'Oil & water gathered!');
                this.updateHudDynamic();
            }
        }

        // 2. Tempting shortcut detour coins (Lv 2)
        for (let i = 0; i < world.detourGems.length; i += 1) {
            const g = world.detourGems[i];
            if (g.collected) continue;
            g.mesh.rotation.y = -tSec * 2.8;
            if (Math.hypot(p.x - g.x, p.z - g.z) < 2.0) {
                g.collected = true;
                g.mesh.visible = false;
                this.audio.playSoftClick();
                this.setMicroCue('Shortcuts fade — stay with those who need you.');
            }
        }

        // 3. Closed glowing inns (Bethlehem Lv 3 & 5)
        for (let i = 0; i < world.inns.length; i += 1) {
            const inn = world.inns[i];
            if (inn.checked) continue;
            if (Math.hypot(p.x - inn.x, p.z - inn.z) < 5.6) {
                inn.checked = true;
                rs.innsChecked += 1;
                this.audio.playSoftClick();
                this.setMicroCue('No room at this inn — keep following the star.');
            }
        }

        // 4. Companion join & steady escort
        if (!rs.companionJoined && world.companionGroup) {
            const dComp = Math.hypot(p.x - world.companionGroup.position.x, p.z - world.companionGroup.position.z);
            if (dComp < 3.2 || p.z < world.companionGroup.position.z - 2) {
                rs.companionJoined = true;
                this.audio.playPickup();
                this.setMicroCue('Traveling together with steady care!');
            }
        }
        if (rs.companionJoined && world.companionGroup) {
            const cp = world.companionGroup.position;
            const dx = p.x - cp.x;
            const dz = p.z - cp.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 2.0) {
                const followSpeed = dist > 9.5 ? 7.5 : 5.4;
                cp.x += (dx / dist) * followSpeed * dt;
                cp.z += (dz / dist) * followSpeed * dt;
                world.companionGroup.rotation.y = Math.atan2(dx, dz);
            }
        }

        // 5. Escalating Hazards (wind gusts, watch beams, shadow waves)
        for (let i = 0; i < world.hazards.length; i += 1) {
            const h = world.hazards[i];
            if (h.type === 'watch_beam') {
                h.group.rotation.y = Math.sin(tSec * h.speed + h.phase) * 0.95;
                h.group.position.x = h.baseX + Math.sin(tSec * h.speed * 0.7 + h.phase) * h.amp;
            } else {
                h.group.position.x = h.baseX + Math.sin(tSec * h.speed + h.phase) * h.amp;
                h.group.rotation.y = tSec * 2.4;
            }
            if (rs.hazardCooldown <= 0) {
                const dh = Math.hypot(p.x - h.group.position.x, p.z - h.z);
                if (dh < h.radius) {
                    rs.hazardCooldown = 1.6;
                    rs.penaltySec += 3;
                    rs.currentStreak = 0;
                    p.z = Math.min(world.bounds.maxZ, p.z + 3.2);
                    this.audio.playGentleBounce();
                    rs.echoFeedbackKind = 'warn';
                    rs.echoFeedbackText = h.type === 'watch_beam'
                        ? 'Night-watch beam! -3s · Streak reset'
                        : 'Gust pushed you back! -3s · Streak reset';
                    rs.echoFeedbackTimer = 2.4;
                    this.updateHudDynamic();
                    this.updateEchoBanner();
                }
            }
        }

        // 6. Checkpoint Arches (Beats 1 & 2)
        for (let i = 0; i < world.checkpointArches.length; i += 1) {
            const arch = world.checkpointArches[i];
            if (arch.reached) continue;
            if (p.z <= arch.z + 1.4) {
                arch.reached = true;
                if (arch.mat && arch.mat.color && typeof arch.mat.color.setHex === 'function') {
                    arch.mat.color.setHex(0x4ade80);
                }
                this.advanceBeat(arch.index, arch.cue || 'Checkpoint reached!');
            }
        }

        // 7. 3D Echo Gates — approach banner & lane crossing check
        let nearGateIdx = -1;
        for (let i = 0; i < world.echoGates.length; i += 1) {
            const g = world.echoGates[i];
            if (g.flareAge < 1.2) {
                g.flareAge += dt;
                const fp = Math.min(1, g.flareAge / 1.2);
                g.flareRing.scale.set(1 + fp * 4.5, 1 + fp * 4.5, 1);
                g.flareRing.material.opacity = (1 - fp) * 0.85;
            } else if (g.flareRing.material.opacity > 0) {
                g.flareRing.material.opacity = 0;
            }
            if (g.cleared) continue;

            const dzToGate = p.z - g.z;
            if (dzToGate <= 24 && dzToGate >= -3 && nearGateIdx === -1) {
                nearGateIdx = i;
            }
            // Crossing the gate threshold
            if (p.z <= g.z + 1.0 && p.z >= g.z - 2.6) {
                const totalW = g.choiceCount * g.laneWidth;
                const relX = p.x - (g.x - totalW / 2);
                const chosenLane = Math.max(0, Math.min(g.choiceCount - 1, Math.floor(relX / g.laneWidth)));
                this.resolveEchoGateChoice(i, chosenLane);
            }
        }
        if (nearGateIdx !== rs.activeEchoGateIndex) {
            rs.activeEchoGateIndex = nearGateIdx;
            this.updateEchoBanner();
        }

        // 8. Update active directional beacon toward next Echo Gate or Goal
        const nextGate = world.echoGates.find((g) => !g.cleared);
        if (!rs.companionJoined && world.companionGroup) {
            world.activeTarget.set(world.companionGroup.position.x, 0, world.companionGroup.position.z);
        } else if (nextGate) {
            world.activeTarget.set(nextGate.x, 0, nextGate.z);
        } else {
            world.activeTarget.set(world.goalX || 0, 0, world.goalZ);
        }

        // 9. Goal arrival check (all Echo Gates cleared + reached Stable / Sunrise Inn)
        const allGatesCleared = world.echoGates.every((g) => g.cleared);
        const dGoal = Math.hypot(p.x - (world.goalX || 0), p.z - world.goalZ);
        if (dGoal < 5.0) {
            if (!allGatesCleared && nextGate) {
                this.setMicroCue('Pass the remaining Echo Gate first!');
            } else {
                const finalCue = (lv && Array.isArray(lv.checkpoints) && lv.checkpoints[2] && lv.checkpoints[2].cue)
                    || (isBethlehem ? 'Welcome to Bethlehem under the Star!' : 'Safe shelter welcomes you both!');
                this.advanceBeat(3, finalCue);
                this.completeStoryRun();
            }
        }
    },

    resolveEchoGateChoice(gateIndex, chosenLane) {
        const world = this.world;
        const rs = this.runState;
        if (!world || !Array.isArray(world.echoGates)) return false;
        const g = world.echoGates[gateIndex];
        if (!g || g.cleared) return false;

        const isCorrect = Number(chosenLane) === Number(g.data.correctIndex);
        if (isCorrect) {
            g.cleared = true;
            g.flareAge = 0;
            rs.echoGatesCleared += 1;
            if (!g.hadWrongAttempt) {
                rs.echoFirstTryCount += 1;
                rs.currentStreak = Math.min(20, rs.currentStreak + 1);
                if (rs.currentStreak > rs.maxStreak) rs.maxStreak = rs.currentStreak;
                rs.currentScore += 120 + 40;
            }
            for (let j = 0; j < g.laneMeshes.length; j += 1) {
                const lm = g.laneMeshes[j];
                if (lm.lMat && lm.lMat.color && typeof lm.lMat.color.setHex === 'function') {
                    lm.lMat.color.setHex(j === chosenLane ? 0x4ade80 : 0x64748b);
                }
            }
            // Gently advance player past the gate if tapped from in front
            if (world.playerGroup && world.playerGroup.position.z > g.z - 1.5) {
                world.playerGroup.position.z = g.z - 2.2;
            }
            this.audio.playGateCorrect(rs.currentStreak);
            rs.echoFeedbackKind = 'good';
            rs.echoFeedbackText = `✨ ${g.data.echoLine} (${g.data.verseRef})`;
            rs.echoFeedbackTimer = 3.8;
            rs.activeEchoGateIndex = -1;
            this.setMicroCue(g.data.echoLine);
            this.updateHudDynamic();
            this.updateEchoBanner();
            return true;
        }

        // Wrong gate -> gentle bounce back, -3s, reset streak, show verse hint so repetition sticks
        g.hadWrongAttempt = true;
        rs.penaltySec += 3;
        rs.currentStreak = 0;
        if (world.playerGroup) {
            world.playerGroup.position.z = Math.min(world.bounds.maxZ, g.z + 4.4);
        }
        this.audio.playGentleBounce();
        rs.echoFeedbackKind = 'warn';
        const rightChoice = g.data.choices && g.data.choices[g.data.correctIndex] ? g.data.choices[g.data.correctIndex] : '';
        rs.echoFeedbackText = `Not quite! -3s · Hint (${g.data.verseRef}): look for "${rightChoice.slice(0, 26)}"`;
        rs.echoFeedbackTimer = 3.6;
        this.updateHudDynamic();
        this.updateEchoBanner();
        return false;
    },

    stepEscortMercy(dt, tSec, world) {
        const rs = this.runState;
        const p = world.playerGroup.position;
        const isBethlehem = world.slug === 'journey-to-bethlehem';

        // Animate collectibles & detour gems
        for (let i = 0; i < world.collectibles.length; i += 1) {
            const c = world.collectibles[i];
            if (c.collected) continue;
            c.mesh.rotation.y = tSec * 2.2 + i;
            c.mesh.position.y = 0.88 + Math.sin(tSec * 3 + i) * 0.14;
            if (Math.hypot(p.x - c.x, p.z - c.z) < 2.1) {
                c.collected = true;
                c.mesh.visible = false;
                rs.suppliesCollected += 1;
                this.audio.playPickup();
                this.setMicroCue(isBethlehem ? 'Warmth ember gathered for the night.' : 'Oil and water gathered with care.');
                if (rs.suppliesCollected >= 2 && rs.completedBeats < 2 && rs.companionJoined) {
                    this.advanceBeat(2, isBethlehem ? 'Follow the bright Bethlehem star.' : 'Escort your neighbor to the inn.');
                } else {
                    this.updateHudDynamic();
                }
            }
        }
        for (let i = 0; i < world.detourGems.length; i += 1) {
            const g = world.detourGems[i];
            if (g.collected) continue;
            g.mesh.rotation.y = -tSec * 2.5;
            if (Math.hypot(p.x - g.x, p.z - g.z) < 1.9) {
                g.collected = true;
                g.mesh.visible = false;
                this.audio.playSoftClick();
                this.setMicroCue('Mercy takes time — stay beside them.');
            }
        }

        // Good Samaritan: pause beside wounded traveler at Zone 1 to lift & join
        if (!rs.companionJoined && world.companionGroup) {
            const dComp = Math.hypot(p.x - world.companionGroup.position.x, p.z - world.companionGroup.position.z);
            if (dComp < 2.4) {
                rs.companionJoined = true;
                this.advanceBeat(1, 'Gather oil and cool water.');
            }
        }

        // Companion follows gently when player stays within escort range
        if (rs.companionJoined && world.companionGroup) {
            const cp = world.companionGroup.position;
            const dx = p.x - cp.x;
            const dz = p.z - cp.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 1.9 && dist < 8.5) {
                const followSpeed = 4.6;
                cp.x += (dx / dist) * followSpeed * dt;
                cp.z += (dz / dist) * followSpeed * dt;
                world.companionGroup.rotation.y = Math.atan2(dx, dz);
            } else if (dist >= 8.5) {
                this.setMicroCue('Slow down — wait for your companion.');
            }
        }

        // Bethlehem: Beat 1 on passing Zone 1, Beat 2 on checking closed inns
        if (isBethlehem) {
            if (rs.completedBeats < 1 && (p.z < -8 || rs.suppliesCollected >= 1)) {
                this.advanceBeat(1, 'Check the glowing inns ahead.');
            }
            for (let i = 0; i < world.inns.length; i += 1) {
                const inn = world.inns[i];
                if (inn.checked) continue;
                if (Math.hypot(p.x - inn.x, p.z - inn.z) < 4.8) {
                    inn.checked = true;
                    rs.innsChecked += 1;
                    this.audio.playSoftClick();
                    this.setMicroCue('No room at this crowded inn.');
                    if (rs.innsChecked >= 1 && rs.completedBeats < 2) {
                        this.advanceBeat(2, 'Follow the bright Bethlehem star.');
                    }
                }
            }
        }

        // Update directional target
        if (!rs.companionJoined && world.companionGroup) {
            world.activeTarget.set(world.companionGroup.position.x, 0, world.companionGroup.position.z);
        } else if (isBethlehem && rs.completedBeats >= 1 && rs.completedBeats < 2 && world.inns.length > 0) {
            const nextInn = world.inns.find((inn) => !inn.checked) || world.inns[0];
            world.activeTarget.set(nextInn.x, 0, nextInn.z);
        } else {
            const nextCollectible = world.collectibles.find((c) => !c.collected);
            if (nextCollectible && rs.completedBeats < 2) {
                world.activeTarget.set(nextCollectible.x, 0, nextCollectible.z);
            } else {
                world.activeTarget.set(0, 0, -34);
            }
        }

        // Goal arrival check (requires companion nearby!)
        if (rs.companionJoined && world.companionGroup && world.goalMarker) {
            const dPlayerGoal = Math.hypot(p.x - 0, p.z - (-34));
            const dCompGoal = Math.hypot(world.companionGroup.position.x - 0, world.companionGroup.position.z - (-34));
            if (dPlayerGoal < 4.5 && dCompGoal < 6.5) {
                this.advanceBeat(3, isBethlehem ? 'A humble stable welcomes you home.' : 'Safe shelter welcomes you both.');
                this.completeStoryRun();
            }
        }
    },

    stepSearchShepherd(dt, tSec, world) {
        const rs = this.runState;
        const p = world.playerGroup.position;

        // Beat 1: leave the pen into the misty hills
        if (rs.completedBeats < 1 && p.z < -7.5) {
            this.advanceBeat(1, 'Follow the golden chime ring.');
        }

        // Periodic expanding golden chime ring from the 100th sheep while still lost
        if (!rs.lostSheepFound && world.lostSheepGroup && world.chimeRing) {
            world.chimeRingAge += dt;
            const cycle = world.chimeRingAge % 3.0;
            const sc = 1 + (cycle / 3.0) * 10.5;
            world.chimeRing.scale.set(sc, sc, 1);
            world.chimeRing.material.opacity = Math.max(0, (1 - cycle / 3.0) * 0.72);

            rs.chimeCooldown -= dt;
            if (rs.chimeCooldown <= 0) {
                rs.chimeCooldown = 3.0;
                const dist = Math.hypot(p.x - world.lostSheepGroup.position.x, p.z - world.lostSheepGroup.position.z);
                this.audio.playDistantChime(Math.min(1, dist / 34));
            }

            const dLost = Math.hypot(p.x - world.lostSheepGroup.position.x, p.z - world.lostSheepGroup.position.z);
            world.activeTarget.set(world.lostSheepGroup.position.x, 0, world.lostSheepGroup.position.z);
            if (dLost < 2.5) {
                rs.lostSheepFound = true;
                world.chimeRing.visible = false;
                this.advanceBeat(2, 'Found! Guide the lost sheep home.');
            }
        } else if (rs.lostSheepFound && world.lostSheepGroup) {
            // Guide the 100th sheep smoothly back to the pen at (0, 0, 0)
            const sp = world.lostSheepGroup.position;
            const dx = p.x - sp.x;
            const dz = p.z - sp.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 1.6) {
                const followSpeed = 5.4;
                sp.x += (dx / dist) * followSpeed * dt;
                sp.z += (dz / dist) * followSpeed * dt;
                sp.y = Math.abs(Math.sin(tSec * 8)) * 0.14;
                world.lostSheepGroup.rotation.y = Math.atan2(dx, dz);
            }
            world.activeTarget.set(0, 0, 0);

            const dPen = Math.hypot(p.x, p.z);
            const dSheepPen = Math.hypot(sp.x, sp.z);
            if (dPen < 7.2 && dSheepPen < 8.5) {
                this.advanceBeat(3, 'Rejoice! The flock is whole.');
                this.completeStoryRun();
            }
        }
    },

    stepGatherMultiply(_dt, tSec, world) {
        const p = world.playerGroup.position;
        let nearest = null;
        let nearestDist = Infinity;
        for (let i = 0; i < world.crowdClusters.length; i += 1) {
            const cl = world.crowdClusters[i];
            if (cl.fed) continue;
            const d = Math.hypot(p.x - cl.x, p.z - cl.z);
            cl.ring.scale.setScalar(1 + Math.sin(tSec * 3.5 + i) * 0.06);
            if (d < nearestDist) {
                nearestDist = d;
                nearest = cl;
            }
            // Gentle auto-share when walking right into the center, OR tap Share within 4.4 units
            if (d < 2.2) {
                this.feedHillsideCluster(cl);
            }
        }
        if (nearest) {
            world.activeTarget.set(nearest.x, 0, nearest.z);
        }
    },

    renderSparkOverlay() {
        if (!this.sparkEl || !this.story) return;
        const s = this.story;
        const lv = this.activeLevel;

        if (this.isFiveLevelMode() && lv) {
            const gateCount = Array.isArray(lv.echoGates) ? lv.echoGates.length : 1;
            const gateWord = gateCount === 1 ? '1 Echo Gate' : `${gateCount} Echo Gates`;
            this.sparkEl.hidden = false;
            this.sparkEl.innerHTML = `
                <div class="ksr-spark-card ksr-spark-card--five" role="document">
                    <button type="button" class="ksr-close-x ksr-spark-card__close" data-ksr-close="1" aria-label="Close Story Rescue">✕</button>
                    <div class="ksr-spark-head-row">
                        <span class="ksr-spark-badge">📖 ${escapeHtml(s.icon)} Lv ${lv.levelNum}/5</span>
                        <span class="ksr-scripture-pill">${escapeHtml(lv.scriptureRef)}</span>
                    </div>
                    <h2 class="ksr-spark-title">${escapeHtml(s.title)}</h2>
                    <p class="ksr-spark-sub">Level ${lv.levelNum}: ${escapeHtml(lv.title)} · <span class="ksr-scripture-sub">${escapeHtml(s.scriptureRef)}</span></p>
                    <p class="ksr-spark-hook">${escapeHtml(s.sparkHook)}</p>
                    <div class="ksr-goal-box" data-ksr-goal-box="1">
                        <p class="ksr-goal-box__summary">🎯 Goal: ${escapeHtml(lv.goalSummary)}</p>
                        <div class="ksr-goal-grid">
                            <div class="ksr-goal-item"><span>⏳ Time Limit</span><strong>${escapeHtml(formatClock(lv.timeLimitSeconds))}</strong></div>
                            <div class="ksr-goal-item"><span>🥇 Gold Par Target</span><strong>${escapeHtml(formatClock(lv.parSeconds))} or ${lv.goldTargetScore} pts</strong></div>
                            <div class="ksr-goal-item"><span>🚪 Echo Gates</span><strong>${escapeHtml(gateWord)}</strong></div>
                            <div class="ksr-goal-item"><span>🌪️ Trail Hazards</span><strong>${lv.hazardsCount} active</strong></div>
                        </div>
                        <p class="ksr-goal-box__sprite">✨ <strong>Bonus (Silver):</strong> Find the Hidden Ember Sprite off the main path — <span>${escapeHtml(lv.spriteHint || 'Check side alcoves off the main trail.')}</span></p>
                        <p class="ksr-goal-box__controls">🧭 Move with thumbstick or WASD/Arrows · Walk through matching Echo Gate arches</p>
                    </div>
                    <div class="ksr-spark-actions">
                        <button type="button" class="eh-btn-primary ksr-btn-begin" data-ksr-begin="1">Begin Level ${lv.levelNum} →</button>
                        <button type="button" class="eh-btn-secondary" data-ksr-open-standings="1">🏆 Standings</button>
                    </div>
                </div>
            `;
            return;
        }

        const goalSummary = s.goalSummary || `Complete 3 checkpoints in ${s.title}`;
        const steps = Array.isArray(s.stepObjectives) && s.stepObjectives.length > 0
            ? s.stepObjectives
            : (Array.isArray(s.zones) ? s.zones.map((z) => z.cue || z.label) : []);
        const controlsHint = s.controlsHint || 'Move with thumbstick or WASD/Arrows · Follow the golden beacon';
        this.sparkEl.hidden = false;
        this.sparkEl.innerHTML = `
            <div class="ksr-spark-card" role="document">
                <button type="button" class="ksr-close-x ksr-spark-card__close" data-ksr-close="1" aria-label="Close Story Rescue">✕</button>
                <div class="ksr-spark-badge">📖 ${escapeHtml(s.icon)} ${escapeHtml(s.scriptureRef)}</div>
                <h2 class="ksr-spark-title">📖 ${escapeHtml(s.title)}</h2>
                <p class="ksr-spark-sub">${escapeHtml(s.subtitle)}</p>
                <p class="ksr-spark-hook">${escapeHtml(s.sparkHook)}</p>
                <div class="ksr-goal-box" data-ksr-goal-box="1">
                    <p class="ksr-goal-box__summary">🎯 Goal: ${escapeHtml(goalSummary)}</p>
                    ${steps.length > 0 ? `
                        <ol class="ksr-goal-steps">
                            ${steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}
                        </ol>
                    ` : ''}
                    <p class="ksr-goal-box__controls">🧭 ${escapeHtml(controlsHint)}</p>
                </div>
                <div class="ksr-spark-meta">
                    <span>⏱️ Par ${escapeHtml(formatClock(s.parSeconds))}</span>
                    <span>✨ Hidden Ember Sprite</span>
                    <span>🥉 🥈 🥇 Stamps</span>
                </div>
                <div class="ksr-spark-actions">
                    <button type="button" class="eh-btn-primary ksr-btn-begin" data-ksr-begin="1">Begin Journey →</button>
                    <button type="button" class="eh-btn-ghost ksr-btn-skip" data-ksr-begin="1">Skip Intro</button>
                </div>
            </div>
        `;
    },

    renderHUD() {
        if (!this.hudEl || !this.story) return;
        const s = this.story;
        const lv = this.activeLevel;
        const rs = this.runState;
        const playing = rs.phase === 'playing';
        const muteIcon = this.audio.muted ? '🔇' : '🔊';
        const obj = this.getActiveObjective();

        if (this.isFiveLevelMode() && lv) {
            const rem = Math.max(0, Math.ceil(rs.remainingSec));
            const timerClass = rem < 25 ? 'ksr-timer ksr-timer--urgent' : (rem < 60 ? 'ksr-timer ksr-timer--warn' : 'ksr-timer');
            const spriteClass = rs.spriteFound ? 'ksr-sprite-pill ksr-sprite-pill--found' : 'ksr-sprite-pill';
            const spriteText = rs.spriteFound ? '✨ 1/1!' : '✨ 0/1';
            const echoBannerHtml = this.buildEchoBannerHtml();

            this.hudEl.innerHTML = `
                <div class="ksr-topbar ksr-topbar--five">
                    <div class="ksr-topbar__left">
                        <span class="ksr-story-pill">
                            <span aria-hidden="true">${escapeHtml(s.icon)}</span>
                            <strong>Lv ${lv.levelNum}/5</strong>
                            <span class="ksr-scripture-pill">${escapeHtml(lv.scriptureRef)}</span>
                        </span>
                        <span class="${timerClass}" data-ksr-timer="1" aria-label="Remaining Time">⏳ ${escapeHtml(formatClock(rem))}</span>
                        <span class="ksr-score-pill" data-ksr-score="1">⭐ ${rs.currentScore} · ×${rs.currentStreak}</span>
                        <span class="${spriteClass}" data-ksr-sprite="1" title="Hidden Ember Sprite">${spriteText}</span>
                    </div>
                    <div class="ksr-topbar__right">
                        ${playing ? '<button type="button" class="ksr-save-btn" data-ksr-save="1" aria-label="Save Progress">💾 Save</button>' : ''}
                        <button type="button" class="eh-icon-btn eh-icon-btn--square" data-ksr-toggle-audio="1" aria-label="Toggle Audio" title="Toggle Audio">${muteIcon}</button>
                        <button type="button" class="eh-icon-btn eh-icon-btn--square eh-icon-btn--close" data-ksr-close="1" aria-label="Stop or Close Story Rescue" title="Stop or Close">✕</button>
                    </div>
                </div>
                ${playing ? `
                    <div class="ksr-cue-wrap">
                        <div class="ksr-objective-pill" data-ksr-objective="1" aria-live="polite">
                            <span class="ksr-objective-pill__step">Step ${obj.stepNum}/${obj.totalSteps}</span>
                            <span>${escapeHtml(obj.label)}</span>
                        </div>
                        <div class="ksr-echo-slot" data-ksr-echo-banner="1">${echoBannerHtml}</div>
                        <div class="ksr-cue-pill" data-ksr-cue="1" aria-live="polite">${escapeHtml(rs.microCue)}</div>
                    </div>
                    <div class="ksr-controls">
                        <div class="ksr-joystick" data-ksr-joystick="1" role="application" aria-label="Move Avatar">
                            <div class="ksr-joystick__knob" data-ksr-joystick-knob="1"></div>
                        </div>
                        <button type="button" class="ksr-action-btn" data-ksr-action="1">
                            <span aria-hidden="true">✨</span>
                            <span>${escapeHtml(rs.actionLabel)}</span>
                        </button>
                    </div>
                ` : ''}
            `;
            return;
        }

        const beatsHtml = [1, 2, 3].map((b) => {
            const done = rs.completedBeats >= b;
            return `<span class="ksr-beat-dot ${done ? 'ksr-beat-dot--done' : ''}" aria-label="Checkpoint ${b}${done ? ' complete' : ''}">${b}</span>`;
        }).join('<span class="ksr-beat-sep" aria-hidden="true">·</span>');

        const extraCounter = s.template === 'gather_multiply'
            ? `<div class="ksr-extra-chip" data-ksr-basket="1">🍞 ${rs.loavesCount} · 🐟 ${rs.fishCount} · ${rs.fedClusters}/${rs.totalClusters} groups</div>`
            : (rs.spriteFound ? '<div class="ksr-extra-chip ksr-extra-chip--sprite">✨ Sprite Found!</div>' : '');

        this.hudEl.innerHTML = `
            <div class="ksr-topbar">
                <div class="ksr-topbar__left">
                    <span class="ksr-story-pill">
                        <span aria-hidden="true">${escapeHtml(s.icon)}</span>
                        <strong>${escapeHtml(s.title)}</strong>
                    </span>
                    <span class="ksr-beats" data-ksr-beats="1">${beatsHtml}</span>
                    <span class="ksr-timer" data-ksr-timer="1">⏱️ ${escapeHtml(formatClock(rs.elapsedSec))} / ${escapeHtml(formatClock(s.parSeconds))}</span>
                </div>
                <div class="ksr-topbar__right">
                    <button type="button" class="eh-icon-btn eh-icon-btn--square" data-ksr-toggle-audio="1" aria-label="Toggle Audio" title="Toggle Audio">${muteIcon}</button>
                    <button type="button" class="eh-icon-btn eh-icon-btn--square eh-icon-btn--close" data-ksr-close="1" aria-label="Close Story Rescue" title="Close Story Rescue">✕</button>
                </div>
            </div>
            ${playing ? `
                <div class="ksr-cue-wrap">
                    <div class="ksr-objective-pill" data-ksr-objective="1" aria-live="polite">
                        <span class="ksr-objective-pill__step">Step ${obj.stepNum}/${obj.totalSteps}</span>
                        <span>${escapeHtml(obj.label)}</span>
                    </div>
                    <div class="ksr-cue-pill" data-ksr-cue="1" aria-live="polite">${escapeHtml(rs.microCue)}</div>
                    ${extraCounter}
                </div>
                <div class="ksr-controls">
                    <div class="ksr-joystick" data-ksr-joystick="1" role="application" aria-label="Move Avatar">
                        <div class="ksr-joystick__knob" data-ksr-joystick-knob="1"></div>
                    </div>
                    <button type="button" class="ksr-action-btn" data-ksr-action="1">
                        <span aria-hidden="true">${s.template === 'gather_multiply' ? '🍞' : (s.template === 'search_shepherd' ? '🔔' : '✨')}</span>
                        <span>${escapeHtml(rs.actionLabel)}</span>
                    </button>
                </div>
            ` : ''}
        `;
    },

    buildEchoBannerHtml() {
        const rs = this.runState;
        const world = this.world;
        const parts = [];
        if (rs.echoFeedbackText) {
            const fbCls = rs.echoFeedbackKind === 'warn' ? 'ksr-echo-feedback ksr-echo-feedback--warn' : 'ksr-echo-feedback ksr-echo-feedback--good';
            parts.push(`<div class="${fbCls}" role="status">${escapeHtml(rs.echoFeedbackText)}</div>`);
        }
        if (world && Array.isArray(world.echoGates) && rs.activeEchoGateIndex >= 0) {
            const g = world.echoGates[rs.activeEchoGateIndex];
            if (g && !g.cleared && g.data) {
                const laneTags = g.choiceCount === 2 ? ['Left', 'Right'] : ['Left', 'Center', 'Right'];
                const laneClasses = ['ksr-echo-lane--a', 'ksr-echo-lane--b', 'ksr-echo-lane--c'];
                const choicesHtml = (g.data.choices || []).map((ch, idx) => `
                    <button type="button" class="ksr-echo-lane-chip ${laneClasses[idx % 3]}" data-ksr-echo-choice="${g.index}:${idx}">
                        <span class="ksr-echo-lane-tag">${laneTags[idx] || String(idx + 1)}</span>
                        <span>${escapeHtml(ch)}</span>
                    </button>
                `).join('');
                parts.push(`
                    <div class="ksr-echo-gate-banner" data-ksr-echo-gate-id="${escapeHtml(g.data.id || '')}">
                        <div class="ksr-echo-gate-banner__head">
                            <span class="ksr-echo-gate-label">🚪 Echo Gate ${g.index + 1}/${world.echoGates.length}</span>
                            <span class="ksr-scripture-pill">${escapeHtml(g.data.verseRef || '')}</span>
                        </div>
                        <div class="ksr-echo-gate-prompt">${escapeHtml(g.data.prompt || '')}</div>
                        <div class="ksr-echo-lane-row">${choicesHtml}</div>
                    </div>
                `);
            }
        }
        return parts.join('');
    },

    updateEchoBanner() {
        const slot = this.hudEl && this.hudEl.querySelector('[data-ksr-echo-banner]');
        if (slot) {
            slot.innerHTML = this.buildEchoBannerHtml();
        }
    },

    updateHudTimer() {
        const el = this.hudEl && this.hudEl.querySelector('[data-ksr-timer]');
        if (!el || !this.story) return;
        if (this.isFiveLevelMode()) {
            const rem = Math.max(0, Math.ceil(this.runState.remainingSec));
            el.textContent = `⏳ ${formatClock(rem)}`;
            el.className = rem < 25 ? 'ksr-timer ksr-timer--urgent' : (rem < 60 ? 'ksr-timer ksr-timer--warn' : 'ksr-timer');
        } else {
            el.textContent = `⏱️ ${formatClock(this.runState.elapsedSec)} / ${formatClock(this.story.parSeconds)}`;
        }
    },

    updateHudDynamic() {
        if (this.runState.phase !== 'playing') return;
        const objEl = this.hudEl && this.hudEl.querySelector('[data-ksr-objective]');
        if (objEl) {
            const obj = this.getActiveObjective();
            objEl.innerHTML = `<span class="ksr-objective-pill__step">Step ${obj.stepNum}/${obj.totalSteps}</span><span>${escapeHtml(obj.label)}</span>`;
        }
        if (this.isFiveLevelMode()) {
            const scoreEl = this.hudEl && this.hudEl.querySelector('[data-ksr-score]');
            if (scoreEl) {
                scoreEl.textContent = `⭐ ${this.runState.currentScore} · ×${this.runState.currentStreak}`;
            }
            const spriteEl = this.hudEl && this.hudEl.querySelector('[data-ksr-sprite]');
            if (spriteEl) {
                spriteEl.textContent = this.runState.spriteFound ? '✨ 1/1!' : '✨ 0/1';
                spriteEl.className = this.runState.spriteFound ? 'ksr-sprite-pill ksr-sprite-pill--found' : 'ksr-sprite-pill';
            }
            return;
        }
        const beatsEl = this.hudEl && this.hudEl.querySelector('[data-ksr-beats]');
        if (beatsEl) {
            beatsEl.innerHTML = [1, 2, 3].map((b) => {
                const done = this.runState.completedBeats >= b;
                return `<span class="ksr-beat-dot ${done ? 'ksr-beat-dot--done' : ''}">${b}</span>`;
            }).join('<span class="ksr-beat-sep" aria-hidden="true">·</span>');
        }
        const basketEl = this.hudEl && this.hudEl.querySelector('[data-ksr-basket]');
        if (basketEl && this.story && this.story.template === 'gather_multiply') {
            basketEl.textContent = `🍞 ${this.runState.loavesCount} · 🐟 ${this.runState.fishCount} · ${this.runState.fedClusters}/${this.runState.totalClusters} groups`;
        } else if (this.runState.spriteFound && !this.hudEl.querySelector('.ksr-extra-chip--sprite')) {
            const wrap = this.hudEl.querySelector('.ksr-cue-wrap');
            if (wrap) {
                const chip = document.createElement('div');
                chip.className = 'ksr-extra-chip ksr-extra-chip--sprite';
                chip.textContent = '✨ Sprite Found!';
                wrap.appendChild(chip);
            }
        }
    },

    renderRankingTableHtml(rankingData, rankingLoading, offlineNote) {
        if (rankingLoading && !rankingData) {
            return '<div class="ksr-rank-loading">Loading Story Standings…</div>';
        }
        const standing = rankingData && rankingData.callerStanding ? rankingData.callerStanding : null;
        const players = rankingData && Array.isArray(rankingData.topPlayers) ? rankingData.topPlayers.slice(0, 10) : [];
        const totalPlayers = rankingData ? Math.max(0, Number(rankingData.totalPlayers) || 0) : 0;
        const disclaimer = (rankingData && rankingData.disclaimer) || LEADERBOARD_DISCLAIMER;

        let standingBanner = '';
        if (standing) {
            if (standing.isIncognito) {
                standingBanner = `
                    <div class="ksr-standing-banner ksr-standing-banner--incognito">
                        <div><strong>Your Story Total: ${Number(standing.score) || 0} pts</strong> · ${Number(standing.levelsCleared) || 0}/5 cleared</div>
                        <small>🔒 Hidden from public rankings (Incognito ON)</small>
                    </div>
                `;
            } else {
                const rankLabel = standing.rank ? `#${standing.rank} of ${totalPlayers}` : (totalPlayers > 0 ? `Unranked (${totalPlayers} players)` : 'First on the board!');
                const gapLabel = standing.rank === 1
                    ? '🏆 Leading the Story Board!'
                    : (standing.gapToNext > 0 ? `${standing.gapToNext} pts to next rank` : 'Clear a level to post your score!');
                standingBanner = `
                    <div class="ksr-standing-banner">
                        <div><strong>Total Story Score: ${Number(standing.score) || 0} pts</strong></div>
                        <div class="ksr-standing-rank"><span>${escapeHtml(rankLabel)}</span> · <small>${escapeHtml(gapLabel)}</small></div>
                    </div>
                `;
            }
        } else if (this.checkpointState) {
            standingBanner = `
                <div class="ksr-standing-banner">
                    <div><strong>Total Story Score: ${Number(this.checkpointState.campaignScore) || 0} pts</strong></div>
                    <div class="ksr-standing-rank"><small>${escapeHtml(offlineNote || 'Rankings sync when back online')}</small></div>
                </div>
            `;
        }

        const listHtml = players.length > 0
            ? `
                <ol class="ksr-rank-list" data-ksr-leaderboard="1">
                    ${players.map((p) => {
                        const dotHex = p.robeColor && ROBE_HEX_MAP[p.robeColor] ? ROBE_HEX_MAP[p.robeColor] : '#EA580C';
                        return `
                            <li class="ksr-rank-row ${p.isSelf ? 'ksr-rank-row--self' : ''}">
                                <span class="ksr-rank-num">#${Number(p.rank) || 1}</span>
                                <span class="ksr-rank-dot" style="background:${escapeHtml(dotHex)}" aria-hidden="true"></span>
                                <span class="ksr-rank-name">${escapeHtml(p.displayName || 'Friend')}${p.isSelf ? ' <em>(YOU)</em>' : ''}</span>
                                <span class="ksr-rank-lv">Lv ${Number(p.levelsCleared) || 0}/5</span>
                                <strong class="ksr-rank-pts">${Number(p.campaignScore) || 0} pts</strong>
                            </li>
                        `;
                    }).join('')}
                </ol>
            `
            : `<p class="ksr-rank-empty">${escapeHtml(offlineNote || 'Be the first player on this Story Standings board!')}</p>`;

        return `
            <div class="ksr-rank-section">
                <div class="ksr-rank-section__head">
                    <strong>🏆 Top 10 Players</strong>
                    ${totalPlayers > 0 ? `<small>${totalPlayers} ${totalPlayers === 1 ? 'player' : 'players'}</small>` : ''}
                </div>
                ${standingBanner}
                ${offlineNote ? `<p class="ksr-offline-note">📡 ${escapeHtml(offlineNote)}</p>` : ''}
                ${listHtml}
                <p class="ksr-disclaimer">${escapeHtml(disclaimer)}</p>
            </div>
        `;
    },

    renderSummaryCard() {
        if (!this.cardEl || !this.story) return;
        const s = this.story;
        const lv = this.activeLevel;
        const rs = this.runState;

        if (this.isFiveLevelMode() && lv) {
            const reason = rs.summaryReason || 'completed';
            const res = rs.submitResult || (reason === 'completed' ? this.buildOfflineFiveLevelResult(s, lv, {
                durationSeconds: Math.max(30, Math.round(rs.elapsedSec + rs.penaltySec)),
                spriteFound: rs.spriteFound,
                echoFirstTryCount: rs.echoFirstTryCount,
                maxStreak: rs.maxStreak
            }) : null);

            const lvlRes = res && res.levelResult ? res.levelResult : null;
            const breakdown = res && res.scoreBreakdown ? res.scoreBreakdown : null;
            const stamps = lvlRes && lvlRes.stamps
                ? lvlRes.stamps
                : { bronze: reason === 'completed', silver: Boolean(rs.spriteFound), gold: false };
            const rewards = res && res.rewards ? res.rewards : null;
            const card = (res && res.storyCard) || s;
            const paragraphs = Array.isArray(card.fullStorySummary) ? card.fullStorySummary : [];

            const headingMap = {
                completed: `Level ${lv.levelNum} Cleared!`,
                saved: `Progress Saved · Lv ${lv.levelNum}/5`,
                stopped: `Journey Paused · Lv ${lv.levelNum}/5`,
                time_up: `Time’s Up · Lv ${lv.levelNum}/5`,
                standings: `Story Standings`
            };
            const headingText = headingMap[reason] || `Level ${lv.levelNum}/5`;
            const durSec = lvlRes ? lvlRes.durationSeconds : Math.round(rs.elapsedSec + rs.penaltySec);

            const bronzeLine = stamps.bronze
                ? '✅ Bronze · Cleared'
                : '◯ Bronze · Reach the finish to clear';
            const silverLine = stamps.silver
                ? '✅ Silver · Sprite Found!'
                : '◯ Silver · Sprite Not Found (check side alcoves!)';
            const goldLine = stamps.gold
                ? `✅ Gold · Beat Par ${formatClock(durSec)} / ${formatClock(lv.parSeconds)}`
                : `◯ Gold · Beat Par ${formatClock(lv.parSeconds)} or ${lv.goldTargetScore} pts`;

            const rewardChips = [];
            if (rewards) {
                if (rewards.livingWater > 0) rewardChips.push(`💧 +${rewards.livingWater} Living Water`);
                if (rewards.emberSparks > 0) rewardChips.push(`✨ +${rewards.emberSparks} Ember Sparks`);
                if (rewards.lifePoints > 0) rewardChips.push(`🔥 +${rewards.lifePoints} FOG Life Points (Story Finale!)`);
                if (rewards.dailyReplayCapReached) rewardChips.push('📖 Daily bonus cap (3/day) reached');
            }

            const rankingHtml = this.renderRankingTableHtml(
                rs.rankingData || (res && res.ranking) || null,
                rs.rankingLoading,
                rs.rankingOfflineNote || (rs.offlineQueued ? 'Rankings sync when back online' : '')
            );

            const footerButtons = [];
            if (reason === 'completed' && lv.levelNum < 5) {
                footerButtons.push(`<button type="button" class="eh-btn-primary" data-ksr-next-level="${lv.levelNum + 1}">Next Level (Lv ${lv.levelNum + 1}) →</button>`);
            } else if (reason === 'saved' || reason === 'stopped') {
                footerButtons.push(`<button type="button" class="eh-btn-primary" data-ksr-resume="1">▶ Resume Lv ${lv.levelNum}</button>`);
            } else if (reason === 'standings') {
                footerButtons.push('<button type="button" class="eh-btn-primary" data-ksr-back-briefing="1">← Back to Briefing</button>');
            }
            if (reason !== 'standings') {
                footerButtons.push('<button type="button" class="eh-btn-secondary" data-ksr-play-again="1">↺ Retry Level</button>');
            }
            footerButtons.push(`<button type="button" class="eh-btn-secondary" data-ksr-toggle-story-card="1">${rs.storyCardOpen ? 'Hide Story Card' : '📖 Read Story Card'}</button>`);
            footerButtons.push('<button type="button" class="eh-btn-ghost" data-ksr-open-treasury="1">🗺️ Back to Story Map</button>');

            this.cardEl.hidden = false;
            this.cardEl.innerHTML = `
                <div class="ksr-story-card ksr-ranking-popup" data-ksr-ranking-popup="1" role="document">
                    <div class="ksr-story-card__head">
                        <div>
                            <div class="ksr-spark-head-row ksr-spark-head-row--left">
                                <span class="ksr-spark-badge">${escapeHtml(s.icon)} ${escapeHtml(headingText)}</span>
                                <span class="ksr-scripture-pill">${escapeHtml(lv.scriptureRef)}</span>
                            </div>
                            <h3 class="ksr-story-card__title">${escapeHtml(s.title)} · Lv ${lv.levelNum}: ${escapeHtml(lv.title)}</h3>
                        </div>
                        <button type="button" class="ksr-close-x" data-ksr-close="1" aria-label="Close">✕</button>
                    </div>
                    <div class="ksr-story-card__body">
                        ${reason !== 'standings' ? `
                            <div class="ksr-stamps-checklist" data-ksr-stamps="1" aria-label="Level Stamps">
                                <div class="ksr-stamp-check ${stamps.bronze ? 'ksr-stamp-check--done' : ''}">${escapeHtml(bronzeLine)}</div>
                                <div class="ksr-stamp-check ${stamps.silver ? 'ksr-stamp-check--done' : ''}">${escapeHtml(silverLine)}</div>
                                <div class="ksr-stamp-check ${stamps.gold ? 'ksr-stamp-check--done' : ''}">${escapeHtml(goldLine)}</div>
                            </div>
                        ` : ''}

                        ${breakdown ? `
                            <div class="ksr-score-breakdown" data-ksr-score-breakdown="1">
                                <div class="ksr-score-breakdown__head">
                                    <strong>Run Score: ${breakdown.totalScore} pts</strong>
                                    ${lvlRes && lvlRes.isNewPersonalBest ? '<span class="ksr-pb-badge">✨ New Personal Best!</span>' : ''}
                                </div>
                                <div class="ksr-score-grid">
                                    <span>Base Clear</span><strong>+${breakdown.baseScore}</strong>
                                    <span>Time Bonus (${breakdown.remainingSeconds}s left)</span><strong>+${breakdown.timeBonus}</strong>
                                    <span>Echo Gates (1st try)</span><strong>+${breakdown.echoBonus}</strong>
                                    <span>Best Streak</span><strong>+${breakdown.streakBonus}</strong>
                                    <span>Hidden Ember Sprite</span><strong>+${breakdown.spriteBonus}</strong>
                                </div>
                            </div>
                        ` : ''}

                        ${reason === 'completed' ? `
                            <div class="ksr-rewards-strip">
                                ${rs.submitting
                                    ? '<span class="ksr-reward-chip">Saving level progress…</span>'
                                    : rewardChips.map((c) => `<span class="ksr-reward-chip">${escapeHtml(c)}</span>`).join('')}
                            </div>
                        ` : ''}

                        ${rs.submitError ? `<p class="ksr-offline-note">${escapeHtml(rs.submitError)}</p>` : ''}

                        ${rankingHtml}

                        ${rs.storyCardOpen ? `
                            <div class="ksr-echo-box">
                                <div class="ksr-echo-box__label">Heart of the Story (${escapeHtml(s.scriptureRef)})</div>
                                <p class="ksr-echo-box__takeaway">${escapeHtml(card.storyCardEcho || s.storyCardEcho)}</p>
                                <div class="ksr-echo-box__catholic">
                                    <strong>Catholic Life Echo (Optional):</strong> ${escapeHtml(card.catechismEcho || s.catechismEcho)}
                                </div>
                                <div class="ksr-full-story-wrap">
                                    <button type="button" class="ksr-full-story-toggle" data-ksr-toggle-full="1" aria-expanded="${rs.fullStoryExpanded ? 'true' : 'false'}">
                                        <span>📖 Read the Full Story</span>
                                        <span aria-hidden="true">${rs.fullStoryExpanded ? '▴' : '▾'}</span>
                                    </button>
                                    ${rs.fullStoryExpanded ? `
                                        <div class="ksr-full-story-body">
                                            ${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
                                        </div>
                                    ` : ''}
                                </div>
                            </div>
                        ` : ''}
                    </div>
                    <div class="ksr-story-card__footer">
                        ${footerButtons.join('')}
                    </div>
                </div>
            `;
            return;
        }

        const res = rs.submitResult || this.buildOfflineOptimisticResult(s, {
            durationSeconds: Math.max(25, Math.round(rs.elapsedSec)),
            spriteFound: rs.spriteFound
        });
        const stamps = res.stamps || { bronze: true, silver: rs.spriteFound, gold: rs.elapsedSec <= s.parSeconds };
        const rewards = res.rewards || { livingWater: 0, emberSparks: 0, lifePoints: 0 };
        const card = res.storyCard || s;
        const paragraphs = Array.isArray(card.fullStorySummary) ? card.fullStorySummary : [];

        const rewardChips = [];
        if (rewards.livingWater > 0) rewardChips.push(`💧 +${rewards.livingWater} Living Water`);
        if (rewards.emberSparks > 0) rewardChips.push(`✨ +${rewards.emberSparks} Ember Sparks`);
        if (rewards.lifePoints > 0) rewardChips.push(`🔥 +${rewards.lifePoints} FOG Life Points (First-Time)`);
        if (rewardChips.length === 0) {
            rewardChips.push('📖 Replay complete — daily bonus cap (3/day) reached');
        }

        this.cardEl.hidden = false;
        this.cardEl.innerHTML = `
            <div class="ksr-story-card" role="document">
                <div class="ksr-story-card__head">
                    <div>
                        <span class="ksr-spark-badge">${escapeHtml(s.icon)} Story Card · ${escapeHtml(card.scriptureRef || s.scriptureRef)}</span>
                        <h3 class="ksr-story-card__title">${escapeHtml(card.title || s.title)}</h3>
                    </div>
                    <button type="button" class="ksr-close-x" data-ksr-close="1" aria-label="Back to Island">✕</button>
                </div>
                <div class="ksr-story-card__body">
                    <div class="ksr-stamps-checklist" data-ksr-stamps="1" aria-label="Story Mastery Stamps">
                        <div class="ksr-stamp-check ${stamps.bronze ? 'ksr-stamp-check--done' : ''}">${stamps.bronze ? '✅ Bronze · Story Completed' : '◯ Bronze · Complete Story'}</div>
                        <div class="ksr-stamp-check ${stamps.silver ? 'ksr-stamp-check--done' : ''}">${stamps.silver ? '✅ Silver · Ember Sprite Found!' : '◯ Silver · Sprite Not Found (check side alcoves!)'}</div>
                        <div class="ksr-stamp-check ${stamps.gold ? 'ksr-stamp-check--done' : ''}">${stamps.gold ? `✅ Gold · Beat Par ${escapeHtml(formatClock(res.durationSeconds || rs.elapsedSec))} / ${escapeHtml(formatClock(s.parSeconds))}` : `◯ Gold · Beat Par ${escapeHtml(formatClock(s.parSeconds))}`}</div>
                    </div>

                    <div class="ksr-rewards-strip">
                        ${rs.submitting
                            ? '<span class="ksr-reward-chip">Saving progress…</span>'
                            : rewardChips.map((c) => `<span class="ksr-reward-chip">${escapeHtml(c)}</span>`).join('')}
                    </div>

                    ${rs.offlineQueued ? '<p class="ksr-offline-note">📡 Saved offline — your stamps &amp; rewards will sync automatically when you reconnect.</p>' : ''}
                    ${rs.submitError ? `<p class="ksr-offline-note">${escapeHtml(rs.submitError)}</p>` : ''}

                    ${res.ranking ? this.renderRankingTableHtml(res.ranking, false, '') : ''}

                    <div class="ksr-echo-box">
                        <div class="ksr-echo-box__label">Heart of the Story</div>
                        <p class="ksr-echo-box__takeaway">${escapeHtml(card.storyCardEcho || s.storyCardEcho)}</p>
                        <div class="ksr-echo-box__catholic">
                            <strong>Catholic Life Echo (Optional):</strong> ${escapeHtml(card.catechismEcho || s.catechismEcho)}
                        </div>
                    </div>

                    <div class="ksr-full-story-wrap">
                        <button type="button" class="ksr-full-story-toggle" data-ksr-toggle-full="1" aria-expanded="${rs.fullStoryExpanded ? 'true' : 'false'}">
                            <span>📖 Read the Full Story</span>
                            <span aria-hidden="true">${rs.fullStoryExpanded ? '▴' : '▾'}</span>
                        </button>
                        ${rs.fullStoryExpanded ? `
                            <div class="ksr-full-story-body">
                                ${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
                            </div>
                        ` : ''}
                    </div>

                    <p class="ksr-disclaimer">${escapeHtml(res.disclaimer || PASTORAL_DISCLAIMER)}</p>
                </div>
                <div class="ksr-story-card__footer">
                    <button type="button" class="eh-btn-secondary" data-ksr-play-again="1">↺ Play Again</button>
                    <button type="button" class="eh-btn-secondary" data-ksr-open-treasury="1">📚 Story Treasury</button>
                    <button type="button" class="eh-btn-primary" data-ksr-close="1">← Back to Island</button>
                </div>
            </div>
        `;
    },

    bindListeners() {
        this.unbindListeners();

        const handleResize = () => {
            if (!this.renderer || !this.camera) return;
            const aspect = Math.max(0.4, window.innerWidth / Math.max(1, window.innerHeight));
            this.camera.aspect = aspect;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        };

        const handleKeyDown = (e) => {
            if (!this.isOpenFlag) return;
            if (e.code === 'Escape') {
                e.preventDefault();
                this.close();
                return;
            }
            if (this.runState.phase === 'spark' && (e.code === 'Space' || e.code === 'Enter')) {
                e.preventDefault();
                this.beginPlaying();
                return;
            }
            if (this.runState.phase === 'playing') {
                if (e.code === 'Space' || e.code === 'Enter') {
                    e.preventDefault();
                    this.triggerContextAction();
                    return;
                }
                if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
                    this.input.keys.add(e.code);
                }
            }
        };

        const handleKeyUp = (e) => {
            this.input.keys.delete(e.code);
        };

        const handleClick = (e) => {
            const target = e.target;
            if (!target || typeof target.closest !== 'function') return;

            if (target.closest('[data-ksr-save]')) {
                this.audio.playSoftClick();
                void this.saveCheckpointAndShowRanking('saved');
                return;
            }
            if (target.closest('[data-ksr-open-standings]')) {
                this.audio.playSoftClick();
                void this.openStandingsView();
                return;
            }
            if (target.closest('[data-ksr-back-briefing]')) {
                this.audio.playSoftClick();
                this.runState.phase = 'spark';
                if (this.cardEl) {
                    this.cardEl.hidden = true;
                    this.cardEl.innerHTML = '';
                }
                this.renderSparkOverlay();
                return;
            }
            if (target.closest('[data-ksr-resume]')) {
                this.resumePlayingFromPopup();
                return;
            }
            const nextLvBtn = target.closest('[data-ksr-next-level]');
            if (nextLvBtn) {
                this.audio.playSoftClick();
                const nextLv = Math.max(1, Math.min(5, Number(nextLvBtn.getAttribute('data-ksr-next-level')) || (this.levelNum + 1)));
                const currentStory = this.story;
                const currentOpts = {
                    ...this.options,
                    story: currentStory,
                    levelNum: nextLv,
                    checkpoint: this.checkpointState || { currentLevel: nextLv, highestUnlockedLevel: nextLv },
                    allowAnyLevel: true
                };
                this.open(currentStory.slug, currentOpts);
                return;
            }
            if (target.closest('[data-ksr-toggle-story-card]')) {
                this.audio.playSoftClick();
                this.runState.storyCardOpen = !this.runState.storyCardOpen;
                this.renderSummaryCard();
                return;
            }
            const echoBtn = target.closest('[data-ksr-echo-choice]');
            if (echoBtn && this.runState.phase === 'playing') {
                const raw = String(echoBtn.getAttribute('data-ksr-echo-choice') || '');
                const parts = raw.split(':').map(Number);
                if (parts.length === 2 && Number.isInteger(parts[0]) && Number.isInteger(parts[1])) {
                    this.resolveEchoGateChoice(parts[0], parts[1]);
                }
                return;
            }
            if (target.closest('[data-ksr-close]')) {
                this.audio.playSoftClick();
                if (this.isFiveLevelMode() && this.runState.phase === 'playing') {
                    void this.saveCheckpointAndShowRanking('stopped');
                } else {
                    this.close();
                }
                return;
            }
            if (target.closest('[data-ksr-begin]')) {
                this.beginPlaying();
                return;
            }
            if (target.closest('[data-ksr-toggle-audio]')) {
                const muted = this.audio.toggleMute();
                if (this.options && typeof this.options.onAudioToggle === 'function') {
                    try { this.options.onAudioToggle(muted); } catch (_err) {}
                }
                this.renderHUD();
                return;
            }
            if (target.closest('[data-ksr-action]')) {
                this.triggerContextAction();
                return;
            }
            if (target.closest('[data-ksr-toggle-full]')) {
                this.audio.playSoftClick();
                this.runState.fullStoryExpanded = !this.runState.fullStoryExpanded;
                this.renderSummaryCard();
                return;
            }
            if (target.closest('[data-ksr-play-again]')) {
                this.audio.playSoftClick();
                const currentStory = this.story;
                const currentOpts = {
                    ...this.options,
                    story: currentStory,
                    levelNum: this.levelNum,
                    checkpoint: this.checkpointState
                };
                this.open(currentStory.slug, currentOpts);
                return;
            }
            if (target.closest('[data-ksr-open-treasury]')) {
                this.audio.playSoftClick();
                this.close({ openTreasury: true });
            }
        };

        const handlePointerDown = (e) => {
            const joy = e.target && typeof e.target.closest === 'function'
                ? e.target.closest('[data-ksr-joystick]')
                : null;
            if (!joy || this.runState.phase !== 'playing') return;
            const rect = joy.getBoundingClientRect();
            this.input.joyPointerId = e.pointerId;
            this.input.joyOriginX = rect.left + rect.width / 2;
            this.input.joyOriginY = rect.top + rect.height / 2;
            this.updateJoystickFromPointer(e.clientX, e.clientY);
        };

        const handlePointerMove = (e) => {
            if (this.input.joyPointerId === null || e.pointerId !== this.input.joyPointerId) return;
            this.updateJoystickFromPointer(e.clientX, e.clientY);
        };

        const handlePointerUp = (e) => {
            if (this.input.joyPointerId === null || e.pointerId !== this.input.joyPointerId) return;
            this.input.joyPointerId = null;
            this.input.joyX = 0;
            this.input.joyY = 0;
            const knob = this.hudEl && this.hudEl.querySelector('[data-ksr-joystick-knob]');
            if (knob) knob.style.transform = 'translate(-50%, -50%)';
        };

        const handleVisibility = () => {
            if (!this.isOpenFlag) return;
            if (document.hidden) {
                this.stopLoop();
                this.input.keys.clear();
            } else {
                this.startLoop();
            }
        };

        window.addEventListener('resize', handleResize);
        document.addEventListener('visibilitychange', handleVisibility);
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        if (this.overlayEl) {
            this.overlayEl.addEventListener('click', handleClick);
            this.overlayEl.addEventListener('pointerdown', handlePointerDown);
        }
        window.addEventListener('pointermove', handlePointerMove);
        window.addEventListener('pointerup', handlePointerUp);
        window.addEventListener('pointercancel', handlePointerUp);

        this.handlers = {
            handleResize,
            handleVisibility,
            handleKeyDown,
            handleKeyUp,
            handleClick,
            handlePointerDown,
            handlePointerMove,
            handlePointerUp
        };
    },

    updateJoystickFromPointer(clientX, clientY) {
        const maxR = 38;
        const dx = clientX - this.input.joyOriginX;
        const dy = clientY - this.input.joyOriginY;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(maxR, dist);
        const angle = Math.atan2(dy, dx);
        const ox = Math.cos(angle) * clamped;
        const oy = Math.sin(angle) * clamped;
        this.input.joyX = ox / maxR;
        this.input.joyY = oy / maxR;
        const knob = this.hudEl && this.hudEl.querySelector('[data-ksr-joystick-knob]');
        if (knob) {
            knob.style.transform = `translate(calc(-50% + ${ox.toFixed(1)}px), calc(-50% + ${oy.toFixed(1)}px))`;
        }
    },

    unbindListeners() {
        if (!this.handlers) return;
        const h = this.handlers;
        window.removeEventListener('resize', h.handleResize);
        if (h.handleVisibility && typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
            document.removeEventListener('visibilitychange', h.handleVisibility);
        }
        window.removeEventListener('keydown', h.handleKeyDown);
        window.removeEventListener('keyup', h.handleKeyUp);
        if (this.overlayEl) {
            this.overlayEl.removeEventListener('click', h.handleClick);
            this.overlayEl.removeEventListener('pointerdown', h.handlePointerDown);
        }
        window.removeEventListener('pointermove', h.handlePointerMove);
        window.removeEventListener('pointerup', h.handlePointerUp);
        window.removeEventListener('pointercancel', h.handlePointerUp);
        this.handlers = null;
    }
};

export const KoinoniaStoryRescue = {
    open: (slug, opts) => KoinoniaStoryRescueEngine.open(slug, opts),
    close: (extra) => KoinoniaStoryRescueEngine.close(extra),
    dispose: () => KoinoniaStoryRescueEngine.dispose(),
    isOpen: () => KoinoniaStoryRescueEngine.isOpen()
};

if (typeof window !== 'undefined') {
    window.KoinoniaStoryRescue = KoinoniaStoryRescue;
}

export default KoinoniaStoryRescue;
