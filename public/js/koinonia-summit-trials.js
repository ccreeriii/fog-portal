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

import { KoinoniaObbyEngine, formatSpeedrunMs } from './koinonia-obby-core.js?v=190';

const OVERLAY_ID = 'koinoniaSummitTrialsOverlay';

export const SUMMIT_TRIALS_COURSES = Object.freeze([
    {
        slug: 'sky-ridge-run',
        title: 'Sky Ridge Run',
        icon: '⛰️',
        shortTag: 'Alpine Bridges & Bounce Ascent',
        description: 'Cascading alpine cliffs, alternating moving bridges, wind-gust straights, and a sunlit bounce-pad climb.',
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
        title: 'Harbor Crane Gauntlet',
        icon: '🏗️',
        shortTag: 'Timber Cranes & Sweeper Beams',
        description: 'Coastal timber cranes, rotating sweeper beams, and crumbling dock planks suspended above live rolling waves.',
        skyTop: '#0C4A6E',
        fogColor: '#0EA5E9',
        oceanColor: '#0369A1',
        oceanEmissive: '#0C4A6E',
        islandColor: '#334155',
        sunHex: '#FDBA74',
        accentHex: '#0284C7',
        palette: { solid: '#0284C7', moving: '#F59E0B', crumble: '#EF4444', bounce: '#10B981', vanish: '#38BDF8' }
    },
    {
        slug: 'starlight-spire-climb',
        title: 'Starlight Spire Climb',
        icon: '🌟',
        shortTag: 'Vertical Spiral & Shimmer Tiles',
        description: 'Vertical multi-tier spiral ascent with vanishing shimmer tiles, double air-dash gaps, and the golden summit beacon.',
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

    if (course.slug === 'sky-ridge-run') {
        // Segment 1 -> Checkpoint 1 (alpine stepping stones + moving bridge)
        addPlatform({ id: 'sr1', type: 'solid', x: 0, y: 0.4, z: -(6.8 + gapExtra * 0.4), w: 3.8 * ws, h: 0.7, d: 3.8, color: pal.solid });
        addPlatform({ id: 'sr2', type: 'moving', x: 0, y: 0.8, z: -(13.4 + gapExtra * 0.8), w: 3.4 * ws, h: 0.7, d: 3.6, color: pal.moving, axis: 'x', amp: 2.8, speed: 1.3 * sp });
        addPlatform({ id: 'cp1_pad', type: 'solid', x: 0, y: 1.2, z: -20.2, w: 4.8, h: 0.8, d: 4.8, color: '#F59E0B' });
        addCheckpoint({ id: 'cp1', x: 0, y: 1.6, z: -20.2, label: 'CP 1/5' });

        // Segment 2 -> Checkpoint 2 (staggered wind ridge + optional side gem)
        addPlatform({ id: 'sr3', type: 'solid', x: -2.2, y: 1.6, z: -26.8, w: 3.2 * ws, h: 0.7, d: 3.8, color: pal.solid });
        addPlatform({ id: 'sr_gem_pad', type: 'solid', x: -6.4, y: 1.9, z: -29.8, w: 2.8, h: 0.6, d: 2.8, color: '#FDE047' });
        obstacles.push({ id: 'sr_bonus_gem', type: 'hidden_sprite', x: -6.4, y: 3.1, z: -29.8 });
        addPlatform({ id: 'sr4', type: 'moving', x: 2.0, y: 2.0, z: -33.2, w: 3.2 * ws, h: 0.7, d: 3.6, color: pal.moving, axis: 'x', amp: 2.4, speed: 1.45 * sp });
        addPlatform({ id: 'cp2_pad', type: 'solid', x: 0, y: 2.4, z: -40.0, w: 4.8, h: 0.8, d: 4.8, color: '#F59E0B' });
        addCheckpoint({ id: 'cp2', x: 0, y: 2.8, z: -40.0, label: 'CP 2/5' });

        // Segment 3 -> Checkpoint 3 (sunlit bounce-pad ridge climb)
        addPlatform({ id: 'sr5', type: 'bounce', x: 0, y: 2.5, z: -46.2, w: 3.4 * ws, h: 0.7, d: 3.4, color: pal.bounce, launchVy: 16.5, label: 'BOUNCE' });
        addPlatform({ id: 'sr6', type: tier.enableVanish ? 'vanishing' : 'solid', x: 0, y: 5.5, z: -53.2, w: 3.6 * ws, h: 0.7, d: 4.0, color: tier.enableVanish ? pal.vanish : pal.solid, cycleSec: 3.6, onSec: 2.4 });
        addPlatform({ id: 'cp3_pad', type: 'solid', x: 0, y: 6.0, z: -60.2, w: 4.8, h: 0.8, d: 4.8, color: '#F59E0B' });
        addCheckpoint({ id: 'cp3', x: 0, y: 6.4, z: -60.2, label: 'CP 3/5' });

        // Segment 4 -> Checkpoint 4 (crumbling alpine plank + sweeper deck)
        addPlatform({ id: 'sr7', type: 'crumbling', x: -1.6, y: 6.3, z: -66.8, w: 3.2 * ws, h: 0.7, d: 3.6, color: pal.crumble });
        addPlatform({ id: 'sr8', type: 'solid', x: 1.2, y: 6.7, z: -73.4, w: 3.8 * ws, h: 0.7, d: 4.6, color: pal.solid });
        if (tier.enableSweepers) {
            addSweeper({ id: 'sw1', x: 1.2, y: 7.75, z: -73.4, length: 3.8, speed: 1.75 * sp });
        }
        addPlatform({ id: 'cp4_pad', type: 'solid', x: 0, y: 7.2, z: -80.4, w: 4.8, h: 0.8, d: 4.8, color: '#F59E0B' });
        addCheckpoint({ id: 'cp4', x: 0, y: 7.6, z: -80.4, label: 'CP 4/5' });

        // Final Summit Bounce -> Checkpoint 5 & Golden Summit Beacon
        addPlatform({ id: 'sr9', type: 'bounce', x: 0, y: 7.4, z: -86.6, w: 3.4 * ws, h: 0.7, d: 3.4, color: pal.bounce, launchVy: 16.5, label: 'SUMMIT JUMP' });
        goalPad = { id: 'goal_pad', type: 'solid', x: 0, y: 10.4, z: -95.2, w: 6.8, h: 1.0, d: 6.8, color: '#FBBF24' };
        addPlatform(goalPad);
        addCheckpoint({ id: 'cp5', x: 0, y: 10.9, z: -92.8, label: 'CP 5/5' });
    } else if (course.slug === 'harbor-crane-gauntlet') {
        // Segment 1 -> Checkpoint 1 (crumbling pier + crane deck)
        addPlatform({ id: 'hc1', type: 'crumbling', x: 0, y: 0.2, z: -(6.8 + gapExtra * 0.4), w: 3.6 * ws, h: 0.7, d: 3.8, color: pal.crumble });
        addPlatform({ id: 'hc2', type: 'solid', x: 0, y: 0.5, z: -13.4, w: 4.0 * ws, h: 0.7, d: 4.6, color: pal.solid });
        if (tier.enableSweepers) {
            addSweeper({ id: 'hc_sw1', x: 0, y: 1.55, z: -13.4, length: 3.8, speed: 1.65 * sp });
        }
        addPlatform({ id: 'cp1_pad', type: 'solid', x: 0, y: 0.8, z: -20.4, w: 4.8, h: 0.8, d: 4.8, color: '#F59E0B' });
        addCheckpoint({ id: 'cp1', x: 0, y: 1.2, z: -20.4, label: 'CP 1/5' });

        // Segment 2 -> Checkpoint 2 (swinging crane trolley + crumbling dock + side gem)
        addPlatform({ id: 'hc3', type: 'moving', x: 0, y: 1.2, z: -27.2, w: 3.2 * ws, h: 0.7, d: 3.8, color: pal.moving, axis: 'x', amp: 3.2, speed: 1.45 * sp });
        addPlatform({ id: 'hc_gem_pad', type: 'solid', x: 6.0, y: 1.6, z: -30.6, w: 2.8, h: 0.6, d: 2.8, color: '#FDE047' });
        obstacles.push({ id: 'hc_bonus_gem', type: 'hidden_sprite', x: 6.0, y: 2.8, z: -30.6 });
        addPlatform({ id: 'hc4', type: 'crumbling', x: 0, y: 1.6, z: -34.0, w: 3.2 * ws, h: 0.7, d: 3.6, color: pal.crumble });
        addPlatform({ id: 'cp2_pad', type: 'solid', x: 0, y: 2.0, z: -40.8, w: 4.8, h: 0.8, d: 4.8, color: '#F59E0B' });
        addCheckpoint({ id: 'cp2', x: 0, y: 2.4, z: -40.8, label: 'CP 2/5' });

        // Segment 3 -> Checkpoint 3 (double crane boom + vanishing/crumbling plank)
        addPlatform({ id: 'hc5', type: 'solid', x: -2.0, y: 2.4, z: -47.6, w: 3.6 * ws, h: 0.7, d: 4.4, color: pal.solid });
        if (tier.enableSweepers) {
            addSweeper({ id: 'hc_sw2', x: -2.0, y: 3.45, z: -47.6, length: 3.6, speed: -1.9 * sp });
        }
        addPlatform({ id: 'hc6', type: tier.enableVanish ? 'vanishing' : 'crumbling', x: 2.0, y: 2.8, z: -54.4, w: 3.2 * ws, h: 0.7, d: 3.6, color: tier.enableVanish ? pal.vanish : pal.crumble, cycleSec: 3.4, onSec: 2.2 });
        addPlatform({ id: 'cp3_pad', type: 'solid', x: 0, y: 3.2, z: -61.2, w: 4.8, h: 0.8, d: 4.8, color: '#F59E0B' });
        addCheckpoint({ id: 'cp3', x: 0, y: 3.6, z: -61.2, label: 'CP 3/5' });

        // Segment 4 -> Checkpoint 4 (vertical crane lift + timber plank)
        addPlatform({ id: 'hc7', type: 'moving', x: 0, y: 4.0, z: -68.2, w: 3.2 * ws, h: 0.7, d: 3.6, color: pal.moving, axis: 'y', amp: 1.2, speed: 1.35 * sp });
        addPlatform({ id: 'hc8', type: 'crumbling', x: 0, y: 4.8, z: -75.0, w: 3.1 * ws, h: 0.7, d: 3.6, color: pal.crumble });
        addPlatform({ id: 'cp4_pad', type: 'solid', x: 0, y: 5.2, z: -81.8, w: 4.8, h: 0.8, d: 4.8, color: '#F59E0B' });
        addCheckpoint({ id: 'cp4', x: 0, y: 5.6, z: -81.8, label: 'CP 4/5' });

        // Final Harbor Bounce -> Checkpoint 5 & Beacon
        addPlatform({ id: 'hc9', type: 'bounce', x: 0, y: 5.4, z: -88.0, w: 3.4 * ws, h: 0.7, d: 3.4, color: pal.bounce, launchVy: 16.0, label: 'BOUNCE' });
        goalPad = { id: 'goal_pad', type: 'solid', x: 0, y: 8.2, z: -96.2, w: 6.8, h: 1.0, d: 6.8, color: '#38BDF8' };
        addPlatform(goalPad);
        addCheckpoint({ id: 'cp5', x: 0, y: 8.7, z: -93.8, label: 'CP 5/5' });
    } else {
        // Starlight Spire Climb: vertical spiral ascent + vanishing shimmer tiles + golden summit beacon
        addPlatform({ id: 'ss1', type: tier.enableVanish ? 'vanishing' : 'solid', x: 2.2, y: 0.9, z: -6.4, w: 3.4 * ws, h: 0.7, d: 3.6, color: pal.vanish, cycleSec: 3.6, onSec: 2.4 });
        addPlatform({ id: 'ss2', type: 'solid', x: 4.0, y: 1.9, z: -12.8, w: 3.4 * ws, h: 0.7, d: 3.6, color: pal.solid });
        addPlatform({ id: 'cp1_pad', type: 'solid', x: 2.0, y: 2.9, z: -19.4, w: 4.8, h: 0.8, d: 4.8, color: '#F59E0B' });
        addCheckpoint({ id: 'cp1', x: 2.0, y: 3.3, z: -19.4, label: 'CP 1/5' });

        addPlatform({ id: 'ss3', type: 'moving', x: -1.6, y: 3.8, z: -26.0, w: 3.2 * ws, h: 0.7, d: 3.6, color: pal.moving, axis: 'x', amp: 2.5, speed: 1.45 * sp });
        addPlatform({ id: 'ss4', type: 'bounce', x: -3.6, y: 4.6, z: -32.4, w: 3.4 * ws, h: 0.7, d: 3.4, color: pal.bounce, launchVy: 16.6, label: 'STAR JUMP' });
        addPlatform({ id: 'cp2_pad', type: 'solid', x: -1.8, y: 7.6, z: -39.6, w: 4.8, h: 0.8, d: 4.8, color: '#F59E0B' });
        addCheckpoint({ id: 'cp2', x: -1.8, y: 8.0, z: -39.6, label: 'CP 2/5' });

        addPlatform({ id: 'ss5', type: tier.enableVanish ? 'vanishing' : 'crumbling', x: 1.4, y: 8.5, z: -46.4, w: 3.2 * ws, h: 0.7, d: 3.6, color: pal.vanish, cycleSec: 3.4, onSec: 2.2 });
        addPlatform({ id: 'ss_gem_pad', type: 'solid', x: 6.2, y: 9.0, z: -50.2, w: 2.8, h: 0.6, d: 2.8, color: '#FDE047' });
        obstacles.push({ id: 'ss_bonus_gem', type: 'hidden_sprite', x: 6.2, y: 10.2, z: -50.2 });
        addPlatform({ id: 'ss6', type: 'solid', x: 3.2, y: 9.4, z: -53.2, w: 3.6 * ws, h: 0.7, d: 4.2, color: pal.solid });
        if (tier.enableSweepers) {
            addSweeper({ id: 'ss_sw1', x: 3.2, y: 10.45, z: -53.2, length: 3.6, speed: 1.95 * sp });
        }
        addPlatform({ id: 'cp3_pad', type: 'solid', x: 0, y: 10.2, z: -60.2, w: 4.8, h: 0.8, d: 4.8, color: '#F59E0B' });
        addCheckpoint({ id: 'cp3', x: 0, y: 10.6, z: -60.2, label: 'CP 3/5' });

        addPlatform({ id: 'ss7', type: 'moving', x: 0, y: 11.1, z: -67.2, w: 3.2 * ws, h: 0.7, d: 3.6, color: pal.moving, axis: 'y', amp: 1.2, speed: 1.45 * sp });
        addPlatform({ id: 'ss8', type: tier.enableVanish ? 'vanishing' : 'solid', x: -2.0, y: 12.2, z: -74.0, w: 3.1 * ws, h: 0.7, d: 3.6, color: pal.vanish, cycleSec: 3.2, onSec: 2.1 });
        addPlatform({ id: 'cp4_pad', type: 'solid', x: 0, y: 13.0, z: -81.0, w: 4.8, h: 0.8, d: 4.8, color: '#F59E0B' });
        addCheckpoint({ id: 'cp4', x: 0, y: 13.4, z: -81.0, label: 'CP 4/5' });

        addPlatform({ id: 'ss9', type: 'bounce', x: 0, y: 13.2, z: -87.4, w: 3.4 * ws, h: 0.7, d: 3.4, color: pal.bounce, launchVy: 16.8, label: 'SPIRE LAUNCH' });
        goalPad = { id: 'goal_pad', type: 'solid', x: 0, y: 16.4, z: -95.8, w: 6.8, h: 1.0, d: 6.8, color: '#FDE047' };
        addPlatform(goalPad);
        addCheckpoint({ id: 'cp5', x: 0, y: 16.9, z: -93.4, label: 'CP 5/5' });
    }

    const goalZ = goalPad.z - 0.9;
    const goalY = goalPad.y + 0.85;
    obstacles.push({
        id: 'summit_goal_beacon',
        type: 'goal_table',
        x: goalPad.x,
        y: goalY,
        z: goalZ,
        w: 3.4,
        h: 0.75,
        d: 3.4,
        seekersRequired: 0,
        label: 'SUMMIT BEACON'
    });

    return {
        id: `summit-${course.slug}-${tier.key}`,
        courseSlug: course.slug,
        tier: tier.key,
        icon: course.icon,
        title: `${course.title} · ${tier.shortLabel}`,
        subtitle: tier.subtitle,
        modeLabel: tier.label,
        meterLabel: 'Checkpoints',
        durationLabel: '5 Checkpoints · Speedrun',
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
                title: `${course.title} (${tier.label})`,
                subtitle: tier.subtitle,
                objective: tier.key === 'master'
                    ? 'Reach the Golden Summit Beacon with 0 falls for the Gold Master Crown!'
                    : 'Climb all 5 checkpoints and reach the Golden Summit Beacon!',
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
        view: 'hub' // 'hub' | 'result'
    },
    boundClickHandler: null,
    boundKeyHandler: null,

    isOpen() {
        return Boolean(this.isOpenFlag || (KoinoniaObbyEngine && KoinoniaObbyEngine.isOpen && KoinoniaObbyEngine.isOpen()));
    },

    open(options = {}) {
        this.opts = options && typeof options === 'object' ? { ...options } : {};
        this.isOpenFlag = true;
        if (options.courseSlug && SUMMIT_TRIALS_COURSES.some((c) => c.slug === options.courseSlug)) {
            this.state.selectedCourse = options.courseSlug;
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
            const courseBtn = target.closest('[data-kst-course]');
            if (courseBtn) {
                const slug = courseBtn.getAttribute('data-kst-course');
                if (slug) {
                    this.state.selectedCourse = slug;
                    this.state.view = 'hub';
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

        const opened = KoinoniaObbyEngine.open(courseDef, {
            graphicsMode: (this.opts && this.opts.graphicsMode) || 'standard',
            avatarConfig: (this.opts && this.opts.avatarConfig) || {},
            muted: this.opts && typeof this.opts.muted === 'boolean' ? this.opts.muted : undefined,
            skipBriefing: true,
            onComplete: async (runSummary) => {
                const rawMs = Math.max(8000, Math.round(Number(runSummary && runSummary.elapsedMs) || 8500));
                const falls = Math.max(0, Math.floor(Number(runSummary && runSummary.fallsCount) || 0));
                const serverResult = await this.submitRun(courseSlug, tierKey, rawMs, falls);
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
                            <span class="kst-eyebrow">Summit Trials · Run Complete</span>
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
            return `
                <button type="button" class="kst-course-card ${selected ? 'is-selected' : ''}" data-kst-course="${escapeHtml(c.slug)}">
                    <div class="kst-course-card__top">
                        <span>${escapeHtml(c.icon)} <strong>${escapeHtml(c.title)}</strong></span>
                        ${isFeatured ? '<span class="kst-featured-tag">Today’s Featured</span>' : ''}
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

        const boardRowsHtml = this.state.loadingBoard
            ? '<div class="kst-empty">Loading top climbers…</div>'
            : (this.state.leaderboard.length === 0
                ? '<div class="kst-empty">No times yet on this course &amp; tier — be the first to set the pace!</div>'
                : this.state.leaderboard.map((row) => `
                    <div class="kst-board-row">
                        <span class="kst-board-rank">#${Number(row.rank)}</span>
                        <span class="kst-board-name">${escapeHtml(row.displayName)} ${row.zeroFallCrown ? '👑' : ''}</span>
                        <span class="kst-board-meta">${Number(row.bestFalls)} falls</span>
                        <strong class="kst-board-time">${escapeHtml(formatSpeedrunMs(row.bestMs))}</strong>
                    </div>
                `).join(''));

        this.overlayEl.innerHTML = `
            <div class="kst-card kst-modal">
                <div class="kst-head">
                    <div>
                        <span class="kst-eyebrow">⛰️ Summit Trials · 3 Courses × 3 Tiers</span>
                        <h2 class="kst-title">${escapeHtml(course.icon)} ${escapeHtml(course.title)}</h2>
                    </div>
                    <button type="button" class="kst-close" data-kst-close="1" aria-label="Close">✕</button>
                </div>
                <div class="kst-body" data-scrollable="1">
                    <p class="kst-desc">${escapeHtml(course.description)}</p>
                    ${this.state.errorMsg ? `<div class="kst-error">${escapeHtml(this.state.errorMsg)}</div>` : ''}

                    <div class="kst-section-label">Choose Course</div>
                    <div class="kst-courses-grid">${courseCardsHtml}</div>

                    <div class="kst-section-label">Choose Difficulty &amp; Mastery Tier</div>
                    <div class="kst-tier-row">${tierBtnsHtml}</div>
                    <div class="kst-tier-hint">${escapeHtml(tier.subtitle)}</div>

                    <div class="kst-actions">
                        <button type="button" class="kst-btn kst-btn--primary" data-kst-start="1">🚀 Start ${escapeHtml(tier.shortLabel)} Run</button>
                        <button type="button" class="kst-btn kst-btn--secondary" data-kst-share="1">🔗 Share Course</button>
                    </div>

                    <div class="kst-board">
                        <div class="kst-board__head">
                            <span>🏆 Top 15 Speedrun Standings (${escapeHtml(tier.shortLabel)})</span>
                        </div>
                        <div class="kst-board__list">${boardRowsHtml}</div>
                    </div>
                </div>
            </div>
        `;
    }
};

if (typeof window !== 'undefined') {
    window.KoinoniaSummitTrials = KoinoniaSummitTrials;
}
