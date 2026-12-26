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

import { KoinoniaObbyEngine, formatSpeedrunMs } from './koinonia-obby-core.js?v=188';

const OVERLAY_ID = 'koinoniaSummitTrialsOverlay';

export const SUMMIT_TRIALS_COURSES = Object.freeze([
    {
        slug: 'sky-ridge-run',
        title: 'Sky Ridge Run',
        icon: '⛰️',
        shortTag: 'Alpine Bridges & Bounce Ascent',
        description: 'Cascading alpine cliffs, alternating moving bridges, wind-gust straights, and a sunlit bounce-pad climb.',
        skyTop: '#0C4A6E',
        fogColor: '#1E3A5F',
        sunHex: '#FDE68A',
        accentHex: '#EA580C',
        palette: { solid: '#D97706', moving: '#0EA5E9', crumble: '#F97316', bounce: '#22C55E', vanish: '#A855F7' }
    },
    {
        slug: 'harbor-crane-gauntlet',
        title: 'Harbor Crane Gauntlet',
        icon: '🏗️',
        shortTag: 'Timber Cranes & Sweeper Beams',
        description: 'Coastal timber cranes, rotating sweeper beams, and crumbling dock planks suspended above live rolling waves.',
        skyTop: '#0F172A',
        fogColor: '#1E293B',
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
        fogColor: '#312E81',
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
 * Uses only obstacle primitives native to koinonia-obby-core.js (solid, moving,
 * crumbling, bounce, sweeper, vanishing, checkpoint, goal_table).
 */
export function buildSummitObbyCourseDef(courseSlug, tierKey = 'casual') {
    const course = getCourseMeta(courseSlug);
    const tier = getTierMeta(tierKey);
    const ws = tier.widthScale;
    const sp = tier.speedScale;
    const pal = course.palette;

    const platforms = [];
    const checkpoints = [];
    const sweepers = [];

    // Start pad
    platforms.push({ id: 'start', type: 'solid', x: 0, y: 0, z: 0, w: 5.5, h: 0.8, d: 5.5, color: pal.solid });

    if (course.slug === 'sky-ridge-run') {
        // Segment 1 -> Checkpoint 1
        platforms.push({ id: 'sr1', type: 'solid', x: 0, y: 0.4, z: -6.5, w: 3.6 * ws, h: 0.6, d: 3.6, color: pal.solid });
        platforms.push({ id: 'sr2', type: 'moving', x: 0, y: 0.8, z: -13.0, w: 3.2 * ws, h: 0.6, d: 3.4, color: pal.moving, axis: 'x', amp: 3.2, speed: 1.35 * sp });
        platforms.push({ id: 'cp1_pad', type: 'solid', x: 0, y: 1.2, z: -20.0, w: 4.4, h: 0.8, d: 4.4, color: '#F59E0B' });
        checkpoints.push({ id: 'cp1', x: 0, y: 1.6, z: -20.0, label: 'CP 1/5' });

        // Segment 2 -> Checkpoint 2 (alternating wind straights)
        platforms.push({ id: 'sr3', type: 'solid', x: -2.4, y: 1.6, z: -26.5, w: 2.8 * ws, h: 0.6, d: 3.8, color: pal.solid });
        platforms.push({ id: 'sr4', type: 'moving', x: 2.2, y: 2.0, z: -33.0, w: 2.9 * ws, h: 0.6, d: 3.2, color: pal.moving, axis: 'x', amp: 2.6, speed: 1.55 * sp });
        platforms.push({ id: 'cp2_pad', type: 'solid', x: 0, y: 2.4, z: -40.0, w: 4.4, h: 0.8, d: 4.4, color: '#F59E0B' });
        checkpoints.push({ id: 'cp2', x: 0, y: 2.8, z: -40.0, label: 'CP 2/5' });

        // Segment 3 -> Checkpoint 3 (bounce-pad ridge ascent)
        platforms.push({ id: 'sr5', type: 'bounce', x: 0, y: 2.5, z: -46.2, w: 3.0 * ws, h: 0.6, d: 3.0, color: pal.bounce, bounceVy: 15.8 });
        platforms.push({ id: 'sr6', type: tier.enableVanish ? 'vanishing' : 'solid', x: 0, y: 5.8, z: -53.5, w: 3.2 * ws, h: 0.6, d: 3.8, color: tier.enableVanish ? pal.vanish : pal.solid, period: 3.4 });
        platforms.push({ id: 'cp3_pad', type: 'solid', x: 0, y: 6.2, z: -61.0, w: 4.4, h: 0.8, d: 4.4, color: '#F59E0B' });
        checkpoints.push({ id: 'cp3', x: 0, y: 6.6, z: -61.0, label: 'CP 3/5' });

        // Segment 4 -> Checkpoint 4 (crumbling ridge + sweeper)
        platforms.push({ id: 'sr7', type: 'crumbling', x: -1.6, y: 6.5, z: -67.8, w: 3.0 * ws, h: 0.6, d: 3.4, color: pal.crumble });
        platforms.push({ id: 'sr8', type: 'solid', x: 1.4, y: 6.9, z: -74.6, w: 3.4 * ws, h: 0.6, d: 4.4, color: pal.solid });
        if (tier.enableSweepers) {
            sweepers.push({ id: 'sw1', x: 1.4, y: 7.75, z: -74.6, length: 3.6, speed: 1.8 * sp });
        }
        platforms.push({ id: 'cp4_pad', type: 'solid', x: 0, y: 7.3, z: -82.0, w: 4.4, h: 0.8, d: 4.4, color: '#F59E0B' });
        checkpoints.push({ id: 'cp4', x: 0, y: 7.7, z: -82.0, label: 'CP 4/5' });

        // Final Summit Dash -> Checkpoint 5 / Goal
        platforms.push({ id: 'sr9', type: 'bounce', x: 0, y: 7.5, z: -88.5, w: 3.0 * ws, h: 0.6, d: 3.0, color: pal.bounce, bounceVy: 15.2 });
        platforms.push({ id: 'goal_pad', type: 'solid', x: 0, y: 10.6, z: -97.5, w: 6.2, h: 0.9, d: 6.2, color: '#FBBF24' });
        checkpoints.push({ id: 'cp5', x: 0, y: 11.1, z: -95.2, label: 'CP 5/5' });
    } else if (course.slug === 'harbor-crane-gauntlet') {
        // Coastal timber cranes, rotating sweepers & crumbling dock planks
        platforms.push({ id: 'hc1', type: 'crumbling', x: 0, y: 0.2, z: -6.5, w: 3.4 * ws, h: 0.6, d: 3.6, color: pal.crumble });
        platforms.push({ id: 'hc2', type: 'solid', x: 0, y: 0.5, z: -13.2, w: 3.8 * ws, h: 0.6, d: 4.4, color: pal.solid });
        if (tier.enableSweepers) {
            sweepers.push({ id: 'hc_sw1', x: 0, y: 1.35, z: -13.2, length: 3.8, speed: 1.7 * sp });
        }
        platforms.push({ id: 'cp1_pad', type: 'solid', x: 0, y: 0.8, z: -20.5, w: 4.4, h: 0.8, d: 4.4, color: '#F59E0B' });
        checkpoints.push({ id: 'cp1', x: 0, y: 1.2, z: -20.5, label: 'CP 1/5' });

        platforms.push({ id: 'hc3', type: 'moving', x: 0, y: 1.2, z: -27.5, w: 3.0 * ws, h: 0.6, d: 3.6, color: pal.moving, axis: 'x', amp: 3.6, speed: 1.5 * sp });
        platforms.push({ id: 'hc4', type: 'crumbling', x: 0, y: 1.6, z: -34.5, w: 3.0 * ws, h: 0.6, d: 3.4, color: pal.crumble });
        platforms.push({ id: 'cp2_pad', type: 'solid', x: 0, y: 2.0, z: -41.5, w: 4.4, h: 0.8, d: 4.4, color: '#F59E0B' });
        checkpoints.push({ id: 'cp2', x: 0, y: 2.4, z: -41.5, label: 'CP 2/5' });

        platforms.push({ id: 'hc5', type: 'solid', x: -2.2, y: 2.4, z: -48.5, w: 3.4 * ws, h: 0.6, d: 4.2, color: pal.solid });
        if (tier.enableSweepers) {
            sweepers.push({ id: 'hc_sw2', x: -2.2, y: 3.25, z: -48.5, length: 3.5, speed: -2.0 * sp });
        }
        platforms.push({ id: 'hc6', type: tier.enableVanish ? 'vanishing' : 'crumbling', x: 2.2, y: 2.8, z: -55.5, w: 3.0 * ws, h: 0.6, d: 3.4, color: tier.enableVanish ? pal.vanish : pal.crumble, period: 3.2 });
        platforms.push({ id: 'cp3_pad', type: 'solid', x: 0, y: 3.2, z: -62.5, w: 4.4, h: 0.8, d: 4.4, color: '#F59E0B' });
        checkpoints.push({ id: 'cp3', x: 0, y: 3.6, z: -62.5, label: 'CP 3/5' });

        platforms.push({ id: 'hc7', type: 'moving', x: 0, y: 3.8, z: -70.0, w: 3.0 * ws, h: 0.6, d: 3.4, color: pal.moving, axis: 'y', amp: 1.4, speed: 1.4 * sp });
        platforms.push({ id: 'hc8', type: 'crumbling', x: 0, y: 4.8, z: -77.2, w: 2.9 * ws, h: 0.6, d: 3.4, color: pal.crumble });
        platforms.push({ id: 'cp4_pad', type: 'solid', x: 0, y: 5.2, z: -84.2, w: 4.4, h: 0.8, d: 4.4, color: '#F59E0B' });
        checkpoints.push({ id: 'cp4', x: 0, y: 5.6, z: -84.2, label: 'CP 4/5' });

        platforms.push({ id: 'hc9', type: 'bounce', x: 0, y: 5.4, z: -90.5, w: 3.0 * ws, h: 0.6, d: 3.0, color: pal.bounce, bounceVy: 14.8 });
        platforms.push({ id: 'goal_pad', type: 'solid', x: 0, y: 8.2, z: -98.5, w: 6.2, h: 0.9, d: 6.2, color: '#38BDF8' });
        checkpoints.push({ id: 'cp5', x: 0, y: 8.7, z: -96.2, label: 'CP 5/5' });
    } else {
        // Starlight Spire Climb: vertical spiral ascent + vanishing shimmer tiles + air-dash gaps
        platforms.push({ id: 'ss1', type: tier.enableVanish ? 'vanishing' : 'solid', x: 2.6, y: 1.0, z: -6.2, w: 3.2 * ws, h: 0.6, d: 3.2, color: pal.vanish, period: 3.6 });
        platforms.push({ id: 'ss2', type: 'solid', x: 4.5, y: 2.2, z: -12.6, w: 3.2 * ws, h: 0.6, d: 3.4, color: pal.solid });
        platforms.push({ id: 'cp1_pad', type: 'solid', x: 2.2, y: 3.2, z: -19.5, w: 4.4, h: 0.8, d: 4.4, color: '#F59E0B' });
        checkpoints.push({ id: 'cp1', x: 2.2, y: 3.6, z: -19.5, label: 'CP 1/5' });

        platforms.push({ id: 'ss3', type: 'moving', x: -1.8, y: 4.2, z: -26.2, w: 2.9 * ws, h: 0.6, d: 3.2, color: pal.moving, axis: 'x', amp: 2.8, speed: 1.5 * sp });
        platforms.push({ id: 'ss4', type: 'bounce', x: -4.0, y: 5.0, z: -33.0, w: 3.0 * ws, h: 0.6, d: 3.0, color: pal.bounce, bounceVy: 15.6 });
        platforms.push({ id: 'cp2_pad', type: 'solid', x: -2.0, y: 8.2, z: -40.5, w: 4.4, h: 0.8, d: 4.4, color: '#F59E0B' });
        checkpoints.push({ id: 'cp2', x: -2.0, y: 8.6, z: -40.5, label: 'CP 2/5' });

        platforms.push({ id: 'ss5', type: tier.enableVanish ? 'vanishing' : 'crumbling', x: 1.6, y: 9.0, z: -47.6, w: 2.9 * ws, h: 0.6, d: 3.4, color: pal.vanish, period: 3.1 });
        platforms.push({ id: 'ss6', type: 'solid', x: 3.6, y: 9.8, z: -55.0, w: 3.3 * ws, h: 0.6, d: 4.0, color: pal.solid });
        if (tier.enableSweepers) {
            sweepers.push({ id: 'ss_sw1', x: 3.6, y: 10.65, z: -55.0, length: 3.5, speed: 2.05 * sp });
        }
        platforms.push({ id: 'cp3_pad', type: 'solid', x: 0, y: 10.6, z: -62.5, w: 4.4, h: 0.8, d: 4.4, color: '#F59E0B' });
        checkpoints.push({ id: 'cp3', x: 0, y: 11.0, z: -62.5, label: 'CP 3/5' });

        platforms.push({ id: 'ss7', type: 'moving', x: 0, y: 11.4, z: -70.0, w: 2.8 * ws, h: 0.6, d: 3.2, color: pal.moving, axis: 'y', amp: 1.5, speed: 1.55 * sp });
        platforms.push({ id: 'ss8', type: tier.enableVanish ? 'vanishing' : 'solid', x: -2.4, y: 12.6, z: -77.5, w: 2.8 * ws, h: 0.6, d: 3.4, color: pal.vanish, period: 3.0 });
        platforms.push({ id: 'cp4_pad', type: 'solid', x: 0, y: 13.4, z: -85.0, w: 4.4, h: 0.8, d: 4.4, color: '#F59E0B' });
        checkpoints.push({ id: 'cp4', x: 0, y: 13.8, z: -85.0, label: 'CP 4/5' });

        platforms.push({ id: 'ss9', type: 'bounce', x: 0, y: 13.6, z: -91.5, w: 3.0 * ws, h: 0.6, d: 3.0, color: pal.bounce, bounceVy: 15.8 });
        platforms.push({ id: 'goal_pad', type: 'solid', x: 0, y: 16.8, z: -99.8, w: 6.4, h: 0.9, d: 6.4, color: '#FDE047' });
        checkpoints.push({ id: 'cp5', x: 0, y: 17.3, z: -97.6, label: 'CP 5/5' });
    }

    const goalPad = platforms[platforms.length - 1];
    const goalZ = goalPad.z - 0.8;
    const goalY = goalPad.y + 0.65;

    return {
        id: `summit-${course.slug}-${tier.key}`,
        courseSlug: course.slug,
        tier: tier.key,
        title: `${course.title} · ${tier.shortLabel}`,
        subtitle: tier.subtitle,
        sessionNumber: 0,
        mode: 'summit',
        meterType: 'steady_flame',
        goldTargetMs: tier.goldTargetMs,
        silverTargetMs: tier.silverTargetMs,
        acts: [
            {
                actNum: 1,
                title: `${course.title} (${tier.label})`,
                objective: tier.key === 'master'
                    ? 'Reach the Golden Summit Beacon with 0 falls for the Gold Master Crown!'
                    : 'Climb all 5 checkpoints and reach the Golden Summit Beacon!',
                skyTop: course.skyTop,
                fogColor: course.fogColor,
                fogDensity: 0.0065,
                sunHex: course.sunHex,
                fallY: -10,
                spawn: { x: 0, y: 0.9, z: 0 },
                platforms,
                checkpoints,
                sweepers,
                collectibles: [],
                goalTable: { x: 0, y: goalY, z: goalZ, label: 'SUMMIT BEACON' }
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
                if (this.opts && typeof this.opts.onRequestUpgrade === 'function') {
                    this.opts.onRequestUpgrade('Awesome Summit run! Sign in to save your medals and join Torchbearers.');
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
            onFinish: async (runSummary) => {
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
                <div class="kst-card">
                    <div class="kst-head">
                        <div>
                            <span class="kst-eyebrow">Summit Trials · Run Complete</span>
                            <h2 class="kst-title">${escapeHtml(course.icon)} ${escapeHtml(course.title)}</h2>
                        </div>
                        <button type="button" class="kst-close" data-kst-close="1" aria-label="Close">✕</button>
                    </div>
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
            <div class="kst-card">
                <div class="kst-head">
                    <div>
                        <span class="kst-eyebrow">⛰️ Summit Trials · 3 Courses × 3 Tiers</span>
                        <h2 class="kst-title">${escapeHtml(course.icon)} ${escapeHtml(course.title)}</h2>
                    </div>
                    <button type="button" class="kst-close" data-kst-close="1" aria-label="Close">✕</button>
                </div>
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
        `;
    }
};

if (typeof window !== 'undefined') {
    window.KoinoniaSummitTrials = KoinoniaSummitTrials;
}
