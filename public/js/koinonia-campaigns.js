/* ==========================================================================
   FOG Portal v193 — Multi-Chapter Koinonia Campaigns ("The Harbor Crew Chronicles")
   public/js/koinonia-campaigns.js

   Reuses window.KoinoniaObbyCore (koinonia-obby-core.js), window.KoinoniaScenicHorizon,
   window.KoinoniaAvatar & window.KoinoniaMobileControls cleanly — zero redundant 3D boilerplate.
   - 4 Distinct Playable Chapters (different biome, layout & mechanic per chapter):
       1. The Newcomer's Pier       — Open-Plaza Exploration · Light 3 Welcome Braziers
       2. Across the Choppy Strait  — Playable Sailboat Supply Run · 6 Coastal Supply Buoys
       3. The Lantern Library       — Elevated Rooftop Courtyard · 3 Study Lantern Terraces
       4. One Harbor, One Light     — Grand Switchback Cliff Ascent · Twin Beacons & Lighthouse
   - Overlay .kcp-overlay (z-index: 13382), solid #FFFFFF iOS-scrollable cards (zero blur),
     built-in ❓ Goal guide & − / + / 🔭 zoom via KoinoniaObbyCore, zero free text, zero PII.
   ========================================================================== */

import { KoinoniaObbyEngine, formatSpeedrunMs } from './koinonia-obby-core.js?v=212';
import { createMainMapCameraRig, resolveActivePlayerAvatarConfig, resolveActivePlayerDisplayName } from './koinonia-main-map-rig.js?v=212';

const OVERLAY_ID = 'koinoniaCampaignsOverlay';

export const CAMPAIGN_CHAPTER_DEFS = Object.freeze([
    {
        chapterNum: 1,
        slug: 'newcomers-pier',
        title: "The Newcomer's Pier",
        subtitle: 'Open-Plaza Exploration · Friendship & Hospitality',
        theme: 'Friendship & Hospitality',
        mode: 'plaza',
        summitFormat: 'courtyard-explorer',
        icon: '🏮',
        accentHex: '#EA580C',
        skyTop: '#0EA5E9',
        fogColor: '#BAE6FD',
        oceanColor: '#0284C7',
        oceanEmissive: '#0369A1',
        islandColor: '#92400E',
        sunHex: '#FEF08A',
        goldTargetMs: 42000,
        silverTargetMs: 70000,
        goalLabel: 'Light 3 Welcome Braziers & Signal the Bonfire Table',
        storyIntro: 'A shy first-time visitor just stepped off the ferry at Harbor Pier. Walk the sunlit coastal plaza, light all 3 Welcome Braziers around the docks, and bring the warm lantern signal to the central Bonfire Table so nobody stands alone.',
        storyChoices: [
            { key: 'greet_first', label: 'Walk over and introduce yourself first' },
            { key: 'save_seat', label: 'Save a spot at the Bonfire Table' },
            { key: 'team_tour', label: 'Offer a quick harbor tour together' }
        ],
        universalTakeaway: 'One small welcome can turn a nervous first step into a lasting friendship. Showing hospitality makes every community warmer.',
        guide: {
            title: "🏮 Chapter 1 — The Newcomer's Pier",
            goal: 'Explore the sunlit coastal harbor docks, light all 3 Welcome Braziers, and walk across the raised bridge to the Bonfire Table!',
            steps: [
                'Move with the left thumbstick (or WASD / Arrow keys) and tap JUMP (Space) or DASH (Shift) between docks.',
                'Step up to all 3 glowing Welcome Braziers on the West Ferry Dock, East Welcome Arch, and North Timber Pier.',
                'Once all 3 Braziers glow, cross the golden pier bridge to the central Bonfire Table!'
            ],
            tip: 'Use − / + / 🔭 (or 2-finger pinch) to zoom out and spot all 3 Welcome Braziers around the sunlit harbor.'
        }
    },
    {
        chapterNum: 2,
        slug: 'choppy-strait',
        title: 'Across the Choppy Strait',
        subtitle: 'Playable Sailboat Supply Run · Family & Showing Up',
        theme: 'Family & Showing Up',
        mode: 'sailboat',
        summitFormat: 'sail-regatta',
        icon: '⛵',
        accentHex: '#0284C7',
        skyTop: '#0369A1',
        fogColor: '#7DD3FC',
        oceanColor: '#0284C7',
        oceanEmissive: '#0C4A6E',
        islandColor: '#475569',
        sunHex: '#FDBA74',
        goldTargetMs: 45000,
        silverTargetMs: 75000,
        goalLabel: 'Steer Through 6 Coastal Supply Buoys to the Harbor Arch',
        storyIntro: 'Evening winds are picking up across the cove, and families on the far dock need their harbor parcels before sunset. Board the wooden sailboat, ride the waves cleanly through 6 Coastal Supply Buoys, and glide under the Village Harbor Arch!',
        storyChoices: [
            { key: 'help_home', label: 'Help out at home without being asked' },
            { key: 'check_in', label: 'Check in on a sibling or parent today' },
            { key: 'steady_helm', label: 'Stay patient and steady when plans shift' }
        ],
        universalTakeaway: 'Showing up faithfully for the people who count on us — even when the water gets choppy — builds trust that anchors the whole family.',
        guide: {
            title: '⛵ Chapter 2 — Across the Choppy Strait',
            goal: 'Sail your wooden parcel boat through all 6 Coastal Supply Buoys over rolling waves and dock at the Village Harbor Arch!',
            steps: [
                'Steer across the strait using the left thumbstick (or WASD / Arrow keys).',
                'Tap HOP (Space) to hop cleanly over floating drift logs and wave crests.',
                'Tap GUST (Shift) for a brisk tailwind speed burst through Golden Wind Rings!'
            ],
            tip: 'Sail smoothly through every numbered Supply Buoy gate — your sailboat stays safely afloat on the live waves!'
        }
    },
    {
        chapterNum: 3,
        slug: 'lantern-library',
        title: 'The Lantern Library',
        subtitle: 'Elevated Rooftop Courtyard · Studies, Balance & Perseverance',
        theme: 'Studies, Balance & Perseverance',
        mode: 'courtyard',
        summitFormat: 'courtyard-explorer',
        icon: '📚',
        accentHex: '#7C3AED',
        skyTop: '#312E81',
        fogColor: '#6366F1',
        oceanColor: '#1E3A8A',
        oceanEmissive: '#172554',
        islandColor: '#4338CA',
        sunHex: '#FDE047',
        goldTargetMs: 52000,
        silverTargetMs: 85000,
        goalLabel: 'Light 3 Study Lantern Terraces & Reach the Scholar Beacon',
        storyIntro: 'Exams and projects are piling up across the Harbor Crew. Climb the sunlit courtyard awnings and sky-bridges, weave past swirling distraction sweepers, and activate all 3 Study Lantern Terraces to raise the bridge to the Scholar’s Beacon!',
        storyChoices: [
            { key: 'focus_block', label: 'Set one focused study block before gaming' },
            { key: 'study_buddy', label: 'Encourage a friend who feels overwhelmed' },
            { key: 'rest_rhythm', label: 'Keep a healthy balance of study and rest' }
        ],
        universalTakeaway: 'Steady, balanced habits beat last-minute panic. When you keep your focus and cheer your friends on, big goals become climbable one terrace at a time.',
        guide: {
            title: '📚 Chapter 3 — The Lantern Library',
            goal: 'Climb the rooftop awnings & moving sky-bridges, light all 3 Study Lantern Terraces, and reach the Scholar’s Beacon!',
            steps: [
                'Bounce off emerald awnings (JUMP / Space) and time your step across moving sky-bridges.',
                'Hop cleanly over swirling distraction sweepers on the elevated Study Terraces.',
                'Light all 3 Study Lanterns (West Reading Terrace, East Focus Roof, North Library Arch) to raise the golden bridge to the Scholar’s Beacon!'
            ],
            tip: 'Use DASH (Shift) mid-jump for smooth rooftop landings and − / + / 🔭 to scout the upper terraces.'
        }
    },
    {
        chapterNum: 4,
        slug: 'one-harbor-one-light',
        title: 'One Harbor, One Light',
        subtitle: 'Grand Ascending Switchback Finale · Teamwork & Fellowship',
        theme: 'Teamwork & Fellowship',
        mode: 'alpine',
        summitFormat: 'alpine-zigzag',
        icon: '🗼',
        accentHex: '#D97706',
        skyTop: '#0C4A6E',
        fogColor: '#38BDF8',
        oceanColor: '#0284C7',
        oceanEmissive: '#0369A1',
        islandColor: '#1E293B',
        sunHex: '#FEF08A',
        goldTargetMs: 60000,
        silverTargetMs: 95000,
        goalLabel: 'Switch Twin Harbor Beacons & Reach the Grand Lighthouse',
        storyIntro: 'Every pier, strait, and rooftop leads here! Ride geyser bounce pads and brave brisk coastal gusts up the multi-tier switchback cliffs, flip the Twin Harbor Beacon switches, and ignite the Grand Island Lighthouse together!',
        storyChoices: [
            { key: 'invite_crew', label: 'Invite a friend to play or visit in person' },
            { key: 'serve_joyfully', label: 'Pitch in joyfully with the team' },
            { key: 'shine_steady', label: 'Keep lifting others up all week long' }
        ],
        universalTakeaway: 'No single spark lights the whole harbor alone — when friends bring their different strengths together, the entire coast glows bright.',
        guide: {
            title: '🗼 Chapter 4 — One Harbor, One Light',
            goal: 'Climb the multi-tier switchback cliffs, light both Twin Harbor Beacons, and reach the Grand Island Lighthouse!',
            steps: [
                'Ascend the switchback cliffs using moving bridges and emerald Geyser Bounce Pads.',
                'Lean slightly into coastal Wind Gust Corridors so you stay centered on the stone ledges.',
                'Flip both Twin Harbor Beacons along the ascent to raise the Grand Lighthouse Skybridge and finish the Chronicles!'
            ],
            tip: 'Checkpoints save your progress at every switchback terrace — keep climbing steady!'
        }
    }
]);

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getChapterDef(chapterNum) {
    const n = Math.floor(Number(chapterNum)) || 1;
    return CAMPAIGN_CHAPTER_DEFS.find((c) => c.chapterNum === n) || CAMPAIGN_CHAPTER_DEFS[0];
}

/**
 * Builds a distinct 3D playable course definition for KoinoniaObbyEngine for Chapters 1–4.
 * Guarantees wide solid start platform (topY = 0.50, spawn y = 0.52) with zero instant falls.
 */
export function buildCampaignChapterCourseDef(chapterNum) {
    const ch = getChapterDef(chapterNum);
    const obstacles = [];
    const addPlatform = (p) => obstacles.push(p);
    const addCheckpoint = (cp) => obstacles.push({ type: 'checkpoint', color: '#F59E0B', ...cp });

    let goalPad = null;
    let actExtra = { summitFormat: ch.summitFormat };

    if (ch.chapterNum === 1) {
        // CHAPTER 1: Open-Plaza Sunlit Coastal Village & 3 Welcome Braziers
        addPlatform({ id: 'ch1_plaza', type: 'solid', x: 0, y: 0, z: 0, w: 18.0, h: 1.0, d: 18.0, color: '#D97706', label: 'HARBOR PLAZA' });
        obstacles.push(
            { id: 'ch1_fountain', type: 'scenic_prop', propKind: 'fountain', x: 0, y: 0.5, z: -4.2 },
            { id: 'ch1_pine1', type: 'scenic_prop', propKind: 'pine', x: -7.5, y: 0.5, z: 6.2 },
            { id: 'ch1_pine2', type: 'scenic_prop', propKind: 'pine', x: 7.5, y: 0.5, z: 6.2 }
        );

        // West Ferry Dock -> Welcome Brazier #1
        addPlatform({ id: 'ch1_w1', type: 'solid', x: -12.6, y: 0.2, z: -1.0, w: 7.6, h: 0.9, d: 5.8, color: '#B45309' });
        addPlatform({ id: 'ch1_w2', type: 'solid', x: -19.2, y: 0.4, z: -5.0, w: 6.8, h: 0.9, d: 6.8, color: '#EA580C', label: 'FERRY DOCK' });
        obstacles.push({ id: 'ch1_brazier_1', type: 'lantern_switch', x: -19.2, y: 0.85, z: -5.0, label: 'FERRY BRAZIER' });
        addCheckpoint({ id: 'ch1_cp1', x: -16.5, y: 0.85, z: -3.2, label: 'CP 1/3' });

        // East Welcome Arch -> Welcome Brazier #2
        addPlatform({ id: 'ch1_e1', type: 'solid', x: 12.6, y: 0.2, z: -1.0, w: 7.6, h: 0.9, d: 5.8, color: '#B45309' });
        addPlatform({ id: 'ch1_e2', type: 'solid', x: 19.2, y: 0.4, z: -5.0, w: 6.8, h: 0.9, d: 6.8, color: '#EA580C', label: 'WELCOME ARCH' });
        obstacles.push({ id: 'ch1_brazier_2', type: 'lantern_switch', x: 19.2, y: 0.85, z: -5.0, label: 'ARCH BRAZIER' });
        addCheckpoint({ id: 'ch1_cp2', x: 16.5, y: 0.85, z: -3.2, label: 'CP 2/3' });

        // North Timber Pier -> Welcome Brazier #3
        addPlatform({ id: 'ch1_n1', type: 'solid', x: 0, y: 0.3, z: -13.0, w: 6.4, h: 0.9, d: 8.6, color: '#B45309' });
        addPlatform({ id: 'ch1_n2', type: 'solid', x: 0, y: 0.6, z: -20.6, w: 7.2, h: 0.9, d: 6.6, color: '#F59E0B', label: 'TIMBER PIER' });
        obstacles.push({ id: 'ch1_brazier_3', type: 'lantern_switch', x: 0, y: 1.05, z: -20.6, label: 'PIER BRAZIER' });
        addCheckpoint({ id: 'ch1_cp3', x: 0, y: 1.05, z: -18.2, label: 'CP 3/3' });

        // Bonus Friendship Gem on scenic side pier
        addPlatform({ id: 'ch1_gem_pad', type: 'solid', x: 11.2, y: 0.5, z: -14.2, w: 3.6, h: 0.7, d: 3.6, color: '#FDE047' });
        obstacles.push({ id: 'ch1_bonus_gem', type: 'hidden_sprite', x: 11.2, y: 1.7, z: -14.2 });

        // Raised Golden Pier Bridge -> Central Bonfire Table!
        addPlatform({ id: 'ch1_br1', type: 'solid', isSpireBridge: true, x: 0, y: 1.0, z: -27.2, w: 4.8, h: 0.7, d: 6.8, color: '#FDE047' });
        goalPad = { id: 'goal_pad', type: 'solid', x: 0, y: 1.2, z: -34.2, w: 7.8, h: 1.0, d: 7.8, color: '#FEF08A', label: 'BONFIRE TABLE' };
        addPlatform(goalPad);
    } else if (ch.chapterNum === 2) {
        // CHAPTER 2: Playable Sailboat Supply Run Over Live Waves -> 6 Supply Buoys
        actExtra = {
            summitFormat: 'sail-regatta',
            waterBaseY: 0.50,
            waveAmplitude: 0.30
        };
        addPlatform({ id: 'ch2_start', type: 'solid', x: 0, y: 0, z: 0, w: 7.2, h: 1.0, d: 7.2, color: '#0284C7', label: 'SUPPLY DOCK' });

        // Scenic coastal rocks & parcel docks framing the strait
        const islets = [
            { id: 'ch2_i1', x: -13.0, y: 0.3, z: -14.0, w: 5.4, h: 2.6, d: 5.4, color: '#64748B' },
            { id: 'ch2_i2', x: 16.0, y: 0.4, z: -32.0, w: 6.0, h: 3.0, d: 6.0, color: '#475569' },
            { id: 'ch2_i3', x: -18.0, y: 0.5, z: -56.0, w: 5.8, h: 3.2, d: 5.8, color: '#475569' },
            { id: 'ch2_i4', x: 18.0, y: 0.4, z: -76.0, w: 5.4, h: 2.8, d: 5.4, color: '#64748B' }
        ];
        for (let i = 0; i < islets.length; i += 1) addPlatform({ type: 'solid', ...islets[i] });
        obstacles.push(
            { id: 'ch2_arch', type: 'scenic_prop', propKind: 'rock_arch', x: -10.0, y: 0.2, z: -36.0 },
            { id: 'ch2_crane', type: 'scenic_prop', propKind: 'harbor_crane', x: 14.0, y: 0.6, z: -60.0 }
        );

        const buoySpecs = [
            { id: 'c2_b1', cpId: 'cp1', x: -6.0, z: -18.0, rotY: 0.22, label: 'BUOY 1/6' },
            { id: 'c2_b2', cpId: 'cp2', x: -10.0, z: -36.0, rotY: -0.18, label: 'BUOY 2/6' },
            { id: 'c2_b3', cpId: 'cp3', x: 6.0, z: -50.0, rotY: -0.4, label: 'BUOY 3/6' },
            { id: 'c2_b4', cpId: 'cp4', x: 12.0, z: -68.0, rotY: 0.15, label: 'BUOY 4/6' },
            { id: 'c2_b5', cpId: 'cp5', x: -4.0, z: -84.0, rotY: 0.32, label: 'BUOY 5/6' },
            { id: 'c2_b6', cpId: null, x: 0.0, z: -96.0, rotY: 0.0, label: 'BUOY 6/6' }
        ];
        for (let i = 0; i < buoySpecs.length; i += 1) {
            const b = buoySpecs[i];
            obstacles.push({ id: b.id, type: 'buoy_gate', x: b.x, y: 0.5, z: b.z, width: 9.8, rotY: b.rotY, label: b.label });
            if (b.cpId) addCheckpoint({ id: b.cpId, x: b.x, y: 0.6, z: b.z, label: `CP ${i + 1}/5` });
        }

        obstacles.push(
            { id: 'ch2_wr1', type: 'wind_ring', x: -3.0, y: 0.5, z: -10.0, rotY: 0.2 },
            { id: 'ch2_wr2', type: 'wind_ring', x: 0.0, y: 0.5, z: -43.0, rotY: -0.35 },
            { id: 'ch2_wr3', type: 'wind_ring', x: 4.0, y: 0.5, z: -76.0, rotY: 0.3 },
            { id: 'ch2_log1', type: 'reef_hazard', hazardKind: 'log', x: -4.0, y: 0.5, z: -28.0, radius: 1.4 },
            { id: 'ch2_reef1', type: 'reef_hazard', hazardKind: 'reef', x: 10.0, y: 0.5, z: -58.0, radius: 1.5 },
            { id: 'ch2_gem', type: 'hidden_sprite', x: -16.0, y: 1.8, z: -38.0 }
        );

        goalPad = { id: 'goal_pad', type: 'solid', x: 0, y: 0.2, z: -106.0, w: 9.0, h: 1.2, d: 7.6, color: '#38BDF8', label: 'VILLAGE HARBOR ARCH' };
        addPlatform(goalPad);
    } else if (ch.chapterNum === 3) {
        // CHAPTER 3: The Lantern Library — Rooftop Awnings, Moving Sky-Bridges, Sweepers & 3 Study Lanterns
        addPlatform({ id: 'ch3_start', type: 'solid', x: 0, y: 0, z: 0, w: 14.0, h: 1.0, d: 14.0, color: '#4338CA', label: 'LIBRARY COURTYARD' });
        obstacles.push({ id: 'ch3_fountain', type: 'scenic_prop', propKind: 'fountain', x: 0, y: 0.5, z: -3.6 });

        // Terrace 1: West Reading Terrace
        addPlatform({ id: 'ch3_w1', type: 'bounce', x: -9.8, y: 0.4, z: -2.0, w: 4.2, h: 0.7, d: 4.2, color: '#14B8A6', launchVy: 14.8, label: 'AWNING' });
        addPlatform({ id: 'ch3_w2', type: 'solid', x: -16.4, y: 2.2, z: -5.4, w: 5.8, h: 0.8, d: 5.8, color: '#6366F1' });
        addCheckpoint({ id: 'ch3_cp1', x: -16.4, y: 2.6, z: -3.4, label: 'CP 1/3' });
        addPlatform({ id: 'ch3_w3', type: 'solid', x: -21.0, y: 3.0, z: -12.0, w: 6.4, h: 0.9, d: 6.4, color: '#7C3AED', label: 'STUDY TERRACE 1' });
        obstacles.push({ id: 'ch3_lt1', type: 'lantern_switch', x: -21.0, y: 3.45, z: -12.0, label: 'STUDY LANTERN 1' });

        // Terrace 2: East Focus Roof (moving sky-bridge + distraction sweeper)
        addPlatform({ id: 'ch3_e1', type: 'moving', x: 10.6, y: 0.9, z: -2.0, w: 4.4, h: 0.7, d: 4.4, color: '#EC4899', axis: 'z', amp: 2.0, speed: 1.25 });
        addPlatform({ id: 'ch3_e2', type: 'solid', x: 18.2, y: 1.9, z: -6.2, w: 6.2, h: 0.8, d: 6.2, color: '#8B5CF6' });
        obstacles.push({ id: 'ch3_sw1', type: 'sweeper', x: 18.2, y: 2.95, z: -6.2, length: 4.2, radius: 0.3, speed: 1.55, color: '#FB923C' });
        addPlatform({ id: 'ch3_e3', type: 'solid', x: 21.0, y: 2.9, z: -13.4, w: 6.4, h: 0.9, d: 6.4, color: '#9333EA', label: 'STUDY TERRACE 2' });
        obstacles.push({ id: 'ch3_lt2', type: 'lantern_switch', x: 21.0, y: 3.35, z: -13.4, label: 'STUDY LANTERN 2' });
        addCheckpoint({ id: 'ch3_cp2', x: 21.0, y: 3.35, z: -11.2, label: 'CP 2/3' });

        // Terrace 3: North Library Arch
        addPlatform({ id: 'ch3_n1', type: 'solid', x: 0, y: 1.0, z: -11.8, w: 4.8, h: 0.7, d: 4.8, color: '#6366F1' });
        addPlatform({ id: 'ch3_n2', type: 'bounce', x: 0, y: 1.5, z: -18.2, w: 4.0, h: 0.7, d: 4.0, color: '#14B8A6', launchVy: 15.2, label: 'SKY AWNING' });
        addPlatform({ id: 'ch3_n3', type: 'solid', x: 0, y: 3.6, z: -25.4, w: 6.8, h: 0.9, d: 6.4, color: '#6D28D9', label: 'STUDY TERRACE 3' });
        obstacles.push({ id: 'ch3_lt3', type: 'lantern_switch', x: 0, y: 4.05, z: -25.4, label: 'STUDY LANTERN 3' });
        addCheckpoint({ id: 'ch3_cp3', x: 0, y: 4.05, z: -23.0, label: 'CP 3/3' });

        // Bonus Focus Gem
        addPlatform({ id: 'ch3_gem_pad', type: 'solid', x: -11.5, y: 3.0, z: -21.0, w: 3.4, h: 0.6, d: 3.4, color: '#FDE047' });
        obstacles.push({ id: 'ch3_gem', type: 'hidden_sprite', x: -11.5, y: 4.2, z: -21.0 });

        // Raised Scholar's Skybridge -> Scholar Beacon
        addPlatform({ id: 'ch3_br1', type: 'solid', isSpireBridge: true, x: 0, y: 4.6, z: -32.2, w: 4.4, h: 0.65, d: 5.0, color: '#FDE047' });
        addPlatform({ id: 'ch3_br2', type: 'solid', isSpireBridge: true, x: 0, y: 5.7, z: -38.2, w: 4.4, h: 0.65, d: 5.0, color: '#FBBF24' });
        goalPad = { id: 'goal_pad', type: 'solid', x: 0, y: 6.8, z: -45.2, w: 7.4, h: 1.0, d: 7.4, color: '#FDE047', label: 'SCHOLAR BEACON' };
        addPlatform(goalPad);
    } else {
        // CHAPTER 4: One Harbor, One Light — Multi-Tier Switchback Finale, Wind Gusts, Geysers & Twin Harbor Beacons!
        addPlatform({ id: 'ch4_start', type: 'solid', x: 0, y: 0, z: 0, w: 7.6, h: 1.0, d: 7.6, color: '#D97706', label: 'BASE CAMP' });
        obstacles.push(
            { id: 'ch4_pine1', type: 'scenic_prop', propKind: 'pine', x: -5.8, y: 0.4, z: -6.5 },
            { id: 'ch4_crag1', type: 'scenic_prop', propKind: 'crag', x: 6.5, y: -0.8, z: -20.0, radius: 3.2, h: 9.5, color: '#475569' },
            { id: 'ch4_wf1', type: 'scenic_prop', propKind: 'waterfall', x: 18.0, y: -2.0, z: -28.0, w: 3.2, h: 15.0 }
        );

        // Tier 1: East Switchback -> Beacon Switch #1
        addPlatform({ id: 'ch4_1', type: 'solid', x: 0, y: 0.6, z: -7.0, w: 4.4, h: 0.7, d: 4.4, color: '#EA580C' });
        addPlatform({ id: 'ch4_2', type: 'moving', x: 6.2, y: 1.3, z: -12.4, w: 4.2, h: 0.7, d: 4.2, color: '#0EA5E9', axis: 'z', amp: 2.0, speed: 1.25 });
        addPlatform({ id: 'ch4_b1_pad', type: 'solid', x: 12.6, y: 2.0, z: -17.8, w: 6.0, h: 0.9, d: 6.0, color: '#F59E0B', label: 'EAST BEACON' });
        obstacles.push({ id: 'ch4_beacon_1', type: 'lantern_switch', x: 12.6, y: 2.45, z: -17.8, label: 'HARBOR BEACON 1' });
        addCheckpoint({ id: 'ch4_cp1', x: 12.6, y: 2.45, z: -15.6, label: 'CP 1/3' });

        // Tier 2: Coastal Wind Gust Straight + Geyser Ascent
        obstacles.push({ id: 'ch4_wind1', type: 'wind_zone', x: 12.6, y: 2.6, z: -26.4, w: 8.5, d: 12.0, forceX: -2.0, forceZ: 0, label: 'SEA BREEZE' });
        addPlatform({ id: 'ch4_3', type: 'solid', x: 12.6, y: 2.6, z: -24.8, w: 4.2, h: 0.7, d: 4.4, color: '#EA580C' });
        addPlatform({ id: 'ch4_4', type: 'bounce', x: 11.4, y: 3.0, z: -31.2, w: 4.2, h: 0.7, d: 4.2, color: '#22C55E', launchVy: 16.2, label: 'GEYSER' });
        addPlatform({ id: 'ch4_cp2_pad', type: 'solid', x: 5.4, y: 6.0, z: -36.8, w: 5.6, h: 0.8, d: 5.6, color: '#F59E0B' });
        addCheckpoint({ id: 'ch4_cp2', x: 5.4, y: 6.4, z: -36.8, label: 'CP 2/3' });

        // Tier 3: West Cliff -> Beacon Switch #2 + Bonus Gem
        addPlatform({ id: 'ch4_5', type: 'crumbling', x: -1.6, y: 6.5, z: -38.4, w: 4.0, h: 0.7, d: 4.2, color: '#F97316' });
        addPlatform({ id: 'ch4_b2_pad', type: 'solid', x: -8.6, y: 7.0, z: -40.2, w: 6.2, h: 0.9, d: 6.2, color: '#F59E0B', label: 'WEST BEACON' });
        obstacles.push({ id: 'ch4_beacon_2', type: 'lantern_switch', x: -8.6, y: 7.45, z: -40.2, label: 'HARBOR BEACON 2' });
        addCheckpoint({ id: 'ch4_cp3', x: -8.6, y: 7.45, z: -38.0, label: 'CP 3/3' });
        addPlatform({ id: 'ch4_gem_pad', type: 'solid', x: -15.2, y: 7.4, z: -44.2, w: 3.4, h: 0.6, d: 3.4, color: '#FDE047' });
        obstacles.push({ id: 'ch4_gem', type: 'hidden_sprite', x: -15.2, y: 8.6, z: -44.2 });

        // Tier 4: Twin Beacon Skybridge -> Grand Island Lighthouse Finale!
        addPlatform({ id: 'ch4_6', type: 'bounce', x: -8.6, y: 7.4, z: -47.0, w: 4.2, h: 0.7, d: 4.2, color: '#22C55E', launchVy: 16.5, label: 'SUMMIT GEYSER' });
        addPlatform({ id: 'ch4_br1', type: 'solid', isSpireBridge: true, x: -3.2, y: 10.4, z: -53.2, w: 4.6, h: 0.7, d: 5.2, color: '#FDE047' });
        goalPad = { id: 'goal_pad', type: 'solid', x: 3.4, y: 11.2, z: -58.8, w: 7.6, h: 1.0, d: 7.6, color: '#FEF08A', label: 'GRAND LIGHTHOUSE' };
        addPlatform(goalPad);
    }

    obstacles.push({
        id: `campaign_ch${ch.chapterNum}_goal`,
        type: 'goal_table',
        x: goalPad.x,
        y: goalPad.y + 0.85,
        z: goalPad.z - 0.6,
        w: 4.0,
        h: 0.75,
        d: 4.0,
        seekersRequired: 0,
        label: ch.chapterNum === 1 ? 'BONFIRE TABLE' : (ch.chapterNum === 2 ? 'HARBOR ARCH' : (ch.chapterNum === 3 ? 'SCHOLAR BEACON' : 'GRAND LIGHTHOUSE'))
    });

    return {
        id: `campaign-harbor-crew-ch${ch.chapterNum}`,
        campaignSlug: 'harbor-crew',
        chapterNum: ch.chapterNum,
        summitFormat: ch.summitFormat,
        icon: ch.icon,
        title: `Ch. ${ch.chapterNum}: ${ch.title}`,
        subtitle: ch.subtitle,
        modeLabel: `Chapter ${ch.chapterNum} of 4`,
        goalLabel: ch.goalLabel,
        meterLabel: ch.chapterNum === 2 ? 'Buoys' : 'Lanterns',
        durationLabel: ch.subtitle,
        briefingIntro: ch.storyIntro,
        briefingTip: ch.guide.tip,
        guide: ch.guide,
        sessionNumber: 0,
        mode: 'campaign',
        skipBriefing: true,
        suppressBuiltInSummary: true,
        meterType: 'checkpoints',
        goldTargetMs: ch.goldTargetMs,
        silverTargetMs: ch.silverTargetMs,
        acts: [
            {
                actNum: 1,
                ...actExtra,
                title: ch.title,
                subtitle: ch.subtitle,
                objective: ch.goalLabel,
                skyTop: ch.skyTop,
                fogColor: ch.fogColor,
                fogDensity: 0.0042,
                oceanColor: ch.oceanColor,
                oceanEmissive: ch.oceanEmissive,
                islandColor: ch.islandColor,
                sunHex: ch.sunHex,
                fallY: -10,
                spawn: { x: 0, y: 0.52, z: 0 },
                obstacles
            }
        ]
    };
}

export const KoinoniaCampaigns = {
    isOpenFlag: false,
    overlayEl: null,
    opts: {},
    state: {
        view: 'hub', // 'hub' | 'playing' | 'result'
        selectedChapter: 1,
        overview: null,
        loading: false,
        errorMsg: '',
        toastMsg: '',
        lastResult: null,
        selectedChoice: null
    },
    boundClick: null,
    boundKey: null,

    isOpen() {
        return Boolean(this.isOpenFlag || (KoinoniaObbyEngine && KoinoniaObbyEngine.isOpen && KoinoniaObbyEngine.isOpen()));
    },

    open(options = {}) {
        this.opts = (options && typeof options === 'object') ? { ...options } : {};
        this.isOpenFlag = true;
        this.state.view = 'hub';
        this.state.errorMsg = '';
        this.state.toastMsg = '';
        this.state.lastResult = null;
        this.state.selectedChoice = null;
        if (options.chapterNum) {
            this.state.selectedChapter = Math.max(1, Math.min(4, Math.floor(Number(options.chapterNum)) || 1));
        }
        this.ensureOverlay();
        this.render();
        void this.fetchOverview();
    },

    close() {
        if (KoinoniaObbyEngine && KoinoniaObbyEngine.isOpen && KoinoniaObbyEngine.isOpen()) {
            KoinoniaObbyEngine.close();
        }
        this.isOpenFlag = false;
        this.unbindListeners();
        if (this.overlayEl && this.overlayEl.parentNode) {
            this.overlayEl.parentNode.removeChild(this.overlayEl);
        }
        this.overlayEl = null;
        if (this.opts && typeof this.opts.onClose === 'function') {
            this.opts.onClose();
        }
    },

    ensureOverlay() {
        if (this.overlayEl && this.overlayEl.parentNode === document.body) {
            this.overlayEl.hidden = false;
            this.overlayEl.style.display = 'flex';
            this.overlayEl.style.zIndex = '13382';
            return;
        }
        const existing = document.getElementById(OVERLAY_ID);
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        const el = document.createElement('div');
        el.id = OVERLAY_ID;
        el.className = 'kcp-overlay';
        el.style.zIndex = '13382';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-label', 'Koinonia Campaigns — The Harbor Crew Chronicles');
        document.body.appendChild(el);
        this.overlayEl = el;
        this.bindListeners();
    },

    unbindListeners() {
        if (this.overlayEl && this.boundClick) {
            this.overlayEl.removeEventListener('click', this.boundClick);
        }
        if (this.boundKey) window.removeEventListener('keydown', this.boundKey);
        this.boundClick = null;
        this.boundKey = null;
    },

    bindListeners() {
        this.unbindListeners();
        this.boundClick = (ev) => {
            const target = ev.target;
            if (!target || typeof target.closest !== 'function') return;
            if (target.closest('[data-kcp-back-play-hub]')) {
                const cb = this.opts && typeof this.opts.onReturnPlayHub === 'function' ? this.opts.onReturnPlayHub : null;
                this.close();
                if (cb) cb();
                return;
            }
            if (target.closest('[data-kcp-close]')) {
                this.close();
                return;
            }
            const chBtn = target.closest('[data-kcp-select-chapter]');
            if (chBtn) {
                const n = Number(chBtn.getAttribute('data-kcp-select-chapter')) || 1;
                this.state.selectedChapter = n;
                this.state.errorMsg = '';
                this.render();
                return;
            }
            const playBtn = target.closest('[data-kcp-play-chapter]');
            if (playBtn) {
                const n = Number(playBtn.getAttribute('data-kcp-play-chapter')) || this.state.selectedChapter;
                this.launchChapter(n);
                return;
            }
            const choiceBtn = target.closest('[data-kcp-story-choice]');
            if (choiceBtn) {
                this.state.selectedChoice = choiceBtn.getAttribute('data-kcp-story-choice');
                void this.persistSelectedChoice();
                this.render();
                return;
            }
            if (target.closest('[data-kcp-back-hub]')) {
                this.state.view = 'hub';
                this.render();
                return;
            }
            if (target.closest('[data-kcp-share-postcard]')) {
                void this.shareCampaignPostcard();
                return;
            }
            if (target.closest('[data-kcp-guest-register]')) {
                if (typeof window !== 'undefined' && window.location && typeof window.location.assign === 'function') {
                    window.location.assign('/play/join?return=/play');
                }
            }
        };
        this.overlayEl.addEventListener('click', this.boundClick);
        this.boundKey = (e) => {
            if (!this.isOpenFlag) return;
            if (e.key === 'Escape' && this.state.view !== 'playing') {
                this.close();
            }
        };
        window.addEventListener('keydown', this.boundKey);
    },

    async fetchOverview() {
        this.state.loading = true;
        this.render();
        try {
            const res = await fetch('/api/koinonia/public/campaigns', {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = res.ok ? await res.json().catch(() => null) : null;
            if (data && data.ok) {
                this.state.overview = data;
                // Default selection to highest unlocked chapter if current isn't unlocked
                const unlockedList = (data.chapters || []).filter((c) => c.unlocked);
                const curOk = unlockedList.some((c) => c.chapterNum === this.state.selectedChapter);
                if (!curOk && unlockedList.length > 0) {
                    this.state.selectedChapter = unlockedList[unlockedList.length - 1].chapterNum;
                }
            }
        } catch (_err) {}
        this.state.loading = false;
        if (this.state.view === 'hub') this.render();
    },

    getChapterState(num) {
        const list = this.state.overview && Array.isArray(this.state.overview.chapters)
            ? this.state.overview.chapters
            : null;
        const fromApi = list ? list.find((c) => Number(c.chapterNum) === Number(num)) : null;
        if (fromApi) return fromApi;
        const local = getChapterDef(num);
        return {
            ...local,
            unlocked: num === 1,
            completed: false,
            bestMs: null,
            medal: null,
            storyChoice: null
        };
    },

    launchChapter(chapterNum) {
        const chState = this.getChapterState(chapterNum);
        if (!chState.unlocked) {
            this.state.errorMsg = `Complete Chapter ${chapterNum - 1} first to unlock Chapter ${chapterNum}!`;
            this.render();
            return false;
        }
        const courseDef = buildCampaignChapterCourseDef(chapterNum);
        this.state.selectedChapter = chapterNum;
        this.state.view = 'playing';
        this.state.errorMsg = '';
        if (this.overlayEl) this.overlayEl.hidden = true;

        const rawAv = (this.opts && (this.opts.avatar || this.opts.avatarConfig)) || null;
        const activeAvatar = typeof resolveActivePlayerAvatarConfig === 'function' ? resolveActivePlayerAvatarConfig(rawAv) : (rawAv || {});
        const activeDisplayName = typeof resolveActivePlayerDisplayName === 'function' ? resolveActivePlayerDisplayName(this.opts && this.opts.displayName) : ((this.opts && this.opts.displayName) || 'Friend');
        const opened = KoinoniaObbyEngine.open(courseDef, {
            graphicsMode: this.opts.graphicsMode || 'standard',
            avatar: activeAvatar,
            avatarConfig: activeAvatar,
            displayName: activeDisplayName,
            muted: Boolean(this.opts.muted),
            skipBriefing: true,
            onComplete: async (run) => {
                const elapsedMs = Math.max(8000, Math.round(Number(run && run.elapsedMs) || 8000));
                await this.handleChapterComplete(chapterNum, elapsedMs, Number(run && run.fallsCount) || 0);
            },
            onClose: () => {
                if (!this.isOpenFlag) return;
                if (this.overlayEl) this.overlayEl.hidden = false;
                if (this.state.view === 'playing') {
                    this.state.view = 'hub';
                }
                this.render();
            }
        });

        if (!opened) {
            if (this.overlayEl) this.overlayEl.hidden = false;
            this.state.view = 'hub';
            this.state.errorMsg = '3D Campaign canvas could not initialize on this device. Try Eco mode or refresh.';
            this.render();
            return false;
        }
        return true;
    },

    async handleChapterComplete(chapterNum, elapsedMs, fallsCount = 0) {
        const chDef = getChapterDef(chapterNum);
        let serverRes = null;
        try {
            const res = await fetch('/api/koinonia/public/campaigns/complete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({
                    chapterNum,
                    elapsedMs,
                    storyChoice: this.state.selectedChoice || undefined
                })
            });
            if (res.ok) serverRes = await res.json().catch(() => null);
        } catch (_err) {}

        if (serverRes && serverRes.overview) {
            this.state.overview = serverRes.overview;
        }
        const fallbackMedal = elapsedMs <= chDef.goldTargetMs ? 'gold' : (elapsedMs <= chDef.silverTargetMs ? 'silver' : 'bronze');
        this.state.lastResult = {
            chapterNum,
            elapsedMs,
            fallsCount,
            medal: (serverRes && serverRes.medal) || fallbackMedal,
            lanternsAdded: (serverRes && serverRes.lanternsAdded) || 15,
            unlockedNextChapter: (serverRes && serverRes.unlockedNextChapter) || (chapterNum < 4 ? chapterNum + 1 : null),
            universalTakeaway: (serverRes && serverRes.universalTakeaway) || chDef.universalTakeaway,
            memberFaithNote: (serverRes && serverRes.memberFaithNote) || null,
            communityGoal: (serverRes && serverRes.communityGoal) || null
        };
        this.state.view = 'result';
        if (KoinoniaObbyEngine && KoinoniaObbyEngine.isOpen && KoinoniaObbyEngine.isOpen()) {
            KoinoniaObbyEngine.close();
        }
        if (this.overlayEl) this.overlayEl.hidden = false;
        this.render();
        if (this.opts && typeof this.opts.onChapterCompleted === 'function') {
            this.opts.onChapterCompleted(this.state.lastResult);
        }
    },

    async persistSelectedChoice() {
        const res = this.state.lastResult;
        if (!res || !this.state.selectedChoice) return;
        try {
            await fetch('/api/koinonia/public/campaigns/complete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({
                    chapterNum: res.chapterNum,
                    elapsedMs: Math.max(8000, Number(res.elapsedMs) || 12000),
                    storyChoice: this.state.selectedChoice
                })
            });
            this.state.toastMsg = '💛 Story takeaway saved!';
        } catch (_err) {}
    },

    async shareCampaignPostcard() {
        const r = this.state.lastResult;
        if (!r) return;
        const ch = getChapterDef(r.chapterNum);
        const shareUrl = `https://koinonia.fogmin.site/?ref=campaign&ch=${r.chapterNum}`;
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            try {
                await navigator.share({
                    title: `Harbor Crew Chronicles · Ch. ${ch.chapterNum}: ${ch.title}`,
                    text: `I cleared Chapter ${ch.chapterNum} (${ch.title}) in ${formatSpeedrunMs(r.elapsedMs)} (${String(r.medal).toUpperCase()} Medal) on Koinonia Island!`,
                    url: shareUrl
                });
                return;
            } catch (_err) {}
        }
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(shareUrl).catch(() => {});
        }
        this.state.toastMsg = `📸 Campaign Postcard link copied: ${shareUrl}`;
        this.render();
    },

    render() {
        if (!this.overlayEl) return;
        const isGuest = this.opts && this.opts.actorMode === 'guest';

        if (this.state.view === 'result' && this.state.lastResult) {
            const r = this.state.lastResult;
            const ch = getChapterDef(r.chapterNum);
            const medalBadge = r.medal === 'gold' ? '🥇 Gold Chapter Medal' : (r.medal === 'silver' ? '🥈 Silver Chapter Medal' : '🥉 Bronze Chapter Medal');
            const choicesHtml = ch.storyChoices.map((c) => {
                const picked = this.state.selectedChoice === c.key;
                return `<button type="button" class="eh-greet-phrase-btn ${picked ? 'is-selected' : ''}" data-kcp-story-choice="${escapeHtml(c.key)}">${picked ? '✓ ' : ''}${escapeHtml(c.label)}</button>`;
            }).join('');

            const nextBtnHtml = r.unlockedNextChapter
                ? `<button type="button" class="kst-btn kst-btn--primary" data-kcp-play-chapter="${Number(r.unlockedNextChapter)}">Next Chapter (Ch. ${Number(r.unlockedNextChapter)}) →</button>`
                : `<button type="button" class="kst-btn kst-btn--primary" data-kcp-back-hub="1">🏆 View Full Chronicles Map</button>`;

            const memberReflectionHtml = r.memberFaithNote
                ? `<div class="kcp-faith-card"><strong>✝️ Faith Reflection (Torchbearers Member Note)</strong><p>${escapeHtml(r.memberFaithNote)}</p></div>`
                : '';

            this.overlayEl.innerHTML = `
                <div class="kbb-card kcp-card">
                    <div class="kbb-head">
                        <div>
                            <div class="kst-head-nav"><button type="button" class="kst-back-link" data-kcp-back-play-hub="1">← Play Hub</button><span class="kst-eyebrow">Chapter ${ch.chapterNum} Complete</span></div>
                            <h2 class="kst-title">${escapeHtml(ch.icon)} ${escapeHtml(ch.title)}</h2>
                        </div>
                        <button type="button" class="kst-close" data-kcp-close="1" aria-label="Close">✕</button>
                    </div>
                    <div class="kbb-body" data-scrollable="1">
                        <div class="kst-result-hero">
                            <div class="kst-medal-pill">${escapeHtml(medalBadge)}</div>
                            <div class="kst-stats-row">
                                <div class="kst-stat"><span>Clear Time</span><strong>${escapeHtml(formatSpeedrunMs(r.elapsedMs))}</strong></div>
                                <div class="kst-stat"><span>Theme</span><strong>${escapeHtml(ch.theme)}</strong></div>
                                <div class="kst-stat"><span>Island Goal</span><strong>+${Number(r.lanternsAdded) || 15} 🏮</strong></div>
                            </div>
                        </div>
                        <div class="kcp-takeaway-card">
                            <strong>🌟 Story Takeaway</strong>
                            <p>${escapeHtml(r.universalTakeaway)}</p>
                        </div>
                        ${memberReflectionHtml}
                        <div class="kcp-choices-card">
                            <strong>Pick your next real-life step (optional):</strong>
                            <div class="kcp-choices-list">${choicesHtml}</div>
                        </div>
                        ${this.state.toastMsg ? `<div class="kcf-alert kcf-alert--ok">${escapeHtml(this.state.toastMsg)}</div>` : ''}
                        <div class="kst-actions">
                            ${nextBtnHtml}
                            <button type="button" class="kst-btn kst-btn--secondary" data-kcp-share-postcard="1">📸 Share Campaign Postcard</button>
                            <button type="button" class="kst-btn kst-btn--ghost" data-kcp-back-hub="1">📖 Chapter Map</button>
                        </div>
                        ${isGuest ? `
                            <div class="kst-guest-cta">
                                <span>Save your Harbor Crew Chronicles progress across devices!</span>
                                <button type="button" class="kst-link-btn" data-kcp-guest-register="1">Save Progress &amp; Register →</button>
                            </div>
                        ` : ''}
                    </div>
                </div>
            `;
            return;
        }

        // Hub View — 4-Chapter Progression Map
        const selState = this.getChapterState(this.state.selectedChapter);
        const selDef = getChapterDef(this.state.selectedChapter);
        const completedCount = this.state.overview ? Number(this.state.overview.completedCount) || 0 : 0;

        const chapterCardsHtml = CAMPAIGN_CHAPTER_DEFS.map((ch) => {
            const st = this.getChapterState(ch.chapterNum);
            const selected = ch.chapterNum === this.state.selectedChapter;
            const statusPill = st.completed
                ? `<span class="kst-featured-tag">${st.medal === 'gold' ? '🥇' : (st.medal === 'silver' ? '🥈' : '🥉')} ${st.bestMs ? escapeHtml(formatSpeedrunMs(st.bestMs)) : 'Cleared'}</span>`
                : (st.unlocked ? '<span class="kst-featured-tag">Unlocked</span>' : '<span class="kcp-lock-tag">🔒 Complete Ch. ' + (ch.chapterNum - 1) + '</span>');
            return `
                <button type="button" class="kst-course-card ${selected ? 'is-selected' : ''} ${st.unlocked ? '' : 'is-locked'}" data-kcp-select-chapter="${ch.chapterNum}">
                    <div class="kst-course-card__top">
                        <strong>${escapeHtml(ch.icon)} Ch. ${ch.chapterNum}: ${escapeHtml(ch.title)}</strong>
                        ${statusPill}
                    </div>
                    <span class="kst-course-card__sub">${escapeHtml(ch.subtitle)}</span>
                </button>
            `;
        }).join('');

        this.overlayEl.innerHTML = `
            <div class="kbb-card kcp-card">
                <div class="kbb-head">
                    <div>
                        <div class="kst-head-nav"><button type="button" class="kst-back-link" data-kcp-back-play-hub="1">← Play Hub</button><span class="kst-eyebrow">Koinonia Campaigns · ${completedCount}/4</span></div>
                        <h2 class="kst-title">📖 The Harbor Crew Chronicles</h2>
                    </div>
                    <button type="button" class="kst-close" data-kcp-close="1" aria-label="Close">✕</button>
                </div>
                <div class="kbb-body" data-scrollable="1">
                    ${this.state.errorMsg ? `<div class="kcf-alert kcf-alert--err">${escapeHtml(this.state.errorMsg)}</div>` : ''}
                    <div class="kst-courses-grid">${chapterCardsHtml}</div>
                    <div class="eh-goal-banner kcp-intro-box">
                        <div class="eh-goal-banner__head">
                            <strong>${escapeHtml(selDef.icon)} Ch. ${selDef.chapterNum}: ${escapeHtml(selDef.title)}</strong>
                            <span class="eh-mirror-pill">${escapeHtml(selDef.theme)}</span>
                        </div>
                        <small><strong>🎯 Goal:</strong> ${escapeHtml(selDef.goalLabel)}</small>
                        <details class="eh-db-details-fold" style="margin-top:6px;">
                            <summary>Story intro</summary>
                            <p class="kcp-story-intro" style="margin:6px 0 0;">${escapeHtml(selDef.storyIntro)}</p>
                        </details>
                        <div class="kst-actions" style="margin-top:10px;margin-bottom:0;">
                            <button type="button" class="kst-btn kst-btn--primary" data-kcp-play-chapter="${selDef.chapterNum}" ${selState.unlocked ? '' : 'disabled'}>
                                ${selState.unlocked ? `▶ Play Chapter ${selDef.chapterNum}` : `🔒 Complete Ch. ${selDef.chapterNum - 1}`}
                            </button>
                        </div>
                    </div>
                    <div class="eh-blessings-note">💛 Campaign chapters celebrate friendship, family, focus, and teamwork — never a holiness score.</div>
                </div>
            </div>
        `;
    }
};

const exportedApi = {
    open: (...args) => KoinoniaCampaigns.open(...args),
    close: () => KoinoniaCampaigns.close(),
    isOpen: () => KoinoniaCampaigns.isOpen(),
    CAMPAIGN_CHAPTER_DEFS,
    buildCampaignChapterCourseDef
};

if (typeof window !== 'undefined') {
    window.KoinoniaCampaigns = exportedApi;
}

export default exportedApi;
