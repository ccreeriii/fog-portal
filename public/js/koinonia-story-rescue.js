/* ==========================================================================
   FOG Portal v228 — Koinonia Story Rescue Engine (Full 7-Story / 35-Diorama Hard-Mode
   Challenge Rollout across all 7 playable Bible stories with 4-Choice, 8-Word Fill-in-the-Blank &
   Letter-Tile Cipher Locks, Study-to-Unlock Story Scroll, 2 Lifelines, Hidden
   Clue Stones, 4s Anti-Spam Lockout & Tighter Hazards + All-Season 35-World
   Wave 1 & Wave 2 Dioramas)
   public/js/koinonia-story-rescue.js

   Self-contained, mobile-first stylized 3D Bible & Catechism Story Engine:
   - Vendored Three.js (/vendor/three/three.module.min.js) — zero external CDNs.
   - 35 genuinely distinct 3D diorama world builders across all 7 active stories:
     * The Good Samaritan (Lv 1–5): market_shop_interior, canyon_ambush, forest_bridge,
       courtyard_wings, inn_interior_finale
     * The Lost Sheep (Lv 1–5 via koinonia-story-dioramas-w1b.js): sheepfold_yard,
       hillside_terraces, misty_thicket_search, cliff_cave_alcoves, village_feast_return
     * Loaves & Fishes (Lv 1–5 via koinonia-story-dioramas-w1b.js): lakeside_shore_gathering,
       hillside_market_supplies, amphitheater_seating, sharing_lanes_courtyard, twelve_baskets_finale
     * Road to Emmaus (Lv 1–5 via koinonia-story-dioramas-w2a.js): emmaus_gate_departure,
       emmaus_waystone_path, emmaus_scroll_terrace, emmaus_dusk_crossroad, emmaus_hearth_table
     * Parable of the Sower (Lv 1–5 via koinonia-story-dioramas-w2a.js): sower_field_shed,
       sower_footpath_edges, sower_rocky_terrace, sower_thorn_patch, sower_harvest_barn
     * Daniel's Steady Light (Lv 1–5 via koinonia-story-dioramas-w2b.js): daniel_scroll_courtroom,
       daniel_window_chamber, daniel_palace_courtyard, daniel_stone_den, daniel_dawn_ascent
     * David & the Smooth Stones (Lv 1–5 via koinonia-story-dioramas-w2b.js): david_pasture_camp,
       david_armor_tent, david_valley_brook, david_echo_ridge, david_valley_victory
   - Physical non-teleport Echo Gates (hinged doors, stone arches, timber gates, drawbridges,
     rolling stone seals) that swing/slide/roll/lower open while player walks through naturally.
   - 3 Lantern Charges, x1-x4 Combo Multiplier, Bonus Relics, Gold Split & #1 Leader Best.
   - Signature non-violent touches: pulsing golden bleat sound-ring beacon & companion lamb (Lost Sheep);
     crisp basket carry indicator & 0/12 leftover basket cluster counter (Loaves & Fishes);
     warm companion traveler silhouette & blooming hearth lantern glow (Road to Emmaus);
     crisp soil/growth stage visual indicators seed->sprout->golden wheat (Parable of the Sower);
     Prayer Pulse golden peace rings & rolling stone seal (Daniel's Steady Light);
     5 Virtue Stones counter (Trust/Calm/Truth/Brave/Humble) & golden Courage Pulse (David & the Smooth Stones).
   - Live player KoinoniaAvatar (buildAvatarParts / disposeAvatarParts) honoring
     guitar back clearance & opposite-hand lantern mirroring.
   - Eco Graphics Mode (DPR <= 1.25, shadows off), Starry Rest Mode atmosphere,
     Audio ON/OFF sync, Hidden Ember Sprite for Silver stamp, Gold par-time stamp.
   - Strict pastoral & youth safety: <= 8-word in-game micro-cues, zero free-text
     inputs, zero PII, optional post-run Story Card with plain-English Catholic
     Catechism echo & expandable "Read the Full Story" drawer.
   - Complete GPU dispose() (with forceContextLoss()), listener cleanup & rAF cancellation.
     Uses default WebGL backbuffer for 60 FPS mobile GPU hygiene.
   ========================================================================== */

import * as THREE from '/vendor/three/three.module.min.js';
import { buildWave1BDiorama as importedBuildWave1BDiorama } from './koinonia-story-dioramas-w1b.js?v=258';
import { buildWave2ADiorama as importedBuildWave2ADiorama } from './koinonia-story-dioramas-w2a.js?v=258';
import { buildWave2BDiorama as importedBuildWave2BDiorama } from './koinonia-story-dioramas-w2b.js?v=258';
import { KoinoniaMobileControls } from './koinonia-mobile-controls.js?v=258';
import { createMainMapCameraRig, createActivePlayerAvatar, applyMainMapLightingAndAtmosphere, stepAvatarHeading } from './koinonia-main-map-rig.js?v=258';

const STORY_OVERLAY_ID = 'koinoniaStoryRescueOverlay';

function resolveMobileControls() {
    if (typeof KoinoniaMobileControls !== 'undefined' && KoinoniaMobileControls) return KoinoniaMobileControls;
    if (typeof window !== 'undefined' && window.KoinoniaMobileControls) return window.KoinoniaMobileControls;
    return null;
}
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

const FALLBACK_SAMARITAN_LEVELS = Object.freeze([
    {
        "levelNum": 1,
        "title": "Jerusalem Market & Herbalist Shop",
        "locationName": "Jerusalem Market & Herbalist Shop",
        "zoneBadge": "Market & Shop",
        "dioramaType": "market_shop_interior",
        "scriptureRef": "Luke 10:30a",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Explore the market stalls and herbalist shop to gather oil, bandages, and water, find hidden Clue Stones, and unlock the City Gate Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 240,
        "parSeconds": 165,
        "goldTargetScore": 860,
        "trailLengthUnits": 112,
        "hazardsCount": 2,
        "hazardTypes": [
            "wind_gust",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "sam1-h1",
                "type": "wind_gust",
                "x": 1.5,
                "z": -26,
                "amp": 4,
                "speed": 1.25,
                "radius": 1.65
            },
            {
                "id": "sam1-h2",
                "type": "wind_gust",
                "x": -1.8,
                "z": -56,
                "amp": 4.2,
                "speed": 1.35,
                "radius": 1.65
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "oil_flask",
                "label": "Olive Oil Flask",
                "x": -5.2,
                "z": -16
            },
            {
                "key": "bandages",
                "label": "Linen Bandages",
                "x": 6.4,
                "z": -38
            },
            {
                "key": "water_skin",
                "label": "Cool Water Skin",
                "x": 4.8,
                "z": -45.5
            }
        ],
        "objectives": [
            {
                "id": "oil",
                "label": "Collect olive oil at market stalls",
                "targetType": "supply",
                "supplyIndex": 0
            },
            {
                "id": "shop",
                "label": "Enter herbalist shop for bandages & water",
                "targetType": "supply",
                "supplyIndex": 1
            },
            {
                "id": "gate1",
                "label": "Unlock Jerusalem Gate Letter Cipher",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "exit",
                "label": "Walk through the open city gate",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sam1-r1",
                "label": "Spice Pouch",
                "x": 5.5,
                "z": -26
            },
            {
                "id": "sam1-r2",
                "label": "Merchant Coin",
                "x": -6,
                "z": -56
            }
        ],
        "storyScroll": {
            "ref": "Luke 10:25–30a",
            "title": "The Steep Road Down from Jerusalem",
            "excerpt": "One day an expert in the law stood up to test Jesus and asked what he must do to inherit eternal life. Jesus pointed him to the greatest command: love God with all your heart and love your neighbor as yourself. Wanting to clarify his duty, the man asked who his neighbor really was. In reply, Jesus began a story about a traveler walking down the steep desert road from Jerusalem to Jericho."
        },
        "clueStones": [
            {
                "id": "sam1-cs1",
                "x": -7.8,
                "z": -28.5,
                "label": "Market Milestone",
                "hint": "The traveler walked steeply downhill from Jerusalem toward an ancient oasis city."
            },
            {
                "id": "sam1-cs2",
                "x": 8.2,
                "z": -59,
                "label": "Gatekeeper Tablet",
                "hint": "This seven-letter Judean city begins with J and ends with O."
            }
        ],
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "spriteHint": "Peek inside the quiet apothecary side room behind the herbalist shelves.",
        "hiddenSpritePos": {
            "x": 12.6,
            "y": 1.15,
            "z": -42.5,
            "hint": "Peek inside the quiet apothecary side room behind the herbalist shelves."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Market Alley",
                "progressFrac": 0.28,
                "x": 0,
                "z": -22,
                "cue": "Gather olive oil from the market stalls."
            },
            {
                "index": 2,
                "label": "Herbalist Shop",
                "progressFrac": 0.56,
                "x": 2.5,
                "z": -42,
                "cue": "Collect bandages and water inside the shop."
            },
            {
                "index": 3,
                "label": "Jerusalem City Gate",
                "progressFrac": 0.96,
                "x": 0,
                "z": -86,
                "cue": "Step out through the open city gate."
            }
        ],
        "echoGates": [
            {
                "id": "sam-1-1",
                "gateType": "letter_cipher",
                "progressFrac": 0.72,
                "gateStyle": "hinged_door",
                "prompt": "Spell the downhill city from Jerusalem.",
                "cluePrompt": "Spell the downhill desert city the traveler was walking toward from Jerusalem.",
                "answerWord": "JERICHO",
                "decoyLetters": [
                    "A",
                    "L",
                    "M",
                    "S",
                    "T"
                ],
                "verseRef": "Luke 10:30a",
                "echoLine": "The steep Jericho road was lonely and full of hidden hazards.",
                "clueHint": "Starts with J — the oasis city seventeen miles downhill from Jerusalem."
            }
        ],
        "skyStart": {
            "top": "#1D4ED8",
            "mid": "#D97706",
            "bottom": "#FDE68A",
            "fogColor": "#6B4226"
        },
        "skyEnd": {
            "top": "#1E40AF",
            "mid": "#EA580C",
            "bottom": "#FEF3C7",
            "fogColor": "#7C4D2B"
        }
    },
    {
        "levelNum": 2,
        "title": "Jericho Rocky Ravine",
        "locationName": "Jericho Rocky Ravine",
        "zoneBadge": "Rocky Ravine",
        "dioramaType": "canyon_ambush",
        "scriptureRef": "Luke 10:30b–32",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Navigate terraced canyon switchbacks, skip tempting decoy coins, brave brisk dust gusts, and crack 2 Hard-Mode Echo Gates.",
        "lanternCharges": 3,
        "timeLimitSeconds": 245,
        "parSeconds": 175,
        "goldTargetScore": 1080,
        "trailLengthUnits": 126,
        "hazardsCount": 3,
        "hazardTypes": [
            "wind_gust",
            "wind_gust",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "sam2-h1",
                "type": "wind_gust",
                "x": -1.5,
                "z": -28,
                "amp": 4.4,
                "speed": 1.35,
                "radius": 1.7
            },
            {
                "id": "sam2-h2",
                "type": "wind_gust",
                "x": 2.2,
                "z": -62,
                "amp": 4.6,
                "speed": 1.45,
                "radius": 1.75
            },
            {
                "id": "sam2-h3",
                "type": "wind_gust",
                "x": -1,
                "z": -88,
                "amp": 4.4,
                "speed": 1.55,
                "radius": 1.75
            }
        ],
        "collectiblesCount": 4,
        "objectives": [
            {
                "id": "ravine1",
                "label": "Crack First Canyon Arch 4-Choice Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "supplies",
                "label": "Gather water & oil along the switchback",
                "targetType": "supply"
            },
            {
                "id": "ravine2",
                "label": "Unlock High Ravine 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 1
            },
            {
                "id": "bend",
                "label": "Reach the wounded traveler’s canyon bend",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sam2-r1",
                "label": "Sandstone Seal",
                "x": 6.2,
                "z": -28
            },
            {
                "id": "sam2-r2",
                "label": "Canyon Lantern Shard",
                "x": -6.4,
                "z": -62
            },
            {
                "id": "sam2-r3",
                "label": "Pilgrim Token",
                "x": 5.8,
                "z": -88
            }
        ],
        "storyScroll": {
            "ref": "Luke 10:30b–32",
            "title": "Robbers & Two Passersby in the Ravine",
            "excerpt": "Along the narrow ravine, robbers ambushed the traveler. They stripped off his clothes, beat him, and went away leaving him half dead beside the path. A temple priest happened to be going down that same road, saw the man, and crossed to the other side. Soon afterward, a Levite assistant arrived at the place, looked at him, and also passed by on the far side."
        },
        "clueStones": [
            {
                "id": "sam2-cs1",
                "x": -8.2,
                "z": -30.5,
                "label": "Ravine Ledger Stone",
                "hint": "A priest walked past first; a temple assistant from the tribe of Levi walked past second."
            },
            {
                "id": "sam2-cs2",
                "x": 8,
                "z": -66,
                "label": "Canyon Echo Marker",
                "hint": "Luke 10:30 describes the beaten traveler as left half dead beside the rocky road."
            }
        ],
        "hasDetourCoins": true,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "spriteHint": "Look behind the red sandstone pillar tucked into the right cliff alcove.",
        "hiddenSpritePos": {
            "x": 13,
            "y": 1.15,
            "z": -64,
            "hint": "Look behind the red sandstone pillar tucked into the right cliff alcove."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Terrace Switchback",
                "progressFrac": 0.3,
                "x": -1.5,
                "z": -32,
                "cue": "Skip shortcut decoys and watch dust gusts."
            },
            {
                "index": 2,
                "label": "Broken Stone Arch",
                "progressFrac": 0.65,
                "x": 1.5,
                "z": -74,
                "cue": "Stay steady through the winding ravine."
            },
            {
                "index": 3,
                "label": "Roadside Bend",
                "progressFrac": 0.96,
                "x": 0,
                "z": -112,
                "cue": "Pause beside the traveler in need."
            }
        ],
        "echoGates": [
            {
                "id": "sam-2-1",
                "gateType": "hard_choice",
                "progressFrac": 0.4,
                "gateStyle": "stone_arch",
                "prompt": "Who walked past the wounded traveler second?",
                "choices": [
                    "A temple priest",
                    "A Levite assistant",
                    "A Roman tax collector",
                    "A village innkeeper"
                ],
                "correctIndex": 1,
                "verseRef": "Luke 10:31–32",
                "echoLine": "Both the priest and the Levite hurried past the wounded man.",
                "clueHint": "First came the priest, then came the temple assistant who served alongside priests."
            },
            {
                "id": "sam-2-2",
                "gateType": "word_bank",
                "progressFrac": 0.76,
                "gateStyle": "stone_arch",
                "prompt": "Complete Luke 10:30b from the word bank.",
                "blankSentence": "Robbers stripped the traveler, beat him, and went away leaving him half _____.",
                "wordBank": [
                    "dead",
                    "asleep",
                    "hidden",
                    "silent",
                    "trapped",
                    "blinded",
                    "waiting",
                    "bound"
                ],
                "answerWord": "dead",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    1,
                    2,
                    4,
                    6
                ],
                "verseRef": "Luke 10:30b",
                "echoLine": "Noticing someone in deep distress calls us to pause and care.",
                "clueHint": "A four-letter word showing how dangerously injured the traveler was."
            }
        ],
        "skyStart": {
            "top": "#1E3A8A",
            "mid": "#C2410C",
            "bottom": "#FDBA74",
            "fogColor": "#5B3427"
        },
        "skyEnd": {
            "top": "#1D4ED8",
            "mid": "#EA580C",
            "bottom": "#FDE68A",
            "fogColor": "#6B3D2E"
        }
    },
    {
        "levelNum": 3,
        "title": "Briar Forest & Broken Bridge",
        "locationName": "Briar Forest & Broken Bridge",
        "zoneBadge": "Briar Bridge",
        "dioramaType": "forest_bridge",
        "scriptureRef": "Luke 10:33–34",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Escort the wounded traveler through misty woods, pull 2 bridge levers, and solve a Word-Bank Lock and Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 255,
        "parSeconds": 185,
        "goldTargetScore": 1220,
        "trailLengthUnits": 138,
        "hazardsCount": 3,
        "hazardTypes": [
            "shadow_wave",
            "wind_gust",
            "shadow_wave"
        ],
        "hazards": [
            {
                "id": "sam3-h1",
                "type": "shadow_wave",
                "x": 0.5,
                "z": -42,
                "amp": 4.2,
                "speed": 1.35,
                "radius": 1.8
            },
            {
                "id": "sam3-h2",
                "type": "wind_gust",
                "x": -1.2,
                "z": -72,
                "amp": 4.5,
                "speed": 1.5,
                "radius": 1.75
            },
            {
                "id": "sam3-h3",
                "type": "shadow_wave",
                "x": 1,
                "z": -104,
                "amp": 4.2,
                "speed": 1.55,
                "radius": 1.8
            }
        ],
        "collectiblesCount": 4,
        "bridgeLevers": [
            {
                "id": "lever-west",
                "label": "West Ravine Lever",
                "leverX": -4.8,
                "leverZ": -24.5,
                "bridgeX": 0,
                "bridgeZ": -30.5
            },
            {
                "id": "lever-east",
                "label": "East Brook Lever",
                "leverX": 4.8,
                "leverZ": -78.5,
                "bridgeX": 0,
                "bridgeZ": -84.5
            }
        ],
        "objectives": [
            {
                "id": "lever1",
                "label": "Pull West Lever to lower bridge",
                "targetType": "lever",
                "leverIndex": 0
            },
            {
                "id": "gate1",
                "label": "Unlock Briar Clearing 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "lever2",
                "label": "Pull East Lever & cross stream",
                "targetType": "lever",
                "leverIndex": 1
            },
            {
                "id": "oasis",
                "label": "Solve Pine Gate Cipher & reach camp",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sam3-r1",
                "label": "Cedar Charm",
                "x": 6.4,
                "z": -42
            },
            {
                "id": "sam3-r2",
                "label": "Forest Ember",
                "x": -6.5,
                "z": -72
            },
            {
                "id": "sam3-r3",
                "label": "Mossy Signet",
                "x": 6.2,
                "z": -104
            }
        ],
        "storyScroll": {
            "ref": "Luke 10:33–34",
            "title": "Compassion & Hands-On Care",
            "excerpt": "Then a Samaritan traveling down the road came to where the injured man lay. When he saw him, he felt deep compassion and stopped right away. He knelt beside the stranger and bandaged his wounds, pouring on olive oil and wine to soothe and cleanse them. Afterward he lifted the man onto his own donkey and brought him safely toward an inn."
        },
        "clueStones": [
            {
                "id": "sam3-cs1",
                "x": -7.6,
                "z": -44,
                "label": "Apothecary Bark Stone",
                "hint": "Along with olive oil, ancient travelers poured a fermented grape liquid to cleanse wounds."
            },
            {
                "id": "sam3-cs2",
                "x": 7.8,
                "z": -98,
                "label": "Cedar Heart Tablet",
                "hint": "A ten-letter virtue beginning with C meaning deep, active pity for someone hurting."
            }
        ],
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": true,
        "spriteHint": "Check the mossy boulder grove lit by fireflies off the left forest bend.",
        "hiddenSpritePos": {
            "x": -12.8,
            "y": 1.15,
            "z": -66,
            "hint": "Check the mossy boulder grove lit by fireflies off the left forest bend."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "West Ravine Bridge",
                "progressFrac": 0.28,
                "x": 0,
                "z": -36,
                "cue": "Lower the wooden planks and cross safely."
            },
            {
                "index": 2,
                "label": "Campfire Clearing",
                "progressFrac": 0.64,
                "x": 0,
                "z": -76,
                "cue": "Pull the second lever to bridge the brook."
            },
            {
                "index": 3,
                "label": "Woodland Sanctuary",
                "progressFrac": 0.96,
                "x": 0,
                "z": -124,
                "cue": "Escort your neighbor to the warm camp."
            }
        ],
        "echoGates": [
            {
                "id": "sam-3-1",
                "gateType": "word_bank",
                "progressFrac": 0.44,
                "gateStyle": "timber_gate",
                "prompt": "Complete Luke 10:34 from the word bank.",
                "blankSentence": "He bandaged the wounds, pouring on olive oil and _____.",
                "wordBank": [
                    "wine",
                    "water",
                    "honey",
                    "vinegar",
                    "myrrh",
                    "milk",
                    "balm",
                    "salt"
                ],
                "answerWord": "wine",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    2,
                    4,
                    5,
                    7
                ],
                "verseRef": "Luke 10:34a",
                "echoLine": "Mercy shows up with practical, hands-on healing and care.",
                "clueHint": "Paired with olive oil in Luke 10:34 to cleanse open wounds."
            },
            {
                "id": "sam-3-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.8,
                "gateStyle": "timber_gate",
                "prompt": "Spell what moved the Samaritan.",
                "cluePrompt": "Spell the deep feeling that moved the Samaritan the moment he saw the wounded man.",
                "answerWord": "COMPASSION",
                "decoyLetters": [
                    "E",
                    "T",
                    "R",
                    "U"
                ],
                "verseRef": "Luke 10:33",
                "echoLine": "Deep compassion turns noticing a stranger into courageous action.",
                "clueHint": "Starts with COMP — literally meaning to suffer with another person."
            }
        ],
        "skyStart": {
            "top": "#14332B",
            "mid": "#2D5A4C",
            "bottom": "#EAB308",
            "fogColor": "#253D36"
        },
        "skyEnd": {
            "top": "#1E40AF",
            "mid": "#3F7D58",
            "bottom": "#FEF08A",
            "fogColor": "#365647"
        }
    },
    {
        "levelNum": 4,
        "title": "Crossroads Courtyard",
        "locationName": "Crossroads Courtyard",
        "zoneBadge": "Courtyard Wings",
        "dioramaType": "courtyard_wings",
        "scriptureRef": "Luke 10:29, 32, 36–37a",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Explore 3 courtyard wings past brisk watch-lantern beams and solve a 4-Choice Lock, an 8-Word Lock, and a Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 260,
        "parSeconds": 195,
        "goldTargetScore": 1420,
        "trailLengthUnits": 144,
        "hazardsCount": 4,
        "hazardTypes": [
            "watch_beam",
            "wind_gust",
            "watch_beam",
            "shadow_wave"
        ],
        "hazards": [
            {
                "id": "sam4-h1",
                "type": "watch_beam",
                "x": 0,
                "z": -28,
                "amp": 3.4,
                "speed": 1.4,
                "radius": 2
            },
            {
                "id": "sam4-h2",
                "type": "wind_gust",
                "x": -2,
                "z": -56,
                "amp": 4.5,
                "speed": 1.55,
                "radius": 1.75
            },
            {
                "id": "sam4-h3",
                "type": "watch_beam",
                "x": 0,
                "z": -84,
                "amp": 3.6,
                "speed": 1.6,
                "radius": 2
            },
            {
                "id": "sam4-h4",
                "type": "shadow_wave",
                "x": 1.5,
                "z": -112,
                "amp": 4.4,
                "speed": 1.65,
                "radius": 1.85
            }
        ],
        "collectiblesCount": 4,
        "objectives": [
            {
                "id": "wing1",
                "label": "Solve School Wing 4-Choice Gate",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "wing2",
                "label": "Unlock Timber Wing 8-Word Gate",
                "targetType": "gate",
                "gateIndex": 1
            },
            {
                "id": "wing3",
                "label": "Crack Market Wing Letter Cipher",
                "targetType": "gate",
                "gateIndex": 2
            },
            {
                "id": "arch",
                "label": "Cross the Courtyard Drawbridge Arch",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sam4-r1",
                "label": "Scholar Scroll",
                "x": -7.5,
                "z": -28
            },
            {
                "id": "sam4-r2",
                "label": "Courtyard Key",
                "x": 7.5,
                "z": -84
            },
            {
                "id": "sam4-r3",
                "label": "Lantern Crest",
                "x": -6.8,
                "z": -112
            }
        ],
        "storyScroll": {
            "ref": "Luke 10:29, 32, 36–37a",
            "title": "Who Proved to Be a Neighbor?",
            "excerpt": "Earlier in the conversation, the legal expert wanted to justify himself, so he asked Jesus, \"And who is my neighbor?\" After telling how the priest and the Levite both passed by while the Samaritan stopped to care, Jesus turned the question around. He asked which of the three proved to be a neighbor to the man who fell into the hands of robbers. The expert answered, \"The one who had mercy on him.\""
        },
        "clueStones": [
            {
                "id": "sam4-cs1",
                "x": -8.6,
                "z": -54,
                "label": "Courtyard Bench Plaque",
                "hint": "Luke 10:29 notes the legal expert asked his question because he wanted to justify himself."
            },
            {
                "id": "sam4-cs2",
                "x": 8.6,
                "z": -102,
                "label": "Temple Pillar Relief",
                "hint": "The second passerby belonged to the tribe of Levi — six letters starting with L."
            }
        ],
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": true,
        "slowerEscort": false,
        "spriteHint": "Search the sunlit stone fountain alcove beside the eastern neighborhood wing.",
        "hiddenSpritePos": {
            "x": 13.4,
            "y": 1.15,
            "z": -74,
            "hint": "Search the sunlit stone fountain alcove beside the eastern neighborhood wing."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "School Bench Wing",
                "progressFrac": 0.28,
                "x": 0,
                "z": -34,
                "cue": "Apply mercy to everyday classmates."
            },
            {
                "index": 2,
                "label": "Neighborhood Plaza",
                "progressFrac": 0.6,
                "x": 0,
                "z": -78,
                "cue": "Step past watch beams into each wing."
            },
            {
                "index": 3,
                "label": "Crossroads Overlook",
                "progressFrac": 0.96,
                "x": 0,
                "z": -130,
                "cue": "Step through toward the Roadside Inn."
            }
        ],
        "echoGates": [
            {
                "id": "sam-4-1",
                "gateType": "hard_choice",
                "progressFrac": 0.28,
                "gateStyle": "drawbridge",
                "prompt": "Why did the expert ask about neighbors?",
                "choices": [
                    "To justify himself before Jesus",
                    "To ask for directions to Jericho",
                    "To invite Jesus to a feast",
                    "To learn temple travel rules"
                ],
                "correctIndex": 0,
                "verseRef": "Luke 10:29",
                "echoLine": "Mercy looks for who needs help instead of drawing limits.",
                "clueHint": "Luke 10:29 says he hoped to show he was already doing enough."
            },
            {
                "id": "sam-4-2",
                "gateType": "word_bank",
                "progressFrac": 0.56,
                "gateStyle": "hinged_door",
                "prompt": "Complete Luke 10:36 from the word bank.",
                "blankSentence": "Which of these three proved to be a _____ to the man attacked by robbers?",
                "wordBank": [
                    "neighbor",
                    "guardian",
                    "merchant",
                    "messenger",
                    "teacher",
                    "soldier",
                    "traveler",
                    "witness"
                ],
                "answerWord": "neighbor",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    2,
                    3,
                    5,
                    7
                ],
                "verseRef": "Luke 10:36",
                "echoLine": "Being a true neighbor crosses barriers with everyday kindness.",
                "clueHint": "The exact word from the legal expert’s opening question in Luke 10:29."
            },
            {
                "id": "sam-4-3",
                "gateType": "letter_cipher",
                "progressFrac": 0.82,
                "gateStyle": "drawbridge",
                "prompt": "Spell the second passerby’s title.",
                "cluePrompt": "Spell the six-letter title of the second temple helper who looked at the wounded man and passed by.",
                "answerWord": "LEVITE",
                "decoyLetters": [
                    "A",
                    "R",
                    "S",
                    "O",
                    "N"
                ],
                "verseRef": "Luke 10:32",
                "echoLine": "Knowing Scripture matters most when we live out its mercy.",
                "clueHint": "A member of the tribe of Levi who assisted priests in worship."
            }
        ],
        "skyStart": {
            "top": "#1E1B4B",
            "mid": "#9A3412",
            "bottom": "#F97316",
            "fogColor": "#452626"
        },
        "skyEnd": {
            "top": "#0284C7",
            "mid": "#F59E0B",
            "bottom": "#FEF3C7",
            "fogColor": "#784A32"
        }
    },
    {
        "levelNum": 5,
        "title": "The Roadside Inn",
        "locationName": "The Roadside Inn",
        "zoneBadge": "Roadside Inn",
        "dioramaType": "inn_interior_finale",
        "scriptureRef": "Luke 10:35–37b",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Brave brisk outer gusts into the timber-framed Inn, complete 4 care stations, and crack 2 tough Letter Ciphers plus a 4-Choice Lock.",
        "lanternCharges": 3,
        "timeLimitSeconds": 270,
        "parSeconds": 205,
        "goldTargetScore": 1580,
        "trailLengthUnits": 152,
        "hazardsCount": 4,
        "hazardTypes": [
            "wind_gust",
            "shadow_wave",
            "wind_gust",
            "shadow_wave"
        ],
        "hazards": [
            {
                "id": "sam5-h1",
                "type": "wind_gust",
                "x": -1.5,
                "z": -22,
                "amp": 4.5,
                "speed": 1.5,
                "radius": 1.75
            },
            {
                "id": "sam5-h2",
                "type": "shadow_wave",
                "x": 1.8,
                "z": -48,
                "amp": 4.6,
                "speed": 1.6,
                "radius": 1.85
            },
            {
                "id": "sam5-h3",
                "type": "wind_gust",
                "x": -1.2,
                "z": -72,
                "amp": 4.4,
                "speed": 1.65,
                "radius": 1.75
            },
            {
                "id": "sam5-h4",
                "type": "shadow_wave",
                "x": 0.8,
                "z": -92,
                "amp": 4.2,
                "speed": 1.7,
                "radius": 1.85
            }
        ],
        "collectiblesCount": 4,
        "careStations": [
            {
                "id": "clean",
                "label": "Clean Wounds (Washbasin)",
                "x": -4.2,
                "z": -108
            },
            {
                "id": "bandage",
                "label": "Apply Oil & Bandages",
                "x": 4.2,
                "z": -115
            },
            {
                "id": "rest",
                "label": "Guide Neighbor to Guest Bed",
                "x": -4.5,
                "z": -124
            },
            {
                "id": "coins",
                "label": "Leave 2 Silver Coins at Desk",
                "x": 4,
                "z": -131
            }
        ],
        "objectives": [
            {
                "id": "approach",
                "label": "Crack Outer Cipher & open Inn Doors",
                "targetType": "gate",
                "gateIndex": 1
            },
            {
                "id": "care1",
                "label": "Clean & bandage wounds inside the Inn",
                "targetType": "station",
                "stationIndex": 1
            },
            {
                "id": "care2",
                "label": "Rest at guest bed & leave 2 silver coins",
                "targetType": "station",
                "stationIndex": 3
            },
            {
                "id": "sunrise",
                "label": "Solve Sunrise Cipher & finish journey",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sam5-r1",
                "label": "Traveler’s Flask",
                "x": 6.4,
                "z": -22
            },
            {
                "id": "sam5-r2",
                "label": "Hearth Amber",
                "x": -6.5,
                "z": -48
            },
            {
                "id": "sam5-r3",
                "label": "Silver Denarius",
                "x": 6.2,
                "z": -72
            }
        ],
        "storyScroll": {
            "ref": "Luke 10:35–37b",
            "title": "Two Silver Coins & Faithful Care",
            "excerpt": "The next morning the Samaritan took out two silver denarii and gave them to the innkeeper. \"Look after him,\" he said, \"and when I return, I will repay any extra expense you may have.\" Jesus concluded the parable by asking who acted as a true neighbor to the wounded man. When the legal expert replied, \"The one who had mercy on him,\" Jesus said, \"Go and do likewise.\""
        },
        "clueStones": [
            {
                "id": "sam5-cs1",
                "x": -7.8,
                "z": -24,
                "label": "Roman Coin Ledger",
                "hint": "Each Roman silver day-wage coin was a denarius — the plural ends in double I."
            },
            {
                "id": "sam5-cs2",
                "x": 8.2,
                "z": -112,
                "label": "Guest Registry Plaque",
                "hint": "Nine letters: the person who keeps the roadside inn and cared for the guest."
            }
        ],
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": true,
        "hasDawnFlare": true,
        "spriteHint": "Check the warm timber hearth alcove inside the western corner of the Inn.",
        "hiddenSpritePos": {
            "x": -11.4,
            "y": 1.15,
            "z": -119.5,
            "hint": "Check the warm timber hearth alcove inside the western corner of the Inn."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Outer Inn Yard",
                "progressFrac": 0.3,
                "x": 0,
                "z": -38,
                "cue": "Keep your neighbor close past dusk gusts."
            },
            {
                "index": 2,
                "label": "Inn Reception Hall",
                "progressFrac": 0.68,
                "x": 0,
                "z": -102,
                "cue": "Complete each care station inside the Inn."
            },
            {
                "index": 3,
                "label": "Sunrise Terrace",
                "progressFrac": 0.97,
                "x": 0,
                "z": -144,
                "cue": "Step into sunrise after caring faithfully!"
            }
        ],
        "echoGates": [
            {
                "id": "sam-5-1",
                "gateType": "letter_cipher",
                "progressFrac": 0.26,
                "gateStyle": "stone_arch",
                "prompt": "Spell the two silver coins paid.",
                "cluePrompt": "Spell the plural name of the two Roman silver coins given for the traveler’s care.",
                "answerWord": "DENARII",
                "decoyLetters": [
                    "S",
                    "O",
                    "T",
                    "L",
                    "M"
                ],
                "verseRef": "Luke 10:35a",
                "echoLine": "Generous love gives willingly without keeping score of the cost.",
                "clueHint": "Plural of denarius — seven letters ending with II."
            },
            {
                "id": "sam-5-2",
                "gateType": "hard_choice",
                "progressFrac": 0.64,
                "gateStyle": "inn_arch",
                "prompt": "What did the Samaritan promise the host?",
                "choices": [
                    "To repay any extra expense on his return",
                    "To stay at the inn for seven full days",
                    "To send a temple priest back with silver",
                    "To ask the wounded man to repay him later"
                ],
                "correctIndex": 0,
                "verseRef": "Luke 10:35b",
                "echoLine": "Faithful mercy stays committed beyond the first moment of help.",
                "clueHint": "He promised to settle any additional care costs when he passed back through."
            },
            {
                "id": "sam-5-3",
                "gateType": "letter_cipher",
                "progressFrac": 0.9,
                "gateStyle": "hinged_door",
                "prompt": "Spell who cared for the guest.",
                "cluePrompt": "Spell the nine-letter title of the host entrusted with two silver coins to look after the traveler.",
                "answerWord": "INNKEEPER",
                "decoyLetters": [
                    "A",
                    "S",
                    "T",
                    "O"
                ],
                "verseRef": "Luke 10:35",
                "echoLine": "Go and do likewise—bring steady mercy into every day.",
                "clueHint": "Compound word combining INN + KEEPER."
            }
        ],
        "skyStart": {
            "top": "#0F172A",
            "mid": "#7C2D12",
            "bottom": "#EA580C",
            "fogColor": "#3B2020"
        },
        "skyEnd": {
            "top": "#0284C7",
            "mid": "#F59E0B",
            "bottom": "#FEF9C3",
            "fogColor": "#8B5E3C"
        }
    }
]);

const FALLBACK_LOST_SHEEP_LEVELS = Object.freeze([
    {
        "levelNum": 1,
        "title": "Morning Sheepfold & Gatehouse",
        "locationName": "Morning Sheepfold & Gatehouse",
        "zoneBadge": "Sheepfold Yard",
        "dioramaType": "sheepfold_yard",
        "scriptureRef": "Luke 15:1–3",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Gather your shepherd staff, counting bell, and lantern oil in the walled sheepfold, find hidden Clue Stones, and unlock the 8-Word Gatehouse Lock.",
        "lanternCharges": 3,
        "timeLimitSeconds": 240,
        "parSeconds": 165,
        "goldTargetScore": 860,
        "trailLengthUnits": 112,
        "hazardsCount": 2,
        "hazardTypes": [
            "wind_gust",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "sheep1-h1",
                "type": "wind_gust",
                "x": 1.4,
                "z": -26,
                "amp": 3.9,
                "speed": 1.25,
                "radius": 1.65
            },
            {
                "id": "sheep1-h2",
                "type": "wind_gust",
                "x": -1.6,
                "z": -56,
                "amp": 4.1,
                "speed": 1.35,
                "radius": 1.65
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "shepherd_staff",
                "label": "Oak Shepherd Staff",
                "x": -5,
                "z": -18
            },
            {
                "key": "counting_bell",
                "label": "Bronze Counting Bell",
                "x": 5.4,
                "z": -38
            },
            {
                "key": "lantern_oil",
                "label": "Gatehouse Lantern Oil",
                "x": -4.2,
                "z": -54
            }
        ],
        "objectives": [
            {
                "id": "staff",
                "label": "Gather oak staff by the sheepfold troughs",
                "targetType": "supply",
                "supplyIndex": 0
            },
            {
                "id": "bell",
                "label": "Collect counting bell & gatehouse oil",
                "targetType": "supply",
                "supplyIndex": 1
            },
            {
                "id": "gate1",
                "label": "Unlock Gatehouse 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "exit",
                "label": "Step out onto the morning ridge trail",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sheep1-r1",
                "label": "Woven Sling",
                "x": 6.2,
                "z": -26
            },
            {
                "id": "sheep1-r2",
                "label": "Pasture Whistle",
                "x": -6.2,
                "z": -60
            }
        ],
        "storyScroll": {
            "ref": "Luke 15:1–3",
            "title": "A Welcoming Table & a Parable",
            "excerpt": "Crowds of tax collectors and sinners were gathering close around Jesus to hear his teaching. Seeing this, the Pharisees and the teachers of the law began to mutter in disapproval. \"This man welcomes sinners and eats with them,\" they complained. In answer to their grumbling, Jesus told them a gentle parable about a shepherd and a missing lamb."
        },
        "clueStones": [
            {
                "id": "sheep1-cs1",
                "x": -8,
                "z": -28,
                "label": "Gatehouse Hearth Stone",
                "hint": "Critics grumbled because Jesus shared everyday meals at the table with outsiders."
            },
            {
                "id": "sheep1-cs2",
                "x": 8,
                "z": -58,
                "label": "Table Fellowship Marker",
                "hint": "A four-letter present-tense verb from Luke 15:2: he welcomes sinners and ____ with them."
            }
        ],
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "spriteHint": "Peek inside the stone hay-loft alcove beside the western sheepfold wall.",
        "hiddenSpritePos": {
            "x": -12.6,
            "y": 1.15,
            "z": -40,
            "hint": "Peek inside the stone hay-loft alcove beside the western sheepfold wall."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Pasture Troughs",
                "progressFrac": 0.28,
                "x": 0,
                "z": -22,
                "cue": "Count the flock inside the morning pen."
            },
            {
                "index": 2,
                "label": "Hay-Loft Yard",
                "progressFrac": 0.56,
                "x": 0,
                "z": -48,
                "cue": "Gather your bell and lantern oil."
            },
            {
                "index": 3,
                "label": "Gatehouse Arch",
                "progressFrac": 0.96,
                "x": 0,
                "z": -90,
                "cue": "Step bravely toward the open hills."
            }
        ],
        "echoGates": [
            {
                "id": "sheep-1-1",
                "gateType": "word_bank",
                "progressFrac": 0.72,
                "gateStyle": "hinged_door",
                "prompt": "Complete Luke 15:2 from the word bank.",
                "blankSentence": "Critics muttered that Jesus welcomes sinners and _____ with them.",
                "wordBank": [
                    "eats",
                    "travels",
                    "prays",
                    "sings",
                    "walks",
                    "argues",
                    "hides",
                    "trades"
                ],
                "answerWord": "eats",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    2,
                    3,
                    6,
                    7
                ],
                "verseRef": "Luke 15:1–2",
                "echoLine": "Jesus warmly welcomes everyone who comes close to listen.",
                "clueHint": "Sharing food at a table was the strongest sign of friendship in Jesus’ day."
            }
        ],
        "skyStart": {
            "top": "#1E3A8A",
            "mid": "#3B82F6",
            "bottom": "#FDE68A",
            "fogColor": "#3F5E4D"
        },
        "skyEnd": {
            "top": "#0284C7",
            "mid": "#65A30D",
            "bottom": "#FEF3C7",
            "fogColor": "#4D6B53"
        }
    },
    {
        "levelNum": 2,
        "title": "Windy Ridge & Stone Trails",
        "locationName": "Windy Ridge & Stone Trails",
        "zoneBadge": "Windy Ridge",
        "dioramaType": "hillside_terraces",
        "scriptureRef": "Luke 15:2–4a",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Climb stepped hillside terraces, skip shiny decoy bells, pull the pasture lever, and crack a 4-Choice Lock and Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 245,
        "parSeconds": 175,
        "goldTargetScore": 1080,
        "trailLengthUnits": 126,
        "hazardsCount": 3,
        "hazardTypes": [
            "wind_gust",
            "wind_gust",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "sheep2-h1",
                "type": "wind_gust",
                "x": -1.4,
                "z": -28,
                "amp": 4.3,
                "speed": 1.35,
                "radius": 1.7
            },
            {
                "id": "sheep2-h2",
                "type": "wind_gust",
                "x": 1.8,
                "z": -70,
                "amp": 4.5,
                "speed": 1.45,
                "radius": 1.75
            },
            {
                "id": "sheep2-h3",
                "type": "wind_gust",
                "x": -1.2,
                "z": -94,
                "amp": 4.4,
                "speed": 1.55,
                "radius": 1.75
            }
        ],
        "collectiblesCount": 4,
        "supplies": [
            {
                "key": "hoofprint_1",
                "label": "Fresh Hoofprint Clue",
                "x": -2.6,
                "z": -18
            },
            {
                "key": "cairn_wool",
                "label": "Cairn Wool Strand",
                "x": 2.8,
                "z": -42
            },
            {
                "key": "trail_marker",
                "label": "Terrace Trail Marker",
                "x": -2.4,
                "z": -76
            },
            {
                "key": "ridge_flask",
                "label": "Ridge Dew Flask",
                "x": 2.6,
                "z": -102
            }
        ],
        "bridgeLevers": [
            {
                "id": "pasture-stile",
                "label": "Pasture Terrace Lever",
                "leverX": -4.8,
                "leverZ": -54,
                "bridgeX": 0,
                "bridgeZ": -60.5
            }
        ],
        "objectives": [
            {
                "id": "gate1",
                "label": "Solve Lower Terrace 4-Choice Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "lever1",
                "label": "Pull Pasture Terrace Lever to bridge gap",
                "targetType": "lever",
                "leverIndex": 0
            },
            {
                "id": "gate2",
                "label": "Crack High Cairn Letter Cipher",
                "targetType": "gate",
                "gateIndex": 1
            },
            {
                "id": "ridge",
                "label": "Cross the windy ridge overlook",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sheep2-r1",
                "label": "Shepherd Cairn Stone",
                "x": 6.4,
                "z": -28
            },
            {
                "id": "sheep2-r2",
                "label": "Terrace Sun Medallion",
                "x": -6.5,
                "z": -68
            },
            {
                "id": "sheep2-r3",
                "label": "Ridge Horn Token",
                "x": 6,
                "z": -96
            }
        ],
        "storyScroll": {
            "ref": "Luke 15:2–4a",
            "title": "Counting Every One of the Hundred",
            "excerpt": "When the Pharisees and teachers of the law complained about the people listening to Jesus, he asked them to picture a faithful shepherd watching over one hundred sheep. Even with ninety-nine accounted for, he immediately noticed that one small sheep had wandered off. Not willing to lose even a single member of the flock, he set out at once to search."
        },
        "clueStones": [
            {
                "id": "sheep2-cs1",
                "x": -8,
                "z": -30,
                "label": "Ridge Watch Stone",
                "hint": "Luke 15:2 names two religious groups who grumbled: the Pharisees and the teachers of the law."
            },
            {
                "id": "sheep2-cs2",
                "x": 8.2,
                "z": -74,
                "label": "Flock Cairn Tablet",
                "hint": "Eight letters beginning with SH — the caretaker who guards and guides the flock."
            }
        ],
        "hasDetourCoins": true,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "spriteHint": "Search behind the stacked stone cairn on the eastern hillside ledge.",
        "hiddenSpritePos": {
            "x": 13.2,
            "y": 1.15,
            "z": -64,
            "hint": "Search behind the stacked stone cairn on the eastern hillside ledge."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Lower Stone Terrace",
                "progressFrac": 0.3,
                "x": -1,
                "z": -32,
                "cue": "Follow real hoofprints past shiny decoys."
            },
            {
                "index": 2,
                "label": "Pasture Stile Crossing",
                "progressFrac": 0.62,
                "x": 1,
                "z": -72,
                "cue": "Keep climbing steady against ridge gusts."
            },
            {
                "index": 3,
                "label": "Cairn Overlook",
                "progressFrac": 0.96,
                "x": 0,
                "z": -112,
                "cue": "Enter the misty woodland thicket ahead."
            }
        ],
        "echoGates": [
            {
                "id": "sheep-2-1",
                "gateType": "hard_choice",
                "progressFrac": 0.36,
                "gateStyle": "stone_arch",
                "prompt": "Who muttered when sinners gathered near Jesus?",
                "choices": [
                    "The Pharisees and teachers of the law",
                    "The fishermen along Lake Galilee",
                    "The shepherds guarding the village pen",
                    "The Roman guards at the city gate"
                ],
                "correctIndex": 0,
                "verseRef": "Luke 15:2",
                "echoLine": "Jesus told this parable to reveal God’s welcoming heart.",
                "clueHint": "Religious leaders and Scripture scholars who questioned Jesus’ hospitality."
            },
            {
                "id": "sheep-2-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.78,
                "gateStyle": "stone_arch",
                "prompt": "Spell the caretaker of the flock.",
                "cluePrompt": "Spell the eight-letter title of the caretaker who notices one missing lamb out of a hundred.",
                "answerWord": "SHEPHERD",
                "decoyLetters": [
                    "A",
                    "I",
                    "L",
                    "T",
                    "N"
                ],
                "verseRef": "Luke 15:4",
                "echoLine": "Every single person is known by the Good Shepherd.",
                "clueHint": "Starts with SHEP and ends with HERD."
            }
        ],
        "skyStart": {
            "top": "#1E3A8A",
            "mid": "#4D7C0F",
            "bottom": "#FDE68A",
            "fogColor": "#3E5641"
        },
        "skyEnd": {
            "top": "#312E81",
            "mid": "#0D9488",
            "bottom": "#FDBA74",
            "fogColor": "#3B4F52"
        }
    },
    {
        "levelNum": 3,
        "title": "Misty Thicket & Bramble Maze",
        "locationName": "Misty Thicket & Bramble Maze",
        "zoneBadge": "Misty Thicket",
        "dioramaType": "misty_thicket_search",
        "scriptureRef": "Luke 15:4",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Navigate the misty woodland maze by lantern posts, follow golden bleat rings to wool clues, and unlock an 8-Word Lock and Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 255,
        "parSeconds": 185,
        "goldTargetScore": 1220,
        "trailLengthUnits": 138,
        "hazardsCount": 3,
        "hazardTypes": [
            "shadow_wave",
            "wind_gust",
            "shadow_wave"
        ],
        "hazards": [
            {
                "id": "sheep3-h1",
                "type": "shadow_wave",
                "x": 0.6,
                "z": -38,
                "amp": 4.1,
                "speed": 1.35,
                "radius": 1.8
            },
            {
                "id": "sheep3-h2",
                "type": "wind_gust",
                "x": -1.4,
                "z": -72,
                "amp": 4.4,
                "speed": 1.48,
                "radius": 1.75
            },
            {
                "id": "sheep3-h3",
                "type": "shadow_wave",
                "x": 1.2,
                "z": -104,
                "amp": 4.2,
                "speed": 1.55,
                "radius": 1.8
            }
        ],
        "collectiblesCount": 4,
        "supplies": [
            {
                "key": "wool_west",
                "label": "West Bramble Wool Tuft",
                "x": -5.4,
                "z": -22
            },
            {
                "key": "wool_post",
                "label": "Lantern Post Wool Tuft",
                "x": 5.4,
                "z": -48
            },
            {
                "key": "wool_hollow",
                "label": "Cedar Hollow Wool Tuft",
                "x": -5.2,
                "z": -84
            },
            {
                "key": "wool_arch",
                "label": "Mossy Arch Wool Tuft",
                "x": 4.8,
                "z": -112
            }
        ],
        "objectives": [
            {
                "id": "wool1",
                "label": "Follow bleat ping to first wool tuft",
                "targetType": "supply",
                "supplyIndex": 0
            },
            {
                "id": "gate1",
                "label": "Unlock Bramble Clearing 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "wool2",
                "label": "Gather deeper wool-tuft clues in alcoves",
                "targetType": "supply",
                "supplyIndex": 2
            },
            {
                "id": "cave",
                "label": "Solve Hollow Gate Cipher & enter Caves",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sheep3-r1",
                "label": "Dewdrop Amber",
                "x": 7,
                "z": -38
            },
            {
                "id": "sheep3-r2",
                "label": "Thicket Lantern Key",
                "x": -7.2,
                "z": -74
            },
            {
                "id": "sheep3-r3",
                "label": "Cedar Shepherd Ring",
                "x": 6.8,
                "z": -106
            }
        ],
        "storyScroll": {
            "ref": "Luke 15:4",
            "title": "Leaving the Ninety-Nine to Search",
            "excerpt": "Jesus asked, \"Suppose one of you has a hundred sheep and loses one of them. Doesn’t he leave the ninety-nine in the open country and rugged wilderness to go after the lost sheep until he finds it?\" Through chilly mist, thick brambles, and tangled hills, the shepherd listens closely for one faint bleat calling out from the shadows."
        },
        "clueStones": [
            {
                "id": "sheep3-cs1",
                "x": -8.2,
                "z": -40,
                "label": "Bramble Trail Stone",
                "hint": "Luke 15:4 says the ninety-nine rest safely in the open country while the search begins."
            },
            {
                "id": "sheep3-cs2",
                "x": 8.2,
                "z": -94,
                "label": "Misty Cedar Tablet",
                "hint": "Ten letters starting with WILD — untamed hills outside the village walls."
            }
        ],
        "hasBleatBeacon": true,
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "spriteHint": "Look inside the lantern-lit cedar hollow on the far western bramble bend.",
        "hiddenSpritePos": {
            "x": -13.4,
            "y": 1.15,
            "z": -68,
            "hint": "Look inside the lantern-lit cedar hollow on the far western bramble bend."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Lantern Bramble Fork",
                "progressFrac": 0.28,
                "x": 0,
                "z": -36,
                "cue": "Listen for the soft golden bleat ring."
            },
            {
                "index": 2,
                "label": "Misty Cedar Clearing",
                "progressFrac": 0.64,
                "x": 0,
                "z": -80,
                "cue": "Check side alcoves for white wool tufts."
            },
            {
                "index": 3,
                "label": "Echo Cavern Mouth",
                "progressFrac": 0.96,
                "x": 0,
                "z": -124,
                "cue": "The lamb calls from the cavern ledges!"
            }
        ],
        "echoGates": [
            {
                "id": "sheep-3-1",
                "gateType": "word_bank",
                "progressFrac": 0.44,
                "gateStyle": "timber_gate",
                "prompt": "Complete Luke 15:4 from the word bank.",
                "blankSentence": "He leaves the ninety-nine in the open _____ and goes after the lost sheep.",
                "wordBank": [
                    "country",
                    "market",
                    "harbor",
                    "courtyard",
                    "vineyard",
                    "temple",
                    "valley",
                    "orchard"
                ],
                "answerWord": "country",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    1,
                    2,
                    5,
                    7
                ],
                "verseRef": "Luke 15:4a",
                "echoLine": "Patient love leaves comfort behind to seek one lost lamb.",
                "clueHint": "Paired with \"open\" in Luke 15:4 to describe the pastureland."
            },
            {
                "id": "sheep-3-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.8,
                "gateStyle": "timber_gate",
                "prompt": "Spell the untamed open hills.",
                "cluePrompt": "Spell the ten-letter word for the untamed open land where the ninety-nine remain.",
                "answerWord": "WILDERNESS",
                "decoyLetters": [
                    "A",
                    "O",
                    "T",
                    "M"
                ],
                "verseRef": "Luke 15:4",
                "echoLine": "Steady patience searches through rough hills until the lamb is safe.",
                "clueHint": "Begins with WILD and ends with NESS."
            }
        ],
        "skyStart": {
            "top": "#1E1B4B",
            "mid": "#312E81",
            "bottom": "#A78BFA",
            "fogColor": "#28254B"
        },
        "skyEnd": {
            "top": "#1E293B",
            "mid": "#4C1D95",
            "bottom": "#FDBA74",
            "fogColor": "#312E59"
        }
    },
    {
        "levelNum": 4,
        "title": "Echo Caves & Ledge Bridges",
        "locationName": "Echo Caves & Ledge Bridges",
        "zoneBadge": "Echo Caves",
        "dioramaType": "cliff_cave_alcoves",
        "scriptureRef": "Luke 15:4b–6a",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Cross cavern ledges past brisk hazards, solve a 4-Choice Lock, Letter Cipher, and 8-Word Lock, and comfort the lost lamb.",
        "lanternCharges": 3,
        "timeLimitSeconds": 260,
        "parSeconds": 195,
        "goldTargetScore": 1420,
        "trailLengthUnits": 144,
        "hazardsCount": 4,
        "hazardTypes": [
            "watch_beam",
            "wind_gust",
            "shadow_wave",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "sheep4-h1",
                "type": "watch_beam",
                "x": 0,
                "z": -26,
                "amp": 3.4,
                "speed": 1.4,
                "radius": 2
            },
            {
                "id": "sheep4-h2",
                "type": "wind_gust",
                "x": -1.8,
                "z": -58,
                "amp": 4.4,
                "speed": 1.52,
                "radius": 1.75
            },
            {
                "id": "sheep4-h3",
                "type": "shadow_wave",
                "x": 1.4,
                "z": -88,
                "amp": 4.3,
                "speed": 1.6,
                "radius": 1.85
            },
            {
                "id": "sheep4-h4",
                "type": "wind_gust",
                "x": -1,
                "z": -116,
                "amp": 4.2,
                "speed": 1.65,
                "radius": 1.75
            }
        ],
        "collectiblesCount": 4,
        "careStations": [
            {
                "id": "comfort_lamb",
                "label": "Comfort & Lift the Lost Lamb",
                "x": 0,
                "z": -125
            }
        ],
        "objectives": [
            {
                "id": "cave1",
                "label": "Solve First Cavern 4-Choice Gate",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "cave2",
                "label": "Crack Ledge Bridge Letter Cipher",
                "targetType": "gate",
                "gateIndex": 1
            },
            {
                "id": "cave3",
                "label": "Unlock Inner Grotto 8-Word Lock & lift lamb",
                "targetType": "station",
                "stationIndex": 0
            },
            {
                "id": "return",
                "label": "Carry the found lamb out toward home",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sheep4-r1",
                "label": "Quartz Cavern Crystal",
                "x": -7.4,
                "z": -30
            },
            {
                "id": "sheep4-r2",
                "label": "Echo Stone Seal",
                "x": 7.4,
                "z": -78
            },
            {
                "id": "sheep4-r3",
                "label": "Grotto Lantern Gem",
                "x": -6.8,
                "z": -112
            }
        ],
        "storyScroll": {
            "ref": "Luke 15:4b–6a",
            "title": "Found & Lifted with Joy",
            "excerpt": "The determined shepherd refuses to turn back early; he keeps searching until he finds it. The moment he spots the frightened lamb tucked inside the rocky cleft, he does not scold or hurry it along. Instead, he joyfully lifts the sheep onto his shoulders and carries it safely all the way home."
        },
        "clueStones": [
            {
                "id": "sheep4-cs1",
                "x": -8.6,
                "z": -56,
                "label": "Cavern Arch Carving",
                "hint": "Nine letters: the sturdy part of the body where the shepherd carries the tired lamb."
            },
            {
                "id": "sheep4-cs2",
                "x": 8.6,
                "z": -98,
                "label": "Grotto Waystone",
                "hint": "After lifting the lamb joyfully, the shepherd heads straight back home."
            }
        ],
        "hasBleatBeacon": true,
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": true,
        "slowerEscort": false,
        "spriteHint": "Peek inside the glowing crystal side grotto along the eastern cavern wall.",
        "hiddenSpritePos": {
            "x": 13.4,
            "y": 1.15,
            "z": -76,
            "hint": "Peek inside the glowing crystal side grotto along the eastern cavern wall."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Outer Cavern Ledge",
                "progressFrac": 0.28,
                "x": 0,
                "z": -36,
                "cue": "Search the first rocky cave alcove."
            },
            {
                "index": 2,
                "label": "Misty Arch Span",
                "progressFrac": 0.6,
                "x": 0,
                "z": -80,
                "cue": "Cross the stone arch toward the bleat."
            },
            {
                "index": 3,
                "label": "Sheltered Lamb Grotto",
                "progressFrac": 0.96,
                "x": 0,
                "z": -130,
                "cue": "Lift the found lamb with joyful care!"
            }
        ],
        "echoGates": [
            {
                "id": "sheep-4-1",
                "gateType": "hard_choice",
                "progressFrac": 0.28,
                "gateStyle": "stone_arch",
                "prompt": "How long does the shepherd keep searching?",
                "choices": [
                    "Until he finds it",
                    "Until evening shadows fall",
                    "Until he reaches the ridge",
                    "Until neighbors come to help"
                ],
                "correctIndex": 0,
                "verseRef": "Luke 15:4b",
                "echoLine": "God’s mercy never gives up searching until the lost is found.",
                "clueHint": "Luke 15:4 sets no time limit — only one clear goal."
            },
            {
                "id": "sheep-4-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.56,
                "gateStyle": "drawbridge",
                "prompt": "Spell where he carries the lamb.",
                "cluePrompt": "Spell where the joyful shepherd lifts the tired sheep to carry it safely back.",
                "answerWord": "SHOULDERS",
                "decoyLetters": [
                    "A",
                    "N",
                    "T",
                    "I"
                ],
                "verseRef": "Luke 15:5",
                "echoLine": "He joyfully lifts the weary lamb onto his own shoulders.",
                "clueHint": "Nine letters starting with SH — plural."
            },
            {
                "id": "sheep-4-3",
                "gateType": "word_bank",
                "progressFrac": 0.8,
                "gateStyle": "hinged_door",
                "prompt": "Complete Luke 15:5–6 from the word bank.",
                "blankSentence": "He joyfully puts the found sheep on his shoulders and goes _____.",
                "wordBank": [
                    "home",
                    "west",
                    "south",
                    "alone",
                    "quietly",
                    "back",
                    "down",
                    "away"
                ],
                "answerWord": "home",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    1,
                    2,
                    4,
                    7
                ],
                "verseRef": "Luke 15:5–6",
                "echoLine": "Being found brings gentle strength for the whole journey home.",
                "clueHint": "Where his friends and neighbors wait to celebrate."
            }
        ],
        "skyStart": {
            "top": "#0F172A",
            "mid": "#334155",
            "bottom": "#F59E0B",
            "fogColor": "#1E293B"
        },
        "skyEnd": {
            "top": "#1E3A8A",
            "mid": "#D97706",
            "bottom": "#FEF3C7",
            "fogColor": "#475569"
        }
    },
    {
        "levelNum": 5,
        "title": "Village Celebration Hall",
        "locationName": "Village Celebration Hall",
        "zoneBadge": "Village Hall",
        "dioramaType": "village_feast_return",
        "scriptureRef": "Luke 15:6–7",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Escort the rescued lamb into the Celebration Hall, light 3 joy braziers, and solve 2 finale Letter Ciphers.",
        "lanternCharges": 3,
        "timeLimitSeconds": 270,
        "parSeconds": 205,
        "goldTargetScore": 1580,
        "trailLengthUnits": 152,
        "hazardsCount": 4,
        "hazardTypes": [
            "wind_gust",
            "shadow_wave",
            "wind_gust",
            "shadow_wave"
        ],
        "hazards": [
            {
                "id": "sheep5-h1",
                "type": "wind_gust",
                "x": -1.5,
                "z": -22,
                "amp": 4.4,
                "speed": 1.5,
                "radius": 1.75
            },
            {
                "id": "sheep5-h2",
                "type": "shadow_wave",
                "x": 1.6,
                "z": -48,
                "amp": 4.5,
                "speed": 1.58,
                "radius": 1.85
            },
            {
                "id": "sheep5-h3",
                "type": "wind_gust",
                "x": -1.2,
                "z": -72,
                "amp": 4.3,
                "speed": 1.64,
                "radius": 1.75
            },
            {
                "id": "sheep5-h4",
                "type": "shadow_wave",
                "x": 0.9,
                "z": -88,
                "amp": 4.1,
                "speed": 1.68,
                "radius": 1.85
            }
        ],
        "collectiblesCount": 4,
        "careStations": [
            {
                "id": "brazier_porch",
                "label": "Light Porch Welcome Brazier",
                "x": -4.2,
                "z": -104
            },
            {
                "id": "brazier_hearth",
                "label": "Light Hearthside Neighbors Brazier",
                "x": 4.2,
                "z": -116
            },
            {
                "id": "brazier_feast",
                "label": "Light Banquet Feast Brazier",
                "x": -3.8,
                "z": -127
            }
        ],
        "objectives": [
            {
                "id": "escort",
                "label": "Crack Village Lane Cipher with lamb",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "brazier1",
                "label": "Light Porch & Hearthside Joy Braziers",
                "targetType": "station",
                "stationIndex": 1
            },
            {
                "id": "brazier3",
                "label": "Light the Banquet Feast Brazier",
                "targetType": "station",
                "stationIndex": 2
            },
            {
                "id": "rejoice",
                "label": "Solve Final Rejoice Cipher & celebrate",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sheep5-r1",
                "label": "Olive Garland Crown",
                "x": 6.4,
                "z": -24
            },
            {
                "id": "sheep5-r2",
                "label": "Festival Oil Lamp",
                "x": -6.5,
                "z": -52
            },
            {
                "id": "sheep5-r3",
                "label": "Homecoming Bell",
                "x": 6.2,
                "z": -76
            }
        ],
        "storyScroll": {
            "ref": "Luke 15:6–7",
            "title": "Heaven’s Joy Over One Found Soul",
            "excerpt": "When the shepherd arrives home, he calls his friends and neighbors together to share the good news. \"Rejoice with me,\" he says, \"for I have found my lost sheep!\" Jesus told the crowd that in the same way there is greater joy in heaven over one sinner who turns back to God than over ninety-nine righteous people who do not need to repent."
        },
        "clueStones": [
            {
                "id": "sheep5-cs1",
                "x": -8,
                "z": -50,
                "label": "Village Welcome Arch",
                "hint": "Nine letters: the people who live nearby, invited together with the shepherd’s friends."
            },
            {
                "id": "sheep5-cs2",
                "x": 8.2,
                "z": -112,
                "label": "Banquet Song Tablet",
                "hint": "Seven letters starting with REJ — a joyful celebration word spoken in Luke 15:6."
            }
        ],
        "hasCompanionLamb": true,
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": true,
        "hasDawnFlare": true,
        "spriteHint": "Check the warm garlanded pantry alcove along the western Village Hall wall.",
        "hiddenSpritePos": {
            "x": -11.4,
            "y": 1.15,
            "z": -118,
            "hint": "Check the warm garlanded pantry alcove along the western Village Hall wall."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Garlanded Village Lane",
                "progressFrac": 0.3,
                "x": 0,
                "z": -38,
                "cue": "Guide the little lamb gently toward home."
            },
            {
                "index": 2,
                "label": "Celebration Hall Entrance",
                "progressFrac": 0.68,
                "x": 0,
                "z": -100,
                "cue": "Light all three celebration braziers inside!"
            },
            {
                "index": 3,
                "label": "Homecoming Terrace",
                "progressFrac": 0.97,
                "x": 0,
                "z": -144,
                "cue": "Rejoice together—the lost lamb is home!"
            }
        ],
        "echoGates": [
            {
                "id": "sheep-5-1",
                "gateType": "letter_cipher",
                "progressFrac": 0.56,
                "gateStyle": "stone_arch",
                "prompt": "Spell who is invited with friends.",
                "cluePrompt": "Spell the people the shepherd calls together with his friends upon arriving home.",
                "answerWord": "NEIGHBORS",
                "decoyLetters": [
                    "A",
                    "T",
                    "L",
                    "M"
                ],
                "verseRef": "Luke 15:6a",
                "echoLine": "Returning home calls friends and neighbors together in joyful celebration.",
                "clueHint": "Nine letters, plural — people living right next door."
            },
            {
                "id": "sheep-5-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.9,
                "gateStyle": "hinged_door",
                "prompt": "Spell the joyful invitation word.",
                "cluePrompt": "Spell what the shepherd invites everyone to do when the lost lamb is found.",
                "answerWord": "REJOICE",
                "decoyLetters": [
                    "A",
                    "S",
                    "T",
                    "N",
                    "L"
                ],
                "verseRef": "Luke 15:6–7",
                "echoLine": "Heaven rejoices with great joy whenever one lost person returns.",
                "clueHint": "Seven letters meaning to celebrate with deep gladness."
            }
        ],
        "skyStart": {
            "top": "#1E1B4B",
            "mid": "#9A3412",
            "bottom": "#FB923C",
            "fogColor": "#3B2838"
        },
        "skyEnd": {
            "top": "#0284C7",
            "mid": "#F59E0B",
            "bottom": "#FEF9C3",
            "fogColor": "#8B5E3C"
        }
    }
]);

const FALLBACK_LOAVES_AND_FISHES_LEVELS = Object.freeze([
    {
        "levelNum": 1,
        "title": "Galilean Shore & Fishing Pier",
        "locationName": "Galilean Shore & Fishing Pier",
        "zoneBadge": "Fishing Pier",
        "dioramaType": "lakeside_shore_gathering",
        "scriptureRef": "John 6:1–5",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Explore the wooden pier, moored boats, and woven nets to gather shoreline baskets and water jugs, find hidden Clue Stones, and unlock the Shore Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 240,
        "parSeconds": 165,
        "goldTargetScore": 860,
        "trailLengthUnits": 112,
        "hazardsCount": 2,
        "hazardTypes": [
            "wind_gust",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "loaves1-h1",
                "type": "wind_gust",
                "x": -1.4,
                "z": -26,
                "amp": 3.9,
                "speed": 1.25,
                "radius": 1.65
            },
            {
                "id": "loaves1-h2",
                "type": "wind_gust",
                "x": 1.6,
                "z": -56,
                "amp": 4.1,
                "speed": 1.35,
                "radius": 1.65
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "reed_basket",
                "label": "Woven Reed Basket",
                "x": -4.8,
                "z": -16
            },
            {
                "key": "water_jug",
                "label": "Shoreline Water Jug",
                "x": 5.2,
                "z": -38
            },
            {
                "key": "pier_lantern",
                "label": "Pier Mooring Lantern",
                "x": -3.8,
                "z": -54
            }
        ],
        "objectives": [
            {
                "id": "basket",
                "label": "Gather woven reed basket on the pier",
                "targetType": "supply",
                "supplyIndex": 0
            },
            {
                "id": "jugs",
                "label": "Collect shoreline water jugs by the boats",
                "targetType": "supply",
                "supplyIndex": 1
            },
            {
                "id": "gate1",
                "label": "Unlock Uphill Shore Letter Cipher",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "climb",
                "label": "Climb the hillside trail above Galilee",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "loaves1-r1",
                "label": "Galilee Net Float",
                "x": 6.2,
                "z": -24
            },
            {
                "id": "loaves1-r2",
                "label": "Mariner Shell Token",
                "x": -6.2,
                "z": -58
            }
        ],
        "storyScroll": {
            "ref": "John 6:1–5",
            "title": "A Great Crowd Across the Sea of Galilee",
            "excerpt": "Some time after this, Jesus crossed to the far shore of the Sea of Galilee, also known as the Sea of Tiberias. A huge crowd of people followed him because they had seen the healing signs he performed for the sick. Jesus went up onto a grassy mountainside and sat down there with his disciples as the Passover festival drew near. Looking up and seeing the great crowd coming toward him, he asked Philip where they could buy bread for all these people to eat."
        },
        "clueStones": [
            {
                "id": "loaves1-cs1",
                "x": -7.8,
                "z": -28,
                "label": "Harbor Waystone",
                "hint": "John 6:1 opens beside the great freshwater lake in northern Israel where fishermen worked."
            },
            {
                "id": "loaves1-cs2",
                "x": 8,
                "z": -60,
                "label": "Pier Marker Stone",
                "hint": "Seven letters starting with G and ending with double E — the Sea of ____."
            }
        ],
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "spriteHint": "Check the reed-fringed boat cove beside the eastern pier pilings.",
        "hiddenSpritePos": {
            "x": 12.8,
            "y": 1.15,
            "z": -40,
            "hint": "Check the reed-fringed boat cove beside the eastern pier pilings."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Timber Pier Deck",
                "progressFrac": 0.28,
                "x": 0,
                "z": -22,
                "cue": "Gather woven baskets beside the boats."
            },
            {
                "index": 2,
                "label": "Pebble Shoreline",
                "progressFrac": 0.56,
                "x": 0,
                "z": -48,
                "cue": "Carry cool water toward the hillside."
            },
            {
                "index": 3,
                "label": "Hillside Trailhead",
                "progressFrac": 0.96,
                "x": 0,
                "z": -90,
                "cue": "Follow the gathering crowd uphill."
            }
        ],
        "echoGates": [
            {
                "id": "loaves-1-1",
                "gateType": "letter_cipher",
                "progressFrac": 0.72,
                "gateStyle": "timber_gate",
                "prompt": "Spell the sea Jesus crossed.",
                "cluePrompt": "Spell the seven-letter name of the sea Jesus crossed before climbing the hillside.",
                "answerWord": "GALILEE",
                "decoyLetters": [
                    "M",
                    "N",
                    "R",
                    "S",
                    "T"
                ],
                "verseRef": "John 6:1",
                "echoLine": "Crowds followed Jesus eagerly up the sunlit Galilean hillside.",
                "clueHint": "Starts with GAL and ends with double E."
            }
        ],
        "skyStart": {
            "top": "#0369A1",
            "mid": "#38BDF8",
            "bottom": "#FEF3C7",
            "fogColor": "#3B6E8C"
        },
        "skyEnd": {
            "top": "#0284C7",
            "mid": "#F59E0B",
            "bottom": "#FEF9C3",
            "fogColor": "#4D7C6F"
        }
    },
    {
        "levelNum": 2,
        "title": "Terrace Supply Camp",
        "locationName": "Terrace Supply Camp",
        "zoneBadge": "Supply Camp",
        "dioramaType": "hillside_market_supplies",
        "scriptureRef": "John 6:6–9",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Search walled outdoor tents and carts to gather 5 barley loaves and 2 fish tokens while skipping decoy coins, and solve a 4-Choice Lock and 8-Word Lock.",
        "lanternCharges": 3,
        "timeLimitSeconds": 245,
        "parSeconds": 175,
        "goldTargetScore": 1080,
        "trailLengthUnits": 126,
        "hazardsCount": 3,
        "hazardTypes": [
            "wind_gust",
            "wind_gust",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "loaves2-h1",
                "type": "wind_gust",
                "x": 1.5,
                "z": -28,
                "amp": 4.3,
                "speed": 1.35,
                "radius": 1.7
            },
            {
                "id": "loaves2-h2",
                "type": "wind_gust",
                "x": -1.8,
                "z": -62,
                "amp": 4.5,
                "speed": 1.45,
                "radius": 1.75
            },
            {
                "id": "loaves2-h3",
                "type": "wind_gust",
                "x": 1.2,
                "z": -90,
                "amp": 4.4,
                "speed": 1.55,
                "radius": 1.75
            }
        ],
        "collectiblesCount": 4,
        "supplies": [
            {
                "key": "barley_loaves_a",
                "label": "Three Warm Barley Loaves",
                "x": -4.2,
                "z": -20
            },
            {
                "key": "barley_loaves_b",
                "label": "Two Barley Loaves",
                "x": 4.4,
                "z": -48
            },
            {
                "key": "small_fish_a",
                "label": "First Small Dried Fish",
                "x": -4,
                "z": -72
            },
            {
                "key": "small_fish_b",
                "label": "Second Small Dried Fish",
                "x": 4.2,
                "z": -96
            }
        ],
        "objectives": [
            {
                "id": "gate1",
                "label": "Solve Camp Tent 4-Choice Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "lunch",
                "label": "Gather 5 barley loaves & 2 fish tokens",
                "targetType": "supply"
            },
            {
                "id": "gate2",
                "label": "Unlock Andrew’s Hillside 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 1
            },
            {
                "id": "bring",
                "label": "Carry the shared basket up the ridge",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "loaves2-r1",
                "label": "Barley Sheaf Pin",
                "x": 6.4,
                "z": -28
            },
            {
                "id": "loaves2-r2",
                "label": "Camp Olive Jar",
                "x": -6.5,
                "z": -62
            },
            {
                "id": "loaves2-r3",
                "label": "Woven Lunch Cloth",
                "x": 6,
                "z": -90
            }
        ],
        "storyScroll": {
            "ref": "John 6:6–9",
            "title": "A Humble Boy’s Barley Loaves & Fish",
            "excerpt": "Jesus asked Philip only to test him, for he already had in mind what he was going to do. Philip answered that more than half a year’s wages would not buy enough bread for each person to have even a bite. Then Andrew, Simon Peter’s brother, spoke up and pointed to a young boy in the crowd. \"Here is a boy with five small barley loaves and two small fish,\" Andrew said, \"but how far will they go among so many?\""
        },
        "clueStones": [
            {
                "id": "loaves2-cs1",
                "x": -8,
                "z": -30,
                "label": "Terrace Ledger Stone",
                "hint": "Simon Peter’s brother Andrew was the disciple who brought the boy’s lunch to Jesus."
            },
            {
                "id": "loaves2-cs2",
                "x": 8.2,
                "z": -66,
                "label": "Grain Sack Marker",
                "hint": "The boy’s five small loaves were baked from humble barley grain rather than costly wheat."
            }
        ],
        "hasDetourCoins": true,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "spriteHint": "Peek behind the striped canvas supply tent on the western terrace wall.",
        "hiddenSpritePos": {
            "x": -13,
            "y": 1.15,
            "z": -64,
            "hint": "Peek behind the striped canvas supply tent on the western terrace wall."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Outer Tent Row",
                "progressFrac": 0.3,
                "x": 0,
                "z": -32,
                "cue": "Skip gold decoys and gather humble bread."
            },
            {
                "index": 2,
                "label": "Vendor Cart Plaza",
                "progressFrac": 0.64,
                "x": 0,
                "z": -74,
                "cue": "Collect both small fish tokens."
            },
            {
                "index": 3,
                "label": "Andrew’s Overlook",
                "progressFrac": 0.96,
                "x": 0,
                "z": -112,
                "cue": "Bring the boy’s gift gladly to Jesus."
            }
        ],
        "echoGates": [
            {
                "id": "loaves-2-1",
                "gateType": "hard_choice",
                "progressFrac": 0.38,
                "gateStyle": "stone_arch",
                "prompt": "Which disciple pointed out the boy’s lunch?",
                "choices": [
                    "Andrew, Simon Peter’s brother",
                    "Philip from Bethsaida",
                    "A village baker near the pier",
                    "A Roman tax official"
                ],
                "correctIndex": 0,
                "verseRef": "John 6:8–9",
                "echoLine": "Andrew noticed one young boy ready to share his humble meal.",
                "clueHint": "He is introduced in John 6:8 as Simon Peter’s brother."
            },
            {
                "id": "loaves-2-2",
                "gateType": "word_bank",
                "progressFrac": 0.78,
                "gateStyle": "hinged_door",
                "prompt": "Complete John 6:9 from the word bank.",
                "blankSentence": "Here is a boy with five small _____ loaves and two small fish.",
                "wordBank": [
                    "barley",
                    "wheat",
                    "spiced",
                    "honey",
                    "salted",
                    "golden",
                    "roasted",
                    "baked"
                ],
                "answerWord": "barley",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    2,
                    3,
                    5,
                    6
                ],
                "verseRef": "John 6:9",
                "echoLine": "Five barley loaves and two small fish became an abundant feast.",
                "clueHint": "An everyday humble grain baked into simple family loaves in Galilee."
            }
        ],
        "skyStart": {
            "top": "#0284C7",
            "mid": "#D97706",
            "bottom": "#FEF3C7",
            "fogColor": "#5C5338"
        },
        "skyEnd": {
            "top": "#0369A1",
            "mid": "#F59E0B",
            "bottom": "#FEF9C3",
            "fogColor": "#4F6D4A"
        }
    },
    {
        "levelNum": 3,
        "title": "Grassy Amphitheater & Seating Rings",
        "locationName": "Grassy Amphitheater & Seating Rings",
        "zoneBadge": "Seating Rings",
        "dioramaType": "amphitheater_seating",
        "scriptureRef": "John 6:10",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Walk across tiered hillside seating rings, pull 2 aisle divider levers to welcome families onto the grass, and crack an 8-Word Lock and Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 255,
        "parSeconds": 185,
        "goldTargetScore": 1220,
        "trailLengthUnits": 138,
        "hazardsCount": 3,
        "hazardTypes": [
            "wind_gust",
            "shadow_wave",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "loaves3-h1",
                "type": "wind_gust",
                "x": 0.8,
                "z": -42,
                "amp": 4.2,
                "speed": 1.38,
                "radius": 1.75
            },
            {
                "id": "loaves3-h2",
                "type": "shadow_wave",
                "x": -1.2,
                "z": -72,
                "amp": 4.4,
                "speed": 1.5,
                "radius": 1.8
            },
            {
                "id": "loaves3-h3",
                "type": "wind_gust",
                "x": 1,
                "z": -104,
                "amp": 4.2,
                "speed": 1.56,
                "radius": 1.75
            }
        ],
        "collectiblesCount": 4,
        "bridgeLevers": [
            {
                "id": "aisle-lower",
                "label": "Lower Seating Divider Lever",
                "leverX": -5.2,
                "leverZ": -24.5,
                "bridgeX": 0,
                "bridgeZ": -30.5
            },
            {
                "id": "aisle-upper",
                "label": "Upper Terrace Divider Lever",
                "leverX": 5.2,
                "leverZ": -78.5,
                "bridgeX": 0,
                "bridgeZ": -84.5
            }
        ],
        "objectives": [
            {
                "id": "lever1",
                "label": "Pull Lower Divider Lever to open rings",
                "targetType": "lever",
                "leverIndex": 0
            },
            {
                "id": "gate1",
                "label": "Unlock Amphitheater 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "lever2",
                "label": "Pull Upper Divider Lever for family circles",
                "targetType": "lever",
                "leverIndex": 1
            },
            {
                "id": "seat",
                "label": "Solve Summit Gate Cipher & seat circles",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "loaves3-r1",
                "label": "Hillside Olive Branch",
                "x": 6.6,
                "z": -42
            },
            {
                "id": "loaves3-r2",
                "label": "Campfire Mat Medallion",
                "x": -6.6,
                "z": -72
            },
            {
                "id": "loaves3-r3",
                "label": "Meadow Bell",
                "x": 6.4,
                "z": -104
            }
        ],
        "storyScroll": {
            "ref": "John 6:10",
            "title": "Room for Five Thousand on the Green Grass",
            "excerpt": "Jesus smiled and instructed his disciples, \"Have the people sit down.\" Because it was spring, there was plenty of green grass in that place, so families settled comfortably across the slope. All across the hillside amphitheater, the men sat down, about five thousand in number, along with women and children. Orderly hospitality turned a restless multitude into a peaceful shared table."
        },
        "clueStones": [
            {
                "id": "loaves3-cs1",
                "x": -8.2,
                "z": -44,
                "label": "Meadow Terrace Stone",
                "hint": "John 6:10 specifically notes there was plenty of green grass in that hillside place."
            },
            {
                "id": "loaves3-cs2",
                "x": 8.2,
                "z": -96,
                "label": "Seating Ring Tablet",
                "hint": "Eight letters starting with TH — about five ____ men sat down together."
            }
        ],
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "spriteHint": "Check the mossy olive-tree terrace tucked beside the eastern campfire ring.",
        "hiddenSpritePos": {
            "x": 13.2,
            "y": 1.15,
            "z": -66,
            "hint": "Check the mossy olive-tree terrace tucked beside the eastern campfire ring."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Lower Grassy Ring",
                "progressFrac": 0.28,
                "x": 0,
                "z": -36,
                "cue": "Welcome families onto the green grass."
            },
            {
                "index": 2,
                "label": "Middle Campfire Tier",
                "progressFrac": 0.64,
                "x": 0,
                "z": -76,
                "cue": "Open the upper seating aisle lever."
            },
            {
                "index": 3,
                "label": "Amphitheater Crest",
                "progressFrac": 0.96,
                "x": 0,
                "z": -124,
                "cue": "All four hillside circles sit ready!"
            }
        ],
        "echoGates": [
            {
                "id": "loaves-3-1",
                "gateType": "word_bank",
                "progressFrac": 0.44,
                "gateStyle": "timber_gate",
                "prompt": "Complete John 6:10 from the word bank.",
                "blankSentence": "Jesus had the people sit down, and there was plenty of _____ in that place.",
                "wordBank": [
                    "grass",
                    "shade",
                    "stone",
                    "sand",
                    "moss",
                    "timber",
                    "reeds",
                    "clover"
                ],
                "answerWord": "grass",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    2,
                    3,
                    5,
                    6
                ],
                "verseRef": "John 6:10a",
                "echoLine": "Everyone rested together on the soft green hillside grass.",
                "clueHint": "A five-letter word for the green meadow covering the springtime hill."
            },
            {
                "id": "loaves-3-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.8,
                "gateStyle": "timber_gate",
                "prompt": "Spell the scale of the seated crowd.",
                "cluePrompt": "Spell the eight-letter number word completing \"about five ____ men sat down.\"",
                "answerWord": "THOUSAND",
                "decoyLetters": [
                    "E",
                    "I",
                    "L",
                    "R"
                ],
                "verseRef": "John 6:10b",
                "echoLine": "Thousands of hungry neighbors found room at the hillside table.",
                "clueHint": "Ten hundreds — starts with THOU."
            }
        ],
        "skyStart": {
            "top": "#0F4C81",
            "mid": "#15803D",
            "bottom": "#FDE68A",
            "fogColor": "#365845"
        },
        "skyEnd": {
            "top": "#0284C7",
            "mid": "#65A30D",
            "bottom": "#FEF3C7",
            "fogColor": "#4D7C4F"
        }
    },
    {
        "levelNum": 4,
        "title": "Stewardship Lanes & Serving Plaza",
        "locationName": "Stewardship Lanes & Serving Plaza",
        "zoneBadge": "Serving Plaza",
        "dioramaType": "sharing_lanes_courtyard",
        "scriptureRef": "John 6:11–12a",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Carry blessed loaves across 3 serving aisles past brisk watch beams and solve a Letter Cipher, 4-Choice Lock, and 8-Word Lock.",
        "lanternCharges": 3,
        "timeLimitSeconds": 260,
        "parSeconds": 195,
        "goldTargetScore": 1420,
        "trailLengthUnits": 144,
        "hazardsCount": 4,
        "hazardTypes": [
            "watch_beam",
            "wind_gust",
            "watch_beam",
            "shadow_wave"
        ],
        "hazards": [
            {
                "id": "loaves4-h1",
                "type": "watch_beam",
                "x": 0,
                "z": -26,
                "amp": 3.4,
                "speed": 1.4,
                "radius": 2
            },
            {
                "id": "loaves4-h2",
                "type": "wind_gust",
                "x": -1.8,
                "z": -56,
                "amp": 4.4,
                "speed": 1.54,
                "radius": 1.75
            },
            {
                "id": "loaves4-h3",
                "type": "watch_beam",
                "x": 0,
                "z": -86,
                "amp": 3.5,
                "speed": 1.6,
                "radius": 2
            },
            {
                "id": "loaves4-h4",
                "type": "shadow_wave",
                "x": 1.4,
                "z": -112,
                "amp": 4.3,
                "speed": 1.65,
                "radius": 1.85
            }
        ],
        "collectiblesCount": 4,
        "careStations": [
            {
                "id": "aisle_east",
                "label": "Serve East Terrace Families",
                "x": 5.6,
                "z": -42
            },
            {
                "id": "aisle_south",
                "label": "Serve South Shade Circle",
                "x": -5.6,
                "z": -80
            },
            {
                "id": "aisle_north",
                "label": "Serve North Ridge Overlook",
                "x": 0,
                "z": -122
            }
        ],
        "objectives": [
            {
                "id": "east",
                "label": "Crack East Terrace Letter Cipher & serve",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "south",
                "label": "Solve South Shade 4-Choice Lock & share",
                "targetType": "gate",
                "gateIndex": 1
            },
            {
                "id": "north",
                "label": "Unlock North Ridge 8-Word Lock & serve",
                "targetType": "station",
                "stationIndex": 2
            },
            {
                "id": "meadow",
                "label": "Walk into the golden sunset meadow",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "loaves4-r1",
                "label": "Blessing Cup Token",
                "x": -7.4,
                "z": -28
            },
            {
                "id": "loaves4-r2",
                "label": "Steward Apron Pin",
                "x": 7.4,
                "z": -84
            },
            {
                "id": "loaves4-r3",
                "label": "Golden Wheat Crest",
                "x": -6.8,
                "z": -112
            }
        ],
        "storyScroll": {
            "ref": "John 6:11–12a",
            "title": "Giving Thanks & Sharing Without Waste",
            "excerpt": "Jesus then took the loaves, gave thanks to God, and distributed them to those who were seated as much as they wanted. He did the exact same thing with the two small fish until every family had eaten their fill. When they had all had enough to eat, he told his disciples to gather the leftover pieces carefully so that nothing would be wasted."
        },
        "clueStones": [
            {
                "id": "loaves4-cs1",
                "x": -8.6,
                "z": -54,
                "label": "Blessing Table Plaque",
                "hint": "Before distributing a single loaf, Jesus gave thanks to God — six letters starting with TH."
            },
            {
                "id": "loaves4-cs2",
                "x": 8.4,
                "z": -102,
                "label": "Steward Care Stone",
                "hint": "After everyone had plenty, Jesus asked them to gather leftovers so nothing would be wasted."
            }
        ],
        "hasBasketCarry": true,
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": true,
        "slowerEscort": false,
        "spriteHint": "Search the shaded stone pergola beside the western South Shade serving aisle.",
        "hiddenSpritePos": {
            "x": -13.4,
            "y": 1.15,
            "z": -76,
            "hint": "Search the shaded stone pergola beside the western South Shade serving aisle."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "East Terrace Aisle",
                "progressFrac": 0.28,
                "x": 0,
                "z": -36,
                "cue": "Give thanks and share across each aisle."
            },
            {
                "index": 2,
                "label": "South Shade Arbor",
                "progressFrac": 0.6,
                "x": 0,
                "z": -78,
                "cue": "Everyone receives plenty to eat!"
            },
            {
                "index": 3,
                "label": "North Ridge Plaza",
                "progressFrac": 0.96,
                "x": 0,
                "z": -130,
                "cue": "Step toward the Sunset Storehouse."
            }
        ],
        "echoGates": [
            {
                "id": "loaves-4-1",
                "gateType": "letter_cipher",
                "progressFrac": 0.26,
                "gateStyle": "hinged_door",
                "prompt": "Spell what Jesus gave to God.",
                "cluePrompt": "Spell the six-letter word describing what Jesus gave to God before sharing the loaves.",
                "answerWord": "THANKS",
                "decoyLetters": [
                    "E",
                    "I",
                    "L",
                    "O",
                    "R"
                ],
                "verseRef": "John 6:11a",
                "echoLine": "Gratitude turns even small gifts into abundant shared blessings.",
                "clueHint": "Begins with TH — expressing gratitude before a meal."
            },
            {
                "id": "loaves-4-2",
                "gateType": "hard_choice",
                "progressFrac": 0.54,
                "gateStyle": "drawbridge",
                "prompt": "How much bread and fish did people receive?",
                "choices": [
                    "As much as they wanted",
                    "Exactly one slice per family",
                    "Only a small handful of crumbs",
                    "Half a loaf for every ten people"
                ],
                "correctIndex": 0,
                "verseRef": "John 6:11b",
                "echoLine": "God’s generosity satisfies every hungry heart around the hillside.",
                "clueHint": "John 6:11 says no one went away hungry — everyone ate their fill."
            },
            {
                "id": "loaves-4-3",
                "gateType": "word_bank",
                "progressFrac": 0.8,
                "gateStyle": "timber_gate",
                "prompt": "Complete John 6:12 from the word bank.",
                "blankSentence": "Gather the pieces that are left over. Let nothing be _____.",
                "wordBank": [
                    "wasted",
                    "hidden",
                    "sold",
                    "forgotten",
                    "dropped",
                    "stored",
                    "divided",
                    "scattered"
                ],
                "answerWord": "wasted",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    1,
                    2,
                    5,
                    6
                ],
                "verseRef": "John 6:12",
                "echoLine": "Good stewardship honors every blessing and wastes nothing.",
                "clueHint": "A six-letter word meaning thrown away carelessly."
            }
        ],
        "skyStart": {
            "top": "#1E3A8A",
            "mid": "#D97706",
            "bottom": "#FDBA74",
            "fogColor": "#5B4632"
        },
        "skyEnd": {
            "top": "#0284C7",
            "mid": "#F59E0B",
            "bottom": "#FEF3C7",
            "fogColor": "#785A36"
        }
    },
    {
        "levelNum": 5,
        "title": "Sunset Meadow & Storehouse",
        "locationName": "Sunset Meadow & Storehouse",
        "zoneBadge": "Storehouse",
        "dioramaType": "twelve_baskets_finale",
        "scriptureRef": "John 6:12b–14",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Cross the golden-hour meadow into the Storehouse pavilion, gather all 12 leftover baskets across 3 clusters, and solve the Finale Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 270,
        "parSeconds": 205,
        "goldTargetScore": 1580,
        "trailLengthUnits": 152,
        "hazardsCount": 4,
        "hazardTypes": [
            "wind_gust",
            "shadow_wave",
            "wind_gust",
            "shadow_wave"
        ],
        "hazards": [
            {
                "id": "loaves5-h1",
                "type": "wind_gust",
                "x": 1.5,
                "z": -22,
                "amp": 4.4,
                "speed": 1.5,
                "radius": 1.75
            },
            {
                "id": "loaves5-h2",
                "type": "shadow_wave",
                "x": -1.6,
                "z": -48,
                "amp": 4.5,
                "speed": 1.58,
                "radius": 1.85
            },
            {
                "id": "loaves5-h3",
                "type": "wind_gust",
                "x": 1.2,
                "z": -72,
                "amp": 4.3,
                "speed": 1.64,
                "radius": 1.75
            },
            {
                "id": "loaves5-h4",
                "type": "shadow_wave",
                "x": -0.9,
                "z": -88,
                "amp": 4.1,
                "speed": 1.68,
                "radius": 1.85
            }
        ],
        "collectiblesCount": 4,
        "careStations": [
            {
                "id": "baskets_meadow",
                "label": "Gather Meadow Baskets 1–4 (4/12)",
                "x": -4.2,
                "z": -102
            },
            {
                "id": "baskets_porch",
                "label": "Gather Porch Baskets 5–8 (8/12)",
                "x": 4.2,
                "z": -115
            },
            {
                "id": "baskets_shelves",
                "label": "Store Pavilion Baskets 9–12 (12/12)",
                "x": -3.8,
                "z": -127
            }
        ],
        "objectives": [
            {
                "id": "b1",
                "label": "Gather Meadow Baskets 1–4 (4/12)",
                "targetType": "station",
                "stationIndex": 0
            },
            {
                "id": "b2",
                "label": "Gather Storehouse Porch Baskets 5–8 (8/12)",
                "targetType": "station",
                "stationIndex": 1
            },
            {
                "id": "b3",
                "label": "Store Pavilion Shelf Baskets 9–12 (12/12)",
                "targetType": "station",
                "stationIndex": 2
            },
            {
                "id": "finale",
                "label": "Solve Finale Storehouse Cipher & rejoice",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "loaves5-r1",
                "label": "Golden Barley Seal",
                "x": -6.4,
                "z": -24
            },
            {
                "id": "loaves5-r2",
                "label": "Storehouse Lantern Key",
                "x": 6.5,
                "z": -52
            },
            {
                "id": "loaves5-r3",
                "label": "Twelve-Basket Emblem",
                "x": -6.2,
                "z": -76
            }
        ],
        "storyScroll": {
            "ref": "John 6:12b–14",
            "title": "Twelve Baskets of Overflowing Abundance",
            "excerpt": "So the disciples walked across the sunset meadow and gathered every remaining crust from the five barley loaves left by those who had eaten. To their amazement, they filled twelve whole baskets to the brim—far more than what they had started with! Seeing this miraculous sign of abundance, the people began to say that Jesus was surely the Prophet who was to come into the world."
        },
        "clueStones": [
            {
                "id": "loaves5-cs1",
                "x": -8,
                "z": -50,
                "label": "Meadow Tally Stone",
                "hint": "One full basket of leftover barley bread was gathered for each of the twelve tribes."
            },
            {
                "id": "loaves5-cs2",
                "x": 8.2,
                "z": -110,
                "label": "Pavilion Harvest Tablet",
                "hint": "Six letters starting with TW — the exact count of overflowing baskets in John 6:13."
            }
        ],
        "hasBasketCarry": true,
        "hasTwelveBasketsCounter": true,
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "hasDawnFlare": true,
        "spriteHint": "Peek inside the warm cedar shelf alcove on the eastern Storehouse pavilion wall.",
        "hiddenSpritePos": {
            "x": 11.4,
            "y": 1.15,
            "z": -118,
            "hint": "Peek inside the warm cedar shelf alcove on the eastern Storehouse pavilion wall."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Golden Sunset Meadow",
                "progressFrac": 0.3,
                "x": 0,
                "z": -38,
                "cue": "Gather leftovers across the sunset meadow."
            },
            {
                "index": 2,
                "label": "Storehouse Pavilion",
                "progressFrac": 0.68,
                "x": 0,
                "z": -100,
                "cue": "Fill all twelve woven baskets inside!"
            },
            {
                "index": 3,
                "label": "Abundance Terrace",
                "progressFrac": 0.97,
                "x": 0,
                "z": -144,
                "cue": "Twelve full baskets overflow with grace!"
            }
        ],
        "echoGates": [
            {
                "id": "loaves-5-1",
                "gateType": "letter_cipher",
                "progressFrac": 0.9,
                "gateStyle": "hinged_door",
                "prompt": "Spell how many baskets were filled.",
                "cluePrompt": "Spell the exact number of baskets filled with leftover pieces of the five barley loaves.",
                "answerWord": "TWELVE",
                "decoyLetters": [
                    "A",
                    "N",
                    "O",
                    "R",
                    "S"
                ],
                "verseRef": "John 6:12–13",
                "echoLine": "Twelve overflowing baskets showed nothing shared in love is wasted.",
                "clueHint": "A dozen — six letters starting with TW."
            }
        ],
        "skyStart": {
            "top": "#1E293B",
            "mid": "#B45309",
            "bottom": "#F59E0B",
            "fogColor": "#4A3525"
        },
        "skyEnd": {
            "top": "#0284C7",
            "mid": "#F59E0B",
            "bottom": "#FEF9C3",
            "fogColor": "#8B6538"
        }
    }
]);

const FALLBACK_EMMAUS_LEVELS = Object.freeze([
    {
        "levelNum": 1,
        "title": "Jerusalem Outer Gate",
        "locationName": "Jerusalem Outer Gate",
        "zoneBadge": "Outer Gate",
        "dioramaType": "emmaus_gate_departure",
        "scriptureRef": "Luke 24:13–16",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Explore the walled archway courtyard to gather 3 travel clues, discover hidden Clue Stones, and solve the Valley Road Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 240,
        "parSeconds": 165,
        "goldTargetScore": 860,
        "trailLengthUnits": 112,
        "hazardsCount": 2,
        "hazardTypes": [
            "wind_gust",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "emmaus1-h1",
                "type": "wind_gust",
                "x": -1.4,
                "z": -26,
                "amp": 3.8,
                "speed": 1.25,
                "radius": 1.65
            },
            {
                "id": "emmaus1-h2",
                "type": "wind_gust",
                "x": 1.6,
                "z": -56,
                "amp": 4,
                "speed": 1.35,
                "radius": 1.65
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "traveler_scroll",
                "label": "Traveler Waybill Scroll",
                "x": -4.6,
                "z": -16
            },
            {
                "key": "gate_pack_clue",
                "label": "Courtyard Pack Clue",
                "x": 5,
                "z": -38
            },
            {
                "key": "mile_marker_note",
                "label": "Seven-Mile Marker Note",
                "x": -3.6,
                "z": -56
            }
        ],
        "objectives": [
            {
                "id": "scroll1",
                "label": "Gather traveler scroll near courtyard bench",
                "targetType": "supply",
                "supplyIndex": 0
            },
            {
                "id": "scroll2",
                "label": "Collect pack clue beside the stone arch",
                "targetType": "supply",
                "supplyIndex": 1
            },
            {
                "id": "gate1",
                "label": "Solve Valley Road Letter Cipher",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "depart",
                "label": "Step out onto the Emmaus valley road",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "emmaus1-r1",
                "label": "Gatekeeper Clay Lamp",
                "x": 6.2,
                "z": -24
            },
            {
                "id": "emmaus1-r2",
                "label": "Wayfarer Bronze Pin",
                "x": -6.2,
                "z": -58
            }
        ],
        "storyScroll": {
            "ref": "Luke 24:13–16",
            "title": "Seven Miles Toward Emmaus",
            "excerpt": "That same Easter afternoon, two of the followers were walking out from Jerusalem toward a quiet village called Emmaus, about seven miles away. As they walked, they talked deeply with each other about everything that had happened over the past three days. While they were conversing, the risen Jesus himself came up and walked along beside them, though their eyes were kept from recognizing him."
        },
        "clueStones": [
            {
                "id": "emmaus1-cs1",
                "x": -7.8,
                "z": -28,
                "label": "Seven-Mile Waystone",
                "hint": "Luke 24:13 names a peaceful village roughly seven miles outside Jerusalem."
            },
            {
                "id": "emmaus1-cs2",
                "x": 8,
                "z": -60,
                "label": "Archway Signpost",
                "hint": "Six letters with double M in the middle, beginning with E and ending in US."
            }
        ],
        "hasCompanionTraveler": true,
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "spriteHint": "Peek inside the arched stonework alcove beside the eastern bench row.",
        "hiddenSpritePos": {
            "x": 12.6,
            "y": 1.15,
            "z": -40,
            "hint": "Peek inside the arched stonework alcove beside the eastern bench row."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Outer Gate Courtyard",
                "progressFrac": 0.28,
                "x": 0,
                "z": -22,
                "cue": "Gather travel clues before leaving the gate."
            },
            {
                "index": 2,
                "label": "Seven-Mile Marker",
                "progressFrac": 0.56,
                "x": 0,
                "z": -48,
                "cue": "A quiet fellow traveler joins your road."
            },
            {
                "index": 3,
                "label": "Valley Road Arch",
                "progressFrac": 0.96,
                "x": 0,
                "z": -90,
                "cue": "Walk onward toward the village of Emmaus."
            }
        ],
        "echoGates": [
            {
                "id": "emmaus-1-1",
                "gateType": "letter_cipher",
                "progressFrac": 0.72,
                "gateStyle": "stone_arch",
                "prompt": "Spell the seven-mile village name.",
                "cluePrompt": "Spell the six-letter village about seven miles from Jerusalem where the two friends walked.",
                "answerWord": "EMMAUS",
                "decoyLetters": [
                    "I",
                    "L",
                    "N",
                    "O",
                    "R"
                ],
                "verseRef": "Luke 24:13",
                "echoLine": "Two friends walked seven miles from Jerusalem, sharing hopes and questions.",
                "clueHint": "Starts with EMM and ends with US."
            }
        ],
        "skyStart": {
            "top": "#1E3A8A",
            "mid": "#EA580C",
            "bottom": "#FDE68A",
            "fogColor": "#5B4236"
        },
        "skyEnd": {
            "top": "#312E81",
            "mid": "#D97706",
            "bottom": "#FED7AA",
            "fogColor": "#593A31"
        }
    },
    {
        "levelNum": 2,
        "title": "Dusty Waystone Road",
        "locationName": "Dusty Waystone Road",
        "zoneBadge": "Waystone Road",
        "dioramaType": "emmaus_waystone_path",
        "scriptureRef": "Luke 24:17–24",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Follow the winding stone-post road, collect question scrolls, skip decoy rumor tokens, and crack a 4-Choice Lock and 8-Word Lock.",
        "lanternCharges": 3,
        "timeLimitSeconds": 245,
        "parSeconds": 175,
        "goldTargetScore": 1080,
        "trailLengthUnits": 126,
        "hazardsCount": 3,
        "hazardTypes": [
            "wind_gust",
            "wind_gust",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "emmaus2-h1",
                "type": "wind_gust",
                "x": 1.5,
                "z": -28,
                "amp": 4.2,
                "speed": 1.35,
                "radius": 1.7
            },
            {
                "id": "emmaus2-h2",
                "type": "wind_gust",
                "x": -1.8,
                "z": -62,
                "amp": 4.5,
                "speed": 1.45,
                "radius": 1.75
            },
            {
                "id": "emmaus2-h3",
                "type": "wind_gust",
                "x": 1.2,
                "z": -90,
                "amp": 4.3,
                "speed": 1.55,
                "radius": 1.75
            }
        ],
        "collectiblesCount": 4,
        "supplies": [
            {
                "key": "question_scroll_1",
                "label": "Cleopas Question Scroll",
                "x": -4,
                "z": -20
            },
            {
                "key": "question_scroll_2",
                "label": "Empty Tomb Witness Note",
                "x": 4.4,
                "z": -48
            },
            {
                "key": "question_scroll_3",
                "label": "Olive Alcove Reflection",
                "x": -3.8,
                "z": -72
            },
            {
                "key": "question_scroll_4",
                "label": "Dawn Report Scroll",
                "x": 4,
                "z": -96
            }
        ],
        "objectives": [
            {
                "id": "gate1",
                "label": "Solve First Waystone 4-Choice Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "scrolls",
                "label": "Collect wandering question scrolls in olive alcoves",
                "targetType": "supply"
            },
            {
                "id": "gate2",
                "label": "Unlock Shaded Olive 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 1
            },
            {
                "id": "continue",
                "label": "Walk beside your companion toward the terrace",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "emmaus2-r1",
                "label": "Carved Waystone Seal",
                "x": 6.4,
                "z": -28
            },
            {
                "id": "emmaus2-r2",
                "label": "Olive Leaf Medallion",
                "x": -6.5,
                "z": -62
            },
            {
                "id": "emmaus2-r3",
                "label": "Traveler Staff Ring",
                "x": 6,
                "z": -90
            }
        ],
        "storyScroll": {
            "ref": "Luke 24:17–24",
            "title": "Honest Questions Along the Road",
            "excerpt": "The quiet companion asked them, \"What are you discussing together as you walk along?\" They stood still, their faces downcast, and one of them named Cleopas asked if he was the only visitor in Jerusalem who had not heard the news. They shared how Jesus of Nazareth had been a powerful prophet, how they had hoped he would redeem Israel, and how women from their group had found the tomb empty that very morning."
        },
        "clueStones": [
            {
                "id": "emmaus2-cs1",
                "x": -8.2,
                "z": -30,
                "label": "Traveler’s Bench Stone",
                "hint": "Luke 24:18 gives the name of only one of the two travelers — Cleopas."
            },
            {
                "id": "emmaus2-cs2",
                "x": 8.2,
                "z": -66,
                "label": "Olive Shade Marker",
                "hint": "Jesus began by gently asking what they were discussing together on the trail."
            }
        ],
        "hasCompanionTraveler": true,
        "hasDetourCoins": true,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "spriteHint": "Look beneath the shaded gnarled olive alcove west of the central waystone.",
        "hiddenSpritePos": {
            "x": -13,
            "y": 1.15,
            "z": -64,
            "hint": "Look beneath the shaded gnarled olive alcove west of the central waystone."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "First Milepost Curve",
                "progressFrac": 0.3,
                "x": 0,
                "z": -32,
                "cue": "Skip decoy rumors and keep listening closely."
            },
            {
                "index": 2,
                "label": "Olive Shade Alcove",
                "progressFrac": 0.64,
                "x": 0,
                "z": -74,
                "cue": "Share honest questions along the dusty road."
            },
            {
                "index": 3,
                "label": "Terrace Trailhead",
                "progressFrac": 0.96,
                "x": 0,
                "z": -112,
                "cue": "Step up toward the Prophets’ Terrace."
            }
        ],
        "echoGates": [
            {
                "id": "emmaus-2-1",
                "gateType": "hard_choice",
                "progressFrac": 0.38,
                "gateStyle": "timber_gate",
                "prompt": "Which traveler is named in Luke 24:18?",
                "choices": [
                    "Cleopas",
                    "Barnabas",
                    "Nicodemus",
                    "Zacchaeus"
                ],
                "correctIndex": 0,
                "verseRef": "Luke 24:18",
                "echoLine": "Even before recognition, the risen Jesus walked gently beside Cleopas.",
                "clueHint": "A seven-letter name starting with CL."
            },
            {
                "id": "emmaus-2-2",
                "gateType": "word_bank",
                "progressFrac": 0.78,
                "gateStyle": "stone_arch",
                "prompt": "Complete Luke 24:17 from the word bank.",
                "blankSentence": "Jesus asked them, \"What are you _____ together as you walk along?\"",
                "wordBank": [
                    "discussing",
                    "carrying",
                    "counting",
                    "singing",
                    "writing",
                    "planning",
                    "hiding",
                    "searching"
                ],
                "answerWord": "discussing",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    1,
                    2,
                    4,
                    6
                ],
                "verseRef": "Luke 24:17",
                "echoLine": "Christ welcomes our honest questions and listens patiently along the road.",
                "clueHint": "Talking thoughtfully back and forth about recent events."
            }
        ],
        "skyStart": {
            "top": "#312E81",
            "mid": "#C2410C",
            "bottom": "#FDBA74",
            "fogColor": "#5C3D31"
        },
        "skyEnd": {
            "top": "#1E1B4B",
            "mid": "#EA580C",
            "bottom": "#FDE68A",
            "fogColor": "#4E3133"
        }
    },
    {
        "levelNum": 3,
        "title": "Prophets' Terrace & Scroll Garden",
        "locationName": "Prophets' Terrace & Scroll Garden",
        "zoneBadge": "Scroll Garden",
        "dioramaType": "emmaus_scroll_terrace",
        "scriptureRef": "Luke 24:25–27",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Explore the 3 lectern shrines (Law, Psalms, Prophets), pull 2 shutter levers, and crack an 8-Word Lock and Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 255,
        "parSeconds": 185,
        "goldTargetScore": 1220,
        "trailLengthUnits": 138,
        "hazardsCount": 3,
        "hazardTypes": [
            "wind_gust",
            "shadow_wave",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "emmaus3-h1",
                "type": "wind_gust",
                "x": 0.8,
                "z": -42,
                "amp": 4.2,
                "speed": 1.38,
                "radius": 1.75
            },
            {
                "id": "emmaus3-h2",
                "type": "shadow_wave",
                "x": -1.2,
                "z": -72,
                "amp": 4.4,
                "speed": 1.5,
                "radius": 1.8
            },
            {
                "id": "emmaus3-h3",
                "type": "wind_gust",
                "x": 1,
                "z": -104,
                "amp": 4.2,
                "speed": 1.56,
                "radius": 1.75
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "scroll_law",
                "label": "Scroll of the Law (Moses)",
                "x": -4.2,
                "z": -18
            },
            {
                "key": "scroll_psalms",
                "label": "Scroll of the Psalms",
                "x": 4.2,
                "z": -56
            },
            {
                "key": "scroll_prophets",
                "label": "Scroll of the Prophets",
                "x": -4,
                "z": -98
            }
        ],
        "bridgeLevers": [
            {
                "id": "shutter-lower",
                "label": "Lower Shutter Lever (Law & Psalms)",
                "leverX": -5.2,
                "leverZ": -24.5,
                "bridgeX": 0,
                "bridgeZ": -30.5
            },
            {
                "id": "shutter-upper",
                "label": "Upper Shutter Lever (Prophets)",
                "leverX": 5.2,
                "leverZ": -78.5,
                "bridgeX": 0,
                "bridgeZ": -84.5
            }
        ],
        "objectives": [
            {
                "id": "lever1",
                "label": "Pull Lower Shutter Lever for Law & Psalms",
                "targetType": "lever",
                "leverIndex": 0
            },
            {
                "id": "gate1",
                "label": "Unlock Psalms Lectern 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "lever2",
                "label": "Pull Upper Shutter Lever for Prophets",
                "targetType": "lever",
                "leverIndex": 1
            },
            {
                "id": "terrace",
                "label": "Solve Prophets’ Terrace Cipher onto dusk ridge",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "emmaus3-r1",
                "label": "Brass Lectern Finial",
                "x": 6.6,
                "z": -42
            },
            {
                "id": "emmaus3-r2",
                "label": "Cedar Scroll Case",
                "x": -6.6,
                "z": -72
            },
            {
                "id": "emmaus3-r3",
                "label": "Illuminated Inkwell",
                "x": 6.4,
                "z": -104
            }
        ],
        "storyScroll": {
            "ref": "Luke 24:25–27",
            "title": "Opening the Law & the Prophets",
            "excerpt": "Jesus encouraged them to trust all that the prophets had spoken about the Messiah entering his glory through suffering. Beginning with Moses and all the Prophets, he patiently explained every passage of scripture concerning himself. Step by step along the garden terrace, ancient promises began to shine together, warming their discouraged hearts with fresh hope."
        },
        "clueStones": [
            {
                "id": "emmaus3-cs1",
                "x": -8.2,
                "z": -44,
                "label": "Law Lectern Stone",
                "hint": "Jesus began his Bible walkthrough with Moses, author of the five books of the Law."
            },
            {
                "id": "emmaus3-cs2",
                "x": 8.2,
                "z": -96,
                "label": "Prophets Scroll Tablet",
                "hint": "Nine letters starting with SCR — the sacred writings Jesus opened along the road."
            }
        ],
        "hasCompanionTraveler": true,
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "spriteHint": "Check the fragrant cedar alcove beside the eastern Psalms lectern.",
        "hiddenSpritePos": {
            "x": 13,
            "y": 1.15,
            "z": -66,
            "hint": "Check the fragrant cedar alcove beside the eastern Psalms lectern."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Law Lectern Terrace",
                "progressFrac": 0.28,
                "x": 0,
                "z": -36,
                "cue": "Open the shutter lever to light the scrolls."
            },
            {
                "index": 2,
                "label": "Psalms Courtyard",
                "progressFrac": 0.64,
                "x": 0,
                "z": -76,
                "cue": "Scripture begins to warm discouraged hearts."
            },
            {
                "index": 3,
                "label": "Prophets’ Overlook",
                "progressFrac": 0.96,
                "x": 0,
                "z": -124,
                "cue": "Follow the glowing path toward evening."
            }
        ],
        "echoGates": [
            {
                "id": "emmaus-3-1",
                "gateType": "word_bank",
                "progressFrac": 0.44,
                "gateStyle": "hinged_door",
                "prompt": "Complete Luke 24:27 from the word bank.",
                "blankSentence": "Beginning with _____ and all the Prophets, Jesus explained the promises.",
                "wordBank": [
                    "Moses",
                    "David",
                    "Elijah",
                    "Samuel",
                    "Jonah",
                    "Daniel",
                    "Gideon",
                    "Joshua"
                ],
                "answerWord": "Moses",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    3,
                    4,
                    6,
                    7
                ],
                "verseRef": "Luke 24:27",
                "echoLine": "Starting with Moses and all the Prophets, Jesus illuminated every promise.",
                "clueHint": "The leader associated with the Books of the Law."
            },
            {
                "id": "emmaus-3-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.8,
                "gateStyle": "stone_arch",
                "prompt": "Spell the sacred writings opened.",
                "cluePrompt": "Spell the nine-letter singular word for the sacred writings Jesus explained on the road.",
                "answerWord": "SCRIPTURE",
                "decoyLetters": [
                    "A",
                    "L",
                    "N",
                    "O"
                ],
                "verseRef": "Luke 24:27, 32",
                "echoLine": "Listening to Scripture together rekindles quiet joy and fresh hope.",
                "clueHint": "Starts with SCRIP and ends with URE."
            }
        ],
        "skyStart": {
            "top": "#1E1B4B",
            "mid": "#9A3412",
            "bottom": "#FDBA74",
            "fogColor": "#452C3E"
        },
        "skyEnd": {
            "top": "#1E1B4B",
            "mid": "#C2410C",
            "bottom": "#FDE68A",
            "fogColor": "#4B2E3B"
        }
    },
    {
        "levelNum": 4,
        "title": "Evening Crossroad & Forked Lanterns",
        "locationName": "Evening Crossroad & Forked Lanterns",
        "zoneBadge": "Dusk Crossroad",
        "dioramaType": "emmaus_dusk_crossroad",
        "scriptureRef": "Luke 24:28–29",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Navigate 3 dusk lantern lanes past sweeping watch beams and solve a 4-Choice Lock, 8-Word Lock, and Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 260,
        "parSeconds": 195,
        "goldTargetScore": 1420,
        "trailLengthUnits": 144,
        "hazardsCount": 4,
        "hazardTypes": [
            "watch_beam",
            "wind_gust",
            "watch_beam",
            "shadow_wave"
        ],
        "hazards": [
            {
                "id": "emmaus4-h1",
                "type": "watch_beam",
                "x": 0,
                "z": -26,
                "amp": 3.4,
                "speed": 1.4,
                "radius": 2
            },
            {
                "id": "emmaus4-h2",
                "type": "wind_gust",
                "x": -1.8,
                "z": -56,
                "amp": 4.4,
                "speed": 1.54,
                "radius": 1.75
            },
            {
                "id": "emmaus4-h3",
                "type": "watch_beam",
                "x": 0,
                "z": -86,
                "amp": 3.5,
                "speed": 1.6,
                "radius": 2
            },
            {
                "id": "emmaus4-h4",
                "type": "shadow_wave",
                "x": 1.4,
                "z": -112,
                "amp": 4.3,
                "speed": 1.65,
                "radius": 1.85
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "inn_lantern_oil",
                "label": "Inn Approach Lantern Oil",
                "x": 5.2,
                "z": -38
            },
            {
                "key": "ridge_signpost",
                "label": "Ridge Hospitality Sign",
                "x": -5.2,
                "z": -76
            },
            {
                "key": "orchard_fig_basket",
                "label": "Quiet Orchard Welcome Figs",
                "x": 4.6,
                "z": -116
            }
        ],
        "objectives": [
            {
                "id": "lane1",
                "label": "Solve Inn Approach 4-Choice Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "lane2",
                "label": "Unlock Ridge Detour 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 1
            },
            {
                "id": "lane3",
                "label": "Crack Quiet Orchard Letter Cipher",
                "targetType": "gate",
                "gateIndex": 2
            },
            {
                "id": "stay",
                "label": "Invite the traveler into Emmaus village",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "emmaus4-r1",
                "label": "Crossroad Brass Lantern",
                "x": -7.2,
                "z": -28
            },
            {
                "id": "emmaus4-r2",
                "label": "Orchard Olive Press Seal",
                "x": 7.2,
                "z": -84
            },
            {
                "id": "emmaus4-r3",
                "label": "Village Hospitality Key",
                "x": -6.8,
                "z": -112
            }
        ],
        "storyScroll": {
            "ref": "Luke 24:28–29",
            "title": "Stay With Us, for It Is Nearly Evening",
            "excerpt": "As they approached the village to which they were going, the quiet stranger acted as if he were going farther along the dusk road. Not wanting the conversation to end, the two disciples urged him strongly, \"Stay with us, for it is nearly evening; the day is almost over.\" Moved by their warm hospitality, he went in to stay with them as lantern light filled the village."
        },
        "clueStones": [
            {
                "id": "emmaus4-cs1",
                "x": -8.6,
                "z": -54,
                "label": "Crossroad Lantern Stone",
                "hint": "Their simple, heartfelt invitation began with one four-letter word: \"Stay with us.\""
            },
            {
                "id": "emmaus4-cs2",
                "x": 8.4,
                "z": -102,
                "label": "Orchard Hospitality Plaque",
                "hint": "Eight letters starting with STR — the unrecognized guest welcomed in at dusk."
            }
        ],
        "hasCompanionTraveler": true,
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": true,
        "slowerEscort": false,
        "spriteHint": "Search behind the quiet orchard lantern post along the western lane.",
        "hiddenSpritePos": {
            "x": -13.2,
            "y": 1.15,
            "z": -76,
            "hint": "Search behind the quiet orchard lantern post along the western lane."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Inn Approach Fork",
                "progressFrac": 0.28,
                "x": 0,
                "z": -36,
                "cue": "Dusk is falling — invite your companion to stay."
            },
            {
                "index": 2,
                "label": "Ridge Detour Arch",
                "progressFrac": 0.6,
                "x": 0,
                "z": -78,
                "cue": "Step cleanly past sweeping evening watch-lanterns."
            },
            {
                "index": 3,
                "label": "Quiet Orchard Entry",
                "progressFrac": 0.96,
                "x": 0,
                "z": -130,
                "cue": "The warm windows of Emmaus glow ahead!"
            }
        ],
        "echoGates": [
            {
                "id": "emmaus-4-1",
                "gateType": "hard_choice",
                "progressFrac": 0.26,
                "gateStyle": "timber_gate",
                "prompt": "Why did the friends urge him to stay?",
                "choices": [
                    "Because it was nearly evening and the day was almost over",
                    "Because a storm flooded the village bridge",
                    "Because the city gates locked at noon",
                    "Because they needed help carrying heavy packs"
                ],
                "correctIndex": 0,
                "verseRef": "Luke 24:29",
                "echoLine": "Warm hospitality invited the risen Lord right into their evening.",
                "clueHint": "Luke 24:29 mentions the fading daylight as evening drew near."
            },
            {
                "id": "emmaus-4-2",
                "gateType": "word_bank",
                "progressFrac": 0.54,
                "gateStyle": "drawbridge",
                "prompt": "Complete Luke 24:29 from the word bank.",
                "blankSentence": "They urged him strongly, \"_____ with us, for it is nearly evening.\"",
                "wordBank": [
                    "Stay",
                    "Walk",
                    "Wait",
                    "Ride",
                    "Speak",
                    "Teach",
                    "Hurry",
                    "Sing"
                ],
                "answerWord": "Stay",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    3,
                    5,
                    6,
                    7
                ],
                "verseRef": "Luke 24:29",
                "echoLine": "Christ gladly enters wherever an open door and warm welcome await.",
                "clueHint": "Four-letter invitation to remain overnight as a welcomed guest."
            },
            {
                "id": "emmaus-4-3",
                "gateType": "letter_cipher",
                "progressFrac": 0.8,
                "gateStyle": "hinged_door",
                "prompt": "Spell the unrecognized fellow traveler.",
                "cluePrompt": "Spell the eight-letter word for the unrecognized guest whom the friends warmly welcomed.",
                "answerWord": "STRANGER",
                "decoyLetters": [
                    "I",
                    "L",
                    "O",
                    "M"
                ],
                "verseRef": "Luke 24:28–29",
                "echoLine": "Welcoming a stranger opens our hearts to recognize grace.",
                "clueHint": "Starts with STRANG — someone whose face you do not yet know."
            }
        ],
        "skyStart": {
            "top": "#0F172A",
            "mid": "#581C87",
            "bottom": "#EA580C",
            "fogColor": "#2D2040"
        },
        "skyEnd": {
            "top": "#1E1B4B",
            "mid": "#9A3412",
            "bottom": "#F59E0B",
            "fogColor": "#3E2538"
        }
    },
    {
        "levelNum": 5,
        "title": "Emmaus Hearth & Table",
        "locationName": "Emmaus Hearth & Table",
        "zoneBadge": "Hearth & Table",
        "dioramaType": "emmaus_hearth_table",
        "scriptureRef": "Luke 24:30–35",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Enter the timber-framed dining room, complete 4 hospitality table stations as golden light blooms, and crack the Finale Recognition Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 270,
        "parSeconds": 205,
        "goldTargetScore": 1580,
        "trailLengthUnits": 152,
        "hazardsCount": 4,
        "hazardTypes": [
            "wind_gust",
            "shadow_wave",
            "wind_gust",
            "shadow_wave"
        ],
        "hazards": [
            {
                "id": "emmaus5-h1",
                "type": "wind_gust",
                "x": 1.4,
                "z": -22,
                "amp": 4.3,
                "speed": 1.5,
                "radius": 1.75
            },
            {
                "id": "emmaus5-h2",
                "type": "shadow_wave",
                "x": -1.6,
                "z": -48,
                "amp": 4.4,
                "speed": 1.58,
                "radius": 1.85
            },
            {
                "id": "emmaus5-h3",
                "type": "wind_gust",
                "x": 1.2,
                "z": -72,
                "amp": 4.2,
                "speed": 1.64,
                "radius": 1.75
            },
            {
                "id": "emmaus5-h4",
                "type": "shadow_wave",
                "x": -0.9,
                "z": -88,
                "amp": 4,
                "speed": 1.68,
                "radius": 1.85
            }
        ],
        "collectiblesCount": 4,
        "careStations": [
            {
                "id": "hearth_kindle",
                "label": "1. Kindle Warm Hearth Sconces",
                "x": -4.2,
                "z": -102
            },
            {
                "id": "table_bread",
                "label": "2. Set Warm Loaf on Oak Table",
                "x": 4.2,
                "z": -112
            },
            {
                "id": "table_cup",
                "label": "3. Pour Welcome Cup & Give Thanks",
                "x": -4,
                "z": -122
            },
            {
                "id": "table_break",
                "label": "4. Break Bread in Recognition",
                "x": 0,
                "z": -130
            }
        ],
        "objectives": [
            {
                "id": "st1",
                "label": "Kindle hearth fire & wall sconces inside",
                "targetType": "station",
                "stationIndex": 0
            },
            {
                "id": "st2",
                "label": "Set warm bread & cup on the oak table",
                "targetType": "station",
                "stationIndex": 2
            },
            {
                "id": "st3",
                "label": "Break bread together in golden recognition",
                "targetType": "station",
                "stationIndex": 3
            },
            {
                "id": "finale",
                "label": "Solve Final Recognition Cipher & carry joy",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "emmaus5-r1",
                "label": "Hearth Ember Sconce",
                "x": -6.4,
                "z": -24
            },
            {
                "id": "emmaus5-r2",
                "label": "Carved Oak Blessing Cup",
                "x": 6.5,
                "z": -52
            },
            {
                "id": "emmaus5-r3",
                "label": "Emmaus Table Cloth Pin",
                "x": -6.2,
                "z": -76
            }
        ],
        "storyScroll": {
            "ref": "Luke 24:30–35",
            "title": "Recognized in the Breaking of the Bread",
            "excerpt": "When Jesus sat at the table with them, he took bread, gave thanks, broke it, and began to hand it to them. At that very instant their eyes were opened and they recognized him, and he disappeared from their sight. They asked each other, \"Were not our hearts burning within us while he talked with us on the road?\" That very hour they hurried back to Jerusalem and told how they knew Jesus in the breaking of the bread."
        },
        "clueStones": [
            {
                "id": "emmaus5-cs1",
                "x": -8,
                "z": -50,
                "label": "Hearthstone Carving",
                "hint": "Their eyes opened at the exact moment Jesus took the loaf, gave thanks, and broke it."
            },
            {
                "id": "emmaus5-cs2",
                "x": 8.2,
                "z": -110,
                "label": "Oak Table Medallion",
                "hint": "Eight letters starting with BR and ending in ING — known in the ____ of the bread."
            }
        ],
        "hasCompanionTraveler": true,
        "hasHearthBloom": true,
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": true,
        "hasDawnFlare": true,
        "spriteHint": "Peek near the warm stone hearth alcove along the eastern dining room wall.",
        "hiddenSpritePos": {
            "x": 11.2,
            "y": 1.15,
            "z": -118,
            "hint": "Peek near the warm stone hearth alcove along the eastern dining room wall."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Emmaus Courtyard Walk",
                "progressFrac": 0.3,
                "x": 0,
                "z": -38,
                "cue": "Escort your companion toward the warm doorway."
            },
            {
                "index": 2,
                "label": "Upper Dining Room",
                "progressFrac": 0.68,
                "x": 0,
                "z": -100,
                "cue": "Complete all four hospitality table stations!"
            },
            {
                "index": 3,
                "label": "Golden Recognition Arch",
                "progressFrac": 0.97,
                "x": 0,
                "z": -144,
                "cue": "Their eyes opened in the breaking of bread!"
            }
        ],
        "echoGates": [
            {
                "id": "emmaus-5-1",
                "gateType": "letter_cipher",
                "progressFrac": 0.9,
                "gateStyle": "hinged_door",
                "prompt": "Spell how they recognized Jesus.",
                "cluePrompt": "Spell the eight-letter action with bread in which the disciples recognized the risen Jesus.",
                "answerWord": "BREAKING",
                "decoyLetters": [
                    "L",
                    "M",
                    "O",
                    "S",
                    "T"
                ],
                "verseRef": "Luke 24:30–31, 35",
                "echoLine": "They knew him in breaking bread and hurried back with joyful news.",
                "clueHint": "Luke 24:35 — \"how Jesus was recognized by them in the ____ of the bread.\""
            }
        ],
        "skyStart": {
            "top": "#1E1B4B",
            "mid": "#9A3412",
            "bottom": "#FB923C",
            "fogColor": "#3B2336"
        },
        "skyEnd": {
            "top": "#0284C7",
            "mid": "#F59E0B",
            "bottom": "#FEF9C3",
            "fogColor": "#8B5E3C"
        }
    }
]);

const FALLBACK_SOWER_LEVELS = Object.freeze([
    {
        "levelNum": 1,
        "title": "The Lakeside Field Shed",
        "locationName": "The Lakeside Field Shed",
        "zoneBadge": "Field Shed",
        "dioramaType": "sower_field_shed",
        "scriptureRef": "Matt 13:1–3",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Gather seed satchel, trowel, and watering jug from the timber shed, discover hidden Clue Stones, and unlock the Starter Plot 8-Word Lock.",
        "lanternCharges": 3,
        "timeLimitSeconds": 240,
        "parSeconds": 165,
        "goldTargetScore": 860,
        "trailLengthUnits": 112,
        "hazardsCount": 2,
        "hazardTypes": [
            "wind_gust",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "sower1-h1",
                "type": "wind_gust",
                "x": -1.4,
                "z": -26,
                "amp": 3.8,
                "speed": 1.25,
                "radius": 1.65
            },
            {
                "id": "sower1-h2",
                "type": "wind_gust",
                "x": 1.6,
                "z": -56,
                "amp": 4,
                "speed": 1.35,
                "radius": 1.65
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "seed_satchel",
                "label": "Woven Seed Satchel",
                "x": -4.6,
                "z": -16
            },
            {
                "key": "garden_trowel",
                "label": "Iron Soil Trowel",
                "x": 5,
                "z": -38
            },
            {
                "key": "watering_jug",
                "label": "Clay Watering Jug",
                "x": -3.6,
                "z": -56
            }
        ],
        "objectives": [
            {
                "id": "satchel",
                "label": "Collect seed satchel from timber shed shelf",
                "targetType": "supply",
                "supplyIndex": 0
            },
            {
                "id": "trowel",
                "label": "Gather garden trowel and watering jug",
                "targetType": "supply",
                "supplyIndex": 2
            },
            {
                "id": "gate1",
                "label": "Unlock Starter Plot 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "field",
                "label": "Step out onto the sunlit farm lanes",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sower1-r1",
                "label": "Cedar Seed Scoop",
                "x": 6.2,
                "z": -24
            },
            {
                "id": "sower1-r2",
                "label": "Lakeside Reed Twine",
                "x": -6.2,
                "z": -58
            }
        ],
        "storyScroll": {
            "ref": "Matthew 13:1–3",
            "title": "Teaching Parables Beside the Lake",
            "excerpt": "That same day Jesus went out of the house and sat beside the lake to rest and teach. Such large crowds gathered around him that he got into a boat and sat in it, while all the people stood along the shore listening closely. Then he told them many things in parables, beginning with a picture every villager knew well: a farmer went out to sow his seed."
        },
        "clueStones": [
            {
                "id": "sower1-cs1",
                "x": -7.8,
                "z": -28,
                "label": "Shed Doorpost Stone",
                "hint": "To help the whole shoreline crowd hear clearly over the water, Jesus sat offshore."
            },
            {
                "id": "sower1-cs2",
                "x": 8,
                "z": -60,
                "label": "Shoreline Fence Marker",
                "hint": "A four-letter floating vessel from Matthew 13:2 that served as Jesus’ teaching seat."
            }
        ],
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "spriteHint": "Peek behind the watering barrels along the eastern starter plot fence.",
        "hiddenSpritePos": {
            "x": 12.6,
            "y": 1.15,
            "z": -40,
            "hint": "Peek behind the watering barrels along the eastern starter plot fence."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Timber Tool Shed",
                "progressFrac": 0.28,
                "x": 0,
                "z": -22,
                "cue": "Gather satchel, trowel, and jug from shelves."
            },
            {
                "index": 2,
                "label": "Fenced Starter Plot",
                "progressFrac": 0.56,
                "x": 0,
                "z": -48,
                "cue": "Prepare to sow generously across the field."
            },
            {
                "index": 3,
                "label": "Lakeside Field Gate",
                "progressFrac": 0.96,
                "x": 0,
                "z": -90,
                "cue": "Carry your seed satchel into the open lanes."
            }
        ],
        "echoGates": [
            {
                "id": "sower-1-1",
                "gateType": "word_bank",
                "progressFrac": 0.72,
                "gateStyle": "timber_gate",
                "prompt": "Complete Matthew 13:2 from the word bank.",
                "blankSentence": "Because the crowd was so large, Jesus got into a _____ and sat down to teach.",
                "wordBank": [
                    "boat",
                    "cart",
                    "tower",
                    "tent",
                    "wagon",
                    "courtyard",
                    "hall",
                    "barn"
                ],
                "answerWord": "boat",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    2,
                    3,
                    5,
                    7
                ],
                "verseRef": "Matt 13:1–3",
                "echoLine": "Jesus taught from a boat so every shoreline listener could hear.",
                "clueHint": "Floating wooden craft used by fishermen on the lake."
            }
        ],
        "skyStart": {
            "top": "#0284C7",
            "mid": "#38BDF8",
            "bottom": "#FEF3C7",
            "fogColor": "#4E7A8C"
        },
        "skyEnd": {
            "top": "#0369A1",
            "mid": "#65A30D",
            "bottom": "#FEF9C3",
            "fogColor": "#567C52"
        }
    },
    {
        "levelNum": 2,
        "title": "Hard-Packed Footpath",
        "locationName": "Hard-Packed Footpath",
        "zoneBadge": "Footpath Edges",
        "dioramaType": "sower_footpath_edges",
        "scriptureRef": "Matt 13:4, 19",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Cross compact farm lanes, skip decoy chaff, protect seed markers past brisk gusts, and solve a 4-Choice Lock and Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 245,
        "parSeconds": 175,
        "goldTargetScore": 1080,
        "trailLengthUnits": 126,
        "hazardsCount": 3,
        "hazardTypes": [
            "wind_gust",
            "wind_gust",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "sower2-h1",
                "type": "wind_gust",
                "x": 1.5,
                "z": -28,
                "amp": 4.3,
                "speed": 1.38,
                "radius": 1.7
            },
            {
                "id": "sower2-h2",
                "type": "wind_gust",
                "x": -1.8,
                "z": -62,
                "amp": 4.5,
                "speed": 1.48,
                "radius": 1.75
            },
            {
                "id": "sower2-h3",
                "type": "wind_gust",
                "x": 1.2,
                "z": -90,
                "amp": 4.4,
                "speed": 1.56,
                "radius": 1.75
            }
        ],
        "collectiblesCount": 4,
        "supplies": [
            {
                "key": "seed_marker_1",
                "label": "East Lane Seed Marker",
                "x": -4.2,
                "z": -20
            },
            {
                "key": "seed_marker_2",
                "label": "Cross-Path Seed Marker",
                "x": 4.4,
                "z": -48
            },
            {
                "key": "seed_marker_3",
                "label": "Furrow Edge Seed Marker",
                "x": -4,
                "z": -72
            },
            {
                "key": "seed_marker_4",
                "label": "Field Corner Seed Marker",
                "x": 4.2,
                "z": -96
            }
        ],
        "objectives": [
            {
                "id": "gate1",
                "label": "Solve Farm Lane 4-Choice Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "markers",
                "label": "Protect seed markers & skip decoy chaff",
                "targetType": "supply"
            },
            {
                "id": "gate2",
                "label": "Crack Bare Plot Letter Cipher",
                "targetType": "gate",
                "gateIndex": 1
            },
            {
                "id": "ridge",
                "label": "Reach the stepped limestone quarry terrace",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sower2-r1",
                "label": "Clay Seed Bell",
                "x": 6.4,
                "z": -28
            },
            {
                "id": "sower2-r2",
                "label": "Farm Boundary Stone",
                "x": -6.5,
                "z": -62
            },
            {
                "id": "sower2-r3",
                "label": "Linen Seed Ribbon",
                "x": 6,
                "z": -90
            }
        ],
        "storyScroll": {
            "ref": "Matthew 13:4, 19",
            "title": "Seed Scattered Along the Hard Pathway",
            "excerpt": "As the farmer scattered his seed widely across the field, some fell along the hard-packed pathway where feet walked every day. Because the ground could not receive it, birds swooped down quickly and devoured it. Jesus later explained that this pictures hearing the message of the kingdom without pausing to understand it, letting distractions snatch away what was sown in the heart."
        },
        "clueStones": [
            {
                "id": "sower2-cs1",
                "x": -8.2,
                "z": -30,
                "label": "Furrow Edge Stone",
                "hint": "In Matthew 13:4, passing birds quickly devoured the exposed seeds lying on the hard ground."
            },
            {
                "id": "sower2-cs2",
                "x": 8.2,
                "z": -66,
                "label": "Footpath Milepost",
                "hint": "Seven letters combining PATH + WAY — the packed walking trail beside the field."
            }
        ],
        "hasDetourCoins": true,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "spriteHint": "Check the mossy boundary cairn west of the second footpath crossing.",
        "hiddenSpritePos": {
            "x": -13,
            "y": 1.15,
            "z": -64,
            "hint": "Check the mossy boundary cairn west of the second footpath crossing."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Hard-Packed Lane",
                "progressFrac": 0.3,
                "x": 0,
                "z": -32,
                "cue": "Step cleanly past sweeping bird-shadow gusts."
            },
            {
                "index": 2,
                "label": "Bare Plot Crossing",
                "progressFrac": 0.64,
                "x": 0,
                "z": -74,
                "cue": "Skip decoy chaff and protect every seed marker."
            },
            {
                "index": 3,
                "label": "Quarry Trailhead",
                "progressFrac": 0.96,
                "x": 0,
                "z": -112,
                "cue": "Climb toward the Rocky Quarry Terrace."
            }
        ],
        "echoGates": [
            {
                "id": "sower-2-1",
                "gateType": "hard_choice",
                "progressFrac": 0.38,
                "gateStyle": "timber_gate",
                "prompt": "What happened to seed on the hard path?",
                "choices": [
                    "Birds swooped down and devoured it",
                    "Rain washed it into a deep pond",
                    "Travelers gathered it into baskets",
                    "Spring frost froze it overnight"
                ],
                "correctIndex": 0,
                "verseRef": "Matt 13:4",
                "echoLine": "A rushed path leaves little room for God’s word to root.",
                "clueHint": "Winged visitors came down quickly before the seeds could sink in."
            },
            {
                "id": "sower-2-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.78,
                "gateStyle": "stone_arch",
                "prompt": "Spell the packed ground by the field.",
                "cluePrompt": "Spell the seven-letter word for the hard-packed walking trail where the first seeds fell.",
                "answerWord": "PATHWAY",
                "decoyLetters": [
                    "E",
                    "I",
                    "L",
                    "R",
                    "S"
                ],
                "verseRef": "Matt 13:4, 19",
                "echoLine": "Pausing to understand Scripture helps the seed take lasting root.",
                "clueHint": "Compound word combining PATH + WAY."
            }
        ],
        "skyStart": {
            "top": "#0369A1",
            "mid": "#D97706",
            "bottom": "#FEF3C7",
            "fogColor": "#6D5D42"
        },
        "skyEnd": {
            "top": "#0284C7",
            "mid": "#EAB308",
            "bottom": "#FEF9C3",
            "fogColor": "#686A45"
        }
    },
    {
        "levelNum": 3,
        "title": "Rocky Quarry Terrace",
        "locationName": "Rocky Quarry Terrace",
        "zoneBadge": "Rocky Terrace",
        "dioramaType": "sower_rocky_terrace",
        "scriptureRef": "Matt 13:5–6, 20–21",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Climb stepped limestone plots, pull 2 shade-canopy & water-sluice levers so sprouts rise, and crack an 8-Word Lock and Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 255,
        "parSeconds": 185,
        "goldTargetScore": 1220,
        "trailLengthUnits": 138,
        "hazardsCount": 3,
        "hazardTypes": [
            "wind_gust",
            "shadow_wave",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "sower3-h1",
                "type": "wind_gust",
                "x": 0.8,
                "z": -42,
                "amp": 4.2,
                "speed": 1.38,
                "radius": 1.75
            },
            {
                "id": "sower3-h2",
                "type": "shadow_wave",
                "x": -1.2,
                "z": -72,
                "amp": 4.4,
                "speed": 1.5,
                "radius": 1.8
            },
            {
                "id": "sower3-h3",
                "type": "wind_gust",
                "x": 1,
                "z": -104,
                "amp": 4.2,
                "speed": 1.56,
                "radius": 1.75
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "deep_loam_1",
                "label": "Deep Loam Basket",
                "x": -4,
                "z": -18
            },
            {
                "key": "cool_spring_jar",
                "label": "Terrace Spring Jar",
                "x": 4.2,
                "z": -56
            },
            {
                "key": "root_mulch_pack",
                "label": "Cool Root Mulch",
                "x": -4,
                "z": -98
            }
        ],
        "bridgeLevers": [
            {
                "id": "shade-canopy-lever",
                "label": "Shade-Canopy Lever",
                "leverX": -5.2,
                "leverZ": -24.5,
                "bridgeX": 0,
                "bridgeZ": -30.5
            },
            {
                "id": "water-sluice-lever",
                "label": "Water-Sluice Lever",
                "leverX": 5.2,
                "leverZ": -78.5,
                "bridgeX": 0,
                "bridgeZ": -84.5
            }
        ],
        "objectives": [
            {
                "id": "lever1",
                "label": "Pull Shade-Canopy Lever to cool shallow beds",
                "targetType": "lever",
                "leverIndex": 0
            },
            {
                "id": "gate1",
                "label": "Unlock Limestone Terrace 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "lever2",
                "label": "Pull Water-Sluice Lever to nourish deep roots",
                "targetType": "lever",
                "leverIndex": 1
            },
            {
                "id": "terrace",
                "label": "Solve Quarry Crest Cipher toward the orchard",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sower3-r1",
                "label": "Limestone Cistern Cup",
                "x": 6.6,
                "z": -42
            },
            {
                "id": "sower3-r2",
                "label": "Sun-Shade Cloth Pin",
                "x": -6.6,
                "z": -72
            },
            {
                "id": "sower3-r3",
                "label": "Deep Root Token",
                "x": 6.4,
                "z": -104
            }
        ],
        "storyScroll": {
            "ref": "Matthew 13:5–6, 20–21",
            "title": "Shallow Sprouts on Rocky Places",
            "excerpt": "Other seed fell on rocky places where there was not much soil beneath the surface. The shoots sprang up quickly because the earth was shallow, yet when the hot sun came up, the young plants were scorched and withered because they had no root. In the same way, joyful excitement needs quiet daily habits so faith grows deep enough to endure hard days."
        },
        "clueStones": [
            {
                "id": "sower3-cs1",
                "x": -8.2,
                "z": -44,
                "label": "Cistern Terrace Stone",
                "hint": "Matthew 13:6 explains the scorched plants withered because they had no deep root."
            },
            {
                "id": "sower3-cs2",
                "x": 8.2,
                "z": -96,
                "label": "Quarry Ledge Tablet",
                "hint": "Five letters ending in Y — describing shallow stone-filled ground in Matthew 13:5."
            }
        ],
        "hasGrowthStages": true,
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "spriteHint": "Look beside the cool limestone cistern alcove on the eastern terrace.",
        "hiddenSpritePos": {
            "x": 13,
            "y": 1.15,
            "z": -66,
            "hint": "Look beside the cool limestone cistern alcove on the eastern terrace."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Lower Limestone Bed",
                "progressFrac": 0.28,
                "x": 0,
                "z": -36,
                "cue": "Pull the shade canopy to calm midday glare."
            },
            {
                "index": 2,
                "label": "Water Sluice Terrace",
                "progressFrac": 0.64,
                "x": 0,
                "z": -76,
                "cue": "Open the water sluice so young roots deepen!"
            },
            {
                "index": 3,
                "label": "Quarry Garden Crest",
                "progressFrac": 0.96,
                "x": 0,
                "z": -124,
                "cue": "Strong roots hold steady through every season."
            }
        ],
        "echoGates": [
            {
                "id": "sower-3-1",
                "gateType": "word_bank",
                "progressFrac": 0.44,
                "gateStyle": "stone_arch",
                "prompt": "Complete Matthew 13:6 from the word bank.",
                "blankSentence": "The plants were scorched by the sun and withered because they had no _____.",
                "wordBank": [
                    "root",
                    "shade",
                    "fence",
                    "dew",
                    "leaves",
                    "wind",
                    "rain",
                    "shelter"
                ],
                "answerWord": "root",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    2,
                    5,
                    6,
                    7
                ],
                "verseRef": "Matt 13:5–6",
                "echoLine": "Daily habits of prayer and community help our roots grow deep.",
                "clueHint": "The underground anchor that draws water up into a plant."
            },
            {
                "id": "sower-3-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.8,
                "gateStyle": "timber_gate",
                "prompt": "Spell the shallow stony ground.",
                "cluePrompt": "Spell the five-letter adjective describing the shallow stone-filled places in Matthew 13:5.",
                "answerWord": "ROCKY",
                "decoyLetters": [
                    "A",
                    "E",
                    "L",
                    "N",
                    "T"
                ],
                "verseRef": "Matt 13:5, 20–21",
                "echoLine": "Deeply rooted hearts stay peaceful even under midday heat.",
                "clueHint": "ROCK + Y — shallow ground filled with limestone."
            }
        ],
        "skyStart": {
            "top": "#0369A1",
            "mid": "#EA580C",
            "bottom": "#FDE68A",
            "fogColor": "#785B3C"
        },
        "skyEnd": {
            "top": "#0284C7",
            "mid": "#16A34A",
            "bottom": "#FEF3C7",
            "fogColor": "#4F7552"
        }
    },
    {
        "levelNum": 4,
        "title": "Thorn Patch & Overgrown Garden",
        "locationName": "Thorn Patch & Overgrown Garden",
        "zoneBadge": "Thorn Patch",
        "dioramaType": "sower_thorn_patch",
        "scriptureRef": "Matt 13:7, 22",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Explore 3 tangled hedge wings, skip decoy worry-coins, and solve a 4-Choice Lock, 8-Word Lock, and Letter Cipher to prune paths open.",
        "lanternCharges": 3,
        "timeLimitSeconds": 260,
        "parSeconds": 195,
        "goldTargetScore": 1420,
        "trailLengthUnits": 144,
        "hazardsCount": 4,
        "hazardTypes": [
            "watch_beam",
            "wind_gust",
            "watch_beam",
            "shadow_wave"
        ],
        "hazards": [
            {
                "id": "sower4-h1",
                "type": "watch_beam",
                "x": 0,
                "z": -26,
                "amp": 3.4,
                "speed": 1.4,
                "radius": 2
            },
            {
                "id": "sower4-h2",
                "type": "wind_gust",
                "x": -1.8,
                "z": -56,
                "amp": 4.4,
                "speed": 1.54,
                "radius": 1.75
            },
            {
                "id": "sower4-h3",
                "type": "watch_beam",
                "x": 0,
                "z": -86,
                "amp": 3.5,
                "speed": 1.6,
                "radius": 2
            },
            {
                "id": "sower4-h4",
                "type": "shadow_wave",
                "x": 1.4,
                "z": -112,
                "amp": 4.3,
                "speed": 1.65,
                "radius": 1.85
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "pruning_shears",
                "label": "Orchard Pruning Shears",
                "x": 5.2,
                "z": -38
            },
            {
                "key": "clear_trellis",
                "label": "Sunlit Trellis Stake",
                "x": -5.2,
                "z": -76
            },
            {
                "key": "open_soil_bell",
                "label": "Peaceful Heart Bell",
                "x": 4.6,
                "z": -116
            }
        ],
        "objectives": [
            {
                "id": "wing1",
                "label": "Solve East Hedge 4-Choice Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "wing2",
                "label": "Skip worry-coins & unlock West 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 1
            },
            {
                "id": "wing3",
                "label": "Crack North Orchard Letter Cipher",
                "targetType": "gate",
                "gateIndex": 2
            },
            {
                "id": "harvest",
                "label": "Step into the sunlit Good Soil wheat field",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sower4-r1",
                "label": "Brass Orchard Shears",
                "x": -7.2,
                "z": -28
            },
            {
                "id": "sower4-r2",
                "label": "Sunlit Vine Seal",
                "x": 7.2,
                "z": -84
            },
            {
                "id": "sower4-r3",
                "label": "Calm Garden Emblem",
                "x": -6.8,
                "z": -112
            }
        ],
        "storyScroll": {
            "ref": "Matthew 13:7, 22",
            "title": "Clearing Space Among the Thorns",
            "excerpt": "Other seed fell among tangled thorns, which grew up fast and choked the young plants before they could mature. Explaining this picture to his friends, Jesus said the seed among thorns is like someone who hears the word, yet the worries of this life and the deceitfulness of wealth crowd in and make it unfruitful. Pruning away anxious clutter keeps room for peace and steady growth."
        },
        "clueStones": [
            {
                "id": "sower4-cs1",
                "x": -8.6,
                "z": -54,
                "label": "Orchard Trellis Stone",
                "hint": "Matthew 13:7 uses a six-letter verb showing how thick brambles choked the sprouts."
            },
            {
                "id": "sower4-cs2",
                "x": 8.4,
                "z": -102,
                "label": "Pruned Gate Plaque",
                "hint": "Six letters starting with TH — prickly weeds symbolizing worries and chasing wealth."
            }
        ],
        "hasDetourCoins": true,
        "hasClosedInns": false,
        "hasWatchBeams": true,
        "slowerEscort": false,
        "spriteHint": "Peek behind the pruned stone bench alcove along the western hedge wing.",
        "hiddenSpritePos": {
            "x": -13.2,
            "y": 1.15,
            "z": -76,
            "hint": "Peek behind the pruned stone bench alcove along the western hedge wing."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "East Hedge Wing",
                "progressFrac": 0.28,
                "x": 0,
                "z": -36,
                "cue": "Leave shiny worry-coins behind and stay focused."
            },
            {
                "index": 2,
                "label": "West Bramble Wing",
                "progressFrac": 0.6,
                "x": 0,
                "z": -78,
                "cue": "Prune away clutter so young plants can breathe."
            },
            {
                "index": 3,
                "label": "Sunlit Orchard Gate",
                "progressFrac": 0.96,
                "x": 0,
                "z": -130,
                "cue": "Golden wheat fields shine beyond the wall!"
            }
        ],
        "echoGates": [
            {
                "id": "sower-4-1",
                "gateType": "hard_choice",
                "progressFrac": 0.26,
                "gateStyle": "timber_gate",
                "prompt": "In Matthew 13:22, what do the thorns picture?",
                "choices": [
                    "The worries of this life and the deceitfulness of wealth",
                    "Long journeys across unfamiliar hills",
                    "Rainy weather during autumn planting",
                    "Forgetting to carry garden tools"
                ],
                "correctIndex": 0,
                "verseRef": "Matt 13:22",
                "echoLine": "Crowded worries and chasing wealth can quietly choke out joy.",
                "clueHint": "Jesus named two everyday distractions: anxious worries and chasing riches."
            },
            {
                "id": "sower-4-2",
                "gateType": "word_bank",
                "progressFrac": 0.54,
                "gateStyle": "drawbridge",
                "prompt": "Complete Matthew 13:7 from the word bank.",
                "blankSentence": "Other seed fell among thorns, which grew up and _____ the plants.",
                "wordBank": [
                    "choked",
                    "shaded",
                    "guarded",
                    "lifted",
                    "watered",
                    "warmed",
                    "helped",
                    "guided"
                ],
                "answerWord": "choked",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    2,
                    3,
                    5,
                    7
                ],
                "verseRef": "Matt 13:7",
                "echoLine": "Choosing peace and gratitude keeps room for healthy growth.",
                "clueHint": "Six letters meaning crowded out air and sunlight."
            },
            {
                "id": "sower-4-3",
                "gateType": "letter_cipher",
                "progressFrac": 0.8,
                "gateStyle": "hinged_door",
                "prompt": "Spell what crowded out the plants.",
                "cluePrompt": "Spell the six-letter plural word for the prickly weeds that crowded out the growing grain.",
                "answerWord": "THORNS",
                "decoyLetters": [
                    "A",
                    "E",
                    "I",
                    "L",
                    "M"
                ],
                "verseRef": "Matt 13:7, 22",
                "echoLine": "An open, attentive heart welcomes grace to grow abundantly.",
                "clueHint": "Starts with TH and ends with NS."
            }
        ],
        "skyStart": {
            "top": "#1E293B",
            "mid": "#3F6212",
            "bottom": "#CA8A04",
            "fogColor": "#3B4A2D"
        },
        "skyEnd": {
            "top": "#0284C7",
            "mid": "#65A30D",
            "bottom": "#FDE68A",
            "fogColor": "#56703B"
        }
    },
    {
        "levelNum": 5,
        "title": "Good Soil Harvest Barn",
        "locationName": "Good Soil Harvest Barn",
        "zoneBadge": "Harvest Barn",
        "dioramaType": "sower_harvest_barn",
        "scriptureRef": "Matt 13:8, 23",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Walk through golden wheat into the Harvest Barn, tend 4 sequential growth stations, and solve the Finale Harvest Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 270,
        "parSeconds": 205,
        "goldTargetScore": 1580,
        "trailLengthUnits": 152,
        "hazardsCount": 4,
        "hazardTypes": [
            "wind_gust",
            "shadow_wave",
            "wind_gust",
            "shadow_wave"
        ],
        "hazards": [
            {
                "id": "sower5-h1",
                "type": "wind_gust",
                "x": 1.5,
                "z": -22,
                "amp": 4.4,
                "speed": 1.5,
                "radius": 1.75
            },
            {
                "id": "sower5-h2",
                "type": "shadow_wave",
                "x": -1.6,
                "z": -48,
                "amp": 4.5,
                "speed": 1.58,
                "radius": 1.85
            },
            {
                "id": "sower5-h3",
                "type": "wind_gust",
                "x": 1.2,
                "z": -72,
                "amp": 4.3,
                "speed": 1.64,
                "radius": 1.75
            },
            {
                "id": "sower5-h4",
                "type": "shadow_wave",
                "x": -0.9,
                "z": -88,
                "amp": 4.1,
                "speed": 1.68,
                "radius": 1.85
            }
        ],
        "collectiblesCount": 4,
        "careStations": [
            {
                "id": "stage_soil",
                "label": "1. Prepare Rich Open Soil",
                "x": -4.2,
                "z": -102
            },
            {
                "id": "stage_seed",
                "label": "2. Sow Generous Seed Furrow",
                "x": 4.2,
                "z": -112
            },
            {
                "id": "stage_water",
                "label": "3. Water Sprouting Rows",
                "x": -4,
                "z": -122
            },
            {
                "id": "stage_harvest",
                "label": "4. Bind Golden Harvest Bundle",
                "x": 0,
                "z": -130
            }
        ],
        "objectives": [
            {
                "id": "st1",
                "label": "Prepare rich open soil & sow seed in the barn",
                "targetType": "station",
                "stationIndex": 1
            },
            {
                "id": "st2",
                "label": "Water sprouting green stalks inside the floor",
                "targetType": "station",
                "stationIndex": 2
            },
            {
                "id": "st3",
                "label": "Bind the golden hundredfold harvest bundle",
                "targetType": "station",
                "stationIndex": 3
            },
            {
                "id": "finale",
                "label": "Solve Harvest Barn Cipher & celebrate",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "sower5-r1",
                "label": "Golden Wheat Sheaf",
                "x": -6.4,
                "z": -24
            },
            {
                "id": "sower5-r2",
                "label": "Barn Rafter Lantern",
                "x": 6.5,
                "z": -52
            },
            {
                "id": "sower5-r3",
                "label": "Hundredfold Harvest Seal",
                "x": -6.2,
                "z": -76
            }
        ],
        "storyScroll": {
            "ref": "Matthew 13:8, 23",
            "title": "Good Soil & a Hundredfold Harvest",
            "excerpt": "Still other seed fell on rich, good soil, where it grew tall and produced a joyful harvest—thirty, sixty, or even a hundred times what was sown. Jesus explained that the good soil represents the person who hears the word, understands it, and lets it guide their daily life. With steady patience and open hands, one small seed multiplies into abundant blessing for the whole community."
        },
        "clueStones": [
            {
                "id": "sower5-cs1",
                "x": -8,
                "z": -50,
                "label": "Wheat Field Milestone",
                "hint": "Matthew 13:8 lists three harvest multiples: thirty, sixty, and the largest — one hundred."
            },
            {
                "id": "sower5-cs2",
                "x": 8.2,
                "z": -110,
                "label": "Barn Beam Inscription",
                "hint": "Seven letters starting with HUN — ten times ten."
            }
        ],
        "hasGrowthStages": true,
        "hasDetourCoins": false,
        "hasClosedInns": false,
        "hasWatchBeams": false,
        "slowerEscort": false,
        "hasDawnFlare": true,
        "spriteHint": "Check the warm grain-bin alcove along the eastern Harvest Barn wall.",
        "hiddenSpritePos": {
            "x": 11.4,
            "y": 1.15,
            "z": -118,
            "hint": "Check the warm grain-bin alcove along the eastern Harvest Barn wall."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Terraced Wheat Field",
                "progressFrac": 0.3,
                "x": 0,
                "z": -38,
                "cue": "Walk through golden terraced wheat toward the barn."
            },
            {
                "index": 2,
                "label": "Harvest Barn Floor",
                "progressFrac": 0.68,
                "x": 0,
                "z": -100,
                "cue": "Tend all four growth stations inside the barn!"
            },
            {
                "index": 3,
                "label": "Hundredfold Archway",
                "progressFrac": 0.97,
                "x": 0,
                "z": -144,
                "cue": "Good soil yields thirty, sixty, and a hundredfold!"
            }
        ],
        "echoGates": [
            {
                "id": "sower-5-1",
                "gateType": "letter_cipher",
                "progressFrac": 0.9,
                "gateStyle": "hinged_door",
                "prompt": "Spell the greatest harvest multiple.",
                "cluePrompt": "Spell the highest harvest number promised for good soil in Matthew 13:8 (thirty, sixty, or a ____).",
                "answerWord": "HUNDRED",
                "decoyLetters": [
                    "A",
                    "I",
                    "L",
                    "O",
                    "S"
                ],
                "verseRef": "Matt 13:8, 23",
                "echoLine": "Open, generous hearts bear a joyful harvest that feeds many.",
                "clueHint": "Seven letters starting with HUN and ending in RED."
            }
        ],
        "skyStart": {
            "top": "#0284C7",
            "mid": "#CA8A04",
            "bottom": "#FEF3C7",
            "fogColor": "#6D6538"
        },
        "skyEnd": {
            "top": "#0369A1",
            "mid": "#F59E0B",
            "bottom": "#FEF9C3",
            "fogColor": "#8B7238"
        }
    }
]);

// Embedded offline-ready all-season Wave 1 & 2A fallback catalog (mirrors lib/koinonia-story-catalog.js)
const FALLBACK_DANIEL_LEVELS = Object.freeze([
    {
        "levelNum": 1,
        "title": "Royal Scroll Courtroom",
        "locationName": "Royal Scroll Courtroom",
        "zoneBadge": "Scroll Courtroom",
        "dioramaType": "daniel_scroll_courtroom",
        "scriptureRef": "Dan 6:1–5",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Explore the marble-columned administrative hall to gather 3 fair-stewardship seals, find hidden Clue Stones, and unlock the Royal Courtroom Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 240,
        "parSeconds": 165,
        "goldTargetScore": 860,
        "trailLengthUnits": 112,
        "hazardsCount": 2,
        "hazardTypes": [
            "shadow_wave",
            "shadow_wave"
        ],
        "hazards": [
            {
                "id": "daniel1-h1",
                "type": "shadow_wave",
                "x": -1.5,
                "z": -28,
                "amp": 4,
                "speed": 1.25,
                "radius": 1.7
            },
            {
                "id": "daniel1-h2",
                "type": "shadow_wave",
                "x": 1.8,
                "z": -56,
                "amp": 4.2,
                "speed": 1.35,
                "radius": 1.7
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "stewardship_seal_1",
                "label": "Ledger Integrity Seal",
                "x": -5.4,
                "z": -18
            },
            {
                "key": "stewardship_seal_2",
                "label": "Fairness Scroll Seal",
                "x": 5.4,
                "z": -40
            },
            {
                "key": "stewardship_seal_3",
                "label": "Royal Trust Seal",
                "x": -4.6,
                "z": -58
            }
        ],
        "objectives": [
            {
                "id": "seal1",
                "label": "Gather Ledger Integrity Seal at scribe desk",
                "targetType": "supply",
                "supplyIndex": 0
            },
            {
                "id": "seal2",
                "label": "Collect Fairness Scroll Seal beside ledger shelves",
                "targetType": "supply",
                "supplyIndex": 1
            },
            {
                "id": "gate1",
                "label": "Unlock Royal Courtroom Letter Cipher",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "ascend",
                "label": "Step toward the upper prayer stairs",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "daniel1-r1",
                "label": "Golden Wax Stamp",
                "x": 6.4,
                "z": -28
            },
            {
                "id": "daniel1-r2",
                "label": "Scribe Inkwell Charm",
                "x": -6.4,
                "z": -56
            }
        ],
        "storyScroll": {
            "ref": "Daniel 6:1–5",
            "title": "A Trustworthy Servant in Babylon",
            "excerpt": "In the royal courts of Babylon under King Darius, one hundred twenty governors helped oversee the kingdom, with three chief administrators above them. Daniel so distinguished himself by his extraordinary spirit and honest work that the king planned to set him over the entire realm. Jealous rivals searched his records for corruption or negligence, yet they could find no fault because Daniel was completely trustworthy."
        },
        "clueStones": [
            {
                "id": "daniel1-cs1",
                "x": -7.8,
                "z": -30,
                "label": "Marble Ledger Stone",
                "hint": "Daniel served faithfully as a high administrator in the ancient empire centered at Babylon."
            },
            {
                "id": "daniel1-cs2",
                "x": 8,
                "z": -62,
                "label": "Archive Seal Plaque",
                "hint": "Seven letters starting with BAB — the famous Mesopotamian capital where Daniel lived."
            }
        ],
        "hasPrayerPulse": false,
        "hasDetourCoins": false,
        "hasWatchBeams": false,
        "spriteHint": "Peek inside the marble archive alcove along the eastern ledger shelves.",
        "hiddenSpritePos": {
            "x": 12.6,
            "y": 1.15,
            "z": -42,
            "hint": "Peek inside the marble archive alcove along the eastern ledger shelves."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Marble Scribe Hall",
                "progressFrac": 0.28,
                "x": 0,
                "z": -24,
                "cue": "Gather fair-stewardship seals with steady honesty."
            },
            {
                "index": 2,
                "label": "Seal Chest Gallery",
                "progressFrac": 0.56,
                "x": 0,
                "z": -50,
                "cue": "Dodge swirling rumor shadows along the columns."
            },
            {
                "index": 3,
                "label": "Upper Stair Arch",
                "progressFrac": 0.96,
                "x": 0,
                "z": -90,
                "cue": "Head upstairs to keep your daily prayer rhythm."
            }
        ],
        "echoGates": [
            {
                "id": "daniel-1-1",
                "gateType": "letter_cipher",
                "progressFrac": 0.72,
                "gateStyle": "stone_arch",
                "prompt": "Spell the great empire capital.",
                "cluePrompt": "Spell the seven-letter capital city where Daniel served faithfully in the royal court.",
                "answerWord": "BABYLON",
                "decoyLetters": [
                    "E",
                    "I",
                    "M",
                    "R",
                    "S"
                ],
                "verseRef": "Dan 6:1–4",
                "echoLine": "Quiet honesty and faithful work shine clearly even under scrutiny.",
                "clueHint": "Starts with BAB and ends with LON."
            }
        ],
        "skyStart": {
            "top": "#1E3A8A",
            "mid": "#6366F1",
            "bottom": "#FDE68A",
            "fogColor": "#3B3F6B"
        },
        "skyEnd": {
            "top": "#1E1B4B",
            "mid": "#4F46E5",
            "bottom": "#FCD34D",
            "fogColor": "#312E61"
        }
    },
    {
        "levelNum": 2,
        "title": "Upper Window Prayer Chamber",
        "locationName": "Upper Window Prayer Chamber",
        "zoneBadge": "Prayer Chamber",
        "dioramaType": "daniel_window_chamber",
        "scriptureRef": "Dan 6:6–10",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Walk the upstairs chamber, skip decoy edict banners, pull 2 light-shutter levers, and crack an 8-Word Lock and Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 245,
        "parSeconds": 175,
        "goldTargetScore": 1080,
        "trailLengthUnits": 128,
        "hazardsCount": 3,
        "hazardTypes": [
            "shadow_wave",
            "wind_gust",
            "shadow_wave"
        ],
        "hazards": [
            {
                "id": "daniel2-h1",
                "type": "shadow_wave",
                "x": 1.4,
                "z": -26,
                "amp": 4.2,
                "speed": 1.35,
                "radius": 1.7
            },
            {
                "id": "daniel2-h2",
                "type": "wind_gust",
                "x": -1.6,
                "z": -60,
                "amp": 4.4,
                "speed": 1.45,
                "radius": 1.75
            },
            {
                "id": "daniel2-h3",
                "type": "shadow_wave",
                "x": 1.4,
                "z": -92,
                "amp": 4.2,
                "speed": 1.5,
                "radius": 1.75
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "prayer_lamp_oil",
                "label": "Evening Lamp Oil",
                "x": -4.8,
                "z": -18
            },
            {
                "key": "psalm_scroll",
                "label": "Gratitude Psalm Scroll",
                "x": 4.8,
                "z": -50
            },
            {
                "key": "window_lantern",
                "label": "Open-Window Lantern",
                "x": -4.4,
                "z": -84
            }
        ],
        "bridgeLevers": [
            {
                "id": "shutter_lever_1",
                "label": "West Light-Shutter Lever",
                "leverX": -7.4,
                "leverZ": -38,
                "bridgeX": 0,
                "bridgeZ": -42
            },
            {
                "id": "shutter_lever_2",
                "label": "East Light-Shutter Lever",
                "leverX": 7.4,
                "leverZ": -74,
                "bridgeX": 0,
                "bridgeZ": -78
            }
        ],
        "objectives": [
            {
                "id": "lever1",
                "label": "Pull West Light-Shutter Lever",
                "targetType": "lever",
                "leverIndex": 0
            },
            {
                "id": "gate1",
                "label": "Unlock Prayer Rug 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "lever2",
                "label": "Pull East Light-Shutter Lever",
                "targetType": "lever",
                "leverIndex": 1
            },
            {
                "id": "gate2",
                "label": "Crack Skyline Arch Letter Cipher",
                "targetType": "gate",
                "gateIndex": 1
            }
        ],
        "bonusRelics": [
            {
                "id": "daniel2-r1",
                "label": "Woven Prayer Tassel",
                "x": 6.2,
                "z": -26
            },
            {
                "id": "daniel2-r2",
                "label": "Brass Shutter Pin",
                "x": -6.4,
                "z": -60
            },
            {
                "id": "daniel2-r3",
                "label": "Skyline Oil Wick",
                "x": 6,
                "z": -92
            }
        ],
        "storyScroll": {
            "ref": "Daniel 6:6–10",
            "title": "Giving Thanks by the Open Window",
            "excerpt": "When Daniel learned that the jealous officials had convinced King Darius to sign a thirty-day law forbidding prayer to anyone but the king, he went home to his upstairs room. Its open window looked out toward Jerusalem. Three times every day he got down on his knees and prayed, giving thanks to his God, just as he had always done before."
        },
        "clueStones": [
            {
                "id": "daniel2-cs1",
                "x": -8.2,
                "z": -30,
                "label": "Prayer Rug Stone",
                "hint": "Even under pressure, Daniel knelt three times daily giving thanks to God."
            },
            {
                "id": "daniel2-cs2",
                "x": 8.2,
                "z": -66,
                "label": "Skyline Shutter Marker",
                "hint": "Six letters starting with WIN — the open frame facing toward Jerusalem."
            }
        ],
        "hasPrayerPulse": false,
        "hasDetourCoins": true,
        "hasWatchBeams": false,
        "spriteHint": "Check the sunlit corner alcove behind the western oil-lamp stand.",
        "hiddenSpritePos": {
            "x": -12.8,
            "y": 1.15,
            "z": -62,
            "hint": "Check the sunlit corner alcove behind the western oil-lamp stand."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Woven Prayer Rug",
                "progressFrac": 0.3,
                "x": 0,
                "z": -32,
                "cue": "Skip decoy edict banners and keep praying with thanks."
            },
            {
                "index": 2,
                "label": "Arched Skyline Window",
                "progressFrac": 0.64,
                "x": 0,
                "z": -76,
                "cue": "Open both light-shutters to keep peace shining."
            },
            {
                "index": 3,
                "label": "Chamber Threshold",
                "progressFrac": 0.96,
                "x": 0,
                "z": -114,
                "cue": "Step down calmly into the palace courtyard."
            }
        ],
        "echoGates": [
            {
                "id": "daniel-2-1",
                "gateType": "word_bank",
                "progressFrac": 0.44,
                "gateStyle": "hinged_door",
                "prompt": "Complete Daniel 6:10 from the word bank.",
                "blankSentence": "Three times a day Daniel got down on his knees and prayed, giving _____ to his God.",
                "wordBank": [
                    "thanks",
                    "silver",
                    "orders",
                    "scrolls",
                    "speeches",
                    "banners",
                    "gifts",
                    "reports"
                ],
                "answerWord": "thanks",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    1,
                    2,
                    5,
                    7
                ],
                "verseRef": "Dan 6:10",
                "echoLine": "Daniel kept praying and thanking God three times every day.",
                "clueHint": "Six-letter word expressing gratitude to God."
            },
            {
                "id": "daniel-2-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.8,
                "gateStyle": "stone_arch",
                "prompt": "Spell what opened toward Jerusalem.",
                "cluePrompt": "Spell the six-letter opening in Daniel’s upstairs room that faced toward Jerusalem.",
                "answerWord": "WINDOW",
                "decoyLetters": [
                    "A",
                    "E",
                    "L",
                    "R",
                    "S"
                ],
                "verseRef": "Dan 6:10",
                "echoLine": "Daily gratitude anchors the heart in calm courage when pressure rises.",
                "clueHint": "Starts with WIN and lets in sunlight and breeze."
            }
        ],
        "skyStart": {
            "top": "#1E1B4B",
            "mid": "#4338CA",
            "bottom": "#FDBA74",
            "fogColor": "#3B2F5C"
        },
        "skyEnd": {
            "top": "#0F172A",
            "mid": "#312E81",
            "bottom": "#F59E0B",
            "fogColor": "#29244A"
        }
    },
    {
        "levelNum": 3,
        "title": "Palace Courtyard & Decoy Traps",
        "locationName": "Palace Courtyard & Decoy Traps",
        "zoneBadge": "Palace Courtyard",
        "dioramaType": "daniel_palace_courtyard",
        "scriptureRef": "Dan 6:11–15",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Cross the colonnaded courtyard using Prayer Pulse calm rings past shadow patrols, and crack a 4-Choice Lock and Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 255,
        "parSeconds": 185,
        "goldTargetScore": 1220,
        "trailLengthUnits": 138,
        "hazardsCount": 4,
        "hazardTypes": [
            "watch_beam",
            "shadow_lion",
            "watch_beam",
            "shadow_lion"
        ],
        "hazards": [
            {
                "id": "daniel3-h1",
                "type": "watch_beam",
                "x": 0,
                "z": -26,
                "amp": 3.4,
                "speed": 1.2,
                "radius": 2
            },
            {
                "id": "daniel3-h2",
                "type": "shadow_lion",
                "x": -1.6,
                "z": -56,
                "amp": 5,
                "speed": 1.45,
                "radius": 1.85
            },
            {
                "id": "daniel3-h3",
                "type": "watch_beam",
                "x": 0,
                "z": -84,
                "amp": 3.6,
                "speed": 1.32,
                "radius": 2.05
            },
            {
                "id": "daniel3-h4",
                "type": "shadow_lion",
                "x": 1.6,
                "z": -108,
                "amp": 5.2,
                "speed": 1.55,
                "radius": 1.85
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "courtyard_lamp",
                "label": "Colonnade Peace Lamp",
                "x": -5.6,
                "z": -22
            },
            {
                "key": "fountain_token",
                "label": "Still Water Token",
                "x": 5.6,
                "z": -64
            },
            {
                "key": "steady_mantle",
                "label": "Faithful Watch Scroll",
                "x": -5,
                "z": -96
            }
        ],
        "objectives": [
            {
                "id": "pulse1",
                "label": "Use Prayer Pulse to calm courtyard shadow patrols",
                "targetType": "supply",
                "supplyIndex": 0
            },
            {
                "id": "gate1",
                "label": "Solve Central Fountain 4-Choice Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "scroll2",
                "label": "Gather courtyard lamps past watch-lantern beams",
                "targetType": "supply",
                "supplyIndex": 1
            },
            {
                "id": "gate2",
                "label": "Crack Courtyard Arch Letter Cipher",
                "targetType": "gate",
                "gateIndex": 1
            }
        ],
        "bonusRelics": [
            {
                "id": "daniel3-r1",
                "label": "Fountain Mosaic Tile",
                "x": 6.8,
                "z": -26
            },
            {
                "id": "daniel3-r2",
                "label": "Golden Pillar Ring",
                "x": -6.8,
                "z": -56
            },
            {
                "id": "daniel3-r3",
                "label": "Courtyard Amber Seal",
                "x": 6.8,
                "z": -108
            }
        ],
        "storyScroll": {
            "ref": "Daniel 6:11–15",
            "title": "The Unchanging Royal Decree",
            "excerpt": "The scheming officials hurried to King Darius and reported that Daniel still prayed to his God three times every day. Hearing this, the king was greatly distressed and made up his mind to rescue Daniel, striving until sunset to find a way out. Yet the officials reminded him that according to the law of the Medes and Persians, no royal decree or edict signed by the king could ever be changed."
        },
        "clueStones": [
            {
                "id": "daniel3-cs1",
                "x": -8.2,
                "z": -44,
                "label": "Colonnade Pillar Stone",
                "hint": "King Darius treasured Daniel and worked all day until sunset trying to rescue him."
            },
            {
                "id": "daniel3-cs2",
                "x": 8.2,
                "z": -94,
                "label": "Fountain Seal Tablet",
                "hint": "Six letters ending in double E — the official royal order the king could not repeal."
            }
        ],
        "hasPrayerPulse": true,
        "hasDetourCoins": true,
        "hasWatchBeams": true,
        "spriteHint": "Search the quiet marble alcove east of the central courtyard fountain.",
        "hiddenSpritePos": {
            "x": 13,
            "y": 1.15,
            "z": -66,
            "hint": "Search the quiet marble alcove east of the central courtyard fountain."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "West Colonnade",
                "progressFrac": 0.28,
                "x": 0,
                "z": -32,
                "cue": "Tap Prayer Pulse to freeze prowling shadows calmly!"
            },
            {
                "index": 2,
                "label": "Central Fountain",
                "progressFrac": 0.62,
                "x": 0,
                "z": -78,
                "cue": "Step smoothly between rotating watch-lantern beams."
            },
            {
                "index": 3,
                "label": "Den Courtyard Gate",
                "progressFrac": 0.96,
                "x": 0,
                "z": -124,
                "cue": "Enter the night watch with peaceful trust."
            }
        ],
        "echoGates": [
            {
                "id": "daniel-3-1",
                "gateType": "hard_choice",
                "progressFrac": 0.42,
                "gateStyle": "stone_arch",
                "prompt": "How did King Darius react to the trap?",
                "choices": [
                    "He was greatly distressed and worked until sunset to rescue him",
                    "He celebrated the edict with a courtyard banquet",
                    "He ignored the report and departed on a journey",
                    "He ordered Daniel to leave the kingdom quietly"
                ],
                "correctIndex": 0,
                "verseRef": "Dan 6:14",
                "echoLine": "King Darius worked until sunset trying to rescue his faithful friend.",
                "clueHint": "Daniel 6:14 shows the king deeply cared for Daniel and tried all day to save him."
            },
            {
                "id": "daniel-3-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.82,
                "gateStyle": "hinged_door",
                "prompt": "Spell the unchangeable royal order.",
                "cluePrompt": "Spell the six-letter official order signed by King Darius that could not be changed.",
                "answerWord": "DECREE",
                "decoyLetters": [
                    "A",
                    "I",
                    "L",
                    "M",
                    "S"
                ],
                "verseRef": "Dan 6:15",
                "echoLine": "Even under a harsh decree, Daniel held fast to steady faithfulness.",
                "clueHint": "Starts with DEC and ends with double E."
            }
        ],
        "skyStart": {
            "top": "#0F172A",
            "mid": "#312E81",
            "bottom": "#D97706",
            "fogColor": "#252347"
        },
        "skyEnd": {
            "top": "#090D1F",
            "mid": "#1E293B",
            "bottom": "#B45309",
            "fogColor": "#1B2038"
        }
    },
    {
        "levelNum": 4,
        "title": "The Stone-Sealed Den",
        "locationName": "The Stone-Sealed Den",
        "zoneBadge": "Stone-Sealed Den",
        "dioramaType": "daniel_stone_den",
        "scriptureRef": "Dan 6:16–20",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Walk the circular stone pit, use Prayer Pulse to calm shadow-lions inside peace rings, light 3 beacons, and solve 3 Hard-Mode Gates.",
        "lanternCharges": 3,
        "timeLimitSeconds": 260,
        "parSeconds": 195,
        "goldTargetScore": 1420,
        "trailLengthUnits": 148,
        "hazardsCount": 3,
        "hazardTypes": [
            "shadow_lion",
            "shadow_lion",
            "shadow_lion"
        ],
        "hazards": [
            {
                "id": "daniel4-h1",
                "type": "shadow_lion",
                "x": -1.8,
                "z": -30,
                "amp": 5.2,
                "speed": 1.5,
                "radius": 1.9
            },
            {
                "id": "daniel4-h2",
                "type": "shadow_lion",
                "x": 1.8,
                "z": -72,
                "amp": 5.4,
                "speed": 1.6,
                "radius": 1.9
            },
            {
                "id": "daniel4-h3",
                "type": "shadow_lion",
                "x": -1.2,
                "z": -108,
                "amp": 5.2,
                "speed": 1.68,
                "radius": 1.9
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "alcove_ember_1",
                "label": "Quiet Trust Ember",
                "x": -5.8,
                "z": -22
            },
            {
                "key": "alcove_ember_2",
                "label": "Peace Ring Torch",
                "x": 5.8,
                "z": -64
            },
            {
                "key": "alcove_ember_3",
                "label": "Steadfast Watch Lamp",
                "x": -5.4,
                "z": -100
            }
        ],
        "careStations": [
            {
                "id": "den_beacon_1",
                "label": "1. Light West Alcove Beacon",
                "x": -6.2,
                "z": -42
            },
            {
                "id": "den_beacon_2",
                "label": "2. Light East Alcove Beacon",
                "x": 6.2,
                "z": -84
            },
            {
                "id": "den_beacon_3",
                "label": "3. Light Center Peace Beacon",
                "x": 0,
                "z": -116
            }
        ],
        "objectives": [
            {
                "id": "gate1",
                "label": "Solve First Den Terrace 4-Choice Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "beacons",
                "label": "Light all 3 stone alcove beacons with Prayer Pulse",
                "targetType": "station"
            },
            {
                "id": "gate2",
                "label": "Unlock Stone Arch 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 1
            },
            {
                "id": "gate3",
                "label": "Crack Night Watch Letter Cipher",
                "targetType": "gate",
                "gateIndex": 2
            }
        ],
        "bonusRelics": [
            {
                "id": "daniel4-r1",
                "label": "Peace Ring Medallion",
                "x": 6.8,
                "z": -30
            },
            {
                "id": "daniel4-r2",
                "label": "Torch Sconce Ember",
                "x": -6.8,
                "z": -72
            },
            {
                "id": "daniel4-r3",
                "label": "Night Watch Lantern",
                "x": 6.6,
                "z": -108
            }
        ],
        "storyScroll": {
            "ref": "Daniel 6:16–20",
            "title": "Peace Inside the Stone-Sealed Den",
            "excerpt": "Before Daniel entered the den, King Darius blessed him, saying, \"May your God, whom you serve continually, rescue you!\" A heavy stone was placed over the mouth of the den, and the king sealed it with his own signet ring. That night the king returned to his palace without eating, with no entertainment, and unable to sleep, while Daniel rested peacefully in quiet prayer beneath God’s watchful care."
        },
        "clueStones": [
            {
                "id": "daniel4-cs1",
                "x": -8.6,
                "z": -54,
                "label": "Signet Seal Stone",
                "hint": "Daniel 6:17 notes the king pressed his royal signet ring into the wax sealing the stone."
            },
            {
                "id": "daniel4-cs2",
                "x": 8.4,
                "z": -100,
                "label": "Night Watch Tablet",
                "hint": "Six letters starting with PR — Daniel’s daily conversation with God that steadied his heart."
            }
        ],
        "hasPrayerPulse": true,
        "hasDetourCoins": false,
        "hasWatchBeams": false,
        "spriteHint": "Look inside the arched stone niche along the western terraced pit wall.",
        "hiddenSpritePos": {
            "x": -13.2,
            "y": 1.15,
            "z": -76,
            "hint": "Look inside the arched stone niche along the western terraced pit wall."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Upper Stone Ledge",
                "progressFrac": 0.28,
                "x": 0,
                "z": -36,
                "cue": "Hold steady — Prayer Pulse calms prowling shadow-lions!"
            },
            {
                "index": 2,
                "label": "Terraced Pit Ring",
                "progressFrac": 0.62,
                "x": 0,
                "z": -88,
                "cue": "Light every alcove beacon inside the quiet den."
            },
            {
                "index": 3,
                "label": "Dawn Stair Foot",
                "progressFrac": 0.96,
                "x": 0,
                "z": -134,
                "cue": "First light is breaking above the stone seal!"
            }
        ],
        "echoGates": [
            {
                "id": "daniel-4-1",
                "gateType": "hard_choice",
                "progressFrac": 0.24,
                "gateStyle": "stone_arch",
                "prompt": "How did King Darius spend that night?",
                "choices": [
                    "Without eating, with no entertainment, and unable to sleep",
                    "Writing new decrees in the marble courtroom",
                    "Feasting with musicians in the royal garden",
                    "Standing watch beside the outer city wall"
                ],
                "correctIndex": 0,
                "verseRef": "Dan 6:18",
                "echoLine": "The king fasted awake all night and hurried to the den at dawn.",
                "clueHint": "Daniel 6:18 says he refused food and music and could not sleep."
            },
            {
                "id": "daniel-4-2",
                "gateType": "word_bank",
                "progressFrac": 0.56,
                "gateStyle": "stone_arch",
                "prompt": "Complete Daniel 6:17 from the word bank.",
                "blankSentence": "A stone was placed over the den, and the king sealed it with his signet _____.",
                "wordBank": [
                    "ring",
                    "crown",
                    "staff",
                    "lantern",
                    "cloak",
                    "sword",
                    "scroll",
                    "key"
                ],
                "answerWord": "ring",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    1,
                    3,
                    4,
                    5
                ],
                "verseRef": "Dan 6:17",
                "echoLine": "No human seal could shut out God’s peaceful presence overnight.",
                "clueHint": "A four-letter royal band worn on a finger to stamp official seals."
            },
            {
                "id": "daniel-4-3",
                "gateType": "letter_cipher",
                "progressFrac": 0.86,
                "gateStyle": "hinged_door",
                "prompt": "Spell Daniel’s steady daily habit.",
                "cluePrompt": "Spell the six-letter daily habit of talking with God that anchored Daniel’s heart in peace.",
                "answerWord": "PRAYER",
                "decoyLetters": [
                    "I",
                    "L",
                    "N",
                    "O",
                    "S"
                ],
                "verseRef": "Dan 6:10, 20",
                "echoLine": "Trusting God in steady prayer replaces fear with deep, quiet peace.",
                "clueHint": "Starts with PRAY and ends with ER."
            }
        ],
        "skyStart": {
            "top": "#090D1F",
            "mid": "#1E293B",
            "bottom": "#475569",
            "fogColor": "#141B2D"
        },
        "skyEnd": {
            "top": "#1E1B4B",
            "mid": "#312E81",
            "bottom": "#D97706",
            "fogColor": "#262547"
        }
    },
    {
        "levelNum": 5,
        "title": "Dawn Watch & Stone Roll-Back",
        "locationName": "Dawn Watch & Stone Roll-Back",
        "zoneBadge": "Dawn Ascent",
        "dioramaType": "daniel_dawn_ascent",
        "scriptureRef": "Dan 6:21–24, 26–27",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Raise 3 sunrise braziers, sustain Prayer Pulse through shadow waves, solve an 8-Word Lock, and crack the Rolling Seal Stone Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 270,
        "parSeconds": 205,
        "goldTargetScore": 1580,
        "trailLengthUnits": 146,
        "hazardsCount": 3,
        "hazardTypes": [
            "shadow_lion",
            "shadow_wave",
            "shadow_lion"
        ],
        "hazards": [
            {
                "id": "daniel5-h1",
                "type": "shadow_lion",
                "x": -1.5,
                "z": -28,
                "amp": 5,
                "speed": 1.55,
                "radius": 1.9
            },
            {
                "id": "daniel5-h2",
                "type": "shadow_wave",
                "x": 1.5,
                "z": -58,
                "amp": 5.2,
                "speed": 1.62,
                "radius": 1.85
            },
            {
                "id": "daniel5-h3",
                "type": "shadow_lion",
                "x": 0,
                "z": -86,
                "amp": 5.4,
                "speed": 1.68,
                "radius": 1.9
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "dawn_flame_1",
                "label": "First-Light Ember",
                "x": -4.2,
                "z": -18
            },
            {
                "key": "dawn_flame_2",
                "label": "Morning Watch Spark",
                "x": 4.2,
                "z": -48
            },
            {
                "key": "dawn_flame_3",
                "label": "Sunrise Song Torch",
                "x": -4,
                "z": -76
            }
        ],
        "careStations": [
            {
                "id": "sunrise_brazier_1",
                "label": "1. Raise First Sunrise Brazier",
                "x": -4.8,
                "z": -98
            },
            {
                "id": "sunrise_brazier_2",
                "label": "2. Raise Second Sunrise Brazier",
                "x": 4.8,
                "z": -110
            },
            {
                "id": "sunrise_brazier_3",
                "label": "3. Raise Dawn Veranda Brazier",
                "x": 0,
                "z": -120
            }
        ],
        "objectives": [
            {
                "id": "gate1",
                "label": "Unlock First Ascent 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "braziers",
                "label": "Raise all 3 sunrise light braziers",
                "targetType": "station"
            },
            {
                "id": "gate2",
                "label": "Solve Rolling Seal Stone Letter Cipher",
                "targetType": "gate",
                "gateIndex": 1
            },
            {
                "id": "veranda",
                "label": "Step out onto the golden dawn veranda",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "daniel5-r1",
                "label": "Dawn Watch Signet",
                "x": 6.4,
                "z": -28
            },
            {
                "id": "daniel5-r2",
                "label": "Golden Sunrise Coin",
                "x": -6.4,
                "z": -58
            },
            {
                "id": "daniel5-r3",
                "label": "Veranda Peace Crest",
                "x": 6.2,
                "z": -86
            }
        ],
        "storyScroll": {
            "ref": "Daniel 6:21–24, 26–27",
            "title": "Lifted Unharmed at First Light",
            "excerpt": "At the first light of dawn, King Darius hurried to the den and called out anxiously. Daniel answered calmly that God had sent his angel to shut the lions’ mouths so they had not hurt him. Overjoyed, the king ordered Daniel lifted out, and no wound was found on him because he had trusted in his God. Darius then wrote to all nations praising the living God who is forever faithful and rescues those who trust him."
        },
        "clueStones": [
            {
                "id": "daniel5-cs1",
                "x": -8,
                "z": -50,
                "label": "Dawn Stair Stone",
                "hint": "Daniel 6:23 says no wound was found on Daniel because he had trusted in his God."
            },
            {
                "id": "daniel5-cs2",
                "x": 8.2,
                "z": -106,
                "label": "Seal Stone Inscription",
                "hint": "Eight letters starting with FAITH — steadfast, loyal, and true through every trial."
            }
        ],
        "hasPrayerPulse": true,
        "hasRollingSealStone": true,
        "hasDetourCoins": false,
        "hasWatchBeams": false,
        "spriteHint": "Peek beside the sunlit stone pillar on the eastern dawn veranda wall.",
        "hiddenSpritePos": {
            "x": 11.4,
            "y": 1.15,
            "z": -114,
            "hint": "Peek beside the sunlit stone pillar on the eastern dawn veranda wall."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Den Ascent Steps",
                "progressFrac": 0.28,
                "x": 0,
                "z": -34,
                "cue": "Use Prayer Pulse to keep every shadow calm."
            },
            {
                "index": 2,
                "label": "Sunrise Brazier Terrace",
                "progressFrac": 0.68,
                "x": 0,
                "z": -94,
                "cue": "Raise all 3 sunrise braziers before the seal stone!"
            },
            {
                "index": 3,
                "label": "Morning Veranda",
                "progressFrac": 0.96,
                "x": 0,
                "z": -132,
                "cue": "The stone rolls back — step into joyful morning light!"
            }
        ],
        "echoGates": [
            {
                "id": "daniel-5-1",
                "gateType": "word_bank",
                "progressFrac": 0.44,
                "gateStyle": "stone_arch",
                "prompt": "Complete Daniel 6:23 from the word bank.",
                "blankSentence": "No wound was found on Daniel, because he had _____ in his God.",
                "wordBank": [
                    "trusted",
                    "hidden",
                    "argued",
                    "waited",
                    "marched",
                    "studied",
                    "fasted",
                    "knelt"
                ],
                "answerWord": "trusted",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    1,
                    2,
                    4,
                    5
                ],
                "verseRef": "Dan 6:23",
                "echoLine": "Not one scratch touched Daniel because he trusted his God.",
                "clueHint": "Past tense of trust — placing full confidence in God."
            },
            {
                "id": "daniel-5-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.88,
                "gateStyle": "rolling_stone",
                "prompt": "Spell God’s enduring character.",
                "cluePrompt": "Spell the eight-letter word describing both Daniel’s devotion and God’s steadfast rescue.",
                "answerWord": "FAITHFUL",
                "decoyLetters": [
                    "E",
                    "M",
                    "N",
                    "O",
                    "R"
                ],
                "verseRef": "Dan 6:26–27",
                "echoLine": "The stone rolled back and all heard of God’s faithful rescue.",
                "clueHint": "FAITH + FUL — loyal and unwavering."
            }
        ],
        "skyStart": {
            "top": "#0F172A",
            "mid": "#312E81",
            "bottom": "#D97706",
            "fogColor": "#1E2442"
        },
        "skyEnd": {
            "top": "#0284C7",
            "mid": "#F59E0B",
            "bottom": "#FEF9C3",
            "fogColor": "#8B6834"
        }
    }
]);

const FALLBACK_DAVID_LEVELS = Object.freeze([
    {
        "levelNum": 1,
        "title": "Shepherd's Pasture & Provision Cart",
        "locationName": "Shepherd's Pasture & Provision Cart",
        "zoneBadge": "Shepherd's Pasture",
        "dioramaType": "david_pasture_camp",
        "scriptureRef": "1 Sam 17:12–20",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Explore the pasture fence and provision cart to gather bread, roasted grain, and cheese, find Clue Stones, and solve the 8-Word Pasture Lock.",
        "lanternCharges": 3,
        "timeLimitSeconds": 240,
        "parSeconds": 165,
        "goldTargetScore": 860,
        "trailLengthUnits": 112,
        "hazardsCount": 2,
        "hazardTypes": [
            "wind_gust",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "david1-h1",
                "type": "wind_gust",
                "x": -1.4,
                "z": -28,
                "amp": 3.8,
                "speed": 1.25,
                "radius": 1.65
            },
            {
                "id": "david1-h2",
                "type": "wind_gust",
                "x": 1.6,
                "z": -56,
                "amp": 4,
                "speed": 1.35,
                "radius": 1.65
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "pasture_bread",
                "label": "Warm Loaves Bundle",
                "x": -5.2,
                "z": -18
            },
            {
                "key": "roasted_grain",
                "label": "Roasted Grain Sack",
                "x": 5.2,
                "z": -38
            },
            {
                "key": "cheese_pack",
                "label": "Hillside Cheese Pack",
                "x": -4.4,
                "z": -58
            }
        ],
        "objectives": [
            {
                "id": "bread",
                "label": "Gather Warm Loaves Bundle by the sheep shed",
                "targetType": "supply",
                "supplyIndex": 0
            },
            {
                "id": "grain",
                "label": "Collect Roasted Grain & Cheese for the provision cart",
                "targetType": "supply",
                "supplyIndex": 1
            },
            {
                "id": "gate1",
                "label": "Unlock Pasture Fence 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "depart",
                "label": "Set out toward the ridge camp with provisions",
                "targetType": "goal"
            }
        ],
        "bonusRelics": [
            {
                "id": "david1-r1",
                "label": "Carved Shepherd Harp",
                "x": 6.2,
                "z": -28
            },
            {
                "id": "david1-r2",
                "label": "Wool Fleece Ribbon",
                "x": -6.2,
                "z": -56
            }
        ],
        "storyScroll": {
            "ref": "1 Samuel 17:12–20",
            "title": "A Faithful Errand from the Pasture",
            "excerpt": "Young David was the youngest of Jesse’s eight sons, tending his father’s sheep back home in the hills of Judah while his three oldest brothers served in King Saul’s camp. One morning Jesse asked David to carry roasted grain, ten loaves of bread, and ten cheeses to his brothers at the camp and check on how they were doing. Early the next day David left the flock with a shepherd, loaded up the provisions, and set out faithfully."
        },
        "clueStones": [
            {
                "id": "david1-cs1",
                "x": -7.8,
                "z": -30,
                "label": "Pasture Cart Marker",
                "hint": "David’s three oldest family members were stationed at the hillside camp in the Valley of Elah."
            },
            {
                "id": "david1-cs2",
                "x": 8,
                "z": -62,
                "label": "Sheepfold Fence Stone",
                "hint": "Eight letters starting with BR — Jesse’s older sons whom David visited with food."
            }
        ],
        "hasVirtueStones": false,
        "hasCouragePulse": false,
        "hasHeavyArmorSlowZones": false,
        "spriteHint": "Peek behind the stacked hay bales along the eastern wooden sheep shed.",
        "hiddenSpritePos": {
            "x": 12.4,
            "y": 1.15,
            "z": -40,
            "hint": "Peek behind the stacked hay bales along the eastern wooden sheep shed."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Wooden Sheep Shed",
                "progressFrac": 0.28,
                "x": 0,
                "z": -24,
                "cue": "Pack bread, roasted grain, and cheese for your brothers."
            },
            {
                "index": 2,
                "label": "Loaded Provision Cart",
                "progressFrac": 0.56,
                "x": 0,
                "z": -50,
                "cue": "Faithful errands prepare us for bigger moments."
            },
            {
                "index": 3,
                "label": "Pasture Trail Gate",
                "progressFrac": 0.96,
                "x": 0,
                "z": -90,
                "cue": "Head toward the hilltop camp with a cheerful heart."
            }
        ],
        "echoGates": [
            {
                "id": "david-1-1",
                "gateType": "word_bank",
                "progressFrac": 0.72,
                "gateStyle": "timber_gate",
                "prompt": "Complete 1 Samuel 17:17 from the word bank.",
                "blankSentence": "Jesse asked David to carry roasted grain, bread, and cheeses to his _____ at the camp.",
                "wordBank": [
                    "brothers",
                    "shepherds",
                    "merchants",
                    "neighbors",
                    "guards",
                    "teachers",
                    "builders",
                    "messengers"
                ],
                "answerWord": "brothers",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    2,
                    5,
                    6,
                    7
                ],
                "verseRef": "1 Sam 17:17–20",
                "echoLine": "David began his journey simply by carrying food faithfully for his family.",
                "clueHint": "Eliab, Abinadab, and Shammah — David’s older siblings."
            }
        ],
        "skyStart": {
            "top": "#0284C7",
            "mid": "#38BDF8",
            "bottom": "#FEF3C7",
            "fogColor": "#5B7C6B"
        },
        "skyEnd": {
            "top": "#0369A1",
            "mid": "#0EA5E9",
            "bottom": "#FDE68A",
            "fogColor": "#527160"
        }
    },
    {
        "levelNum": 2,
        "title": "Ridge Camp & Armor Tent",
        "locationName": "Ridge Camp & Armor Tent",
        "zoneBadge": "Armor Tent",
        "dioramaType": "david_armor_tent",
        "scriptureRef": "1 Sam 17:21–39",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Step light past heavy bronze armor racks, gather your shepherd staff and sling, and solve a 4-Choice Lock and Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 245,
        "parSeconds": 175,
        "goldTargetScore": 1080,
        "trailLengthUnits": 126,
        "hazardsCount": 3,
        "hazardTypes": [
            "wind_gust",
            "shadow_wave",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "david2-h1",
                "type": "wind_gust",
                "x": 1.4,
                "z": -26,
                "amp": 4.2,
                "speed": 1.35,
                "radius": 1.7
            },
            {
                "id": "david2-h2",
                "type": "shadow_wave",
                "x": -1.6,
                "z": -60,
                "amp": 4.4,
                "speed": 1.45,
                "radius": 1.75
            },
            {
                "id": "david2-h3",
                "type": "wind_gust",
                "x": 1.2,
                "z": -90,
                "amp": 4.2,
                "speed": 1.5,
                "radius": 1.75
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "shepherd_staff",
                "label": "Simple Shepherd Staff",
                "x": -4.8,
                "z": -20
            },
            {
                "key": "leather_pouch",
                "label": "Shepherd Pouch",
                "x": 4.8,
                "z": -52
            },
            {
                "key": "shepherd_sling",
                "label": "Woven Shepherd Sling",
                "x": -4.4,
                "z": -84
            }
        ],
        "objectives": [
            {
                "id": "staff",
                "label": "Pick up Simple Shepherd Staff (avoid heavy armor)",
                "targetType": "supply",
                "supplyIndex": 0
            },
            {
                "id": "gate1",
                "label": "Solve Ridge Tent 4-Choice Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "sling",
                "label": "Collect Shepherd Pouch & Woven Sling",
                "targetType": "supply",
                "supplyIndex": 2
            },
            {
                "id": "gate2",
                "label": "Crack Valley Trailhead Letter Cipher",
                "targetType": "gate",
                "gateIndex": 1
            }
        ],
        "bonusRelics": [
            {
                "id": "david2-r1",
                "label": "Camp Lantern Hook",
                "x": 6.4,
                "z": -26
            },
            {
                "id": "david2-r2",
                "label": "Oak Staff Carving",
                "x": -6.4,
                "z": -60
            },
            {
                "id": "david2-r3",
                "label": "Woven Cord Charm",
                "x": 6.2,
                "z": -90
            }
        ],
        "storyScroll": {
            "ref": "1 Samuel 17:38–40a",
            "title": "Setting Aside Heavy Bronze Armor",
            "excerpt": "When David volunteered to face the intimidating challenger, King Saul dressed him in his own heavy coat of bronze armor and placed a bronze helmet on his head. David strapped on the gear and tried walking around, yet he could not move freely because he was not used to it. Taking off the heavy bronze, he picked up his familiar shepherd staff and woven sling instead."
        },
        "clueStones": [
            {
                "id": "david2-cs1",
                "x": -8.2,
                "z": -30,
                "label": "Armor Rack Stone",
                "hint": "In 1 Samuel 17:39, David took off Saul’s armor simply because he was not used to wearing it."
            },
            {
                "id": "david2-cs2",
                "x": 8.2,
                "z": -66,
                "label": "Shepherd Tent Plaque",
                "hint": "Five letters starting with SL — the woven shepherd cord David carried in his hand."
            }
        ],
        "hasVirtueStones": false,
        "hasCouragePulse": false,
        "hasHeavyArmorSlowZones": true,
        "hasDetourCoins": true,
        "spriteHint": "Look inside the quiet western supply tent past the bronze armor stands.",
        "hiddenSpritePos": {
            "x": -12.8,
            "y": 1.15,
            "z": -62,
            "hint": "Look inside the quiet western supply tent past the bronze armor stands."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Hillside Canvas Tents",
                "progressFrac": 0.3,
                "x": 0,
                "z": -32,
                "cue": "Heavy bronze armor slows you down — step light!"
            },
            {
                "index": 2,
                "label": "King’s Armor Stand",
                "progressFrac": 0.64,
                "x": 0,
                "z": -74,
                "cue": "Trust the everyday gifts God already gave you."
            },
            {
                "index": 3,
                "label": "Brook Descent Path",
                "progressFrac": 0.96,
                "x": 0,
                "z": -112,
                "cue": "Walk down to the cool valley brook."
            }
        ],
        "echoGates": [
            {
                "id": "david-2-1",
                "gateType": "hard_choice",
                "progressFrac": 0.4,
                "gateStyle": "timber_gate",
                "prompt": "Why did David take off Saul’s armor?",
                "choices": [
                    "He could not walk well because he was not used to it",
                    "The bronze clasps had rusted shut in the rain",
                    "Saul asked him to give it to his oldest brother",
                    "The helmet blocked his view of the sunrise"
                ],
                "correctIndex": 0,
                "verseRef": "1 Sam 17:38–39",
                "echoLine": "Courage grows when we serve faithfully as who God made us.",
                "clueHint": "1 Samuel 17:39 explains the armor was unfamiliar and weighed down his stride."
            },
            {
                "id": "david-2-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.8,
                "gateStyle": "stone_arch",
                "prompt": "Spell David’s woven shepherd tool.",
                "cluePrompt": "Spell the five-letter woven shepherd tool David carried alongside his staff instead of heavy armor.",
                "answerWord": "SLING",
                "decoyLetters": [
                    "A",
                    "E",
                    "O",
                    "R",
                    "T"
                ],
                "verseRef": "1 Sam 17:40",
                "echoLine": "God equips humble hearts with familiar everyday gifts for service.",
                "clueHint": "Starts with SL and rhymes with RING."
            }
        ],
        "skyStart": {
            "top": "#0369A1",
            "mid": "#0284C7",
            "bottom": "#FDE68A",
            "fogColor": "#5B6C6E"
        },
        "skyEnd": {
            "top": "#075985",
            "mid": "#0EA5E9",
            "bottom": "#FEF3C7",
            "fogColor": "#4C6B73"
        }
    },
    {
        "levelNum": 3,
        "title": "Valley Brook & Five Smooth Stones",
        "locationName": "Valley Brook & Five Smooth Stones",
        "zoneBadge": "Valley Brook",
        "dioramaType": "david_valley_brook",
        "scriptureRef": "1 Sam 17:40",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Gather all 5 smooth Virtue Stones (Trust, Calm, Truth, Brave, Humble), pull 2 stepping-stone levers, and crack an 8-Word Lock and Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 255,
        "parSeconds": 185,
        "goldTargetScore": 1220,
        "trailLengthUnits": 138,
        "hazardsCount": 3,
        "hazardTypes": [
            "wind_gust",
            "shadow_wave",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "david3-h1",
                "type": "wind_gust",
                "x": -1.4,
                "z": -26,
                "amp": 4.5,
                "speed": 1.4,
                "radius": 1.75
            },
            {
                "id": "david3-h2",
                "type": "shadow_wave",
                "x": 1.6,
                "z": -64,
                "amp": 4.8,
                "speed": 1.5,
                "radius": 1.85
            },
            {
                "id": "david3-h3",
                "type": "wind_gust",
                "x": -1.2,
                "z": -102,
                "amp": 4.6,
                "speed": 1.58,
                "radius": 1.8
            }
        ],
        "collectiblesCount": 5,
        "supplies": [
            {
                "key": "virtue_stone_trust",
                "label": "Smooth Stone: Trust",
                "virtue": "Trust",
                "x": -4.2,
                "z": -16
            },
            {
                "key": "virtue_stone_calm",
                "label": "Smooth Stone: Calm",
                "virtue": "Calm",
                "x": 4.6,
                "z": -34
            },
            {
                "key": "virtue_stone_truth",
                "label": "Smooth Stone: Truth",
                "virtue": "Truth",
                "x": -4.6,
                "z": -58
            },
            {
                "key": "virtue_stone_brave",
                "label": "Smooth Stone: Brave",
                "virtue": "Brave",
                "x": 4.4,
                "z": -84
            },
            {
                "key": "virtue_stone_humble",
                "label": "Smooth Stone: Humble",
                "virtue": "Humble",
                "x": -3.8,
                "z": -108
            }
        ],
        "bridgeLevers": [
            {
                "id": "brook_sluice_1",
                "label": "Upper Stepping-Stone Lever",
                "leverX": -7.4,
                "leverZ": -44,
                "bridgeX": 0,
                "bridgeZ": -48
            },
            {
                "id": "brook_sluice_2",
                "label": "Lower Sluice-Gate Lever",
                "leverX": 7.4,
                "leverZ": -90,
                "bridgeX": 0,
                "bridgeZ": -94
            }
        ],
        "objectives": [
            {
                "id": "stones_start",
                "label": "Gather 5 Virtue Stones (Trust, Calm, Truth, Brave, Humble)",
                "targetType": "supply",
                "supplyIndex": 0
            },
            {
                "id": "lever1",
                "label": "Pull Upper Stepping-Stone Lever across the brook",
                "targetType": "lever",
                "leverIndex": 0
            },
            {
                "id": "gate1",
                "label": "Unlock Reed Bank 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "gate2",
                "label": "Crack Brook Crossing Letter Cipher",
                "targetType": "gate",
                "gateIndex": 1
            }
        ],
        "bonusRelics": [
            {
                "id": "david3-r1",
                "label": "River Quartz Pebble",
                "x": 6.6,
                "z": -26
            },
            {
                "id": "david3-r2",
                "label": "Reed Whistle Charm",
                "x": -6.6,
                "z": -64
            },
            {
                "id": "david3-r3",
                "label": "Clear Brook Shell",
                "x": 6.4,
                "z": -102
            }
        ],
        "storyScroll": {
            "ref": "1 Samuel 17:40",
            "title": "Five Smooth Stones from the Brook",
            "excerpt": "Walking calmly down into the valley floor, David knelt beside the clear running brook and looked carefully through the shallow water. He chose five smooth stones from the stream, tucked them neatly into the pouch of his shepherd’s bag, and held his sling ready in his hand. Remembering how the Lord had protected him while guarding sheep, he stepped steadily forward."
        },
        "clueStones": [
            {
                "id": "david3-cs1",
                "x": -8.2,
                "z": -38,
                "label": "Stream Bank Stone",
                "hint": "1 Samuel 17:40 tells how David selected five water-polished stones for his pouch."
            },
            {
                "id": "david3-cs2",
                "x": 8.2,
                "z": -78,
                "label": "Stepping-Stone Marker",
                "hint": "Five letters with double O in the middle — another word for a clear shallow stream."
            }
        ],
        "hasVirtueStones": true,
        "hasCouragePulse": false,
        "hasHeavyArmorSlowZones": false,
        "spriteHint": "Check the mossy bank alcove tucked behind the eastern brook reeds.",
        "hiddenSpritePos": {
            "x": 13,
            "y": 1.15,
            "z": -68,
            "hint": "Check the mossy bank alcove tucked behind the eastern brook reeds."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Upper Brook Bank",
                "progressFrac": 0.28,
                "x": 0,
                "z": -32,
                "cue": "Gather smooth Virtue Stones along the clear stream."
            },
            {
                "index": 2,
                "label": "Reed Stepping Stones",
                "progressFrac": 0.62,
                "x": 0,
                "z": -78,
                "cue": "Pull both sluice levers to cross the rushing current."
            },
            {
                "index": 3,
                "label": "Ravine Footpath",
                "progressFrac": 0.96,
                "x": 0,
                "z": -124,
                "cue": "All five smooth stones tucked safely in your pouch!"
            }
        ],
        "echoGates": [
            {
                "id": "david-3-1",
                "gateType": "word_bank",
                "progressFrac": 0.5,
                "gateStyle": "drawbridge",
                "prompt": "Complete 1 Samuel 17:40 from the word bank.",
                "blankSentence": "David chose five smooth _____ from the stream and tucked them into his pouch.",
                "wordBank": [
                    "stones",
                    "reeds",
                    "sticks",
                    "shells",
                    "arrows",
                    "coins",
                    "seeds",
                    "planks"
                ],
                "answerWord": "stones",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    1,
                    3,
                    5,
                    7
                ],
                "verseRef": "1 Sam 17:40",
                "echoLine": "David chose five smooth stones from the stream for his pouch.",
                "clueHint": "Six-letter plural word for water-smoothed pebbles."
            },
            {
                "id": "david-3-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.84,
                "gateStyle": "stone_arch",
                "prompt": "Spell the clear valley stream.",
                "cluePrompt": "Spell the five-letter word for the clear valley stream where David gathered five smooth stones.",
                "answerWord": "BROOK",
                "decoyLetters": [
                    "A",
                    "E",
                    "L",
                    "N",
                    "S"
                ],
                "verseRef": "1 Sam 17:37, 40",
                "echoLine": "Remembering God’s faithfulness fills small steps with steady trust.",
                "clueHint": "Starts with BR and contains double O."
            }
        ],
        "skyStart": {
            "top": "#0369A1",
            "mid": "#0EA5E9",
            "bottom": "#BAE6FD",
            "fogColor": "#3B6E8C"
        },
        "skyEnd": {
            "top": "#1D4ED8",
            "mid": "#38BDF8",
            "bottom": "#FDE68A",
            "fogColor": "#486C82"
        }
    },
    {
        "levelNum": 4,
        "title": "The Valley Echo Ridge",
        "locationName": "The Valley Echo Ridge",
        "zoneBadge": "Echo Ridge",
        "dioramaType": "david_echo_ridge",
        "scriptureRef": "1 Sam 17:41–47",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Shelter behind boulders past brisk fear-shadow waves and solve a 4-Choice Lock, 8-Word Lock, and Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 260,
        "parSeconds": 195,
        "goldTargetScore": 1420,
        "trailLengthUnits": 148,
        "hazardsCount": 4,
        "hazardTypes": [
            "shadow_wave",
            "shadow_wave",
            "shadow_wave",
            "shadow_wave"
        ],
        "hazards": [
            {
                "id": "david4-h1",
                "type": "shadow_wave",
                "x": 0,
                "z": -28,
                "amp": 5.4,
                "speed": 1.48,
                "radius": 1.9
            },
            {
                "id": "david4-h2",
                "type": "shadow_wave",
                "x": -1.4,
                "z": -60,
                "amp": 5.6,
                "speed": 1.58,
                "radius": 1.9
            },
            {
                "id": "david4-h3",
                "type": "shadow_wave",
                "x": 1.4,
                "z": -92,
                "amp": 5.5,
                "speed": 1.65,
                "radius": 1.95
            },
            {
                "id": "david4-h4",
                "type": "shadow_wave",
                "x": 0,
                "z": -118,
                "amp": 5.6,
                "speed": 1.72,
                "radius": 1.95
            }
        ],
        "collectiblesCount": 3,
        "supplies": [
            {
                "key": "ridge_banner_1",
                "label": "Steadfast Heart Banner",
                "x": -5.4,
                "z": -22
            },
            {
                "key": "ridge_banner_2",
                "label": "Boulder Shelter Lantern",
                "x": 5.4,
                "z": -66
            },
            {
                "key": "ridge_banner_3",
                "label": "Humble Hope Standard",
                "x": -5,
                "z": -102
            }
        ],
        "objectives": [
            {
                "id": "gate1",
                "label": "Solve West Ridge 4-Choice Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "banners",
                "label": "Gather 3 steadfast ridge markers between shadow waves",
                "targetType": "supply",
                "supplyIndex": 1
            },
            {
                "id": "gate2",
                "label": "Unlock Ravine Amphitheater 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 1
            },
            {
                "id": "gate3",
                "label": "Crack Valley Clearing Letter Cipher",
                "targetType": "gate",
                "gateIndex": 2
            }
        ],
        "bonusRelics": [
            {
                "id": "david4-r1",
                "label": "Cliffside Amber Stone",
                "x": 6.8,
                "z": -28
            },
            {
                "id": "david4-r2",
                "label": "Echo Ridge Compass",
                "x": -6.8,
                "z": -60
            },
            {
                "id": "david4-r3",
                "label": "Sunlit Ravine Pin",
                "x": 6.6,
                "z": -92
            }
        ],
        "storyScroll": {
            "ref": "1 Samuel 17:41–47",
            "title": "Calm Courage in the Name of the Lord",
            "excerpt": "When the towering Philistine shouted loud insults across the ravine, David did not panic or trade harsh boasts. With calm courage, he replied, \"You come against me with sword and spear and javelin, but I come against you in the name of the Lord Almighty.\" David declared that everyone gathered in the valley would see that it is not by sword or spear that the Lord saves, for the battle belongs to God."
        },
        "clueStones": [
            {
                "id": "david4-cs1",
                "x": -8.6,
                "z": -50,
                "label": "Shelter Boulder Stone",
                "hint": "1 Samuel 17:47 states it is not by sword or spear that the Lord saves his people."
            },
            {
                "id": "david4-cs2",
                "x": 8.4,
                "z": -100,
                "label": "Ravine Overlook Plaque",
                "hint": "Seven letters starting with COUR — steady bravery rooted in trusting God."
            }
        ],
        "hasVirtueStones": false,
        "hasCouragePulse": false,
        "hasHeavyArmorSlowZones": false,
        "spriteHint": "Peek behind the tall shelter boulder along the western ravine cliff.",
        "hiddenSpritePos": {
            "x": -13.2,
            "y": 1.15,
            "z": -74,
            "hint": "Peek behind the tall shelter boulder along the western ravine cliff."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "West Ravine Ledge",
                "progressFrac": 0.28,
                "x": 0,
                "z": -36,
                "cue": "Pause behind shelter boulders as fear waves sweep past."
            },
            {
                "index": 2,
                "label": "Amphitheater Rim",
                "progressFrac": 0.62,
                "x": 0,
                "z": -88,
                "cue": "Keep your eyes on God’s strength, not noisy shadows."
            },
            {
                "index": 3,
                "label": "Elah Clearing Overlook",
                "progressFrac": 0.96,
                "x": 0,
                "z": -134,
                "cue": "Step down into the broad Elah Sunrise Clearing!"
            }
        ],
        "echoGates": [
            {
                "id": "david-4-1",
                "gateType": "hard_choice",
                "progressFrac": 0.24,
                "gateStyle": "stone_arch",
                "prompt": "How did David answer the loud intimidation?",
                "choices": [
                    "I come against you in the name of the Lord Almighty",
                    "I trained for years with royal bronze shields",
                    "Wait until my older brothers arrive on the ridge",
                    "Let us settle this dispute after sunset"
                ],
                "correctIndex": 0,
                "verseRef": "1 Sam 17:45",
                "echoLine": "David answered loud intimidation with calm confidence in God’s name.",
                "clueHint": "1 Samuel 17:45 — he stepped forward in the name of the Lord."
            },
            {
                "id": "david-4-2",
                "gateType": "word_bank",
                "progressFrac": 0.56,
                "gateStyle": "stone_arch",
                "prompt": "Complete 1 Samuel 17:47 from the word bank.",
                "blankSentence": "All those gathered here will know that it is not by sword or spear that the Lord _____.",
                "wordBank": [
                    "saves",
                    "travels",
                    "builds",
                    "watches",
                    "waits",
                    "speaks",
                    "marches",
                    "writes"
                ],
                "answerWord": "saves",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    1,
                    2,
                    6,
                    7
                ],
                "verseRef": "1 Sam 17:47",
                "echoLine": "The assembly learned that the Lord saves through faithful, humble hearts.",
                "clueHint": "Five-letter verb meaning rescues and delivers."
            },
            {
                "id": "david-4-3",
                "gateType": "letter_cipher",
                "progressFrac": 0.86,
                "gateStyle": "hinged_door",
                "prompt": "Spell the steady bravery David showed.",
                "cluePrompt": "Spell the seven-letter virtue of steady bravery grounded in trusting God.",
                "answerWord": "COURAGE",
                "decoyLetters": [
                    "I",
                    "L",
                    "N",
                    "S",
                    "T"
                ],
                "verseRef": "1 Sam 17:45–47",
                "echoLine": "Calm courage outlasts noisy fear and brings peace to the community.",
                "clueHint": "Starts with COUR and ends with AGE."
            }
        ],
        "skyStart": {
            "top": "#1E293B",
            "mid": "#475569",
            "bottom": "#F59E0B",
            "fogColor": "#3B3D52"
        },
        "skyEnd": {
            "top": "#312E81",
            "mid": "#D97706",
            "bottom": "#FDE68A",
            "fogColor": "#56433E"
        }
    },
    {
        "levelNum": 5,
        "title": "Elah Sunrise Clearing",
        "locationName": "Elah Sunrise Clearing",
        "zoneBadge": "Elah Clearing",
        "dioramaType": "david_valley_victory",
        "scriptureRef": "1 Sam 17:48–51",
        "challengeTier": "hard_pilot",
        "lifelinesPerLevel": 2,
        "wrongGatePenaltySeconds": 10,
        "wrongGateLockoutMs": 4000,
        "scrollPeekPenaltySeconds": 10,
        "hazardSpeedScale": 1.28,
        "hitInvulnSeconds": 0.85,
        "goalSummary": "Gather all 5 Virtue Stones, trigger 3 Courage Pulse rings to shatter the fear-shadow barrier, and solve an 8-Word Lock and Finale Letter Cipher.",
        "lanternCharges": 3,
        "timeLimitSeconds": 270,
        "parSeconds": 205,
        "goldTargetScore": 1580,
        "trailLengthUnits": 146,
        "hazardsCount": 3,
        "hazardTypes": [
            "shadow_wave",
            "shadow_wave",
            "wind_gust"
        ],
        "hazards": [
            {
                "id": "david5-h1",
                "type": "shadow_wave",
                "x": -1.5,
                "z": -28,
                "amp": 5,
                "speed": 1.52,
                "radius": 1.85
            },
            {
                "id": "david5-h2",
                "type": "shadow_wave",
                "x": 1.5,
                "z": -58,
                "amp": 5.2,
                "speed": 1.6,
                "radius": 1.9
            },
            {
                "id": "david5-h3",
                "type": "wind_gust",
                "x": 0,
                "z": -84,
                "amp": 5,
                "speed": 1.65,
                "radius": 1.85
            }
        ],
        "collectiblesCount": 5,
        "supplies": [
            {
                "key": "valley_stone_trust",
                "label": "Virtue Stone: Trust",
                "virtue": "Trust",
                "x": -4.4,
                "z": -16
            },
            {
                "key": "valley_stone_calm",
                "label": "Virtue Stone: Calm",
                "virtue": "Calm",
                "x": 4.4,
                "z": -34
            },
            {
                "key": "valley_stone_truth",
                "label": "Virtue Stone: Truth",
                "virtue": "Truth",
                "x": -4.4,
                "z": -50
            },
            {
                "key": "valley_stone_brave",
                "label": "Virtue Stone: Brave",
                "virtue": "Brave",
                "x": 4.4,
                "z": -68
            },
            {
                "key": "valley_stone_humble",
                "label": "Virtue Stone: Humble",
                "virtue": "Humble",
                "x": 0,
                "z": -82
            }
        ],
        "careStations": [
            {
                "id": "courage_ring_1",
                "label": "1. Channel Courage Pulse Ring I",
                "x": -4.8,
                "z": -98
            },
            {
                "id": "courage_ring_2",
                "label": "2. Channel Courage Pulse Ring II",
                "x": 4.8,
                "z": -110
            },
            {
                "id": "courage_ring_3",
                "label": "3. Shatter Fear-Shadow Barrier in Golden Light",
                "x": 0,
                "z": -120
            }
        ],
        "objectives": [
            {
                "id": "virtue_stones",
                "label": "Gather all 5 Virtue Stones across the valley",
                "targetType": "supply",
                "supplyIndex": 0
            },
            {
                "id": "gate1",
                "label": "Unlock Valley Approach 8-Word Lock",
                "targetType": "gate",
                "gateIndex": 0
            },
            {
                "id": "courage_rings",
                "label": "Trigger 3 Courage Pulse rings to shatter fear-shadow barrier",
                "targetType": "station"
            },
            {
                "id": "gate2",
                "label": "Solve Elah Sunrise Finale Letter Cipher",
                "targetType": "gate",
                "gateIndex": 1
            }
        ],
        "bonusRelics": [
            {
                "id": "david5-r1",
                "label": "Elah Dawn Crest",
                "x": 6.4,
                "z": -28
            },
            {
                "id": "david5-r2",
                "label": "Five-Stone Pouch Emblem",
                "x": -6.4,
                "z": -58
            },
            {
                "id": "david5-r3",
                "label": "Sunrise Peace Banner",
                "x": 6.2,
                "z": -84
            }
        ],
        "storyScroll": {
            "ref": "1 Samuel 17:48–51",
            "title": "Humble Trust & Victory in the Valley of Elah",
            "excerpt": "When the towering challenger moved closer, David ran quickly toward the line with steady trust in God rather than heavy armor. Reaching into his shepherd’s bag, he took out a single smooth stone and slung it cleanly—bringing an immediate end to days of paralyzing fear. Relief and joy swept across the Valley of Elah as God granted an unmistakable victory through one humble, faithful heart."
        },
        "clueStones": [
            {
                "id": "david5-cs1",
                "x": -8,
                "z": -50,
                "label": "Elah Approach Stone",
                "hint": "David stepped forward without sword or heavy armor, relying on five-letter steady trust in God."
            },
            {
                "id": "david5-cs2",
                "x": 8.2,
                "z": -106,
                "label": "Sunrise Banner Plaque",
                "hint": "Seven letters starting with VIC — joyful triumph won through humble faith."
            }
        ],
        "hasVirtueStones": true,
        "hasCouragePulse": true,
        "hasHeavyArmorSlowZones": false,
        "spriteHint": "Look beside the sunlit celebration tent along the eastern arena edge.",
        "hiddenSpritePos": {
            "x": 11.4,
            "y": 1.15,
            "z": -114,
            "hint": "Look beside the sunlit celebration tent along the eastern arena edge."
        },
        "checkpoints": [
            {
                "index": 1,
                "label": "Valley Approach",
                "progressFrac": 0.28,
                "x": 0,
                "z": -34,
                "cue": "Gather all 5 Virtue Stones as sunrise brightens the ridge."
            },
            {
                "index": 2,
                "label": "Courage Pulse Circle",
                "progressFrac": 0.68,
                "x": 0,
                "z": -94,
                "cue": "Trigger all 3 Courage Pulse rings to shatter the fear-shadow!"
            },
            {
                "index": 3,
                "label": "Elah Sunrise Arch",
                "progressFrac": 0.96,
                "x": 0,
                "z": -132,
                "cue": "Fear shattered in golden light — peace returns to the valley!"
            }
        ],
        "echoGates": [
            {
                "id": "david-5-1",
                "gateType": "word_bank",
                "progressFrac": 0.44,
                "gateStyle": "stone_arch",
                "prompt": "Complete the lesson of 1 Samuel 17:48–50.",
                "blankSentence": "David ran forward to meet the challenge with steady _____ in God.",
                "wordBank": [
                    "trust",
                    "armor",
                    "pride",
                    "haste",
                    "anger",
                    "gold",
                    "noise",
                    "doubt"
                ],
                "answerWord": "trust",
                "correctIndex": 0,
                "decoyEliminateIndices": [
                    1,
                    2,
                    5,
                    7
                ],
                "verseRef": "1 Sam 17:48–50",
                "echoLine": "Trusting God, David stepped forward calmly while fear gave way to hope.",
                "clueHint": "Five-letter virtue — also the very first of David’s five smooth stones."
            },
            {
                "id": "david-5-2",
                "gateType": "letter_cipher",
                "progressFrac": 0.88,
                "gateStyle": "hinged_door",
                "prompt": "Spell what humble faith brought the valley.",
                "cluePrompt": "Spell the seven-letter word for the joyful triumph God granted in the Valley of Elah.",
                "answerWord": "VICTORY",
                "decoyLetters": [
                    "A",
                    "E",
                    "L",
                    "N",
                    "S"
                ],
                "verseRef": "1 Sam 17:50–51",
                "echoLine": "Humble courage grounded in God lifts fear and unites the community.",
                "clueHint": "Starts with VIC and ends with ORY."
            }
        ],
        "skyStart": {
            "top": "#1E1B4B",
            "mid": "#C2410C",
            "bottom": "#FDBA74",
            "fogColor": "#4E3538"
        },
        "skyEnd": {
            "top": "#0284C7",
            "mid": "#F59E0B",
            "bottom": "#FEF9C3",
            "fogColor": "#8B7238"
        }
    }
]);

const FALLBACK_STORIES = Object.freeze({
    'journey-to-bethlehem': Object.freeze({
        slug: 'journey-to-bethlehem',
        playable: false,
        archived: true
    }),
    'good-samaritan': Object.freeze({
        slug: 'good-samaritan',
        icon: '🫒',
        title: 'The Good Samaritan',
        subtitle: 'Mercy on the Jericho Road',
        scriptureRef: 'Luke 10:25–37',
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: true,
        archived: false,
        mode: 'five_level',
        levelCount: 5,
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        levels: FALLBACK_SAMARITAN_LEVELS,
        template: 'escort_mercy',
        parSeconds: 185,
        requiredBeats: 3,
        sparkHook: 'On the Jericho road, mercy slows down to help a hurting neighbor.',
        goalSummary: 'Help the wounded neighbor across 5 unique worlds to the Roadside Inn',
        stepObjectives: Object.freeze([
            'Gather supplies in the Jerusalem market & shop',
            'Brave the rocky ravine, forest bridges & courtyard wings',
            'Care faithfully for your neighbor inside the Roadside Inn'
        ]),
        controlsHint: 'Walk with thumbstick or WASD/Arrows · Tap Action near levers, care stations & gates',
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
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: true,
        archived: false,
        mode: 'five_level',
        levelCount: 5,
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        levels: FALLBACK_LOST_SHEEP_LEVELS,
        template: 'search_shepherd',
        parSeconds: 185,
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
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: true,
        archived: false,
        mode: 'five_level',
        levelCount: 5,
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        levels: FALLBACK_LOAVES_AND_FISHES_LEVELS,
        template: 'gather_multiply',
        parSeconds: 195,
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
    }),
    'road-to-emmaus': Object.freeze({
        slug: 'road-to-emmaus',
        icon: '🔥',
        title: 'Road to Emmaus',
        subtitle: 'Hearts Burning on the Trail',
        scriptureRef: 'Luke 24:13–35',
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: true,
        archived: false,
        mode: 'five_level',
        levelCount: 5,
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        levels: FALLBACK_EMMAUS_LEVELS,
        template: 'escort_mercy',
        parSeconds: 195,
        requiredBeats: 3,
        sparkHook: "Walk an evening road where conversation and breaking bread rekindle hope.",
        goalSummary: 'Walk 5 unique Emmaus worlds with your companion from Jerusalem Gate to the Hearth & Table',
        stepObjectives: Object.freeze([
            'Gather travel clues at Jerusalem Outer Gate & Waystone Road',
            'Illuminate scrolls in Prophets’ Terrace & Dusk Crossroads',
            'Complete bread & cup hospitality stations at Emmaus Hearth & Table'
        ]),
        controlsHint: 'Walk with thumbstick or WASD/Arrows · Tap Action near levers, hospitality stations & gates',
        microCues: Object.freeze(["Gather travel clues at Jerusalem Gate.","Walk the dusty waystone road together.","Illuminate scrolls in the Prophets’ garden.","Invite the traveler at evening crossroads.","Break bread at Emmaus hearth and table."]),
        storyCardEcho: "Even when hope feels dim, Christ walks beside us and meets us at the table.",
        catechismEcho: "Listening to Scripture and breaking bread together mirrors the Word and Table of Sunday Mass.",
        fullStorySummary: Object.freeze(["Two discouraged friends walked seven miles from Jerusalem to Emmaus, talking through all they had witnessed.","A quiet stranger joined them on the trail and opened the Scriptures so their hearts burned with fresh hope.","When they invited him to stay for supper and he broke the bread, their eyes opened to recognize the risen Jesus."]),
        skyPalette: Object.freeze({"top":"#1E1B4B","mid":"#EA580C","bottom":"#FDE68A","fogColor":"#3B2340","fogDensity":0.014,"groundColor":"#6B5842","accentColor":"#FB923C"}),
        hiddenSpritePos: Object.freeze({"x":11.2,"y":1.15,"z":-118,"hint":"Peek near the warm stone hearth alcove along the eastern dining room wall."}),
        zones: Object.freeze([{"index":1,"label":"Jerusalem Gate","x":0,"z":-8,"cue":"Begin the evening walk."},{"index":2,"label":"Olive Crossroads","x":2,"z":-22,"cue":"Share the road in hope."},{"index":3,"label":"Emmaus Table","x":0,"z":-36,"cue":"Break bread together at dusk."}])
    }),
    'parable-of-the-sower': Object.freeze({
        slug: 'parable-of-the-sower',
        icon: '🌾',
        title: 'Parable of the Sower',
        subtitle: 'Seeds on Open Soil',
        scriptureRef: 'Matthew 13:1–23',
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: true,
        archived: false,
        mode: 'five_level',
        levelCount: 5,
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        levels: FALLBACK_SOWER_LEVELS,
        template: 'gather_multiply',
        parSeconds: 195,
        requiredBeats: 3,
        sparkHook: "Scatter generous seeds across sunlit fields and tend open, welcoming soil.",
        goalSummary: 'Tend 5 unique Sower worlds from the Lakeside Field Shed to the Good Soil Harvest Barn',
        stepObjectives: Object.freeze([
            'Gather tools in the Field Shed & protect seeds along Footpaths',
            'Cool Rocky Quarry terraces & prune tangled Thorn Patch wings',
            'Tend soil, seed, water & harvest stations inside Harvest Barn'
        ]),
        controlsHint: 'Walk with thumbstick or WASD/Arrows · Tap Action near levers, growth stations & gates',
        microCues: Object.freeze(["Gather seed tools inside the shed.","Protect seed markers along farm paths.","Cool rocky beds so deep roots grow.","Prune tangled thorns and skip worry coins.","Reap a golden harvest in the barn."]),
        storyCardEcho: "A listening, open heart lets God’s word take deep root and bear lasting fruit.",
        catechismEcho: "Nurturing daily prayer and kindness keeps our hearts open soil for God’s grace to grow.",
        fullStorySummary: Object.freeze(["Sitting by the lake, Jesus told a story about a farmer scattering seed generously across paths, rocky ground, thorns, and rich soil.","Some seeds struggled where roots could not grow deep or worries crowded them out.","The seed planted in good, receptive soil grew tall and yielded a harvest many times over."]),
        skyPalette: Object.freeze({"top":"#0284C7","mid":"#38BDF8","bottom":"#FEF3C7","fogColor":"#60A5FA","fogDensity":0.011,"groundColor":"#5F7D3E","accentColor":"#FACC15"}),
        hiddenSpritePos: Object.freeze({"x":11.4,"y":1.15,"z":-118,"hint":"Check the warm grain-bin alcove along the eastern Harvest Barn wall."}),
        zones: Object.freeze([{"index":1,"label":"Pathway Edge","x":-6,"z":-10,"cue":"Scatter seeds generously."},{"index":2,"label":"Terrace Garden","x":6,"z":-20,"cue":"Tend the sunlit garden."},{"index":3,"label":"Golden Harvest","x":0,"z":-30,"cue":"Celebrate the growing field."}])
    }),
    'daniels-steady-light': Object.freeze({
        slug: 'daniels-steady-light',
        icon: '🦁',
        title: "Daniel's Steady Light",
        subtitle: 'Courage Under the Stars',
        scriptureRef: 'Daniel 6',
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: true,
        archived: false,
        mode: 'five_level',
        levelCount: 5,
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        levels: FALLBACK_DANIEL_LEVELS,
        template: 'search_shepherd',
        parSeconds: 205,
        requiredBeats: 3,
        sparkHook: 'Keep a steady, peaceful light alive when courage is tested in the dark.',
        goalSummary: 'Walk 5 unique Daniel worlds from the Royal Scroll Courtroom to Dawn Watch & Stone Roll-Back',
        stepObjectives: Object.freeze([
            'Gather fair-stewardship seals & open Upper Window shutters',
            'Use Prayer Pulse golden peace rings to calm prowling shadow patrols',
            'Light stone den beacons, sunrise braziers & roll back the entrance stone'
        ]),
        controlsHint: 'Walk with thumbstick or WASD/Arrows · Tap Prayer Pulse to calm prowling shadows',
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
        skyPalette: Object.freeze({ top: '#0F172A', mid: '#312E81', bottom: '#F59E0B', fogColor: '#1E293B', fogDensity: 0.018, groundColor: '#52493F', accentColor: '#FBBF24' }),
        hiddenSpritePos: Object.freeze({ x: 11.4, y: 1.15, z: -114.0, hint: 'Peek beside the sunlit stone pillar on the eastern dawn veranda wall.' }),
        zones: Object.freeze([
            { index: 1, label: 'Courtyard Arch', x: 0, z: -8, cue: 'Hold steady in peace.' },
            { index: 2, label: 'Stone Chamber', x: -5, z: -22, cue: 'Trust the quiet light.' },
            { index: 3, label: 'Dawn Terrace', x: 0, z: -34, cue: 'Step into morning light.' }
        ])
    }),
    'david-smooth-stones': Object.freeze({
        slug: 'david-smooth-stones',
        icon: '🪨',
        title: 'David & the Smooth Stones',
        subtitle: 'Courage by the Brook',
        scriptureRef: '1 Samuel 17',
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: true,
        archived: false,
        mode: 'five_level',
        levelCount: 5,
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        levels: FALLBACK_DAVID_LEVELS,
        template: 'search_shepherd',
        parSeconds: 205,
        requiredBeats: 3,
        sparkHook: 'Gather five smooth stones by the brook and step forward with humble trust.',
        goalSummary: 'Walk 5 unique David worlds from Shepherd’s Pasture to Elah Sunrise Clearing',
        stepObjectives: Object.freeze([
            'Pack provisions in Shepherd’s Pasture & set aside heavy armor',
            'Gather 5 Virtue Stones (Trust, Calm, Truth, Brave, Humble) by the brook',
            'Shelter behind ridge boulders & channel Courage Pulse to shatter fear'
        ]),
        controlsHint: 'Walk with thumbstick or WASD/Arrows · Tap Courage Pulse to channel 5 Virtue Stones',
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
        skyPalette: Object.freeze({ top: '#0369A1', mid: '#0EA5E9', bottom: '#FDE68A', fogColor: '#3B6E8C', fogDensity: 0.012, groundColor: '#5C6F45', accentColor: '#38BDF8' }),
        hiddenSpritePos: Object.freeze({ x: 11.4, y: 1.15, z: -114.0, hint: 'Look beside the sunlit celebration tent along the eastern arena edge.' }),
        zones: Object.freeze([
            { index: 1, label: 'Valley Brook', x: 0, z: -8, cue: 'Gather smooth river stones.' },
            { index: 2, label: 'Shepherd Ridge', x: 5, z: -20, cue: 'Step forward with trust.' },
            { index: 3, label: 'Meadow Overlook', x: 0, z: -32, cue: 'Celebrate humble courage.' }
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

function hashStringSeed(str) {
    const s = String(str || 'ksr');
    let h = 2166136261;
    for (let i = 0; i < s.length; i += 1) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0) || 1;
}

function deterministicShuffleArray(items, seedInt, prevKey = '') {
    const arr = items.slice();
    if (arr.length <= 1) return arr;
    let state = ((Number(seedInt) || 1) >>> 0) || 1;
    const nextRand = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
    for (let i = arr.length - 1; i > 0; i -= 1) {
        const j = Math.floor(nextRand() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
    }
    if (prevKey && arr.join(',') === prevKey) {
        const first = arr.shift();
        arr.push(first);
    }
    return arr;
}

function computeClientLevelScore({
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
    const spriteBonus = spriteFound ? 200 : 0;
    const clueStoneBonus = clampedClueStones * 35;
    const scholarBonus = (isHardPilot && maxGates > 0 && clampedLifelines === 0 && clampedScrollPeeks === 0 && echoCount >= maxGates)
        ? 150
        : 0;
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
        totalScore: baseScore + timeBonus + echoBonus + streakBonus + comboBonus + relicBonus + zeroHitBonus + spriteBonus + clueStoneBonus + scholarBonus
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
    gateModalEl: null,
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
        lanternCharges: 3,
        maxLanternCharges: 3,
        comboMultiplier: 1,
        maxCombo: 1,
        bonusRelicsFound: 0,
        totalBonusRelics: 0,
        hitsTaken: 0,
        invulnTimer: 0,
        hitstopTimer: 0,
        leversPulled: 0,
        stationsCompleted: 0,
        activeObjectiveIndex: 0,
        leaderBestSeconds: null,
        leaderTopScore: 0,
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
        lastHudSecond: -1,
        lifelinesRemaining: 0,
        maxLifelines: 0,
        lifelinesUsed: 0,
        scrollPeeks: 0,
        clueStonesFound: 0,
        totalClueStones: 0,
        collectedClueHints: [],
        gateModalOpen: false,
        gateModal: null
    },

    isOpen() {
        return Boolean(this.isOpenFlag);
    },

    isFiveLevelMode() {
        return Boolean(this.story && this.story.mode === 'five_level' && this.activeLevel);
    },

    isHardPilotLevel() {
        return Boolean(
            (this.story && this.story.challengeTier === 'hard_pilot')
            || (this.activeLevel && this.activeLevel.challengeTier === 'hard_pilot')
        );
    },

    resolveStory(slug, providedStory) {
        const cleanSlug = String(slug || (providedStory && providedStory.slug) || 'good-samaritan').trim().toLowerCase();
        const fallback = FALLBACK_STORIES[cleanSlug] || FALLBACK_STORIES['good-samaritan'];
        if (fallback && fallback.archived) {
            return fallback;
        }
        if (providedStory && typeof providedStory === 'object') {
            if (providedStory.archived) {
                return { ...providedStory, playable: false, archived: true };
            }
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
            slug = opts.slug || (opts.story && opts.story.slug) || 'good-samaritan';
        }

        const story = this.resolveStory(slug, opts.story);
        if (!story || story.playable === false || story.archived === true) {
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
            if (this.gateModalEl) this.gateModalEl.innerHTML = '';
            if (this.cardEl) this.cardEl.innerHTML = '';
            if (this.overlayEl.parentNode) {
                this.overlayEl.parentNode.removeChild(this.overlayEl);
            }
            this.overlayEl = null;
            this.canvasHostEl = null;
            this.hudEl = null;
            this.sparkEl = null;
            this.gateModalEl = null;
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
        const maxCh = lv && Number.isFinite(Number(lv.lanternCharges)) ? Math.max(1, Number(lv.lanternCharges)) : 3;
        rs.lanternCharges = maxCh;
        rs.maxLanternCharges = maxCh;
        rs.comboMultiplier = 1;
        rs.maxCombo = 1;
        rs.bonusRelicsFound = 0;
        rs.totalBonusRelics = lv && Array.isArray(lv.bonusRelics) ? lv.bonusRelics.length : 0;
        rs.hitsTaken = 0;
        rs.invulnTimer = 0;
        rs.hitstopTimer = 0;
        rs.leversPulled = 0;
        rs.stationsCompleted = 0;
        rs.activeObjectiveIndex = 0;
        rs.leaderBestSeconds = lv && lv.bestSeconds !== undefined && lv.bestSeconds !== null
            ? Number(lv.bestSeconds)
            : null;
        rs.leaderTopScore = s && Number.isFinite(Number(s.topScore)) ? Math.max(0, Number(s.topScore)) : 0;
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
        rs.actionLabel = (lv && lv.hasPrayerPulse)
            ? 'Prayer Pulse'
            : ((lv && lv.hasCouragePulse)
                ? 'Courage Pulse'
                : (s && s.template === 'gather_multiply'
                    ? 'Share'
                    : (s && s.template === 'search_shepherd' ? 'Listen' : 'Guide')));
        rs.loavesCount = 5;
        rs.fishCount = 2;
        rs.fedClusters = 0;
        rs.totalClusters = 6;
        rs.leftoverBasketsCount = 0;
        rs.hasBasketCarry = Boolean(lv && lv.hasBasketCarry);
        rs.hasTwelveBasketsCounter = Boolean(lv && lv.hasTwelveBasketsCounter);
        rs.hasBleatBeacon = Boolean(lv && lv.hasBleatBeacon);
        rs.hasHearthBloom = Boolean(lv && lv.hasHearthBloom);
        rs.hearthBloomStep = 0;
        rs.hasGrowthStages = Boolean(lv && lv.hasGrowthStages);
        rs.growthStagesCompleted = 0;
        rs.hasPrayerPulse = Boolean(lv && lv.hasPrayerPulse);
        rs.prayerPulseCalmCount = 0;
        rs.hasVirtueStones = Boolean(lv && lv.hasVirtueStones);
        rs.virtueStonesCollected = 0;
        rs.virtueStonesLabels = [];
        rs.hasCouragePulse = Boolean(lv && lv.hasCouragePulse);
        rs.couragePulseRingsCompleted = 0;
        rs.fearShadowShattered = false;
        rs.companionLambJoined = Boolean(lv && lv.hasCompanionLamb);
        rs.companionJoined = Boolean(
            (lv && lv.hasCompanionTraveler)
            || (lv && s && s.slug === 'good-samaritan' && (lv.levelNum === 3 || lv.levelNum === 5))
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
        const isHard = Boolean((s && s.challengeTier === 'hard_pilot') || (lv && lv.challengeTier === 'hard_pilot'));
        const maxLife = isHard
            ? Math.max(0, Math.min(2, Number((lv && lv.lifelinesPerLevel) || (s && s.lifelinesPerLevel) || 2)))
            : 0;
        rs.maxLifelines = maxLife;
        rs.lifelinesRemaining = maxLife;
        rs.lifelinesUsed = 0;
        rs.scrollPeeks = 0;
        rs.clueStonesFound = 0;
        rs.totalClueStones = lv && Array.isArray(lv.clueStones) ? lv.clueStones.length : 0;
        rs.collectedClueHints = [];
        rs.gateModalOpen = false;
        rs.gateModal = null;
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
                <div class="ksr-gate-backdrop" data-ksr-gate-modal="1" hidden></div>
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
        this.gateModalEl = el.querySelector('[data-ksr-gate-modal]');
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
        if (this.cameraRig && typeof this.cameraRig.dispose === 'function') {
            try { this.cameraRig.dispose(); } catch (_err) {}
            this.cameraRig = null;
        }
        if (this.world && this.world.playerAvatarHandle && typeof this.world.playerAvatarHandle.dispose === 'function') {
            try { this.world.playerAvatarHandle.dispose(); } catch (_err) {}
            this.world.playerAvatarHandle = null;
        }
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
        const _createAvatar = typeof createActivePlayerAvatar === 'function'
            ? createActivePlayerAvatar
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createActivePlayerAvatar);
        const builtAvatar = typeof _createAvatar === 'function' ? _createAvatar(THREE, {
            avatarConfig: (this.options && (this.options.avatarConfig || this.options.avatar)) || null,
            displayName: (this.options && this.options.displayName) || 'Friend',
            castShadow: !isEco,
            receiveShadow: false,
            scale: 1.65,
            showNameTag: true
        }) : null;
        let savedAvatarConfig = builtAvatar ? builtAvatar.avatarConfig : null;
        let avatarParts = builtAvatar ? builtAvatar.avatarParts : null;
        if (builtAvatar && builtAvatar.group) {
            builtAvatar.group.position.set(0, 0.02, 0);
            playerGroup.add(builtAvatar.group);
            playerGroup.userData = playerGroup.userData || {};
            playerGroup.userData.appliedAvatarConfig = { ...savedAvatarConfig };
            playerGroup.userData.displayName = builtAvatar.displayName;
        } else {
            const avatarApi = typeof window !== 'undefined' ? window.KoinoniaAvatar : null;
            savedAvatarConfig = avatarApi && typeof avatarApi.sanitize === 'function'
                ? avatarApi.sanitize(this.options.avatarConfig || null)
                : (this.options.avatarConfig || { robeColor: 'ember-orange', hairStyle: 'short', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'none' });
            if (avatarApi && typeof avatarApi.buildAvatarParts === 'function') {
                avatarParts = avatarApi.buildAvatarParts(THREE, savedAvatarConfig, { castShadow: !isEco, receiveShadow: false, scale: 1.65 });
                avatarParts.position.set(0, 0.02, 0);
                playerGroup.add(avatarParts);
            } else {
                const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.25, 7), new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.78, flatShading: true }));
                cloak.position.y = 0.65;
                playerGroup.add(cloak);
            }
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
        return { playerGroup, avatarParts, playerAvatarHandle: builtAvatar || null, staffGroup, lanternLight, pulseRing };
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

        // Main-Map Camera Rig (smooth avatar follow, 360 drag-orbit, pinch/wheel zoom, camera-relative movement)
        const _createRig = typeof createMainMapCameraRig === 'function'
            ? createMainMapCameraRig
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createMainMapCameraRig);
        this.cameraRig = typeof _createRig === 'function' ? _createRig({
            canvas: this.renderer ? this.renderer.domElement : null,
            azimuth: 0,
            elevation: 0.58,
            radius: 13.6,
            minRadius: 7.0,
            maxRadius: 26.0,
            lookY: 1.15,
            followYOffset: 1.15
        }) : null;
        if (this.cameraRig) this.cameraRig.applyViewport(camera, window.innerWidth || 960, window.innerHeight || 540);

        // Main-Map crisp renderer & lighting polish
        const _applyLight = typeof applyMainMapLightingAndAtmosphere === 'function'
            ? applyMainMapLightingAndAtmosphere
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.applyMainMapLightingAndAtmosphere);
        if (typeof _applyLight === 'function') {
            _applyLight(THREE, null, this.renderer, {
                preset: isRestMode ? 'twilight' : 'golden',
                ecoGraphics: isEco,
                isRestMode,
                addFog: false,
                exposure: 1.1
            });
        }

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
            dioramaType: isFiveLevel && lv ? (lv.dioramaType || 'trail') : null,
            dioramaBuilderName: null,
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
            lastCheckpointPos: new THREE.Vector3(0, 0, 5.5),
            // Template-specific & diorama collections
            collectibles: [],
            bonusRelics: [],
            bridgeLevers: [],
            careStations: [],
            inns: [],
            goalMarker: null,
            dawnFlareMesh: null,
            companionGroup: null,
            emmausCompanionGroup: null,
            hearthBloomOrb: null,
            hearthBloomLight: null,
            hearthBloomLevel: 0,
            emmausSconces: [],
            lecternScrollMarkers: [],
            growthStagePlots: [],
            prayerPulseRing: null,
            prayerPulseAge: 99,
            couragePulseRing: null,
            couragePulseAge: 99,
            heavyArmorZones: [],
            shelterBoulders: [],
            distantShadowSilhouette: null,
            fearShadowBarrier: null,
            fearShadowBarrierMat: null,
            fearShadowShards: [],
            fearShadowShattered: false,
            fearShadowShatterAge: 99,
            detourGems: [],
            hazards: [],
            clueStones: [],
            echoGates: [],
            checkpointArches: [],
            sheepInstanced: null,
            sheepBaseData: [],
            lostSheepGroup: null,
            companionLambGroup: null,
            bleatBeaconRing: null,
            bleatBeaconOrigin: null,
            bleatBeaconAge: 0,
            basketCarryGroup: null,
            storehouseBasketClusters: [],
            chimeRing: null,
            chimeRingAge: 0,
            crowdClusters: [],
            orbitBreadGroup: null,
            twelveBasketsGroup: null,
            bounds: isFiveLevel
                ? { minX: -24, maxX: 24, minZ: 6 - trailLen - 8, maxZ: 12 }
                : { minX: -22, maxX: 22, minZ: -42, maxZ: 12 }
        };

        if (isFiveLevel) {
            this.populateFiveLevelDiorama(scene, world, story, lv, isEco);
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
        return this.populateFiveLevelDiorama(scene, world, story, lv, isEco);
    },

    populateFiveLevelDiorama(scene, world, story, lv, isEco) {
        const dType = lv && lv.dioramaType ? String(lv.dioramaType) : 'canyon_ambush';
        world.dioramaType = dType;
        switch (dType) {
        case 'market_shop_interior':
            this.buildMarketShopDiorama(scene, world, lv, isEco);
            break;
        case 'canyon_ambush':
            this.buildCanyonAmbushDiorama(scene, world, lv, isEco);
            break;
        case 'forest_bridge':
            this.buildForestBridgeDiorama(scene, world, lv, isEco);
            break;
        case 'courtyard_wings':
            this.buildCourtyardWingsDiorama(scene, world, lv, isEco);
            break;
        case 'inn_interior_finale':
            this.buildInnInteriorDiorama(scene, world, lv, isEco);
            break;
        default: {
            const buildCtx = {
                THREE,
                engine: this,
                scene,
                world,
                story,
                lv,
                isEco,
                getTrailCenterX,
                tmpDummy: _tmpDummy
            };
            const w1bFn = (typeof importedBuildWave1BDiorama === 'function' && importedBuildWave1BDiorama)
                || (typeof window !== 'undefined'
                    && window.KoinoniaStoryDioramasW1B
                    && typeof window.KoinoniaStoryDioramasW1B.buildWave1BDiorama === 'function'
                    && window.KoinoniaStoryDioramasW1B.buildWave1BDiorama)
                || null;
            const builtW1B = w1bFn ? w1bFn(dType, buildCtx) : false;
            let builtW2A = false;
            if (!builtW1B) {
                const w2aFn = (typeof importedBuildWave2ADiorama === 'function' && importedBuildWave2ADiorama)
                    || (typeof window !== 'undefined'
                        && window.KoinoniaStoryDioramasW2A
                        && typeof window.KoinoniaStoryDioramasW2A.buildWave2ADiorama === 'function'
                        && window.KoinoniaStoryDioramasW2A.buildWave2ADiorama)
                    || null;
                builtW2A = w2aFn ? w2aFn(dType, buildCtx) : false;
            }
            let builtW2B = false;
            if (!builtW1B && !builtW2A) {
                const w2bFn = (typeof importedBuildWave2BDiorama === 'function' && importedBuildWave2BDiorama)
                    || (typeof window !== 'undefined'
                        && window.KoinoniaStoryDioramasW2B
                        && typeof window.KoinoniaStoryDioramasW2B.buildWave2BDiorama === 'function'
                        && window.KoinoniaStoryDioramasW2B.buildWave2BDiorama)
                    || null;
                builtW2B = w2bFn ? w2bFn(dType, buildCtx) : false;
            }
            if (!builtW1B && !builtW2A && !builtW2B) {
                this.buildCanyonAmbushDiorama(scene, world, lv, isEco);
            }
            break;
        }
        }
        this.buildDioramaClueStones(scene, world, lv);
        this.updateActiveObjectiveTarget(world);
    },

    buildDioramaClueStones(scene, world, lv) {
        const stones = Array.isArray(lv && lv.clueStones) ? lv.clueStones : [];
        if (stones.length === 0) return;
        const plinthMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 });
        const crystalMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.58,
            roughness: 0.25,
            metalness: 0.35
        });
        const haloMat = new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        for (let i = 0; i < stones.length; i += 1) {
            const cs = stones[i];
            const grp = new THREE.Group();
            grp.name = `diorama-clue-stone-${i}`;
            const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.72, 7), plinthMat);
            plinth.position.y = 0.36;
            const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), crystalMat);
            crystal.position.y = 1.24;
            crystal.scale.set(0.82, 1.38, 0.82);
            const ring = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.96, 20), haloMat);
            ring.rotation.x = -Math.PI / 2;
            ring.position.y = 0.1;
            grp.add(plinth, crystal, ring);
            grp.position.set(cs.x, 0, cs.z);
            scene.add(grp);
            world.clueStones.push({
                id: cs.id || `clue-${i}`,
                label: cs.label || `Clue Stone ${i + 1}`,
                hint: cs.hint || '',
                group: grp,
                crystal,
                ring,
                collected: false,
                x: cs.x,
                z: cs.z
            });
        }
    },

    buildDioramaCompanion(scene, world, x, z) {
        const companion = new THREE.Group();
        companion.name = 'diorama-companion';
        const compRobe = new THREE.Mesh(
            new THREE.ConeGeometry(0.42, 1.18, 7),
            new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78, flatShading: true })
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
        companion.position.set(x, 0, z);
        scene.add(companion);
        world.companionGroup = companion;
        return companion;
    },

    buildDioramaSpriteAlcove(scene, world, lv, pillarHex = 0xb45309) {
        const sp = lv && lv.hiddenSpritePos ? lv.hiddenSpritePos : { x: 12, y: 1.15, z: -48 };
        if (world.spriteGroup) {
            world.spriteGroup.position.set(sp.x, sp.y || 1.15, sp.z);
        }
        const alcoveGroup = new THREE.Group();
        alcoveGroup.name = 'diorama-sprite-alcove';
        alcoveGroup.position.set(sp.x, 0, sp.z);
        const pillarMat = new THREE.MeshStandardMaterial({ color: pillarHex, roughness: 0.86 });
        const leftPil = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.4, 7), pillarMat);
        leftPil.position.set(-1.55, 1.2, -0.75);
        const rightPil = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.4, 7), pillarMat);
        rightPil.position.set(1.55, 1.2, -0.75);
        const alcoveGlow = new THREE.Mesh(
            new THREE.RingGeometry(1.3, 1.95, 24),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.44, side: THREE.DoubleSide, depthWrite: false })
        );
        alcoveGlow.rotation.x = -Math.PI / 2;
        alcoveGlow.position.y = 0.08;
        alcoveGroup.add(leftPil, rightPil, alcoveGlow);
        scene.add(alcoveGroup);
    },

    buildDioramaCheckpoints(scene, world, lv, archHex = 0xf59e0b) {
        const checkpoints = Array.isArray(lv && lv.checkpoints) ? lv.checkpoints : [];
        for (let i = 0; i < Math.min(2, checkpoints.length); i += 1) {
            const cp = checkpoints[i];
            const z = Number.isFinite(Number(cp.z)) ? Number(cp.z) : (6 - world.trailLen * (cp.progressFrac || (i === 0 ? 0.30 : 0.65)));
            const cx = Number.isFinite(Number(cp.x)) ? Number(cp.x) : 0;
            const arch = new THREE.Group();
            const archMat = new THREE.MeshStandardMaterial({
                color: archHex,
                emissive: 0xd97706,
                emissiveIntensity: 0.32,
                roughness: 0.52
            });
            const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 3.2, 8), archMat);
            pL.position.set(-3.4, 1.6, 0);
            const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 3.2, 8), archMat);
            pR.position.set(3.4, 1.6, 0);
            const topBar = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.26, 0.3), archMat);
            topBar.position.set(0, 3.2, 0);
            arch.add(pL, pR, topBar);
            arch.position.set(cx, 0, z);
            scene.add(arch);
            world.checkpointArches.push({ index: i + 1, group: arch, mat: archMat, x: cx, z, reached: false, cue: cp.cue });
        }
    },

    buildPhysicalEchoGates(scene, world, lv, getCenterXFn) {
        const laneColors = [0xf59e0b, 0x38bdf8, 0x34d399];
        const gates = Array.isArray(lv && lv.echoGates) ? lv.echoGates : [];
        for (let i = 0; i < gates.length; i += 1) {
            const g = gates[i];
            const z = Number.isFinite(Number(g.z)) ? Number(g.z) : (6 - world.trailLen * (g.progressFrac || 0.55));
            const cx = typeof getCenterXFn === 'function' ? getCenterXFn(z) : 0;
            const choiceCount = Math.max(2, Math.min(3, Array.isArray(g.choices) ? g.choices.length : 2));
            const laneWidth = 3.2;
            const totalW = choiceCount * laneWidth;
            const gateStyle = g.gateStyle || 'hinged_door';

            const gateGroup = new THREE.Group();
            gateGroup.name = `physical-echo-gate-${i}`;
            gateGroup.position.set(cx, 0, z);

            // Outer stone/timber frame
            const frameMat = new THREE.MeshStandardMaterial({ color: 0x78593c, roughness: 0.85 });
            const outerL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.1, 0.7), frameMat);
            outerL.position.set(-totalW / 2 - 0.35, 2.05, 0);
            const outerR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.1, 0.7), frameMat);
            outerR.position.set(totalW / 2 + 0.35, 2.05, 0);
            const archTop = new THREE.Mesh(new THREE.BoxGeometry(totalW + 1.3, 0.52, 0.75), frameMat);
            archTop.position.set(0, 4.15, 0);
            gateGroup.add(outerL, outerR, archTop);

            // Physical barrier doors / drawbridge that animate smoothly open when solved!
            const doorMat = new THREE.MeshStandardMaterial({
                color: gateStyle === 'drawbridge' ? 0x92400e : (gateStyle === 'stone_arch' ? 0x64748b : 0x7c4a22),
                emissive: 0x451a03,
                emissiveIntensity: 0.2,
                roughness: 0.72
            });
            const doorHalfW = totalW * 0.48;
            let doorLeftPivot = null;
            let doorRightPivot = null;
            let drawbridgePivot = null;
            let rollingStonePivot = null;
            let rollingStoneDisc = null;
            const rollingDistance = totalW * 0.96;

            if (gateStyle === 'drawbridge') {
                drawbridgePivot = new THREE.Group();
                drawbridgePivot.position.set(0, 0.15, 0);
                const plank = new THREE.Mesh(new THREE.BoxGeometry(totalW * 0.94, 3.1, 0.24), doorMat);
                plank.position.set(0, 1.55, 0);
                drawbridgePivot.add(plank);
                drawbridgePivot.rotation.x = 0; // Upright closed -> lowers to -Math.PI/2 flat bridge
                gateGroup.add(drawbridgePivot);
            } else if (gateStyle === 'rolling_stone') {
                rollingStonePivot = new THREE.Group();
                rollingStonePivot.name = 'daniel-rolling-seal-stone';
                rollingStonePivot.position.set(0, 1.85, 0);
                rollingStoneDisc = new THREE.Mesh(
                    new THREE.CylinderGeometry(totalW * 0.48, totalW * 0.48, 0.52, 16),
                    new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 })
                );
                rollingStoneDisc.rotation.x = Math.PI / 2;
                rollingStonePivot.add(rollingStoneDisc);
                gateGroup.add(rollingStonePivot);
            } else {
                doorLeftPivot = new THREE.Group();
                doorLeftPivot.position.set(-totalW / 2, 0, 0);
                const leafL = new THREE.Mesh(new THREE.BoxGeometry(doorHalfW, 3.2, 0.22), doorMat);
                leafL.position.set(doorHalfW / 2, 1.6, 0);
                doorLeftPivot.add(leafL);
                gateGroup.add(doorLeftPivot);

                doorRightPivot = new THREE.Group();
                doorRightPivot.position.set(totalW / 2, 0, 0);
                const leafR = new THREE.Mesh(new THREE.BoxGeometry(doorHalfW, 3.2, 0.22), doorMat);
                leafR.position.set(-doorHalfW / 2, 1.6, 0);
                doorRightPivot.add(leafR);
                gateGroup.add(doorRightPivot);
            }

            // Lane markers in front of the physical door
            const laneMeshes = [];
            for (let cIdx = 0; cIdx < choiceCount; cIdx += 1) {
                const lx = -totalW / 2 + laneWidth * (cIdx + 0.5);
                const lColor = laneColors[cIdx % laneColors.length];
                const lMat = new THREE.MeshStandardMaterial({
                    color: lColor,
                    emissive: lColor,
                    emissiveIntensity: 0.45,
                    roughness: 0.38
                });
                const beaconPost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 2.3, 7), lMat);
                beaconPost.position.set(lx, 1.15, 1.15);
                const strip = new THREE.Mesh(
                    new THREE.BoxGeometry(laneWidth * 0.78, 0.08, 1.5),
                    new THREE.MeshBasicMaterial({ color: lColor, transparent: true, opacity: 0.62 })
                );
                strip.position.set(lx, 0.08, 1.25);
                gateGroup.add(beaconPost, strip);
                laneMeshes.push({ lMat, strip, lx });
            }

            // Stepping stones leading forward through the doorway (light up when gate opens!)
            const steppingStones = [];
            for (let sIdx = 0; sIdx < 4; sIdx += 1) {
                const stMat = new THREE.MeshStandardMaterial({
                    color: 0x94a3b8,
                    emissive: 0xfde047,
                    emissiveIntensity: 0.08,
                    roughness: 0.75
                });
                const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.65, 0.12, 8), stMat);
                stone.position.set((sIdx % 2 === 0 ? -0.55 : 0.55), 0.07, -1.2 - sIdx * 1.45);
                gateGroup.add(stone);
                steppingStones.push({ mesh: stone, mat: stMat });
            }

            const flareRing = new THREE.Mesh(
                new THREE.RingGeometry(1.2, 2.3, 24),
                new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
            );
            flareRing.rotation.x = -Math.PI / 2;
            flareRing.position.set(0, 0.16, 0.6);
            gateGroup.add(flareRing);

            scene.add(gateGroup);
            world.echoGates.push({
                index: i,
                data: g,
                gateStyle,
                group: gateGroup,
                doorLeftPivot,
                doorRightPivot,
                drawbridgePivot,
                rollingStonePivot,
                rollingStoneDisc,
                rollingDistance,
                doorMat,
                steppingStones,
                laneMeshes,
                flareRing,
                flareAge: 99,
                x: cx,
                z,
                halfWidth: totalW / 2 + 0.4,
                laneWidth,
                choiceCount,
                blockerActive: true,
                opening: false,
                openProgress: 0,
                cleared: false,
                hadWrongAttempt: false,
                modalDismissCooldown: 0
            });
        }
    },

    buildDioramaHazards(scene, world, lv) {
        const list = Array.isArray(lv && lv.hazards) && lv.hazards.length > 0
            ? lv.hazards
            : [];
        const fallbackTypes = Array.isArray(lv && lv.hazardTypes) && lv.hazardTypes.length > 0
            ? lv.hazardTypes
            : ['wind_gust'];
        const count = list.length > 0 ? list.length : Math.max(1, Number(lv && lv.hazardsCount) || fallbackTypes.length);

        for (let i = 0; i < count; i += 1) {
            const spec = list[i] || null;
            const hType = (spec && spec.type) || fallbackTypes[i % fallbackTypes.length];
            const frac = 0.20 + ((i + 0.5) / count) * 0.64;
            const z = spec && Number.isFinite(Number(spec.z)) ? Number(spec.z) : (6 - world.trailLen * frac);
            const cx = spec && Number.isFinite(Number(spec.x)) ? Number(spec.x) : 0;
            const hGroup = new THREE.Group();
            let radius = (spec && Number(spec.radius)) || 1.7;

            let peaceRing = null;
            if (hType === 'watch_beam') {
                const tower = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.28, 0.38, 3.8, 7),
                    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 })
                );
                tower.position.set(0, 1.9, 0);
                const beam = new THREE.Mesh(
                    new THREE.BoxGeometry(6.2, 0.25, 0.95),
                    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.58 })
                );
                beam.position.set(0, 0.35, 0);
                hGroup.add(tower, beam);
                radius = (spec && Number(spec.radius)) || 2.05;
            } else if (hType === 'shadow_lion') {
                // Youth-safe stylized prowling shadow-lion silhouette + golden peace ring when calmed
                const bodyMat = new THREE.MeshStandardMaterial({
                    color: 0x1e1b4b,
                    emissive: 0x4338ca,
                    emissiveIntensity: 0.36,
                    roughness: 0.72
                });
                const maneMat = new THREE.MeshStandardMaterial({
                    color: 0x4338ca,
                    emissive: 0x6366f1,
                    emissiveIntensity: 0.42,
                    roughness: 0.65
                });
                const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 1.85), bodyMat);
                body.position.y = 0.78;
                const mane = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), maneMat);
                mane.position.set(0, 1.05, 0.88);
                peaceRing = new THREE.Mesh(
                    new THREE.RingGeometry(1.35, 1.95, 24),
                    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.82, side: THREE.DoubleSide })
                );
                peaceRing.rotation.x = -Math.PI / 2;
                peaceRing.position.y = 0.14;
                peaceRing.visible = false;
                hGroup.add(body, mane, peaceRing);
                radius = (spec && Number(spec.radius)) || 1.9;
            } else if (hType === 'shadow_wave') {
                const wave = new THREE.Mesh(
                    new THREE.TorusGeometry(1.45, 0.3, 8, 20),
                    new THREE.MeshBasicMaterial({ color: 0x6366f1, transparent: true, opacity: 0.64 })
                );
                wave.rotation.x = Math.PI / 2;
                wave.position.y = 0.72;
                const core = new THREE.Mesh(
                    new THREE.OctahedronGeometry(0.55, 0),
                    new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.76 })
                );
                core.position.y = 1.1;
                hGroup.add(wave, core);
                radius = (spec && Number(spec.radius)) || 1.85;
            } else {
                const swirl = new THREE.Mesh(
                    new THREE.TorusGeometry(1.3, 0.24, 7, 18),
                    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.56 })
                );
                swirl.rotation.x = Math.PI / 2;
                swirl.position.y = 0.85;
                const gustCone = new THREE.Mesh(
                    new THREE.ConeGeometry(0.85, 2.0, 8),
                    new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.42 })
                );
                gustCone.position.y = 1.1;
                hGroup.add(swirl, gustCone);
            }

            hGroup.position.set(cx, 0, z);
            scene.add(hGroup);
            const speedScale = Number(lv && lv.hazardSpeedScale)
                || Number(this.story && this.story.hazardSpeedScale)
                || 1.0;
            const baseSpeed = (spec && Number(spec.speed)) || (1.2 + (lv ? lv.levelNum : 1) * 0.14);
            world.hazards.push({
                type: hType,
                group: hGroup,
                baseX: cx,
                z,
                amp: (spec && Number(spec.amp)) || (hType === 'watch_beam' ? 3.2 : 4.2),
                speed: baseSpeed * speedScale,
                phase: i * 1.6,
                radius,
                freezeTimer: 0,
                peaceRing
            });
        }
    },

    buildDioramaBonusRelics(scene, world, lv) {
        const relics = Array.isArray(lv && lv.bonusRelics) ? lv.bonusRelics : [];
        const relicMat = new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0xd97706,
            emissiveIntensity: 0.72,
            roughness: 0.25,
            metalness: 0.4
        });
        for (let i = 0; i < relics.length; i += 1) {
            const r = relics[i];
            const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), relicMat);
            mesh.position.set(r.x, 1.05, r.z);
            mesh.scale.set(0.85, 1.35, 0.85);
            scene.add(mesh);
            world.bonusRelics.push({
                id: r.id || `relic-${i}`,
                label: r.label || 'Bonus Relic',
                mesh,
                collected: false,
                x: r.x,
                z: r.z
            });
        }
    },

    // =========================================================================
    // DIORAMA 1: JERUSALEM MARKET & HERBALIST SHOP (market_shop_interior)
    // =========================================================================
    buildMarketShopDiorama(scene, world, lv, isEco) {
        world.dioramaBuilderName = 'buildMarketShopDiorama';
        const goalZ = -96;
        world.goalZ = goalZ;
        world.goalX = 0;
        world.bounds = { minX: -16, maxX: 16, minZ: goalZ - 8, maxZ: 11 };

        // Cobblestone market street (InstancedMesh)
        const slabCount = 42;
        const slabGeo = new THREE.BoxGeometry(8.6, 0.12, 2.5);
        const slabMat = new THREE.MeshStandardMaterial({ color: 0xb99d7c, roughness: 0.92 });
        const street = new THREE.InstancedMesh(slabGeo, slabMat, slabCount);
        for (let i = 0; i < slabCount; i += 1) {
            _tmpDummy.position.set(0, 0.05, 8 - i * 2.6);
            _tmpDummy.rotation.set(0, 0, 0);
            _tmpDummy.scale.set(1, 1, 1);
            _tmpDummy.updateMatrix();
            street.setMatrixAt(i, _tmpDummy.matrix);
        }
        street.instanceMatrix.needsUpdate = true;
        scene.add(street);

        // Instanced market stalls with wooden frames & colorful fabric awnings
        const stallSpots = [
            [-7.2, -6], [-7.2, -16], [-7.2, -26], [-7.2, -38], [-7.2, -52], [-7.2, -64],
            [7.2, -6], [7.2, -18], [7.2, -62]
        ];
        const postGeo = new THREE.BoxGeometry(2.6, 2.4, 2.2);
        const postMat = new THREE.MeshStandardMaterial({ color: 0x7c4a22, roughness: 0.88 });
        const awningGeo = new THREE.BoxGeometry(3.1, 0.25, 2.7);
        const awningMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72 });
        const stalls = new THREE.InstancedMesh(postGeo, postMat, stallSpots.length);
        const awnings = new THREE.InstancedMesh(awningGeo, awningMat, stallSpots.length);
        const awningColors = [0xd97706, 0xb91c1c, 0x0284c7, 0x15803d, 0x9333ea];
        const tmpCol = new THREE.Color();
        for (let i = 0; i < stallSpots.length; i += 1) {
            const [sx, sz] = stallSpots[i];
            _tmpDummy.position.set(sx, 1.2, sz);
            _tmpDummy.rotation.set(0, 0, 0);
            _tmpDummy.scale.set(1, 1, 1);
            _tmpDummy.updateMatrix();
            stalls.setMatrixAt(i, _tmpDummy.matrix);

            _tmpDummy.position.set(sx, 2.55, sz);
            _tmpDummy.rotation.set(0, 0, sx < 0 ? -0.14 : 0.14);
            _tmpDummy.updateMatrix();
            awnings.setMatrixAt(i, _tmpDummy.matrix);
            tmpCol.setHex(awningColors[i % awningColors.length]);
            awnings.setColorAt(i, tmpCol);
        }
        stalls.instanceMatrix.needsUpdate = true;
        awnings.instanceMatrix.needsUpdate = true;
        if (awnings.instanceColor) awnings.instanceColor.needsUpdate = true;
        scene.add(stalls, awnings);

        // Walled Herbalist Shop Interior (east side x = 3..14, z = -33..-51) with cut-away front wall
        const shopGroup = new THREE.Group();
        shopGroup.name = 'herbalist-shop-interior';
        const floorMat = new THREE.MeshStandardMaterial({ color: 0x8b5e34, roughness: 0.85 });
        const shopFloor = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.16, 17.5), floorMat);
        shopFloor.position.set(8.6, 0.08, -42.0);
        shopGroup.add(shopFloor);

        const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6d5b8, roughness: 0.9 });
        const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.2, 17.5), wallMat);
        backWall.position.set(14.2, 1.6, -42.0);
        const northWall = new THREE.Mesh(new THREE.BoxGeometry(11.4, 3.2, 0.45), wallMat);
        northWall.position.set(8.6, 1.6, -50.6);
        // Low cut-away front parapet for clean mobile camera sightlines
        const southCutaway = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.72, 0.42), wallMat);
        southCutaway.position.set(8.6, 0.36, -33.4);
        shopGroup.add(backWall, northWall, southCutaway);

        // Apothecary counter & shelves inside the shop
        const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.82 });
        const counter = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 5.4), woodMat);
        counter.position.set(10.2, 0.55, -40.5);
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.4, 6.2), woodMat);
        shelf.position.set(13.5, 1.2, -39.5);
        shopGroup.add(counter, shelf);

        if (!isEco) {
            const shopLight = new THREE.PointLight(0xfde68a, 2.4, 16);
            shopLight.position.set(8.6, 2.9, -41.5);
            shopGroup.add(shopLight);
        }
        scene.add(shopGroup);

        // Supply items (Olive Oil Flask, Linen Bandages, Water Skin)
        const supplySpecs = Array.isArray(lv.supplies) && lv.supplies.length > 0
            ? lv.supplies
            : [{ key: 'oil_flask', label: 'Olive Oil Flask', x: -5.2, z: -16 }, { key: 'bandages', label: 'Linen Bandages', x: 6.4, z: -38 }, { key: 'water_skin', label: 'Cool Water Skin', x: 4.8, z: -45.5 }];
        const supplyColors = [0xf59e0b, 0xf8fafc, 0x38bdf8];
        for (let i = 0; i < supplySpecs.length; i += 1) {
            const sp = supplySpecs[i];
            const mat = new THREE.MeshStandardMaterial({
                color: supplyColors[i % supplyColors.length],
                emissive: supplyColors[i % supplyColors.length],
                emissiveIntensity: 0.55,
                roughness: 0.35
            });
            const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.44, 0), mat);
            mesh.position.set(sp.x, 0.96, sp.z);
            scene.add(mesh);
            world.collectibles.push({ mesh, collected: false, x: sp.x, z: sp.z, key: sp.key, label: sp.label });
        }

        // Jerusalem City Gate Exit Sanctuary at goalZ
        const cityGate = new THREE.Group();
        cityGate.position.set(0, 0, goalZ);
        const stoneMat = new THREE.MeshStandardMaterial({ color: 0xc4a484, roughness: 0.9 });
        const towerL = new THREE.Mesh(new THREE.BoxGeometry(3.4, 5.2, 3.6), stoneMat);
        towerL.position.set(-5.2, 2.6, 0);
        const towerR = new THREE.Mesh(new THREE.BoxGeometry(3.4, 5.2, 3.6), stoneMat);
        towerR.position.set(5.2, 2.6, 0);
        const gateBridge = new THREE.Mesh(new THREE.BoxGeometry(13.8, 1.2, 3.2), stoneMat);
        gateBridge.position.set(0, 4.6, 0);
        const goalRing = new THREE.Mesh(
            new THREE.RingGeometry(2.5, 3.3, 28),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
        );
        goalRing.rotation.x = -Math.PI / 2;
        goalRing.position.set(0, 0.1, 1.5);
        cityGate.add(towerL, towerR, gateBridge, goalRing);
        scene.add(cityGate);
        world.goalMarker = cityGate;

        this.buildDioramaSpriteAlcove(scene, world, lv, 0x92400e);
        this.buildDioramaCheckpoints(scene, world, lv, 0xd97706);
        this.buildPhysicalEchoGates(scene, world, lv, () => 0);
        this.buildDioramaHazards(scene, world, lv);
        this.buildDioramaBonusRelics(scene, world, lv);
    },

    // =========================================================================
    // DIORAMA 2: JERICHO ROCKY RAVINE (canyon_ambush)
    // =========================================================================
    buildCanyonAmbushDiorama(scene, world, lv, isEco) {
        world.dioramaBuilderName = 'buildCanyonAmbushDiorama';
        const trailLen = world.trailLen;
        const curveSeed = world.curveSeed;
        const goalZ = 6 - trailLen;
        world.goalZ = goalZ;
        world.goalX = getTrailCenterX(goalZ, trailLen, curveSeed);
        world.bounds = { minX: -22, maxX: 22, minZ: goalZ - 8, maxZ: 12 };

        // Switchback canyon road slabs (InstancedMesh)
        const slabStep = 2.6;
        const slabCount = Math.ceil(trailLen / slabStep) + 3;
        const slabGeo = new THREE.BoxGeometry(5.8, 0.12, 3.2);
        const slabMat = new THREE.MeshStandardMaterial({ color: 0xc28b5a, roughness: 0.94 });
        const road = new THREE.InstancedMesh(slabGeo, slabMat, slabCount);
        for (let i = 0; i < slabCount; i += 1) {
            const z = 7 - i * slabStep;
            const cx = getTrailCenterX(z, trailLen, curveSeed);
            const nextCx = getTrailCenterX(z - slabStep, trailLen, curveSeed);
            _tmpDummy.position.set(cx, 0.05, z);
            _tmpDummy.rotation.set(0, Math.atan2(nextCx - cx, -slabStep), 0);
            _tmpDummy.scale.set(1, 1, 1);
            _tmpDummy.updateMatrix();
            road.setMatrixAt(i, _tmpDummy.matrix);
        }
        road.instanceMatrix.needsUpdate = true;
        scene.add(road);

        // Terraced sandstone cliff walls (InstancedMesh stepped mesas)
        const mesaCount = isEco ? 32 : 56;
        const mesaGeo = new THREE.BoxGeometry(4.4, 3.6, 5.2);
        const mesaMat = new THREE.MeshStandardMaterial({ color: 0xa15532, roughness: 0.94, flatShading: true });
        const mesas = new THREE.InstancedMesh(mesaGeo, mesaMat, mesaCount);
        for (let i = 0; i < mesaCount; i += 1) {
            const frac = (i + 0.5) / mesaCount;
            const z = 5 - frac * trailLen;
            const side = i % 2 === 0 ? -1 : 1;
            const cx = getTrailCenterX(z, trailLen, curveSeed);
            const tier = (i % 3) + 1;
            _tmpDummy.position.set(cx + side * (7.8 + tier * 2.1), tier * 1.15, z);
            _tmpDummy.rotation.set(0, (i % 4) * 0.18, 0);
            _tmpDummy.scale.set(1.0 + (i % 2) * 0.35, 0.8 + tier * 0.35, 1.1);
            _tmpDummy.updateMatrix();
            mesas.setMatrixAt(i, _tmpDummy.matrix);
        }
        mesas.instanceMatrix.needsUpdate = true;
        scene.add(mesas);

        // Broken stone canyon arches framing switchbacks
        const archFracs = [0.22, 0.52, 0.84];
        const archStoneMat = new THREE.MeshStandardMaterial({ color: 0xb97a56, roughness: 0.9 });
        for (let i = 0; i < archFracs.length; i += 1) {
            const z = 6 - trailLen * archFracs[i];
            const cx = getTrailCenterX(z, trailLen, curveSeed);
            const archG = new THREE.Group();
            archG.position.set(cx, 0, z);
            const pL = new THREE.Mesh(new THREE.BoxGeometry(1.2, 4.4, 1.2), archStoneMat);
            pL.position.set(-4.6, 2.2, 0);
            const pR = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.6, 1.2), archStoneMat);
            pR.position.set(4.6, 1.8, 0);
            const lintel = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.85, 1.1), archStoneMat);
            lintel.position.set(-0.6, 4.3, 0);
            lintel.rotation.z = -0.06;
            archG.add(pL, pR, lintel);
            scene.add(archG);
        }

        // Supplies along switchbacks
        const itemCount = Math.max(4, Number(lv.collectiblesCount) || 4);
        const itemMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6, roughness: 0.3 });
        for (let i = 0; i < itemCount; i += 1) {
            const frac = 0.14 + (i / itemCount) * 0.72;
            const z = 6 - trailLen * frac;
            const x = getTrailCenterX(z, trailLen, curveSeed) + (i % 2 === 0 ? -1.8 : 1.8);
            const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), itemMat);
            mesh.position.set(x, 0.92, z);
            scene.add(mesh);
            world.collectibles.push({ mesh, collected: false, x, z });
        }

        // Tempting purple decoy shortcut coins
        const gemMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
        const detFracs = [0.26, 0.56, 0.74];
        for (let i = 0; i < detFracs.length; i += 1) {
            const z = 6 - trailLen * detFracs[i];
            const x = getTrailCenterX(z, trailLen, curveSeed) + (i % 2 === 0 ? 6.6 : -6.6);
            const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), gemMat);
            gem.position.set(x, 0.95, z);
            scene.add(gem);
            world.detourGems.push({ mesh: gem, collected: false, x, z });
        }

        // Wounded traveler waiting at the ravine overlook goal
        this.buildDioramaCompanion(scene, world, world.goalX + 1.4, goalZ + 1.6);

        const goal = new THREE.Group();
        goal.position.set(world.goalX, 0, goalZ);
        const cairn = new THREE.Mesh(
            new THREE.DodecahedronGeometry(1.6, 0),
            new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85, flatShading: true })
        );
        cairn.position.set(-2.4, 1.2, -1.2);
        const goalRing = new THREE.Mesh(
            new THREE.RingGeometry(2.6, 3.4, 28),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
        );
        goalRing.rotation.x = -Math.PI / 2;
        goalRing.position.set(0, 0.09, 1.2);
        goal.add(cairn, goalRing);
        scene.add(goal);
        world.goalMarker = goal;

        this.buildDioramaSpriteAlcove(scene, world, lv, 0xb45309);
        this.buildDioramaCheckpoints(scene, world, lv, 0xf59e0b);
        this.buildPhysicalEchoGates(scene, world, lv, (z) => getTrailCenterX(z, trailLen, curveSeed));
        this.buildDioramaHazards(scene, world, lv);
        this.buildDioramaBonusRelics(scene, world, lv);
    },

    // =========================================================================
    // DIORAMA 3: BRIAR FOREST & BROKEN BRIDGE (forest_bridge)
    // =========================================================================
    buildForestBridgeDiorama(scene, world, lv, isEco) {
        world.dioramaBuilderName = 'buildForestBridgeDiorama';
        const trailLen = world.trailLen;
        const goalZ = 6 - trailLen;
        world.goalZ = goalZ;
        world.goalX = 0;
        world.bounds = { minX: -18, maxX: 18, minZ: goalZ - 8, maxZ: 12 };

        // Woodland dirt trail slabs
        const trailMesh = new THREE.Mesh(
            new THREE.BoxGeometry(6.4, 0.1, trailLen + 14),
            new THREE.MeshStandardMaterial({ color: 0x5c4a35, roughness: 0.96 })
        );
        trailMesh.position.set(0, 0.04, 6 - trailLen * 0.5);
        scene.add(trailMesh);

        // Dense InstancedMesh pine/cedar trees & mossy boulders
        const treeCount = isEco ? 36 : 64;
        const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.2, 6);
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3320, roughness: 0.92 });
        const crownGeo = new THREE.ConeGeometry(1.5, 3.2, 7);
        const crownMat = new THREE.MeshStandardMaterial({ color: 0x1f5c3a, roughness: 0.88, flatShading: true });
        const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
        const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
        for (let i = 0; i < treeCount; i += 1) {
            const frac = (i + 0.4) / treeCount;
            const z = 5 - frac * trailLen;
            const side = i % 2 === 0 ? -1 : 1;
            const off = 6.8 + ((i * 5) % 9);
            const sc = 0.85 + (i % 4) * 0.18;
            _tmpDummy.position.set(side * off, 1.1 * sc, z);
            _tmpDummy.rotation.set(0, i * 0.6, 0);
            _tmpDummy.scale.set(sc, sc, sc);
            _tmpDummy.updateMatrix();
            trunks.setMatrixAt(i, _tmpDummy.matrix);

            _tmpDummy.position.set(side * off, 3.1 * sc, z);
            _tmpDummy.updateMatrix();
            crowns.setMatrixAt(i, _tmpDummy.matrix);
        }
        trunks.instanceMatrix.needsUpdate = true;
        crowns.instanceMatrix.needsUpdate = true;
        scene.add(trunks, crowns);

        // Mossy boulders & warm forest campfires
        const boulderGeo = new THREE.DodecahedronGeometry(1.2, 0);
        const boulderMat = new THREE.MeshStandardMaterial({ color: 0x4d6b53, roughness: 0.94, flatShading: true });
        const boulders = new THREE.InstancedMesh(boulderGeo, boulderMat, isEco ? 16 : 28);
        for (let i = 0; i < (isEco ? 16 : 28); i += 1) {
            const z = 2 - (i / (isEco ? 16 : 28)) * trailLen;
            const side = i % 2 === 0 ? 1 : -1;
            _tmpDummy.position.set(side * (5.8 + (i % 4) * 2.2), 0.65, z);
            _tmpDummy.rotation.set(0, i, 0);
            _tmpDummy.scale.set(1.2, 0.8, 1.0);
            _tmpDummy.updateMatrix();
            boulders.setMatrixAt(i, _tmpDummy.matrix);
        }
        boulders.instanceMatrix.needsUpdate = true;
        scene.add(boulders);

        // 2 Ravine Streams + Interactive Wooden Bridge Levers lowering plank bridges!
        const leverSpecs = Array.isArray(lv.bridgeLevers) && lv.bridgeLevers.length > 0
            ? lv.bridgeLevers
            : [
                { id: 'lever-west', label: 'West Ravine Lever', leverX: -4.8, leverZ: -24.5, bridgeX: 0, bridgeZ: -30.5 },
                { id: 'lever-east', label: 'East Brook Lever', leverX: 4.8, leverZ: -78.5, bridgeX: 0, bridgeZ: -84.5 }
            ];
        const streamMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.35, roughness: 0.22 });
        const plankMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.86 });
        for (let i = 0; i < leverSpecs.length; i += 1) {
            const spec = leverSpecs[i];
            const stream = new THREE.Mesh(new THREE.BoxGeometry(36, 0.14, 5.4), streamMat);
            stream.position.set(0, 0.06, spec.bridgeZ);
            scene.add(stream);

            // Drawbridge plank group hinged at the near bank (z = bridgeZ + 2.7)
            const bridgePivot = new THREE.Group();
            bridgePivot.position.set(spec.bridgeX, 0.16, spec.bridgeZ + 2.7);
            const planks = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 5.8), plankMat);
            planks.position.set(0, 0, -2.9);
            bridgePivot.add(planks);
            bridgePivot.rotation.x = Math.PI * 0.42; // Raised until lever pulled!
            scene.add(bridgePivot);

            // Interactive wooden lever stand
            const leverGroup = new THREE.Group();
            leverGroup.position.set(spec.leverX, 0, spec.leverZ);
            const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.9), new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 }));
            base.position.y = 0.4;
            const handlePivot = new THREE.Group();
            handlePivot.position.set(0, 0.78, 0);
            const handleRod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.3, 6), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.5 }));
            handleRod.position.y = 0.65;
            handlePivot.add(handleRod);
            handlePivot.rotation.z = -0.45;
            const leverRing = new THREE.Mesh(
                new THREE.RingGeometry(0.85, 1.25, 20),
                new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
            );
            leverRing.rotation.x = -Math.PI / 2;
            leverRing.position.y = 0.09;
            leverGroup.add(base, handlePivot, leverRing);
            scene.add(leverGroup);

            world.bridgeLevers.push({
                index: i,
                id: spec.id,
                label: spec.label,
                leverX: spec.leverX,
                leverZ: spec.leverZ,
                bridgeX: spec.bridgeX,
                bridgeZ: spec.bridgeZ,
                handlePivot,
                leverRing,
                bridgePivot,
                pulled: false,
                openProgress: 0,
                blockerActive: true
            });
        }

        // Campfire glow markers
        const campZList = [-14, -56, -108];
        for (let i = 0; i < campZList.length; i += 1) {
            const side = i % 2 === 0 ? 5.2 : -5.2;
            const flame = new THREE.Mesh(
                new THREE.ConeGeometry(0.45, 1.1, 6),
                new THREE.MeshBasicMaterial({ color: 0xf97316 })
            );
            flame.position.set(side, 0.55, campZList[i]);
            scene.add(flame);
        }

        // Companion walking alongside player from start (Lv 3 Escort)
        this.buildDioramaCompanion(scene, world, -1.2, 4.4);

        // Supplies along woodland path
        const itemMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6, roughness: 0.3 });
        const supZ = [-16, -48, -68, -112];
        for (let i = 0; i < supZ.length; i += 1) {
            const x = i % 2 === 0 ? -1.8 : 1.8;
            const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), itemMat);
            mesh.position.set(x, 0.92, supZ[i]);
            scene.add(mesh);
            world.collectibles.push({ mesh, collected: false, x, z: supZ[i] });
        }

        // Woodland Sanctuary Camp Goal
        const goal = new THREE.Group();
        goal.position.set(0, 0, goalZ);
        const tent = new THREE.Mesh(new THREE.ConeGeometry(3.4, 3.2, 6), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85 }));
        tent.position.set(0, 1.6, -1.5);
        const goalRing = new THREE.Mesh(
            new THREE.RingGeometry(2.6, 3.4, 28),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
        );
        goalRing.rotation.x = -Math.PI / 2;
        goalRing.position.set(0, 0.09, 1.4);
        goal.add(tent, goalRing);
        scene.add(goal);
        world.goalMarker = goal;

        this.buildDioramaSpriteAlcove(scene, world, lv, 0x15803d);
        this.buildDioramaCheckpoints(scene, world, lv, 0x10b981);
        this.buildPhysicalEchoGates(scene, world, lv, () => 0);
        this.buildDioramaHazards(scene, world, lv);
        this.buildDioramaBonusRelics(scene, world, lv);
    },

    // =========================================================================
    // DIORAMA 4: CROSSROADS COURTYARD WITH 3 MINI-WINGS (courtyard_wings)
    // =========================================================================
    buildCourtyardWingsDiorama(scene, world, lv, isEco) {
        world.dioramaBuilderName = 'buildCourtyardWingsDiorama';
        const trailLen = world.trailLen;
        const goalZ = 6 - trailLen;
        world.goalZ = goalZ;
        world.goalX = 0;
        world.bounds = { minX: -18, maxX: 18, minZ: goalZ - 8, maxZ: 12 };

        // Paved stone courtyard floor (InstancedMesh tiles)
        const tileCount = 46;
        const tileGeo = new THREE.BoxGeometry(14.5, 0.12, 3.1);
        const tileMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.88 });
        const plaza = new THREE.InstancedMesh(tileGeo, tileMat, tileCount);
        for (let i = 0; i < tileCount; i += 1) {
            _tmpDummy.position.set(0, 0.05, 8 - i * 3.25);
            _tmpDummy.rotation.set(0, 0, 0);
            _tmpDummy.scale.set(1, 1, 1);
            _tmpDummy.updateMatrix();
            plaza.setMatrixAt(i, _tmpDummy.matrix);
        }
        plaza.instanceMatrix.needsUpdate = true;
        scene.add(plaza);

        // Courtyard perimeter stone walls (low cut-away sections for camera clarity)
        const wallMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
        const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.2, trailLen + 10), wallMat);
        leftWall.position.set(-15.5, 1.1, 6 - trailLen * 0.5);
        const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.2, trailLen + 10), wallMat);
        rightWall.position.set(15.5, 1.1, 6 - trailLen * 0.5);
        scene.add(leftWall, rightWall);

        // Mini-Wing 1 (West, z = -34): School Bench Corner
        const schoolWing = new THREE.Group();
        schoolWing.name = 'wing-school-bench';
        schoolWing.position.set(-9.5, 0, -34);
        const benchMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.82 });
        for (let b = 0; b < 3; b += 1) {
            const bench = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.55, 0.75), benchMat);
            bench.position.set(0, 0.28, -2.5 + b * 2.2);
            schoolWing.add(bench);
        }
        const scrollTable = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 2.4), benchMat);
        scrollTable.position.set(-2.8, 0.45, 0);
        schoolWing.add(scrollTable);
        scene.add(schoolWing);

        // Mini-Wing 2 (East, z = -74): Neighborhood Timber Gate & Courtyard Well
        const hoodWing = new THREE.Group();
        hoodWing.name = 'wing-neighborhood-timber';
        hoodWing.position.set(9.5, 0, -74);
        const timberMat = new THREE.MeshStandardMaterial({ color: 0x7c4a22, roughness: 0.86 });
        const fence = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.6, 8.5), timberMat);
        fence.position.set(3.2, 0.8, 0);
        const wellBase = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 1.1, 10), wallMat);
        wellBase.position.set(-0.8, 0.55, 0);
        const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(1.6, 1.1, 4), timberMat);
        wellRoof.position.set(-0.8, 2.5, 0);
        hoodWing.add(fence, wellBase, wellRoof);
        scene.add(hoodWing);

        // Mini-Wing 3 (West, z = -112): Market Lane Corner
        const laneWing = new THREE.Group();
        laneWing.name = 'wing-market-lane';
        laneWing.position.set(-9.5, 0, -112);
        const stallBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 4.6), timberMat);
        stallBase.position.set(-1.5, 1.1, 0);
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.25, 5.2), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.7 }));
        canopy.position.set(-1.3, 2.4, 0);
        laneWing.add(stallBase, canopy);
        scene.add(laneWing);

        // Supplies in each courtyard wing
        const itemMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6, roughness: 0.3 });
        const supCoords = [{ x: -5.8, z: -22 }, { x: 5.8, z: -56 }, { x: -5.5, z: -92 }, { x: 4.5, z: -120 }];
        for (let i = 0; i < supCoords.length; i += 1) {
            const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), itemMat);
            mesh.position.set(supCoords[i].x, 0.92, supCoords[i].z);
            scene.add(mesh);
            world.collectibles.push({ mesh, collected: false, x: supCoords[i].x, z: supCoords[i].z });
        }

        // Courtyard Exit Arch Goal
        const goal = new THREE.Group();
        goal.position.set(0, 0, goalZ);
        const archMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.82 });
        const pL = new THREE.Mesh(new THREE.BoxGeometry(1.2, 4.6, 1.2), archMat);
        pL.position.set(-3.4, 2.3, 0);
        const pR = new THREE.Mesh(new THREE.BoxGeometry(1.2, 4.6, 1.2), archMat);
        pR.position.set(3.4, 2.3, 0);
        const top = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.0, 1.4), archMat);
        top.position.set(0, 4.6, 0);
        const goalRing = new THREE.Mesh(
            new THREE.RingGeometry(2.6, 3.4, 28),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.82, side: THREE.DoubleSide })
        );
        goalRing.rotation.x = -Math.PI / 2;
        goalRing.position.set(0, 0.09, 1.5);
        goal.add(pL, pR, top, goalRing);
        scene.add(goal);
        world.goalMarker = goal;

        if (!isEco) {
            const plazaLight = new THREE.PointLight(0xfef08a, 1.8, 28);
            plazaLight.position.set(0, 6.0, -72);
            scene.add(plazaLight);
        }

        this.buildDioramaSpriteAlcove(scene, world, lv, 0x0284c7);
        this.buildDioramaCheckpoints(scene, world, lv, 0xf59e0b);
        this.buildPhysicalEchoGates(scene, world, lv, () => 0);
        this.buildDioramaHazards(scene, world, lv);
        this.buildDioramaBonusRelics(scene, world, lv);
    },

    // =========================================================================
    // DIORAMA 5: THE ROADSIDE INN EXTERIOR + INTERIOR FINALE (inn_interior_finale)
    // =========================================================================
    buildInnInteriorDiorama(scene, world, lv, isEco) {
        world.dioramaBuilderName = 'buildInnInteriorDiorama';
        const trailLen = world.trailLen;
        const goalZ = 6 - trailLen;
        world.goalZ = goalZ;
        world.goalX = 0;
        world.bounds = { minX: -14, maxX: 14, minZ: goalZ - 8, maxZ: 12 };

        // Exterior courtyard approach (z = 8..-96)
        const yard = new THREE.Mesh(
            new THREE.BoxGeometry(10.5, 0.1, 108),
            new THREE.MeshStandardMaterial({ color: 0x8a6d52, roughness: 0.94 })
        );
        yard.position.set(0, 0.04, -44);
        scene.add(yard);

        // Exterior stone lanterns along approach (InstancedMesh)
        const postGeo = new THREE.CylinderGeometry(0.18, 0.24, 2.6, 7);
        const postMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
        const posts = new THREE.InstancedMesh(postGeo, postMat, 14);
        for (let i = 0; i < 14; i += 1) {
            const side = i % 2 === 0 ? -1 : 1;
            const z = 0 - Math.floor(i / 2) * 14;
            _tmpDummy.position.set(side * 6.4, 1.3, z);
            _tmpDummy.rotation.set(0, 0, 0);
            _tmpDummy.scale.set(1, 1, 1);
            _tmpDummy.updateMatrix();
            posts.setMatrixAt(i, _tmpDummy.matrix);
        }
        posts.instanceMatrix.needsUpdate = true;
        scene.add(posts);

        // Full Timber-Framed Roadside Inn Interior (x = -12.5..12.5, z = -98..-139)
        const innGroup = new THREE.Group();
        innGroup.name = 'roadside-inn-interior';
        const plankMat = new THREE.MeshStandardMaterial({ color: 0x7c4a22, roughness: 0.84 });
        const plasterMat = new THREE.MeshStandardMaterial({ color: 0xf5e6cc, roughness: 0.88 });
        const beamMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.86 });

        const innFloor = new THREE.Mesh(new THREE.BoxGeometry(24.5, 0.18, 42), plankMat);
        innFloor.position.set(0, 0.09, -119);
        innGroup.add(innFloor);

        // Side plaster walls + cut-away low front entrance parapet
        const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.2, 42), plasterMat);
        westWall.position.set(-12.2, 2.1, -119);
        const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.2, 42), plasterMat);
        eastWall.position.set(12.2, 2.1, -119);
        const frontLeftParapet = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.95, 0.55), plasterMat);
        frontLeftParapet.position.set(-8.5, 0.48, -98);
        const frontRightParapet = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.95, 0.55), plasterMat);
        frontRightParapet.position.set(8.5, 0.48, -98);
        innGroup.add(westWall, eastWall, frontLeftParapet, frontRightParapet);

        // Overhead timber rafters (open skylight spaces for clear mobile camera!)
        for (let r = 0; r < 4; r += 1) {
            const rafter = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.32, 0.42), beamMat);
            rafter.position.set(0, 4.35, -104 - r * 10);
            innGroup.add(rafter);
        }

        // Glowing Stone Hearth (west wall, z = -118)
        const hearth = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.8, 4.2), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92 }));
        hearth.position.set(-10.8, 1.4, -118);
        const hearthFire = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.4, 7), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
        hearthFire.position.set(-9.7, 0.75, -118);
        innGroup.add(hearth, hearthFire);

        // Reception Desk (east side, z = -131)
        const desk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.15, 5.2), beamMat);
        desk.position.set(7.6, 0.58, -131);
        innGroup.add(desk);

        // Guest Bed (west side, z = -124)
        const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, 2.2), beamMat);
        bedFrame.position.set(-6.8, 0.34, -124);
        const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.35, 1.95), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 }));
        blanket.position.set(-6.8, 0.78, -124);
        innGroup.add(bedFrame, blanket);

        if (!isEco) {
            const hearthLight = new THREE.PointLight(0xffb85c, 3.2, 24);
            hearthLight.position.set(-7.5, 2.8, -118);
            const sunriseLight = new THREE.PointLight(0xfef08a, 3.4, 28);
            sunriseLight.position.set(0, 6.2, -138);
            innGroup.add(hearthLight, sunriseLight);
        }
        scene.add(innGroup);

        // 4 Sequential Care Stations inside the Inn (Clean -> Bandage -> Rest -> 2 Silver Coins)
        const stationSpecs = Array.isArray(lv.careStations) && lv.careStations.length > 0
            ? lv.careStations
            : [
                { id: 'clean', label: 'Clean Wounds (Washbasin)', x: -4.2, z: -108 },
                { id: 'bandage', label: 'Apply Oil & Bandages', x: 4.2, z: -115 },
                { id: 'rest', label: 'Guide Neighbor to Guest Bed', x: -4.5, z: -124 },
                { id: 'coins', label: 'Leave 2 Silver Coins at Desk', x: 4.0, z: -131 }
            ];
        for (let i = 0; i < stationSpecs.length; i += 1) {
            const st = stationSpecs[i];
            const ringMat = new THREE.MeshBasicMaterial({
                color: i === 0 ? 0xfde047 : 0x94a3b8,
                transparent: true,
                opacity: i === 0 ? 0.85 : 0.42,
                side: THREE.DoubleSide
            });
            const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.65, 24), ringMat);
            ring.rotation.x = -Math.PI / 2;
            ring.position.set(st.x, 0.22, st.z);
            const orb = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.38, 0),
                new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.7 })
            );
            orb.position.set(st.x, 1.3, st.z);
            scene.add(ring, orb);
            world.careStations.push({
                index: i,
                id: st.id,
                label: st.label,
                x: st.x,
                z: st.z,
                ring,
                ringMat,
                orb,
                completed: false
            });
        }

        // Companion walking with player into the Inn
        this.buildDioramaCompanion(scene, world, -1.2, 4.4);

        // Supplies along outer approach
        const itemMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6, roughness: 0.3 });
        const supZ = [-14, -36, -60, -82];
        for (let i = 0; i < supZ.length; i += 1) {
            const x = i % 2 === 0 ? -2.0 : 2.0;
            const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), itemMat);
            mesh.position.set(x, 0.92, supZ[i]);
            scene.add(mesh);
            world.collectibles.push({ mesh, collected: false, x, z: supZ[i] });
        }

        // Sunrise Terrace Goal & Dawn Flare
        const goal = new THREE.Group();
        goal.position.set(0, 0, goalZ);
        const goalRing = new THREE.Mesh(
            new THREE.RingGeometry(2.6, 3.5, 28),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.84, side: THREE.DoubleSide })
        );
        goalRing.rotation.x = -Math.PI / 2;
        goalRing.position.set(0, 0.14, 1.4);
        const dawnBeam = new THREE.Mesh(
            new THREE.CylinderGeometry(0.7, 3.0, 22, 12, 1, true),
            new THREE.MeshBasicMaterial({
                color: 0xfef08a,
                transparent: true,
                opacity: 0.26,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        dawnBeam.position.set(0, 11, 0);
        goal.add(goalRing, dawnBeam);
        scene.add(goal);
        world.goalMarker = goal;
        world.dawnFlareMesh = dawnBeam;

        this.buildDioramaSpriteAlcove(scene, world, lv, 0x92400e);
        this.buildDioramaCheckpoints(scene, world, lv, 0xf59e0b);
        this.buildPhysicalEchoGates(scene, world, lv, () => 0);
        this.buildDioramaHazards(scene, world, lv);
        this.buildDioramaBonusRelics(scene, world, lv);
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
            const objs = Array.isArray(lv.objectives) ? lv.objectives : [];
            if (objs.length > 0) {
                const idx = Math.max(0, Math.min(objs.length - 1, rs.activeObjectiveIndex || 0));
                const cur = objs[idx];
                return { stepNum: idx + 1, totalSteps: objs.length, label: cur.label || lv.title };
            }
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

    updateActiveObjectiveTarget(world) {
        if (!world || !world.isFiveLevel || !this.activeLevel) return;
        const lv = this.activeLevel;
        const rs = this.runState;
        const objs = Array.isArray(lv.objectives) ? lv.objectives : [];
        let activeIdx = objs.length > 0 ? objs.length - 1 : 0;
        let targetX = world.goalX || 0;
        let targetZ = world.goalZ;

        for (let i = 0; i < objs.length; i += 1) {
            const obj = objs[i];
            if (obj.targetType === 'supply') {
                if (Number.isInteger(obj.supplyIndex)) {
                    const nextUnsupplied = world.collectibles.find((c, idx) => idx >= obj.supplyIndex && !c.collected);
                    if (nextUnsupplied) {
                        activeIdx = i;
                        targetX = nextUnsupplied.x;
                        targetZ = nextUnsupplied.z;
                        break;
                    }
                } else {
                    const anyUncollected = world.collectibles.find((c) => !c.collected);
                    if (anyUncollected) {
                        activeIdx = i;
                        targetX = anyUncollected.x;
                        targetZ = anyUncollected.z;
                        break;
                    }
                }
            } else if (obj.targetType === 'lever') {
                const lvItem = world.bridgeLevers[obj.leverIndex || 0];
                if (lvItem && !lvItem.pulled) {
                    activeIdx = i;
                    targetX = lvItem.leverX;
                    targetZ = lvItem.leverZ;
                    break;
                }
            } else if (obj.targetType === 'station') {
                const stIdx = Number.isInteger(obj.stationIndex) ? obj.stationIndex : 0;
                const nextStation = world.careStations.find((st, idx) => idx <= stIdx && !st.completed);
                if (nextStation) {
                    activeIdx = i;
                    targetX = nextStation.x;
                    targetZ = nextStation.z;
                    break;
                }
            } else if (obj.targetType === 'gate') {
                const g = world.echoGates[obj.gateIndex || 0];
                if (g && !g.cleared) {
                    activeIdx = i;
                    targetX = g.x;
                    targetZ = g.z;
                    break;
                }
            } else if (obj.targetType === 'goal') {
                const nextGate = world.echoGates.find((g) => !g.cleared);
                if (nextGate) {
                    activeIdx = i;
                    targetX = nextGate.x;
                    targetZ = nextGate.z;
                } else {
                    activeIdx = i;
                    targetX = world.goalX || 0;
                    targetZ = world.goalZ;
                }
                break;
            }
        }

        const prevIdx = rs.activeObjectiveIndex;
        rs.activeObjectiveIndex = activeIdx;
        world.activeTarget.set(targetX, 0, targetZ);
        if (prevIdx !== activeIdx && rs.phase === 'playing') {
            this.updateHudDynamic();
        }
    },

    boostCombo(pointsBase = 40) {
        const rs = this.runState;
        rs.comboMultiplier = Math.min(4, (Number(rs.comboMultiplier) || 1) + 1);
        if (rs.comboMultiplier > rs.maxCombo) rs.maxCombo = rs.comboMultiplier;
        rs.currentStreak = Math.min(20, (Number(rs.currentStreak) || 0) + 1);
        if (rs.currentStreak > rs.maxStreak) rs.maxStreak = rs.currentStreak;
        rs.currentScore += Math.round(pointsBase * rs.comboMultiplier);
    },

    applyLanternHit(reasonText, pushX = 0, pushZ = 1.15, opts = null) {
        const world = this.world;
        const rs = this.runState;
        if (!world || !world.isFiveLevel) return false;

        const penaltyDelta = (opts && Number.isFinite(Number(opts.penaltySec)))
            ? Math.max(1, Number(opts.penaltySec))
            : 5;
        const invulnSec = (this.isHardPilotLevel() && Number(this.activeLevel && this.activeLevel.hitInvulnSeconds))
            || (this.isHardPilotLevel() && Number(this.story && this.story.hitInvulnSeconds))
            || 1.2;

        rs.hitsTaken += 1;
        rs.lanternCharges = Math.max(0, rs.lanternCharges - 1);
        rs.penaltySec += penaltyDelta;
        rs.comboMultiplier = 1;
        rs.currentStreak = 0;
        rs.invulnTimer = invulnSec;
        rs.hazardCooldown = invulnSec;
        this.audio.playGentleBounce();

        // Gentle local pushback only (clamped <= 1.35 units, never teleporting across zones)
        if (world.playerGroup && rs.lanternCharges > 0 && !(opts && opts.skipPushback)) {
            const clampedPx = Math.max(-1.3, Math.min(1.3, pushX));
            const clampedPz = Math.max(-1.3, Math.min(1.3, pushZ));
            world.playerGroup.position.x = Math.max(world.bounds.minX, Math.min(world.bounds.maxX, world.playerGroup.position.x + clampedPx));
            world.playerGroup.position.z = Math.max(world.bounds.minZ, Math.min(world.bounds.maxZ, world.playerGroup.position.z + clampedPz));
        }

        if (rs.lanternCharges <= 0) {
            // Restart cleanly at latest in-level checkpoint with 3 charges restored; elapsed clock keeps running!
            if (rs.gateModalOpen) {
                this.closeGateChallengeModal(false);
            }
            rs.lanternCharges = rs.maxLanternCharges || 3;
            rs.comboMultiplier = 1;
            rs.invulnTimer = invulnSec;
            if (world.playerGroup && world.lastCheckpointPos) {
                world.playerGroup.position.set(world.lastCheckpointPos.x, 0, world.lastCheckpointPos.z);
            }
            rs.echoFeedbackKind = 'warn';
            rs.echoFeedbackText = `🔥 0 Charges! Relit at latest checkpoint (3 🔥 restored · -${penaltyDelta}s · ×1)`;
            rs.echoFeedbackTimer = 3.4;
            this.setMicroCue('Lantern relit at checkpoint! Keep going!');
        } else {
            rs.echoFeedbackKind = 'warn';
            rs.echoFeedbackText = `${reasonText} · -1 🔥 (${rs.lanternCharges}/${rs.maxLanternCharges}) · -${penaltyDelta}s · ×1`;
            rs.echoFeedbackTimer = 3.2;
        }
        this.updateHudDynamic();
        this.updateEchoBanner();
        return true;
    },

    pullBridgeLever(lever) {
        if (!lever || lever.pulled) return false;
        lever.pulled = true;
        lever.blockerActive = false;
        if (lever.handlePivot) lever.handlePivot.rotation.z = 0.52;
        if (lever.leverRing && lever.leverRing.material && lever.leverRing.material.color) {
            lever.leverRing.material.color.setHex(0x4ade80);
        }
        let customCue = `${lever.label} pulled! Plank bridge lowered!`;
        if (lever.extra && lever.extra.shadeCanopy) {
            lever.extra.shadeCanopy.visible = true;
            customCue = `${lever.label} pulled! Shade cools young roots!`;
        }
        if (lever.extra && lever.extra.shutterPivot) {
            lever.extra.shutterPivot.rotation.y = 1.25;
            customCue = `${lever.label} opened! Peace shines through!`;
        }
        if (lever.extra && lever.extra.growthPlot) {
            const plot = lever.extra.growthPlot;
            const nextStage = Math.max(1, Number(lever.extra.targetGrowthStage) || 1);
            plot.stage = nextStage;
            if (plot.seedGroup) plot.seedGroup.visible = false;
            if (plot.sproutGroup) plot.sproutGroup.visible = nextStage === 1;
            if (plot.wheatGroup) plot.wheatGroup.visible = nextStage >= 2;
            this.runState.growthStagesCompleted = (this.runState.growthStagesCompleted || 0) + 1;
        }
        this.runState.leversPulled += 1;
        this.boostCombo(60);
        if (this.world && this.world.lastCheckpointPos) {
            this.world.lastCheckpointPos.set(lever.leverX, 0, lever.leverZ);
        }
        this.audio.playGateCorrect(this.runState.comboMultiplier);
        this.setMicroCue(customCue);
        this.updateActiveObjectiveTarget(this.world);
        this.updateHudDynamic();
        return true;
    },

    completeCareStation(station) {
        if (!station || station.completed) return false;
        station.completed = true;
        if (station.ringMat && station.ringMat.color) {
            station.ringMat.color.setHex(0x4ade80);
            station.ringMat.opacity = 0.9;
        }
        if (station.orb) station.orb.visible = false;
        if (station.extra && station.extra.flame) {
            station.extra.flame.visible = true;
        }
        if (station.extra && station.extra.basketsAdded) {
            this.runState.leftoverBasketsCount = Math.min(12, (this.runState.leftoverBasketsCount || 0) + station.extra.basketsAdded);
        }
        if (station.extra && station.extra.hearthBloomStep && this.world) {
            const step = Math.min(4, Math.max(1, Number(station.extra.hearthBloomStep) || 1));
            this.world.hearthBloomLevel = Math.max(this.world.hearthBloomLevel || 0, step);
            this.runState.hearthBloomStep = this.world.hearthBloomLevel;
            if (this.world.hearthBloomOrb) {
                const sc = 1 + this.world.hearthBloomLevel * 0.24;
                this.world.hearthBloomOrb.scale.set(sc, sc, sc);
                if (this.world.hearthBloomOrb.material) {
                    this.world.hearthBloomOrb.material.opacity = 0.16 + this.world.hearthBloomLevel * 0.12;
                }
            }
            if (this.world.hearthBloomLight) {
                this.world.hearthBloomLight.intensity = 1.6 + this.world.hearthBloomLevel * 0.75;
            }
        }
        if (station.extra && station.extra.growthPlot) {
            const plot = station.extra.growthPlot;
            const nextStage = Math.max(1, Number(station.extra.targetGrowthStage) || 2);
            plot.stage = nextStage;
            if (plot.seedGroup) plot.seedGroup.visible = false;
            if (plot.sproutGroup) plot.sproutGroup.visible = nextStage === 1;
            if (plot.wheatGroup) plot.wheatGroup.visible = nextStage >= 2;
            this.runState.growthStagesCompleted = Math.max(
                this.runState.growthStagesCompleted || 0,
                Number(station.extra.growthStep) || ((this.runState.growthStagesCompleted || 0) + 1)
            );
        }
        if (station.id === 'comfort_lamb' && this.world) {
            if (this.world.bleatBeaconRing) this.world.bleatBeaconRing.visible = false;
            this.runState.lostSheepFound = true;
        }
        if (station.extra && station.extra.couragePulseStep && this.world) {
            this.runState.couragePulseRingsCompleted = Math.max(
                this.runState.couragePulseRingsCompleted || 0,
                Number(station.extra.couragePulseStep) || ((this.runState.couragePulseRingsCompleted || 0) + 1)
            );
            if (this.world.couragePulseRing) {
                this.world.couragePulseRing.position.set(station.x, 0.15, station.z);
                this.world.couragePulseAge = 0;
            }
            if (station.extra.shattersFearBarrier) {
                this.world.fearShadowShattered = true;
                this.world.fearShadowShatterAge = 0;
                this.runState.fearShadowShattered = true;
                if (this.world.fearShadowBarrierMat) {
                    this.world.fearShadowBarrierMat.opacity = 0.08;
                }
                this.setMicroCue('Golden Courage Pulse! Fear-shadow shattered in light!');
            }
        }
        this.runState.stationsCompleted += 1;
        this.boostCombo(70);
        // Highlight next station in sequence
        if (this.world && Array.isArray(this.world.careStations)) {
            const nextSt = this.world.careStations[station.index + 1];
            if (nextSt && nextSt.ringMat && nextSt.ringMat.color) {
                nextSt.ringMat.color.setHex(0xfde047);
                nextSt.ringMat.opacity = 0.88;
            }
        }
        this.audio.playPickup();
        this.setMicroCue(`✓ ${station.label}`);
        this.updateActiveObjectiveTarget(this.world);
        this.updateHudDynamic();
        return true;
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

        if (world.isFiveLevel) {
            const hasNearbyActiveLion = (this.runState.hasPrayerPulse || world.prayerPulseRing)
                && Array.isArray(world.hazards)
                && world.hazards.some((h) => (
                    (h.type === 'shadow_lion' || h.type === 'shadow_wave')
                    && !(h.freezeTimer > 0)
                    && Math.hypot(p.x - h.group.position.x, p.z - h.z) <= 14.0
                ));
            if (this.isHardPilotLevel() && !this.runState.gateModalOpen && !hasNearbyActiveLion && Array.isArray(world.echoGates)) {
                for (let i = 0; i < world.echoGates.length; i += 1) {
                    const g = world.echoGates[i];
                    if (!g.cleared && Math.abs(p.x - g.x) <= g.halfWidth + 2.5 && Math.abs(p.z - g.z) <= 5.5) {
                        this.openGateChallengeModal(i);
                        return;
                    }
                }
            }
            for (let i = 0; i < world.bridgeLevers.length; i += 1) {
                const lvItem = world.bridgeLevers[i];
                if (!lvItem.pulled && Math.hypot(p.x - lvItem.leverX, p.z - lvItem.leverZ) <= 3.6) {
                    this.pullBridgeLever(lvItem);
                    return;
                }
            }
            const nextSt = world.careStations.find((st) => !st.completed);
            if (nextSt && Math.hypot(p.x - nextSt.x, p.z - nextSt.z) <= (this.runState.hasCouragePulse ? 4.8 : 3.6)) {
                this.completeCareStation(nextSt);
                return;
            }
            // Daniel's Steady Light — Prayer Pulse calmly freezes prowling shadow-lions in golden peace rings (zero weapons!)
            if (this.runState.hasPrayerPulse || world.prayerPulseRing) {
                if (world.prayerPulseRing) {
                    world.prayerPulseRing.position.set(p.x, 0.14, p.z);
                    world.prayerPulseAge = 0;
                }
                let calmed = 0;
                for (let i = 0; i < world.hazards.length; i += 1) {
                    const h = world.hazards[i];
                    if (h.type === 'shadow_lion' || h.type === 'shadow_wave') {
                        const dist = Math.hypot(p.x - h.group.position.x, p.z - h.z);
                        if (dist <= 24.0) {
                            h.freezeTimer = 4.5;
                            if (h.peaceRing) h.peaceRing.visible = true;
                            calmed += 1;
                        }
                    }
                }
                this.runState.prayerPulseCalmCount = (this.runState.prayerPulseCalmCount || 0) + calmed;
                this.setMicroCue(calmed > 0 ? 'Prayer Pulse! Shadow patrols rest in peace rings.' : 'Golden Prayer Pulse radiates calm peace.');
                this.updateHudDynamic();
                return;
            }
            // David & the Smooth Stones — Courage Pulse channels 5 Virtue Stones in golden light
            if (this.runState.hasCouragePulse || world.couragePulseRing) {
                if (world.couragePulseRing) {
                    world.couragePulseRing.position.set(p.x, 0.15, p.z);
                    world.couragePulseAge = 0;
                }
                const stones = this.runState.virtueStonesCollected || 0;
                this.setMicroCue(stones >= 5
                    ? 'Courage Pulse! Step to the golden ring to shatter fear!'
                    : `Courage Pulse radiates! (${stones}/5 Virtue Stones gathered)`);
                this.updateHudDynamic();
                return;
            }
            if (world.bleatBeaconRing && world.bleatBeaconRing.visible && world.bleatBeaconOrigin) {
                world.bleatBeaconAge = 0;
                const dist = Math.hypot(p.x - world.bleatBeaconOrigin.x, p.z - world.bleatBeaconOrigin.z);
                this.audio.playDistantChime(Math.min(1, dist / 48));
                this.setMicroCue(dist < 14 ? 'The lost lamb sounds very close!' : 'Follow the golden bleat ring ahead.');
                return;
            }
            if (world.companionLambGroup) {
                world.companionLambGroup.position.x += (p.x - world.companionLambGroup.position.x) * 0.25;
                world.companionLambGroup.position.z += (p.z - world.companionLambGroup.position.z) * 0.25;
                this.setMicroCue('Guide the rescued lamb gently home!');
                return;
            }
            if (world.basketCarryGroup) {
                this.setMicroCue(this.runState.hasTwelveBasketsCounter ? 'Gather all twelve leftover baskets!' : 'Share loaves across every serving aisle!');
                return;
            }
        }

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
            if (world.isFiveLevel) {
                // Pull nearby bridge lever or complete active care station
                for (let i = 0; i < world.bridgeLevers.length; i += 1) {
                    const lvItem = world.bridgeLevers[i];
                    if (!lvItem.pulled && Math.hypot(p.x - lvItem.leverX, p.z - lvItem.leverZ) <= 3.6) {
                        this.pullBridgeLever(lvItem);
                        return;
                    }
                }
                const nextSt = world.careStations.find((st) => !st.completed);
                if (nextSt && Math.hypot(p.x - nextSt.x, p.z - nextSt.z) <= 3.6) {
                    this.completeCareStation(nextSt);
                    return;
                }
            }
            if (world.companionGroup && this.runState.companionJoined) {
                // Gently draw companion closer when pulsing Guide
                world.companionGroup.position.x += (p.x - world.companionGroup.position.x) * 0.25;
                world.companionGroup.position.z += (p.z - world.companionGroup.position.z) * 0.25;
            }
            this.setMicroCue('Guide your neighbor with steady care.');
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
        if (this.runState.gateModalOpen) {
            this.closeGateChallengeModal(false);
        }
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
        const maxRelics = Array.isArray(lv.bonusRelics) ? lv.bonusRelics.length : 0;
        const payload = {
            durationSeconds,
            spriteFound: Boolean(rs.spriteFound),
            echoFirstTryCount: Math.max(0, Math.min(gateCount, rs.echoFirstTryCount)),
            maxStreak: Math.max(0, Math.min(20, rs.maxStreak)),
            maxCombo: Math.max(1, Math.min(4, rs.maxCombo || 1)),
            bonusRelicsFound: Math.max(0, Math.min(maxRelics, rs.bonusRelicsFound || 0)),
            hitsTaken: Math.max(0, Math.floor(rs.hitsTaken || 0)),
            zeroHitClear: rs.hitsTaken === 0,
            completedBeatCount: 3
        };
        if (this.isHardPilotLevel()) {
            payload.lifelinesUsed = Math.max(0, Math.min(2, Math.floor(rs.lifelinesUsed || 0)));
            payload.scrollPeeks = Math.max(0, Math.min(20, Math.floor(rs.scrollPeeks || 0)));
            payload.clueStonesFound = Math.max(0, Math.min(2, Math.floor(rs.clueStonesFound || 0)));
        }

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
        const maxRelics = Array.isArray(lv.bonusRelics) ? lv.bonusRelics.length : 0;
        const scoreBreakdown = computeClientLevelScore({
            levelNum: lv.levelNum,
            timeLimitSeconds: lv.timeLimitSeconds,
            durationSeconds: payload.durationSeconds,
            echoFirstTryCount: payload.echoFirstTryCount,
            maxStreak: payload.maxStreak,
            spriteFound: payload.spriteFound,
            echoGateCount: gateCount,
            maxCombo: payload.maxCombo || 1,
            bonusRelicsFound: payload.bonusRelicsFound || 0,
            maxBonusRelics: maxRelics,
            zeroHitClear: Boolean(payload.zeroHitClear),
            challengeTier: story.challengeTier || lv.challengeTier || null,
            lifelinesUsed: payload.lifelinesUsed || 0,
            scrollPeeks: payload.scrollPeeks || 0,
            clueStonesFound: payload.clueStonesFound || 0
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
            if (rs.invulnTimer > 0) {
                rs.invulnTimer = Math.max(0, rs.invulnTimer - dt);
                if (world.avatarParts) {
                    world.avatarParts.visible = rs.invulnTimer <= 0 || Math.floor(tSec * 16) % 2 === 0;
                }
            } else if (world.avatarParts && !world.avatarParts.visible) {
                world.avatarParts.visible = true;
            }
            if (rs.hitstopTimer > 0) {
                rs.hitstopTimer = Math.max(0, rs.hitstopTimer - dt);
            }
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

        // While a Hard-Mode Gate Challenge Modal is open, keep countdown ticking & tick lockout cooldown,
        // while pausing player movement & hazard hits so players can read the Story Scroll fairly!
        if (world.isFiveLevel && rs.gateModalOpen && rs.gateModal) {
            const gm = rs.gateModal;
            if (gm.lockoutMs > 0) {
                const prevSec = Math.ceil(gm.lockoutMs / 1000);
                gm.lockoutMs = Math.max(0, gm.lockoutMs - dt * 1000);
                const nextSec = Math.ceil(gm.lockoutMs / 1000);
                if (gm.lockoutMs === 0) {
                    gm.feedbackText = 'Seal ready — try again with fresh order!';
                    gm.feedbackKind = 'info';
                    this.reshuffleActiveGateModal();
                    this.renderGateChallengeModal();
                } else if (nextSec !== prevSec) {
                    this.renderGateChallengeModal();
                }
            }
            return;
        }

        // Player movement from keyboard + virtual thumbstick (briefly paused during 0.25s hitstop pulse)
        let mx = this.input.joyX;
        let mz = this.input.joyY;
        if (this.input.keys.has('KeyA') || this.input.keys.has('ArrowLeft')) mx -= 1;
        if (this.input.keys.has('KeyD') || this.input.keys.has('ArrowRight')) mx += 1;
        if (this.input.keys.has('KeyW') || this.input.keys.has('ArrowUp')) mz -= 1;
        if (this.input.keys.has('KeyS') || this.input.keys.has('ArrowDown')) mz += 1;

        const mag = Math.hypot(mx, mz);
        const p = world.playerGroup.position;
        if (mag > 0.05 && rs.hitstopTimer <= 0) {
            const norm = Math.min(1, mag);
            let baseSpeed = world.isFiveLevel
                ? (this.activeLevel && this.activeLevel.slowerEscort ? 5.6 : 6.8)
                : 6.2;
            if (world.isFiveLevel && Array.isArray(world.heavyArmorZones) && world.heavyArmorZones.length > 0) {
                for (let aIdx = 0; aIdx < world.heavyArmorZones.length; aIdx += 1) {
                    const az = world.heavyArmorZones[aIdx];
                    if (Math.hypot(p.x - az.x, p.z - az.z) < az.radius) {
                        baseSpeed *= 0.58;
                        break;
                    }
                }
            }
            const relMove = this.cameraRig
                ? this.cameraRig.getCameraRelativeMove(mx / mag, mz / mag)
                : { x: mx / mag, z: mz / mag };
            _tmpMove.set(relMove.x * norm * baseSpeed * dt, 0, relMove.z * norm * baseSpeed * dt);
            let nextX = Math.max(world.bounds.minX, Math.min(world.bounds.maxX, p.x + _tmpMove.x));
            let nextZ = Math.max(world.bounds.minZ, Math.min(world.bounds.maxZ, p.z + _tmpMove.z));

            // Physical barrier clamping for closed Echo Gates & raised Forest Bridges
            if (world.isFiveLevel) {
                for (let i = 0; i < world.echoGates.length; i += 1) {
                    const g = world.echoGates[i];
                    if (g.blockerActive && p.z >= g.z + 0.65 && nextZ < g.z + 0.85 && Math.abs(nextX - g.x) < g.halfWidth + 2.2) {
                        nextZ = g.z + 0.85;
                    }
                }
                for (let i = 0; i < world.bridgeLevers.length; i += 1) {
                    const bl = world.bridgeLevers[i];
                    if (bl.blockerActive && p.z >= bl.bridgeZ + 2.5 && nextZ < bl.bridgeZ + 2.7) {
                        nextZ = bl.bridgeZ + 2.7;
                        this.setMicroCue(`Pull ${bl.label} first to lower planks!`);
                    }
                }
            }

            p.x = nextX;
            p.z = nextZ;
            world.playerGroup.rotation.y = typeof stepAvatarHeading === 'function'
                ? stepAvatarHeading(world.playerGroup.rotation.y, _tmpMove.x, _tmpMove.z, dt, 14)
                : Math.atan2(_tmpMove.x, _tmpMove.z);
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

        // Smooth follow camera via Main-Map Rig (supports drag-orbit, pinch-zoom & wheel zoom)
        if (this.camera) {
            if (this.cameraRig) {
                this.cameraRig.update(this.camera, dt, p);
            } else {
                const pulseLift = rs.hitstopTimer > 0 ? Math.sin((rs.hitstopTimer / 0.25) * Math.PI) * 0.65 : 0;
                _tmpCamTarget.set(p.x * 0.85, 8.6 - pulseLift, p.z + 10.6 - pulseLift * 1.1);
                this.camera.position.lerp(_tmpCamTarget, Math.min(1, dt * 5.2));
                _tmpCamLook.set(p.x, 1.15, p.z - 2.4);
                this.camera.lookAt(_tmpCamLook);
            }
        }
    },

    stepFiveLevelTrail(dt, tSec, world) {
        const rs = this.runState;
        const lv = this.activeLevel;
        const p = world.playerGroup.position;
        const progressFrac = Math.max(0, Math.min(1, (6 - p.z) / Math.max(40, world.trailLen)));

        // Smooth sky/fog transition from start to golden dawn/sunrise (zero per-frame allocations)
        if (this.scene && this.scene.fog && this.scene.fog.color && typeof this.scene.fog.color.copy === 'function') {
            _tmpFogStart.set(world.fogStartHex);
            _tmpFogEnd.set(world.fogEndHex);
            _tmpFogCur.copy(_tmpFogStart).lerp(_tmpFogEnd, progressFrac);
            this.scene.fog.color.copy(_tmpFogCur);
        }
        if (world.dawnFlareMesh && world.dawnFlareMesh.material) {
            world.dawnFlareMesh.material.opacity = 0.18 + progressFrac * 0.34 + Math.sin(tSec * 3.0) * 0.06;
        }

        // 1. Collectibles (oil flask, bandages, water skin, supplies)
        for (let i = 0; i < world.collectibles.length; i += 1) {
            const c = world.collectibles[i];
            if (c.collected) continue;
            c.mesh.rotation.y = tSec * 2.3 + i;
            c.mesh.position.y = 0.92 + Math.sin(tSec * 3.2 + i) * 0.14;
            if (Math.hypot(p.x - c.x, p.z - c.z) < 2.3) {
                c.collected = true;
                c.mesh.visible = false;
                rs.suppliesCollected += 1;
                this.boostCombo(40);
                this.audio.playPickup();
                if (c.isVirtueStone || c.virtue) {
                    rs.virtueStonesCollected = Math.min(5, (rs.virtueStonesCollected || 0) + 1);
                    if (c.virtue && Array.isArray(rs.virtueStonesLabels)) {
                        rs.virtueStonesLabels.push(c.virtue);
                    }
                    const vTag = c.virtue ? `: ${c.virtue}` : '';
                    this.setMicroCue(`🪨 Virtue Stone ${rs.virtueStonesCollected}/5${vTag}!`);
                } else {
                    this.setMicroCue(c.label ? `${c.label} gathered!` : 'Supplies gathered!');
                }
                this.updateActiveObjectiveTarget(world);
                this.updateHudDynamic();
            }
        }

        // 1b. High-risk Bonus Relics (◆) near hazard lanes
        for (let i = 0; i < world.bonusRelics.length; i += 1) {
            const r = world.bonusRelics[i];
            if (r.collected) continue;
            r.mesh.rotation.y = tSec * 3.1 + i;
            r.mesh.position.y = 1.05 + Math.sin(tSec * 3.8 + i) * 0.16;
            if (Math.hypot(p.x - r.x, p.z - r.z) < 2.2) {
                r.collected = true;
                r.mesh.visible = false;
                rs.bonusRelicsFound += 1;
                this.boostCombo(60);
                this.audio.playSpriteFound();
                this.setMicroCue(`◆ ${r.label} found! +60 ×${rs.comboMultiplier}`);
                this.updateHudDynamic();
            }
        }

        // 1b2. Hidden Clue Stones (🔍) off-path near hazards on Hard-Mode Pilot levels
        if (Array.isArray(world.clueStones) && world.clueStones.length > 0) {
            for (let i = 0; i < world.clueStones.length; i += 1) {
                const cs = world.clueStones[i];
                if (cs.collected) continue;
                if (cs.crystal) {
                    cs.crystal.rotation.y = tSec * 2.6 + i;
                    cs.crystal.position.y = 1.24 + Math.sin(tSec * 3.5 + i) * 0.14;
                }
                if (cs.ring) {
                    const pulse = 1 + Math.sin(tSec * 4.0 + i) * 0.12;
                    cs.ring.scale.set(pulse, pulse, 1);
                }
                if (Math.hypot(p.x - cs.x, p.z - cs.z) < 2.3) {
                    cs.collected = true;
                    if (cs.group) cs.group.visible = false;
                    rs.clueStonesFound = Math.min(2, (rs.clueStonesFound || 0) + 1);
                    if (Array.isArray(rs.collectedClueHints)) {
                        rs.collectedClueHints.push({ id: cs.id, label: cs.label, hint: cs.hint });
                    }
                    rs.currentScore += 35;
                    this.audio.playSpriteFound();
                    this.setMicroCue(`🔍 Clue Stone ${rs.clueStonesFound}/${rs.totalClueStones}: ${cs.label} (+35)`);
                    this.updateHudDynamic();
                }
            }
        }

        // 1c. Interactive Wooden Bridge Levers (Lv 3 Briar Forest & Broken Bridge)
        for (let i = 0; i < world.bridgeLevers.length; i += 1) {
            const bl = world.bridgeLevers[i];
            if (!bl.pulled && Math.hypot(p.x - bl.leverX, p.z - bl.leverZ) < 2.5) {
                this.pullBridgeLever(bl);
            }
            if (bl.pulled && bl.openProgress < 1) {
                bl.openProgress = Math.min(1, bl.openProgress + dt * 2.0);
                if (bl.bridgePivot) {
                    bl.bridgePivot.rotation.x = (1 - bl.openProgress) * (Math.PI * 0.42);
                }
            }
        }

        // 1d. Sequential Care Stations inside the Roadside Inn (Lv 5)
        for (let i = 0; i < world.careStations.length; i += 1) {
            const st = world.careStations[i];
            if (st.completed) continue;
            if (st.orb) {
                st.orb.rotation.y = tSec * 2.5 + i;
                st.orb.position.y = 1.3 + Math.sin(tSec * 3.4 + i) * 0.14;
            }
            // Enforce sequential care order (Clean -> Bandage -> Rest -> 2 Silver Coins)
            const prevDone = i === 0 || world.careStations[i - 1].completed;
            if (prevDone && Math.hypot(p.x - st.x, p.z - st.z) < 2.4) {
                this.completeCareStation(st);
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
                this.setMicroCue('Decoy shortcuts fade — stay with those in need.');
            }
        }

        // 3. Companion join & steady escort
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

        // 3b. Signature Wave 1B Story Touches (Bleat Beacon, Companion Lamb & Basket Carry)
        if (world.bleatBeaconRing && world.bleatBeaconRing.visible && world.bleatBeaconOrigin) {
            world.bleatBeaconAge = (world.bleatBeaconAge || 0) + dt;
            const cycle = world.bleatBeaconAge % 2.8;
            const sc = 1 + (cycle / 2.8) * 8.5;
            world.bleatBeaconRing.scale.set(sc, sc, 1);
            if (world.bleatBeaconRing.material) {
                world.bleatBeaconRing.material.opacity = Math.max(0, (1 - cycle / 2.8) * 0.72);
            }
            rs.chimeCooldown -= dt;
            if (rs.chimeCooldown <= 0) {
                rs.chimeCooldown = 3.2;
                const dist = Math.hypot(p.x - world.bleatBeaconOrigin.x, p.z - world.bleatBeaconOrigin.z);
                this.audio.playDistantChime(Math.min(1, dist / 52));
            }
        }
        if (world.companionLambGroup) {
            const lp = world.companionLambGroup.position;
            const dxL = p.x - lp.x;
            const dzL = (p.z + 1.4) - lp.z;
            const distL = Math.hypot(dxL, dzL);
            if (distL > 1.35) {
                const lambSpeed = distL > 9.0 ? 7.6 : 5.6;
                lp.x += (dxL / distL) * lambSpeed * dt;
                lp.z += (dzL / distL) * lambSpeed * dt;
                lp.y = Math.abs(Math.sin(tSec * 8.4)) * 0.14;
                world.companionLambGroup.rotation.y = Math.atan2(p.x - lp.x, p.z - lp.z);
            } else {
                lp.y = Math.abs(Math.sin(tSec * 3.2)) * 0.04;
            }
        }
        if (world.basketCarryGroup) {
            world.basketCarryGroup.position.y = Math.sin(tSec * 4.2) * 0.04;
        }
        if (world.hearthBloomOrb) {
            const bloomBase = 1 + (world.hearthBloomLevel || 0) * 0.24;
            const pulse = bloomBase + Math.sin(tSec * 2.8) * 0.06;
            world.hearthBloomOrb.scale.set(pulse, pulse, pulse);
        }
        // 3c. Signature Wave 2B Touches (Prayer Pulse Calm Ring, Courage Pulse & Fear-Shadow Shatter)
        if (world.prayerPulseRing) {
            if (world.prayerPulseAge < 1.6) {
                world.prayerPulseAge += dt;
                const prog = Math.min(1, world.prayerPulseAge / 1.6);
                const sc = 1 + prog * 11.5;
                world.prayerPulseRing.scale.set(sc, sc, 1);
                if (world.prayerPulseRing.material) {
                    world.prayerPulseRing.material.opacity = (1 - prog) * 0.78;
                }
            } else if (world.prayerPulseRing.material && world.prayerPulseRing.material.opacity > 0) {
                world.prayerPulseRing.material.opacity = 0;
            }
        }
        if (world.couragePulseRing) {
            if (world.couragePulseAge < 1.6) {
                world.couragePulseAge += dt;
                const prog = Math.min(1, world.couragePulseAge / 1.6);
                const sc = 1 + prog * 12.0;
                world.couragePulseRing.scale.set(sc, sc, 1);
                if (world.couragePulseRing.material) {
                    world.couragePulseRing.material.opacity = (1 - prog) * 0.82;
                }
            } else if (world.couragePulseRing.material && world.couragePulseRing.material.opacity > 0) {
                world.couragePulseRing.material.opacity = 0;
            }
        }
        if (world.fearShadowShattered && world.fearShadowBarrier) {
            if (world.fearShadowShatterAge < 1.8) {
                world.fearShadowShatterAge += dt;
                const prog = Math.min(1, world.fearShadowShatterAge / 1.8);
                if (Array.isArray(world.fearShadowShards)) {
                    for (let sIdx = 0; sIdx < world.fearShadowShards.length; sIdx += 1) {
                        const sh = world.fearShadowShards[sIdx];
                        sh.mesh.position.set(
                            sh.baseX + sh.dirX * prog * 2.4,
                            sh.baseY + sh.dirY * prog * 2.0,
                            -prog * 3.5
                        );
                        sh.mesh.rotation.y = prog * 5.0;
                        if (sh.mesh.material) sh.mesh.material.opacity = (1 - prog) * 0.9;
                    }
                }
            } else {
                world.fearShadowBarrier.visible = false;
            }
        }

        // 4. Escalating Hazards (dust gusts, rotating watch-lantern beams, shadow waves, shadow-lions)
        let playerSheltered = false;
        if (Array.isArray(world.shelterBoulders) && world.shelterBoulders.length > 0) {
            for (let bIdx = 0; bIdx < world.shelterBoulders.length; bIdx += 1) {
                const sb = world.shelterBoulders[bIdx];
                if (Math.hypot(p.x - sb.x, p.z - sb.z) < sb.radius) {
                    playerSheltered = true;
                    break;
                }
            }
        }
        for (let i = 0; i < world.hazards.length; i += 1) {
            const h = world.hazards[i];
            if (h.freezeTimer > 0) {
                h.freezeTimer = Math.max(0, h.freezeTimer - dt);
                if (h.peaceRing) h.peaceRing.visible = h.freezeTimer > 0;
                continue;
            }
            if (h.peaceRing && h.peaceRing.visible) {
                h.peaceRing.visible = false;
            }
            if (h.type === 'watch_beam') {
                h.group.rotation.y = Math.sin(tSec * h.speed + h.phase) * 0.95;
                h.group.position.x = h.baseX + Math.sin(tSec * h.speed * 0.7 + h.phase) * h.amp;
            } else {
                h.group.position.x = h.baseX + Math.sin(tSec * h.speed + h.phase) * h.amp;
                h.group.rotation.y = h.type === 'shadow_lion' ? (Math.cos(tSec * h.speed + h.phase) >= 0 ? Math.PI / 2 : -Math.PI / 2) : (tSec * 2.4);
            }
            if (rs.invulnTimer <= 0 && rs.hazardCooldown <= 0 && !(playerSheltered && h.type === 'shadow_wave')) {
                const dxH = p.x - h.group.position.x;
                const dzH = p.z - h.z;
                const dh = Math.hypot(dxH, dzH);
                if (dh < h.radius) {
                    const invD = dh > 0.01 ? (1.15 / dh) : 0;
                    const pushX = dh > 0.01 ? dxH * invD : 0;
                    const pushZ = dh > 0.01 ? dzH * invD : 1.15;
                    const label = h.type === 'watch_beam'
                        ? 'Watch-lantern beam hit!'
                        : (h.type === 'shadow_lion' ? 'Shadow patrol hit! Use Prayer Pulse!' : 'Dust gust hit!');
                    this.applyLanternHit(label, pushX, pushZ);
                }
            }
        }

        // 5. Checkpoint Arches (Beats 1 & 2 + checkpoint respawn anchor!)
        for (let i = 0; i < world.checkpointArches.length; i += 1) {
            const arch = world.checkpointArches[i];
            if (arch.reached) continue;
            if (p.z <= arch.z + 1.4) {
                arch.reached = true;
                if (world.lastCheckpointPos) {
                    world.lastCheckpointPos.set(arch.x, 0, arch.z + 1.2);
                }
                if (arch.mat && arch.mat.color && typeof arch.mat.color.setHex === 'function') {
                    arch.mat.color.setHex(0x4ade80);
                }
                this.advanceBeat(arch.index, arch.cue || 'Checkpoint reached!');
            }
        }

        // 6. Physical 3D Echo Gates — approach banner, physical door opening animation & lane trigger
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
            // Smoothly swing doors / lower drawbridge / roll entrance stone open physically!
            if (g.opening && g.openProgress < 1) {
                g.openProgress = Math.min(1, g.openProgress + dt * 2.2);
                if (g.drawbridgePivot) {
                    g.drawbridgePivot.rotation.x = -g.openProgress * (Math.PI * 0.49);
                } else if (g.rollingStonePivot) {
                    g.rollingStonePivot.position.x = g.openProgress * (g.rollingDistance || 6.0);
                    if (g.rollingStoneDisc) g.rollingStoneDisc.rotation.z = -g.openProgress * Math.PI * 1.15;
                } else {
                    if (g.doorLeftPivot) g.doorLeftPivot.rotation.y = -g.openProgress * 1.48;
                    if (g.doorRightPivot) g.doorRightPivot.rotation.y = g.openProgress * 1.48;
                }
            }
            if (g.cleared) continue;

            if (g.modalDismissCooldown > 0) {
                g.modalDismissCooldown = Math.max(0, g.modalDismissCooldown - dt);
            }

            const dzToGate = p.z - g.z;
            if (dzToGate <= 22 && dzToGate >= -2 && nearGateIdx === -1) {
                nearGateIdx = i;
            }
            // Stepping onto a choice pad / approaching closed gate
            if (this.isHardPilotLevel()) {
                if (p.z <= g.z + 2.15 && p.z >= g.z + 0.55 && Math.abs(p.x - g.x) <= g.halfWidth + 0.8 && rs.invulnTimer <= 0 && !rs.gateModalOpen && g.modalDismissCooldown <= 0) {
                    this.openGateChallengeModal(i);
                }
            } else if (p.z <= g.z + 1.95 && p.z >= g.z + 0.55 && Math.abs(p.x - g.x) <= g.halfWidth && rs.invulnTimer <= 0) {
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

        // 7. Update active directional beacon toward active multi-step objective
        this.updateActiveObjectiveTarget(world);

        // 8. Goal arrival check (all Echo Gates cleared + all care stations completed + reached exit)
        const allGatesCleared = world.echoGates.every((g) => g.cleared);
        const allStationsDone = world.careStations.every((st) => st.completed);
        const dGoal = Math.hypot(p.x - (world.goalX || 0), p.z - world.goalZ);
        if (dGoal < 5.0) {
            if (!allGatesCleared) {
                this.setMicroCue('Open the remaining Echo Gate first!');
            } else if (!allStationsDone) {
                this.setMicroCue(
                    rs.hasTwelveBasketsCounter
                        ? 'Gather all twelve leftover baskets first!'
                        : (world.slug === 'lost-sheep' ? 'Complete the shepherd stations first!' : 'Finish the stations inside first!')
                );
            } else {
                const finalCue = (lv && Array.isArray(lv.checkpoints) && lv.checkpoints[2] && lv.checkpoints[2].cue)
                    || 'Safe shelter welcomes you both!';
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

        const gType = g.data && g.data.gateType ? String(g.data.gateType) : 'standard';
        let isCorrect = false;
        if (gType === 'letter_cipher') {
            isCorrect = typeof chosenLane === 'string'
                && chosenLane.trim().toUpperCase() === String(g.data.answerWord || '').trim().toUpperCase();
        } else if (gType === 'word_bank') {
            if (typeof chosenLane === 'string') {
                isCorrect = chosenLane.trim().toLowerCase() === String(g.data.answerWord || '').trim().toLowerCase();
            } else {
                isCorrect = Number(chosenLane) === Number(g.data.correctIndex);
            }
        } else {
            isCorrect = Number(chosenLane) === Number(g.data.correctIndex);
        }

        if (isCorrect) {
            if (rs.gateModalOpen) {
                this.closeGateChallengeModal(false);
            }
            g.cleared = true;
            g.blockerActive = false;
            g.opening = true;
            g.openProgress = Math.max(g.openProgress || 0, 0.12);
            // Begin immediate physical motion so door visually moves on the very same tick
            if (g.drawbridgePivot) {
                g.drawbridgePivot.rotation.x = -g.openProgress * (Math.PI * 0.49);
            } else if (g.rollingStonePivot) {
                g.rollingStonePivot.position.x = g.openProgress * (g.rollingDistance || 6.0);
                if (g.rollingStoneDisc) g.rollingStoneDisc.rotation.z = -g.openProgress * Math.PI * 1.15;
            } else {
                if (g.doorLeftPivot) g.doorLeftPivot.rotation.y = -g.openProgress * 1.48;
                if (g.doorRightPivot) g.doorRightPivot.rotation.y = g.openProgress * 1.48;
            }
            g.flareAge = 0;
            rs.hitstopTimer = 0.25;
            rs.echoGatesCleared += 1;

            if (!g.hadWrongAttempt) {
                rs.echoFirstTryCount += 1;
                this.boostCombo(120);
            } else {
                rs.currentScore += 60;
            }

            if (world.lastCheckpointPos) {
                world.lastCheckpointPos.set(g.x, 0, g.z + 2.2);
            }

            for (let j = 0; j < g.laneMeshes.length; j += 1) {
                const lm = g.laneMeshes[j];
                if (lm.lMat && lm.lMat.color && typeof lm.lMat.color.setHex === 'function') {
                    lm.lMat.color.setHex(j === Number(chosenLane) || gType !== 'standard' ? 0x4ade80 : 0x64748b);
                }
            }
            // Light stepping stones forward so player walks through naturally (ZERO teleport!)
            if (Array.isArray(g.steppingStones)) {
                for (let sIdx = 0; sIdx < g.steppingStones.length; sIdx += 1) {
                    const st = g.steppingStones[sIdx];
                    if (st.mat && st.mat.color) st.mat.color.setHex(0x4ade80);
                    if (st.mat) st.mat.emissiveIntensity = 0.85;
                }
            }

            this.audio.playGateCorrect(rs.comboMultiplier);
            rs.echoFeedbackKind = 'good';
            rs.echoFeedbackText = `✨ Gate Open! ${g.data.echoLine} (${g.data.verseRef})`;
            rs.echoFeedbackTimer = 3.8;
            rs.activeEchoGateIndex = -1;
            this.setMicroCue(g.data.echoLine);
            this.updateActiveObjectiveTarget(world);
            this.updateHudDynamic();
            this.updateEchoBanner();
            return true;
        }

        // Wrong gate -> gentle local pushback (never teleport across zones), -1 Lantern Charge, -10s (hard) / -5s (standard), Combo -> x1!
        g.hadWrongAttempt = true;
        const isHard = this.isHardPilotLevel();
        const wrongPen = isHard
            ? (Number(this.activeLevel && this.activeLevel.wrongGatePenaltySeconds)
                || Number(this.story && this.story.wrongGatePenaltySeconds)
                || 10)
            : 5;
        if (isHard) {
            this.applyLanternHit(`Seal resisted (${g.data.verseRef})! Read the Story Scroll or use a Clue Stone.`, 0, 1.25, { penaltySec: wrongPen });
        } else {
            const rightChoice = g.data.choices && g.data.choices[g.data.correctIndex] ? g.data.choices[g.data.correctIndex] : '';
            this.applyLanternHit(`Not quite! Hint (${g.data.verseRef}): "${rightChoice.slice(0, 24)}"`, 0, 1.25, { penaltySec: wrongPen });
        }
        return false;
    },

    buildCipherTilePool(answerWord, decoyLetters, seedInt, lockedSlots, prevKey = '') {
        const word = String(answerWord || '').trim().toUpperCase();
        const lockedMap = lockedSlots || {};
        const letters = [];
        for (let i = 0; i < word.length; i += 1) {
            if (!lockedMap[i]) {
                letters.push({ tileId: `a-${i}-${seedInt}`, letter: word[i], used: false });
            }
        }
        const decoys = Array.isArray(decoyLetters) ? decoyLetters : [];
        for (let d = 0; d < decoys.length; d += 1) {
            letters.push({ tileId: `d-${d}-${seedInt}`, letter: String(decoys[d] || '').toUpperCase(), used: false });
        }
        const indices = letters.map((_, idx) => idx);
        const shuffledIdx = deterministicShuffleArray(indices, seedInt, prevKey);
        return shuffledIdx.map((idx) => letters[idx]);
    },

    openGateChallengeModal(gateIndex) {
        const world = this.world;
        const rs = this.runState;
        if (!world || !Array.isArray(world.echoGates)) return false;
        const g = world.echoGates[gateIndex];
        if (!g || g.cleared || !g.data) return false;

        this.input.keys.clear();
        this.input.joyPointerId = null;
        this.input.joyX = 0;
        this.input.joyY = 0;

        const gType = g.data.gateType || 'hard_choice';
        const baseSeed = hashStringSeed(`${this.story && this.story.slug}-${this.levelNum}-${g.data.id || gateIndex}`);
        const gm = {
            gateIndex,
            gateId: g.data.id || `gate-${gateIndex}`,
            gateType: gType,
            attemptSeed: 1,
            baseSeed,
            choiceOrder: [],
            eliminatedIndices: new Set(),
            lockedSlots: {},
            typedSlots: [],
            tilePool: [],
            scrollOpen: false,
            scrollPeekedThisGate: false,
            lifelineUsedCountThisGate: 0,
            lockoutMs: 0,
            feedbackText: '',
            feedbackKind: 'info'
        };

        if (gType === 'hard_choice') {
            const len = Array.isArray(g.data.choices) ? g.data.choices.length : 4;
            gm.choiceOrder = deterministicShuffleArray(Array.from({ length: len }, (_, i) => i), baseSeed + 1);
        } else if (gType === 'word_bank') {
            const len = Array.isArray(g.data.wordBank) ? g.data.wordBank.length : 8;
            gm.choiceOrder = deterministicShuffleArray(Array.from({ length: len }, (_, i) => i), baseSeed + 1);
        } else if (gType === 'letter_cipher') {
            const word = String(g.data.answerWord || '').trim().toUpperCase();
            gm.typedSlots = Array.from({ length: word.length }, () => null);
            gm.tilePool = this.buildCipherTilePool(word, g.data.decoyLetters, baseSeed + 1, gm.lockedSlots);
        }

        rs.gateModalOpen = true;
        rs.gateModal = gm;
        this.audio.playSoftClick();
        this.renderGateChallengeModal();
        return true;
    },

    closeGateChallengeModal(stepBack = false) {
        const rs = this.runState;
        const gm = rs.gateModal;
        const world = this.world;
        if (stepBack && gm && world && world.echoGates && world.echoGates[gm.gateIndex]) {
            const g = world.echoGates[gm.gateIndex];
            g.modalDismissCooldown = 1.6;
            if (world.playerGroup) {
                world.playerGroup.position.z = Math.min(world.bounds.maxZ, g.z + 3.4);
            }
        }
        rs.gateModalOpen = false;
        rs.gateModal = null;
        if (this.gateModalEl) {
            this.gateModalEl.hidden = true;
            this.gateModalEl.innerHTML = '';
        }
    },

    reshuffleActiveGateModal() {
        const rs = this.runState;
        const gm = rs.gateModal;
        if (!gm || !this.world || !this.world.echoGates) return;
        const g = this.world.echoGates[gm.gateIndex];
        if (!g || !g.data) return;

        gm.attemptSeed += 1;
        const seed = gm.baseSeed + gm.attemptSeed * 97;
        if (gm.gateType === 'hard_choice' || gm.gateType === 'word_bank') {
            const prevKey = gm.choiceOrder.join(',');
            gm.choiceOrder = deterministicShuffleArray(gm.choiceOrder, seed, prevKey);
        } else if (gm.gateType === 'letter_cipher') {
            const word = String(g.data.answerWord || '').trim().toUpperCase();
            const prevKey = gm.tilePool.map((t) => t.letter).join(',');
            gm.typedSlots = Array.from({ length: word.length }, (_, idx) => (
                gm.lockedSlots[idx] ? { letter: gm.lockedSlots[idx], locked: true, tileId: null } : null
            ));
            gm.tilePool = this.buildCipherTilePool(word, g.data.decoyLetters, seed, gm.lockedSlots, prevKey);
        }
    },

    handleGateWrongAttempt(g, gm, reasonLabel) {
        const rs = this.runState;
        const lv = this.activeLevel;
        g.hadWrongAttempt = true;
        const wrongPen = Number(lv && lv.wrongGatePenaltySeconds)
            || Number(this.story && this.story.wrongGatePenaltySeconds)
            || 10;
        const lockoutMs = Number(lv && lv.wrongGateLockoutMs)
            || Number(this.story && this.story.wrongGateLockoutMs)
            || 4000;

        this.applyLanternHit(reasonLabel, 0, 0, { penaltySec: wrongPen, skipPushback: true });
        // If Lantern Charges hit 0, applyLanternHit already closed modal & relit at latest checkpoint!
        if (!rs.gateModalOpen || !rs.gateModal) {
            return false;
        }
        gm.lockoutMs = lockoutMs;
        if (gm.gateType === 'letter_cipher') {
            const word = String(g.data.answerWord || '').trim().toUpperCase();
            gm.typedSlots = Array.from({ length: word.length }, (_, idx) => (
                gm.lockedSlots[idx] ? { letter: gm.lockedSlots[idx], locked: true, tileId: null } : null
            ));
            for (let i = 0; i < gm.tilePool.length; i += 1) {
                gm.tilePool[i].used = false;
            }
        }
        const lockSec = Math.max(1, Math.ceil(gm.lockoutMs / 1000));
        gm.feedbackKind = 'warn';
        gm.feedbackText = `Seal cooling… ${lockSec}s — read the Story Scroll or check a Clue Stone! (-1 🔥, -${wrongPen}s, ×1)`;
        this.renderGateChallengeModal();
        return false;
    },

    handleGateHardChoice(origIdx) {
        const rs = this.runState;
        const gm = rs.gateModal;
        if (!rs.gateModalOpen || !gm || gm.gateType !== 'hard_choice' || gm.lockoutMs > 0) return false;
        if (gm.eliminatedIndices.has(origIdx)) return false;
        const g = this.world && this.world.echoGates && this.world.echoGates[gm.gateIndex];
        if (!g || g.cleared) return false;

        if (Number(origIdx) === Number(g.data.correctIndex)) {
            return this.resolveEchoGateChoice(gm.gateIndex, origIdx);
        }
        return this.handleGateWrongAttempt(g, gm, 'Not quite — check the passage carefully!');
    },

    handleGateWordBank(origIdx) {
        const rs = this.runState;
        const gm = rs.gateModal;
        if (!rs.gateModalOpen || !gm || gm.gateType !== 'word_bank' || gm.lockoutMs > 0) return false;
        if (gm.eliminatedIndices.has(origIdx)) return false;
        const g = this.world && this.world.echoGates && this.world.echoGates[gm.gateIndex];
        if (!g || g.cleared) return false;

        const chosenWord = Array.isArray(g.data.wordBank) ? g.data.wordBank[origIdx] : '';
        if (String(chosenWord).trim().toLowerCase() === String(g.data.answerWord || '').trim().toLowerCase()) {
            return this.resolveEchoGateChoice(gm.gateIndex, chosenWord);
        }
        return this.handleGateWrongAttempt(g, gm, `"${chosenWord}" does not fit ${g.data.verseRef}.`);
    },

    handleCipherTileTap(tileId) {
        const rs = this.runState;
        const gm = rs.gateModal;
        if (!rs.gateModalOpen || !gm || gm.gateType !== 'letter_cipher' || gm.lockoutMs > 0) return false;
        const tile = gm.tilePool.find((t) => t.tileId === tileId);
        if (!tile || tile.used) return false;
        const emptyIdx = gm.typedSlots.findIndex((s) => s === null);
        if (emptyIdx < 0) return false;
        tile.used = true;
        gm.typedSlots[emptyIdx] = { letter: tile.letter, locked: false, tileId: tile.tileId };
        this.audio.playSoftClick();
        this.renderGateChallengeModal();
        return true;
    },

    handleCipherBackspace() {
        const rs = this.runState;
        const gm = rs.gateModal;
        if (!rs.gateModalOpen || !gm || gm.gateType !== 'letter_cipher' || gm.lockoutMs > 0) return false;
        for (let i = gm.typedSlots.length - 1; i >= 0; i -= 1) {
            const slot = gm.typedSlots[i];
            if (slot && !slot.locked) {
                const tile = gm.tilePool.find((t) => t.tileId === slot.tileId);
                if (tile) tile.used = false;
                gm.typedSlots[i] = null;
                this.audio.playSoftClick();
                this.renderGateChallengeModal();
                return true;
            }
        }
        return false;
    },

    handleCipherClear() {
        const rs = this.runState;
        const gm = rs.gateModal;
        if (!rs.gateModalOpen || !gm || gm.gateType !== 'letter_cipher' || gm.lockoutMs > 0) return false;
        for (let i = 0; i < gm.typedSlots.length; i += 1) {
            const slot = gm.typedSlots[i];
            if (slot && !slot.locked) {
                const tile = gm.tilePool.find((t) => t.tileId === slot.tileId);
                if (tile) tile.used = false;
                gm.typedSlots[i] = null;
            }
        }
        this.audio.playSoftClick();
        this.renderGateChallengeModal();
        return true;
    },

    handleCipherSubmit() {
        const rs = this.runState;
        const gm = rs.gateModal;
        if (!rs.gateModalOpen || !gm || gm.gateType !== 'letter_cipher' || gm.lockoutMs > 0) return false;
        const g = this.world && this.world.echoGates && this.world.echoGates[gm.gateIndex];
        if (!g || g.cleared) return false;
        if (gm.typedSlots.some((s) => s === null)) {
            gm.feedbackKind = 'warn';
            gm.feedbackText = 'Fill every blank letter tile before unlocking the gate.';
            this.renderGateChallengeModal();
            return false;
        }
        const assembled = gm.typedSlots.map((s) => s.letter).join('');
        if (assembled.toUpperCase() === String(g.data.answerWord || '').trim().toUpperCase()) {
            return this.resolveEchoGateChoice(gm.gateIndex, assembled);
        }
        return this.handleGateWrongAttempt(g, gm, `"${assembled}" did not unlock the Scripture seal.`);
    },

    toggleGateStoryScroll() {
        const rs = this.runState;
        const gm = rs.gateModal;
        if (!rs.gateModalOpen || !gm) return false;
        const g = this.world && this.world.echoGates && this.world.echoGates[gm.gateIndex];
        gm.scrollOpen = !gm.scrollOpen;
        if (gm.scrollOpen && !gm.scrollPeekedThisGate) {
            const peekPen = Number(this.activeLevel && this.activeLevel.scrollPeekPenaltySeconds)
                || Number(this.story && this.story.scrollPeekPenaltySeconds)
                || 10;
            gm.scrollPeekedThisGate = true;
            rs.scrollPeeks = (rs.scrollPeeks || 0) + 1;
            rs.penaltySec += peekPen;
            rs.remainingSec = Math.max(0, rs.timeLimitSec - rs.elapsedSec - rs.penaltySec);
            if (g) g.hadWrongAttempt = true; // Forfeits First-Try bonus on this gate
            gm.feedbackKind = 'info';
            gm.feedbackText = `📖 Story Scroll opened (-${peekPen}s). Read closely to find the exact detail!`;
            this.updateHudTimer();
            this.updateHudDynamic();
        }
        this.audio.playSoftClick();
        this.renderGateChallengeModal();
        return true;
    },

    useGateLifeline() {
        const rs = this.runState;
        const gm = rs.gateModal;
        if (!rs.gateModalOpen || !gm || rs.lifelinesRemaining <= 0) return false;
        const g = this.world && this.world.echoGates && this.world.echoGates[gm.gateIndex];
        if (!g || !g.data) return false;

        if (gm.gateType === 'hard_choice') {
            if (gm.eliminatedIndices.size >= 2) return false;
            const wrongIndices = gm.choiceOrder.filter((idx) => idx !== Number(g.data.correctIndex) && !gm.eliminatedIndices.has(idx));
            const toCut = wrongIndices.slice(0, 2);
            if (toCut.length === 0) return false;
            toCut.forEach((idx) => gm.eliminatedIndices.add(idx));
            gm.feedbackKind = 'info';
            gm.feedbackText = '💡 Lifeline used: 2 wrong choices eliminated (50/50)!';
        } else if (gm.gateType === 'word_bank') {
            if (gm.eliminatedIndices.size >= 4) return false;
            const preferred = Array.isArray(g.data.decoyEliminateIndices)
                ? g.data.decoyEliminateIndices.filter((idx) => idx !== Number(g.data.correctIndex) && !gm.eliminatedIndices.has(idx))
                : [];
            const fallbackWrong = gm.choiceOrder.filter((idx) => idx !== Number(g.data.correctIndex) && !gm.eliminatedIndices.has(idx) && !preferred.includes(idx));
            const toCut = [...preferred, ...fallbackWrong].slice(0, 4);
            if (toCut.length === 0) return false;
            toCut.forEach((idx) => gm.eliminatedIndices.add(idx));
            gm.feedbackKind = 'info';
            gm.feedbackText = '💡 Lifeline used: 4 decoy words eliminated — 4 remain!';
        } else if (gm.gateType === 'letter_cipher') {
            const word = String(g.data.answerWord || '').trim().toUpperCase();
            const unrevealed = [];
            for (let i = 0; i < word.length; i += 1) {
                if (!gm.lockedSlots[i]) unrevealed.push(i);
            }
            if (unrevealed.length === 0) return false;
            // Lock 2 unrevealed exact letters (first unrevealed + last unrevealed for crisp clues)
            const picks = unrevealed.length === 1
                ? [unrevealed[0]]
                : [unrevealed[0], unrevealed[unrevealed.length - 1]];
            for (let pIdx = 0; pIdx < picks.length; pIdx += 1) {
                const slotPos = picks[pIdx];
                gm.lockedSlots[slotPos] = word[slotPos];
            }
            // Rebuild unlocked tile pool cleanly while preserving locked gold letters in place
            gm.typedSlots = Array.from({ length: word.length }, (_, idx) => (
                gm.lockedSlots[idx] ? { letter: gm.lockedSlots[idx], locked: true, tileId: null } : null
            ));
            gm.tilePool = this.buildCipherTilePool(word, g.data.decoyLetters, gm.baseSeed + gm.attemptSeed * 97 + Object.keys(gm.lockedSlots).length * 13, gm.lockedSlots);
            gm.feedbackKind = 'info';
            gm.feedbackText = `💡 Lifeline used: ${picks.length} exact letters locked in gold!`;
        } else {
            return false;
        }

        rs.lifelinesRemaining = Math.max(0, rs.lifelinesRemaining - 1);
        rs.lifelinesUsed = Math.min(2, (rs.lifelinesUsed || 0) + 1);
        gm.lifelineUsedCountThisGate += 1;
        this.audio.playPickup();
        this.updateHudDynamic();
        this.renderGateChallengeModal();
        return true;
    },

    renderGateChallengeModal() {
        if (!this.gateModalEl) return;
        const rs = this.runState;
        const gm = rs.gateModal;
        const lv = this.activeLevel;
        if (!rs.gateModalOpen || !gm || !this.world || !this.world.echoGates) {
            this.gateModalEl.hidden = true;
            this.gateModalEl.innerHTML = '';
            return;
        }
        const g = this.world.echoGates[gm.gateIndex];
        if (!g || !g.data) {
            this.gateModalEl.hidden = true;
            this.gateModalEl.innerHTML = '';
            return;
        }

        const isLockedOut = gm.lockoutMs > 0;
        const lockSec = Math.max(1, Math.ceil(gm.lockoutMs / 1000));
        const typeLabelMap = {
            hard_choice: '🧠 4-Choice Lock',
            word_bank: '📝 8-Word Fill-in-the-Blank',
            letter_cipher: '🔤 Letter-Tile Scripture Cipher'
        };
        const typeLabel = typeLabelMap[gm.gateType] || '🚪 Hard Echo Gate';
        const peekPen = Number(lv && lv.scrollPeekPenaltySeconds) || 10;

        // Clue Stone banner (free automatic hint if player found Clue Stones in the 3D diorama!)
        let clueBannerHtml = '';
        if (rs.clueStonesFound > 0) {
            const clueHintText = g.data.clueHint
                || (rs.collectedClueHints[rs.collectedClueHints.length - 1] && rs.collectedClueHints[rs.collectedClueHints.length - 1].hint)
                || '';
            const stoneHintsList = rs.collectedClueHints
                .map((c) => `<li><strong>${escapeHtml(c.label)}:</strong> ${escapeHtml(c.hint)}</li>`)
                .join('');
            clueBannerHtml = `
                <div class="ksr-gate-clue-banner" data-ksr-gate-clue-banner="1">
                    <div class="ksr-gate-clue-banner__title">🔍 Clue Stone Insight (${rs.clueStonesFound}/${rs.totalClueStones} collected · Free)</div>
                    ${clueHintText ? `<p class="ksr-gate-clue-banner__gate">${escapeHtml(clueHintText)}</p>` : ''}
                    ${stoneHintsList ? `<ul class="ksr-gate-clue-banner__list">${stoneHintsList}</ul>` : ''}
                </div>
            `;
        }

        // Inline Story Scroll panel (plain text, ZERO answer highlighting!)
        let scrollPanelHtml = '';
        if (gm.scrollOpen && lv && lv.storyScroll) {
            scrollPanelHtml = `
                <div class="ksr-story-scroll-panel" data-ksr-story-scroll-panel="1">
                    <div class="ksr-story-scroll-panel__head">
                        <strong>📖 ${escapeHtml(lv.storyScroll.title || 'Story Scroll')}</strong>
                        <span class="ksr-scripture-pill">${escapeHtml(lv.storyScroll.ref || lv.scriptureRef || '')}</span>
                    </div>
                    <p class="ksr-story-scroll-panel__text">${escapeHtml(lv.storyScroll.excerpt || '')}</p>
                </div>
            `;
        }

        // Body by gateType (100% delegated button taps, zero free-text inputs)
        let bodyHtml = '';
        if (gm.gateType === 'hard_choice') {
            const choices = Array.isArray(g.data.choices) ? g.data.choices : [];
            const btnsHtml = gm.choiceOrder.map((origIdx) => {
                const eliminated = gm.eliminatedIndices.has(origIdx);
                const disabledAttr = (eliminated || isLockedOut) ? 'disabled' : '';
                return `
                    <button type="button"
                        class="ksr-gate-choice-btn ${eliminated ? 'ksr-gate-choice-btn--eliminated' : ''}"
                        data-ksr-gate-choice="${origIdx}"
                        ${disabledAttr}>
                        ${escapeHtml(choices[origIdx] || '')}
                    </button>
                `;
            }).join('');
            bodyHtml = `
                <p class="ksr-gate-prompt">${escapeHtml(g.data.prompt || '')}</p>
                <div class="ksr-gate-choice-grid" data-ksr-hard-choice-grid="1">${btnsHtml}</div>
            `;
        } else if (gm.gateType === 'word_bank') {
            const words = Array.isArray(g.data.wordBank) ? g.data.wordBank : [];
            const chipsHtml = gm.choiceOrder.map((origIdx) => {
                const eliminated = gm.eliminatedIndices.has(origIdx);
                const disabledAttr = (eliminated || isLockedOut) ? 'disabled' : '';
                return `
                    <button type="button"
                        class="ksr-gate-word-chip ${eliminated ? 'ksr-gate-word-chip--eliminated' : ''}"
                        data-ksr-gate-word="${origIdx}"
                        ${disabledAttr}>
                        ${escapeHtml(words[origIdx] || '')}
                    </button>
                `;
            }).join('');
            bodyHtml = `
                <div class="ksr-gate-passage-card">${escapeHtml(g.data.blankSentence || g.data.prompt || '')}</div>
                <div class="ksr-gate-word-grid" data-ksr-word-bank-grid="1">${chipsHtml}</div>
            `;
        } else if (gm.gateType === 'letter_cipher') {
            const slotsHtml = gm.typedSlots.map((slot, idx) => {
                const cls = slot
                    ? (slot.locked ? 'ksr-cipher-slot ksr-cipher-slot--locked' : 'ksr-cipher-slot ksr-cipher-slot--filled')
                    : 'ksr-cipher-slot';
                return `<span class="${cls}" data-ksr-cipher-slot="${idx}">${slot ? escapeHtml(slot.letter) : '_'}</span>`;
            }).join('');
            const tilesHtml = gm.tilePool.map((t) => `
                <button type="button"
                    class="ksr-cipher-tile ${t.used ? 'ksr-cipher-tile--used' : ''}"
                    data-ksr-cipher-tile="${escapeHtml(t.tileId)}"
                    ${(t.used || isLockedOut) ? 'disabled' : ''}>
                    ${escapeHtml(t.letter)}
                </button>
            `).join('');
            const allFilled = gm.typedSlots.length > 0 && gm.typedSlots.every((s) => s !== null);
            bodyHtml = `
                <p class="ksr-gate-prompt">${escapeHtml(g.data.cluePrompt || g.data.prompt || '')}</p>
                <div class="ksr-cipher-slots" data-ksr-cipher-slots="1" aria-label="Letter slots">${slotsHtml}</div>
                <div class="ksr-cipher-tiles" data-ksr-cipher-tiles="1" aria-label="Letter tiles">${tilesHtml}</div>
                <div class="ksr-cipher-actions">
                    <button type="button" class="eh-btn-secondary ksr-cipher-ctrl" data-ksr-cipher-back="1" ${isLockedOut ? 'disabled' : ''}>⌫ Back</button>
                    <button type="button" class="eh-btn-secondary ksr-cipher-ctrl" data-ksr-cipher-clear="1" ${isLockedOut ? 'disabled' : ''}>↺ Clear</button>
                    <button type="button" class="eh-btn-primary ksr-cipher-submit" data-ksr-cipher-submit="1" ${(!allFilled || isLockedOut) ? 'disabled' : ''}>Unlock Gate →</button>
                </div>
            `;
        }

        const lifelineDisabled = rs.lifelinesRemaining <= 0
            || (gm.gateType === 'hard_choice' && gm.eliminatedIndices.size >= 2)
            || (gm.gateType === 'word_bank' && gm.eliminatedIndices.size >= 4);

        const lockoutBannerHtml = isLockedOut
            ? `<div class="ksr-gate-lockout" data-ksr-gate-lockout="1" role="alert">⏳ Seal cooling… ${lockSec}s — read the Story Scroll or check a Clue Stone!</div>`
            : (gm.feedbackText
                ? `<div class="ksr-gate-feedback ksr-gate-feedback--${gm.feedbackKind === 'warn' ? 'warn' : 'info'}" role="status">${escapeHtml(gm.feedbackText)}</div>`
                : '');

        this.gateModalEl.hidden = false;
        this.gateModalEl.innerHTML = `
            <div class="ksr-gate-card" data-ksr-gate-card="${escapeHtml(gm.gateId)}" data-ksr-gate-type="${escapeHtml(gm.gateType)}" role="dialog" aria-modal="true" aria-label="Echo Gate Challenge">
                <div class="ksr-gate-card__head">
                    <div class="ksr-gate-card__badges">
                        <span class="ksr-spark-badge">${escapeHtml(typeLabel)}</span>
                        <span class="ksr-scripture-pill">${escapeHtml(g.data.verseRef || lv.scriptureRef || '')}</span>
                    </div>
                    <button type="button" class="eh-btn-ghost ksr-gate-stepback" data-ksr-gate-stepback="1" aria-label="Step Back">← Step Back</button>
                </div>
                <div class="ksr-gate-card__body">
                    ${clueBannerHtml}
                    ${bodyHtml}
                    ${lockoutBannerHtml}
                    <div class="ksr-gate-tools">
                        <button type="button" class="ksr-gate-tool-btn ksr-gate-tool-btn--scroll" data-ksr-gate-scroll="1" aria-expanded="${gm.scrollOpen ? 'true' : 'false'}">
                            📖 Story Scroll ${gm.scrollPeekedThisGate ? '(Open)' : `(-${peekPen}s)`}
                        </button>
                        <button type="button" class="ksr-gate-tool-btn ksr-gate-tool-btn--lifeline" data-ksr-gate-lifeline="1" ${lifelineDisabled ? 'disabled' : ''}>
                            💡 Lifeline (${rs.lifelinesRemaining}/${rs.maxLifelines} left)
                        </button>
                    </div>
                    ${scrollPanelHtml}
                </div>
            </div>
        `;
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
            const objectives = Array.isArray(lv.objectives) ? lv.objectives : [];
            const maxCharges = Number(lv.lanternCharges) || 3;
            const locationName = lv.locationName || lv.title;
            const isHard = this.isHardPilotLevel();
            const wrongPen = isHard ? (Number(lv.wrongGatePenaltySeconds) || 10) : 5;
            const clueCount = Array.isArray(lv.clueStones) ? lv.clueStones.length : 0;
            const maxLifelines = isHard ? (Number(lv.lifelinesPerLevel) || 2) : 0;
            this.sparkEl.hidden = false;
            this.sparkEl.innerHTML = `
                <div class="ksr-spark-card ksr-spark-card--five" role="document">
                    <button type="button" class="ksr-close-x ksr-spark-card__close" data-ksr-close="1" aria-label="Close Story Rescue">✕</button>
                    <div class="ksr-spark-head-row">
                        <span class="ksr-spark-badge">📖 ${escapeHtml(s.icon)} Lv ${lv.levelNum}/5</span>
                        ${isHard ? '<span class="ksr-challenge-badge" data-ksr-hard-badge="1">🧠 Hard Challenge</span>' : ''}
                        <span class="ksr-diorama-chip">🗺️ ${escapeHtml(locationName)}</span>
                        <span class="ksr-scripture-pill">${escapeHtml(lv.scriptureRef)}</span>
                    </div>
                    <h2 class="ksr-spark-title">${escapeHtml(s.title)}</h2>
                    <p class="ksr-spark-sub">Level ${lv.levelNum}: ${escapeHtml(locationName)} · <span class="ksr-scripture-sub">${escapeHtml(s.scriptureRef)}</span></p>
                    <p class="ksr-spark-hook">${escapeHtml(s.sparkHook)}</p>
                    <div class="ksr-goal-box" data-ksr-goal-box="1">
                        <p class="ksr-goal-box__summary">🎯 Goal: ${escapeHtml(lv.goalSummary)}</p>
                        ${objectives.length > 0 ? `
                            <ol class="ksr-goal-steps" data-ksr-goal-steps="1">
                                ${objectives.map((o) => `<li>${escapeHtml(o.label)}</li>`).join('')}
                            </ol>
                        ` : ''}
                        <div class="ksr-goal-grid">
                            <div class="ksr-goal-item"><span>⏳ Time Limit</span><strong>${escapeHtml(formatClock(lv.timeLimitSeconds))}</strong></div>
                            <div class="ksr-goal-item"><span>🥇 Gold Par Target</span><strong>≤ ${escapeHtml(formatClock(lv.parSeconds))} or ${lv.goldTargetScore} pts</strong></div>
                            <div class="ksr-goal-item"><span>🔥 Lantern Charges</span><strong>${maxCharges} Charges (-1 🔥, -${wrongPen}s wrong gate &amp; ×1)</strong></div>
                            <div class="ksr-goal-item"><span>🚪 Physical Echo Gates</span><strong>${escapeHtml(gateWord)} · ◆ ${Array.isArray(lv.bonusRelics) ? lv.bonusRelics.length : 0} Relics</strong></div>
                            ${isHard ? `<div class="ksr-goal-item"><span>💡 Lifelines &amp; Scroll</span><strong>${maxLifelines} Lifelines · 📖 Story Scroll (-10s)</strong></div>` : ''}
                            ${isHard ? `<div class="ksr-goal-item"><span>🔍 Clue Stones &amp; Scholar</span><strong>${clueCount} Hidden Clues (+35) · 📜 Scholar Bonus (+150)</strong></div>` : ''}
                        </div>
                        <p class="ksr-goal-box__sprite">✨ <strong>Bonus (Silver):</strong> Find the Hidden Ember Sprite — <span>${escapeHtml(lv.spriteHint || 'Search the side room or alcove.')}</span></p>
                        <p class="ksr-goal-box__controls">🧭 Move with thumbstick or WASD/Arrows · Open Echo Gates &amp; walk through naturally · 0 🔥 restarts at latest checkpoint</p>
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
            const maxCh = rs.maxLanternCharges || 3;
            const chargePips = Array.from({ length: maxCh }, (_, idx) => (
                idx < rs.lanternCharges
                    ? '<span class="ksr-charge-pip" aria-hidden="true">🔥</span>'
                    : '<span class="ksr-charge-pip ksr-charge-pip--lost" aria-hidden="true">◯</span>'
            )).join('');
            const leaderBestHtml = (rs.leaderBestSeconds && rs.leaderBestSeconds > 0)
                ? `<span class="ksr-leader-pill" data-ksr-leader-best="1" title="Top Public Best">#1 ${escapeHtml(formatClock(rs.leaderBestSeconds))}</span>`
                : (rs.leaderTopScore > 0
                    ? `<span class="ksr-leader-pill" data-ksr-leader-best="1" title="Top Public Score">#1 ${rs.leaderTopScore} pts</span>`
                    : '');

            this.hudEl.innerHTML = `
                <div class="ksr-topbar ksr-topbar--five">
                    <div class="ksr-topbar__left">
                        <span class="ksr-story-pill">
                            <span aria-hidden="true">${escapeHtml(s.icon)}</span>
                            <strong>Lv ${lv.levelNum}/5</strong>
                            <span class="ksr-scripture-pill">${escapeHtml(lv.scriptureRef)}</span>
                        </span>
                        <span class="ksr-charges-pill" data-ksr-charges="1" aria-label="Lantern Charges ${rs.lanternCharges} of ${maxCh}">${chargePips}</span>
                        <span class="ksr-score-pill" data-ksr-score="1">⭐ ${rs.currentScore} · ×${rs.comboMultiplier}</span>
                        <span class="ksr-gold-pill" data-ksr-gold-split="1">Gold ≤ ${escapeHtml(formatClock(lv.parSeconds))}</span>
                        ${leaderBestHtml}
                        ${rs.totalBonusRelics > 0 ? `<span class="ksr-relic-pill" data-ksr-relics="1">◆ ${rs.bonusRelicsFound}/${rs.totalBonusRelics}</span>` : ''}
                        ${rs.totalClueStones > 0 ? `<span class="ksr-clue-pill" data-ksr-clue-stones="1" title="Hidden Clue Stones">🔍 ${rs.clueStonesFound}/${rs.totalClueStones}</span>` : ''}
                        ${rs.maxLifelines > 0 ? `<span class="ksr-lifeline-pill" data-ksr-lifelines="1" title="Gate Lifelines">💡 ${rs.lifelinesRemaining}/${rs.maxLifelines}</span>` : ''}
                        ${rs.hasTwelveBasketsCounter
                            ? `<span class="ksr-relic-pill" data-ksr-twelve-baskets="1">🧺 ${rs.leftoverBasketsCount || 0}/12</span>`
                            : (rs.hasBasketCarry
                                ? `<span class="ksr-relic-pill" data-ksr-basket-carry="1">🧺 ${rs.stationsCompleted}/${Math.max(1, Array.isArray(lv.careStations) ? lv.careStations.length : 3)}</span>`
                                : (rs.hasBleatBeacon
                                    ? '<span class="ksr-relic-pill" data-ksr-bleat-beacon="1">🔔 Bleat</span>'
                                    : (rs.hasHearthBloom
                                        ? `<span class="ksr-relic-pill" data-ksr-hearth-bloom="1">🕯️ Hearth ${rs.hearthBloomStep || 0}/4</span>`
                                        : (rs.hasGrowthStages
                                            ? `<span class="ksr-relic-pill" data-ksr-growth-stages="1">🌱 Growth ${rs.growthStagesCompleted || 0}/${Math.max(1, Array.isArray(lv.careStations) && lv.careStations.length > 0 ? lv.careStations.length : (Array.isArray(lv.bridgeLevers) ? lv.bridgeLevers.length : 2))}</span>`
                                            : (rs.hasVirtueStones
                                                ? `<span class="ksr-relic-pill" data-ksr-virtue-stones="1">🪨 ${rs.virtueStonesCollected || 0}/5${Array.isArray(rs.virtueStonesLabels) && rs.virtueStonesLabels.length > 0 ? ` · ${escapeHtml(rs.virtueStonesLabels[rs.virtueStonesLabels.length - 1])}` : ''}</span>`
                                                : (rs.hasPrayerPulse
                                                    ? '<span class="ksr-relic-pill" data-ksr-prayer-pulse="1">🕊️ Prayer Pulse</span>'
                                                    : ''))))))}
                        ${rs.hasCouragePulse ? `<span class="ksr-relic-pill" data-ksr-courage-pulse="1">✨ Courage ${rs.couragePulseRingsCompleted || 0}/3</span>` : ''}
                        <span class="${spriteClass}" data-ksr-sprite="1" title="Hidden Ember Sprite">${spriteText}</span>
                        <span class="${timerClass}" data-ksr-timer="1" aria-label="Remaining Time">⏳ ${escapeHtml(formatClock(rem))}</span>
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
                        <div class="ksr-joystick kmc-joy-pad" data-ksr-joystick="1" role="application" aria-label="Move Avatar">
                            <span class="kmc-joy-hit" aria-hidden="true"></span>
                            <div class="ksr-joystick__knob kmc-joy-knob" data-ksr-joystick-knob="1"></div>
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
                    <div class="ksr-joystick kmc-joy-pad" data-ksr-joystick="1" role="application" aria-label="Move Avatar">
                        <span class="kmc-joy-hit" aria-hidden="true"></span>
                        <div class="ksr-joystick__knob kmc-joy-knob" data-ksr-joystick-knob="1"></div>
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
                if (this.isHardPilotLevel()) {
                    const gType = g.data.gateType || 'hard_choice';
                    const typeTag = gType === 'letter_cipher'
                        ? '🔤 Letter Cipher'
                        : (gType === 'word_bank' ? '📝 8-Word Lock' : '🧠 4-Choice Lock');
                    parts.push(`
                        <div class="ksr-echo-gate-banner ksr-echo-gate-banner--hard" data-ksr-echo-gate-id="${escapeHtml(g.data.id || '')}">
                            <div class="ksr-echo-gate-banner__head">
                                <span class="ksr-echo-gate-label">🚪 Echo Gate ${g.index + 1}/${world.echoGates.length} · ${escapeHtml(typeTag)}</span>
                                <span class="ksr-scripture-pill">${escapeHtml(g.data.verseRef || '')}</span>
                            </div>
                            <div class="ksr-echo-gate-prompt">${escapeHtml(g.data.cluePrompt || g.data.prompt || '')}</div>
                            <div class="ksr-echo-hard-row">
                                <button type="button" class="eh-btn-primary ksr-echo-open-btn" data-ksr-open-gate-modal="${g.index}">🔓 Open Gate Lock</button>
                            </div>
                        </div>
                    `);
                } else {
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
                scoreEl.textContent = `⭐ ${this.runState.currentScore} · ×${this.runState.comboMultiplier}`;
            }
            const chargesEl = this.hudEl && this.hudEl.querySelector('[data-ksr-charges]');
            if (chargesEl) {
                const maxCh = this.runState.maxLanternCharges || 3;
                chargesEl.innerHTML = Array.from({ length: maxCh }, (_, idx) => (
                    idx < this.runState.lanternCharges
                        ? '<span class="ksr-charge-pip" aria-hidden="true">🔥</span>'
                        : '<span class="ksr-charge-pip ksr-charge-pip--lost" aria-hidden="true">◯</span>'
                )).join('');
                chargesEl.setAttribute('aria-label', `Lantern Charges ${this.runState.lanternCharges} of ${maxCh}`);
            }
            const relicsEl = this.hudEl && this.hudEl.querySelector('[data-ksr-relics]');
            if (relicsEl) {
                relicsEl.textContent = `◆ ${this.runState.bonusRelicsFound}/${this.runState.totalBonusRelics}`;
            }
            const cluesEl = this.hudEl && this.hudEl.querySelector('[data-ksr-clue-stones]');
            if (cluesEl) {
                cluesEl.textContent = `🔍 ${this.runState.clueStonesFound}/${this.runState.totalClueStones}`;
            }
            const lifeEl = this.hudEl && this.hudEl.querySelector('[data-ksr-lifelines]');
            if (lifeEl) {
                lifeEl.textContent = `💡 ${this.runState.lifelinesRemaining}/${this.runState.maxLifelines}`;
            }
            const twelveEl = this.hudEl && this.hudEl.querySelector('[data-ksr-twelve-baskets]');
            if (twelveEl) {
                twelveEl.textContent = `🧺 ${this.runState.leftoverBasketsCount || 0}/12`;
            }
            const carryEl = this.hudEl && this.hudEl.querySelector('[data-ksr-basket-carry]');
            if (carryEl) {
                const totalSt = Math.max(1, Array.isArray(this.activeLevel && this.activeLevel.careStations) ? this.activeLevel.careStations.length : 3);
                carryEl.textContent = `🧺 ${this.runState.stationsCompleted}/${totalSt}`;
            }
            const hearthEl = this.hudEl && this.hudEl.querySelector('[data-ksr-hearth-bloom]');
            if (hearthEl) {
                hearthEl.textContent = `🕯️ Hearth ${this.runState.hearthBloomStep || 0}/4`;
            }
            const growthEl = this.hudEl && this.hudEl.querySelector('[data-ksr-growth-stages]');
            if (growthEl) {
                const totalGr = Math.max(
                    1,
                    Array.isArray(this.activeLevel && this.activeLevel.careStations) && this.activeLevel.careStations.length > 0
                        ? this.activeLevel.careStations.length
                        : (Array.isArray(this.activeLevel && this.activeLevel.bridgeLevers) ? this.activeLevel.bridgeLevers.length : 2)
                );
                growthEl.textContent = `🌱 Growth ${this.runState.growthStagesCompleted || 0}/${totalGr}`;
            }
            const virtueEl = this.hudEl && this.hudEl.querySelector('[data-ksr-virtue-stones]');
            if (virtueEl) {
                const labels = Array.isArray(this.runState.virtueStonesLabels) ? this.runState.virtueStonesLabels : [];
                const lastLabel = labels.length > 0 ? ` · ${labels[labels.length - 1]}` : '';
                virtueEl.textContent = `🪨 ${this.runState.virtueStonesCollected || 0}/5${lastLabel}`;
            }
            const courageEl = this.hudEl && this.hudEl.querySelector('[data-ksr-courage-pulse]');
            if (courageEl) {
                courageEl.textContent = `✨ Courage ${this.runState.couragePulseRingsCompleted || 0}/3`;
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

        const diamondPodiumFn = typeof window !== 'undefined' && window.KoinoniaDiamondPodium && typeof window.KoinoniaDiamondPodium.renderDiamondPodiumLeaderboardHtml === 'function'
            ? window.KoinoniaDiamondPodium.renderDiamondPodiumLeaderboardHtml
            : null;
        const listHtml = players.length > 0
            ? (diamondPodiumFn
                ? diamondPodiumFn(players, {
                    boardKey: 'story-rescue',
                    listAttr: 'data-ksr-leaderboard="1"',
                    disclaimer: false,
                    formatMetric: (p) => `${Number(p.campaignScore) || 0} pts`,
                    formatSubMeta: (p) => `Lv ${Number(p.levelsCleared) || 0}/5`,
                    resolveColor: (p) => (p.robeColor && ROBE_HEX_MAP[p.robeColor] ? ROBE_HEX_MAP[p.robeColor] : '#EA580C')
                })
                : `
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
                `)
            : `<p class="ksr-rank-empty">${escapeHtml(offlineNote || 'Be the first player on this Story Standings podium!')}</p>`;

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
                maxStreak: rs.maxStreak,
                maxCombo: rs.maxCombo,
                bonusRelicsFound: rs.bonusRelicsFound,
                zeroHitClear: rs.hitsTaken === 0,
                lifelinesUsed: rs.lifelinesUsed || 0,
                scrollPeeks: rs.scrollPeeks || 0,
                clueStonesFound: rs.clueStonesFound || 0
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
                                ${this.isHardPilotLevel() ? '<span class="ksr-challenge-badge" data-ksr-hard-badge="1">🧠 Hard Challenge</span>' : ''}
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
                                    <span>Max Combo (×${breakdown.maxCombo || rs.maxCombo || 1})</span><strong>+${(breakdown.comboBonus || 0) + (breakdown.streakBonus || 0)}</strong>
                                    <span>Bonus Relics (◆ ${breakdown.bonusRelicsFound || 0})</span><strong>+${breakdown.relicBonus || 0}</strong>
                                    ${this.isHardPilotLevel() ? `<span>🔍 Clue Stones (${breakdown.clueStonesFound || 0}/${rs.totalClueStones || 2})</span><strong>+${breakdown.clueStoneBonus || 0}</strong>` : ''}
                                    ${this.isHardPilotLevel() ? `<span>💡 Lifelines Used</span><strong>${breakdown.lifelinesUsed || 0}/${rs.maxLifelines || 2}</strong>` : ''}
                                    ${this.isHardPilotLevel() ? `<span>📜 Scholar Bonus</span><strong>+${breakdown.scholarBonus || 0}</strong>` : ''}
                                    ${breakdown.zeroHitBonus > 0 ? `<span>Zero-Hit Clear 🔥</span><strong>+${breakdown.zeroHitBonus}</strong>` : ''}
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
                if (this.runState.gateModalOpen) {
                    this.closeGateChallengeModal(true);
                    return;
                }
                this.close();
                return;
            }
            if (this.runState.gateModalOpen) {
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
            const openGateModalBtn = target.closest('[data-ksr-open-gate-modal]');
            if (openGateModalBtn && this.runState.phase === 'playing') {
                const idx = Number(openGateModalBtn.getAttribute('data-ksr-open-gate-modal'));
                if (Number.isInteger(idx)) {
                    this.openGateChallengeModal(idx);
                }
                return;
            }
            if (target.closest('[data-ksr-gate-stepback]')) {
                this.audio.playSoftClick();
                this.closeGateChallengeModal(true);
                return;
            }
            if (target.closest('[data-ksr-gate-scroll]')) {
                this.toggleGateStoryScroll();
                return;
            }
            if (target.closest('[data-ksr-gate-lifeline]')) {
                this.useGateLifeline();
                return;
            }
            const hardChoiceBtn = target.closest('[data-ksr-gate-choice]');
            if (hardChoiceBtn) {
                const origIdx = Number(hardChoiceBtn.getAttribute('data-ksr-gate-choice'));
                if (Number.isInteger(origIdx)) {
                    this.handleGateHardChoice(origIdx);
                }
                return;
            }
            const wordBankBtn = target.closest('[data-ksr-gate-word]');
            if (wordBankBtn) {
                const origIdx = Number(wordBankBtn.getAttribute('data-ksr-gate-word'));
                if (Number.isInteger(origIdx)) {
                    this.handleGateWordBank(origIdx);
                }
                return;
            }
            const cipherTileBtn = target.closest('[data-ksr-cipher-tile]');
            if (cipherTileBtn) {
                const tileId = String(cipherTileBtn.getAttribute('data-ksr-cipher-tile') || '');
                if (tileId) {
                    this.handleCipherTileTap(tileId);
                }
                return;
            }
            if (target.closest('[data-ksr-cipher-back]')) {
                this.handleCipherBackspace();
                return;
            }
            if (target.closest('[data-ksr-cipher-clear]')) {
                this.handleCipherClear();
                return;
            }
            if (target.closest('[data-ksr-cipher-submit]')) {
                this.handleCipherSubmit();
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
                const mc = resolveMobileControls();
                if (mc && typeof mc.triggerControlFeedback === 'function') {
                    mc.triggerControlFeedback('interact', !(this.audio && this.audio.muted));
                }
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
            if (this.input.joyPointerId !== null && e.pointerId !== this.input.joyPointerId) return;
            if (typeof e.preventDefault === 'function') e.preventDefault();
            if (typeof e.stopPropagation === 'function') e.stopPropagation();
            const rect = joy.getBoundingClientRect();
            this.input.joyPointerId = e.pointerId !== undefined ? e.pointerId : 1;
            this.input.joyOriginX = rect.left + rect.width / 2;
            this.input.joyOriginY = rect.top + rect.height / 2;
            this.input.joyWasEdge = false;
            const mc = resolveMobileControls();
            if (mc && typeof mc.triggerControlFeedback === 'function') {
                mc.triggerControlFeedback('stick_engage', !(this.audio && this.audio.muted));
            }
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
            this.input.joyWasEdge = false;
            const pad = this.hudEl && this.hudEl.querySelector('[data-ksr-joystick]');
            const knob = this.hudEl && this.hudEl.querySelector('[data-ksr-joystick-knob]');
            const mc = resolveMobileControls();
            if (mc && typeof mc.updateJoystickVisuals === 'function') {
                mc.updateJoystickVisuals(pad, knob, 0, 0, false, { maxTravel: 42, centerTransform: true });
            } else if (knob) {
                knob.style.transform = 'translate(-50%, -50%)';
            }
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
        const maxR = 42;
        const dx = clientX - this.input.joyOriginX;
        const dy = clientY - this.input.joyOriginY;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(maxR, dist);
        const angle = Math.atan2(dy, dx);
        const ox = Math.cos(angle) * clamped;
        const oy = Math.sin(angle) * clamped;
        this.input.joyX = ox / maxR;
        this.input.joyY = oy / maxR;
        const pad = this.hudEl && this.hudEl.querySelector('[data-ksr-joystick]');
        const knob = this.hudEl && this.hudEl.querySelector('[data-ksr-joystick-knob]');
        const mc = resolveMobileControls();
        if (mc && typeof mc.updateJoystickVisuals === 'function') {
            const st = mc.updateJoystickVisuals(pad, knob, this.input.joyX, this.input.joyY, true, { maxTravel: maxR, centerTransform: true });
            if (st.isEdge && !this.input.joyWasEdge) {
                this.input.joyWasEdge = true;
                if (typeof mc.triggerControlFeedback === 'function') {
                    mc.triggerControlFeedback('stick_edge', !(this.audio && this.audio.muted));
                }
            } else if (!st.isEdge) {
                this.input.joyWasEdge = false;
            }
        } else if (knob) {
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
    isOpen: () => KoinoniaStoryRescueEngine.isOpen(),
    _engine: KoinoniaStoryRescueEngine
};

if (typeof window !== 'undefined') {
    window.KoinoniaStoryRescue = KoinoniaStoryRescue;
}

export default KoinoniaStoryRescue;
