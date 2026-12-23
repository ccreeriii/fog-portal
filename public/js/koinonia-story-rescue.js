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

    dispose() {
        if (this.ctx) {
            try {
                this.ctx.close().catch(() => {});
            } catch (_err) {}
            this.ctx = null;
        }
    }
}

// Reusable scratch vectors (zero per-frame allocations)
const _tmpMove = new THREE.Vector3();
const _tmpCamTarget = new THREE.Vector3();
const _tmpCamLook = new THREE.Vector3();
const _tmpDummy = new THREE.Object3D();

const KoinoniaStoryRescueEngine = {
    isOpenFlag: false,
    options: {},
    story: null,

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
        elapsedSec: 0,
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
        fullStoryExpanded: false,
        lastHudSecond: -1
    },

    isOpen() {
        return Boolean(this.isOpenFlag);
    },

    resolveStory(slug, providedStory) {
        const cleanSlug = String(slug || (providedStory && providedStory.slug) || 'journey-to-bethlehem').trim().toLowerCase();
        const fallback = FALLBACK_STORIES[cleanSlug] || FALLBACK_STORIES['journey-to-bethlehem'];
        if (providedStory && typeof providedStory === 'object') {
            return {
                ...fallback,
                ...providedStory,
                slug: providedStory.slug || fallback.slug,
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
    },

    resetRunState() {
        const s = this.story;
        const rs = this.runState;
        rs.phase = 'spark';
        rs.elapsedSec = 0;
        rs.completedBeats = 0;
        rs.spriteFound = false;
        rs.microCue = (s && Array.isArray(s.microCues) && s.microCues[0]) || 'Follow the warm path ahead.';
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
        rs.companionJoined = s && s.slug === 'journey-to-bethlehem';
        rs.suppliesCollected = 0;
        rs.totalSupplies = 3;
        rs.innsChecked = 0;
        rs.lostSheepFound = false;
        rs.chimeCooldown = 1.8;
        rs.submitting = false;
        rs.submitResult = null;
        rs.submitError = '';
        rs.offlineQueued = false;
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
        const isEco = String(this.options.graphicsMode || 'standard') === 'eco';
        const isRestMode = Boolean(this.options.isRestMode);
        const palette = story.skyPalette || {};

        const scene = new THREE.Scene();
        const fogColor = isRestMode ? '#141937' : (palette.fogColor || '#1e293b');
        scene.fog = new THREE.FogExp2(fogColor, isEco ? (palette.fogDensity || 0.015) * 0.8 : (palette.fogDensity || 0.015));

        const aspect = Math.max(0.4, window.innerWidth / Math.max(1, window.innerHeight));
        const camera = new THREE.PerspectiveCamera(50, aspect, 0.2, 180);

        // Sky dome
        scene.add(createGradientSkyDome(palette, isRestMode));

        // Warm low-poly lighting
        const hemi = new THREE.HemisphereLight(
            isRestMode ? 0x6366f1 : 0xfff3d6,
            0x2d241c,
            isRestMode ? 0.65 : 0.9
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
        const groundMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(palette.groundColor || '#4d6b47'),
            roughness: 0.94,
            flatShading: true
        });
        const ground = new THREE.Mesh(new THREE.CircleGeometry(62, 32), groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.position.set(0, 0, -16);
        ground.receiveShadow = !isEco;
        scene.add(ground);

        // Instanced environmental props (rolling hills / olive trees / boulders)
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
        const sp = story.hiddenSpritePos || { x: -11, y: 1.15, z: -15 };
        const spriteGroup = new THREE.Group();
        spriteGroup.position.set(sp.x, sp.y || 1.15, sp.z);
        const spriteCore = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.36, 0),
            new THREE.MeshBasicMaterial({ color: 0xfef08a })
        );
        const spriteHalo = new THREE.Mesh(
            new THREE.RingGeometry(0.5, 0.74, 20),
            new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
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
            spriteCollected: false,
            activeTarget: new THREE.Vector3(0, 0, -8),
            // Template-specific collections
            collectibles: [],
            inns: [],
            goalMarker: null,
            companionGroup: null,
            detourGems: [],
            sheepInstanced: null,
            sheepBaseData: [],
            lostSheepGroup: null,
            chimeRing: null,
            chimeRingAge: 0,
            crowdClusters: [],
            orbitBreadGroup: null,
            twelveBasketsGroup: null,
            bounds: { minX: -22, maxX: 22, minZ: -42, maxZ: 12 }
        };

        if (story.template === 'escort_mercy') {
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
        const rs = this.runState;
        if (!s) {
            return { stepNum: 1, totalSteps: 3, label: 'Follow the golden beacon' };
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
        this.renderHUD();
    },

    completeStoryRun() {
        if (this.runState.phase === 'summary') return;
        this.runState.phase = 'summary';
        this.runState.completedBeats = Math.max(this.story.requiredBeats || 3, this.runState.completedBeats);
        this.input.keys.clear();
        this.input.joyPointerId = null;
        this.input.joyX = 0;
        this.input.joyY = 0;
        this.audio.playVictory();
        this.renderHUD();
        void this.submitStoryCompletion();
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
        const wholeSec = Math.floor(rs.elapsedSec);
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
            const speed = 6.2;
            _tmpMove.set((mx / mag) * norm * speed * dt, 0, (mz / mag) * norm * speed * dt);
            p.x = Math.max(world.bounds.minX, Math.min(world.bounds.maxX, p.x + _tmpMove.x));
            p.z = Math.max(world.bounds.minZ, Math.min(world.bounds.maxZ, p.z + _tmpMove.z));
            world.playerGroup.rotation.y = Math.atan2(_tmpMove.x, _tmpMove.z);
            if (world.avatarParts) {
                world.avatarParts.position.y = 0.02 + Math.abs(Math.sin(tSec * 9.5)) * 0.09;
            }
        } else if (world.avatarParts) {
            world.avatarParts.position.y = 0.02;
        }

        // Hidden Ember Sprite check (Silver stamp)
        if (!world.spriteCollected && world.spriteGroup) {
            const dSprite = Math.hypot(p.x - world.spriteGroup.position.x, p.z - world.spriteGroup.position.z);
            if (dSprite < 2.2) {
                world.spriteCollected = true;
                world.spriteGroup.visible = false;
                rs.spriteFound = true;
                this.audio.playSpriteFound();
                this.setMicroCue('Hidden Ember Sprite found!');
                this.updateHudDynamic();
            }
        }

        // Template-specific step logic
        if (world.template === 'escort_mercy') {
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
        const rs = this.runState;
        const playing = rs.phase === 'playing';
        const muteIcon = this.audio.muted ? '🔇' : '🔊';
        const obj = this.getActiveObjective();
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

    updateHudTimer() {
        const el = this.hudEl && this.hudEl.querySelector('[data-ksr-timer]');
        if (el && this.story) {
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

    renderSummaryCard() {
        if (!this.cardEl || !this.story) return;
        const s = this.story;
        const rs = this.runState;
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
                    <div class="ksr-stamps-row" aria-label="Story Mastery Stamps">
                        <div class="ksr-stamp ${stamps.bronze ? 'ksr-stamp--earned' : ''}">
                            <span class="ksr-stamp__icon" aria-hidden="true">🥉</span>
                            <strong>Bronze</strong>
                            <small>Story Completed</small>
                        </div>
                        <div class="ksr-stamp ${stamps.silver ? 'ksr-stamp--earned' : ''}">
                            <span class="ksr-stamp__icon" aria-hidden="true">🥈</span>
                            <strong>Silver</strong>
                            <small>${stamps.silver ? 'Ember Sprite Found' : 'Find Hidden Sprite'}</small>
                        </div>
                        <div class="ksr-stamp ${stamps.gold ? 'ksr-stamp--earned' : ''}">
                            <span class="ksr-stamp__icon" aria-hidden="true">🥇</span>
                            <strong>Gold</strong>
                            <small>${escapeHtml(formatClock(res.durationSeconds || rs.elapsedSec))} / ${escapeHtml(formatClock(s.parSeconds))}</small>
                        </div>
                    </div>

                    <div class="ksr-rewards-strip">
                        ${rs.submitting
                            ? '<span class="ksr-reward-chip">Saving progress…</span>'
                            : rewardChips.map((c) => `<span class="ksr-reward-chip">${escapeHtml(c)}</span>`).join('')}
                    </div>

                    ${rs.offlineQueued ? '<p class="ksr-offline-note">📡 Saved offline — your stamps &amp; rewards will sync automatically when you reconnect.</p>' : ''}
                    ${rs.submitError ? `<p class="ksr-offline-note">${escapeHtml(rs.submitError)}</p>` : ''}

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

            if (target.closest('[data-ksr-close]')) {
                this.audio.playSoftClick();
                this.close();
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
                const currentOpts = { ...this.options, story: currentStory };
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
