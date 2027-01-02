/* ==========================================================================
   FOG Portal v201 — Season 1: "Dawnbreak: Harbor Crew" 3D Mission Engine
   public/js/koinonia-dawnbreak-3d.js

   Flagship 30-Day Solo + Weekend Co-Op Archipelago Adventure powered by
   vendored Three.js v0.185.1, KoinoniaMainMapRig, KoinoniaScenicHorizon,
   KoinoniaAvatar & KoinoniaMobileControls:
   - 5 Genuinely Distinct, Non-Circular 3D Biomes:
     1. harbor_port     — L-Shaped Coastal Port, Stone Quay, Timber Docks,
                          Warehouse, Crane, Moored Sailboats & Lakeside Pavilion
     2. open_sea_voyage — Playable Steerable Sailboat/Skiff Mode with Custom
                          Avatar at the Helm, Sea-Stacks, Channel Buoys & Islets
     3. mountain_ridge  — Zigzag 3-Tier Highland Switchbacks, Stone Ramps,
                          Suspension Bridge, Cascading Waterfall & Pines
     4. coral_lagoon    — Translucent Turquoise Reef, Stepped Causeways,
                          Coral Arches, Instanced Anemones, Kelp, Bubbles & Fish
     5. spire_terraces  — Multi-Level Mediterranean Hillside Town, Stone Stairs,
                          Market Awnings, Amphitheater & Grand Sunspire
   - Warm, Non-Blocking Optional "✨ Pause & Center" Peace Lantern:
     * Never blocks or nags players; offers a gentle optional moment of
       gratitude/peace for a 2.5s golden ripple, calm breeze, warm glow &
       lantern link with Pip the Bot (never an auto-win).
   - Bulletproof Mobile Joystick & Portrait HUD:
     * Flex-centered knob at (0, 0) idle; full pointer capture + window
       pointerup/pointercancel/lostpointercapture/blur/visibilitychange reset
     * Compact mobile-safe top-left HUD card with zero overflow on 390px screens
   - 60 FPS Mobile Hygiene: DPR <= 2 (<= 1.25 Eco), InstancedMesh, zero
     per-frame allocations, preserveDrawingBuffer: false, full .dispose().
   ========================================================================== */

import * as DEFAULT_THREE from '/vendor/three/three.module.min.js';
import { buildScenicHorizonBackdrop, sampleOceanWaveHeight } from './koinonia-scenic-horizon.js?v=250';
import { triggerControlFeedback, updateJoystickVisuals } from './koinonia-mobile-controls.js?v=250';
import { createMainMapCameraRig, createActivePlayerAvatar, applyMainMapLightingAndAtmosphere, buildMainMapScenicBase, stepAvatarHeading, getManilaTimeOfDayPalette, createLiveRoomSync } from './koinonia-main-map-rig.js?v=250';
import {
    createProceduralPBRTextureSet,
    applyHighContrastCitadelLighting,
    createTorchBrazierCluster,
    buildCitadelWarehouse,
    buildCitadelTower,
    buildBattlementWall,
    buildCitadelPavilion,
    buildObeliskMonument,
    buildRockyCliffOutcrop,
    buildAnimatedWaterfallSetPiece,
    buildCitadelSkylineBackdrop,
    buildBranchingTree,
    buildCurvedCoconutPalm,
    createSculptedPalmFrondGeometry,
    createCurvedRingedPalmTrunkGeometry,
    createPalmFrondTextureMap,
    DAWNBREAK_BUILD_PROJECTS,
    getDawnbreakBuildProject,
    buildInteractiveCommunityProject,
    buildBambooNipaPavilion,
    buildFiestaBuntingLine,
    buildCapizStarLantern,
    buildSunspireGrandSanctuary,
    buildCoastalLighthouseLandmark,
    buildCoralStoneArchway,
    buildLagoonBellSanctuaryLandmark,
    createSoaringBirdFlock,
    createFriendlyIslandDogs,
    createStorybookSurfaceMaps,
    applyStorybookIslandAtmosphereAndTrim
} from './koinonia-visual-pbr.js?v=250';

function _getPbrApi() {
    const winPbr = (typeof window !== 'undefined' && window.KoinoniaVisualPBR) ? window.KoinoniaVisualPBR : null;
    return {
        createProceduralPBRTextureSet: typeof createProceduralPBRTextureSet === 'function' ? createProceduralPBRTextureSet : (winPbr && winPbr.createProceduralPBRTextureSet),
        applyHighContrastCitadelLighting: typeof applyHighContrastCitadelLighting === 'function' ? applyHighContrastCitadelLighting : (winPbr && winPbr.applyHighContrastCitadelLighting),
        createTorchBrazierCluster: typeof createTorchBrazierCluster === 'function' ? createTorchBrazierCluster : (winPbr && winPbr.createTorchBrazierCluster),
        buildCitadelWarehouse: typeof buildCitadelWarehouse === 'function' ? buildCitadelWarehouse : (winPbr && winPbr.buildCitadelWarehouse),
        buildCitadelTower: typeof buildCitadelTower === 'function' ? buildCitadelTower : (winPbr && winPbr.buildCitadelTower),
        buildBattlementWall: typeof buildBattlementWall === 'function' ? buildBattlementWall : (winPbr && winPbr.buildBattlementWall),
        buildCitadelPavilion: typeof buildCitadelPavilion === 'function' ? buildCitadelPavilion : (winPbr && winPbr.buildCitadelPavilion),
        buildObeliskMonument: typeof buildObeliskMonument === 'function' ? buildObeliskMonument : (winPbr && winPbr.buildObeliskMonument),
        buildRockyCliffOutcrop: typeof buildRockyCliffOutcrop === 'function' ? buildRockyCliffOutcrop : (winPbr && winPbr.buildRockyCliffOutcrop),
        buildAnimatedWaterfallSetPiece: typeof buildAnimatedWaterfallSetPiece === 'function' ? buildAnimatedWaterfallSetPiece : (winPbr && winPbr.buildAnimatedWaterfallSetPiece),
        buildCitadelSkylineBackdrop: typeof buildCitadelSkylineBackdrop === 'function' ? buildCitadelSkylineBackdrop : (winPbr && winPbr.buildCitadelSkylineBackdrop),
        buildBranchingTree: typeof buildBranchingTree === 'function' ? buildBranchingTree : (winPbr && winPbr.buildBranchingTree),
        buildCurvedCoconutPalm: typeof buildCurvedCoconutPalm === 'function' ? buildCurvedCoconutPalm : (winPbr && winPbr.buildCurvedCoconutPalm),
        createSculptedPalmFrondGeometry: typeof createSculptedPalmFrondGeometry === 'function' ? createSculptedPalmFrondGeometry : (winPbr && winPbr.createSculptedPalmFrondGeometry),
        createCurvedRingedPalmTrunkGeometry: typeof createCurvedRingedPalmTrunkGeometry === 'function' ? createCurvedRingedPalmTrunkGeometry : (winPbr && winPbr.createCurvedRingedPalmTrunkGeometry),
        createPalmFrondTextureMap: typeof createPalmFrondTextureMap === 'function' ? createPalmFrondTextureMap : (winPbr && winPbr.createPalmFrondTextureMap),
        DAWNBREAK_BUILD_PROJECTS: typeof DAWNBREAK_BUILD_PROJECTS !== 'undefined' ? DAWNBREAK_BUILD_PROJECTS : (winPbr && winPbr.DAWNBREAK_BUILD_PROJECTS),
        getDawnbreakBuildProject: typeof getDawnbreakBuildProject === 'function' ? getDawnbreakBuildProject : (winPbr && winPbr.getDawnbreakBuildProject),
        buildInteractiveCommunityProject: typeof buildInteractiveCommunityProject === 'function' ? buildInteractiveCommunityProject : (winPbr && winPbr.buildInteractiveCommunityProject),
        buildBambooNipaPavilion: typeof buildBambooNipaPavilion === 'function' ? buildBambooNipaPavilion : (winPbr && winPbr.buildBambooNipaPavilion),
        buildFiestaBuntingLine: typeof buildFiestaBuntingLine === 'function' ? buildFiestaBuntingLine : (winPbr && winPbr.buildFiestaBuntingLine),
        buildCapizStarLantern: typeof buildCapizStarLantern === 'function' ? buildCapizStarLantern : (winPbr && winPbr.buildCapizStarLantern),
        buildSunspireGrandSanctuary: typeof buildSunspireGrandSanctuary === 'function' ? buildSunspireGrandSanctuary : (winPbr && winPbr.buildSunspireGrandSanctuary),
        buildCoastalLighthouseLandmark: typeof buildCoastalLighthouseLandmark === 'function' ? buildCoastalLighthouseLandmark : (winPbr && winPbr.buildCoastalLighthouseLandmark),
        buildCoralStoneArchway: typeof buildCoralStoneArchway === 'function' ? buildCoralStoneArchway : (winPbr && winPbr.buildCoralStoneArchway),
        buildLagoonBellSanctuaryLandmark: typeof buildLagoonBellSanctuaryLandmark === 'function' ? buildLagoonBellSanctuaryLandmark : (winPbr && winPbr.buildLagoonBellSanctuaryLandmark),
        createSoaringBirdFlock: typeof createSoaringBirdFlock === 'function' ? createSoaringBirdFlock : (winPbr && winPbr.createSoaringBirdFlock),
        createFriendlyIslandDogs: typeof createFriendlyIslandDogs === 'function' ? createFriendlyIslandDogs : (winPbr && winPbr.createFriendlyIslandDogs),
        createStorybookSurfaceMaps: typeof createStorybookSurfaceMaps === 'function' ? createStorybookSurfaceMaps : (winPbr && winPbr.createStorybookSurfaceMaps),
        applyStorybookIslandAtmosphereAndTrim: typeof applyStorybookIslandAtmosphereAndTrim === 'function' ? applyStorybookIslandAtmosphereAndTrim : (winPbr && winPbr.applyStorybookIslandAtmosphereAndTrim)
    };
}

const DAWNBREAK_COOP_WS_PATH = '/ws/koinonia/dawnbreak';
const DAWNBREAK_COOP_PRESET_CHEERS = Object.freeze([
    'Wait for me!',
    'On my pad!',
    'Together!',
    'Nice build!',
    'Great teamwork!',
    "Let's go!",
    '🙌',
    '🔥',
    '💛'
]);
const DAWNBREAK_COOP_PRESET_CHEER_SET = Object.freeze(new Set(DAWNBREAK_COOP_PRESET_CHEERS));
const DAWNBREAK_TACTICAL_CALLOUTS = Object.freeze([
    'Step on your pad!',
    'Wait for me!',
    'Grab your color ring!',
    'On my way!',
    'Ready!',
    "Let's pick #1!",
    'Hold on!',
    'Nice teamwork!'
]);
const DAWNBREAK_TACTICAL_CALLOUT_SET = Object.freeze(new Set(DAWNBREAK_TACTICAL_CALLOUTS));
const DAWNBREAK_COOP_SLOT_COLORS = Object.freeze({
    gold: Object.freeze({ hex: 0xF59E0B, css: '#F59E0B', label: 'Gold' }),
    coral: Object.freeze({ hex: 0xFB7185, css: '#FB7185', label: 'Coral' }),
    cyan: Object.freeze({ hex: 0x22D3EE, css: '#22D3EE', label: 'Cyan' }),
    emerald: Object.freeze({ hex: 0x34D399, css: '#34D399', label: 'Emerald' })
});
const DAWNBREAK_COOP_COLOR_ORDER = Object.freeze(['gold', 'coral', 'cyan', 'emerald']);
const DAWNBREAK_TETHER_MAX_SPREAD = 6.5;
const DAWNBREAK_TEAM_SYNC_BONUS_PTS = 25;

function _formatDurationClock(ms) {
    const totalSec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const WEEK1_DAY_VARIANTS = Object.freeze({
    1: Object.freeze({
        dayVariant: 'south_lantern_docks',
        zoneName: 'South Lantern Docks',
        mechanicKey: 'pier_gaps',
        mechanicLabel: 'Stepping-Stone Pier Gaps'
    }),
    2: Object.freeze({
        dayVariant: 'canal_rapids_gorge',
        zoneName: 'Canal Rapids & Waterfall Gorge',
        mechanicKey: 'moving_barges',
        mechanicLabel: 'Moving Timber Barges & Sluice Gate'
    }),
    3: Object.freeze({
        dayVariant: 'cargo_yard_cranes',
        zoneName: 'Cargo Yard & Crane Towers',
        mechanicKey: 'crane_lift_parkour',
        mechanicLabel: 'Vertical Crate Parkour & Crane Lift'
    }),
    4: Object.freeze({
        dayVariant: 'citadel_battlements',
        zoneName: 'Citadel Battlements',
        mechanicKey: 'wind_gust_ramparts',
        mechanicLabel: 'Fortress Ramparts & Timed Wind Gusts'
    }),
    5: Object.freeze({
        dayVariant: 'sunken_floodgate_plaza',
        zoneName: 'Sunken Floodgate Plaza',
        mechanicKey: 'tidal_stepping_stones',
        mechanicLabel: 'Tidal Stepping Stones & Obelisk Courtyard'
    }),
    6: Object.freeze({
        dayVariant: 'cliffside_belltower',
        zoneName: 'Cliffside Belltower Ascent',
        mechanicKey: 'bounce_and_crumble_cliffs',
        mechanicLabel: 'Cliff Switchbacks, Bounce Pads & Crumbling Ledges'
    }),
    7: Object.freeze({
        dayVariant: 'great_harbor_bridge_channel',
        zoneName: 'Great Harbor Bridge & Sea Channel',
        mechanicKey: 'coop_wind_channel',
        mechanicLabel: 'Co-Op Sailboat & Wind-Boost Rings'
    })
});

export const WEEK1_STEP_PROMPT_BANKS = Object.freeze({
    1: Object.freeze([
        Object.freeze({
            q: 'You leaped across the first lantern dock gap! Who is one friend you are grateful to walk alongside this week?',
            c: Object.freeze(['A teammate who checks in', 'A friend who listens well', 'Someone who brings good laughs', 'A mentor who cheers me on'])
        }),
        Object.freeze({
            q: 'Lighting the breakwater bollard takes steady footing. How can you make a newcomer feel welcome on Day 1?',
            c: Object.freeze(['Greet them by name first', 'Invite them into the group', 'Share what I know kindly', 'Save them a seat nearby'])
        }),
        Object.freeze({
            q: 'North Harbor Beacon is lit! What kind of friend do you want to be as this 30-day voyage begins?',
            c: Object.freeze(['Warm and easy to talk to', 'Dependable when it counts', 'Quick to cheer others on', 'Patient and quick to forgive'])
        })
    ]),
    2: Object.freeze([
        Object.freeze({
            q: 'You checked the West Gorge sluice beside the rapids! What small task can you own today without waiting to be asked?',
            c: Object.freeze(['Finish a chore early', 'Follow up on a promise', 'Tidy up a shared space', 'Prep supplies for my group'])
        }),
        Object.freeze({
            q: 'Stepping onto a moving timber barge takes balance. How do you stay responsible when your schedule starts shifting?',
            c: Object.freeze(['Write down my top 3 priorities', 'Communicate early with my crew', 'Handle one step at a time', 'Protect buffer time on my calendar'])
        }),
        Object.freeze({
            q: 'You crossed the roaring waterfall overlook! Why does owning the small details protect the whole team?',
            c: Object.freeze(['Prevents surprises later', 'Builds quiet trust fast', 'Makes everyone’s load lighter', 'Sets a steady tone for newcomers'])
        })
    ]),
    3: Object.freeze([
        Object.freeze({
            q: 'Nice climb up the tiered cargo crates! What simple habit helps you start big projects without getting stuck?',
            c: Object.freeze(['Break it into 5-minute steps', 'Clear my desk before starting', 'Tackle the toughest part first', 'Set a 15-minute focus timer'])
        }),
        Object.freeze({
            q: 'Crossing the elevated timber catwalk takes a clean route. What distraction slows your week down most?',
            c: Object.freeze(['Endless scrolling between tasks', 'Saying yes to too many things', 'Switching tasks too often', 'Waiting for the perfect mood'])
        }),
        Object.freeze({
            q: 'You rode the crane lift to the high overlook! How does smart planning free up time for the people you love?',
            c: Object.freeze(['Less last-minute stress', 'More energy to be present', 'Room to help a friend out', 'Space for unhurried meals together'])
        })
    ]),
    4: Object.freeze([
        Object.freeze({
            q: 'You climbed the stone stairway onto the fortress ramparts! What makes someone’s word feel rock-solid to you?',
            c: Object.freeze(['They keep small promises', 'They tell the truth gently', 'They show up when they say', 'They own mistakes without excuses'])
        }),
        Object.freeze({
            q: 'Timing your sprint through the crosswind gust took patience. How do you stay trustworthy under pressure?',
            c: Object.freeze(['Be honest if I need help', 'Never cut corners on quality', 'Keep calm and follow through', 'Update my team before delays grow'])
        }),
        Object.freeze({
            q: 'The East Sea-Gate torch is blazing! What is one promise you want to keep faithfully this week?',
            c: Object.freeze(['Show up on time for my group', 'Keep a friend’s confidence', 'Finish what I committed to', 'Check in on someone I promised to call'])
        })
    ]),
    5: Object.freeze([
        Object.freeze({
            q: 'You timed the tidal stones to light the West Brazier! Who around you might be carrying a heavy load quietly today?',
            c: Object.freeze(['A busy family member', 'A friend under deadline stress', 'Someone sitting alone', 'A volunteer who rarely asks for help'])
        }),
        Object.freeze({
            q: 'The ancient obelisk plaza glows across the tide. What is one practical kindness you can offer without being asked?',
            c: Object.freeze(['Send an encouraging note', 'Lend a hand with cleanup', 'Share a snack or coffee', 'Carry something heavy for them'])
        }),
        Object.freeze({
            q: 'All three courtyard braziers shine bright! How does helping someone else change your own outlook?',
            c: Object.freeze(['Shifts focus off my worries', 'Turns teammates into close friends', 'Brings real joy and peace', 'Reminds me we are in this together'])
        })
    ]),
    6: Object.freeze([
        Object.freeze({
            q: 'Great spring bounce up to the cliff switchback! What helps you bounce back when a week feels tiring?',
            c: Object.freeze(['Taking a real screen-free rest', 'Talking it out with a friend', 'Remembering why I started', 'Stepping outside for fresh air'])
        }),
        Object.freeze({
            q: 'Crossing the crumbling cliff ledges rewards steady momentum. How do you stay committed after the excitement fades?',
            c: Object.freeze(['Keep a sustainable daily rhythm', 'Celebrate small progress wins', 'Ask a teammate to check in', 'Focus on one faithful step today'])
        }),
        Object.freeze({
            q: 'You rang the Harbor Belltower high above the bay! How will you recharge well tonight before tomorrow’s sea voyage?',
            c: Object.freeze(['Get solid sleep and unplug', 'Spend unhurried time in gratitude', 'Prep calmly for tomorrow', 'Enjoy a quiet meal with loved ones'])
        })
    ]),
    7: Object.freeze([
        Object.freeze({
            q: 'Your sailboat hit the West Bridge Buoy under the Citadel skyline! What makes teamwork feel effortless on the water?',
            c: Object.freeze(['Clear, kind communication', 'Everyone knowing their role', 'Cheering each other’s moves', 'Trusting each other under pressure'])
        }),
        Object.freeze({
            q: 'Syncing both bridge beacons takes two hands on deck. How can you back up a teammate who is stretched thin?',
            c: Object.freeze(['Step in to cover a gap', 'Listen and problem-solve together', 'Bring calm, positive energy', 'Take one task off their plate'])
        }),
        Object.freeze({
            q: 'Week 1 Sea Channel complete! What is one friendship or crew habit from Week 1 you are carrying into Week 2?',
            c: Object.freeze(['Showing up warmly every day', 'Following through on my part', 'Looking out for my crewmates', 'Celebrating small wins together'])
        })
    ])
});

export const WEEK2_DAY_VARIANTS = Object.freeze({
    8: Object.freeze({
        dayVariant: 'foothill_quarry_switchbacks',
        zoneName: 'Foothill Quarry Switchbacks',
        mechanicKey: 'quarry_lift_switchbacks',
        mechanicLabel: 'Stone Quarry Switchbacks & Rising Quarry Lift'
    }),
    9: Object.freeze({
        dayVariant: 'gale_force_ridge_bridge',
        zoneName: 'Gale-Force Ridge Bridge',
        mechanicKey: 'crosswind_ridge_catwalks',
        mechanicLabel: 'Suspended Catwalks, Crosswind Gusts & Shelter Braziers'
    }),
    10: Object.freeze({
        dayVariant: 'alpine_waterfall_ravine',
        zoneName: 'Alpine Waterfall Ravine',
        mechanicKey: 'geyser_bounce_and_crumble_ravine',
        mechanicLabel: 'Waterfall Ravine, Geyser Bounce Pads & Crumbling Ledges'
    }),
    11: Object.freeze({
        dayVariant: 'driftwood_channel_slalom',
        zoneName: 'Driftwood Channel Slalom',
        mechanicKey: 'driftwood_slalom_boosts',
        mechanicLabel: 'Slalom Buoys, Drifting Timber & Tailwind Boost Rings'
    }),
    12: Object.freeze({
        dayVariant: 'tidal_sea_arch_passage',
        zoneName: 'Tidal Sea-Arch Passage',
        mechanicKey: 'sea_arch_bell_passage',
        mechanicLabel: 'Sculpted Sea Arches, Basalt Spires & Bell-Buoy Turns'
    }),
    13: Object.freeze({
        dayVariant: 'storm_lantern_supply_run',
        zoneName: 'Storm Lantern Supply Run',
        mechanicKey: 'floating_barge_lantern_relays',
        mechanicLabel: 'Floating Supply Barges, Shoal Buoys & Tailwind Gates'
    }),
    14: Object.freeze({
        dayVariant: 'fogbound_lighthouse_rescue',
        zoneName: 'Fogbound Lighthouse Rescue',
        mechanicKey: 'coop_lighthouse_rescue',
        mechanicLabel: 'Co-Op Coastal Lighthouse Beam & Dual-Switch Beacons'
    })
});

export const WEEK2_STEP_PROMPT_BANKS = Object.freeze({
    8: Object.freeze([
        Object.freeze({
            q: 'You cleared the lower stone quarry switchbacks! What big goal feels lighter when you take it one steady ledge at a time?',
            c: Object.freeze(['A tough school or work milestone', 'Building a healthy daily routine', 'Learning a brand-new skill', 'Finishing a creative community project'])
        }),
        Object.freeze({
            q: 'Riding the rising timber quarry lift rewards patience. How do you stay committed when progress feels slower than expected?',
            c: Object.freeze(['Focus on today’s next step', 'Track small wins along the way', 'Remind myself who I am building for', 'Ask a friend for encouragement'])
        }),
        Object.freeze({
            q: 'High Quarry Summit Beacon is lit! What steady Builder habit will you practice for your crew this week?',
            c: Object.freeze(['Show up prepared and on time', 'Finish small jobs with care', 'Offer sturdy help when needed', 'Leave tools and spaces ready for others'])
        })
    ]),
    9: Object.freeze([
        Object.freeze({
            q: 'You steadied yourself beside the warm shelter brazier on the ridge! Who is a friend you can invite to check in on your goals?',
            c: Object.freeze(['A trusted group teammate', 'A close friend who keeps it real', 'A mentor who cheers me on', 'A family member I respect'])
        }),
        Object.freeze({
            q: 'Crossing the gale-force ridge bridge requires solid planks. Why does doing quality work matter even when nobody is watching?',
            c: Object.freeze(['Others will rely on what I build', 'It strengthens my own integrity', 'It brings quiet pride and peace', 'Good habits carry into big moments'])
        }),
        Object.freeze({
            q: 'All three ridge bridge beacons shine bright! How can you kindly encourage a teammate to follow through on their word too?',
            c: Object.freeze(['Ask how their week is going', 'Celebrate their steady effort', 'Offer to tackle a step together', 'Send a cheerful mid-week reminder'])
        })
    ]),
    10: Object.freeze([
        Object.freeze({
            q: 'Nice launch off the alpine geyser pad beside the waterfall! What smart routine gives you fresh energy mid-week?',
            c: Object.freeze(['A short walk outdoors', 'Drinking water and taking real breaks', 'Clearing my top task early', 'Listening to uplifting music'])
        }),
        Object.freeze({
            q: 'Sprinting across crumbling ravine ledges rewards clean timing. What helps you pace yourself instead of rushing and burning out?',
            c: Object.freeze(['Set realistic blocks of focus', 'Say no to extra distractions', 'Pause for a calm breath first', 'Protect a steady evening wind-down'])
        }),
        Object.freeze({
            q: 'You reached the Alpine Waterfall Summit! Which single step today will move your most important task forward fastest?',
            c: Object.freeze(['Finish the draft or outline', 'Send the message I put off', 'Organize my next three steps', 'Ask for quick feedback from a friend'])
        })
    ]),
    11: Object.freeze([
        Object.freeze({
            q: 'Clean turn around the driftwood slalom buoy! What is one detail on your plate this week that deserves your full attention?',
            c: Object.freeze(['Double-checking my schedule', 'Following up on a team assignment', 'Keeping my shared space neat', 'Preparing thoughtfully for a gathering'])
        }),
        Object.freeze({
            q: 'Catching a golden tailwind ring keeps your sailboat nimble. How do you spot and steer around avoidable obstacles early?',
            c: Object.freeze(['Look ahead at my week on Sunday', 'Ask clarifying questions early', 'Leave buffer time before deadlines', 'Review lessons from last week'])
        }),
        Object.freeze({
            q: 'All three driftwood channel markers are blazing! How does staying attentive at the helm help your whole crew relax?',
            c: Object.freeze(['Prevents last-minute scrambles', 'Shows people they can count on me', 'Keeps the whole voyage smooth', 'Gives everyone space to enjoy the ride'])
        })
    ]),
    12: Object.freeze([
        Object.freeze({
            q: 'You sailed right beneath the first sculpted sea arch! Why do small kept promises build such deep trust over time?',
            c: Object.freeze(['Consistency speaks louder than hype', 'Friends feel safe leaning on you', 'Trust grows brick by brick', 'Actions prove people truly matter'])
        }),
        Object.freeze({
            q: 'Weaving past towering basalt spires takes a steady hand. How do you handle a detour without giving up on what you promised?',
            c: Object.freeze(['Communicate the update honestly', 'Find a practical backup route', 'Stay calm and finish the job', 'Ask a crewmate to help adjust the plan'])
        }),
        Object.freeze({
            q: 'All three sea-arch bell buoys are ringing! What promise to a friend or family member can you follow through on today?',
            c: Object.freeze(['Return something I borrowed', 'Keep a time commitment', 'Follow through on a favor', 'Send the photo or note I promised'])
        })
    ]),
    13: Object.freeze([
        Object.freeze({
            q: 'First storm lantern delivered to the anchored supply barge! Who in your circle works quietly behind the scenes and deserves a thank-you?',
            c: Object.freeze(['A parent or family caretaker', 'A quiet volunteer or helper', 'A teammate who always sets up', 'A teacher or coach who stays late'])
        }),
        Object.freeze({
            q: 'Weaving past shoal warning buoys protects the whole convoy. How can you look out for a teammate before they even ask for help?',
            c: Object.freeze(['Notice when their hands are full', 'Share helpful notes or supplies', 'Check in when they seem quiet', 'Offer a ride or extra hand early'])
        }),
        Object.freeze({
            q: 'Every supply barge station is warmly lit! Who is one friend you can send a quick check-in message to right after this run?',
            c: Object.freeze(['Someone I have not seen lately', 'A friend going through a busy week', 'A teammate from my group', 'A family member who would love a hello'])
        })
    ]),
    14: Object.freeze([
        Object.freeze({
            q: 'You synced the West Fog-Channel Beacon beneath the sweeping lighthouse beam! What makes a partner easy to coordinate with in tough moments?',
            c: Object.freeze(['Calm voice and clear signals', 'Listening before reacting', 'Willingness to adjust together', 'Keeping a sense of humor handy'])
        }),
        Object.freeze({
            q: 'Both channel switches are locked in tandem! How can you celebrate a teammate’s contribution when you finish something together?',
            c: Object.freeze(['Give them specific credit', 'Share a warm high-five or note', 'Highlight their strength to others', 'Treat them to a favorite snack or drink'])
        }),
        Object.freeze({
            q: 'Fogbound Lighthouse Rescue complete! What steady Week 2 habit will you bring into Week 3’s challenges?',
            c: Object.freeze(['Steady daily follow-through', 'Checking in on teammates early', 'Keeping calm hands at the helm', 'Encouraging partners after every win'])
        })
    ])
});

export const WEEK3_DAY_VARIANTS = Object.freeze({
    15: Object.freeze({
        dayVariant: 'misty_ruins_battlements',
        zoneName: 'Misty Ruins & Windbreak Battlements',
        mechanicKey: 'windbreak_ruins_dual_lifts',
        mechanicLabel: 'Timed Windbreak Shelters, Carved Battlements & Dual Rising Stone Lifts'
    }),
    16: Object.freeze({
        dayVariant: 'twin_bridge_chasm',
        zoneName: 'Twin-Bridge Pine Chasm',
        mechanicKey: 'twin_bridge_bounce_crumble',
        mechanicLabel: 'Twin-Bridge Chasm, Crumbling Timber Planks & Updraft Bounce Pads'
    }),
    17: Object.freeze({
        dayVariant: 'cascading_gorge_sluice',
        zoneName: 'Cascading Highland Gorge',
        mechanicKey: 'waterfall_gorge_gate_switchbacks',
        mechanicLabel: 'Animated Waterfall Gorge, Terraced Switchbacks & Sliding Rock Gate'
    }),
    18: Object.freeze({
        dayVariant: 'coastal_bluff_tidal_atolls',
        zoneName: 'Sunlit Coastal Bluff & Tidal Atolls',
        mechanicKey: 'coastal_tidal_atoll_steps',
        mechanicLabel: 'Tiered Coastal Atolls, Rising Tidal Stepping Stones & Arched Palms'
    }),
    19: Object.freeze({
        dayVariant: 'crystal_lagoon_ferry_rafts',
        zoneName: 'Crystal Coral Lagoon Causeways',
        mechanicKey: 'coral_lagoon_ferry_rafts',
        mechanicLabel: 'Moving Timber Ferry Rafts, Turquoise Reef Islets & Pearl-Lantern Buoys'
    }),
    20: Object.freeze({
        dayVariant: 'sunken_reef_sanctuary_arches',
        zoneName: 'Sunken Reef Sanctuary & Tidepool Arches',
        mechanicKey: 'reef_arch_bounce_crumble',
        mechanicLabel: 'Sculpted Coral-Stone Archways, Bounce-Coral Pads & Crumbling Tide-Bridges'
    }),
    21: Object.freeze({
        dayVariant: 'summit_bell_sanctuary_citadel',
        zoneName: 'Summit Bell-Sanctuary & Reef Citadel',
        mechanicKey: 'coop_bell_sanctuary_ferry_bridges',
        mechanicLabel: 'Co-Op Bell-Sanctuary Citadel, Moving Ferry Bridges & Dual-Switch Beacons'
    })
});

export const WEEK3_STEP_PROMPT_BANKS = Object.freeze({
    15: Object.freeze([
        Object.freeze({
            q: 'You ducked behind the stone battlement shelter just as the highland wind surged! What keeps your tone calm when a group gets stressed?',
            c: Object.freeze(['Slowing down my breathing first', 'Listening before offering solutions', 'Speaking with steady warmth', 'Focusing on what we can solve now'])
        }),
        Object.freeze({
            q: 'Riding the twin stone lifts through the misty ruins unlocks the Light-Bearer role. How can you bring clarity into a confusing situation today?',
            c: Object.freeze(['Summarize the next clear step', 'Ask one helpful question', 'Share a calm word of reassurance', 'Put the key details in one short note'])
        }),
        Object.freeze({
            q: 'Highland Ruins Parapet Lantern is shining! What does servant leadership look like in your everyday circle this week?',
            c: Object.freeze(['Handling unglamorous tasks gladly', 'Making space for quieter voices', 'Checking that everyone feels supported', 'Leading by example before delegating'])
        })
    ]),
    16: Object.freeze([
        Object.freeze({
            q: 'Nice leap off the pine-chasm updraft pad! When a task feels intimidating at first, how do you build momentum right away?',
            c: Object.freeze(['Tackle the smallest five-minute piece', 'Set a cheerful timer and begin', 'Ask a friend to work alongside me', 'Write down the very first action'])
        }),
        Object.freeze({
            q: 'Sprinting cleanly over weathered chasm planks takes real presence of mind. How do you stay focused when a task is not your favorite?',
            c: Object.freeze(['Remember who benefits from it', 'Put away my phone for one block', 'Keep a grateful attitude as I go', 'Pair it with a good playlist or break'])
        }),
        Object.freeze({
            q: 'Twin-Bridge Pine Chasm summit lit! What tough responsibility can you step up and own smoothly before anyone has to ask?',
            c: Object.freeze(['Resetting a shared space', 'Finishing a tricky study or work item', 'Following up on an open group task', 'Welcoming and guiding new arrivals'])
        })
    ]),
    17: Object.freeze([
        Object.freeze({
            q: 'You triggered the sliding rock gate beside the roaring gorge waterfall! What small system saves you the most stress on busy days?',
            c: Object.freeze(['Writing down my top three priorities', 'Prepping what I need the night before', 'Batching messages at set times', 'Keeping a single simple checklist'])
        }),
        Object.freeze({
            q: 'Climbing the terraced gorge switchbacks shows how smart timing beats frantic rushing. Which distraction will you gently pause today?',
            c: Object.freeze(['Endless scrolling between tasks', 'Checking notifications every minute', 'Switching tabs before finishing one thing', 'Saying yes to unplanned detours'])
        }),
        Object.freeze({
            q: 'Waterfall Crest Summit Beacon is glowing! How does organizing your time well free you up to show up better for friends?',
            c: Object.freeze(['I arrive present instead of frazzled', 'I have margin to help someone in need', 'I keep promises without rushing', 'I can listen deeply without clock-watching'])
        })
    ]),
    18: Object.freeze([
        Object.freeze({
            q: 'You timed the rising tidal stepping stones across the sunlit coastal bluff! What kind phrase from a friend recently lifted your spirits?',
            c: Object.freeze(['Someone noticing my quiet effort', 'A friend saying they are glad I came', 'Encouragement before a tough moment', 'A simple thank-you for being reliable'])
        }),
        Object.freeze({
            q: 'Pausing beneath the arched palms on the lagoon bluff brings fresh air. Who around you could use a genuine word of encouragement today?',
            c: Object.freeze(['A friend carrying a heavy week', 'A family member who works hard', 'A teammate trying something new', 'Someone waiting on big news'])
        }),
        Object.freeze({
            q: 'Coastal Ridge Horizon Beacon is bright! How can you make your encouragement specific and heartfelt instead of generic?',
            c: Object.freeze(['Name one exact strength I saw', 'Thank them for how they helped others', 'Send a short sincere voice or text note', 'Tell them in person with a warm smile'])
        })
    ]),
    19: Object.freeze([
        Object.freeze({
            q: 'Smooth glide aboard the turquoise lagoon ferry raft past the pearl-lantern buoys! What spot in nature always helps your mind unwind?',
            c: Object.freeze(['Watching waves along the water', 'Sitting under leafy trees outdoors', 'Catching a quiet sunrise or sunset', 'Walking a breezy hillside trail'])
        }),
        Object.freeze({
            q: 'Stepping between crystal reef islets rewards curiosity and wonder. What ordinary beauty around you are you grateful for right now?',
            c: Object.freeze(['Warm light and fresh air', 'Laughter shared with good friends', 'A quiet moment to breathe deeply', 'Good food and a welcoming table'])
        }),
        Object.freeze({
            q: 'Crystal Lagoon Sanctuary Islet is illuminated! How does taking a brief pause for gratitude steady your perspective in a busy week?',
            c: Object.freeze(['Shrinks minor worries back to size', 'Reminds me of what truly matters', 'Sparks fresh patience and joy', 'Helps me notice blessings already here'])
        })
    ]),
    20: Object.freeze([
        Object.freeze({
            q: 'Awesome spring off the bounce-coral pad beneath the carved reef archway! Which shared space in your life can you help care for this week?',
            c: Object.freeze(['Our home kitchen or living room', 'A classroom, desk, or study lounge', 'A neighborhood park or gathering spot', 'Our youth hangout room after events'])
        }),
        Object.freeze({
            q: 'Crossing the crumbling tide-bridge ledges shows how fragile ecosystems and communities need steady caretakers. What small act leaves a place better?',
            c: Object.freeze(['Tidying up even what I did not drop', 'Returning gear neatly after use', 'Welcoming newcomers warmly', 'Saving water and energy thoughtfully'])
        }),
        Object.freeze({
            q: 'Sunken Reef Heart Sanctuary restored! Why is quiet stewardship when nobody is clapping such a powerful mark of maturity?',
            c: Object.freeze(['It proves care comes from the heart', 'It inspires others without lecturing', 'It keeps shared spaces thriving for all', 'It builds habits that last a lifetime'])
        })
    ]),
    21: Object.freeze([
        Object.freeze({
            q: 'You crossed the moving reef ferry bridge to sync the first Co-Op Citadel switch! When pressure hits a team, what is your best first reaction?',
            c: Object.freeze(['Stay calm and check on my partner', 'Clarify the shared goal together', 'Look for the next workable step', 'Encourage everyone before troubleshooting'])
        }),
        Object.freeze({
            q: 'Both dual-switch reef beacons are humming in harmony! How do you help a teammate feel safe speaking up when something feels off?',
            c: Object.freeze(['Thank them for flagging it early', 'Listen without interrupting or blaming', 'Solve the hurdle side by side', 'Invite their honest thoughts before deciding'])
        }),
        Object.freeze({
            q: 'Summit Bell-Sanctuary Citadel rings out across Week 3! What calm-under-pressure habit will you carry into Week 4’s finale?',
            c: Object.freeze(['Bringing steady peace into tense moments', 'Encouraging teammates along steep climbs', 'Serving gladly alongside my crew', 'Listening well before jumping in'])
        })
    ])
});

export const WEEK4_DAY_VARIANTS = Object.freeze({
    22: Object.freeze({
        dayVariant: 'coral_sandbar_causeway',
        zoneName: 'Coral Sandbar Causeway',
        mechanicKey: 'sandbar_tidal_bridges',
        mechanicLabel: 'Nipa Resting Huts & Tidal Stepping Bridges'
    }),
    23: Object.freeze({
        dayVariant: 'star_lantern_outrigger_cove',
        zoneName: 'Star-Lantern Pier & Outrigger Cove',
        mechanicKey: 'outrigger_ferry_rafts',
        mechanicLabel: 'Bamboo Ferry Rafts & Festive Bunting Arches'
    }),
    24: Object.freeze({
        dayVariant: 'tidepool_stone_terraces',
        zoneName: 'Tidepool Stone Terraces',
        mechanicKey: 'tidepool_arch_bounce',
        mechanicLabel: 'Coral-Stone Archways, Bamboo Catwalks & Reef Bounce Pads'
    }),
    25: Object.freeze({
        dayVariant: 'lower_heritage_steps',
        zoneName: 'Lower Heritage Stone Steps',
        mechanicKey: 'heritage_quarry_lifts',
        mechanicLabel: 'Coral-Stone Switchbacks & Twin Quarry Lifts'
    }),
    26: Object.freeze({
        dayVariant: 'windward_belfry_ramparts',
        zoneName: 'Windward Belfry Ramparts',
        mechanicKey: 'belfry_wind_ramparts',
        mechanicLabel: 'Crosswind Gust Corridors & Coral-Stone Shelters'
    }),
    27: Object.freeze({
        dayVariant: 'twin_waterfall_terraces',
        zoneName: 'Twin Waterfall Terraces',
        mechanicKey: 'aqueduct_floodgate_bridges',
        mechanicLabel: 'Twin Waterfalls, Aqueduct Spans & Sliding Floodgate'
    }),
    28: Object.freeze({
        dayVariant: 'fiesta_courtyard_promenade',
        zoneName: 'Fiesta Courtyard & Nipa Promenade',
        mechanicKey: 'fiesta_pavilion_promenade',
        mechanicLabel: 'Multi-Tier Nipa Pavilions, Bunting Spans & Watch-Decks'
    }),
    29: Object.freeze({
        dayVariant: 'high_spire_ascent_gauntlet',
        zoneName: 'High Spire Ascent Gauntlet',
        mechanicKey: 'high_spire_gauntlet',
        mechanicLabel: 'Stone Lifts, Crumbling Cliff Bridges & Coconut Ridges'
    }),
    30: Object.freeze({
        dayVariant: 'dawnbreak_sunspire_citadel',
        zoneName: 'Sunspire Grand Sanctuary & Fiesta Citadel',
        mechanicKey: 'sunspire_grand_finale',
        mechanicLabel: 'Co-Op Op 4: Sunspire Grand Sanctuary & Fiesta Causeway'
    })
});

export const WEEK4_STEP_PROMPT_BANKS = Object.freeze({
    22: Object.freeze([
        Object.freeze({
            q: 'You arrived at the West Nipa Resting Hut across the sandbar causeway! As a Peacemaker, what helps two teammates hear each other when they disagree?',
            c: Object.freeze(['Listening calmly to both sides first', 'Naming what both people care about', 'Suggesting a respectful next step', 'Giving everyone a cool-down breather'])
        }),
        Object.freeze({
            q: 'Tidal bridges link separate sandbars into one lively lagoon. What small gesture bridges distance between different friend circles?',
            c: Object.freeze(['Inviting someone new to sit together', 'Learning people’s names and stories', 'Sharing credit generously across groups', 'Connecting two friends with shared interests'])
        }),
        Object.freeze({
            q: 'North Lagoon Peace Causeway is glowing bright! Why does true peacemaking take courage rather than just avoiding tough topics?',
            c: Object.freeze(['Honest kindness heals deeper than silence', 'It protects trust before hurt grows', 'It keeps the whole crew walking in unity', 'It turns tension into stronger understanding'])
        })
    ]),
    23: Object.freeze([
        Object.freeze({
            q: 'You glided by bamboo ferry raft to the West Outrigger Headland! How can you notice when a quieter teammate has a great idea to share?',
            c: Object.freeze(['Pause and ask for their perspective', 'Give them space without interrupting', 'Affirm their insight in front of the group', 'Check in one-on-one after the huddle'])
        }),
        Object.freeze({
            q: 'Star-lanterns glow brightest when strung together along the cove pier. What makes a community space feel genuinely welcoming from the moment someone arrives?',
            c: Object.freeze(['A warm greeting and eye contact', 'Making room at the table right away', 'Explaining what is happening clearly', 'Introducing them to a friendly buddy'])
        }),
        Object.freeze({
            q: 'North Lantern Cove Sanctuary lit! Who is one person in your week who could use an encouraging check-in message today?',
            c: Object.freeze(['A friend carrying a heavy workload', 'Someone who has been quiet lately', 'A mentor or helper I want to thank', 'A newcomer finding their footing'])
        })
    ]),
    24: Object.freeze([
        Object.freeze({
            q: 'You vaulted onto the West Coral Arch Terrace! Showing up faithfully for 24 days takes steady grit. Which daily habit has helped you grow most recently?',
            c: Object.freeze(['Starting tasks early instead of rushing', 'Keeping promises even when tired', 'Taking a calm pause before reacting', 'Showing gratitude at the end of each day'])
        }),
        Object.freeze({
            q: 'Crumbling bamboo catwalks reward nimble, focused footing. How do you stay committed to a long goal when initial excitement wears off?',
            c: Object.freeze(['Break big milestones into small steps', 'Check in with an encouraging friend', 'Remember why the goal matters to others', 'Celebrate showing up on ordinary days'])
        }),
        Object.freeze({
            q: 'North Tidepool Sanctuary Terrace gleams in golden sunrise! What makes a good reputation worth far more than quick applause?',
            c: Object.freeze(['People feel safe counting on you', 'It lasts long after one event ends', 'It reflects steady character in private', 'It opens doors to serve more people'])
        })
    ]),
    25: Object.freeze([
        Object.freeze({
            q: 'You climbed the coral-stone switchbacks to the West Heritage Terrace! Who on your team or in your circle deserves a genuine shout-out this week?',
            c: Object.freeze(['Someone serving quietly behind the scenes', 'A friend who kept spirits light and joyful', 'A teammate who stepped up in a pinch', 'A leader who made everyone feel seen'])
        }),
        Object.freeze({
            q: 'Twin quarry lifts raise heavy stones smoothly together. Why does celebrating a teammate’s win make the whole community stronger?',
            c: Object.freeze(['Joy multiplies when nobody competes for credit', 'It shows people their effort is truly seen', 'It builds trust for bigger projects ahead', 'It inspires newer members to step forward'])
        }),
        Object.freeze({
            q: 'Upper Heritage Overlook unlocked beneath the coconut palms! What favorite memory from walking with friends has encouraged you lately?',
            c: Object.freeze(['Laughing through an unexpected hiccup', 'Finishing a tricky project side by side', 'Sharing a simple meal after hard work', 'Having an honest talk that lifted my heart'])
        })
    ]),
    26: Object.freeze([
        Object.freeze({
            q: 'You crossed the windward gust corridor to the West Shelter Bastion! What turns a busy setup day into warm hospitality for guests?',
            c: Object.freeze(['Preparing details before people arrive', 'Welcoming newcomers with relaxed warmth', 'Sharing tasks cheerfully so nobody burns out', 'Keeping smiles brighter than the stress'])
        }),
        Object.freeze({
            q: 'Carved coral-stone shelters keep star-lanterns burning steady in coastal breezes. What healthy boundary protects your energy so you can serve gladly?',
            c: Object.freeze(['Asking for help when a load gets heavy', 'Protecting real rest and sleep', 'Focusing on one clear task at a time', 'Taking quiet pauses to recharge'])
        }),
        Object.freeze({
            q: 'North Windward Belfry Plaza shines across Sunspire Town! What is your favorite way to make guests feel right at home?',
            c: Object.freeze(['Sharing good food and warm conversation', 'Introducing them to friendly faces', 'Listening curiously to their story', 'Remembering their name next time we meet'])
        })
    ]),
    27: Object.freeze([
        Object.freeze({
            q: 'You crossed the aqueduct spillway beside the foaming twin waterfalls! How does a joyful attitude shift the atmosphere during routine chores?',
            c: Object.freeze(['It lifts energy for everyone nearby', 'It turns tedious work into fellowship', 'It reminds us we are building something good', 'It helps time fly with real laughter'])
        }),
        Object.freeze({
            q: 'Timing the sliding floodgate bridge takes patient rhythm. When plans run behind schedule, what helps you stay upbeat and helpful?',
            c: Object.freeze(['Focus on what we can still do well', 'Offer a calm smile instead of panic', 'Jump in where the bottleneck is', 'Keep everyone updated clearly and kindly'])
        }),
        Object.freeze({
            q: 'Twin Falls Summit Chimes ring across the coast! What simple thing instantly brings gratitude and gladness to your day?',
            c: Object.freeze(['Good music and fresh coastal air', 'Encouraging moments with close friends', 'Seeing someone else smile because I helped', 'A warm drink and a peaceful morning'])
        })
    ]),
    28: Object.freeze([
        Object.freeze({
            q: 'You reached the West Nipa Market Pavilion along the Fiesta Promenade! Which of the four crew roles feels most natural to how you serve others?',
            c: Object.freeze(['Navigator — mapping clear paths ahead', 'Builder — organizing and getting things done', 'Light-Bearer — bringing calm clarity and warmth', 'Peacemaker — uniting hearts and cheering everyone on'])
        }),
        Object.freeze({
            q: 'Multi-tier pavilions and fiesta bunting shine because many hands pitch in. How do you appreciate teammates whose strengths differ from yours?',
            c: Object.freeze(['Ask to learn from what they do best', 'Trust them to lead in their sweet spot', 'Thank them specifically for their unique gift', 'Pair up so our strengths cover each other'])
        }),
        Object.freeze({
            q: 'Upper Promenade Bell-Post is lit for the festival! Why is accountability sweeter when shared among trusted friends?',
            c: Object.freeze(['Friends remind us gently of our best self', 'We celebrate honest progress together', 'Nobody has to carry growth all alone', 'Grace and truth grow stronger side by side'])
        })
    ]),
    29: Object.freeze([
        Object.freeze({
            q: 'From the West Panoramic Coconut Ridge you can see the whole journey behind you! What highlight from these 29 days are you most grateful for?',
            c: Object.freeze(['Growing steadier through small daily steps', 'Deepening trust and friendship with others', 'Learning to stay calm when winds pick up', 'Discovering joy in serving side by side'])
        }),
        Object.freeze({
            q: 'You cleared the crumbling cliff bridges to the East Terrace! What kind of servant leader do you hope to keep becoming next month?',
            c: Object.freeze(['Humble, dependable, and quick to help', 'Courageous in bringing peace and unity', 'Consistent in both tiny and big commitments', 'Generous with encouragement and time'])
        }),
        Object.freeze({
            q: 'Sunspire Amphitheater Crest glows in golden light! Before tomorrow’s Grand Finale, who is one person you want to thank for walking alongside you?',
            c: Object.freeze(['A friend who always shows up kindly', 'A leader or family member who cheers me on', 'A teammate who made hard work lighter', 'Someone whose quiet example inspired me'])
        })
    ]),
    30: Object.freeze([
        Object.freeze({
            q: 'You synced the West Star-Lantern Co-Op Switch on the fiesta-lit causeway! What teamwork lesson from Dawnbreak stands out most to you?',
            c: Object.freeze(['Two working together accomplish far more', 'Kindness and trust outlast any storm', 'Everyone’s steady contribution matters', 'Shared joy turns hard climbs into memories'])
        }),
        Object.freeze({
            q: 'Both Grand Finale Co-Op Switches are blazing across the citadel! How will you bring this same crew spirit into real-life community this week?',
            c: Object.freeze(['Show up reliably for my small group', 'Encourage someone who feels overlooked', 'Serve gladly without waiting to be asked', 'Invite a friend to experience welcoming fellowship'])
        }),
        Object.freeze({
            q: 'THE SUNSPIRE GRAND SANCTUARY IS LIT — Happy Day 30! What friendship or character habit from this journey will you keep shining forward?',
            c: Object.freeze(['Leading with warm gratitude every day', 'Building people up with honest encouragement', 'Walking faithfully alongside my community', 'Keeping my word in big and small moments'])
        })
    ])
});

const CLIENT_PULSE_BASELINE = Object.freeze([42, 28, 18, 12]);
const CLIENT_PULSE_POINTS = Object.freeze([50, 30, 20, 10]);

function computeClientPulseSurveyBoard(dayNum, stepIndex, choices, playerChoiceIndex) {
    const d = Math.max(1, Math.min(30, Math.floor(Number(dayNum) || 1)));
    const s = Math.max(0, Math.min(2, Math.floor(Number(stepIndex) || 0)));
    const pick = Math.max(0, Math.min(3, Math.floor(Number(playerChoiceIndex) || 0)));
    const shift = ((d * 3) + (s * 5)) % 4;
    const rows = [0, 1, 2, 3].map((slot) => {
        const base = CLIENT_PULSE_BASELINE[(slot + shift) % 4];
        return {
            choiceIndex: slot,
            label: (Array.isArray(choices) && choices[slot]) ? String(choices[slot]) : `Option ${slot + 1}`,
            base,
            votes: base + (slot === pick ? 1 : 0)
        };
    });
    const totalVotes = rows.reduce((sum, r) => sum + r.votes, 0);
    rows.sort((a, b) => (b.votes !== a.votes ? b.votes - a.votes : (b.base !== a.base ? b.base - a.base : a.choiceIndex - b.choiceIndex)));
    const pcts = rows.map((r) => Math.round((r.votes / Math.max(1, totalVotes)) * 100));
    const sumPct = pcts.reduce((a, b) => a + b, 0);
    if (sumPct !== 100 && pcts.length > 0) pcts[0] = Math.max(0, pcts[0] + (100 - sumPct));
    const board = rows.map((r, idx) => ({
        choiceIndex: r.choiceIndex,
        label: r.label,
        rank: idx + 1,
        points: CLIENT_PULSE_POINTS[idx] || 10,
        pct: pcts[idx],
        votes: r.votes,
        isPlayerPick: r.choiceIndex === pick
    }));
    const playerRow = board.find((b) => b.choiceIndex === pick) || board[0];
    return {
        ok: true,
        day: d,
        stepIndex: s,
        choiceIndex: pick,
        rankMatched: playerRow ? playerRow.rank : 1,
        pointsEarned: playerRow ? playerRow.points : 50,
        totalVotes,
        board
    };
}

const OVERLAY_ID = 'koinoniaDawnbreakOverlay';
const SEASON_SLUG = 'jan-2027-dawnbreak';

export const BIOME_META = Object.freeze({
    harbor_port: Object.freeze({
        key: 'harbor_port',
        label: 'Harbor Port & Docks',
        icon: '⚓',
        isBoatMode: false,
        bounds: { minX: -16.5, maxX: 18.5, minZ: -16.5, maxZ: 17.5 }
    }),
    open_sea_voyage: Object.freeze({
        key: 'open_sea_voyage',
        label: 'Open Sea & Lighthouse Channel',
        icon: '⛵',
        isBoatMode: true,
        bounds: { minX: -28.0, maxX: 28.0, minZ: -28.0, maxZ: 24.0 }
    }),
    mountain_ridge: Object.freeze({
        key: 'mountain_ridge',
        label: 'Highland Switchback Ridge',
        icon: '⛰️',
        isBoatMode: false,
        bounds: { minX: -15.5, maxX: 15.5, minZ: -22.5, maxZ: 16.5 }
    }),
    coral_lagoon: Object.freeze({
        key: 'coral_lagoon',
        label: 'Crystal Coral Reef Lagoon',
        icon: '🪸',
        isBoatMode: false,
        bounds: { minX: -17.5, maxX: 17.5, minZ: -18.5, maxZ: 16.5 }
    }),
    spire_terraces: Object.freeze({
        key: 'spire_terraces',
        label: 'Sunspire Terraced Town',
        icon: '🌅',
        isBoatMode: false,
        bounds: { minX: -16.5, maxX: 16.5, minZ: -20.5, maxZ: 15.5 }
    })
});

const DAY_TO_BIOME = Object.freeze({
    1: 'harbor_port', 2: 'harbor_port', 3: 'harbor_port', 4: 'harbor_port', 5: 'harbor_port', 6: 'harbor_port',
    7: 'open_sea_voyage', 11: 'open_sea_voyage', 12: 'open_sea_voyage', 13: 'open_sea_voyage', 14: 'open_sea_voyage',
    8: 'mountain_ridge', 9: 'mountain_ridge', 10: 'mountain_ridge', 15: 'mountain_ridge', 16: 'mountain_ridge',
    17: 'mountain_ridge', 18: 'mountain_ridge', 21: 'mountain_ridge',
    19: 'coral_lagoon', 20: 'coral_lagoon', 22: 'coral_lagoon', 23: 'coral_lagoon', 24: 'coral_lagoon', 25: 'coral_lagoon',
    26: 'spire_terraces', 27: 'spire_terraces', 28: 'spire_terraces', 29: 'spire_terraces', 30: 'spire_terraces'
});

export function resolveBiomeForDay(dayDef = {}) {
    const raw = String((dayDef && dayDef.region) || '').trim();
    if (BIOME_META[raw]) return raw;
    const dayNum = Math.max(1, Math.min(30, Math.floor(Number(dayDef && dayDef.day) || 1)));
    return DAY_TO_BIOME[dayNum] || 'harbor_port';
}

export const SKY_PHASE_PALETTES = Object.freeze({
    stormy_indigo: Object.freeze({
        key: 'stormy_indigo',
        label: 'Breezy Indigo',
        skyTop: 0x1E2952,
        fogHex: 0x312E81,
        fogDensity: 0.011,
        sunHex: 0xBAE6FD,
        sunIntensity: 0.92,
        hemiSky: 0x818CF8,
        hemiGround: 0x1E293B,
        hemiIntensity: 0.74,
        chapelGlow: 0xF59E0B,
        chapelGlowIntensity: 1.55,
        windStrength: 2.2,
        starryMode: true
    }),
    rose_dawn: Object.freeze({
        key: 'rose_dawn',
        label: 'Soft Rose Dawn',
        skyTop: 0x4C1D95,
        fogHex: 0xFBCFE8,
        fogDensity: 0.0085,
        sunHex: 0xFDBA74,
        sunIntensity: 1.05,
        hemiSky: 0xF9A8D4,
        hemiGround: 0x78350F,
        hemiIntensity: 0.82,
        chapelGlow: 0xFBBF24,
        chapelGlowIntensity: 1.25,
        windStrength: 1.6,
        starryMode: false
    }),
    clear_morning: Object.freeze({
        key: 'clear_morning',
        label: 'Clear Morning',
        skyTop: 0x0284C7,
        fogHex: 0xBAE6FD,
        fogDensity: 0.006,
        sunHex: 0xFEF08A,
        sunIntensity: 1.18,
        hemiSky: 0x7DD3FC,
        hemiGround: 0x365314,
        hemiIntensity: 0.92,
        chapelGlow: 0xFDE047,
        chapelGlowIntensity: 1.0,
        windStrength: 1.4,
        starryMode: false
    }),
    golden_sunrise: Object.freeze({
        key: 'golden_sunrise',
        label: 'Golden Sunrise',
        skyTop: 0x0369A1,
        fogHex: 0xFDE68A,
        fogDensity: 0.0055,
        sunHex: 0xFDE047,
        sunIntensity: 1.3,
        hemiSky: 0xFDE68A,
        hemiGround: 0x78350F,
        hemiIntensity: 0.98,
        chapelGlow: 0xFEF08A,
        chapelGlowIntensity: 1.4,
        windStrength: 1.0,
        starryMode: false
    })
});

export const SERVANT_ROLE_META = Object.freeze({
    navigator: Object.freeze({ key: 'navigator', label: 'Navigator', icon: '🧭', accent: '#0284C7', abilityLabel: 'Wayfinder Trail', unlockWeek: 1, boost: 'Lights a 6s golden breadcrumb trail to your next goal' }),
    builder: Object.freeze({ key: 'builder', label: 'Builder', icon: '🔨', accent: '#D97706', abilityLabel: 'Crew Lift', unlockWeek: 2, boost: '+25% carry speed & wider reach for 8s' }),
    light_bearer: Object.freeze({ key: 'light_bearer', label: 'Light-Bearer', icon: '🏮', accent: '#EA580C', abilityLabel: 'Clarity Glow', unlockWeek: 3, boost: 'Clears mist & highlights all targets for 8s' }),
    peacemaker: Object.freeze({ key: 'peacemaker', label: 'Peacemaker', icon: '🕊️', accent: '#0D9488', abilityLabel: 'Team Rally', unlockWeek: 4, boost: 'Rallies Pip + sprint boost for 8s' })
});

const DEFAULT_PEACE_PROMPTS = Object.freeze([
    'Grateful for good friends and a fresh start.',
    'Peace & focus for today’s goal.',
    'Lord, bless our teamwork today.'
]);

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function resolveMoodPalette(moodKey) {
    return SKY_PHASE_PALETTES[String(moodKey || 'stormy_indigo')] || SKY_PHASE_PALETTES.stormy_indigo;
}

/**
 * Sample deterministic walkable ground elevation for any biome at (x, z).
 */
export function sampleBiomeGroundY(region, x, z) {
    if (region === 'open_sea_voyage') return 0.12;
    if (region === 'mountain_ridge') {
        // 3 ascending switchback terraces from south (z > 4, y=0.65) -> mid (z -6..4, y=3.0) -> summit (z < -6, y=5.4)
        if (z >= 5.5) return 0.65;
        if (z > 1.5) {
            const t = (5.5 - z) / 4.0;
            return 0.65 + t * 2.35;
        }
        if (z >= -7.5) return 3.0;
        if (z > -11.5) {
            const t = (-7.5 - z) / 4.0;
            return 3.0 + t * 2.4;
        }
        return 5.4;
    }
    if (region === 'spire_terraces') {
        // 3 Mediterranean hillside terraces connected by stone staircases
        if (z >= 4.5) return 0.65;
        if (z > 1.5) {
            const t = (4.5 - z) / 3.0;
            return 0.65 + t * 1.75;
        }
        if (z >= -6.5) return 2.4;
        if (z > -9.5) {
            const t = (-6.5 - z) / 3.0;
            return 2.4 + t * 1.8;
        }
        return 4.2;
    }
    if (region === 'coral_lagoon') {
        return 0.45;
    }
    // harbor_port
    return 0.65;
}

/**
 * Pure deterministic layout builder for any Dawnbreak day (1–30) across all 5 biomes.
 */
export function buildDawnbreakMissionLayout(dayDef = {}) {
    const dayNum = Math.max(1, Math.min(30, Math.floor(Number(dayDef.day) || 1)));
    const objectiveType = String(dayDef.objectiveType || 'mist_trails');
    const isCoop = String(dayDef.mode || '') === 'coop' || objectiveType === 'coop_beacon';
    const region = resolveBiomeForDay(dayDef);
    const biomeInfo = BIOME_META[region] || BIOME_META.harbor_port;
    const week1Meta = WEEK1_DAY_VARIANTS[dayNum] || null;
    const week2Meta = WEEK2_DAY_VARIANTS[dayNum] || null;
    const week3Meta = WEEK3_DAY_VARIANTS[dayNum] || null;
    const week4Meta = WEEK4_DAY_VARIANTS[dayNum] || null;
    const activeVariantMeta = week1Meta || week2Meta || week3Meta || week4Meta;

    const pbrApiForLayout = _getPbrApi();
    const buildProjectDef = (typeof pbrApiForLayout.getDawnbreakBuildProject === 'function')
        ? pbrApiForLayout.getDawnbreakBuildProject(dayNum)
        : { day: dayNum, projectKey: `dawnbreak_project_${dayNum}`, projectTitle: `Day ${dayNum} Harbor Project` };

    const layout = {
        day: dayNum,
        region,
        dayVariant: activeVariantMeta ? activeVariantMeta.dayVariant : region,
        zoneName: activeVariantMeta ? activeVariantMeta.zoneName : biomeInfo.label,
        mechanicKey: activeVariantMeta ? activeVariantMeta.mechanicKey : region,
        mechanicLabel: activeVariantMeta ? activeVariantMeta.mechanicLabel : biomeInfo.label,
        biomeLabel: activeVariantMeta ? activeVariantMeta.zoneName : biomeInfo.label,
        biomeIcon: biomeInfo.icon,
        isBoatMode: Boolean(biomeInfo.isBoatMode),
        bounds: { ...biomeInfo.bounds },
        objectiveType,
        isCoop,
        buildProject: buildProjectDef,
        islandRadius: region === 'open_sea_voyage' ? 36.0 : 30.0,
        spawn: { x: 0, y: 0.65, z: 11.2 },
        botSpawn: { x: -2.8, y: 0.65, z: 10.6 },
        chapelPos: { x: -8.5, y: 0.65, z: -8.0 },
        anchorPos: { x: -2.0, y: 0.65, z: 5.5 },
        dockSupplyPos: { x: -9.0, y: 0.65, z: 6.5 },
        spirePos: { x: 0, y: 0.65, z: -15.5 },
        targets: [],
        steppingStones: [],
        palmCoords: [],
        lanternPosts: [],
        banners: []
    };

    if (region === 'harbor_port') {
        const variant = layout.dayVariant;
        layout.bounds = { minX: -28.0, maxX: 28.0, minZ: -30.0, maxZ: 24.0 };
        layout.islandRadius = 32.0;
        if (variant === 'canal_rapids_gorge') {
            // Day 2 (v216 ~2x Expanded): Canal Rapids & Waterfall Gorge (Moving Timber Barges + Sluice Gate)
            layout.spawn = { x: -16.0, y: 0.65, z: 16.5 };
            layout.botSpawn = { x: -18.5, y: 0.65, z: 16.5 };
            layout.chapelPos = { x: 18.5, y: 0.65, z: -19.0 };
            layout.anchorPos = { x: -14.0, y: 0.65, z: 10.5 };
            layout.dockSupplyPos = { x: -14.0, y: 0.65, z: 13.5 };
            layout.spirePos = { x: 18.5, y: 0.65, z: -19.0 };
            layout.palmCoords = [
                [-22.5, 17.0, 1.08], [-22.5, -18.5, 1.05], [22.5, 16.5, 1.08],
                [22.5, -4.0, 1.02], [-14.0, -20.5, 1.06], [14.0, 18.0, 1.0]
            ];
            layout.lanternPosts = [
                [-12.0, 14.0], [-12.0, -6.0], [0.0, 5.2], [11.5, 6.0], [11.5, -14.0]
            ];
            layout.banners = [[-11.5, 4.0], [11.5, -4.0], [0.0, -5.5]];
            layout.steppingStones = [[-14.5, 8.0], [-7.5, 2.5], [0.0, 1.5], [7.5, -2.5], [14.5, -9.5]];
            layout.targets = [
                { id: 'd2_t1', label: 'West Gorge Sluice Post', x: -15.5, y: 0.65, z: -4.5, completed: false },
                { id: 'd2_t2', label: 'Central Rapids Islet', x: 0.0, y: 0.65, z: -2.5, completed: false },
                { id: 'd2_t3', label: 'Waterfall Mill Overlook', x: 16.5, y: 0.65, z: -16.5, completed: false }
            ];
        } else if (variant === 'cargo_yard_cranes') {
            // Day 3 (v216 ~2x Expanded): Cargo Yard & Crane Towers (Vertical Crate Parkour + Rising Crane Lift)
            layout.spawn = { x: -17.5, y: 0.65, z: 17.5 };
            layout.botSpawn = { x: -20.2, y: 0.65, z: 17.5 };
            layout.chapelPos = { x: -18.5, y: 0.65, z: -16.5 };
            layout.anchorPos = { x: -10.0, y: 0.65, z: 16.5 };
            layout.dockSupplyPos = { x: -14.0, y: 0.65, z: 12.5 };
            layout.spirePos = { x: 17.5, y: 4.2, z: -18.5 };
            layout.palmCoords = [
                [-23.5, 18.5, 1.06], [-23.5, -18.5, 1.08], [22.5, 16.5, 1.02],
                [22.5, -18.5, 1.08], [-4.5, -20.5, 1.04]
            ];
            layout.lanternPosts = [
                [-14.0, 17.5], [-6.0, 6.0], [6.5, 1.8], [13.0, -10.5], [20.5, -12.5]
            ];
            layout.banners = [[-9.5, 1.5], [6.5, -3.5], [20.5, -18.0]];
            layout.steppingStones = [[-14.5, 12.0], [-12.5, 5.0], [-6.5, -2.5], [6.5, -1.5], [15.5, -6.5]];
            layout.targets = [
                { id: 'd3_t1', label: 'Tiered Crate Deck', x: -9.5, y: 2.25, z: -3.5, completed: false, requiresCarry: false },
                { id: 'd3_t2', label: 'Timber Catwalk Span', x: 10.5, y: 3.05, z: -1.5, completed: false, requiresCarry: false },
                { id: 'd3_t3', label: 'High Crane Overlook', x: 17.5, y: 4.2, z: -18.5, completed: false, requiresCarry: false }
            ];
        } else if (variant === 'citadel_battlements') {
            // Day 4 (v216 ~2x Expanded): Citadel Battlements (Fortress Ramparts & Timed Wind Gusts)
            layout.spawn = { x: 0.0, y: 0.65, z: 17.5 };
            layout.botSpawn = { x: -3.0, y: 0.65, z: 17.5 };
            layout.chapelPos = { x: 0.0, y: 0.65, z: -2.0 };
            layout.anchorPos = { x: 5.2, y: 0.65, z: 13.5 };
            layout.dockSupplyPos = { x: -5.2, y: 0.65, z: 13.5 };
            layout.spirePos = { x: 18.0, y: 2.8, z: -18.0 };
            layout.palmCoords = [
                [-23.5, 18.0, 1.06], [23.5, 18.0, 1.06], [-10.5, 20.0, 1.0], [10.5, 20.0, 1.0]
            ];
            layout.lanternPosts = [
                [-8.5, 15.5], [8.5, 15.5], [-18.0, 7.0], [-18.0, -14.0], [18.0, -14.0]
            ];
            layout.banners = [[-21.0, 4.0], [-21.0, -18.0], [21.0, -18.0], [0.0, -21.0]];
            layout.steppingStones = [[-8.0, 13.0], [-16.0, 11.5], [-18.0, -6.5], [0.0, -18.0], [12.0, -18.0]];
            layout.targets = [
                { id: 'd4_t1', label: 'South-West Bastion', x: -18.0, y: 2.8, z: 3.5, completed: false },
                { id: 'd4_t2', label: 'North-West Citadel Watch', x: -18.0, y: 2.8, z: -18.0, completed: false },
                { id: 'd4_t3', label: 'East Sea-Gate Bastion', x: 18.0, y: 2.8, z: -18.0, completed: false }
            ];
        } else if (variant === 'sunken_floodgate_plaza') {
            // Day 5 (v216 ~2x Expanded): Sunken Floodgate Plaza (Tidal Stepping Stones & Obelisk Courtyard — 100% open & unobstructed!)
            layout.spawn = { x: 0.0, y: 0.65, z: 17.5 };
            layout.botSpawn = { x: -3.2, y: 0.65, z: 17.5 };
            layout.chapelPos = { x: 0.0, y: 0.65, z: 0.0 };
            layout.anchorPos = { x: 0.0, y: 0.65, z: 4.5 };
            layout.dockSupplyPos = { x: -6.5, y: 0.65, z: 15.5 };
            layout.spirePos = { x: 0.0, y: 0.65, z: -18.5 };
            layout.palmCoords = [
                [-16.5, 18.5, 1.06], [16.5, 18.5, 1.06], [-22.5, -8.5, 1.04], [22.5, -8.5, 1.04]
            ];
            layout.lanternPosts = [
                [-9.5, 15.2], [9.5, 15.2], [-5.5, 5.5], [5.5, 5.5], [-5.5, -5.5], [5.5, -5.5]
            ];
            layout.banners = [[-14.5, 14.5], [14.5, 14.5], [-6.5, -16.5], [6.5, -16.5]];
            layout.steppingStones = [[0.0, 10.5], [-10.5, 0.0], [10.5, 0.0], [0.0, -10.5]];
            layout.targets = [
                { id: 'd5_t1', label: 'West Floodgate Brazier', x: -18.5, y: 0.65, z: 0.0, completed: false },
                { id: 'd5_t2', label: 'East Tidal Brazier', x: 18.5, y: 0.65, z: 0.0, completed: false },
                { id: 'd5_t3', label: 'North Obelisk Shrine Brazier', x: 0.0, y: 0.65, z: -18.5, completed: false }
            ];
        } else if (variant === 'cliffside_belltower') {
            // Day 6 (v216 ~2x Expanded): Cliffside Belltower Ascent (Switchbacks, Bounce Ledges & Crumbling Stones)
            layout.spawn = { x: -5.5, y: 0.65, z: 17.5 };
            layout.botSpawn = { x: -8.5, y: 0.65, z: 17.5 };
            layout.chapelPos = { x: 0.0, y: 4.6, z: -24.0 };
            layout.anchorPos = { x: 1.5, y: 0.65, z: 15.5 };
            layout.dockSupplyPos = { x: -2.0, y: 0.65, z: 15.5 };
            layout.spirePos = { x: 0.0, y: 4.6, z: -18.5 };
            layout.palmCoords = [
                [-16.2, 18.8, 1.08], [6.5, 18.8, 1.05], [-21.0, 6.5, 1.04],
                [21.0, -1.5, 1.06], [-10.2, -21.5, 1.12], [10.2, -21.5, 1.12]
            ];
            layout.lanternPosts = [
                [-13.5, 15.5], [4.5, 15.5], [-13.5, 6.5], [13.5, -2.5], [-7.5, -16.5], [7.5, -16.5]
            ];
            layout.banners = [[-19.5, 2.5], [19.5, -5.5], [-6.5, -19.5], [6.5, -19.5]];
            layout.steppingStones = [[-12.5, 13.5], [-14.5, 6.5], [13.5, -7.5], [0.0, -15.5]];
            layout.targets = [
                { id: 'd6_t1', label: 'Lower Cliff Switchback', x: -16.5, y: 2.6, z: 3.5, completed: false },
                { id: 'd6_t2', label: 'Crumble Ridge Overlook', x: 16.5, y: 3.2, z: -4.5, completed: false },
                { id: 'd6_t3', label: 'Harbor Belltower Crown', x: 0.0, y: 4.6, z: -18.5, completed: false }
            ];
        } else {
            // Day 1 (v216 ~2x Expanded): South Lantern Docks — preserves EXACT v202 warehouse AABB (-11.5, 3.0) & open water basin (5.0, 2.0)!
            layout.spawn = { x: -6.5, y: 0.65, z: 16.2 };
            layout.botSpawn = { x: -9.5, y: 0.65, z: 16.2 };
            layout.chapelPos = { x: -9.2, y: 0.65, z: -16.5 };
            layout.anchorPos = { x: -3.2, y: 0.65, z: 1.8 };
            layout.dockSupplyPos = { x: -6.0, y: 0.65, z: 11.2 };
            layout.spirePos = { x: 14.0, y: 0.65, z: -22.5 };
            layout.palmCoords = [
                [-15.2, -18.5, 1.08], [-15.2, -6.5, 1.0], [-15.2, 16.5, 1.04],
                [-4.5, -24.5, 1.12], [6.2, -24.5, 1.06], [19.5, -24.0, 1.05],
                [24.2, 16.5, 1.08], [24.2, -4.5, 1.04]
            ];
            layout.lanternPosts = [
                [-8.5, 14.5], [4.5, 15.2], [15.5, 15.2], [22.2, 5.5],
                [22.2, -12.5], [-2.5, -14.5]
            ];
            layout.banners = [[-6.0, -8.5], [8.5, -14.5], [20.5, 12.2], [20.5, -11.0]];
            layout.steppingStones = [[-1.5, 15.2], [6.2, 15.2], [14.5, 15.2], [21.5, 5.5], [21.5, -12.5]];
            layout.targets = [
                { id: 'd1_t1', label: 'South Lantern Mooring', x: 18.5, y: 0.66, z: 15.2, completed: false },
                { id: 'd1_t2', label: 'East Breakwater Bollard', x: 21.5, y: 0.66, z: -4.5, completed: false },
                { id: 'd1_t3', label: 'North Harbor Beacon', x: 14.0, y: 0.65, z: -22.5, completed: false }
            ];
        }
    } else if (region === 'open_sea_voyage') {
        const variant = layout.dayVariant;
        layout.bounds = { minX: -34.0, maxX: 34.0, minZ: -36.0, maxZ: 26.0 };
        layout.islandRadius = 36.0;
        if (variant === 'driftwood_channel_slalom') {
            // Day 11 (v216 ~2x Expanded): Driftwood Channel Slalom
            layout.spawn = { x: 0.0, y: 0.12, z: 19.0 };
            layout.botSpawn = { x: -4.2, y: 0.12, z: 18.5 };
            layout.chapelPos = { x: 0.0, y: 0.5, z: -31.0 };
            layout.anchorPos = { x: 0.0, y: 0.2, z: 13.5 };
            layout.dockSupplyPos = { x: -7.5, y: 0.2, z: 18.0 };
            layout.spirePos = { x: 0.0, y: 0.6, z: -31.0 };
            layout.palmCoords = [
                [-26.5, 12.2, 1.08], [26.5, 12.2, 1.06], [-26.8, -12.2, 1.12], [26.8, -12.2, 1.08]
            ];
            layout.lanternPosts = [[-4.8, 22.0], [4.8, 22.0], [-4.6, -28.0], [4.6, -28.0]];
            layout.banners = [[-4.2, -28.5], [4.2, -28.5]];
            layout.steppingStones = [[-7.5, 13.5], [6.5, 1.5], [-5.5, -13.5]];
            layout.targets = [
                { id: 'd11_t1', label: 'South Driftwood Slalom Gate', x: -14.5, y: 0.12, z: 7.0, completed: false },
                { id: 'd11_t2', label: 'Mid-Channel Timber Bend', x: 15.5, y: 0.12, z: -4.5, completed: false },
                { id: 'd11_t3', label: 'North Slalom Finish Marker', x: -4.5, y: 0.12, z: -22.5, completed: false }
            ];
        } else if (variant === 'tidal_sea_arch_passage') {
            // Day 12 (v216 ~2x Expanded): Tidal Sea-Arch Passage
            layout.spawn = { x: 0.0, y: 0.12, z: 19.0 };
            layout.botSpawn = { x: -4.2, y: 0.12, z: 18.5 };
            layout.chapelPos = { x: 0.0, y: 0.5, z: -31.8 };
            layout.anchorPos = { x: 4.5, y: 0.2, z: 14.0 };
            layout.dockSupplyPos = { x: -6.5, y: 0.2, z: 18.0 };
            layout.spirePos = { x: 0.0, y: 0.6, z: -31.8 };
            layout.palmCoords = [
                [-26.2, 14.2, 1.08], [26.0, 10.2, 1.06], [-25.8, -14.4, 1.12], [26.2, -18.4, 1.08]
            ];
            layout.lanternPosts = [[-4.8, 22.0], [4.8, 22.0], [-4.4, -29.2], [4.4, -29.2]];
            layout.banners = [[-4.2, -29.8], [4.2, -29.8]];
            layout.steppingStones = [[-13.5, 8.5], [13.5, -4.5], [0.0, -19.5]];
            layout.targets = [
                { id: 'd12_t1', label: 'West Sea-Arch Bell Buoy', x: -13.5, y: 0.12, z: 3.0, completed: false, requiresCarry: false },
                { id: 'd12_t2', label: 'East Basalt Spire Bell Buoy', x: 13.5, y: 0.12, z: -9.5, completed: false, requiresCarry: false },
                { id: 'd12_t3', label: 'North Arch Passage Bell Buoy', x: 0.0, y: 0.12, z: -24.5, completed: false, requiresCarry: false }
            ];
        } else if (variant === 'storm_lantern_supply_run') {
            // Day 13 (v216 ~2x Expanded): Storm Lantern Supply Run
            layout.spawn = { x: 0.0, y: 0.12, z: 19.0 };
            layout.botSpawn = { x: -4.2, y: 0.12, z: 18.5 };
            layout.chapelPos = { x: 0.0, y: 0.5, z: -31.0 };
            layout.anchorPos = { x: 0.0, y: 0.2, z: 13.5 };
            layout.dockSupplyPos = { x: -7.2, y: 0.2, z: 18.0 };
            layout.spirePos = { x: 0.0, y: 0.6, z: -31.0 };
            layout.palmCoords = [
                [-25.8, -4.5, 1.08], [21.8, -16.5, 1.08], [-25.5, 13.5, 1.04], [25.5, 12.5, 1.06]
            ];
            layout.lanternPosts = [[-4.8, 22.0], [4.8, 22.0], [-4.6, -28.0], [4.6, -28.0]];
            layout.banners = [[-4.2, -28.5], [4.2, -28.5]];
            layout.steppingStones = [[-8.5, 12.5], [8.5, 6.2], [-3.5, -16.0]];
            layout.targets = [
                { id: 'd13_t1', label: 'West Supply Barge Lantern Relay', x: -16.5, y: 0.12, z: 6.5, completed: false },
                { id: 'd13_t2', label: 'East Channel Skiff Station', x: 16.5, y: 0.12, z: 1.5, completed: false },
                { id: 'd13_t3', label: 'North Shoal Supply Barge', x: -11.5, y: 0.12, z: -18.5, completed: false }
            ];
        } else if (variant === 'fogbound_lighthouse_rescue') {
            // Day 14 (v216 ~2x Expanded): Co-Op Op 2 — Fogbound Lighthouse Rescue
            layout.spawn = { x: 0.0, y: 0.12, z: 19.0 };
            layout.botSpawn = { x: -4.5, y: 0.12, z: 18.4 };
            layout.chapelPos = { x: 0.0, y: 0.7, z: -30.5 };
            layout.anchorPos = { x: 0.0, y: 0.2, z: 13.5 };
            layout.dockSupplyPos = { x: -7.8, y: 0.2, z: 17.5 };
            layout.spirePos = { x: 0.0, y: 0.7, z: -30.5 };
            layout.palmCoords = [
                [-26.2, 11.0, 1.08], [26.2, 11.0, 1.08], [-26.6, -11.0, 1.12], [26.6, -11.0, 1.12]
            ];
            layout.lanternPosts = [[-4.8, 22.0], [4.8, 22.0], [-4.8, -27.5], [4.8, -27.5]];
            layout.banners = [[-4.4, -28.2], [4.4, -28.2]];
            layout.steppingStones = [[0.0, 11.5], [-12.0, -9.5], [12.0, -9.5]];
            layout.targets = [
                { id: 'd14_op1', label: 'West Fog-Channel Switch Buoy', x: -18.5, y: 0.12, z: 0.5, completed: false, coopPlate: true },
                { id: 'd14_op2', label: 'East Fog-Channel Switch Buoy', x: 18.5, y: 0.12, z: 0.5, completed: false, coopPlate: true },
                { id: 'd14_op3', label: 'Coastal Lighthouse Rescue Beacon', x: 0.0, y: 0.12, z: -20.5, completed: false, isFinalSpire: true }
            ];
        } else {
            // Day 7 (v216 ~2x Expanded): Great Harbor Bridge & Sea Channel — preserves Sea Stack 0 at (-17.5, 6.0) & clear spawn camera LOS!
            layout.spawn = { x: 0, y: 0.12, z: 18.5 };
            layout.botSpawn = { x: -4.4, y: 0.12, z: 17.8 };
            layout.chapelPos = { x: 0, y: 0.5, z: -31.5 };
            layout.anchorPos = { x: 0, y: 0.2, z: 10.5 };
            layout.dockSupplyPos = { x: -7.2, y: 0.2, z: 14.5 };
            layout.spirePos = { x: 0, y: 0.6, z: -31.5 };
            layout.palmCoords = [
                [-18.0, 5.5, 1.08], [-16.5, 7.2, 0.94], [24.5, -6.5, 1.12],
                [26.2, -8.2, 0.96], [-23.0, -18.5, 1.06], [23.5, 13.0, 1.02]
            ];
            layout.lanternPosts = [[-4.8, 21.0], [4.8, 21.0], [-4.8, -28.0], [4.8, -28.0]];
            layout.banners = [[-4.2, -29.0], [4.2, -29.0]];
            layout.steppingStones = [[-5.5, 8.0], [6.0, 1.0], [-8.5, -10.0], [8.5, -14.5]];
            if (isCoop) {
                layout.targets = dayNum === 7
                    ? [
                        { id: 'op1', label: 'West Harbor Bridge Buoy', x: -18.5, y: 0.12, z: -4.0, completed: false, coopPlate: true },
                        { id: 'op2', label: 'East Harbor Bridge Buoy', x: 18.5, y: 0.12, z: -4.0, completed: false, coopPlate: true },
                        { id: 'op3', label: 'Lighthouse Channel Beacon', x: 0.0, y: 0.12, z: -23.0, completed: false, isFinalSpire: true }
                    ]
                    : [
                        { id: 'op1', label: 'West Channel Buoy', x: -18.5, y: 0.12, z: -4.0, completed: false, coopPlate: true },
                        { id: 'op2', label: 'East Channel Buoy', x: 18.5, y: 0.12, z: -4.0, completed: false, coopPlate: true },
                        { id: 'op3', label: 'Lighthouse Channel Dock', x: 0.0, y: 0.12, z: -23.0, completed: false, isFinalSpire: true }
                    ];
            } else if (objectiveType === 'calm_squall') {
                layout.targets = [
                    { id: 'c1', label: 'West Sea-Stack Post', x: -17.5, y: 0.12, z: 1.5, completed: false },
                    { id: 'c2', label: 'East Sandbar Islet', x: 17.5, y: 0.12, z: -6.5, completed: false },
                    { id: 'c3', label: 'Lighthouse Pier', x: 0.0, y: 0.12, z: -22.5, completed: false }
                ];
            } else {
                layout.targets = [
                    { id: 't1', label: 'South Channel Buoy', x: -12.2, y: 0.12, z: 5.5, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                    { id: 't2', label: 'West Sea-Stack Marker', x: -15.8, y: 0.12, z: -9.5, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                    { id: 't3', label: 'East Sandbar Buoy', x: 16.5, y: 0.12, z: -8.0, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                    { id: 't4', label: 'North Lighthouse Buoy', x: 0.0, y: 0.12, z: -22.5, completed: false, requiresCarry: objectiveType === 'repair_supplies' }
                ];
            }
        }
    } else if (region === 'mountain_ridge') {
        const variant = layout.dayVariant;
        layout.bounds = { minX: -26.0, maxX: 26.0, minZ: -32.0, maxZ: 24.0 };
        layout.islandRadius = 32.0;
        if (variant === 'foothill_quarry_switchbacks') {
            // Day 8 (v216 ~2x Expanded): Foothill Quarry Switchbacks — preserves (0, -7) open gorge & summit y=4.8!
            layout.spawn = { x: -2.5, y: 0.65, z: 18.0 };
            layout.botSpawn = { x: -5.5, y: 0.65, z: 18.0 };
            layout.chapelPos = { x: 0.0, y: 4.8, z: -26.8 };
            layout.anchorPos = { x: 6.5, y: 0.65, z: 16.8 };
            layout.dockSupplyPos = { x: -10.0, y: 0.65, z: 16.8 };
            layout.spirePos = { x: 0.0, y: 4.8, z: -26.8 };
            layout.palmCoords = [
                [-19.4, 20.2, 1.15], [18.2, 20.0, 1.12], [-21.6, 5.2, 1.14],
                [21.4, -0.5, 1.18], [-16.8, -24.5, 1.22], [16.8, -24.5, 1.2]
            ];
            layout.lanternPosts = [[-9.5, 18.2], [9.5, 18.2], [-18.5, 4.5], [18.5, -2.5], [-8.5, -20.5], [8.5, -20.5]];
            layout.banners = [[-6.8, -22.5], [6.8, -22.5]];
            layout.steppingStones = [[-13.5, 9.2], [-1.0, -0.8], [11.5, -12.0]];
            layout.targets = [
                { id: 'd8_t1', label: 'West Quarry Switchback Beacon', x: -15.5, y: 2.15, z: 2.5, completed: false, requiresCarry: false },
                { id: 'd8_t2', label: 'East Timber Quarry Shelf', x: 15.5, y: 2.65, z: -2.5, completed: false, requiresCarry: false },
                { id: 'd8_t3', label: 'High Quarry Summit Beacon', x: 0.0, y: 4.8, z: -21.5, completed: false, requiresCarry: false }
            ];
        } else if (variant === 'gale_force_ridge_bridge') {
            // Day 9 (v216 ~2x Expanded): Gale-Force Ridge Bridge — preserves (0, 4.5) open gorge!
            layout.spawn = { x: 0.0, y: 0.65, z: 17.5 };
            layout.botSpawn = { x: -3.2, y: 0.65, z: 17.5 };
            layout.chapelPos = { x: 0.0, y: 4.2, z: -26.8 };
            layout.anchorPos = { x: 6.8, y: 0.65, z: 16.5 };
            layout.dockSupplyPos = { x: -6.8, y: 0.65, z: 16.5 };
            layout.spirePos = { x: 0.0, y: 4.2, z: -26.8 };
            layout.palmCoords = [
                [-17.2, 20.0, 1.12], [17.2, 20.0, 1.14], [-21.0, 4.8, 1.16],
                [21.0, -1.2, 1.16], [-16.2, -25.0, 1.2], [16.2, -25.0, 1.2]
            ];
            layout.lanternPosts = [[-9.5, 18.0], [9.5, 18.0], [-12.5, 3.2], [12.5, 1.2], [-7.5, -20.5], [7.5, -20.5]];
            layout.banners = [[-6.5, -22.8], [6.5, -22.8]];
            layout.steppingStones = [[-13.5, 8.5], [0.0, 0.0], [4.0, -14.5]];
            layout.targets = [
                { id: 'd9_t1', label: 'West Gale-Shelter Ledge', x: -15.5, y: 2.35, z: 0.0, completed: false, requiresCarry: false },
                { id: 'd9_t2', label: 'East Suspension Anchor Beacon', x: 15.5, y: 2.35, z: -5.5, completed: false, requiresCarry: false },
                { id: 'd9_t3', label: 'High Ridge Bridge Overlook', x: 0.0, y: 4.2, z: -21.5, completed: false, requiresCarry: false }
            ];
        } else if (variant === 'alpine_waterfall_ravine') {
            // Day 10 (v216 ~2x Expanded): Alpine Waterfall Ravine — preserves (0, 4.5) open gorge!
            layout.spawn = { x: -2.5, y: 0.65, z: 18.0 };
            layout.botSpawn = { x: -5.5, y: 0.65, z: 18.0 };
            layout.chapelPos = { x: 0.0, y: 5.0, z: -26.8 };
            layout.anchorPos = { x: 6.5, y: 0.65, z: 16.8 };
            layout.dockSupplyPos = { x: 2.5, y: 0.65, z: 16.8 };
            layout.spirePos = { x: 0.0, y: 5.0, z: -26.8 };
            layout.palmCoords = [
                [-17.2, 20.0, 1.14], [17.2, 20.0, 1.16], [-21.5, 4.8, 1.18],
                [21.5, -0.8, 1.16], [-16.2, -25.2, 1.22], [16.2, -25.2, 1.2]
            ];
            layout.lanternPosts = [[-9.8, 18.2], [9.8, 18.2], [-18.5, 3.8], [18.5, -2.5], [-8.2, -21.2], [8.2, -21.2]];
            layout.banners = [[-6.8, -23.2], [6.8, -23.2]];
            layout.steppingStones = [[-11.2, 12.6], [0.2, -1.0], [12.8, -11.2]];
            layout.targets = [
                { id: 'd10_t1', label: 'West Geyser Bluff Beacon', x: -15.5, y: 2.65, z: 2.0, completed: false },
                { id: 'd10_t2', label: 'East Ravine Ledge Beacon', x: 15.5, y: 3.35, z: -4.0, completed: false },
                { id: 'd10_t3', label: 'Alpine Waterfall Summit Beacon', x: 0.0, y: 5.0, z: -21.5, completed: false }
            ];
        } else if (variant === 'misty_ruins_battlements') {
            // Day 15 (v216 ~2x Expanded): Misty Ruins & Windbreak Battlements — preserves (0, 5.2) open chasm!
            layout.spawn = { x: 0.0, y: 0.65, z: 18.0 };
            layout.botSpawn = { x: -3.2, y: 0.65, z: 17.8 };
            layout.chapelPos = { x: 0.0, y: 4.6, z: -26.8 };
            layout.anchorPos = { x: 7.5, y: 0.65, z: 16.8 };
            layout.dockSupplyPos = { x: -7.5, y: 0.65, z: 16.8 };
            layout.spirePos = { x: 0.0, y: 4.6, z: -26.8 };
            layout.palmCoords = [
                [-17.8, 20.0, 1.14], [17.8, 20.0, 1.16], [-21.6, 3.5, 1.18],
                [21.6, -3.5, 1.18], [-16.4, -25.4, 1.2], [16.4, -25.4, 1.18]
            ];
            layout.lanternPosts = [[-9.5, 18.2], [9.5, 18.2], [-17.5, 3.5], [17.5, -3.5], [-8.2, -20.5], [8.2, -20.5]];
            layout.banners = [[-6.8, -22.5], [6.8, -22.5]];
            layout.steppingStones = [[-11.2, 9.2], [0.0, -0.5], [11.2, -11.8]];
            layout.targets = [
                { id: 'd15_t1', label: 'West Battlement Windbreak', x: -15.5, y: 2.5, z: 1.5, completed: false },
                { id: 'd15_t2', label: 'East Ruin Watchtower', x: 15.5, y: 2.5, z: -2.5, completed: false },
                { id: 'd15_t3', label: 'Highland Ruins Parapet Beacon', x: 0.0, y: 4.6, z: -21.5, completed: false }
            ];
        } else if (variant === 'twin_bridge_chasm') {
            // Day 16 (v216 ~2x Expanded): Twin-Bridge Pine Chasm — preserves (0, 5.2) open chasm!
            layout.spawn = { x: 0.0, y: 0.65, z: 18.0 };
            layout.botSpawn = { x: -3.2, y: 0.65, z: 17.8 };
            layout.chapelPos = { x: 0.0, y: 4.4, z: -26.8 };
            layout.anchorPos = { x: 7.2, y: 0.65, z: 16.8 };
            layout.dockSupplyPos = { x: -7.2, y: 0.65, z: 16.8 };
            layout.spirePos = { x: 0.0, y: 4.4, z: -26.8 };
            layout.palmCoords = [
                [-17.5, 20.0, 1.14], [17.5, 20.0, 1.14], [-21.6, 4.2, 1.18],
                [21.6, -3.2, 1.18], [-16.2, -25.4, 1.2], [16.2, -25.4, 1.2]
            ];
            layout.lanternPosts = [[-9.8, 18.2], [9.8, 18.2], [-18.0, 3.2], [18.0, -3.2], [-8.0, -20.6], [8.0, -20.6]];
            layout.banners = [[-6.8, -22.6], [6.8, -22.6]];
            layout.steppingStones = [[-11.4, 12.2], [0.0, 0.2], [11.4, -10.5]];
            layout.targets = [
                { id: 'd16_t1', label: 'West Pine-Bridge Overlook', x: -15.5, y: 2.45, z: 1.5, completed: false },
                { id: 'd16_t2', label: 'East Chasm Lantern Post', x: 15.5, y: 2.45, z: -2.0, completed: false },
                { id: 'd16_t3', label: 'Twin-Bridge Summit Beacon', x: 0.0, y: 4.4, z: -21.5, completed: false }
            ];
        } else if (variant === 'cascading_gorge_sluice') {
            // Day 17 (v216 ~2x Expanded): Cascading Highland Gorge — preserves (2.5, 4.8) open gorge!
            layout.spawn = { x: -2.5, y: 0.65, z: 18.0 };
            layout.botSpawn = { x: -5.4, y: 0.65, z: 17.8 };
            layout.chapelPos = { x: 0.0, y: 4.9, z: -26.8 };
            layout.anchorPos = { x: 7.0, y: 0.65, z: 16.8 };
            layout.dockSupplyPos = { x: -10.5, y: 0.65, z: 16.8 };
            layout.spirePos = { x: 0.0, y: 4.9, z: -26.8 };
            layout.palmCoords = [
                [-18.0, 20.2, 1.15], [18.0, 20.2, 1.15], [-21.6, 4.6, 1.18],
                [21.6, -2.6, 1.18], [-16.4, -25.4, 1.22], [16.4, -25.4, 1.22]
            ];
            layout.lanternPosts = [[-9.5, 18.2], [9.5, 18.2], [-18.0, 3.8], [18.0, -3.8], [-8.2, -20.8], [8.2, -20.8]];
            layout.banners = [[-6.8, -22.8], [6.8, -22.8]];
            layout.steppingStones = [[-12.6, 9.4], [0.0, -1.0], [12.6, -12.2]];
            layout.targets = [
                { id: 'd17_t1', label: 'Lower Gorge Switchback Beacon', x: -15.5, y: 2.35, z: 2.0, completed: false, requiresCarry: false },
                { id: 'd17_t2', label: 'Gorge Gate Supply Terrace', x: 15.5, y: 3.05, z: -3.0, completed: false, requiresCarry: false },
                { id: 'd17_t3', label: 'Waterfall Crest Summit Beacon', x: 0.0, y: 4.9, z: -22.0, completed: false, requiresCarry: false }
            ];
        } else if (variant === 'coastal_bluff_tidal_atolls') {
            // Day 18 (v216 ~2x Expanded): Sunlit Coastal Bluff & Tidal Atolls — preserves (0, 5.2) open cove!
            layout.spawn = { x: 0.0, y: 0.65, z: 18.0 };
            layout.botSpawn = { x: -3.2, y: 0.65, z: 17.6 };
            layout.chapelPos = { x: 0.0, y: 3.4, z: -26.8 };
            layout.anchorPos = { x: 7.5, y: 0.65, z: 16.8 };
            layout.dockSupplyPos = { x: -7.5, y: 0.65, z: 16.8 };
            layout.spirePos = { x: 0.0, y: 3.4, z: -26.8 };
            layout.palmCoords = [
                [-17.2, 19.6, 1.12], [17.2, 19.6, 1.12], [-21.2, 3.4, 1.16],
                [21.2, -3.4, 1.16], [-16.0, -24.8, 1.18], [16.0, -24.8, 1.18]
            ];
            layout.lanternPosts = [[-9.4, 18.0], [9.4, 18.0], [-17.8, 2.8], [17.8, -3.2], [-8.0, -20.2], [8.0, -20.2]];
            layout.banners = [[-6.8, -22.2], [6.8, -22.2]];
            layout.steppingStones = [[-9.6, 8.8], [0.0, -0.5], [9.8, -11.2]];
            layout.targets = [
                { id: 'd18_t1', label: 'West Sunlit Atoll Lantern', x: -16.0, y: 1.45, z: 1.5, completed: false },
                { id: 'd18_t2', label: 'East Lagoon Bluff Lantern', x: 16.0, y: 1.85, z: -2.5, completed: false },
                { id: 'd18_t3', label: 'Coastal Ridge Horizon Beacon', x: 0.0, y: 3.4, z: -21.5, completed: false }
            ];
        } else if (variant === 'summit_bell_sanctuary_citadel') {
            // Day 21 (v216 ~2x Expanded Co-Op Op 3): Illuminated Bell-Sanctuary & Reef Citadel — preserves (0, 5.2) open chasm!
            layout.spawn = { x: 0.0, y: 0.65, z: 18.0 };
            layout.botSpawn = { x: -3.2, y: 0.65, z: 17.6 };
            layout.chapelPos = { x: 0.0, y: 4.6, z: -26.5 };
            layout.anchorPos = { x: 7.2, y: 0.65, z: 16.8 };
            layout.dockSupplyPos = { x: -7.2, y: 0.65, z: 16.8 };
            layout.spirePos = { x: 0.0, y: 4.6, z: -26.5 };
            layout.palmCoords = [
                [-17.8, 19.8, 1.14], [17.8, 19.8, 1.14], [-21.6, 3.2, 1.18],
                [21.6, 3.2, 1.18], [-16.8, -25.4, 1.2], [16.8, -25.4, 1.2]
            ];
            layout.lanternPosts = [[-9.5, 18.0], [9.5, 18.0], [-18.2, 1.8], [18.2, 1.8], [-8.6, -19.6], [8.6, -19.6]];
            layout.banners = [[-7.6, -21.5], [7.6, -21.5]];
            layout.steppingStones = [[-11.2, 9.2], [11.2, 9.2], [0.0, -11.2]];
            layout.targets = [
                { id: 'd21_op1', label: 'West Reef-Bridge Co-Op Switch', x: -15.5, y: 2.45, z: 0.0, completed: false, coopPlate: true },
                { id: 'd21_op2', label: 'East Reef-Bridge Co-Op Switch', x: 15.5, y: 2.45, z: 0.0, completed: false, coopPlate: true },
                { id: 'd21_op3', label: 'Bell-Sanctuary Citadel Beacon', x: 0.0, y: 4.6, z: -20.0, completed: false, isFinalSpire: true }
            ];
        } else {
            // Default Highland Ridge (Days 15, 16, 17, 18, 21)
            layout.spawn = { x: -4.0, y: 0.65, z: 11.5 };
            layout.botSpawn = { x: -6.2, y: 0.65, z: 10.8 };
            layout.chapelPos = { x: 0, y: 5.4, z: -18.2 };
            layout.anchorPos = { x: 2.5, y: 0.65, z: 8.5 };
            layout.dockSupplyPos = { x: -8.5, y: 0.65, z: 9.5 };
            layout.spirePos = { x: 0, y: 5.4, z: -18.2 };
            layout.palmCoords = [
                [-11.5, 11.0, 1.15], [11.5, 10.2, 1.1], [-12.0, -1.5, 1.2],
                [11.8, -2.2, 1.15], [-10.5, -14.5, 1.25], [10.8, -14.0, 1.2],
                [-6.8, -18.5, 1.1], [7.2, -18.2, 1.08]
            ];
            layout.lanternPosts = [[-5.0, 8.0], [5.5, 8.0], [-6.5, -2.5], [6.5, -2.5], [-4.5, -13.5], [4.5, -13.5]];
            layout.banners = [[-3.5, -14.8], [3.5, -14.8]];
            layout.steppingStones = [[3.0, 5.0], [4.5, 2.0], [0.0, -2.5], [-4.5, -8.0], [-2.0, -11.5]];
            if (isCoop) {
                layout.targets = [
                    { id: 'op1', label: 'West Ridge Pad', x: -6.5, z: -3.0, completed: false, coopPlate: true },
                    { id: 'op2', label: 'East Bridge Pad', x: 6.5, z: -3.0, completed: false, coopPlate: true },
                    { id: 'op3', label: 'Summit Lookout Beacon', x: 0.0, z: -14.2, completed: false, isFinalSpire: true }
                ];
            } else if (objectiveType === 'calm_squall') {
                layout.targets = [
                    { id: 'c1', label: 'Lower Trail Camp', x: 7.0, z: 8.0, completed: false },
                    { id: 'c2', label: 'Suspension Bridge Overlook', x: -5.5, z: -3.0, completed: false },
                    { id: 'c3', label: 'Highland Summit Lookout', x: 0.0, z: -14.2, completed: false }
                ];
            } else {
                layout.targets = [
                    { id: 't1', label: 'First Switchback Turn', x: 7.5, z: 7.5, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                    { id: 't2', label: 'Waterfall Canyon Bridge', x: -6.5, z: -2.8, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                    { id: 't3', label: 'Mid-Ridge Pine Post', x: 6.5, z: -4.2, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                    { id: 't4', label: 'Summit Flag Lookout', x: 0.0, z: -14.2, completed: false, requiresCarry: objectiveType === 'repair_supplies' }
                ];
            }
        }
    } else if (region === 'coral_lagoon') {
        const variant = layout.dayVariant;
        if (variant === 'crystal_lagoon_ferry_rafts') {
            // Day 19 (v216 ~2x Expanded): Crystal Coral Lagoon Causeways — preserves (0, 4.5) open lagoon!
            layout.bounds = { minX: -26.0, maxX: 26.0, minZ: -32.0, maxZ: 24.0 };
            layout.islandRadius = 32.0;
            layout.spawn = { x: 0.0, y: 0.45, z: 18.0 };
            layout.botSpawn = { x: -3.0, y: 0.45, z: 17.6 };
            layout.chapelPos = { x: 0.0, y: 0.45, z: -26.2 };
            layout.anchorPos = { x: 6.5, y: 0.45, z: 16.8 };
            layout.dockSupplyPos = { x: -6.5, y: 0.45, z: 16.8 };
            layout.spirePos = { x: 0.0, y: 0.45, z: -26.2 };
            layout.palmCoords = [
                [-17.8, 17.2, 1.1], [17.8, 17.2, 1.1], [-21.2, 1.2, 1.16],
                [21.2, -2.8, 1.16], [-15.8, -24.0, 1.14], [15.8, -24.0, 1.14]
            ];
            layout.lanternPosts = [[-7.6, 17.2], [7.6, 17.2], [-17.2, 3.2], [17.2, -3.8], [-7.2, -20.6], [7.2, -20.6]];
            layout.banners = [[-6.4, -20.2], [6.4, -20.2]];
            layout.steppingStones = [[-8.2, 9.2], [0.0, -0.5], [8.2, -11.5]];
            layout.targets = [
                { id: 'd19_t1', label: 'West Turquoise Reef Islet', x: -16.0, y: 0.45, z: 1.5, completed: false },
                { id: 'd19_t2', label: 'East Pearl-Buoy Atoll', x: 16.0, y: 0.45, z: -2.5, completed: false },
                { id: 'd19_t3', label: 'Crystal Lagoon Sanctuary Islet', x: 0.0, y: 0.45, z: -21.0, completed: false }
            ];
        } else if (variant === 'sunken_reef_sanctuary_arches') {
            // Day 20 (v216 ~2x Expanded): Sunken Reef Sanctuary & Tidepool Arches — preserves (0, 5.2) open tidepool!
            layout.bounds = { minX: -26.0, maxX: 26.0, minZ: -32.0, maxZ: 24.0 };
            layout.islandRadius = 32.0;
            layout.spawn = { x: 0.0, y: 0.45, z: 18.0 };
            layout.botSpawn = { x: -3.0, y: 0.45, z: 17.6 };
            layout.chapelPos = { x: 0.0, y: 2.65, z: -26.2 };
            layout.anchorPos = { x: 6.8, y: 0.45, z: 16.8 };
            layout.dockSupplyPos = { x: -6.8, y: 0.45, z: 16.8 };
            layout.spirePos = { x: 0.0, y: 2.65, z: -26.2 };
            layout.palmCoords = [
                [-17.6, 17.5, 1.1], [17.6, 17.5, 1.1], [-21.0, 1.0, 1.16],
                [21.0, -3.0, 1.16], [-15.5, -24.2, 1.14], [15.5, -24.2, 1.14]
            ];
            layout.lanternPosts = [[-7.8, 17.4], [7.8, 17.4], [-17.0, 3.0], [17.0, -3.4], [-7.2, -20.8], [7.2, -20.8]];
            layout.banners = [[-6.5, -21.2], [6.5, -21.2]];
            layout.steppingStones = [[-9.8, 12.2], [0.0, -0.6], [10.2, -10.8]];
            layout.targets = [
                { id: 'd20_t1', label: 'West Tidepool Arch Beacon', x: -15.5, y: 1.75, z: 1.5, completed: false, requiresCarry: false },
                { id: 'd20_t2', label: 'East Coral Terrace Beacon', x: 15.5, y: 2.05, z: -2.5, completed: false, requiresCarry: false },
                { id: 'd20_t3', label: 'Sunken Reef Heart Sanctuary', x: 0.0, y: 2.65, z: -21.0, completed: false, requiresCarry: false }
            ];
        } else if (variant === 'coral_sandbar_causeway') {
            // Day 22 (Week 4 ~2x Expanded): Coral Sandbar Causeway (Bamboo Nipa Huts & Tidal Stepping Bridges)
            layout.bounds = { minX: -28.0, maxX: 28.0, minZ: -32.0, maxZ: 26.0 };
            layout.islandRadius = 32.0;
            layout.spawn = { x: 0.0, y: 0.45, z: 20.5 };
            layout.botSpawn = { x: -3.0, y: 0.45, z: 20.0 };
            layout.chapelPos = { x: 0.0, y: 0.45, z: -26.8 };
            layout.anchorPos = { x: 6.2, y: 0.45, z: 19.2 };
            layout.dockSupplyPos = { x: -6.2, y: 0.45, z: 19.2 };
            layout.spirePos = { x: 0.0, y: 0.45, z: -26.8 };
            layout.palmCoords = [
                [-14.2, 21.5, 1.12], [14.2, 21.5, 1.12], [-22.5, 8.2, 1.16],
                [22.5, -1.2, 1.16], [-12.5, -24.5, 1.18], [12.5, -24.5, 1.18]
            ];
            layout.lanternPosts = [[-7.2, 18.8], [7.2, 18.8], [-15.2, 8.8], [15.2, -0.5], [-6.8, -20.2], [6.8, -20.2]];
            layout.banners = [[-5.6, -21.5], [5.6, -21.5]];
            layout.steppingStones = [[-8.5, 12.2], [0.0, 1.2], [8.5, -12.2]];
            layout.targets = [
                { id: 'd22_t1', label: 'West Nipa Resting Hut Sandbar', x: -16.5, y: 0.45, z: 5.5, completed: false },
                { id: 'd22_t2', label: 'East Coral-Sandbar Hut', x: 16.5, y: 0.45, z: -3.5, completed: false },
                { id: 'd22_t3', label: 'North Lagoon Peace Causeway', x: 0.0, y: 0.45, z: -21.5, completed: false }
            ];
        } else if (variant === 'star_lantern_outrigger_cove') {
            // Day 23 (Week 4 ~2x Expanded): Star-Lantern Pier & Outrigger Cove (Moving Bamboo Ferry Rafts & Fiesta Arches)
            layout.bounds = { minX: -28.0, maxX: 28.0, minZ: -32.0, maxZ: 26.0 };
            layout.islandRadius = 32.0;
            layout.spawn = { x: 0.0, y: 0.45, z: 21.0 };
            layout.botSpawn = { x: -3.0, y: 0.45, z: 20.5 };
            layout.chapelPos = { x: 0.0, y: 0.45, z: -27.2 };
            layout.anchorPos = { x: 6.4, y: 0.45, z: 19.6 };
            layout.dockSupplyPos = { x: -6.4, y: 0.45, z: 19.6 };
            layout.spirePos = { x: 0.0, y: 0.45, z: -27.2 };
            layout.palmCoords = [
                [-14.5, 22.0, 1.12], [14.5, 22.0, 1.12], [-22.8, 5.5, 1.18],
                [22.8, -2.5, 1.18], [-12.2, -25.2, 1.16], [12.2, -25.2, 1.16]
            ];
            layout.lanternPosts = [[-7.4, 19.2], [7.4, 19.2], [-15.8, 6.4], [15.8, -1.0], [-6.8, -20.8], [6.8, -20.8]];
            layout.banners = [[-5.8, -22.2], [5.8, -22.2]];
            layout.steppingStones = [[-8.5, 11.8], [0.0, -0.5], [8.5, -13.0]];
            layout.targets = [
                { id: 'd23_t1', label: 'West Outrigger Cove Headland', x: -17.0, y: 0.45, z: 3.0, completed: false },
                { id: 'd23_t2', label: 'East Star-Lantern Reef Pier', x: 17.0, y: 0.45, z: -4.0, completed: false },
                { id: 'd23_t3', label: 'North Lantern Cove Sanctuary', x: 0.0, y: 0.45, z: -22.0, completed: false }
            ];
        } else if (variant === 'tidepool_stone_terraces') {
            // Day 24 (Week 4 ~2x Expanded): Tidepool Stone Terraces (Coral-Stone Archways, Bamboo Catwalks & Bounce Pads)
            layout.bounds = { minX: -28.0, maxX: 28.0, minZ: -32.0, maxZ: 26.0 };
            layout.islandRadius = 32.0;
            layout.spawn = { x: 0.0, y: 0.45, z: 21.0 };
            layout.botSpawn = { x: -3.0, y: 0.45, z: 20.5 };
            layout.chapelPos = { x: 0.0, y: 3.15, z: -27.4 };
            layout.anchorPos = { x: 6.4, y: 0.45, z: 19.8 };
            layout.dockSupplyPos = { x: -6.4, y: 0.45, z: 19.8 };
            layout.spirePos = { x: 0.0, y: 3.15, z: -27.4 };
            layout.palmCoords = [
                [-14.8, 22.0, 1.12], [14.8, 22.0, 1.12], [-22.4, 6.2, 1.16],
                [22.4, -2.5, 1.16], [-12.2, -25.4, 1.18], [12.2, -25.4, 1.18]
            ];
            layout.lanternPosts = [[-7.2, 19.4], [7.2, 19.4], [-15.2, 7.2], [15.2, -1.2], [-6.8, -21.0], [6.8, -21.0]];
            layout.banners = [[-5.8, -22.5], [5.8, -22.5]];
            layout.steppingStones = [[-10.2, 13.8], [0.0, -0.5], [10.2, -13.2]];
            layout.targets = [
                { id: 'd24_t1', label: 'West Coral Arch Terrace', x: -16.0, y: 1.85, z: 4.0, completed: false, requiresCarry: false },
                { id: 'd24_t2', label: 'East Reef Bounce Overlook', x: 16.0, y: 2.25, z: -4.5, completed: false, requiresCarry: false },
                { id: 'd24_t3', label: 'North Tidepool Sanctuary Terrace', x: 0.0, y: 3.15, z: -22.5, completed: false, requiresCarry: false }
            ];
        } else if (variant === 'lower_heritage_steps') {
            // Day 25 (Week 4 ~2x Expanded): Lower Heritage Stone Steps (Wide Coral-Stone Switchbacks & Twin Quarry Lifts)
            layout.bounds = { minX: -28.0, maxX: 28.0, minZ: -32.0, maxZ: 26.0 };
            layout.islandRadius = 32.0;
            layout.spawn = { x: 0.0, y: 0.45, z: 21.5 };
            layout.botSpawn = { x: -3.2, y: 0.45, z: 21.0 };
            layout.chapelPos = { x: 0.0, y: 4.85, z: -27.6 };
            layout.anchorPos = { x: 6.4, y: 0.45, z: 20.0 };
            layout.dockSupplyPos = { x: -6.4, y: 0.45, z: 20.0 };
            layout.spirePos = { x: 0.0, y: 4.85, z: -27.6 };
            layout.palmCoords = [
                [-14.8, 22.4, 1.14], [14.8, 22.4, 1.14], [-22.6, 6.8, 1.18],
                [22.6, -2.5, 1.18], [-12.5, -25.6, 1.2], [12.5, -25.6, 1.2]
            ];
            layout.lanternPosts = [[-7.6, 19.8], [7.6, 19.8], [-15.5, 7.6], [15.5, -1.5], [-7.0, -21.2], [7.0, -21.2]];
            layout.banners = [[-6.0, -22.8], [6.0, -22.8]];
            layout.steppingStones = [[-10.8, 12.8], [0.0, 0.0], [10.8, -13.5]];
            layout.targets = [
                { id: 'd25_t1', label: 'West Coral-Stone Switchback', x: -16.5, y: 2.25, z: 4.5, completed: false },
                { id: 'd25_t2', label: 'East Heritage Quarry Terrace', x: 16.5, y: 2.75, z: -4.5, completed: false },
                { id: 'd25_t3', label: 'Upper Heritage Overlook', x: 0.0, y: 4.85, z: -22.5, completed: false }
            ];
        } else {
            layout.spawn = { x: 0, y: 0.45, z: 11.0 };
            layout.botSpawn = { x: -2.2, y: 0.45, z: 10.6 };
            layout.chapelPos = { x: 0, y: 0.45, z: -15.2 };
            layout.anchorPos = { x: 0, y: 0.45, z: 5.2 };
            layout.dockSupplyPos = { x: -2.5, y: 0.45, z: 9.2 };
            layout.spirePos = { x: 0, y: 0.45, z: -15.2 };
            layout.palmCoords = [
                [-12.5, 7.5, 1.05], [12.5, 7.2, 1.0], [-13.5, -3.5, 1.15],
                [13.2, -3.8, 1.1], [-10.0, -12.5, 1.08], [10.2, -12.2, 1.12]
            ];
            layout.lanternPosts = [[-5.0, 6.5], [5.0, 6.5], [-7.5, -2.5], [7.5, -2.5], [-4.5, -11.0], [4.5, -11.0]];
            layout.banners = [[-4.0, -9.5], [4.0, -9.5]];
            layout.steppingStones = [[-5.5, -2.0], [-8.5, -2.0], [5.5, -2.0], [8.5, -2.0], [0.0, -8.5]];
            layout.targets = objectiveType === 'calm_squall'
                ? [
                    { id: 'c1', label: 'West Coral Arch', x: -9.5, z: -2.0, completed: false },
                    { id: 'c2', label: 'East Kelp Garden', x: 9.5, z: -2.0, completed: false },
                    { id: 'c3', label: 'Crystal Reef Heart', x: 0.0, z: -11.2, completed: false }
                ]
                : [
                    { id: 't1', label: 'West Anemone Step', x: -6.0, z: -2.0, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                    { id: 't2', label: 'Far West Coral Arch', x: -10.5, z: -2.0, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                    { id: 't3', label: 'East Kelp Causeway', x: 9.2, z: -2.0, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                    { id: 't4', label: 'Lagoon Sanctuary Arch', x: 0.0, z: -11.2, completed: false, requiresCarry: objectiveType === 'repair_supplies' }
                ];
        }
    } else {
        // spire_terraces (Week 4 Days 26–30 ~2x Expanded Filipino Coastal Heritage Terraces & Sunspire Grand Finale)
        const variant = layout.dayVariant;
        if (variant === 'windward_belfry_ramparts') {
            layout.bounds = { minX: -28.0, maxX: 28.0, minZ: -32.0, maxZ: 26.0 };
            layout.islandRadius = 32.0;
            layout.spawn = { x: 0.0, y: 0.65, z: 21.5 };
            layout.botSpawn = { x: -3.0, y: 0.65, z: 21.0 };
            layout.chapelPos = { x: 0.0, y: 4.65, z: -27.5 };
            layout.anchorPos = { x: 6.4, y: 0.65, z: 20.0 };
            layout.dockSupplyPos = { x: -6.4, y: 0.65, z: 20.0 };
            layout.spirePos = { x: 0.0, y: 4.65, z: -27.5 };
            layout.palmCoords = [
                [-14.8, 22.5, 1.14], [14.8, 22.5, 1.14], [-22.5, 7.0, 1.18],
                [22.5, -2.0, 1.18], [-12.5, -25.8, 1.2], [12.5, -25.8, 1.2]
            ];
            layout.lanternPosts = [[-7.2, 19.6], [7.2, 19.6], [-15.4, 7.6], [15.4, -1.8], [-6.8, -21.0], [6.8, -21.0]];
            layout.banners = [[-6.0, -22.5], [6.0, -22.5]];
            layout.steppingStones = [[-10.0, 13.0], [0.0, 0.2], [10.0, -13.0]];
            layout.targets = [
                { id: 'd26_t1', label: 'West Windbreak Shelter Bastion', x: -16.5, y: 2.45, z: 5.0, completed: false, requiresCarry: false },
                { id: 'd26_t2', label: 'East Belfry Rampart Watch', x: 16.5, y: 2.85, z: -4.5, completed: false, requiresCarry: false },
                { id: 'd26_t3', label: 'North Windward Belfry Plaza', x: 0.0, y: 4.65, z: -22.5, completed: false, requiresCarry: false }
            ];
        } else if (variant === 'twin_waterfall_terraces') {
            layout.bounds = { minX: -28.0, maxX: 28.0, minZ: -32.0, maxZ: 26.0 };
            layout.islandRadius = 32.0;
            layout.spawn = { x: -2.5, y: 0.65, z: 21.5 };
            layout.botSpawn = { x: -5.4, y: 0.65, z: 21.0 };
            layout.chapelPos = { x: 0.0, y: 4.85, z: -27.8 };
            layout.anchorPos = { x: 6.2, y: 0.65, z: 20.2 };
            layout.dockSupplyPos = { x: -8.5, y: 0.65, z: 20.2 };
            layout.spirePos = { x: 0.0, y: 4.85, z: -27.8 };
            layout.palmCoords = [
                [-14.8, 22.4, 1.14], [14.8, 22.4, 1.14], [-22.6, 6.8, 1.18],
                [22.6, -2.0, 1.18], [-12.6, -25.8, 1.2], [12.6, -25.8, 1.2]
            ];
            layout.lanternPosts = [[-7.4, 19.8], [7.4, 19.8], [-15.2, 7.2], [15.2, -1.8], [-6.8, -21.2], [6.8, -21.2]];
            layout.banners = [[-6.0, -22.8], [6.0, -22.8]];
            layout.steppingStones = [[-10.2, 13.0], [0.0, 0.0], [10.2, -13.2]];
            layout.targets = [
                { id: 'd27_t1', label: 'West Aqueduct Spillway', x: -16.5, y: 2.45, z: 4.5, completed: false },
                { id: 'd27_t2', label: 'East Floodgate Terrace', x: 16.5, y: 3.05, z: -4.5, completed: false },
                { id: 'd27_t3', label: 'Twin Falls Summit Chimes', x: 0.0, y: 4.85, z: -22.5, completed: false }
            ];
        } else if (variant === 'fiesta_courtyard_promenade') {
            layout.bounds = { minX: -28.0, maxX: 28.0, minZ: -32.0, maxZ: 26.0 };
            layout.islandRadius = 32.0;
            layout.spawn = { x: 0.0, y: 0.65, z: 21.5 };
            layout.botSpawn = { x: -3.2, y: 0.65, z: 21.0 };
            layout.chapelPos = { x: 0.0, y: 4.65, z: -27.6 };
            layout.anchorPos = { x: 6.4, y: 0.65, z: 20.0 };
            layout.dockSupplyPos = { x: -6.4, y: 0.65, z: 20.0 };
            layout.spirePos = { x: 0.0, y: 4.65, z: -27.6 };
            layout.palmCoords = [
                [-14.6, 22.4, 1.14], [14.6, 22.4, 1.14], [-22.6, 6.8, 1.18],
                [22.6, -2.0, 1.18], [-12.4, -25.6, 1.2], [12.4, -25.6, 1.2]
            ];
            layout.lanternPosts = [[-7.4, 19.6], [7.4, 19.6], [-15.2, 7.2], [15.2, -1.8], [-6.8, -21.0], [6.8, -21.0]];
            layout.banners = [[-6.2, -22.5], [6.2, -22.5]];
            layout.steppingStones = [[-10.4, 13.0], [0.0, 0.0], [10.4, -13.2]];
            layout.targets = [
                { id: 'd28_t1', label: 'West Nipa Market Pavilion', x: -16.5, y: 2.45, z: 4.5, completed: false },
                { id: 'd28_t2', label: 'East Fiesta Watch-Deck', x: 16.5, y: 2.95, z: -4.5, completed: false },
                { id: 'd28_t3', label: 'Upper Promenade Bell-Post', x: 0.0, y: 4.65, z: -22.5, completed: false }
            ];
        } else if (variant === 'high_spire_ascent_gauntlet') {
            layout.bounds = { minX: -28.0, maxX: 28.0, minZ: -32.0, maxZ: 26.0 };
            layout.islandRadius = 32.0;
            layout.spawn = { x: 0.0, y: 0.65, z: 21.5 };
            layout.botSpawn = { x: -3.2, y: 0.65, z: 21.0 };
            layout.chapelPos = { x: 0.0, y: 5.25, z: -27.8 };
            layout.anchorPos = { x: 6.4, y: 0.65, z: 20.0 };
            layout.dockSupplyPos = { x: -6.4, y: 0.65, z: 20.0 };
            layout.spirePos = { x: 0.0, y: 5.25, z: -27.8 };
            layout.palmCoords = [
                [-15.0, 22.5, 1.15], [15.0, 22.5, 1.15], [-22.8, 7.2, 1.2],
                [22.8, -2.0, 1.2], [-12.6, -26.0, 1.22], [12.6, -26.0, 1.22]
            ];
            layout.lanternPosts = [[-7.6, 19.6], [7.6, 19.6], [-15.4, 7.6], [15.4, -1.8], [-6.8, -21.2], [6.8, -21.2]];
            layout.banners = [[-6.2, -22.8], [6.2, -22.8]];
            layout.steppingStones = [[-10.6, 13.0], [0.0, 0.0], [10.6, -13.2]];
            layout.targets = [
                { id: 'd29_t1', label: 'West Panoramic Coconut Ridge', x: -16.5, y: 2.65, z: 4.5, completed: false },
                { id: 'd29_t2', label: 'East Cliff-Bridge Terrace', x: 16.5, y: 3.35, z: -4.5, completed: false },
                { id: 'd29_t3', label: 'Sunspire Amphitheater Crest', x: 0.0, y: 5.25, z: -22.5, completed: false }
            ];
        } else if (variant === 'dawnbreak_sunspire_citadel') {
            // Day 30 (Co-Op Op 4 Grand Finale): Sunspire Grand Sanctuary & Fiesta Citadel
            layout.bounds = { minX: -28.0, maxX: 28.0, minZ: -33.0, maxZ: 26.0 };
            layout.islandRadius = 33.0;
            layout.spawn = { x: 0.0, y: 0.65, z: 22.0 };
            layout.botSpawn = { x: -3.2, y: 0.65, z: 21.4 };
            layout.chapelPos = { x: 0.0, y: 4.85, z: -26.5 };
            layout.anchorPos = { x: 6.4, y: 0.65, z: 20.2 };
            layout.dockSupplyPos = { x: -6.4, y: 0.65, z: 20.2 };
            layout.spirePos = { x: 0.0, y: 4.85, z: -26.5 };
            layout.palmCoords = [
                [-15.2, 22.8, 1.15], [15.2, 22.8, 1.15], [-22.8, 4.5, 1.2],
                [22.8, 4.5, 1.2], [-14.2, -24.5, 1.22], [14.2, -24.5, 1.22]
            ];
            layout.lanternPosts = [[-7.6, 19.6], [7.6, 19.6], [-15.0, 5.2], [15.0, 5.2], [-8.0, -18.5], [8.0, -18.5]];
            layout.banners = [[-7.0, -19.8], [7.0, -19.8]];
            layout.steppingStones = [[-10.2, 11.8], [10.2, 11.8], [0.0, -8.5]];
            layout.targets = [
                { id: 'd30_op1', label: 'West Star-Lantern Co-Op Switch', x: -16.0, y: 2.65, z: 2.0, completed: false, coopPlate: true },
                { id: 'd30_op2', label: 'East Star-Lantern Co-Op Switch', x: 16.0, y: 2.65, z: 2.0, completed: false, coopPlate: true },
                { id: 'd30_op3', label: 'Sunspire Grand Sanctuary Beacon', x: 0.0, y: 4.85, z: -18.5, completed: false, isFinalSpire: true }
            ];
        } else {
            layout.spawn = { x: 0, y: 0.65, z: 11.6 };
        layout.botSpawn = { x: -2.8, y: 0.65, z: 11.0 };
        layout.chapelPos = { x: 0, y: 4.2, z: -16.6 };
        layout.anchorPos = { x: 0, y: 0.65, z: 6.2 };
        layout.dockSupplyPos = { x: -5.2, y: 0.65, z: 10.6 };
        layout.spirePos = { x: 0, y: 4.2, z: -16.6 };
        layout.palmCoords = [
            [-12.5, 9.0, 1.0], [12.5, 9.0, 1.0], [-12.0, -2.0, 1.08],
            [12.0, -2.0, 1.08], [-10.5, -13.0, 1.12], [10.5, -13.0, 1.12]
        ];
        layout.lanternPosts = [[-5.5, 8.5], [5.5, 8.5], [-7.5, -2.0], [7.5, -2.0], [-5.0, -12.5], [5.0, -12.5]];
        layout.banners = [[-6.2, 4.5], [6.2, 4.5], [-5.2, -9.5], [5.2, -9.5]];
        layout.steppingStones = [[-3.5, 2.5], [3.5, 2.5], [0.0, -2.0], [0.0, -8.0]];
        if (isCoop) {
            layout.targets = [
                { id: 'op1', label: 'West Market Terrace Pad', x: -5.5, z: -2.5, completed: false, coopPlate: true },
                { id: 'op2', label: 'East Amphitheater Pad', x: 5.5, z: -2.5, completed: false, coopPlate: true },
                { id: 'op3', label: 'Grand Sunspire Beacon', x: 0.0, z: -12.4, completed: false, isFinalSpire: true }
            ];
        } else if (objectiveType === 'calm_squall') {
            layout.targets = [
                { id: 'c1', label: 'Lower Market Bell', x: -5.5, z: 7.6, completed: false },
                { id: 'c2', label: 'Amphitheater Bell', x: 5.5, z: -2.5, completed: false },
                { id: 'c3', label: 'Sunspire Summit Bell', x: 0.0, z: -12.4, completed: false }
            ];
        } else {
            layout.targets = [
                { id: 't1', label: 'West Awning Stall', x: -5.5, z: 7.6, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't2', label: 'East Plaza Terrace', x: 5.5, z: -2.2, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't3', label: 'Amphitheater Steps', x: -5.5, z: -2.2, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't4', label: 'Sunspire Plaza Crest', x: 0.0, z: -12.4, completed: false, requiresCarry: objectiveType === 'repair_supplies' }
            ];
        }
        }
    }

    // Stamp ground Y onto targets & anchor (preserving explicit multi-tier Y on Week 1 elevated zones)
    if (!Number.isFinite(Number(layout.anchorPos.y))) {
        layout.anchorPos.y = sampleBiomeGroundY(region, layout.anchorPos.x, layout.anchorPos.z);
    }
    if (!Number.isFinite(Number(layout.dockSupplyPos.y))) {
        layout.dockSupplyPos.y = sampleBiomeGroundY(region, layout.dockSupplyPos.x, layout.dockSupplyPos.z);
    }
    for (let i = 0; i < layout.targets.length; i += 1) {
        if (!Number.isFinite(Number(layout.targets[i].y))) {
            layout.targets[i].y = sampleBiomeGroundY(region, layout.targets[i].x, layout.targets[i].z);
        }
    }

    return layout;
}

export class DawnbreakMissionEngine {
    constructor(opts = {}) {
        this.THREE = opts.THREE || DEFAULT_THREE;
        this.dayDef = opts.dayDef || {
            day: 1,
            title: 'First Shift at the Quay',
            week: 1,
            act: 'Good Start, Good Crew',
            region: 'harbor_port',
            characterTrait: 'Friendship',
            mode: 'solo',
            activeRole: 'navigator',
            scriptureRef: 'Proverbs 27:17',
            scriptureLine: 'As iron sharpens iron, so one friend sharpens another.',
            anchorPrayers: Array.from(DEFAULT_PEACE_PROMPTS),
            objectiveType: 'mist_trails',
            objectiveLabel: 'Explore the L-shaped harbor docks and check all 4 mooring markers.',
            environmentMood: 'stormy_indigo',
            reflectionLine: 'Great teams start with showing up warmly and taking the first step together.',
            hangoutPrompt: 'What makes someone a great friend or teammate to start a new project with?'
        };
        this.unlockedRoles = Array.isArray(opts.unlockedRoles) && opts.unlockedRoles.length > 0
            ? opts.unlockedRoles.slice()
            : ['navigator'];
        this.activeRole = this.unlockedRoles.includes(this.dayDef.activeRole)
            ? this.dayDef.activeRole
            : this.unlockedRoles[0];
        this.graphicsMode = String(opts.graphicsMode || 'standard');
        this.avatarConfig = opts.avatarConfig || opts.avatar || null;
        this.displayName = String(opts.displayName || 'Friend').slice(0, 24);
        this.onComplete = typeof opts.onComplete === 'function' ? opts.onComplete : null;
        this.onClose = typeof opts.onClose === 'function' ? opts.onClose : null;

        this.palette = resolveMoodPalette(this.dayDef.environmentMood);
        this.layout = buildDawnbreakMissionLayout(this.dayDef);
        this.region = this.layout.region;
        this.dayVariant = this.layout.dayVariant;
        this.mechanicKey = this.layout.mechanicKey;
        this.isBoatMode = Boolean(this.layout.isBoatMode);

        // Runtime state
        this.disposed = false;
        this.running = false;
        this.rafId = null;
        this.elapsedSec = 0;
        this.startedAtMs = Date.now();
        this.resolveLevel = 100;
        this.anchorPrayerUsed = false;
        this.prayerRippleTimer = 0;
        this.selectedPrayerText = '';
        this.carryingSupply = false;
        this.completed = false;
        this.submitting = false;

        // Player & Pip the Bot kinematics
        this.playerPos = { x: this.layout.spawn.x, y: this.layout.spawn.y, z: this.layout.spawn.z };
        this.playerVelX = 0;
        this.playerVelY = 0;
        this.playerVelZ = 0;
        this.playerHeading = Math.PI;
        this.respawnPos = { x: this.layout.spawn.x, y: this.layout.spawn.y, z: this.layout.spawn.z };
        this.lastSafePos = { x: this.layout.spawn.x, y: this.layout.spawn.y, z: this.layout.spawn.z };
        this.fallsCount = 0;
        this.hasMovedSinceStart = false;
        this.pausedByPrompt = false;
        this.pendingCompleteAfterPrompt = false;
        this.privateStepNotes = [];
        this._activeStepPrompt = null;
        this._promptedTargetIds = new Set();
        this._respawnPadMesh = null;
        this.waterLevel = this.region === 'coral_lagoon' ? -0.35 : -0.25;
        this.splashTimer = 0;
        this.splashToastText = '';
        this.splashToastTimer = 0;
        this.dashTimer = 0;
        this.dashCooldown = 0;
        this.dashDirX = 0;
        this.dashDirZ = 1;
        this.windBoostTimer = 0;
        this.sluiceActivated = false;
        this.botPos = { x: this.layout.botSpawn.x, y: this.layout.botSpawn.y, z: this.layout.botSpawn.z };
        this.input = { moveX: 0, moveZ: 0, jump: false, action: false };
        this.zoomScale = 1.0;

        // Solid obstacle AABB colliders, walkable surface zones & Week 1 dynamic obstacles
        this.solidColliders = [];
        this.walkableZones = [];
        this.dynamicPlatforms = [];
        this.windGustZones = [];
        this.bouncePads = [];
        this.windBoostRings = [];
        this.sluiceGateSwitch = null;

        // v211–v225 Procedural PBR, Storybook 3D Coastal Polish, Citadel, Lighthouse, Bell-Sanctuary, Sunspire & 30 Interactive Build Projects handles
        this.pbrTextureSet = null;
        this.storybookMaps = null;
        this.storybookPolishHandle = null;
        this.citadelLightingHandle = null;
        this.citadelSkylineGroup = null;
        this.torchClusterHandle = null;
        this.waterfallSetPiece = null;
        this.lighthouseHandle = null;
        this.bellSanctuaryHandle = null;
        this.sunspireSanctuaryHandle = null;
        this.soaringBirdsHandle = null;
        this.capizLanternHandles = [];
        this.islandDogsHandle = null;
        this.buildProjectDef = this.layout.buildProject || null;
        this.buildProjectHandle = null;
        this.buildProjectPos = null;
        this.buildSitePos = null;
        this.buildShowcase = {
            active: false,
            stage: 0,
            elapsed: 0,
            duration: 2.4,
            targetPos: { x: 0, y: 1.8, z: 0 },
            startCamPos: { x: 0, y: 10, z: 14 },
            startAzimuth: 0.45,
            isFinalStage: false,
            awaitingFinish: false,
            keepExploring: false
        };
        this._showcaseLookScratch = { x: 0, y: 0, z: 0 };
        this.pulseAnswers = [];
        this.dayPulsePoints = 0;
        this._activePulsePickedLabel = '';
        this._liveLoopActive = false;
        this.materialPickups = [];
        this.carriedMaterialMesh = null;
        this.hasCarriedMaterial = false;
        this.crewTogether = Boolean(this.layout.isCoop);
        this.palmBranchesMesh = null;
        this.palmUpperCrownsMesh = null;
        this.palmCoconutsMesh = null;
        this.palmRootGrassMesh = null;
        this._surfaceScratch = { onGround: false, groundY: 0.65, platform: null };

        // Active Crew Role ability state & Mini-Map state
        this.roleAbilityActive = null;
        this.roleAbilityTimer = 0;
        this.roleAbilityCooldown = 0;
        this.roleDrawerOpen = false;
        this.hudDetailsExpanded = true;
        this.miniMapOpen = false;
        this._miniMapCanvas = null;
        this._lastJumpPtrAt = 0;
        this._lastDashPtrAt = 0;

        // Joystick lifecycle state
        this.joyActivePointerId = null;
        this._joyEl = null;
        this._joyKnobEl = null;
        this._joyCleanupFns = [];

        // Three.js & Main-Map Rig handles
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.cameraRig = null;
        this.lightingHandle = null;
        this.scenicBase = null;
        this.horizonHandle = null;
        this.playerAvatar = null;
        this.playerGroup = null;
        this.boatGroup = null;
        this.boatSailMesh = null;
        this.boatWakeMesh = null;
        this.botGroup = null;
        this.anchorRingMesh = null;
        this.rippleMesh = null;
        this.splashRingMesh = null;
        this.roleAuraMesh = null;
        this.wayfinderArrowGroup = null;
        this.wayfinderTrailMeshes = [];
        this.linkBeamMesh = null;
        this.targetMeshes = [];
        this.targetBeacons = [];
        this.targetRings = [];
        this.supplyBeaconMesh = null;
        this.supplyRingMesh = null;
        this.stoneMeshes = [];
        this.bannerMeshes = [];
        this.palmTrunksMesh = null;
        this.palmCrownsMesh = null;
        this.coralInstancedMesh = null;
        this.fishMeshes = [];
        this.waterfallMesh = null;
        this.emberPoints = null;
        this.emberBasePos = null;
        this.chapelWindowMat = null;
        this.crossBeaconMesh = null;
        this.carryCrateMesh = null;

        // Pre-allocated scratch objects (zero per-frame allocations)
        this._dummy = null;
        this._vecA = null;
        this._vecB = null;
        this._quatA = null;
        this._moveScratch = { x: 0, z: 0, dx: 0, dz: 0 };

        // DOM references
        this.overlayEl = null;
        this.canvasWrapEl = null;
        this.boundKeyDown = null;
        this.boundKeyUp = null;
        this.boundResize = null;
        this.boundClick = null;
        this.boundActionPtrDown = null;
        this.keysDown = new Set();

        // v223 — Pre-Game Mode Lobby, Tester Ping Chip & Dawnbreak Co-Op / 2v2 Clash State
        this.openLobbyFirst = Boolean(opts.openLobbyFirst);
        this.showPingBadge = Boolean(opts.showPingBadge);
        this.lobbyOpen = Boolean(this.openLobbyFirst);
        this.pausedByLobby = Boolean(this.openLobbyFirst);
        this.coopState = {
            active: false,
            mode: 'coop', // 'coop' | 'clash_2v2'
            selectedMode: 'coop',
            roomCode: null,
            status: 'idle', // 'idle' | 'connecting' | 'waiting' | 'running' | 'finished'
            selfActorKey: 'local',
            selfColor: 'gold',
            selfTeam: 'squad',
            isHost: true,
            challengeCode: null,
            challengeRecord: null,
            lastCreatedChallengeCode: null,
            ws: null,
            connected: false,
            reconnecting: false,
            reconnectTimer: null,
            pingTimer: null,
            lastPingSentAt: 0,
            pingMs: null,
            cheerTrayOpen: false,
            squadChatOpen: false,
            squadChatMuted: false,
            squadChatEligibility: { eligible: false, mode: 'off', minEvents: 1, attendedCount: 0, remainingEvents: 1, reasonCode: 'SQUAD_CHAT_DISABLED' },
            chatMessages: [],
            posBroadcastAt: 0,
            tetherBroadcastAt: 0,
            lastOnPlate: false,
            platesUnlocked: false,
            platesOccupied: 0,
            platesRequired: 1,
            tetherCarrying: false,
            tetherStretched: false,
            tetherSpread: 0,
            tetherPos: { x: this.layout.spawn.x, y: this.layout.spawn.y, z: this.layout.spawn.z },
            relaysIgnited: new Set(),
            relaysUnlocked: false,
            scores: {
                squad: { pulseScore: 0, syncBonuses: 0, goalsCompleted: 0 },
                dawn: { pulseScore: 0, syncBonuses: 0, goalsCompleted: 0 },
                ember: { pulseScore: 0, syncBonuses: 0, goalsCompleted: 0 }
            },
            pulseSync: null,
            pulseCountdownTimer: null,
            roomPlayers: [],
            remotePeers: new Map(), // actorKey -> { actorKey, displayName, color, team, avatar, group, avatarHandle, ringMesh, curX, curY, curZ, curHeading, targetX, targetY, targetZ, targetHeading, pose }
            obstacleMeshes: {
                root: null,
                pads: [],
                beams: [],
                barrierRing: null,
                relicGroup: null,
                tetherLines: [],
                relayRings: []
            }
        };
    }

    _registerSolidCollider(minX, maxX, minZ, maxZ, maxY = 10, label = '') {
        this.solidColliders.push({
            minX: Math.min(minX, maxX),
            maxX: Math.max(minX, maxX),
            minZ: Math.min(minZ, maxZ),
            maxZ: Math.max(minZ, maxZ),
            maxY: Number.isFinite(Number(maxY)) ? Number(maxY) : 10,
            label: String(label || '')
        });
    }

    _registerBoxCollider(cx, cz, w, d, maxY = 10, label = '') {
        this._registerSolidCollider(cx - w * 0.5, cx + w * 0.5, cz - d * 0.5, cz + d * 0.5, maxY, label);
    }

    _registerWalkableZone(minX, maxX, minZ, maxZ, y = 0.65, label = '', sampleY = null) {
        this.walkableZones.push({
            minX: Math.min(minX, maxX),
            maxX: Math.max(minX, maxX),
            minZ: Math.min(minZ, maxZ),
            maxZ: Math.max(minZ, maxZ),
            y: Number.isFinite(Number(y)) ? Number(y) : 0.65,
            label: String(label || ''),
            sampleY: typeof sampleY === 'function' ? sampleY : null
        });
    }

    isOnWalkableSurface(x, z, margin = 0.12) {
        if (this.isBoatMode) return true;
        for (let i = 0; i < this.walkableZones.length; i += 1) {
            const zBox = this.walkableZones[i];
            if (x >= zBox.minX - margin && x <= zBox.maxX + margin && z >= zBox.minZ - margin && z <= zBox.maxZ + margin) {
                return true;
            }
        }
        for (let i = 0; i < this.dynamicPlatforms.length; i += 1) {
            const p = this.dynamicPlatforms[i];
            if (!p || !p.active) continue;
            if (x >= p.x - p.w * 0.5 - margin && x <= p.x + p.w * 0.5 + margin && z >= p.z - p.d * 0.5 - margin && z <= p.z + p.d * 0.5 + margin) {
                return true;
            }
        }
        return false;
    }

    _sampleWalkableGround(x, z, curY = 10, margin = 0.12) {
        const out = this._surfaceScratch;
        out.onGround = false;
        out.groundY = sampleBiomeGroundY(this.region, x, z);
        out.platform = null;
        if (this.isBoatMode) {
            out.onGround = true;
            return out;
        }
        let bestY = -Infinity;
        let bestPlat = null;
        const isCustomElevation = this.dayVariant === 'foothill_quarry_switchbacks'
            || this.dayVariant === 'gale_force_ridge_bridge'
            || this.dayVariant === 'alpine_waterfall_ravine'
            || this.dayVariant === 'misty_ruins_battlements'
            || this.dayVariant === 'twin_bridge_chasm'
            || this.dayVariant === 'cascading_gorge_sluice'
            || this.dayVariant === 'coastal_bluff_tidal_atolls'
            || this.dayVariant === 'crystal_lagoon_ferry_rafts'
            || this.dayVariant === 'sunken_reef_sanctuary_arches'
            || this.dayVariant === 'summit_bell_sanctuary_citadel';
        // Static walkable zones: pick highest valid surface reachable from curY
        for (let i = 0; i < this.walkableZones.length; i += 1) {
            const zBox = this.walkableZones[i];
            if (x >= zBox.minX - margin && x <= zBox.maxX + margin && z >= zBox.minZ - margin && z <= zBox.maxZ + margin) {
                const zy = typeof zBox.sampleY === 'function'
                    ? zBox.sampleY(x, z)
                    : ((!isCustomElevation && (this.region === 'mountain_ridge' || this.region === 'spire_terraces'))
                        ? sampleBiomeGroundY(this.region, x, z)
                        : zBox.y);
                if (zy <= curY + 1.05 && zy > bestY) {
                    bestY = zy;
                    bestPlat = null;
                }
            }
        }
        // Dynamic platforms (barges, crane lift, tidal stones, non-crumbled ledges)
        for (let i = 0; i < this.dynamicPlatforms.length; i += 1) {
            const p = this.dynamicPlatforms[i];
            if (!p || !p.active) continue;
            if (x >= p.x - p.w * 0.5 - margin && x <= p.x + p.w * 0.5 + margin && z >= p.z - p.d * 0.5 - margin && z <= p.z + p.d * 0.5 + margin) {
                if (p.y <= curY + 1.1 && p.y > bestY) {
                    bestY = p.y;
                    bestPlat = p;
                }
            }
        }
        if (bestY > -Infinity) {
            out.onGround = true;
            out.groundY = bestY;
            out.platform = bestPlat;
        }
        return out;
    }

    _minClearanceToColliders(x, z, y = 0) {
        let minDist = Infinity;
        for (let i = 0; i < this.solidColliders.length; i += 1) {
            const c = this.solidColliders[i];
            if (y >= c.maxY) continue;
            const dx = Math.max(c.minX - x, 0, x - c.maxX);
            const dz = Math.max(c.minZ - z, 0, z - c.maxZ);
            if (dx === 0 && dz === 0) {
                // Inside AABB: negative distance to nearest edge
                const pen = Math.min(x - c.minX, c.maxX - x, z - c.minZ, c.maxZ - z);
                minDist = Math.min(minDist, -pen);
            } else {
                minDist = Math.min(minDist, Math.hypot(dx, dz));
            }
        }
        return minDist;
    }

    _isStaticWalkablePoint(x, z, margin = 0.0) {
        if (this.isBoatMode) return true;
        for (let i = 0; i < this.walkableZones.length; i += 1) {
            const zBox = this.walkableZones[i];
            if (x >= zBox.minX - margin && x <= zBox.maxX + margin && z >= zBox.minZ - margin && z <= zBox.maxZ + margin) {
                return true;
            }
        }
        return false;
    }

    /**
     * v211–v214 Runtime Reachability & Spawn-Separation Safety Guard:
     * Ensures ZERO mission targets, spawn points, supply crates, or anchor pedestals
     * intersect or sit within 0.9m of any solidCollider AABB, every non-boat
     * objective sits squarely inside an active walkableZone, and every target sits
     * >= 5.0m away in 3D space from spawn so an idle player can never auto-trigger.
     */
    _ensureClearTargetCoords(minClearance = 0.92, minSpawnDist = 5.0) {
        const points = [
            this.layout.spawn,
            this.layout.botSpawn,
            this.layout.anchorPos,
            this.layout.dockSupplyPos,
            ...this.layout.targets
        ];
        const targetSet = new Set(this.layout.targets);
        const sp = this.layout.spawn;
        const spY = Number.isFinite(Number(sp.y)) ? Number(sp.y) : sampleBiomeGroundY(this.region, sp.x, sp.z);
        const b = this.layout.bounds;
        for (let i = 0; i < points.length; i += 1) {
            const pt = points[i];
            if (!pt || !Number.isFinite(Number(pt.x)) || !Number.isFinite(Number(pt.z))) continue;
            const curY = Number.isFinite(Number(pt.y)) ? Number(pt.y) : sampleBiomeGroundY(this.region, pt.x, pt.z);
            const isTarget = targetSet.has(pt);
            const clearOk = this._minClearanceToColliders(pt.x, pt.z, curY) >= minClearance;
            const walkOk = this._isStaticWalkablePoint(pt.x, pt.z, 0.0);
            const spawnDistOk = !isTarget || Math.hypot(pt.x - sp.x, curY - spY, pt.z - sp.z) >= minSpawnDist;
            if (clearOk && walkOk && spawnDistOk) continue;

            // Spiral search for nearest safe, walkable, clear coordinate
            let bestX = pt.x;
            let bestZ = pt.z;
            let bestY = curY;
            let found = false;
            for (let r = 0.6; r <= 14.0 && !found; r += 0.6) {
                const steps = 16;
                for (let s = 0; s < steps; s += 1) {
                    const ang = (s / steps) * Math.PI * 2;
                    const cx = Math.max(b.minX + 0.8, Math.min(b.maxX - 0.8, pt.x + Math.cos(ang) * r));
                    const cz = Math.max(b.minZ + 0.8, Math.min(b.maxZ - 0.8, pt.z + Math.sin(ang) * r));
                    if (!this._isStaticWalkablePoint(cx, cz, 0.0)) continue;
                    const surf = this._sampleWalkableGround(cx, cz, 12, 0.0);
                    const cy = surf.onGround ? surf.groundY : sampleBiomeGroundY(this.region, cx, cz);
                    if (isTarget && Math.hypot(cx - sp.x, cy - spY, cz - sp.z) < minSpawnDist) continue;
                    if (this._minClearanceToColliders(cx, cz, cy) >= minClearance + 0.1) {
                        bestX = cx;
                        bestZ = cz;
                        bestY = cy;
                        found = true;
                        break;
                    }
                }
            }
            if (found) {
                pt.x = bestX;
                pt.z = bestZ;
                pt.y = bestY;
            }
        }
        // Sync runtime spawn & actor start poses with sanitized coordinates
        this.playerPos.x = this.layout.spawn.x;
        this.playerPos.y = this.layout.spawn.y;
        this.playerPos.z = this.layout.spawn.z;
        this.respawnPos.x = this.layout.spawn.x;
        this.respawnPos.y = this.layout.spawn.y;
        this.respawnPos.z = this.layout.spawn.z;
        this.lastSafePos.x = this.layout.spawn.x;
        this.lastSafePos.y = this.layout.spawn.y;
        this.lastSafePos.z = this.layout.spawn.z;
        this.botPos.x = this.layout.botSpawn.x;
        this.botPos.y = this.layout.botSpawn.y;
        this.botPos.z = this.layout.botSpawn.z;
    }

    _resolveSolidCollision(curX, curZ, nextX, nextZ, playerY = 0) {
        const radius = this.isBoatMode ? 1.15 : 0.48;
        let rx = nextX;
        let rz = nextZ;
        // Resolve X axis first against solid AABBs (smooth wall sliding)
        for (let i = 0; i < this.solidColliders.length; i += 1) {
            const c = this.solidColliders[i];
            if (playerY >= c.maxY) continue;
            if (curZ + radius > c.minZ && curZ - radius < c.maxZ) {
                if (rx + radius > c.minX && rx - radius < c.maxX) {
                    if (curX <= c.minX) {
                        rx = Math.min(rx, c.minX - radius);
                    } else if (curX >= c.maxX) {
                        rx = Math.max(rx, c.maxX + radius);
                    } else {
                        const distLeft = Math.abs(rx - (c.minX - radius));
                        const distRight = Math.abs(rx - (c.maxX + radius));
                        rx = distLeft <= distRight ? (c.minX - radius) : (c.maxX + radius);
                    }
                }
            }
        }
        // Resolve Z axis second using resolved rx
        for (let i = 0; i < this.solidColliders.length; i += 1) {
            const c = this.solidColliders[i];
            if (playerY >= c.maxY) continue;
            if (rx + radius > c.minX && rx - radius < c.maxX) {
                if (rz + radius > c.minZ && rz - radius < c.maxZ) {
                    if (curZ <= c.minZ) {
                        rz = Math.min(rz, c.minZ - radius);
                    } else if (curZ >= c.maxZ) {
                        rz = Math.max(rz, c.maxZ + radius);
                    } else {
                        const distTop = Math.abs(rz - (c.minZ - radius));
                        const distBot = Math.abs(rz - (c.maxZ + radius));
                        rz = distTop <= distBot ? (c.minZ - radius) : (c.maxZ + radius);
                    }
                }
            }
        }
        return { x: rx, z: rz };
    }

    getNearestObjectivePoint() {
        if (this.completed) return null;
        const needsSupply = this.layout.objectiveType === 'repair_supplies'
            && this.layout.targets.some((t) => !t.completed && t.requiresCarry);
        if (needsSupply && !this.carryingSupply) {
            return {
                x: this.layout.dockSupplyPos.x,
                y: this.layout.dockSupplyPos.y || 0.65,
                z: this.layout.dockSupplyPos.z,
                kind: 'supply'
            };
        }
        let best = null;
        let bestDist = Infinity;
        for (let i = 0; i < this.layout.targets.length; i += 1) {
            const t = this.layout.targets[i];
            if (t.completed) continue;
            const d = Math.hypot(t.x - this.playerPos.x, t.z - this.playerPos.z);
            if (d < bestDist) {
                bestDist = d;
                best = { x: t.x, y: t.y || 0.65, z: t.z, kind: this.carryingSupply ? 'dropoff' : 'target' };
            }
        }
        return best;
    }

    getLiveStepPrompt() {
        const doneCount = this.layout.targets.filter((t) => t.completed).length;
        const total = this.layout.targets.length;
        if (this.completed || doneCount >= total) {
            return '🎉 All Goals Complete! Great teamwork!';
        }
        const needsSupply = this.layout.objectiveType === 'repair_supplies'
            && this.layout.targets.some((t) => !t.completed && t.requiresCarry);
        if (needsSupply) {
            if (!this.carryingSupply) {
                return `Step 1: Walk to the glowing Crate at the Crane Yard (${doneCount}/${total})`;
            }
            return `Step 2: Carry Crate to a glowing Green Dock Drop-Off! (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'south_lantern_docks') {
            return `Step 1: Jump or Dash across the lit pier gaps (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'canal_rapids_gorge') {
            return `Step 1: Ride the moving timber barges past the waterfall (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'cargo_yard_cranes') {
            return `Step 1: Climb cargo crates & ride the crane lift (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'citadel_battlements') {
            return `Step 1: Ascend ramparts & time sprints past wind gusts (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'sunken_floodgate_plaza') {
            return `Step 1: Cross the tidal stones around the Obelisk (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'cliffside_belltower') {
            return `Step 1: Bounce up the cliffs & cross crumbling ledges (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'foothill_quarry_switchbacks') {
            return `Step 1: Climb quarry switchbacks & ride the rising lift (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'gale_force_ridge_bridge') {
            return `Step 1: Cross the ridge catwalks between wind gusts (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'alpine_waterfall_ravine') {
            return `Step 1: Bounce off geyser pads & cross crumbling ravine ledges (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'driftwood_channel_slalom') {
            return `Step 1: Weave past slalom buoys & driftwood through boost rings (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'tidal_sea_arch_passage') {
            return `Step 1: Sail under stone sea arches to ring the bell buoys (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'storm_lantern_supply_run') {
            return `Step 1: Deliver storm lanterns to the 3 anchored supply barges (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'fogbound_lighthouse_rescue') {
            return `Step 1: Sync both fog-channel buoys & light the Coastal Lighthouse (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'misty_ruins_battlements') {
            return `Step 1: Duck behind windbreak walls & ride both stone lifts (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'twin_bridge_chasm') {
            return `Step 1: Bounce up updraft pads & cross crumbling chasm planks (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'cascading_gorge_sluice') {
            return `Step 1: Ascend waterfall gorge switchbacks & trip the rock gate (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'coastal_bluff_tidal_atolls') {
            return `Step 1: Time your steps across the rising coastal tidal stones (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'crystal_lagoon_ferry_rafts') {
            return `Step 1: Ride the gliding ferry rafts across the turquoise lagoon (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'sunken_reef_sanctuary_arches') {
            return `Step 1: Bounce off coral pads & cross tide-bridges under reef arches (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'summit_bell_sanctuary_citadel') {
            return `Step 1: Cross moving ferry bridges & sync both Co-Op Sanctuary switches (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'coral_sandbar_causeway') {
            return `Step 1: Cross the tidal sandbar bridges & Bamboo Nipa huts (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'star_lantern_outrigger_cove') {
            return `Step 1: Ride the bamboo ferry rafts under fiesta bunting arches (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'tidepool_stone_terraces') {
            return `Step 1: Bounce off reef pads & cross crumbling bamboo catwalks (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'lower_heritage_steps') {
            return `Step 1: Climb coral-stone switchbacks & ride both quarry lifts (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'windward_belfry_ramparts') {
            return `Step 1: Shelter behind coral-stone windbreaks & light belfry beacons (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'twin_waterfall_terraces') {
            return `Step 1: Cross aqueduct bridges & time the sliding floodgate (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'fiesta_courtyard_promenade') {
            return `Step 1: Leap across Nipa pavilions, fiesta bunting & bounce pads (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'high_spire_ascent_gauntlet') {
            return `Step 1: Ride rising stone lifts & sprint across cliff bridges (${doneCount}/${total})`;
        }
        if (this.dayVariant === 'dawnbreak_sunspire_citadel') {
            return `Step 1: Sync both Fiesta Co-Op switches & ignite the Sunspire Grand Sanctuary (${doneCount}/${total})`;
        }
        if (this.isBoatMode) {
            return `Step 1: Sail to the glowing Channel Buoy (${doneCount}/${total})`;
        }
        return `Step 1: Follow the Golden Arrow to the glowing Goal (${doneCount}/${total})`;
    }

    showToast(msg, durationSec = 2.4) {
        this.splashToastText = String(msg || '');
        this.splashToastTimer = Math.max(0.5, Number(durationSec) || 2.4);
        if (this.overlayEl) {
            const toastEl = this.overlayEl.querySelector('[data-kdb-toast="1"]');
            if (toastEl) {
                toastEl.textContent = this.splashToastText;
                toastEl.hidden = !this.splashToastText;
            }
        }
    }

    triggerJump() {
        if (this.isBoatMode || this.splashTimer > 0 || this.pausedByPrompt || this.completed) return false;
        this.hasMovedSinceStart = true;
        this.input.jump = true;
        const surf = this._sampleWalkableGround(this.playerPos.x, this.playerPos.z, this.playerPos.y);
        if (surf.onGround && this.playerPos.y <= surf.groundY + 0.16) {
            this.playerVelY = 8.8;
            this.input.jump = false;
            if (typeof triggerControlFeedback === 'function') triggerControlFeedback('jump');
            return true;
        }
        return false;
    }

    triggerDash() {
        if (this.splashTimer > 0 || this.dashCooldown > 0 || this.pausedByPrompt || this.completed) return false;
        this.hasMovedSinceStart = true;
        const relMove = this.cameraRig
            ? this.cameraRig.getCameraRelativeMove(this.input.moveX, this.input.moveZ, this._moveScratch)
            : { x: this.input.moveX, z: this.input.moveZ };
        const mag = Math.hypot(relMove.x, relMove.z);
        let dx = Math.sin(this.playerHeading);
        let dz = Math.cos(this.playerHeading);
        if (mag > 0.08) {
            dx = relMove.x / mag;
            dz = relMove.z / mag;
            this.playerHeading = Math.atan2(dx, dz);
            if (this.boatGroup) this.boatGroup.rotation.y = this.playerHeading;
            else if (this.playerGroup) this.playerGroup.rotation.y = this.playerHeading;
        }
        this.dashDirX = dx;
        this.dashDirZ = dz;
        this.dashTimer = 0.24;
        this.dashCooldown = 1.15;
        const dashSpeed = this.isBoatMode ? 18.0 : 15.8;
        this.playerVelX = dx * dashSpeed;
        this.playerVelZ = dz * dashSpeed;
        if (typeof triggerControlFeedback === 'function') triggerControlFeedback('dash');
        return true;
    }

    activateRoleAbility() {
        if (this.roleAbilityCooldown > 0) return { ok: false, reason: 'cooldown' };
        const role = this.activeRole;
        const meta = SERVANT_ROLE_META[role] || SERVANT_ROLE_META.navigator;
        this.roleAbilityActive = role;
        if (role === 'navigator') {
            this.roleAbilityTimer = 6.0;
            this.roleAbilityCooldown = 7.5;
            this._updateWayfinderTrail();
            this.showToast('🧭 Golden Wayfinder Trail lit toward your next goal!', 2.6);
        } else if (role === 'builder') {
            this.roleAbilityTimer = 8.0;
            this.roleAbilityCooldown = 10.0;
            if (this.roleAuraMesh) this.roleAuraMesh.visible = true;
            this.showToast('🔨 Crew Lift active! +25% carry speed & wider reach!', 2.6);
        } else if (role === 'light_bearer') {
            this.roleAbilityTimer = 8.0;
            this.roleAbilityCooldown = 10.0;
            if (this.scene && this.scene.fog) this.scene.fog.density = 0.0018;
            for (let i = 0; i < this.targetMeshes.length; i += 1) {
                const m = this.targetMeshes[i];
                if (m && m.material && !this.layout.targets[i].completed) {
                    m.material.emissiveIntensity = 2.2;
                }
            }
            this.showToast('🏮 Clarity Glow! Mist cleared & targets highlighted!', 2.6);
        } else {
            this.roleAbilityTimer = 8.0;
            this.roleAbilityCooldown = 10.0;
            if (this.roleAuraMesh) this.roleAuraMesh.visible = true;
            this.showToast('🕊️ Team Rally! Pip hustles & crew sprint boosted!', 2.6);
        }
        if (typeof triggerControlFeedback === 'function') triggerControlFeedback('interact');
        this._refreshHudDom();
        return { ok: true, role, ability: meta.abilityLabel, durationSec: this.roleAbilityTimer };
    }

    toggleMiniMap(forceState) {
        this.miniMapOpen = typeof forceState === 'boolean' ? forceState : !this.miniMapOpen;
        if (this.overlayEl) {
            const wrap = this.overlayEl.querySelector('[data-kdb-minimap-wrap="1"]');
            if (wrap) wrap.hidden = !this.miniMapOpen;
            const btn = this.overlayEl.querySelector('[data-kdb-minimap-toggle="1"]');
            if (btn && btn.classList) btn.classList.toggle('is-active', this.miniMapOpen);
        }
        if (this.miniMapOpen) this._renderMiniMap();
        return this.miniMapOpen;
    }

    _updateWayfinderTrail() {
        const goal = this.getNearestObjectivePoint();
        const active = this.roleAbilityActive === 'navigator' && this.roleAbilityTimer > 0 && Boolean(goal);
        for (let i = 0; i < this.wayfinderTrailMeshes.length; i += 1) {
            const dot = this.wayfinderTrailMeshes[i];
            if (!dot) continue;
            if (!active) {
                dot.visible = false;
                continue;
            }
            const frac = (i + 1) / (this.wayfinderTrailMeshes.length + 1);
            const tx = this.playerPos.x + (goal.x - this.playerPos.x) * frac;
            const tz = this.playerPos.z + (goal.z - this.playerPos.z) * frac;
            const ty = sampleBiomeGroundY(this.region, tx, tz) + 0.18 + Math.sin(this.elapsedSec * 5.0 - i * 0.6) * 0.08;
            dot.position.set(tx, ty, tz);
            dot.visible = true;
        }
    }

    _renderMiniMap() {
        if (!this.miniMapOpen || !this._miniMapCanvas || typeof this._miniMapCanvas.getContext !== 'function') return;
        const ctx = this._miniMapCanvas.getContext('2d');
        if (!ctx) return;
        const w = this._miniMapCanvas.width || 144;
        const h = this._miniMapCanvas.height || 144;
        const b = this.layout.bounds;
        const spanX = Math.max(1, b.maxX - b.minX);
        const spanZ = Math.max(1, b.maxZ - b.minZ);
        const pad = 10;
        const toX = (wx) => pad + ((wx - b.minX) / spanX) * (w - pad * 2);
        const toY = (wz) => pad + ((wz - b.minZ) / spanZ) * (h - pad * 2);

        // Turquoise sea background
        ctx.fillStyle = '#0369A1';
        ctx.fillRect(0, 0, w, h);

        // Walkable terrain / piers
        ctx.fillStyle = this.region === 'coral_lagoon' ? '#2DD4BF' : '#65A30D';
        for (let i = 0; i < this.walkableZones.length; i += 1) {
            const z = this.walkableZones[i];
            const x0 = toX(z.minX);
            const y0 = toY(z.minZ);
            const x1 = toX(z.maxX);
            const y1 = toY(z.maxZ);
            ctx.fillRect(x0, y0, Math.max(2, x1 - x0), Math.max(2, y1 - y0));
        }

        // Solid buildings / obstacles
        ctx.fillStyle = '#334155';
        for (let i = 0; i < this.solidColliders.length; i += 1) {
            const c = this.solidColliders[i];
            const x0 = toX(c.minX);
            const y0 = toY(c.minZ);
            const x1 = toX(c.maxX);
            const y1 = toY(c.maxZ);
            ctx.fillRect(x0, y0, Math.max(3, x1 - x0), Math.max(3, y1 - y0));
        }

        // Supply crate dot (if repair_supplies and not carrying)
        if (this.layout.objectiveType === 'repair_supplies' && !this.carryingSupply) {
            ctx.fillStyle = '#F59E0B';
            ctx.beginPath();
            ctx.arc(toX(this.layout.dockSupplyPos.x), toY(this.layout.dockSupplyPos.z), 4.5, 0, Math.PI * 2);
            ctx.fill();
        }

        // Objective dots
        const pulse = 3.6 + Math.sin(this.elapsedSec * 5.0) * 1.1;
        for (let i = 0; i < this.layout.targets.length; i += 1) {
            const t = this.layout.targets[i];
            ctx.fillStyle = t.completed ? '#10B981' : (this.carryingSupply ? '#22C55E' : '#38BDF8');
            ctx.beginPath();
            ctx.arc(toX(t.x), toY(t.z), t.completed ? 3 : pulse, 0, Math.PI * 2);
            ctx.fill();
        }

        // Live online friends in this Dawnbreak day
        if (this.liveRoomSync && typeof this.liveRoomSync.drawPeersOnMiniMap === 'function') {
            this.liveRoomSync.drawPeersOnMiniMap(ctx, toX, toY);
        }
        // v223: Color-coded live Co-Op teammates on mini-map
        if (this.coopState && this.coopState.active && this.coopState.remotePeers) {
            for (const peer of this.coopState.remotePeers.values()) {
                if (!peer) continue;
                const colMeta = DAWNBREAK_COOP_SLOT_COLORS[peer.color] || DAWNBREAK_COOP_SLOT_COLORS.cyan;
                ctx.fillStyle = colMeta.css;
                ctx.strokeStyle = '#0F172A';
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.arc(toX(peer.curX), toY(peer.curZ), 4.2, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }
        }
        // Player facing arrow
        const px = toX(this.playerPos.x);
        const py = toY(this.playerPos.z);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.atan2(Math.sin(this.playerHeading), -Math.cos(this.playerHeading)));
        ctx.fillStyle = '#FEF08A';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4.5, 5);
        ctx.lineTo(0, 2.5);
        ctx.lineTo(-4.5, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    initScene({ canvas = null, width = 960, height = 540 } = {}) {
        const T = this.THREE;
        this._dummy = new T.Object3D();
        this._vecA = new T.Vector3();
        this._vecB = new T.Vector3();
        this._quatA = new T.Quaternion();

        this.scene = new T.Scene();
        if (typeof T.Color === 'function') {
            const bgHex = this.region === 'coral_lagoon' ? 0x0E7490 : this.palette.skyTop;
            this.scene.background = new T.Color(bgHex);
        }

        const safeW = Math.max(320, Number(width) || 960);
        const safeH = Math.max(240, Number(height) || 540);
        this.camera = new T.PerspectiveCamera(safeH > safeW ? 56 : 46, safeW / safeH, 0.35, 320);

        const isEco = this.graphicsMode === 'eco';
        if (canvas && typeof T.WebGLRenderer === 'function') {
            const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, isEco ? 1.15 : 1.5);
            this.renderer = new T.WebGLRenderer({
                canvas,
                antialias: !isEco,
                alpha: false,
                powerPreference: 'high-performance',
                preserveDrawingBuffer: false
            });
            if (typeof this.renderer.setPixelRatio === 'function') this.renderer.setPixelRatio(dpr);
            if (typeof this.renderer.setSize === 'function') this.renderer.setSize(safeW, safeH, false);
        }

        const _applyLight = typeof applyMainMapLightingAndAtmosphere === 'function'
            ? applyMainMapLightingAndAtmosphere
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.applyMainMapLightingAndAtmosphere);
        const isLiveBrowser = typeof window !== 'undefined' && window.location && /^https?:/.test(String(window.location.protocol || ''));
        const _getRtSky = typeof getManilaTimeOfDayPalette === 'function'
            ? getManilaTimeOfDayPalette
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.getManilaTimeOfDayPalette);
        this._rtSkyPalette = (isLiveBrowser && typeof _getRtSky === 'function') ? _getRtSky() : null;
        const rtSky = this._rtSkyPalette;
        const effectiveNight = rtSky ? rtSky.isNight : Boolean(this.palette.starryMode);
        if (rtSky && this.scene && typeof T.Color === 'function') {
            this.scene.background = new T.Color(this.region === 'coral_lagoon' && !rtSky.isNight ? 0x0EA5E9 : rtSky.skyTop);
        }
        if (typeof _applyLight === 'function') {
            this.lightingHandle = _applyLight(T, this.scene, this.renderer, {
                preset: rtSky ? rtSky.preset : (this.region === 'coral_lagoon' ? 'coastal' : (effectiveNight ? 'twilight' : 'dawn')),
                ecoGraphics: isEco,
                isRestMode: effectiveNight,
                hemiSky: rtSky ? rtSky.hemiSky : (this.region === 'coral_lagoon' ? 0x67E8F9 : this.palette.hemiSky),
                hemiGround: rtSky ? rtSky.hemiGround : this.palette.hemiGround,
                hemiIntensity: rtSky ? rtSky.hemiIntensity : Math.max(0.95, this.palette.hemiIntensity),
                sunHex: rtSky ? rtSky.sunHex : this.palette.sunHex,
                sunIntensity: rtSky ? rtSky.sunIntensity : Math.max(1.5, this.palette.sunIntensity),
                fogHex: rtSky ? rtSky.fogHex : (this.region === 'coral_lagoon' ? 0x0891B2 : this.palette.fogHex),
                fogDensity: rtSky ? rtSky.fogDensity : this.palette.fogDensity,
                exposure: rtSky ? rtSky.exposure : (effectiveNight ? 1.04 : 1.15)
            });
        } else {
            if (typeof T.FogExp2 === 'function') this.scene.fog = new T.FogExp2(this.palette.fogHex, this.palette.fogDensity);
            if (typeof T.HemisphereLight === 'function') this.scene.add(new T.HemisphereLight(this.palette.hemiSky, this.palette.hemiGround, this.palette.hemiIntensity));
            if (typeof T.DirectionalLight === 'function') {
                const sun = new T.DirectionalLight(this.palette.sunHex, this.palette.sunIntensity);
                if (sun.position && typeof sun.position.set === 'function') sun.position.set(24, 34, 18);
                this.scene.add(sun);
            }
        }

        const _createRig = typeof createMainMapCameraRig === 'function'
            ? createMainMapCameraRig
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createMainMapCameraRig);
        if (typeof _createRig === 'function') {
            this.cameraRig = _createRig({
                canvas,
                azimuth: this.isBoatMode ? 0.36 : 0.0,
                elevation: this.isBoatMode ? 0.46 : 0.52,
                radius: 17.5,
                minRadius: 8.5,
                maxRadius: 42.0,
                lookX: this.playerPos.x,
                lookY: this.playerPos.y + 1.2,
                lookZ: this.playerPos.z,
                followYOffset: 1.2,
                ignoreSelector: 'button, a, input, [data-kdb-joy], [data-kdb-modal-slot], .kdb-joy-pad, .kdb-controls-bottom, .kdb-action-cluster, .kdb-card, .kdb-hud-top, .kdb-hud-actions, .kdb-role-wheel'
            });
            this.cameraRig.applyViewport(this.camera, safeW, safeH);
            this.cameraRig.update(this.camera, 0, this.playerPos);
        }

        // 1. Scenic Ocean & Horizon Backdrop (no circular island disc!)
        const _buildScenic = typeof buildMainMapScenicBase === 'function'
            ? buildMainMapScenicBase
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.buildMainMapScenicBase);
        if (typeof _buildScenic === 'function') {
            this.scenicBase = _buildScenic(T, this.scene, {
                islandRadius: this.layout.islandRadius,
                oceanY: this.region === 'coral_lagoon' ? -0.95 : -0.45,
                ecoGraphics: isEco,
                isRestMode: effectiveNight,
                timePhase: rtSky ? rtSky.phase : null,
                seed: 20100 + this.layout.day,
                includeHorizon: true,
                includeIslandBase: false,
                includeNature: false
            });
            this.horizonHandle = this.scenicBase ? this.scenicBase.horizonHandle : null;
        } else if (typeof buildScenicHorizonBackdrop === 'function') {
            try {
                this.horizonHandle = buildScenicHorizonBackdrop(T, this.scene, {
                    islandRadius: this.layout.islandRadius,
                    oceanY: this.region === 'coral_lagoon' ? -0.95 : -0.45,
                    ecoGraphics: isEco,
                    isRestMode: this.palette.starryMode,
                    seed: 20100 + this.layout.day
                });
            } catch (_err) { this.horizonHandle = null; }
        }

        // 1b. v211 Procedural PBR Texture Set & v225 Storybook 3D Surface Polish
        const pbrApi = _getPbrApi();
        if (typeof pbrApi.createProceduralPBRTextureSet === 'function') {
            try {
                this.pbrTextureSet = pbrApi.createProceduralPBRTextureSet(T, {
                    graphicsMode: this.graphicsMode,
                    seed: 211000 + this.layout.day
                });
            } catch (_e) {
                this.pbrTextureSet = null;
            }
        }
        if (typeof pbrApi.createStorybookSurfaceMaps === 'function') {
            try {
                this.storybookMaps = pbrApi.createStorybookSurfaceMaps(T, {
                    graphicsMode: this.graphicsMode,
                    seed: 225300 + this.layout.day
                });
                if (this.pbrTextureSet && this.pbrTextureSet.materials && this.storybookMaps) {
                    const pm = this.pbrTextureSet.materials;
                    if (pm.coastalTerrain && this.storybookMaps.sunlitGrassMap) {
                        pm.coastalTerrain.map = this.storybookMaps.sunlitGrassMap;
                        if (pm.coastalTerrain.color && typeof pm.coastalTerrain.color.setHex === 'function') {
                            pm.coastalTerrain.color.setHex(0xF0FDEE);
                        }
                        pm.coastalTerrain.needsUpdate = true;
                    }
                    if (pm.rockyCliff && pm.rockyCliff.color && typeof pm.rockyCliff.color.setHex === 'function') {
                        pm.rockyCliff.color.setHex(0x9E8770);
                    }
                }
            } catch (_e) {
                this.storybookMaps = null;
            }
        }
        if ((this.region === 'harbor_port' || this.layout.day === 7) && typeof pbrApi.applyHighContrastCitadelLighting === 'function') {
            try {
                this.citadelLightingHandle = pbrApi.applyHighContrastCitadelLighting(T, this.scene, this.renderer, {
                    graphicsMode: this.graphicsMode,
                    fogHex: this.layout.day === 7 ? 0x1E3A5F : 0x1E2D4D,
                    fogDensity: isEco ? 0.0085 : 0.0072
                });
            } catch (_e) {
                this.citadelLightingHandle = null;
            }
        }

        // 2. Build one of the 5 genuinely distinct, non-circular 3D biomes
        if (this.region === 'open_sea_voyage') {
            this._buildOpenSeaVoyageBiome();
        } else if (this.region === 'mountain_ridge') {
            this._buildMountainRidgeBiome();
        } else if (this.region === 'coral_lagoon') {
            this._buildCoralLagoonBiome();
        } else if (this.region === 'spire_terraces') {
            this._buildSpireTerracesBiome();
        } else {
            this._buildHarborPortBiome();
        }

        // 2b. v211 Permanent Reachability Safety Guard (All 30 Days)
        this._ensureClearTargetCoords(0.92);

        // 2c. v216 Interactive Multi-Stage 3D Community Build Project (Stages 0..3) & Optional Route Supply Pickups
        this._buildInteractiveBuildProject();
        this._buildRouteMaterialPickups();

        // 2d. v225 Storybook 3D Coastal Polish (soft radial contact shadows, plaza string lights & distant satellite palm islets;
        //     strictly zero collider / spawn / target / Day 7 LOS changes!)
        this._applyStorybookBiomePolish(effectiveNight, rtSky);

        // 3. Instanced Biome Flora (branching trees, pines, sculpted coconut palms & kelp)
        this._buildInstancedFlora();
        // 3b. v212 Friendly Harbor/Island Dogs on walkable biomes
        const _dogsPbrApi = typeof _getPbrApi === 'function' ? _getPbrApi() : null;
        if (!this.isBoatMode && _dogsPbrApi && typeof _dogsPbrApi.createFriendlyIslandDogs === 'function') {
            try {
                const sp = this.layout.spawn;
                const dogSpots = [
                    { x: sp.x + 2.1, y: sp.y, z: sp.z - 1.4, patrolRadius: 0, yaw: -0.8, coatHex: 0xC68642, scale: 0.9 },
                    { x: sp.x - 2.3, y: sp.y, z: sp.z - 1.8, patrolRadius: 0.75, patrolSpeed: 0.6, coatHex: 0xE7C697, scale: 0.86 }
                ];
                this.islandDogsHandle = _dogsPbrApi.createFriendlyIslandDogs(T, this.scene, dogSpots);
            } catch (_e) { this.islandDogsHandle = null; }
        }

        // 4. Warm Lantern Posts, Banners & Floating Sparkles/Bubbles
        this._buildLanternsBannersAndParticles();

        // 5. Optional Peace Lantern + Golden Ripple + Objective Targets
        this._buildPeaceLanternAndObjectives();

        // 6. Universal Custom Player Avatar (+ Sailboat in open_sea_voyage) & Pip the Bot
        this._buildActors();
        this._buildRespawnPad();

        // 7. v209 Live In-World Peers, Mini-Map Dots & Multi-Color Layered Community Beacons
        const _mkSync = typeof createLiveRoomSync === 'function'
            ? createLiveRoomSync
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createLiveRoomSync);
        if (typeof _mkSync === 'function') {
            this.liveRoomSync = _mkSync({
                THREE: T,
                scene: this.scene,
                hubKey: 'dawnbreak',
                roomKey: 'dawnbreak:day-' + (Number(this.layout && this.layout.day) || 1),
                getPlayerPose: () => ({ x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z, heading: this.playerHeading }),
                onPeersUpdated: (peerList) => {
                    if (this.coopState && this.coopState.active) return;
                    this.crewTogether = Boolean((Array.isArray(peerList) && peerList.length > 0) || this.layout.isCoop);
                    this._refreshHudDom();
                },
                onBeaconsUpdated: (bMap) => {
                    if (!this.liveRoomSync || !this.layout || !Array.isArray(this.layout.targets) || !bMap) return;
                    for (let i = 0; i < this.layout.targets.length; i += 1) {
                        const t = this.layout.targets[i];
                        const gid = 'target-' + i;
                        if (bMap[gid]) this.liveRoomSync.applyLayeredBeacon(gid, t.x, t.y, t.z, bMap[gid]);
                    }
                }
            });
            this.liveRoomSync.start();
        }

        this._updateCamera(safeW, safeH);
        return this.scene;
    }

    // -------------------------------------------------------------------------
    // v225 STORYBOOK 3D COASTAL POLISH ACROSS ALL 5 BIOMES
    // Purely visual atmospheric trim — NEVER alters colliders, spawns, targets,
    // boat sea-stacks, or Day 7 camera LOS!
    // -------------------------------------------------------------------------
    _applyStorybookBiomePolish(effectiveNight = false, rtSky = null) {
        const pbrApi = _getPbrApi();
        if (!pbrApi || typeof pbrApi.applyStorybookIslandAtmosphereAndTrim !== 'function') {
            this.storybookPolishHandle = null;
            return;
        }
        const T = this.THREE;
        const region = this.region || 'harbor_port';
        const shadowPositions = [];
        if (this.buildProjectPos && Number.isFinite(this.buildProjectPos.x)) {
            shadowPositions.push({
                x: this.buildProjectPos.x,
                y: Number(this.buildProjectPos.y) || 0.02,
                z: this.buildProjectPos.z,
                rx: 3.6,
                rz: 3.6
            });
        }
        if (region === 'harbor_port') {
            shadowPositions.push(
                { x: -11.5, y: 0.66, z: 3.0, rx: 3.8, rz: 4.4 },
                { x: 22.8, y: 0.66, z: -24.5, rx: 2.8, rz: 2.8 }
            );
        } else if (region === 'mountain_ridge') {
            shadowPositions.push(
                { x: -14.0, y: 0.25, z: -12.0, rx: 3.2, rz: 3.2 },
                { x: 14.0, y: 1.55, z: -24.0, rx: 3.4, rz: 3.4 }
            );
        } else if (region === 'coral_lagoon') {
            shadowPositions.push(
                { x: 0, y: 0.25, z: -22.0, rx: 3.4, rz: 3.4 },
                { x: -15.0, y: 0.25, z: -10.0, rx: 2.9, rz: 2.9 }
            );
        } else if (region === 'spire_terraces') {
            shadowPositions.push(
                { x: 0, y: 0.35, z: -26.0, rx: 4.2, rz: 4.2 },
                { x: -14.0, y: 0.35, z: -8.0, rx: 3.0, rz: 3.0 },
                { x: 14.0, y: 0.35, z: -8.0, rx: 3.0, rz: 3.0 }
            );
        } else if (region === 'open_sea_voyage') {
            // Far ahead at lighthouse destination only — completely clear of spawn & Day 7 camera LOS
            shadowPositions.push({ x: 0, y: 0.55, z: -42.0, rx: 4.0, rz: 4.0 });
        }

        const allowPlazaLights = (region === 'harbor_port' || region === 'spire_terraces');
        const lightOrigin = this.buildProjectPos && Number.isFinite(this.buildProjectPos.x)
            ? { x: this.buildProjectPos.x, y: Number(this.buildProjectPos.y) || 0.4, z: this.buildProjectPos.z }
            : (region === 'spire_terraces' ? { x: 0, y: 0.4, z: -18 } : { x: 10, y: 0.65, z: -12 });

        try {
            this.storybookPolishHandle = pbrApi.applyStorybookIslandAtmosphereAndTrim(T, this.scene, {
                preset: `dawnbreak_${region}`,
                graphicsMode: this.graphicsMode,
                isRestMode: Boolean(effectiveNight),
                timePhase: rtSky ? rtSky.phase : (effectiveNight ? 'night' : 'day'),
                includeTerrainTrim: false,
                includeWaterfall: false,
                includeSailboat: false,
                includeIslets: true,
                includeStringLights: allowPlazaLights,
                stringLightOrigin: lightOrigin,
                stringLightRadius: 5.4,
                stringLightHeight: 3.4,
                shadowPositions,
                seed: 225400 + (Number(this.layout && this.layout.day) || 1)
            });
        } catch (_err) {
            this.storybookPolishHandle = null;
        }
    }

    // -------------------------------------------------------------------------
    // BIOME 1: harbor_port — Week 1 Connected Harbor Citadel (6 Unique Daily Zones)
    // -------------------------------------------------------------------------
    _getPbrMats() {
        const T = this.THREE;
        const m = (this.pbrTextureSet && this.pbrTextureSet.materials) || {};
        return {
            stone: m.stoneMasonry || new T.MeshStandardMaterial({ color: 0xCBD5E1, roughness: 0.84, flatShading: true }),
            fortress: m.fortressStone || new T.MeshStandardMaterial({ color: 0x475569, roughness: 0.88, flatShading: true }),
            timber: m.weatheredTimber || new T.MeshStandardMaterial({ color: 0x92400E, roughness: 0.84, flatShading: true }),
            darkTimber: m.darkTimber || new T.MeshStandardMaterial({ color: 0x451A03, roughness: 0.85, flatShading: true }),
            cliff: m.rockyCliff || new T.MeshStandardMaterial({ color: 0x4B5563, roughness: 0.92, flatShading: true }),
            mossy: m.mossyStone || new T.MeshStandardMaterial({ color: 0x6E858C, roughness: 0.88, flatShading: true }),
            roof: m.roofTimber || new T.MeshStandardMaterial({ color: 0x9A3412, roughness: 0.76, flatShading: true }),
            gold: m.goldTrim || new T.MeshStandardMaterial({ color: 0xF59E0B, emissive: 0xB45309, emissiveIntensity: 0.45 }),
            warmWin: m.warmWindow || new T.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xF59E0B, emissiveIntensity: 1.35 })
        };
    }

    _mountTorchBraziers(positions) {
        const pbrApi = _getPbrApi();
        if (typeof pbrApi.createTorchBrazierCluster === 'function') {
            this.torchClusterHandle = pbrApi.createTorchBrazierCluster(
                this.THREE,
                this.scene,
                this.pbrTextureSet,
                positions,
                { graphicsMode: this.graphicsMode, maxPointLights: this.graphicsMode === 'eco' ? 0 : 4 }
            );
        }
    }

    _buildHarborPortBiome() {
        const variant = this.dayVariant || 'south_lantern_docks';
        if (variant === 'canal_rapids_gorge') {
            this._buildWeek1Day2CanalRapidsGorge();
        } else if (variant === 'cargo_yard_cranes') {
            this._buildWeek1Day3CargoYardCranes();
        } else if (variant === 'citadel_battlements') {
            this._buildWeek1Day4CitadelBattlements();
        } else if (variant === 'sunken_floodgate_plaza') {
            this._buildWeek1Day5SunkenFloodgatePlaza();
        } else if (variant === 'cliffside_belltower') {
            this._buildWeek1Day6CliffsideBelltower();
        } else {
            this._buildWeek1Day1SouthLanternDocks();
        }
    }

    // DAY 1 (v216 ~2x Expanded): South Lantern Docks — Stepping-Stone Pier Gaps (preserves EXACT v202 warehouse AABB & open water at 5.0, 2.0!)
    _buildWeek1Day1SouthLanternDocks() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();

        // Main West & Extended North Stone Quays (carved masonry PBR — covers [-16..0, -25..20], keeping (-5,2) & (-2,2) walkable!)
        const westQuay = new T.Mesh(new T.BoxGeometry(16.0, 1.35, 44.0), pm.stone);
        westQuay.position.set(-8.0, -0.04, -2.0);
        westQuay.receiveShadow = true;
        this.scene.add(westQuay);
        this._registerWalkableZone(-16.0, 0.0, -24.0, 20.0, 0.65, 'west_quay');

        const northQuay = new T.Mesh(new T.BoxGeometry(26.0, 1.35, 13.0), pm.stone);
        northQuay.position.set(11.5, -0.04, -20.5);
        northQuay.receiveShadow = true;
        this.scene.add(northQuay);
        this._registerWalkableZone(-1.5, 24.5, -27.0, -14.0, 0.65, 'north_quay');

        const seaTrim = new T.Mesh(new T.BoxGeometry(16.4, 0.45, 44.4), pm.fortress);
        seaTrim.position.set(-8.0, -0.5, -2.0);
        this.scene.add(seaTrim);

        // Main-Map coastal garden lawn patches & wildflower clusters along the North/West quay
        const lawnMat = new T.MeshStandardMaterial({ color: 0x3F7A28, roughness: 0.88 });
        const lawnW = new T.Mesh(new T.BoxGeometry(9.6, 0.12, 8.2), lawnMat);
        lawnW.position.set(-5.4, 0.62, -9.2);
        const lawnN = new T.Mesh(new T.BoxGeometry(12.8, 0.12, 5.4), lawnMat);
        lawnN.position.set(8.2, 0.62, -19.2);
        this.scene.add(lawnW, lawnN);
        const flowerPalette = [0xFEF08A, 0xFDA4AF, 0xFFFBEB, 0xFDBA74];
        const flGeo = typeof T.DodecahedronGeometry === 'function'
            ? new T.DodecahedronGeometry(0.18, 0)
            : new T.SphereGeometry(0.18, 6, 6);
        const flowerSpots = [[-7.2, -8.2], [-3.4, -10.6], [4.2, -18.8], [10.8, -19.2], [12.8, -16.6], [-2.2, -7.6]];
        for (let fi = 0; fi < flowerSpots.length; fi += 1) {
            const fl = new T.Mesh(flGeo, new T.MeshStandardMaterial({ color: flowerPalette[fi % flowerPalette.length], roughness: 0.6 }));
            fl.position.set(flowerSpots[fi][0], 0.74, flowerSpots[fi][1]);
            this.scene.add(fl);
        }

        // Extended Stepping-stone lit timber pier segments wrapping South -> East -> North!
        // Open harbor water basin at (5.0, 2.0) remains 100% open & non-walkable!
        const pierSegments = [
            { label: 'pier_south_a', minX: -0.5, maxX: 5.5, minZ: 12.6, maxZ: 17.8 },
            { label: 'pier_south_b', minX: 7.1, maxX: 13.5, minZ: 12.6, maxZ: 17.8 },
            { label: 'pier_south_c', minX: 15.1, maxX: 23.8, minZ: 12.2, maxZ: 18.0 },
            { label: 'pier_east_d', minX: 18.6, maxX: 24.2, minZ: 2.2, maxZ: 10.6 },
            { label: 'pier_east_e', minX: 18.6, maxX: 24.2, minZ: -8.6, maxZ: 0.6 },
            { label: 'pier_east_f', minX: 18.6, maxX: 24.2, minZ: -15.4, maxZ: -10.0 }
        ];
        const edgeGlowMat = new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 1.15 });
        for (let i = 0; i < pierSegments.length; i += 1) {
            const seg = pierSegments[i];
            const w = seg.maxX - seg.minX;
            const d = seg.maxZ - seg.minZ;
            const cx = (seg.minX + seg.maxX) * 0.5;
            const cz = (seg.minZ + seg.maxZ) * 0.5;
            const deck = new T.Mesh(new T.BoxGeometry(w, 0.44, d), pm.timber);
            deck.position.set(cx, 0.44, cz);
            deck.receiveShadow = true;
            this.scene.add(deck);
            const trim = new T.Mesh(new T.BoxGeometry(w + 0.08, 0.08, 0.16), edgeGlowMat);
            trim.position.set(cx, 0.68, seg.minZ + 0.12);
            this.scene.add(trim);
            this._registerWalkableZone(seg.minX, seg.maxX, seg.minZ, seg.maxZ, 0.66, seg.label);
        }

        // Pilings & mooring bollards
        const bollardMat = pm.fortress;
        const pilings = [[5.2, 17.6], [7.4, 17.6], [13.2, 17.6], [23.6, 12.6], [23.6, 2.4], [23.6, -8.2]];
        for (let i = 0; i < pilings.length; i += 1) {
            const [px, pz] = pilings[i];
            const pile = new T.Mesh(new T.CylinderGeometry(0.18, 0.22, 2.2, 6), pm.darkTimber);
            pile.position.set(px, -0.35, pz);
            this.scene.add(pile);
            const bol = new T.Mesh(new T.CylinderGeometry(0.16, 0.2, 0.56, 6), bollardMat);
            bol.position.set(px, 0.92, pz);
            this.scene.add(bol);
        }

        // Detailed Architectural Citadel Warehouse (EXACT v202 AABB at -11.5, 3.0, 5.8x7.6!)
        if (typeof pbrApi.buildCitadelWarehouse === 'function') {
            const wh = pbrApi.buildCitadelWarehouse(T, this.pbrTextureSet, { x: -11.5, y: 0.65, z: 3.0 });
            this.scene.add(wh);
        } else {
            const wh = new T.Group();
            wh.position.set(-11.5, 0.65, 3.0);
            const whWalls = new T.Mesh(new T.BoxGeometry(5.8, 3.2, 7.6), pm.stone);
            whWalls.position.set(0, 1.6, 0);
            const whRoof = new T.Mesh(new T.ConeGeometry(5.2, 2.2, 4), pm.roof);
            whRoof.position.set(0, 4.2, 0);
            whRoof.rotation.y = Math.PI / 4;
            wh.add(whWalls, whRoof);
            this.scene.add(wh);
        }
        this._registerBoxCollider(-11.5, 3.0, 5.8, 7.6, 5.5, 'warehouse');

        // Dock Cargo Crane (cleanly clear of spawn & walk lanes)
        const cranePost = new T.Mesh(new T.BoxGeometry(0.55, 5.2, 0.55), pm.darkTimber);
        cranePost.position.set(-2.2, 3.2, 9.2);
        const craneJib = new T.Mesh(new T.BoxGeometry(4.6, 0.4, 0.4), pm.gold);
        craneJib.position.set(-0.2, 5.5, 9.2);
        this.scene.add(cranePost, craneJib);
        this._registerBoxCollider(-2.2, 9.2, 0.9, 0.9, 6.0, 'crane');

        // Stacked Wooden Crates
        const crateSpots = [[-6.5, 7.2, 0.55], [-5.2, 7.2, 0.55], [-5.8, 7.2, 1.55]];
        for (let i = 0; i < crateSpots.length; i += 1) {
            const [cx, cz, cy] = crateSpots[i];
            const cr = new T.Mesh(new T.BoxGeometry(1.1, 1.0, 1.1), pm.timber);
            cr.position.set(cx, 0.65 + cy, cz);
            this.scene.add(cr);
            if (cy < 1.0) this._registerBoxCollider(cx, cz, 1.15, 1.15, 2.6, 'crate_stack');
        }

        // Moored Sailboat bobbing in harbor basin (away from (5.0, 2.0) open splash spot)
        const mooredBoat = new T.Group();
        mooredBoat.position.set(9.2, 0.05, -2.5);
        const hull = new T.Mesh(new T.BoxGeometry(2.2, 0.75, 4.4), pm.timber);
        const mast = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 4.2, 6), pm.darkTimber);
        mast.position.set(0, 2.2, 0);
        const sail = new T.Mesh(new T.ConeGeometry(1.2, 2.8, 3), new T.MeshStandardMaterial({ color: 0xFEF3C7, roughness: 0.7 }));
        sail.position.set(0, 2.4, 0.35);
        mooredBoat.add(hull, mast, sail);
        this.scene.add(mooredBoat);
        this._registerBoxCollider(9.2, -2.5, 2.4, 4.5, 4.0, 'moored_boat');

        // Harbor Watchtower & Beacon Sanctuary Pavilion
        if (typeof pbrApi.buildCitadelTower === 'function') {
            const watch = pbrApi.buildCitadelTower(T, this.pbrTextureSet, { x: 22.8, y: 0.65, z: -24.5, height: 7.4, radius: 1.85, amberFlag: true });
            this.scene.add(watch);
            if (watch.userData && watch.userData.pennant) this.bannerMeshes.push(watch.userData.pennant);
        }
        this._buildBeaconPavilion(this.layout.chapelPos.x, 0.65, this.layout.chapelPos.z);
        this._mountTorchBraziers([
            [-1.2, 0.65, 16.5], [10.5, 0.66, 17.2], [20.5, 0.66, 16.8], [20.5, 0.66, -6.5], [14.0, 0.65, -16.2], [-6.2, 0.65, -12.8]
        ]);
    }

    // DAY 2 (v216 ~2x Expanded): Canal Rapids & Waterfall Gorge — Moving Timber Barges & Animated Foaming Waterfall
    _buildWeek1Day2CanalRapidsGorge() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();

        // West Gorge Bank, Central Sluice Islet, East Mill Bank
        const westBank = new T.Mesh(new T.BoxGeometry(18.0, 1.4, 44.0), pm.stone);
        westBank.position.set(-15.0, -0.05, -2.0);
        this.scene.add(westBank);
        this._registerWalkableZone(-24.0, -6.0, -24.0, 20.0, 0.65, 'west_gorge_bank');

        const centerIslet = new T.Mesh(new T.BoxGeometry(6.8, 1.4, 15.0), pm.mossy);
        centerIslet.position.set(0.0, -0.05, 0.0);
        this.scene.add(centerIslet);
        this._registerWalkableZone(-3.4, 3.4, -7.5, 7.5, 0.65, 'central_sluice_islet');

        const eastBank = new T.Mesh(new T.BoxGeometry(18.0, 1.4, 44.0), pm.stone);
        eastBank.position.set(15.0, -0.05, -2.0);
        this.scene.add(eastBank);
        this._registerWalkableZone(6.0, 24.0, -24.0, 20.0, 0.65, 'east_mill_bank');

        // Animated Foaming Waterfall, Rapids & Rising Mist Spray pouring down the North Gorge!
        if (typeof pbrApi.buildAnimatedWaterfallSetPiece === 'function') {
            this.waterfallSetPiece = pbrApi.buildAnimatedWaterfallSetPiece(T, this.pbrTextureSet, {
                x: 0.0,
                y: 0.0,
                z: -22.5,
                width: 7.4,
                height: 9.2,
                rapidsLength: 40.0,
                graphicsMode: this.graphicsMode
            });
            this.scene.add(this.waterfallSetPiece.group);
            this.waterfallMesh = this.waterfallSetPiece.group;
        }
        this._registerBoxCollider(0.0, -23.5, 11.5, 2.8, 9.0, 'gorge_waterfall_dam');

        // Flanking Rocky Cliff Outcrops & Mill Buildings
        if (typeof pbrApi.buildCitadelWarehouse === 'function') {
            const millW = pbrApi.buildCitadelWarehouse(T, this.pbrTextureSet, { x: -20.5, y: 0.65, z: -13.5 });
            millW.scale.set(0.8, 0.94, 0.72);
            this.scene.add(millW);
        }
        this._registerBoxCollider(-20.5, -13.5, 4.6, 5.6, 5.8, 'mill_house_west');

        if (typeof pbrApi.buildCitadelTower === 'function') {
            const millTower = pbrApi.buildCitadelTower(T, this.pbrTextureSet, { x: 20.5, y: 0.65, z: 8.5, height: 7.2, radius: 1.9, amberFlag: false });
            this.scene.add(millTower);
            if (millTower.userData && millTower.userData.pennant) this.bannerMeshes.push(millTower.userData.pennant);
        }
        this._registerBoxCollider(20.5, 8.5, 4.2, 4.2, 7.8, 'mill_tower_east');

        if (typeof pbrApi.buildRockyCliffOutcrop === 'function') {
            this.scene.add(pbrApi.buildRockyCliffOutcrop(T, this.pbrTextureSet, { x: -21.2, y: 0.4, z: 8.2, scale: 1.05 }));
        }
        this._registerBoxCollider(-21.2, 8.2, 3.4, 3.4, 5.2, 'gorge_cliff_w');

        // 2 Moving & Bobbing Timber Ferry Barges across the West & East Rapids Channels!
        const makeBarge = (id, baseX, baseZ, ampX, ampZ, phase) => {
            const bg = new T.Group();
            const deck = new T.Mesh(new T.BoxGeometry(3.6, 0.36, 4.0), pm.timber);
            const railL = new T.Mesh(new T.BoxGeometry(0.18, 0.42, 3.8), pm.darkTimber);
            railL.position.set(-1.65, 0.28, 0);
            const railR = new T.Mesh(new T.BoxGeometry(0.18, 0.42, 3.8), pm.darkTimber);
            railR.position.set(1.65, 0.28, 0);
            const lantern = new T.Mesh(new T.SphereGeometry(0.22, 8, 8), pm.warmWin);
            lantern.position.set(0, 0.55, 1.75);
            bg.add(deck, railL, railR, lantern);
            bg.position.set(baseX, 0.46, baseZ);
            this.scene.add(bg);
            this.dynamicPlatforms.push({
                id,
                type: 'moving_barge',
                mesh: bg,
                baseX,
                baseY: 0.64,
                baseZ,
                x: baseX,
                y: 0.64,
                z: baseZ,
                prevX: baseX,
                prevY: 0.64,
                prevZ: baseZ,
                w: 3.6,
                d: 4.0,
                ampX,
                ampZ,
                speed: 1.12,
                phase,
                active: true
            });
        };
        makeBarge('barge_west', -4.7, 2.0, 0.85, 1.4, 0.0);
        makeBarge('barge_east', 4.7, -2.5, 0.85, 1.4, Math.PI * 0.7);

        // Sluice-Gate Switch on Central Islet
        const swMesh = new T.Mesh(
            new T.CylinderGeometry(0.72, 0.84, 0.24, 10),
            new T.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0284C7, emissiveIntensity: 1.3 })
        );
        swMesh.position.set(0.0, 0.76, 4.8);
        this.scene.add(swMesh);
        this.sluiceGateSwitch = { x: 0.0, y: 0.65, z: 4.8, radius: 1.55, mesh: swMesh, triggered: false };

        this._buildBeaconPavilion(this.layout.chapelPos.x, 0.65, this.layout.chapelPos.z);
        this._mountTorchBraziers([
            [-8.5, 0.65, 12.2], [-2.5, 0.65, 5.8], [2.5, 0.65, -5.6], [8.5, 0.65, -2.2], [8.5, 0.65, -14.5]
        ]);
    }

    // DAY 3 (v216 ~2x Expanded): Cargo Yard & Crane Towers — Vertical Crate Parkour & Rising Crane-Lift Platform
    _buildWeek1Day3CargoYardCranes() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();

        // Lower Cargo Quay & Lower East Yard
        const lowerYard = new T.Mesh(new T.BoxGeometry(28.0, 1.35, 15.0), pm.stone);
        lowerYard.position.set(-10.0, -0.04, 13.5);
        this.scene.add(lowerYard);
        this._registerWalkableZone(-24.0, 4.0, 6.0, 21.0, 0.65, 'cargo_lower_yard');

        const eastLowerPad = new T.Mesh(new T.BoxGeometry(12.0, 1.35, 12.0), pm.stone);
        eastLowerPad.position.set(16.0, -0.04, 5.0);
        this.scene.add(eastLowerPad);
        this._registerWalkableZone(10.0, 22.0, -1.0, 11.0, 0.65, 'crane_lower_pad');

        // Tiered Wooden Cargo Crate Parkour Steps (walkable elevated tops!)
        const step1 = new T.Mesh(new T.BoxGeometry(6.0, 1.45, 7.0), pm.timber);
        step1.position.set(-13.0, 0.72, 4.5);
        this.scene.add(step1);
        this._registerWalkableZone(-16.0, -10.0, 1.0, 8.0, 1.45, 'crate_step_1');

        const tierDeck = new T.Mesh(new T.BoxGeometry(10.0, 2.25, 10.0), pm.timber);
        tierDeck.position.set(-9.0, 1.12, -4.0);
        this.scene.add(tierDeck);
        this._registerWalkableZone(-14.0, -4.0, -9.0, 1.0, 2.25, 'crate_tier_deck');

        // Long Elevated Timber Catwalk with support pilings
        const catwalk = new T.Mesh(new T.BoxGeometry(18.5, 0.42, 5.6), pm.timber);
        catwalk.position.set(5.25, 2.84, -1.5);
        this.scene.add(catwalk);
        for (const px of [-2.0, 5.0, 12.5]) {
            const p = new T.Mesh(new T.CylinderGeometry(0.24, 0.28, 3.0, 6), pm.darkTimber);
            p.position.set(px, 1.35, -1.5);
            this.scene.add(p);
        }
        this._registerWalkableZone(-4.0, 14.5, -4.3, 1.3, 3.05, 'catwalk_east');

        // High Crane Tower Overlook Platform (y = 4.2)
        const upperOverlook = new T.Mesh(new T.BoxGeometry(12.5, 4.2, 14.0), pm.fortress);
        upperOverlook.position.set(17.25, 2.1, -17.0);
        const upperDeck = new T.Mesh(new T.BoxGeometry(12.7, 0.28, 14.2), pm.timber);
        upperDeck.position.set(17.25, 4.1, -17.0);
        this.scene.add(upperOverlook, upperDeck);
        this._registerWalkableZone(11.0, 23.5, -24.0, -10.0, 4.2, 'crane_upper_overlook');

        // Rising/Lowering Crane-Lift Platform bridging Catwalk (y=3.05) <-> High Overlook (y=4.2)!
        const liftGroup = new T.Group();
        const liftDeck = new T.Mesh(new T.BoxGeometry(4.0, 0.34, 6.0), pm.gold);
        const cable1 = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 4.8, 5), pm.darkTimber);
        cable1.position.set(-1.6, 2.4, -2.4);
        const cable2 = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 4.8, 5), pm.darkTimber);
        cable2.position.set(1.6, 2.4, 2.4);
        liftGroup.add(liftDeck, cable1, cable2);
        liftGroup.position.set(15.5, 3.55, -6.5);
        this.scene.add(liftGroup);
        this.dynamicPlatforms.push({
            id: 'crane_lift_1',
            type: 'crane_lift',
            mesh: liftGroup,
            baseX: 15.5,
            baseY: 3.55,
            baseZ: -6.5,
            x: 15.5,
            y: 3.55,
            z: -6.5,
            prevX: 15.5,
            prevY: 3.55,
            prevZ: -6.5,
            w: 4.0,
            d: 6.0,
            ampY: 0.78,
            speed: 1.25,
            phase: 0.0,
            active: true
        });

        // Harbor Cargo Warehouse + Dual Crane Towers
        if (typeof pbrApi.buildCitadelWarehouse === 'function') {
            const wh = pbrApi.buildCitadelWarehouse(T, this.pbrTextureSet, { x: -20.5, y: 0.65, z: 9.5 });
            wh.scale.set(0.82, 0.92, 0.72);
            this.scene.add(wh);
        }
        this._registerBoxCollider(-20.5, 9.5, 4.8, 5.5, 5.5, 'cargo_warehouse_w');

        const mkCrane = (cx, cy, cz, height) => {
            const cg = new T.Group();
            const mast = new T.Mesh(new T.BoxGeometry(1.1, height, 1.1), pm.darkTimber);
            mast.position.set(0, height * 0.5, 0);
            const boom = new T.Mesh(new T.BoxGeometry(6.8, 0.55, 0.65), pm.gold);
            boom.position.set(1.8, height - 0.5, 0);
            cg.add(mast, boom);
            cg.position.set(cx, cy, cz);
            this.scene.add(cg);
        };
        mkCrane(-2.0, 0.65, 14.8, 6.2);
        this._registerBoxCollider(-2.0, 14.8, 1.6, 1.6, 7.5, 'crane_tower_a');
        mkCrane(21.6, 4.2, -21.8, 6.4);
        this._registerBoxCollider(21.6, -21.8, 2.2, 2.2, 11.0, 'crane_tower_b');

        const seCrate = new T.Mesh(new T.BoxGeometry(2.8, 2.2, 2.8), pm.timber);
        seCrate.position.set(18.5, 1.75, 6.5);
        this.scene.add(seCrate);
        this._registerBoxCollider(18.5, 6.5, 2.8, 2.8, 3.5, 'cargo_stack_se');

        this._buildBeaconPavilion(this.layout.chapelPos.x, 0.65, this.layout.chapelPos.z);
        this._mountTorchBraziers([
            [-11.6, 0.65, 18.4], [-9.5, 2.25, 0.2], [5.0, 3.05, 0.8], [13.5, 4.2, -12.4], [21.2, 4.2, -12.6]
        ]);
    }

    // DAY 4 (v216 ~2x Expanded): Citadel Battlements — Crenellated Fortress Ramparts & Timed Wind Gusts
    _buildWeek1Day4CitadelBattlements() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();

        // Lower Citadel Courtyard
        const court = new T.Mesh(new T.BoxGeometry(24.0, 1.35, 11.0), pm.stone);
        court.position.set(0.0, -0.04, 15.5);
        this.scene.add(court);
        this._registerWalkableZone(-12.0, 12.0, 10.0, 21.0, 0.65, 'citadel_courtyard');

        // Wide Stone Stairway ascending to West Ramparts
        const stairBase = new T.Mesh(new T.BoxGeometry(8.0, 2.1, 7.0), pm.fortress);
        stairBase.position.set(-16.0, 0.7, 12.5);
        const stairTop = new T.Mesh(new T.BoxGeometry(8.2, 0.35, 7.2), pm.stone);
        stairTop.position.set(-16.0, 1.65, 12.5);
        this.scene.add(stairBase, stairTop);
        this._registerWalkableZone(-20.0, -12.0, 9.0, 16.0, 1.75, 'south_west_stair');

        // Crenellated Fortress Rampart Walls (West, North, East Bastion at y = 2.8)
        if (typeof pbrApi.buildBattlementWall === 'function') {
            this.scene.add(pbrApi.buildBattlementWall(T, this.pbrTextureSet, { x: -18.0, y: 0, z: -6.0, length: 32.0, height: 2.75, thickness: 8.0, rotationY: Math.PI / 2 }));
            this.scene.add(pbrApi.buildBattlementWall(T, this.pbrTextureSet, { x: 0.0, y: 0, z: -18.0, length: 44.0, height: 2.75, thickness: 8.0, rotationY: 0 }));
            this.scene.add(pbrApi.buildBattlementWall(T, this.pbrTextureSet, { x: 18.0, y: 0, z: -9.0, length: 26.0, height: 2.75, thickness: 8.0, rotationY: -Math.PI / 2 }));
        } else {
            const wWall = new T.Mesh(new T.BoxGeometry(8.0, 2.8, 32.0), pm.fortress);
            wWall.position.set(-18.0, 1.4, -6.0);
            const nWall = new T.Mesh(new T.BoxGeometry(44.0, 2.8, 8.0), pm.fortress);
            nWall.position.set(0.0, 1.4, -18.0);
            const eWall = new T.Mesh(new T.BoxGeometry(8.0, 2.8, 26.0), pm.fortress);
            eWall.position.set(18.0, 1.4, -9.0);
            this.scene.add(wWall, nWall, eWall);
        }
        this._registerWalkableZone(-22.0, -14.0, -22.0, 10.0, 2.8, 'west_rampart_wall');
        this._registerWalkableZone(-22.0, 22.0, -22.0, -14.0, 2.8, 'north_rampart_wall');
        this._registerWalkableZone(14.0, 22.0, -22.0, 4.0, 2.8, 'east_bastion_deck');

        // 3 Flanking Crenellated Watchtowers + Central Keep + East Gate Pillar
        const towerSpecs = [
            { x: -23.6, z: 9.5, label: 'tower_sw_spire', amber: true },
            { x: -23.6, z: -23.5, label: 'tower_nw_spire', amber: false },
            { x: 23.6, z: -23.5, label: 'tower_ne_spire', amber: true }
        ];
        for (let i = 0; i < towerSpecs.length; i += 1) {
            const ts = towerSpecs[i];
            if (typeof pbrApi.buildCitadelTower === 'function') {
                const tw = pbrApi.buildCitadelTower(T, this.pbrTextureSet, { x: ts.x, y: 0, z: ts.z, height: 9.0, radius: 1.65, amberFlag: ts.amber });
                this.scene.add(tw);
                if (tw.userData && tw.userData.pennant) this.bannerMeshes.push(tw.userData.pennant);
            }
            this._registerBoxCollider(ts.x, ts.z, 2.8, 2.8, 10.5, ts.label);
        }
        const gatePillar = new T.Mesh(new T.BoxGeometry(2.6, 5.4, 2.6), pm.fortress);
        gatePillar.position.set(14.5, 2.7, 11.5);
        this.scene.add(gatePillar);
        this._registerBoxCollider(14.5, 11.5, 2.6, 2.6, 6.2, 'gate_pillar_e');

        // Central Citadel Keep Sanctuary
        this._buildBeaconPavilion(0.0, 0.65, -2.0);
        this._registerBoxCollider(0.0, -2.0, 6.0, 5.0, 8.0, 'citadel_keep_center');

        // 2 Timed Crosswind Gust Corridors across the upper battlements!
        const makeGustZone = (id, minX, maxX, minZ, maxZ, dirX, dirZ, phase) => {
            const cx = (minX + maxX) * 0.5;
            const cz = (minZ + maxZ) * 0.5;
            const ribbonMat = new T.MeshStandardMaterial({
                color: 0xBAE6FD,
                emissive: 0x38BDF8,
                emissiveIntensity: 0.9,
                transparent: true,
                opacity: 0.25,
                side: T.DoubleSide
            });
            const ribbon = new T.Mesh(new T.BoxGeometry(maxX - minX, 1.35, maxZ - minZ), ribbonMat);
            ribbon.position.set(cx, 3.65, cz);
            this.scene.add(ribbon);
            this.windGustZones.push({
                id, minX, maxX, minZ, maxZ, minY: 2.3, dirX, dirZ,
                force: 6.8, cycleSec: 6.4, activeStart: 4.2, phase,
                active: false, intensity: 0, mesh: ribbon
            });
        };
        makeGustZone('gust_west', -21.5, -14.5, -11.0, -3.0, 1, 0, 0.0);
        makeGustZone('gust_north', -7.5, 7.5, -21.5, -14.5, 0, 1, 2.6);

        this._mountTorchBraziers([
            [-9.5, 0.65, 18.4], [9.5, 0.65, 18.4], [-20.5, 2.8, 6.8],
            [-20.5, 2.8, -14.8], [0.0, 2.8, -20.6], [20.5, 2.8, -14.8]
        ]);
    }

    // DAY 5 (v216 ~2x Expanded): Sunken Floodgate Plaza — Tidal Stepping Stones & Open Obelisk Courtyard (100% Unobstructed!)
    _buildWeek1Day5SunkenFloodgatePlaza() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();

        // South Floodgate Entry Terrace
        const southTerrace = new T.Mesh(new T.BoxGeometry(36.0, 1.35, 9.0), pm.stone);
        southTerrace.position.set(0.0, -0.04, 16.5);
        this.scene.add(southTerrace);
        this._registerWalkableZone(-18.0, 18.0, 12.0, 21.0, 0.65, 'south_floodgate_terrace');

        // Central Ancient Obelisk Courtyard
        const centralPlaza = new T.Mesh(new T.BoxGeometry(15.0, 1.35, 14.0), pm.mossy);
        centralPlaza.position.set(0.0, -0.04, 0.0);
        this.scene.add(centralPlaza);
        this._registerWalkableZone(-7.5, 7.5, -7.0, 7.0, 0.65, 'obelisk_central_plaza');

        // 3 Open Courtyard Brazier Sanctuaries (West, East, North — 100% clear of all colliders!)
        const westSanct = new T.Mesh(new T.BoxGeometry(9.0, 1.35, 10.0), pm.mossy);
        westSanct.position.set(-18.5, -0.04, 0.0);
        this.scene.add(westSanct);
        this._registerWalkableZone(-23.0, -14.0, -5.0, 5.0, 0.65, 'west_brazier_sanctuary');

        const eastSanct = new T.Mesh(new T.BoxGeometry(9.0, 1.35, 10.0), pm.mossy);
        eastSanct.position.set(18.5, -0.04, 0.0);
        this.scene.add(eastSanct);
        this._registerWalkableZone(14.0, 23.0, -5.0, 5.0, 0.65, 'east_brazier_sanctuary');

        const northCourt = new T.Mesh(new T.BoxGeometry(18.0, 1.35, 9.0), pm.mossy);
        northCourt.position.set(0.0, -0.04, -18.5);
        this.scene.add(northCourt);
        this._registerWalkableZone(-9.0, 9.0, -23.0, -14.0, 0.65, 'north_shrine_court');

        // Ancient Stone Obelisk Monument Centerpiece at (0, 0)
        if (typeof pbrApi.buildObeliskMonument === 'function') {
            this.scene.add(pbrApi.buildObeliskMonument(T, this.pbrTextureSet, { x: 0.0, y: 0.65, z: 0.0 }));
        } else {
            const ob = new T.Mesh(new T.CylinderGeometry(0.45, 0.85, 6.2, 4), pm.mossy);
            ob.position.set(0.0, 3.75, 0.0);
            this.scene.add(ob);
        }
        this._registerBoxCollider(0.0, 0.0, 2.3, 2.3, 8.0, 'obelisk_plinth');

        // 4 Outer Corner Floodgate Towers framing the open basin
        const corners = [
            [-21.8, 17.6, 'floodgate_tower_sw', true],
            [21.8, 17.6, 'floodgate_tower_se', false],
            [-21.8, -19.2, 'floodgate_tower_nw', false],
            [21.8, -19.2, 'floodgate_tower_ne', true]
        ];
        for (let i = 0; i < corners.length; i += 1) {
            const [cx, cz, label, amber] = corners[i];
            if (typeof pbrApi.buildCitadelTower === 'function') {
                const tw = pbrApi.buildCitadelTower(T, this.pbrTextureSet, { x: cx, y: 0, z: cz, height: 7.8, radius: 1.55, amberFlag: amber });
                this.scene.add(tw);
                if (tw.userData && tw.userData.pennant) this.bannerMeshes.push(tw.userData.pennant);
            }
            this._registerBoxCollider(cx, cz, 2.8, 2.8, 9.0, label);
        }

        // 12 Rising & Sinking Tidal Stepping Stones bridging the expanded sunken plaza channels!
        const tidalCoords = [
            [-1.6, 8.5, 0.0], [1.6, 10.5, Math.PI * 0.65],
            [-9.2, -1.5, 0.3], [-12.2, 1.5, 0.3 + Math.PI * 0.65],
            [9.2, -1.5, 0.8], [12.2, 1.5, 0.8 + Math.PI * 0.65],
            [-1.6, -8.8, 1.2], [1.6, -11.5, 1.2 + Math.PI * 0.65],
            [-1.6, 10.5, 0.6], [1.6, 8.5, 1.5],
            [-12.2, -1.5, 1.1], [12.2, -1.5, 1.8]
        ];
        for (let i = 0; i < tidalCoords.length; i += 1) {
            const [tx, tz, phase] = tidalCoords[i];
            const stoneMat = new T.MeshStandardMaterial({
                color: 0x94A3B8,
                emissive: 0x0EA5E9,
                emissiveIntensity: 0.35,
                roughness: 0.72
            });
            const pad = new T.Mesh(new T.BoxGeometry(3.2, 0.55, 3.2), stoneMat);
            pad.position.set(tx, 0.38, tz);
            this.scene.add(pad);
            this.dynamicPlatforms.push({
                id: `tidal_stone_${i}`,
                type: 'tidal_stone',
                mesh: pad,
                baseX: tx,
                baseY: 0.65,
                baseZ: tz,
                x: tx,
                y: 0.65,
                z: tz,
                prevX: tx,
                prevY: 0.65,
                prevZ: tz,
                w: 3.2,
                d: 3.2,
                speed: 1.15,
                phase,
                active: true
            });
        }

        this._mountTorchBraziers([
            [-6.0, 0.65, 5.5], [6.0, 0.65, 5.5], [-6.0, 0.65, -5.5], [6.0, 0.65, -5.5],
            [-21.2, 0.65, -3.5], [21.2, 0.65, -3.5], [-7.2, 0.65, -21.2], [7.2, 0.65, -21.2]
        ]);
    }

    // DAY 6 (v216 ~2x Expanded): Cliffside Belltower Ascent — Switchbacks, Bounce Pads & Crumbling Ledges
    _buildWeek1Day6CliffsideBelltower() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();

        // 4 Sculpted Ascending Cliff Tiers
        const tBase = new T.Mesh(new T.BoxGeometry(25.0, 1.35, 9.0), pm.stone);
        tBase.position.set(-4.5, -0.04, 16.5);
        this.scene.add(tBase);
        this._registerWalkableZone(-17.0, 8.0, 12.0, 21.0, 0.65, 'cliff_base_landing');

        const tMidW = new T.Mesh(new T.BoxGeometry(12.0, 3.0, 11.0), pm.cliff);
        tMidW.position.set(-16.0, 1.1, 3.5);
        const tMidWTop = new T.Mesh(new T.BoxGeometry(12.2, 0.28, 11.2), pm.mossy);
        tMidWTop.position.set(-16.0, 2.52, 3.5);
        this.scene.add(tMidW, tMidWTop);
        this._registerWalkableZone(-22.0, -10.0, -2.0, 9.0, 2.6, 'cliff_mid_west');

        const tMidE = new T.Mesh(new T.BoxGeometry(12.0, 3.6, 13.0), pm.cliff);
        tMidE.position.set(16.0, 1.4, -4.5);
        const tMidETop = new T.Mesh(new T.BoxGeometry(12.2, 0.28, 13.2), pm.mossy);
        tMidETop.position.set(16.0, 3.12, -4.5);
        this.scene.add(tMidE, tMidETop);
        this._registerWalkableZone(10.0, 22.0, -11.0, 2.0, 3.2, 'cliff_mid_east');

        const tSummit = new T.Mesh(new T.BoxGeometry(22.0, 5.0, 9.0), pm.cliff);
        tSummit.position.set(0.0, 2.1, -19.5);
        const tSummitTop = new T.Mesh(new T.BoxGeometry(22.2, 0.3, 9.2), pm.stone);
        tSummitTop.position.set(0.0, 4.5, -19.5);
        this.scene.add(tSummit, tSummitTop);
        this._registerWalkableZone(-11.0, 11.0, -24.0, -15.0, 4.6, 'belltower_summit');

        // Sculpted Rocky Cliff Outcrops framing the ascent
        const outcrops = [
            [-24.2, 3.5, 1.2, 'cliff_outcrop_w'],
            [24.2, -4.5, 1.25, 'cliff_outcrop_e'],
            [-17.5, -19.5, 1.3, 'cliff_outcrop_nw'],
            [17.5, -19.5, 1.3, 'cliff_outcrop_ne']
        ];
        for (let i = 0; i < outcrops.length; i += 1) {
            const [ox, oz, sc, label] = outcrops[i];
            if (typeof pbrApi.buildRockyCliffOutcrop === 'function') {
                this.scene.add(pbrApi.buildRockyCliffOutcrop(T, this.pbrTextureSet, { x: ox, y: 0.4, z: oz, scale: sc, rotationY: i * 1.1 }));
            }
            this._registerBoxCollider(ox, oz, 2.8, 3.0, 8.5, label);
        }

        // Harbor Belltower Spire crowning the summit
        if (typeof pbrApi.buildCitadelTower === 'function') {
            const bellTower = pbrApi.buildCitadelTower(T, this.pbrTextureSet, { x: 0.0, y: 4.6, z: -24.5, height: 9.0, radius: 2.1, amberFlag: true });
            this.scene.add(bellTower);
            if (bellTower.userData && bellTower.userData.pennant) this.bannerMeshes.push(bellTower.userData.pennant);
        } else {
            this._buildBeaconPavilion(0.0, 4.6, -24.5);
        }
        this._registerBoxCollider(0.0, -24.5, 4.4, 4.0, 14.5, 'belltower_spire');

        // 2 Springy Bounce Pads launching player up cliff tiers!
        const makeBouncePad = (id, bx, by, bz, launchVy) => {
            const padGroup = new T.Group();
            const base = new T.Mesh(new T.CylinderGeometry(1.15, 1.32, 0.24, 12), pm.fortress);
            const coil = new T.Mesh(
                new T.TorusGeometry(0.9, 0.14, 8, 20),
                new T.MeshStandardMaterial({ color: 0x2DD4BF, emissive: 0x14B8A6, emissiveIntensity: 1.5 })
            );
            coil.rotation.x = Math.PI / 2;
            coil.position.set(0, 0.22, 0);
            padGroup.add(base, coil);
            padGroup.position.set(bx, by + 0.1, bz);
            this.scene.add(padGroup);
            this.bouncePads.push({ id, x: bx, y: by, z: bz, radius: 1.45, launchVy, cooldown: 0, mesh: padGroup });
        };
        makeBouncePad('bounce_1', -12.8, 0.65, 13.0, 12.6);
        makeBouncePad('bounce_2', 12.0, 3.2, -9.8, 12.2);

        // 5 Temporary Crumbling Stone Ledges spanning Mid-West -> Mid-East Gorge!
        const crumbSpecs = [
            [-7.6, 2.75, 1.4],
            [-3.8, 2.85, 0.2],
            [0.0, 2.95, -1.0],
            [3.8, 3.05, -2.2],
            [7.6, 3.15, -3.4]
        ];
        for (let i = 0; i < crumbSpecs.length; i += 1) {
            const [cx, cy, cz] = crumbSpecs[i];
            const cMat = new T.MeshStandardMaterial({ color: 0x94A3B8, emissive: 0xF59E0B, emissiveIntensity: 0.12, roughness: 0.88 });
            const ledge = new T.Mesh(new T.BoxGeometry(3.4, 0.42, 3.0), cMat);
            ledge.position.set(cx, cy - 0.18, cz);
            this.scene.add(ledge);
            this.dynamicPlatforms.push({
                id: `crumbling_ledge_${i}`,
                type: 'crumbling_ledge',
                mesh: ledge,
                baseX: cx,
                baseY: cy,
                baseZ: cz,
                x: cx,
                y: cy,
                z: cz,
                prevX: cx,
                prevY: cy,
                prevZ: cz,
                w: 3.4,
                d: 3.0,
                state: 'solid',
                timer: 0,
                active: true
            });
        }

        this._mountTorchBraziers([
            [-14.2, 0.65, 18.2], [-20.2, 2.6, 6.8], [20.2, 3.2, -0.6], [-8.5, 4.6, -16.2], [8.5, 4.6, -16.2]
        ]);
    }

    // -------------------------------------------------------------------------
    // BIOME 2: open_sea_voyage — Day 7 Citadel Channel + Week 2 Days 11–14 Sea Courses
    // -------------------------------------------------------------------------
    _buildOpenSeaVoyageBiome() {
        const variant = this.dayVariant || 'great_harbor_bridge_channel';
        if (variant === 'driftwood_channel_slalom') {
            this._buildWeek2Day11DriftwoodChannelSlalom();
        } else if (variant === 'tidal_sea_arch_passage') {
            this._buildWeek2Day12TidalSeaArchPassage();
        } else if (variant === 'storm_lantern_supply_run') {
            this._buildWeek2Day13StormLanternSupplyRun();
        } else if (variant === 'fogbound_lighthouse_rescue') {
            this._buildWeek2Day14FogboundLighthouseRescue();
        } else {
            this._buildWeek1Day7HarborBridgeChannel();
        }
    }

    // DAY 7 (v216 ~2x Expanded): Great Harbor Bridge & Sea Channel (preserves EXACT v202 Sea Stack 0 at -17.5, 6.0 & v215 clear LOS!)
    _buildWeek1Day7HarborBridgeChannel() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        const rockMat = pm.cliff;
        const sandMat = new T.MeshStandardMaterial({ color: 0xFDE68A, roughness: 0.92, flatShading: true });
        const pierMat = pm.timber;

        // Starter wooden launch dock moored cleanly on the port-stern side of spawn (v215 clear LOS!)
        const startDock = new T.Mesh(new T.BoxGeometry(7.2, 0.55, 4.2), pierMat);
        startDock.position.set(-7.2, 0.25, 22.0);
        this.scene.add(startDock);
        this._registerBoxCollider(-7.2, 22.0, 7.2, 4.2, 1.6, 'start_dock');

        // Expanded North Lighthouse Islet & Dock
        const lhIsland = new T.Mesh(new T.BoxGeometry(12.5, 1.4, 8.2), sandMat);
        lhIsland.position.set(0, 0.0, -31.5);
        this.scene.add(lhIsland);
        this._registerBoxCollider(0, -31.5, 12.5, 8.2, 8.0, 'lighthouse_islet');
        const lhDock = new T.Mesh(new T.BoxGeometry(5.5, 0.5, 4.2), pierMat);
        lhDock.position.set(0, 0.22, -26.8);
        this.scene.add(lhDock);
        this._registerBoxCollider(0, -26.8, 5.5, 4.2, 4.0, 'lighthouse_dock');
        this._buildBeaconPavilion(0, 0.7, -31.8);

        // Elongated rocky sea-stacks framing the expanded navigable sea channel (preserves EXACT v202 Sea Stack 0 at -17.5, 6.0!)
        const stacks = [
            [-17.5, 6.0, 6.2, 7.5], [-23.5, -18.5, 5.8, 8.6],
            [24.5, -6.5, 6.8, 9.2], [23.0, 12.5, 5.4, 6.4],
            [-27.0, -6.5, 4.8, 7.2], [25.5, -20.5, 5.4, 7.6],
            [-9.0, -14.5, 3.8, 5.8], [9.5, -12.5, 3.8, 5.8]
        ];
        for (let i = 0; i < stacks.length; i += 1) {
            const [sx, sz, rad, h] = stacks[i];
            const stack = new T.Mesh(new T.ConeGeometry(rad * 0.72, h, 7), rockMat);
            stack.position.set(sx, h * 0.4 - 0.5, sz);
            this.scene.add(stack);
            const sandBar = new T.Mesh(new T.BoxGeometry(rad * 1.4, 0.65, rad * 1.1), sandMat);
            sandBar.position.set(sx, -0.15, sz);
            this.scene.add(sandBar);
            this._registerBoxCollider(sx, sz, rad * 1.3, rad * 1.05, h + 1, `sea_stack_${i}`);
        }

        // Day 7 Finale Enhancement: Illuminated Harbor Citadel Skyline cleanly framing the North horizon
        // behind the Lighthouse Islet & 5 Wind-Boost Rings (v215: zero masonry obstructing spawn camera!)
        if (this.layout.day === 7) {
            if (typeof pbrApi.buildCitadelSkylineBackdrop === 'function') {
                this.citadelSkylineGroup = pbrApi.buildCitadelSkylineBackdrop(T, this.pbrTextureSet, { x: 0, y: 0, z: -38.5 });
                this.scene.add(this.citadelSkylineGroup);
            }
            const ringCoords = [[0.0, 10.5], [-10.0, 2.0], [10.0, 2.0], [-12.0, -13.5], [12.0, -13.5]];
            for (let i = 0; i < ringCoords.length; i += 1) {
                const [rx, rz] = ringCoords[i];
                const ring = new T.Mesh(
                    new T.TorusGeometry(2.2, 0.16, 8, 24),
                    new T.MeshStandardMaterial({ color: 0x7DD3FC, emissive: 0x0EA5E9, emissiveIntensity: 1.65, transparent: true, opacity: 0.85 })
                );
                ring.position.set(rx, 2.35, rz);
                this.scene.add(ring);
                this.windBoostRings.push({ x: rx, z: rz, radius: 2.6, cooldown: 0, mesh: ring });
            }
            this._mountTorchBraziers([[-10.2, 0.55, 22.0], [-4.2, 0.55, 22.0], [-4.8, 0.7, -29.0], [4.8, 0.7, -29.0]]);
        }

        // Floating Channel Buoys lining the extended sea route
        const buoyRed = new T.MeshStandardMaterial({ color: 0xEF4444, roughness: 0.5 });
        const buoyWhite = new T.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.5 });
        const buoys = [[-8.0, 12.0], [8.0, 12.0], [-13.0, -1.0], [13.0, -1.0], [-11.5, -18.0], [11.5, -18.0]];
        for (let i = 0; i < buoys.length; i += 1) {
            const [bx, bz] = buoys[i];
            const bBase = new T.Mesh(new T.CylinderGeometry(0.55, 0.75, 0.9, 8), i % 2 === 0 ? buoyRed : buoyWhite);
            bBase.position.set(bx, 0.15, bz);
            const bTop = new T.Mesh(new T.ConeGeometry(0.45, 0.9, 6), i % 2 === 0 ? buoyWhite : buoyRed);
            bTop.position.set(bx, 1.0, bz);
            this.scene.add(bBase, bTop);
        }
    }

    // DAY 11 (v216 ~2x Expanded): Driftwood Channel Slalom
    _buildWeek2Day11DriftwoodChannelSlalom() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        const sandMat = new T.MeshStandardMaterial({ color: 0xFDE68A, roughness: 0.9, flatShading: true });

        const startDock = new T.Mesh(new T.BoxGeometry(9.0, 0.55, 4.2), pm.timber);
        startDock.position.set(-7.5, 0.25, 23.0);
        this.scene.add(startDock);
        this._registerBoxCollider(-7.5, 23.0, 9.0, 4.2, 1.5, 'slalom_start_dock');

        const northIslet = new T.Mesh(new T.BoxGeometry(10.0, 1.4, 6.5), sandMat);
        northIslet.position.set(0, 0.0, -31.0);
        this.scene.add(northIslet);
        this._registerBoxCollider(0, -31.0, 10.0, 6.5, 8.0, 'slalom_north_islet');
        this._buildBeaconPavilion(0, 0.7, -31.2);

        const stacks = [[-26.5, 12.0, 5.4, 7.8], [26.5, 12.0, 5.4, 7.4], [-26.8, -12.0, 5.8, 8.6], [26.8, -12.0, 5.8, 8.2]];
        for (let i = 0; i < stacks.length; i += 1) {
            const [sx, sz, rad, h] = stacks[i];
            if (typeof pbrApi.buildRockyCliffOutcrop === 'function') {
                this.scene.add(pbrApi.buildRockyCliffOutcrop(T, this.pbrTextureSet, { x: sx, y: -0.4, z: sz, scale: rad * 0.28, rotationY: i * 1.3 }));
            } else {
                const st = new T.Mesh(new T.ConeGeometry(rad * 0.7, h, 7), pm.cliff);
                st.position.set(sx, h * 0.4 - 0.5, sz);
                this.scene.add(st);
            }
            this._registerBoxCollider(sx, sz, rad * 1.1, rad * 1.0, h, `slalom_stack_${i}`);
        }

        const redMat = new T.MeshStandardMaterial({ color: 0xEF4444, roughness: 0.45 });
        const goldMat = new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 0.75 });
        const slalomBuoys = [
            [-20.5, 11.5], [5.5, 11.5],
            [-6.5, -2.0], [21.5, -2.0],
            [-16.5, -16.5], [7.5, -16.5]
        ];
        for (let i = 0; i < slalomBuoys.length; i += 1) {
            const [bx, bz] = slalomBuoys[i];
            const bGroup = new T.Group();
            const floatBase = new T.Mesh(new T.CylinderGeometry(0.75, 0.95, 1.05, 8), i % 2 === 0 ? redMat : pm.fortress);
            const mast = new T.Mesh(new T.CylinderGeometry(0.1, 0.14, 2.2, 6), pm.darkTimber);
            mast.position.set(0, 1.35, 0);
            const beacon = new T.Mesh(new T.OctahedronGeometry(0.38, 0), goldMat);
            beacon.position.set(0, 2.55, 0);
            bGroup.add(floatBase, mast, beacon);
            bGroup.position.set(bx, 0.18, bz);
            this.scene.add(bGroup);
            this._registerBoxCollider(bx, bz, 1.9, 1.9, 3.2, `slalom_buoy_${i}`);
        }

        const driftSpecs = [
            { id: 'drift_timber_0', baseX: 2.5, baseZ: 7.5, ampX: 4.0, ampZ: 0.8, phase: 0.0 },
            { id: 'drift_timber_1', baseX: -2.5, baseZ: -8.5, ampX: 4.2, ampZ: 0.9, phase: 1.9 },
            { id: 'drift_timber_2', baseX: 6.5, baseZ: -21.0, ampX: 3.4, ampZ: 0.7, phase: 3.6 }
        ];
        for (let i = 0; i < driftSpecs.length; i += 1) {
            const ds = driftSpecs[i];
            const logGroup = new T.Group();
            const logA = new T.Mesh(new T.CylinderGeometry(0.32, 0.36, 4.4, 7), pm.timber);
            logA.rotation.z = Math.PI / 2;
            const logB = new T.Mesh(new T.CylinderGeometry(0.28, 0.32, 3.8, 7), pm.darkTimber);
            logB.rotation.z = Math.PI / 2;
            logB.position.set(0.2, 0.08, 0.52);
            logGroup.add(logA, logB);
            logGroup.position.set(ds.baseX, 0.12, ds.baseZ);
            this.scene.add(logGroup);
            this.dynamicPlatforms.push({
                id: ds.id,
                type: 'drifting_timber',
                mesh: logGroup,
                baseX: ds.baseX,
                baseY: 0.12,
                baseZ: ds.baseZ,
                x: ds.baseX,
                y: 0.12,
                z: ds.baseZ,
                prevX: ds.baseX,
                prevY: 0.12,
                prevZ: ds.baseZ,
                w: 4.2,
                d: 1.4,
                ampX: ds.ampX,
                ampZ: ds.ampZ,
                speed: 0.95,
                phase: ds.phase,
                active: false
            });
        }

        const ringCoords = [[-7.5, 13.5], [6.5, 1.5], [-5.5, -13.5]];
        for (let i = 0; i < ringCoords.length; i += 1) {
            const [rx, rz] = ringCoords[i];
            const ring = new T.Mesh(
                new T.TorusGeometry(2.2, 0.18, 8, 24),
                new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 1.75, transparent: true, opacity: 0.88 })
            );
            ring.position.set(rx, 2.3, rz);
            this.scene.add(ring);
            this.windBoostRings.push({ x: rx, z: rz, radius: 2.65, cooldown: 0, mesh: ring });
        }
        this._mountTorchBraziers([[-10.5, 0.55, 23.0], [-4.5, 0.55, 23.0], [-4.2, 0.7, -28.5], [4.2, 0.7, -28.5]]);
    }

    // DAY 12 (v216 ~2x Expanded): Tidal Sea-Arch Passage
    _buildWeek2Day12TidalSeaArchPassage() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        const sandMat = new T.MeshStandardMaterial({ color: 0xFDE68A, roughness: 0.9, flatShading: true });

        const startDock = new T.Mesh(new T.BoxGeometry(9.0, 0.55, 4.2), pm.timber);
        startDock.position.set(-7.5, 0.25, 23.0);
        this.scene.add(startDock);
        this._registerBoxCollider(-7.5, 23.0, 9.0, 4.2, 1.5, 'arch_start_dock');

        const northIslet = new T.Mesh(new T.BoxGeometry(9.0, 1.4, 4.5), sandMat);
        northIslet.position.set(0, 0.0, -31.8);
        this.scene.add(northIslet);
        this._registerBoxCollider(0, -31.8, 9.0, 4.5, 8.0, 'arch_north_islet');
        this._buildBeaconPavilion(0, 0.7, -31.8);

        const buildSeaArch = (cx, cz, halfSpan, label) => {
            const archGroup = new T.Group();
            const pillarL = new T.Mesh(new T.CylinderGeometry(1.75, 2.35, 7.6, 7), pm.cliff);
            pillarL.position.set(-halfSpan, 3.2, 0);
            const pillarR = new T.Mesh(new T.CylinderGeometry(1.75, 2.35, 7.6, 7), pm.cliff);
            pillarR.position.set(halfSpan, 3.2, 0);
            const collarL = new T.Mesh(new T.CylinderGeometry(2.15, 2.6, 1.8, 7), pm.mossy);
            collarL.position.set(-halfSpan, 0.3, 0);
            const collarR = new T.Mesh(new T.CylinderGeometry(2.15, 2.6, 1.8, 7), pm.mossy);
            collarR.position.set(halfSpan, 0.3, 0);
            const lintel = new T.Mesh(new T.BoxGeometry(halfSpan * 2 + 3.8, 1.65, 3.4), pm.cliff);
            lintel.position.set(0, 7.2, 0);
            const crown = new T.Mesh(new T.BoxGeometry(halfSpan * 1.4, 0.95, 2.8), pm.mossy);
            crown.position.set(0, 8.35, 0);
            const keystone = new T.Mesh(new T.OctahedronGeometry(0.65, 0), pm.warmWin);
            keystone.position.set(0, 6.25, 1.75);
            archGroup.add(pillarL, pillarR, collarL, collarR, lintel, crown, keystone);
            archGroup.position.set(cx, 0, cz);
            archGroup.userData.architecturalType = 'tidal_sea_arch';
            this.scene.add(archGroup);
            this._registerBoxCollider(cx - halfSpan, cz, 3.6, 3.6, 8.5, `${label}_pillar_l`);
            this._registerBoxCollider(cx + halfSpan, cz, 3.6, 3.6, 8.5, `${label}_pillar_r`);
        };
        buildSeaArch(-13.5, 8.5, 6.8, 'sea_arch_1');
        buildSeaArch(13.5, -4.5, 6.8, 'sea_arch_2');
        buildSeaArch(0.0, -19.5, 7.0, 'sea_arch_3');

        const spires = [[-26.0, 14.0, 11.8], [26.0, 10.0, 11.2], [-25.8, -14.5, 12.6], [26.0, -18.5, 11.4]];
        for (let i = 0; i < spires.length; i += 1) {
            const [sx, sz, sh] = spires[i];
            const spire = new T.Mesh(new T.CylinderGeometry(1.1, 2.4, sh, 6), pm.fortress);
            spire.position.set(sx, sh * 0.45 - 0.5, sz);
            this.scene.add(spire);
            if (typeof pbrApi.buildRockyCliffOutcrop === 'function') {
                this.scene.add(pbrApi.buildRockyCliffOutcrop(T, this.pbrTextureSet, { x: sx, y: -0.4, z: sz, scale: 1.05, rotationY: i }));
            }
            this._registerBoxCollider(sx, sz, 4.4, 4.4, sh, `basalt_spire_${i}`);
        }

        const bellCoords = [[-16.2, 3.0], [16.2, -9.5], [2.8, -24.5]];
        for (let i = 0; i < bellCoords.length; i += 1) {
            const [bx, bz] = bellCoords[i];
            const bell = new T.Group();
            const frame = new T.Mesh(new T.CylinderGeometry(0.45, 0.72, 1.6, 6), pm.darkTimber);
            const chime = new T.Mesh(new T.ConeGeometry(0.42, 0.75, 8), pm.gold);
            chime.position.set(0, 1.15, 0);
            bell.add(frame, chime);
            bell.position.set(bx, 0.35, bz);
            this.scene.add(bell);
        }

        const ringCoords = [[-13.5, 8.5], [13.5, -4.5], [0.0, -19.5]];
        for (let i = 0; i < ringCoords.length; i += 1) {
            const [rx, rz] = ringCoords[i];
            const ring = new T.Mesh(
                new T.TorusGeometry(2.3, 0.16, 8, 24),
                new T.MeshStandardMaterial({ color: 0x7DD3FC, emissive: 0x0EA5E9, emissiveIntensity: 1.7, transparent: true, opacity: 0.86 })
            );
            ring.position.set(rx, 2.4, rz);
            this.scene.add(ring);
            this.windBoostRings.push({ x: rx, z: rz, radius: 2.7, cooldown: 0, mesh: ring });
        }
        this._mountTorchBraziers([[-10.5, 0.55, 23.0], [-4.5, 0.55, 23.0], [-4.0, 0.7, -29.8], [4.0, 0.7, -29.8]]);
    }

    // DAY 13 (v216 ~2x Expanded): Storm Lantern Supply Run
    _buildWeek2Day13StormLanternSupplyRun() {
        const T = this.THREE;
        const pm = this._getPbrMats();
        const sandMat = new T.MeshStandardMaterial({ color: 0xFDE68A, roughness: 0.9, flatShading: true });

        const startDock = new T.Mesh(new T.BoxGeometry(9.0, 0.55, 4.2), pm.timber);
        startDock.position.set(-7.5, 0.25, 23.0);
        this.scene.add(startDock);
        this._registerBoxCollider(-7.5, 23.0, 9.0, 4.2, 1.5, 'supply_start_dock');

        const northIslet = new T.Mesh(new T.BoxGeometry(10.0, 1.4, 6.5), sandMat);
        northIslet.position.set(0, 0.0, -31.0);
        this.scene.add(northIslet);
        this._registerBoxCollider(0, -31.0, 10.0, 6.5, 8.0, 'supply_north_islet');
        this._buildBeaconPavilion(0, 0.7, -31.0);

        // Exact 3 Anchored Floating Timber Supply Barge Stations (preserves v213 supply_barge_ count === 3!)
        const bargeSpecs = [
            [-21.5, 6.5, 'supply_barge_w'],
            [21.5, 1.5, 'supply_barge_e'],
            [-16.5, -18.5, 'supply_barge_n']
        ];
        for (let i = 0; i < bargeSpecs.length; i += 1) {
            const [bx, bz, label] = bargeSpecs[i];
            const barge = new T.Group();
            const hull = new T.Mesh(new T.BoxGeometry(4.4, 0.85, 3.2), pm.timber);
            hull.position.set(0, 0.25, 0);
            const crateA = new T.Mesh(new T.BoxGeometry(1.1, 0.95, 1.1), pm.darkTimber);
            crateA.position.set(-0.9, 1.1, 0.2);
            const crateB = new T.Mesh(new T.BoxGeometry(1.0, 0.85, 1.0), pm.gold);
            crateB.position.set(0.6, 1.05, -0.3);
            const mast = new T.Mesh(new T.CylinderGeometry(0.08, 0.11, 3.4, 6), pm.darkTimber);
            mast.position.set(0, 2.2, 0);
            const lamp = new T.Mesh(new T.SphereGeometry(0.34, 8, 8), pm.warmWin);
            lamp.position.set(0, 3.9, 0);
            barge.add(hull, crateA, crateB, mast, lamp);
            barge.position.set(bx, 0.0, bz);
            this.scene.add(barge);
            this._registerBoxCollider(bx, bz, 4.4, 3.2, 4.2, label);
        }

        const warnMat = new T.MeshStandardMaterial({ color: 0xF59E0B, emissive: 0xEA580C, emissiveIntensity: 0.9 });
        const shoals = [
            [0.0, 5.5, 2.8, 2.8, 'shoal_center'],
            [3.5, -8.5, 2.8, 2.8, 'shoal_mid'],
            [20.5, -16.5, 4.0, 3.6, 'shoal_ne'],
            [-25.5, -4.5, 4.4, 4.0, 'shoal_w']
        ];
        for (let i = 0; i < shoals.length; i += 1) {
            const [sx, sz, sw, sd, label] = shoals[i];
            const bar = new T.Mesh(new T.BoxGeometry(sw, 0.7, sd), pm.cliff);
            bar.position.set(sx, 0.05, sz);
            const buoy = new T.Mesh(new T.ConeGeometry(0.52, 1.65, 6), warnMat);
            buoy.position.set(sx, 1.25, sz);
            this.scene.add(bar, buoy);
            this._registerBoxCollider(sx, sz, sw, sd, 3.2, label);
        }

        const ringCoords = [[-8.5, 12.5], [8.5, 6.2], [-3.5, -16.0]];
        for (let i = 0; i < ringCoords.length; i += 1) {
            const [rx, rz] = ringCoords[i];
            const ring = new T.Mesh(
                new T.TorusGeometry(2.2, 0.16, 8, 24),
                new T.MeshStandardMaterial({ color: 0xFDBA74, emissive: 0xF59E0B, emissiveIntensity: 1.7, transparent: true, opacity: 0.86 })
            );
            ring.position.set(rx, 2.35, rz);
            this.scene.add(ring);
            this.windBoostRings.push({ x: rx, z: rz, radius: 2.65, cooldown: 0, mesh: ring });
        }
        this._mountTorchBraziers([[-10.5, 0.55, 23.0], [-4.5, 0.55, 23.0], [-21.5, 0.85, 6.5], [21.5, 0.85, 1.5], [-16.5, 0.85, -18.5]]);
    }

    // DAY 14 (v216 ~2x Expanded): Co-Op Op 2 — Fogbound Lighthouse Rescue
    _buildWeek2Day14FogboundLighthouseRescue() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        const sandMat = new T.MeshStandardMaterial({ color: 0xFDE68A, roughness: 0.9, flatShading: true });

        const startDock = new T.Mesh(new T.BoxGeometry(9.0, 0.55, 4.2), pm.timber);
        startDock.position.set(-7.5, 0.25, 23.0);
        this.scene.add(startDock);
        this._registerBoxCollider(-7.5, 23.0, 9.0, 4.2, 1.5, 'rescue_start_dock');

        const lhHeadland = new T.Mesh(new T.BoxGeometry(12.2, 1.5, 8.2), pm.cliff);
        lhHeadland.position.set(0, 0.0, -30.5);
        const lhTop = new T.Mesh(new T.BoxGeometry(11.6, 0.32, 7.6), sandMat);
        lhTop.position.set(0, 0.72, -30.5);
        const lhDock = new T.Mesh(new T.BoxGeometry(5.5, 0.5, 3.6), pm.timber);
        lhDock.position.set(0, 0.22, -25.5);
        this.scene.add(lhHeadland, lhTop, lhDock);
        this._registerBoxCollider(0, -30.5, 12.2, 8.2, 16.0, 'lighthouse_headland');
        this._registerBoxCollider(0, -25.5, 5.5, 3.6, 4.0, 'lighthouse_rescue_dock');

        if (typeof pbrApi.buildCoastalLighthouseLandmark === 'function') {
            this.lighthouseHandle = pbrApi.buildCoastalLighthouseLandmark(T, this.pbrTextureSet, {
                x: 0.0,
                y: 0.85,
                z: -30.5,
                height: 12.2,
                radius: 2.35,
                beamLength: 28.0
            });
            this.scene.add(this.lighthouseHandle.group);
        } else {
            const lhGroup = new T.Group();
            lhGroup.position.set(0, 0.85, -30.5);
            const tower = new T.Mesh(new T.CylinderGeometry(1.7, 2.4, 11.5, 10), pm.stone);
            tower.position.set(0, 5.75, 0);
            const beamPivot = new T.Group();
            beamPivot.position.set(0, 12.2, 0);
            const beamMat = new T.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xF59E0B, emissiveIntensity: 1.8, transparent: true, opacity: 0.25 });
            const beam = new T.Mesh(new T.ConeGeometry(3.2, 22.0, 8, 1, true), beamMat);
            beam.rotation.z = Math.PI / 2;
            beam.position.set(11.0, 0, 0);
            beamPivot.add(beam);
            lhGroup.add(tower, beamPivot);
            this.scene.add(lhGroup);
            this.lighthouseHandle = {
                group: lhGroup,
                beamPivot,
                update(t) { beamPivot.rotation.y = (Number(t) || 0) * 0.92; },
                dispose() {}
            };
        }

        const rocks = [
            [-25.5, 11.0, 5.6, 7.6], [25.5, 11.0, 5.6, 7.6],
            [-26.0, -11.0, 6.0, 8.6], [26.0, -11.0, 6.0, 8.6],
            [-17.5, -24.5, 4.4, 6.5], [17.5, -24.5, 4.4, 6.5]
        ];
        for (let i = 0; i < rocks.length; i += 1) {
            const [rx, rz, rad, h] = rocks[i];
            if (typeof pbrApi.buildRockyCliffOutcrop === 'function') {
                this.scene.add(pbrApi.buildRockyCliffOutcrop(T, this.pbrTextureSet, { x: rx, y: -0.4, z: rz, scale: rad * 0.28, rotationY: i * 1.1 }));
            } else {
                const st = new T.Mesh(new T.ConeGeometry(rad * 0.72, h, 7), pm.cliff);
                st.position.set(rx, h * 0.4 - 0.5, rz);
                this.scene.add(st);
            }
            this._registerBoxCollider(rx, rz, rad * 1.1, rad * 1.0, h, `fog_rock_${i}`);
        }

        const ringCoords = [[0.0, 11.5], [-12.0, -9.5], [12.0, -9.5]];
        for (let i = 0; i < ringCoords.length; i += 1) {
            const [rx, rz] = ringCoords[i];
            const ring = new T.Mesh(
                new T.TorusGeometry(2.25, 0.17, 8, 24),
                new T.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xF59E0B, emissiveIntensity: 1.75, transparent: true, opacity: 0.88 })
            );
            ring.position.set(rx, 2.35, rz);
            this.scene.add(ring);
            this.windBoostRings.push({ x: rx, z: rz, radius: 2.7, cooldown: 0, mesh: ring });
        }
        this._mountTorchBraziers([[-10.5, 0.55, 23.0], [-4.5, 0.55, 23.0], [-4.8, 0.85, -28.0], [4.8, 0.85, -28.0]]);
    }

    // -------------------------------------------------------------------------
    // BIOME 3: mountain_ridge — Week 2 (Days 8–10) & Week 3 (Days 15–18, 21) Highland Courses
    // -------------------------------------------------------------------------
    _buildMountainRidgeBiome() {
        const variant = this.dayVariant || 'mountain_ridge';
        if (variant === 'foothill_quarry_switchbacks') {
            this._buildWeek2Day8FoothillQuarrySwitchbacks();
        } else if (variant === 'gale_force_ridge_bridge') {
            this._buildWeek2Day9GaleForceRidgeBridge();
        } else if (variant === 'alpine_waterfall_ravine') {
            this._buildWeek2Day10AlpineWaterfallRavine();
        } else if (variant === 'misty_ruins_battlements') {
            this._buildWeek3Day15MistyRuinsBattlements();
        } else if (variant === 'twin_bridge_chasm') {
            this._buildWeek3Day16TwinBridgeChasm();
        } else if (variant === 'cascading_gorge_sluice') {
            this._buildWeek3Day17CascadingGorgeSluice();
        } else if (variant === 'coastal_bluff_tidal_atolls') {
            this._buildWeek3Day18CoastalBluffTidalAtolls();
        } else if (variant === 'summit_bell_sanctuary_citadel') {
            this._buildWeek3Day21SummitBellSanctuaryCitadel();
        } else {
            this._buildDefaultMountainRidgeBiome();
        }
    }

    // DAY 8 (v216 ~2x Expanded): Foothill Quarry Switchbacks — preserves (0, -7) open gorge & summit y=4.8!
    _buildWeek2Day8FoothillQuarrySwitchbacks() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        const grassMat = (this.pbrTextureSet && this.pbrTextureSet.materials && this.pbrTextureSet.materials.coastalTerrain)
            || new T.MeshStandardMaterial({ color: 0x3F8E47, roughness: 0.86, flatShading: true });

        // 1. Lower Quarry Base Terrace (y = 0.65, z in [11, 22])
        const baseYard = new T.Mesh(new T.BoxGeometry(36.0, 1.4, 11.0), pm.stone);
        baseYard.position.set(-0.5, -0.05, 16.5);
        const baseMeadow = new T.Mesh(new T.BoxGeometry(35.0, 0.14, 10.2), grassMat);
        baseMeadow.position.set(-0.5, 0.6, 16.5);
        this.scene.add(baseYard, baseMeadow);
        this._registerWalkableZone(-18.5, 17.5, 11.0, 22.0, 0.65, 'quarry_base_yard');

        // 2. Carved West Switchback Ramp (0.65 -> 2.15) & West Quarry Bench (y = 2.15)
        const ramp1 = new T.Mesh(new T.BoxGeometry(6.5, 0.55, 6.0), pm.stone);
        ramp1.position.set(-14.5, 1.35, 9.2);
        ramp1.rotation.x = 0.25;
        this.scene.add(ramp1);
        this._registerWalkableZone(-17.8, -11.2, 6.2, 12.2, 1.4, 'quarry_ramp_1', (_x, z) => {
            const frac = Math.max(0, Math.min(1, (12.2 - z) / 6.0));
            return 0.65 + frac * 1.5;
        });

        const westBench = new T.Mesh(new T.BoxGeometry(11.5, 2.6, 10.5), pm.cliff);
        westBench.position.set(-15.5, 0.85, 2.5);
        const westTop = new T.Mesh(new T.BoxGeometry(11.7, 0.3, 10.7), pm.stone);
        westTop.position.set(-15.5, 2.08, 2.5);
        this.scene.add(westBench, westTop);
        this._registerWalkableZone(-21.3, -9.7, -2.8, 7.8, 2.15, 'quarry_switchback_w');

        // 3. Long Mid-Quarry Stone Bridge (y = 2.4, z in [-2.8, 1.4]) -> keeps (0, -7.0) 100% open gorge!
        const midBridge = new T.Mesh(new T.BoxGeometry(20.5, 0.42, 4.2), pm.timber);
        midBridge.position.set(0.0, 2.22, -0.7);
        this.scene.add(midBridge);
        this._registerWalkableZone(-10.2, 10.2, -2.8, 1.4, 2.4, 'quarry_mid_bridge');

        const eastShelf = new T.Mesh(new T.BoxGeometry(11.5, 3.1, 13.0), pm.cliff);
        eastShelf.position.set(15.5, 1.1, -3.0);
        const eastTop = new T.Mesh(new T.BoxGeometry(11.7, 0.32, 13.2), pm.timber);
        eastTop.position.set(15.5, 2.55, -3.0);
        this.scene.add(eastShelf, eastTop);
        this._registerWalkableZone(9.7, 21.3, -9.6, 3.6, 2.65, 'quarry_mid_east');

        // 4. High Quarry Summit Plateau (y = 4.8, z in [-29, -15.5]) -> (0, -7.0) stays open gorge!
        const summitRock = new T.Mesh(new T.BoxGeometry(34.0, 5.2, 13.5), pm.cliff);
        summitRock.position.set(0.0, 2.2, -22.25);
        const summitTop = new T.Mesh(new T.BoxGeometry(34.2, 0.36, 13.7), pm.stone);
        summitTop.position.set(0.0, 4.68, -22.25);
        this.scene.add(summitRock, summitTop);
        this._registerWalkableZone(-17.0, 17.0, -29.0, -15.5, 4.8, 'quarry_summit_ledge');

        // 5. Rising Timber-and-Stone Quarry Lift Platform (bridges East Shelf y=2.65 <-> Summit y=4.8!)
        const liftGroup = new T.Group();
        const liftStone = new T.Mesh(new T.BoxGeometry(4.2, 0.28, 6.2), pm.stone);
        const liftDeck = new T.Mesh(new T.BoxGeometry(4.0, 0.16, 6.0), pm.timber);
        liftDeck.position.set(0, 0.18, 0);
        const ropeL = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 5.2, 5), pm.darkTimber);
        ropeL.position.set(-1.7, 2.6, -2.5);
        const ropeR = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 5.2, 5), pm.darkTimber);
        ropeR.position.set(1.7, 2.6, 2.5);
        liftGroup.add(liftStone, liftDeck, ropeL, ropeR);
        liftGroup.position.set(12.2, 3.55, -12.5);
        this.scene.add(liftGroup);
        this.dynamicPlatforms.push({
            id: 'quarry_lift_1',
            type: 'quarry_lift',
            mesh: liftGroup,
            baseX: 12.2,
            baseY: 3.75,
            baseZ: -12.5,
            x: 12.2,
            y: 3.75,
            z: -12.5,
            prevX: 12.2,
            prevY: 3.75,
            prevZ: -12.5,
            w: 4.2,
            d: 6.2,
            ampY: 1.1,
            speed: 1.18,
            phase: 0.0,
            active: true
        });

        const winchPost = new T.Mesh(new T.BoxGeometry(0.9, 6.2, 0.9), pm.darkTimber);
        winchPost.position.set(18.6, 5.6, -12.5);
        const winchBeam = new T.Mesh(new T.BoxGeometry(6.8, 0.45, 0.55), pm.gold);
        winchBeam.position.set(15.2, 8.4, -12.5);
        this.scene.add(winchPost, winchBeam);
        this._registerBoxCollider(18.6, -12.5, 2.0, 2.0, 9.5, 'quarry_crane_frame');

        if (typeof pbrApi.buildAnimatedWaterfallSetPiece === 'function') {
            this.waterfallSetPiece = pbrApi.buildAnimatedWaterfallSetPiece(T, this.pbrTextureSet, {
                x: -7.5, y: 0.2, z: -15.8, width: 3.8, height: 5.4, rapidsLength: 8.0, graphicsMode: this.graphicsMode
            });
            this.scene.add(this.waterfallSetPiece.group);
            this.waterfallMesh = this.waterfallSetPiece.group;
        } else {
            const wfMat = new T.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0284C7, emissiveIntensity: 0.6, transparent: true, opacity: 0.82 });
            this.waterfallMesh = new T.Mesh(new T.BoxGeometry(3.2, 5.2, 0.45), wfMat);
            this.waterfallMesh.position.set(-7.5, 2.4, -15.8);
            this.scene.add(this.waterfallMesh);
        }
        this._registerBoxCollider(-7.5, -15.8, 3.2, 1.4, 5.4, 'quarry_spring_cliff');

        const outcrops = [
            [-21.8, 17.5, 1.1, 'quarry_outcrop_sw'],
            [21.6, 17.0, 1.1, 'quarry_outcrop_se'],
            [-21.5, -21.5, 1.25, 'quarry_outcrop_nw'],
            [21.5, -21.5, 1.25, 'quarry_outcrop_ne']
        ];
        for (let i = 0; i < outcrops.length; i += 1) {
            const [ox, oz, sc, label] = outcrops[i];
            if (typeof pbrApi.buildRockyCliffOutcrop === 'function') {
                this.scene.add(pbrApi.buildRockyCliffOutcrop(T, this.pbrTextureSet, { x: ox, y: 0.3, z: oz, scale: sc, rotationY: i * 0.9 }));
            }
            this._registerBoxCollider(ox, oz, 2.6, 2.6, 8.0, label);
        }
        if (typeof pbrApi.buildBranchingTree === 'function') {
            const alpinePines = [[-17.8, 20.8, 0.65], [16.8, 20.8, 0.65], [-16.2, -26.5, 4.8], [16.2, -26.5, 4.8]];
            for (let i = 0; i < alpinePines.length; i += 1) {
                const [tx, tz, ty] = alpinePines[i];
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'pine', x: tx, y: ty, z: tz, scale: 1.12 }));
            }
        }

        this._buildBeaconPavilion(0.0, 4.8, -26.8);
        this._mountTorchBraziers([
            [-8.2, 0.65, 19.5], [8.2, 0.65, 19.5], [-19.2, 2.15, 5.8], [19.2, 2.65, -6.5], [-9.2, 4.8, -19.8], [9.2, 4.8, -19.8]
        ]);
    }

    // DAY 9 (v216 ~2x Expanded): Gale-Force Ridge Bridge — preserves (0, 4.5) open gorge!
    _buildWeek2Day9GaleForceRidgeBridge() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();

        // 1. South Base Camp Ledge (y = 0.65, z in [11, 21.5]) -> (0, 4.5) stays open gorge!
        const southCamp = new T.Mesh(new T.BoxGeometry(34.0, 1.4, 10.5), pm.stone);
        southCamp.position.set(0.0, -0.05, 16.25);
        this.scene.add(southCamp);
        this._registerWalkableZone(-17.0, 17.0, 11.0, 21.5, 0.65, 'ridge_south_camp');

        // 2. Climbing Timber Catwalk Ramp -> West Stone Ledge (y = 2.35)
        const rampSW = new T.Mesh(new T.BoxGeometry(4.4, 0.42, 6.2), pm.timber);
        rampSW.position.set(-14.5, 1.45, 8.2);
        rampSW.rotation.x = 0.28;
        this.scene.add(rampSW);
        this._registerWalkableZone(-16.7, -12.3, 5.2, 11.4, 1.5, 'ridge_catwalk_sw', (_x, z) => {
            const frac = Math.max(0, Math.min(1, (11.4 - z) / 6.2));
            return 0.65 + frac * 1.7;
        });

        const westLedge = new T.Mesh(new T.BoxGeometry(10.0, 3.0, 11.0), pm.cliff);
        westLedge.position.set(-15.5, 0.85, 0.0);
        const westDeck = new T.Mesh(new T.BoxGeometry(10.2, 0.3, 11.2), pm.stone);
        westDeck.position.set(-15.5, 2.28, 0.0);
        this.scene.add(westLedge, westDeck);
        this._registerWalkableZone(-20.5, -10.5, -5.5, 5.5, 2.35, 'ridge_west_ledge');

        // 3. Long Suspended Timber Ridge Catwalk #1 spanning Central Gorge (y = 2.35, z in [-2, 2])
        const catwalkMid = new T.Mesh(new T.BoxGeometry(22.0, 0.34, 4.0), pm.timber);
        catwalkMid.position.set(0.0, 2.22, 0.0);
        this.scene.add(catwalkMid);
        for (const px of [-8.5, 0.0, 8.5]) {
            for (const pz of [-1.85, 1.85]) {
                const post = new T.Mesh(new T.CylinderGeometry(0.11, 0.13, 1.5, 6), pm.darkTimber);
                post.position.set(px, 3.0, pz);
                this.scene.add(post);
            }
        }
        this._registerWalkableZone(-11.0, 11.0, -2.0, 2.0, 2.35, 'ridge_catwalk_mid');

        // 4. East Stone Ledge (y = 2.35) + Elevated North Timber Catwalk #2 (y = 3.45)
        const eastLedge = new T.Mesh(new T.BoxGeometry(10.0, 3.0, 17.0), pm.cliff);
        eastLedge.position.set(15.5, 0.85, -5.0);
        const eastDeck = new T.Mesh(new T.BoxGeometry(10.2, 0.3, 17.2), pm.stone);
        eastDeck.position.set(15.5, 2.28, -5.0);
        this.scene.add(eastLedge, eastDeck);
        this._registerWalkableZone(10.5, 20.5, -13.5, 3.5, 2.35, 'ridge_east_ledge');

        const stepE = new T.Mesh(new T.BoxGeometry(5.0, 0.72, 4.0), pm.stone);
        stepE.position.set(12.5, 2.62, -13.5);
        this.scene.add(stepE);
        this._registerWalkableZone(10.0, 15.0, -15.5, -11.5, 2.95, 'ridge_east_step');

        const catwalkNorth = new T.Mesh(new T.BoxGeometry(12.4, 0.34, 4.0), pm.timber);
        catwalkNorth.position.set(5.5, 3.3, -15.0);
        this.scene.add(catwalkNorth);
        this._registerWalkableZone(-0.8, 11.8, -17.0, -13.0, 3.45, 'ridge_catwalk_north');

        // 5. High Ridge Summit Terrace (y = 4.2)
        const summit = new T.Mesh(new T.BoxGeometry(32.0, 4.6, 12.5), pm.cliff);
        summit.position.set(0.0, 1.9, -22.75);
        const summitDeck = new T.Mesh(new T.BoxGeometry(32.2, 0.32, 12.7), pm.stone);
        summitDeck.position.set(0.0, 4.1, -22.75);
        this.scene.add(summit, summitDeck);
        this._registerWalkableZone(-16.0, 16.0, -29.0, -16.5, 4.2, 'ridge_north_summit');

        const wbW = new T.Mesh(new T.BoxGeometry(1.6, 2.2, 2.8), pm.fortress);
        wbW.position.set(-19.8, 3.45, -0.5);
        const wbE = new T.Mesh(new T.BoxGeometry(1.6, 2.2, 2.8), pm.fortress);
        wbE.position.set(19.8, 3.45, -5.5);
        this.scene.add(wbW, wbE);
        this._registerBoxCollider(-19.8, -0.5, 1.6, 2.8, 5.2, 'bridge_windbreak_w');
        this._registerBoxCollider(19.8, -5.5, 1.6, 2.8, 5.2, 'bridge_windbreak_e');

        const cliffs = [
            [-21.2, 15.5, 'ridge_cliff_sw'], [21.2, 15.5, 'ridge_cliff_se'],
            [-21.0, -22.5, 'ridge_cliff_nw'], [21.0, -22.5, 'ridge_cliff_ne']
        ];
        for (let i = 0; i < cliffs.length; i += 1) {
            const [cx, cz, label] = cliffs[i];
            if (typeof pbrApi.buildRockyCliffOutcrop === 'function') {
                this.scene.add(pbrApi.buildRockyCliffOutcrop(T, this.pbrTextureSet, { x: cx, y: 0.3, z: cz, scale: 1.15, rotationY: i * 1.2 }));
            }
            this._registerBoxCollider(cx, cz, 2.6, 2.6, 8.0, label);
        }
        if (typeof pbrApi.buildBranchingTree === 'function') {
            this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'pine', x: -15.8, y: 0.65, z: 20.0, scale: 1.08 }));
            this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'pine', x: 15.8, y: 0.65, z: 20.0, scale: 1.08 }));
            this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'pine', x: -14.8, y: 4.2, z: -26.8, scale: 1.14 }));
            this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'pine', x: 14.8, y: 4.2, z: -26.8, scale: 1.14 }));
        }

        const makeRidgeGust = (id, minX, maxX, minZ, maxZ, minY, dirX, dirZ, phase) => {
            const cx = (minX + maxX) * 0.5;
            const cz = (minZ + maxZ) * 0.5;
            const ribbonMat = new T.MeshStandardMaterial({
                color: 0xBAE6FD, emissive: 0x38BDF8, emissiveIntensity: 0.95, transparent: true, opacity: 0.28, side: T.DoubleSide
            });
            const ribbon = new T.Mesh(new T.BoxGeometry(maxX - minX, 1.35, maxZ - minZ), ribbonMat);
            ribbon.position.set(cx, minY + 1.25, cz);
            this.scene.add(ribbon);
            this.windGustZones.push({
                id, minX, maxX, minZ, maxZ, minY, dirX, dirZ,
                force: 6.5, cycleSec: 5.8, activeStart: 3.5, phase,
                active: false, intensity: 0, mesh: ribbon
            });
        };
        makeRidgeGust('ridge_gust_1', -8.0, 8.0, -2.0, 2.0, 1.9, 0, 1, 0.0);
        makeRidgeGust('ridge_gust_2', -0.5, 10.5, -17.0, -13.0, 2.8, 0, -1, 2.4);

        this._buildBeaconPavilion(0.0, 4.2, -26.8);
        this._mountTorchBraziers([
            [-11.0, 2.35, 4.6], [-11.0, 2.35, -4.6], [11.0, 2.35, 2.6],
            [11.0, 2.35, -12.4], [-8.5, 4.2, -19.2], [8.5, 4.2, -19.2]
        ]);
    }

    // DAY 10 (v216 ~2x Expanded): Alpine Waterfall Ravine — preserves (0, 4.5) open gorge!
    _buildWeek2Day10AlpineWaterfallRavine() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();

        // 1. South Ravine Base Landing (y = 0.65, z in [11, 22]) -> (0, 4.5) stays open gorge!
        const southPad = new T.Mesh(new T.BoxGeometry(34.0, 1.4, 11.0), pm.stone);
        southPad.position.set(0.0, -0.05, 16.5);
        this.scene.add(southPad);
        this._registerWalkableZone(-17.0, 17.0, 11.0, 22.0, 0.65, 'ravine_south_pad');

        // 2. West & East Ravine Bluffs (y = 2.65 and y = 3.35)
        const westBluff = new T.Mesh(new T.BoxGeometry(10.5, 3.2, 11.5), pm.cliff);
        westBluff.position.set(-15.5, 1.05, 2.0);
        const westTop = new T.Mesh(new T.BoxGeometry(10.7, 0.3, 11.7), pm.mossy);
        westTop.position.set(-15.5, 2.58, 2.0);
        this.scene.add(westBluff, westTop);
        this._registerWalkableZone(-20.8, -10.2, -3.8, 7.8, 2.65, 'ravine_west_bluff');

        const eastBluff = new T.Mesh(new T.BoxGeometry(10.5, 3.9, 13.5), pm.cliff);
        eastBluff.position.set(15.5, 1.4, -4.5);
        const eastTop = new T.Mesh(new T.BoxGeometry(10.7, 0.3, 13.7), pm.mossy);
        eastTop.position.set(15.5, 3.28, -4.5);
        this.scene.add(eastBluff, eastTop);
        this._registerWalkableZone(10.2, 20.8, -11.4, 2.4, 3.35, 'ravine_east_bluff');

        // 3. Alpine Summit Overlook Plateau (y = 5.0)
        const summit = new T.Mesh(new T.BoxGeometry(32.0, 5.4, 12.5), pm.cliff);
        summit.position.set(0.0, 2.3, -22.75);
        const summitTop = new T.Mesh(new T.BoxGeometry(32.2, 0.34, 12.7), pm.stone);
        summitTop.position.set(0.0, 4.88, -22.75);
        this.scene.add(summit, summitTop);
        this._registerWalkableZone(-16.0, 16.0, -29.0, -16.5, 5.0, 'ravine_summit_overlook');

        // 4. Dramatic Mountain Waterfall Ravine using buildAnimatedWaterfallSetPiece!
        if (typeof pbrApi.buildAnimatedWaterfallSetPiece === 'function') {
            this.waterfallSetPiece = pbrApi.buildAnimatedWaterfallSetPiece(T, this.pbrTextureSet, {
                x: 0.0, y: 0.2, z: -16.2, width: 7.4, height: 9.2, rapidsLength: 26.0, graphicsMode: this.graphicsMode
            });
            this.scene.add(this.waterfallSetPiece.group);
            this.waterfallMesh = this.waterfallSetPiece.group;
        } else {
            const wfMat = new T.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0284C7, emissiveIntensity: 0.65, transparent: true, opacity: 0.85 });
            this.waterfallMesh = new T.Mesh(new T.BoxGeometry(6.8, 8.8, 0.6), wfMat);
            this.waterfallMesh.position.set(0.0, 4.0, -16.2);
            this.scene.add(this.waterfallMesh);
        }
        this._registerBoxCollider(0.0, -16.2, 6.8, 1.6, 8.8, 'ravine_waterfall_wall');

        // 5. 2 Springy Geyser Bounce Pads launching player up the alpine bluffs!
        const makeGeyserPad = (id, gx, gy, gz, launchVy) => {
            const gGroup = new T.Group();
            const vent = new T.Mesh(new T.CylinderGeometry(1.15, 1.4, 0.28, 12), pm.mossy);
            const jetRing = new T.Mesh(
                new T.TorusGeometry(0.95, 0.16, 8, 22),
                new T.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0EA5E9, emissiveIntensity: 1.7 })
            );
            jetRing.rotation.x = Math.PI / 2;
            jetRing.position.set(0, 0.24, 0);
            gGroup.add(vent, jetRing);
            gGroup.position.set(gx, gy + 0.1, gz);
            this.scene.add(gGroup);
            this.bouncePads.push({ id, x: gx, y: gy, z: gz, radius: 1.5, launchVy, cooldown: 0, mesh: gGroup });
        };
        makeGeyserPad('geyser_pad_1', -12.2, 0.65, 12.2, 12.8);
        makeGeyserPad('geyser_pad_2', 12.2, 3.35, -10.2, 12.8);

        // 6. 5 Temporary Crumbling Rock Ledges spanning the foaming Waterfall Ravine!
        const crumbSpecs = [
            [-7.4, 2.78, 1.2],
            [-3.7, 2.9, 0.0],
            [0.0, 3.02, -1.2],
            [3.7, 3.14, -2.4],
            [7.4, 3.26, -3.6]
        ];
        for (let i = 0; i < crumbSpecs.length; i += 1) {
            const [cx, cy, cz] = crumbSpecs[i];
            const cMat = new T.MeshStandardMaterial({ color: 0x94A3B8, emissive: 0xF59E0B, emissiveIntensity: 0.15, roughness: 0.88 });
            const ledge = new T.Mesh(new T.BoxGeometry(3.4, 0.44, 3.0), cMat);
            ledge.position.set(cx, cy - 0.18, cz);
            this.scene.add(ledge);
            this.dynamicPlatforms.push({
                id: `ravine_crumble_${i}`,
                type: 'crumbling_ledge',
                mesh: ledge,
                baseX: cx, baseY: cy, baseZ: cz, x: cx, y: cy, z: cz,
                prevX: cx, prevY: cy, prevZ: cz, w: 3.4, d: 3.0,
                state: 'solid', timer: 0, active: true
            });
        }

        const outcrops = [
            [-21.2, 16.5, 'ravine_cliff_sw'], [21.2, 16.5, 'ravine_cliff_se'],
            [-22.2, 1.0, 'ravine_cliff_w'], [22.2, -4.5, 'ravine_cliff_e']
        ];
        for (let i = 0; i < outcrops.length; i += 1) {
            const [ox, oz, label] = outcrops[i];
            if (typeof pbrApi.buildRockyCliffOutcrop === 'function') {
                this.scene.add(pbrApi.buildRockyCliffOutcrop(T, this.pbrTextureSet, { x: ox, y: 0.3, z: oz, scale: 1.18, rotationY: i * 1.1 }));
            }
            this._registerBoxCollider(ox, oz, 2.4, 2.8, 8.5, label);
        }
        if (typeof pbrApi.buildBranchingTree === 'function') {
            this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'pine', x: -16.0, y: 0.65, z: 20.4, scale: 1.1 }));
            this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'pine', x: 16.0, y: 0.65, z: 20.4, scale: 1.1 }));
            this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'pine', x: -14.8, y: 5.0, z: -26.8, scale: 1.16 }));
            this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'pine', x: 14.8, y: 5.0, z: -26.8, scale: 1.16 }));
        }

        this._buildBeaconPavilion(0.0, 5.0, -26.8);
        this._mountTorchBraziers([
            [-13.5, 0.65, 19.5], [13.5, 0.65, 19.5], [-19.2, 2.65, 5.6], [19.2, 3.35, -9.2], [-9.5, 5.0, -20.5], [9.5, 5.0, -20.5]
        ]);
    }

    // DAY 15 (v216 ~2x Expanded): Misty Ruins & Windbreak Battlements — preserves (0, 5.2) open chasm!
    _buildWeek3Day15MistyRuinsBattlements() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();

        // 1. South Ruins Courtyard (y = 0.65, z in [11, 21.5])
        const southCourt = new T.Mesh(new T.BoxGeometry(34.0, 1.4, 10.5), pm.stone);
        southCourt.position.set(0.0, -0.05, 16.25);
        this.scene.add(southCourt);
        this._registerWalkableZone(-17.0, 17.0, 11.0, 21.5, 0.65, 'd15_south_court');

        // 2. West & East Ruin Bastion Terraces (y = 2.5) joined by central stone bridge
        const westRuin = new T.Mesh(new T.BoxGeometry(10.0, 3.2, 11.5), pm.cliff);
        westRuin.position.set(-15.5, 0.9, 1.5);
        const westDeck = new T.Mesh(new T.BoxGeometry(10.2, 0.3, 11.7), pm.fortress);
        westDeck.position.set(-15.5, 2.42, 1.5);
        this.scene.add(westRuin, westDeck);
        this._registerWalkableZone(-20.6, -10.4, -4.3, 7.3, 2.5, 'd15_west_bastion');

        const midParapet = new T.Mesh(new T.BoxGeometry(21.6, 0.4, 4.0), pm.stone);
        midParapet.position.set(0.0, 2.34, -0.5);
        this.scene.add(midParapet);
        this._registerWalkableZone(-10.8, 10.8, -2.5, 1.5, 2.5, 'd15_mid_parapet');

        const eastRuin = new T.Mesh(new T.BoxGeometry(10.0, 3.2, 13.5), pm.cliff);
        eastRuin.position.set(15.5, 0.9, -2.5);
        const eastDeck = new T.Mesh(new T.BoxGeometry(10.2, 0.3, 13.7), pm.fortress);
        eastDeck.position.set(15.5, 2.42, -2.5);
        this.scene.add(eastRuin, eastDeck);
        this._registerWalkableZone(10.4, 20.6, -9.4, 4.4, 2.5, 'd15_east_bastion');

        // 3. High Ruins Summit Parapet (y = 4.6)
        const summitRock = new T.Mesh(new T.BoxGeometry(32.0, 5.0, 12.8), pm.cliff);
        summitRock.position.set(0.0, 2.1, -22.6);
        const summitDeck = new T.Mesh(new T.BoxGeometry(32.2, 0.34, 13.0), pm.fortress);
        summitDeck.position.set(0.0, 4.5, -22.6);
        this.scene.add(summitRock, summitDeck);
        this._registerWalkableZone(-16.1, 16.1, -29.0, -16.2, 4.6, 'd15_summit_parapet');

        // 4. Dual Rising Carved Stone Lifts (West 0.65 <-> 2.5 and East 2.5 <-> 4.6)
        const makeStoneLift = (id, lx, baseY, lz, ampY, phase) => {
            const lg = new T.Group();
            const slab = new T.Mesh(new T.BoxGeometry(4.2, 0.38, 4.4), pm.fortress);
            const runeTrim = new T.Mesh(new T.BoxGeometry(3.8, 0.12, 4.0), pm.gold);
            runeTrim.position.set(0, 0.22, 0);
            lg.add(slab, runeTrim);
            lg.position.set(lx, baseY - 0.17, lz);
            this.scene.add(lg);
            this.dynamicPlatforms.push({
                id, type: 'stone_lift', mesh: lg,
                baseX: lx, baseY, baseZ: lz, x: lx, y: baseY, z: lz,
                prevX: lx, prevY: baseY, prevZ: lz,
                w: 4.2, d: 4.4, ampY, speed: 1.25, phase, active: true
            });
        };
        makeStoneLift('d15_stone_lift_w', -12.8, 1.65, 9.2, 0.95, 0.0);
        makeStoneLift('d15_stone_lift_e', 12.8, 3.6, -12.8, 1.05, 1.4);

        if (typeof pbrApi.buildBattlementWall === 'function') {
            this.scene.add(pbrApi.buildBattlementWall(T, this.pbrTextureSet, { x: -20.2, y: 2.5, z: 1.5, length: 7.4, height: 2.2, rotationY: Math.PI * 0.5 }));
            this.scene.add(pbrApi.buildBattlementWall(T, this.pbrTextureSet, { x: 20.2, y: 2.5, z: -2.5, length: 7.4, height: 2.2, rotationY: Math.PI * 0.5 }));
            this.scene.add(pbrApi.buildBattlementWall(T, this.pbrTextureSet, { x: 0.0, y: 4.6, z: -28.6, length: 22.0, height: 2.4 }));
        }
        this._registerBoxCollider(-20.2, 1.5, 1.4, 7.4, 5.2, 'd15_battlement_w');
        this._registerBoxCollider(20.2, -2.5, 1.4, 7.4, 5.2, 'd15_battlement_e');

        const makeRuinsGust = (id, minX, maxX, minZ, maxZ, minY, dirX, dirZ, phase) => {
            const ribbonMat = new T.MeshStandardMaterial({
                color: 0xE0F2FE, emissive: 0x38BDF8, emissiveIntensity: 0.95, transparent: true, opacity: 0.28, side: T.DoubleSide
            });
            const ribbon = new T.Mesh(new T.BoxGeometry(maxX - minX, 1.35, maxZ - minZ), ribbonMat);
            ribbon.position.set((minX + maxX) * 0.5, minY + 1.2, (minZ + maxZ) * 0.5);
            this.scene.add(ribbon);
            this.windGustZones.push({
                id, minX, maxX, minZ, maxZ, minY, dirX, dirZ,
                force: 6.2, cycleSec: 5.6, activeStart: 3.4, phase,
                active: false, intensity: 0, mesh: ribbon
            });
        };
        makeRuinsGust('d15_gust_bridge', -7.6, 7.6, -2.4, 1.4, 2.0, 0, 1, 0.0);
        makeRuinsGust('d15_gust_summit', -7.5, 7.5, -18.8, -16.4, 4.1, 1, 0, 2.5);

        const wfMat = new T.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0284C7, emissiveIntensity: 0.58, transparent: true, opacity: 0.82 });
        this.waterfallMesh = new T.Mesh(new T.BoxGeometry(3.6, 5.2, 0.45), wfMat);
        this.waterfallMesh.position.set(-7.2, 2.4, -16.0);
        this.scene.add(this.waterfallMesh);
        this._registerBoxCollider(-7.2, -16.0, 3.6, 1.2, 5.4, 'd15_ruin_waterfall');

        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, ty, tz] of [[-15.8, 0.65, 20.2], [15.8, 0.65, 20.2], [-14.8, 4.6, -26.8], [14.8, 4.6, -26.8]]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'pine', x: tx, y: ty, z: tz, scale: 1.12 }));
            }
        }
        this._buildBeaconPavilion(0.0, 4.6, -26.8);
        this._mountTorchBraziers([
            [-9.6, 0.65, 19.6], [9.6, 0.65, 19.6], [-18.5, 2.5, 5.6], [18.5, 2.5, -7.2], [-9.2, 4.6, -20.2], [9.2, 4.6, -20.2]
        ]);
    }

    // DAY 16 (v216 ~2x Expanded): Twin-Bridge Pine Chasm — preserves (0, 5.2) open chasm!
    _buildWeek3Day16TwinBridgeChasm() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();

        const southBase = new T.Mesh(new T.BoxGeometry(34.0, 1.4, 10.5), pm.stone);
        southBase.position.set(0.0, -0.05, 16.25);
        this.scene.add(southBase);
        this._registerWalkableZone(-17.0, 17.0, 11.0, 21.5, 0.65, 'd16_south_base');

        const westCliff = new T.Mesh(new T.BoxGeometry(10.0, 3.1, 11.5), pm.cliff);
        westCliff.position.set(-15.5, 0.9, 1.5);
        const westTop = new T.Mesh(new T.BoxGeometry(10.2, 0.3, 11.7), pm.timber);
        westTop.position.set(-15.5, 2.38, 1.5);
        this.scene.add(westCliff, westTop);
        this._registerWalkableZone(-20.6, -10.4, -4.3, 7.3, 2.45, 'd16_west_cliff');

        const eastCliff = new T.Mesh(new T.BoxGeometry(10.0, 3.1, 13.5), pm.cliff);
        eastCliff.position.set(15.5, 0.9, -2.5);
        const eastTop = new T.Mesh(new T.BoxGeometry(10.2, 0.3, 13.7), pm.timber);
        eastTop.position.set(15.5, 2.38, -2.5);
        this.scene.add(eastCliff, eastTop);
        this._registerWalkableZone(10.4, 20.6, -9.4, 4.4, 2.45, 'd16_east_cliff');

        const summit = new T.Mesh(new T.BoxGeometry(32.0, 4.8, 12.8), pm.cliff);
        summit.position.set(0.0, 2.0, -22.6);
        const summitTop = new T.Mesh(new T.BoxGeometry(32.2, 0.34, 13.0), pm.stone);
        summitTop.position.set(0.0, 4.3, -22.6);
        this.scene.add(summit, summitTop);
        this._registerWalkableZone(-16.1, 16.1, -29.0, -16.2, 4.4, 'd16_summit_plateau');

        // 6 Twin Parallel Crumbling Weathered Timber Plank Bridges spanning the wider Pine Chasm!
        const plankSpecs = [
            [-6.4, 2.45, 1.8], [0.0, 2.45, 1.8], [6.4, 2.45, 1.8],
            [-6.4, 2.45, -2.4], [0.0, 2.45, -2.4], [6.4, 2.45, -2.4]
        ];
        for (let i = 0; i < plankSpecs.length; i += 1) {
            const [px, py, pz] = plankSpecs[i];
            const pMat = new T.MeshStandardMaterial({
                color: 0xA16207, map: pm.timber.map, emissive: 0xD97706, emissiveIntensity: 0.14, roughness: 0.85
            });
            const plank = new T.Mesh(new T.BoxGeometry(5.6, 0.34, 2.6), pMat);
            plank.position.set(px, py - 0.16, pz);
            this.scene.add(plank);
            this.dynamicPlatforms.push({
                id: `d16_crumble_plank_${i}`, type: 'crumbling_ledge', mesh: plank,
                baseX: px, baseY: py, baseZ: pz, x: px, y: py, z: pz,
                prevX: px, prevY: py, prevZ: pz, w: 5.6, d: 2.6,
                state: 'solid', timer: 0, active: true
            });
        }

        const makeUpdraftPad = (id, bx, by, bz, launchVy) => {
            const bg = new T.Group();
            const base = new T.Mesh(new T.CylinderGeometry(1.2, 1.42, 0.28, 12), pm.stone);
            const ring = new T.Mesh(
                new T.TorusGeometry(0.95, 0.16, 8, 22),
                new T.MeshStandardMaterial({ color: 0x34D399, emissive: 0x059669, emissiveIntensity: 1.65 })
            );
            ring.rotation.x = Math.PI * 0.5;
            ring.position.set(0, 0.24, 0);
            bg.add(base, ring);
            bg.position.set(bx, by + 0.1, bz);
            this.scene.add(bg);
            this.bouncePads.push({ id, x: bx, y: by, z: bz, radius: 1.5, launchVy, cooldown: 0, mesh: bg });
        };
        makeUpdraftPad('d16_updraft_1', -12.4, 0.65, 12.2, 12.6);
        makeUpdraftPad('d16_updraft_2', 12.4, 2.45, -8.8, 12.6);

        const wfMat = new T.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0284C7, emissiveIntensity: 0.6, transparent: true, opacity: 0.84 });
        this.waterfallMesh = new T.Mesh(new T.BoxGeometry(3.8, 5.4, 0.45), wfMat);
        this.waterfallMesh.position.set(0.0, 2.2, -16.0);
        this.scene.add(this.waterfallMesh);
        this._registerBoxCollider(0.0, -16.0, 3.8, 1.2, 5.4, 'd16_chasm_waterfall');

        const cliffs = [[-21.2, 15.5, 'd16_cliff_sw'], [21.2, 15.5, 'd16_cliff_se'], [-21.0, -22.0, 'd16_cliff_nw'], [21.0, -22.0, 'd16_cliff_ne']];
        for (let i = 0; i < cliffs.length; i += 1) {
            const [cx, cz, label] = cliffs[i];
            if (typeof pbrApi.buildRockyCliffOutcrop === 'function') {
                this.scene.add(pbrApi.buildRockyCliffOutcrop(T, this.pbrTextureSet, { x: cx, y: 0.3, z: cz, scale: 1.15, rotationY: i * 1.1 }));
            }
            this._registerBoxCollider(cx, cz, 2.4, 2.4, 8.0, label);
        }
        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, ty, tz] of [[-15.6, 0.65, 20.2], [15.6, 0.65, 20.2], [-14.8, 4.4, -26.8], [14.8, 4.4, -26.8]]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'pine', x: tx, y: ty, z: tz, scale: 1.12 }));
            }
        }
        this._buildBeaconPavilion(0.0, 4.4, -26.8);
        this._mountTorchBraziers([
            [-9.8, 0.65, 19.8], [9.8, 0.65, 19.8], [-11.0, 2.45, 4.8], [11.0, 2.45, -6.6], [-8.8, 4.4, -20.4], [8.8, 4.4, -20.4]
        ]);
    }

    // DAY 17 (v216 ~2x Expanded): Cascading Highland Gorge — preserves (2.5, 4.8) open gorge!
    _buildWeek3Day17CascadingGorgeSluice() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();

        const southTrail = new T.Mesh(new T.BoxGeometry(34.0, 1.4, 10.5), pm.stone);
        southTrail.position.set(0.0, -0.05, 16.25);
        this.scene.add(southTrail);
        this._registerWalkableZone(-17.0, 17.0, 11.0, 21.5, 0.65, 'd17_south_trail');

        const rampW = new T.Mesh(new T.BoxGeometry(5.2, 0.48, 5.6), pm.stone);
        rampW.position.set(-14.0, 1.48, 9.2);
        rampW.rotation.x = 0.3;
        this.scene.add(rampW);
        this._registerWalkableZone(-16.6, -11.4, 6.4, 12.0, 1.5, 'd17_ramp_w', (_x, z) => {
            const frac = Math.max(0, Math.min(1, (12.0 - z) / 5.6));
            return 0.65 + frac * 1.7;
        });

        const westTerrace = new T.Mesh(new T.BoxGeometry(10.5, 3.0, 11.0), pm.cliff);
        westTerrace.position.set(-15.5, 0.85, 2.0);
        const westDeck = new T.Mesh(new T.BoxGeometry(10.7, 0.3, 11.2), pm.mossy);
        westDeck.position.set(-15.5, 2.28, 2.0);
        this.scene.add(westTerrace, westDeck);
        this._registerWalkableZone(-20.8, -10.2, -3.6, 7.6, 2.35, 'd17_west_terrace');

        const eastTerrace = new T.Mesh(new T.BoxGeometry(10.5, 3.7, 13.0), pm.cliff);
        eastTerrace.position.set(15.5, 1.2, -3.5);
        const eastDeck = new T.Mesh(new T.BoxGeometry(10.7, 0.3, 13.2), pm.mossy);
        eastDeck.position.set(15.5, 2.98, -3.5);
        this.scene.add(eastTerrace, eastDeck);
        this._registerWalkableZone(10.2, 20.8, -10.1, 3.1, 3.05, 'd17_east_terrace');

        const rampE = new T.Mesh(new T.BoxGeometry(5.2, 0.48, 6.8), pm.stone);
        rampE.position.set(13.5, 3.95, -13.2);
        rampE.rotation.x = 0.28;
        this.scene.add(rampE);
        this._registerWalkableZone(10.9, 16.1, -16.6, -9.8, 3.95, 'd17_ramp_e', (_x, z) => {
            const frac = Math.max(0, Math.min(1, (-9.8 - z) / 6.8));
            return 3.05 + frac * 1.85;
        });

        const summit = new T.Mesh(new T.BoxGeometry(32.0, 5.3, 12.8), pm.cliff);
        summit.position.set(0.0, 2.25, -22.8);
        const summitTop = new T.Mesh(new T.BoxGeometry(32.2, 0.34, 13.0), pm.stone);
        summitTop.position.set(0.0, 4.8, -22.8);
        this.scene.add(summit, summitTop);
        this._registerWalkableZone(-16.1, 16.1, -29.2, -16.4, 4.9, 'd17_summit_crest');

        if (typeof pbrApi.buildAnimatedWaterfallSetPiece === 'function') {
            this.waterfallSetPiece = pbrApi.buildAnimatedWaterfallSetPiece(T, this.pbrTextureSet, {
                x: -0.5, y: 0.15, z: -16.0, width: 6.8, height: 8.8, rapidsLength: 24.0, graphicsMode: this.graphicsMode
            });
            this.scene.add(this.waterfallSetPiece.group);
            this.waterfallMesh = this.waterfallSetPiece.group;
        } else {
            const wfMat = new T.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0284C7, emissiveIntensity: 0.65, transparent: true, opacity: 0.85 });
            this.waterfallMesh = new T.Mesh(new T.BoxGeometry(6.4, 8.6, 0.6), wfMat);
            this.waterfallMesh.position.set(-0.5, 3.9, -16.0);
            this.scene.add(this.waterfallMesh);
        }
        this._registerBoxCollider(-0.5, -16.0, 6.4, 1.5, 8.6, 'd17_gorge_waterfall');

        // Wide Timed Sliding Rock-Gate Bridge spanning West <-> East gorge
        const gateMesh = new T.Mesh(new T.BoxGeometry(10.4, 0.46, 3.8), pm.fortress);
        gateMesh.position.set(0.0, 2.52, -0.8);
        this.scene.add(gateMesh);
        this.dynamicPlatforms.push({
            id: 'd17_sliding_rock_gate', type: 'sliding_gate', mesh: gateMesh,
            baseX: 0.0, baseY: 2.72, baseZ: -0.8, x: 0.0, y: 2.72, z: -0.8,
            prevX: 0.0, prevY: 2.72, prevZ: -0.8, w: 10.4, d: 3.8,
            ampX: 5.0, ampZ: 0.0, speed: 1.05, phase: 0.0, active: true
        });
        const swMat = new T.MeshStandardMaterial({ color: 0xF59E0B, emissive: 0xD97706, emissiveIntensity: 1.4 });
        const swMesh = new T.Mesh(new T.CylinderGeometry(0.45, 0.55, 1.2, 8), swMat);
        swMesh.position.set(-12.0, 2.95, 4.2);
        this.scene.add(swMesh);
        this.sluiceGateSwitch = { x: -12.0, y: 2.35, z: 4.2, radius: 2.1, triggered: false, mesh: swMesh };

        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, ty, tz] of [[-15.8, 0.65, 20.2], [15.8, 0.65, 20.2], [-14.8, 4.9, -27.0], [14.8, 4.9, -27.0]]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'pine', x: tx, y: ty, z: tz, scale: 1.12 }));
            }
        }
        this._buildBeaconPavilion(0.0, 4.9, -26.8);
        this._mountTorchBraziers([
            [-9.6, 0.65, 19.6], [9.6, 0.65, 19.6], [-18.5, 2.35, 5.6], [18.5, 3.05, -7.5], [-9.2, 4.9, -20.6], [9.2, 4.9, -20.6]
        ]);
    }

    // DAY 18 (v216 ~2x Expanded): Sunlit Coastal Bluff & Tidal Atolls — preserves (0, 5.2) open cove!
    _buildWeek3Day18CoastalBluffTidalAtolls() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        const sandMat = new T.MeshStandardMaterial({ color: 0xFDE68A, roughness: 0.86, flatShading: true });
        const coveWaterMat = new T.MeshStandardMaterial({ color: 0x22D3EE, emissive: 0x0891B2, emissiveIntensity: 0.28, transparent: true, opacity: 0.42 });

        const coveFilm = new T.Mesh(new T.PlaneGeometry(52.0, 52.0), coveWaterMat);
        coveFilm.rotation.x = -Math.PI * 0.5;
        coveFilm.position.set(0.0, 0.16, -3.0);
        this.scene.add(coveFilm);

        const southBluff = new T.Mesh(new T.BoxGeometry(34.0, 1.4, 10.2), pm.stone);
        southBluff.position.set(0.0, -0.05, 16.4);
        const southSand = new T.Mesh(new T.BoxGeometry(33.2, 0.14, 9.6), sandMat);
        southSand.position.set(0.0, 0.62, 16.4);
        this.scene.add(southBluff, southSand);
        this._registerWalkableZone(-17.0, 17.0, 11.3, 21.5, 0.65, 'd18_south_bluff');

        const westAtoll = new T.Mesh(new T.BoxGeometry(10.5, 2.2, 11.0), pm.mossy);
        westAtoll.position.set(-16.0, 0.35, 1.5);
        const westSand = new T.Mesh(new T.BoxGeometry(10.0, 0.18, 10.4), sandMat);
        westSand.position.set(-16.0, 1.4, 1.5);
        this.scene.add(westAtoll, westSand);
        this._registerWalkableZone(-21.2, -10.8, -4.0, 7.0, 1.45, 'd18_west_atoll');

        const eastAtoll = new T.Mesh(new T.BoxGeometry(10.5, 2.6, 12.0), pm.mossy);
        eastAtoll.position.set(16.0, 0.55, -2.5);
        const eastSand = new T.Mesh(new T.BoxGeometry(10.0, 0.18, 11.4), sandMat);
        eastSand.position.set(16.0, 1.8, -2.5);
        this.scene.add(eastAtoll, eastSand);
        this._registerWalkableZone(10.8, 21.2, -8.5, 3.5, 1.85, 'd18_east_atoll');

        const horizonBluff = new T.Mesh(new T.BoxGeometry(32.0, 3.8, 12.8), pm.cliff);
        horizonBluff.position.set(0.0, 1.5, -22.6);
        const horizonTop = new T.Mesh(new T.BoxGeometry(32.2, 0.32, 13.0), pm.stone);
        horizonTop.position.set(0.0, 3.32, -22.6);
        this.scene.add(horizonBluff, horizonTop);
        this._registerWalkableZone(-16.1, 16.1, -29.0, -16.2, 3.4, 'd18_horizon_overlook');

        // 7 Rising/Sinking Tidal Stepping Stones linking the expanded coastal bluff & atolls
        const tidalSpecs = [
            [-11.6, 9.2, 0.0],
            [-7.2, 0.4, 0.7],
            [-2.4, -0.4, 1.4],
            [2.4, -0.8, 2.1],
            [7.2, -1.6, 2.8],
            [11.4, -10.6, 0.9],
            [9.6, -13.8, 1.9]
        ];
        for (let i = 0; i < tidalSpecs.length; i += 1) {
            const [tx, tz, ph] = tidalSpecs[i];
            const tMat = new T.MeshStandardMaterial({
                color: 0x99F6E4, emissive: 0x14B8A6, emissiveIntensity: 0.45, roughness: 0.72
            });
            const stone = new T.Mesh(new T.CylinderGeometry(2.05, 2.25, 0.54, 8), tMat);
            stone.position.set(tx, 0.9, tz);
            this.scene.add(stone);
            this.dynamicPlatforms.push({
                id: `d18_tidal_atoll_${i}`, type: 'tidal_stone', mesh: stone,
                baseX: tx, baseY: 1.25, baseZ: tz, x: tx, y: 1.25, z: tz,
                prevX: tx, prevY: 1.25, prevZ: tz, w: 4.1, d: 4.1,
                speed: 1.25, phase: ph, active: true
            });
        }

        const wfMat = new T.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0284C7, emissiveIntensity: 0.62, transparent: true, opacity: 0.84 });
        this.waterfallMesh = new T.Mesh(new T.BoxGeometry(3.6, 4.4, 0.45), wfMat);
        this.waterfallMesh.position.set(-7.5, 1.8, -16.0);
        this.scene.add(this.waterfallMesh);
        this._registerBoxCollider(-7.5, -16.0, 3.6, 1.2, 4.4, 'd18_coastal_cascade');

        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, ty, tz, style] of [
                [-15.2, 0.65, 20.0, 'palm'], [15.2, 0.65, 20.0, 'palm'],
                [-19.2, 1.45, 4.4, 'palm'], [19.2, 1.85, -5.4, 'palm'],
                [-14.6, 3.4, -26.4, 'pine'], [14.6, 3.4, -26.4, 'pine']
            ]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style, x: tx, y: ty, z: tz, scale: 1.1 }));
            }
        }
        this._buildBeaconPavilion(0.0, 3.4, -26.8);
        this._mountTorchBraziers([
            [-9.6, 0.65, 19.6], [9.6, 0.65, 19.6], [-19.4, 1.45, -2.6], [19.4, 1.85, 1.6], [-9.0, 3.4, -19.8], [9.0, 3.4, -19.8]
        ]);
    }

    // DAY 21 (v216 ~2x Expanded Co-Op Op 3): Illuminated Bell-Sanctuary & Reef Citadel — preserves (0, 5.2) open chasm!
    _buildWeek3Day21SummitBellSanctuaryCitadel() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();

        const southPlaza = new T.Mesh(new T.BoxGeometry(34.0, 1.4, 10.5), pm.stone);
        southPlaza.position.set(0.0, -0.05, 16.25);
        this.scene.add(southPlaza);
        this._registerWalkableZone(-17.0, 17.0, 11.0, 21.5, 0.65, 'd21_south_plaza');

        const rampW = new T.Mesh(new T.BoxGeometry(4.8, 0.45, 5.8), pm.timber);
        rampW.position.set(-14.5, 1.5, 8.8);
        rampW.rotation.x = 0.3;
        this.scene.add(rampW);
        this._registerWalkableZone(-16.9, -12.1, 5.8, 11.8, 1.5, 'd21_ramp_w', (_x, z) => {
            const frac = Math.max(0, Math.min(1, (11.8 - z) / 6.0));
            return 0.65 + frac * 1.8;
        });

        const rampE = new T.Mesh(new T.BoxGeometry(4.8, 0.45, 5.8), pm.timber);
        rampE.position.set(14.5, 1.5, 8.8);
        rampE.rotation.x = 0.3;
        this.scene.add(rampE);
        this._registerWalkableZone(12.1, 16.9, 5.8, 11.8, 1.5, 'd21_ramp_e', (_x, z) => {
            const frac = Math.max(0, Math.min(1, (11.8 - z) / 6.0));
            return 0.65 + frac * 1.8;
        });

        const westSwitch = new T.Mesh(new T.BoxGeometry(10.0, 3.1, 12.2), pm.cliff);
        westSwitch.position.set(-15.5, 0.9, 0.0);
        const westDeck = new T.Mesh(new T.BoxGeometry(10.2, 0.3, 12.4), pm.mossy);
        westDeck.position.set(-15.5, 2.38, 0.0);
        this.scene.add(westSwitch, westDeck);
        this._registerWalkableZone(-20.6, -10.4, -6.2, 6.2, 2.45, 'd21_west_coop_terrace');

        const eastSwitch = new T.Mesh(new T.BoxGeometry(10.0, 3.1, 12.2), pm.cliff);
        eastSwitch.position.set(15.5, 0.9, 0.0);
        const eastDeck = new T.Mesh(new T.BoxGeometry(10.2, 0.3, 12.4), pm.mossy);
        eastDeck.position.set(15.5, 2.38, 0.0);
        this.scene.add(eastSwitch, eastDeck);
        this._registerWalkableZone(10.4, 20.6, -6.2, 6.2, 2.45, 'd21_east_coop_terrace');

        const citadelRock = new T.Mesh(new T.BoxGeometry(34.0, 5.0, 14.2), pm.cliff);
        citadelRock.position.set(0.0, 2.1, -22.5);
        const citadelTop = new T.Mesh(new T.BoxGeometry(34.2, 0.36, 14.4), pm.stone);
        citadelTop.position.set(0.0, 4.5, -22.5);
        this.scene.add(citadelRock, citadelTop);
        this._registerWalkableZone(-17.1, 17.1, -29.6, -15.4, 4.6, 'd21_citadel_plaza');

        const makeFerryBridge = (id, bx, by, bz, ampX, ampZ, phase, type = 'moving_barge') => {
            const bg = new T.Group();
            const deck = new T.Mesh(new T.BoxGeometry(5.6, 0.34, 4.0), pm.timber);
            const trim = new T.Mesh(new T.BoxGeometry(5.7, 0.14, 0.24), pm.gold);
            trim.position.set(0, 0.16, 1.85);
            const trimB = new T.Mesh(new T.BoxGeometry(5.7, 0.14, 0.24), pm.gold);
            trimB.position.set(0, 0.16, -1.85);
            bg.add(deck, trim, trimB);
            bg.position.set(bx, by - 0.16, bz);
            this.scene.add(bg);
            this.dynamicPlatforms.push({
                id, type, mesh: bg,
                baseX: bx, baseY: by, baseZ: bz, x: bx, y: by, z: bz,
                prevX: bx, prevY: by, prevZ: bz, w: 5.6, d: 4.0,
                ampX, ampZ, ampY: type === 'stone_lift' ? 1.1 : 0, speed: 1.08, phase, active: true
            });
        };
        makeFerryBridge('d21_ferry_mid', 0.0, 2.45, 0.0, 5.2, 0.0, 0.0, 'moving_barge');
        makeFerryBridge('d21_ferry_summit_w', -12.4, 3.55, -10.8, 0.0, 0.0, 0.6, 'stone_lift');
        makeFerryBridge('d21_ferry_summit_e', 12.4, 3.55, -10.8, 0.0, 0.0, 2.2, 'stone_lift');

        if (typeof pbrApi.buildLagoonBellSanctuaryLandmark === 'function') {
            this.bellSanctuaryHandle = pbrApi.buildLagoonBellSanctuaryLandmark(T, this.pbrTextureSet, {
                x: 0.0, y: 4.6, z: -26.5, radius: 3.0, height: 8.2, graphicsMode: this.graphicsMode
            });
            this.scene.add(this.bellSanctuaryHandle.group);
        } else {
            this._buildBeaconPavilion(0.0, 4.6, -26.5);
        }
        this._registerBoxCollider(0.0, -26.5, 6.4, 5.6, 15.5, 'd21_bell_sanctuary_citadel');

        if (typeof pbrApi.buildAnimatedWaterfallSetPiece === 'function') {
            this.waterfallSetPiece = pbrApi.buildAnimatedWaterfallSetPiece(T, this.pbrTextureSet, {
                x: 0.0, y: 0.2, z: -15.2, width: 4.8, height: 5.8, rapidsLength: 14.0, graphicsMode: this.graphicsMode
            });
            this.scene.add(this.waterfallSetPiece.group);
            this.waterfallMesh = this.waterfallSetPiece.group;
        } else {
            const wfMat = new T.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0284C7, emissiveIntensity: 0.62, transparent: true, opacity: 0.84 });
            this.waterfallMesh = new T.Mesh(new T.BoxGeometry(4.4, 5.6, 0.5), wfMat);
            this.waterfallMesh.position.set(0.0, 2.6, -15.2);
            this.scene.add(this.waterfallMesh);
        }
        this._registerBoxCollider(0.0, -15.2, 4.4, 1.2, 5.6, 'd21_citadel_waterfall');

        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, ty, tz, style] of [
                [-15.6, 0.65, 20.0, 'palm'], [15.6, 0.65, 20.0, 'palm'],
                [-15.2, 4.6, -26.8, 'pine'], [15.2, 4.6, -26.8, 'pine']
            ]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style, x: tx, y: ty, z: tz, scale: 1.12 }));
            }
        }
        this._mountTorchBraziers([
            [-9.5, 0.65, 19.6], [9.5, 0.65, 19.6], [-18.4, 2.45, 4.2], [18.4, 2.45, 4.2],
            [-9.8, 4.6, -18.6], [9.8, 4.6, -18.6], [-5.4, 4.6, -23.5], [5.4, 4.6, -23.5]
        ]);
    }

    // Default Highland Switchback Ridge (fallback)
    _buildDefaultMountainRidgeBiome() {
        const T = this.THREE;
        const cliffMat = new T.MeshStandardMaterial({ color: 0x6B7280, roughness: 0.9, flatShading: true });
        const grassMat = new T.MeshStandardMaterial({ color: 0x3F8E47, roughness: 0.86, flatShading: true });
        const pathMat = new T.MeshStandardMaterial({ color: 0xD6D3D1, roughness: 0.88, flatShading: true });
        const bridgeWood = new T.MeshStandardMaterial({ color: 0x92400E, roughness: 0.82 });

        // Tier 1 (South Trailhead Plateau, y = 0.65)
        const tier1 = new T.Mesh(new T.BoxGeometry(24.0, 1.4, 11.5), grassMat);
        tier1.position.set(0, -0.05, 10.2);
        this.scene.add(tier1);
        this._registerWalkableZone(-12.0, 12.0, 4.45, 16.0, 0.65, 'ridge_t1');

        // Stone Ramp 1 -> 2 (East side switchback)
        const ramp1 = new T.Mesh(new T.BoxGeometry(5.8, 0.6, 5.2), pathMat);
        ramp1.position.set(4.5, 1.75, 3.5);
        ramp1.rotation.x = 0.48;
        this.scene.add(ramp1);
        this._registerWalkableZone(1.6, 7.4, 0.9, 6.1, 1.8, 'ridge_ramp1');

        // Tier 2 (Mid Canyon Split Ledges + Wooden Suspension Bridge, y = 3.0)
        const tier2West = new T.Mesh(new T.BoxGeometry(10.0, 3.6, 9.5), cliffMat);
        tier2West.position.set(-7.5, 1.2, -3.0);
        const tier2East = new T.Mesh(new T.BoxGeometry(10.0, 3.6, 9.5), cliffMat);
        tier2East.position.set(7.5, 1.2, -3.0);
        const tier2TopW = new T.Mesh(new T.BoxGeometry(10.2, 0.45, 9.6), grassMat);
        tier2TopW.position.set(-7.5, 2.85, -3.0);
        const tier2TopE = new T.Mesh(new T.BoxGeometry(10.2, 0.45, 9.6), grassMat);
        tier2TopE.position.set(7.5, 2.85, -3.0);
        this.scene.add(tier2West, tier2East, tier2TopW, tier2TopE);
        this._registerWalkableZone(-12.6, -2.4, -7.8, 1.8, 3.0, 'ridge_t2_west');
        this._registerWalkableZone(2.4, 12.6, -7.8, 1.8, 3.0, 'ridge_t2_east');

        // Wooden Suspension Bridge spanning the mid canyon gap
        const bridgeDeck = new T.Mesh(new T.BoxGeometry(6.8, 0.35, 3.8), bridgeWood);
        bridgeDeck.position.set(0, 2.86, -3.0);
        this.scene.add(bridgeDeck);
        this._registerWalkableZone(-3.4, 3.4, -4.9, -1.1, 3.0, 'ridge_bridge');
        for (const bx of [-2.8, 2.8]) {
            for (const bz of [-4.7, -1.3]) {
                const post = new T.Mesh(new T.CylinderGeometry(0.12, 0.14, 1.8, 6), bridgeWood);
                post.position.set(bx, 3.7, bz);
                this.scene.add(post);
            }
        }

        // Stone Ramp 2 -> 3 (West side switchback)
        const ramp2 = new T.Mesh(new T.BoxGeometry(5.8, 0.6, 5.2), pathMat);
        ramp2.position.set(-4.5, 4.1, -9.5);
        ramp2.rotation.x = 0.48;
        this.scene.add(ramp2);
        this._registerWalkableZone(-7.4, -1.6, -12.1, -6.9, 4.2, 'ridge_ramp2');

        // Tier 3 (Highland Summit Lookout, y = 5.4)
        const tier3 = new T.Mesh(new T.BoxGeometry(22.0, 6.0, 10.5), cliffMat);
        tier3.position.set(0, 2.4, -16.2);
        const tier3Top = new T.Mesh(new T.BoxGeometry(22.2, 0.5, 10.6), grassMat);
        tier3Top.position.set(0, 5.22, -16.2);
        this.scene.add(tier3, tier3Top);
        this._registerWalkableZone(-11.1, 11.1, -21.5, -10.9, 5.4, 'ridge_t3');

        // Cascading Animated Blue Waterfall pouring down the canyon face
        const wfMat = new T.MeshStandardMaterial({
            color: 0x38BDF8,
            emissive: 0x0284C7,
            emissiveIntensity: 0.55,
            transparent: true,
            opacity: 0.82
        });
        this.waterfallMesh = new T.Mesh(new T.BoxGeometry(3.2, 6.4, 0.45), wfMat);
        this.waterfallMesh.position.set(0, 2.6, -10.8);
        this.scene.add(this.waterfallMesh);
        this._registerBoxCollider(0, -10.8, 3.4, 1.0, 5.0, 'waterfall_cliff');

        // Summit Lookout Pavilion (positioned with >=1.7m clear plaza before it)
        this._buildBeaconPavilion(0, 5.4, -18.2);
    }

    // -------------------------------------------------------------------------
    // BIOME 4: coral_lagoon — Week 3 (Days 19–20) & Week 4 (Days 22–25 ~2x Expanded) Reef Courses
    // -------------------------------------------------------------------------
    _buildCoralLagoonBiome() {
        const variant = this.dayVariant || 'coral_lagoon';
        if (variant === 'crystal_lagoon_ferry_rafts') {
            this._buildWeek3Day19CrystalLagoonFerryRafts();
        } else if (variant === 'sunken_reef_sanctuary_arches') {
            this._buildWeek3Day20SunkenReefSanctuaryArches();
        } else if (variant === 'coral_sandbar_causeway') {
            this._buildWeek4Day22CoralSandbarCauseway();
        } else if (variant === 'star_lantern_outrigger_cove') {
            this._buildWeek4Day23StarLanternOutriggerCove();
        } else if (variant === 'tidepool_stone_terraces') {
            this._buildWeek4Day24TidepoolStoneTerraces();
        } else if (variant === 'lower_heritage_steps') {
            this._buildWeek4Day25LowerHeritageSteps();
        } else {
            this._buildDefaultCoralLagoonBiome();
        }
    }

    _mountCapizStarLanterns(spots = []) {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        if (typeof pbrApi.buildCapizStarLantern !== 'function' || !Array.isArray(spots)) return;
        const isEco = this.graphicsMode === 'eco';
        const limit = isEco ? Math.min(4, spots.length) : spots.length;
        for (let i = 0; i < limit; i += 1) {
            const sp = spots[i];
            const star = pbrApi.buildCapizStarLantern(T, this.pbrTextureSet, {
                x: sp.x,
                y: sp.y || 0.45,
                z: sp.z,
                postHeight: sp.postHeight || 3.1,
                starScale: sp.starScale || 0.95,
                stonePost: Boolean(sp.stonePost),
                accentHex: sp.accentHex || (i % 2 === 0 ? 0x38BDF8 : 0xF43F5E)
            });
            this.scene.add(star.group);
            this.capizLanternHandles.push(star);
        }
    }

    _mountCoralAndFishBackdrop(span = 36.0) {
        const T = this.THREE;
        const safeSpan = Math.max(36.0, Number(span) || 36.0);
        const sandFloorMat = new T.MeshStandardMaterial({ color: 0x99F6E4, roughness: 0.88, flatShading: true });
        const waterSurfaceMat = new T.MeshStandardMaterial({
            color: 0x22D3EE,
            emissive: 0x0891B2,
            emissiveIntensity: 0.25,
            transparent: true,
            opacity: 0.36
        });
        const floor = new T.Mesh(new T.BoxGeometry(safeSpan, 0.8, safeSpan), sandFloorMat);
        floor.position.set(0, -0.55, -1.0);
        this.scene.add(floor);
        const waterFilm = new T.Mesh(new T.PlaneGeometry(safeSpan + 4.0, safeSpan + 4.0), waterSurfaceMat);
        waterFilm.rotation.x = -Math.PI / 2;
        waterFilm.position.set(0, 0.16, -1.0);
        this.scene.add(waterFilm);

        if (typeof T.InstancedMesh === 'function') {
            const coralCount = this.graphicsMode === 'eco' ? 14 : 24;
            const cGeom = new T.OctahedronGeometry(0.65, 0);
            const cMat = new T.MeshStandardMaterial({
                color: 0xF472B6, emissive: 0xEC4899, emissiveIntensity: 0.5, roughness: 0.6
            });
            this.coralInstancedMesh = new T.InstancedMesh(cGeom, cMat, coralCount);
            const spreadScale = safeSpan / 36.0;
            for (let i = 0; i < coralCount; i += 1) {
                const side = i % 2 === 0 ? -1 : 1;
                const cx = side * (5.2 + (i % 6) * 2.1) * spreadScale;
                const cz = (-13.0 + i * 1.15) * spreadScale;
                this._dummy.position.set(cx, 0.55, cz);
                this._dummy.rotation.set(0, i * 0.6, 0);
                const sc = 0.75 + (i % 3) * 0.35;
                this._dummy.scale.set(sc, sc * 1.3, sc);
                this._dummy.updateMatrix();
                this.coralInstancedMesh.setMatrixAt(i, this._dummy.matrix);
            }
            this.scene.add(this.coralInstancedMesh);
        }

        this.fishMeshes = [];
        const fishMat = new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 0.42 });
        const fishCount = this.graphicsMode === 'eco' ? 6 : 10;
        for (let i = 0; i < fishCount; i += 1) {
            const fish = new T.Mesh(new T.ConeGeometry(0.24, 0.9, 5), fishMat);
            fish.rotation.z = Math.PI / 2;
            fish.position.set(Math.cos(i) * 7, 3.6 + (i % 3) * 0.7, Math.sin(i) * 7);
            this.scene.add(fish);
            this.fishMeshes.push(fish);
        }
    }

    // DAY 22 (Week 4 ~2x Expanded): Coral Sandbar Causeway — Bamboo Nipa Resting Huts & Tidal Stepping Bridges
    _buildWeek4Day22CoralSandbarCauseway() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        this._mountCoralAndFishBackdrop(62.0);
        const sandMat = new T.MeshStandardMaterial({ color: 0xFDE68A, roughness: 0.9, flatShading: true });

        // 1. Expanded South Entry Sandbar + West & East Resting-Hut Sandbars + North Sanctuary Sandbar
        const sandbars = [
            [0.0, 20.0, 20.0, 7.6, 'd22_south_sandbar'],
            [-16.5, 5.5, 11.6, 10.0, 'd22_west_nipa_sandbar'],
            [16.5, -3.5, 11.6, 10.0, 'd22_east_nipa_sandbar'],
            [0.0, -22.5, 18.0, 11.0, 'd22_north_sanctuary_sandbar']
        ];
        for (let i = 0; i < sandbars.length; i += 1) {
            const [sx, sz, sw, sd, label] = sandbars[i];
            const base = new T.Mesh(new T.BoxGeometry(sw, 0.78, sd), sandMat);
            base.position.set(sx, 0.08, sz);
            const pathTop = new T.Mesh(new T.BoxGeometry(sw - 1.2, 0.14, sd - 1.2), pm.stone);
            pathTop.position.set(sx, 0.44, sz);
            this.scene.add(base, pathTop);
            this._registerWalkableZone(sx - sw * 0.5, sx + sw * 0.5, sz - sd * 0.5, sz + sd * 0.5, 0.45, label);
        }

        // 2. Central sandbar connector hub & tidal stepping bridges linking the wide lagoon spans!
        const hub = new T.Mesh(new T.BoxGeometry(8.8, 0.76, 8.8), sandMat);
        hub.position.set(0.0, 0.08, 1.0);
        this.scene.add(hub);
        this._registerWalkableZone(-4.4, 4.4, -3.4, 5.4, 0.45, 'd22_central_sandbar_hub');

        const tidalBridges = [
            [-6.4, 13.8, 0.0], [-10.8, 10.2, 0.9],
            [-7.4, 2.8, 1.6], [7.4, -1.0, 2.5],
            [9.8, -11.6, 3.2], [5.4, -15.8, 4.1]
        ];
        for (let i = 0; i < tidalBridges.length; i += 1) {
            const [tx, tz, ph] = tidalBridges[i];
            const plank = new T.Mesh(new T.BoxGeometry(4.4, 0.45, 4.2), pm.timber);
            plank.position.set(tx, 0.28, tz);
            this.scene.add(plank);
            this.dynamicPlatforms.push({
                id: `d22_tidal_bridge_${i}`, type: 'tidal_stone', mesh: plank,
                baseX: tx, baseY: 0.45, baseZ: tz, x: tx, y: 0.45, z: tz,
                prevX: tx, prevY: 0.45, prevZ: tz, w: 4.4, d: 4.2,
                ampY: 0.62, speed: 1.15, phase: ph, active: true
            });
        }

        // 3. Bamboo Nipa Resting Huts, Fiesta Bunting & Glowing Capiz Star-Lanterns!
        if (typeof pbrApi.buildBambooNipaPavilion === 'function') {
            this.scene.add(pbrApi.buildBambooNipaPavilion(T, this.pbrTextureSet, { x: -20.2, y: 0.45, z: 8.2, rotationY: 0.72, scale: 0.98 }));
            this.scene.add(pbrApi.buildBambooNipaPavilion(T, this.pbrTextureSet, { x: 20.2, y: 0.45, z: -6.2, rotationY: -0.72, scale: 0.98 }));
            this.scene.add(pbrApi.buildBambooNipaPavilion(T, this.pbrTextureSet, { x: -6.8, y: 0.45, z: -25.6, rotationY: 0.35, scale: 0.92 }));
        }
        if (typeof pbrApi.buildFiestaBuntingLine === 'function') {
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 0.0, y: 0.45, z: 16.5, span: 11.0, graphicsMode: this.graphicsMode }));
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 0.0, y: 0.45, z: -17.5, span: 11.4, graphicsMode: this.graphicsMode }));
        }
        this._mountCapizStarLanterns([
            { x: -6.5, y: 0.45, z: 17.5 }, { x: 6.5, y: 0.45, z: 17.5 },
            { x: -12.5, y: 0.45, z: 8.8 }, { x: 12.5, y: 0.45, z: -0.4 },
            { x: -6.2, y: 0.45, z: -18.5 }, { x: 6.2, y: 0.45, z: -18.5 }
        ]);
        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, tz] of [[-8.8, 22.8], [8.8, 22.8], [-21.2, 2.2], [21.2, -0.5], [-8.2, -26.8], [8.2, -26.8]]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'palm', x: tx, y: 0.45, z: tz, scale: 1.12 }));
            }
        }
        this._buildBeaconPavilion(0.0, 0.45, -26.8);
        this._mountTorchBraziers([
            [-7.2, 0.45, 22.0], [7.2, 0.45, 22.0], [-19.2, 0.45, 3.2], [19.2, 0.45, -1.2], [-6.8, 0.45, -24.5], [6.8, 0.45, -24.5]
        ]);
    }

    // DAY 23 (Week 4 ~2x Expanded): Star-Lantern Pier & Outrigger Cove — Bamboo Ferry Rafts & Fiesta Arches
    _buildWeek4Day23StarLanternOutriggerCove() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        this._mountCoralAndFishBackdrop(62.0);

        // 1. Wide Star-Lantern Timber Pier (South) + Distant West/East Reef Headlands + North Cove Sanctuary
        const piers = [
            [0.0, 20.5, 20.0, 7.6, pm.timber, 'd23_star_lantern_pier'],
            [-17.0, 3.0, 11.4, 9.8, pm.stone, 'd23_west_headland'],
            [17.0, -4.0, 11.4, 9.8, pm.stone, 'd23_east_headland'],
            [0.0, -23.0, 18.0, 11.0, pm.stone, 'd23_north_cove_sanctuary']
        ];
        for (let i = 0; i < piers.length; i += 1) {
            const [px, pz, pw, pd, mat, label] = piers[i];
            const slab = new T.Mesh(new T.BoxGeometry(pw, 0.72, pd), mat);
            slab.position.set(px, 0.1, pz);
            this.scene.add(slab);
            this._registerWalkableZone(px - pw * 0.5, px + pw * 0.5, pz - pd * 0.5, pz + pd * 0.5, 0.45, label);
        }

        // 2. Three Wide Moving Bamboo Ferry Rafts gliding across the expansive Outrigger Cove!
        const raftSpecs = [
            ['d23_bamboo_ferry_sw', -8.8, 12.2, 4.2, 3.4, 0.0],
            ['d23_bamboo_ferry_mid', 0.0, -0.5, 9.2, 1.4, 1.35],
            ['d23_bamboo_ferry_ne', 8.8, -13.2, 4.4, 3.6, 2.7]
        ];
        const bambooMat = new T.MeshStandardMaterial({ color: 0xC8A96A, roughness: 0.78 });
        for (let i = 0; i < raftSpecs.length; i += 1) {
            const [id, rx, rz, ax, az, ph] = raftSpecs[i];
            const rg = new T.Group();
            const deck = new T.Mesh(new T.BoxGeometry(5.2, 0.32, 4.4), bambooMat);
            const floatL = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 5.4, 6), pm.darkTimber);
            floatL.rotation.x = Math.PI * 0.5;
            floatL.position.set(-2.75, -0.05, 0);
            const floatR = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 5.4, 6), pm.darkTimber);
            floatR.rotation.x = Math.PI * 0.5;
            floatR.position.set(2.75, -0.05, 0);
            const lantern = new T.Mesh(new T.OctahedronGeometry(0.32, 0), pm.warmWin);
            lantern.position.set(0, 1.05, 1.7);
            rg.add(deck, floatL, floatR, lantern);
            rg.position.set(rx, 0.28, rz);
            this.scene.add(rg);
            this.dynamicPlatforms.push({
                id, type: 'moving_barge', mesh: rg,
                baseX: rx, baseY: 0.45, baseZ: rz, x: rx, y: 0.45, z: rz,
                prevX: rx, prevY: 0.45, prevZ: rz, w: 5.2, d: 4.4,
                ampX: ax, ampZ: az, speed: 0.78, phase: ph, active: true
            });
        }

        // 3. Fiesta Bunting Arches, Bamboo Nipa Cove Pavilion & Star-Lantern Pier Posts!
        if (typeof pbrApi.buildFiestaBuntingLine === 'function') {
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 0.0, y: 0.45, z: 17.4, span: 12.6, graphicsMode: this.graphicsMode }));
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: -17.0, y: 0.45, z: 6.2, span: 8.6, graphicsMode: this.graphicsMode }));
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 17.0, y: 0.45, z: -0.6, span: 8.6, graphicsMode: this.graphicsMode }));
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 0.0, y: 0.45, z: -18.2, span: 12.0, graphicsMode: this.graphicsMode }));
        }
        if (typeof pbrApi.buildBambooNipaPavilion === 'function') {
            this.scene.add(pbrApi.buildBambooNipaPavilion(T, this.pbrTextureSet, { x: -20.5, y: 0.45, z: 0.2, rotationY: 1.15, scale: 0.96 }));
            this.scene.add(pbrApi.buildBambooNipaPavilion(T, this.pbrTextureSet, { x: 20.5, y: 0.45, z: -6.8, rotationY: -1.15, scale: 0.96 }));
        }
        this._mountCapizStarLanterns([
            { x: -7.8, y: 0.45, z: 17.8 }, { x: 7.8, y: 0.45, z: 17.8 },
            { x: -13.2, y: 0.45, z: 5.5 }, { x: 13.2, y: 0.45, z: -1.5 },
            { x: -6.8, y: 0.45, z: -18.8 }, { x: 6.8, y: 0.45, z: -18.8 }
        ]);
        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, tz] of [[-8.6, 23.2], [8.6, 23.2], [-21.4, 6.2], [21.4, -1.2], [-8.0, -27.2], [8.0, -27.2]]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'palm', x: tx, y: 0.45, z: tz, scale: 1.1 }));
            }
        }
        this._buildBeaconPavilion(0.0, 0.45, -27.2);
        this._mountTorchBraziers([
            [-7.6, 0.45, 22.8], [7.6, 0.45, 22.8], [-19.8, 0.45, 6.0], [19.8, 0.45, -7.2], [-6.8, 0.45, -25.0], [6.8, 0.45, -25.0]
        ]);
    }

    // DAY 24 (Week 4 ~2x Expanded): Tidepool Stone Terraces — Coral-Stone Archways, Bamboo Catwalks & Reef Bounce Pads
    _buildWeek4Day24TidepoolStoneTerraces() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        this._mountCoralAndFishBackdrop(62.0);

        // 1. South Entry Reef Pad (y=0.45) + Wide Elevated Coral-Stone Terraces (y=1.85, 2.25, 3.15)
        const southPad = new T.Mesh(new T.BoxGeometry(20.0, 0.72, 7.6), pm.stone);
        southPad.position.set(0.0, 0.1, 20.5);
        this.scene.add(southPad);
        this._registerWalkableZone(-10.0, 10.0, 16.7, 24.3, 0.45, 'd24_south_reef_pad');

        const westTerrace = new T.Mesh(new T.BoxGeometry(11.6, 2.4, 10.4), pm.mossy);
        westTerrace.position.set(-16.0, 0.65, 4.0);
        this.scene.add(westTerrace);
        this._registerWalkableZone(-21.8, -10.2, -1.2, 9.2, 1.85, 'd24_west_coral_terrace');

        const eastTerrace = new T.Mesh(new T.BoxGeometry(11.6, 2.8, 10.8), pm.mossy);
        eastTerrace.position.set(16.0, 0.85, -4.5);
        this.scene.add(eastTerrace);
        this._registerWalkableZone(10.2, 21.8, -9.9, 0.9, 2.25, 'd24_east_coral_terrace');

        const northSanctuary = new T.Mesh(new T.BoxGeometry(18.0, 3.7, 11.4), pm.stone);
        northSanctuary.position.set(0.0, 1.3, -23.2);
        this.scene.add(northSanctuary);
        this._registerWalkableZone(-9.0, 9.0, -28.9, -17.5, 3.15, 'd24_north_sanctuary');

        // Wide bridge connector steps between South -> West Bounce Terrace and East -> North Bounce Terrace
        const stepSW = new T.Mesh(new T.BoxGeometry(6.4, 1.1, 7.6), pm.stone);
        stepSW.position.set(-11.2, 0.25, 13.4);
        this.scene.add(stepSW);
        this._registerWalkableZone(-14.4, -8.0, 9.6, 17.2, 0.8, 'd24_step_sw');

        const stepNE = new T.Mesh(new T.BoxGeometry(6.4, 2.6, 7.6), pm.stone);
        stepNE.position.set(10.8, 0.95, -13.6);
        this.scene.add(stepNE);
        this._registerWalkableZone(7.6, 14.0, -17.4, -9.8, 2.25, 'd24_step_ne');

        // 2. Three Sculpted PBR Coral-Stone Archways framing the expanded terraces!
        if (typeof pbrApi.buildCoralStoneArchway === 'function') {
            this.scene.add(pbrApi.buildCoralStoneArchway(T, this.pbrTextureSet, { x: -16.0, y: 1.85, z: 7.4, span: 7.2, height: 4.8, coralHex: 0xFB7185 }));
            this.scene.add(pbrApi.buildCoralStoneArchway(T, this.pbrTextureSet, { x: 16.0, y: 2.25, z: -1.0, span: 7.2, height: 4.8, coralHex: 0xF59E0B }));
            this.scene.add(pbrApi.buildCoralStoneArchway(T, this.pbrTextureSet, { x: 0.0, y: 3.15, z: -19.0, span: 8.0, height: 5.2, coralHex: 0x14B8A6 }));
        }

        // 3. Two Springy Reef Bounce Pads launching players cleanly onto elevated terraces!
        const makeReefBounce = (id, bx, by, bz, launchVy) => {
            const bg = new T.Group();
            const cap = new T.Mesh(
                new T.CylinderGeometry(1.45, 1.0, 0.38, 12),
                new T.MeshStandardMaterial({ color: 0xFB7185, emissive: 0xE11D48, emissiveIntensity: 0.72, roughness: 0.45 })
            );
            const ring = new T.Mesh(
                new T.TorusGeometry(1.12, 0.16, 8, 20),
                new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 1.6 })
            );
            ring.rotation.x = Math.PI * 0.5;
            ring.position.set(0, 0.24, 0);
            bg.add(cap, ring);
            bg.position.set(bx, by + 0.14, bz);
            this.scene.add(bg);
            this.bouncePads.push({ id, x: bx, y: by, z: bz, radius: 1.55, launchVy, cooldown: 0, mesh: bg });
        };
        makeReefBounce('d24_reef_bounce_1', -11.4, 0.8, 10.6, 12.2);
        makeReefBounce('d24_reef_bounce_2', 10.4, 2.25, -16.0, 12.4);

        // 4. Five Crumbling Bamboo Catwalk Planks spanning the wide central lagoon channel!
        const catwalkCoords = [
            [-7.6, 1.92, 2.2], [-3.8, 1.98, 0.6], [0.0, 2.05, -0.8], [3.8, 2.12, -2.2], [7.6, 2.18, -3.6]
        ];
        const bambooMat = new T.MeshStandardMaterial({ color: 0xC8A96A, emissive: 0x92400E, emissiveIntensity: 0.16, roughness: 0.76 });
        for (let i = 0; i < catwalkCoords.length; i += 1) {
            const [lx, ly, lz] = catwalkCoords[i];
            const plank = new T.Mesh(new T.BoxGeometry(3.8, 0.36, 3.4), bambooMat);
            plank.position.set(lx, ly - 0.16, lz);
            this.scene.add(plank);
            this.dynamicPlatforms.push({
                id: `d24_bamboo_catwalk_${i}`, type: 'crumbling_ledge', mesh: plank,
                baseX: lx, baseY: ly, baseZ: lz, x: lx, y: ly, z: lz,
                prevX: lx, prevY: ly, prevZ: lz, w: 3.8, d: 3.4,
                state: 'solid', timer: 0, active: true
            });
        }

        if (typeof pbrApi.buildBambooNipaPavilion === 'function') {
            this.scene.add(pbrApi.buildBambooNipaPavilion(T, this.pbrTextureSet, { x: -19.8, y: 1.85, z: 1.4, rotationY: 0.9, scale: 0.92 }));
            this.scene.add(pbrApi.buildBambooNipaPavilion(T, this.pbrTextureSet, { x: 19.8, y: 2.25, z: -7.4, rotationY: -0.9, scale: 0.92 }));
        }
        this._mountCapizStarLanterns([
            { x: -7.2, y: 0.45, z: 18.0 }, { x: 7.2, y: 0.45, z: 18.0 },
            { x: -12.6, y: 1.85, z: 7.4 }, { x: 12.6, y: 2.25, z: -1.4 },
            { x: -6.8, y: 3.15, z: -19.6 }, { x: 6.8, y: 3.15, z: -19.6 }
        ]);
        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, ty, tz] of [[-8.6, 0.45, 23.2], [8.6, 0.45, 23.2], [-7.8, 3.15, -27.4], [7.8, 3.15, -27.4]]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'palm', x: tx, y: ty, z: tz, scale: 1.12 }));
            }
        }
        this._buildBeaconPavilion(0.0, 3.15, -27.4);
        this._mountTorchBraziers([
            [-7.4, 0.45, 22.8], [7.4, 0.45, 22.8], [-19.6, 1.85, 7.2], [19.6, 2.25, -7.8], [-6.8, 3.15, -25.4], [6.8, 3.15, -25.4]
        ]);
    }

    // DAY 25 (Week 4 ~2x Expanded): Lower Heritage Stone Steps — Wide Coral-Stone Switchbacks & Twin Quarry Lifts
    _buildWeek4Day25LowerHeritageSteps() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        this._mountCoralAndFishBackdrop(62.0);
        const coralStoneMat = new T.MeshStandardMaterial({ color: 0xDFCBB2, roughness: 0.82, flatShading: true });

        // 1. South Heritage Entry Terrace (y=0.45) + Wide Coral-Stone Switchback Terraces (y=2.25, y=2.75, y=4.85)
        const southBase = new T.Mesh(new T.BoxGeometry(20.0, 0.72, 7.6), coralStoneMat);
        southBase.position.set(0.0, 0.1, 21.0);
        this.scene.add(southBase);
        this._registerWalkableZone(-10.0, 10.0, 17.2, 24.8, 0.45, 'd25_south_steps');

        const westLanding = new T.Mesh(new T.BoxGeometry(11.6, 2.8, 10.6), coralStoneMat);
        westLanding.position.set(-16.5, 0.85, 4.5);
        this.scene.add(westLanding);
        this._registerWalkableZone(-22.3, -10.7, -0.8, 9.8, 2.25, 'd25_west_switchback');

        // Wide stepped coral-stone switchback bridge from West Terrace across to East Quarry Terrace
        const midBridge = new T.Mesh(new T.BoxGeometry(22.0, 0.55, 4.6), pm.stone);
        midBridge.position.set(0.0, 2.22, 0.0);
        this.scene.add(midBridge);
        this._registerWalkableZone(-11.0, 11.0, -2.3, 2.3, 2.5, 'd25_heritage_crossbridge');

        const eastLanding = new T.Mesh(new T.BoxGeometry(11.6, 3.3, 10.6), coralStoneMat);
        eastLanding.position.set(16.5, 1.1, -4.5);
        this.scene.add(eastLanding);
        this._registerWalkableZone(10.7, 22.3, -9.8, 0.8, 2.75, 'd25_east_quarry_terrace');

        const upperOverlook = new T.Mesh(new T.BoxGeometry(18.0, 5.4, 11.4), coralStoneMat);
        upperOverlook.position.set(0.0, 2.15, -23.5);
        this.scene.add(upperOverlook);
        this._registerWalkableZone(-9.0, 9.0, -29.2, -17.8, 4.85, 'd25_upper_heritage_overlook');

        // 2. Twin Rising Stone Quarry Lifts carrying players smoothly up the wide coral-stone switchbacks!
        const liftSpecs = [
            { id: 'd25_quarry_lift_sw', x: -11.4, baseY: 1.35, z: 13.4, ampY: 0.95, phase: 0.0 },
            { id: 'd25_quarry_lift_ne', x: 11.2, baseY: 3.8, z: -13.8, ampY: 1.1, phase: 1.65 }
        ];
        for (let i = 0; i < liftSpecs.length; i += 1) {
            const lf = liftSpecs[i];
            const lg = new T.Group();
            const slab = new T.Mesh(new T.BoxGeometry(5.0, 0.42, 5.0), pm.timber);
            const trim = new T.Mesh(new T.BoxGeometry(5.2, 0.16, 5.2), pm.gold);
            trim.position.set(0, -0.18, 0);
            lg.add(slab, trim);
            lg.position.set(lf.x, lf.baseY - 0.16, lf.z);
            this.scene.add(lg);
            this.dynamicPlatforms.push({
                id: lf.id, type: 'stone_lift', mesh: lg,
                baseX: lf.x, baseY: lf.baseY, baseZ: lf.z, x: lf.x, y: lf.baseY, z: lf.z,
                prevX: lf.x, prevY: lf.baseY, prevZ: lf.z, w: 5.0, d: 5.0,
                ampY: lf.ampY, speed: 1.02, phase: lf.phase, active: true
            });
        }

        // 3. Branching Curved Coconut Palms + Tropical Acacia/Mango Broadleaf Shade Trees + Star-Lanterns!
        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, ty, tz, st] of [
                [-8.6, 0.45, 23.6, 'palm'], [8.6, 0.45, 23.6, 'palm'],
                [-20.4, 2.25, 7.6, 'broadleaf'], [20.4, 2.75, -7.6, 'broadleaf'],
                [-7.8, 4.85, -27.4, 'broadleaf'], [7.8, 4.85, -27.4, 'palm']
            ]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: st, x: tx, y: ty, z: tz, scale: 1.12 }));
            }
        }
        if (typeof pbrApi.buildFiestaBuntingLine === 'function') {
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 0.0, y: 2.5, z: 0.0, span: 12.0, graphicsMode: this.graphicsMode }));
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 0.0, y: 4.85, z: -19.0, span: 11.6, graphicsMode: this.graphicsMode }));
        }
        this._mountCapizStarLanterns([
            { x: -7.2, y: 0.45, z: 18.4, stonePost: true }, { x: 7.2, y: 0.45, z: 18.4, stonePost: true },
            { x: -12.6, y: 2.25, z: 7.4, stonePost: true }, { x: 12.6, y: 2.75, z: -1.4, stonePost: true },
            { x: -6.8, y: 4.85, z: -19.6, stonePost: true }, { x: 6.8, y: 4.85, z: -19.6, stonePost: true }
        ]);
        this._buildBeaconPavilion(0.0, 4.85, -27.6);
        this._mountTorchBraziers([
            [-7.6, 0.45, 23.2], [7.6, 0.45, 23.2], [-19.6, 2.25, 1.4], [19.6, 2.75, -1.6], [-6.8, 4.85, -25.6], [6.8, 4.85, -25.6]
        ]);
    }

    // DAY 19: Crystal Coral Lagoon Causeways — Moving Timber Ferry Rafts, Turquoise Reef Islets & Pearl-Lantern Buoys
    // DAY 19 (v216 ~2x Expanded): Crystal Coral Lagoon Causeways — preserves (0, 4.5) open lagoon!
    _buildWeek3Day19CrystalLagoonFerryRafts() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        this._mountCoralAndFishBackdrop();

        const islets = [
            [0.0, 16.5, 22.0, 9.6, 'd19_south_islet'],
            [-16.0, 1.5, 10.4, 9.8, 'd19_west_islet'],
            [16.0, -2.5, 10.4, 9.8, 'd19_east_islet'],
            [0.0, -22.2, 20.0, 10.6, 'd19_north_sanctuary']
        ];
        for (let i = 0; i < islets.length; i += 1) {
            const [ix, iz, iw, id, label] = islets[i];
            const slab = new T.Mesh(new T.BoxGeometry(iw, 0.72, id), pm.stone);
            slab.position.set(ix, 0.1, iz);
            const rim = new T.Mesh(new T.BoxGeometry(iw - 0.5, 0.14, id - 0.5), pm.mossy);
            rim.position.set(ix, 0.43, iz);
            this.scene.add(slab, rim);
            this._registerWalkableZone(ix - iw * 0.5, ix + iw * 0.5, iz - id * 0.5, iz + id * 0.5, 0.45, label);
        }

        // Three Gliding Moving Timber Ferry Rafts connecting the expanded reef islets!
        const raftSpecs = [
            ['d19_ferry_raft_sw', -9.2, 9.4, 3.6, 2.2, 0.0],
            ['d19_ferry_raft_mid', 0.0, -0.5, 7.6, 0.6, 1.3],
            ['d19_ferry_raft_ne', 9.2, -12.4, 3.6, 2.4, 2.6]
        ];
        for (let i = 0; i < raftSpecs.length; i += 1) {
            const [id, rx, rz, ax, az, ph] = raftSpecs[i];
            const rg = new T.Group();
            const planks = new T.Mesh(new T.BoxGeometry(5.0, 0.3, 4.0), pm.timber);
            const railL = new T.Mesh(new T.BoxGeometry(0.18, 0.45, 3.8), pm.darkTimber);
            railL.position.set(-2.35, 0.25, 0);
            const railR = new T.Mesh(new T.BoxGeometry(0.18, 0.45, 3.8), pm.darkTimber);
            railR.position.set(2.35, 0.25, 0);
            const lantern = new T.Mesh(new T.SphereGeometry(0.26, 8, 6), pm.warmWin);
            lantern.position.set(0, 0.65, 1.65);
            rg.add(planks, railL, railR, lantern);
            rg.position.set(rx, 0.28, rz);
            this.scene.add(rg);
            this.dynamicPlatforms.push({
                id, type: 'moving_barge', mesh: rg,
                baseX: rx, baseY: 0.45, baseZ: rz, x: rx, y: 0.45, z: rz,
                prevX: rx, prevY: 0.45, prevZ: rz, w: 5.0, d: 4.0,
                ampX: ax, ampZ: az, speed: 0.96, phase: ph, active: true
            });
        }

        const pearlMat = new T.MeshStandardMaterial({ color: 0xFEF9C3, emissive: 0x38BDF8, emissiveIntensity: 1.55, roughness: 0.18 });
        const buoyCoords = [[-4.6, 6.2], [4.6, 6.2], [-7.8, -8.2], [7.8, -8.2], [-9.2, -16.5], [9.2, -16.5]];
        for (let i = 0; i < buoyCoords.length; i += 1) {
            const [bx, bz] = buoyCoords[i];
            const buoy = new T.Group();
            const floatRing = new T.Mesh(new T.TorusGeometry(0.65, 0.16, 8, 16), pm.timber);
            floatRing.rotation.x = Math.PI * 0.5;
            const pearl = new T.Mesh(new T.SphereGeometry(0.42, 10, 8), pearlMat);
            pearl.position.set(0, 0.65, 0);
            buoy.add(floatRing, pearl);
            buoy.position.set(bx, 0.22, bz);
            buoy.userData.architecturalType = 'pearl_lantern_buoy';
            this.scene.add(buoy);
        }

        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, tz] of [[-9.4, 19.6], [9.4, 19.6], [-19.8, 4.6], [19.8, -5.6], [-8.4, -25.8], [8.4, -25.8]]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'palm', x: tx, y: 0.45, z: tz, scale: 1.08 }));
            }
        }
        this._buildBeaconPavilion(0.0, 0.45, -26.2);
        this._mountTorchBraziers([
            [-8.8, 0.45, 19.4], [8.8, 0.45, 19.4], [-19.4, 0.45, -2.0], [19.4, 0.45, 1.4], [-7.8, 0.45, -18.4], [7.8, 0.45, -18.4]
        ]);
    }

    // DAY 20 (v216 ~2x Expanded): Sunken Reef Sanctuary & Tidepool Arches — preserves (0, 5.2) open tidepool!
    _buildWeek3Day20SunkenReefSanctuaryArches() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        this._mountCoralAndFishBackdrop();

        const southPad = new T.Mesh(new T.BoxGeometry(24.0, 0.72, 9.6), pm.stone);
        southPad.position.set(0.0, 0.1, 16.5);
        this.scene.add(southPad);
        this._registerWalkableZone(-12.0, 12.0, 11.7, 21.3, 0.45, 'd20_south_pad');

        const westTerrace = new T.Mesh(new T.BoxGeometry(10.4, 2.2, 10.6), pm.mossy);
        westTerrace.position.set(-15.5, 0.65, 1.5);
        this.scene.add(westTerrace);
        this._registerWalkableZone(-20.7, -10.3, -3.8, 6.8, 1.75, 'd20_west_reef_terrace');

        const eastTerrace = new T.Mesh(new T.BoxGeometry(10.4, 2.5, 11.6), pm.mossy);
        eastTerrace.position.set(15.5, 0.8, -2.5);
        this.scene.add(eastTerrace);
        this._registerWalkableZone(10.3, 20.7, -8.3, 3.3, 2.05, 'd20_east_reef_terrace');

        const heartSanctuary = new T.Mesh(new T.BoxGeometry(22.0, 3.1, 11.4), pm.stone);
        heartSanctuary.position.set(0.0, 1.1, -22.2);
        this.scene.add(heartSanctuary);
        this._registerWalkableZone(-11.0, 11.0, -27.9, -16.5, 2.65, 'd20_heart_sanctuary');

        const archSpecs = [
            [-15.5, 1.75, 1.5, 0xFB7185, 0],
            [15.5, 2.05, -2.5, 0xF59E0B, 0],
            [0.0, 2.65, -18.5, 0xA78BFA, 0]
        ];
        for (let i = 0; i < archSpecs.length; i += 1) {
            const [ax, ay, az, hex, rotY] = archSpecs[i];
            if (typeof pbrApi.buildCoralStoneArchway === 'function') {
                this.scene.add(pbrApi.buildCoralStoneArchway(T, this.pbrTextureSet, {
                    x: ax, y: ay, z: az, span: 6.4, height: 4.5, coralHex: hex, rotationY: rotY
                }));
            }
        }

        const makeBounceCoral = (id, bx, by, bz, launchVy) => {
            const cg = new T.Group();
            const cap = new T.Mesh(
                new T.CylinderGeometry(1.3, 0.9, 0.36, 12),
                new T.MeshStandardMaterial({ color: 0xFB7185, emissive: 0xE11D48, emissiveIntensity: 0.72, roughness: 0.45 })
            );
            const ring = new T.Mesh(
                new T.TorusGeometry(1.02, 0.15, 8, 20),
                new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 1.55 })
            );
            ring.rotation.x = Math.PI * 0.5;
            ring.position.set(0, 0.22, 0);
            cg.add(cap, ring);
            cg.position.set(bx, by + 0.14, bz);
            this.scene.add(cg);
            this.bouncePads.push({ id, x: bx, y: by, z: bz, radius: 1.5, launchVy, cooldown: 0, mesh: cg });
        };
        makeBounceCoral('d20_bounce_coral_1', -10.2, 0.45, 12.8, 12.4);
        makeBounceCoral('d20_bounce_coral_2', 10.6, 2.05, -7.2, 12.4);

        // 5 Crumbling Tide-Bridge Ledges spanning the wider central sunken tidepool!
        const tideLedges = [
            [-7.4, 1.8, 0.6],
            [-3.7, 1.86, 0.0],
            [0.0, 1.92, -0.6],
            [3.7, 1.98, -1.2],
            [7.4, 2.02, -1.8]
        ];
        for (let i = 0; i < tideLedges.length; i += 1) {
            const [lx, ly, lz] = tideLedges[i];
            const lMat = new T.MeshStandardMaterial({ color: 0x99F6E4, emissive: 0x0D9488, emissiveIntensity: 0.22, roughness: 0.78 });
            const ledge = new T.Mesh(new T.BoxGeometry(3.4, 0.4, 3.0), lMat);
            ledge.position.set(lx, ly - 0.18, lz);
            this.scene.add(ledge);
            this.dynamicPlatforms.push({
                id: `d20_tide_crumble_${i}`, type: 'crumbling_ledge', mesh: ledge,
                baseX: lx, baseY: ly, baseZ: lz, x: lx, y: ly, z: lz,
                prevX: lx, prevY: ly, prevZ: lz, w: 3.4, d: 3.0,
                state: 'solid', timer: 0, active: true
            });
        }

        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, ty, tz] of [[-10.2, 0.45, 19.6], [10.2, 0.45, 19.6], [-8.8, 2.65, -26.4], [8.8, 2.65, -26.4]]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'palm', x: tx, y: ty, z: tz, scale: 1.08 }));
            }
        }
        this._buildBeaconPavilion(0.0, 2.65, -26.2);
        this._mountTorchBraziers([
            [-9.2, 0.45, 19.4], [9.2, 0.45, 19.4], [-18.8, 1.75, 4.8], [18.8, 2.05, -6.4], [-8.4, 2.65, -19.2], [8.4, 2.65, -19.2]
        ]);
    }

    _buildDefaultCoralLagoonBiome() {
        const T = this.THREE;
        const sandFloorMat = new T.MeshStandardMaterial({ color: 0x99F6E4, roughness: 0.88, flatShading: true });
        const stoneStepMat = new T.MeshStandardMaterial({ color: 0xCBD5E1, roughness: 0.78, flatShading: true });
        const waterSurfaceMat = new T.MeshStandardMaterial({
            color: 0x22D3EE,
            emissive: 0x0891B2,
            emissiveIntensity: 0.25,
            transparent: true,
            opacity: 0.36
        });

        // Submerged sandy lagoon floor & translucent shallow water plane
        const floor = new T.Mesh(new T.BoxGeometry(34.0, 0.8, 34.0), sandFloorMat);
        floor.position.set(0, -0.35, -1.0);
        this.scene.add(floor);
        const waterFilm = new T.Mesh(new T.PlaneGeometry(36.0, 36.0), waterSurfaceMat);
        waterFilm.rotation.x = -Math.PI / 2;
        waterFilm.position.set(0, 0.22, -1.0);
        this.scene.add(waterFilm);

        // Stepped submerged stone causeways + South Entry Pad (100% walkable paths!)
        const causeways = [
            [0, 10.0, 8.4, 5.2],
            [0, 5.0, 4.4, 15.0],
            [-6.5, -2.0, 12.0, 3.8],
            [6.5, -2.0, 12.0, 3.8],
            [0, -9.0, 4.8, 12.0]
        ];
        for (let i = 0; i < causeways.length; i += 1) {
            const [cx, cz, cw, cd] = causeways[i];
            const seg = new T.Mesh(new T.BoxGeometry(cw, 0.55, cd), stoneStepMat);
            seg.position.set(cx, 0.18, cz);
            this.scene.add(seg);
            this._registerWalkableZone(cx - cw * 0.5, cx + cw * 0.5, cz - cd * 0.5, cz + cd * 0.5, 0.45, `reef_causeway_${i}`);
        }
        this._registerWalkableZone(-4.5, 4.5, -17.5, -10.5, 0.45, 'reef_pavilion_pad');

        // Curved Coral Arches spanning the lagoon walkways
        const archColors = [0xFB7185, 0xF59E0B, 0xA78BFA];
        const archPos = [[-6.5, -2.0, 0], [6.5, -2.0, 0], [0, -7.5, Math.PI / 2]];
        for (let i = 0; i < archPos.length; i += 1) {
            const [ax, az, rotY] = archPos[i];
            const arch = new T.Mesh(
                new T.TorusGeometry(3.4, 0.48, 8, 18, Math.PI),
                new T.MeshStandardMaterial({ color: archColors[i % archColors.length], roughness: 0.65, flatShading: true })
            );
            arch.position.set(ax, 0.45, az);
            arch.rotation.y = rotY;
            this.scene.add(arch);
        }

        // Instanced Glowing Coral & Sea-Anemone Formations
        if (typeof T.InstancedMesh === 'function') {
            const coralCount = this.graphicsMode === 'eco' ? 14 : 24;
            const cGeom = new T.OctahedronGeometry(0.65, 0);
            const cMat = new T.MeshStandardMaterial({
                color: 0xF472B6,
                emissive: 0xEC4899,
                emissiveIntensity: 0.5,
                roughness: 0.6
            });
            this.coralInstancedMesh = new T.InstancedMesh(cGeom, cMat, coralCount);
            for (let i = 0; i < coralCount; i += 1) {
                const side = i % 2 === 0 ? -1 : 1;
                const cx = side * (4.5 + (i % 6) * 2.1);
                const cz = -13.0 + i * 1.15;
                this._dummy.position.set(cx, 0.65, cz);
                this._dummy.rotation.set(0, i * 0.6, 0);
                const sc = 0.75 + (i % 3) * 0.35;
                this._dummy.scale.set(sc, sc * 1.3, sc);
                this._dummy.updateMatrix();
                this.coralInstancedMesh.setMatrixAt(i, this._dummy.matrix);
            }
            this.scene.add(this.coralInstancedMesh);
        }

        // Schooling Fish gliding overhead
        this.fishMeshes = [];
        const fishMat = new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 0.4 });
        const fishCount = this.graphicsMode === 'eco' ? 6 : 10;
        for (let i = 0; i < fishCount; i += 1) {
            const fish = new T.Mesh(new T.ConeGeometry(0.24, 0.9, 5), fishMat);
            fish.rotation.z = Math.PI / 2;
            fish.position.set(Math.cos(i) * 7, 3.6 + (i % 3) * 0.7, Math.sin(i) * 7);
            this.scene.add(fish);
            this.fishMeshes.push(fish);
        }

        this._buildBeaconPavilion(0, 0.45, -15.2);
    }

    // -------------------------------------------------------------------------
    // BIOME 5: spire_terraces — Week 4 (Days 26–30 ~2x Expanded Filipino Coastal Heritage Terraces & Sunspire Finale)
    // -------------------------------------------------------------------------
    _buildSpireTerracesBiome() {
        const variant = this.dayVariant || 'spire_terraces';
        if (variant === 'windward_belfry_ramparts') {
            this._buildWeek4Day26WindwardBelfryRamparts();
        } else if (variant === 'twin_waterfall_terraces') {
            this._buildWeek4Day27TwinWaterfallTerraces();
        } else if (variant === 'fiesta_courtyard_promenade') {
            this._buildWeek4Day28FiestaCourtyardPromenade();
        } else if (variant === 'high_spire_ascent_gauntlet') {
            this._buildWeek4Day29HighSpireAscentGauntlet();
        } else if (variant === 'dawnbreak_sunspire_citadel') {
            this._buildWeek4Day30SunspireGrandCitadel();
        } else {
            this._buildDefaultSpireTerracesBiome();
        }
    }

    // DAY 26 (Week 4 ~2x Expanded): Windward Belfry Ramparts — Crosswind Gust Corridors, Coral-Stone Windbreak Shelters & Star-Lantern Braziers
    _buildWeek4Day26WindwardBelfryRamparts() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        const coralStoneMat = new T.MeshStandardMaterial({ color: 0xDFCBB2, roughness: 0.82, flatShading: true });

        // 1. South Entry Courtyard (y=0.65), West & East Rampart Bastions (y=2.45, y=2.85), North Belfry Plaza (y=4.65)
        const southYard = new T.Mesh(new T.BoxGeometry(20.0, 1.3, 7.6), coralStoneMat);
        southYard.position.set(0.0, 0.0, 21.0);
        this.scene.add(southYard);
        this._registerWalkableZone(-10.0, 10.0, 17.2, 24.8, 0.65, 'd26_south_courtyard');

        const rampW = new T.Mesh(new T.BoxGeometry(5.6, 0.55, 10.2), pm.stone);
        rampW.position.set(-12.2, 1.48, 13.4);
        rampW.rotation.x = 0.22;
        this.scene.add(rampW);
        this._registerWalkableZone(-15.0, -9.4, 8.3, 18.5, 1.6, 'd26_west_ramp');

        const westBastion = new T.Mesh(new T.BoxGeometry(11.6, 3.0, 10.6), coralStoneMat);
        westBastion.position.set(-16.5, 0.95, 5.0);
        this.scene.add(westBastion);
        this._registerWalkableZone(-22.3, -10.7, -0.3, 10.3, 2.45, 'd26_west_bastion');

        // Wide central gust rampart span connecting West -> East
        const gustSpan1 = new T.Mesh(new T.BoxGeometry(22.5, 0.6, 5.4), pm.stone);
        gustSpan1.position.set(0.0, 2.38, 0.2);
        this.scene.add(gustSpan1);
        this._registerWalkableZone(-11.2, 11.2, -2.5, 2.9, 2.65, 'd26_windward_span_1');

        const eastBastion = new T.Mesh(new T.BoxGeometry(11.6, 3.4, 10.6), coralStoneMat);
        eastBastion.position.set(16.5, 1.15, -4.5);
        this.scene.add(eastBastion);
        this._registerWalkableZone(10.7, 22.3, -9.8, 0.8, 2.85, 'd26_east_bastion');

        const rampN = new T.Mesh(new T.BoxGeometry(5.6, 0.55, 10.6), pm.stone);
        rampN.position.set(11.4, 3.68, -13.6);
        rampN.rotation.x = 0.22;
        this.scene.add(rampN);
        this._registerWalkableZone(8.6, 14.2, -18.9, -8.3, 3.85, 'd26_north_ramp');

        const northPlaza = new T.Mesh(new T.BoxGeometry(18.0, 5.2, 11.4), coralStoneMat);
        northPlaza.position.set(0.0, 2.05, -23.4);
        this.scene.add(northPlaza);
        this._registerWalkableZone(-9.0, 9.0, -29.1, -17.7, 4.65, 'd26_north_belfry_plaza');

        // 2. Two Crosswind Gust Corridors & Carved Coral-Stone Windbreak Shelters!
        const gustMat = new T.MeshStandardMaterial({ color: 0xBAE6FD, emissive: 0x38BDF8, emissiveIntensity: 1.0, transparent: true, opacity: 0.32 });
        const gustSpecs = [
            { id: 'd26_gust_mid', minX: -9.5, maxX: 9.5, minZ: -2.2, maxZ: 2.6, minY: 2.1, forceX: 0, forceZ: 3.4, period: 4.4, phase: 0.0 },
            { id: 'd26_gust_upper', minX: 8.8, maxX: 14.0, minZ: -17.8, maxZ: -9.8, minY: 3.0, forceX: -3.2, forceZ: 0, period: 4.6, phase: 2.1 }
        ];
        for (let i = 0; i < gustSpecs.length; i += 1) {
            const g = gustSpecs[i];
            const streak = new T.Mesh(new T.BoxGeometry((g.maxX - g.minX) * 0.88, 0.22, (g.maxZ - g.minZ) * 0.65), gustMat);
            streak.position.set((g.minX + g.maxX) * 0.5, g.minY + 1.05, (g.minZ + g.maxZ) * 0.5);
            this.scene.add(streak);
            this.windGustZones.push({ ...g, active: false, mesh: streak });
        }

        // Carved coral-stone windbreak shelter walls flanking the gust corridors
        if (typeof pbrApi.buildBattlementWall === 'function') {
            this.scene.add(pbrApi.buildBattlementWall(T, this.pbrTextureSet, { x: -4.2, y: 2.65, z: -2.4, length: 4.4, height: 1.65, thickness: 0.85 }));
            this.scene.add(pbrApi.buildBattlementWall(T, this.pbrTextureSet, { x: 4.2, y: 2.65, z: 2.7, length: 4.4, height: 1.65, thickness: 0.85 }));
        }
        if (typeof pbrApi.buildFiestaBuntingLine === 'function') {
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 0.0, y: 0.65, z: 18.0, span: 12.0, graphicsMode: this.graphicsMode }));
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 0.0, y: 4.65, z: -18.8, span: 11.6, graphicsMode: this.graphicsMode }));
        }
        this._mountCapizStarLanterns([
            { x: -7.4, y: 0.65, z: 18.6, stonePost: true }, { x: 7.4, y: 0.65, z: 18.6, stonePost: true },
            { x: -13.0, y: 2.45, z: 8.6, stonePost: true }, { x: 13.0, y: 2.85, z: -1.4, stonePost: true },
            { x: -6.8, y: 4.65, z: -19.2, stonePost: true }, { x: 6.8, y: 4.65, z: -19.2, stonePost: true }
        ]);
        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, ty, tz] of [[-8.6, 0.65, 23.6], [8.6, 0.65, 23.6], [-20.8, 2.45, 7.8], [20.8, 2.85, -7.8], [-7.8, 4.65, -27.4], [7.8, 4.65, -27.4]]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'palm', x: tx, y: ty, z: tz, scale: 1.12 }));
            }
        }
        this._buildBeaconPavilion(0.0, 4.65, -27.5);
        this._mountTorchBraziers([
            [-7.6, 0.65, 23.4], [7.6, 0.65, 23.4], [-19.6, 2.45, 2.2], [19.6, 2.85, -1.6], [-6.8, 4.65, -25.4], [6.8, 4.65, -25.4]
        ]);
    }

    // DAY 27 (Week 4 ~2x Expanded): Twin Waterfall Terraces — buildAnimatedWaterfallSetPiece, Aqueduct Bridges & Sliding Floodgate
    _buildWeek4Day27TwinWaterfallTerraces() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        const coralStoneMat = new T.MeshStandardMaterial({ color: 0xDFCBB2, roughness: 0.82, flatShading: true });

        // 1. South Aqueduct Courtyard (y=0.65), West Spillway Terrace (y=2.45), East Floodgate Terrace (y=3.05), North Twin-Falls Summit (y=4.85)
        const southBase = new T.Mesh(new T.BoxGeometry(20.0, 1.3, 7.6), coralStoneMat);
        southBase.position.set(0.0, 0.0, 21.0);
        this.scene.add(southBase);
        this._registerWalkableZone(-10.0, 10.0, 17.2, 24.8, 0.65, 'd27_south_courtyard');

        const aquaRampW = new T.Mesh(new T.BoxGeometry(5.6, 0.55, 10.4), pm.stone);
        aquaRampW.position.set(-12.0, 1.5, 13.0);
        aquaRampW.rotation.x = 0.22;
        this.scene.add(aquaRampW);
        this._registerWalkableZone(-14.8, -9.2, 7.8, 18.2, 1.65, 'd27_aqueduct_ramp_w');

        const westTerrace = new T.Mesh(new T.BoxGeometry(11.6, 3.0, 10.6), coralStoneMat);
        westTerrace.position.set(-16.5, 0.95, 4.5);
        this.scene.add(westTerrace);
        this._registerWalkableZone(-22.3, -10.7, -0.8, 9.8, 2.45, 'd27_west_spillway');

        // Central aqueduct bridge deck with sliding floodgate gap
        const aquaBridgeL = new T.Mesh(new T.BoxGeometry(8.6, 0.65, 4.8), pm.stone);
        aquaBridgeL.position.set(-6.6, 2.45, 0.0);
        const aquaBridgeR = new T.Mesh(new T.BoxGeometry(8.6, 0.65, 4.8), pm.stone);
        aquaBridgeR.position.set(6.6, 2.75, 0.0);
        this.scene.add(aquaBridgeL, aquaBridgeR);
        this._registerWalkableZone(-10.9, -2.3, -2.4, 2.4, 2.75, 'd27_aqueduct_span_l');
        this._registerWalkableZone(2.3, 10.9, -2.4, 2.4, 2.95, 'd27_aqueduct_span_r');

        // Timed Sliding Floodgate Bridge spanning the central aqueduct waterfall spillway!
        const gateMesh = new T.Mesh(new T.BoxGeometry(5.2, 0.45, 4.6), pm.timber);
        gateMesh.position.set(0.0, 2.68, 0.0);
        this.scene.add(gateMesh);
        this.dynamicPlatforms.push({
            id: 'd27_sliding_floodgate', type: 'sliding_gate', mesh: gateMesh,
            baseX: 0.0, baseY: 2.85, baseZ: 0.0, x: 0.0, y: 2.85, z: 0.0,
            prevX: 0.0, prevY: 2.85, prevZ: 0.0, w: 5.2, d: 4.6,
            ampX: 3.4, speed: 0.95, phase: 0.0, active: true
        });

        // Sluice Switch Lever on the West Spillway Terrace to lock the floodgate bridge steady!
        const swMesh = new T.Mesh(
            new T.OctahedronGeometry(0.62, 0),
            new T.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0EA5E9, emissiveIntensity: 1.55 })
        );
        swMesh.position.set(-10.8, 3.25, 1.2);
        this.scene.add(swMesh);
        this.sluiceGateSwitch = { x: -10.8, y: 2.45, z: 1.2, radius: 2.1, activated: false, mesh: swMesh };

        const eastTerrace = new T.Mesh(new T.BoxGeometry(11.6, 3.6, 10.6), coralStoneMat);
        eastTerrace.position.set(16.5, 1.25, -4.5);
        this.scene.add(eastTerrace);
        this._registerWalkableZone(10.7, 22.3, -9.8, 0.8, 3.05, 'd27_east_floodgate_terrace');

        const aquaRampN = new T.Mesh(new T.BoxGeometry(5.6, 0.55, 10.4), pm.stone);
        aquaRampN.position.set(11.4, 3.9, -13.6);
        aquaRampN.rotation.x = 0.22;
        this.scene.add(aquaRampN);
        this._registerWalkableZone(8.6, 14.2, -18.8, -8.4, 4.05, 'd27_aqueduct_ramp_n');

        const northSummit = new T.Mesh(new T.BoxGeometry(18.0, 5.4, 11.4), coralStoneMat);
        northSummit.position.set(0.0, 2.15, -23.6);
        this.scene.add(northSummit);
        this._registerWalkableZone(-9.0, 9.0, -29.3, -17.9, 4.85, 'd27_twin_falls_summit');

        // 2. Animated Foaming Twin Waterfall Set-Piece cascading right behind the aqueduct canyon!
        if (typeof pbrApi.buildAnimatedWaterfallSetPiece === 'function') {
            this.waterfallSetPiece = pbrApi.buildAnimatedWaterfallSetPiece(T, this.pbrTextureSet, {
                x: -3.2, y: -0.35, z: -15.5, width: 5.4, height: 9.2, rapidsLength: 26.0, graphicsMode: this.graphicsMode
            });
            this.scene.add(this.waterfallSetPiece.group);
            // Companion twin foaming waterfall curtain on the east aqueduct spillway
            const twinCurtain = new T.Mesh(new T.PlaneGeometry(4.6, 8.6), pm.foam);
            twinCurtain.position.set(3.4, 3.95, -15.2);
            this.scene.add(twinCurtain);
        }

        this._mountCapizStarLanterns([
            { x: -7.4, y: 0.65, z: 18.6, stonePost: true }, { x: 7.4, y: 0.65, z: 18.6, stonePost: true },
            { x: -12.6, y: 2.45, z: 7.8, stonePost: true }, { x: 12.6, y: 3.05, z: -1.4, stonePost: true },
            { x: -6.8, y: 4.85, z: -19.6, stonePost: true }, { x: 6.8, y: 4.85, z: -19.6, stonePost: true }
        ]);
        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, ty, tz] of [[-8.6, 0.65, 23.6], [8.6, 0.65, 23.6], [-20.8, 2.45, 7.6], [20.8, 3.05, -7.6], [-7.8, 4.85, -27.6], [7.8, 4.85, -27.6]]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'palm', x: tx, y: ty, z: tz, scale: 1.12 }));
            }
        }
        this._buildBeaconPavilion(0.0, 4.85, -27.8);
        this._mountTorchBraziers([
            [-7.6, 0.65, 23.2], [7.6, 0.65, 23.2], [-19.6, 2.45, 1.8], [19.6, 3.05, -1.6], [-6.8, 4.85, -25.6], [6.8, 4.85, -25.6]
        ]);
    }

    // DAY 28 (Week 4 ~2x Expanded): Fiesta Courtyard & Nipa Market Promenade — Multi-Tier Bamboo Pavilions, Bunting Spans & Bounce Pads
    _buildWeek4Day28FiestaCourtyardPromenade() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        const coralStoneMat = new T.MeshStandardMaterial({ color: 0xDFCBB2, roughness: 0.82, flatShading: true });

        // 1. Multi-Tier Fiesta Courtyard Terraces & Elevated Watch-Decks
        const southPlaza = new T.Mesh(new T.BoxGeometry(20.0, 1.3, 7.6), coralStoneMat);
        southPlaza.position.set(0.0, 0.0, 21.0);
        this.scene.add(southPlaza);
        this._registerWalkableZone(-10.0, 10.0, 17.2, 24.8, 0.65, 'd28_south_promenade');

        const stepDeckSW = new T.Mesh(new T.BoxGeometry(7.0, 1.4, 7.6), pm.timber);
        stepDeckSW.position.set(-11.4, 0.35, 13.4);
        this.scene.add(stepDeckSW);
        this._registerWalkableZone(-14.9, -7.9, 9.6, 17.2, 1.05, 'd28_watch_deck_sw');

        const westMarket = new T.Mesh(new T.BoxGeometry(11.6, 3.0, 10.6), coralStoneMat);
        westMarket.position.set(-16.5, 0.95, 4.5);
        this.scene.add(westMarket);
        this._registerWalkableZone(-22.3, -10.7, -0.8, 9.8, 2.45, 'd28_west_nipa_market');

        const centralPromenade = new T.Mesh(new T.BoxGeometry(22.4, 0.55, 5.2), pm.timber);
        centralPromenade.position.set(0.0, 2.45, 0.0);
        this.scene.add(centralPromenade);
        this._registerWalkableZone(-11.2, 11.2, -2.6, 2.6, 2.7, 'd28_central_promenade');

        const eastWatchDeck = new T.Mesh(new T.BoxGeometry(11.6, 3.5, 10.6), coralStoneMat);
        eastWatchDeck.position.set(16.5, 1.2, -4.5);
        this.scene.add(eastWatchDeck);
        this._registerWalkableZone(10.7, 22.3, -9.8, 0.8, 2.95, 'd28_east_watch_deck');

        const stepDeckNE = new T.Mesh(new T.BoxGeometry(7.0, 3.3, 7.6), pm.timber);
        stepDeckNE.position.set(11.2, 1.35, -13.6);
        this.scene.add(stepDeckNE);
        this._registerWalkableZone(7.7, 14.7, -17.4, -9.8, 3.0, 'd28_watch_deck_ne');

        const northPromenade = new T.Mesh(new T.BoxGeometry(18.0, 5.2, 11.4), coralStoneMat);
        northPromenade.position.set(0.0, 2.05, -23.5);
        this.scene.add(northPromenade);
        this._registerWalkableZone(-9.0, 9.0, -29.2, -17.8, 4.65, 'd28_upper_promenade');

        // 2. Two Festive Courtyard Bounce Pads lifting players onto the elevated Market & Promenade tiers!
        const makeFiestaPad = (id, bx, by, bz, launchVy) => {
            const pg = new T.Group();
            const drum = new T.Mesh(
                new T.CylinderGeometry(1.45, 1.15, 0.42, 12),
                new T.MeshStandardMaterial({ color: 0xF59E0B, emissive: 0xD97706, emissiveIntensity: 0.72, roughness: 0.45 })
            );
            const ring = new T.Mesh(
                new T.TorusGeometry(1.15, 0.16, 8, 20),
                new T.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0EA5E9, emissiveIntensity: 1.55 })
            );
            ring.rotation.x = Math.PI * 0.5;
            ring.position.set(0, 0.24, 0);
            pg.add(drum, ring);
            pg.position.set(bx, by + 0.14, bz);
            this.scene.add(pg);
            this.bouncePads.push({ id, x: bx, y: by, z: bz, radius: 1.55, launchVy, cooldown: 0, mesh: pg });
        };
        makeFiestaPad('d28_fiesta_bounce_1', -11.4, 1.05, 10.6, 12.2);
        makeFiestaPad('d28_fiesta_bounce_2', 11.2, 3.0, -16.2, 12.6);

        // 3. Multi-Tier Bamboo Nipa Pavilions & Vibrant Fiesta Bunting Spans!
        if (typeof pbrApi.buildBambooNipaPavilion === 'function') {
            this.scene.add(pbrApi.buildBambooNipaPavilion(T, this.pbrTextureSet, { x: -20.2, y: 2.45, z: 7.4, rotationY: 0.78, scale: 1.0 }));
            this.scene.add(pbrApi.buildBambooNipaPavilion(T, this.pbrTextureSet, { x: 20.2, y: 2.95, z: -7.4, rotationY: -0.78, scale: 1.0 }));
            this.scene.add(pbrApi.buildBambooNipaPavilion(T, this.pbrTextureSet, { x: -7.4, y: 4.65, z: -26.2, rotationY: 0.35, scale: 0.94 }));
            this.scene.add(pbrApi.buildBambooNipaPavilion(T, this.pbrTextureSet, { x: 7.4, y: 4.65, z: -26.2, rotationY: -0.35, scale: 0.94 }));
        }
        if (typeof pbrApi.buildFiestaBuntingLine === 'function') {
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 0.0, y: 0.65, z: 18.0, span: 12.8, graphicsMode: this.graphicsMode }));
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: -5.4, y: 2.7, z: 0.0, span: 10.2, graphicsMode: this.graphicsMode }));
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 5.4, y: 2.7, z: 0.0, span: 10.2, graphicsMode: this.graphicsMode }));
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 0.0, y: 4.65, z: -18.8, span: 12.4, graphicsMode: this.graphicsMode }));
        }
        this._mountCapizStarLanterns([
            { x: -7.6, y: 0.65, z: 18.6 }, { x: 7.6, y: 0.65, z: 18.6 },
            { x: -12.6, y: 2.45, z: 7.6 }, { x: 12.6, y: 2.95, z: -1.4 },
            { x: -6.8, y: 4.65, z: -19.2 }, { x: 6.8, y: 4.65, z: -19.2 }
        ]);
        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, ty, tz, st] of [
                [-8.8, 0.65, 23.6, 'palm'], [8.8, 0.65, 23.6, 'palm'],
                [-19.8, 2.45, 1.2, 'broadleaf'], [19.8, 2.95, -1.2, 'broadleaf']
            ]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: st, x: tx, y: ty, z: tz, scale: 1.12 }));
            }
        }
        this._buildBeaconPavilion(0.0, 4.65, -27.6);
        this._mountTorchBraziers([
            [-7.6, 0.65, 23.2], [7.6, 0.65, 23.2], [-19.6, 2.45, 4.5], [19.6, 2.95, -4.5], [-6.8, 4.65, -25.4], [6.8, 4.65, -25.4]
        ]);
    }

    // DAY 29 (Week 4 ~2x Expanded): High Spire Ascent Gauntlet — Rising Stone Lifts, Crumbling Cliff Bridges, Windbreak Braziers & Panoramic Coconut Ridges
    _buildWeek4Day29HighSpireAscentGauntlet() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        const coralStoneMat = new T.MeshStandardMaterial({ color: 0xDFCBB2, roughness: 0.82, flatShading: true });

        // 1. South Panorama Plaza (y=0.65), West Coconut Ridge (y=2.65), East Cliff Terrace (y=3.35), Sunspire Crest (y=5.25)
        const southBase = new T.Mesh(new T.BoxGeometry(20.0, 1.3, 7.6), coralStoneMat);
        southBase.position.set(0.0, 0.0, 21.0);
        this.scene.add(southBase);
        this._registerWalkableZone(-10.0, 10.0, 17.2, 24.8, 0.65, 'd29_south_plaza');

        const westRidge = new T.Mesh(new T.BoxGeometry(11.6, 3.2, 10.6), coralStoneMat);
        westRidge.position.set(-16.5, 1.05, 4.5);
        this.scene.add(westRidge);
        this._registerWalkableZone(-22.3, -10.7, -0.8, 9.8, 2.65, 'd29_west_coconut_ridge');

        const eastCliff = new T.Mesh(new T.BoxGeometry(11.6, 3.9, 10.6), coralStoneMat);
        eastCliff.position.set(16.5, 1.4, -4.5);
        this.scene.add(eastCliff);
        this._registerWalkableZone(10.7, 22.3, -9.8, 0.8, 3.35, 'd29_east_cliff_terrace');

        const summitCrest = new T.Mesh(new T.BoxGeometry(18.0, 5.8, 11.4), coralStoneMat);
        summitCrest.position.set(0.0, 2.35, -23.6);
        this.scene.add(summitCrest);
        this._registerWalkableZone(-9.0, 9.0, -29.3, -17.9, 5.25, 'd29_amphitheater_crest');

        // 2. Two Rising Stone Lifts connecting South -> West Ridge and East Cliff -> Summit Crest!
        const liftSpecs = [
            { id: 'd29_stone_lift_sw', x: -11.4, baseY: 1.65, z: 13.4, ampY: 1.05, phase: 0.0 },
            { id: 'd29_stone_lift_ne', x: 11.2, baseY: 4.25, z: -13.8, ampY: 1.08, phase: 1.75 }
        ];
        for (let i = 0; i < liftSpecs.length; i += 1) {
            const lf = liftSpecs[i];
            const lg = new T.Group();
            const slab = new T.Mesh(new T.BoxGeometry(5.0, 0.44, 5.0), pm.stone);
            const rim = new T.Mesh(new T.BoxGeometry(5.2, 0.16, 5.2), pm.gold);
            rim.position.set(0, -0.18, 0);
            lg.add(slab, rim);
            lg.position.set(lf.x, lf.baseY - 0.16, lf.z);
            this.scene.add(lg);
            this.dynamicPlatforms.push({
                id: lf.id, type: 'stone_lift', mesh: lg,
                baseX: lf.x, baseY: lf.baseY, baseZ: lf.z, x: lf.x, y: lf.baseY, z: lf.z,
                prevX: lf.x, prevY: lf.baseY, prevZ: lf.z, w: 5.0, d: 5.0,
                ampY: lf.ampY, speed: 1.05, phase: lf.phase, active: true
            });
        }

        // 3. Five Crumbling Cliff-Bridge Stones spanning the central canyon!
        const cliffLedges = [
            [-7.6, 2.75, 2.2], [-3.8, 2.9, 0.6], [0.0, 3.05, -0.8], [3.8, 3.18, -2.2], [7.6, 3.28, -3.6]
        ];
        const ledgeMat = new T.MeshStandardMaterial({ color: 0xCBD5E1, emissive: 0x475569, emissiveIntensity: 0.18, roughness: 0.82 });
        for (let i = 0; i < cliffLedges.length; i += 1) {
            const [lx, ly, lz] = cliffLedges[i];
            const ledge = new T.Mesh(new T.BoxGeometry(3.8, 0.42, 3.4), ledgeMat);
            ledge.position.set(lx, ly - 0.18, lz);
            this.scene.add(ledge);
            this.dynamicPlatforms.push({
                id: `d29_cliff_crumble_${i}`, type: 'crumbling_ledge', mesh: ledge,
                baseX: lx, baseY: ly, baseZ: lz, x: lx, y: ly, z: lz,
                prevX: lx, prevY: ly, prevZ: lz, w: 3.8, d: 3.4,
                state: 'solid', timer: 0, active: true
            });
        }

        // 4. High-Ridge Breeze Corridor across the cliff-bridge canyon
        const gustMat = new T.MeshStandardMaterial({ color: 0xFDE68A, emissive: 0xF59E0B, emissiveIntensity: 0.85, transparent: true, opacity: 0.28 });
        const gustMesh = new T.Mesh(new T.BoxGeometry(16.0, 0.22, 3.2), gustMat);
        gustMesh.position.set(0.0, 3.9, -0.8);
        this.scene.add(gustMesh);
        this.windGustZones.push({
            id: 'd29_spire_gust', minX: -8.5, maxX: 8.5, minZ: -3.2, maxZ: 2.0, minY: 2.4,
            forceX: 0, forceZ: 2.8, period: 4.8, phase: 0.6, active: false, mesh: gustMesh
        });

        // 5. Panoramic Curved Coconut Palms, Star-Lanterns & Warm Windbreak Braziers
        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, ty, tz] of [
                [-8.8, 0.65, 23.6], [8.8, 0.65, 23.6], [-21.0, 2.65, 8.0], [-21.0, 2.65, 1.0],
                [21.0, 3.35, -1.0], [21.0, 3.35, -8.0], [-8.0, 5.25, -27.6], [8.0, 5.25, -27.6]
            ]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: 'palm', x: tx, y: ty, z: tz, scale: 1.15 }));
            }
        }
        this._mountCapizStarLanterns([
            { x: -7.4, y: 0.65, z: 18.6, stonePost: true }, { x: 7.4, y: 0.65, z: 18.6, stonePost: true },
            { x: -12.6, y: 2.65, z: 7.6, stonePost: true }, { x: 12.6, y: 3.35, z: -1.6, stonePost: true },
            { x: -6.8, y: 5.25, z: -19.6, stonePost: true }, { x: 6.8, y: 5.25, z: -19.6, stonePost: true }
        ]);
        this._buildBeaconPavilion(0.0, 5.25, -27.8);
        this._mountTorchBraziers([
            [-7.6, 0.65, 23.2], [7.6, 0.65, 23.2], [-19.6, 2.65, 4.5], [19.6, 3.35, -4.5], [-6.8, 5.25, -25.8], [6.8, 5.25, -25.8]
        ]);
    }

    // DAY 30 (Co-Op Operation 4 Grand Finale — ~2x Expanded): Sunspire Grand Sanctuary & Fiesta Citadel
    _buildWeek4Day30SunspireGrandCitadel() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        const pm = this._getPbrMats();
        const coralStoneMat = new T.MeshStandardMaterial({ color: 0xDFCBB2, roughness: 0.8, flatShading: true });

        // 1. Grand Fiesta-Lit South Arrival Courtyard (y=0.65)
        const southPlaza = new T.Mesh(new T.BoxGeometry(22.0, 1.3, 8.2), coralStoneMat);
        southPlaza.position.set(0.0, 0.0, 21.5);
        this.scene.add(southPlaza);
        this._registerWalkableZone(-11.0, 11.0, 17.4, 25.6, 0.65, 'd30_fiesta_arrival_plaza');

        // 2. Wide Twin Co-Op Wing Terraces (West & East at y=2.65)
        const westWing = new T.Mesh(new T.BoxGeometry(11.6, 3.2, 11.0), coralStoneMat);
        westWing.position.set(-16.0, 1.05, 2.0);
        const eastWing = new T.Mesh(new T.BoxGeometry(11.6, 3.2, 11.0), coralStoneMat);
        eastWing.position.set(16.0, 1.05, 2.0);
        this.scene.add(westWing, eastWing);
        this._registerWalkableZone(-21.8, -10.2, -3.5, 7.5, 2.65, 'd30_west_coop_wing');
        this._registerWalkableZone(10.2, 21.8, -3.5, 7.5, 2.65, 'd30_east_coop_wing');

        // 3. Central Fiesta Causeway Bridge + Moving Ferry & Rising Stone Lifts!
        const centralHub = new T.Mesh(new T.BoxGeometry(9.6, 3.0, 8.4), pm.stone);
        centralHub.position.set(0.0, 1.15, 2.0);
        this.scene.add(centralHub);
        this._registerWalkableZone(-4.8, 4.8, -2.2, 6.2, 2.65, 'd30_central_fiesta_hub');

        // Twin Rising Stone Lifts ascending from South Plaza to West & East Co-Op Wings
        const liftSpecs = [
            { id: 'd30_coop_lift_w', x: -10.8, baseY: 1.65, z: 12.2, ampY: 1.02, phase: 0.0 },
            { id: 'd30_coop_lift_e', x: 10.8, baseY: 1.65, z: 12.2, ampY: 1.02, phase: 1.55 },
            { id: 'd30_sanctuary_lift', x: 0.0, baseY: 3.75, z: -9.6, ampY: 1.12, phase: 0.8 }
        ];
        for (let i = 0; i < liftSpecs.length; i += 1) {
            const lf = liftSpecs[i];
            const lg = new T.Group();
            const slab = new T.Mesh(new T.BoxGeometry(5.2, 0.44, 5.2), pm.timber);
            const rim = new T.Mesh(new T.BoxGeometry(5.4, 0.16, 5.4), pm.gold);
            rim.position.set(0, -0.18, 0);
            lg.add(slab, rim);
            lg.position.set(lf.x, lf.baseY - 0.16, lf.z);
            this.scene.add(lg);
            this.dynamicPlatforms.push({
                id: lf.id, type: 'stone_lift', mesh: lg,
                baseX: lf.x, baseY: lf.baseY, baseZ: lf.z, x: lf.x, y: lf.baseY, z: lf.z,
                prevX: lf.x, prevY: lf.baseY, prevZ: lf.z, w: 5.2, d: 5.2,
                ampY: lf.ampY, speed: 1.0, phase: lf.phase, active: true
            });
        }

        // Gliding Fiesta Ferry Bridge linking West Wing <-> Central Hub <-> East Wing!
        const ferryGroup = new T.Group();
        const ferryDeck = new T.Mesh(new T.BoxGeometry(5.2, 0.36, 4.4), pm.timber);
        const ferryTrim = new T.Mesh(new T.BoxGeometry(5.4, 0.14, 4.6), pm.gold);
        ferryTrim.position.set(0, -0.16, 0);
        ferryGroup.add(ferryDeck, ferryTrim);
        ferryGroup.position.set(0.0, 2.48, -3.8);
        this.scene.add(ferryGroup);
        this.dynamicPlatforms.push({
            id: 'd30_fiesta_ferry', type: 'moving_barge', mesh: ferryGroup,
            baseX: 0.0, baseY: 2.65, baseZ: -3.8, x: 0.0, y: 2.65, z: -3.8,
            prevX: 0.0, prevY: 2.65, prevZ: -3.8, w: 5.2, d: 4.4,
            ampX: 9.2, ampZ: 0.0, speed: 0.85, phase: 0.0, active: true
        });

        // 4. Grand Sunspire Sanctuary Summit Terrace (y=4.85)
        const grandTerrace = new T.Mesh(new T.BoxGeometry(22.0, 5.4, 15.6), coralStoneMat);
        grandTerrace.position.set(0.0, 2.15, -22.2);
        this.scene.add(grandTerrace);
        this._registerWalkableZone(-11.0, 11.0, -30.0, -14.4, 4.85, 'd30_sunspire_grand_terrace');

        // 5. Monumental Day 30 Sunspire Grand Sanctuary Landmark!
        if (typeof pbrApi.buildSunspireGrandSanctuary === 'function') {
            this.sunspireSanctuaryHandle = pbrApi.buildSunspireGrandSanctuary(T, this.pbrTextureSet, {
                x: 0.0, y: 4.85, z: -26.5, graphicsMode: this.graphicsMode
            });
            this.scene.add(this.sunspireSanctuaryHandle.group);
            this._registerBoxCollider(0.0, -26.5, 13.0, 8.8, 22.0, 'sunspire_grand_sanctuary');
        } else {
            this._buildBeaconPavilion(0.0, 4.85, -26.5);
        }

        // 6. Grand Fiesta Bunting Causeway, Bamboo Nipa Pavilions, Capiz Star-Lanterns, Soaring Birds & Warm Dawn Braziers!
        if (typeof pbrApi.buildFiestaBuntingLine === 'function') {
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 0.0, y: 0.65, z: 18.2, span: 14.0, graphicsMode: this.graphicsMode }));
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 0.0, y: 2.65, z: 2.0, span: 9.2, graphicsMode: this.graphicsMode }));
            this.scene.add(pbrApi.buildFiestaBuntingLine(T, this.pbrTextureSet, { x: 0.0, y: 4.85, z: -15.6, span: 14.2, graphicsMode: this.graphicsMode }));
        }
        if (typeof pbrApi.buildBambooNipaPavilion === 'function') {
            this.scene.add(pbrApi.buildBambooNipaPavilion(T, this.pbrTextureSet, { x: -20.0, y: 2.65, z: 5.4, rotationY: 0.82, scale: 0.96 }));
            this.scene.add(pbrApi.buildBambooNipaPavilion(T, this.pbrTextureSet, { x: 20.0, y: 2.65, z: 5.4, rotationY: -0.82, scale: 0.96 }));
        }
        this._mountCapizStarLanterns([
            { x: -8.0, y: 0.65, z: 18.8, stonePost: true }, { x: 8.0, y: 0.65, z: 18.8, stonePost: true },
            { x: -12.4, y: 2.65, z: 5.6, stonePost: true }, { x: 12.4, y: 2.65, z: 5.6, stonePost: true },
            { x: -8.8, y: 4.85, z: -16.4, stonePost: true }, { x: 8.8, y: 4.85, z: -16.4, stonePost: true }
        ]);
        if (typeof pbrApi.buildBranchingTree === 'function') {
            for (const [tx, ty, tz, st] of [
                [-9.4, 0.65, 24.4, 'palm'], [9.4, 0.65, 24.4, 'palm'],
                [-20.6, 2.65, -1.8, 'broadleaf'], [20.6, 2.65, -1.8, 'broadleaf'],
                [-9.8, 4.85, -24.2, 'palm'], [9.8, 4.85, -24.2, 'palm']
            ]) {
                this.scene.add(pbrApi.buildBranchingTree(T, this.pbrTextureSet, { style: st, x: tx, y: ty, z: tz, scale: 1.15 }));
            }
        }
        if (typeof pbrApi.createSoaringBirdFlock === 'function') {
            try {
                this.soaringBirdsHandle = pbrApi.createSoaringBirdFlock(T, this.scene, {
                    graphicsMode: this.graphicsMode,
                    minRadius: 16,
                    maxRadius: 30,
                    baseY: 14.0
                });
            } catch (_e) { this.soaringBirdsHandle = null; }
        }
        this._mountTorchBraziers([
            [-8.4, 0.65, 24.0], [8.4, 0.65, 24.0], [-19.4, 2.65, 0.8], [19.4, 2.65, 0.8],
            [-9.2, 4.85, -18.5], [9.2, 4.85, -18.5], [-6.8, 4.85, -22.2], [6.8, 4.85, -22.2]
        ]);
    }

    _buildDefaultSpireTerracesBiome() {
        const T = this.THREE;
        const plasterMat = new T.MeshStandardMaterial({ color: 0xFEF3C7, roughness: 0.82, flatShading: true });
        const stoneMat = new T.MeshStandardMaterial({ color: 0xCBD5E1, roughness: 0.85, flatShading: true });
        const terraMat = new T.MeshStandardMaterial({ color: 0xC2410C, roughness: 0.78, flatShading: true });

        // 3 Stepped Rectangular Terraces
        const t1 = new T.Mesh(new T.BoxGeometry(28.0, 1.3, 11.0), stoneMat);
        t1.position.set(0, 0.0, 9.0);
        const t2 = new T.Mesh(new T.BoxGeometry(26.0, 3.0, 10.5), stoneMat);
        t2.position.set(0, 0.9, -1.5);
        const t3 = new T.Mesh(new T.BoxGeometry(22.0, 4.8, 10.5), stoneMat);
        t3.position.set(0, 1.8, -13.0);
        this.scene.add(t1, t2, t3);
        this._registerWalkableZone(-14.0, 14.0, 3.5, 14.5, 0.65, 'terrace_1');
        this._registerWalkableZone(-13.0, 13.0, -6.75, 3.75, 2.4, 'terrace_2');
        this._registerWalkableZone(-11.0, 11.0, -18.25, -7.75, 4.2, 'terrace_3');

        // Stone Staircase Ramps between terraces
        const stair1 = new T.Mesh(new T.BoxGeometry(5.6, 0.55, 4.2), plasterMat);
        stair1.position.set(0, 1.5, 3.2);
        stair1.rotation.x = 0.42;
        const stair2 = new T.Mesh(new T.BoxGeometry(5.6, 0.55, 4.2), plasterMat);
        stair2.position.set(0, 3.25, -7.8);
        stair2.rotation.x = 0.42;
        this.scene.add(stair1, stair2);
        this._registerWalkableZone(-2.8, 2.8, 1.1, 5.3, 1.5, 'stair_1');
        this._registerWalkableZone(-2.8, 2.8, -9.9, -5.7, 3.3, 'stair_2');

        // Colorful Market Awnings on Terrace 1 & 2 (cleanly flanking open plaza lanes!)
        const awningColors = [0xEA580C, 0x0284C7, 0x10B981, 0xF59E0B];
        const stalls = [[-9.6, 8.2, 0.65], [9.6, 8.2, 0.65], [-9.6, -2.5, 2.4], [9.6, -2.5, 2.4]];
        for (let i = 0; i < stalls.length; i += 1) {
            const [sx, sz, sy] = stalls[i];
            const counter = new T.Mesh(new T.BoxGeometry(3.6, 1.2, 2.2), plasterMat);
            counter.position.set(sx, sy + 0.6, sz);
            const canopy = new T.Mesh(new T.BoxGeometry(4.0, 0.35, 2.8), new T.MeshStandardMaterial({ color: awningColors[i % awningColors.length], roughness: 0.65 }));
            canopy.position.set(sx, sy + 2.4, sz);
            this.scene.add(counter, canopy);
            this._registerBoxCollider(sx, sz, 3.6, 2.2, sy + 3.0, `market_stall_${i}`);
        }

        // Amphitheater curved seating steps on Terrace 2
        for (let s = 0; s < 3; s += 1) {
            const bench = new T.Mesh(new T.BoxGeometry(8.0 + s * 1.4, 0.42, 0.75), terraMat);
            bench.position.set(0, 2.55 + s * 0.38, -4.4 - s * 0.85);
            this.scene.add(bench);
        }

        // Grand Sunspire Plaza Pavilion at the summit
        this._buildBeaconPavilion(0, 4.2, -16.6);
    }

    _buildBeaconPavilion(x, baseY, z) {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        if (typeof pbrApi.buildCitadelPavilion === 'function') {
            const built = pbrApi.buildCitadelPavilion(T, this.pbrTextureSet, {
                x,
                y: baseY,
                z,
                chapelGlow: this.palette.chapelGlow,
                chapelGlowIntensity: this.palette.chapelGlowIntensity
            });
            this.chapelWindowMat = built.windowMat;
            this.crossBeaconMesh = built.beaconGroup;
            this.scene.add(built.group);
            this._registerBoxCollider(x, z, 5.4, 4.6, baseY + 7.5, 'beacon_pavilion');
            return;
        }
        const pav = new T.Group();
        pav.position.set(x, baseY, z);

        const stoneMat = new T.MeshStandardMaterial({ color: 0xF1F5F9, roughness: 0.78, flatShading: true });
        const roofMat = new T.MeshStandardMaterial({ color: 0xB45309, roughness: 0.74, flatShading: true });
        this.chapelWindowMat = new T.MeshStandardMaterial({
            color: 0xFEF08A,
            emissive: this.palette.chapelGlow,
            emissiveIntensity: Math.max(1.15, this.palette.chapelGlowIntensity),
            roughness: 0.3
        });

        const walls = new T.Mesh(new T.BoxGeometry(5.4, 3.4, 4.6), stoneMat);
        walls.position.set(0, 1.7, 0);
        const roof = new T.Mesh(new T.ConeGeometry(4.4, 2.4, 4), roofMat);
        roof.position.set(0, 4.5, 0);
        roof.rotation.y = Math.PI / 4;
        const win = new T.Mesh(new T.CircleGeometry(0.65, 14), this.chapelWindowMat);
        win.position.set(0, 2.2, 2.34);
        pav.add(walls, roof, win);

        // Warm Golden Spire Beacon atop pavilion
        const beaconGroup = new T.Group();
        beaconGroup.position.set(0, 6.2, 0);
        const beaconMat = new T.MeshStandardMaterial({
            color: 0xFEF08A,
            emissive: 0xF59E0B,
            emissiveIntensity: 1.55,
            roughness: 0.25
        });
        const vBar = new T.Mesh(new T.BoxGeometry(0.24, 1.45, 0.24), beaconMat);
        const hBar = new T.Mesh(new T.BoxGeometry(0.92, 0.22, 0.24), beaconMat);
        hBar.position.set(0, 0.25, 0);
        beaconGroup.add(vBar, hBar);
        pav.add(beaconGroup);
        this.crossBeaconMesh = beaconGroup;

        this.scene.add(pav);
        this._registerBoxCollider(x, z, 5.4, 4.6, baseY + 6.5, 'beacon_pavilion');
    }

    _buildInstancedFlora() {
        const T = this.THREE;
        const coords = this.layout.palmCoords;
        if (!Array.isArray(coords) || coords.length === 0) return;

        const isKelp = this.region === 'coral_lagoon';
        const isPine = this.region === 'mountain_ridge';
        const isCoconutPalm = !isKelp && !isPine;
        const pbrMats = this.pbrTextureSet && this.pbrTextureSet.materials ? this.pbrTextureSet.materials : null;

        if (isCoconutPalm && typeof T.InstancedMesh === 'function') {
            // v216 Sculpted Arching Coconut Palms (ZERO rectangular BoxGeometry fronds!):
            // Curved ringed trunks, 2-tier 7-frond sculpted arching blades, plump bright-green coconuts & root grass tufts
            // Keeps palmTrunksMesh, palmBranchesMesh, palmCrownsMesh, palmUpperCrownsMesh, palmCoconutsMesh for v212+ parity!
            const pbrApi = _getPbrApi();
            const trunkGeom = typeof pbrApi.createCurvedRingedPalmTrunkGeometry === 'function'
                ? pbrApi.createCurvedRingedPalmTrunkGeometry(T, { segments: 6, radialSegments: this.graphicsMode === 'eco' ? 6 : 7, height: 3.95, lean: 0.76, baseRadius: 0.27, topRadius: 0.13 })
                : new T.CylinderGeometry(0.14, 0.28, 3.85, 7);
            const trunkHasColors = Boolean(trunkGeom && trunkGeom.attributes && trunkGeom.attributes.color);
            const trunkMat = trunkHasColors
                ? new T.MeshStandardMaterial({ color: 0xFFFFFF, vertexColors: true, roughness: 0.88, metalness: 0.02 })
                : ((pbrMats && pbrMats.barkWood) ? pbrMats.barkWood : new T.MeshStandardMaterial({ color: 0x9C6B3E, roughness: 0.88 }));

            const frondGeom = typeof pbrApi.createSculptedPalmFrondGeometry === 'function'
                ? pbrApi.createSculptedPalmFrondGeometry(T, { segments: 7, length: 2.55, width: 0.84, archRise: 0.56, tipDroop: 0.82, vFold: 0.15 })
                : (typeof T.BufferGeometry === 'function' ? new T.BufferGeometry() : new T.ConeGeometry(0.32, 2.35, 5));
            const frondTex = typeof pbrApi.createPalmFrondTextureMap === 'function'
                ? pbrApi.createPalmFrondTextureMap(T, { graphicsMode: this.graphicsMode })
                : null;
            const frondMat = new T.MeshStandardMaterial({
                color: frondTex ? 0xFFFFFF : 0x34D399,
                map: frondTex || undefined,
                alphaTest: frondTex ? 0.42 : 0,
                roughness: 0.68,
                metalness: 0.02,
                side: T.DoubleSide
            });
            const crownMat = (pbrMats && pbrMats.leafFoliage) ? pbrMats.leafFoliage : new T.MeshStandardMaterial({ color: 0x22C55E, roughness: 0.76 });
            const nutGeom = new T.SphereGeometry(0.17, 7, 5);
            const nutMat = new T.MeshStandardMaterial({ color: 0x65A30D, roughness: 0.6, metalness: 0.04 });
            const grassGeom = new T.ConeGeometry(0.11, 0.56, 4);
            const grassMat = new T.MeshStandardMaterial({ color: 0x65A30D, roughness: 0.82, flatShading: true });
            const tuftGeom = typeof T.DodecahedronGeometry === 'function'
                ? new T.DodecahedronGeometry(0.24, 0)
                : new T.SphereGeometry(0.24, 6, 5);

            this.palmTrunksMesh = new T.InstancedMesh(trunkGeom, trunkMat, coords.length);
            this.palmBranchesMesh = new T.InstancedMesh(frondGeom, frondMat, coords.length * 7);
            this.palmBranchesMesh.userData = this.palmBranchesMesh.userData || {};
            this.palmBranchesMesh.userData.hasSculptedPalmFronds = true;
            this.palmCrownsMesh = new T.InstancedMesh(tuftGeom, crownMat, coords.length);
            this.palmUpperCrownsMesh = new T.InstancedMesh(tuftGeom, crownMat, coords.length);
            this.palmCoconutsMesh = new T.InstancedMesh(nutGeom, nutMat, coords.length * 4);
            this.palmRootGrassMesh = new T.InstancedMesh(grassGeom, grassMat, coords.length * 4);

            const tipOffset = (trunkGeom && trunkGeom.userData && trunkGeom.userData.tipOffset) || { x: 0.76, y: 3.95, z: 0 };

            let fSlot = 0;
            let cSlot = 0;
            let gSlot = 0;
            for (let i = 0; i < coords.length; i += 1) {
                const [px, pz, sc] = coords[i];
                const gy = sampleBiomeGroundY(this.region, px, pz);
                const leanAng = i * 1.37 + 0.4;
                const cosL = Math.cos(leanAng);
                const sinL = Math.sin(leanAng);

                // Curved, gently leaning banded/ringed trunk
                this._dummy.position.set(px, gy, pz);
                this._dummy.rotation.set(0, -leanAng, 0);
                this._dummy.scale.set(sc, sc, sc);
                this._dummy.updateMatrix();
                this.palmTrunksMesh.setMatrixAt(i, this._dummy.matrix);

                const topX = px + (tipOffset.x * cosL - tipOffset.z * sinL) * sc;
                const topY = gy + tipOffset.y * sc;
                const topZ = pz + (tipOffset.x * sinL + tipOffset.z * cosL) * sc;

                // 7 sculpted arching V-folded coconut fronds arranged in 2 lush crown tiers
                for (let fi = 0; fi < 7; fi += 1) {
                    const isUpper = fi < 3;
                    const ang = isUpper
                        ? ((fi / 3) * Math.PI * 2 + i * 0.42)
                        : (((fi - 3) / 4) * Math.PI * 2 + i * 0.42 + 0.39);
                    this._dummy.position.set(topX, topY + (isUpper ? 0.12 : 0.0) * sc, topZ);
                    this._dummy.rotation.set(isUpper ? -0.18 : 0.06, ang, 0);
                    const fScale = isUpper ? sc * 0.92 : sc * 1.06;
                    this._dummy.scale.set(fScale, fScale, fScale);
                    this._dummy.updateMatrix();
                    this.palmBranchesMesh.setMatrixAt(fSlot, this._dummy.matrix);
                    fSlot += 1;
                }

                // 4 plump bright-green elongated coconuts tucked snugly under the fronds
                for (let ci = 0; ci < 4; ci += 1) {
                    const cang = (ci / 4) * Math.PI * 2 + leanAng;
                    this._dummy.position.set(topX + Math.cos(cang) * 0.21 * sc, topY - (0.16 + (ci % 2) * 0.05) * sc, topZ + Math.sin(cang) * 0.21 * sc);
                    this._dummy.rotation.set(0, cang, 0);
                    this._dummy.scale.set(sc * 0.9, sc * 1.24, sc * 0.9);
                    this._dummy.updateMatrix();
                    this.palmCoconutsMesh.setMatrixAt(cSlot, this._dummy.matrix);
                    cSlot += 1;
                }

                // 4 pointed green grass-blade tufts ringing the trunk base
                for (let gi = 0; gi < 4; gi += 1) {
                    const gang = (gi / 4) * Math.PI * 2 + i * 0.55;
                    this._dummy.position.set(px + Math.cos(gang) * 0.34 * sc, gy + 0.2 * sc, pz + Math.sin(gang) * 0.34 * sc);
                    this._dummy.rotation.set(Math.sin(gang) * 0.42, gang, -Math.cos(gang) * 0.42);
                    this._dummy.scale.set(sc, sc * (0.85 + (gi % 2) * 0.28), sc * 0.55);
                    this._dummy.updateMatrix();
                    this.palmRootGrassMesh.setMatrixAt(gSlot, this._dummy.matrix);
                    gSlot += 1;
                }

                // Crown bud center
                this._dummy.position.set(topX, topY + 0.05 * sc, topZ);
                this._dummy.rotation.set(0, i * 0.7, 0);
                this._dummy.scale.set(sc * 0.72, sc * 0.52, sc * 0.72);
                this._dummy.updateMatrix();
                this.palmCrownsMesh.setMatrixAt(i, this._dummy.matrix);
                this.palmUpperCrownsMesh.setMatrixAt(i, this._dummy.matrix);
            }
            this.scene.add(this.palmTrunksMesh);
            this.scene.add(this.palmBranchesMesh);
            this.scene.add(this.palmCrownsMesh);
            this.scene.add(this.palmUpperCrownsMesh);
            this.scene.add(this.palmCoconutsMesh);
            this.scene.add(this.palmRootGrassMesh);
            return;
        }

        const trunkGeom = new T.CylinderGeometry(isKelp ? 0.14 : 0.17, isKelp ? 0.18 : 0.32, isKelp ? 3.2 : 3.6, 6);
        const trunkMat = (!isKelp && pbrMats && pbrMats.barkWood) ? pbrMats.barkWood : new T.MeshStandardMaterial({ color: isKelp ? 0x0F766E : 0x78350F, roughness: 0.88 });
        const crownGeom = new T.ConeGeometry(isKelp ? 0.85 : (isPine ? 1.52 : 1.72), isPine ? 2.6 : 2.1, 7);
        const crownMat = (!isKelp && pbrMats && pbrMats.leafFoliage) ? pbrMats.leafFoliage : new T.MeshStandardMaterial({ color: isKelp ? 0x14B8A6 : (isPine ? 0x166534 : 0x15803D), roughness: 0.8 });
        const branchGeom = new T.CylinderGeometry(0.06, 0.11, 1.35, 5);
        const upperCrownGeom = new T.ConeGeometry(isKelp ? 0.55 : (isPine ? 1.02 : 1.15), isPine ? 2.0 : 1.55, 7);

        if (typeof T.InstancedMesh === 'function') {
            this.palmTrunksMesh = new T.InstancedMesh(trunkGeom, trunkMat, coords.length);
            this.palmCrownsMesh = new T.InstancedMesh(crownGeom, crownMat, coords.length);
            this.palmBranchesMesh = new T.InstancedMesh(branchGeom, trunkMat, coords.length * 3);
            this.palmUpperCrownsMesh = new T.InstancedMesh(upperCrownGeom, crownMat, coords.length);
            let bSlot = 0;
            for (let i = 0; i < coords.length; i += 1) {
                const [px, pz, sc] = coords[i];
                const gy = sampleBiomeGroundY(this.region, px, pz);
                this._dummy.position.set(px, gy + 1.7 * sc, pz);
                this._dummy.rotation.set(0, i * 0.7, 0);
                this._dummy.scale.set(sc, sc, sc);
                this._dummy.updateMatrix();
                this.palmTrunksMesh.setMatrixAt(i, this._dummy.matrix);

                for (let bi = 0; bi < 3; bi += 1) {
                    const ang = (bi / 3) * Math.PI * 2 + i * 0.55;
                    this._dummy.position.set(px + Math.cos(ang) * 0.52 * sc, gy + (2.35 + bi * 0.28) * sc, pz + Math.sin(ang) * 0.52 * sc);
                    this._dummy.rotation.set(Math.sin(ang) * 0.78, ang, -Math.cos(ang) * 0.78);
                    this._dummy.scale.set(sc, sc, sc);
                    this._dummy.updateMatrix();
                    this.palmBranchesMesh.setMatrixAt(bSlot, this._dummy.matrix);
                    bSlot += 1;
                }

                this._dummy.position.set(px, gy + 3.45 * sc, pz);
                this._dummy.rotation.set(0, i * 0.7, 0);
                this._dummy.scale.set(sc, sc, sc);
                this._dummy.updateMatrix();
                this.palmCrownsMesh.setMatrixAt(i, this._dummy.matrix);

                this._dummy.position.set(px, gy + 4.55 * sc, pz);
                this._dummy.rotation.set(0, i * 0.7 + 0.45, 0);
                this._dummy.updateMatrix();
                this.palmUpperCrownsMesh.setMatrixAt(i, this._dummy.matrix);
            }
            this.scene.add(this.palmTrunksMesh);
            this.scene.add(this.palmBranchesMesh);
            this.scene.add(this.palmCrownsMesh);
            this.scene.add(this.palmUpperCrownsMesh);
        }
    }

    _buildLanternsBannersAndParticles() {
        const T = this.THREE;
        const postMat = new T.MeshStandardMaterial({ color: 0x78350F, roughness: 0.85 });
        const bulbMat = new T.MeshStandardMaterial({
            color: 0xFEF08A,
            emissive: 0xF59E0B,
            emissiveIntensity: 1.4
        });

        for (let i = 0; i < this.layout.lanternPosts.length; i += 1) {
            const [lx, lz] = this.layout.lanternPosts[i];
            const gy = sampleBiomeGroundY(this.region, lx, lz);
            const post = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 2.4, 6), postMat);
            post.position.set(lx, gy + 1.2, lz);
            this.scene.add(post);
            const bulb = new T.Mesh(new T.SphereGeometry(0.24, 8, 8), bulbMat);
            bulb.position.set(lx, gy + 2.5, lz);
            this.scene.add(bulb);
        }

        const bannerMat = new T.MeshStandardMaterial({
            color: this.layout.day >= 24 ? 0xF59E0B : 0x0284C7,
            roughness: 0.65,
            side: T.DoubleSide
        });
        for (let i = 0; i < this.layout.banners.length; i += 1) {
            const [bx, bz] = this.layout.banners[i];
            const gy = sampleBiomeGroundY(this.region, bx, bz);
            const pole = new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 3.2, 6), postMat);
            pole.position.set(bx, gy + 1.6, bz);
            this.scene.add(pole);
            const flag = new T.Mesh(new T.PlaneGeometry(1.1, 0.62), bannerMat);
            flag.position.set(bx + 0.56, gy + 2.85, bz);
            this.scene.add(flag);
            this.bannerMeshes.push(flag);
        }

        // Rising warm sparkles or coral lagoon bubbles (zero per-frame allocations)
        const count = this.graphicsMode === 'eco' ? 24 : 44;
        const positions = new Float32Array(count * 3);
        this.emberBasePos = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
            const angle = (i / count) * Math.PI * 2 * 3;
            const r = 3.5 + (i % 9) * 1.65;
            const x = Math.cos(angle) * r;
            const y = 1.2 + (i % 5) * 0.9;
            const z = Math.sin(angle) * r;
            positions[i * 3] = x;
            positions[i * 3 + 1] = y;
            positions[i * 3 + 2] = z;
            this.emberBasePos[i * 3] = x;
            this.emberBasePos[i * 3 + 1] = y;
            this.emberBasePos[i * 3 + 2] = z;
        }
        const pGeom = new T.BufferGeometry();
        if (typeof pGeom.setAttribute === 'function' && typeof T.BufferAttribute === 'function') {
            pGeom.setAttribute('position', new T.BufferAttribute(positions, 3));
        }
        const pMat = new T.PointsMaterial({
            color: this.region === 'coral_lagoon' ? 0xA5F3FC : 0xFDE047,
            size: this.region === 'coral_lagoon' ? 0.28 : 0.24,
            transparent: true,
            opacity: 0.82
        });
        this.emberPoints = new T.Points(pGeom, pMat);
        this.scene.add(this.emberPoints);
    }

    _buildPeaceLanternAndObjectives() {
        const T = this.THREE;
        const ax = this.layout.anchorPos.x;
        const ay = this.layout.anchorPos.y;
        const az = this.layout.anchorPos.z;

        // Warm Optional Peace Lantern pedestal
        const pedestal = new T.Mesh(
            new T.CylinderGeometry(0.75, 0.95, 0.85, 8),
            new T.MeshStandardMaterial({ color: 0xE7E5E4, roughness: 0.7 })
        );
        pedestal.position.set(ax, ay + 0.42, az);
        this.scene.add(pedestal);

        this.anchorRingMesh = new T.Mesh(
            new T.TorusGeometry(1.55, 0.09, 8, 24),
            new T.MeshStandardMaterial({
                color: 0xFDE047,
                emissive: 0xF59E0B,
                emissiveIntensity: 1.5
            })
        );
        this.anchorRingMesh.rotation.x = Math.PI / 2;
        this.anchorRingMesh.position.set(ax, ay + 0.16, az);
        this.scene.add(this.anchorRingMesh);

        // Expanding 2.5s golden peace ripple ring (shown on optional Pause & Center)
        this.rippleMesh = new T.Mesh(
            new T.TorusGeometry(1.0, 0.12, 8, 32),
            new T.MeshStandardMaterial({
                color: 0xFEF08A,
                emissive: 0xF59E0B,
                emissiveIntensity: 2.0,
                transparent: true,
                opacity: 0
            })
        );
        this.rippleMesh.rotation.x = Math.PI / 2;
        this.rippleMesh.position.set(ax, ay + 0.28, az);
        this.rippleMesh.visible = false;
        this.scene.add(this.rippleMesh);

        // Trail guide stones (always gently visible, brighten further with Peace Lantern boost)
        for (let i = 0; i < this.layout.steppingStones.length; i += 1) {
            const [sx, sz] = this.layout.steppingStones[i];
            const sy = sampleBiomeGroundY(this.region, sx, sz);
            const stone = new T.Mesh(
                new T.CylinderGeometry(0.85, 0.95, 0.2, 8),
                new T.MeshStandardMaterial({
                    color: 0xFDE68A,
                    emissive: 0xF59E0B,
                    emissiveIntensity: 0.35,
                    transparent: true,
                    opacity: 0.65
                })
            );
            stone.position.set(sx, sy + 0.05, sz);
            this.scene.add(stone);
            this.stoneMeshes.push(stone);
        }

        if (this.layout.objectiveType === 'repair_supplies') {
            const crate = new T.Mesh(
                new T.BoxGeometry(1.4, 1.0, 1.4),
                new T.MeshStandardMaterial({ color: 0xD97706, emissive: 0xB45309, emissiveIntensity: 0.45 })
            );
            crate.position.set(this.layout.dockSupplyPos.x, this.layout.dockSupplyPos.y + 0.5, this.layout.dockSupplyPos.z);
            this.scene.add(crate);

            this.supplyBeaconMesh = new T.Mesh(
                new T.CylinderGeometry(0.28, 0.55, 10.5, 10, 1, true),
                new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 1.4, transparent: true, opacity: 0.34, side: T.DoubleSide })
            );
            this.supplyBeaconMesh.position.set(this.layout.dockSupplyPos.x, this.layout.dockSupplyPos.y + 5.2, this.layout.dockSupplyPos.z);
            this.scene.add(this.supplyBeaconMesh);

            this.supplyRingMesh = new T.Mesh(
                new T.TorusGeometry(1.45, 0.1, 8, 24),
                new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 1.6, transparent: true, opacity: 0.85 })
            );
            this.supplyRingMesh.rotation.x = Math.PI / 2;
            this.supplyRingMesh.position.set(this.layout.dockSupplyPos.x, this.layout.dockSupplyPos.y + 0.14, this.layout.dockSupplyPos.z);
            this.scene.add(this.supplyRingMesh);
        }

        // Objective target markers + Tall Glowing Vertical Beacon Beams & Pulsing Ground Rings
        this.targetMeshes = [];
        this.targetBeacons = [];
        this.targetRings = [];
        for (let i = 0; i < this.layout.targets.length; i += 1) {
            const t = this.layout.targets[i];
            const ty = t.y || 0.65;
            const isDrop = Boolean(t.requiresCarry);
            const mesh = new T.Mesh(
                new T.CylinderGeometry(0.82, 0.92, 1.25, 10),
                new T.MeshStandardMaterial({
                    color: isDrop ? 0x22C55E : 0x38BDF8,
                    emissive: isDrop ? 0x16A34A : 0x0284C7,
                    emissiveIntensity: 0.95,
                    transparent: true,
                    opacity: 0.95
                })
            );
            mesh.position.set(t.x, ty + 0.65, t.z);
            this.scene.add(mesh);
            this.targetMeshes.push(mesh);

            const beacon = new T.Mesh(
                new T.CylinderGeometry(0.24, 0.52, 11.0, 10, 1, true),
                new T.MeshStandardMaterial({
                    color: isDrop ? 0x4ADE80 : 0x38BDF8,
                    emissive: isDrop ? 0x22C55E : 0x0284C7,
                    emissiveIntensity: 1.35,
                    transparent: true,
                    opacity: 0.3,
                    side: T.DoubleSide
                })
            );
            beacon.position.set(t.x, ty + 5.5, t.z);
            this.scene.add(beacon);
            this.targetBeacons.push(beacon);

            const ring = new T.Mesh(
                new T.TorusGeometry(1.4, 0.09, 8, 24),
                new T.MeshStandardMaterial({
                    color: isDrop ? 0x86EFAC : 0x7DD3FC,
                    emissive: isDrop ? 0x22C55E : 0x0284C7,
                    emissiveIntensity: 1.4,
                    transparent: true,
                    opacity: 0.8,
                    polygonOffset: true,
                    polygonOffsetFactor: -1,
                    polygonOffsetUnits: -1
                })
            );
            ring.rotation.x = Math.PI / 2;
            ring.position.set(t.x, ty + 0.16, t.z);
            ring.receiveShadow = false;
            this.scene.add(ring);
            this.targetRings.push(ring);
        }

        // White water splash ring (shown on water fall respawn)
        this.splashRingMesh = new T.Mesh(
            new T.TorusGeometry(0.75, 0.14, 8, 24),
            new T.MeshStandardMaterial({
                color: 0xFFFFFF,
                emissive: 0xE0F2FE,
                emissiveIntensity: 1.2,
                transparent: true,
                opacity: 0,
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -1
            })
        );
        this.splashRingMesh.rotation.x = Math.PI / 2;
        this.splashRingMesh.receiveShadow = false;
        this.splashRingMesh.visible = false;
        this.scene.add(this.splashRingMesh);

        // 3D Golden Wayfinder Compass Arrow floating near the avatar
        const wfGroup = new T.Group();
        const wfMat = new T.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xF59E0B, emissiveIntensity: 1.6, roughness: 0.25 });
        const wfHead = new T.Mesh(new T.ConeGeometry(0.28, 0.72, 6), wfMat);
        wfHead.rotation.x = Math.PI / 2;
        wfHead.position.set(0, 0, 0.42);
        const wfShaft = new T.Mesh(new T.BoxGeometry(0.14, 0.1, 0.56), wfMat);
        wfShaft.position.set(0, 0, -0.14);
        wfGroup.add(wfHead, wfShaft);
        wfGroup.position.set(this.playerPos.x, this.playerPos.y + 2.4, this.playerPos.z);
        this.wayfinderArrowGroup = wfGroup;
        this.scene.add(wfGroup);

        // Golden Wayfinder Trail breadcrumbs (Navigator role ability)
        this.wayfinderTrailMeshes = [];
        const crumbGeom = new T.SphereGeometry(0.26, 8, 8);
        const crumbMat = new T.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xF59E0B, emissiveIntensity: 1.9, transparent: true, opacity: 0.92 });
        for (let i = 0; i < 8; i += 1) {
            const dot = new T.Mesh(crumbGeom, crumbMat);
            dot.visible = false;
            this.scene.add(dot);
            this.wayfinderTrailMeshes.push(dot);
        }

        // Golden Aura Ring (Builder Crew Lift / Peacemaker Team Rally)
        this.roleAuraMesh = new T.Mesh(
            new T.TorusGeometry(1.15, 0.08, 8, 24),
            new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 1.8, transparent: true, opacity: 0.85 })
        );
        this.roleAuraMesh.rotation.x = Math.PI / 2;
        this.roleAuraMesh.visible = false;
        this.scene.add(this.roleAuraMesh);
    }

    _buildInteractiveBuildProject() {
        const T = this.THREE;
        const pbrApi = _getPbrApi();
        if (!this.scene || typeof pbrApi.buildInteractiveCommunityProject !== 'function') return;

        const dayNum = Number(this.layout && this.layout.day) || 1;
        const def = this.buildProjectDef
            || (typeof pbrApi.getDawnbreakBuildProject === 'function' ? pbrApi.getDawnbreakBuildProject(dayNum) : null);
        if (!def) return;
        this.buildProjectDef = def;

        // Choose a scenic, prominent build site strictly clear of spawn, solidColliders & spawn camera LOS
        const b = this.layout.bounds;
        const lastTgt = this.layout.targets[this.layout.targets.length - 1] || { x: 0, y: 0.65, z: -15 };
        const sp = this.layout.spawn;
        const candidates = this.isBoatMode
            ? [
                { x: 11.5, y: 0.45, z: -26.5 },
                { x: -11.5, y: 0.45, z: -26.5 },
                { x: 12.0, y: 0.45, z: -17.5 }
            ]
            : [
                { x: Math.max(b.minX + 4, Math.min(b.maxX - 4, lastTgt.x + 6.5)), y: lastTgt.y || 0.65, z: Math.max(b.minZ + 3, lastTgt.z - 2.2) },
                { x: Math.max(b.minX + 4, Math.min(b.maxX - 4, lastTgt.x - 6.5)), y: lastTgt.y || 0.65, z: Math.max(b.minZ + 3, lastTgt.z - 2.2) },
                { x: Math.max(b.minX + 4, Math.min(b.maxX - 4, (this.layout.chapelPos.x || 0) + 7.5)), y: this.layout.chapelPos.y || 0.65, z: this.layout.chapelPos.z || -18.0 },
                { x: 0, y: lastTgt.y || 0.65, z: Math.max(b.minZ + 4, lastTgt.z - 5.5) }
            ];

        let chosen = candidates[0];
        for (let i = 0; i < candidates.length; i += 1) {
            const c = candidates[i];
            const distToSpawn = Math.hypot(c.x - sp.x, c.z - sp.z);
            const clearColliders = this._minClearanceToColliders(c.x, c.z, c.y) >= 1.25;
            const clearTargets = this.layout.targets.every((tg) => Math.hypot(c.x - tg.x, c.z - tg.z) >= 2.8);
            if (distToSpawn >= 8.0 && clearColliders && clearTargets) {
                chosen = c;
                break;
            }
        }
        this.buildProjectPos = { x: chosen.x, y: chosen.y, z: chosen.z };
        this.buildSitePos = this.buildProjectPos;

        // On boat days, set a crisp coastal stone plinth beneath the offshore project site
        if (this.isBoatMode) {
            const pm = this._getPbrMats();
            const siteBase = new T.Mesh(new T.CylinderGeometry(3.6, 4.2, 0.9, 10), pm.mossy);
            siteBase.position.set(chosen.x, 0.0, chosen.z);
            this.scene.add(siteBase);
        }

        const handle = pbrApi.buildInteractiveCommunityProject(T, this.pbrTextureSet, def, {
            x: chosen.x,
            y: chosen.y,
            z: chosen.z,
            scale: 1.0,
            initialStage: 0,
            graphicsMode: this.graphicsMode
        });
        this.buildProjectHandle = handle;
        this.scene.add(handle.group);
    }

    _buildRouteMaterialPickups() {
        const T = this.THREE;
        if (!this.scene || this.isBoatMode || !Array.isArray(this.layout.targets) || this.layout.targets.length === 0) return;

        // Place optional glowing bamboo/stone supply bundles along the extended route between spawn and goals
        // (100% visual & rewarding — NEVER blocks direct target-touch completion!)
        const bundleGeo = new T.OctahedronGeometry(0.42, 0);
        const bundleMat = new T.MeshStandardMaterial({
            color: 0xFDE047,
            emissive: 0xF59E0B,
            emissiveIntensity: 1.25,
            roughness: 0.3
        });
        const ringGeo = new T.TorusGeometry(0.68, 0.06, 6, 16);
        const ringMat = new T.MeshStandardMaterial({
            color: 0xA3E635,
            emissive: 0x65A30D,
            emissiveIntensity: 0.9,
            transparent: true,
            opacity: 0.8
        });

        const waypoints = [this.layout.spawn, ...this.layout.targets];
        for (let i = 0; i < this.layout.targets.length; i += 1) {
            const a = waypoints[i];
            const b = waypoints[i + 1];
            const mx = (a.x + b.x) * 0.5;
            const mz = (a.z + b.z) * 0.5;
            const surf = this._sampleWalkableGround(mx, mz, 12, 0.0);
            if (!surf.onGround) continue;
            if (this._minClearanceToColliders(mx, mz, surf.groundY) < 1.0) continue;
            if (Math.hypot(mx - this.layout.spawn.x, mz - this.layout.spawn.z) < 4.5) continue;

            const grp = new T.Group();
            const gem = new T.Mesh(bundleGeo, bundleMat);
            gem.position.set(0, 0.65, 0);
            const ring = new T.Mesh(ringGeo, ringMat);
            ring.rotation.x = Math.PI * 0.5;
            ring.position.set(0, 0.14, 0);
            grp.add(gem, ring);
            grp.position.set(mx, surf.groundY, mz);
            this.scene.add(grp);
            this.materialPickups.push({
                id: `mat_pickup_${i}`,
                x: mx,
                y: surf.groundY,
                z: mz,
                mesh: grp,
                gem,
                collected: false
            });
        }
    }

    _buildActors() {
        const T = this.THREE;
        const _createAvatar = typeof createActivePlayerAvatar === 'function'
            ? createActivePlayerAvatar
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createActivePlayerAvatar);
        if (typeof _createAvatar === 'function') {
            this.playerAvatar = _createAvatar(T, {
                avatarConfig: this.avatarConfig,
                displayName: this.displayName,
                scale: 1.15,
                castShadow: this.graphicsMode !== 'eco',
                showNameTag: true
            });
            this.avatarConfig = { ...this.playerAvatar.avatarConfig };
            this.displayName = this.playerAvatar.displayName;
            this.playerGroup = this.playerAvatar.group;
        } else {
            const g = new T.Group();
            const body = new T.Mesh(new T.CylinderGeometry(0.38, 0.48, 1.2, 8), new T.MeshStandardMaterial({ color: 0xEA580C, roughness: 0.65 }));
            body.position.set(0, 0.6, 0);
            g.add(body);
            this.playerGroup = g;
        }

        if (this.isBoatMode) {
            // v215: Sharp Filipino Outrigger Boat with tapered painted hull, twin bamboo outrigger floats,
            // arched cross-spars, warm prow lantern, and crisp triangular coastal sail
            const boat = new T.Group();
            boat.userData.vesselType = 'filipino_outrigger_boat';
            const hullBlueMat = new T.MeshStandardMaterial({ color: 0x0369A1, roughness: 0.62, flatShading: true });
            const hullWoodMat = new T.MeshStandardMaterial({ color: 0x92400E, roughness: 0.76, flatShading: true });
            const goldTrimMat = new T.MeshStandardMaterial({ color: 0xF59E0B, roughness: 0.45 });
            const bambooMat = new T.MeshStandardMaterial({ color: 0xC8A96A, roughness: 0.78 });
            const lanternMat = new T.MeshStandardMaterial({ color: 0xFEF9C3, emissive: 0xF59E0B, emissiveIntensity: 1.9, roughness: 0.2 });

            // Tapered painted wooden hull + gunwale trim + upswept prow & stern tips
            const hull = new T.Mesh(new T.BoxGeometry(1.75, 0.66, 4.4), hullBlueMat);
            hull.position.set(0, 0.16, 0);
            const gunwaleTrim = new T.Mesh(new T.BoxGeometry(1.86, 0.14, 4.5), goldTrimMat);
            gunwaleTrim.position.set(0, 0.46, 0);
            const bow = new T.Mesh(new T.ConeGeometry(0.95, 1.85, 4), hullBlueMat);
            bow.rotation.x = Math.PI / 2;
            bow.rotation.y = Math.PI / 4;
            bow.position.set(0, 0.24, 3.05);
            const stern = new T.Mesh(new T.ConeGeometry(0.85, 1.35, 4), hullWoodMat);
            stern.rotation.x = -Math.PI / 2;
            stern.rotation.y = Math.PI / 4;
            stern.position.set(0, 0.22, -2.8);
            const deck = new T.Mesh(new T.BoxGeometry(1.48, 0.14, 3.8), hullWoodMat);
            deck.position.set(0, 0.44, -0.05);

            // Twin arched bamboo cross-spars connecting port & starboard outrigger floats
            const sparFront = new T.Mesh(new T.CylinderGeometry(0.07, 0.08, 4.95, 6), bambooMat);
            sparFront.rotation.z = Math.PI / 2;
            sparFront.position.set(0, 0.44, 1.15);
            const sparBack = new T.Mesh(new T.CylinderGeometry(0.07, 0.08, 4.95, 6), bambooMat);
            sparBack.rotation.z = Math.PI / 2;
            sparBack.position.set(0, 0.44, -1.15);

            // Port & Starboard curved bamboo outrigger floats
            const outriggerL = new T.Mesh(new T.CylinderGeometry(0.14, 0.16, 4.8, 7), bambooMat);
            outriggerL.rotation.x = Math.PI / 2;
            outriggerL.position.set(-2.42, 0.08, 0.05);
            const outriggerR = new T.Mesh(new T.CylinderGeometry(0.14, 0.16, 4.8, 7), bambooMat);
            outriggerR.rotation.x = Math.PI / 2;
            outriggerR.position.set(2.42, 0.08, 0.05);
            const tipGeo = new T.ConeGeometry(0.14, 0.65, 6);
            const tipL = new T.Mesh(tipGeo, goldTrimMat);
            tipL.rotation.x = Math.PI / 2;
            tipL.position.set(-2.42, 0.16, 2.7);
            const tipR = new T.Mesh(tipGeo, goldTrimMat);
            tipR.rotation.x = Math.PI / 2;
            tipR.position.set(2.42, 0.16, 2.7);

            // Warm prow lantern on curved bow post
            const prowPost = new T.Mesh(new T.CylinderGeometry(0.045, 0.055, 0.92, 5), bambooMat);
            prowPost.position.set(0, 0.78, 2.85);
            prowPost.rotation.x = 0.25;
            const prowLantern = new T.Mesh(new T.OctahedronGeometry(0.22, 0), lanternMat);
            prowLantern.position.set(0, 1.18, 3.05);

            // Bamboo mast & crisp triangular sail
            const mast = new T.Mesh(new T.CylinderGeometry(0.075, 0.095, 3.95, 6), bambooMat);
            mast.position.set(0, 2.28, 0.62);
            this.boatSailMesh = new T.Mesh(
                new T.ConeGeometry(1.42, 2.85, 3),
                new T.MeshStandardMaterial({ color: 0xFFFBEB, roughness: 0.62, side: T.DoubleSide })
            );
            this.boatSailMesh.position.set(0, 2.52, 0.95);
            this.boatWakeMesh = new T.Mesh(
                new T.PlaneGeometry(1.75, 2.55),
                new T.MeshStandardMaterial({ color: 0xE0F2FE, transparent: true, opacity: 0.58 })
            );
            this.boatWakeMesh.rotation.x = -Math.PI / 2;
            this.boatWakeMesh.position.set(0, -0.05, -3.15);

            boat.add(
                hull, gunwaleTrim, bow, stern, deck,
                sparFront, sparBack, outriggerL, outriggerR, tipL, tipR,
                prowPost, prowLantern, mast, this.boatSailMesh, this.boatWakeMesh
            );
            this.playerGroup.position.set(0, 0.52, -0.65);
            boat.add(this.playerGroup);
            boat.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
            this.boatGroup = boat;
            this.scene.add(boat);
        } else {
            this.playerGroup.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
            this.scene.add(this.playerGroup);
        }

        // Carried supply crate indicator
        this.carryCrateMesh = new T.Mesh(
            new T.BoxGeometry(0.65, 0.55, 0.65),
            new T.MeshStandardMaterial({ color: 0xF59E0B, roughness: 0.6 })
        );
        this.carryCrateMesh.position.set(0, 1.95, 0);
        this.carryCrateMesh.visible = false;
        this.playerGroup.add(this.carryCrateMesh);

        // Optional carried build-material bundle (lit visually when collecting route bamboo/stone pickups)
        this.carriedMaterialMesh = new T.Mesh(
            new T.CylinderGeometry(0.22, 0.22, 0.68, 6),
            new T.MeshStandardMaterial({ color: 0xC8A96A, emissive: 0xD97706, emissiveIntensity: 0.55, roughness: 0.5 })
        );
        this.carriedMaterialMesh.rotation.z = Math.PI * 0.5;
        this.carriedMaterialMesh.position.set(0, 1.88, 0.18);
        this.carriedMaterialMesh.visible = false;
        this.playerGroup.add(this.carriedMaterialMesh);

        // Pip the Bot (active companion on Co-Op days 7, 14, 21, 30)
        if (this.layout.isCoop) {
            const bot = new T.Group();
            const bBody = new T.Mesh(
                new T.CylinderGeometry(0.34, 0.44, 1.08, 8),
                new T.MeshStandardMaterial({ color: 0x0284C7, roughness: 0.6 })
            );
            bBody.position.set(0, 0.54, 0);
            const bHead = new T.Mesh(
                new T.SphereGeometry(0.28, 10, 10),
                new T.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xF59E0B, emissiveIntensity: 0.4 })
            );
            bHead.position.set(0, 1.28, 0);
            bot.add(bBody, bHead);
            if (this.isBoatMode) {
                const botSkiff = new T.Mesh(
                    new T.BoxGeometry(1.5, 0.48, 2.8),
                    new T.MeshStandardMaterial({ color: 0x0369A1, roughness: 0.7 })
                );
                botSkiff.position.set(0, 0.1, 0);
                bot.add(botSkiff);
            }
            bot.position.set(this.botPos.x, this.botPos.y, this.botPos.z);
            this.botGroup = bot;
            this.scene.add(bot);

            this.linkBeamMesh = new T.Mesh(
                new T.CylinderGeometry(0.06, 0.06, 1.0, 6),
                new T.MeshStandardMaterial({
                    color: 0xFEF08A,
                    emissive: 0xF59E0B,
                    emissiveIntensity: 1.8,
                    transparent: true,
                    opacity: 0.75
                })
            );
            this.linkBeamMesh.visible = false;
            this.scene.add(this.linkBeamMesh);
        }
    }

    /**
     * Trigger the optional "✨ Pause & Center" Peace Lantern boost.
     * Warm, light, non-blocking, and NEVER auto-wins: triggers a 2.5s golden ripple,
     * clarity glow, gentle speed/energy boost, and links Pip's lantern beam.
     */
    prayAtAnchor(prayerIndex = 0) {
        const prompts = Array.isArray(this.dayDef.anchorPrayers) && this.dayDef.anchorPrayers.length > 0
            ? this.dayDef.anchorPrayers
            : DEFAULT_PEACE_PROMPTS;
        const idx = Math.max(0, Math.min(prompts.length - 1, Math.floor(Number(prayerIndex) || 0)));
        this.anchorPrayerUsed = true;
        this.prayerRippleTimer = 2.5;
        this.resolveLevel = 100;
        this.selectedPrayerText = prompts[idx];

        if (this.rippleMesh) {
            this.rippleMesh.visible = true;
            this.rippleMesh.scale.set(1, 1, 1);
            if (this.rippleMesh.material) this.rippleMesh.material.opacity = 0.92;
        }
        for (let i = 0; i < this.stoneMeshes.length; i += 1) {
            const m = this.stoneMeshes[i];
            if (m && m.material) {
                m.material.opacity = 0.98;
                m.material.emissiveIntensity = 1.15;
            }
        }
        if (this.linkBeamMesh) {
            this.linkBeamMesh.visible = true;
        }
        if (this.scene && this.scene.fog) {
            this.scene.fog.density = Math.max(0.0035, this.palette.fogDensity * 0.55);
        }
        this._refreshHudDom();
        return {
            ok: true,
            prayerText: this.selectedPrayerText,
            resolveLevel: this.resolveLevel,
            rippleSeconds: this.prayerRippleTimer
        };
    }

    switchRole(roleKey) {
        if (!this.unlockedRoles.includes(roleKey)) return false;
        this.activeRole = roleKey;
        this._refreshHudDom();
        return true;
    }

    isNearAnchor() {
        const dx = this.playerPos.x - this.layout.anchorPos.x;
        const dz = this.playerPos.z - this.layout.anchorPos.z;
        return (dx * dx + dz * dz) <= 20.0;
    }

    /**
     * Unconditionally zero joystick input & snap knob dead-center (0, 0).
     */
    resetJoystick() {
        this.joyActivePointerId = null;
        this.input.moveX = 0;
        this.input.moveZ = 0;
        if (this._joyEl && this._joyKnobEl && typeof updateJoystickVisuals === 'function') {
            updateJoystickVisuals(this._joyEl, this._joyKnobEl, 0, 0, false, { maxTravel: 36 });
        } else if (this._joyKnobEl && this._joyKnobEl.style) {
            this._joyKnobEl.style.transform = 'translate3d(0.0px, 0.0px, 0)';
        }
    }

    _stepWeek1DynamicObstacles(dt) {
        if (this.disposed || this.pausedByPrompt || this.completed) return;
        const t = this.elapsedSec;
        // 1. Dynamic Platforms: Moving Barges (Day 2), Rising Crane Lift (Day 3), Tidal Stones (Day 5), Crumbling Ledges (Day 6)
        for (let i = 0; i < this.dynamicPlatforms.length; i += 1) {
            const p = this.dynamicPlatforms[i];
            if (!p) continue;
            p.prevX = p.x;
            p.prevY = p.y;
            p.prevZ = p.z;
            if (p.type === 'moving_barge') {
                const spd = this.sluiceActivated ? p.speed * 0.65 : p.speed;
                p.x = p.baseX + Math.sin(t * spd + p.phase) * p.ampX;
                p.z = p.baseZ + Math.cos(t * spd * 0.75 + p.phase) * p.ampZ;
                p.y = p.baseY + Math.sin(t * 2.4 + p.phase) * 0.07;
                p.active = true;
                if (p.mesh) {
                    p.mesh.position.set(p.x, p.y - 0.18, p.z);
                    p.mesh.rotation.z = Math.sin(t * 2.1 + p.phase) * 0.04;
                }
            } else if (p.type === 'crane_lift' || p.type === 'quarry_lift' || p.type === 'stone_lift') {
                p.y = p.baseY + Math.sin(t * p.speed + p.phase) * p.ampY;
                p.active = true;
                if (p.mesh) p.mesh.position.set(p.x, p.y - 0.17, p.z);
            } else if (p.type === 'sliding_gate') {
                const gateSpd = this.sluiceActivated ? p.speed * 0.45 : p.speed;
                const gateAmpX = this.sluiceActivated ? p.ampX * 0.35 : p.ampX;
                p.x = p.baseX + Math.sin(t * gateSpd + p.phase) * gateAmpX;
                p.z = p.baseZ + Math.cos(t * gateSpd + p.phase) * (p.ampZ || 0);
                p.active = true;
                if (p.mesh) p.mesh.position.set(p.x, p.y - 0.2, p.z);
            } else if (p.type === 'drifting_timber') {
                p.x = p.baseX + Math.sin(t * p.speed + p.phase) * p.ampX;
                p.z = p.baseZ + Math.cos(t * p.speed * 0.65 + p.phase) * p.ampZ;
                p.y = p.baseY + Math.sin(t * 2.2 + p.phase) * 0.09;
                if (p.mesh) {
                    p.mesh.position.set(p.x, p.y, p.z);
                    p.mesh.rotation.y = Math.sin(t * 0.8 + p.phase) * 0.18;
                    p.mesh.rotation.z = Math.cos(t * 2.1 + p.phase) * 0.06;
                }
            } else if (p.type === 'tidal_stone') {
                const wave = Math.sin(t * p.speed + p.phase);
                // Rises cleanly above tide (y=0.65) and dips below water (y=-0.55)
                const submerge = wave < -0.35;
                p.active = !submerge;
                p.y = submerge ? -0.55 : (0.65 + Math.max(0, wave) * 0.12);
                if (p.mesh) {
                    p.mesh.position.set(p.x, p.y - 0.27, p.z);
                    if (p.mesh.material) {
                        p.mesh.material.emissiveIntensity = submerge ? 0.05 : (0.35 + Math.max(0, wave) * 0.65);
                    }
                }
            } else if (p.type === 'crumbling_ledge') {
                if (p.state === 'shaking') {
                    p.timer += dt;
                    if (p.mesh) {
                        p.mesh.position.set(p.baseX + Math.sin(t * 38.0) * 0.11, p.baseY - 0.18, p.baseZ);
                        if (p.mesh.material) p.mesh.material.emissiveIntensity = 1.25;
                    }
                    if (p.timer >= 1.4) {
                        p.state = 'fallen';
                        p.timer = 0;
                        p.active = false;
                        if (p.mesh) {
                            p.mesh.visible = false;
                            p.mesh.position.set(p.baseX, p.baseY - 2.4, p.baseZ);
                        }
                    }
                } else if (p.state === 'fallen') {
                    p.timer += dt;
                    if (p.timer >= 2.2) {
                        p.state = 'solid';
                        p.timer = 0;
                        p.active = true;
                        if (p.mesh) {
                            p.mesh.visible = true;
                            p.mesh.position.set(p.baseX, p.baseY - 0.18, p.baseZ);
                            if (p.mesh.material) p.mesh.material.emissiveIntensity = 0.12;
                        }
                    }
                }
            }
        }

        // 2. Sluice-Gate Switch (Day 2)
        if (this.sluiceGateSwitch && !this.sluiceGateSwitch.triggered) {
            const sw = this.sluiceGateSwitch;
            const dSw = Math.hypot(this.playerPos.x - sw.x, this.playerPos.z - sw.z);
            if (dSw <= sw.radius) {
                sw.triggered = true;
                this.sluiceActivated = true;
                if (sw.mesh && sw.mesh.material) {
                    sw.mesh.material.color.setHex(0x22C55E);
                    sw.mesh.material.emissive.setHex(0x16A34A);
                }
                this.showToast('⚙️ Sluice gate shifted! Mill barges steadied!', 2.4);
            }
        }

        // 3. Timed Crosswind Gust Corridors (Day 4)
        for (let i = 0; i < this.windGustZones.length; i += 1) {
            const gz = this.windGustZones[i];
            const cyc = (t + gz.phase) % gz.cycleSec;
            const isWarning = cyc >= (gz.activeStart - 1.0) && cyc < gz.activeStart;
            const isBlowing = cyc >= gz.activeStart;
            gz.active = isBlowing;
            gz.intensity = isBlowing ? 1.0 : (isWarning ? 0.35 : 0.0);
            if (gz.mesh && gz.mesh.material) {
                gz.mesh.material.opacity = isBlowing ? 0.56 : (isWarning ? 0.32 : 0.1);
                gz.mesh.material.emissiveIntensity = isBlowing ? 1.85 : (isWarning ? 1.0 : 0.3);
            }
        }

        // 4. Springy Bounce Pads (Day 6)
        for (let i = 0; i < this.bouncePads.length; i += 1) {
            const bp = this.bouncePads[i];
            if (bp.cooldown > 0) bp.cooldown = Math.max(0, bp.cooldown - dt);
            if (bp.mesh) {
                const pulse = 1.0 + Math.sin(t * 4.5 + i) * 0.08;
                bp.mesh.scale.set(pulse, 1.0, pulse);
            }
            if (bp.cooldown <= 0 && !this.isBoatMode) {
                const dPad = Math.hypot(this.playerPos.x - bp.x, this.playerPos.z - bp.z);
                if (dPad <= bp.radius && Math.abs(this.playerPos.y - bp.y) <= 0.85) {
                    this.playerVelY = bp.launchVy;
                    bp.cooldown = 0.65;
                    if (typeof triggerControlFeedback === 'function') triggerControlFeedback('jump');
                    this.showToast('🌀 Spring bounce! Up to the next cliff ledge!', 1.8);
                }
            }
        }

        // 5. Wind-Boost Rings (Day 7 Open Sea Co-Op Finale)
        if (this.windBoostTimer > 0) this.windBoostTimer = Math.max(0, this.windBoostTimer - dt);
        for (let i = 0; i < this.windBoostRings.length; i += 1) {
            const wr = this.windBoostRings[i];
            if (wr.cooldown > 0) wr.cooldown = Math.max(0, wr.cooldown - dt);
            if (wr.mesh) wr.mesh.rotation.z = t * 1.4 + i;
            if (wr.cooldown <= 0 && this.isBoatMode) {
                const dRing = Math.hypot(this.playerPos.x - wr.x, this.playerPos.z - wr.z);
                if (dRing <= wr.radius) {
                    this.windBoostTimer = 2.5;
                    wr.cooldown = 3.2;
                    if (typeof triggerControlFeedback === 'function') triggerControlFeedback('dash');
                    this.showToast('💨 Tailwind boost! Full sails ahead!', 1.8);
                }
            }
        }
    }

    step(dtSec = 0.016) {
        if (this.disposed || this.pausedByPrompt || this.pausedByLobby) return;
        const dt = Math.min(0.05, Math.max(0.001, Number(dtSec) || 0.016));
        if (this.buildShowcase && this.buildShowcase.active) {
            this._stepBuildShowcase(dt);
            return;
        }
        if (this.completed && !(this.buildShowcase && this.buildShowcase.keepExploring)) return;
        this.elapsedSec += dt;

        // 0. Animate Week 1 dynamic obstacles (barges, crane lift, wind gusts, tidal stones, bounce/crumbling ledges)
        this._stepWeek1DynamicObstacles(dt);

        // 1. Timers: toast, dash cooldown, role ability duration
        if (this.splashToastTimer > 0) {
            this.splashToastTimer = Math.max(0, this.splashToastTimer - dt);
            if (this.splashToastTimer <= 0 && this.overlayEl) {
                const toastEl = this.overlayEl.querySelector('[data-kdb-toast="1"]');
                if (toastEl) toastEl.hidden = true;
            }
        }
        if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
        if (this.roleAbilityCooldown > 0) this.roleAbilityCooldown = Math.max(0, this.roleAbilityCooldown - dt);
        if (this.roleAbilityTimer > 0) {
            this.roleAbilityTimer = Math.max(0, this.roleAbilityTimer - dt);
            if (this.roleAbilityTimer <= 0) {
                const prevRole = this.roleAbilityActive;
                this.roleAbilityActive = null;
                if (this.roleAuraMesh) this.roleAuraMesh.visible = false;
                if (prevRole === 'navigator') this._updateWayfinderTrail();
                if (prevRole === 'light_bearer' && this.scene && this.scene.fog) {
                    this.scene.fog.density = this.anchorPrayerUsed
                        ? Math.max(0.0035, this.palette.fogDensity * 0.55)
                        : this.palette.fogDensity;
                }
                this._refreshHudDom();
            }
        }

        // Handle active water splash respawn countdown
        if (this.splashTimer > 0) {
            this.splashTimer = Math.max(0, this.splashTimer - dt);
            if (this.splashRingMesh) {
                const p = 1 - (this.splashTimer / 0.55);
                const s = 1 + p * 3.4;
                this.splashRingMesh.scale.set(s, s, 1);
                if (this.splashRingMesh.material) this.splashRingMesh.material.opacity = Math.max(0, 0.92 * (1 - p));
            }
            if (this.splashTimer <= 0) {
                const sp = this.respawnPos || this.layout.spawn;
                this.lastSafePos.x = sp.x;
                this.lastSafePos.y = sp.y;
                this.lastSafePos.z = sp.z;
                this.playerPos.x = sp.x;
                this.playerPos.y = sp.y;
                this.playerPos.z = sp.z;
                this.playerVelX = 0;
                this.playerVelY = 0;
                this.playerVelZ = 0;
                this.playerHeading = Math.PI;
                if (this.splashRingMesh) this.splashRingMesh.visible = false;
                if (this.playerGroup) {
                    this.playerGroup.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
                    this.playerGroup.rotation.y = this.playerHeading;
                }
            }
            if (this.cameraRig && this.camera) this.cameraRig.update(this.camera, dt, this.playerPos);
            if (this.renderer && this.scene && this.camera && typeof this.renderer.render === 'function') {
                this.renderer.render(this.scene, this.camera);
            }
            return;
        }

        // 2. Zero-drift camera-relative movement + Directional Jump & Directional Dash
        const peaceSpeedBoost = this.anchorPrayerUsed ? 1.12 : 1.0;
        const builderCarryBoost = (this.roleAbilityActive === 'builder' && this.carryingSupply) ? 1.25 : 1.0;
        const peacemakerSprint = this.roleAbilityActive === 'peacemaker' ? 1.18 : 1.0;
        const sailWindBoost = (this.isBoatMode && this.windBoostTimer > 0) ? 1.45 : 1.0;
        const tetherCarrySlow = (this.coopState && this.coopState.active && this.coopState.tetherCarrying && this.coopState.tetherStretched) ? 0.42 : 1.0;
        const baseSpeed = (this.isBoatMode ? 9.4 : (this.activeRole === 'builder' && this.carryingSupply ? 8.2 : 7.6)) * peaceSpeedBoost * builderCarryBoost * peacemakerSprint * sailWindBoost * tetherCarrySlow;
        const relMove = this.cameraRig
            ? this.cameraRig.getCameraRelativeMove(this.input.moveX, this.input.moveZ, this._moveScratch)
            : { x: this.input.moveX, z: this.input.moveZ };
        const moveMag = Math.hypot(relMove.x, relMove.z);
        const normDiv = moveMag > 1 ? moveMag : 1;

        const preSurf = this._sampleWalkableGround(this.playerPos.x, this.playerPos.z, this.playerPos.y);
        let vx = 0;
        let vz = 0;
        if (this.dashTimer > 0) {
            this.hasMovedSinceStart = true;
            this.dashTimer = Math.max(0, this.dashTimer - dt);
            const dashSpd = this.isBoatMode ? 18.0 : 15.8;
            vx = this.dashDirX * dashSpd;
            vz = this.dashDirZ * dashSpd;
            this.playerVelX = vx;
            this.playerVelZ = vz;
        } else if (moveMag > 0.01) {
            if (moveMag > 0.05) this.hasMovedSinceStart = true;
            vx = (relMove.x / normDiv) * baseSpeed;
            vz = (relMove.z / normDiv) * baseSpeed;
            this.playerVelX = vx;
            this.playerVelZ = vz;
        } else {
            // Preserve momentum briefly in mid-air if jumping, crisp stop on ground
            const onGroundNow = this.isBoatMode || (preSurf.onGround && this.playerPos.y <= preSurf.groundY + 0.14);
            const drag = onGroundNow ? 1.0 : Math.min(1, dt * 2.2);
            this.playerVelX *= (1 - drag);
            this.playerVelZ *= (1 - drag);
            vx = this.playerVelX;
            vz = this.playerVelZ;
        }

        // Apply active crosswind gust push on Citadel Battlements (Day 4)
        let windPushX = 0;
        let windPushZ = 0;
        if (!this.isBoatMode && this.windGustZones.length > 0) {
            for (let i = 0; i < this.windGustZones.length; i += 1) {
                const gz = this.windGustZones[i];
                if (gz.active && this.playerPos.y >= gz.minY
                    && this.playerPos.x >= gz.minX && this.playerPos.x <= gz.maxX
                    && this.playerPos.z >= gz.minZ && this.playerPos.z <= gz.maxZ) {
                    windPushX += gz.dirX * gz.force;
                    windPushZ += gz.dirZ * gz.force;
                }
            }
        }

        // Carry player smoothly with moving timber barges (Day 2)
        let carryDx = 0;
        let carryDz = 0;
        if (!this.isBoatMode && preSurf.onGround && preSurf.platform && this.playerPos.y <= preSurf.groundY + 0.25) {
            carryDx = preSurf.platform.x - preSurf.platform.prevX;
            carryDz = preSurf.platform.z - preSurf.platform.prevZ;
        }

        if (this.anchorPrayerUsed) {
            this.resolveLevel = Math.min(100, this.resolveLevel + dt * 6.0);
        }

        const b = this.layout.bounds;
        const rawNextX = Math.max(b.minX, Math.min(b.maxX, this.playerPos.x + (vx + windPushX) * dt + carryDx));
        const rawNextZ = Math.max(b.minZ, Math.min(b.maxZ, this.playerPos.z + (vz + windPushZ) * dt + carryDz));
        const resolved = this._resolveSolidCollision(this.playerPos.x, this.playerPos.z, rawNextX, rawNextZ, this.playerPos.y);
        this.playerPos.x = resolved.x;
        this.playerPos.z = resolved.z;

        if (moveMag > 0.08 && this.dashTimer <= 0) {
            this.playerHeading = typeof stepAvatarHeading === 'function'
                ? stepAvatarHeading(this.playerHeading, relMove.x, relMove.z, dt, this.isBoatMode ? 7.5 : 14)
                : Math.atan2(relMove.x, relMove.z);
        }

        const surf = this._sampleWalkableGround(this.playerPos.x, this.playerPos.z, this.playerPos.y);
        const groundY = surf.groundY;
        if (this.isBoatMode) {
            const waveY = typeof sampleOceanWaveHeight === 'function'
                ? sampleOceanWaveHeight(this.playerPos.x, this.playerPos.z, this.elapsedSec) * 0.28
                : Math.sin(this.elapsedSec * 2.1 + this.playerPos.x * 0.2) * 0.12;
            this.playerPos.y = groundY + waveY;
            this.playerVelY = 0;
            this.input.jump = false;
            if (this.boatGroup) {
                this.boatGroup.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
                this.boatGroup.rotation.y = this.playerHeading;
                this.boatGroup.rotation.z = Math.sin(this.elapsedSec * 1.9) * 0.045;
                this.boatGroup.rotation.x = Math.cos(this.elapsedSec * 1.5) * 0.035;
            }
            if (this.boatSailMesh) {
                this.boatSailMesh.rotation.y = Math.sin(this.elapsedSec * 2.8) * 0.16;
            }
            if (this.boatWakeMesh && this.boatWakeMesh.material) {
                this.boatWakeMesh.material.opacity = (moveMag > 0.08 || this.dashTimer > 0 || this.windBoostTimer > 0) ? 0.68 : 0.22;
            }
            if (this.playerAvatar && typeof this.playerAvatar.setPose === 'function') {
                this.playerAvatar.setPose('idle', this.elapsedSec);
            }
        } else {
            const onWalkable = surf.onGround;
            if (this.input.jump && onWalkable && this.playerPos.y <= groundY + 0.16) {
                this.playerVelY = 8.8;
                this.input.jump = false;
            } else {
                this.input.jump = false;
            }
            this.playerVelY -= 22.0 * dt;
            this.playerPos.y += this.playerVelY * dt;

            if (onWalkable && this.playerPos.y <= groundY && this.playerVelY <= 0) {
                this.playerPos.y = groundY;
                this.playerVelY = 0;
                // Trigger crumbling ledge countdown if standing on one (Day 6)
                if (surf.platform && surf.platform.type === 'crumbling_ledge' && surf.platform.state === 'solid') {
                    surf.platform.state = 'shaking';
                    surf.platform.timer = 0;
                }
                // v210: Keep respawn anchored at the mission starting spawn point (never where the player fell)
                if (this.respawnPos) {
                    this.lastSafePos.x = this.respawnPos.x;
                    this.lastSafePos.y = this.respawnPos.y;
                    this.lastSafePos.z = this.respawnPos.z;
                }
            } else if (!onWalkable && this.playerPos.y < this.waterLevel) {
                // True water fall & splash respawn back to starting spawn pad!
                this.splashTimer = 0.55;
                this.fallsCount = (Number(this.fallsCount) || 0) + 1;
                this.playerVelY = 0;
                if (this.splashRingMesh) {
                    this.splashRingMesh.position.set(this.playerPos.x, this.waterLevel + 0.18, this.playerPos.z);
                    this.splashRingMesh.scale.set(1, 1, 1);
                    if (this.splashRingMesh.material) this.splashRingMesh.material.opacity = 0.92;
                    this.splashRingMesh.visible = true;
                }
                if (typeof triggerControlFeedback === 'function') triggerControlFeedback('interact');
                this.showToast('💦 Splashed into the harbor! Back at the starting point.', 2.2);
            }

            if (this.playerGroup) {
                this.playerGroup.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
                this.playerGroup.rotation.y = this.playerHeading;
            }
            if (this.playerAvatar && typeof this.playerAvatar.setPose === 'function') {
                const pose = (!onWalkable || this.playerPos.y > groundY + 0.12) ? 'jumping' : (moveMag > 0.08 ? 'walking' : 'idle');
                this.playerAvatar.setPose(pose, this.elapsedSec);
            }
        }

        // Update 3D Golden Wayfinder Arrow & Role Aura & Breadcrumb Trail
        if (this.wayfinderArrowGroup) {
            const goal = this.getNearestObjectivePoint();
            if (goal) {
                this.wayfinderArrowGroup.visible = true;
                const bobY = this.playerPos.y + (this.isBoatMode ? 3.2 : 2.35) + Math.sin(this.elapsedSec * 3.8) * 0.12;
                this.wayfinderArrowGroup.position.set(this.playerPos.x, bobY, this.playerPos.z);
                this.wayfinderArrowGroup.rotation.y = Math.atan2(goal.x - this.playerPos.x, goal.z - this.playerPos.z);
            } else {
                this.wayfinderArrowGroup.visible = false;
            }
        }
        if (this.roleAuraMesh && this.roleAuraMesh.visible) {
            this.roleAuraMesh.position.set(this.playerPos.x, this.playerPos.y + 0.16, this.playerPos.z);
            this.roleAuraMesh.rotation.z = this.elapsedSec * 2.4;
        }
        if (this.roleAbilityActive === 'navigator' && this.roleAbilityTimer > 0) {
            this._updateWayfinderTrail();
        }
        // Pulse target beacons & ground rings
        const ringPulse = 1.0 + Math.sin(this.elapsedSec * 4.2) * 0.14;
        if (this.supplyBeaconMesh) this.supplyBeaconMesh.visible = !this.carryingSupply && !this.completed;
        if (this.supplyRingMesh) {
            this.supplyRingMesh.visible = !this.carryingSupply && !this.completed;
            this.supplyRingMesh.scale.set(ringPulse, ringPulse, 1);
        }
        for (let i = 0; i < this.targetRings.length; i += 1) {
            const done = Boolean(this.layout.targets[i] && this.layout.targets[i].completed);
            if (this.targetBeacons[i]) this.targetBeacons[i].visible = !done;
            if (this.targetRings[i]) {
                this.targetRings[i].visible = !done;
                this.targetRings[i].scale.set(ringPulse, ringPulse, 1);
            }
        }
        if (this.miniMapOpen) this._renderMiniMap();

        // 2. Pip the Bot AI on Co-Op days (v214: never auto-advances or completes while player is idle)
        this._updateBot(dt);

        // 3. Peace Lantern Golden Ripple animation (2.5s)
        if (this.prayerRippleTimer > 0) {
            this.prayerRippleTimer = Math.max(0, this.prayerRippleTimer - dt);
            if (this.rippleMesh) {
                const progress = 1 - (this.prayerRippleTimer / 2.5);
                const s = 1 + progress * 15.0;
                this.rippleMesh.scale.set(s, s, 1);
                if (this.rippleMesh.material) this.rippleMesh.material.opacity = Math.max(0, 0.9 * (1 - progress));
                if (this.prayerRippleTimer <= 0) this.rippleMesh.visible = false;
            }
        }

        // 4. Objective Interactions & Live Peers / Layered Beacons
        if (this.coopState && this.coopState.active) {
            this._stepCoopMechanics(dt);
        }
        this._checkObjectives();
        if (this.liveRoomSync && !(this.coopState && this.coopState.active)) {
            this.liveRoomSync.syncPeerMeshes(dt);
            this.liveRoomSync.updateBeacons(this.elapsedSec);
        }

        // 5. Living World Animations
        if (this.scenicBase && typeof this.scenicBase.update === 'function') {
            this.scenicBase.update(dt, this.elapsedSec);
        } else if (this.horizonHandle && typeof this.horizonHandle.update === 'function') {
            this.horizonHandle.update(dt, this.elapsedSec);
        }
        if (this.anchorRingMesh) this.anchorRingMesh.rotation.z = this.elapsedSec * 0.8;
        if (this.crossBeaconMesh) this.crossBeaconMesh.rotation.y = Math.sin(this.elapsedSec * 0.6) * 0.14;
        if (this.torchClusterHandle && typeof this.torchClusterHandle.update === 'function') {
            this.torchClusterHandle.update(this.elapsedSec);
        }
        if (this.islandDogsHandle && typeof this.islandDogsHandle.update === 'function') {
            this.islandDogsHandle.update(this.elapsedSec);
        }
        if (this.waterfallSetPiece && typeof this.waterfallSetPiece.update === 'function') {
            this.waterfallSetPiece.update(dt, this.elapsedSec);
        } else if (this.waterfallMesh && this.waterfallMesh.material) {
            this.waterfallMesh.material.emissiveIntensity = 0.45 + Math.sin(this.elapsedSec * 5.0) * 0.14;
        }
        if (this.lighthouseHandle && typeof this.lighthouseHandle.update === 'function') {
            this.lighthouseHandle.update(this.elapsedSec);
        }
        if (this.bellSanctuaryHandle && typeof this.bellSanctuaryHandle.update === 'function') {
            this.bellSanctuaryHandle.update(this.elapsedSec);
        }
        if (this.sunspireSanctuaryHandle && typeof this.sunspireSanctuaryHandle.update === 'function') {
            this.sunspireSanctuaryHandle.update(this.elapsedSec);
        }
        if (this.soaringBirdsHandle && typeof this.soaringBirdsHandle.update === 'function') {
            this.soaringBirdsHandle.update(this.elapsedSec);
        }
        if (this.storybookPolishHandle && typeof this.storybookPolishHandle.update === 'function') {
            this.storybookPolishHandle.update(dt, this.elapsedSec);
        }
        if (this.buildProjectHandle && typeof this.buildProjectHandle.update === 'function') {
            this.buildProjectHandle.update(this.elapsedSec, dt);
        }
        for (let i = 0; i < this.materialPickups.length; i += 1) {
            const mp = this.materialPickups[i];
            if (!mp || mp.collected) continue;
            if (mp.gem) {
                mp.gem.rotation.y = this.elapsedSec * 2.2 + i;
                mp.gem.position.y = 0.65 + Math.sin(this.elapsedSec * 3.4 + i) * 0.14;
            }
            if (!this.pausedByPrompt && !this.completed && this.hasMovedSinceStart) {
                const dm = Math.hypot(this.playerPos.x - mp.x, this.playerPos.z - mp.z);
                const dym = Math.abs((this.playerPos.y || 0) - mp.y);
                if (dm <= 1.85 && dym <= 2.0) {
                    mp.collected = true;
                    if (mp.mesh) mp.mesh.visible = false;
                    this.hasCarriedMaterial = true;
                    if (this.carriedMaterialMesh) this.carriedMaterialMesh.visible = true;
                    this.showToast('🪵 Build supplies picked up! Bring them to the next goal!', 2.0);
                }
            }
        }
        for (let i = 0; i < this.capizLanternHandles.length; i += 1) {
            if (this.capizLanternHandles[i] && typeof this.capizLanternHandles[i].update === 'function') {
                this.capizLanternHandles[i].update(this.elapsedSec);
            }
        }
        for (let i = 0; i < this.bannerMeshes.length; i += 1) {
            this.bannerMeshes[i].rotation.y = Math.sin(this.elapsedSec * 2.8 + i) * 0.25;
        }
        for (let i = 0; i < this.fishMeshes.length; i += 1) {
            const angle = this.elapsedSec * 0.55 + i * 0.72;
            const rad = 6.5 + (i % 3) * 2.2;
            const fm = this.fishMeshes[i];
            fm.position.x = Math.cos(angle) * rad;
            fm.position.z = Math.sin(angle) * rad - 2.0;
            fm.rotation.y = -angle;
        }
        if (this.emberPoints && this.emberPoints.geometry && this.emberPoints.geometry.attributes && this.emberPoints.geometry.attributes.position && this.emberBasePos) {
            const arr = this.emberPoints.geometry.attributes.position.array;
            const n = Math.floor(arr.length / 3);
            for (let i = 0; i < n; i += 1) {
                arr[i * 3] = this.emberBasePos[i * 3] + Math.sin(this.elapsedSec * 0.9 + i) * 0.35;
                arr[i * 3 + 1] = 1.0 + ((this.emberBasePos[i * 3 + 1] + this.elapsedSec * 0.55) % 4.6);
            }
            this.emberPoints.geometry.attributes.position.needsUpdate = true;
        }
        if (this.palmCrownsMesh && this._dummy) {
            const coords = this.layout.palmCoords;
            const isKelp = this.region === 'coral_lagoon';
            const isPine = this.region === 'mountain_ridge';
            const swayAmp = isKelp ? 0.14 : 0.06;
            for (let i = 0; i < coords.length; i += 1) {
                const [px, pz, sc] = coords[i];
                const gy = sampleBiomeGroundY(this.region, px, pz);
                if (!isKelp && !isPine) {
                    const leanAng = i * 1.37 + 0.4;
                    this._dummy.position.set(px + Math.cos(leanAng) * 0.68 * sc, gy + 3.78 * sc, pz + Math.sin(leanAng) * 0.68 * sc);
                    this._dummy.rotation.set(Math.sin(this.elapsedSec * 1.5 + i) * swayAmp, i * 0.7, Math.cos(this.elapsedSec * 1.2 + i) * swayAmp);
                    this._dummy.scale.set(sc, sc * 0.65, sc);
                } else {
                    this._dummy.position.set(px, gy + 3.6 * sc, pz);
                    this._dummy.rotation.set(Math.sin(this.elapsedSec * 1.5 + i) * swayAmp, i * 0.7, Math.cos(this.elapsedSec * 1.2 + i) * swayAmp);
                    this._dummy.scale.set(sc, sc, sc);
                }
                this._dummy.updateMatrix();
                this.palmCrownsMesh.setMatrixAt(i, this._dummy.matrix);
            }
            if (this.palmCrownsMesh.instanceMatrix) this.palmCrownsMesh.instanceMatrix.needsUpdate = true;
        }

        // Camera follow via Main-Map Camera Rig
        if (this.cameraRig && this.camera) {
            this.cameraRig.update(this.camera, dt, this.playerPos);
        } else if (this.camera && this.canvasWrapEl) {
            this._updateCamera(this.canvasWrapEl.clientWidth || 960, this.canvasWrapEl.clientHeight || 540);
        } else if (this.camera) {
            this._updateCamera(960, 540);
        }

        if (this.renderer && this.scene && this.camera && typeof this.renderer.render === 'function') {
            this.renderer.render(this.scene, this.camera);
        }
    }

    _updateBot(dt) {
        if (!this.layout.isCoop || !this.botGroup || this.disposed || this.pausedByPrompt || this.completed) return;
        const playerMovedDist = Math.hypot(
            this.playerPos.x - this.layout.spawn.x,
            this.playerPos.z - this.layout.spawn.z
        );
        const playerActive = Boolean(this.hasMovedSinceStart || playerMovedDist >= 1.25);
        if (playerActive) {
            const uncompleted = this.layout.targets.find((t) => !t.completed && t.coopPlate)
                || this.layout.targets.find((t) => !t.completed);
            const destX = uncompleted ? uncompleted.x : this.layout.anchorPos.x;
            const destZ = uncompleted ? uncompleted.z : this.layout.anchorPos.z;
            const bdx = destX - this.botPos.x;
            const bdz = destZ - this.botPos.z;
            const bDist = Math.hypot(bdx, bdz);
            if (bDist > 0.5) {
                const botSpeed = this.roleAbilityActive === 'peacemaker' ? 9.2 : (this.anchorPrayerUsed ? 6.2 : 4.6);
                const stepDist = Math.min(bDist, botSpeed * dt);
                this.botPos.x += (bdx / bDist) * stepDist;
                this.botPos.z += (bdz / bDist) * stepDist;
            }
        }
        const botSurf = this._sampleWalkableGround(this.botPos.x, this.botPos.z, 12, 0.12);
        this.botPos.y = botSurf.onGround ? botSurf.groundY : sampleBiomeGroundY(this.region, this.botPos.x, this.botPos.z);
        this.botGroup.position.set(this.botPos.x, this.botPos.y, this.botPos.z);

        if (this.linkBeamMesh && this.linkBeamMesh.visible) {
            const mx = (this.playerPos.x + this.botPos.x) * 0.5;
            const my = (this.playerPos.y + this.botPos.y) * 0.5 + 1.1;
            const mz = (this.playerPos.z + this.botPos.z) * 0.5;
            const span = Math.max(0.1, Math.hypot(this.playerPos.x - this.botPos.x, this.playerPos.z - this.botPos.z));
            this.linkBeamMesh.position.set(mx, my, mz);
            this.linkBeamMesh.scale.set(1, span, 1);
            this.linkBeamMesh.rotation.set(0, 0, Math.PI / 2);
            this.linkBeamMesh.rotation.y = -Math.atan2(this.botPos.z - this.playerPos.z, this.botPos.x - this.playerPos.x);
        }
    }

    _checkObjectives() {
        if (this.disposed || this.completed || this.pausedByPrompt) return;

        const builderReachBonus = this.roleAbilityActive === 'builder' ? 1.4 : 0;
        const activePeers = (this.liveRoomSync && typeof this.liveRoomSync.getPeers === 'function')
            ? this.liveRoomSync.getPeers()
            : [];
        this.crewTogether = Boolean((Array.isArray(activePeers) && activePeers.length > 0) || this.layout.isCoop);
        const crewReachBonus = this.crewTogether ? 0.55 : 0;
        if (this.layout.objectiveType === 'repair_supplies' && !this.carryingSupply) {
            const dDock = Math.hypot(this.playerPos.x - this.layout.dockSupplyPos.x, this.playerPos.z - this.layout.dockSupplyPos.z);
            const dyDock = Math.abs((this.playerPos.y || 0) - (Number.isFinite(Number(this.layout.dockSupplyPos.y)) ? Number(this.layout.dockSupplyPos.y) : 0));
            if (dDock <= (this.isBoatMode ? 3.8 : 2.8) + builderReachBonus + crewReachBonus && (this.isBoatMode || dyDock <= 2.35)) {
                this.carryingSupply = true;
                if (this.carryCrateMesh) this.carryCrateMesh.visible = true;
                this._refreshHudDom();
            }
        }

        const interactRadius = (this.isBoatMode ? 3.6 : 2.35) + (this.activeRole === 'peacemaker' ? 0.65 : 0) + builderReachBonus + crewReachBonus;
        const playerMovedDist = Math.hypot(
            this.playerPos.x - this.layout.spawn.x,
            this.playerPos.z - this.layout.spawn.z
        );
        const playerParticipated = Boolean(this.hasMovedSinceStart || playerMovedDist >= 1.25);

        let openedPrompt = false;
        let triggeredCountThisStep = 0;
        for (let i = 0; i < this.layout.targets.length; i += 1) {
            const t = this.layout.targets[i];
            if (t.completed) continue;
            if (t.requiresCarry && !this.carryingSupply) continue;
            if (triggeredCountThisStep >= 1) break;

            const ty = Number.isFinite(Number(t.y)) ? Number(t.y) : 0;
            const dPlayer = Math.hypot(this.playerPos.x - t.x, this.playerPos.z - t.z);
            const dyPlayer = Math.abs((this.playerPos.y || 0) - ty);
            let playerInRange = dPlayer <= interactRadius && (this.isBoatMode || dyPlayer <= 2.35);

            // v223 Co-Op "No One Left Behind" gate checks (ONLY active when Co-Op room is running — Solo untouched!)
            if (this.coopState && this.coopState.active) {
                if (i === 0) {
                    playerInRange = Boolean(this.coopState.platesUnlocked && (dPlayer <= Math.max(interactRadius, 3.6)));
                } else if (i === 2) {
                    playerInRange = Boolean(this.coopState.relaysUnlocked && (dPlayer <= Math.max(interactRadius, 4.2)));
                }
            }

            const dBot = this.layout.isCoop ? Math.hypot(this.botPos.x - t.x, this.botPos.z - t.z) : 999;
            const dyBot = this.layout.isCoop ? Math.abs((this.botPos.y || 0) - ty) : 999;
            const botInRange = Boolean(
                this.layout.isCoop
                && !(this.coopState && this.coopState.active)
                && t.coopPlate
                && playerParticipated
                && dBot <= 2.4
                && (this.isBoatMode || dyBot <= 2.35)
            );

            if (playerInRange || botInRange) {
                t.completed = true;
                triggeredCountThisStep += 1;
                if (this.coopState && this.coopState.active) {
                    if (i === 1 && this.coopState.tetherCarrying) {
                        this.coopState.tetherCarrying = false;
                        this.coopState.tetherStretched = false;
                        this._sendCoopWs({ type: 'tether_update', x: t.x, y: ty, z: t.z, carrying: false, maxSpread: 0, stretched: false });
                    }
                    const tk = this.coopState.selfTeam || 'squad';
                    if (this.coopState.scores && this.coopState.scores[tk]) {
                        this.coopState.scores[tk].goalsCompleted = Math.max(this.coopState.scores[tk].goalsCompleted || 0, this.layout.targets.filter((x) => x.completed).length);
                    }
                    this._sendCoopWs({ type: 'goal_sync', goalIndex: i, completed: true, buildStage: Math.min(3, this.layout.targets.filter((x) => x.completed).length) });
                }
                const doneNow = this.layout.targets.filter((x) => x.completed).length;
                if (this.buildProjectHandle && typeof this.buildProjectHandle.setStage === 'function') {
                    this.buildProjectHandle.setStage(Math.min(3, doneNow));
                }
                if (this.hasCarriedMaterial) {
                    this.hasCarriedMaterial = false;
                    if (this.carriedMaterialMesh) this.carriedMaterialMesh.visible = false;
                }
                if (this.liveRoomSync && typeof this.liveRoomSync.reportGoalCompleted === 'function') {
                    this.liveRoomSync.reportGoalCompleted('target-' + i, t.x, t.y, t.z);
                }
                if (t.requiresCarry) {
                    this.carryingSupply = false;
                    if (this.carryCrateMesh) this.carryCrateMesh.visible = false;
                }
                const mesh = this.targetMeshes[i];
                if (mesh && mesh.material) {
                    mesh.material.color.setHex(0xFDE047);
                    mesh.material.emissive.setHex(0xF59E0B);
                    mesh.material.emissiveIntensity = 1.65;
                    mesh.material.opacity = 1.0;
                }
                this._refreshHudDom();
                const targetKey = (t && t.id) ? String(t.id) : ('idx-' + i);
                if (this.overlayEl && !this.disposed && !this.pausedByPrompt && !t.promptShown && !this._promptedTargetIds.has(targetKey)) {
                    openedPrompt = this._openStepPrompt(i, t, doneNow, this.layout.targets.length);
                }
                // v214: At most 1 target can trigger per step() call before opening its prompt & pausing
                break;
            }
        }

        const doneCount = this.layout.targets.filter((x) => x.completed).length;
        if (doneCount >= this.layout.targets.length) {
            this.completed = true;
            if (openedPrompt || this.pausedByPrompt) {
                this.pendingCompleteAfterPrompt = true;
            } else {
                this._handleMissionComplete();
            }
        }
    }

    _buildRespawnPad() {
        const T = this.THREE;
        if (!this.scene || !T || typeof T.Mesh !== 'function' || typeof T.TorusGeometry !== 'function') return;
        const sp = this.respawnPos || this.layout.spawn;
        try {
            const padGeo = new T.TorusGeometry(0.95, 0.08, 8, 24);
            const padMat = new T.MeshStandardMaterial({
                color: 0x38BDF8,
                emissive: 0x0284C7,
                emissiveIntensity: 0.9,
                roughness: 0.35,
                transparent: true,
                opacity: 0.85,
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -1
            });
            const pad = new T.Mesh(padGeo, padMat);
            pad.rotation.x = Math.PI * 0.5;
            pad.position.set(sp.x, sp.y + 0.08, sp.z);
            pad.receiveShadow = false;
            this.scene.add(pad);
            this._respawnPadMesh = pad;
        } catch (_e) {}
    }

    _stepBuildShowcase(dt) {
        if (!this.buildShowcase || !this.buildShowcase.active) return;
        this.elapsedSec += dt;
        this.buildShowcase.elapsed += dt;

        // Animate build project stage rise, sparks & ambient island life (zero per-frame allocations)
        if (this.buildProjectHandle && typeof this.buildProjectHandle.update === 'function') {
            this.buildProjectHandle.update(this.elapsedSec, dt);
        }
        if (this.scenicBase && typeof this.scenicBase.update === 'function') {
            this.scenicBase.update(dt, this.elapsedSec);
        } else if (this.horizonHandle && typeof this.horizonHandle.update === 'function') {
            this.horizonHandle.update(dt, this.elapsedSec);
        }
        if (this.sunspireSanctuaryHandle && typeof this.sunspireSanctuaryHandle.update === 'function') {
            this.sunspireSanctuaryHandle.update(this.elapsedSec);
        }
        if (this.bellSanctuaryHandle && typeof this.bellSanctuaryHandle.update === 'function') {
            this.bellSanctuaryHandle.update(this.elapsedSec);
        }
        if (this.soaringBirdsHandle && typeof this.soaringBirdsHandle.update === 'function') {
            this.soaringBirdsHandle.update(this.elapsedSec);
        }
        if (this.storybookPolishHandle && typeof this.storybookPolishHandle.update === 'function') {
            this.storybookPolishHandle.update(dt, this.elapsedSec);
        }
        for (let i = 0; i < this.capizLanternHandles.length; i += 1) {
            if (this.capizLanternHandles[i] && typeof this.capizLanternHandles[i].update === 'function') {
                this.capizLanternHandles[i].update(this.elapsedSec);
            }
        }

        // Smoothly pan & orbit camera to frame the build monument cleanly (radius ~12.2m, elevated 3/4 view)
        const dur = Math.max(0.5, Number(this.buildShowcase.duration) || 2.4);
        const prog = Math.min(1, this.buildShowcase.elapsed / dur);
        const tp = this.buildShowcase.targetPos;
        const radius = this.buildShowcase.isFinalStage ? 13.4 : 12.2;
        const elevation = 0.42;
        const az = this.buildShowcase.startAzimuth + prog * (this.buildShowcase.isFinalStage ? 0.72 : 0.52);
        const desiredCamX = tp.x + Math.sin(az) * Math.cos(elevation) * radius;
        const desiredCamY = tp.y + Math.sin(elevation) * radius + 1.1;
        const desiredCamZ = tp.z + Math.cos(az) * Math.cos(elevation) * radius;
        const lerpAlpha = 1 - Math.exp(-dt * 5.2);

        if (this.camera && this.camera.position) {
            const curX = Number(this.camera.position.x) || 0;
            const curY = Number(this.camera.position.y) || 0;
            const curZ = Number(this.camera.position.z) || 0;
            const nx = curX + (desiredCamX - curX) * lerpAlpha;
            const ny = curY + (desiredCamY - curY) * lerpAlpha;
            const nz = curZ + (desiredCamZ - curZ) * lerpAlpha;
            if (typeof this.camera.position.set === 'function') {
                this.camera.position.set(nx, ny, nz);
            } else {
                this.camera.position.x = nx;
                this.camera.position.y = ny;
                this.camera.position.z = nz;
            }
            this._showcaseLookScratch.x = tp.x;
            this._showcaseLookScratch.y = tp.y;
            this._showcaseLookScratch.z = tp.z;
            if (typeof this.camera.lookAt === 'function') {
                this.camera.lookAt(tp.x, tp.y, tp.z);
            }
            if (this.cameraRig && this.cameraRig.state) {
                this.cameraRig.state.lookX = tp.x;
                this.cameraRig.state.lookY = tp.y;
                this.cameraRig.state.lookZ = tp.z;
            }
        }

        if (this.renderer && this.scene && this.camera && typeof this.renderer.render === 'function') {
            this.renderer.render(this.scene, this.camera);
        }

        if (this.buildShowcase.elapsed >= dur) {
            this.buildShowcase.active = false;
            this._updateShowcaseBannerDom(false);
            if (this.buildShowcase.isFinalStage) {
                this._showFinaleDock();
            }
        }
    }

    startBuildShowcase(stageNum, isFinal = false) {
        if (this.disposed) return false;
        const stage = Math.max(1, Math.min(3, Math.floor(Number(stageNum) || 1)));
        const focus = (this.buildProjectHandle && typeof this.buildProjectHandle.getFocusPosition === 'function')
            ? this.buildProjectHandle.getFocusPosition()
            : (this.buildProjectPos || { x: this.playerPos.x, y: this.playerPos.y + 1.5, z: this.playerPos.z - 6 });

        this.buildShowcase.active = true;
        this.buildShowcase.stage = stage;
        this.buildShowcase.elapsed = 0;
        this.buildShowcase.duration = isFinal ? 3.2 : 2.4;
        this.buildShowcase.isFinalStage = Boolean(isFinal);
        this.buildShowcase.awaitingFinish = false;
        this.buildShowcase.keepExploring = false;
        this.buildShowcase.targetPos.x = Number(focus.x) || 0;
        this.buildShowcase.targetPos.y = Number(focus.y) || 1.6;
        this.buildShowcase.targetPos.z = Number(focus.z) || 0;
        if (this.camera && this.camera.position) {
            this.buildShowcase.startCamPos.x = Number(this.camera.position.x) || 0;
            this.buildShowcase.startCamPos.y = Number(this.camera.position.y) || 10;
            this.buildShowcase.startCamPos.z = Number(this.camera.position.z) || 14;
        }
        this.buildShowcase.startAzimuth = (this.cameraRig && this.cameraRig.state && Number.isFinite(Number(this.cameraRig.state.azimuth)))
            ? Number(this.cameraRig.state.azimuth)
            : 0.45;

        if (this.buildProjectHandle && typeof this.buildProjectHandle.replayStageRise === 'function') {
            this.buildProjectHandle.replayStageRise(stage);
        }
        this.input.moveX = 0;
        this.input.moveZ = 0;
        this.playerVelX = 0;
        this.playerVelZ = 0;
        this.dashTimer = 0;
        this.resetJoystick();
        this._updateShowcaseBannerDom(true);
        return true;
    }

    skipBuildShowcase() {
        if (!this.buildShowcase || !this.buildShowcase.active) return;
        const wasFinal = Boolean(this.buildShowcase.isFinalStage);
        this.buildShowcase.active = false;
        this.buildShowcase.elapsed = this.buildShowcase.duration;
        this._updateShowcaseBannerDom(false);
        if (wasFinal) {
            this._showFinaleDock();
        }
    }

    _updateShowcaseBannerDom(visible) {
        if (!this.overlayEl) return;
        const banner = this.overlayEl.querySelector('[data-kdb-build-showcase="1"]');
        if (!banner) return;
        if (!visible) {
            banner.hidden = true;
            return;
        }
        const stage = this.buildShowcase.stage || 1;
        const title = (this.buildProjectDef && this.buildProjectDef.projectTitle) || 'Harbor Project';
        const stageLabel = stage === 1
            ? 'Foundation Laid!'
            : (stage === 2 ? 'Frame & Walls Raised!' : 'Roof, Pennants & Star-Lantern Lit!');
        banner.innerHTML = `
            <span class="kdb-showcase-copy">🔨 Stage ${stage}/3 · <strong>${escapeHtml(title)}</strong> — ${escapeHtml(stageLabel)}</span>
            <button type="button" class="kdb-showcase-skip" data-kdb-showcase-skip="1">Skip</button>
        `;
        banner.hidden = false;
    }

    _showFinaleDock() {
        this.buildShowcase.active = false;
        this.buildShowcase.awaitingFinish = true;
        this.buildShowcase.keepExploring = false;
        this._updateShowcaseBannerDom(false);
        if (!this.overlayEl) return;
        const dock = this.overlayEl.querySelector('[data-kdb-finale-dock="1"]');
        if (!dock) return;
        const title = (this.buildProjectDef && this.buildProjectDef.projectTitle) || 'Harbor Project';
        const ptsSuffix = this.dayPulsePoints > 0 ? ` (+${this.dayPulsePoints} Pulse Pts)` : '';
        dock.innerHTML = `
            <div class="kdb-finale-dock__title">✨ ${escapeHtml(title)} Complete!${escapeHtml(ptsSuffix)}</div>
            <div class="kdb-finale-dock__actions">
                <button type="button" class="kdb-finale-btn kdb-finale-btn--primary" data-kdb-finish-day="1">🎉 Finish Day &amp; Save</button>
                <button type="button" class="kdb-finale-btn kdb-finale-btn--secondary" data-kdb-keep-exploring="1">👀 Keep Exploring</button>
            </div>
        `;
        dock.hidden = false;
    }

    keepExploringAfterFinale() {
        this.buildShowcase.active = false;
        this.buildShowcase.awaitingFinish = true;
        this.buildShowcase.keepExploring = true;
        this._updateShowcaseBannerDom(false);
        if (this.overlayEl) {
            const dock = this.overlayEl.querySelector('[data-kdb-finale-dock="1"]');
            if (dock) dock.hidden = true;
            const pill = this.overlayEl.querySelector('[data-kdb-finish-pill="1"]');
            if (pill) pill.hidden = false;
        }
        this.showToast('👀 Walk around and admire your monument! Tap Finish Day whenever ready.', 2.6);
    }

    triggerFinishDay() {
        this.buildShowcase.active = false;
        this.buildShowcase.awaitingFinish = false;
        this.buildShowcase.keepExploring = false;
        this.pendingCompleteAfterPrompt = false;
        this._updateShowcaseBannerDom(false);
        if (this.overlayEl) {
            const dock = this.overlayEl.querySelector('[data-kdb-finale-dock="1"]');
            if (dock) dock.hidden = true;
            const pill = this.overlayEl.querySelector('[data-kdb-finish-pill="1"]');
            if (pill) pill.hidden = true;
        }
        return this._handleMissionComplete();
    }

    _buildThemedStepPrompt(idx, target, stepNum, totalSteps) {
        const dayDef = this.dayDef || {};
        const dayNum = Number(dayDef.day) || (this.layout && this.layout.day) || 1;
        const trait = String(dayDef.characterTrait || 'Friendship');
        const dayTitle = String(dayDef.title || 'Dawnbreak Step');
        const regionLabel = String(this.region || 'harbor_port').replace(/_/g, ' ');
        const objLabel = (target && target.label) ? String(target.label) : `Step ${stepNum}`;
        const week1Bank = WEEK1_STEP_PROMPT_BANKS[dayNum];
        const week2Bank = WEEK2_STEP_PROMPT_BANKS[dayNum];
        const week3Bank = WEEK3_STEP_PROMPT_BANKS[dayNum];
        const week4Bank = WEEK4_STEP_PROMPT_BANKS[dayNum];
        const activeDayBank = week1Bank || week2Bank || week3Bank || week4Bank;
        let pick;
        if (Array.isArray(activeDayBank) && activeDayBank.length > 0) {
            const entry = activeDayBank[idx % activeDayBank.length];
            pick = { q: entry.q, c: Array.from(entry.c) };
        } else {
            const bank = [
                { q: `You reached ${objLabel}! How can you live out ${trait.toLowerCase()} with your crew today?`, c: ['Encourage someone first', 'Listen before speaking', 'Offer practical help', 'Celebrate small wins together'] },
                { q: `Checkpoint lit across the ${regionLabel}. What gives you steady courage for the next step?`, c: ['Taking one calm step', 'Trusting my teammates', 'Staying grateful today', 'Keeping my word faithfully'] },
                { q: `Quick pause for "${dayTitle}": which attitude helps your team finish strong together?`, c: ['Patience under pressure', 'Joy even when it is tough', 'Putting others ahead', 'Listening kindly to everyone'] }
            ];
            pick = bank[idx % bank.length];
        }
        return {
            id: `db-day${dayNum}-step${stepNum}`,
            day: dayNum,
            stepIndex: Math.max(0, Math.min(2, Number(idx) || 0)),
            stepNum,
            totalSteps,
            themeTag: `Day ${dayNum} · ${trait}`,
            title: objLabel,
            question: pick.q,
            choices: pick.c
        };
    }

    _openStepPrompt(idx, target, stepNum, totalSteps) {
        if (!this.overlayEl || this.disposed || this.pausedByPrompt) return false;
        const targetKey = (target && target.id) ? String(target.id) : ('idx-' + idx);
        if (!this._promptedTargetIds) this._promptedTargetIds = new Set();
        if (this._promptedTargetIds.has(targetKey) || (target && target.promptShown)) return false;
        const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
        if (!slot) return false;
        const prompt = this._buildThemedStepPrompt(idx, target, stepNum, totalSteps);
        this._promptedTargetIds.add(targetKey);
        if (target) {
            target.promptShown = true;
            target.promptPending = true;
        }
        this._activeStepPrompt = prompt;
        this._activeStepTarget = target || null;
        this._activePulsePickedLabel = '';
        this.pausedByPrompt = true;
        this.input.moveX = 0;
        this.input.moveZ = 0;
        this.playerVelX = 0;
        this.playerVelZ = 0;
        this.dashTimer = 0;
        this.resetJoystick();
        const choicesHtml = prompt.choices.map((label, ci) =>
            `<button type="button" class="k-step-choice k-pulse-choice" data-kdb-prompt-choice="${ci}"><span class="k-pulse-choice-num">${ci + 1}</span><span>${escapeHtml(label)}</span></button>`
        ).join('');
        const isCoopPulse = Boolean(this.coopState && this.coopState.active);
        let coopHeaderHtml = '';
        if (isCoopPulse) {
            this._startCoopPulseSync(prompt);
            coopHeaderHtml = this._buildCoopPulseStatusHtml();
        }
        slot.innerHTML = `
            <div class="k-step-backdrop" data-kdb-step-modal="1" data-no-orbit="1">
                <div class="k-step-card k-pulse-card" role="dialog" aria-modal="true" aria-label="Community Pulse Survey">
                    <div class="k-step-head k-pulse-head">
                        <span class="k-step-eyebrow k-pulse-eyebrow">${isCoopPulse ? '🤝 CREW CLASH · SURVEY SAYS' : '📊 SURVEY SAYS'} · Step ${prompt.stepNum}/${prompt.totalSteps} · ${isCoopPulse ? '+25 Sync Bonus!' : 'Up to 50 pts!'}</span>
                        <h4 class="k-step-location">${escapeHtml(prompt.title)}</h4>
                    </div>
                    ${coopHeaderHtml ? `<div class="kdb-coop-pulse-bar" data-kdb-coop-pulse-bar="1">${coopHeaderHtml}</div>` : ''}
                    <div class="k-step-question-box" data-kdb-question-box="1">
                        <p class="k-step-question">${escapeHtml(prompt.question)}</p>
                    </div>
                    <div class="k-step-choices">${choicesHtml}</div>
                    <div class="k-step-custom">
                        <input type="text" class="k-step-note-input" data-kdb-step-note="1" maxlength="140" placeholder="Optional private note (device only)..." aria-label="Private thought" />
                        <button type="button" class="k-step-save-btn" data-kdb-prompt-save="1">Save &amp; Go</button>
                    </div>
                    <div class="k-step-foot">
                        <small>🔒 Private to your device — fun community survey, never a holiness score.</small>
                        <button type="button" class="k-step-skip-btn" data-kdb-prompt-skip="1">Skip →</button>
                    </div>
                </div>
            </div>
        `;
        slot.hidden = false;
        return true;
    }

    async _submitPulseChoice(choiceIdx) {
        const prompt = this._activeStepPrompt;
        if (!prompt || !this.overlayEl || this.disposed) return null;
        const idx = Math.max(0, Math.min(3, Math.floor(Number(choiceIdx) || 0)));
        const chosenLabel = (prompt.choices && prompt.choices[idx]) || '';
        this._activePulsePickedLabel = chosenLabel;

        // v223: Synced Squad Family Feud vote over WS
        if (this.coopState && this.coopState.active) {
            if (this.coopState.pulseSync) {
                this.coopState.pulseSync.lockedKeys.add(this.coopState.selfActorKey);
                this.coopState.pulseSync.selfChoice = idx;
                this._refreshCoopPulseBarDom();
            }
            this._sendCoopWs({ type: 'pulse_vote', stepIndex: prompt.stepIndex, choiceIndex: idx });
        }

        // Instant deterministic fallback board so UI flips with zero wait even offline
        let result = computeClientPulseSurveyBoard(prompt.day, prompt.stepIndex, prompt.choices, idx);
        if (typeof fetch === 'function') {
            try {
                const res = await fetch(`/api/koinonia/public/season/${SEASON_SLUG}/pulse/answer`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    cache: 'no-store',
                    body: JSON.stringify({
                        day: prompt.day,
                        stepIndex: prompt.stepIndex,
                        choiceIndex: idx
                    })
                });
                const data = await res.json().catch(() => null);
                if (res.ok && data && data.ok && Array.isArray(data.board)) {
                    result = data;
                }
            } catch (_err) {}
        }

        // Record day pulse points cleanly (idempotent per stepIndex in current run)
        if (!this.pulseAnswers.some((a) => a.day === prompt.day && a.stepIndex === prompt.stepIndex)) {
            const pts = Number(result.pointsEarned) || 10;
            this.pulseAnswers.push({
                day: prompt.day,
                stepIndex: prompt.stepIndex,
                choiceIndex: idx,
                rankMatched: Number(result.rankMatched) || 1,
                pointsEarned: pts
            });
            this.dayPulsePoints += pts;
            if (this.coopState && this.coopState.active && !this.coopState.connected) {
                const tk = this.coopState.selfTeam || 'squad';
                if (this.coopState.scores && this.coopState.scores[tk]) {
                    this.coopState.scores[tk].pulseScore += pts;
                    if (this.coopState.remotePeers.size >= 1 && Number(result.rankMatched) === 1) {
                        this.coopState.scores[tk].pulseScore += DAWNBREAK_TEAM_SYNC_BONUS_PTS;
                        this.coopState.scores[tk].syncBonuses += 1;
                        if (this.coopState.pulseSync) this.coopState.pulseSync.syncBonus = DAWNBREAK_TEAM_SYNC_BONUS_PTS;
                    }
                }
            }
        }

        if (this._activeStepPrompt === prompt && !this.disposed) {
            this._renderPulseBoardFlip(prompt, result, idx);
        }
        return result;
    }

    _renderPulseBoardFlip(prompt, result, pickedIdx) {
        if (!this.overlayEl || this.disposed) return;
        const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
        if (!slot) return;
        const rank = Number(result && result.rankMatched) || 1;
        const pts = Number(result && result.pointsEarned) || 10;
        const totalVotes = Number(result && result.totalVotes) || 101;
        const syncBonus = (this.coopState && this.coopState.active && this.coopState.pulseSync)
            ? (Number(this.coopState.pulseSync.syncBonus) || 0)
            : 0;
        const bannerText = rank === 1
            ? `🏆 #1 TOP ANSWER! +${pts} Pulse Pts`
            : (rank === 2
                ? `✨ #2 Runner-Up! +${pts} Pulse Pts`
                : (rank === 3
                    ? `👏 #3 Solid Pick! +${pts} Pulse Pts`
                    : `💡 #4 Wildcard Pick! +${pts} Pulse Pts`));
        const syncBonusHtml = syncBonus > 0
            ? `<div class="kdb-sync-bonus-banner" data-kdb-sync-bonus="1">🎉 +${syncBonus} Team Sync Bonus! Great Campfire teamwork!</div>`
            : '';
        const coopScoreHtml = (this.coopState && this.coopState.active)
            ? `<div class="kdb-coop-pulse-bar" data-kdb-coop-pulse-bar="1">${this._buildCoopPulseStatusHtml()}</div>`
            : '';
        const board = Array.isArray(result && result.board) ? result.board : [];
        const rowsHtml = board.map((row) => {
            const label = (prompt.choices && prompt.choices[row.choiceIndex]) || row.label || `Option ${row.choiceIndex + 1}`;
            const pct = Math.max(0, Math.min(100, Number(row.pct) || 0));
            const isMine = Boolean(row.isPlayerPick || row.choiceIndex === pickedIdx);
            return `
                <div class="k-pulse-row${isMine ? ' is-player-pick' : ''}" data-kdb-pulse-rank="${row.rank}">
                    <div class="k-pulse-row__top">
                        <span class="k-pulse-rank-badge">#${row.rank}</span>
                        <span class="k-pulse-row__label">${escapeHtml(label)}${isMine ? ' ★' : ''}</span>
                        <span class="k-pulse-row__pts">${row.points} pts · ${pct}%</span>
                    </div>
                    <div class="k-pulse-bar"><div class="k-pulse-bar__fill" style="width:${pct}%"></div></div>
                </div>
            `;
        }).join('');
        const buildTitle = (this.buildProjectDef && this.buildProjectDef.projectTitle) || 'Harbor Project';
        slot.innerHTML = `
            <div class="k-step-backdrop" data-kdb-step-modal="1" data-no-orbit="1">
                <div class="k-step-card k-pulse-card k-pulse-card--flipped" data-kdb-pulse-board="1" role="dialog" aria-modal="true" aria-label="Survey Says Results">
                    <div class="k-step-head k-pulse-head">
                        <span class="k-step-eyebrow k-pulse-eyebrow">📊 SURVEY SAYS · ${totalVotes} Crew Votes · Stage ${prompt.stepNum}/3</span>
                        <div class="k-pulse-verdict">${escapeHtml(bannerText)}</div>
                    </div>
                    ${syncBonusHtml}
                    ${coopScoreHtml}
                    <div class="k-pulse-board">${rowsHtml}</div>
                    <div class="k-step-custom">
                        <input type="text" class="k-step-note-input" data-kdb-step-note="1" maxlength="140" placeholder="Optional private note (device only)..." aria-label="Private thought" />
                    </div>
                    <button type="button" class="k-pulse-watch-btn" data-kdb-watch-build="1">🔨 Watch ${escapeHtml(buildTitle)} Build! →</button>
                    <div class="k-step-foot">
                        <small>🔒 Private to your device — Community Survey Game, never a holiness score.</small>
                    </div>
                </div>
            </div>
        `;
        slot.hidden = false;
    }

    _closeStepPrompt(noteText = '', choiceLabel = '', opts = null) {
        const prompt = this._activeStepPrompt;
        const resolvedChoice = choiceLabel || this._activePulsePickedLabel || '';
        const stepStage = prompt ? Math.max(1, Math.min(3, Number(prompt.stepNum) || 1)) : Math.min(3, this.layout.targets.filter((x) => x.completed).length || 1);
        if (prompt && (noteText || resolvedChoice)) {
            this.privateStepNotes.push({
                stepId: prompt.id,
                choice: String(resolvedChoice || '').slice(0, 80),
                note: String(noteText || '').slice(0, 140),
                savedAt: Date.now()
            });
        }
        if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function') {
            try { document.activeElement.blur(); } catch (_e) {}
        }
        if (this._activeStepTarget) {
            this._activeStepTarget.promptPending = false;
            this._activeStepTarget = null;
        }
        this._activeStepPrompt = null;
        this._activePulsePickedLabel = '';
        this._stopCoopPulseTimer();
        if (this.coopState) this.coopState.pulseSync = null;
        this.pausedByPrompt = false;
        this.input.moveX = 0;
        this.input.moveZ = 0;
        this.playerVelX = 0;
        this.playerVelZ = 0;
        this.dashTimer = 0;
        if (this.overlayEl) {
            const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
            if (slot) { slot.hidden = true; slot.innerHTML = ''; }
        }
        if (resolvedChoice || noteText) {
            this.showToast('✨ Thought saved privately! Watch your build rise!', 1.8);
        }
        if (typeof triggerControlFeedback === 'function') triggerControlFeedback('interact');

        const wantsShowcase = Boolean(
            (opts && opts.showcase === true)
            || this._liveLoopActive
            || this.rafId != null
            || this.renderer != null
        );
        if (this.pendingCompleteAfterPrompt) {
            this.pendingCompleteAfterPrompt = false;
            if (wantsShowcase && this.buildProjectHandle) {
                this.startBuildShowcase(3, true);
            } else {
                this._handleMissionComplete();
            }
        } else if (wantsShowcase && this.buildProjectHandle && !(opts && opts.skipShowcase)) {
            this.startBuildShowcase(stepStage, false);
        }
    }

    _updateCamera(width, height) {
        if (!this.camera) return;
        if (this.cameraRig) {
            this.cameraRig.applyViewport(this.camera, width, height);
            this.cameraRig.update(this.camera, 0.016, this.playerPos);
            return;
        }
        const isPortrait = height > width;
        const baseDist = (isPortrait ? 18.5 : 14.5) * this.zoomScale;
        const baseHeight = (isPortrait ? 12.8 : 9.4) * this.zoomScale;
        this.camera.aspect = Math.max(0.4, width / Math.max(1, height));
        if (typeof this.camera.updateProjectionMatrix === 'function') this.camera.updateProjectionMatrix();
        this.camera.position.set(
            this.playerPos.x * 0.72,
            this.playerPos.y + baseHeight,
            this.playerPos.z + baseDist
        );
        if (typeof this.camera.lookAt === 'function') {
            this.camera.lookAt(this.playerPos.x, this.playerPos.y + 1.1, this.playerPos.z - 2.2);
        }
    }

    adjustZoom(delta) {
        this.zoomScale = Math.max(0.65, Math.min(1.65, this.zoomScale + delta));
        if (this.cameraRig) {
            this.cameraRig.zoomBy((Number(delta) || 0) * 18);
        }
    }

    resetZoom() {
        this.zoomScale = 1.0;
        if (this.cameraRig) {
            this.cameraRig.recenter(this.playerPos);
        }
    }

    async _handleMissionComplete() {
        if (this.submitting) return;
        this.submitting = true;
        const elapsedMs = Math.max(4500, Date.now() - this.startedAtMs);
        let serverResult = null;
        if (typeof fetch === 'function') {
            try {
                const res = await fetch(`/api/koinonia/public/season/${SEASON_SLUG}/days/${this.layout.day}/complete`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    cache: 'no-store',
                    body: JSON.stringify({
                        anchorPrayerUsed: Boolean(this.anchorPrayerUsed),
                        elapsedMs,
                        roleUsed: this.activeRole
                    })
                });
                const data = await res.json().catch(() => null);
                if (res.ok && data && data.ok) serverResult = data;
            } catch (_err) {}
        }
        if (this.onComplete) {
            try { this.onComplete(serverResult || { ok: true, day: this.layout.day, elapsedMs }); } catch (_err) {}
        }
        this._renderCompletionModal(serverResult);
    }

    mountDom() {
        if (typeof document === 'undefined') return null;
        const existing = document.getElementById(OVERLAY_ID);
        if (existing) existing.remove();

        const overlay = document.createElement('div');
        overlay.id = OVERLAY_ID;
        overlay.className = 'kdb-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', `Dawnbreak Day ${this.layout.day}: ${this.dayDef.title}`);

        const activeRoleMeta = SERVANT_ROLE_META[this.activeRole] || SERVANT_ROLE_META.navigator;
        const roleDrawerItemsHtml = Object.keys(SERVANT_ROLE_META).map((rk) => {
            const rm = SERVANT_ROLE_META[rk];
            const unlocked = this.unlockedRoles.includes(rk);
            const active = this.activeRole === rk;
            return `<button type="button" class="kdb-role-drawer-btn${active ? ' is-active' : ''}${unlocked ? '' : ' is-locked'}" data-kdb-role="${rk}" ${unlocked ? '' : 'disabled'}>
                <span>${rm.icon} <strong>${escapeHtml(rm.label)}</strong></span>
                <small>${unlocked ? escapeHtml(rm.abilityLabel) : `🔒 Unlocks Wk ${rm.unlockWeek}`}</small>
            </button>`;
        }).join('');

        const tacticalButtonsHtml = DAWNBREAK_TACTICAL_CALLOUTS.map((co) =>
            `<button type="button" class="kdb-cheer-chip k-callout-chip" data-kdb-send-callout="${escapeHtml(co)}">${escapeHtml(co)}</button>`
        ).join('');
        const cheerButtonsHtml = DAWNBREAK_COOP_PRESET_CHEERS.map((ch) =>
            `<button type="button" class="kdb-cheer-chip" data-kdb-send-cheer="${escapeHtml(ch)}">${escapeHtml(ch)}</button>`
        ).join('');
        const pingChipHtml = this.showPingBadge
            ? '<span class="kdb-ping-chip" data-kdb-ping-chip="1" hidden>-- ms</span>'
            : '';

        overlay.innerHTML = `
            <div class="kdb-canvas-wrap" data-kdb-canvas-wrap="1">
                <canvas class="kdb-canvas" data-kdb-canvas="1"></canvas>
            </div>
            <div class="kdb-hud-top">
                <div class="kdb-hud-title kdb-hud-title--v240" data-no-orbit="1">
                    <div class="kdb-hud-head-row">
                        <span class="kdb-pill">Day ${this.layout.day} · ${escapeHtml(this.layout.biomeIcon)} <strong data-kdb-progress-val="1">0/${this.layout.targets.length}</strong></span>
                        ${pingChipHtml}
                        <button type="button" class="kdb-hud-more-btn" data-kdb-hud-expand="1" aria-expanded="true" aria-label="Toggle mission details">▴</button>
                    </div>
                    <div class="kdb-hud-extra kdb-hud-dropdown" data-kdb-hud-extra="1">
                        <div class="kdb-step-banner" data-kdb-step-banner="1">${escapeHtml(this.getLiveStepPrompt())}</div>
                        <div class="kdb-hud-project-row">
                            <span class="kdb-stat-chip kdb-stat-chip--build" data-kdb-build-chip="1">🔨 ${escapeHtml((this.buildProjectDef && this.buildProjectDef.projectTitle) || 'Harbor Project')} · 0/3 Built</span>
                            <span class="kdb-hud-day-title">${escapeHtml(this.dayDef.title)}</span>
                        </div>
                        <div class="kdb-hud-status-row kdb-hud-stats kdb-resolve-bar">
                            <span class="kdb-stat-chip kdb-stat-chip--resolve">🏮 <strong data-kdb-resolve-val="1">100%</strong></span>
                            <span class="kdb-stat-chip kdb-stat-chip--peace" data-kdb-anchor-badge="1">✨ Peace Ready</span>
                            <span class="kdb-stat-chip kdb-stat-chip--crew" data-kdb-crew-chip="1"${this.crewTogether ? '' : ' hidden'}>🤝 Building together</span>
                            <span class="kdb-stat-chip kdb-stat-chip--coop" data-kdb-coop-hud="1" hidden></span>
                            <button type="button" class="kdb-finish-pill" data-kdb-finish-pill="1" hidden>🎉 Finish Day</button>
                        </div>
                        <div class="kdb-coop-score-strip" data-kdb-coop-score-strip="1" hidden></div>
                    </div>
                </div>
                <div class="kdb-hud-actions" data-no-orbit="1">
                    <button type="button" class="kdb-icon-btn" data-kdb-cheer-toggle="1" aria-label="Tactical Callouts and Preset Cheers" title="Callouts &amp; Cheers" hidden>📣</button>
                    <button type="button" class="kdb-icon-btn kdb-squad-chat-btn" data-kdb-squad-chat-toggle="1" aria-label="Campfire Chat" title="Campfire Chat" hidden>💬</button>
                    <button type="button" class="kdb-icon-btn" data-kdb-zoom="-0.15" aria-label="Zoom In">＋</button>
                    <button type="button" class="kdb-icon-btn" data-kdb-zoom="0.15" aria-label="Zoom Out">−</button>
                    <button type="button" class="kdb-icon-btn" data-kdb-zoom-reset="1" aria-label="Reset Camera">🔭</button>
                    <button type="button" class="kdb-icon-btn" data-kdb-minimap-toggle="1" aria-label="Toggle Mini-Map Radar">🗺️</button>
                    <button type="button" class="kdb-icon-btn" data-kdb-guide="1" aria-label="How to Play">❓</button>
                    <button type="button" class="kdb-icon-btn kdb-icon-btn--close" data-kdb-exit="1" aria-label="Exit Mission">✕</button>
                </div>
            </div>
            <div class="kdb-reconnect-pill" data-kdb-reconnect-pill="1" role="status" aria-live="polite" hidden>🔄 Reconnecting...</div>
            <div class="kdb-cheer-tray" data-kdb-cheer-tray="1" data-no-orbit="1" hidden>
                <div class="k-callout-section">
                    <div class="k-callout-label">⚡ Tactical Callouts</div>
                    <div class="k-callout-row">${tacticalButtonsHtml}</div>
                </div>
                <div class="k-callout-section">
                    <div class="k-callout-label">📣 Preset Cheers</div>
                    <div class="k-callout-row">${cheerButtonsHtml}</div>
                </div>
            </div>
            <div class="k-squad-chat-drawer" data-kdb-squad-chat-drawer="1" data-no-orbit="1" hidden></div>
            <div class="kdb-minimap-wrap" data-kdb-minimap-wrap="1" data-no-orbit="1" hidden>
                <canvas class="kdb-minimap-canvas" data-kdb-minimap-canvas="1" width="144" height="144" aria-label="Mini-Map Radar"></canvas>
            </div>
            <div class="kdb-toast" data-kdb-toast="1" role="status" aria-live="polite" hidden></div>
            <div class="kdb-role-pill-wrap" data-no-orbit="1" aria-label="Active Crew Role">
                <div class="kdb-role-pill">
                    <button type="button" class="kdb-role-trigger" data-kdb-role-trigger="1" style="touch-action:manipulation;">
                        <span class="kdb-role-trigger__icon" data-kdb-role-icon="1">${activeRoleMeta.icon}</span>
                        <span class="kdb-role-trigger__copy">
                            <strong data-kdb-role-name="1">${escapeHtml(activeRoleMeta.label)}</strong>
                            <small data-kdb-role-ability="1">${escapeHtml(activeRoleMeta.abilityLabel)}</small>
                        </span>
                    </button>
                    <button type="button" class="kdb-role-switch-btn" data-kdb-role-toggle="1" aria-expanded="false" aria-label="Expand Crew Roles" title="Switch Crew Role">▾</button>
                </div>
                <div class="kdb-role-drawer" data-kdb-role-drawer="1" hidden>${roleDrawerItemsHtml}</div>
            </div>
            <div class="kdb-controls-bottom">
                <div class="kdb-joy-pad" data-kdb-joy="1" data-no-orbit="1" style="touch-action:none;" role="application" aria-label="Movement joystick"><div class="kdb-joy-knob" data-kdb-joy-knob="1"></div></div>
                <div class="kdb-action-cluster" data-no-orbit="1" style="touch-action:none;">
                    <button type="button" class="kdb-pray-btn" data-kdb-open-prayer="1" title="Pause & Center (Moment of Peace)"><span>✨</span><small>Peace</small></button>
                    <div class="kdb-action-row">
                        <button type="button" class="kdb-dash-btn" data-kdb-dash="1" style="touch-action:none;"><svg class="k-crest-svg k-crest-svg--dash" viewBox="0 0 36 36" fill="none" aria-hidden="true"><path d="M4 11.5H16.5M2.5 18H20.5M5.5 24.5H15.5" stroke="#FDE68A" stroke-width="2.3" stroke-linecap="round" opacity="0.85"></path><path d="M16.5 6.5L32.5 18L16.5 29.5L21 18L16.5 6.5Z" fill="#FEF08A" stroke="#F59E0B" stroke-width="1.4" stroke-linejoin="round"></path><path d="M19.5 12L28 18L19.5 24L22 18L19.5 12Z" fill="#FFFFFF" opacity="0.72"></path></svg><small>${this.isBoatMode ? 'BOOST' : 'DASH'}</small></button>
                        ${this.isBoatMode ? '' : '<button type="button" class="kdb-jump-btn" data-kdb-jump="1" style="touch-action:none;"><svg class="k-crest-svg k-crest-svg--jump" viewBox="0 0 36 36" fill="none" aria-hidden="true"><path d="M8.5 18.5L18 7.5L27.5 18.5H21.8V26.5H14.2V18.5H8.5Z" fill="#FEF08A" stroke="#F59E0B" stroke-width="1.4" stroke-linejoin="round"></path><path d="M11 29.5H25" stroke="#FDE68A" stroke-width="2.4" stroke-linecap="round"></path></svg><small>JUMP</small></button>'}
                    </div>
                </div>
            </div>
            <div class="kdb-showcase-banner" data-kdb-build-showcase="1" data-no-orbit="1" role="status" aria-live="polite" hidden></div>
            <div class="kdb-finale-dock" data-kdb-finale-dock="1" data-no-orbit="1" role="region" aria-label="Monument Complete" hidden></div>
            <div class="kdb-lobby-panel" data-kdb-lobby-panel="1" data-no-orbit="1"${this.lobbyOpen ? '' : ' hidden'}></div>
            <div class="kdb-modal-slot" data-kdb-modal-slot="1" hidden></div>
        `;

        document.body.appendChild(overlay);
        this.overlayEl = overlay;
        this.canvasWrapEl = overlay.querySelector('[data-kdb-canvas-wrap="1"]');
        this._miniMapCanvas = overlay.querySelector('[data-kdb-minimap-canvas="1"]');
        const canvas = overlay.querySelector('[data-kdb-canvas="1"]');
        this.initScene({
            canvas,
            width: this.canvasWrapEl.clientWidth || window.innerWidth || 960,
            height: this.canvasWrapEl.clientHeight || window.innerHeight || 540
        });

        this._bindEvents();
        if (this.lobbyOpen) {
            this._renderLobbyPanel();
        }
        this._startLoop();
        return overlay;
    }

    _refreshHudDom() {
        if (!this.overlayEl) return;
        const doneCount = this.layout.targets.filter((t) => t.completed).length;
        const stageNum = this.buildProjectHandle && typeof this.buildProjectHandle.getStage === 'function'
            ? this.buildProjectHandle.getStage()
            : Math.min(3, doneCount);
        const stepPrompt = this.getLiveStepPrompt();
        const hudSig = `${Math.round(this.resolveLevel)}|${doneCount}/${this.layout.targets.length}|${Boolean(this.anchorPrayerUsed)}|${stepPrompt}|${stageNum}|${Boolean(this.crewTogether)}|${this.activeRole}|${this.roleAbilityActive}|${Boolean(this.roleDrawerOpen)}`;
        if (hudSig === this._lastHudDomSig) return;
        this._lastHudDomSig = hudSig;
        const resEl = this.overlayEl.querySelector('[data-kdb-resolve-val="1"]');
        if (resEl) resEl.textContent = `${Math.round(this.resolveLevel)}%`;
        const progEl = this.overlayEl.querySelector('[data-kdb-progress-val="1"]');
        if (progEl) progEl.textContent = `${doneCount}/${this.layout.targets.length}`;
        const anchorEl = this.overlayEl.querySelector('[data-kdb-anchor-badge="1"]');
        if (anchorEl) {
            anchorEl.textContent = this.anchorPrayerUsed ? '💛 Peace On' : '✨ Peace Ready';
            if (anchorEl.classList) anchorEl.classList.toggle('is-active', Boolean(this.anchorPrayerUsed));
        }
        const stepEl = this.overlayEl.querySelector('[data-kdb-step-banner="1"]');
        if (stepEl) stepEl.textContent = stepPrompt;
        const buildChipEl = this.overlayEl.querySelector('[data-kdb-build-chip="1"]');
        if (buildChipEl) {
            const pTitle = (this.buildProjectDef && this.buildProjectDef.projectTitle) || 'Harbor Project';
            buildChipEl.textContent = `🔨 ${pTitle} · ${stageNum}/3 Built`;
        }
        const crewChipEl = this.overlayEl.querySelector('[data-kdb-crew-chip="1"]');
        if (crewChipEl) {
            crewChipEl.hidden = !this.crewTogether;
        }
        const activeMeta = SERVANT_ROLE_META[this.activeRole] || SERVANT_ROLE_META.navigator;
        const iconEl = this.overlayEl.querySelector('[data-kdb-role-icon="1"]');
        const nameEl = this.overlayEl.querySelector('[data-kdb-role-name="1"]');
        const abEl = this.overlayEl.querySelector('[data-kdb-role-ability="1"]');
        if (iconEl) iconEl.textContent = activeMeta.icon;
        if (nameEl) nameEl.textContent = activeMeta.label;
        if (abEl) abEl.textContent = this.roleAbilityActive === this.activeRole ? '✨ Active!' : activeMeta.abilityLabel;
        const trigEl = this.overlayEl.querySelector('[data-kdb-role-trigger="1"]');
        if (trigEl && trigEl.classList) trigEl.classList.toggle('is-active', this.roleAbilityActive === this.activeRole);
        const rDraw = this.overlayEl.querySelector('[data-kdb-role-drawer="1"]');
        if (rDraw) rDraw.hidden = !this.roleDrawerOpen;
        const rTog = this.overlayEl.querySelector('[data-kdb-role-toggle="1"]');
        if (rTog) { rTog.textContent = this.roleDrawerOpen ? '▴' : '▾'; rTog.setAttribute('aria-expanded', this.roleDrawerOpen ? 'true' : 'false'); }
        this.overlayEl.querySelectorAll('[data-kdb-role]').forEach((btn) => {
            btn.classList.toggle('is-active', btn.getAttribute('data-kdb-role') === this.activeRole);
        });
    }

    _openPrayerPicker() {
        if (!this.overlayEl) return;
        const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
        if (!slot) return;
        const prompts = Array.isArray(this.dayDef.anchorPrayers) && this.dayDef.anchorPrayers.length > 0
            ? this.dayDef.anchorPrayers
            : DEFAULT_PEACE_PROMPTS;
        slot.hidden = false;
        slot.innerHTML = `
            <div class="kdb-card" role="dialog" aria-label="Moment of Peace">
                <span class="kdb-eyebrow">💛 Moment of Peace · Optional Boost</span>
                <h3>Pause &amp; Center</h3>
                <p class="kdb-scripture">“${escapeHtml(this.dayDef.scriptureLine || 'Good friends lift each other up.')}”</p>
                <p class="kdb-sub">Pick a quick thought of gratitude or peace for a warm lantern glow, gentle speed boost, and clearer skies — completely optional!</p>
                <div class="kdb-prayer-list">
                    ${prompts.map((p, idx) => `<button type="button" class="kdb-prayer-opt" data-kdb-pick-prayer="${idx}">✨ ${escapeHtml(p)}</button>`).join('')}
                </div>
                <button type="button" class="kdb-btn-ghost" data-kdb-close-modal="1">Back to Adventure</button>
            </div>
        `;
    }

    _openGuideModal() {
        if (!this.overlayEl) return;
        const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
        if (!slot) return;
        slot.hidden = false;
        slot.innerHTML = `
            <div class="kdb-card" role="dialog" aria-label="How to Play Dawnbreak">
                <span class="kdb-eyebrow">❓ How to Play · ${escapeHtml(this.layout.biomeIcon)} ${escapeHtml(this.layout.biomeLabel)}</span>
                <h3>Explore, Team Up &amp; Have Fun</h3>
                <ul class="kdb-guide-list">
                    <li><strong>1. Move &amp; Look Around:</strong> ${this.isBoatMode ? 'Steer your sailboat with the thumbstick (or WASD/Arrows) and drag the sky/sea to orbit the camera!' : 'Walk with the thumbstick (or WASD/Arrows), tap JUMP, and drag the screen to orbit the camera.'}</li>
                    <li><strong>2. Complete the Goals:</strong> Visit the glowing blue markers across the island (on supply days, grab a crate at the yellow dock pile first).</li>
                    <li><strong>3. Optional Peace Lantern:</strong> Tap <strong>✨ Pause &amp; Center</strong> anytime for a warm lantern glow, speed boost, and golden ripple — never required!</li>
                </ul>
                <button type="button" class="kdb-btn-primary" data-kdb-close-modal="1">Got It — Let’s Go!</button>
            </div>
        `;
    }

    _renderCompletionModal(serverResult) {
        if (!this.overlayEl) return;
        const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
        if (!slot) return;
        const keepsakeUnlocked = Boolean(serverResult && serverResult.keepsake && serverResult.keepsake.unlocked);
        const isCoop = Boolean(this.coopState && this.coopState.active);
        const elapsedMs = Math.max(4500, Math.round(this.elapsedSec * 1000) || (Date.now() - this.startedAtMs));
        let squadVictoryHtml = '';
        if (isCoop) {
            const tk = this.coopState.selfTeam || 'squad';
            const teamScore = (this.coopState.scores && this.coopState.scores[tk]) || { pulseScore: this.dayPulsePoints, syncBonuses: 0 };
            const totalPulse = Math.max(Number(teamScore.pulseScore) || 0, this.dayPulsePoints || 0);
            const syncBonuses = Number(teamScore.syncBonuses) || 0;
            const clashSummary = this.coopState.mode === 'clash_2v2'
                ? `<div class="kdb-clash-result"><span>☀️ Team Dawn: <strong>${(this.coopState.scores.dawn && this.coopState.scores.dawn.pulseScore) || 0} pts</strong></span><span>🔥 Team Ember: <strong>${(this.coopState.scores.ember && this.coopState.scores.ember.pulseScore) || 0} pts</strong></span></div>`
                : '';
            let challengeCompareHtml = '';
            if (this.coopState.challengeRecord) {
                const targetRec = this.coopState.challengeRecord;
                const beatScore = totalPulse >= (Number(targetRec.squadPulseScore) || 0);
                challengeCompareHtml = `<div class="kdb-challenge-compare">${beatScore ? '🏆 You Beat Target Campfire' : '🔥 Target Campfire'} (${escapeHtml(targetRec.challengeCode)}): <strong>${targetRec.squadPulseScore} pts</strong> in ${_formatDurationClock(targetRec.elapsedMs)}</div>`;
            }
            const codeDisplay = this.coopState.lastCreatedChallengeCode
                ? `<div class="kdb-challenge-code-pill" data-kdb-created-challenge="1">Challenge Code: <strong>${escapeHtml(this.coopState.lastCreatedChallengeCode)}</strong> (Copied!)</div>`
                : '';
            squadVictoryHtml = `
                <div class="kdb-squad-victory" data-kdb-squad-victory="1">
                    <div class="kdb-squad-victory__grid">
                        <div><small>⏱️ Campfire Time</small><strong>${_formatDurationClock(elapsedMs)}</strong></div>
                        <div><small>📊 Campfire Pulse</small><strong>${totalPulse} pts</strong></div>
                        <div><small>🤝 Sync Bonuses</small><strong>${syncBonuses}× (+${syncBonuses * DAWNBREAK_TEAM_SYNC_BONUS_PTS})</strong></div>
                    </div>
                    ${clashSummary}
                    ${challengeCompareHtml}
                    ${codeDisplay}
                    <button type="button" class="kdb-btn-secondary" data-kdb-create-challenge="1">📋 Copy Squad Challenge Code</button>
                </div>
            `;
        }
        slot.hidden = false;
        slot.innerHTML = `
            <div class="kdb-card" role="dialog" aria-label="Day Completed">
                <span class="kdb-eyebrow">${isCoop ? '🤝 Squad Victory · ' : '🌅 '}Day ${this.layout.day} Complete · 💛 ${escapeHtml(this.dayDef.characterTrait || 'Teamwork')}</span>
                <h3>${escapeHtml(this.dayDef.title)}</h3>
                ${squadVictoryHtml}
                <p class="kdb-scripture">“${escapeHtml(this.dayDef.reflectionLine || '')}”</p>
                <div class="kdb-hangout-box">
                    <strong>🔥 Youth Hangout Question</strong>
                    <p>${escapeHtml(this.dayDef.hangoutPrompt || '')}</p>
                </div>
                ${keepsakeUnlocked ? '<div class="kdb-keepsake-banner">🏆 Day 30 Complete! Your January 2027 Dawnbreak Keepsake Card is now unlocked!</div>' : ''}
                <p class="kdb-pastoral">💛 Celebrates friendship, teamwork &amp; showing up for each other — never a holiness score.</p>
                <button type="button" class="kdb-btn-primary" data-kdb-exit="1">Back to Archipelago Map</button>
            </div>
        `;
    }

    _openMatchExitConfirm() {
        if (!this.overlayEl) {
            this.close();
            return;
        }
        const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
        if (!slot) {
            this.close();
            return;
        }
        slot.hidden = false;
        slot.innerHTML = `
            <div class="kdb-card" role="dialog" aria-modal="true" aria-label="Leave active co-op match">
                <span class="kdb-eyebrow">🤝 Active Co-Op Match</span>
                <h3>Leave active co-op match?</h3>
                <p class="kdb-sub">Your teammates are still on the island. Leave now and disconnect from this room?</p>
                <div class="k-match-exit-confirm__actions">
                    <button type="button" class="kdb-btn-primary" data-kdb-stay-match="1">Stay in Match</button>
                    <button type="button" class="kdb-btn-ghost" data-kdb-confirm-leave-match="1">Leave Match</button>
                </div>
            </div>
        `;
    }

    _bindEvents() {
        if (!this.overlayEl) return;
        this.boundClick = (ev) => {
            const target = ev.target;
            if (!target || !target.closest) return;
            const hudExpBtn = target && target.closest ? target.closest('[data-kdb-hud-expand]') : null;
            if (hudExpBtn) {
                const extra = this.overlayEl && this.overlayEl.querySelector('[data-kdb-hud-extra="1"]');
                if (extra) {
                    this.hudDetailsExpanded = Boolean(extra.hidden);
                    extra.hidden = !this.hudDetailsExpanded;
                    hudExpBtn.textContent = this.hudDetailsExpanded ? '\u25B4' : '\u25BE';
                    hudExpBtn.setAttribute('aria-expanded', this.hudDetailsExpanded ? 'true' : 'false');
                }
                return;
            }
            if (target.closest('[data-kdb-open-online-lobby], [data-kdb-open-party-room]')) {
                const mode = this.coopState && this.coopState.selectedMode === 'clash_2v2' ? 'dawnbreak_clash' : 'dawnbreak_coop';
                const rc = this.coopState && this.coopState.code ? this.coopState.code : '';
                if (typeof window !== 'undefined' && window.EmberHaven3D && typeof window.EmberHaven3D.openGamePartyRoom === 'function') {
                    this.close();
                    void window.EmberHaven3D.openGamePartyRoom({ gameMode: mode, subMode: `day_${this.layout.day}`, dayNumber: this.layout.day });
                } else if (typeof window !== 'undefined' && window.EmberHaven3D && typeof window.EmberHaven3D.openOnlineLobbyModal === 'function') {
                    this.close();
                    void window.EmberHaven3D.openOnlineLobbyModal({ mode, subMode: `day_${this.layout.day}`, roomCode: rc });
                }
                return;
            }
            if (target.closest('[data-kdb-stay-match]')) {
                const slot = this.overlayEl && this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
                if (slot) { slot.hidden = true; slot.innerHTML = ''; }
                return;
            }
            if (target.closest('[data-kdb-confirm-leave-match]')) {
                this.close();
                return;
            }
            if (target.closest('[data-kdb-exit]')) {
                if (this.coopState && this.coopState.active && !this.completed) {
                    this._openMatchExitConfirm();
                    return;
                }
                this.close();
                return;
            }
            if (target.closest('[data-kdb-play-solo]')) {
                this.startSoloMode();
                return;
            }
            const coopModeBtn = target.closest('[data-kdb-coop-mode]');
            if (coopModeBtn) {
                const m = coopModeBtn.getAttribute('data-kdb-coop-mode');
                this.coopState.selectedMode = m === 'clash_2v2' ? 'clash_2v2' : 'coop';
                this._renderLobbyPanel();
                return;
            }
            if (target.closest('[data-kdb-host-room]')) {
                this._connectCoopWs(() => {
                    this._sendCoopWs({
                        type: 'create_room',
                        mode: this.coopState.selectedMode || 'coop',
                        dayNumber: this.layout.day,
                        challengeCode: this.coopState.challengeCode || null
                    });
                });
                return;
            }
            if (target.closest('[data-kdb-quick-match]')) {
                this._connectCoopWs(() => {
                    this._sendCoopWs({
                        type: 'quick_match',
                        mode: this.coopState.selectedMode || 'coop',
                        dayNumber: this.layout.day,
                        challengeCode: this.coopState.challengeCode || null
                    });
                });
                return;
            }
            if (target.closest('[data-kdb-join-room]')) {
                const codeInput = this.overlayEl.querySelector('[data-kdb-join-code="1"]');
                const code = codeInput ? String(codeInput.value || '').trim().toUpperCase().replace(/[^A-Z]/g, '') : '';
                if (code.length !== 4) {
                    this.showToast('Enter a 4-letter squad room code.', 2.0);
                    return;
                }
                this._connectCoopWs(() => {
                    this._sendCoopWs({ type: 'join_room', code });
                });
                return;
            }
            if (target.closest('[data-kdb-load-challenge]')) {
                const chInput = this.overlayEl.querySelector('[data-kdb-challenge-code="1"]');
                const code = chInput ? String(chInput.value || '').trim().toUpperCase().replace(/[^A-Z]/g, '') : '';
                void this._loadSquadChallenge(code);
                return;
            }
            if (target.closest('[data-kdb-toggle-ready]')) {
                const me = this.coopState.roomPlayers.find((p) => p.actorKey === this.coopState.selfActorKey);
                this._sendCoopWs({ type: 'set_ready', ready: !(me && me.ready) });
                return;
            }
            if (target.closest('[data-kdb-start-coop]')) {
                this._sendCoopWs({ type: 'start_run' });
                return;
            }
            if (target.closest('[data-kdb-leave-coop]')) {
                this._sendCoopWs({ type: 'leave_room' });
                this.coopState.roomCode = null;
                this.coopState.status = 'idle';
                this.coopState.roomPlayers = [];
                this.coopState.chatMessages = [];
                this.coopState.squadChatOpen = false;
                this._renderSquadChatDrawer();
                this._renderLobbyPanel();
                return;
            }
            if (target.closest('[data-kdb-copy-room-code]')) {
                const code = this.coopState.roomCode || '';
                if (code && typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                    navigator.clipboard.writeText(code).catch(() => {});
                }
                this.showToast(`📋 Squad code ${code} copied!`, 1.8);
                return;
            }
            if (target.closest('[data-kdb-create-challenge]')) {
                void this._createAndCopySquadChallenge();
                return;
            }
            if (target.closest('[data-kdb-cheer-toggle]')) {
                this.coopState.cheerTrayOpen = !this.coopState.cheerTrayOpen;
                const tray = this.overlayEl.querySelector('[data-kdb-cheer-tray="1"]');
                if (tray) tray.hidden = !this.coopState.cheerTrayOpen;
                if (this.coopState.cheerTrayOpen && this.coopState.squadChatOpen) {
                    this.coopState.squadChatOpen = false;
                    this._renderSquadChatDrawer();
                }
                return;
            }
            const calloutBtn = target.closest('[data-kdb-send-callout]');
            if (calloutBtn) {
                const co = calloutBtn.getAttribute('data-kdb-send-callout');
                this.sendTacticalCallout(co);
                this.coopState.cheerTrayOpen = false;
                const tray = this.overlayEl.querySelector('[data-kdb-cheer-tray="1"]');
                if (tray) tray.hidden = true;
                return;
            }
            const cheerBtn = target.closest('[data-kdb-send-cheer]');
            if (cheerBtn) {
                const ch = cheerBtn.getAttribute('data-kdb-send-cheer');
                this.sendPresetCheer(ch);
                this.coopState.cheerTrayOpen = false;
                const tray = this.overlayEl.querySelector('[data-kdb-cheer-tray="1"]');
                if (tray) tray.hidden = true;
                return;
            }
            if (target.closest('[data-kdb-squad-chat-toggle]')) {
                this.coopState.squadChatOpen = !this.coopState.squadChatOpen;
                if (this.coopState.squadChatOpen && this.coopState.cheerTrayOpen) {
                    this.coopState.cheerTrayOpen = false;
                    const tray = this.overlayEl.querySelector('[data-kdb-cheer-tray="1"]');
                    if (tray) tray.hidden = true;
                }
                this._renderSquadChatDrawer();
                return;
            }
            if (target.closest('[data-kdb-squad-chat-close]')) {
                this.coopState.squadChatOpen = false;
                this._renderSquadChatDrawer();
                return;
            }
            if (target.closest('[data-kdb-squad-chat-mute]')) {
                this.coopState.squadChatMuted = !this.coopState.squadChatMuted;
                this._renderSquadChatDrawer();
                this.showToast(this.coopState.squadChatMuted ? '🔇 Room chat muted for this session.' : '🔊 Room chat unmuted.', 1.8);
                return;
            }
            if (target.closest('[data-kdb-squad-chat-send]')) {
                const inp = this.overlayEl.querySelector('[data-kdb-squad-chat-input="1"]');
                if (inp) {
                    const sent = this.sendSquadChat(inp.value);
                    if (sent) inp.value = '';
                }
                return;
            }
            if (target.closest('[data-kdb-guide]')) {
                this._openGuideModal();
                return;
            }
            if (target.closest('[data-kdb-close-modal]')) {
                const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
                if (slot) { slot.hidden = true; slot.innerHTML = ''; }
                return;
            }
            if (target.closest('[data-kdb-open-prayer]')) {
                this._openPrayerPicker();
                return;
            }
            const prayerBtn = target.closest('[data-kdb-pick-prayer]');
            if (prayerBtn) {
                const idx = Number(prayerBtn.getAttribute('data-kdb-pick-prayer')) || 0;
                this.prayAtAnchor(idx);
                const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
                if (slot) { slot.hidden = true; slot.innerHTML = ''; }
                if (typeof triggerControlFeedback === 'function') triggerControlFeedback('interact');
                return;
            }
            const stepChoiceBtn = target.closest('[data-kdb-prompt-choice]');
            if (stepChoiceBtn) {
                const idx = Number(stepChoiceBtn.getAttribute('data-kdb-prompt-choice'));
                void this._submitPulseChoice(idx);
                return;
            }
            if (target.closest('[data-kdb-watch-build]')) {
                const inputEl = this.overlayEl.querySelector('[data-kdb-step-note="1"]');
                const txt = inputEl ? String(inputEl.value || '').trim() : '';
                this._closeStepPrompt(txt, this._activePulsePickedLabel || '', { showcase: true });
                return;
            }
            if (target.closest('[data-kdb-showcase-skip]')) {
                this.skipBuildShowcase();
                return;
            }
            if (target.closest('[data-kdb-finish-day]') || target.closest('[data-kdb-finish-pill]')) {
                void this.triggerFinishDay();
                return;
            }
            if (target.closest('[data-kdb-keep-exploring]')) {
                this.keepExploringAfterFinale();
                return;
            }
            if (target.closest('[data-kdb-prompt-save]')) {
                const inputEl = this.overlayEl.querySelector('[data-kdb-step-note="1"]');
                const txt = inputEl ? String(inputEl.value || '').trim() : '';
                this._closeStepPrompt(txt, this._activePulsePickedLabel || '', { showcase: true });
                return;
            }
            if (target.closest('[data-kdb-prompt-skip]')) {
                this._closeStepPrompt('', '', { showcase: true });
                return;
            }
            const roleBtn = target.closest('[data-kdb-role]');
            if (roleBtn) {
                this.switchRole(roleBtn.getAttribute('data-kdb-role'));
                this.roleDrawerOpen = false;
        this.hudDetailsExpanded = true;
                const dr = this.overlayEl.querySelector('[data-kdb-role-drawer="1"]');
                if (dr) dr.hidden = true;
                return;
            }
            if (target.closest('[data-kdb-role-trigger]')) {
                this.activateRoleAbility();
                return;
            }
            if (target.closest('[data-kdb-role-toggle]')) {
                this.roleDrawerOpen = !this.roleDrawerOpen;
                    const _rt = this.overlayEl && this.overlayEl.querySelector('[data-kdb-role-toggle="1"]');
                    if (_rt) { _rt.textContent = this.roleDrawerOpen ? '▴' : '▾'; _rt.setAttribute('aria-expanded', this.roleDrawerOpen ? 'true' : 'false'); }
                const dr = this.overlayEl.querySelector('[data-kdb-role-drawer="1"]');
                if (dr) dr.hidden = !this.roleDrawerOpen;
                return;
            }
            if (target.closest('[data-kdb-minimap-toggle]')) {
                this.toggleMiniMap();
                return;
            }
            const zoomBtn = target.closest('[data-kdb-zoom]');
            if (zoomBtn) {
                this.adjustZoom(Number(zoomBtn.getAttribute('data-kdb-zoom')) || 0);
                return;
            }
            if (target.closest('[data-kdb-zoom-reset]')) {
                this.resetZoom();
                return;
            }
            if (target.closest('[data-kdb-jump]')) {
                if ((Date.now() - this._lastJumpPtrAt) < 450) return;
                this.triggerJump();
                return;
            }
            if (target.closest('[data-kdb-dash]')) {
                if ((Date.now() - this._lastDashPtrAt) < 450) return;
                this.triggerDash();
            }
        };
        this.overlayEl.addEventListener('click', this.boundClick);

        // Immediate multi-touch pointerdown for JUMP & DASH (never blocked by held joystick)
        this.boundActionPtrDown = (e) => {
            const target = e && e.target && typeof e.target.closest === 'function' ? e.target : null;
            if (!target) return;
            if (target.closest('[data-kdb-jump]')) {
                if (typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof e.stopPropagation === 'function') e.stopPropagation();
                this._lastJumpPtrAt = Date.now();
                this.triggerJump();
                return;
            }
            if (target.closest('[data-kdb-dash]')) {
                if (typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof e.stopPropagation === 'function') e.stopPropagation();
                this._lastDashPtrAt = Date.now();
                this.triggerDash();
            }
        };
        this.overlayEl.addEventListener('pointerdown', this.boundActionPtrDown);

        // Bulletproof Virtual Joystick pointer lifecycle (matches Main Island smooth idle-center)
        const joyEl = this.overlayEl.querySelector('[data-kdb-joy="1"]');
        const knobEl = this.overlayEl.querySelector('[data-kdb-joy-knob="1"]');
        this._joyEl = joyEl;
        this._joyKnobEl = knobEl;
        if (joyEl) {
            const updateJoy = (clientX, clientY) => {
                const rect = typeof joyEl.getBoundingClientRect === 'function'
                    ? joyEl.getBoundingClientRect()
                    : { left: 0, top: 0, width: 112, height: 112 };
                const cx = rect.left + rect.width * 0.5;
                const cy = rect.top + rect.height * 0.5;
                const maxR = Math.max(24, rect.width * 0.36);
                let dx = clientX - cx;
                let dy = clientY - cy;
                const mag = Math.hypot(dx, dy);
                if (mag > maxR) { dx = (dx / mag) * maxR; dy = (dy / mag) * maxR; }
                this.input.moveX = dx / maxR;
                this.input.moveZ = dy / maxR;
                if (knobEl && typeof updateJoystickVisuals === 'function') {
                    updateJoystickVisuals(joyEl, knobEl, this.input.moveX, this.input.moveZ, true, { maxTravel: maxR });
                }
            };
            const onJoyDown = (e) => {
                if (!e) return;
                if (this.joyActivePointerId !== null && e.pointerId !== this.joyActivePointerId) return;
                if (typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof e.stopPropagation === 'function') e.stopPropagation();
                this.joyActivePointerId = e.pointerId !== undefined ? e.pointerId : 1;
                updateJoy(Number(e.clientX) || 0, Number(e.clientY) || 0);
            };
            const onJoyMove = (e) => {
                if (!e || this.joyActivePointerId === null) return;
                const pid = e.pointerId !== undefined ? e.pointerId : 1;
                if (pid !== this.joyActivePointerId) return;
                updateJoy(Number(e.clientX) || 0, Number(e.clientY) || 0);
            };
            const onJoyEnd = (e) => {
                if (this.joyActivePointerId === null) return;
                if (e && e.pointerId !== undefined && e.pointerId !== this.joyActivePointerId) return;
                this.resetJoystick();
            };
            const onForceReset = () => this.resetJoystick();
            const onVisChange = () => {
                if (typeof document !== 'undefined' && document.hidden) this.resetJoystick();
            };

            joyEl.addEventListener('pointerdown', onJoyDown);
            joyEl.addEventListener('pointermove', onJoyMove);
            joyEl.addEventListener('pointerup', onJoyEnd);
            joyEl.addEventListener('pointercancel', onJoyEnd);
            joyEl.addEventListener('lostpointercapture', onForceReset);
            if (typeof window !== 'undefined') {
                window.addEventListener('pointermove', onJoyMove);
                window.addEventListener('pointerup', onJoyEnd);
                window.addEventListener('pointercancel', onJoyEnd);
                window.addEventListener('blur', onForceReset);
                window.addEventListener('orientationchange', onForceReset);
                this._joyCleanupFns.push(() => {
                    window.removeEventListener('pointermove', onJoyMove);
                    window.removeEventListener('pointerup', onJoyEnd);
                    window.removeEventListener('pointercancel', onJoyEnd);
                    window.removeEventListener('blur', onForceReset);
                    window.removeEventListener('orientationchange', onForceReset);
                });
            }
            if (typeof document !== 'undefined') {
                document.addEventListener('visibilitychange', onVisChange);
                this._joyCleanupFns.push(() => {
                    document.removeEventListener('visibilitychange', onVisChange);
                });
            }
            // Guarantee dead-center (0, 0) at initial idle mount
            this.resetJoystick();
        }

        const syncKeys = () => {
            const left = this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft') ? 1 : 0;
            const right = this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight') ? 1 : 0;
            const up = this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp') ? 1 : 0;
            const down = this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown') ? 1 : 0;
            this.input.moveX = right - left;
            this.input.moveZ = down - up;
        };

        this.boundKeyDown = (e) => {
            this.keysDown.add(e.code);
            syncKeys();
            if (e.code === 'Space') this.triggerJump();
            if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.triggerDash();
            if (e.code === 'KeyE') this._openPrayerPicker();
            if (e.code === 'KeyM') this.toggleMiniMap();
            if (e.code === 'KeyR') this.activateRoleAbility();
        };
        this.boundKeyUp = (e) => {
            this.keysDown.delete(e.code);
            syncKeys();
        };
        this.boundResize = () => {
            if (!this.renderer || !this.canvasWrapEl) return;
            const w = this.canvasWrapEl.clientWidth || window.innerWidth || 960;
            const h = this.canvasWrapEl.clientHeight || window.innerHeight || 540;
            if (typeof this.renderer.setSize === 'function') this.renderer.setSize(w, h, false);
            this._updateCamera(w, h);
        };
        if (typeof window !== 'undefined') {
            window.addEventListener('keydown', this.boundKeyDown);
            window.addEventListener('keyup', this.boundKeyUp);
            window.addEventListener('resize', this.boundResize);
        }
    }

    _startLoop() {
        this.running = true;
        this._liveLoopActive = true;
        let prev = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const tick = (now) => {
            if (!this.running || this.disposed) return;
            const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
            prev = now;
            this.step(dt);
            this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
    }

    // =========================================================================
    // v223 — Pre-Game Mode Lobby, "No One Left Behind" Co-Op Mechanics,
    //        Synced Squad Family Feud ("Crew Clash"), Ping Badge & Preset Cheers
    // =========================================================================

    startSoloMode() {
        this.lobbyOpen = false;
        this.pausedByLobby = false;
        this.coopState.active = false;
        this.coopState.status = 'idle';
        this.startedAtMs = Date.now();
        if (this.overlayEl) {
            const lobby = this.overlayEl.querySelector('[data-kdb-lobby-panel="1"]');
            if (lobby) { lobby.hidden = true; lobby.innerHTML = ''; }
            const cheerToggle = this.overlayEl.querySelector('[data-kdb-cheer-toggle="1"]');
            if (cheerToggle) cheerToggle.hidden = true;
            const chatToggle = this.overlayEl.querySelector('[data-kdb-squad-chat-toggle="1"]');
            if (chatToggle) chatToggle.hidden = true;
            this.coopState.squadChatOpen = false;
            this.coopState.chatMessages = [];
            this._renderSquadChatDrawer();
            const coopHud = this.overlayEl.querySelector('[data-kdb-coop-hud="1"]');
            if (coopHud) coopHud.hidden = true;
            const scoreStrip = this.overlayEl.querySelector('[data-kdb-coop-score-strip="1"]');
            if (scoreStrip) scoreStrip.hidden = true;
        }
        this._refreshHudDom();
    }

    activateCoopMode(opts = {}) {
        const cs = this.coopState;
        cs.active = true;
        cs.mode = opts.mode === 'clash_2v2' ? 'clash_2v2' : 'coop';
        cs.selectedMode = cs.mode;
        cs.roomCode = opts.roomCode ? String(opts.roomCode).toUpperCase() : (cs.roomCode || 'CREW');
        cs.status = 'running';
        cs.selfActorKey = String(opts.selfActorKey || cs.selfActorKey || 'local');
        cs.selfColor = DAWNBREAK_COOP_SLOT_COLORS[opts.selfColor] ? opts.selfColor : (cs.selfColor || 'gold');
        cs.selfTeam = opts.selfTeam || (cs.mode === 'clash_2v2' ? 'dawn' : 'squad');
        if (opts.challengeRecord) {
            cs.challengeRecord = opts.challengeRecord;
            cs.challengeCode = opts.challengeRecord.challengeCode || cs.challengeCode;
        }
        cs.platesUnlocked = false;
        cs.platesOccupied = 0;
        cs.tetherCarrying = false;
        cs.tetherStretched = false;
        cs.tetherSpread = 0;
        cs.relaysIgnited = new Set();
        cs.relaysUnlocked = false;
        cs.lastOnPlate = false;

        this.lobbyOpen = false;
        this.pausedByLobby = false;
        this.crewTogether = true;
        this.startedAtMs = Date.now();

        // v246: Suspend HTTP/SSE liveRoomSync while WS Co-Op is active to prevent dual-sync collision & duplicate peers
        if (this.liveRoomSync) {
            if (typeof this.liveRoomSync.stop === 'function') {
                try { this.liveRoomSync.stop(); } catch (_err) {}
            } else if (typeof this.liveRoomSync.dispose === 'function') {
                try { this.liveRoomSync.dispose(); } catch (_err) {}
            }
            this.liveRoomSync = null;
        }

        if (Array.isArray(opts.peers)) {
            for (let i = 0; i < opts.peers.length; i += 1) {
                this.upsertRemoteTeammate(opts.peers[i]);
            }
        }

        if (this.overlayEl) {
            const lobby = this.overlayEl.querySelector('[data-kdb-lobby-panel="1"]');
            if (lobby) { lobby.hidden = true; lobby.innerHTML = ''; }
            const cheerToggle = this.overlayEl.querySelector('[data-kdb-cheer-toggle="1"]');
            if (cheerToggle) cheerToggle.hidden = false;
            const chatToggle = this.overlayEl.querySelector('[data-kdb-squad-chat-toggle="1"]');
            if (chatToggle) chatToggle.hidden = false;
        }

        this._spawnCoopObstacles();
        this._refreshCoopHudDom();
        this._refreshHudDom();
        return true;
    }

    updatePingMs(ms) {
        const val = Math.max(0, Math.round(Number(ms) || 0));
        this.coopState.pingMs = val;
        if (!this.showPingBadge || !this.overlayEl) return;
        const chip = this.overlayEl.querySelector('[data-kdb-ping-chip="1"]');
        if (!chip) return;
        chip.hidden = false;
        chip.textContent = `${val} ms`;
        const tone = val < 100 ? 'kdb-ping-chip--good' : (val < 200 ? 'kdb-ping-chip--warn' : 'kdb-ping-chip--bad');
        chip.className = `kdb-ping-chip ${tone}`;
    }

    sendPresetCheer(cheer) {
        const clean = typeof cheer === 'string' ? cheer.trim() : '';
        if (!DAWNBREAK_COOP_PRESET_CHEER_SET.has(clean)) return false;
        this._sendCoopWs({ type: 'preset_cheer', cheer: clean });
        this.showToast(`📣 ${this.displayName}: ${clean}`, 2.0);
        return true;
    }

    sendTacticalCallout(callout) {
        const clean = typeof callout === 'string' ? callout.trim() : '';
        if (!DAWNBREAK_TACTICAL_CALLOUT_SET.has(clean)) return false;
        this._sendCoopWs({ type: 'tactical_callout', callout: clean });
        this.showToast(`⚡ ${this.displayName}: ${clean}`, 2.2);
        return true;
    }

    sendSquadChat(rawText) {
        const cs = this.coopState;
        if (!cs || !cs.squadChatEligibility || !cs.squadChatEligibility.eligible) return false;
        const clean = String(rawText == null ? '' : rawText).replace(/[\x00-\x1F\x7F]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!clean || clean.length > 100) return false;
        return this._sendCoopWs({ type: 'squad_chat', text: clean });
    }

    _renderSquadChatDrawer() {
        if (!this.overlayEl) return;
        const drawer = this.overlayEl.querySelector('[data-kdb-squad-chat-drawer="1"]');
        if (!drawer) return;
        const cs = this.coopState;
        if (!cs.squadChatOpen || !cs.roomCode) {
            drawer.hidden = true;
            drawer.innerHTML = '';
            return;
        }
        const elig = cs.squadChatEligibility || { eligible: false, mode: 'off', minEvents: 1, attendedCount: 0, remainingEvents: 1, reasonCode: 'SQUAD_CHAT_DISABLED' };
        let bodyHtml = '';
        if (elig.eligible) {
            const listHtml = cs.squadChatMuted
                ? '<div class="k-squad-chat-empty">🔇 Room chat is muted for this session. Tap Unmute to view messages.</div>'
                : (cs.chatMessages.length > 0
                    ? cs.chatMessages.map((m) => `<div class="k-squad-chat-msg"><strong>${escapeHtml(m.displayName || 'Crew')}:</strong> <span>${escapeHtml(m.text || '')}</span></div>`).join('')
                    : '<div class="k-squad-chat-empty">Ephemeral room chat — messages vanish when the room closes.</div>');
            bodyHtml = `
                <div class="k-squad-chat-log" data-kdb-squad-chat-log="1">${listHtml}</div>
                <div class="k-squad-chat-compose">
                    <input type="text" class="k-squad-chat-input" data-kdb-squad-chat-input="1" maxlength="100" placeholder="Message squad (max 100 chars)..." autocomplete="off" aria-label="Squad Chat Message">
                    <button type="button" class="k-squad-chat-send" data-kdb-squad-chat-send="1">Send</button>
                </div>
            `;
        } else if (elig.reasonCode === 'FACE_TO_FACE_REQUIRED') {
            bodyHtml = `
                <div class="k-squad-chat-lock-card">
                    <p>🔒 Squad Chat unlocks after attending <strong>${Number(elig.minEvents) || 1}</strong> face-to-face FOG gathering(s)! Progress: <strong>${Number(elig.attendedCount) || 0} / ${Number(elig.minEvents) || 1}</strong> — Join our next gathering in person to unlock!</p>
                    <p class="k-squad-chat-lock-hint">Meanwhile, tap <strong>⚡ Tactical Callouts</strong> (📣) for instant 1-tap teamwork!</p>
                </div>
            `;
        } else {
            const lockCopy = elig.reasonCode === 'SQUAD_CHAT_ADULTS_ONLY'
                ? '🔒 Squad Chat is currently set to 18+ verified members.'
                : (elig.reasonCode === 'GUEST_CHAT_LOCKED'
                    ? '🔒 Sign in with a verified FOG member account to unlock Squad Chat.'
                    : '🔒 Squad Chat is currently turned off by ministry leaders.');
            bodyHtml = `
                <div class="k-squad-chat-lock-card">
                    <p>${escapeHtml(lockCopy)}</p>
                    <p class="k-squad-chat-lock-hint">Use <strong>⚡ Tactical Callouts</strong> (📣) for instant zero-lag squad coordination!</p>
                </div>
            `;
        }

        drawer.innerHTML = `
            <div class="k-squad-chat-head">
                <strong>💬 Squad Chat</strong>
                <div class="k-squad-chat-head-actions">
                    ${elig.eligible ? `<button type="button" class="k-squad-chat-mute-btn${cs.squadChatMuted ? ' is-muted' : ''}" data-kdb-squad-chat-mute="1">${cs.squadChatMuted ? '🔊 Unmute' : '🔇 Mute Room Chat'}</button>` : ''}
                    <button type="button" class="k-squad-chat-close-btn" data-kdb-squad-chat-close="1" aria-label="Close Squad Chat">✕</button>
                </div>
            </div>
            ${bodyHtml}
        `;
        drawer.hidden = false;
        const logEl = drawer.querySelector('[data-kdb-squad-chat-log="1"]');
        if (logEl) logEl.scrollTop = logEl.scrollHeight;
    }

    upsertRemoteTeammate(peer) {
        if (!peer || !peer.actorKey || peer.actorKey === this.coopState.selfActorKey) return null;
        const cs = this.coopState;
        const ak = String(peer.actorKey);
        const colKey = DAWNBREAK_COOP_SLOT_COLORS[peer.color] ? peer.color : DAWNBREAK_COOP_COLOR_ORDER[(cs.remotePeers.size + 1) % 4];
        const colMeta = DAWNBREAK_COOP_SLOT_COLORS[colKey];
        let rec = cs.remotePeers.get(ak);
        const startX = Number.isFinite(Number(peer.x)) ? Number(peer.x) : this.layout.spawn.x + 1.4;
        const startY = Number.isFinite(Number(peer.y)) ? Number(peer.y) : this.layout.spawn.y;
        const startZ = Number.isFinite(Number(peer.z)) ? Number(peer.z) : this.layout.spawn.z + 0.6;
        if (!rec) {
            const T = this.THREE;
            let group = null;
            let avatarHandle = null;
            let ringMesh = null;
            if (this.scene && T) {
                group = new T.Group();
                const _createAvatar = typeof createActivePlayerAvatar === 'function' ? createActivePlayerAvatar : null;
                if (_createAvatar) {
                    try {
                        avatarHandle = _createAvatar({
                            THREE: T,
                            avatarConfig: peer.avatar || null,
                            displayName: String(peer.displayName || 'Crew').slice(0, 8),
                            colorHex: colMeta.hex
                        });
                        if (avatarHandle && avatarHandle.group) group.add(avatarHandle.group);
                    } catch (_err) {
                        avatarHandle = null;
                    }
                }
                if (!avatarHandle && typeof T.Mesh === 'function' && typeof T.CylinderGeometry === 'function') {
                    const body = new T.Mesh(
                        new T.CylinderGeometry(0.28, 0.34, 1.25, 10),
                        new T.MeshStandardMaterial({ color: colMeta.hex, roughness: 0.45 })
                    );
                    body.position.set(0, 0.65, 0);
                    group.add(body);
                }
                if (typeof T.Mesh === 'function' && typeof T.RingGeometry === 'function') {
                    ringMesh = new T.Mesh(
                        new T.RingGeometry(0.55, 0.78, 20),
                        new T.MeshBasicMaterial({ color: colMeta.hex, side: T.DoubleSide, transparent: true, opacity: 0.9 })
                    );
                    ringMesh.rotation.x = -Math.PI / 2;
                    ringMesh.position.set(0, 0.08, 0);
                    group.add(ringMesh);
                }
                group.position.set(startX, startY, startZ);
                this.scene.add(group);
            }
            rec = {
                actorKey: ak,
                displayName: String(peer.displayName || 'Crew').slice(0, 8),
                color: colKey,
                team: peer.team || cs.selfTeam || 'squad',
                avatar: peer.avatar || null,
                group,
                avatarHandle,
                ringMesh,
                curX: startX,
                curY: startY,
                curZ: startZ,
                curHeading: Number(peer.heading) || Math.PI,
                targetX: startX,
                targetY: startY,
                targetZ: startZ,
                targetHeading: Number(peer.heading) || Math.PI,
                pose: String(peer.pose || 'idle')
            };
            cs.remotePeers.set(ak, rec);
        } else {
            if (peer.displayName) rec.displayName = String(peer.displayName).slice(0, 8);
            if (peer.color && DAWNBREAK_COOP_SLOT_COLORS[peer.color]) rec.color = peer.color;
            if (peer.team) rec.team = peer.team;
            if (Number.isFinite(Number(peer.x))) rec.targetX = Number(peer.x);
            if (Number.isFinite(Number(peer.y))) rec.targetY = Number(peer.y);
            if (Number.isFinite(Number(peer.z))) rec.targetZ = Number(peer.z);
            if (Number.isFinite(Number(peer.heading))) rec.targetHeading = Number(peer.heading);
            if (peer.pose) rec.pose = String(peer.pose);
        }
        return rec;
    }

    removeRemoteTeammate(actorKey) {
        const cs = this.coopState;
        const rec = cs.remotePeers.get(String(actorKey));
        if (!rec) return;
        cs.remotePeers.delete(String(actorKey));
        if (rec.avatarHandle && typeof rec.avatarHandle.dispose === 'function') {
            try { rec.avatarHandle.dispose(); } catch (_e) {}
        }
        if (rec.group) {
            if (this.scene && typeof this.scene.remove === 'function') {
                try { this.scene.remove(rec.group); } catch (_e) {}
            }
            if (typeof rec.group.traverse === 'function') {
                rec.group.traverse((o) => {
                    if (o && o.geometry && typeof o.geometry.dispose === 'function') { try { o.geometry.dispose(); } catch (_e) {} }
                    if (o && o.material && typeof o.material.dispose === 'function') { try { o.material.dispose(); } catch (_e) {} }
                });
            }
        }
    }

    _getSameTeamPeers() {
        const team = this.coopState.selfTeam || 'squad';
        const out = [];
        for (const peer of this.coopState.remotePeers.values()) {
            if (peer && peer.team === team) out.push(peer);
        }
        return out;
    }

    _spawnCoopObstacles() {
        this._disposeCoopObstacles();
        const T = this.THREE;
        if (!this.scene || !T || typeof T.Group !== 'function') return;
        const cs = this.coopState;
        const obs = cs.obstacleMeshes;
        const root = new T.Group();
        obs.root = root;

        const targets = this.layout && Array.isArray(this.layout.targets) ? this.layout.targets : [];
        const t0 = targets[0] || { x: this.layout.spawn.x, y: this.layout.spawn.y, z: this.layout.spawn.z - 6 };
        const t1 = targets[1] || { x: t0.x + 6, y: t0.y, z: t0.z - 6 };
        const t2 = targets[2] || { x: t1.x - 4, y: t1.y, z: t1.z - 6 };
        const t0y = Number.isFinite(Number(t0.y)) ? Number(t0.y) : 0.65;
        const t1y = Number.isFinite(Number(t1.y)) ? Number(t1.y) : 0.65;
        const t2y = Number.isFinite(Number(t2.y)) ? Number(t2.y) : 0.65;

        // 1. All-Hands Pressure Plates around Goal 1 (1 pad per active teammate, up to 4)
        const padOffsets = [
            { dx: 0, dz: 0 },
            { dx: 2.15, dz: 0.45 },
            { dx: -2.15, dz: 0.45 },
            { dx: 0, dz: 2.25 }
        ];
        const squadCount = Math.max(2, Math.min(4, 1 + this._getSameTeamPeers().length));
        for (let i = 0; i < squadCount; i += 1) {
            const off = padOffsets[i];
            const colKey = DAWNBREAK_COOP_COLOR_ORDER[i];
            const colMeta = DAWNBREAK_COOP_SLOT_COLORS[colKey];
            const px = t0.x + off.dx;
            const pz = t0.z + off.dz;
            const surf = this._sampleWalkableGround(px, pz, t0y + 2);
            const py = surf && surf.onGround ? surf.groundY : t0y;
            const padMat = new T.MeshStandardMaterial({
                color: colMeta.hex,
                emissive: colMeta.hex,
                emissiveIntensity: 0.45,
                roughness: 0.3,
                transparent: true,
                opacity: 0.9
            });
            const padMesh = new T.Mesh(new T.CylinderGeometry(0.92, 1.0, 0.14, 18), padMat);
            padMesh.position.set(px, py + 0.08, pz);
            root.add(padMesh);

            // Energy beam connecting pad to Goal 1 barrier center
            const beamSpan = Math.max(0.4, Math.hypot(t0.x - px, t0.z - pz));
            const beamMat = new T.MeshBasicMaterial({ color: colMeta.hex, transparent: true, opacity: 0.35 });
            const beamMesh = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, beamSpan, 6), beamMat);
            beamMesh.position.set((px + t0.x) * 0.5, py + 0.45, (pz + t0.z) * 0.5);
            beamMesh.rotation.set(0, -Math.atan2(t0.z - pz, t0.x - px), Math.PI / 2);
            root.add(beamMesh);

            obs.pads.push({ x: px, y: py, z: pz, color: colKey, mesh: padMesh, mat: padMat, active: false });
            obs.beams.push({ mesh: beamMesh, mat: beamMat });
        }

        // Co-Op barrier ring above Goal 1 (bursts & hides when All-Hands gate unlocks)
        const barrierMat = new T.MeshBasicMaterial({ color: 0x38BDF8, transparent: true, opacity: 0.72, side: T.DoubleSide });
        const barrierRing = new T.Mesh(new T.TorusGeometry(1.65, 0.1, 8, 24), barrierMat);
        barrierRing.position.set(t0.x, t0y + 1.25, t0.z);
        barrierRing.rotation.x = Math.PI / 2;
        root.add(barrierRing);
        obs.barrierRing = barrierRing;

        // 2. Tethered Heavy-Build Master Relic (spawns cleanly between Goal 1 & Goal 2)
        const rx = (t0.x + t1.x) * 0.5;
        const rz = (t0.z + t1.z) * 0.5;
        const rSurf = this._sampleWalkableGround(rx, rz, Math.max(t0y, t1y) + 2);
        const ry = rSurf && rSurf.onGround ? rSurf.groundY : t1y;
        cs.tetherPos = { x: rx, y: ry, z: rz };
        const relicGroup = new T.Group();
        const relicMat = new T.MeshStandardMaterial({
            color: 0xFDE047,
            emissive: 0xF59E0B,
            emissiveIntensity: 0.85,
            roughness: 0.25,
            metalness: 0.35
        });
        const relicCore = new T.Mesh(new T.OctahedronGeometry(0.58, 0), relicMat);
        relicCore.position.set(0, 0.95, 0);
        relicGroup.add(relicCore);
        relicGroup.position.set(rx, ry, rz);
        root.add(relicGroup);
        obs.relicGroup = relicGroup;

        // Glowing tether lines (one per potential teammate, up to 3)
        for (let i = 0; i < 3; i += 1) {
            const tMat = new T.MeshBasicMaterial({ color: 0xFDE047, transparent: true, opacity: 0.82 });
            const tMesh = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 1.0, 6), tMat);
            tMesh.visible = false;
            root.add(tMesh);
            obs.tetherLines.push({ mesh: tMesh, mat: tMat });
        }

        // 3. Color-Coded Relay Beacons around Goal 3 (one per slot color)
        const relayOffsets = [
            { dx: 0, dz: 0 },
            { dx: 1.7, dz: 0.55 },
            { dx: -1.7, dz: 0.55 },
            { dx: 0, dz: -1.65 }
        ];
        for (let i = 0; i < DAWNBREAK_COOP_COLOR_ORDER.length; i += 1) {
            const colKey = DAWNBREAK_COOP_COLOR_ORDER[i];
            const colMeta = DAWNBREAK_COOP_SLOT_COLORS[colKey];
            const off = relayOffsets[i];
            const bx = t2.x + off.dx;
            const bz = t2.z + off.dz;
            const bSurf = this._sampleWalkableGround(bx, bz, t2y + 2);
            const by = bSurf && bSurf.onGround ? bSurf.groundY : t2y;
            const ringMat = new T.MeshStandardMaterial({
                color: colMeta.hex,
                emissive: colMeta.hex,
                emissiveIntensity: 0.55,
                roughness: 0.25,
                transparent: true,
                opacity: 0.85
            });
            const ringMesh = new T.Mesh(new T.TorusGeometry(0.95, 0.11, 8, 22), ringMat);
            ringMesh.rotation.x = Math.PI / 2;
            ringMesh.position.set(bx, by + 0.85, bz);
            root.add(ringMesh);
            obs.relayRings.push({ color: colKey, x: bx, y: by, z: bz, mesh: ringMesh, mat: ringMat, ignited: false });
        }

        this.scene.add(root);
    }

    _disposeCoopObstacles() {
        const obs = this.coopState && this.coopState.obstacleMeshes;
        if (!obs) return;
        if (obs.root) {
            if (this.scene && typeof this.scene.remove === 'function') {
                try { this.scene.remove(obs.root); } catch (_e) {}
            }
            if (typeof obs.root.traverse === 'function') {
                obs.root.traverse((o) => {
                    if (o && o.geometry && typeof o.geometry.dispose === 'function') { try { o.geometry.dispose(); } catch (_e) {} }
                    if (o && o.material && typeof o.material.dispose === 'function') { try { o.material.dispose(); } catch (_e) {} }
                });
            }
        }
        obs.root = null;
        obs.pads = [];
        obs.beams = [];
        obs.barrierRing = null;
        obs.relicGroup = null;
        obs.tetherLines = [];
        obs.relayRings = [];
    }

    _stepCoopMechanics(dt) {
        const cs = this.coopState;
        if (!cs || !cs.active) return;
        const obs = cs.obstacleMeshes;
        const nowMs = Date.now();

        // 1. Smooth clamped lerp for remote teammate avatars (zero per-frame allocations, never hard-snapping)
        const lerpAlpha = Math.min(1, dt * 14);
        for (const peer of cs.remotePeers.values()) {
            if (!peer) continue;
            peer.curX += (peer.targetX - peer.curX) * lerpAlpha;
            peer.curY += (peer.targetY - peer.curY) * lerpAlpha;
            peer.curZ += (peer.targetZ - peer.curZ) * lerpAlpha;
            let dHeading = peer.targetHeading - peer.curHeading;
            while (dHeading > Math.PI) dHeading -= Math.PI * 2;
            while (dHeading < -Math.PI) dHeading += Math.PI * 2;
            peer.curHeading += dHeading * lerpAlpha;
            if (peer.group) {
                peer.group.position.set(peer.curX, peer.curY, peer.curZ);
                peer.group.rotation.y = peer.curHeading;
            }
            if (peer.avatarHandle && typeof peer.avatarHandle.setPose === 'function') {
                peer.avatarHandle.setPose(peer.pose || 'idle', this.elapsedSec);
            }
        }

        // 2. Compact throttled ~10-12 Hz outbound player_pos over WS (2-decimal rounding + idle delta skip + 600ms keepalive)
        if (cs.connected && (nowMs - cs.posBroadcastAt) >= 90) {
            const rx = Math.round(this.playerPos.x * 100) / 100;
            const ry = Math.round(this.playerPos.y * 100) / 100;
            const rz = Math.round(this.playerPos.z * 100) / 100;
            const rh = Math.round(this.playerHeading * 100) / 100;
            const lastSent = cs._lastSentPos || null;
            const movedEnough = !lastSent
                || Math.abs(rx - lastSent.x) >= 0.02
                || Math.abs(ry - lastSent.y) >= 0.02
                || Math.abs(rz - lastSent.z) >= 0.02
                || Math.abs(rh - lastSent.h) >= 0.03
                || (nowMs - (cs._lastSentPosAt || 0)) >= 600;
            if (movedEnough) {
                cs.posBroadcastAt = nowMs;
                cs._lastSentPosAt = nowMs;
                cs._lastSentPos = { x: rx, y: ry, z: rz, h: rh };
                const pose = this.isBoatMode ? 'sailing' : (this.dashTimer > 0 ? 'dash' : ((Math.hypot(this.playerVelX, this.playerVelZ) > 0.25) ? 'walking' : 'idle'));
                this._sendCoopWs({
                    type: 'player_pos',
                    x: rx,
                    y: ry,
                    z: rz,
                    heading: rh,
                    pose
                });
            }
        }

        const teamPeers = this._getSameTeamPeers();
        const activeTeamSize = 1 + teamPeers.length;
        const t0Done = Boolean(this.layout.targets[0] && this.layout.targets[0].completed);
        const t1Done = Boolean(this.layout.targets[1] && this.layout.targets[1].completed);
        const t2Done = Boolean(this.layout.targets[2] && this.layout.targets[2].completed);

        // 3. Mechanic 1: All-Hands Pressure Plates (Goal 1 Co-Op Twist)
        if (!t0Done && obs.pads.length > 0) {
            let localOnPad = false;
            const occupiedActors = new Set();
            for (let i = 0; i < obs.pads.length; i += 1) {
                const pad = obs.pads[i];
                const dLocal = Math.hypot(this.playerPos.x - pad.x, this.playerPos.z - pad.z);
                let stoodOn = false;
                if (dLocal <= 1.25 && !occupiedActors.has(cs.selfActorKey)) {
                    stoodOn = true;
                    localOnPad = true;
                    occupiedActors.add(cs.selfActorKey);
                }
                if (!stoodOn) {
                    for (let p = 0; p < teamPeers.length; p += 1) {
                        const peer = teamPeers[p];
                        if (!occupiedActors.has(peer.actorKey) && Math.hypot(peer.curX - pad.x, peer.curZ - pad.z) <= 1.35) {
                            stoodOn = true;
                            occupiedActors.add(peer.actorKey);
                            break;
                        }
                    }
                }
                pad.active = stoodOn;
                if (pad.mat && pad.mat.emissiveIntensity !== undefined) {
                    pad.mat.emissiveIntensity = stoodOn ? 1.55 : 0.45;
                }
                if (obs.beams[i] && obs.beams[i].mat) {
                    obs.beams[i].mat.opacity = stoodOn ? 0.95 : 0.25;
                }
            }

            if (localOnPad !== cs.lastOnPlate) {
                cs.lastOnPlate = localOnPad;
                this._sendCoopWs({ type: 'plate_update', onPlate: localOnPad });
            }

            cs.platesRequired = activeTeamSize;
            cs.platesOccupied = Math.min(activeTeamSize, occupiedActors.size);
            if (!cs.platesUnlocked && cs.platesOccupied >= cs.platesRequired && (localOnPad || !cs.connected)) {
                cs.platesUnlocked = true;
                this.showToast('🎉 All-Hands Gate Unlocked! No one left behind!', 2.4);
                if (typeof triggerControlFeedback === 'function') triggerControlFeedback('interact');
            }
            if (obs.barrierRing) {
                obs.barrierRing.visible = !cs.platesUnlocked;
                obs.barrierRing.rotation.z = this.elapsedSec * 2.2;
            }
        } else if (obs.barrierRing) {
            obs.barrierRing.visible = false;
        }

        // 4. Mechanic 2: Tethered Heavy-Build Relic Carry (Goal 2 Co-Op Twist)
        if (obs.relicGroup) {
            const relicVisible = !t1Done;
            obs.relicGroup.visible = relicVisible;
            if (relicVisible) {
                obs.relicGroup.rotation.y = this.elapsedSec * 2.0;
                if (!cs.tetherCarrying) {
                    const dRelic = Math.hypot(this.playerPos.x - cs.tetherPos.x, this.playerPos.z - cs.tetherPos.z);
                    if (dRelic <= 2.2) {
                        cs.tetherCarrying = true;
                        this.showToast('✨ Carrying Master Relic! Stay close to your teammate!', 2.2);
                    }
                }
                if (cs.tetherCarrying) {
                    cs.tetherPos.x = this.playerPos.x;
                    cs.tetherPos.y = this.playerPos.y + 1.15;
                    cs.tetherPos.z = this.playerPos.z;
                }
                obs.relicGroup.position.set(cs.tetherPos.x, cs.tetherPos.y, cs.tetherPos.z);

                // Compute spread distance to active teammates
                let maxSpread = 0;
                for (let p = 0; p < teamPeers.length; p += 1) {
                    const d = Math.hypot(this.playerPos.x - teamPeers[p].curX, this.playerPos.z - teamPeers[p].curZ);
                    if (d > maxSpread) maxSpread = d;
                }
                cs.tetherSpread = maxSpread;
                const wasStretched = cs.tetherStretched;
                cs.tetherStretched = Boolean(cs.tetherCarrying && teamPeers.length > 0 && maxSpread > DAWNBREAK_TETHER_MAX_SPREAD);
                if (cs.tetherStretched && !wasStretched) {
                    this.showToast('🤝 Wait for your teammate!', 2.2);
                }

                // Update visible glowing tether lines
                for (let i = 0; i < obs.tetherLines.length; i += 1) {
                    const tl = obs.tetherLines[i];
                    const peer = teamPeers[i];
                    if (cs.tetherCarrying && peer) {
                        tl.mesh.visible = true;
                        const mx = (this.playerPos.x + peer.curX) * 0.5;
                        const my = (this.playerPos.y + peer.curY) * 0.5 + 1.1;
                        const mz = (this.playerPos.z + peer.curZ) * 0.5;
                        const span = Math.max(0.15, Math.hypot(peer.curX - this.playerPos.x, peer.curZ - this.playerPos.z));
                        tl.mesh.position.set(mx, my, mz);
                        tl.mesh.scale.set(1, span, 1);
                        tl.mesh.rotation.set(0, -Math.atan2(peer.curZ - this.playerPos.z, peer.curX - this.playerPos.x), Math.PI / 2);
                        if (tl.mat && tl.mat.color && typeof tl.mat.color.setHex === 'function') {
                            tl.mat.color.setHex(cs.tetherStretched ? 0xF59E0B : 0xFDE047);
                        }
                    } else {
                        tl.mesh.visible = false;
                    }
                }

                if (cs.connected && cs.tetherCarrying && (nowMs - cs.tetherBroadcastAt) >= 160) {
                    cs.tetherBroadcastAt = nowMs;
                    this._sendCoopWs({
                        type: 'tether_update',
                        x: cs.tetherPos.x,
                        y: cs.tetherPos.y,
                        z: cs.tetherPos.z,
                        carrying: true,
                        maxSpread,
                        stretched: cs.tetherStretched
                    });
                }
            } else {
                for (let i = 0; i < obs.tetherLines.length; i += 1) obs.tetherLines[i].mesh.visible = false;
            }
        }

        // 5. Mechanic 3: Color-Coded Relay Beacons (Goal 3 Co-Op Twist)
        if (!t2Done && obs.relayRings.length > 0) {
            const activeColors = new Set([cs.selfColor]);
            for (let p = 0; p < teamPeers.length; p += 1) activeColors.add(teamPeers[p].color);

            for (let i = 0; i < obs.relayRings.length; i += 1) {
                const rr = obs.relayRings[i];
                const isRelevant = activeColors.has(rr.color);
                rr.mesh.visible = isRelevant;
                if (!isRelevant) continue;
                rr.mesh.rotation.z = this.elapsedSec * (cs.relaysIgnited.has(rr.color) ? 3.4 : 1.3);

                if (rr.color === cs.selfColor && !cs.relaysIgnited.has(rr.color)) {
                    const dSelf = Math.hypot(this.playerPos.x - rr.x, this.playerPos.z - rr.z);
                    if (dSelf <= 2.15) {
                        cs.relaysIgnited.add(rr.color);
                        this._sendCoopWs({ type: 'relay_trigger', color: rr.color, beaconIndex: i });
                        this.showToast(`✨ ${DAWNBREAK_COOP_SLOT_COLORS[rr.color].label} Relay Beacon Ignited!`, 2.0);
                    }
                }
                if (!cs.connected) {
                    for (let p = 0; p < teamPeers.length; p += 1) {
                        if (teamPeers[p].color === rr.color && !cs.relaysIgnited.has(rr.color)) {
                            if (Math.hypot(teamPeers[p].curX - rr.x, teamPeers[p].curZ - rr.z) <= 2.2) {
                                cs.relaysIgnited.add(rr.color);
                            }
                        }
                    }
                }
                rr.ignited = cs.relaysIgnited.has(rr.color);
                if (rr.mat && rr.mat.emissiveIntensity !== undefined) {
                    rr.mat.emissiveIntensity = rr.ignited ? 1.85 : 0.45;
                }
            }

            let ignitedActive = 0;
            for (const c of activeColors) {
                if (cs.relaysIgnited.has(c)) ignitedActive += 1;
            }
            if (!cs.relaysUnlocked && ignitedActive >= activeColors.size && activeColors.size > 0) {
                cs.relaysUnlocked = true;
                this.showToast('🌟 All Color Relay Beacons Ignited! Triggering 3D Build Showcase!', 2.4);
            }
        }

        this._refreshCoopHudDom();
    }

    _refreshCoopHudDom() {
        if (!this.overlayEl || !this.coopState || !this.coopState.active) return;
        const cs = this.coopState;
        const t0Done = Boolean(this.layout.targets[0] && this.layout.targets[0].completed);
        const t1Done = Boolean(this.layout.targets[1] && this.layout.targets[1].completed);
        let txt = '';
        if (!t0Done) {
            txt = cs.platesUnlocked
                ? '🎉 All-Hands Gate Unlocked!'
                : `🤝 Pads: ${cs.platesOccupied}/${cs.platesRequired} — No one left behind!`;
        } else if (!t1Done) {
            txt = cs.tetherStretched
                ? '🤝 Wait for your teammate!'
                : (cs.tetherCarrying ? '✨ Relic Tethered — Bring to Goal 2!' : '✨ Grab the Golden Master Relic together!');
        } else {
            const colMeta = DAWNBREAK_COOP_SLOT_COLORS[cs.selfColor] || DAWNBREAK_COOP_SLOT_COLORS.gold;
            txt = cs.relaysUnlocked
                ? '🌟 All Relay Beacons Lit!'
                : `🌈 Step on your ${colMeta.label} Relay Beacon!`;
        }
        if (txt !== cs._lastCoopHudSig) {
            cs._lastCoopHudSig = txt;
            const coopHud = this.overlayEl.querySelector('[data-kdb-coop-hud="1"]');
            if (coopHud) {
                coopHud.textContent = txt;
                coopHud.hidden = false;
            }
        }
        let scoreSig = 'hidden';
        let scoreHtml = '';
        if (cs.mode === 'clash_2v2') {
            const dPts = (cs.scores.dawn && cs.scores.dawn.pulseScore) || 0;
            const ePts = (cs.scores.ember && cs.scores.ember.pulseScore) || 0;
            scoreSig = `clash:${dPts}:${ePts}`;
            scoreHtml = `<span>☀️ Team Dawn: <strong>${dPts}</strong></span><span class="kdb-vs-sep">VS</span><span>🔥 Team Ember: <strong>${ePts}</strong></span>`;
        } else if (cs.challengeRecord) {
            const sPts = Math.max((cs.scores.squad && cs.scores.squad.pulseScore) || 0, this.dayPulsePoints || 0);
            scoreSig = `chal:${cs.challengeRecord.challengeCode}:${cs.challengeRecord.squadPulseScore}:${sPts}`;
            scoreHtml = `<span>🏆 Target (${escapeHtml(cs.challengeRecord.challengeCode)}): <strong>${cs.challengeRecord.squadPulseScore} pts</strong></span><span>🤝 Your Squad: <strong>${sPts} pts</strong></span>`;
        }
        if (scoreSig !== cs._lastCoopScoreSig) {
            cs._lastCoopScoreSig = scoreSig;
            const scoreStrip = this.overlayEl.querySelector('[data-kdb-coop-score-strip="1"]');
            if (scoreStrip) {
                if (scoreSig === 'hidden') {
                    scoreStrip.hidden = true;
                } else {
                    scoreStrip.innerHTML = scoreHtml;
                    scoreStrip.hidden = false;
                }
            }
        }
    }

    _startCoopPulseSync(prompt) {
        this._stopCoopPulseTimer();
        const cs = this.coopState;
        const peers = this._getSameTeamPeers();
        const participants = [
            { actorKey: cs.selfActorKey, displayName: this.displayName, color: cs.selfColor },
            ...peers.map((p) => ({ actorKey: p.actorKey, displayName: p.displayName, color: p.color }))
        ];
        cs.pulseSync = {
            stepIndex: prompt.stepIndex,
            deadlineTs: Date.now() + 15000,
            secondsLeft: 15,
            participants,
            lockedKeys: new Set(),
            syncBonus: 0,
            resolved: false
        };
        this._sendCoopWs({ type: 'pulse_open', stepIndex: prompt.stepIndex, dayNumber: this.layout.day });
        if (typeof setInterval === 'function') {
            cs.pulseCountdownTimer = setInterval(() => {
                if (this.disposed || !cs.pulseSync) {
                    this._stopCoopPulseTimer();
                    return;
                }
                const rem = Math.max(0, Math.ceil((cs.pulseSync.deadlineTs - Date.now()) / 1000));
                cs.pulseSync.secondsLeft = rem;
                this._refreshCoopPulseBarDom();
                if (rem <= 0) this._stopCoopPulseTimer();
            }, 500);
        }
    }

    _stopCoopPulseTimer() {
        if (this.coopState && this.coopState.pulseCountdownTimer) {
            clearInterval(this.coopState.pulseCountdownTimer);
            this.coopState.pulseCountdownTimer = null;
        }
    }

    _buildCoopPulseStatusHtml() {
        const cs = this.coopState;
        if (!cs || !cs.active) return '';
        const ps = cs.pulseSync;
        const timerPill = ps ? `<span class="kdb-pulse-timer">⏱️ ${ps.secondsLeft}s</span>` : '';
        const lockPills = ps && Array.isArray(ps.participants)
            ? ps.participants.map((p) => {
                const locked = ps.lockedKeys && ps.lockedKeys.has(p.actorKey);
                return `<span class="kdb-lock-pill${locked ? ' is-locked' : ''}">${escapeHtml(p.displayName)} ${locked ? '✅' : '⏳'}</span>`;
            }).join(' ')
            : '';
        let clashLine = '';
        if (cs.mode === 'clash_2v2') {
            const dPts = (cs.scores.dawn && cs.scores.dawn.pulseScore) || 0;
            const ePts = (cs.scores.ember && cs.scores.ember.pulseScore) || 0;
            clashLine = `<div class="kdb-pulse-clash-strip">☀️ Team Dawn: <strong>${dPts}</strong> vs 🔥 Team Ember: <strong>${ePts}</strong></div>`;
        } else if (cs.challengeRecord) {
            const sPts = Math.max((cs.scores.squad && cs.scores.squad.pulseScore) || 0, this.dayPulsePoints || 0);
            clashLine = `<div class="kdb-pulse-clash-strip">🏆 Target (${escapeHtml(cs.challengeRecord.challengeCode)}): <strong>${cs.challengeRecord.squadPulseScore} pts</strong> · Your Squad: <strong>${sPts} pts</strong></div>`;
        }
        return `<div class="kdb-pulse-sync-row">${timerPill}<span class="kdb-pulse-locks">${lockPills}</span></div>${clashLine}`;
    }

    _refreshCoopPulseBarDom() {
        if (!this.overlayEl) return;
        const bar = this.overlayEl.querySelector('[data-kdb-coop-pulse-bar="1"]');
        if (bar) bar.innerHTML = this._buildCoopPulseStatusHtml();
    }

    _renderLobbyPanel() {
        if (!this.overlayEl) return;
        const panel = this.overlayEl.querySelector('[data-kdb-lobby-panel="1"]');
        if (!panel) return;
        if (!this.lobbyOpen) {
            panel.hidden = true;
            panel.innerHTML = '';
            return;
        }
        const cs = this.coopState;
        const challengeBannerHtml = cs.challengeRecord
            ? `<div class="kdb-lobby-challenge-banner" data-kdb-challenge-banner="1">🏆 Racing Squad <strong>${escapeHtml(cs.challengeRecord.challengeCode)}</strong> · Target: <strong>${cs.challengeRecord.squadPulseScore} Pulse Pts</strong> in ${_formatDurationClock(cs.challengeRecord.elapsedMs)} (Day ${cs.challengeRecord.dayNumber})</div>`
            : '';

        if (cs.roomCode && cs.status === 'waiting') {
            const rosterHtml = (cs.roomPlayers || []).map((pl) => {
                const colMeta = DAWNBREAK_COOP_SLOT_COLORS[pl.color] || DAWNBREAK_COOP_SLOT_COLORS.gold;
                const teamLabel = cs.mode === 'clash_2v2' ? (pl.team === 'ember' ? ' · 🔥 Ember' : ' · ☀️ Dawn') : '';
                return `<div class="kdb-lobby-player">
                    <span><i class="kdb-color-dot" style="background:${colMeta.css}"></i> <strong>${escapeHtml(pl.displayName)}</strong>${teamLabel}${pl.isHost ? ' 👑' : ''}</span>
                    <span>${pl.ready ? '✅ Ready' : '⏳ Waiting'}</span>
                </div>`;
            }).join('');
            panel.innerHTML = `
                <div class="kdb-lobby-card" role="dialog" aria-modal="true" aria-label="Dawnbreak Squad Room">
                    <div class="kdb-lobby-head">
                        <div>
                            <span class="kdb-eyebrow">Day ${this.layout.day} · ${cs.mode === 'clash_2v2' ? '⚔️ 2v2 Partner Clash' : '🔥 Campfire · Co-Op (2–4P)'}</span>
                            <h3>${escapeHtml(this.dayDef.title)}</h3>
                        </div>
                        <button type="button" class="kdb-btn-ghost" data-kdb-leave-coop="1">Leave</button>
                    </div>
                    <div class="kdb-lobby-room-code">
                        <span>🤝 Live Party Squad Connected (${(cs.roomPlayers || []).length} ready)</span>
                    </div>
                    ${challengeBannerHtml}
                    <div class="kdb-lobby-roster">${rosterHtml}</div>
                    <div class="kdb-lobby-actions">
                        <button type="button" class="kdb-btn-secondary" data-kdb-toggle-ready="1">✅ Ready Up</button>
                        <button type="button" class="kdb-btn-chip" data-kdb-squad-chat-toggle="1">💬 Squad</button>
                        ${cs.isHost ? '<button type="button" class="kdb-btn-primary" data-kdb-start-coop="1">▶ Start Squad Run</button>' : '<span class="kdb-lobby-wait">Waiting for host to start...</span>'}
                    </div>
                    <button type="button" class="kdb-btn-ghost" data-kdb-exit="1">← Back to Dawnbreak Map</button>
                </div>
            `;
            panel.hidden = false;
            return;
        }

        const isClash = cs.selectedMode === 'clash_2v2';
        panel.innerHTML = `
            <div class="kdb-lobby-card" role="dialog" aria-modal="true" aria-label="Choose Dawnbreak Mode">
                <div class="kdb-lobby-head">
                    <div>
                        <span class="kdb-eyebrow">🌅 Day ${this.layout.day} · ${escapeHtml(this.layout.biomeLabel)}</span>
                        <h3>${escapeHtml(this.dayDef.title)}</h3>
                    </div>
                </div>
                <button type="button" class="kdb-btn-primary kdb-btn-solo" data-kdb-play-solo="1">▶ Play Solo</button>
                <div class="kdb-lobby-divider" style="display:flex;align-items:center;justify-content:center;gap:6px;">
  <span>🔥 CAMPFIRE <small style="opacity:.82;font-weight:600;">(Co-Op)</small></span>
  <button type="button" class="kdb-btn-chip" data-kdb-campfire-explainer="1" aria-label="What is a Campfire?" title="What is a Campfire?" style="padding:2px 8px;min-height:24px;font-weight:800;">?</button>
</div>
<div class="kdb-campfire-explainer" data-kdb-campfire-explainer-box="1" hidden style="background:#FFFDF7;border:1px solid #F3D9A4;border-radius:12px;padding:10px 12px;margin:6px 0 8px;font-size:12px;line-height:1.45;color:#1F2937;text-align:left;">
  <strong>What is a Campfire?</strong> Informal fellowship &amp; co-op play groups (create up to 3, join up to 15). Once a Campfire gathers actively in real life, leaders can convert it into a permanent official <strong>Fire Circle</strong>!
</div>
                <div class="kdb-lobby-modes">
                    <button type="button" class="kdb-mode-btn${!isClash ? ' is-active' : ''}" data-kdb-coop-mode="coop">🔥 Campfire · Co-Op (2–4P)</button>
                    <button type="button" class="kdb-mode-btn${isClash ? ' is-active' : ''}" data-kdb-coop-mode="clash_2v2">⚔️ 2v2 Partner Clash</button>
                </div>
                <button type="button" class="kdb-btn-primary" data-kdb-open-party-room="1" data-kdb-open-online-lobby="1" style="width:100%;">🤝 Play with Friends (Party Room)</button>
<button type="button" class="kdb-btn-chip" data-kdb-open-campfires="1" style="width:100%;margin-top:6px;">🔥 Create / Manage My Campfires</button>
                <div class="kdb-lobby-btn-row">
                    <button type="button" class="kdb-btn-secondary" data-kdb-quick-match="1" style="width:100%;">⚡ Quick Match</button>
                </div>
                <div class="kdb-lobby-join-row">
                    <input type="text" class="kdb-lobby-code-input" data-kdb-challenge-code="1" maxlength="4" placeholder="BEAT" aria-label="Optional 4-letter Squad Challenge Code" />
                    <button type="button" class="kdb-btn-chip" data-kdb-load-challenge="1">🏆 Beat Campfire Challenge</button>
                </div>
                ${challengeBannerHtml}
                <button type="button" class="kdb-btn-ghost" data-kdb-exit="1">← Back to Dawnbreak Map</button>
            </div>
        `;
        panel.hidden = false;
    }

    _connectCoopWs(onOpenAction = null) {
        if (this.disposed || typeof WebSocket !== 'function' || typeof window === 'undefined' || !window.location) return;
        const cs = this.coopState;
        if (cs.ws && cs.ws.readyState === 1) {
            if (typeof onOpenAction === 'function') onOpenAction();
            return;
        }
        try {
            if (cs.ws) { try { cs.ws.close(); } catch (_e) {} cs.ws = null; }
            const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            const wsUrl = `${proto}//${window.location.host}${DAWNBREAK_COOP_WS_PATH}`;
            const ws = new WebSocket(wsUrl);
            cs.ws = ws;
            cs.status = 'connecting';
            ws.addEventListener('open', () => {
                if (this.disposed || cs.ws !== ws) return;
                cs.connected = true;
                cs.reconnecting = false;
                this._setReconnectPill(false);
                if (cs.pingTimer) clearInterval(cs.pingTimer);
                cs.pingTimer = setInterval(() => {
                    if (this.disposed || !cs.connected) return;
                    cs.lastPingSentAt = Date.now();
                    this._sendCoopWs({ type: 'ping', clientTs: cs.lastPingSentAt });
                }, 4000);
                cs.lastPingSentAt = Date.now();
                this._sendCoopWs({ type: 'ping', clientTs: cs.lastPingSentAt });
                if (typeof onOpenAction === 'function') onOpenAction();
            });
            ws.addEventListener('message', (ev) => {
                if (this.disposed) return;
                try {
                    const msg = JSON.parse(ev.data);
                    this._handleCoopWsMessage(msg);
                } catch (_err) {}
            });
            ws.addEventListener('close', () => {
                if (cs.ws === ws) cs.ws = null;
                cs.connected = false;
                if (cs.pingTimer) { clearInterval(cs.pingTimer); cs.pingTimer = null; }
                if (!this.disposed && cs.active) {
                    cs.reconnecting = true;
                    this._setReconnectPill(true);
                    const rejoinCode = cs.roomCode;
                    cs.reconnectTimer = setTimeout(() => {
                        if (this.disposed || !cs.active) return;
                        this._connectCoopWs(() => {
                            if (rejoinCode) this._sendCoopWs({ type: 'join_room', code: rejoinCode });
                        });
                    }, 2200);
                }
            });
            ws.addEventListener('error', () => {});
        } catch (_err) {
            this.showToast('⚠️ Unable to reach live squad server right now.', 2.4);
        }
    }

    _sendCoopWs(payload) {
        const ws = this.coopState && this.coopState.ws;
        if (!ws || ws.readyState !== 1) return false;
        try {
            ws.send(JSON.stringify(payload));
            return true;
        } catch (_err) {
            return false;
        }
    }

    _setReconnectPill(visible) {
        if (!this.overlayEl) return;
        const pill = this.overlayEl.querySelector('[data-kdb-reconnect-pill="1"]');
        if (pill) pill.hidden = !visible;
    }

    _handleCoopWsMessage(msg) {
        if (!msg || typeof msg !== 'object') return;
        const cs = this.coopState;
        const t = msg.type;
        if (t === 'welcome') {
            cs.selfActorKey = msg.actorKey || cs.selfActorKey;
            if (msg.squadChatEligibility) cs.squadChatEligibility = msg.squadChatEligibility;
            return;
        }
        if (t === 'pong') {
            const sent = Number(msg.clientTs) || cs.lastPingSentAt || Date.now();
            this.updatePingMs(Math.max(1, Date.now() - sent));
            return;
        }
        if (t === 'error') {
            if (msg.eligibility) {
                cs.squadChatEligibility = msg.eligibility;
                if (cs.squadChatOpen) this._renderSquadChatDrawer();
            }
            this.showToast(`⚠️ ${msg.error || msg.code || 'Squad notice'}`, 2.4);
            return;
        }
        if (t === 'room_joined' || t === 'room_state') {
            const room = msg.room;
            if (!room) return;
            cs.roomCode = room.code;
            cs.mode = room.mode === 'clash_2v2' ? 'clash_2v2' : 'coop';
            cs.status = room.status || 'waiting';
            cs.roomPlayers = Array.isArray(room.players) ? room.players : [];
            if (msg.selfActorKey) cs.selfActorKey = msg.selfActorKey;
            if (msg.selfColor) cs.selfColor = msg.selfColor;
            if (msg.selfTeam) cs.selfTeam = msg.selfTeam;
            if (msg.squadChatEligibility) cs.squadChatEligibility = msg.squadChatEligibility;
            cs.isHost = room.hostActorKey === cs.selfActorKey;
            if (room.scores) cs.scores = { ...cs.scores, ...room.scores };

            if (cs.active) {
                const keep = new Set();
                for (let i = 0; i < cs.roomPlayers.length; i += 1) {
                    const pl = cs.roomPlayers[i];
                    if (pl.actorKey === cs.selfActorKey) continue;
                    keep.add(pl.actorKey);
                    this.upsertRemoteTeammate(pl);
                }
                for (const ak of Array.from(cs.remotePeers.keys())) {
                    if (!keep.has(ak)) this.removeRemoteTeammate(ak);
                }
            }
            if (cs.status === 'running' && !cs.active) {
                cs.partyAutoStart = false;
                const peers = cs.roomPlayers.filter((p) => p && p.actorKey !== cs.selfActorKey);
                this.activateCoopMode({
                    mode: room.mode || cs.mode,
                    roomCode: room.code || cs.roomCode,
                    selfActorKey: cs.selfActorKey,
                    selfColor: cs.selfColor,
                    selfTeam: cs.selfTeam,
                    peers
                });
                return;
            }
            if (cs.partyAutoStart && cs.status === 'waiting' && !cs.active && cs.isHost && cs.roomPlayers.length >= 2) {
                cs.partyAutoStart = false;
                this._sendCoopWs({ type: 'start_run' });
            }
            if (this.lobbyOpen) this._renderLobbyPanel();
            if (cs.squadChatOpen) this._renderSquadChatDrawer();
            this._refreshCoopHudDom();
            return;
        }
        if (t === 'run_started') {
            const room = msg.room || {};
            const peers = Array.isArray(room.players)
                ? room.players.filter((p) => p.actorKey !== cs.selfActorKey)
                : [];
            this.activateCoopMode({
                mode: room.mode || cs.mode,
                roomCode: room.code || cs.roomCode,
                selfActorKey: cs.selfActorKey,
                selfColor: cs.selfColor,
                selfTeam: cs.selfTeam,
                peers
            });
            return;
        }
        if (t === 'player_pos') {
            if (msg.actorKey && msg.actorKey !== cs.selfActorKey) {
                this.upsertRemoteTeammate(msg);
            }
            return;
        }
        if (t === 'plate_state' && msg.team === cs.selfTeam) {
            cs.platesOccupied = Number(msg.occupiedCount) || 0;
            cs.platesRequired = Math.max(1, Number(msg.requiredCount) || 1);
            if (msg.unlocked && !cs.platesUnlocked) {
                cs.platesUnlocked = true;
                this.showToast('🎉 All-Hands Gate Unlocked! No one left behind!', 2.4);
            }
            this._refreshCoopHudDom();
            return;
        }
        if (t === 'tether_state' && msg.team === cs.selfTeam) {
            if (msg.actorKey !== cs.selfActorKey) {
                cs.tetherPos = { x: Number(msg.x) || cs.tetherPos.x, y: Number(msg.y) || cs.tetherPos.y, z: Number(msg.z) || cs.tetherPos.z };
                cs.tetherCarrying = Boolean(msg.carrying);
                cs.tetherStretched = Boolean(msg.stretched);
            }
            this._refreshCoopHudDom();
            return;
        }
        if (t === 'relay_state' && msg.team === cs.selfTeam) {
            if (Array.isArray(msg.ignitedColors)) {
                cs.relaysIgnited = new Set(msg.ignitedColors);
            }
            if (msg.allIgnited && !cs.relaysUnlocked) {
                cs.relaysUnlocked = true;
                this.showToast('🌟 All Color Relay Beacons Ignited!', 2.4);
            }
            this._refreshCoopHudDom();
            return;
        }
        if (t === 'pulse_opened' && msg.team === cs.selfTeam) {
            if (cs.pulseSync && cs.pulseSync.stepIndex === msg.stepIndex) {
                cs.pulseSync.deadlineTs = Number(msg.deadlineTs) || cs.pulseSync.deadlineTs;
                if (Array.isArray(msg.participants)) cs.pulseSync.participants = msg.participants;
                if (Array.isArray(msg.lockedActorKeys)) cs.pulseSync.lockedKeys = new Set(msg.lockedActorKeys);
                this._refreshCoopPulseBarDom();
            }
            return;
        }
        if (t === 'pulse_lock_update' && msg.team === cs.selfTeam) {
            if (cs.pulseSync && Array.isArray(msg.lockedActorKeys)) {
                cs.pulseSync.lockedKeys = new Set(msg.lockedActorKeys);
                this._refreshCoopPulseBarDom();
            }
            return;
        }
        if (t === 'pulse_resolved') {
            if (msg.scores) cs.scores = { ...cs.scores, ...msg.scores };
            if (msg.team === cs.selfTeam && cs.pulseSync) {
                cs.pulseSync.syncBonus = Number(msg.syncBonus) || 0;
                cs.pulseSync.resolved = true;
                this._stopCoopPulseTimer();
                if (cs.pulseSync.syncBonus > 0) {
                    this.showToast(`🎉 +${cs.pulseSync.syncBonus} Team Sync Bonus!`, 2.4);
                }
                this._refreshCoopPulseBarDom();
            }
            this._refreshCoopHudDom();
            return;
        }
        if (t === 'preset_cheer') {
            if (msg.actorKey !== cs.selfActorKey && msg.cheer) {
                this.showToast(`📣 ${msg.displayName || 'Crew'}: ${msg.cheer}`, 2.2);
            }
            return;
        }
        if (t === 'tactical_callout') {
            if (msg.actorKey !== cs.selfActorKey && msg.callout) {
                this.showToast(`⚡ ${msg.displayName || 'Crew'}: ${msg.callout}`, 2.4);
                if (typeof triggerControlFeedback === 'function') triggerControlFeedback('interact');
            }
            return;
        }
        if (t === 'squad_chat') {
            cs.chatMessages.push({
                id: msg.id || String(Date.now()),
                actorKey: msg.actorKey || '',
                displayName: msg.displayName || 'Crew',
                color: msg.color || 'gold',
                text: msg.text || '',
                serverTs: msg.serverTs || Date.now()
            });
            if (cs.chatMessages.length > 30) cs.chatMessages.splice(0, cs.chatMessages.length - 30);
            if (!cs.squadChatMuted) {
                if (cs.squadChatOpen) {
                    this._renderSquadChatDrawer();
                } else if (msg.actorKey !== cs.selfActorKey) {
                    this.showToast(`💬 ${msg.displayName || 'Crew'}: ${msg.text || ''}`, 2.4);
                }
            }
        }
    }

    async _loadSquadChallenge(rawCode) {
        const code = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
        if (code.length !== 4) {
            this.showToast('Enter a valid 4-letter Squad Challenge Code.', 2.0);
            return null;
        }
        if (typeof fetch !== 'function') return null;
        try {
            const res = await fetch(`/api/koinonia/public/season/${SEASON_SLUG}/squad-challenges/${encodeURIComponent(code)}`, {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok || !data.record) {
                this.showToast(`⚠️ ${(data && data.error) || 'Squad challenge not found.'}`, 2.4);
                return null;
            }
            this.coopState.challengeCode = data.record.challengeCode;
            this.coopState.challengeRecord = data.record;
            this.showToast(`🏆 Loaded Target Campfire ${data.record.challengeCode}: ${data.record.squadPulseScore} pts!`, 2.4);
            this._renderLobbyPanel();
            this._refreshCoopHudDom();
            return data.record;
        } catch (_err) {
            this.showToast('⚠️ Could not load Squad Challenge Code.', 2.2);
            return null;
        }
    }

    async _createAndCopySquadChallenge() {
        if (typeof fetch !== 'function') return null;
        const cs = this.coopState;
        const tk = cs.selfTeam || 'squad';
        const teamScore = (cs.scores && cs.scores[tk]) || { pulseScore: this.dayPulsePoints };
        const squadPulseScore = Math.max(Number(teamScore.pulseScore) || 0, this.dayPulsePoints || 0);
        const elapsedMs = Math.max(4500, Math.round(this.elapsedSec * 1000) || (Date.now() - this.startedAtMs));
        const teamPeers = this._getSameTeamPeers();
        const memberNames = [
            String(this.displayName || 'Friend').slice(0, 8),
            ...teamPeers.map((p) => String(p.displayName || 'Crew').slice(0, 8))
        ].slice(0, 4);
        try {
            const res = await fetch(`/api/koinonia/public/season/${SEASON_SLUG}/squad-challenges`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({
                    dayNumber: this.layout.day,
                    elapsedMs,
                    squadPulseScore,
                    teamSize: Math.max(1, Math.min(4, memberNames.length)),
                    mode: cs.mode === 'clash_2v2' ? 'clash_2v2' : 'coop',
                    memberNames
                })
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok || !data.challengeCode) {
                this.showToast(`⚠️ ${(data && data.error) || 'Could not create challenge code.'}`, 2.4);
                return null;
            }
            cs.lastCreatedChallengeCode = data.challengeCode;
            if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                navigator.clipboard.writeText(data.challengeCode).catch(() => {});
            }
            this.showToast(`📋 Squad Challenge Code ${data.challengeCode} copied!`, 2.6);
            this._renderCompletionModal(null);
            return data.challengeCode;
        } catch (_err) {
            this.showToast('⚠️ Could not create Squad Challenge Code.', 2.2);
            return null;
        }
    }

    _cleanupCoopResources() {
        const cs = this.coopState;
        if (!cs) return;
        this._stopCoopPulseTimer();
        if (cs.pingTimer) { clearInterval(cs.pingTimer); cs.pingTimer = null; }
        if (cs.reconnectTimer) { clearTimeout(cs.reconnectTimer); cs.reconnectTimer = null; }
        if (cs.ws) {
            try { cs.ws.close(); } catch (_e) {}
            cs.ws = null;
        }
        cs.connected = false;
        cs.reconnecting = false;
        cs.active = false;
        cs.chatMessages = [];
        cs.squadChatOpen = false;
        for (const ak of Array.from(cs.remotePeers.keys())) {
            this.removeRemoteTeammate(ak);
        }
        cs.remotePeers.clear();
        this._disposeCoopObstacles();
    }

    close() {
        const cb = this.onClose;
        this.dispose();
        if (cb) {
            try { cb(); } catch (_err) {}
        }
    }

    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        this.running = false;
        this._liveLoopActive = false;
        this.pausedByPrompt = false;
        this.pausedByLobby = false;
        this.lobbyOpen = false;
        this.pendingCompleteAfterPrompt = false;
        this._cleanupCoopResources();
        if (this.buildShowcase) {
            this.buildShowcase.active = false;
            this.buildShowcase.awaitingFinish = false;
            this.buildShowcase.keepExploring = false;
        }
        if (this._respawnPadMesh) {
            if (this.scene && typeof this.scene.remove === 'function') { try { this.scene.remove(this._respawnPadMesh); } catch (_e) {} }
            if (this._respawnPadMesh.geometry && typeof this._respawnPadMesh.geometry.dispose === 'function') { try { this._respawnPadMesh.geometry.dispose(); } catch (_e) {} }
            if (this._respawnPadMesh.material && typeof this._respawnPadMesh.material.dispose === 'function') { try { this._respawnPadMesh.material.dispose(); } catch (_e) {} }
            this._respawnPadMesh = null;
        }
        if (this.islandDogsHandle && typeof this.islandDogsHandle.dispose === 'function') {
            try { this.islandDogsHandle.dispose(); } catch (_e) {}
            this.islandDogsHandle = null;
        }
        for (const extraMesh of [this.palmBranchesMesh, this.palmUpperCrownsMesh, this.palmCoconutsMesh, this.palmRootGrassMesh]) {
            if (extraMesh) {
                if (this.scene && typeof this.scene.remove === 'function') { try { this.scene.remove(extraMesh); } catch (_e) {} }
                if (extraMesh.geometry && typeof extraMesh.geometry.dispose === 'function') { try { extraMesh.geometry.dispose(); } catch (_e) {} }
            }
        }
        this.palmBranchesMesh = null;
        this.palmUpperCrownsMesh = null;
        this.palmCoconutsMesh = null;
        this.palmRootGrassMesh = null;
        if (this.buildProjectHandle && typeof this.buildProjectHandle.dispose === 'function') {
            try { this.buildProjectHandle.dispose(); } catch (_e) {}
            this.buildProjectHandle = null;
        }
        for (let i = 0; i < this.materialPickups.length; i += 1) {
            const mp = this.materialPickups[i];
            if (mp && mp.mesh && this.scene && typeof this.scene.remove === 'function') {
                try { this.scene.remove(mp.mesh); } catch (_e) {}
            }
        }
        this.materialPickups = [];
        this.carriedMaterialMesh = null;
        this.citadelSkylineGroup = null;
        for (let i = 0; i < this.capizLanternHandles.length; i += 1) {
            if (this.capizLanternHandles[i] && typeof this.capizLanternHandles[i].dispose === 'function') {
                try { this.capizLanternHandles[i].dispose(); } catch (_e) {}
            }
        }
        this.capizLanternHandles = [];
        this.resetJoystick();
        if (this.rafId && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        for (let i = 0; i < this._joyCleanupFns.length; i += 1) {
            try { this._joyCleanupFns[i](); } catch (_err) {}
        }
        this._joyCleanupFns = [];
        this._joyEl = null;
        this._joyKnobEl = null;
        if (typeof window !== 'undefined') {
            if (this.boundKeyDown) window.removeEventListener('keydown', this.boundKeyDown);
            if (this.boundKeyUp) window.removeEventListener('keyup', this.boundKeyUp);
            if (this.boundResize) window.removeEventListener('resize', this.boundResize);
        }
        if (this.liveRoomSync && typeof this.liveRoomSync.dispose === 'function') {
            try { this.liveRoomSync.dispose(); } catch (_err) {}
            this.liveRoomSync = null;
        }
        if (this.cameraRig && typeof this.cameraRig.dispose === 'function') {
            try { this.cameraRig.dispose(); } catch (_err) {}
            this.cameraRig = null;
        }
        if (this.playerAvatar && typeof this.playerAvatar.dispose === 'function') {
            try { this.playerAvatar.dispose(); } catch (_err) {}
            this.playerAvatar = null;
        }
        if (this.lightingHandle && typeof this.lightingHandle.dispose === 'function') {
            try { this.lightingHandle.dispose(); } catch (_err) {}
            this.lightingHandle = null;
        }
        if (this.citadelLightingHandle && typeof this.citadelLightingHandle.dispose === 'function') {
            try { this.citadelLightingHandle.dispose(); } catch (_err) {}
            this.citadelLightingHandle = null;
        }
        if (this.torchClusterHandle && typeof this.torchClusterHandle.dispose === 'function') {
            try { this.torchClusterHandle.dispose(); } catch (_err) {}
            this.torchClusterHandle = null;
        }
        if (this.waterfallSetPiece && typeof this.waterfallSetPiece.dispose === 'function') {
            try { this.waterfallSetPiece.dispose(); } catch (_err) {}
            this.waterfallSetPiece = null;
        }
        if (this.lighthouseHandle && typeof this.lighthouseHandle.dispose === 'function') {
            try { this.lighthouseHandle.dispose(); } catch (_err) {}
            this.lighthouseHandle = null;
        }
        if (this.bellSanctuaryHandle && typeof this.bellSanctuaryHandle.dispose === 'function') {
            try { this.bellSanctuaryHandle.dispose(); } catch (_err) {}
            this.bellSanctuaryHandle = null;
        }
        if (this.sunspireSanctuaryHandle && typeof this.sunspireSanctuaryHandle.dispose === 'function') {
            try { this.sunspireSanctuaryHandle.dispose(); } catch (_err) {}
            this.sunspireSanctuaryHandle = null;
        }
        if (this.soaringBirdsHandle && typeof this.soaringBirdsHandle.dispose === 'function') {
            try { this.soaringBirdsHandle.dispose(); } catch (_err) {}
            this.soaringBirdsHandle = null;
        }
        if (this.storybookPolishHandle && typeof this.storybookPolishHandle.dispose === 'function') {
            try { this.storybookPolishHandle.dispose(); } catch (_err) {}
            this.storybookPolishHandle = null;
        }
        if (this.storybookMaps && typeof this.storybookMaps.dispose === 'function') {
            try { this.storybookMaps.dispose(); } catch (_err) {}
            this.storybookMaps = null;
        }
        if (this.pbrTextureSet && typeof this.pbrTextureSet.dispose === 'function') {
            try { this.pbrTextureSet.dispose(); } catch (_err) {}
            this.pbrTextureSet = null;
        }
        this.dynamicPlatforms = [];
        this.windGustZones = [];
        this.bouncePads = [];
        this.windBoostRings = [];
        this.sluiceGateSwitch = null;
        if (this.scenicBase && typeof this.scenicBase.dispose === 'function') {
            try { this.scenicBase.dispose(); } catch (_err) {}
            this.scenicBase = null;
            this.horizonHandle = null;
        } else if (this.horizonHandle && typeof this.horizonHandle.dispose === 'function') {
            try { this.horizonHandle.dispose(); } catch (_err) {}
            this.horizonHandle = null;
        }
        if (this.overlayEl) {
            if (this.boundClick) this.overlayEl.removeEventListener('click', this.boundClick);
            if (this.boundActionPtrDown) this.overlayEl.removeEventListener('pointerdown', this.boundActionPtrDown);
            this.overlayEl.remove();
            this.overlayEl = null;
        }
        this._miniMapCanvas = null;
        if (this.scene && typeof this.scene.traverse === 'function') {
            this.scene.traverse((obj) => {
                if (obj && obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
                if (obj && obj.material) {
                    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                    for (let i = 0; i < mats.length; i += 1) {
                        if (mats[i] && typeof mats[i].dispose === 'function') mats[i].dispose();
                    }
                }
            });
        }
        if (this.renderer) {
            if (typeof this.renderer.dispose === 'function') this.renderer.dispose();
            if (typeof this.renderer.forceContextLoss === 'function') {
                try { this.renderer.forceContextLoss(); } catch (_err) {}
            }
            this.renderer = null;
        }
        this.scene = null;
        this.camera = null;
    }
}

let activeEngine = null;

export const KoinoniaDawnbreak3D = {
    open(opts = {}) {
        if (activeEngine) {
            activeEngine.dispose();
            activeEngine = null;
        }
        activeEngine = new DawnbreakMissionEngine({
            ...opts,
            onClose: () => {
                activeEngine = null;
                if (typeof opts.onClose === 'function') opts.onClose();
            }
        });
        activeEngine.mountDom();
        if (activeEngine.overlayEl && typeof activeEngine.overlayEl.addEventListener === 'function') {
            activeEngine.overlayEl.addEventListener('click', (ev) => {
                const t = ev && ev.target && typeof ev.target.closest === 'function' ? ev.target : null;
                if (!t) return;
                if (t.closest('[data-kdb-campfire-explainer]')) {
                    const box = activeEngine.overlayEl.querySelector('[data-kdb-campfire-explainer-box="1"]');
                    if (box) box.hidden = !box.hidden;
                    return;
                }
                if (t.closest('[data-kdb-open-campfires]')) {
                    activeEngine.close();
                    if (typeof window !== 'undefined' && window.EmberHaven3D && typeof window.EmberHaven3D.openCampfiresUI === 'function') {
                        window.EmberHaven3D.openCampfiresUI();
                    } else if (typeof window !== 'undefined' && window.KoinoniaCampfiresUI && typeof window.KoinoniaCampfiresUI.open === 'function') {
                        window.KoinoniaCampfiresUI.open();
                    }
                }
            });
        }
        const rawAutoRoomCode = opts && (opts.autoJoinRoomCode || opts.joinRoomCode);
        if (rawAutoRoomCode && typeof activeEngine._connectCoopWs === 'function') {
            const internalCode = String(rawAutoRoomCode).trim().toUpperCase();
            if (opts.coopMode) activeEngine.coopState.selectedMode = opts.coopMode === 'clash_2v2' ? 'clash_2v2' : 'coop';
            if (opts.skipPreGameLobby) {
                activeEngine.coopState.lobbyOpen = false;
                activeEngine.coopState.preGameWaiting = false;
            }
            activeEngine.coopState.partyAutoStart = Boolean(opts.skipPreGameLobby);
            if (activeEngine.liveRoomSync && typeof activeEngine.liveRoomSync.dispose === 'function') {
                try { activeEngine.liveRoomSync.dispose(); } catch (_e) {}
                activeEngine.liveRoomSync = null;
            }
            activeEngine._connectCoopWs(() => {
                activeEngine._sendCoopWs({
                    type: 'create_room',
                    mode: activeEngine.coopState.selectedMode || 'coop',
                    dayNumber: activeEngine.layout.day,
                    roomCode: internalCode
                });
            });
        }
        return activeEngine;
    },
    close() {
        if (activeEngine) {
            activeEngine.close();
            activeEngine = null;
        }
    },
    DawnbreakMissionEngine,
    DAWNBREAK_COOP_WS_PATH,
    DAWNBREAK_COOP_PRESET_CHEERS,
    DAWNBREAK_TACTICAL_CALLOUTS,
    DAWNBREAK_COOP_SLOT_COLORS,
    DAWNBREAK_TETHER_MAX_SPREAD,
    BIOME_META,
    SKY_PHASE_PALETTES,
    SERVANT_ROLE_META,
    WEEK1_DAY_VARIANTS,
    WEEK1_STEP_PROMPT_BANKS,
    WEEK2_DAY_VARIANTS,
    WEEK2_STEP_PROMPT_BANKS,
    WEEK3_DAY_VARIANTS,
    WEEK3_STEP_PROMPT_BANKS,
    WEEK4_DAY_VARIANTS,
    WEEK4_STEP_PROMPT_BANKS,
    DAWNBREAK_BUILD_PROJECTS: typeof DAWNBREAK_BUILD_PROJECTS !== 'undefined' ? DAWNBREAK_BUILD_PROJECTS : null,
    resolveBiomeForDay,
    resolveMoodPalette,
    sampleBiomeGroundY,
    buildDawnbreakMissionLayout
};

if (typeof window !== 'undefined') {
    window.KoinoniaDawnbreak3D = KoinoniaDawnbreak3D;
}

export default KoinoniaDawnbreak3D;
