/* ==========================================================================
   FOG Portal v188 — Koinonia Playable 3D Summit Trials Engine
   public/js/koinonia-summit-trials.js

   Powered by vendored Three.js + window.KoinoniaObbyCore (koinonia-obby-core.js),
   window.KoinoniaAvatar, window.KoinoniaMobileControls & window.KoinoniaScenicHorizon.
   - 3 Distinct Rotating Courses:
       1. sky-ridge-run        — Sky Ridge Run (alpine cliffs, moving bridges, wind straights, bounce ascent)
       2. harbor-crane-gauntlet — Harbor Crane Gauntlet (timber cranes, sweeper beams, crumbling planks)
       3. starlight-spire-climb — Starlight Spire Climb (spiral ascent, vanishing tiles, double air-dash)
   - 3 Difficulty & Mastery Tiers per Course:
       * casual (Bronze): wider platforms, generous checkpoints, steady speeds
       * skilled (Silver): faster moving/crumbling platforms, sweepers active, tight par
       * master (Gold): narrow pro ledges, vanishing tiles + sweepers, Zero-Fall Gold Master Crown!
   - Overlay .kst-overlay (z-index: 13370), portrait & landscape responsive,
     100% delegated data-kst-* listeners, strict escapeHtml(), zero WebGL leaks.
   ========================================================================== */

import { KoinoniaObbyEngine, formatSpeedrunMs } from './koinonia-obby-core.js?v=243';
import { createMainMapCameraRig, resolveActivePlayerAvatarConfig, resolveActivePlayerDisplayName } from './koinonia-main-map-rig.js?v=243';

const OVERLAY_ID = 'koinoniaSummitTrialsOverlay';

export const SUMMIT_TRIALS_COURSES = Object.freeze([
    {
        slug: 'sky-ridge-run',
        summitFormat: 'alpine-zigzag',
        visualTheme: 'storybook-prototype',
        title: 'Sky Ridge Run',
        icon: '⛰️',
        shortTag: 'Alpine Cliff Zig-Zag · Wind Gusts & Geysers',
        description: 'Ascend zig-zagging alpine mountain switchbacks around rocky crags, pine spires, and waterfall mist — ride Geyser Bounce Pads and lean into Wind Gust Corridors to reach the snowy Summit Flag!',
        skyTop: '#0369A1',
        fogColor: '#38BDF8',
        oceanColor: '#0284C7',
        oceanEmissive: '#0369A1',
        islandColor: '#1E3A5F',
        sunHex: '#FEF08A',
        accentHex: '#EA580C',
        palette: { solid: '#D97706', moving: '#0EA5E9', crumble: '#F97316', bounce: '#22C55E', vanish: '#A855F7' }
    },
    {
        slug: 'harbor-crane-gauntlet',
        summitFormat: 'sail-regatta',
        visualTheme: 'storybook-regatta',
        title: 'Harbor Wave Regatta',
        icon: '⛵',
        shortTag: 'Playable Sailboat · 6 Buoy Gates & Live Ocean',
        description: 'Board a wooden sailboat and steer across live rolling ocean waves! Sail a sweeping figure-8 through 6 glowing Coastal Buoy Gates, hit Golden Wind Rings for speed bursts, Wave-Hop drift logs, and dock at the Harbor Lighthouse!',
        skyTop: '#0C4A6E',
        fogColor: '#0EA5E9',
        oceanColor: '#0284C7',
        oceanEmissive: '#0369A1',
        islandColor: '#334155',
        sunHex: '#FDBA74',
        accentHex: '#0284C7',
        palette: { solid: '#0284C7', moving: '#F59E0B', crumble: '#EF4444', bounce: '#10B981', vanish: '#38BDF8' }
    },
    {
        slug: 'starlight-spire-climb',
        summitFormat: 'courtyard-explorer',
        visualTheme: 'storybook-courtyard',
        title: 'Starlight Courtyard',
        icon: '🏮',
        shortTag: 'Open-Map Plaza · Light 3 Sky Lanterns Any Order',
        description: 'Roam a wide Mediterranean twilight plaza in any order! Scale the West Garden Terrace, East Bell Tower Roofs, and North Archway Bridge via Jump Awnings & shortcuts to light all 3 Sky Lantern Switches and raise the Starlight Spire Skybridge!',
        skyTop: '#1E1B4B',
        fogColor: '#4338CA',
        oceanColor: '#1E3A8A',
        oceanEmissive: '#172554',
        islandColor: '#312E81',
        sunHex: '#FDE047',
        accentHex: '#7C3AED',
        palette: { solid: '#7C3AED', moving: '#EC4899', crumble: '#F59E0B', bounce: '#14B8A6', vanish: '#C084FC' }
    }
]);

export const SUMMIT_TIERS = Object.freeze([
    {
        key: 'casual',
        label: 'Bronze · Casual',
        shortLabel: 'Bronze',
        icon: '🥉',
        widthScale: 1.25,
        speedScale: 0.72,
        enableSweepers: false,
        enableVanish: false,
        goldTargetMs: 55000,
        silverTargetMs: 85000,
        subtitle: 'Wider platforms & steady rhythm — great for your first run!'
    },
    {
        key: 'skilled',
        label: 'Silver · Skilled',
        shortLabel: 'Silver',
        icon: '🥈',
        widthScale: 1.0,
        speedScale: 1.0,
        enableSweepers: true,
        enableVanish: false,
        goldTargetMs: 65000,
        silverTargetMs: 95000,
        subtitle: 'Faster bridges, crumbling planks & active sweeper beams.'
    },
    {
        key: 'master',
        label: 'Gold · Master',
        shortLabel: 'Gold',
        icon: '🥇',
        widthScale: 0.78,
        speedScale: 1.24,
        enableSweepers: true,
        enableVanish: true,
        goldTargetMs: 75000,
        silverTargetMs: 110000,
        subtitle: 'Narrow ledges + vanishing tiles. Clear with 0 falls for the Gold Master Crown!'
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

function getCourseMeta(slug) {
    return SUMMIT_TRIALS_COURSES.find((c) => c.slug === slug) || SUMMIT_TRIALS_COURSES[0];
}

function getTierMeta(tierKey) {
    return SUMMIT_TIERS.find((t) => t.key === tierKey) || SUMMIT_TIERS[0];
}

/**
 * Generates a full 5-checkpoint playable 3D course definition for KoinoniaObbyEngine.
 * Uses the EXACT `act.obstacles` schema consumed by koinonia-obby-core.js:
 * solid, moving, crumbling, bounce (launchVy), vanishing (cycleSec/onSec),
 * sweeper, checkpoint, hidden_sprite (bonus gem), and goal_table (seekersRequired: 0).
 *
 * Physics math verification (GRAVITY = -28, BASE_JUMP_VY = 11.4, BASE_MOVE_SPEED = 7.6):
 * - Max normal jump height: 11.4^2 / 56 = 2.32u (we keep normal step rises <= 1.1u).
 * - Normal horizontal jump reach: 7.6 * (2 * 11.4 / 28) = 6.19u edge-to-edge (+3.6u with air-dash).
 * - Bounce launchVy = 16.5 -> max height 4.86u (we keep bounce rises <= 3.3u).
 * - Start platform topY = 0 + 1.0/2 = 0.50; player spawns at y = 0.52 (zero gap, zero instant fall!).
 */
export function buildSummitObbyCourseDef(courseSlug, tierKey = 'casual') {
    const course = getCourseMeta(courseSlug);
    const tier = getTierMeta(tierKey);
    const ws = tier.widthScale;
    const sp = tier.speedScale;
    const pal = course.palette;
    const gapExtra = tier.key === 'master' ? 0.55 : (tier.key === 'skilled' ? 0.25 : 0);

    const obstacles = [];
    const addPlatform = (p) => obstacles.push(p);
    const addCheckpoint = (cp) => obstacles.push({ type: 'checkpoint', color: '#F59E0B', ...cp });
    const addSweeper = (sw) => obstacles.push({ type: 'sweeper', color: '#FB923C', radius: 0.32, ...sw });

    // Generous Start Platform centered at (0, 0, 0), topY = 0.50
    addPlatform({ id: 'start', type: 'solid', x: 0, y: 0, z: 0, w: 6.4, h: 1.0, d: 6.4, color: pal.solid, label: 'START' });

    let goalPad = null;
    let actExtra = {};

    if (course.slug === 'sky-ridge-run') {
        // =====================================================================
        // WORLD 1: ⛰️ SKY RIDGE RUN — Vertical Alpine Cliff Zig-Zag Switchbacks
        // Turns East (+X) -> North (-Z) -> West (-X) -> North (-Z) -> East (+X)
        // =====================================================================
        actExtra = { summitFormat: 'alpine-zigzag' };

        // Scenic Alpine Crags, Pine Spires & Waterfall Mist
        obstacles.push(
            { id: 'sc_pine1', type: 'scenic_prop', propKind: 'pine', x: -5.8, y: 0.4, z: -7.5 },
            { id: 'sc_crag1', type: 'scenic_prop', propKind: 'crag', x: 5.4, y: -1.0, z: -22.5, radius: 3.4, h: 10.5, color: '#475569' },
            { id: 'sc_wf1', type: 'scenic_prop', propKind: 'waterfall', x: 20.5, y: -4.0, z: -26.0, w: 3.2, h: 16.0 },
            { id: 'sc_pine2', type: 'scenic_prop', propKind: 'pine', x: -16.5, y: 4.5, z: -42.0 },
            { id: 'sc_wf2', type: 'scenic_prop', propKind: 'waterfall', x: -16.0, y: 1.5, z: -56.0, w: 3.0, h: 15.0 }
        );

        // Switchback Leg 1 (North -> East around Rocky Crag) -> CP 1
        addPlatform({ id: 'sr1', type: 'solid', x: 0, y: 0.5, z: -(6.6 + gapExtra * 0.4), w: 3.8 * ws, h: 0.7, d: 3.8, color: pal.solid });
        addPlatform({ id: 'sr2', type: 'solid', x: 5.4, y: 1.1, z: -12.2, w: 3.8 * ws, h: 0.7, d: 3.8, color: pal.solid });
        addPlatform({ id: 'sr3', type: 'moving', x: 11.2, y: 1.6, z: -15.4, w: 3.4 * ws, h: 0.7, d: 3.6, color: pal.moving, axis: 'z', amp: 2.2, speed: 1.3 * sp });
        addPlatform({ id: 'cp1_pad', type: 'solid', x: 15.0, y: 2.1, z: -19.5, w: 5.0, h: 0.8, d: 5.0, color: '#F59E0B' });
        addCheckpoint({ id: 'cp1', x: 15.0, y: 2.5, z: -19.5, label: 'CP 1/5' });

        // Switchback Leg 2 (East Ridge Wind Gust Corridor heading North) -> CP 2
        obstacles.push({ id: 'sr_wind1', type: 'wind_zone', x: 15.0, y: 2.6, z: -28.0, w: 8.5, d: 13.0, forceX: -2.4 * sp, forceZ: 0, label: 'WIND GUST' });
        addPlatform({ id: 'sr4', type: 'solid', x: 15.0, y: 2.6, z: -26.2, w: 3.6 * ws, h: 0.7, d: 4.0, color: pal.solid });
        addPlatform({ id: 'sr5', type: 'crumbling', x: 15.0, y: 3.1, z: -32.6, w: 3.4 * ws, h: 0.7, d: 3.8, color: pal.crumble });
        addPlatform({ id: 'cp2_pad', type: 'solid', x: 13.5, y: 3.6, z: -39.2, w: 5.0, h: 0.8, d: 5.0, color: '#F59E0B' });
        addCheckpoint({ id: 'cp2', x: 13.5, y: 4.0, z: -39.2, label: 'CP 2/5' });

        // Switchback Leg 3 (Turn West across Alpine Chasm + Side Bonus Gem) -> CP 3
        addPlatform({ id: 'sr6', type: 'moving', x: 6.4, y: 4.1, z: -40.6, w: 3.4 * ws, h: 0.7, d: 3.6, color: pal.moving, axis: 'x', amp: 2.2, speed: 1.4 * sp });
        addPlatform({ id: 'sr_gem_pad', type: 'solid', x: 0.0, y: 4.5, z: -46.4, w: 3.0, h: 0.6, d: 3.0, color: '#FDE047' });
        obstacles.push({ id: 'sr_bonus_gem', type: 'hidden_sprite', x: 0.0, y: 5.7, z: -46.4 });
        addPlatform({ id: 'sr7', type: tier.enableVanish ? 'vanishing' : 'crumbling', x: -1.2, y: 4.6, z: -40.8, w: 3.4 * ws, h: 0.7, d: 3.8, color: tier.enableVanish ? pal.vanish : pal.crumble, cycleSec: 3.6, onSec: 2.4 });
        addPlatform({ id: 'sr8', type: 'solid', x: -7.8, y: 5.1, z: -41.4, w: 3.6 * ws, h: 0.7, d: 3.8, color: pal.solid });
        addPlatform({ id: 'cp3_pad', type: 'solid', x: -13.6, y: 5.6, z: -42.5, w: 5.0, h: 0.8, d: 5.0, color: '#F59E0B' });
        addCheckpoint({ id: 'cp3', x: -13.6, y: 6.0, z: -42.5, label: 'CP 3/5' });

        // Switchback Leg 4 (Geyser Bounce Ascent heading North + Sweeper Crag) -> CP 4
        addPlatform({ id: 'sr9', type: 'bounce', x: -13.6, y: 5.8, z: -49.0, w: 3.6 * ws, h: 0.7, d: 3.6, color: pal.bounce, launchVy: 16.5, label: 'GEYSER' });
        addPlatform({ id: 'sr10', type: 'solid', x: -12.0, y: 8.8, z: -56.0, w: 4.0 * ws, h: 0.7, d: 4.6, color: pal.solid });
        if (tier.enableSweepers) {
            addSweeper({ id: 'sw1', x: -12.0, y: 9.85, z: -56.0, length: 3.8, speed: 1.75 * sp });
        }
        addPlatform({ id: 'cp4_pad', type: 'solid', x: -10.0, y: 9.3, z: -63.0, w: 5.0, h: 0.8, d: 5.0, color: '#F59E0B' });
        addCheckpoint({ id: 'cp4', x: -10.0, y: 9.7, z: -63.0, label: 'CP 4/5' });

        // Final Switchback Leg 5 (Turn East through Summit Wind + Final Geyser -> Snowy Summit Flag)
        obstacles.push({ id: 'sr_wind2', type: 'wind_zone', x: -2.0, y: 9.8, z: -64.5, w: 12.0, d: 7.5, forceX: 0, forceZ: 2.2 * sp, label: 'SUMMIT WIND' });
        addPlatform({ id: 'sr11', type: 'crumbling', x: -3.2, y: 9.8, z: -64.5, w: 3.4 * ws, h: 0.7, d: 3.6, color: pal.crumble });
        addPlatform({ id: 'sr12', type: 'bounce', x: 3.2, y: 10.1, z: -65.2, w: 3.6 * ws, h: 0.7, d: 3.6, color: pal.bounce, launchVy: 16.5, label: 'SUMMIT GEYSER' });
        goalPad = { id: 'goal_pad', type: 'solid', x: 10.6, y: 13.0, z: -66.5, w: 7.0, h: 1.0, d: 7.0, color: '#F8FAFC' };
        addPlatform(goalPad);
        addCheckpoint({ id: 'cp5', x: 8.4, y: 13.5, z: -66.5, label: 'CP 5/5' });
    } else if (course.slug === 'harbor-crane-gauntlet') {
        // =====================================================================
        // WORLD 2: ⛵ HARBOR WAVE REGATTA — Playable Wooden Sailboat Over Ocean
        // Sweeping figure-8 through 6 Glowing Coastal Buoy Gates + Wind Rings
        // =====================================================================
        const gateWidth = tier.key === 'master' ? 7.2 : (tier.key === 'skilled' ? 8.6 : 10.2);
        const waveAmp = tier.key === 'master' ? 0.50 : (tier.key === 'skilled' ? 0.38 : 0.26);
        actExtra = {
            summitFormat: 'sail-regatta',
            waterBaseY: 0.50,
            waveAmplitude: waveAmp
        };

        // Scenic coastal archipelago islands, rock arches, harbor cranes & sea stacks (also solid dock markers)
        const coastalIslands = [
            { id: 'hc_pier_e', x: 9.5, y: -0.2, z: -6.0, w: 4.5, h: 1.4, d: 6.5, color: '#92400E' },
            { id: 'hc_stack_1', x: 26.0, y: 0.4, z: -22.0, w: 5.5, h: 3.0, d: 5.5, color: '#475569' },
            { id: 'hc_stack_2', x: -16.0, y: 0.5, z: -26.0, w: 6.0, h: 3.2, d: 6.0, color: '#475569' },
            { id: 'hc_arch_l', x: 16.0, y: 0.4, z: -42.0, w: 3.2, h: 3.5, d: 3.5, color: '#64748B' },
            { id: 'hc_arch_r', x: 32.0, y: 0.4, z: -42.0, w: 3.2, h: 3.5, d: 3.5, color: '#64748B' },
            { id: 'hc_crane_dock_1', x: -12.0, y: 0.0, z: -52.0, w: 5.0, h: 1.6, d: 5.0, color: '#B45309' },
            { id: 'hc_crane_dock_2', x: 12.0, y: 0.0, z: -52.0, w: 5.0, h: 1.6, d: 5.0, color: '#B45309' },
            { id: 'hc_stack_3', x: -34.0, y: 0.6, z: -66.0, w: 5.8, h: 3.6, d: 5.8, color: '#475569' },
            { id: 'hc_stack_4', x: 20.0, y: 0.5, z: -78.0, w: 5.4, h: 3.2, d: 5.4, color: '#475569' }
        ];
        for (let ci = 0; ci < coastalIslands.length; ci += 1) {
            addPlatform({ type: 'solid', ...coastalIslands[ci] });
        }
        obstacles.push(
            { id: 'sc_arch', type: 'scenic_prop', propKind: 'rock_arch', x: 24.0, y: 0.2, z: -42.0 },
            { id: 'sc_crane_1', type: 'scenic_prop', propKind: 'harbor_crane', x: -12.0, y: 0.6, z: -52.0 },
            { id: 'sc_crane_2', type: 'scenic_prop', propKind: 'harbor_crane', x: 12.0, y: 0.6, z: -52.0 }
        );

        // 6 Glowing Coastal Buoy Gates in a sweeping figure-8 + 5 Checkpoint Beacons
        const gateSpecs = [
            { id: 'bg1', cpId: 'cp1', x: 12.0, z: -18.0, rotY: -0.35, label: 'GATE 1/6' },
            { id: 'bg2', cpId: 'cp2', x: 24.0, z: -42.0, rotY: 0.0, label: 'GATE 2/6' },
            { id: 'bg3', cpId: 'cp3', x: 0.0, z: -52.0, rotY: 0.55, label: 'GATE 3/6' },
            { id: 'bg4', cpId: 'cp4', x: -22.0, z: -66.0, rotY: -0.25, label: 'GATE 4/6' },
            { id: 'bg5', cpId: 'cp5', x: -12.0, z: -88.0, rotY: -0.45, label: 'GATE 5/6' },
            { id: 'bg6', cpId: null, x: 4.0, z: -96.0, rotY: 0.2, label: 'GATE 6/6' }
        ];
        for (let gi = 0; gi < gateSpecs.length; gi += 1) {
            const gs = gateSpecs[gi];
            obstacles.push({
                id: gs.id,
                type: 'buoy_gate',
                x: gs.x,
                y: 0.5,
                z: gs.z,
                width: gateWidth,
                rotY: gs.rotY,
                label: gs.label
            });
            if (gs.cpId) {
                addCheckpoint({ id: gs.cpId, x: gs.x, y: 0.6, z: gs.z, label: `CP ${gi + 1}/5` });
            }
        }

        // Golden Wind Rings for speed bursts along the figure-8
        obstacles.push(
            { id: 'wr1', type: 'wind_ring', x: 6.0, y: 0.5, z: -10.0, rotY: -0.35 },
            { id: 'wr2', type: 'wind_ring', x: 18.0, y: 0.5, z: -30.0, rotY: -0.2 },
            { id: 'wr3', type: 'wind_ring', x: -12.0, y: 0.5, z: -58.0, rotY: 0.45 },
            { id: 'wr4', type: 'wind_ring', x: -4.0, y: 0.5, z: -92.0, rotY: -0.35 }
        );

        // Reef Rocks, Floating Drift Logs & Whirlpools (scaled by Bronze / Silver / Gold tier)
        obstacles.push(
            { id: 'rf_log1', type: 'reef_hazard', hazardKind: 'log', x: 16.0, y: 0.5, z: -26.0, radius: 1.5 },
            { id: 'rf_rock1', type: 'reef_hazard', hazardKind: 'reef', x: -6.0, y: 0.5, z: -60.0, radius: 1.6 }
        );
        if (tier.key === 'skilled' || tier.key === 'master') {
            obstacles.push(
                { id: 'rf_log2', type: 'reef_hazard', hazardKind: 'log', x: 12.0, y: 0.5, z: -48.0, radius: 1.6 },
                { id: 'rf_whirl1', type: 'reef_hazard', hazardKind: 'whirlpool', x: -18.0, y: 0.5, z: -76.0, radius: 2.0 }
            );
        }
        if (tier.key === 'master') {
            obstacles.push(
                { id: 'rf_rock2', type: 'reef_hazard', hazardKind: 'reef', x: 0.0, y: 0.5, z: -84.0, radius: 1.75 },
                { id: 'rf_whirl2', type: 'reef_hazard', hazardKind: 'whirlpool', x: 8.0, y: 0.5, z: -90.0, radius: 2.0 }
            );
        }

        // Bonus Gem tucked beside the Rock Arch
        obstacles.push({ id: 'hc_bonus_gem', type: 'hidden_sprite', x: 28.0, y: 1.8, z: -34.0 });

        // Glowing Harbor Lighthouse Finish Arch
        goalPad = { id: 'goal_pad', type: 'solid', x: 0, y: 0.2, z: -108.0, w: 8.6, h: 1.2, d: 7.4, color: '#38BDF8', label: 'LIGHTHOUSE' };
        addPlatform(goalPad);
    } else {
        // =====================================================================
        // WORLD 3: 🏮 STARLIGHT COURTYARD — Open-Map Multi-Route Twilight Plaza
        // Explore in ANY order to light 3 Sky Lantern Switches -> Spire Skybridge!
        // =====================================================================
        actExtra = { summitFormat: 'courtyard-explorer' };

        // Replace small start with wide Mediterranean Starlight Fountain Plaza (topY = 0.50)
        obstacles[0] = { id: 'start', type: 'solid', x: 0, y: 0, z: 0, w: 16.0, h: 1.0, d: 16.0, color: '#4338CA', label: 'FOUNTAIN PLAZA' };
        obstacles.push({ id: 'sc_fountain', type: 'scenic_prop', propKind: 'fountain', x: 0, y: 0.5, z: -4.2 });

        // --- COURTYARD 1: WEST GARDEN TERRACE (Lantern Switch #1) ---
        addPlatform({ id: 'sc_w1', type: 'solid', x: -11.4, y: 0.6, z: -2.0, w: 4.8 * ws, h: 0.8, d: 5.0, color: pal.solid });
        addPlatform({ id: 'sc_w_awn', type: 'bounce', x: -11.4, y: 0.8, z: -7.5, w: 3.4 * ws, h: 0.6, d: 3.4, color: pal.bounce, launchVy: 14.5, label: 'JUMP AWNING' });
        addPlatform({ id: 'sc_w2', type: 'solid', x: -17.6, y: 1.4, z: -4.0, w: 5.2 * ws, h: 0.8, d: 5.2, color: '#6366F1' });
        addCheckpoint({ id: 'cp1', x: -17.6, y: 1.8, z: -4.0, label: 'CP 1/5' });
        addPlatform({ id: 'sc_w3', type: 'solid', x: -22.5, y: 2.2, z: -10.5, w: 6.4, h: 0.9, d: 6.4, color: '#7C3AED', label: 'WEST GARDEN' });
        obstacles.push({ id: 'lantern_west', type: 'lantern_switch', x: -22.5, y: 2.65, z: -10.5, label: 'WEST LANTERN' });
        addCheckpoint({ id: 'cp2', x: -22.5, y: 2.65, z: -8.2, label: 'CP 2/5' });

        // --- COURTYARD 2: EAST BELL TOWER ROOFS (Lantern Switch #2) ---
        addPlatform({ id: 'sc_e1', type: 'solid', x: 11.4, y: 0.8, z: -2.0, w: 4.6 * ws, h: 0.8, d: 4.8, color: pal.solid });
        addPlatform({
            id: 'sc_e2',
            type: tier.key === 'casual' ? 'solid' : 'moving',
            x: 17.6, y: 1.8, z: -4.8,
            w: 4.2 * ws, h: 0.7, d: 4.2,
            color: pal.moving, axis: 'z', amp: 2.0, speed: 1.35 * sp
        });
        addPlatform({ id: 'sc_e3', type: 'solid', x: 22.5, y: 2.8, z: -10.5, w: 6.6, h: 0.9, d: 6.6, color: '#9333EA', label: 'BELL TOWER' });
        if (tier.enableSweepers) {
            addSweeper({ id: 'ss_sw1', x: 22.5, y: 3.9, z: -10.5, length: 4.4, speed: 1.85 * sp });
        }
        obstacles.push({ id: 'lantern_east', type: 'lantern_switch', x: 22.5, y: 3.25, z: -10.5, label: 'EAST LANTERN' });
        addCheckpoint({ id: 'cp3', x: 22.5, y: 3.25, z: -8.2, label: 'CP 3/5' });

        // --- COURTYARD 3: NORTH ARCHWAY BRIDGE (Lantern Switch #3) ---
        addPlatform({
            id: 'sc_n1',
            type: tier.enableVanish ? 'vanishing' : 'solid',
            x: 0, y: 1.1, z: -12.8,
            w: 4.4 * ws, h: 0.7, d: 4.8,
            color: tier.enableVanish ? pal.vanish : pal.solid, cycleSec: 3.6, onSec: 2.4
        });
        addPlatform({ id: 'sc_n2', type: 'bounce', x: 0, y: 1.5, z: -19.0, w: 3.8 * ws, h: 0.7, d: 3.8, color: pal.bounce, launchVy: 15.2, label: 'SKY AWNING' });
        // Hidden shortcut bridges linking West/East roofs straight to North Archway!
        addPlatform({ id: 'sc_short_w', type: 'solid', x: -11.5, y: 2.7, z: -18.5, w: 3.6, h: 0.6, d: 3.6, color: '#14B8A6' });
        addPlatform({ id: 'sc_short_e', type: 'solid', x: 11.5, y: 3.1, z: -18.5, w: 3.6, h: 0.6, d: 3.6, color: '#14B8A6' });
        addPlatform({ id: 'sc_n3', type: 'solid', x: 0, y: 3.6, z: -26.2, w: 6.8, h: 0.9, d: 6.4, color: '#6D28D9', label: 'NORTH ARCHWAY' });
        obstacles.push({ id: 'lantern_north', type: 'lantern_switch', x: 0, y: 4.05, z: -26.2, label: 'NORTH LANTERN' });
        addCheckpoint({ id: 'cp4', x: 0, y: 4.05, z: -24.0, label: 'CP 4/5' });

        // Hidden Bonus Starlight Gem on East Rooftop Overlook
        addPlatform({ id: 'ss_gem_pad', type: 'solid', x: 15.2, y: 3.4, z: -24.5, w: 3.0, h: 0.6, d: 3.0, color: '#FDE047' });
        obstacles.push({ id: 'ss_bonus_gem', type: 'hidden_sprite', x: 15.2, y: 4.6, z: -24.5 });

        // --- STARLIGHT SPIRE SKYBRIDGE (Raises & Solidifies when all 3 Lanterns are lit!) ---
        addPlatform({ id: 'spire_br_1', type: 'solid', isSpireBridge: true, x: 0, y: 4.6, z: -32.6, w: 4.2, h: 0.65, d: 4.6, color: '#FDE047' });
        addPlatform({ id: 'spire_br_2', type: 'solid', isSpireBridge: true, x: 0, y: 5.8, z: -38.4, w: 4.2, h: 0.65, d: 4.6, color: '#FBBF24' });
        goalPad = { id: 'goal_pad', type: 'solid', x: 0, y: 7.0, z: -45.4, w: 7.2, h: 1.0, d: 7.2, color: '#FDE047' };
        addPlatform(goalPad);
        addCheckpoint({ id: 'cp5', x: 0, y: 7.5, z: -43.0, label: 'CP 5/5' });
    }

    const goalZ = goalPad.z - 0.9;
    const goalY = goalPad.y + 0.85;
    const goalLabel = course.slug === 'harbor-crane-gauntlet'
        ? 'LIGHTHOUSE FINISH'
        : (course.slug === 'starlight-spire-climb' ? 'SPIRE BEACON' : 'SUMMIT FLAG');
    obstacles.push({
        id: 'summit_goal_beacon',
        type: 'goal_table',
        x: goalPad.x,
        y: goalY,
        z: goalZ,
        w: 3.8,
        h: 0.75,
        d: 3.8,
        seekersRequired: 0,
        label: goalLabel
    });

    return {
        id: `summit-${course.slug}-${tier.key}`,
        courseSlug: course.slug,
        summitFormat: course.summitFormat,
        visualTheme: course.visualTheme || null,
        tier: tier.key,
        icon: course.icon,
        title: `${course.title} · ${tier.shortLabel}`,
        subtitle: tier.subtitle,
        modeLabel: tier.label,
        meterLabel: course.slug === 'harbor-crane-gauntlet' ? 'Buoys' : (course.slug === 'starlight-spire-climb' ? 'Lanterns' : 'Checkpoints'),
        durationLabel: course.slug === 'harbor-crane-gauntlet'
            ? '6 Buoy Gates · Sailboat Regatta'
            : (course.slug === 'starlight-spire-climb' ? '3 Sky Lanterns · Open Plaza' : '5 Checkpoints · Alpine Zig-Zag'),
        briefingIntro: course.description,
        briefingTip: tier.subtitle,
        sessionNumber: 0,
        mode: 'summit',
        skipBriefing: true,
        meterType: 'checkpoints',
        goldTargetMs: tier.goldTargetMs,
        silverTargetMs: tier.silverTargetMs,
        acts: [
            {
                actNum: 1,
                ...actExtra,
                title: `${course.title} (${tier.label})`,
                subtitle: tier.subtitle,
                objective: course.slug === 'harbor-crane-gauntlet'
                    ? 'Sail through all 6 Coastal Buoy Gates and dock at the Harbor Lighthouse!'
                    : (course.slug === 'starlight-spire-climb'
                        ? 'Light all 3 Sky Lantern Switches in any order to raise the Starlight Spire Skybridge!'
                        : (tier.key === 'master'
                            ? 'Climb the alpine switchbacks with 0 falls for the Gold Master Crown!'
                            : 'Climb the zig-zag mountain switchbacks to the snowy Summit Flag!')),
                skyTop: course.skyTop,
                fogColor: course.fogColor,
                fogDensity: 0.0042,
                oceanColor: course.oceanColor,
                oceanEmissive: course.oceanEmissive,
                islandColor: course.islandColor,
                sunHex: course.sunHex,
                fallY: -10,
                spawn: { x: 0, y: 0.52, z: 0 },
                obstacles
            }
        ]
    };
}

export const KoinoniaSummitTrials = {
    isOpenFlag: false,
    overlayEl: null,
    opts: {},
    state: {
        selectedCourse: 'sky-ridge-run',
        selectedTier: 'casual',
        featuredCourseSlug: 'sky-ridge-run',
        leaderboard: [],
        loadingBoard: false,
        lastResult: null,
        errorMsg: '',
        view: 'hub', // 'hub' | 'result'
        step: 'courses', // 'courses' | 'detail'
        showBoard: false
    },
    boundClickHandler: null,
    boundKeyHandler: null,

    isOpen() {
        return Boolean(this.isOpenFlag || (KoinoniaObbyEngine && KoinoniaObbyEngine.isOpen && KoinoniaObbyEngine.isOpen()));
    },

    open(options = {}) {
        this.opts = options && typeof options === 'object' ? { ...options } : {};
        this.isOpenFlag = true;
        this.state.showBoard = false;
        if (options.courseSlug && SUMMIT_TRIALS_COURSES.some((c) => c.slug === options.courseSlug)) {
            this.state.selectedCourse = options.courseSlug;
            this.state.step = 'detail';
        } else {
            this.state.step = 'courses';
        }
        if (options.featuredCourseSlug) {
            this.state.featuredCourseSlug = options.featuredCourseSlug;
            if (!options.courseSlug) this.state.selectedCourse = options.featuredCourseSlug;
        }
        if (options.tier && SUMMIT_TIERS.some((t) => t.key === options.tier)) {
            this.state.selectedTier = options.tier;
        }
        this.state.view = 'hub';
        this.state.lastResult = null;
        this.state.errorMsg = '';

        this.mountOverlay();
        this.render();
        void this.fetchLeaderboard();
        const rawAutoRoomCode = options && (options.autoJoinRoomCode || options.joinRoomCode);
        if (rawAutoRoomCode) {
            this.startSelectedCourse();
            if (KoinoniaObbyEngine && typeof KoinoniaObbyEngine.connectSummitRaceWs === 'function') {
                const internalCode = String(rawAutoRoomCode).trim().toUpperCase();
                const isHostRole = Boolean(options.isPartyHost || options.partyRole === 'host');
                if (isHostRole) {
                    KoinoniaObbyEngine.connectSummitRaceWs({
                        type: 'create_room',
                        courseSlug: this.state.selectedCourse,
                        tier: this.state.selectedTier,
                        roomCode: internalCode
                    });
                } else {
                    KoinoniaObbyEngine.connectSummitRaceWs({ type: 'join_room', code: internalCode });
                }
            }
        }
    },

    close() {
        if (KoinoniaObbyEngine && typeof KoinoniaObbyEngine.isOpen === 'function' && KoinoniaObbyEngine.isOpen()) {
            KoinoniaObbyEngine.dispose();
        }
        this.dispose();
        if (this.opts && typeof this.opts.onClose === 'function') {
            this.opts.onClose();
        }
    },

    dispose() {
        this.isOpenFlag = false;
        if (this.boundClickHandler && this.overlayEl) {
            this.overlayEl.removeEventListener('click', this.boundClickHandler);
        }
        if (this.boundKeyHandler && typeof window !== 'undefined') {
            window.removeEventListener('keydown', this.boundKeyHandler);
        }
        this.boundClickHandler = null;
        this.boundKeyHandler = null;
        if (this.overlayEl && this.overlayEl.parentNode) {
            this.overlayEl.parentNode.removeChild(this.overlayEl);
        }
        this.overlayEl = null;
    },

    mountOverlay() {
        const existing = document.getElementById(OVERLAY_ID);
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        const root = document.createElement('div');
        root.id = OVERLAY_ID;
        root.className = 'kst-overlay';
        root.hidden = false;
        root.style.display = 'flex';
        root.style.zIndex = '13370';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', 'Summit Trials 3D Courses');
        document.body.appendChild(root);
        this.overlayEl = root;

        this.boundClickHandler = (event) => {
            const target = event.target;
            if (!target || !target.closest) return;
            if (target === this.overlayEl || target.closest('[data-kst-close]')) {
                this.close();
                return;
            }
            if (target.closest('[data-kst-back-play-hub]')) {
                const cb = this.opts && typeof this.opts.onReturnPlayHub === 'function' ? this.opts.onReturnPlayHub : null;
                this.close();
                if (cb) cb();
                return;
            }
            if (target.closest('[data-kst-back-courses]')) {
                this.state.step = 'courses';
                this.state.showBoard = false;
                this.render();
                return;
            }
            if (target.closest('[data-kst-toggle-board]')) {
                this.state.showBoard = !this.state.showBoard;
                this.render();
                if (this.state.showBoard) void this.fetchLeaderboard();
                return;
            }
            const courseBtn = target.closest('[data-kst-course]');
            if (courseBtn) {
                const slug = courseBtn.getAttribute('data-kst-course');
                if (slug) {
                    this.state.selectedCourse = slug;
                    this.state.view = 'hub';
                    this.state.step = 'detail';
                    this.state.showBoard = false;
                    this.render();
                    void this.fetchLeaderboard();
                }
                return;
            }
            const tierBtn = target.closest('[data-kst-tier]');
            if (tierBtn) {
                const t = tierBtn.getAttribute('data-kst-tier');
                if (t) {
                    this.state.selectedTier = t;
                    this.state.view = 'hub';
                    this.render();
                    void this.fetchLeaderboard();
                }
                return;
            }
            if (target.closest('[data-kst-start]')) {
                this.startSelectedCourse();
                return;
            }
            if (target.closest('[data-kst-replay]')) {
                this.startSelectedCourse();
                return;
            }
            if (target.closest('[data-kst-back-hub]')) {
                this.state.view = 'hub';
                this.render();
                void this.fetchLeaderboard();
                return;
            }
            if (target.closest('[data-kst-open-online-lobby], [data-kst-open-party-room]')) {
                const slug = (this.state && this.state.selectedCourse) || 'sky-ridge-run';
                const tier = (this.state && this.state.selectedTier) || 'casual';
                if (typeof window !== 'undefined' && window.EmberHaven3D && typeof window.EmberHaven3D.openGamePartyRoom === 'function') {
                    this.close();
                    void window.EmberHaven3D.openGamePartyRoom({ gameMode: 'summit_race', courseSlug: slug, subMode: tier });
                } else if (typeof window !== 'undefined' && window.EmberHaven3D && typeof window.EmberHaven3D.openOnlineLobbyModal === 'function') {
                    this.close();
                    void window.EmberHaven3D.openOnlineLobbyModal({ mode: 'summit_race', subMode: slug });
                }
                return;
            }
            if (target.closest('[data-kst-share]')) {
                this.shareSpeedrunPostcard();
                return;
            }
            if (target.closest('[data-kst-upgrade]')) {
                const joinUrl = (typeof window !== 'undefined' && window.KoinoniaPublicEntry && typeof window.KoinoniaPublicEntry.buildPlayJoinUrl === 'function')
                    ? window.KoinoniaPublicEntry.buildPlayJoinUrl({ course: this.state.selectedCourse })
                    : `/play/join?return=/play&course=${encodeURIComponent(this.state.selectedCourse || '')}`;
                if (typeof window !== 'undefined' && window.location && typeof window.location.assign === 'function') {
                    window.location.assign(joinUrl);
                } else if (this.opts && typeof this.opts.onRequestUpgrade === 'function') {
                    this.opts.onRequestUpgrade('Awesome Summit run! Save your medals & join Torchbearers.');
                }
            }
        };
        this.overlayEl.addEventListener('click', this.boundClickHandler);

        this.boundKeyHandler = (event) => {
            if (event.key === 'Escape' && this.isOpenFlag && !(KoinoniaObbyEngine && KoinoniaObbyEngine.isOpen())) {
                this.close();
            }
        };
        window.addEventListener('keydown', this.boundKeyHandler);
    },

    async fetchLeaderboard() {
        this.state.loadingBoard = true;
        this.render();
        try {
            const qs = new URLSearchParams({
                course: this.state.selectedCourse,
                tier: this.state.selectedTier
            });
            const res = await fetch(`/api/koinonia/public/summit/leaderboard?${qs.toString()}`, {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok && Array.isArray(data.entries)) {
                this.state.leaderboard = data.entries;
            } else {
                this.state.leaderboard = [];
            }
        } catch (_err) {
            this.state.leaderboard = [];
        } finally {
            this.state.loadingBoard = false;
            if (this.isOpenFlag && this.overlayEl) this.render();
        }
    },

    startSelectedCourse() {
        const courseSlug = this.state.selectedCourse;
        const tierKey = this.state.selectedTier;
        const courseDef = buildSummitObbyCourseDef(courseSlug, tierKey);

        if (this.overlayEl) this.overlayEl.hidden = true;

        const rawAv = (this.opts && (this.opts.avatar || this.opts.avatarConfig)) || null;
        const activeAvatar = typeof resolveActivePlayerAvatarConfig === 'function' ? resolveActivePlayerAvatarConfig(rawAv) : (rawAv || {});
        const activeDisplayName = typeof resolveActivePlayerDisplayName === 'function' ? resolveActivePlayerDisplayName(this.opts && this.opts.displayName) : ((this.opts && this.opts.displayName) || 'Friend');
        const opened = KoinoniaObbyEngine.open(courseDef, {
            graphicsMode: (this.opts && this.opts.graphicsMode) || 'standard',
            avatar: activeAvatar,
            avatarConfig: activeAvatar,
            displayName: activeDisplayName,
            muted: this.opts && typeof this.opts.muted === 'boolean' ? this.opts.muted : undefined,
            skipBriefing: true,
            openLobbyFirst: Boolean(this.opts && this.opts.openLobbyFirst),
            showPingBadge: Boolean(this.opts && this.opts.showPingBadge),
            onReturnSummit: () => {
                if (this.overlayEl && this.isOpenFlag) {
                    this.overlayEl.hidden = false;
                    this.state.view = 'hub';
                    this.render();
                }
            },
            onComplete: async (runSummary) => {
                const rawMs = Math.max(8000, Math.round(Number(runSummary && runSummary.elapsedMs) || 8500));
                const falls = Math.max(0, Math.floor(Number(runSummary && runSummary.fallsCount) || 0));
                const serverResult = await this.submitRun(courseSlug, tierKey, rawMs, falls);
                if (runSummary && runSummary.liveRace) {
                    if (this.opts && typeof this.opts.onRunCompleted === 'function' && serverResult) {
                        this.opts.onRunCompleted(serverResult);
                    }
                    return serverResult;
                }
                KoinoniaObbyEngine.dispose();
                if (this.overlayEl) this.overlayEl.hidden = false;
                this.state.lastResult = serverResult || {
                    courseSlug,
                    courseTitle: getCourseMeta(courseSlug).title,
                    tier: tierKey,
                    elapsedMs: rawMs,
                    falls,
                    medal: tierKey === 'master' && falls === 0 ? 'gold_crown' : 'bronze',
                    zeroFallCrown: tierKey === 'master' && falls === 0
                };
                this.state.view = 'result';
                this.render();
                void this.fetchLeaderboard();
                if (this.opts && typeof this.opts.onRunCompleted === 'function') {
                    this.opts.onRunCompleted(this.state.lastResult);
                }
                return serverResult;
            },
            onClose: () => {
                if (this.overlayEl && this.isOpenFlag) {
                    this.overlayEl.hidden = false;
                    this.render();
                }
            }
        });

        if (!opened && this.overlayEl) {
            this.overlayEl.hidden = false;
            this.state.errorMsg = '3D WebGL is unavailable on this browser. Try Safari or Chrome to climb Summit Trials!';
            this.render();
        }
    },

    async submitRun(courseSlug, tier, elapsedMs, falls) {
        try {
            const res = await fetch('/api/koinonia/public/summit/complete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({ courseSlug, tier, elapsedMs, falls })
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                return data;
            }
            return null;
        } catch (_err) {
            return null;
        }
    },

    shareSpeedrunPostcard() {
        const course = this.state.selectedCourse;
        const shareUrl = `https://koinonia.fogmin.site/?ref=summit&course=${encodeURIComponent(course)}`;
        const title = `Summit Trials · ${getCourseMeta(course).title}`;
        const r = this.state.lastResult;
        const text = r
            ? `I cleared ${getCourseMeta(course).title} (${getTierMeta(r.tier).shortLabel}) in ${formatSpeedrunMs(r.elapsedMs)} with ${r.falls} falls on Koinonia Island!`
            : `Come race me on ${getCourseMeta(course).title} in Koinonia Island!`;
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            navigator.share({ title, text, url: shareUrl }).catch(() => {});
            return;
        }
        if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(`${text} ${shareUrl}`).catch(() => {});
        }
        if (this.opts && typeof this.opts.onOpenPostcard === 'function') {
            this.opts.onOpenPostcard({ ref: 'summit', courseSlug: course });
        }
    },

    render() {
        if (!this.overlayEl) return;
        const course = getCourseMeta(this.state.selectedCourse);
        const tier = getTierMeta(this.state.selectedTier);
        const isGuest = Boolean(this.opts && this.opts.actorMode === 'guest');

        if (this.state.view === 'result' && this.state.lastResult) {
            const r = this.state.lastResult;
            const medalBadge = r.zeroFallCrown
                ? '👑 Gold Master Crown (0 Falls!)'
                : (r.medal === 'gold' ? '🥇 Gold Medal' : (r.medal === 'silver' ? '🥈 Silver Medal' : '🥉 Bronze Medal'));

            this.overlayEl.innerHTML = `
                <div class="kst-card kst-modal">
                    <div class="kst-head">
                        <div>
                            <div class="kst-head-nav"><button type="button" class="kst-back-link" data-kst-back-play-hub="1">← Play Hub</button><span class="kst-eyebrow">Summit Trials · Run Complete</span></div>
                            <h2 class="kst-title">${escapeHtml(course.icon)} ${escapeHtml(course.title)}</h2>
                        </div>
                        <button type="button" class="kst-close" data-kst-close="1" aria-label="Close">✕</button>
                    </div>
                    <div class="kst-body" data-scrollable="1">
                        <div class="kst-result-hero">
                            <div class="kst-medal-pill">${escapeHtml(medalBadge)}</div>
                            <div class="kst-stats-row">
                                <div class="kst-stat"><span>Time</span><strong>${escapeHtml(formatSpeedrunMs(r.elapsedMs))}</strong></div>
                                <div class="kst-stat"><span>Falls</span><strong>${Number(r.falls) || 0}</strong></div>
                                <div class="kst-stat"><span>Goal Boost</span><strong>+${Number(r.lanternsAdded) || 10} 🏮</strong></div>
                            </div>
                            <p class="kst-note">Medals celebrate skill, perseverance, and fun — never a holiness score.</p>
                        </div>
                        <div class="kst-actions">
                            <button type="button" class="kst-btn kst-btn--primary" data-kst-replay="1">🔁 Race Again</button>
                            <button type="button" class="kst-btn kst-btn--secondary" data-kst-share="1">📸 Share Speedrun</button>
                            <button type="button" class="kst-btn kst-btn--ghost" data-kst-back-hub="1">🏆 Leaderboard &amp; Courses</button>
                        </div>
                        ${isGuest ? `
                            <div class="kst-guest-cta">
                                <span>Keep your medals across devices!</span>
                                <button type="button" class="kst-link-btn" data-kst-upgrade="1">Save Your Medal &amp; Join Torchbearers →</button>
                            </div>
                        ` : ''}
                    </div>
                </div>
            `;
            return;
        }

        const courseCardsHtml = SUMMIT_TRIALS_COURSES.map((c) => {
            const selected = c.slug === this.state.selectedCourse;
            const isFeatured = c.slug === this.state.featuredCourseSlug;
            const isStorybookPreview = c.visualTheme === 'storybook-prototype';
            const isStorybookFull = c.visualTheme === 'storybook-regatta' || c.visualTheme === 'storybook-courtyard';
            return `
                <button type="button" class="kst-course-card ${selected ? 'is-selected' : ''}" data-kst-course="${escapeHtml(c.slug)}">
                    <div class="kst-course-card__top">
                        <span>${escapeHtml(c.icon)} <strong>${escapeHtml(c.title)}</strong></span>
                        <span class="kst-course-card__badges">
                            ${isStorybookPreview ? '<span class="kst-storybook-badge">✨ Storybook 3D Preview</span>' : (isStorybookFull ? '<span class="kst-storybook-badge">✨ Storybook 3D</span>' : '')}
                            ${isFeatured ? '<span class="kst-featured-tag">Today’s Featured</span>' : ''}
                        </span>
                    </div>
                    <span class="kst-course-card__sub">${escapeHtml(c.shortTag)}</span>
                </button>
            `;
        }).join('');

        const tierBtnsHtml = SUMMIT_TIERS.map((t) => `
            <button type="button" class="kst-tier-btn ${t.key === this.state.selectedTier ? 'is-selected' : ''}" data-kst-tier="${escapeHtml(t.key)}">
                ${escapeHtml(t.icon)} ${escapeHtml(t.shortLabel)}
            </button>
        `).join('');

        const diamondPodiumFn = typeof window !== 'undefined' && window.KoinoniaDiamondPodium && typeof window.KoinoniaDiamondPodium.renderDiamondPodiumLeaderboardHtml === 'function'
            ? window.KoinoniaDiamondPodium.renderDiamondPodiumLeaderboardHtml
            : null;
        const boardRowsHtml = this.state.loadingBoard
            ? '<div class="kst-empty">Loading top climbers…</div>'
            : (this.state.leaderboard.length === 0
                ? '<div class="kst-empty">No times yet on this course &amp; tier — be the first to set the pace!</div>'
                : (diamondPodiumFn
                    ? diamondPodiumFn(this.state.leaderboard, {
                        boardKey: `summit-${course.slug}-${tier.key}`,
                        disclaimer: false,
                        formatMetric: (row) => formatSpeedrunMs(row.bestMs),
                        formatSubMeta: (row) => `${Number(row.bestFalls) || 0} falls`,
                        resolveCrest: (row, rankNum) => (row.zeroFallCrown ? '👑' : (rankNum === 1 ? '🥇' : (rankNum === 2 ? '🥈' : '🥉')))
                    })
                    : this.state.leaderboard.map((row) => `
                        <div class="kst-board-row">
                            <span class="kst-board-rank">#${Number(row.rank)}</span>
                            <span class="kst-board-name">${escapeHtml(row.displayName)} ${row.zeroFallCrown ? '👑' : ''}</span>
                            <span class="kst-board-meta">${Number(row.bestFalls)} falls</span>
                            <strong class="kst-board-time">${escapeHtml(formatSpeedrunMs(row.bestMs))}</strong>
                        </div>
                    `).join('')));

        const isDetail = this.state.step === 'detail';
        this.overlayEl.innerHTML = isDetail ? `
            <div class="kst-card kst-modal kst-modal--minimal">
                <div class="kst-head">
                    <div>
                        <div class="kst-head-nav"><button type="button" class="kst-back-link" data-kst-back-courses="1">← All Courses</button><button type="button" class="kst-back-link kst-back-link--hub" data-kst-back-play-hub="1">🎮 Play Hub</button></div>
                        <h2 class="kst-title">${escapeHtml(course.icon)} ${escapeHtml(course.title)}</h2>
                    </div>
                    <button type="button" class="kst-close" data-kst-close="1" aria-label="Close">✕</button>
                </div>
                <div class="kst-body" data-scrollable="1">
                    ${this.state.errorMsg ? `<div class="kst-error">${escapeHtml(this.state.errorMsg)}</div>` : ''}
                    <p class="kst-short-lead">${escapeHtml(course.shortTag)}</p>
                    <div class="kst-section-label">Difficulty</div>
                    <div class="kst-tier-row">${tierBtnsHtml}</div>
                    <div class="kst-actions">
                        <button type="button" class="kst-btn kst-btn--primary" data-kst-start="1">🚀 Start ${escapeHtml(tier.shortLabel)} Run</button>
                    </div>
                    <div class="kst-sub-actions">
                        <button type="button" class="kst-btn kst-btn--ghost" data-kst-toggle-board="1">🏆 Top 15 ${this.state.showBoard ? '▴' : '▾'}</button>
                        <button type="button" class="kst-btn kst-btn--secondary" data-kst-open-party-room="1" data-kst-open-online-lobby="1">🤝 Play with Friends (Party Room)</button>
                        <button type="button" class="kst-btn kst-btn--ghost" data-kst-share="1">🔗 Share</button>
                    </div>
                    <div class="kst-board" ${this.state.showBoard ? '' : 'hidden'}>
                        <div class="kst-board__head">
                            <span>🏆 Top 15 (${escapeHtml(tier.shortLabel)})</span>
                        </div>
                        <div class="kst-board__list">${boardRowsHtml}</div>
                    </div>
                    <details class="eh-db-details-fold">
                        <summary>About this course</summary>
                        <p class="kst-desc" style="margin:6px 0 0;">${escapeHtml(course.description)}</p>
                    </details>
                </div>
            </div>
        ` : `
            <div class="kst-card kst-modal kst-modal--minimal">
                <div class="kst-head">
                    <div>
                        <div class="kst-head-nav"><button type="button" class="kst-back-link" data-kst-back-play-hub="1">← Play Hub</button><span class="kst-eyebrow">⛰️ Summit Trials</span></div>
                        <h2 class="kst-title">Choose a Course</h2>
                    </div>
                    <button type="button" class="kst-close" data-kst-close="1" aria-label="Close">✕</button>
                </div>
                <div class="kst-body" data-scrollable="1">
                    ${this.state.errorMsg ? `<div class="kst-error">${escapeHtml(this.state.errorMsg)}</div>` : ''}
                    <div class="kst-courses-grid">${courseCardsHtml}</div>
                </div>
            </div>
        `;
    }
};

if (typeof window !== 'undefined') {
    window.KoinoniaSummitTrials = KoinoniaSummitTrials;
}
