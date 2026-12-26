/* ==========================================================================
   FOG Portal v182 — Alpha Youth Session 1 3D Action-Obby Course Pack
   public/js/koinonia-alpha-session1.js

   100% International English, copyright-safe original FOG 3D worlds & metaphors
   inspired by Alpha Youth Episode 1 ("Welcome to the Conversation"):
   - Mode A (pre): "The Leaking Bucket" — Spoiler-free 8–10 min 4-Act Warm-Up
     (Zero church jargon, zero free-text; ends on 1 of 6 whitelisted Big Question
     Sky-Pads saved privately for Fire Circle discussion).
   - Mode B (after): "Life to the Full" — Harder John 10:10 / John 14:6 4-Act
     Remix Gauntlet (Living Flame Fountain, Performance Pressure beams,
     3 mid-air Truth-Jump Lane spans, 4-Seeker Rescue & Welcome Table Relic).
   ========================================================================== */

export const ALPHA_SESSION1_BIG_QUESTIONS = Object.freeze([
    Object.freeze({
        key: 'why_am_i_here',
        label: 'Why am I really here?',
        shortLabel: 'Why Am I Here?',
        accent: '#F59E0B'
    }),
    Object.freeze({
        key: 'does_happiness_last',
        label: 'Why does happiness fade so fast?',
        shortLabel: 'Lasting Joy?',
        accent: '#38BDF8'
    }),
    Object.freeze({
        key: 'why_bad_things',
        label: 'Why do hard and unfair things happen?',
        shortLabel: 'Hard Times?',
        accent: '#F472B6'
    }),
    Object.freeze({
        key: 'how_to_stay_real',
        label: 'How do I stay real without wearing a mask?',
        shortLabel: 'Stay Real?',
        accent: '#A78BFA'
    }),
    Object.freeze({
        key: 'life_after_death',
        label: 'Is there more to life after this one?',
        shortLabel: 'Beyond Life?',
        accent: '#34D399'
    }),
    Object.freeze({
        key: 'does_god_care',
        label: 'If God is real, does He actually care about me?',
        shortLabel: 'Does God Care?',
        accent: '#FB923C'
    })
]);

export const ZERO_PRESSURE_NOTE = 'Nothing is off-limits, and you don’t have to say anything at all.';
export const OBBY_PASTORAL_DISCLAIMER = 'Time-Attack medals and standings celebrate fun, skill, and participation — never a holiness score.';

function buildPreSessionCourse() {
    return Object.freeze({
        courseId: 'alpha-session-1-pre',
        sessionNumber: 1,
        mode: 'pre',
        title: 'The Leaking Bucket',
        modeLabel: 'Pre-Session · Spoiler-Free Warm-Up',
        durationLabel: '8–10 min · 4 Acts',
        goldTargetMs: 420000,
        silverTargetMs: 560000,
        meterType: 'leaking_bucket',
        meterLabel: 'Bucket Meter',
        relicKey: 'welcome_lantern_table',
        relicName: 'Welcome Lantern Table',
        briefingIntro: 'Jump, Air-Dash, and climb four sunlit-to-neon sky courses. See how fast every rush fills the bucket — and how quickly it leaks — before picking one honest Big Question at the 24-Hour Summit.',
        briefingTip: 'Controls: Thumbstick / WASD to run, JUMP (Space) with coyote time, and DASH (Shift) to burst across wide gaps.',
        reflectionHeadline: 'Big Question Locked for Your Fire Circle',
        reflectionNote: ZERO_PRESSURE_NOTE,
        bigQuestions: ALPHA_SESSION1_BIG_QUESTIONS,
        acts: Object.freeze([
            // -----------------------------------------------------------------
            // ACT 1 · MORNING RUSH (DECISION SKYWALK)
            // -----------------------------------------------------------------
            Object.freeze({
                actNum: 1,
                title: 'Morning Rush',
                subtitle: 'Decision Skywalk',
                cue: 'Jump moving choice pads, ride springs & leap low sweepers!',
                skyTop: '#0F2A5F',
                skyMid: '#2563EB',
                skyBottom: '#FDE68A',
                fogColor: '#1E3A8A',
                fogDensity: 0.0085,
                ambientHex: '#FFF7ED',
                sunHex: '#FDE68A',
                spawn: Object.freeze({ x: 0, y: 1.0, z: 0 }),
                fallY: -10,
                obstacles: Object.freeze([
                    { id: 'p1-start', type: 'solid', x: 0, y: 0, z: 0, w: 6.5, h: 1.0, d: 6.5, color: '#334155', label: 'Wake Up Deck' },
                    { id: 'p1-step1', type: 'solid', x: 0, y: 0.4, z: -8.2, w: 4.4, h: 0.8, d: 4.4, color: '#475569' },
                    // Splitting decision moving platforms: Playlist vs Style
                    { id: 'p1-choice-playlist', type: 'moving', x: -3.2, y: 0.8, z: -16.5, w: 3.8, h: 0.7, d: 4.2, color: '#0EA5E9', axis: 'x', amp: 2.2, speed: 1.35, phase: 0, label: 'Playlist' },
                    { id: 'p1-choice-style', type: 'moving', x: 3.2, y: 0.8, z: -16.5, w: 3.8, h: 0.7, d: 4.2, color: '#F43F5E', axis: 'x', amp: 2.2, speed: 1.35, phase: Math.PI, label: 'Style' },
                    { id: 'p1-mid1', type: 'solid', x: 0, y: 1.2, z: -25.2, w: 6.2, h: 0.9, d: 6.0, color: '#334155' },
                    // Low sweeper beam teaching clean timing jump
                    { id: 'p1-sweep1', type: 'sweeper', x: 0, y: 2.1, z: -25.2, length: 5.4, radius: 0.34, speed: 1.55, color: '#FB923C' },
                    // Bounce spring to upper skywalk
                    { id: 'p1-bounce1', type: 'bounce', x: 0, y: 1.35, z: -32.2, w: 3.2, h: 0.6, d: 3.2, launchVy: 17.6, color: '#22C55E', label: 'Spring' },
                    { id: 'p1-upper1', type: 'solid', x: 0, y: 4.8, z: -40.2, w: 5.4, h: 0.9, d: 5.4, color: '#3B82F6' },
                    // Splitting decision moving platforms: Snacks vs Sleep
                    { id: 'p1-choice-snacks', type: 'moving', x: -3.4, y: 5.0, z: -48.6, w: 3.6, h: 0.7, d: 4.2, color: '#F59E0B', axis: 'y', amp: 1.2, speed: 1.45, phase: 0, label: 'Snacks' },
                    { id: 'p1-choice-sleep', type: 'moving', x: 3.4, y: 5.0, z: -48.6, w: 3.6, h: 0.7, d: 4.2, color: '#8B5CF6', axis: 'y', amp: 1.2, speed: 1.45, phase: Math.PI, label: 'Sleep' },
                    // Air-Dash gap bridge
                    { id: 'p1-dash-pad', type: 'solid', x: 0, y: 5.2, z: -56.6, w: 5.0, h: 0.8, d: 4.6, color: '#334155', label: 'Air-Dash Ahead' },
                    { id: 'p1-dash-land', type: 'solid', x: 0, y: 5.2, z: -66.2, w: 5.2, h: 0.8, d: 5.4, color: '#475569' },
                    { id: 'p1-sweep2', type: 'sweeper', x: 0, y: 6.1, z: -66.2, length: 4.8, radius: 0.34, speed: -1.85, color: '#FB923C' },
                    { id: 'p1-move-final', type: 'moving', x: 0, y: 5.6, z: -74.6, w: 4.0, h: 0.7, d: 4.0, color: '#0EA5E9', axis: 'x', amp: 3.4, speed: 1.5, phase: 0.6 },
                    { id: 'p1-end-deck', type: 'solid', x: 0, y: 6.0, z: -83.5, w: 7.0, h: 1.0, d: 7.0, color: '#1E293B' },
                    { id: 'p1-cp', type: 'checkpoint', x: 0, y: 6.6, z: -84.2, w: 4.6, h: 3.6, d: 1.2, color: '#F59E0B', actFinish: true, label: 'Act 1 Clear' }
                ])
            }),

            // -----------------------------------------------------------------
            // ACT 2 · THE HYPE TOWER (TRICK-SHOT ASCENT)
            // -----------------------------------------------------------------
            Object.freeze({
                actNum: 2,
                title: 'The Hype Tower',
                subtitle: 'Trick-Shot Ascent',
                cue: 'Grab Hype Orbs across crumbling ledges — watch the bucket leak!',
                skyTop: '#31104E',
                skyMid: '#9333EA',
                skyBottom: '#FB7185',
                fogColor: '#3B0764',
                fogDensity: 0.009,
                ambientHex: '#FDF4FF',
                sunHex: '#F9A8D4',
                spawn: Object.freeze({ x: 0, y: 1.0, z: 0 }),
                fallY: -10,
                obstacles: Object.freeze([
                    // Tier 1
                    { id: 'p2-start', type: 'solid', x: 0, y: 0, z: 0, w: 6.4, h: 1.0, d: 6.4, color: '#3B0764', label: 'Tier 1 · Base' },
                    { id: 'p2-crumb1', type: 'crumbling', x: 0, y: 0.5, z: -7.5, w: 3.6, h: 0.7, d: 3.6, color: '#EC4899' },
                    { id: 'p2-orb-views1', type: 'collectible', x: 0, y: 1.85, z: -7.5, orbKind: 'hype', orbCategory: 'views', label: 'Views', color: '#38BDF8' },
                    { id: 'p2-crumb2', type: 'crumbling', x: 3.2, y: 1.1, z: -14.2, w: 3.4, h: 0.7, d: 3.4, color: '#EC4899' },
                    { id: 'p2-orb-likes1', type: 'collectible', x: 3.2, y: 2.45, z: -14.2, orbKind: 'hype', orbCategory: 'likes', label: 'Likes', color: '#F43F5E' },
                    { id: 'p2-t1-pad', type: 'solid', x: 0, y: 1.6, z: -21.5, w: 5.4, h: 0.9, d: 5.4, color: '#4C1D95' },
                    { id: 'p2-orb-likes-dup', type: 'collectible', x: -1.6, y: 2.9, z: -21.5, orbKind: 'hype', orbCategory: 'likes', label: 'Likes', color: '#F43F5E' },
                    { id: 'p2-bounce-t2', type: 'bounce', x: 0, y: 1.8, z: -27.2, w: 3.2, h: 0.6, d: 3.2, launchVy: 18.4, color: '#22C55E', label: 'To Tier 2' },
                    // Tier 2
                    { id: 'p2-t2-start', type: 'solid', x: 0, y: 5.8, z: -35.0, w: 5.4, h: 0.9, d: 5.4, color: '#581C87', label: 'Tier 2 · Hype' },
                    { id: 'p2-move1', type: 'moving', x: 0, y: 6.2, z: -42.8, w: 3.2, h: 0.7, d: 3.2, color: '#A855F7', axis: 'x', amp: 3.6, speed: 1.7, phase: 0 },
                    { id: 'p2-orb-clout1', type: 'collectible', x: 0, y: 7.6, z: -42.8, orbKind: 'hype', orbCategory: 'clout', label: 'Clout', color: '#F59E0B' },
                    { id: 'p2-crumb3', type: 'crumbling', x: -3.2, y: 6.8, z: -50.2, w: 3.2, h: 0.7, d: 3.2, color: '#EC4899' },
                    { id: 'p2-crumb4', type: 'crumbling', x: 2.2, y: 7.4, z: -56.8, w: 3.0, h: 0.7, d: 3.0, color: '#EC4899' },
                    { id: 'p2-orb-trophy1', type: 'collectible', x: 2.2, y: 8.75, z: -56.8, orbKind: 'hype', orbCategory: 'trophy', label: 'Trophy', color: '#FACC15' },
                    { id: 'p2-t2-mid', type: 'solid', x: 0, y: 7.8, z: -64.2, w: 5.2, h: 0.9, d: 5.2, color: '#4C1D95' },
                    { id: 'p2-bounce-t3', type: 'bounce', x: 0, y: 8.0, z: -69.8, w: 3.2, h: 0.6, d: 3.2, launchVy: 18.6, color: '#22C55E', label: 'To Tier 3' },
                    // Tier 3
                    { id: 'p2-t3-start', type: 'solid', x: 0, y: 12.2, z: -77.6, w: 5.2, h: 0.9, d: 5.2, color: '#3B0764', label: 'Tier 3 · Peak' },
                    { id: 'p2-move2', type: 'moving', x: 0, y: 12.6, z: -85.2, w: 2.8, h: 0.7, d: 2.8, color: '#C084FC', axis: 'x', amp: 4.0, speed: 2.0, phase: 1.2 },
                    { id: 'p2-orb-views2', type: 'collectible', x: 0, y: 14.0, z: -85.2, orbKind: 'hype', orbCategory: 'views', label: 'Views', color: '#38BDF8' },
                    { id: 'p2-crumb5', type: 'crumbling', x: 0, y: 13.0, z: -92.4, w: 3.0, h: 0.7, d: 3.0, color: '#EC4899' },
                    { id: 'p2-end-deck', type: 'solid', x: 0, y: 13.2, z: -100.8, w: 7.0, h: 1.0, d: 7.0, color: '#1E1B4B' },
                    { id: 'p2-cp', type: 'checkpoint', x: 0, y: 13.8, z: -101.6, w: 4.6, h: 3.6, d: 1.2, color: '#F59E0B', actFinish: true, label: 'Act 2 Clear' }
                ])
            }),

            // -----------------------------------------------------------------
            // ACT 3 · THE MASK MAZE (9-MILLION NEON ALLEY)
            // -----------------------------------------------------------------
            Object.freeze({
                actNum: 3,
                title: 'The Mask Maze',
                subtitle: '9-Million Neon Alley',
                cue: 'Dodge crowd spotlights! Air-Dash through Drop-the-Mask pads to clear tall gaps.',
                skyTop: '#020617',
                skyMid: '#0F172A',
                skyBottom: '#164E63',
                fogColor: '#0B132B',
                fogDensity: 0.010,
                ambientHex: '#E0F2FE',
                sunHex: '#38BDF8',
                spawn: Object.freeze({ x: 0, y: 1.0, z: 0 }),
                fallY: -10,
                obstacles: Object.freeze([
                    { id: 'p3-roof1', type: 'solid', x: 0, y: 0, z: 0, w: 6.8, h: 1.0, d: 7.0, color: '#1E293B', label: 'Neon Roof' },
                    { id: 'p3-alley1', type: 'solid', x: 0, y: 0, z: -11.0, w: 6.2, h: 1.0, d: 12.0, color: '#0F172A' },
                    { id: 'p3-spot1', type: 'spotlight_debuff', x: 0, y: 0.55, z: -10.5, radius: 2.35, axis: 'x', amp: 2.3, speed: 1.65, phase: 0, color: '#E879F9', label: 'Fit-In Mask' },
                    { id: 'p3-clear1', type: 'clear_pad', x: 0, y: 0.58, z: -16.2, w: 3.4, h: 0.25, d: 2.6, color: '#34D399', label: 'Drop the Mask' },
                    // Tall vertical gap requiring unmasked jump (1.9u rise)
                    { id: 'p3-roof2', type: 'solid', x: 0, y: 1.85, z: -24.2, w: 5.8, h: 1.0, d: 6.4, color: '#1E293B' },
                    { id: 'p3-alley2', type: 'solid', x: 0, y: 1.85, z: -36.0, w: 6.6, h: 1.0, d: 13.0, color: '#0F172A' },
                    { id: 'p3-spot2', type: 'spotlight_debuff', x: -1.2, y: 2.4, z: -33.2, radius: 2.4, axis: 'x', amp: 2.5, speed: 1.95, phase: 0.4, color: '#E879F9' },
                    { id: 'p3-spot3', type: 'spotlight_debuff', x: 1.2, y: 2.4, z: -38.8, radius: 2.4, axis: 'x', amp: 2.5, speed: 2.1, phase: 2.5, color: '#F472B6' },
                    { id: 'p3-clear2', type: 'clear_pad', x: 0, y: 2.42, z: -42.0, w: 3.6, h: 0.25, d: 2.6, color: '#34D399', label: 'Drop the Mask' },
                    // Tall gap + moving ledge
                    { id: 'p3-move1', type: 'moving', x: 0, y: 3.7, z: -50.2, w: 3.8, h: 0.7, d: 3.8, color: '#06B6D4', axis: 'x', amp: 3.5, speed: 1.75, phase: 0 },
                    { id: 'p3-roof3', type: 'solid', x: 0, y: 4.2, z: -59.6, w: 6.4, h: 1.0, d: 11.0, color: '#1E293B' },
                    { id: 'p3-spot4', type: 'spotlight_debuff', x: 0, y: 4.75, z: -59.5, radius: 2.5, axis: 'x', amp: 2.6, speed: 2.25, phase: 1.1, color: '#E879F9' },
                    { id: 'p3-sweep1', type: 'sweeper', x: 0, y: 5.15, z: -61.8, length: 5.6, radius: 0.34, speed: 1.75, color: '#FB923C' },
                    { id: 'p3-clear3', type: 'clear_pad', x: 0, y: 4.76, z: -64.4, w: 3.6, h: 0.25, d: 2.6, color: '#34D399', label: 'Drop the Mask' },
                    { id: 'p3-crumb1', type: 'crumbling', x: 0, y: 5.9, z: -72.0, w: 3.4, h: 0.7, d: 3.4, color: '#06B6D4' },
                    { id: 'p3-end-deck', type: 'solid', x: 0, y: 6.2, z: -81.0, w: 7.0, h: 1.0, d: 7.0, color: '#0F172A' },
                    { id: 'p3-cp', type: 'checkpoint', x: 0, y: 6.8, z: -81.8, w: 4.6, h: 3.6, d: 1.2, color: '#F59E0B', actFinish: true, label: 'Act 3 Clear' }
                ])
            }),

            // -----------------------------------------------------------------
            // ACT 4 · 24-HOUR SUMMIT (CLOCK GAUNTLET & BIG QUESTION SKY-PADS)
            // -----------------------------------------------------------------
            Object.freeze({
                actNum: 4,
                title: '24-Hour Summit',
                subtitle: 'Clock Gauntlet & Big Question Sky-Pads',
                cue: 'Beat the clock gauntlet, grab the side Sprite & jump onto 1 Big Question Sky-Pad!',
                skyTop: '#1E1B4B',
                skyMid: '#C2410C',
                skyBottom: '#FDE68A',
                fogColor: '#2E1A3E',
                fogDensity: 0.0085,
                ambientHex: '#FEF3C7',
                sunHex: '#FBBF24',
                spawn: Object.freeze({ x: 0, y: 1.0, z: 0 }),
                fallY: -10,
                obstacles: Object.freeze([
                    { id: 'p4-start', type: 'solid', x: 0, y: 0, z: 0, w: 6.5, h: 1.0, d: 6.5, color: '#312E81', label: '24h Clock Gate' },
                    { id: 'p4-van1', type: 'vanishing', x: 0, y: 0.4, z: -7.4, w: 3.6, h: 0.7, d: 3.6, cycleSec: 3.6, onSec: 2.3, phase: 0, color: '#F59E0B' },
                    { id: 'p4-van2', type: 'vanishing', x: 0, y: 0.8, z: -14.2, w: 3.6, h: 0.7, d: 3.6, cycleSec: 3.6, onSec: 2.3, phase: 1.1, color: '#F59E0B' },
                    { id: 'p4-clock-mid', type: 'solid', x: 0, y: 1.2, z: -22.2, w: 6.4, h: 0.9, d: 6.4, color: '#1E293B' },
                    { id: 'p4-sweep1', type: 'sweeper', x: 0, y: 2.1, z: -22.2, length: 5.8, radius: 0.34, speed: 2.0, color: '#F97316' },
                    // Double-gap bounce chain
                    { id: 'p4-bounce1', type: 'bounce', x: 0, y: 1.4, z: -29.4, w: 3.2, h: 0.6, d: 3.2, launchVy: 17.8, color: '#22C55E', label: 'Bounce 1' },
                    { id: 'p4-bounce2', type: 'bounce', x: 0, y: 4.8, z: -38.4, w: 3.2, h: 0.6, d: 3.2, launchVy: 17.8, color: '#10B981', label: 'Bounce 2' },
                    { id: 'p4-mid-cp-deck', type: 'solid', x: 0, y: 8.2, z: -47.4, w: 6.4, h: 0.9, d: 6.4, color: '#312E81' },
                    { id: 'p4-mid-cp', type: 'checkpoint', x: 0, y: 8.8, z: -47.4, w: 4.2, h: 3.2, d: 1.0, color: '#38BDF8', actFinish: false, label: 'Summit Save' },
                    // Optional skill-jump side ledge for Hidden Ember Sprite!
                    { id: 'p4-sprite-bridge', type: 'crumbling', x: 6.4, y: 8.5, z: -47.4, w: 2.8, h: 0.65, d: 2.8, color: '#FBBF24' },
                    { id: 'p4-sprite-ledge', type: 'solid', x: 11.4, y: 9.0, z: -47.4, w: 3.6, h: 0.8, d: 3.6, color: '#78350F', label: 'Hidden Ledge' },
                    { id: 'p4-hidden-sprite', type: 'hidden_sprite', x: 11.4, y: 10.4, z: -47.4, color: '#FDE047', label: 'Ember Sprite' },
                    // Final clock gauntlet to summit plaza
                    { id: 'p4-move1', type: 'moving', x: 0, y: 8.6, z: -55.4, w: 3.4, h: 0.7, d: 3.4, color: '#F59E0B', axis: 'x', amp: 3.8, speed: 1.9, phase: 0 },
                    { id: 'p4-van3', type: 'vanishing', x: 0, y: 9.0, z: -62.8, w: 3.4, h: 0.7, d: 3.4, cycleSec: 3.4, onSec: 2.2, phase: 0.7, color: '#F97316' },
                    { id: 'p4-summit', type: 'solid', x: 0, y: 9.2, z: -76.5, w: 17.0, h: 1.0, d: 16.0, color: '#1E1B4B', label: '24-Hour Summit' },
                    // 6 Whitelisted Preset Big Question Sky-Pads (ZERO free-text!)
                    { id: 'p4-q-1', type: 'question_pad', questionKey: 'why_am_i_here', x: -5.4, y: 9.8, z: -74.0, w: 3.6, h: 0.35, d: 3.2, color: '#F59E0B', label: 'Why Am I Here?' },
                    { id: 'p4-q-2', type: 'question_pad', questionKey: 'does_happiness_last', x: 0, y: 9.8, z: -74.0, w: 3.6, h: 0.35, d: 3.2, color: '#38BDF8', label: 'Lasting Joy?' },
                    { id: 'p4-q-3', type: 'question_pad', questionKey: 'why_bad_things', x: 5.4, y: 9.8, z: -74.0, w: 3.6, h: 0.35, d: 3.2, color: '#F472B6', label: 'Hard Times?' },
                    { id: 'p4-q-4', type: 'question_pad', questionKey: 'how_to_stay_real', x: -5.4, y: 9.8, z: -80.2, w: 3.6, h: 0.35, d: 3.2, color: '#A78BFA', label: 'Stay Real?' },
                    { id: 'p4-q-5', type: 'question_pad', questionKey: 'life_after_death', x: 0, y: 9.8, z: -80.2, w: 3.6, h: 0.35, d: 3.2, color: '#34D399', label: 'Beyond Life?' },
                    { id: 'p4-q-6', type: 'question_pad', questionKey: 'does_god_care', x: 5.4, y: 9.8, z: -80.2, w: 3.6, h: 0.35, d: 3.2, color: '#FB923C', label: 'Does God Care?' }
                ])
            })
        ])
    });
}

function buildAfterSessionCourse() {
    return Object.freeze({
        courseId: 'alpha-session-1-after',
        sessionNumber: 1,
        mode: 'after',
        title: 'Life to the Full',
        modeLabel: 'After-Session · John 10:10 Remix Gauntlet',
        durationLabel: '8–10 min · 4 Acts',
        goldTargetMs: 450000,
        silverTargetMs: 600000,
        meterType: 'steady_flame',
        meterLabel: 'Steady Light',
        relicKey: 'welcome_lantern_table',
        relicName: 'Welcome Lantern Table',
        briefingIntro: 'A harder 4-Act remix inspired by John 10:10 & John 14:6: seal your Steady Light at the Living Flame Fountain, leap Performance Pressure beams, choose 3 mid-air Truth-Jump Bridges, and guide 4 Seekers back to the Welcome Table.',
        briefingTip: 'Tip: On Truth-Jump Spans, land on the glowing truth lane to lock the bridge solid — wrong lanes crumble in 0.4s!',
        reflectionHeadline: 'Welcome Lantern Table Relic Unlocked',
        reflectionNote: ZERO_PRESSURE_NOTE,
        keyVerseRef: 'John 10:10 · John 14:6',
        keyVerseText: 'I have come so they may have life — and have it to the full.',
        bigQuestions: ALPHA_SESSION1_BIG_QUESTIONS,
        acts: Object.freeze([
            // -----------------------------------------------------------------
            // ACT 1 · POWER-OUT FESTIVAL (THE DIMMING TOWER)
            // -----------------------------------------------------------------
            Object.freeze({
                actNum: 1,
                title: 'Power-Out Festival',
                subtitle: 'The Dimming Tower',
                cue: 'Hype orbs shatter here! Dash across crumbling bridges to the Living Flame Fountain.',
                skyTop: '#0F172A',
                skyMid: '#334155',
                skyBottom: '#64748B',
                fogColor: '#1E293B',
                fogDensity: 0.010,
                ambientHex: '#E2E8F0',
                sunHex: '#FDBA74',
                spawn: Object.freeze({ x: 0, y: 1.0, z: 0 }),
                fallY: -10,
                obstacles: Object.freeze([
                    { id: 'a1-start', type: 'solid', x: 0, y: 0, z: 0, w: 6.2, h: 1.0, d: 6.2, color: '#334155', label: 'Dim Festival' },
                    { id: 'a1-crumb1', type: 'crumbling', x: 0, y: 0.4, z: -7.2, w: 3.1, h: 0.7, d: 3.1, color: '#64748B' },
                    { id: 'a1-shatter1', type: 'collectible', x: 0, y: 1.75, z: -7.2, orbKind: 'shatter', label: 'Dim Hype', color: '#94A3B8' },
                    { id: 'a1-crumb2', type: 'crumbling', x: -2.8, y: 0.9, z: -14.0, w: 3.0, h: 0.7, d: 3.0, color: '#64748B' },
                    { id: 'a1-crumb3', type: 'crumbling', x: 2.8, y: 1.4, z: -20.8, w: 3.0, h: 0.7, d: 3.0, color: '#64748B' },
                    { id: 'a1-shatter2', type: 'collectible', x: 2.8, y: 2.75, z: -20.8, orbKind: 'shatter', label: 'Empty Clout', color: '#94A3B8' },
                    { id: 'a1-mid1', type: 'solid', x: 0, y: 1.8, z: -28.6, w: 5.4, h: 0.9, d: 5.4, color: '#475569' },
                    { id: 'a1-sweep1', type: 'sweeper', x: 0, y: 2.7, z: -28.6, length: 5.0, radius: 0.34, speed: 2.1, color: '#94A3B8' },
                    { id: 'a1-move1', type: 'moving', x: 0, y: 2.2, z: -36.8, w: 3.0, h: 0.7, d: 3.0, color: '#64748B', axis: 'x', amp: 3.8, speed: 1.95, phase: 0 },
                    { id: 'a1-bounce1', type: 'bounce', x: 0, y: 2.4, z: -44.2, w: 3.0, h: 0.6, d: 3.0, launchVy: 18.2, color: '#F59E0B', label: 'Lift Pad' },
                    { id: 'a1-crumb4', type: 'crumbling', x: 0, y: 6.2, z: -53.0, w: 3.0, h: 0.7, d: 3.0, color: '#64748B' },
                    { id: 'a1-crumb5', type: 'crumbling', x: 0, y: 6.6, z: -60.2, w: 2.9, h: 0.7, d: 2.9, color: '#64748B' },
                    { id: 'a1-fountain-deck', type: 'solid', x: 0, y: 7.0, z: -69.2, w: 7.4, h: 1.0, d: 7.4, color: '#78350F', label: 'Living Flame' },
                    { id: 'a1-fountain', type: 'collectible', x: 0, y: 8.35, z: -68.4, orbKind: 'fountain_seal', label: 'Seal Steady Light', color: '#FBBF24' },
                    { id: 'a1-cp', type: 'checkpoint', x: 0, y: 7.6, z: -70.8, w: 4.6, h: 3.6, d: 1.2, color: '#F59E0B', actFinish: true, label: 'Steady Light Sealed' }
                ])
            }),

            // -----------------------------------------------------------------
            // ACT 2 · VALLEY OF LOW VIEWS (UNCONDITIONAL ANCHOR RUN)
            // -----------------------------------------------------------------
            Object.freeze({
                actNum: 2,
                title: 'Valley of Low Views',
                subtitle: 'Unconditional Anchor Run',
                cue: 'Your Steady Light never leaks! Leap Pressure Beams & ride Anchor Pads across chasms.',
                skyTop: '#0C4A6E',
                skyMid: '#0284C7',
                skyBottom: '#FEF3C7',
                fogColor: '#0E3A5E',
                fogDensity: 0.0085,
                ambientHex: '#FEF3C7',
                sunHex: '#FDE68A',
                spawn: Object.freeze({ x: 0, y: 1.0, z: 0 }),
                fallY: -10,
                obstacles: Object.freeze([
                    { id: 'a2-start', type: 'solid', x: 0, y: 0, z: 0, w: 6.0, h: 1.0, d: 6.0, color: '#1E3A8A', label: 'Anchor Rim' },
                    { id: 'a2-cat1', type: 'moving', x: 0, y: 0.4, z: -8.2, w: 2.6, h: 0.65, d: 4.4, color: '#0284C7', axis: 'x', amp: 3.6, speed: 1.9, phase: 0 },
                    { id: 'a2-pad1', type: 'solid', x: 0, y: 0.8, z: -16.8, w: 5.4, h: 0.9, d: 5.4, color: '#1E293B' },
                    { id: 'a2-pressure1', type: 'sweeper', x: 0, y: 1.7, z: -16.8, length: 5.2, radius: 0.34, speed: 2.25, color: '#EF4444', label: 'Pressure Beam' },
                    // Anchor launch across long chasm
                    { id: 'a2-anchor1', type: 'bounce', x: 0, y: 1.0, z: -23.6, w: 3.1, h: 0.6, d: 3.1, launchVy: 18.8, isAnchorPad: true, color: '#F59E0B', label: 'Anchor Pad' },
                    { id: 'a2-mid1', type: 'solid', x: 0, y: 4.8, z: -34.2, w: 5.2, h: 0.9, d: 5.2, color: '#1E293B' },
                    { id: 'a2-pressure2', type: 'sweeper', x: 0, y: 5.7, z: -34.2, length: 5.0, radius: 0.34, speed: -2.4, color: '#EF4444' },
                    { id: 'a2-cat2', type: 'moving', x: -1.8, y: 5.2, z: -42.6, w: 2.5, h: 0.65, d: 4.0, color: '#0EA5E9', axis: 'x', amp: 3.8, speed: 2.1, phase: 1.0 },
                    { id: 'a2-cat3', type: 'moving', x: 1.8, y: 5.6, z: -50.8, w: 2.5, h: 0.65, d: 4.0, color: '#0EA5E9', axis: 'y', amp: 1.4, speed: 1.8, phase: 0.5 },
                    { id: 'a2-anchor2', type: 'bounce', x: 0, y: 5.8, z: -58.6, w: 3.1, h: 0.6, d: 3.1, launchVy: 19.0, isAnchorPad: true, color: '#F59E0B', label: 'Anchor Pad' },
                    { id: 'a2-mid2', type: 'solid', x: 0, y: 9.6, z: -69.4, w: 5.6, h: 0.9, d: 5.6, color: '#1E293B' },
                    { id: 'a2-pressure3', type: 'sweeper', x: 0, y: 10.5, z: -69.4, length: 5.2, radius: 0.34, speed: 2.5, color: '#EF4444' },
                    { id: 'a2-van1', type: 'vanishing', x: 0, y: 9.8, z: -77.2, w: 3.2, h: 0.7, d: 3.2, cycleSec: 3.2, onSec: 2.0, phase: 0, color: '#FBBF24' },
                    { id: 'a2-end-deck', type: 'solid', x: 0, y: 10.0, z: -85.8, w: 7.0, h: 1.0, d: 7.0, color: '#1E3A8A' },
                    { id: 'a2-cp', type: 'checkpoint', x: 0, y: 10.6, z: -86.6, w: 4.6, h: 3.6, d: 1.2, color: '#F59E0B', actFinish: true, label: 'Act 2 Clear' }
                ])
            }),

            // -----------------------------------------------------------------
            // ACT 3 · UNMASKED BRIDGES (THE TRUTH-JUMP SPAN)
            // -----------------------------------------------------------------
            Object.freeze({
                actNum: 3,
                title: 'Unmasked Bridges',
                subtitle: 'The Truth-Jump Span',
                cue: 'Jump onto the matching Session 1 truth lane to lock the bridge — wrong lanes crumble in 0.4s!',
                skyTop: '#1E1B4B',
                skyMid: '#4338CA',
                skyBottom: '#FDE68A',
                fogColor: '#272052',
                fogDensity: 0.0085,
                ambientHex: '#FEF3C7',
                sunHex: '#FCD34D',
                spawn: Object.freeze({ x: 0, y: 1.0, z: 0 }),
                fallY: -10,
                obstacles: Object.freeze([
                    // Span 1 launch pad
                    { id: 'a3-start', type: 'solid', x: 0, y: 0, z: 0, w: 7.4, h: 1.0, d: 6.4, color: '#312E81', label: 'Span 1 · Love' },
                    {
                        id: 'a3-truth-span1',
                        type: 'truth_lanes',
                        spanNum: 1,
                        prompt: 'What kind of love never runs dry?',
                        y: 0.2,
                        z: -10.5,
                        laneWidth: 3.2,
                        laneDepth: 8.6,
                        lanes: [
                            { x: -4.4, label: 'Earn Every Like', isTruth: false },
                            { x: 0, label: 'Unconditional Love', isTruth: true },
                            { x: 4.4, label: 'Hide Your Flaws', isTruth: false }
                        ]
                    },
                    // Span 2 checkpoint & launch pad
                    { id: 'a3-pad2', type: 'solid', x: 0, y: 0.4, z: -21.2, w: 7.6, h: 1.0, d: 6.6, color: '#312E81', label: 'Span 2 · Identity' },
                    { id: 'a3-cp2', type: 'checkpoint', x: 0, y: 1.0, z: -20.2, w: 4.2, h: 3.2, d: 1.0, color: '#38BDF8', actFinish: false, label: 'Span 2 Save' },
                    {
                        id: 'a3-truth-span2',
                        type: 'truth_lanes',
                        spanNum: 2,
                        prompt: 'What frees us from the Mask Maze?',
                        y: 0.8,
                        z: -31.8,
                        laneWidth: 3.2,
                        laneDepth: 8.6,
                        lanes: [
                            { x: -4.4, label: 'Fit In With Masks', isTruth: false },
                            { x: 0, label: 'Chase Every Trend', isTruth: false },
                            { x: 4.4, label: 'Fully Known & Welcome', isTruth: true }
                        ]
                    },
                    // Span 3 checkpoint & launch pad
                    { id: 'a3-pad3', type: 'solid', x: 0, y: 1.2, z: -42.6, w: 7.6, h: 1.0, d: 6.6, color: '#312E81', label: 'Span 3 · John 10:10' },
                    { id: 'a3-cp3', type: 'checkpoint', x: 0, y: 1.8, z: -41.6, w: 4.2, h: 3.2, d: 1.0, color: '#38BDF8', actFinish: false, label: 'Span 3 Save' },
                    {
                        id: 'a3-truth-span3',
                        type: 'truth_lanes',
                        spanNum: 3,
                        prompt: 'What does Jesus promise in John 10:10?',
                        y: 1.6,
                        z: -53.2,
                        laneWidth: 3.2,
                        laneDepth: 8.6,
                        lanes: [
                            { x: -4.4, label: 'Life to the Full', isTruth: true },
                            { x: 0, label: 'Leaking Thrills', isTruth: false },
                            { x: 4.4, label: 'Perform to Belong', isTruth: false }
                        ]
                    },
                    { id: 'a3-move-end', type: 'moving', x: 0, y: 2.0, z: -63.6, w: 3.6, h: 0.7, d: 3.6, color: '#F59E0B', axis: 'x', amp: 3.4, speed: 1.85, phase: 0 },
                    { id: 'a3-end-deck', type: 'solid', x: 0, y: 2.4, z: -72.8, w: 7.2, h: 1.0, d: 7.2, color: '#1E1B4B' },
                    { id: 'a3-cp', type: 'checkpoint', x: 0, y: 3.0, z: -73.6, w: 4.6, h: 3.6, d: 1.2, color: '#F59E0B', actFinish: true, label: 'Act 3 Clear' }
                ])
            }),

            // -----------------------------------------------------------------
            // ACT 4 · WELCOME TO THE TABLE (4-SEEKER RESCUE GAUNTLET)
            // -----------------------------------------------------------------
            Object.freeze({
                actNum: 4,
                title: 'Welcome to the Table',
                subtitle: '4-Seeker Rescue Gauntlet',
                cue: 'Climb the 4 sky-islands to reach all 4 Seekers, then step onto the glowing Welcome Table!',
                skyTop: '#1E1B4B',
                skyMid: '#B45309',
                skyBottom: '#FEF3C7',
                fogColor: '#3B1E30',
                fogDensity: 0.008,
                ambientHex: '#FFFBEB',
                sunHex: '#FDE68A',
                spawn: Object.freeze({ x: 0, y: 1.0, z: 0 }),
                fallY: -10,
                seekersRequired: 4,
                obstacles: Object.freeze([
                    // Central Welcome Table Hub
                    { id: 'a4-hub', type: 'solid', x: 0, y: 0, z: 0, w: 9.0, h: 1.0, d: 9.0, color: '#78350F', label: 'Welcome Plaza' },
                    { id: 'a4-table', type: 'goal_table', x: 0, y: 0.65, z: 0, w: 3.2, h: 0.7, d: 3.2, color: '#F59E0B', label: 'Welcome Table', seekersRequired: 4 },

                    // Sky-Island 1 (West) — Bounce chain to Seeker 1
                    { id: 'a4-w-b1', type: 'bounce', x: -7.8, y: 0.3, z: 0, w: 3.0, h: 0.6, d: 3.0, launchVy: 17.2, color: '#22C55E' },
                    { id: 'a4-w-isle', type: 'solid', x: -16.2, y: 3.8, z: 0, w: 5.6, h: 0.9, d: 5.6, color: '#1E293B', label: 'Island 1' },
                    { id: 'a4-w-sweep', type: 'sweeper', x: -16.2, y: 4.7, z: 0, length: 5.0, radius: 0.32, speed: 2.1, color: '#F97316' },
                    { id: 'a4-seeker-1', type: 'collectible', x: -17.4, y: 5.15, z: 0, orbKind: 'seeker', seekerIndex: 1, label: 'Seeker 1 (?)', color: '#FDE047', bridgeTo: { x: -4.5, y: 0.2, z: 0 } },

                    // Sky-Island 2 (East) — Crumbling + Moving to Seeker 2
                    { id: 'a4-e-c1', type: 'crumbling', x: 7.4, y: 0.6, z: 0, w: 3.0, h: 0.7, d: 3.0, color: '#F59E0B' },
                    { id: 'a4-e-m1', type: 'moving', x: 13.8, y: 1.6, z: 0, w: 3.0, h: 0.7, d: 3.0, color: '#0EA5E9', axis: 'z', amp: 3.2, speed: 1.9, phase: 0 },
                    { id: 'a4-e-isle', type: 'solid', x: 20.6, y: 2.4, z: 0, w: 5.4, h: 0.9, d: 5.4, color: '#1E293B', label: 'Island 2' },
                    { id: 'a4-seeker-2', type: 'collectible', x: 21.6, y: 3.75, z: 0, orbKind: 'seeker', seekerIndex: 2, label: 'Seeker 2 (?)', color: '#FDE047', bridgeTo: { x: 4.5, y: 0.2, z: 0 } },

                    // Sky-Island 3 (North-Left) — Vanishing tiles + double sweepers to Seeker 3
                    { id: 'a4-n-v1', type: 'vanishing', x: -3.2, y: 0.8, z: -8.2, w: 3.2, h: 0.7, d: 3.2, cycleSec: 3.2, onSec: 2.1, phase: 0, color: '#38BDF8' },
                    { id: 'a4-n-b1', type: 'bounce', x: -6.4, y: 1.2, z: -15.2, w: 3.0, h: 0.6, d: 3.0, launchVy: 17.8, color: '#22C55E' },
                    { id: 'a4-nw-isle', type: 'solid', x: -10.5, y: 5.0, z: -23.4, w: 5.8, h: 0.9, d: 5.8, color: '#1E293B', label: 'Island 3' },
                    { id: 'a4-nw-sweep1', type: 'sweeper', x: -10.5, y: 5.9, z: -23.4, length: 5.2, radius: 0.32, speed: 2.1, color: '#EF4444' },
                    { id: 'a4-nw-sweep2', type: 'sweeper', x: -10.5, y: 6.7, z: -23.4, length: 4.2, radius: 0.28, speed: -2.5, color: '#FB923C' },
                    { id: 'a4-seeker-3', type: 'collectible', x: -10.5, y: 6.35, z: -24.6, orbKind: 'seeker', seekerIndex: 3, label: 'Seeker 3 (?)', color: '#FDE047', bridgeTo: { x: -2.0, y: 0.2, z: -4.5 } },

                    // Sky-Island 4 (North-Right) — Bounce + Hidden Sprite side ledge + Seeker 4
                    { id: 'a4-ne-m1', type: 'moving', x: 4.2, y: 1.0, z: -8.6, w: 3.0, h: 0.7, d: 3.0, color: '#A855F7', axis: 'x', amp: 2.8, speed: 1.9, phase: 0.8 },
                    { id: 'a4-ne-b1', type: 'bounce', x: 7.4, y: 1.4, z: -16.0, w: 3.0, h: 0.6, d: 3.0, launchVy: 18.0, color: '#F59E0B' },
                    { id: 'a4-ne-isle', type: 'solid', x: 11.2, y: 5.2, z: -24.2, w: 5.8, h: 0.9, d: 5.8, color: '#1E293B', label: 'Island 4' },
                    { id: 'a4-seeker-4', type: 'collectible', x: 11.2, y: 6.55, z: -25.2, orbKind: 'seeker', seekerIndex: 4, label: 'Seeker 4 (?)', color: '#FDE047', bridgeTo: { x: 2.0, y: 0.2, z: -4.5 } },
                    // Optional skill-jump side ledge for Hidden Ember Sprite!
                    { id: 'a4-sprite-hop', type: 'crumbling', x: 17.6, y: 5.6, z: -24.2, w: 2.7, h: 0.65, d: 2.7, color: '#FBBF24' },
                    { id: 'a4-sprite-ledge', type: 'solid', x: 22.8, y: 6.0, z: -24.2, w: 3.4, h: 0.8, d: 3.4, color: '#78350F', label: 'Hidden Ledge' },
                    { id: 'a4-hidden-sprite', type: 'hidden_sprite', x: 22.8, y: 7.4, z: -24.2, color: '#FDE047', label: 'Ember Sprite' }
                ])
            })
        ])
    });
}

export const SESSION1_PRE_COURSE = buildPreSessionCourse();
export const SESSION1_AFTER_COURSE = buildAfterSessionCourse();

export function getSession1Course(mode = 'pre') {
    return String(mode).toLowerCase() === 'after'
        ? SESSION1_AFTER_COURSE
        : SESSION1_PRE_COURSE;
}

export const KoinoniaAlphaSession1 = Object.freeze({
    sessionNumber: 1,
    bigQuestions: ALPHA_SESSION1_BIG_QUESTIONS,
    zeroPressureNote: ZERO_PRESSURE_NOTE,
    pastoralDisclaimer: OBBY_PASTORAL_DISCLAIMER,
    courses: Object.freeze({
        pre: SESSION1_PRE_COURSE,
        after: SESSION1_AFTER_COURSE
    }),
    getCourse: getSession1Course
});

if (typeof window !== 'undefined') {
    window.KoinoniaAlphaSession1 = KoinoniaAlphaSession1;
}
