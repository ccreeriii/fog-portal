/* ==========================================================================
   FOG Portal v169 — Koinonia (Living Community Island & Alpha Youth Companion)
   Expanded Open-Map 3D Archipelago (8 Core Districts + Dynamic Custom Landmarks),
   Stylized Burning Bush Centerpiece & 8-Seat Online Campfire Circle,
   Animated Bridge-Aware Character Walk-to-Landmark Exploration,
   Minimalist Collapsible Top/Bottom HUD (Minimal/Full View Toggle),
   Real-Life Community Mirror Engine, Role/Committee 3D Visual Accessories,
   1-Tap Shareable Island Postcards (Story 9:16 & Square 1:1),
   Matthew 6 Incognito & Privacy Controls, Youth-Safe Preset Fellowship,
   Alpha Youth 10-Session Companion & Dedicated Alpha Youth Day Amphitheater,
   Live Sanctuary Presence, Healthy Screen-Time Guardrails & Starry Rest Mode,
   Dynamic Activity Log, Async Blessings, Daily 3D Lantern Rescue & Live 2–4P Co-Op
   public/js/ember-haven-3d.js

   Strict Architecture & Hygiene Contract:
   - Imports Three.js strictly from local /vendor/three/three.module.min.js.
   - 60 FPS Mobile WebGL Hygiene: antialias, powerPreference high-performance,
     DPR clamped <= 2, THREE.PCFShadowMap, ACESFilmicToneMapping, InstancedMesh,
     on-demand synchronous frame readback,
     RAF pause on document.hidden / close, EventSource.close() & full GPU dispose() on exit.
   - 100% delegated event listeners (ZERO inline dynamic click/change/submit handlers).
   - Strict escapeHtml() on every dynamic string.
   - Seamless online + offline solo support via FogOfflineCache & FogOfflineOutbox.
   - Zero-downtime window aliases: window.Koinonia === window.Koinonia3D === window.EmberHaven3D.
   ========================================================================== */

import * as THREE from '/vendor/three/three.module.min.js';
import {
    ALPHA_YOUTH_CHAPTERS_FALLBACK,
    buildSanctuaryRelicsGroup,
    updateSanctuaryRelics,
    createChapterStage
} from './ember-haven-chapters.js?v=169';
import {
    DEFAULT_ARCHIPELAGO_PLACES,
    getDistrictChipLabel,
    createArchipelagoWorld,
    syncArchipelagoLandmarks,
    updateArchipelagoWorld,
    pickArchipelagoLandmark,
    flyCameraToPlace,
    updateArchipelagoCamera,
    CAMERA_MIN_RADIUS,
    CAMERA_MAX_RADIUS,
    formatAvatarFirstName,
    buildBurningBushCenterpiece,
    buildCampfireSeatingCircle,
    createPilgrimAvatar,
    createPlayerWalkerController,
    startWalkToPlace,
    updatePlayerWalk
} from './koinonia-world-map.js?v=169';
import {
    composeKoinoniaPostcard
} from './koinonia-postcard.js?v=169';

const TREE_STAGE_THRESHOLDS = [0, 100, 300, 600, 1000, 1600, 2500];
const TREE_STAGE_NAMES = [
    'Kindled Bush',
    'Glowing Ember Bush',
    'Burning Bush',
    'Sacred Flame',
    'Golden Flame Crown',
    'Radiant Sanctuary Fire',
    'Eternal Burning Bush'
];
const LANTERN_LEVEL_THRESHOLDS = [0, 40, 120, 260, 500];
const MISSION_DURATION_SEC = 90;
const TOTAL_TRAVELERS = 7;
const TOTAL_BEACONS = 3;
const FLAME_PULSE_COOLDOWN_SEC = 6.0;
const FLAME_PULSE_REVEAL_SEC = 4.6;
const OVERLAY_ID = 'emberHavenOverlay';
const MUTE_STORAGE_KEY = 'fog_ember_haven_muted';
const BRIEFING_SEEN_KEY = 'fog_ember_haven_briefing_seen_v1';
const HUD_MODE_STORAGE_KEY = 'fog_koinonia_hud_mode_v1';
const PRESENCE_HEARTBEAT_MS = 20000;
const PLAYTIME_HEARTBEAT_MS = 30000;
const COOP_POSE_SYNC_INTERVAL_MS = 120;
const COOP_PLAYER_COLORS = [
    { name: 'Gold', cloak: 0xd97706, hood: 0x92400e, scarf: 0xfde68a, lantern: 0xfef3c7, hex: '#D97706', bg: '#FEF3C7' },
    { name: 'Coral', cloak: 0xea580c, hood: 0x9a3412, scarf: 0xfdba74, lantern: 0xffedd5, hex: '#EA580C', bg: '#FFEDD5' },
    { name: 'Teal', cloak: 0x0d9488, hood: 0x115e59, scarf: 0x99f6e4, lantern: 0xccfbf1, hex: '#0D9488', bg: '#CCFBF1' },
    { name: 'Violet', cloak: 0x7c3aed, hood: 0x5b21b6, scarf: 0xddd6fe, lantern: 0xede9fe, hex: '#7C3AED', bg: '#EDE9FE' }
];

// ============================================================================
// Security & Formatting Helpers
// ============================================================================
function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getManilaDateKeyLocal(nowDate = new Date()) {
    try {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: 'Asia/Manila',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(nowDate);
        const map = {};
        for (let i = 0; i < parts.length; i += 1) {
            if (parts[i].type !== 'literal') map[parts[i].type] = parts[i].value;
        }
        return `${map.year}-${map.month}-${map.day}`;
    } catch (_err) {
        return nowDate.toISOString().slice(0, 10);
    }
}

function computeStageInfoLocal(communityWater) {
    const water = Math.max(0, Math.floor(Number(communityWater) || 0));
    let idx = 0;
    for (let i = 0; i < TREE_STAGE_THRESHOLDS.length; i += 1) {
        if (water >= TREE_STAGE_THRESHOLDS[i]) idx = i;
    }
    const floor = TREE_STAGE_THRESHOLDS[idx];
    const next = idx + 1 < TREE_STAGE_THRESHOLDS.length ? TREE_STAGE_THRESHOLDS[idx + 1] : null;
    const pct = next ? Math.max(0, Math.min(100, Math.round(((water - floor) / (next - floor)) * 100))) : 100;
    return {
        stage: idx + 1,
        stageName: TREE_STAGE_NAMES[idx] || TREE_STAGE_NAMES[0],
        currentStageFloor: floor,
        nextStageWater: next,
        stageProgressPct: pct
    };
}

function computeLanternLevelLocal(sparks) {
    const s = Math.max(0, Math.floor(Number(sparks) || 0));
    let lvl = 1;
    for (let i = 0; i < LANTERN_LEVEL_THRESHOLDS.length; i += 1) {
        if (s >= LANTERN_LEVEL_THRESHOLDS[i]) lvl = i + 1;
    }
    return Math.min(5, Math.max(1, lvl));
}

function createOfflineDefaultState() {
    const dateKey = getManilaDateKeyLocal();
    const member = (typeof window !== 'undefined' && window.currentMember) || {};
    const name = String(member.name || member.full_name || 'FOG Guardian').trim() || 'FOG Guardian';
    const stage = computeStageInfoLocal(0);
    return {
        ok: true,
        offlineFallback: true,
        dateKey,
        dailySeed: `fog-${dateKey}`,
        wateredToday: false,
        rescuedToday: false,
        rescueLpClaimedToday: false,
        todayBestRescueScore: 0,
        lifePoints: 0,
        profile: {
            youth_id: Number(member.id) || 0,
            display_name: name,
            full_name: name,
            first_name: name.split(/\s+/)[0] || 'Guardian',
            living_water: 0,
            ember_sparks: 0,
            streak_days: 0,
            best_streak: 0,
            last_watered_date: null,
            lantern_level: 1,
            total_rescued: 0,
            best_rescue_score: 0,
            sanctuary_theme: 'golden_hour'
        },
        sanctuary: {
            id: 1,
            community_water_total: 0,
            community_sparks_total: 0,
            tree_stage: stage.stage,
            treeStage: stage.stage,
            stage_name: stage.stageName,
            stageName: stage.stageName,
            stage_floor_water: stage.currentStageFloor,
            next_stage_water: stage.nextStageWater,
            nextStageWater: stage.nextStageWater,
            stage_progress_pct: stage.stageProgressPct,
            total_rescued: 0
        },
        leaderboard: [],
        teammates: [],
        unlockedRelics: [],
        campaignSummary: {
            completedCount: 0,
            spritesFoundCount: 0,
            totalSessions: 10,
            openAll: true,
            unlockedUpTo: 10,
            seasonLabel: 'Alpha Youth Series'
        },
        blessings: {
            receivedToday: [],
            sentToday: [],
            sentCountToday: 0,
            dailyCap: 3,
            remainingToday: 3
        }
    };
}

// ============================================================================
// Deterministic Seeded PRNG (Shared Daily Valley Layout)
// ============================================================================
function hashSeedString(seedStr) {
    let h = 2166136261 >>> 0;
    const str = String(seedStr || 'fog-default');
    for (let i = 0; i < str.length; i += 1) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function mulberry32(seedInt) {
    let a = seedInt >>> 0;
    return function nextRandom() {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ============================================================================
// Zero-Asset Procedural Web Audio Soundscape
// ============================================================================
class EmberAudio {
    constructor() {
        this.ctx = null;
        this.muted = false;
        try {
            this.muted = localStorage.getItem(MUTE_STORAGE_KEY) === '1';
        } catch (_err) {
            this.muted = false;
        }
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

    toggleMute() {
        this.muted = !this.muted;
        try {
            localStorage.setItem(MUTE_STORAGE_KEY, this.muted ? '1' : '0');
        } catch (_err) {}
        if (!this.muted) {
            this.playSoftClick();
        }
        return this.muted;
    }

    playTone(freq, { type = 'sine', startOffset = 0, duration = 0.25, gain = 0.12, endFreq = null } = {}) {
        const ctx = this.ensureContext();
        if (!ctx) return;
        const now = ctx.currentTime + startOffset;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq && endFreq > 0) {
            osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
        }
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(gain, now + Math.min(0.03, duration * 0.2));
        env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(env);
        env.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
    }

    playSoftClick() {
        this.playTone(540, { type: 'triangle', duration: 0.08, gain: 0.07, endFreq: 720 });
    }

    playArrivalChime() {
        this.playTone(659.25, { type: 'sine', startOffset: 0, duration: 0.2, gain: 0.085 });
        this.playTone(880.0, { type: 'sine', startOffset: 0.07, duration: 0.28, gain: 0.095 });
        this.playTone(1174.66, { type: 'triangle', startOffset: 0.14, duration: 0.34, gain: 0.075 });
    }

    playWaterChime() {
        const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
        notes.forEach((n, idx) => {
            this.playTone(n, { type: 'sine', startOffset: idx * 0.075, duration: 0.36, gain: 0.1 });
        });
    }

    playBlessingComet() {
        this.playTone(392.0, { type: 'triangle', startOffset: 0, duration: 0.35, gain: 0.1, endFreq: 783.99 });
        this.playTone(587.33, { type: 'sine', startOffset: 0.12, duration: 0.42, gain: 0.09, endFreq: 1174.66 });
        this.playTone(1046.5, { type: 'sine', startOffset: 0.28, duration: 0.5, gain: 0.08 });
    }

    playFlamePulse() {
        this.playTone(165, { type: 'sawtooth', startOffset: 0, duration: 0.32, gain: 0.06, endFreq: 95 });
        this.playTone(440, { type: 'triangle', startOffset: 0.03, duration: 0.42, gain: 0.11, endFreq: 880 });
        this.playTone(659.25, { type: 'sine', startOffset: 0.1, duration: 0.48, gain: 0.08 });
    }

    playBeaconLight() {
        const chord = [349.23, 440.0, 523.25, 698.46];
        chord.forEach((n, idx) => {
            this.playTone(n, { type: 'triangle', startOffset: idx * 0.06, duration: 0.55, gain: 0.1 });
        });
    }

    playTravelerFound() {
        this.playTone(783.99, { type: 'sine', startOffset: 0, duration: 0.16, gain: 0.1 });
        this.playTone(1046.5, { type: 'sine', startOffset: 0.1, duration: 0.26, gain: 0.11 });
    }

    playEscortDeliver(comboCount = 1) {
        const base = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        const steps = Math.min(base.length, Math.max(2, comboCount + 1));
        for (let i = 0; i < steps; i += 1) {
            this.playTone(base[i], { type: 'triangle', startOffset: i * 0.07, duration: 0.38, gain: 0.11 });
        }
    }

    playShadowSlow() {
        this.playTone(180, { type: 'sawtooth', startOffset: 0, duration: 0.22, gain: 0.06, endFreq: 110 });
    }

    playVictoryFanfare() {
        const fanfare = [523.25, 659.25, 783.99, 1046.5, 1174.66, 1318.5];
        fanfare.forEach((n, idx) => {
            this.playTone(n, { type: 'triangle', startOffset: idx * 0.09, duration: 0.52, gain: 0.11 });
        });
    }

    dispose() {
        if (this.ctx && typeof this.ctx.close === 'function') {
            this.ctx.close().catch(() => {});
        }
        this.ctx = null;
    }
}

// ============================================================================
// GPU Resource Disposal Helper
// ============================================================================
function disposeMaterial(mat) {
    if (!mat) return;
    if (Array.isArray(mat)) {
        mat.forEach(disposeMaterial);
        return;
    }
    const texProps = ['map', 'alphaMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'normalMap', 'bumpMap'];
    for (let i = 0; i < texProps.length; i += 1) {
        const tex = mat[texProps[i]];
        if (tex && typeof tex.dispose === 'function') {
            tex.dispose();
        }
    }
    if (typeof mat.dispose === 'function') {
        mat.dispose();
    }
}

function disposeObjectTree(root) {
    if (!root) return;
    root.traverse((obj) => {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') {
            obj.geometry.dispose();
        }
        if (obj.material) {
            disposeMaterial(obj.material);
        }
    });
}

// ============================================================================
// Stylized Sky Gradient Dome Helper
// ============================================================================
function createGradientSkyDome(topHex, midHex, bottomHex, radius = 140) {
    const geom = new THREE.SphereGeometry(radius, 24, 16);
    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const topC = new THREE.Color(topHex);
    const midC = new THREE.Color(midHex);
    const botC = new THREE.Color(bottomHex);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i += 1) {
        const y = pos.getY(i) / radius; // -1..1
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

function createNameTagSprite(labelText, accentHex = '#FDBA74') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx2d = canvas.getContext('2d');
    if (ctx2d) {
        const clean = String(labelText || 'Guardian').trim().slice(0, 18) || 'Guardian';
        ctx2d.clearRect(0, 0, canvas.width, canvas.height);
        ctx2d.fillStyle = 'rgba(20, 18, 36, 0.84)';
        ctx2d.strokeStyle = accentHex || '#FDBA74';
        ctx2d.lineWidth = 4;
        const x = 10;
        const y = 10;
        const w = canvas.width - 20;
        const h = canvas.height - 20;
        const r = 20;
        ctx2d.beginPath();
        ctx2d.moveTo(x + r, y);
        ctx2d.lineTo(x + w - r, y);
        ctx2d.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx2d.lineTo(x + w, y + h - r);
        ctx2d.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx2d.lineTo(x + r, y + h);
        ctx2d.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx2d.lineTo(x, y + r);
        ctx2d.quadraticCurveTo(x, y, x + r, y);
        ctx2d.closePath();
        ctx2d.fill();
        ctx2d.stroke();

        ctx2d.font = 'bold 24px system-ui, -apple-system, Segoe UI, sans-serif';
        ctx2d.fillStyle = '#FAF8F5';
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'middle';
        ctx2d.fillText(clean, canvas.width / 2, canvas.height / 2 + 1);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.4, 0.6, 1);
    return sprite;
}

function createCoopTeammateAvatar(playerInfo) {
    const color = COOP_PLAYER_COLORS[Math.abs(Number(playerInfo && playerInfo.colorIndex) || 0) % COOP_PLAYER_COLORS.length];
    const group = new THREE.Group();

    const cloak = new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 1.38, 7),
        new THREE.MeshStandardMaterial({ color: color.cloak, roughness: 0.78, flatShading: true })
    );
    cloak.position.y = 0.72;
    cloak.castShadow = true;
    group.add(cloak);

    const scarf = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.09, 6, 12),
        new THREE.MeshStandardMaterial({ color: color.scarf, roughness: 0.65 })
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.25;
    group.add(scarf);

    const pHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xfde6c4, roughness: 0.7 })
    );
    pHead.position.y = 1.56;
    group.add(pHead);

    const hood = new THREE.Mesh(
        new THREE.ConeGeometry(0.36, 0.45, 7),
        new THREE.MeshStandardMaterial({ color: color.hood, roughness: 0.8, flatShading: true })
    );
    hood.position.set(0, 1.78, -0.05);
    hood.rotation.x = -0.22;
    group.add(hood);

    const staffGroup = new THREE.Group();
    staffGroup.position.set(0.46, 0.95, 0.22);
    const staffStick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.05, 1.85, 6),
        new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.9 })
    );
    staffGroup.add(staffStick);

    const lanternBulb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshBasicMaterial({ color: color.lantern })
    );
    lanternBulb.position.set(0, 0.72, 0.22);
    staffGroup.add(lanternBulb);

    const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.7, 0.95, 24),
        new THREE.MeshBasicMaterial({
            color: color.cloak,
            transparent: true,
            opacity: 0.45,
            side: THREE.DoubleSide,
            depthWrite: false
        })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.08;
    group.add(halo);
    group.add(staffGroup);

    const nameSprite = createNameTagSprite(
        (playerInfo && (playerInfo.firstName || playerInfo.displayName)) || 'Teammate',
        color.hex
    );
    nameSprite.position.set(0, 2.55, 0);
    group.add(nameSprite);

    const pulseRing = new THREE.Mesh(
        new THREE.RingGeometry(0.6, 1.2, 32),
        new THREE.MeshBasicMaterial({
            color: color.scarf,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            depthWrite: false
        })
    );
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.position.y = 0.26;
    group.add(pulseRing);

    return {
        group,
        cloak,
        staffGroup,
        pulseRing,
        color
    };
}

// ============================================================================
// Main Controller
// ============================================================================
const EmberHavenEngine = {
    isOpenFlag: false,
    mode: 'sanctuary', // 'sanctuary' | 'rescue' | 'chapter'
    state: null,
    webglAvailable: true,
    audio: new EmberAudio(),

    overlayEl: null,
    canvasHostEl: null,
    hudEl: null,
    sheetEl: null,
    briefingEl: null,
    toastTimer: null,
    promptTimer: null,
    hintTimer: null,

    // Minimalist Collapsible HUD State (v169 — persisted via fog_koinonia_hud_mode_v1)
    hudState: {
        mode: 'minimal', // 'minimal' | 'full'
        statusPopoverOpen: false,
        dockExpanded: false,
        mapStripOpen: false,
        actionsPopoverOpen: false,
        hintDismissed: false
    },

    // Alpha Youth 10-Session Companion Campaign State (v164)
    campaignState: {
        loaded: false,
        loading: false,
        canManagePacing: false,
        savingPacing: false,
        errorMsg: '',
        selectedSession: null,
        selectedPlayMode: 'before',
        selectedFruitChoice: '',
        lastDebriefPromptText: '',
        lastCelebrationText: '',
        settings: {
            openAll: true,
            unlockedUpTo: 10,
            seasonLabel: 'Alpha Youth Series'
        },
        chapters: ALPHA_YOUTH_CHAPTERS_FALLBACK.map((ch) => ({
            ...ch,
            lockedByLeader: false,
            unlockedByLeader: true,
            isPlayableNow: Boolean(ch.playable),
            status: ch.playable ? 'available' : 'coming_soon',
            progress: {
                completedBefore: false,
                completedAfter: false,
                relicUnlocked: false,
                spriteFound: false,
                bestScore: 0,
                lifePointsAwarded: 0
            }
        })),
        unlockedRelics: [],
        completedCount: 0,
        spritesFoundCount: 0
    },

    // Scene 3 (Alpha Youth Playable 3D Chapter) references
    chapterCtx: null,

    // Live Sanctuary Presence (Scene 1)
    presenceTimer: null,
    presenceOnlineCount: 1,
    presenceVisitors: [],

    // Real-Life Community Mirror, Dynamic Screen-Time & External Activities State (v166–v167)
    playtimeTimer: null,
    leaderTab: 'pacing', // 'pacing' | 'screentime' | 'categories' | 'places'
    mirrorState: {
        loaded: false,
        loading: false,
        savingExternal: false,
        savingSettings: false,
        savingCategory: false,
        externalFormOpen: false,
        errorMsg: '',
        settingsError: '',
        categoryError: '',
        data: null
    },

    // Expanded Open-Map 3D Archipelago Places Registry State (v167)
    placesState: {
        loaded: false,
        loading: false,
        savingPlace: false,
        togglingPlaceId: null,
        errorMsg: '',
        canManagePlaces: false,
        activePlaceSlug: null,
        places: DEFAULT_ARCHIPELAGO_PLACES.map((p) => ({ ...p })),
        leaderPlaces: []
    },

    // Matthew 6 Privacy & Humility Preferences State (v168)
    preferencesState: {
        loaded: false,
        saving: false,
        incognito_mode: 0,
        share_first_name_only: 1,
        errorMsg: ''
    },

    // 1-Tap Shareable Island Postcard State (v168–v169)
    postcardState: {
        format: 'story', // 'story' | 'square'
        snapshotDataUrl: '',
        composedDataUrl: '',
        composedBlob: null,
        composedFilename: 'koinonia-postcard.png',
        composing: false,
        errorMsg: ''
    },

    // Youth-Safe Structured Preset Fellowship State (v168 — ZERO free text)
    fellowshipState: {
        loaded: false,
        loading: false,
        sending: false,
        tab: 'cheers', // 'cheers' | 'blessings'
        selectedTeammateId: null,
        selectedReaction: 'clap',
        selectedPreset: 'god_bless',
        reactions: {
            clap: '👏',
            pray: '🙏',
            fire: '🔥',
            growth: '🌱',
            heart: '❤️'
        },
        presets: {
            hi: 'Hi!',
            god_bless: 'God bless!',
            great_job: 'Great job serving!',
            see_you_gig: 'See you at GiG!',
            praying: 'Praying for you!',
            lets_go: "Let's go!"
        },
        receivedToday: [],
        sentTodayCount: 0,
        dailyLimit: 10,
        remainingToday: 10,
        teammates: [],
        errorMsg: ''
    },

    // Live 2–4P Co-Op State (Lobby + Scene 2 SSE)
    coopState: {
        active: false,
        code: null,
        room: null,
        eventSource: null,
        busy: false,
        errorMsg: '',
        lastPoseSentAt: 0,
        lastSentX: 0,
        lastSentZ: 0,
        pendingBeacons: new Set(),
        pendingPickups: new Set(),
        pendingDeliver: false
    },

    renderer: null,
    scene: null,
    camera: null,
    rafId: null,
    lastFrameMs: 0,
    elapsedSec: 0,
    pausedByVisibility: false,

    // Scene 1 (Sanctuary) references
    sanctuaryCtx: null,
    // Scene 2 (Rescue) references
    rescueCtx: null,

    // Open-Map Orbit, Pinch-Zoom & Fly-To Camera State (Scene 1)
    orbitState: {
        dragging: false,
        pointerId: null,
        activePointers: new Map(),
        pinchStartDist: 0,
        pinchStartRadius: 32.5,
        wasPinch: false,
        startX: 0,
        startY: 0,
        lastX: 0,
        lastY: 0,
        movedDist: 0,
        azimuth: 0.42,
        targetAzimuth: 0.42,
        elevation: 0.48,
        targetElevation: 0.48,
        radius: 32.5,
        targetRadius: 32.5,
        lookX: 0,
        lookY: 1.6,
        lookZ: 0,
        targetLookX: 0,
        targetLookY: 1.6,
        targetLookZ: 0,
        focusSlug: null
    },

    // Rescue input state (Scene 2)
    inputState: {
        keys: new Set(),
        joyPointerId: null,
        joyX: 0,
        joyY: 0,
        joyOriginX: 0,
        joyOriginY: 0
    },

    boundHandlers: null,

    isOpen() {
        return Boolean(this.isOpenFlag);
    },

    loadHudModePreference() {
        let saved = 'minimal';
        try {
            saved = localStorage.getItem(HUD_MODE_STORAGE_KEY) === 'full' ? 'full' : 'minimal';
        } catch (_err) {
            saved = 'minimal';
        }
        this.hudState.mode = saved;
        this.hudState.dockExpanded = saved === 'full';
        this.hudState.mapStripOpen = saved === 'full';
        this.hudState.statusPopoverOpen = false;
        this.hudState.actionsPopoverOpen = false;
        this.hudState.hintDismissed = false;
    },

    toggleHudViewMode() {
        this.audio.playSoftClick();
        const nextMode = this.hudState.mode === 'full' ? 'minimal' : 'full';
        this.hudState.mode = nextMode;
        this.hudState.dockExpanded = nextMode === 'full';
        this.hudState.mapStripOpen = nextMode === 'full';
        this.hudState.statusPopoverOpen = false;
        this.hudState.actionsPopoverOpen = false;
        try {
            localStorage.setItem(HUD_MODE_STORAGE_KEY, nextMode);
        } catch (_err) {}
        this.renderHUD();
        this.showToast(
            nextMode === 'full'
                ? '👁️ Full View — live stats & quick actions shown'
                : '👁️ Minimal View — maximum 3D island visibility'
        );
    },

    closeHudPopovers(shouldRender = false) {
        const hadOpen = this.hudState.statusPopoverOpen || this.hudState.actionsPopoverOpen;
        this.hudState.statusPopoverOpen = false;
        this.hudState.actionsPopoverOpen = false;
        if (hadOpen && shouldRender) {
            this.renderHUD();
        }
    },

    toggleStatusPopover() {
        this.audio.playSoftClick();
        this.hudState.statusPopoverOpen = !this.hudState.statusPopoverOpen;
        this.hudState.actionsPopoverOpen = false;
        this.renderHUD();
    },

    toggleDockExpanded() {
        this.audio.playSoftClick();
        this.hudState.dockExpanded = !this.hudState.dockExpanded;
        this.hudState.actionsPopoverOpen = false;
        this.hudState.statusPopoverOpen = false;
        if (this.hudState.dockExpanded) {
            this.hudState.mapStripOpen = true;
        }
        this.renderHUD();
    },

    toggleMapStrip() {
        this.audio.playSoftClick();
        this.hudState.mapStripOpen = !this.hudState.mapStripOpen;
        this.hudState.actionsPopoverOpen = false;
        this.renderHUD();
    },

    toggleActionsPopover() {
        this.audio.playSoftClick();
        this.hudState.actionsPopoverOpen = !this.hudState.actionsPopoverOpen;
        this.hudState.statusPopoverOpen = false;
        this.renderHUD();
    },

    scheduleHintAutoFade() {
        if (this.hintTimer) {
            clearTimeout(this.hintTimer);
            this.hintTimer = null;
        }
        this.hudState.hintDismissed = false;
        this.hintTimer = setTimeout(() => {
            this.hintTimer = null;
            this.dismissSanctuaryHint();
        }, 3500);
    },

    dismissSanctuaryHint() {
        if (this.hintTimer) {
            clearTimeout(this.hintTimer);
            this.hintTimer = null;
        }
        if (this.hudState.hintDismissed) return;
        this.hudState.hintDismissed = true;
        const pill = this.hudEl && this.hudEl.querySelector('[data-eh-hint-pill]');
        if (pill) {
            pill.classList.add('eh-hint-pill--hidden');
            pill.hidden = true;
        }
    },

    async open() {
        if (this.isOpenFlag) return;
        this.isOpenFlag = true;
        this.mode = 'sanctuary';
        this.state = createOfflineDefaultState();
        this.loadHudModePreference();

        this.ensureOverlayDOM();
        this.overlayEl.hidden = false;
        this.overlayEl.setAttribute('aria-hidden', 'false');
        document.body.classList.add('eh-body-locked');

        this.bindGlobalListeners();
        this.initRenderer();
        this.renderHUD();
        this.scheduleHintAutoFade();

        if (this.webglAvailable) {
            this.buildSanctuaryScene();
            this.startLoop();
        } else {
            this.renderWebGLFallback();
            this.startPresenceHeartbeat();
        }

        this.maybeShowFirstLaunchBriefing();
        await Promise.all([
            this.fetchState(),
            this.fetchMirrorData()
        ]);
        this.startPlaytimeHeartbeat();
    },

    close() {
        if (!this.isOpenFlag) return;
        this.isOpenFlag = false;
        this.stopPresenceHeartbeat();
        this.stopPlaytimeHeartbeat();
        this.leaveCoopRoom(true);
        this.stopLoop();
        this.unbindGlobalListeners();
        this.teardownActiveScene();
        this.disposeRenderer();
        this.audio.dispose();

        if (this.toastTimer) {
            clearTimeout(this.toastTimer);
            this.toastTimer = null;
        }
        if (this.promptTimer) {
            clearTimeout(this.promptTimer);
            this.promptTimer = null;
        }
        if (this.hintTimer) {
            clearTimeout(this.hintTimer);
            this.hintTimer = null;
        }
        if (this.overlayEl) {
            this.overlayEl.hidden = true;
            this.overlayEl.setAttribute('aria-hidden', 'true');
            if (this.canvasHostEl) this.canvasHostEl.innerHTML = '';
            if (this.sheetEl) {
                this.sheetEl.hidden = true;
                this.sheetEl.innerHTML = '';
            }
            if (this.briefingEl) {
                this.briefingEl.hidden = true;
                this.briefingEl.innerHTML = '';
            }
        }
        document.body.classList.remove('eh-body-locked');
        this.orbitState.dragging = false;
        this.orbitState.pointerId = null;
        if (this.orbitState.activePointers && typeof this.orbitState.activePointers.clear === 'function') {
            this.orbitState.activePointers.clear();
        }
        this.inputState.keys.clear();
        this.inputState.joyPointerId = null;
        this.inputState.joyX = 0;
        this.inputState.joyY = 0;
    },

    ensureOverlayDOM() {
        let overlay = document.getElementById(OVERLAY_ID);
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = OVERLAY_ID;
            overlay.className = 'eh-overlay';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            overlay.setAttribute('aria-label', 'Koinonia Living Community Island');
            overlay.hidden = true;
            overlay.innerHTML = `
                <div class="eh-canvas-host" data-eh-canvas-host="1"></div>
                <div class="eh-hud" data-eh-hud="1"></div>
                <div class="eh-sheet-backdrop" data-eh-sheet="1" hidden></div>
                <div class="eh-sheet-backdrop eh-briefing-backdrop eh-sheet-backdrop--center" data-eh-briefing="1" hidden></div>
            `;
            document.body.appendChild(overlay);
        }
        this.overlayEl = overlay;
        this.canvasHostEl = overlay.querySelector('[data-eh-canvas-host]');
        this.hudEl = overlay.querySelector('[data-eh-hud]');
        this.sheetEl = overlay.querySelector('[data-eh-sheet]');
        this.briefingEl = overlay.querySelector('[data-eh-briefing]');
    },

    initRenderer() {
        this.disposeRenderer();
        this.webglAvailable = true;
        try {
            const renderer = new THREE.WebGLRenderer({
                antialias: true,
                powerPreference: 'high-performance'
            });
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.setSize(window.innerWidth, window.innerHeight);
            renderer.shadowMap.enabled = true;
            renderer.shadowMap.type = THREE.PCFShadowMap;
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            renderer.toneMappingExposure = 1.12;
            renderer.outputColorSpace = THREE.SRGBColorSpace;

            this.canvasHostEl.innerHTML = '';
            this.canvasHostEl.appendChild(renderer.domElement);
            this.renderer = renderer;
        } catch (_err) {
            this.webglAvailable = false;
            this.renderer = null;
        }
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

    captureSnapshot() {
        if (!this.webglAvailable || !this.renderer || !this.scene || !this.camera) {
            return '';
        }
        try {
            // Single synchronous render immediately before readback avoids extra GPU buffer overhead
            this.renderer.render(this.scene, this.camera);
            if (this.renderer.domElement && typeof this.renderer.domElement.toDataURL === 'function') {
                return this.renderer.domElement.toDataURL('image/png');
            }
        } catch (_err) {
            return '';
        }
        return '';
    },

    teardownActiveScene() {
        if (this.hintTimer) {
            clearTimeout(this.hintTimer);
            this.hintTimer = null;
        }
        if (this.sanctuaryCtx) {
            if (this.sanctuaryCtx.burningBushHandle && typeof this.sanctuaryCtx.burningBushHandle.dispose === 'function') {
                this.sanctuaryCtx.burningBushHandle.dispose();
            }
            if (this.sanctuaryCtx.seatingCircle && typeof this.sanctuaryCtx.seatingCircle.dispose === 'function') {
                this.sanctuaryCtx.seatingCircle.dispose();
            }
            if (this.sanctuaryCtx.playerWalker && typeof this.sanctuaryCtx.playerWalker.dispose === 'function') {
                this.sanctuaryCtx.playerWalker.dispose();
            }
            if (this.sanctuaryCtx.presenceMeshes && typeof this.sanctuaryCtx.presenceMeshes.values === 'function') {
                for (const entry of this.sanctuaryCtx.presenceMeshes.values()) {
                    if (entry && entry.avatar && typeof entry.avatar.dispose === 'function') {
                        entry.avatar.dispose();
                    } else if (entry && entry.group) {
                        disposeObjectTree(entry.group);
                    }
                }
                this.sanctuaryCtx.presenceMeshes.clear();
            }
            if (this.sanctuaryCtx.worldCtx && typeof this.sanctuaryCtx.worldCtx.dispose === 'function') {
                this.sanctuaryCtx.worldCtx.dispose();
            }
        }
        if (this.chapterCtx && this.chapterCtx.stage && typeof this.chapterCtx.stage.dispose === 'function') {
            this.chapterCtx.stage.dispose();
            this.scene = null;
        } else if (this.scene) {
            disposeObjectTree(this.scene);
            this.scene = null;
        }
        this.camera = null;
        this.sanctuaryCtx = null;
        this.rescueCtx = null;
        this.chapterCtx = null;
    },

    renderWebGLFallback() {
        if (!this.canvasHostEl) return;
        this.canvasHostEl.innerHTML = `
            <div class="eh-fallback-stage">
                <div class="eh-fallback-card">
                    <div class="eh-fallback-card__icon" aria-hidden="true">🌿</div>
                    <h3>3D View Unavailable on This Device</h3>
                    <p>Your browser could not start WebGL for the 3D island, but you can still water the Community Tree, keep your daily streak alive, and send Spark Blessings to teammates below.</p>
                    <button type="button" class="eh-btn-secondary" data-ember-haven-action="close">Return to FOG Arcade</button>
                </div>
            </div>
        `;
    },

    // ========================================================================
    // API & Offline Sync Layer
    // ========================================================================
    async fetchState() {
        try {
            const res = await fetch('/api/ember-haven/state', {
                method: 'GET',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.state = data;
                if (Array.isArray(data.unlockedRelics)) {
                    this.campaignState.unlockedRelics = data.unlockedRelics;
                    this.campaignState.completedCount = data.unlockedRelics.length;
                }
                if (this.mode === 'sanctuary' && this.sanctuaryCtx) {
                    this.rebuildCommunityTree(data.sanctuary ? data.sanctuary.tree_stage : 1);
                    this.syncSanctuaryRelics();
                    this.syncSanctuaryMirrorVisuals();
                    this.syncSanctuaryPresenceSprites();
                }
                this.renderHUD();
                return data;
            }
        } catch (_err) {
            // Keep graceful offline default state
        }
        this.renderHUD();
        return this.state;
    },

    async handleWaterAction() {
        if (!this.state) return;
        if (this.state.wateredToday) {
            this.showToast('You already tended the Living Vine today — come back tomorrow!');
            return;
        }

        // Immediate tactile visual & audio feedback
        this.audio.playWaterChime();
        this.spawnWaterDropletArc();

        const isOfflineNow = !navigator.onLine || window.koinoniaAuthStatus === 'offline-readonly';
        try {
            const res = await fetch('/api/ember-haven/water', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ action: 'daily_water' })
            });
            const data = await res.json().catch(() => ({}));

            if (data && (data.queuedOffline || data.offlineQueued || res.status === 202)) {
                this.applyOptimisticWater();
                this.showToast('💧 Saved offline — Living Water & +15 LP will sync automatically when online!');
                return;
            }

            if (res.ok && data && data.ok) {
                if (data.alreadyWateredToday) {
                    this.state.wateredToday = true;
                    this.renderHUD();
                    this.showToast('Sanctuary already tended today!');
                    return;
                }
                if (data.profile) this.state.profile = data.profile;
                if (data.sanctuary) this.state.sanctuary = data.sanctuary;
                this.state.wateredToday = true;
                this.rebuildCommunityTree(this.state.sanctuary.tree_stage, true);
                this.renderHUD();
                const lpMsg = data.lifePointsAwarded > 0 ? ` · +${data.lifePointsAwarded} Life Points` : '';
                const stageMsg = data.stageUp ? ` 🌟 Tree grew to Stage ${this.state.sanctuary.tree_stage}!` : '';
                this.showToast(`💧 +${data.waterAwarded} Living Water · 🔥 ${data.streakDays}-day streak${lpMsg}${stageMsg}`);
                if (typeof window.V6Gamification !== 'undefined' && typeof window.V6Gamification.loadMyPoints === 'function') {
                    window.V6Gamification.loadMyPoints();
                }
                return;
            }

            if (isOfflineNow) {
                this.applyOptimisticWater();
                this.showToast('💧 Saved offline — will sync automatically when online!');
            } else {
                this.showToast(data && data.error ? data.error : 'Could not tend the sanctuary right now.');
            }
        } catch (_err) {
            if (isOfflineNow) {
                this.applyOptimisticWater();
                this.showToast('💧 Saved offline — will sync automatically when online!');
            } else {
                this.showToast('Connection hiccup — please try again in a moment.');
            }
        }
    },

    applyOptimisticWater() {
        if (!this.state) return;
        this.state.wateredToday = true;
        this.state.profile.living_water = (this.state.profile.living_water || 0) + 25;
        this.state.profile.streak_days = (this.state.profile.streak_days || 0) + 1;
        this.state.profile.best_streak = Math.max(this.state.profile.best_streak || 0, this.state.profile.streak_days);
        const nextCommunityWater = (this.state.sanctuary.community_water_total || 0) + 25;
        const stageInfo = computeStageInfoLocal(nextCommunityWater);
        this.state.sanctuary.community_water_total = nextCommunityWater;
        this.state.sanctuary.tree_stage = stageInfo.stage;
        this.state.sanctuary.treeStage = stageInfo.stage;
        this.state.sanctuary.stage_name = stageInfo.stageName;
        this.state.sanctuary.stageName = stageInfo.stageName;
        this.state.sanctuary.next_stage_water = stageInfo.nextStageWater;
        this.state.sanctuary.nextStageWater = stageInfo.nextStageWater;
        this.state.sanctuary.stage_progress_pct = stageInfo.stageProgressPct;
        this.rebuildCommunityTree(stageInfo.stage, true);
        this.renderHUD();
    },

    async handleBlessTeammate(toYouthId, displayName) {
        const targetId = Number(toYouthId);
        if (!Number.isSafeInteger(targetId) || targetId <= 0) return;

        this.audio.playBlessingComet();
        this.spawnBlessingComet();

        try {
            const res = await fetch('/api/ember-haven/bless', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ to_youth_id: targetId, kind: 'spark' })
            });
            const data = await res.json().catch(() => ({}));

            if (data && (data.queuedOffline || data.offlineQueued || res.status === 202)) {
                this.applyOptimisticBlessing(targetId);
                this.renderBlessingsSheet();
                this.showToast(`✨ Spark Blessing for ${displayName} saved offline — syncs when online!`);
                return;
            }

            if (res.ok && data && data.ok) {
                if (data.profile) this.state.profile = data.profile;
                if (data.sanctuary) this.state.sanctuary = data.sanctuary;
                if (this.state.blessings) {
                    this.state.blessings.sentCountToday = data.sentCountToday;
                    this.state.blessings.remainingToday = data.remainingToday;
                    if (data.blessing) {
                        this.state.blessings.sentToday = [data.blessing, ...(this.state.blessings.sentToday || [])];
                    }
                }
                if (Array.isArray(this.state.teammates)) {
                    this.state.teammates = this.state.teammates.map((t) => (
                        Number(t.youth_id) === targetId ? { ...t, blessed_today: true } : t
                    ));
                }
                this.rebuildCommunityTree(this.state.sanctuary.tree_stage, true);
                this.renderHUD();
                this.renderBlessingsSheet();
                this.showToast(`✨ Spark sent to ${displayName}! +5 Sparks & +10 Community Water`);
                return;
            }

            this.showToast(data && data.error ? data.error : 'Could not send blessing right now.');
        } catch (_err) {
            this.showToast('Unable to send blessing right now — please try again.');
        }
    },

    applyOptimisticBlessing(targetId) {
        if (!this.state) return;
        this.state.profile.ember_sparks = (this.state.profile.ember_sparks || 0) + 5;
        this.state.profile.lantern_level = computeLanternLevelLocal(this.state.profile.ember_sparks);
        const nextCW = (this.state.sanctuary.community_water_total || 0) + 10;
        const stageInfo = computeStageInfoLocal(nextCW);
        this.state.sanctuary.community_water_total = nextCW;
        this.state.sanctuary.tree_stage = stageInfo.stage;
        this.state.sanctuary.stage_name = stageInfo.stageName;
        this.state.sanctuary.next_stage_water = stageInfo.nextStageWater;
        this.state.sanctuary.stage_progress_pct = stageInfo.stageProgressPct;
        if (this.state.blessings) {
            this.state.blessings.sentCountToday = Math.min(3, (this.state.blessings.sentCountToday || 0) + 1);
            this.state.blessings.remainingToday = Math.max(0, 3 - this.state.blessings.sentCountToday);
        }
        if (Array.isArray(this.state.teammates)) {
            this.state.teammates = this.state.teammates.map((t) => (
                Number(t.youth_id) === targetId ? { ...t, blessed_today: true } : t
            ));
        }
        this.rebuildCommunityTree(stageInfo.stage, true);
        this.renderHUD();
    },

    async submitRescueCompletion({ rescuedCount, beaconsLit, durationSec, mapSeed }) {
        const payload = {
            rescued_count: Math.max(0, Math.min(12, Math.floor(rescuedCount))),
            beacons_lit: Math.max(0, Math.min(6, Math.floor(beaconsLit))),
            duration_sec: Math.max(5, Math.min(300, Math.round(durationSec))),
            map_seed: mapSeed,
            mode: 'solo_daily'
        };

        const previewScore = payload.rescued_count * 150 + payload.beacons_lit * 120
            + (payload.rescued_count > 0 ? Math.max(0, Math.round((120 - Math.min(payload.duration_sec, 120)) * 2)) : 0)
            + (payload.rescued_count >= 7 ? 300 : 0)
            + (payload.beacons_lit >= 3 ? 150 : 0);
        const previewSparks = payload.rescued_count * 6 + payload.beacons_lit * 8 + (payload.rescued_count >= 7 ? 12 : 0);
        const previewWater = (payload.rescued_count === 0 && payload.beacons_lit === 0)
            ? 5
            : (10 + payload.rescued_count * 3 + payload.beacons_lit * 5);

        try {
            const res = await fetch('/api/ember-haven/rescue/complete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));

            if (data && (data.queuedOffline || data.offlineQueued || res.status === 202)) {
                return {
                    ok: true,
                    queuedOffline: true,
                    rescuedCount: payload.rescued_count,
                    beaconsLit: payload.beacons_lit,
                    durationSec: payload.duration_sec,
                    score: previewScore,
                    sparksEarned: previewSparks,
                    waterEarned: previewWater,
                    lifePointsAwarded: 0,
                    statusMessage: 'Saved offline — XP will sync automatically when online'
                };
            }

            if (res.ok && data && data.ok) {
                if (data.profile) this.state.profile = data.profile;
                if (data.sanctuary) this.state.sanctuary = data.sanctuary;
                this.state.rescuedToday = true;
                if (typeof window.V6Gamification !== 'undefined' && typeof window.V6Gamification.loadMyPoints === 'function') {
                    window.V6Gamification.loadMyPoints();
                }
                return {
                    ok: true,
                    queuedOffline: false,
                    rescuedCount: payload.rescued_count,
                    beaconsLit: payload.beacons_lit,
                    durationSec: payload.duration_sec,
                    score: data.score,
                    sparksEarned: data.sparksEarned,
                    waterEarned: data.waterEarned,
                    lifePointsAwarded: data.lifePointsAwarded,
                    dailyLpAlreadyClaimed: data.dailyLpAlreadyClaimed,
                    lanternUpgraded: data.lanternUpgraded,
                    lanternLevel: data.profile ? data.profile.lantern_level : 1,
                    statusMessage: data.lifePointsAwarded > 0
                        ? `+${data.lifePointsAwarded} FOG Life Points credited to your account!`
                        : (data.dailyLpAlreadyClaimed
                            ? 'Daily Rescue Life Points already earned today — Sparks & Living Water added!'
                            : 'Rescue logged to your Sanctuary profile!')
                };
            }
        } catch (_err) {
            // Fall back to offline notice if fetch failed
        }

        return {
            ok: true,
            queuedOffline: true,
            rescuedCount: payload.rescued_count,
            beaconsLit: payload.beacons_lit,
            durationSec: payload.duration_sec,
            score: previewScore,
            sparksEarned: previewSparks,
            waterEarned: previewWater,
            lifePointsAwarded: 0,
            statusMessage: 'Saved offline — XP will sync automatically when online'
        };
    },

    // ========================================================================
    // SCENE 1: THE LIVING VINE SANCTUARY ISLAND (3D HUB)
    // ========================================================================
    buildSanctuaryScene() {
        this.teardownActiveScene();
        this.mode = 'sanctuary';

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(0x2a1f36, 0.0072);

        const camera = new THREE.PerspectiveCamera(46, window.innerWidth / Math.max(1, window.innerHeight), 0.25, 320);
        this.placesState.activePlaceSlug = null;
        this.orbitState.azimuth = 0.42;
        this.orbitState.targetAzimuth = 0.42;
        flyCameraToPlace(this.orbitState, null, { isOverview: true, viewportWidth: window.innerWidth });
        this.orbitState.elevation = this.orbitState.targetElevation;
        this.orbitState.radius = this.orbitState.targetRadius;
        this.orbitState.lookX = this.orbitState.targetLookX;
        this.orbitState.lookY = this.orbitState.targetLookY;
        this.orbitState.lookZ = this.orbitState.targetLookZ;

        // Golden-hour gradient sky dome + Starry Rest Mode sky dome & stars (v166–v167)
        const goldenSkyDome = createGradientSkyDome(0x1b1938, 0xc8643a, 0x3b223d, 168);
        scene.add(goldenSkyDome);

        const starrySkyDome = createGradientSkyDome(0x070b1e, 0x16224a, 0x1e1b4b, 166);
        starrySkyDome.visible = false;
        scene.add(starrySkyDome);

        const starCount = 200;
        const starPositions = new Float32Array(starCount * 3);
        const starRng = mulberry32(16601);
        for (let i = 0; i < starCount; i += 1) {
            const theta = starRng() * Math.PI * 2;
            const phi = starRng() * Math.PI * 0.44;
            const rad = 110 + starRng() * 32;
            starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * rad;
            starPositions[i * 3 + 1] = Math.cos(phi) * rad + 8;
            starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * rad;
        }
        const starGeo = new THREE.BufferGeometry();
        starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
        const starMat = new THREE.PointsMaterial({
            color: 0xfef3c7,
            size: 0.85,
            transparent: true,
            opacity: 0.92,
            depthWrite: false
        });
        const starField = new THREE.Points(starGeo, starMat);
        starField.visible = false;
        scene.add(starField);

        // Golden-hour lights (expanded shadow frustum across the open-map archipelago)
        const hemi = new THREE.HemisphereLight(0xffd7a8, 0x2c3448, 0.94);
        scene.add(hemi);

        const sun = new THREE.DirectionalLight(0xffc98b, 1.85);
        sun.position.set(24, 30, 18);
        sun.castShadow = true;
        sun.shadow.mapSize.width = 1024;
        sun.shadow.mapSize.height = 1024;
        sun.shadow.camera.near = 2;
        sun.shadow.camera.far = 96;
        sun.shadow.camera.left = -26;
        sun.shadow.camera.right = 26;
        sun.shadow.camera.top = 26;
        sun.shadow.camera.bottom = -26;
        sun.shadow.bias = -0.0005;
        scene.add(sun);

        const fillLight = new THREE.DirectionalLight(0x88b4ff, 0.44);
        fillLight.position.set(-22, 14, -18);
        scene.add(fillLight);

        // Floating Archipelago Root (gently bobs above the ocean)
        const islandGroup = new THREE.Group();
        scene.add(islandGroup);

        const rng = mulberry32(42167);
        const worldCtx = createArchipelagoWorld({ scene, islandGroup, rng });

        // Glowing Campfire Gate Archway on Inner North Path (tappable portal to Scene 2 Daily Rescue!)
        const gateGroup = new THREE.Group();
        gateGroup.position.set(0, 0.48, -7.2);
        islandGroup.add(gateGroup);

        const gateStoneMat = new THREE.MeshStandardMaterial({ color: 0x8c7b6e, roughness: 0.88, flatShading: true });
        const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.7, 0.68), gateStoneMat);
        leftPillar.position.set(-1.35, 1.35, 0);
        leftPillar.castShadow = true;
        const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.7, 0.68), gateStoneMat);
        rightPillar.position.set(1.35, 1.35, 0);
        rightPillar.castShadow = true;
        const archTop = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.62, 0.82), gateStoneMat);
        archTop.position.set(0, 2.82, 0);
        archTop.castShadow = true;
        const keystone = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.36, 0),
            new THREE.MeshStandardMaterial({
                color: 0xfdba74,
                emissive: 0xea580c,
                emissiveIntensity: 1.8,
                roughness: 0.2
            })
        );
        keystone.position.set(0, 3.25, 0.22);

        const portalRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.98, 0.08, 10, 28),
            new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.85 })
        );
        portalRing.position.set(0, 1.45, 0);

        const portalGlow = new THREE.Mesh(
            new THREE.CircleGeometry(0.92, 24),
            new THREE.MeshBasicMaterial({
                color: 0xea580c,
                transparent: true,
                opacity: 0.32,
                side: THREE.DoubleSide
            })
        );
        portalGlow.position.set(0, 1.45, 0);

        const gateFlame = new THREE.Mesh(
            new THREE.ConeGeometry(0.32, 0.85, 6),
            new THREE.MeshBasicMaterial({ color: 0xffedd5 })
        );
        gateFlame.position.set(0, 0.45, 0.35);

        const gateLight = new THREE.PointLight(0xff8c38, 2.4, 9.5);
        gateLight.position.set(0, 1.6, 0.6);

        gateGroup.add(leftPillar, rightPillar, archTop, keystone, portalRing, portalGlow, gateFlame, gateLight);
        gateGroup.userData.isCampfireGate = true;

        // Dynamic Burning Bush Centerpiece Group (center of Home Sanctuary plaza)
        const treeGroup = new THREE.Group();
        treeGroup.position.set(0, 0.85, 0);
        islandGroup.add(treeGroup);

        // 8-Seat Campfire Circle surrounding the Burning Bush (v169)
        const seatingCircle = buildCampfireSeatingCircle(THREE);
        islandGroup.add(seatingCircle.group);

        // Signed-in Player's 3D Pilgrim Avatar (Seat 0 + Bridge-Aware Walk-to-Landmark Controller)
        const seat0 = seatingCircle.seats[0];
        const initialPlayerName = (this.state && this.state.profile && (this.state.profile.first_name || this.state.profile.display_name))
            || ((typeof window !== 'undefined' && window.currentMember && window.currentMember.name) || 'You');
        const playerAvatar = createPilgrimAvatar({
            name: initialPlayerName,
            colorIndex: 0,
            isSelf: true,
            seated: true
        });
        islandGroup.add(playerAvatar.group);
        const playerWalker = createPlayerWalkerController({
            avatar: playerAvatar,
            seat0,
            parentGroup: islandGroup
        });

        // Transient VFX group (water arcs, bloom shockwave, blessing comets)
        const vfxGroup = new THREE.Group();
        islandGroup.add(vfxGroup);

        // Live Online Teammates seated in Seats 1–7 around the Burning Bush
        const presenceGroup = new THREE.Group();
        islandGroup.add(presenceGroup);

        // 3D Alpha Youth Sanctuary Relics Ring (scaled cleanly outside the 8-seat campfire circle)
        const relicsMountGroup = new THREE.Group();
        relicsMountGroup.scale.set(1.26, 1.0, 1.26);
        islandGroup.add(relicsMountGroup);

        this.scene = scene;
        this.camera = camera;
        this.sanctuaryCtx = {
            islandGroup,
            worldCtx,
            treeGroup,
            burningBushHandle: null,
            treeLight: null,
            seatingCircle,
            playerWalker,
            gateGroup,
            portalRing,
            portalGlow,
            gateFlame,
            gateLight,
            vfxGroup,
            presenceGroup,
            presenceMeshes: new Map(),
            relicsMountGroup,
            relicsHandle: null,
            goldenSkyDome,
            starrySkyDome,
            starField,
            hemiLight: hemi,
            sunLight: sun,
            fillLight,
            restModeActive: false,
            activeVfx: [],
            treeStage: 1,
            bloomPulse: 0,
            raycaster: new THREE.Raycaster()
        };

        const currentStage = this.state && this.state.sanctuary ? this.state.sanctuary.tree_stage : 1;
        this.rebuildCommunityTree(currentStage, false);
        this.syncSanctuaryRelics();
        this.syncSanctuaryMirrorVisuals();
        this.applySanctuaryRestModeVisuals(this.isRestModeActive());
        this.syncSanctuaryPresenceSprites();
        this.startPresenceHeartbeat();
        this.updateSanctuaryCamera(0);
    },

    isRestModeActive() {
        const st = this.mirrorState && this.mirrorState.data && this.mirrorState.data.screenTime;
        return Boolean(st && st.enabled && st.isRestMode);
    },

    applySanctuaryRestModeVisuals(isRest) {
        const ctx = this.sanctuaryCtx;
        if (!ctx || !this.scene) return;
        ctx.restModeActive = Boolean(isRest);
        if (ctx.goldenSkyDome) ctx.goldenSkyDome.visible = !ctx.restModeActive;
        if (ctx.starrySkyDome) ctx.starrySkyDome.visible = ctx.restModeActive;
        if (ctx.starField) ctx.starField.visible = ctx.restModeActive;
        if (ctx.hemiLight) {
            ctx.hemiLight.intensity = ctx.restModeActive ? 0.56 : 0.92;
            ctx.hemiLight.color.setHex(ctx.restModeActive ? 0x93c5fd : 0xffd7a8);
        }
        if (ctx.sunLight) {
            ctx.sunLight.intensity = ctx.restModeActive ? 0.65 : 1.85;
            ctx.sunLight.color.setHex(ctx.restModeActive ? 0xbfdbfe : 0xffc98b);
        }
        if (this.scene.fog) {
            this.scene.fog.color.setHex(ctx.restModeActive ? 0x111833 : 0x2a1f36);
        }
    },

    syncSanctuaryMirrorVisuals() {
        const ctx = this.sanctuaryCtx;
        if (!ctx || !ctx.worldCtx) return;
        const relicsList = Array.isArray(this.state && this.state.unlockedRelics)
            ? this.state.unlockedRelics
            : (Array.isArray(this.campaignState.unlockedRelics) ? this.campaignState.unlockedRelics : []);
        syncArchipelagoLandmarks(ctx.worldCtx, {
            places: this.placesState.places,
            mirrorData: this.mirrorState && this.mirrorState.data,
            unlockedRelics: relicsList,
            treeStage: ctx.treeStage || 1
        });
    },

    syncSanctuaryRelics() {
        const ctx = this.sanctuaryCtx;
        if (!ctx || !ctx.relicsMountGroup) return;
        while (ctx.relicsMountGroup.children.length > 0) {
            const child = ctx.relicsMountGroup.children[0];
            ctx.relicsMountGroup.remove(child);
            disposeObjectTree(child);
        }
        const relicsList = Array.isArray(this.state && this.state.unlockedRelics)
            ? this.state.unlockedRelics
            : (Array.isArray(this.campaignState.unlockedRelics) ? this.campaignState.unlockedRelics : []);
        const unlockedKeys = relicsList.map((r) => (typeof r === 'string' ? r : r.relicKey)).filter(Boolean);
        ctx.relicsHandle = buildSanctuaryRelicsGroup(unlockedKeys);
        ctx.relicsMountGroup.add(ctx.relicsHandle.group);
    },

    // ========================================================================
    // LIVE SANCTUARY PRESENCE HEARTBEAT & 3D LANTERN-SPRITES (v163)
    // ========================================================================
    startPresenceHeartbeat() {
        this.stopPresenceHeartbeat();
        if (!this.isOpenFlag || this.mode !== 'sanctuary' || this.pausedByVisibility) return;
        void this.sendPresenceHeartbeat();
        this.presenceTimer = setInterval(() => {
            void this.sendPresenceHeartbeat();
        }, PRESENCE_HEARTBEAT_MS);
    },

    stopPresenceHeartbeat() {
        if (this.presenceTimer !== null) {
            clearInterval(this.presenceTimer);
            this.presenceTimer = null;
        }
    },

    async sendPresenceHeartbeat() {
        if (!this.isOpenFlag || this.mode !== 'sanctuary' || this.pausedByVisibility) return;
        if (!navigator.onLine || window.koinoniaAuthStatus === 'offline-readonly') return;
        try {
            const res = await fetch('/api/ember-haven/presence', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ angle: Number(this.orbitState.azimuth) || 0 })
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok) return;
            this.presenceOnlineCount = data.incognito
                ? Math.max(0, Number(data.onlineCount) || 0)
                : Math.max(1, Number(data.onlineCount) || 1);
            this.presenceVisitors = Array.isArray(data.visitors) ? data.visitors.slice(0, 8) : [];
            if (typeof data.incognito === 'boolean') {
                this.preferencesState.incognito_mode = data.incognito ? 1 : 0;
            }
            const onlinePills = this.hudEl ? this.hudEl.querySelectorAll('[data-eh-online-pill]') : [];
            const pillText = this.preferencesState.incognito_mode === 1
                ? '🔒 Incognito · Hidden'
                : `🟢 ${this.presenceOnlineCount} online around Bush`;
            onlinePills.forEach((pill) => {
                pill.textContent = pillText;
            });
            this.syncSanctuaryPresenceSprites();
        } catch (_err) {
            // Presence is best-effort and never blocks gameplay
        }
    },

    syncSanctuaryPresenceSprites() {
        const ctx = this.sanctuaryCtx;
        if (!ctx || !ctx.presenceGroup || !ctx.presenceMeshes) return;

        // Refresh Seat 0 (signed-in player) formatted first name (<= 8 chars) once profile loads
        if (ctx.playerWalker && ctx.playerWalker.avatar) {
            const p = (this.state && this.state.profile) || {};
            const rawSelfName = p.first_name || p.display_name || 'You';
            ctx.playerWalker.avatar.setName(formatAvatarFirstName(rawSelfName));
        }

        const myYouthId = this.getMyYouthId();
        // Seats 1–7 hold up to 7 live online teammates (strictly omitting incognito_mode = 1 & self)
        const visitors = (Array.isArray(this.presenceVisitors) ? this.presenceVisitors : [])
            .filter((v) => v && Number(v.youthId) > 0 && Number(v.youthId) !== myYouthId && !v.incognito && Number(v.incognito_mode) !== 1)
            .slice(0, 7);
        const activeIds = new Set(visitors.map((v) => Number(v.youthId)));

        // Remove & dispose departed seated teammate avatars cleanly
        for (const [id, entry] of ctx.presenceMeshes.entries()) {
            if (!activeIds.has(id)) {
                ctx.presenceGroup.remove(entry.group);
                if (entry.avatar && typeof entry.avatar.dispose === 'function') {
                    entry.avatar.dispose();
                } else {
                    disposeObjectTree(entry.group);
                }
                ctx.presenceMeshes.delete(id);
            }
        }

        const seats = (ctx.seatingCircle && Array.isArray(ctx.seatingCircle.seats)) ? ctx.seatingCircle.seats : [];
        const occupiedSeatIndices = new Set();
        for (const entry of ctx.presenceMeshes.values()) {
            if (Number.isInteger(entry.seatIndex) && entry.seatIndex >= 1 && entry.seatIndex <= 7) {
                occupiedSeatIndices.add(entry.seatIndex);
            }
        }

        const claimNextFreeSeat = () => {
            for (let s = 1; s <= 7; s += 1) {
                if (!occupiedSeatIndices.has(s) && seats[s]) {
                    occupiedSeatIndices.add(s);
                    return s;
                }
            }
            return null;
        };

        visitors.forEach((v, idx) => {
            const id = Number(v.youthId);
            const safeName = formatAvatarFirstName(v.firstName || v.displayName || 'Friend');
            const existing = ctx.presenceMeshes.get(id);
            if (existing) {
                if (existing.avatar && typeof existing.avatar.setName === 'function') {
                    existing.avatar.setName(safeName);
                }
                return;
            }

            const seatIndex = claimNextFreeSeat();
            if (seatIndex === null || !seats[seatIndex]) return;
            const seat = seats[seatIndex];
            const colorIdx = 1 + ((Math.abs(Number(v.colorIndex) || idx) + seatIndex) % 7);
            const avatar = createPilgrimAvatar({
                name: safeName,
                colorIndex: colorIdx,
                isSelf: false,
                seated: true
            });
            avatar.group.position.set(seat.x, seat.y, seat.z);
            avatar.group.rotation.y = seat.facingY;
            avatar.setPose('seated', 0, seatIndex * 1.15);

            ctx.presenceGroup.add(avatar.group);
            ctx.presenceMeshes.set(id, {
                group: avatar.group,
                avatar,
                seatIndex,
                phase: seatIndex * 1.15 + idx * 0.4
            });
        });
    },

    rebuildCommunityTree(stageValue, withBloomPulse = false) {
        const ctx = this.sanctuaryCtx;
        if (!ctx || !ctx.treeGroup) return;
        const stage = Math.max(1, Math.min(7, Number(stageValue) || 1));
        ctx.treeStage = stage;

        // Cleanly dispose previous Burning Bush meshes & particles
        if (ctx.burningBushHandle && typeof ctx.burningBushHandle.dispose === 'function') {
            ctx.burningBushHandle.dispose();
            ctx.burningBushHandle = null;
        }
        while (ctx.treeGroup.children.length > 0) {
            const child = ctx.treeGroup.children[0];
            ctx.treeGroup.remove(child);
            disposeObjectTree(child);
        }

        const bush = buildBurningBushCenterpiece(THREE, stage);
        ctx.treeGroup.add(bush.group);
        ctx.burningBushHandle = bush;
        ctx.treeLight = bush.glowLight;

        if (withBloomPulse) {
            ctx.bloomPulse = 1.0;
            this.spawnTreeBloomRing();
        }
    },

    spawnWaterDropletArc() {
        const ctx = this.sanctuaryCtx;
        if (!ctx || !ctx.vfxGroup) return;
        for (let i = 0; i < 16; i += 1) {
            const droplet = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.16 + (i % 3) * 0.04, 0),
                new THREE.MeshBasicMaterial({
                    color: i % 2 === 0 ? 0x38bdf8 : 0xfdba74,
                    transparent: true,
                    opacity: 0.95
                })
            );
            const angle = (i / 16) * Math.PI * 2;
            const startPos = new THREE.Vector3(Math.cos(angle) * 4.4, 0.8, Math.sin(angle) * 4.4);
            const endPos = new THREE.Vector3(0, 2.6 + (i % 4) * 0.45, 0);
            droplet.position.copy(startPos);
            ctx.vfxGroup.add(droplet);
            ctx.activeVfx.push({
                kind: 'arc',
                mesh: droplet,
                startPos,
                endPos,
                peakY: 4.8 + (i % 3) * 0.7,
                age: -i * 0.03,
                duration: 0.95
            });
        }
    },

    spawnTreeBloomRing() {
        const ctx = this.sanctuaryCtx;
        if (!ctx || !ctx.vfxGroup) return;
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.5, 0.85, 32),
            new THREE.MeshBasicMaterial({
                color: 0xfdba74,
                transparent: true,
                opacity: 0.9,
                side: THREE.DoubleSide
            })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(0, 1.05, 0);
        ctx.vfxGroup.add(ring);
        ctx.activeVfx.push({
            kind: 'shockwave',
            mesh: ring,
            age: 0,
            duration: 1.05
        });
    },

    spawnBlessingComet() {
        const ctx = this.sanctuaryCtx;
        if (!ctx || !ctx.vfxGroup) return;
        for (let i = 0; i < 10; i += 1) {
            const comet = new THREE.Mesh(
                new THREE.SphereGeometry(i === 0 ? 0.28 : 0.14 - i * 0.008, 8, 8),
                new THREE.MeshBasicMaterial({
                    color: i === 0 ? 0xfff7ed : 0xf97316,
                    transparent: true,
                    opacity: Math.max(0.25, 1 - i * 0.08)
                })
            );
            comet.position.set(0, 2.2, 0);
            ctx.vfxGroup.add(comet);
            ctx.activeVfx.push({
                kind: 'comet',
                mesh: comet,
                age: -i * 0.035,
                duration: 1.5,
                spinOffset: i * 0.18
            });
        }
    },

    updateSanctuaryCamera(dt) {
        updateArchipelagoCamera(this.camera, this.orbitState, dt);
    },

    updateSanctuaryScene(dt, t) {
        const ctx = this.sanctuaryCtx;
        if (!ctx) return;

        // Gentle island hover
        ctx.islandGroup.position.y = Math.sin(t * 0.9) * 0.22;

        // Animate Burning Bush centerpiece flames, rising embers & dynamic firelight (v169)
        if (ctx.burningBushHandle && typeof ctx.burningBushHandle.update === 'function') {
            ctx.burningBushHandle.update(dt, t);
        }

        // Bloom spring pulse on Burning Bush
        if (ctx.bloomPulse > 0) {
            ctx.bloomPulse = Math.max(0, ctx.bloomPulse - dt * 1.4);
            const spring = 1 + Math.sin(ctx.bloomPulse * Math.PI) * 0.12;
            ctx.treeGroup.scale.set(spring, spring, spring);
        } else {
            ctx.treeGroup.scale.set(1, 1, 1);
        }

        // Animate Seat 0 Player Pilgrim Avatar (seated breathing OR brisk bridge-aware walk-to-landmark)
        if (ctx.playerWalker) {
            updatePlayerWalk(ctx.playerWalker, dt, t);
        }

        // Campfire Gate pulsing portal & flicker
        ctx.portalRing.rotation.z = t * 0.85;
        const flicker = 0.9 + Math.sin(t * 9.5) * 0.14 + Math.cos(t * 14.2) * 0.08;
        ctx.gateFlame.scale.set(1, flicker * 1.15, 1);
        ctx.gateLight.intensity = 2.1 + Math.sin(t * 7.2) * 0.45;
        ctx.portalGlow.material.opacity = 0.24 + Math.sin(t * 2.6) * 0.1;

        // Transient VFX (water arcs, bloom shockwave, blessing comets)
        for (let i = ctx.activeVfx.length - 1; i >= 0; i -= 1) {
            const fx = ctx.activeVfx[i];
            fx.age += dt;
            if (fx.age < 0) continue;
            const p = fx.age / fx.duration;
            if (p >= 1) {
                ctx.vfxGroup.remove(fx.mesh);
                disposeObjectTree(fx.mesh);
                ctx.activeVfx.splice(i, 1);
                continue;
            }
            if (fx.kind === 'arc') {
                fx.mesh.position.lerpVectors(fx.startPos, fx.endPos, p);
                fx.mesh.position.y += Math.sin(p * Math.PI) * fx.peakY;
                fx.mesh.rotation.y += dt * 6;
                fx.mesh.material.opacity = 1 - p * 0.6;
            } else if (fx.kind === 'shockwave') {
                const sc = 1 + p * 8.5;
                fx.mesh.scale.set(sc, sc, 1);
                fx.mesh.material.opacity = (1 - p) * 0.85;
            } else if (fx.kind === 'comet') {
                const ang = p * Math.PI * 3.2 + fx.spinOffset;
                const rad = 0.4 + p * 4.5;
                fx.mesh.position.set(Math.cos(ang) * rad, 2.2 + p * 16.5, Math.sin(ang) * rad);
                fx.mesh.material.opacity = (1 - p) * 0.95;
            }
        }

        // Seated live online teammates around the Burning Bush campfire circle (Seats 1–7)
        if (ctx.presenceMeshes && ctx.presenceMeshes.size > 0) {
            for (const entry of ctx.presenceMeshes.values()) {
                if (entry && entry.avatar && typeof entry.avatar.setPose === 'function') {
                    entry.avatar.setPose('seated', t, entry.phase || 0);
                }
            }
        }

        // Gently animate unlocked 3D Sanctuary Relics
        if (ctx.relicsHandle) {
            updateSanctuaryRelics(ctx.relicsHandle, dt, t);
        }

        // Animate Expanded 3D Archipelago World & District Landmarks (v167)
        if (ctx.worldCtx) {
            updateArchipelagoWorld(ctx.worldCtx, dt, t, this.placesState.activePlaceSlug);
        }
        if (ctx.starField && ctx.starField.visible) {
            ctx.starField.rotation.y += dt * 0.015;
        }

        this.updateSanctuaryCamera(dt);
    },

    // ========================================================================
    // LIVE 2–4P CO-OP ROOMS & SSE CLIENT ENGINE (v163)
    // ========================================================================
    getMyYouthId() {
        if (this.state && this.state.profile && Number(this.state.profile.youth_id) > 0) {
            return Number(this.state.profile.youth_id);
        }
        const member = (typeof window !== 'undefined' && window.currentMember) || {};
        return Number(member.id) || 0;
    },

    closeCoopStream() {
        if (this.coopState.eventSource) {
            try {
                this.coopState.eventSource.close();
            } catch (_err) {}
            this.coopState.eventSource = null;
        }
    },

    leaveCoopRoom(silent = false) {
        const code = this.coopState.code;
        const shouldNotifyServer = Boolean(code && this.coopState.room && this.coopState.room.status !== 'finished');
        this.closeCoopStream();
        this.coopState.active = false;
        this.coopState.code = null;
        this.coopState.room = null;
        this.coopState.busy = false;
        this.coopState.errorMsg = '';
        this.coopState.pendingBeacons.clear();
        this.coopState.pendingPickups.clear();
        this.coopState.pendingDeliver = false;

        if (shouldNotifyServer && navigator.onLine) {
            fetch(`/api/ember-haven/coop/rooms/${encodeURIComponent(code)}/leave`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({})
            }).catch(() => {});
        }
        if (!silent && this.sheetEl && this.sheetEl.querySelector('#ehCoopModal')) {
            this.renderCoopLobbyModal();
        }
    },

    openCoopLobbyModal() {
        if (this.isRestModeActive()) {
            this.showToast('🌙 Starry Rest Mode is active — Co-Op mini-games rest until tomorrow’s Manila reset. My Journey & your Island stay open!');
            return;
        }
        if (!navigator.onLine || window.koinoniaAuthStatus === 'offline-readonly') {
            this.showToast('Co-Op rooms require an internet connection — solo Daily Rescue & Sanctuary work offline!');
            return;
        }
        this.coopState.errorMsg = '';
        this.renderCoopLobbyModal();
    },

    connectCoopStream(code) {
        this.closeCoopStream();
        if (typeof EventSource === 'undefined' || !code) return;
        const url = `/api/ember-haven/coop/rooms/${encodeURIComponent(code)}/stream`;
        const es = new EventSource(url, { withCredentials: true });
        this.coopState.eventSource = es;

        const parseData = (evt) => {
            try {
                return JSON.parse(evt.data);
            } catch (_err) {
                return null;
            }
        };

        es.addEventListener('room_state', (evt) => {
            const room = parseData(evt);
            if (!room || !room.code) return;
            this.coopState.room = room;
            if (this.mode === 'sanctuary' && this.sheetEl && this.sheetEl.querySelector('#ehCoopModal')) {
                this.renderCoopLobbyModal();
            } else if (this.mode === 'rescue' && this.rescueCtx && this.rescueCtx.isCoop) {
                this.syncCoopRemoteAvatars(room.players || []);
                this.updateRescueHudLive();
            } else if (this.mode === 'chapter' && this.chapterCtx && this.chapterCtx.isCoop && this.chapterCtx.stage && typeof this.chapterCtx.stage.syncRemotePlayers === 'function') {
                this.chapterCtx.stage.syncRemotePlayers(room.players || []);
                this.updateChapterHudLive();
            }
        });

        es.addEventListener('mission_start', (evt) => {
            const room = parseData(evt);
            if (!room || !room.code) return;
            this.coopState.room = room;
            if (Number(room.chapterSession) === 8) {
                this.enterChapterStage(8, this.campaignState.selectedPlayMode || 'before', { coopRoom: room });
            } else {
                this.enterCoopRescue(room);
            }
        });

        es.addEventListener('player_pose', (evt) => {
            const pose = parseData(evt);
            if (!pose) return;
            if (this.mode === 'chapter' && this.chapterCtx && this.chapterCtx.isCoop && this.chapterCtx.stage && typeof this.chapterCtx.stage.applyRemotePose === 'function') {
                this.chapterCtx.stage.applyRemotePose(pose);
                return;
            }
            if (!this.rescueCtx || !this.rescueCtx.isCoop) return;
            this.applyRemotePlayerPose(pose);
        });

        es.addEventListener('world_event', (evt) => {
            const ev = parseData(evt);
            if (!ev) return;
            if (this.mode === 'chapter' && this.chapterCtx && this.chapterCtx.isCoop && this.chapterCtx.stage) {
                if (ev.type === 'armor_collected' && typeof this.chapterCtx.stage.applyRemoteArmorCollected === 'function') {
                    this.chapterCtx.stage.applyRemoteArmorCollected(ev.index, ev.byName);
                } else if (ev.type === 'shield_pulse' && typeof this.chapterCtx.stage.applyRemoteShieldPulse === 'function') {
                    if (Number(ev.byYouthId) !== this.getMyYouthId()) {
                        this.chapterCtx.stage.applyRemoteShieldPulse(ev.x, ev.z, ev.byName);
                    }
                }
                return;
            }
            if (!this.rescueCtx || !this.rescueCtx.isCoop) return;
            this.applyCoopWorldEvent(ev);
        });

        es.addEventListener('mission_complete', (evt) => {
            const payload = parseData(evt);
            if (payload && payload.room) {
                this.coopState.room = payload.room;
            }
            if (this.mode === 'rescue' && this.rescueCtx && this.rescueCtx.isCoop && !this.rescueCtx.finished) {
                void this.finishRescueMission(Boolean(payload && payload.allRescued));
            } else if (this.mode === 'chapter' && this.chapterCtx && this.chapterCtx.isCoop && !this.chapterCtx.finished) {
                const hud = this.chapterCtx.stage ? this.chapterCtx.stage.getHudState() : {};
                void this.finishChapterStage({
                    objectivesCompleted: Number(hud.totalObjectives) || 6,
                    totalObjectives: Number(hud.totalObjectives) || 6,
                    durationSec: 60,
                    spriteFound: Boolean(hud.spriteFound)
                });
            }
        });

        es.addEventListener('error', () => {
            if (!this.isOpenFlag) {
                this.closeCoopStream();
            }
        });
    },

    async createCoopRoom({ chapterSession = null } = {}) {
        if (this.coopState.busy) return;
        if (!navigator.onLine || window.koinoniaAuthStatus === 'offline-readonly') {
            this.showToast('Co-Op rooms require an internet connection — solo Daily Rescue & Sanctuary work offline!');
            return;
        }
        this.coopState.busy = true;
        this.coopState.errorMsg = '';
        this.renderCoopLobbyModal();
        try {
            const payload = chapterSession ? { chapterSession: Number(chapterSession) } : {};
            const res = await fetch('/api/ember-haven/coop/rooms', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.ok && data.room) {
                this.coopState.active = true;
                this.coopState.code = data.room.code;
                this.coopState.room = data.room;
                this.connectCoopStream(data.room.code);
                this.audio.playSoftClick();
                const stageNote = Number(data.room.chapterSession) === 8 ? ' (Session 8: Stand Strong Co-Op)' : '';
                this.showToast(`🤝 Room ${data.room.code}${stageNote} ready! Share the code with 1–3 friends.`);
            } else {
                this.coopState.errorMsg = (data && data.error) || 'Could not create Co-Op room.';
            }
        } catch (_err) {
            this.coopState.errorMsg = 'Connection hiccup — please check your internet and try again.';
        } finally {
            this.coopState.busy = false;
            this.renderCoopLobbyModal();
        }
    },

    async joinCoopRoom(rawCode) {
        if (this.coopState.busy) return;
        if (!navigator.onLine || window.koinoniaAuthStatus === 'offline-readonly') {
            this.showToast('Co-Op rooms require an internet connection — solo Daily Rescue & Sanctuary work offline!');
            return;
        }
        const code = String(rawCode || '').trim().toUpperCase();
        if (!/^[A-Z0-9]{4}$/.test(code)) {
            this.coopState.errorMsg = 'Please enter a valid 4-character Room Code.';
            this.renderCoopLobbyModal();
            return;
        }
        this.coopState.busy = true;
        this.coopState.errorMsg = '';
        this.renderCoopLobbyModal();
        try {
            const res = await fetch(`/api/ember-haven/coop/rooms/${encodeURIComponent(code)}/join`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({})
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.ok && data.room) {
                this.coopState.active = true;
                this.coopState.code = data.room.code;
                this.coopState.room = data.room;
                this.connectCoopStream(data.room.code);
                this.audio.playSoftClick();
                this.showToast(`🤝 Joined Fire Circle Room ${data.room.code}!`);
            } else {
                this.coopState.errorMsg = (data && data.error) || 'Unable to join that room code.';
            }
        } catch (_err) {
            this.coopState.errorMsg = 'Connection hiccup — please try again.';
        } finally {
            this.coopState.busy = false;
            this.renderCoopLobbyModal();
        }
    },

    async startCoopRoom() {
        const code = this.coopState.code;
        if (!code || this.coopState.busy) return;
        this.coopState.busy = true;
        this.coopState.errorMsg = '';
        this.renderCoopLobbyModal();
        try {
            const res = await fetch(`/api/ember-haven/coop/rooms/${encodeURIComponent(code)}/start`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({})
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.ok && data.room) {
                this.coopState.room = data.room;
                if (Number(data.room.chapterSession) === 8) {
                    this.enterChapterStage(8, this.campaignState.selectedPlayMode || 'before', { coopRoom: data.room });
                } else {
                    this.enterCoopRescue(data.room);
                }
            } else {
                this.coopState.errorMsg = (data && data.error) || 'Could not start Co-Op rescue.';
                this.renderCoopLobbyModal();
            }
        } catch (_err) {
            this.coopState.errorMsg = 'Connection hiccup — could not start mission.';
            this.renderCoopLobbyModal();
        } finally {
            this.coopState.busy = false;
        }
    },

    copyCoopRoomCode() {
        const code = this.coopState.code;
        if (!code) return;
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(code)
                .then(() => this.showToast(`📋 Room Code ${code} copied! Share it with your Fire Circle.`))
                .catch(() => this.showToast(`Room Code: ${code}`));
        } else {
            this.showToast(`Room Code: ${code}`);
        }
    },

    enterCoopRescue(room) {
        if (!this.webglAvailable) {
            this.showToast('3D Co-Op Rescue requires WebGL on this device.');
            return;
        }
        if (this.mode === 'rescue' && this.rescueCtx && this.rescueCtx.isCoop && this.rescueCtx.roomCode === room.code) {
            return;
        }
        this.stopPresenceHeartbeat();
        this.closeSheet();
        this.closeBriefingModal(false);
        this.coopState.active = true;
        this.coopState.code = room.code;
        this.coopState.room = room;
        this.coopState.pendingBeacons.clear();
        this.coopState.pendingPickups.clear();
        this.coopState.pendingDeliver = false;
        this.audio.playFlamePulse();
        this.buildRescueScene({ coopRoom: room });
        this.renderHUD();
    },

    async postCoopSync({ x, z, rotY, pulseActive = false, action = null }) {
        const code = this.coopState.code;
        const inRescueCoop = Boolean(this.rescueCtx && this.rescueCtx.isCoop && !this.rescueCtx.finished);
        const inChapterCoop = Boolean(this.chapterCtx && this.chapterCtx.isCoop && !this.chapterCtx.finished);
        if (!code || (!inRescueCoop && !inChapterCoop)) return null;
        try {
            const payload = {
                x: Math.round((Number(x) || 0) * 100) / 100,
                z: Math.round((Number(z) || 0) * 100) / 100,
                rotY: Math.round((Number(rotY) || 0) * 100) / 100,
                pulseActive: Boolean(pulseActive)
            };
            if (action) payload.action = action;

            const res = await fetch(`/api/ember-haven/coop/rooms/${encodeURIComponent(code)}/sync`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok && data.room) {
                this.coopState.room = data.room;
                if (inRescueCoop) {
                    this.reconcileCoopRoomState(data.room);
                }
            }
            return data;
        } catch (_err) {
            return null;
        }
    },

    syncCoopRemoteAvatars(players) {
        const ctx = this.rescueCtx;
        if (!ctx || !ctx.isCoop || !ctx.remotePlayersGroup || !ctx.remotePlayers) return;

        const myId = this.getMyYouthId();
        const remoteList = (Array.isArray(players) ? players : []).filter((p) => Number(p.youthId) !== myId);
        const remoteIds = new Set(remoteList.map((p) => Number(p.youthId)));

        for (const [id, entry] of ctx.remotePlayers.entries()) {
            if (!remoteIds.has(id)) {
                ctx.remotePlayersGroup.remove(entry.group);
                disposeObjectTree(entry.group);
                ctx.remotePlayers.delete(id);
            }
        }

        remoteList.forEach((p) => {
            const id = Number(p.youthId);
            if (!ctx.remotePlayers.has(id)) {
                const avatar = createCoopTeammateAvatar(p);
                const sx = Number(p.x) || 0;
                const sz = Number(p.z) || 2.6;
                avatar.group.position.set(sx, 0, sz);
                avatar.group.rotation.y = Number(p.rotY) || 0;
                ctx.remotePlayersGroup.add(avatar.group);
                ctx.remotePlayers.set(id, {
                    youthId: id,
                    firstName: p.firstName || p.displayName || 'Teammate',
                    colorIndex: Number(p.colorIndex) || 0,
                    group: avatar.group,
                    cloak: avatar.cloak,
                    staffGroup: avatar.staffGroup,
                    pulseRing: avatar.pulseRing,
                    targetX: sx,
                    targetZ: sz,
                    targetRotY: Number(p.rotY) || 0,
                    walkCycle: 0,
                    pulseTimer: 0
                });
            }
        });
    },

    applyRemotePlayerPose(pose) {
        const ctx = this.rescueCtx;
        if (!ctx || !ctx.isCoop || !ctx.remotePlayers) return;
        const id = Number(pose.youthId);
        if (!id || id === this.getMyYouthId()) return;

        let entry = ctx.remotePlayers.get(id);
        if (!entry) {
            this.syncCoopRemoteAvatars([
                ...Array.from(ctx.remotePlayers.values()).map((r) => ({
                    youthId: r.youthId,
                    firstName: r.firstName,
                    colorIndex: r.colorIndex,
                    x: r.targetX,
                    z: r.targetZ,
                    rotY: r.targetRotY
                })),
                pose
            ]);
            entry = ctx.remotePlayers.get(id);
        }
        if (!entry) return;

        if (Number.isFinite(Number(pose.x))) entry.targetX = Number(pose.x);
        if (Number.isFinite(Number(pose.z))) entry.targetZ = Number(pose.z);
        if (Number.isFinite(Number(pose.rotY))) entry.targetRotY = Number(pose.rotY);
        if (pose.pulseActive) {
            entry.pulseTimer = 0.95;
            this.audio.playFlamePulse();
        }
    },

    reconcileCoopRoomState(room) {
        const ctx = this.rescueCtx;
        if (!ctx || !ctx.isCoop || !room) return;
        const myId = this.getMyYouthId();

        if (Array.isArray(room.beaconsLit)) {
            let litCount = 0;
            for (let b = 0; b < ctx.beacons.length; b += 1) {
                const isLit = Boolean(room.beaconsLit[b]);
                if (isLit) litCount += 1;
                if (isLit && !ctx.beacons[b].lit) {
                    ctx.beacons[b].lit = true;
                    ctx.beacons[b].flame.visible = true;
                    ctx.beacons[b].light.intensity = 3.2;
                    ctx.beacons[b].hintBeam.visible = false;
                }
            }
            ctx.beaconsLit = litCount;
        }

        if (Array.isArray(room.travelers)) {
            const nextFollowing = [];
            let rescuedCount = 0;
            for (let i = 0; i < ctx.travelers.length; i += 1) {
                const serverTr = room.travelers[i];
                const tr = ctx.travelers[i];
                if (!serverTr || !tr) continue;
                if (serverTr.status === 'rescued') {
                    tr.state = 'rescued';
                    tr.carrierId = null;
                    tr.group.visible = false;
                    rescuedCount += 1;
                } else if (serverTr.status === 'carried') {
                    tr.carrierId = Number(serverTr.carrierId) || null;
                    tr.sosBeam.visible = false;
                    tr.group.visible = true;
                    if (tr.carrierId === myId) {
                        tr.state = 'following';
                        nextFollowing.push(tr.id);
                    } else {
                        tr.state = 'carried_remote';
                    }
                } else {
                    tr.state = 'lost';
                    tr.carrierId = null;
                    tr.sosBeam.visible = true;
                    tr.group.visible = true;
                }
            }
            ctx.followingIds = nextFollowing;
            ctx.rescuedCount = rescuedCount;
        }

        this.updateRescueHudLive();

        if (room.status === 'finished' && !ctx.finished) {
            void this.finishRescueMission(Boolean(room.allRescued || ctx.rescuedCount >= TOTAL_TRAVELERS));
        }
    },

    applyCoopWorldEvent(ev) {
        const ctx = this.rescueCtx;
        if (!ctx || !ctx.isCoop || !ev) return;

        if (ev.type === 'beacon_lit') {
            const idx = Number(ev.index);
            if (Number.isInteger(idx) && ctx.beacons[idx] && !ctx.beacons[idx].lit) {
                ctx.beacons[idx].lit = true;
                ctx.beacons[idx].flame.visible = true;
                ctx.beacons[idx].light.intensity = 3.2;
                ctx.beacons[idx].hintBeam.visible = false;
                ctx.beaconsLit = ctx.beacons.filter((b) => b.lit).length;
                this.audio.playBeaconLight();
                const byLabel = ev.byName ? `${ev.byName} lit` : 'Team lit';
                this.showToast(`🔥 ${byLabel} Beacon ${ctx.beaconsLit} / ${TOTAL_BEACONS}! Mist recedes.`, true);
                this.updateRescueHudLive();
            }
        } else if (ev.type === 'traveler_picked' && Array.isArray(ev.travelers)) {
            this.reconcileCoopRoomState({
                beaconsLit: ctx.beacons.map((b) => b.lit),
                travelers: ev.travelers,
                status: 'running'
            });
            this.audio.playTravelerFound();
            const isMe = Number(ev.carrierId) === this.getMyYouthId();
            this.showToast(
                isMe
                    ? `🐑 Traveler following you! Escort them back to the central Campfire!`
                    : `🤝 ${ev.carrierName || 'Teammate'} found a lost traveler!`,
                true
            );
        } else if (ev.type === 'traveler_dropped' && Array.isArray(ev.travelers)) {
            this.reconcileCoopRoomState({
                beaconsLit: ctx.beacons.map((b) => b.lit),
                travelers: ev.travelers,
                status: 'running'
            });
        } else if (ev.type === 'travelers_delivered' && Array.isArray(ev.travelers)) {
            this.reconcileCoopRoomState({
                beaconsLit: ctx.beacons.map((b) => b.lit),
                travelers: ev.travelers,
                status: 'running'
            });
            const count = Number(ev.deliveredCount) || 1;
            this.audio.playEscortDeliver(count);
            this.showToast(
                `🏡 ${ev.byName || 'Team'} escorted ${count} traveler${count > 1 ? 's' : ''} home! (${ctx.rescuedCount}/${TOTAL_TRAVELERS})`,
                true
            );
        }
    },

    async submitCoopFinish(code) {
        try {
            const res = await fetch(`/api/ember-haven/coop/rooms/${encodeURIComponent(code)}/finish`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({})
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                if (data.profile) this.state.profile = data.profile;
                if (data.sanctuary) this.state.sanctuary = data.sanctuary;
                this.state.rescuedToday = true;
                if (typeof window.V6Gamification !== 'undefined' && typeof window.V6Gamification.loadMyPoints === 'function') {
                    window.V6Gamification.loadMyPoints();
                }
                const bonusNote = data.teamworkBonusApplied ? ' (+20% Co-Op Teamwork Bonus!)' : '';
                return {
                    ok: true,
                    isCoop: true,
                    roomCode: data.roomCode || code,
                    teamSize: Number(data.teamSize) || 1,
                    teamworkBonusApplied: Boolean(data.teamworkBonusApplied),
                    rescuedCount: Number(data.rescuedCount) || 0,
                    beaconsLit: Number(data.beaconsLit) || 0,
                    durationSec: Number(data.durationSec) || 5,
                    score: Number(data.score) || 0,
                    sparksEarned: Number(data.sparksEarned) || 0,
                    waterEarned: Number(data.waterEarned) || 0,
                    lifePointsAwarded: Number(data.lifePointsAwarded) || 0,
                    dailyLpAlreadyClaimed: Boolean(data.dailyLpAlreadyClaimed),
                    lanternUpgraded: Boolean(data.lanternUpgraded),
                    lanternLevel: data.profile ? data.profile.lantern_level : 1,
                    statusMessage: data.lifePointsAwarded > 0
                        ? `+${data.lifePointsAwarded} FOG Life Points credited${bonusNote}`
                        : (data.dailyLpAlreadyClaimed
                            ? `Daily Rescue Life Points already earned today — Sparks & Living Water added${bonusNote}`
                            : `Co-Op Rescue logged to your Sanctuary profile${bonusNote}`)
                };
            }
        } catch (_err) {}
        return {
            ok: false,
            isCoop: true,
            roomCode: code,
            rescuedCount: (this.rescueCtx && this.rescueCtx.rescuedCount) || 0,
            beaconsLit: (this.rescueCtx && this.rescueCtx.beaconsLit) || 0,
            score: 0,
            sparksEarned: 0,
            waterEarned: 0,
            lifePointsAwarded: 0,
            statusMessage: 'Co-Op room ended — return to Sanctuary to refresh your progress.'
        };
    },

    // ========================================================================
    // SCENE 2: 3D LANTERN RESCUE CAMPAIGN (DAILY PROCEDURAL VALLEY)
    // ========================================================================
    enterDailyRescue() {
        if (this.isRestModeActive()) {
            this.showToast('🌙 Starry Rest Mode is active — Daily Rescue rests until tomorrow’s Manila reset. My Journey & your Island stay open!');
            return;
        }
        if (!this.webglAvailable) {
            this.showToast('3D Rescue requires WebGL on this device.');
            return;
        }
        this.stopPresenceHeartbeat();
        this.leaveCoopRoom(true);
        this.closeSheet();
        this.audio.playFlamePulse();
        this.buildRescueScene({ coopRoom: null });
        this.renderHUD();
    },

    returnToSanctuary() {
        this.closeCoopStream();
        this.leaveCoopRoom(true);
        this.closeSheet();
        this.inputState.keys.clear();
        this.inputState.joyPointerId = null;
        this.inputState.joyX = 0;
        this.inputState.joyY = 0;
        if (this.webglAvailable) {
            this.buildSanctuaryScene();
        } else {
            this.mode = 'sanctuary';
            this.startPresenceHeartbeat();
        }
        this.renderHUD();
        this.fetchState();
        void this.fetchMirrorData();
    },

    buildRescueScene({ coopRoom = null } = {}) {
        this.teardownActiveScene();
        this.mode = 'rescue';

        const isCoop = Boolean(coopRoom && coopRoom.code);
        const dailySeed = isCoop
            ? String(coopRoom.mapSeed || `coop-${coopRoom.code}`)
            : ((this.state && this.state.dailySeed) || `fog-${getManilaDateKeyLocal()}`);
        const rng = mulberry32(hashSeedString(dailySeed));
        const lanternLevel = (this.state && this.state.profile && this.state.profile.lantern_level) || 1;
        const myId = this.getMyYouthId();
        const myCoopPlayer = isCoop && Array.isArray(coopRoom.players)
            ? coopRoom.players.find((p) => Number(p.youthId) === myId)
            : null;
        const myColor = myCoopPlayer
            ? COOP_PLAYER_COLORS[Math.abs(Number(myCoopPlayer.colorIndex) || 0) % COOP_PLAYER_COLORS.length]
            : COOP_PLAYER_COLORS[1];

        const scene = new THREE.Scene();
        const baseFogDensity = 0.044;
        scene.fog = new THREE.FogExp2(0x13162b, baseFogDensity);

        const camera = new THREE.PerspectiveCamera(52, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 160);

        // Deep indigo twilight sky dome
        scene.add(createGradientSkyDome(0x090b1a, 0x1d234a, 0x2e2340, 110));

        // Subtle moonlight hemisphere + directional rim light
        scene.add(new THREE.HemisphereLight(0x6376b8, 0x171b2d, 0.52));
        const moon = new THREE.DirectionalLight(0x9bb4ff, 0.55);
        moon.position.set(-18, 28, -14);
        moon.castShadow = true;
        moon.shadow.mapSize.width = 1024;
        moon.shadow.mapSize.height = 1024;
        moon.shadow.camera.near = 2;
        moon.shadow.camera.far = 80;
        moon.shadow.camera.left = -36;
        moon.shadow.camera.right = 36;
        moon.shadow.camera.top = 36;
        moon.shadow.camera.bottom = -36;
        scene.add(moon);

        // Valley Ground
        const groundGeo = new THREE.CircleGeometry(46, 40);
        const groundMat = new THREE.MeshStandardMaterial({
            color: 0x263937,
            roughness: 0.92,
            flatShading: true
        });
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        scene.add(ground);

        // Winding twilight creek + Wooden Bridge Crossing (east sector around x = 9..13)
        const creekGeo = new THREE.PlaneGeometry(3.2, 82);
        const creekMat = new THREE.MeshStandardMaterial({
            color: 0x1e3a5f,
            emissive: 0x0f2544,
            emissiveIntensity: 0.55,
            roughness: 0.2
        });
        const creek = new THREE.Mesh(creekGeo, creekMat);
        creek.rotation.x = -Math.PI / 2;
        creek.position.set(11.5, 0.04, 0);
        scene.add(creek);

        // Wooden Bridge Crossing over the creek at z = -1.5 (safe walkway)
        const bridgeGroup = new THREE.Group();
        bridgeGroup.position.set(11.5, 0.16, -1.5);
        const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4f2b, roughness: 0.88, flatShading: true });
        for (let p = 0; p < 7; p += 1) {
            const plank = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 3.3), woodMat);
            plank.position.set(-2.1 + p * 0.7, 0.08, 0);
            plank.receiveShadow = true;
            bridgeGroup.add(plank);
        }
        for (const side of [-1.55, 1.55]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.14, 0.14), woodMat);
            rail.position.set(0, 0.82, side);
            bridgeGroup.add(rail);
            for (const postX of [-2.1, 0, 2.1]) {
                const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9, 0.18), woodMat);
                post.position.set(postX, 0.42, side);
                bridgeGroup.add(post);
            }
        }
        const bridgeLamp = new THREE.PointLight(0xfdba74, 1.5, 9);
        bridgeLamp.position.set(0, 1.4, 0);
        bridgeGroup.add(bridgeLamp);
        scene.add(bridgeGroup);

        // Central Sanctuary Campfire (Home Escort Drop-off!)
        const sanctuaryCamp = new THREE.Group();
        const campRing = new THREE.Mesh(
            new THREE.RingGeometry(2.6, 3.05, 32),
            new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
        );
        campRing.rotation.x = -Math.PI / 2;
        campRing.position.y = 0.06;
        sanctuaryCamp.add(campRing);

        const campLogMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
        for (let l = 0; l < 4; l += 1) {
            const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.7, 6), campLogMat);
            log.rotation.z = Math.PI / 2;
            log.rotation.y = (l / 4) * Math.PI;
            log.position.y = 0.16;
            sanctuaryCamp.add(log);
        }
        const campFlameOuter = new THREE.Mesh(
            new THREE.ConeGeometry(0.62, 1.55, 7),
            new THREE.MeshBasicMaterial({ color: 0xea580c })
        );
        campFlameOuter.position.y = 0.85;
        const campFlameInner = new THREE.Mesh(
            new THREE.ConeGeometry(0.32, 1.0, 6),
            new THREE.MeshBasicMaterial({ color: 0xfff7ed })
        );
        campFlameInner.position.y = 0.65;
        const campLight = new THREE.PointLight(0xff8c38, 3.2, 16);
        campLight.position.set(0, 2.0, 0);
        sanctuaryCamp.add(campFlameOuter, campFlameInner, campLight);
        scene.add(sanctuaryCamp);

        // Generate 3 Deterministic Unlit Campfire Beacons (in 3 sectors)
        const beaconAngles = [
            -Math.PI * 0.55 + (rng() - 0.5) * 0.35, // North-West ridge
            0.05 + (rng() - 0.5) * 0.3,              // East beyond wooden bridge
            Math.PI * 0.72 + (rng() - 0.5) * 0.35    // South-West pine grove
        ];
        const beacons = [];
        for (let b = 0; b < TOTAL_BEACONS; b += 1) {
            const dist = b === 1 ? (19.5 + rng() * 4.5) : (16.5 + rng() * 6.5);
            const bx = Math.cos(beaconAngles[b]) * dist;
            const bz = Math.sin(beaconAngles[b]) * dist;
            const bGroup = new THREE.Group();
            bGroup.position.set(bx, 0, bz);

            const brazier = new THREE.Mesh(
                new THREE.CylinderGeometry(0.75, 0.98, 0.62, 8),
                new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.9, flatShading: true })
            );
            brazier.position.y = 0.31;
            bGroup.add(brazier);

            const flame = new THREE.Mesh(
                new THREE.ConeGeometry(0.54, 1.45, 6),
                new THREE.MeshBasicMaterial({ color: 0xf97316 })
            );
            flame.position.y = 1.15;
            flame.visible = false;
            bGroup.add(flame);

            const beaconLight = new THREE.PointLight(0xff9b42, 0, 17);
            beaconLight.position.set(0, 2.2, 0);
            bGroup.add(beaconLight);

            const hintBeam = new THREE.Mesh(
                new THREE.CylinderGeometry(0.18, 0.55, 11, 8, 1, true),
                new THREE.MeshBasicMaterial({
                    color: 0x93c5fd,
                    transparent: true,
                    opacity: 0.16,
                    side: THREE.DoubleSide,
                    depthWrite: false
                })
            );
            hintBeam.position.y = 5.5;
            bGroup.add(hintBeam);

            scene.add(bGroup);
            beacons.push({
                x: bx,
                z: bz,
                group: bGroup,
                flame,
                light: beaconLight,
                hintBeam,
                lit: false
            });
        }

        // Generate 7 Deterministic Lost Travelers / Sheep
        const travelers = [];
        const woolMat = new THREE.MeshStandardMaterial({ color: 0xfaf8f5, roughness: 0.85, flatShading: true });
        const headMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.9 });
        const haloMatShared = new THREE.MeshBasicMaterial({
            color: 0xfdba74,
            transparent: true,
            opacity: 0.72,
            side: THREE.DoubleSide
        });

        for (let i = 0; i < TOTAL_TRAVELERS; i += 1) {
            const sectorAng = (i / TOTAL_TRAVELERS) * Math.PI * 2 + (rng() - 0.5) * 0.42;
            const dist = 10.5 + rng() * 17.5;
            let tx = Math.cos(sectorAng) * dist;
            let tz = Math.sin(sectorAng) * dist;
            // Keep out of creek channel
            if (Math.abs(tx - 11.5) < 2.6) {
                tx = tx < 11.5 ? 8.2 : 15.2;
            }

            const tGroup = new THREE.Group();
            tGroup.position.set(tx, 0, tz);

            const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.52, 1), woolMat);
            body.position.y = 0.62;
            body.scale.set(1.15, 0.9, 0.95);
            body.castShadow = true;
            tGroup.add(body);

            const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.34), headMat);
            head.position.set(0.45, 0.78, 0);
            tGroup.add(head);

            const halo = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.88, 20), haloMatShared);
            halo.rotation.x = -Math.PI / 2;
            halo.position.y = 0.08;
            tGroup.add(halo);

            const sosBeam = new THREE.Mesh(
                new THREE.CylinderGeometry(0.14, 0.42, 10, 8, 1, true),
                new THREE.MeshBasicMaterial({
                    color: 0xfdba74,
                    transparent: true,
                    opacity: 0.0,
                    side: THREE.DoubleSide,
                    depthWrite: false
                })
            );
            sosBeam.position.y = 5.0;
            tGroup.add(sosBeam);

            scene.add(tGroup);
            travelers.push({
                id: i,
                x: tx,
                z: tz,
                group: tGroup,
                halo,
                sosBeam,
                state: 'lost', // 'lost' | 'following' | 'carried_remote' | 'rescued'
                carrierId: null,
                bobPhase: rng() * Math.PI * 2
            });
        }

        // Instanced Stepping Stones radiating from Campfire toward Bridge & Beacons
        const pathStones = [];
        for (let b = 0; b < beacons.length; b += 1) {
            const target = beacons[b];
            const steps = 6;
            for (let s = 1; s < steps; s += 1) {
                const frac = s / steps;
                const sx = target.x * frac + (rng() - 0.5) * 0.8;
                const sz = target.z * frac + (rng() - 0.5) * 0.8;
                if (Math.abs(sx - 11.5) < 2.2) continue;
                pathStones.push([sx, sz]);
            }
        }
        const pathStoneGeo = new THREE.CylinderGeometry(0.55, 0.62, 0.14, 7);
        const pathStoneMat = new THREE.MeshStandardMaterial({
            color: 0x9ca3af,
            emissive: 0x3b2f2f,
            emissiveIntensity: 0.25,
            roughness: 0.9,
            flatShading: true
        });
        const pathStoneInst = new THREE.InstancedMesh(pathStoneGeo, pathStoneMat, Math.max(1, pathStones.length));
        const dummy = new THREE.Object3D();
        pathStones.forEach(([sx, sz], idx) => {
            dummy.position.set(sx, 0.05, sz);
            dummy.rotation.set(0, idx * 0.7, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            pathStoneInst.setMatrixAt(idx, dummy.matrix);
        });
        pathStoneInst.instanceMatrix.needsUpdate = true;
        scene.add(pathStoneInst);

        // Instanced Stylized Twilight Pine Groves (keeping clear of center, bridge, beacons & travelers)
        const treePositions = [];
        const targetTrees = 72;
        let attempts = 0;
        while (treePositions.length < targetTrees && attempts < 450) {
            attempts += 1;
            const ang = rng() * Math.PI * 2;
            const dist = 6.5 + rng() * 31;
            const px = Math.cos(ang) * dist;
            const pz = Math.sin(ang) * dist;
            if (Math.abs(px - 11.5) < 3.0) continue; // clear creek & bridge
            if (Math.hypot(px - 11.5, pz + 1.5) < 4.5) continue; // clear bridge approaches
            let blocked = false;
            for (let b = 0; b < beacons.length; b += 1) {
                if (Math.hypot(px - beacons[b].x, pz - beacons[b].z) < 3.4) {
                    blocked = true;
                    break;
                }
            }
            if (blocked) continue;
            for (let tIdx = 0; tIdx < travelers.length; tIdx += 1) {
                if (Math.hypot(px - travelers[tIdx].x, pz - travelers[tIdx].z) < 2.6) {
                    blocked = true;
                    break;
                }
            }
            if (blocked) continue;
            treePositions.push({ x: px, z: pz, scale: 0.85 + rng() * 0.75, radius: 0.72 });
        }

        const valleyTrunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.5, 6);
        const valleyTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4b362b, roughness: 0.92, flatShading: true });
        const valleyTrunks = new THREE.InstancedMesh(valleyTrunkGeo, valleyTrunkMat, Math.max(1, treePositions.length));
        valleyTrunks.castShadow = true;

        const valleyCrownGeo = new THREE.ConeGeometry(1.25, 3.2, 7);
        const valleyCrownMat = new THREE.MeshStandardMaterial({ color: 0x1d473d, roughness: 0.86, flatShading: true });
        const valleyCrowns = new THREE.InstancedMesh(valleyCrownGeo, valleyCrownMat, Math.max(1, treePositions.length));
        valleyCrowns.castShadow = true;

        treePositions.forEach((tp, idx) => {
            dummy.position.set(tp.x, 0.75 * tp.scale, tp.z);
            dummy.rotation.set(0, idx * 0.9, 0);
            dummy.scale.set(tp.scale, tp.scale, tp.scale);
            dummy.updateMatrix();
            valleyTrunks.setMatrixAt(idx, dummy.matrix);

            dummy.position.set(tp.x, 2.45 * tp.scale, tp.z);
            dummy.updateMatrix();
            valleyCrowns.setMatrixAt(idx, dummy.matrix);
        });
        valleyTrunks.instanceMatrix.needsUpdate = true;
        valleyCrowns.instanceMatrix.needsUpdate = true;
        scene.add(valleyTrunks, valleyCrowns);

        // Instanced Twilight Grass Tufts
        const tuftCount = 90;
        const tuftGeo = new THREE.ConeGeometry(0.16, 0.44, 4);
        const tuftMat = new THREE.MeshStandardMaterial({ color: 0x2f5a4a, roughness: 0.9, flatShading: true });
        const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
        for (let g = 0; g < tuftCount; g += 1) {
            const ang = rng() * Math.PI * 2;
            const dist = 4 + rng() * 34;
            const gx = Math.cos(ang) * dist;
            const gz = Math.sin(ang) * dist;
            dummy.position.set(gx, 0.2, gz);
            dummy.rotation.set(0, rng() * Math.PI, 0);
            dummy.scale.setScalar(0.8 + rng() * 0.7);
            dummy.updateMatrix();
            tuftInst.setMatrixAt(g, dummy.matrix);
        }
        tuftInst.instanceMatrix.needsUpdate = true;
        scene.add(tuftInst);

        // 3 Patrolling Storm Shadow Wisps (cleared temporarily by Flame Pulse!)
        const shadows = [];
        for (let s = 0; s < 3; s += 1) {
            const orbitR = 13.5 + s * 4.5;
            const startAng = s * 2.1 + rng() * 0.8;
            const sMesh = new THREE.Mesh(
                new THREE.DodecahedronGeometry(0.85, 0),
                new THREE.MeshStandardMaterial({
                    color: 0x312e81,
                    emissive: 0x4c1d95,
                    emissiveIntensity: 0.9,
                    transparent: true,
                    opacity: 0.72,
                    flatShading: true
                })
            );
            sMesh.position.set(Math.cos(startAng) * orbitR, 1.1, Math.sin(startAng) * orbitR);
            scene.add(sMesh);
            shadows.push({
                mesh: sMesh,
                angle: startAng,
                orbitR,
                speed: (s % 2 === 0 ? 1 : -1) * (0.28 + s * 0.05),
                banishedTimer: 0
            });
        }

        // Stylized Low-Poly Pilgrim / Shepherd Avatar + Warm PointLight Lantern
        const playerGroup = new THREE.Group();
        const spawnX = myCoopPlayer ? (Number(myCoopPlayer.x) || 0) : 0;
        const spawnZ = myCoopPlayer ? (Number(myCoopPlayer.z) || 3.6) : 3.6;
        playerGroup.position.set(spawnX, 0, spawnZ);

        const cloak = new THREE.Mesh(
            new THREE.ConeGeometry(0.55, 1.38, 7),
            new THREE.MeshStandardMaterial({ color: myColor.cloak, roughness: 0.78, flatShading: true })
        );
        cloak.position.y = 0.72;
        cloak.castShadow = true;
        playerGroup.add(cloak);

        const scarf = new THREE.Mesh(
            new THREE.TorusGeometry(0.32, 0.09, 6, 12),
            new THREE.MeshStandardMaterial({ color: myColor.scarf, roughness: 0.65 })
        );
        scarf.rotation.x = Math.PI / 2;
        scarf.position.y = 1.25;
        playerGroup.add(scarf);

        const pHead = new THREE.Mesh(
            new THREE.SphereGeometry(0.28, 10, 8),
            new THREE.MeshStandardMaterial({ color: 0xfde6c4, roughness: 0.7 })
        );
        pHead.position.y = 1.56;
        pHead.castShadow = true;
        playerGroup.add(pHead);

        const hood = new THREE.Mesh(
            new THREE.ConeGeometry(0.36, 0.45, 7),
            new THREE.MeshStandardMaterial({ color: myColor.hood, roughness: 0.8, flatShading: true })
        );
        hood.position.set(0, 1.78, -0.05);
        hood.rotation.x = -0.22;
        playerGroup.add(hood);

        // Staff + Swinging Lantern
        const staffGroup = new THREE.Group();
        staffGroup.position.set(0.46, 0.95, 0.22);
        const staffStick = new THREE.Mesh(
            new THREE.CylinderGeometry(0.04, 0.05, 1.85, 6),
            new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.9 })
        );
        staffGroup.add(staffStick);

        const lanternBulb = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.2, 0),
            new THREE.MeshBasicMaterial({ color: 0xfff7ed })
        );
        lanternBulb.position.set(0, 0.72, 0.22);
        staffGroup.add(lanternBulb);

        // Lantern radius scales cleanly with lantern_level (1..5)
        const baseLanternDist = 11.5 + (lanternLevel - 1) * 2.4;
        const baseLanternIntensity = 2.6 + (lanternLevel - 1) * 0.35;
        const lanternLight = new THREE.PointLight(0xffb35c, baseLanternIntensity, baseLanternDist);
        lanternLight.position.set(0, 0.78, 0.25);
        staffGroup.add(lanternLight);

        playerGroup.add(staffGroup);
        scene.add(playerGroup);

        // Flame Pulse expanding golden shockwave ring
        const pulseWave = new THREE.Mesh(
            new THREE.RingGeometry(0.6, 1.25, 36),
            new THREE.MeshBasicMaterial({
                color: 0xfdba74,
                transparent: true,
                opacity: 0,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        pulseWave.rotation.x = -Math.PI / 2;
        pulseWave.position.y = 0.25;
        scene.add(pulseWave);

        // Remote Co-Op Teammates Group (2–4P SSE)
        const remotePlayersGroup = new THREE.Group();
        scene.add(remotePlayersGroup);

        this.scene = scene;
        this.camera = camera;
        this.rescueCtx = {
            isCoop,
            roomCode: isCoop ? coopRoom.code : null,
            dailySeed,
            lanternLevel,
            baseFogDensity,
            baseLanternDist,
            baseLanternIntensity,
            playerGroup,
            cloak,
            staffGroup,
            lanternLight,
            pulseWave,
            campFlameOuter,
            campFlameInner,
            campLight,
            beacons,
            travelers,
            treePositions,
            shadows,
            remotePlayersGroup,
            remotePlayers: new Map(),
            timeRemaining: isCoop && Number.isFinite(Number(coopRoom.timeRemainingSec))
                ? Math.max(5, Number(coopRoom.timeRemainingSec))
                : MISSION_DURATION_SEC,
            elapsedMissionSec: 0,
            rescuedCount: 0,
            beaconsLit: 0,
            followingIds: [],
            pulseCooldown: 0,
            pulseRevealTimer: 0,
            pulseWaveTimer: 0,
            slowTimer: 0,
            finished: false,
            submitting: false,
            hudSyncAccum: 0,
            walkCycle: 0,
            facingAngle: 0
        };

        if (isCoop) {
            this.syncCoopRemoteAvatars(coopRoom.players || []);
            this.reconcileCoopRoomState(coopRoom);
        }

        camera.position.set(spawnX, 12.5, spawnZ + 11.0);
        camera.lookAt(spawnX, 1.0, spawnZ);
    },

    triggerFlamePulse() {
        const ctx = this.rescueCtx;
        if (!ctx || ctx.finished || ctx.pulseCooldown > 0) return;
        ctx.pulseCooldown = FLAME_PULSE_COOLDOWN_SEC;
        ctx.pulseRevealTimer = FLAME_PULSE_REVEAL_SEC;
        ctx.pulseWaveTimer = 0.95;
        ctx.pulseWave.position.set(ctx.playerGroup.position.x, 0.25, ctx.playerGroup.position.z);
        this.audio.playFlamePulse();

        if (ctx.isCoop) {
            void this.postCoopSync({
                x: ctx.playerGroup.position.x,
                z: ctx.playerGroup.position.z,
                rotY: ctx.facingAngle,
                pulseActive: true
            });
        }

        // Banish nearby storm shadows within 11 units
        let banished = 0;
        for (let i = 0; i < ctx.shadows.length; i += 1) {
            const sh = ctx.shadows[i];
            const d = Math.hypot(
                sh.mesh.position.x - ctx.playerGroup.position.x,
                sh.mesh.position.z - ctx.playerGroup.position.z
            );
            if (d < 11.5) {
                sh.banishedTimer = 8.0;
                sh.mesh.visible = false;
                banished += 1;
            }
        }
        this.showToast(
            banished > 0
                ? '✨ Flame Pulse flared! Mist shadows dispersed & travelers revealed!'
                : '✨ Flame Pulse flared! Follow the golden SOS light shafts!',
            true
        );
        this.updateRescueHudLive();
    },

    updateRescueScene(dt, t) {
        const ctx = this.rescueCtx;
        if (!ctx) return;

        // Campfire flicker always runs
        const flick = 0.92 + Math.sin(t * 10) * 0.14;
        ctx.campFlameOuter.scale.set(1, flick, 1);
        ctx.campFlameInner.scale.set(1, 0.9 + Math.cos(t * 13) * 0.15, 1);
        ctx.campLight.intensity = 2.9 + Math.sin(t * 8) * 0.4;

        if (ctx.finished) {
            // Gentle celebratory camera orbit after finish
            const px = ctx.playerGroup.position.x;
            const pz = ctx.playerGroup.position.z;
            this.camera.position.set(px + Math.sin(t * 0.5) * 11, 10.5, pz + Math.cos(t * 0.5) * 11);
            this.camera.lookAt(px, 1.0, pz);
            return;
        }

        // Timers
        ctx.elapsedMissionSec += dt;
        ctx.timeRemaining = Math.max(0, MISSION_DURATION_SEC - ctx.elapsedMissionSec);
        if (ctx.pulseCooldown > 0) ctx.pulseCooldown = Math.max(0, ctx.pulseCooldown - dt);
        if (ctx.pulseRevealTimer > 0) ctx.pulseRevealTimer = Math.max(0, ctx.pulseRevealTimer - dt);
        if (ctx.slowTimer > 0) ctx.slowTimer = Math.max(0, ctx.slowTimer - dt);

        // Fog density eases with lit beacons & Flame Pulse flare
        const beaconFogRelief = ctx.beaconsLit * 0.0055;
        const pulseFogRelief = ctx.pulseRevealTimer > 0 ? 0.014 : 0;
        const targetFog = Math.max(0.015, ctx.baseFogDensity - beaconFogRelief - pulseFogRelief);
        this.scene.fog.density += (targetFog - this.scene.fog.density) * Math.min(1, dt * 4);

        // Lantern glow flare during Flame Pulse
        const targetIntensity = ctx.pulseRevealTimer > 0
            ? ctx.baseLanternIntensity * 1.9
            : ctx.baseLanternIntensity + Math.sin(t * 6) * 0.15;
        const targetDist = ctx.pulseRevealTimer > 0 ? ctx.baseLanternDist * 1.65 : ctx.baseLanternDist;
        ctx.lanternLight.intensity += (targetIntensity - ctx.lanternLight.intensity) * Math.min(1, dt * 6);
        ctx.lanternLight.distance += (targetDist - ctx.lanternLight.distance) * Math.min(1, dt * 6);

        // Expanding Flame Pulse wave mesh
        if (ctx.pulseWaveTimer > 0) {
            ctx.pulseWaveTimer = Math.max(0, ctx.pulseWaveTimer - dt);
            const prog = 1 - ctx.pulseWaveTimer / 0.95;
            const sc = 1 + prog * 15;
            ctx.pulseWave.scale.set(sc, sc, 1);
            ctx.pulseWave.material.opacity = (1 - prog) * 0.85;
        } else {
            ctx.pulseWave.material.opacity = 0;
        }

        // Gather Movement Vector (Keyboard WASD/Arrows + Virtual Joystick)
        let moveX = this.inputState.joyX;
        let moveZ = this.inputState.joyY;
        if (this.inputState.keys.has('KeyW') || this.inputState.keys.has('ArrowUp')) moveZ -= 1;
        if (this.inputState.keys.has('KeyS') || this.inputState.keys.has('ArrowDown')) moveZ += 1;
        if (this.inputState.keys.has('KeyA') || this.inputState.keys.has('ArrowLeft')) moveX -= 1;
        if (this.inputState.keys.has('KeyD') || this.inputState.keys.has('ArrowRight')) moveX += 1;

        const mag = Math.hypot(moveX, moveZ);
        const speed = (ctx.slowTimer > 0 ? 4.2 : 8.4) * (mag > 1 ? 1 / mag : 1);
        if (mag > 0.05) {
            const dx = moveX * speed * dt;
            const dz = moveZ * speed * dt;
            let nx = ctx.playerGroup.position.x + dx;
            let nz = ctx.playerGroup.position.z + dz;

            // Keep inside valley boundary
            const rad = Math.hypot(nx, nz);
            if (rad > 37.5) {
                nx = (nx / rad) * 37.5;
                nz = (nz / rad) * 37.5;
            }

            // Creek collision except across the wooden bridge (z in [-3.1, 0.1])
            const onBridgeZ = nz >= -3.15 && nz <= 0.15;
            if (!onBridgeZ && Math.abs(nx - 11.5) < 1.85) {
                nx = ctx.playerGroup.position.x < 11.5 ? 9.65 : 13.35;
            }

            // Simple soft pushout against tree trunks
            for (let i = 0; i < ctx.treePositions.length; i += 1) {
                const tp = ctx.treePositions[i];
                const d = Math.hypot(nx - tp.x, nz - tp.z);
                if (d < 1.05 && d > 0.001) {
                    const push = (1.05 - d) / d;
                    nx += (nx - tp.x) * push;
                    nz += (nz - tp.z) * push;
                }
            }

            ctx.playerGroup.position.x = nx;
            ctx.playerGroup.position.z = nz;
            ctx.facingAngle = Math.atan2(moveX, moveZ);
            ctx.playerGroup.rotation.y = ctx.facingAngle;

            ctx.walkCycle += dt * 11;
            ctx.playerGroup.position.y = Math.abs(Math.sin(ctx.walkCycle)) * 0.16;
            ctx.staffGroup.rotation.x = Math.sin(ctx.walkCycle) * 0.2;
            ctx.cloak.rotation.z = Math.sin(ctx.walkCycle) * 0.06;
        } else {
            ctx.playerGroup.position.y *= Math.max(0, 1 - dt * 10);
            ctx.staffGroup.rotation.x *= Math.max(0, 1 - dt * 8);
            ctx.cloak.rotation.z *= Math.max(0, 1 - dt * 8);
        }

        const px = ctx.playerGroup.position.x;
        const pz = ctx.playerGroup.position.z;

        // Throttled Co-Op pose sync (~120ms while moving) + smooth remote teammate interpolation
        if (ctx.isCoop) {
            const nowMs = performance.now();
            const movedSinceSync = Math.hypot(px - this.coopState.lastSentX, pz - this.coopState.lastSentZ);
            if ((movedSinceSync > 0.12 || mag > 0.05) && nowMs - this.coopState.lastPoseSentAt >= COOP_POSE_SYNC_INTERVAL_MS) {
                this.coopState.lastPoseSentAt = nowMs;
                this.coopState.lastSentX = px;
                this.coopState.lastSentZ = pz;
                void this.postCoopSync({ x: px, z: pz, rotY: ctx.facingAngle, pulseActive: false });
            }

            if (ctx.remotePlayers && ctx.remotePlayers.size > 0) {
                const posLerp = 1 - Math.exp(-dt * 11);
                for (const rp of ctx.remotePlayers.values()) {
                    const prevX = rp.group.position.x;
                    const prevZ = rp.group.position.z;
                    rp.group.position.x += (rp.targetX - prevX) * posLerp;
                    rp.group.position.z += (rp.targetZ - prevZ) * posLerp;
                    rp.group.rotation.y += (rp.targetRotY - rp.group.rotation.y) * posLerp;
                    const stepDist = Math.hypot(rp.group.position.x - prevX, rp.group.position.z - prevZ);
                    if (stepDist > 0.01) {
                        rp.walkCycle += dt * 11;
                        rp.group.position.y = Math.abs(Math.sin(rp.walkCycle)) * 0.14;
                        rp.staffGroup.rotation.x = Math.sin(rp.walkCycle) * 0.2;
                    } else {
                        rp.group.position.y *= Math.max(0, 1 - dt * 10);
                        rp.staffGroup.rotation.x *= Math.max(0, 1 - dt * 8);
                    }
                    if (rp.pulseTimer > 0) {
                        rp.pulseTimer = Math.max(0, rp.pulseTimer - dt);
                        const prog = 1 - rp.pulseTimer / 0.95;
                        const sc = 1 + prog * 14;
                        rp.pulseRing.scale.set(sc, sc, 1);
                        rp.pulseRing.material.opacity = (1 - prog) * 0.85;
                    } else {
                        rp.pulseRing.material.opacity = 0;
                    }
                }
            }
        }

        // Smooth camera follow
        const targetCamX = px;
        const targetCamY = 12.2;
        const targetCamZ = pz + 11.2;
        const camLerp = 1 - Math.exp(-dt * 6.5);
        this.camera.position.x += (targetCamX - this.camera.position.x) * camLerp;
        this.camera.position.y += (targetCamY - this.camera.position.y) * camLerp;
        this.camera.position.z += (targetCamZ - this.camera.position.z) * camLerp;
        this.camera.lookAt(px, 0.9, pz);

        // Update Campfire Beacons
        for (let b = 0; b < ctx.beacons.length; b += 1) {
            const bc = ctx.beacons[b];
            if (!bc.lit) {
                const dist = Math.hypot(px - bc.x, pz - bc.z);
                bc.hintBeam.material.opacity = ctx.pulseRevealTimer > 0 ? 0.45 : (dist < 16 ? 0.24 : 0.12);
                if (dist < 2.35) {
                    if (ctx.isCoop) {
                        if (!this.coopState.pendingBeacons.has(b)) {
                            this.coopState.pendingBeacons.add(b);
                            void this.postCoopSync({
                                x: px,
                                z: pz,
                                rotY: ctx.facingAngle,
                                action: { type: 'light_beacon', index: b }
                            }).finally(() => {
                                this.coopState.pendingBeacons.delete(b);
                            });
                        }
                    } else {
                        bc.lit = true;
                        bc.flame.visible = true;
                        bc.light.intensity = 3.2;
                        bc.hintBeam.visible = false;
                        ctx.beaconsLit += 1;
                        this.audio.playBeaconLight();
                        this.showToast(`🔥 Beacon ${ctx.beaconsLit} / ${TOTAL_BEACONS} lit! Mist recedes across the valley.`, true);
                        this.updateRescueHudLive();
                    }
                }
            } else {
                bc.flame.scale.set(1, 0.92 + Math.sin(t * 9 + b) * 0.15, 1);
                bc.light.intensity = 3.0 + Math.sin(t * 6 + b) * 0.35;
            }
        }

        // Update Lost Travelers & Caravan Escort Trail
        for (let i = 0; i < ctx.travelers.length; i += 1) {
            const tr = ctx.travelers[i];
            if (tr.state === 'rescued') continue;

            if (tr.state === 'lost') {
                const dist = Math.hypot(px - tr.x, pz - tr.z);
                const showSos = ctx.pulseRevealTimer > 0 || dist < 13.5;
                tr.sosBeam.material.opacity = ctx.pulseRevealTimer > 0
                    ? 0.46
                    : (showSos ? Math.max(0.08, (1 - dist / 13.5) * 0.34) : 0.0);
                tr.group.position.y = Math.sin(t * 2.8 + tr.bobPhase) * 0.08;
                tr.halo.scale.setScalar(1 + Math.sin(t * 3.5 + tr.bobPhase) * 0.1);

                if (dist < 1.95) {
                    if (ctx.isCoop) {
                        if (!this.coopState.pendingPickups.has(tr.id)) {
                            this.coopState.pendingPickups.add(tr.id);
                            void this.postCoopSync({
                                x: px,
                                z: pz,
                                rotY: ctx.facingAngle,
                                action: { type: 'pickup_traveler', index: tr.id }
                            }).finally(() => {
                                this.coopState.pendingPickups.delete(tr.id);
                            });
                        }
                    } else {
                        tr.state = 'following';
                        tr.sosBeam.visible = false;
                        ctx.followingIds.push(tr.id);
                        this.audio.playTravelerFound();
                        this.showToast(
                            ctx.followingIds.length > 1
                                ? `🐑 ${ctx.followingIds.length} travelers following! Guide them back to the Sanctuary Campfire!`
                                : '🐑 Found a lost traveler! Lead them back to the central Campfire!',
                            true
                        );
                        this.updateRescueHudLive();
                    }
                }
            } else if (tr.state === 'following') {
                const idxInLine = ctx.followingIds.indexOf(tr.id);
                const leaderX = idxInLine <= 0 ? px : ctx.travelers[ctx.followingIds[idxInLine - 1]].x;
                const leaderZ = idxInLine <= 0 ? pz : ctx.travelers[ctx.followingIds[idxInLine - 1]].z;
                const dx = leaderX - tr.x;
                const dz = leaderZ - tr.z;
                const d = Math.hypot(dx, dz);
                if (d > 1.55) {
                    const step = Math.min(d - 1.45, 7.6 * dt);
                    tr.x += (dx / d) * step;
                    tr.z += (dz / d) * step;
                    tr.group.rotation.y = Math.atan2(dx, dz) - Math.PI / 2;
                    tr.group.position.y = Math.abs(Math.sin(t * 10 + tr.bobPhase)) * 0.18;
                }
                tr.group.position.x = tr.x;
                tr.group.position.z = tr.z;
            } else if (tr.state === 'carried_remote' && ctx.remotePlayers) {
                const carrier = ctx.remotePlayers.get(Number(tr.carrierId));
                if (carrier) {
                    const dx = carrier.group.position.x - tr.x;
                    const dz = carrier.group.position.z - tr.z;
                    const d = Math.hypot(dx, dz);
                    if (d > 1.55) {
                        const step = Math.min(d - 1.45, 8.2 * dt);
                        tr.x += (dx / d) * step;
                        tr.z += (dz / d) * step;
                        tr.group.rotation.y = Math.atan2(dx, dz) - Math.PI / 2;
                        tr.group.position.y = Math.abs(Math.sin(t * 10 + tr.bobPhase)) * 0.16;
                    }
                    tr.group.position.x = tr.x;
                    tr.group.position.z = tr.z;
                }
            }
        }

        // Check Sanctuary Campfire Drop-Off
        if (ctx.followingIds.length > 0 && Math.hypot(px, pz) < 3.4) {
            if (ctx.isCoop) {
                if (!this.coopState.pendingDeliver) {
                    this.coopState.pendingDeliver = true;
                    void this.postCoopSync({
                        x: px,
                        z: pz,
                        rotY: ctx.facingAngle,
                        action: { type: 'deliver_travelers' }
                    }).finally(() => {
                        this.coopState.pendingDeliver = false;
                    });
                }
            } else {
                const delivered = ctx.followingIds.length;
                for (let i = 0; i < ctx.followingIds.length; i += 1) {
                    const tr = ctx.travelers[ctx.followingIds[i]];
                    tr.state = 'rescued';
                    tr.group.visible = false;
                }
                ctx.followingIds = [];
                ctx.rescuedCount += delivered;
                this.audio.playEscortDeliver(delivered);
                const comboText = delivered >= 2 ? ` (x${delivered} Caravan Combo!)` : '';
                this.showToast(`🏡 ${delivered} traveler${delivered > 1 ? 's' : ''} safely home!${comboText}`, true);
                this.updateRescueHudLive();

                if (ctx.rescuedCount >= TOTAL_TRAVELERS) {
                    void this.finishRescueMission(true);
                    return;
                }
            }
        }

        // Update Patrolling Storm Shadows
        for (let s = 0; s < ctx.shadows.length; s += 1) {
            const sh = ctx.shadows[s];
            if (sh.banishedTimer > 0) {
                sh.banishedTimer = Math.max(0, sh.banishedTimer - dt);
                if (sh.banishedTimer === 0) sh.mesh.visible = true;
                continue;
            }
            sh.angle += sh.speed * dt;
            sh.mesh.position.set(
                Math.cos(sh.angle) * sh.orbitR,
                1.05 + Math.sin(t * 3 + s) * 0.25,
                Math.sin(sh.angle) * sh.orbitR
            );
            sh.mesh.rotation.y += dt * 1.8;

            if (ctx.slowTimer <= 0 && Math.hypot(px - sh.mesh.position.x, pz - sh.mesh.position.z) < 1.45) {
                ctx.slowTimer = 1.25;
                this.audio.playShadowSlow();
                this.showToast('🌫️ Mist shadow slowed you — use Flame Pulse to banish it!', true);
            }
        }

        // Periodic HUD refresh (timer & pulse ring)
        ctx.hudSyncAccum += dt;
        if (ctx.hudSyncAccum >= 0.12) {
            ctx.hudSyncAccum = 0;
            this.updateRescueHudLive();
        }

        if (ctx.timeRemaining <= 0) {
            void this.finishRescueMission(false);
        }
    },

    async finishRescueMission(allRescued) {
        const ctx = this.rescueCtx;
        if (!ctx || ctx.finished) return;
        ctx.finished = true;
        ctx.submitting = true;
        this.inputState.keys.clear();
        this.inputState.joyPointerId = null;
        this.inputState.joyX = 0;
        this.inputState.joyY = 0;

        this.audio.playVictoryFanfare();
        this.renderRescueSummarySheet({
            loading: true,
            allRescued,
            rescuedCount: ctx.rescuedCount,
            beaconsLit: ctx.beaconsLit,
            isCoop: ctx.isCoop,
            roomCode: ctx.roomCode
        });

        let result;
        if (ctx.isCoop && ctx.roomCode) {
            this.closeCoopStream();
            result = await this.submitCoopFinish(ctx.roomCode);
        } else {
            result = await this.submitRescueCompletion({
                rescuedCount: ctx.rescuedCount,
                beaconsLit: ctx.beaconsLit,
                durationSec: Math.max(5, Math.round(ctx.elapsedMissionSec)),
                mapSeed: ctx.dailySeed
            });
        }
        ctx.submitting = false;
        this.renderRescueSummarySheet({ loading: false, allRescued, result, isCoop: ctx.isCoop, roomCode: ctx.roomCode });
    },

    // ========================================================================
    // PRE-GAME MISSION BRIEFING & HOW-TO-PLAY MODAL (#ehBriefingModal, v163)
    // ========================================================================
    maybeShowFirstLaunchBriefing() {
        let seen = false;
        try {
            seen = localStorage.getItem(BRIEFING_SEEN_KEY) === '1';
        } catch (_err) {
            seen = false;
        }
        if (!seen) {
            this.openBriefingModal();
        }
    },

    openBriefingModal() {
        if (!this.briefingEl) return;
        this.briefingEl.hidden = false;
        this.briefingEl.innerHTML = `
            <div id="ehBriefingModal" class="eh-sheet eh-sheet--wide" role="dialog" aria-modal="true" aria-labelledby="ehBriefingTitle">
                <div class="eh-sheet__head">
                    <div class="eh-sheet__title-wrap">
                        <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo">
                        <div>
                            <div class="eh-brand-pill__micro">FOG PORTAL · MISSION BRIEFING</div>
                            <h3 id="ehBriefingTitle">Welcome to Koinonia</h3>
                            <p>A living 3D island that grows when you grow in real life</p>
                        </div>
                    </div>
                    <button type="button" class="eh-sheet__close" data-eh-close-briefing="1" aria-label="Close Guide">✕</button>
                </div>
                <div class="eh-sheet__body">
                    <div class="eh-briefing-card eh-briefing-card--highlight">
                        <span class="eh-briefing-card__icon" aria-hidden="true">🔥</span>
                        <div class="eh-briefing-card__content">
                            <h4 class="eh-briefing-card__title">1. Burning Bush Centerpiece, Online Campfire Circle &amp; Walk-to-Explore</h4>
                            <p class="eh-briefing-card__copy">Gather around the sacred <strong>Burning Bush</strong> with online teammates seated around the campfire circle. Tap any <strong>3D Landmark</strong> or <strong>🗺️ Map</strong> district chip to watch your Pilgrim Avatar walk across the island and bridges to inspect it — tap <strong>👁️</strong> anytime to toggle Minimal or Full HUD view.</p>
                        </div>
                    </div>
                    <div class="eh-briefing-card">
                        <span class="eh-briefing-card__icon" aria-hidden="true">🌿</span>
                        <div class="eh-briefing-card__content">
                            <h4 class="eh-briefing-card__title">2. Real-Life Community Mirror (Never a Holiness Score)</h4>
                            <p class="eh-briefing-card__copy">Your <strong>Living Community Island</strong> blooms as you show up in real life — QR event check-ins add meadow lushness, consistent pre-registration raises the golden <strong>Early Bird Pennant</strong>, Fire Circles light your ridge hearth, completed Campfires rest as shoreline <strong>Memory Ember Stones</strong>, and Ministries remain an optional calling.</p>
                        </div>
                    </div>
                    <div class="eh-briefing-card">
                        <span class="eh-briefing-card__icon" aria-hidden="true">🧭</span>
                        <div class="eh-briefing-card__content">
                            <h4 class="eh-briefing-card__title">3. Alpha Youth 10-Session Companion, Lantern Rescue &amp; 2–4P Co-Op</h4>
                            <p class="eh-briefing-card__copy">Tap <strong>💧 Water &amp; Tend</strong> daily (+15 Life Points), explore all 10 playable <strong>Alpha Youth</strong> worlds, or step through the <strong>Campfire Gate</strong> for 3D Lantern Rescue (joystick / <strong>WASD</strong>, <strong>✨ Flame Pulse</strong>, 3 Beacons, 7 Lost Travelers, and 2–4P <strong>Co-Op</strong> rooms with +20% Teamwork Bonus).</p>
                        </div>
                    </div>
                    <div class="eh-briefing-card">
                        <span class="eh-briefing-card__icon" aria-hidden="true">🌙</span>
                        <div class="eh-briefing-card__content">
                            <h4 class="eh-briefing-card__title">4. Healthy Daily Screen-Time &amp; Starry Rest Mode</h4>
                            <p class="eh-briefing-card__copy">Koinonia honors real-life community first with gentle leader-configurable daily play limits. When your daily play budget finishes, the island enters peaceful <strong>Starry Rest Mode</strong> — mini-games rest until tomorrow while <strong>My Journey</strong>, <strong>External Activity Log</strong>, and your Island remain open.</p>
                        </div>
                    </div>
                    <div class="eh-briefing-card">
                        <span class="eh-briefing-card__icon" aria-hidden="true">📡</span>
                        <div class="eh-briefing-card__content">
                            <h4 class="eh-briefing-card__title">5. Offline Solo Support &amp; Fair Rewards</h4>
                            <p class="eh-briefing-card__copy">Solo tending, Spark Blessings, Daily Rescue, Alpha Youth chapters, and External Activity logs work offline and auto-sync when internet returns. Daily FOG Life Points apply once per day so everyone participates fairly.</p>
                        </div>
                    </div>
                </div>
                <div class="eh-sheet__footer">
                    <button type="button" class="eh-btn-primary eh-btn-full" data-eh-close-briefing="1">🔥 Enter Koinonia</button>
                </div>
            </div>
        `;
    },

    closeBriefingModal(markSeen = true) {
        if (markSeen) {
            try {
                localStorage.setItem(BRIEFING_SEEN_KEY, '1');
            } catch (_err) {}
        }
        if (!this.briefingEl) return;
        this.briefingEl.hidden = true;
        this.briefingEl.innerHTML = '';
    },

    renderCoopLobbyModal() {
        if (!this.sheetEl) return;
        const room = this.coopState.room;
        const myId = this.getMyYouthId();
        const busy = Boolean(this.coopState.busy);
        const errorBanner = this.coopState.errorMsg
            ? `<div class="eh-coop-error" role="alert">${escapeHtml(this.coopState.errorMsg)}</div>`
            : '';

        let bodyHtml = '';
        if (!room) {
            bodyHtml = `
                ${errorBanner}
                <div class="eh-coop-card">
                    <h4 class="eh-coop-card__title">🔥 Host a Fire Circle Room</h4>
                    <p class="eh-coop-card__desc">Generate a 4-letter room code and invite 1–3 friends to rescue lost travelers together (<strong>+20% Teamwork Bonus</strong>) or stand together in Session 8’s Co-Op Armor stage!</p>
                    <div class="eh-summary-actions">
                        <button type="button" class="eh-btn-primary" data-eh-coop-create="1" ${busy ? 'disabled' : ''}>${busy ? 'Creating…' : '🔥 Lantern Rescue'}</button>
                        <button type="button" class="eh-btn-secondary" data-eh-coop-create-ch8="1" ${busy ? 'disabled' : ''}>${busy ? 'Creating…' : '🛡️ Session 8 Armor'}</button>
                    </div>
                </div>
                <div class="eh-coop-card">
                    <h4 class="eh-coop-card__title">🤝 Join a Friend’s Room</h4>
                    <p class="eh-coop-card__desc">Enter the 4-character Room Code shared by your host.</p>
                    <div class="eh-coop-join-row">
                        <input type="text" id="ehCoopCodeInput" class="eh-coop-input" maxlength="4" autocomplete="off" spellcheck="false" placeholder="CODE" aria-label="4-character Co-Op Room Code">
                        <button type="button" class="eh-btn-primary" data-eh-coop-join="1" ${busy ? 'disabled' : ''}>Join</button>
                    </div>
                </div>
                <button type="button" class="eh-coop-link-btn" data-ember-haven-action="open-briefing">❓ View Controls &amp; Mission</button>
            `;
        } else {
            const players = Array.isArray(room.players) ? room.players : [];
            const isHost = Number(room.hostYouthId) === myId;
            const rosterHtml = players.map((p) => {
                const col = COOP_PLAYER_COLORS[Math.abs(Number(p.colorIndex) || 0) % COOP_PLAYER_COLORS.length];
                const initial = escapeHtml((p.firstName || p.displayName || 'G').charAt(0).toUpperCase());
                const fullName = escapeHtml(p.displayName || p.firstName || 'FOG Guardian');
                const isSelf = Number(p.youthId) === myId;
                return `
                    <div class="eh-list-item">
                        <div class="eh-list-item__left">
                            <span class="eh-coop-player-dot" style="background:${col.bg};border-color:${col.hex};color:${col.hex};" aria-hidden="true">${initial}</span>
                            <div style="min-width:0;">
                                <div class="eh-list-item__name">${fullName}${isSelf ? ' (You)' : ''}</div>
                                <div class="eh-list-item__meta">🏮 Lantern Lv.${Number(p.lanternLevel) || 1} · ${escapeHtml(col.name)} Cloak</div>
                            </div>
                        </div>
                        ${p.isHost ? '<span class="eh-coop-host-badge">👑 Host</span>' : ''}
                    </div>
                `;
            }).join('');

            const isArmorCoop = Number(room.chapterSession) === 8;
            const startLabel = isArmorCoop ? '🛡️ Start Stand Strong Co-Op' : '🔥 Start Co-Op Rescue';
            const actionHtml = isHost
                ? `<button type="button" class="eh-btn-primary eh-btn-full" data-eh-coop-start="1" ${busy ? 'disabled' : ''}>${busy ? 'Starting Mission…' : startLabel}</button>`
                : `<div class="eh-blessings-note">⏳ Connected live! Waiting for the host to tap <strong>${escapeHtml(startLabel)}</strong>…</div>`;

            bodyHtml = `
                ${errorBanner}
                ${isArmorCoop ? '<div class="eh-blessings-note">🛡️ <strong>Session 8 Co-Op Armor Stage:</strong> Collect all 6 Pieces of Armor &amp; combine Shield Pulses to deflect flaming arrows together!</div>' : ''}
                <div class="eh-coop-code-box">
                    <span class="eh-coop-code-label">Fire Circle Room Code</span>
                    <div class="eh-coop-code-value">${escapeHtml(room.code)}</div>
                    <button type="button" class="eh-btn-secondary" data-eh-coop-copy="1">📋 Copy Room Code</button>
                </div>
                <div class="eh-blessings-note">🤝 <strong>${players.length} / ${Number(room.maxPlayers) || 4} Players Ready</strong> · ${isArmorCoop ? 'Combine Shield Pulses together across the citadel!' : (players.length >= 2 ? 'Teamwork Bonus active (+20% Sparks & Water)!' : 'Share the code with friends for +20% Teamwork Bonus, or start now!')}</div>
                ${rosterHtml}
                ${actionHtml}
                <div class="eh-summary-actions">
                    <button type="button" class="eh-btn-secondary" data-eh-coop-leave="1">Leave Room</button>
                    <button type="button" class="eh-coop-link-btn" data-ember-haven-action="open-briefing">❓ View Controls &amp; Mission</button>
                </div>
            `;
        }

        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;
        this.sheetEl.innerHTML = `
            <div id="ehCoopModal" class="eh-sheet" role="dialog" aria-modal="true" aria-labelledby="ehCoopTitle">
                <div class="eh-sheet__head">
                    <div class="eh-sheet__title-wrap">
                        <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo eh-brand-logo--sm">
                        <div>
                            <div class="eh-brand-pill__micro">FOG PORTAL · LIVE 2–4P CO-OP</div>
                            <h3 id="ehCoopTitle">🤝 Fire Circle Co-Op Room</h3>
                        </div>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close Co-Op Lobby">✕</button>
                </div>
                <div class="eh-sheet__body">
                    ${bodyHtml}
                </div>
            </div>
        `;
    },

    // ========================================================================
    // ALPHA YOUTH 10-SESSION COMPANION ENGINE (v164 — Journey Map + 3D Stages)
    // ========================================================================
    async fetchCampaignData() {
        this.campaignState.loading = true;
        this.campaignState.errorMsg = '';
        try {
            const res = await fetch('/api/ember-haven/campaign', {
                method: 'GET',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok && Array.isArray(data.chapters)) {
                this.campaignState.loaded = true;
                this.campaignState.canManagePacing = Boolean(data.canManagePacing);
                this.campaignState.settings = data.settings || this.campaignState.settings;
                this.campaignState.chapters = data.chapters;
                this.campaignState.unlockedRelics = Array.isArray(data.unlockedRelics) ? data.unlockedRelics : [];
                this.campaignState.completedCount = Number(data.completedCount) || 0;
                this.campaignState.spritesFoundCount = Number(data.spritesFoundCount) || 0;
                if (this.state) {
                    this.state.unlockedRelics = this.campaignState.unlockedRelics;
                    this.state.campaignSummary = {
                        completedCount: this.campaignState.completedCount,
                        spritesFoundCount: this.campaignState.spritesFoundCount,
                        totalSessions: Number(data.totalSessions) || 10,
                        openAll: Boolean(this.campaignState.settings.openAll),
                        unlockedUpTo: Number(this.campaignState.settings.unlockedUpTo) || 10,
                        seasonLabel: this.campaignState.settings.seasonLabel || 'Alpha Youth Series'
                    };
                }
                if (this.mode === 'sanctuary' && this.sanctuaryCtx) {
                    this.syncSanctuaryRelics();
                    this.renderHUD();
                }
            }
        } catch (_err) {
            // Keep graceful offline fallback catalog
        } finally {
            this.campaignState.loading = false;
        }
        return this.campaignState;
    },

    async openCampaignModal(preselectSession = null) {
        this.audio.playSoftClick();
        this.campaignState.selectedSession = preselectSession ? Number(preselectSession) : null;
        this.campaignState.errorMsg = '';
        this.renderCampaignModal();
        await this.fetchCampaignData();
        if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehCampaignModal')) {
            this.renderCampaignModal();
        }
    },

    async updateCampaignPacing({ openAll, unlockedUpTo }) {
        if (!this.campaignState.canManagePacing || this.campaignState.savingPacing) return;
        this.campaignState.savingPacing = true;
        this.campaignState.errorMsg = '';
        this.renderCampaignModal();
        try {
            const payload = {};
            if (openAll !== undefined) payload.openAll = Boolean(openAll);
            if (unlockedUpTo !== undefined) payload.unlockedUpTo = Number(unlockedUpTo);
            const res = await fetch('/api/ember-haven/campaign/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.campaignState.settings = data.settings || this.campaignState.settings;
                await this.fetchCampaignData();
                this.showToast(
                    this.campaignState.settings.openAll
                        ? '🧭 Pacing updated: All playable sessions open!'
                        : `🧭 Pacing updated: Unlocked up to Session ${this.campaignState.settings.unlockedUpTo}`
                );
            } else {
                this.campaignState.errorMsg = (data && data.error) || 'Could not update pacing right now.';
            }
        } catch (_err) {
            this.campaignState.errorMsg = 'Leader pacing controls require an internet connection.';
        } finally {
            this.campaignState.savingPacing = false;
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehCampaignModal')) {
                this.renderCampaignModal();
            }
        }
    },

    enterChapterStage(sessionNumber, playMode = 'before', options = {}) {
        if (this.isRestModeActive()) {
            this.showToast('🌙 Starry Rest Mode is active — 3D chapters rest until tomorrow’s Manila reset. My Journey & your Island stay open!');
            return;
        }
        if (!this.webglAvailable) {
            this.showToast('3D Chapter stages require WebGL on this device.');
            return;
        }
        const num = Number(sessionNumber);
        const chapter = this.campaignState.chapters.find((c) => Number(c.sessionNumber) === num);
        if (!chapter || !chapter.playable) {
            this.showToast('This chapter is not available yet.');
            return;
        }
        if (chapter.lockedByLeader) {
            this.showToast(`Session ${num} is currently locked by your group leader.`);
            return;
        }
        const cleanMode = playMode === 'after' ? 'after' : 'before';
        const coopRoom = options && options.coopRoom ? options.coopRoom : null;
        const isCoop = Boolean(coopRoom && Number(coopRoom.chapterSession) === 8 && num === 8);

        this.stopPresenceHeartbeat();
        if (!isCoop) {
            this.leaveCoopRoom(true);
        } else {
            this.coopState.active = true;
            this.coopState.code = coopRoom.code;
            this.coopState.room = coopRoom;
        }
        this.closeSheet();
        this.teardownActiveScene();
        this.inputState.keys.clear();
        this.inputState.joyPointerId = null;
        this.inputState.joyX = 0;
        this.inputState.joyY = 0;
        this.campaignState.selectedFruitChoice = '';
        this.mode = 'chapter';

        const stage = createChapterStage(num, {
            chapterMeta: chapter,
            playMode: cleanMode,
            audio: this.audio,
            coopRoom: isCoop ? coopRoom : null,
            myYouthId: this.getMyYouthId(),
            coopHooks: isCoop ? {
                onArmorCollect: (armorIdx) => {
                    const pose = this.chapterCtx && this.chapterCtx.stage && typeof this.chapterCtx.stage.getPlayerPose === 'function'
                        ? this.chapterCtx.stage.getPlayerPose()
                        : { x: 0, z: 0, rotY: 0 };
                    void this.postCoopSync({
                        ...pose,
                        action: { type: 'collect_armor', index: armorIdx }
                    });
                },
                onShieldPulse: (px, pz, deflectedCount) => {
                    const pose = this.chapterCtx && this.chapterCtx.stage && typeof this.chapterCtx.stage.getPlayerPose === 'function'
                        ? this.chapterCtx.stage.getPlayerPose()
                        : { x: px, z: pz, rotY: 0 };
                    void this.postCoopSync({
                        ...pose,
                        pulseActive: true,
                        action: { type: 'shield_pulse', deflectedCount }
                    });
                }
            } : null,
            notifyProgress: (progressInfo) => {
                if (!this.chapterCtx) return;
                this.chapterCtx.objectivesCompleted = Number(progressInfo.objectivesCompleted) || 0;
                this.chapterCtx.totalObjectives = Number(progressInfo.totalObjectives) || this.chapterCtx.totalObjectives;
                this.chapterCtx.spriteFound = Boolean(progressInfo.spriteFound);
                this.updateChapterHudLive();
            },
            notifyPrompt: (promptMessage) => {
                this.showChapterPromptBanner(promptMessage);
            },
            notifySpriteFound: () => {
                if (this.chapterCtx) this.chapterCtx.spriteFound = true;
                this.updateChapterHudLive();
                this.showToast('🌟 Ember Sprite Found! (+10 Bonus Sparks)', true);
            },
            notifyComplete: (summary) => {
                void this.finishChapterStage(summary);
            }
        });

        this.scene = stage.scene;
        this.camera = stage.camera;
        this.chapterCtx = {
            sessionNumber: num,
            chapter,
            playMode: cleanMode,
            stage,
            isCoop,
            roomCode: isCoop ? coopRoom.code : null,
            finished: false,
            objectivesCompleted: 0,
            totalObjectives: (chapter.stageConfig && chapter.stageConfig.objectiveCount) || 4,
            spriteFound: false
        };

        this.audio.playFlamePulse();
        this.renderHUD();
        const introHint = isCoop
            ? `🤝 Co-Op Room ${coopRoom.code} · Stand Strong — Collect 6 Armor pieces & combine Shield Pulses!`
            : (chapter.stageConfig && chapter.stageConfig.objectiveVerb
                ? `${chapter.subtitle} — ${chapter.stageConfig.objectiveVerb}`
                : chapter.subtitle);
        this.showChapterPromptBanner(introHint);
    },

    triggerChapterAction() {
        if (this.mode !== 'chapter' || !this.chapterCtx || this.chapterCtx.finished) return;
        if (this.chapterCtx.stage && typeof this.chapterCtx.stage.triggerAction === 'function') {
            this.chapterCtx.stage.triggerAction();
            this.updateChapterHudLive();
        }
    },

    updateChapterScene(dt, t) {
        const ctx = this.chapterCtx;
        if (!ctx || !ctx.stage) return;

        let mx = Number(this.inputState.joyX) || 0;
        let mz = Number(this.inputState.joyY) || 0;
        if (this.inputState.keys.has('KeyW') || this.inputState.keys.has('ArrowUp')) mz -= 1;
        if (this.inputState.keys.has('KeyS') || this.inputState.keys.has('ArrowDown')) mz += 1;
        if (this.inputState.keys.has('KeyA') || this.inputState.keys.has('ArrowLeft')) mx -= 1;
        if (this.inputState.keys.has('KeyD') || this.inputState.keys.has('ArrowRight')) mx += 1;
        const mag = Math.hypot(mx, mz);
        if (mag > 1) {
            mx /= mag;
            mz /= mag;
        }
        if (ctx.finished) {
            mx = 0;
            mz = 0;
        }
        ctx.stage.update(dt, t, { x: mx, z: mz });
        if (ctx.isCoop && !ctx.finished && typeof ctx.stage.getPlayerPose === 'function') {
            const nowMs = performance.now();
            if (nowMs - (this.coopState.lastPoseSentAt || 0) >= COOP_POSE_SYNC_INTERVAL_MS) {
                const pose = ctx.stage.getPlayerPose();
                const moved = Math.hypot(pose.x - (this.coopState.lastSentX || 0), pose.z - (this.coopState.lastSentZ || 0)) > 0.08;
                if (moved) {
                    this.coopState.lastPoseSentAt = nowMs;
                    this.coopState.lastSentX = pose.x;
                    this.coopState.lastSentZ = pose.z;
                    void this.postCoopSync({ x: pose.x, z: pose.z, rotY: pose.rotY, pulseActive: false });
                }
            }
        }
        this.updateChapterHudLive();
    },

    showChapterPromptBanner(message) {
        if (!this.hudEl) return;
        const banner = this.hudEl.querySelector('[data-eh-chapter-prompt]');
        if (!banner) return;
        banner.textContent = String(message || '');
        banner.hidden = !message;
        if (this.promptTimer) clearTimeout(this.promptTimer);
        this.promptTimer = setTimeout(() => {
            if (banner) banner.hidden = true;
            this.promptTimer = null;
        }, 5200);
    },

    updateChapterHudLive() {
        const ctx = this.chapterCtx;
        if (!ctx || !ctx.stage || !this.hudEl) return;
        const hud = ctx.stage.getHudState();

        const objEl = this.hudEl.querySelector('[data-eh-chapter-obj]');
        if (objEl) {
            objEl.textContent = `${hud.badgeIcon || '✨'} ${hud.objectivesCompleted} / ${hud.totalObjectives}`;
        }

        const spriteEl = this.hudEl.querySelector('[data-eh-chapter-sprite]');
        if (spriteEl) {
            spriteEl.textContent = hud.spriteFound ? '🌟 Ember Sprite Found!' : '✨ Sprite Hidden';
            spriteEl.classList.toggle('eh-rescue-pill--sprite', Boolean(hud.spriteFound));
        }

        const pulseBtn = this.hudEl.querySelector('[data-eh-pulse-btn]');
        const pulseArc = this.hudEl.querySelector('[data-eh-pulse-arc]');
        const pulseLabel = this.hudEl.querySelector('[data-eh-pulse-label]');
        if (pulseBtn && pulseArc && pulseLabel) {
            const onCd = hud.actionCooldown > 0;
            pulseBtn.classList.toggle('eh-pulse-btn--cooldown', onCd);
            const frac = onCd ? (hud.actionCooldown / Math.max(0.1, hud.actionMaxCooldown || 1.6)) : 0;
            pulseArc.setAttribute('stroke-dashoffset', String(Math.round(289 * frac)));
            pulseLabel.textContent = onCd ? `${Math.ceil(hud.actionCooldown)}s` : (ctx.stage.actionLabel || 'Action');
        }
    },

    async finishChapterStage(summary) {
        const ctx = this.chapterCtx;
        if (!ctx || ctx.finished) return;
        ctx.finished = true;
        if (ctx.isCoop) {
            this.closeCoopStream();
        }
        this.inputState.keys.clear();
        this.inputState.joyPointerId = null;
        this.inputState.joyX = 0;
        this.inputState.joyY = 0;

        this.renderChapterDebriefSheet({
            loading: true,
            chapter: ctx.chapter,
            playMode: ctx.playMode,
            summary,
            result: null
        });

        const payload = {
            playMode: ctx.playMode,
            objectivesCompleted: Number(summary.objectivesCompleted) || ctx.totalObjectives,
            totalObjectives: Number(summary.totalObjectives) || ctx.totalObjectives,
            durationSec: Math.max(1, Number(summary.durationSec) || 45),
            spriteFound: Boolean(summary.spriteFound)
        };

        const isOfflineNow = !navigator.onLine || window.koinoniaAuthStatus === 'offline-readonly';
        let result = null;
        try {
            const res = await fetch(`/api/ember-haven/campaign/chapters/${ctx.sessionNumber}/complete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => null);
            if (data && (data.queuedOffline || data.offlineQueued || res.status === 202)) {
                result = {
                    queuedOffline: true,
                    waterAwarded: 20,
                    sparksAwarded: 15 + (payload.spriteFound ? 10 : 0),
                    lifePointsAwarded: 15,
                    spriteFound: payload.spriteFound,
                    statusMessage: 'Saved offline — your Relic and +15 Life Points will sync automatically when you reconnect.'
                };
            } else if (res.ok && data && data.ok) {
                result = data;
                if (this.state) {
                    if (data.profile) this.state.profile = data.profile;
                    if (data.sanctuary) this.state.sanctuary = data.sanctuary;
                    if (Array.isArray(data.unlockedRelics)) {
                        this.state.unlockedRelics = data.unlockedRelics;
                        this.campaignState.unlockedRelics = data.unlockedRelics;
                        this.campaignState.completedCount = data.unlockedRelics.length;
                    }
                }
                await this.fetchCampaignData();
                if (typeof window.V6Gamification !== 'undefined' && typeof window.V6Gamification.loadMyPoints === 'function') {
                    window.V6Gamification.loadMyPoints();
                }
            } else {
                result = {
                    waterAwarded: 0,
                    sparksAwarded: 0,
                    lifePointsAwarded: 0,
                    spriteFound: payload.spriteFound,
                    statusMessage: (data && data.error) || 'Chapter completed!'
                };
            }
        } catch (_err) {
            result = {
                queuedOffline: isOfflineNow,
                waterAwarded: isOfflineNow ? 20 : 0,
                sparksAwarded: isOfflineNow ? (15 + (payload.spriteFound ? 10 : 0)) : 0,
                lifePointsAwarded: isOfflineNow ? 15 : 0,
                spriteFound: payload.spriteFound,
                statusMessage: isOfflineNow
                    ? 'Saved offline — progress will sync automatically when online.'
                    : 'Chapter completed! Return to Sanctuary to refresh your progress.'
            };
        }

        // Optimistically show newly unlocked relic locally if offline
        if (result && result.queuedOffline && ctx.chapter) {
            const exists = this.campaignState.unlockedRelics.some((r) => r.relicKey === ctx.chapter.relicKey);
            if (!exists) {
                const entry = {
                    sessionNumber: ctx.chapter.sessionNumber,
                    relicKey: ctx.chapter.relicKey,
                    relicName: ctx.chapter.relicName,
                    spriteFound: payload.spriteFound
                };
                this.campaignState.unlockedRelics = [...this.campaignState.unlockedRelics, entry];
                if (this.state) this.state.unlockedRelics = this.campaignState.unlockedRelics;
            }
        }

        this.renderChapterDebriefSheet({
            loading: false,
            chapter: ctx.chapter,
            playMode: ctx.playMode,
            summary,
            result
        });
    },

    renderCampaignModal() {
        if (!this.sheetEl) return;
        const cs = this.campaignState;
        const settings = cs.settings || { openAll: true, unlockedUpTo: 10, seasonLabel: 'Alpha Youth Series' };
        const chapters = Array.isArray(cs.chapters) ? cs.chapters : ALPHA_YOUTH_CHAPTERS_FALLBACK;

        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;

        // Pre-Stage Companion Card View
        if (cs.selectedSession !== null) {
            const ch = chapters.find((item) => Number(item.sessionNumber) === Number(cs.selectedSession));
            if (ch) {
                const activeMode = cs.selectedPlayMode === 'after' ? 'after' : 'before';
                const activePrompt = activeMode === 'after' ? ch.afterPrompt : ch.beforePrompt;
                const prog = ch.progress || {};
                const objectiveVerb = (ch.stageConfig && ch.stageConfig.objectiveVerb) || 'Complete the 3D Journey';
                const objCount = (ch.stageConfig && ch.stageConfig.objectiveCount) || 4;

                this.sheetEl.innerHTML = `
                    <div id="ehCampaignModal" class="eh-sheet eh-sheet--wide" role="dialog" aria-label="Session ${Number(ch.sessionNumber)} Companion">
                        <div class="eh-sheet__head">
                            <div class="eh-sheet__title-wrap">
                                <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo eh-brand-logo--sm">
                                <div>
                                    <div class="eh-brand-pill__micro">FOG PORTAL · SESSION ${Number(ch.sessionNumber)} · ${escapeHtml(ch.weekLabel)}</div>
                                    <h3>${escapeHtml(ch.title)}</h3>
                                    <p>3D Stage: ${escapeHtml(ch.subtitle)} · Relic: ${escapeHtml(ch.relicName)}</p>
                                </div>
                            </div>
                            <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                        </div>
                        <div class="eh-sheet__body">
                            <button type="button" class="eh-coop-link-btn" style="align-self:flex-start;padding-left:0;" data-eh-campaign-back="1">← Back to All 10 Sessions</button>

                            <div class="eh-companion-card">
                                <span class="eh-companion-card__label">Choose When You Are Playing</span>
                                <div class="eh-mode-grid">
                                    <button type="button" class="eh-mode-btn ${activeMode === 'before' ? 'eh-mode-btn--active' : ''}" data-eh-campaign-mode="before">
                                        <strong>🌅 Before Session (Warm-Up)</strong>
                                        <span>Spoiler-free curiosity question${prog.completedBefore ? ' · ✓ Done' : ''}</span>
                                    </button>
                                    <button type="button" class="eh-mode-btn ${activeMode === 'after' ? 'eh-mode-btn--active' : ''}" data-eh-campaign-mode="after">
                                        <strong>✨ After Session (Echo &amp; Relic)</strong>
                                        <span>Reflect &amp; carry the conversation${prog.completedAfter ? ' · ✓ Done' : ''}</span>
                                    </button>
                                </div>
                            </div>

                            <div class="eh-companion-card">
                                <span class="eh-companion-card__label">${activeMode === 'after' ? 'After-Session Echo Question' : 'Before-Session Curiosity Question'}</span>
                                <p class="eh-companion-card__quote">${escapeHtml(activePrompt)}</p>
                                <p class="eh-companion-card__verse">${escapeHtml(ch.keyVerseRef)} — “${escapeHtml(ch.keyVerseText)}”</p>
                            </div>

                            <div class="eh-companion-card">
                                <span class="eh-companion-card__label">3D Stage Mission &amp; Rewards</span>
                                <div class="eh-chapter-card__sub">🎯 ${escapeHtml(objectiveVerb)} (${objCount} objectives) + Search for the Hidden Ember Sprite!</div>
                                <div class="eh-chapter-card__badges">
                                    <span class="eh-relic-chip ${prog.relicUnlocked ? 'eh-relic-chip--earned' : ''}">🏆 Relic: ${escapeHtml(ch.relicName)}</span>
                                    <span class="eh-relic-chip">💧 +20 Water · ✨ +15 Sparks · +15 LP (once)</span>
                                    ${prog.spriteFound ? '<span class="eh-relic-chip eh-relic-chip--sprite">🌟 Ember Sprite Found!</span>' : '<span class="eh-relic-chip">✨ Hidden Sprite (+10 bonus sparks)</span>'}
                                </div>
                            </div>

                            <div class="eh-blessings-note">💛 <strong>Keep In Mind:</strong> ${escapeHtml(ch.keepInMindNote)}</div>
                        </div>
                        <div class="eh-sheet__footer">
                            ${Number(ch.sessionNumber) === 8
                                ? `<div class="eh-summary-actions">
                                    <button type="button" class="eh-btn-primary" data-eh-campaign-play="8">▶ Play Solo</button>
                                    <button type="button" class="eh-btn-secondary" data-eh-coop-create-ch8="1">🤝 Play Co-Op (2–4P)</button>
                                   </div>`
                                : `<button type="button" class="eh-btn-primary eh-btn-full" data-eh-campaign-play="${Number(ch.sessionNumber)}">▶ Play 3D Chapter</button>`}
                        </div>
                    </div>
                `;
                return;
            }
        }

        // 10-Session Journey Map Overview
        const completedCount = Number(cs.completedCount) || 0;
        const spritesFoundCount = Number(cs.spritesFoundCount) || 0;
        const pct = Math.round((completedCount / 10) * 100);

        const mirrorData = this.mirrorState && this.mirrorState.data;
        const stInfo = (mirrorData && mirrorData.screenTime) || null;
        const canManageAnyLeaderControl = Boolean(
            cs.canManagePacing || (stInfo && stInfo.canManageSettings) || this.placesState.canManagePlaces
        );
        const activeLeaderTab = ['pacing', 'screentime', 'categories', 'places'].includes(this.leaderTab)
            ? this.leaderTab
            : 'pacing';

        let leaderBarHtml = '';
        if (canManageAnyLeaderControl) {
            const optionsHtml = Array.from({ length: 10 }, (_, idx) => {
                const n = idx + 1;
                const selected = Number(settings.unlockedUpTo) === n ? 'selected' : '';
                return `<option value="${n}" ${selected}>Unlock up to Session ${n}</option>`;
            }).join('');

            const stEnabled = stInfo ? Boolean(stInfo.enabled) : true;
            const stWeekday = stInfo ? Number(stInfo.weekdayLimitMin || 60) : 60;
            const stWeekend = stInfo ? Number(stInfo.weekendLimitMin || 75) : 75;
            const stBoostMin = stInfo ? Number(stInfo.specialBoostMin || 0) : 0;
            const stBoostLabel = stInfo ? String(stInfo.specialBoostLabel || '') : '';
            const stMode = stInfo ? String(stInfo.scheduleMode || 'daily') : 'daily';
            const activeCats = Array.isArray(mirrorData && mirrorData.categories) ? mirrorData.categories : [];
            const managedPlaces = Array.isArray(this.placesState.leaderPlaces) && this.placesState.leaderPlaces.length > 0
                ? this.placesState.leaderPlaces
                : this.placesState.places;

            let leaderBodyHtml = '';
            if (activeLeaderTab === 'screentime') {
                const stErr = this.mirrorState.settingsError
                    ? `<div class="eh-coop-error">${escapeHtml(this.mirrorState.settingsError)}</div>`
                    : '';
                leaderBodyHtml = `
                    ${stErr}
                    <form id="ehScreenTimeForm" class="eh-leader-form" data-eh-screentime-form="1">
                        <div class="eh-leader-form__row">
                            <label class="eh-leader-check">
                                <input type="checkbox" name="enabled" ${stEnabled ? 'checked' : ''}>
                                <span>Enable Daily Screen-Time &amp; Starry Rest Mode</span>
                            </label>
                        </div>
                        <div class="eh-leader-form__grid">
                            <label class="eh-leader-field">
                                <span>Weekday Limit (10–180 min)</span>
                                <input type="number" name="weekday_limit_min" min="10" max="180" value="${stWeekday}" required>
                            </label>
                            <label class="eh-leader-field">
                                <span>Weekend Limit (10–180 min)</span>
                                <input type="number" name="weekend_limit_min" min="10" max="180" value="${stWeekend}" required>
                            </label>
                            <label class="eh-leader-field">
                                <span>Special Occasion Boost (0–120 min)</span>
                                <input type="number" name="special_boost_min" min="0" max="120" value="${stBoostMin}">
                            </label>
                            <label class="eh-leader-field">
                                <span>Boost Duration (hours, 0 = manual)</span>
                                <input type="number" name="special_boost_hours" min="0" max="168" value="${stBoostMin > 0 ? 12 : 0}">
                            </label>
                        </div>
                        <div class="eh-leader-form__grid">
                            <label class="eh-leader-field">
                                <span>Boost Label (optional)</span>
                                <input type="text" name="special_boost_label" maxlength="80" placeholder="e.g. Alpha Youth Day Boost" value="${escapeHtml(stBoostLabel)}">
                            </label>
                            <label class="eh-leader-field">
                                <span>Schedule Mode</span>
                                <select name="schedule_mode">
                                    <option value="daily" ${stMode === 'daily' ? 'selected' : ''}>Daily (Asia/Manila Reset)</option>
                                    <option value="6h_window" ${stMode === '6h_window' ? 'selected' : ''}>6-Hour Window Mode</option>
                                </select>
                            </label>
                        </div>
                        <button type="submit" class="eh-btn-primary" ${this.mirrorState.savingSettings ? 'disabled' : ''}>
                            ${this.mirrorState.savingSettings ? 'Saving…' : '💾 Save Screen-Time Policy'}
                        </button>
                    </form>
                `;
            } else if (activeLeaderTab === 'categories') {
                const catErr = this.mirrorState.categoryError
                    ? `<div class="eh-coop-error">${escapeHtml(this.mirrorState.categoryError)}</div>`
                    : '';
                const catPillsHtml = activeCats.map((cat) => (
                    `<span class="eh-mirror-badge">${escapeHtml(cat.icon || '✨')} ${escapeHtml(cat.name)}</span>`
                )).join('');
                leaderBodyHtml = `
                    ${catErr}
                    <div class="eh-mirror-badges-wrap">${catPillsHtml || '<span class="eh-chapter-card__sub">12 default categories active</span>'}</div>
                    <form id="ehCategoryForm" class="eh-leader-form" data-eh-category-form="1">
                        <div class="eh-leader-form__grid">
                            <label class="eh-leader-field">
                                <span>New Category Name</span>
                                <input type="text" name="name" maxlength="80" placeholder="e.g. Diocesan Youth Day" required>
                            </label>
                            <label class="eh-leader-field">
                                <span>Group</span>
                                <select name="group_key">
                                    <option value="gathering">Gathering</option>
                                    <option value="formation">Formation</option>
                                    <option value="fellowship">Fellowship</option>
                                    <option value="service">Service</option>
                                    <option value="external">External</option>
                                </select>
                            </label>
                            <label class="eh-leader-field">
                                <span>Icon (Emoji)</span>
                                <input type="text" name="icon" maxlength="8" value="🌟">
                            </label>
                            <label class="eh-leader-check eh-leader-check--aligned">
                                <input type="checkbox" name="is_external">
                                <span>External Community Event</span>
                            </label>
                        </div>
                        <button type="submit" class="eh-btn-primary" ${this.mirrorState.savingCategory ? 'disabled' : ''}>
                            ${this.mirrorState.savingCategory ? 'Adding…' : '➕ Add Activity Category'}
                        </button>
                    </form>
                `;
            } else if (activeLeaderTab === 'places') {
                const placeErr = this.placesState.errorMsg
                    ? `<div class="eh-coop-error">${escapeHtml(this.placesState.errorMsg)}</div>`
                    : '';
                const placesRowsHtml = managedPlaces.map((pl) => {
                    const isAct = pl.isActive !== false && pl.is_active !== 0;
                    const busy = Number(this.placesState.togglingPlaceId) === Number(pl.id);
                    return `
                        <div class="eh-place-admin-row">
                            <div class="eh-place-admin-row__info">
                                <strong>${escapeHtml(pl.icon || '🏝️')} ${escapeHtml(pl.name)}</strong>
                                <span>${escapeHtml(pl.districtType || pl.district_type || 'custom')} · (${Number(pl.mapX ?? pl.map_x ?? 0)}, ${Number(pl.mapZ ?? pl.map_z ?? 0)}) · → ${escapeHtml(pl.portalTarget || pl.portal_target || 'events')}</span>
                            </div>
                            <button type="button" class="eh-btn-secondary eh-place-admin-toggle" data-eh-toggle-place-active="${Number(pl.id)}" data-eh-place-next-active="${isAct ? '0' : '1'}" ${busy ? 'disabled' : ''}>
                                ${isAct ? '✓ Visible' : 'Hidden'}
                            </button>
                        </div>
                    `;
                }).join('');

                leaderBodyHtml = `
                    ${placeErr}
                    <div class="eh-place-admin-list">${placesRowsHtml}</div>
                    <form id="ehPlaceCreateForm" class="eh-leader-form" data-eh-place-form="1">
                        <div class="eh-leader-form__grid">
                            <label class="eh-leader-field">
                                <span>New 3D Landmark Name</span>
                                <input type="text" name="name" maxlength="80" placeholder="e.g. Sports Fest Arena" required>
                            </label>
                            <label class="eh-leader-field">
                                <span>Icon (Emoji)</span>
                                <input type="text" name="icon" maxlength="8" value="🏅">
                            </label>
                            <label class="eh-leader-field">
                                <span>Landmark Style</span>
                                <select name="district_type">
                                    <option value="custom">Custom Pavilion</option>
                                    <option value="gig_plaza">Gathering Plaza</option>
                                    <option value="hangout_cove">Coastal Cove Pier</option>
                                    <option value="ministry_harbor">Service Harbor</option>
                                    <option value="outreach_lighthouse">Outreach Lighthouse</option>
                                    <option value="alpha_day">Amphitheater</option>
                                </select>
                            </label>
                            <label class="eh-leader-field">
                                <span>1-Tap Portal Target</span>
                                <select name="portal_target">
                                    <option value="events">Upcoming Events &amp; Pre-Register</option>
                                    <option value="groups">Groups &amp; Fire Circles</option>
                                    <option value="ministries">Ministries (Optional)</option>
                                    <option value="alpha_journey">10-Session Alpha Journey</option>
                                    <option value="alpha_day">Alpha Youth Day (Ch. 6 &amp; 7)</option>
                                    <option value="fog_equip">FOG Equip Training</option>
                                    <option value="external_log">Log External Event</option>
                                    <option value="sanctuary">My Community Journey</option>
                                </select>
                            </label>
                            <label class="eh-leader-field">
                                <span>Map Position X (-26 to 26)</span>
                                <input type="number" name="map_x" min="-26" max="26" step="0.5" placeholder="Auto">
                            </label>
                            <label class="eh-leader-field">
                                <span>Map Position Z (-26 to 26)</span>
                                <input type="number" name="map_z" min="-26" max="26" step="0.5" placeholder="Auto">
                            </label>
                        </div>
                        <div class="eh-leader-form__grid">
                            <label class="eh-leader-field">
                                <span>Unlock &amp; Grow Hint</span>
                                <input type="text" name="unlock_hint" maxlength="240" placeholder="How can youth join &amp; celebrate here?">
                            </label>
                            <label class="eh-leader-field">
                                <span>Accent Color</span>
                                <input type="color" name="accent_color" value="#EA580C">
                            </label>
                        </div>
                        <button type="submit" class="eh-btn-primary" ${this.placesState.savingPlace ? 'disabled' : ''}>
                            ${this.placesState.savingPlace ? 'Adding Landmark…' : '🗺️ Add 3D Island Landmark'}
                        </button>
                    </form>
                `;
            } else {
                leaderBodyHtml = `
                    <div class="eh-campaign-leader-bar__controls">
                        <button type="button" class="eh-campaign-toggle ${settings.openAll ? 'eh-campaign-toggle--active' : ''}" data-eh-campaign-toggle-open="1" ${cs.savingPacing ? 'disabled' : ''}>
                            ${settings.openAll ? '✓ Open All Sessions' : 'Enable Open All'}
                        </button>
                        <select id="ehCampaignUnlockSelect" class="eh-campaign-select" data-eh-campaign-unlock-select="1" aria-label="Unlock up to Session" ${cs.savingPacing ? 'disabled' : ''}>
                            ${optionsHtml}
                        </select>
                    </div>
                `;
            }

            leaderBarHtml = `
                <div class="eh-campaign-leader-bar" data-eh-leader-pacing="1">
                    <div class="eh-campaign-leader-bar__head">
                        <span>🛡️ Koinonia Leader Controls</span>
                        <span>${activeLeaderTab === 'pacing'
                            ? (settings.openAll ? 'Open All Active' : `Up to Session ${Number(settings.unlockedUpTo) || 1}`)
                            : (activeLeaderTab === 'screentime'
                                ? `${stWeekday}m / ${stWeekend}m`
                                : (activeLeaderTab === 'places' ? `${managedPlaces.length} Landmarks` : `${activeCats.length} Active`))}</span>
                    </div>
                    <div class="eh-leader-tabs" role="tablist" aria-label="Leader Controls">
                        <button type="button" class="eh-leader-tab ${activeLeaderTab === 'pacing' ? 'eh-leader-tab--active' : ''}" data-eh-leader-tab="pacing">🧭 Alpha Pacing</button>
                        <button type="button" class="eh-leader-tab ${activeLeaderTab === 'screentime' ? 'eh-leader-tab--active' : ''}" data-eh-leader-tab="screentime">⏱️ Screen-Time Policy</button>
                        <button type="button" class="eh-leader-tab ${activeLeaderTab === 'categories' ? 'eh-leader-tab--active' : ''}" data-eh-leader-tab="categories">🏷️ Activity Categories</button>
                        <button type="button" class="eh-leader-tab ${activeLeaderTab === 'places' ? 'eh-leader-tab--active' : ''}" data-eh-leader-tab="places">🗺️ Island Places</button>
                    </div>
                    ${leaderBodyHtml}
                </div>
            `;
        }

        const errorHtml = cs.errorMsg
            ? `<div class="eh-coop-error">${escapeHtml(cs.errorMsg)}</div>`
            : '';

        const cardsHtml = chapters.map((ch) => {
            const prog = ch.progress || {};
            const isWaveB = !ch.playable;
            const isLocked = Boolean(ch.lockedByLeader);
            const isDone = Boolean(prog.relicUnlocked);
            const disabled = isWaveB || isLocked;

            let pillClass = 'eh-chapter-pill--play';
            let pillText = '▶ Playable';
            if (isWaveB) {
                pillClass = 'eh-chapter-pill--locked';
                pillText = 'Coming in Wave B';
            } else if (isLocked) {
                pillClass = 'eh-chapter-pill--locked';
                pillText = '🔒 Locked by Leader';
            } else if (isDone) {
                pillClass = 'eh-chapter-pill--done';
                pillText = '✓ Relic Unlocked';
            }

            const spriteBadge = prog.spriteFound
                ? `<span class="eh-relic-chip eh-relic-chip--sprite">🌟 Ember Sprite Found</span>`
                : '';

            return `
                <button type="button" class="eh-chapter-card ${isDone ? 'eh-chapter-card--done' : ''}" data-eh-campaign-select="${Number(ch.sessionNumber)}" ${disabled ? 'disabled' : ''}>
                    <div class="eh-chapter-card__top">
                        <span class="eh-chapter-card__week">Session ${Number(ch.sessionNumber)} · ${escapeHtml(ch.weekLabel)}</span>
                        <span class="eh-chapter-pill ${pillClass}">${pillText}</span>
                    </div>
                    <div class="eh-chapter-card__title">${escapeHtml(ch.title)}</div>
                    <div class="eh-chapter-card__sub">3D Stage: ${escapeHtml(ch.subtitle)}</div>
                    <div class="eh-chapter-card__badges">
                        <span class="eh-relic-chip ${isDone ? 'eh-relic-chip--earned' : ''}">${isDone ? '✨' : '🏛️'} ${escapeHtml(ch.relicName)}</span>
                        ${spriteBadge}
                    </div>
                </button>
            `;
        }).join('');

        const allTenCompleteBanner = completedCount >= 10
            ? (() => {
                this.campaignState.lastCelebrationText = [
                    '🎉 Alpha Youth 10/10 Companion Complete — Ember Haven 3D',
                    `🏆 Sanctuary Relics Unlocked: ${completedCount} / 10`,
                    `🌟 Hidden Ember Sprites Found: ${spritesFoundCount} / 10`,
                    'Reflection: Looking back across all 10 sessions, I am grateful for the conversations, honest questions, and friends along the way. Church is people—not a building!'
                ].join('\n');
                return `
                    <div class="eh-celebration-banner" data-eh-celebration-banner="1">
                        <div class="eh-celebration-banner__title">🎉 Alpha Youth 10/10 Companion Complete!</div>
                        <p class="eh-celebration-banner__desc">All 10 Sanctuary Relics now illuminate your Living Vine Island with a golden celebration crown!</p>
                        <button type="button" class="eh-btn-primary" data-eh-campaign-copy-celebration="1">📋 Copy Celebration Reflection</button>
                    </div>
                `;
            })()
            : '';

        this.sheetEl.innerHTML = `
            <div id="ehCampaignModal" class="eh-sheet eh-sheet--wide" role="dialog" aria-label="10-Session Journey">
                <div class="eh-sheet__head">
                    <div class="eh-sheet__title-wrap">
                        <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo">
                        <div>
                            <div class="eh-brand-pill__micro">FOG PORTAL · ${escapeHtml(settings.seasonLabel || 'Alpha Youth Series')}</div>
                            <h3>🧭 10-Session Journey</h3>
                            <p>All 10 playable 3D worlds, 10 Sanctuary Relics &amp; pressure-free prompts</p>
                        </div>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body">
                    ${allTenCompleteBanner}
                    <div class="eh-campaign-progress">
                        <div class="eh-campaign-progress__meta">
                            <span>🏆 ${completedCount} / 10 Relics Unlocked</span>
                            <span>🌟 ${spritesFoundCount} / 10 Sprites Found</span>
                        </div>
                        <div class="eh-progress-track">
                            <div class="eh-progress-fill" style="width:${Math.max(4, pct)}%"></div>
                        </div>
                    </div>
                    ${leaderBarHtml}
                    ${errorHtml}
                    <div class="eh-campaign-list">
                        ${cardsHtml}
                    </div>
                </div>
            </div>
        `;
    },

    renderChapterDebriefSheet({ loading, chapter, playMode, summary, result }) {
        if (!this.sheetEl || !chapter) return;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;

        if (loading) {
            this.sheetEl.innerHTML = `
                <div id="ehCampaignDebriefModal" class="eh-sheet eh-sheet--wide" role="dialog" aria-label="Chapter Complete">
                    <div class="eh-sheet__head">
                        <div class="eh-sheet__title-wrap">
                            <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo eh-brand-logo--sm">
                            <div>
                                <div class="eh-brand-pill__micro">FOG PORTAL · SESSION ${Number(chapter.sessionNumber)}</div>
                                <h3>✨ ${escapeHtml(chapter.subtitle)} Complete!</h3>
                                <p>Unlocking your ${escapeHtml(chapter.relicName)} relic…</p>
                            </div>
                        </div>
                    </div>
                    <div class="eh-sheet__body">
                        <div class="eh-summary-grid">
                            <div class="eh-summary-stat"><span>Objectives</span><strong>${Number(summary.objectivesCompleted) || 0} / ${Number(summary.totalObjectives) || 0}</strong></div>
                            <div class="eh-summary-stat"><span>Ember Sprite</span><strong>${summary.spriteFound ? '🌟 Found!' : 'Hidden'}</strong></div>
                        </div>
                    </div>
                </div>
            `;
            return;
        }

        const r = result || {};
        const isAfter = playMode === 'after';
        const questionHeading = isAfter ? 'After-Session Group Question' : 'Before-Session Warm-Up Question';
        const mainQuestion = isAfter ? chapter.afterPrompt : chapter.beforePrompt;
        const sparksList = Array.isArray(chapter.discussionSparks) ? chapter.discussionSparks : [];
        const pickedFruit = Number(chapter.sessionNumber) === 6 ? (this.campaignState.selectedFruitChoice || '') : '';
        const fruitSuffix = pickedFruit ? `\nFruit the world needs most right now: ${pickedFruit}` : '';
        this.campaignState.lastDebriefPromptText = `Session ${chapter.sessionNumber} — ${chapter.title}\nQuestion: ${mainQuestion}${fruitSuffix}\nKey Verse (${chapter.keyVerseRef}): "${chapter.keyVerseText}"`;

        const unlockedCount = Math.max(
            Number(this.campaignState.completedCount) || 0,
            Array.isArray(r.unlockedRelics) ? r.unlockedRelics.length : 0
        );
        const spritesCount = Number(this.campaignState.spritesFoundCount) || 0;
        const showFinaleCelebration = Number(chapter.sessionNumber) === 10 || unlockedCount >= 10;
        if (showFinaleCelebration) {
            this.campaignState.lastCelebrationText = [
                '🎉 Alpha Youth 10/10 Companion Complete — Ember Haven 3D',
                `🏆 Sanctuary Relics Unlocked: ${Math.min(10, Math.max(1, unlockedCount))} / 10`,
                `🌟 Hidden Ember Sprites Found: ${Math.min(10, spritesCount)} / 10`,
                'Key Verse (Ephesians 2:19 · 1 Corinthians 12:27): "You are fellow citizens with God’s people and members of his household."',
                'My Celebration Reflection: Church is people—not a building! Grateful for the friendships, honest questions, and light we carry forward.'
            ].join('\n');
        }

        const fruitPickerHtml = Number(chapter.sessionNumber) === 6
            ? (() => {
                const fruits = (chapter.stageConfig && Array.isArray(chapter.stageConfig.objectiveLabels) && chapter.stageConfig.objectiveLabels.length)
                    ? chapter.stageConfig.objectiveLabels
                    : ['Love', 'Joy', 'Peace', 'Patience', 'Kindness', 'Goodness', 'Faithfulness', 'Gentleness', 'Self-Control'];
                return `
                    <div class="eh-companion-card" data-eh-fruit-picker="1">
                        <span class="eh-companion-card__label">🌬️ Tap Which Fruit the World Needs Most Right Now</span>
                        <div class="eh-fruit-grid">
                            ${fruits.map((fruit) => `
                                <button type="button" class="eh-fruit-pill ${pickedFruit === fruit ? 'eh-fruit-pill--active' : ''}" data-eh-fruit-pick="${escapeHtml(fruit)}">
                                    ${escapeHtml(fruit)}
                                </button>
                            `).join('')}
                        </div>
                        ${pickedFruit ? `<p class="eh-chapter-card__sub">✨ Selected: <strong>${escapeHtml(pickedFruit)}</strong> — included automatically when you copy your group question!</p>` : ''}
                    </div>
                `;
            })()
            : '';

        const finaleBannerHtml = showFinaleCelebration
            ? `
                <div class="eh-celebration-banner" data-eh-celebration-banner="1">
                    <div class="eh-celebration-banner__title">🎉 Alpha Youth 10/10 Companion Complete</div>
                    <p class="eh-celebration-banner__desc">${unlockedCount >= 10 ? 'All 10 glowing Sanctuary Relics now form a radiant celebration ring on your Living Vine Island!' : 'You completed the Finale stage! Unlock any remaining relics anytime to light up all 10 Sanctuary Relics.'}</p>
                    <button type="button" class="eh-btn-primary" data-eh-campaign-copy-celebration="1">📋 Copy Celebration Reflection</button>
                </div>
            `
            : '';

        const lpDisplay = r.queuedOffline
            ? 'Queued (+15)'
            : (Number(r.lifePointsAwarded) > 0 ? `+${Number(r.lifePointsAwarded)} LP` : 'Claimed ✓');

        const nextSessionNum = Number(chapter.sessionNumber) + 1;
        const nextChapter = this.campaignState.chapters.find((c) => Number(c.sessionNumber) === nextSessionNum);
        const canPlayNext = Boolean(nextChapter && nextChapter.playable && !nextChapter.lockedByLeader);

        const sparksHtml = sparksList.length > 0
            ? `<ul class="eh-sparks-list">${sparksList.map((q) => `<li>${escapeHtml(q)}</li>`).join('')}</ul>`
            : '';

        const spriteBanner = (r.spriteFound || summary.spriteFound)
            ? `<div class="eh-blessings-note">🌟 <strong>Ember Sprite Found!</strong> ${Number(r.spriteBonusSparks) > 0 ? `+${Number(r.spriteBonusSparks)} bonus Ember Sparks added!` : 'Badge recorded in your 10-Session Journey.'}</div>`
            : '';

        this.sheetEl.innerHTML = `
            <div id="ehCampaignDebriefModal" class="eh-sheet eh-sheet--wide" role="dialog" aria-label="Chapter Companion Debrief">
                <div class="eh-sheet__head">
                    <div class="eh-sheet__title-wrap">
                        <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo">
                        <div>
                            <div class="eh-brand-pill__micro">FOG PORTAL · RELIC UNLOCKED</div>
                            <h3>🏆 ${escapeHtml(chapter.relicName)}</h3>
                            <p>Session ${Number(chapter.sessionNumber)} · ${escapeHtml(chapter.title)}</p>
                        </div>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="return-sanctuary" aria-label="Return to Sanctuary">✕</button>
                </div>
                <div class="eh-sheet__body">
                    ${finaleBannerHtml}
                    <div class="eh-summary-grid">
                        <div class="eh-summary-stat eh-summary-stat--accent"><span>Sanctuary Relic</span><strong>✨ Unlocked</strong></div>
                        <div class="eh-summary-stat eh-summary-stat--accent"><span>Life Points</span><strong>${lpDisplay}</strong></div>
                        <div class="eh-summary-stat"><span>Living Water</span><strong>💧 +${Number(r.waterAwarded) || 0}</strong></div>
                        <div class="eh-summary-stat"><span>Ember Sparks</span><strong>✨ +${Number(r.sparksAwarded) || 0}</strong></div>
                    </div>

                    ${spriteBanner}
                    ${fruitPickerHtml}

                    <div class="eh-companion-card">
                        <span class="eh-companion-card__label">📖 ${escapeHtml(chapter.keyVerseRef)}</span>
                        <p class="eh-companion-card__verse">“${escapeHtml(chapter.keyVerseText)}”</p>
                    </div>

                    <div class="eh-companion-card">
                        <span class="eh-companion-card__label">💬 ${escapeHtml(questionHeading)}</span>
                        <p class="eh-companion-card__quote">${escapeHtml(mainQuestion)}</p>
                        ${sparksHtml}
                        <button type="button" class="eh-btn-secondary" style="margin-top:6px;" data-eh-campaign-copy-prompt="1">📋 Copy Question for Group</button>
                    </div>

                    <div class="eh-blessings-note">💛 <strong>Keep In Mind:</strong> ${escapeHtml(chapter.keepInMindNote)}</div>
                    ${r.statusMessage ? `<div class="eh-chapter-card__sub" style="text-align:center;">${escapeHtml(r.statusMessage)}</div>` : ''}
                </div>
                <div class="eh-sheet__footer">
                    <div class="eh-summary-actions">
                        <button type="button" class="eh-btn-secondary" data-ember-haven-action="return-sanctuary">🏝 Return to Sanctuary</button>
                        ${canPlayNext
                            ? `<button type="button" class="eh-btn-primary" data-eh-campaign-next="${nextSessionNum}">Next Chapter →</button>`
                            : `<button type="button" class="eh-btn-primary" data-ember-haven-action="open-campaign">🧭 10-Session Map</button>`}
                    </div>
                </div>
            </div>
        `;
        this.campaignState.lastDebriefRenderArgs = { loading: false, chapter, playMode, summary, result };
    },

    copyCampaignPromptToClipboard() {
        const text = this.campaignState.lastDebriefPromptText || '';
        if (!text) return;
        const done = () => this.showToast('📋 Question copied for your small group!');
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(text).then(done).catch(() => {
                this.fallbackCopyText(text);
                done();
            });
            return;
        }
        this.fallbackCopyText(text);
        done();
    },

    copyCelebrationReflectionToClipboard() {
        const text = this.campaignState.lastCelebrationText || '';
        if (!text) return;
        const done = () => this.showToast('🎉 Celebration Reflection copied! Share it with your circle.');
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(text).then(done).catch(() => {
                this.fallbackCopyText(text);
                done();
            });
            return;
        }
        this.fallbackCopyText(text);
        done();
    },

    fallbackCopyText(text) {
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', 'true');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
        } catch (_err) {}
    },

    // ========================================================================
    // HUD & Warm Minimalist Sheets Rendering (100% escapeHtml, ZERO inline handlers)
    // ========================================================================
    renderHUD() {
        if (!this.hudEl || !this.state) return;
        const muteIcon = this.audio.muted ? '🔇' : '🔊';

        if (this.mode === 'chapter' && this.chapterCtx) {
            this.hudEl.classList.remove('eh-hud--sanctuary');
            const ch = this.chapterCtx.chapter;
            const actionLabel = (this.chapterCtx.stage && this.chapterCtx.stage.actionLabel) || 'Pulse';
            const modeBadge = this.chapterCtx.isCoop
                ? `Co-Op · ${this.chapterCtx.roomCode || ''}`
                : (this.chapterCtx.playMode === 'after' ? 'After Session' : 'Before Session');
            const coopPill = this.chapterCtx.isCoop
                ? `<span class="eh-rescue-pill eh-rescue-pill--team" data-eh-chapter-coop="1">🤝 Co-Op Armor · ${escapeHtml(this.chapterCtx.roomCode || '')}</span>`
                : '';
            this.hudEl.innerHTML = `
                <div class="eh-rescue-topbar">
                    <div class="eh-rescue-left">
                        <div class="eh-brand-pill eh-brand-pill--compact">
                            <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo eh-brand-logo--sm">
                            <div class="eh-brand-pill__text">
                                <span class="eh-brand-pill__micro">SESSION ${Number(ch.sessionNumber)} · ${escapeHtml(modeBadge)}</span>
                                <span class="eh-brand-pill__title">${escapeHtml(ch.subtitle)}</span>
                            </div>
                        </div>
                        <div class="eh-rescue-stats">
                            <span class="eh-rescue-pill" data-eh-chapter-obj="1">✨ 0 / ${Number(this.chapterCtx.totalObjectives) || 4}</span>
                            ${coopPill}
                            <span class="eh-rescue-pill" data-eh-chapter-sprite="1">✨ Sprite Hidden</span>
                        </div>
                    </div>
                    <div class="eh-topbar__actions">
                        <button type="button" class="eh-icon-btn" data-ember-haven-action="open-campaign" aria-label="10-Session Journey Map">🧭 Map</button>
                        <button type="button" class="eh-icon-btn" data-ember-haven-action="toggle-mute" aria-label="Toggle sound">${muteIcon}</button>
                        <button type="button" class="eh-icon-btn" data-ember-haven-action="return-sanctuary" aria-label="Return to Sanctuary">← Island</button>
                    </div>
                </div>
                <div class="eh-toast-region" data-eh-toast-region="1" aria-live="polite"></div>
                <div class="eh-chapter-prompt-banner" data-eh-chapter-prompt="1" aria-live="polite" hidden></div>
                <div class="eh-rescue-controls">
                    <div class="eh-joystick-zone" data-eh-joystick="1" aria-label="Movement joystick">
                        <div class="eh-joystick-knob" data-eh-joystick-knob="1"></div>
                        <span class="eh-joystick-label">Move (or WASD)</span>
                    </div>
                    <div class="eh-pulse-wrap">
                        <button type="button" class="eh-pulse-btn" data-ember-haven-action="chapter-action" data-eh-pulse-btn="1" aria-label="Trigger chapter action">
                            <svg class="eh-pulse-ring" viewBox="0 0 100 100" aria-hidden="true">
                                <circle class="eh-pulse-ring__bg" cx="50" cy="50" r="46"></circle>
                                <circle class="eh-pulse-ring__fg" data-eh-pulse-arc="1" cx="50" cy="50" r="46" stroke-dasharray="289" stroke-dashoffset="0"></circle>
                            </svg>
                            <span class="eh-pulse-btn__icon" aria-hidden="true">✨</span>
                            <span class="eh-pulse-btn__text" data-eh-pulse-label="1">${escapeHtml(actionLabel)}</span>
                        </button>
                    </div>
                </div>
            `;
            this.updateChapterHudLive();
            return;
        }

        if (this.mode === 'rescue' && this.rescueCtx) {
            this.hudEl.classList.remove('eh-hud--sanctuary');
            const isCoop = Boolean(this.rescueCtx.isCoop);
            const teamCount = isCoop && this.coopState.room
                ? Math.max(1, Number(this.coopState.room.playerCount) || 1)
                : 1;
            const teamPillHtml = isCoop
                ? `<span class="eh-rescue-pill eh-rescue-pill--team" data-eh-team="1">🤝 Team: ${teamCount} · ${escapeHtml(this.rescueCtx.roomCode || '')}</span>`
                : '';

            this.hudEl.innerHTML = `
                <div class="eh-rescue-topbar">
                    <div class="eh-rescue-left">
                        <div class="eh-brand-pill eh-brand-pill--compact">
                            <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo eh-brand-logo--sm">
                            <div class="eh-brand-pill__text">
                                <span class="eh-brand-pill__micro">FOG PORTAL</span>
                                <span class="eh-brand-pill__title">Koinonia</span>
                            </div>
                        </div>
                        <div class="eh-rescue-stats">
                            <span class="eh-rescue-pill" data-eh-timer="1">⏱ 1:30</span>
                            <span class="eh-rescue-pill" data-eh-rescued="1">🐑 0 / ${TOTAL_TRAVELERS}</span>
                            <span class="eh-rescue-pill" data-eh-beacons="1">🔥 0 / ${TOTAL_BEACONS}</span>
                            ${teamPillHtml}
                            <span class="eh-rescue-pill eh-rescue-pill--carrying" data-eh-following="1" hidden>✨ 0 following</span>
                        </div>
                    </div>
                    <div class="eh-topbar__actions">
                        <button type="button" class="eh-icon-btn" data-ember-haven-action="open-briefing" aria-label="How to Play Guide">❓ Guide</button>
                        <button type="button" class="eh-icon-btn" data-ember-haven-action="toggle-mute" aria-label="Toggle sound">${muteIcon}</button>
                        <button type="button" class="eh-icon-btn" data-ember-haven-action="return-sanctuary" aria-label="Return to Sanctuary">← Island</button>
                    </div>
                </div>
                <div class="eh-toast-region" data-eh-toast-region="1" aria-live="polite"></div>
                <div class="eh-rescue-controls">
                    <div class="eh-joystick-zone" data-eh-joystick="1" aria-label="Movement joystick">
                        <div class="eh-joystick-knob" data-eh-joystick-knob="1"></div>
                        <span class="eh-joystick-label">Move (or WASD)</span>
                    </div>
                    <div class="eh-pulse-wrap">
                        <span class="eh-compass-pill" data-eh-compass="1" hidden>🏡 Campfire ↑</span>
                        <button type="button" class="eh-pulse-btn" data-ember-haven-action="flame-pulse" data-eh-pulse-btn="1" aria-label="Trigger Flame Pulse">
                            <svg class="eh-pulse-ring" viewBox="0 0 100 100" aria-hidden="true">
                                <circle class="eh-pulse-ring__bg" cx="50" cy="50" r="46"></circle>
                                <circle class="eh-pulse-ring__fg" data-eh-pulse-arc="1" cx="50" cy="50" r="46" stroke-dasharray="289" stroke-dashoffset="0"></circle>
                            </svg>
                            <span class="eh-pulse-btn__icon" aria-hidden="true">✨</span>
                            <span class="eh-pulse-btn__text" data-eh-pulse-label="1">Pulse</span>
                        </button>
                    </div>
                </div>
            `;
            this.updateRescueHudLive();
            return;
        }

        // Sanctuary Mode HUD (v169 — Compact Minimalist Collapsible Top/Bottom HUD)
        this.hudEl.classList.add('eh-hud--sanctuary');
        const profile = this.state.profile || {};
        const sanctuary = this.state.sanctuary || {};
        const blessings = this.state.blessings || { remainingToday: 3, receivedToday: [] };
        const stageNum = Math.max(1, Math.min(7, Number(sanctuary.tree_stage) || 1));
        const stageName = escapeHtml(TREE_STAGE_NAMES[stageNum - 1] || 'Burning Bush');
        const cw = Number(sanctuary.community_water_total) || 0;
        const nextW = sanctuary.next_stage_water;
        const pct = Number(sanctuary.stage_progress_pct) || 0;
        const waterGoalText = nextW ? `${cw} / ${nextW} Water` : `${cw} Water · Max Stage!`;
        const streak = Number(profile.streak_days) || 0;
        const sparks = Number(profile.ember_sparks) || 0;
        const lanternLvl = Number(profile.lantern_level) || 1;
        const wateredToday = Boolean(this.state.wateredToday);
        const remainingBlessings = Number(blessings.remainingToday ?? 3);
        const onlineCount = Math.max(1, Number(this.presenceOnlineCount) || 1);
        const isIncognito = Number(this.preferencesState && this.preferencesState.incognito_mode) === 1;
        const cheersRemaining = Number(this.fellowshipState && this.fellowshipState.remainingToday != null
            ? this.fellowshipState.remainingToday
            : 10);
        const unlockedRelicsCount = Array.isArray(this.state.unlockedRelics)
            ? this.state.unlockedRelics.length
            : (Number(this.campaignState.completedCount) || 0);
        const mirrorData = this.mirrorState && this.mirrorState.data;
        const st = mirrorData && mirrorData.screenTime;
        const isRestMode = Boolean(st && st.enabled && st.isRestMode);
        const phaseLabel = mirrorData && mirrorData.growthJourney
            ? `Phase ${Number(mirrorData.growthJourney.phaseNumber) || 1} · ${mirrorData.growthJourney.phaseName || 'Encounter'}`
            : 'Real-Life Mirror';

        const isFullView = this.hudState.mode === 'full';
        const statusOpen = Boolean(this.hudState.statusPopoverOpen);
        const dockExpanded = Boolean(this.hudState.dockExpanded);
        const mapStripVisible = Boolean(this.hudState.mapStripOpen || dockExpanded || isFullView);
        const actionsOpen = Boolean(!dockExpanded && this.hudState.actionsPopoverOpen);
        const showHint = !this.hudState.hintDismissed;

        let screenTimeChipHtml = '';
        let screenTimePopoverChipHtml = '';
        if (st && st.enabled) {
            if (st.isRestMode) {
                screenTimeChipHtml = '<span class="eh-stat-chip eh-stat-chip--rest" data-eh-screentime-pill="1">🌙 Rest Mode</span>';
                screenTimePopoverChipHtml = '<span class="eh-status-popover__chip" data-eh-screentime-pill="1">🌙 Starry Rest Mode</span>';
            } else {
                const minsLeft = Math.max(1, Math.ceil((Number(st.remainingSeconds) || 0) / 60));
                const warnClass = (Number(st.remainingSeconds) || 0) < 15 * 60 ? 'eh-stat-chip--warn' : 'eh-stat-chip--time';
                screenTimeChipHtml = `<span class="eh-stat-chip ${warnClass}" data-eh-screentime-pill="1">⏱️ ${minsLeft}m left</span>`;
                screenTimePopoverChipHtml = `<span class="eh-status-popover__chip" data-eh-screentime-pill="1">⏱️ ${minsLeft}m left today</span>`;
            }
        }
        const restBannerHtml = isRestMode
            ? `<div class="eh-rest-banner" data-eh-rest-banner="1" role="status" aria-live="polite">
                    <span>🌙 <strong>Starry Rest Mode</strong> — You’ve reached today’s play time limit. Your island, Upcoming Events &amp; Check-In QR stay open — see you in person!</span>
               </div>`
            : '';

        const activePlaces = Array.isArray(this.placesState.places) && this.placesState.places.length > 0
            ? this.placesState.places.filter((p) => p && p.isActive !== false && p.is_active !== 0)
            : DEFAULT_ARCHIPELAGO_PLACES;
        const activeSlug = this.placesState.activePlaceSlug;
        const districtChipsHtml = [
            `<button type="button" class="eh-district-chip ${!activeSlug ? 'eh-district-chip--active' : ''}" data-eh-district-overview="1">🗺️ Overview</button>`,
            ...activePlaces.map((pl) => {
                const isAct = activeSlug === pl.slug;
                const dotClass = pl.status === 'thriving'
                    ? 'eh-district-chip__dot--thriving'
                    : (pl.status === 'active' ? 'eh-district-chip__dot--active' : '');
                return `<button type="button" class="eh-district-chip ${isAct ? 'eh-district-chip--active' : ''}" data-eh-district-chip="${escapeHtml(pl.slug)}" title="${escapeHtml(pl.name)}"><span>${escapeHtml(pl.icon || '🏝️')}</span><span>${escapeHtml(getDistrictChipLabel(pl))}</span>${dotClass ? `<span class="eh-district-chip__dot ${dotClass}" aria-hidden="true"></span>` : ''}</button>`;
            })
        ].join('');

        const onlineText = isIncognito
            ? '🔒 Incognito · Hidden'
            : `🟢 ${onlineCount} online around Bush`;

        const statusPopoverHtml = `
            <div id="ehStatusPopover" class="eh-status-popover" role="region" aria-label="Koinonia Status" ${statusOpen ? '' : 'hidden'}>
                <div class="eh-status-popover__head">
                    <span class="eh-brand-pill__micro">BURNING BUSH SANCTUARY</span>
                    <span class="eh-status-popover__sub">${escapeHtml(formatAvatarFirstName(profile.first_name || profile.display_name || 'Friend'))}</span>
                </div>
                <div class="eh-progress-card">
                    <div class="eh-progress-card__row">
                        <span class="eh-progress-card__stage">Stage ${stageNum} · ${stageName}</span>
                        <span>${escapeHtml(waterGoalText)}</span>
                    </div>
                    <div class="eh-progress-track">
                        <div class="eh-progress-fill" style="width:${Math.max(4, Math.min(100, pct))}%"></div>
                    </div>
                </div>
                <div class="eh-status-popover__stats">
                    <span class="eh-status-popover__chip">🔥 ${streak}d Streak</span>
                    <span class="eh-status-popover__chip">✨ ${sparks} Sparks</span>
                    <span class="eh-status-popover__chip">🏮 Lantern Lv.${lanternLvl}</span>
                    <span class="eh-status-popover__chip ${isIncognito ? 'eh-status-popover__chip--incognito' : 'eh-status-popover__chip--online'}" data-eh-online-pill="1">${escapeHtml(onlineText)}</span>
                    ${screenTimePopoverChipHtml}
                </div>
                <div class="eh-status-popover__footer">
                    <span class="eh-status-popover__sub">${escapeHtml(phaseLabel)}</span>
                    <button type="button" class="eh-guardians-btn" data-ember-haven-action="open-leaderboard" aria-label="Sanctuary Guardians Leaderboard">🏆 Guardians</button>
                </div>
            </div>
        `;

        const fullInfoBarHtml = isFullView
            ? `<div class="eh-full-info-bar" data-eh-full-info-bar="1">
                    <div class="eh-stage-mini-pill">
                        <span class="eh-stage-mini-pill__stage">🔥 Stage ${stageNum} · ${stageName}</span>
                        <span class="eh-stage-mini-pill__bar"><span class="eh-progress-fill" style="display:block;width:${Math.max(4, Math.min(100, pct))}%"></span></span>
                        <span class="eh-stage-mini-pill__meta">${escapeHtml(waterGoalText)}</span>
                    </div>
                    <span class="eh-stat-chip">🔥 ${streak}d</span>
                    <span class="eh-stat-chip">✨ ${sparks}</span>
                    <span class="eh-stat-chip">🏮 Lv.${lanternLvl}</span>
                    <span class="eh-stat-chip ${isIncognito ? 'eh-stat-chip--incognito' : 'eh-stat-chip--online'}" data-eh-online-pill="1">${escapeHtml(onlineText)}</span>
                    ${screenTimeChipHtml}
                    <button type="button" class="eh-guardians-btn" data-ember-haven-action="open-leaderboard" aria-label="Sanctuary Guardians Leaderboard">🏆 Guardians</button>
               </div>`
            : '';

        const actionsPopoverHtml = actionsOpen
            ? `<div id="ehActionsPopover" class="eh-actions-popover" role="menu" aria-label="Quick Actions">
                    <button type="button" class="eh-dock-btn ${wateredToday ? 'eh-dock-btn--done' : ''}" data-ember-haven-action="water">
                        <span class="eh-dock-btn__icon" aria-hidden="true">${wateredToday ? '✅' : '💧'}</span>
                        <span class="eh-actions-popover__copy">
                            <span class="eh-dock-btn__label">${wateredToday ? 'Tended Today' : 'Tend & Water'}</span>
                            <span class="eh-dock-btn__sub">${wateredToday ? '+Streak active' : '+25 Water · +15 LP'}</span>
                        </span>
                    </button>
                    <button type="button" class="eh-dock-btn eh-dock-btn--primary ${isRestMode ? 'eh-dock-btn--resting' : ''}" data-ember-haven-action="enter-rescue">
                        <span class="eh-dock-btn__icon" aria-hidden="true">${isRestMode ? '🌙' : '🔥'}</span>
                        <span class="eh-actions-popover__copy">
                            <span class="eh-dock-btn__label">Daily Rescue</span>
                            <span class="eh-dock-btn__sub">${isRestMode ? 'Resting' : '90s Solo Run'}</span>
                        </span>
                    </button>
                    <button type="button" class="eh-dock-btn eh-dock-btn--coop ${isRestMode ? 'eh-dock-btn--resting' : ''}" data-ember-haven-action="open-coop">
                        <span class="eh-dock-btn__icon" aria-hidden="true">${isRestMode ? '🌙' : '🤝'}</span>
                        <span class="eh-actions-popover__copy">
                            <span class="eh-dock-btn__label">Co-Op 2–4P</span>
                            <span class="eh-dock-btn__sub">${isRestMode ? 'Resting' : '+20% Team Bonus'}</span>
                        </span>
                    </button>
                    <button type="button" class="eh-dock-btn" data-ember-haven-action="open-fellowship">
                        <span class="eh-dock-btn__icon" aria-hidden="true">✨</span>
                        <span class="eh-actions-popover__copy">
                            <span class="eh-dock-btn__label">Encourage</span>
                            <span class="eh-dock-btn__sub">${cheersRemaining} cheers · ${remainingBlessings} sparks</span>
                        </span>
                    </button>
               </div>`
            : '';

        const dockBodyHtml = dockExpanded
            ? `<div class="eh-dock-grid eh-dock-grid--six" data-eh-dock-expanded="1">
                    <button type="button" class="eh-dock-btn eh-dock-btn--mirror" data-ember-haven-action="open-mirror">
                        <span class="eh-dock-btn__icon" aria-hidden="true">🌿</span>
                        <span class="eh-dock-btn__label">My Journey</span>
                        <span class="eh-dock-btn__sub">${escapeHtml(phaseLabel)}</span>
                    </button>
                    <button type="button" class="eh-dock-btn eh-dock-btn--journey" data-ember-haven-action="open-campaign">
                        <span class="eh-dock-btn__icon" aria-hidden="true">🧭</span>
                        <span class="eh-dock-btn__label">10-Session Journey</span>
                        <span class="eh-dock-btn__sub">${unlockedRelicsCount} / 10 Relics</span>
                    </button>
                    <button type="button" class="eh-dock-btn ${wateredToday ? 'eh-dock-btn--done' : ''}" data-ember-haven-action="water">
                        <span class="eh-dock-btn__icon" aria-hidden="true">${wateredToday ? '✅' : '💧'}</span>
                        <span class="eh-dock-btn__label">${wateredToday ? 'Tended Today' : 'Tend & Water'}</span>
                        <span class="eh-dock-btn__sub">${wateredToday ? '+Streak active' : '+25 Water · +15 LP'}</span>
                    </button>
                    <button type="button" class="eh-dock-btn eh-dock-btn--primary ${isRestMode ? 'eh-dock-btn--resting' : ''}" data-ember-haven-action="enter-rescue">
                        <span class="eh-dock-btn__icon" aria-hidden="true">${isRestMode ? '🌙' : '🔥'}</span>
                        <span class="eh-dock-btn__label">Daily Rescue</span>
                        <span class="eh-dock-btn__sub">${isRestMode ? 'Resting until tomorrow' : '90s Solo 3D Run'}</span>
                    </button>
                    <button type="button" class="eh-dock-btn eh-dock-btn--coop ${isRestMode ? 'eh-dock-btn--resting' : ''}" data-ember-haven-action="open-coop">
                        <span class="eh-dock-btn__icon" aria-hidden="true">${isRestMode ? '🌙' : '🤝'}</span>
                        <span class="eh-dock-btn__label">Co-Op (2–4P)</span>
                        <span class="eh-dock-btn__sub">${isRestMode ? 'Resting until tomorrow' : '+20% Team Bonus'}</span>
                    </button>
                    <button type="button" class="eh-dock-btn" data-ember-haven-action="open-fellowship">
                        <span class="eh-dock-btn__icon" aria-hidden="true">✨</span>
                        <span class="eh-dock-btn__label">Encourage</span>
                        <span class="eh-dock-btn__sub">${cheersRemaining} cheers · ${remainingBlessings} sparks</span>
                    </button>
               </div>`
            : `<div class="eh-dock-slim" data-eh-dock-slim="1" role="toolbar" aria-label="Koinonia Quick Controls">
                    <button type="button" class="eh-dock-slim-btn" data-ember-haven-action="open-mirror" title="My Journey">
                        <span aria-hidden="true">🌿</span><span>Journey</span>
                    </button>
                    <button type="button" class="eh-dock-slim-btn" data-ember-haven-action="open-campaign" title="Alpha Youth 10-Session Journey">
                        <span aria-hidden="true">🧭</span><span>Alpha</span>
                    </button>
                    <button type="button" class="eh-dock-slim-btn ${actionsOpen ? 'eh-dock-slim-btn--active' : ''}" data-eh-toggle-actions="1" aria-expanded="${actionsOpen ? 'true' : 'false'}" title="Quick Actions">
                        <span aria-hidden="true">🔥</span><span>Actions</span>
                    </button>
                    <button type="button" class="eh-dock-slim-btn ${mapStripVisible ? 'eh-dock-slim-btn--active' : ''}" data-eh-toggle-map="1" aria-pressed="${mapStripVisible ? 'true' : 'false'}" title="Island Places Map">
                        <span aria-hidden="true">🗺️</span><span>Map</span>
                    </button>
               </div>`;

        this.hudEl.innerHTML = `
            <div class="eh-topbar-wrap">
                <div class="eh-topbar">
                    <div class="eh-topbar__left">
                        <button type="button" class="eh-brand-pill eh-brand-pill--trigger" data-eh-toggle-status="1" aria-expanded="${statusOpen ? 'true' : 'false'}" aria-controls="ehStatusPopover" title="Toggle Koinonia Status &amp; Progress">
                            <img src="/img/logo.png" alt="FOG" class="eh-brand-logo eh-brand-logo--24">
                            <span class="eh-brand-pill__title">Koinonia</span>
                            <span class="eh-brand-pill__stage-dot" aria-hidden="true"></span>
                            <span class="eh-brand-pill__chevron" aria-hidden="true">${statusOpen ? '▴' : '▾'}</span>
                        </button>
                    </div>
                    <div class="eh-topbar__actions">
                        <button type="button" class="eh-icon-btn eh-icon-btn--square eh-icon-btn--share" data-eh-open-share="1" aria-label="Share Postcard" title="Share Postcard">📸</button>
                        <button type="button" class="eh-icon-btn eh-icon-btn--square" data-eh-open-briefing="1" aria-label="Guide" title="Guide">❓</button>
                        <button type="button" class="eh-icon-btn eh-icon-btn--square ${isFullView ? 'eh-icon-btn--active' : ''}" data-eh-toggle-view-mode="1" aria-label="Toggle Minimal or Full View" aria-pressed="${isFullView ? 'true' : 'false'}" title="${isFullView ? 'Full View (Tap for Minimal)' : 'Minimal View (Tap for Full)'}">👁️</button>
                        <button type="button" class="eh-icon-btn eh-icon-btn--square" data-eh-toggle-audio="1" aria-label="Toggle Audio" title="${this.audio.muted ? 'Unmute Audio' : 'Mute Audio'}">${muteIcon}</button>
                        <button type="button" class="eh-icon-btn eh-icon-btn--square eh-icon-btn--close" data-eh-close="1" aria-label="Close Koinonia" title="Close Koinonia">✕</button>
                    </div>
                </div>
                ${statusPopoverHtml}
                ${fullInfoBarHtml}
            </div>
            ${restBannerHtml}
            <div class="eh-toast-region" data-eh-toast-region="1" aria-live="polite"></div>
            <div class="eh-sanctuary-dock">
                <span class="eh-hint-pill ${showHint ? '' : 'eh-hint-pill--hidden'}" data-eh-hint-pill="1" ${showHint ? '' : 'hidden'}>${isRestMode ? 'Starry Rest Mode · Drag to orbit or tap any landmark to explore' : 'Drag to orbit · Tap any 3D Landmark to walk &amp; explore'}</span>
                ${mapStripVisible ? `<div class="eh-district-bar" data-eh-district-bar="1" role="navigation" aria-label="Island Districts Quick Jump">${districtChipsHtml}</div>` : ''}
                ${actionsPopoverHtml}
                <div class="eh-dock-shell">
                    <button type="button" class="eh-dock-handle" data-eh-toggle-dock="1" aria-expanded="${dockExpanded ? 'true' : 'false'}" aria-label="${dockExpanded ? 'Collapse dock' : 'Expand dock'}" title="${dockExpanded ? 'Collapse dock' : 'Expand dock'}">
                        <span aria-hidden="true">${dockExpanded ? '▾' : '▴'}</span>
                    </button>
                    ${dockBodyHtml}
                </div>
            </div>
        `;
    },

    // ========================================================================
    // REAL-LIFE COMMUNITY MIRROR, SCREEN-TIME HEARTBEAT & EXTERNAL LOG (v166)
    // ========================================================================
    async fetchMirrorData() {
        this.mirrorState.loading = true;
        try {
            const res = await fetch('/api/koinonia/mirror', {
                method: 'GET',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.mirrorState.data = data;
                this.mirrorState.loaded = true;
                this.mirrorState.errorMsg = '';
                if (Array.isArray(data.places) && data.places.length > 0) {
                    this.placesState.places = data.places;
                    this.placesState.loaded = true;
                }
                if (typeof data.canManagePlaces === 'boolean') {
                    this.placesState.canManagePlaces = data.canManagePlaces;
                }
                if (data.preferences && typeof data.preferences === 'object') {
                    this.preferencesState.loaded = true;
                    this.preferencesState.incognito_mode = Number(data.preferences.incognito_mode) === 1 ? 1 : 0;
                    this.preferencesState.share_first_name_only = data.preferences.share_first_name_only !== undefined
                        ? (Number(data.preferences.share_first_name_only) === 1 ? 1 : 0)
                        : 1;
                }
                if (data.recentCheers && typeof data.recentCheers === 'object') {
                    if (Array.isArray(data.recentCheers.receivedToday)) {
                        this.fellowshipState.receivedToday = data.recentCheers.receivedToday;
                    }
                    if (Number.isFinite(Number(data.recentCheers.sentTodayCount))) {
                        this.fellowshipState.sentTodayCount = Number(data.recentCheers.sentTodayCount);
                    }
                    if (Number.isFinite(Number(data.recentCheers.dailyLimit))) {
                        this.fellowshipState.dailyLimit = Number(data.recentCheers.dailyLimit);
                    }
                    if (Number.isFinite(Number(data.recentCheers.remainingToday))) {
                        this.fellowshipState.remainingToday = Number(data.recentCheers.remainingToday);
                    }
                }
                if (this.mode === 'sanctuary' && this.sanctuaryCtx) {
                    this.syncSanctuaryMirrorVisuals();
                    this.applySanctuaryRestModeVisuals(this.isRestModeActive());
                }
                this.renderHUD();
                if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehMirrorModal')) {
                    this.renderMirrorModal();
                }
                return data;
            }
        } catch (_err) {
            // Keep graceful offline fallback
        } finally {
            this.mirrorState.loading = false;
        }
        return this.mirrorState.data;
    },

    startPlaytimeHeartbeat() {
        this.stopPlaytimeHeartbeat();
        if (!this.isOpenFlag || this.pausedByVisibility || this.isRestModeActive()) return;
        this.playtimeTimer = setInterval(() => {
            void this.sendPlaytimeHeartbeat(30);
        }, PLAYTIME_HEARTBEAT_MS);
    },

    stopPlaytimeHeartbeat() {
        if (this.playtimeTimer !== null) {
            clearInterval(this.playtimeTimer);
            this.playtimeTimer = null;
        }
    },

    async sendPlaytimeHeartbeat(deltaSeconds = 30) {
        if (!this.isOpenFlag || this.pausedByVisibility) return;
        if (this.isRestModeActive()) {
            this.stopPlaytimeHeartbeat();
            return;
        }
        if (!navigator.onLine || window.koinoniaAuthStatus === 'offline-readonly') return;
        try {
            const res = await fetch('/api/koinonia/playtime/heartbeat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ deltaSeconds })
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok || !data.screenTime) return;
            const prevRest = this.isRestModeActive();
            if (!this.mirrorState.data) {
                this.mirrorState.data = { screenTime: data.screenTime };
            } else {
                this.mirrorState.data.screenTime = data.screenTime;
            }
            const nowRest = this.isRestModeActive();
            if (this.mode === 'sanctuary' && this.sanctuaryCtx) {
                this.applySanctuaryRestModeVisuals(nowRest);
                this.renderHUD();
            }
            if (!prevRest && nowRest) {
                this.stopPlaytimeHeartbeat();
                this.showToast('🌙 Starry Rest Mode active — today’s play time limit is complete. See you in person!', true);
            }
        } catch (_err) {
            // Best-effort heartbeat
        }
    },

    async openMirrorModal() {
        this.audio.playSoftClick();
        this.mirrorState.errorMsg = '';
        this.renderMirrorModal();
        await this.fetchMirrorData();
    },

    renderMirrorModal() {
        if (!this.sheetEl) return;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;

        const data = this.mirrorState.data || {};
        const identity = data.identity || {
            firstName: (this.state && this.state.profile && this.state.profile.first_name) || 'Guardian',
            displayName: (this.state && this.state.profile && this.state.profile.display_name) || 'FOG Guardian',
            accountTier: 'Member',
            lifePoints: (this.state && this.state.lifePoints) || 0
        };
        const gj = data.growthJourney || {
            phaseNumber: 1,
            phaseName: 'Encounter',
            pastoralDisclaimer: 'Participation & growth companion — never a holiness score.'
        };
        const att = data.attendance || {
            totalEventsAttended: 0,
            preRegCount: 0,
            preRegAttendedCount: 0,
            earlyBirdSeal: false,
            lushnessTier: 1,
            uniqueSitesAttended: 0,
            outreachCount: 0
        };
        const fc = data.fireCircle || {
            hasFireCircle: false,
            groups: [],
            guidanceCopy: 'A Fire Circle is our shared home for lasting friendship and accompaniment.'
        };
        const cf = data.campfires || {
            activeCampfires: [],
            pastCampfireMemories: [],
            memoryNote: 'Completed Campfires gently retire into Commemorative Memory Ember Stones along your island shoreline.'
        };
        const mins = data.ministries || {
            isOptionalNote: 'Serving in a ministry is an optional calling — everyone belongs first in a Fire Circle.',
            activeMinistries: [],
            isProbation: false,
            isActiveServant: false
        };
        const svc = data.serviceRoles || { totalShiftsServed: 0, badges: [] };
        const equip = data.equipTraining || { completedModules: 0, isCertifiedFacilitator: false };
        const ext = data.externalActivities || { totalCount: 0, servedCount: 0, verifiedCount: 0, items: [] };
        const steps = Array.isArray(data.nextSteps) ? data.nextSteps : [];
        const st = data.screenTime || null;
        const categories = Array.isArray(data.categories) && data.categories.length > 0
            ? data.categories
            : [{ slug: 'external_gathering', name: 'External Gathering & Service', icon: '🌍' }];

        const phasePct = Math.round((Math.max(1, Math.min(7, Number(gj.phaseNumber) || 1)) / 7) * 100);
        const todayDateKey = getManilaDateKeyLocal();

        const fireCircleHtml = fc.hasFireCircle && Array.isArray(fc.groups) && fc.groups.length > 0
            ? `<div class="eh-mirror-badges-wrap">
                    ${fc.groups.map((g) => `<span class="eh-mirror-badge eh-mirror-badge--hearth">🔥 ${escapeHtml(g.name)} · ${escapeHtml(g.role || 'Member')}</span>`).join('')}
               </div>`
            : `<div class="eh-mirror-empty-cta">
                    <p>${escapeHtml(fc.guidanceCopy || 'A Fire Circle is our shared home for lasting friendship and accompaniment.')}</p>
                    <button type="button" class="eh-btn-secondary" data-eh-portal-jump="groups">⭕ Explore Fire Circles →</button>
               </div>`;

        const pastMemories = Array.isArray(cf.pastCampfireMemories) ? cf.pastCampfireMemories : [];
        const activeCfs = Array.isArray(cf.activeCampfires) ? cf.activeCampfires : [];
        const campfireHtml = `
            <div class="eh-mirror-kv-row">
                <span>Active Campfires: <strong>${activeCfs.length}</strong></span>
                <span>Past Memory Ember Stones: <strong>${pastMemories.length}</strong></span>
            </div>
            ${pastMemories.length > 0
                ? `<div class="eh-mirror-badges-wrap">${pastMemories.slice(0, 8).map((m) => `<span class="eh-mirror-badge eh-mirror-badge--memory">🪨 ${escapeHtml(m.title)} (${escapeHtml(m.date || '')})</span>`).join('')}</div>`
                : '<p class="eh-mirror-muted">Completed Campfires gently retire into Commemorative Memory Ember Stones along your island shoreline.</p>'}
        `;

        const ministryListHtml = Array.isArray(mins.activeMinistries) && mins.activeMinistries.length > 0
            ? `<div class="eh-mirror-badges-wrap">
                    ${mins.activeMinistries.map((m) => `<span class="eh-mirror-badge">⚓ ${escapeHtml(m.name)} (${escapeHtml(m.status || 'Active')})</span>`).join('')}
               </div>`
            : '<p class="eh-mirror-muted">No ministry assigned — and that is completely okay! Belonging in community always comes first.</p>';

        const serviceBadgesHtml = Array.isArray(svc.badges) && svc.badges.length > 0
            ? `<div class="eh-mirror-badges-wrap">
                    ${svc.badges.map((b) => `<span class="eh-mirror-badge eh-mirror-badge--service">${escapeHtml(b.icon || '⚡')} ${escapeHtml(b.label)} ×${Number(b.count) || 1}</span>`).join('')}
               </div>`
            : '<p class="eh-mirror-muted">Event volunteer roles (Host, Facilitator, Hospitality, Worship, Tech) appear here automatically when you serve.</p>';

        const extItems = Array.isArray(ext.items) ? ext.items : [];
        const extListHtml = extItems.length > 0
            ? `<div class="eh-mirror-ext-list">
                    ${extItems.slice(0, 10).map((item) => `
                        <div class="eh-mirror-ext-row">
                            <div class="eh-mirror-ext-row__top">
                                <strong>${escapeHtml(item.categoryIcon || '🌍')} ${escapeHtml(item.title)}</strong>
                                <span class="eh-mirror-pill ${item.isVerified ? 'eh-mirror-pill--verified' : ''}">${item.isVerified ? '✓ Leader Verified' : escapeHtml(item.participationRole === 'served' ? 'Served' : 'Attended')}</span>
                            </div>
                            <div class="eh-mirror-ext-row__meta">${escapeHtml(item.organization)} · ${escapeHtml(item.activityDate || '')}</div>
                        </div>
                    `).join('')}
               </div>`
            : '<p class="eh-mirror-muted">Attended National Youth Congress or served with a partner community? Log it below to light your Outreach Beacon!</p>';

        const catOptionsHtml = categories.map((cat) => (
            `<option value="${escapeHtml(cat.slug)}" ${cat.slug === 'external_gathering' ? 'selected' : ''}>${escapeHtml(cat.icon || '✨')} ${escapeHtml(cat.name)}</option>`
        )).join('');

        const nextStepsHtml = steps.length > 0
            ? `<div class="eh-mirror-steps">
                    ${steps.map((step) => `
                        <div class="eh-mirror-step-card">
                            <div class="eh-mirror-step-card__icon" aria-hidden="true">${escapeHtml(step.icon || '✨')}</div>
                            <div class="eh-mirror-step-card__body">
                                <strong>${escapeHtml(step.title)}</strong>
                                <p>${escapeHtml(step.description)}</p>
                            </div>
                            <button type="button" class="eh-btn-secondary eh-mirror-step-btn" data-eh-portal-jump="${escapeHtml(step.targetTab || 'events')}">${escapeHtml(step.actionLabel || 'Open')}</button>
                        </div>
                    `).join('')}
               </div>`
            : '';

        const stSummaryHtml = st
            ? `<div class="eh-mirror-card eh-mirror-card--soft">
                    <div class="eh-mirror-card__head">
                        <h4>${st.isRestMode ? '🌙 Starry Rest Mode Active' : '⏱️ Daily Screen-Time Rhythm'}</h4>
                        ${st.canManageSettings ? '<button type="button" class="eh-coop-link-btn" data-eh-open-leader-screentime="1">🛡️ Leader Settings</button>' : ''}
                    </div>
                    <p class="eh-mirror-muted">
                        ${st.enabled
                            ? (st.isRestMode
                                ? `Today’s ${Number(st.effectiveLimitMin)}m play limit is complete. Your Island, My Journey & Portal tabs remain open!`
                                : `${Math.max(1, Math.ceil((Number(st.remainingSeconds) || 0) / 60))}m remaining of today’s ${Number(st.effectiveLimitMin)}m limit (${st.isWeekend ? 'Weekend' : 'Weekday'}${st.activeBoostMin > 0 ? ` + ${Number(st.activeBoostMin)}m ${escapeHtml(st.activeBoostLabel || 'Boost')}` : ''}).`)
                            : 'Screen-time timer is currently paused by leadership.'}
                    </p>
               </div>`
            : '';

        const errHtml = this.mirrorState.errorMsg
            ? `<div class="eh-coop-error" role="alert">${escapeHtml(this.mirrorState.errorMsg)}</div>`
            : '';

        this.sheetEl.innerHTML = `
            <div id="ehMirrorModal" class="eh-sheet eh-sheet--wide" role="dialog" aria-modal="true" aria-label="My Real-Life Community Journey">
                <div class="eh-sheet__head">
                    <div class="eh-sheet__title-wrap">
                        <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo">
                        <div>
                            <div class="eh-brand-pill__micro">KOINONIA · REAL-LIFE MIRROR</div>
                            <h3>🌿 ${escapeHtml(identity.firstName)}’s Community Journey</h3>
                            <p>Your island blooms as you walk with our community in real life</p>
                        </div>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body">
                    ${errHtml}
                    <div class="eh-mirror-card eh-mirror-card--highlight">
                        <div class="eh-mirror-card__head">
                            <h4>🌱 Phase ${Number(gj.phaseNumber) || 1} of 7 · ${escapeHtml(gj.phaseName || 'Encounter')}</h4>
                            <span class="eh-mirror-pill eh-mirror-pill--accent">${escapeHtml(identity.accountTier || 'Member')}</span>
                        </div>
                        <div class="eh-progress-track">
                            <div class="eh-progress-fill" style="width:${phasePct}%"></div>
                        </div>
                        <p class="eh-mirror-pastoral">💛 ${escapeHtml(gj.pastoralDisclaimer || 'Participation & growth companion — never a holiness score.')}</p>
                        <div class="eh-mirror-quick-actions">
                            <button type="button" class="eh-btn-primary eh-mirror-step-btn" data-ember-haven-action="open-share">📸 Share 3D Island Postcard</button>
                            <button type="button" class="eh-btn-secondary eh-mirror-step-btn" data-ember-haven-action="open-fellowship">✨ Encourage a Teammate</button>
                        </div>
                    </div>

                    ${this.buildPrivacyControlsCardHtml()}

                    ${stSummaryHtml}

                    <div class="eh-mirror-card">
                        <div class="eh-mirror-card__head">
                            <h4>🔥 Fire Circle Hearth</h4>
                            <span class="eh-mirror-pill ${fc.hasFireCircle ? 'eh-mirror-pill--verified' : ''}">${fc.hasFireCircle ? 'Hearth Lit' : 'Open Invitation'}</span>
                        </div>
                        ${fireCircleHtml}
                    </div>

                    <div class="eh-mirror-card">
                        <div class="eh-mirror-card__head">
                            <h4>🏕️ Campfires &amp; Memory Ember Stones</h4>
                            <span class="eh-mirror-pill">${pastMemories.length} Memory Stones</span>
                        </div>
                        ${campfireHtml}
                    </div>

                    <div class="eh-mirror-card">
                        <div class="eh-mirror-card__head">
                            <h4>📅 Real Gatherings &amp; Early Bird Seal</h4>
                            <span class="eh-mirror-pill ${att.earlyBirdSeal ? 'eh-mirror-pill--gold' : ''}">${att.earlyBirdSeal ? '🏅 Early Bird Seal' : `Lushness Tier ${Number(att.lushnessTier) || 1}/5`}</span>
                        </div>
                        <div class="eh-summary-grid">
                            <div class="eh-summary-stat"><span>Gatherings Attended</span><strong>${Number(att.totalEventsAttended) || 0}</strong></div>
                            <div class="eh-summary-stat"><span>Island Lushness</span><strong>Tier ${Number(att.lushnessTier) || 1} / 5</strong></div>
                            <div class="eh-summary-stat"><span>Pre-Registrations</span><strong>${Number(att.preRegCount) || 0}</strong></div>
                            <div class="eh-summary-stat"><span>Outreach &amp; External</span><strong>${Number(att.outreachCount) || 0}</strong></div>
                        </div>
                    </div>

                    <div class="eh-mirror-card">
                        <div class="eh-mirror-card__head">
                            <h4>⚓ Ministries (Optional Calling) &amp; Service Badges</h4>
                            <span class="eh-mirror-pill">${Number(svc.totalShiftsServed) || 0} Shifts · ${Number(equip.completedModules) || 0} Equip</span>
                        </div>
                        <p class="eh-mirror-pastoral">${escapeHtml(mins.isOptionalNote || 'Serving in a ministry is an optional calling — everyone belongs first in a Fire Circle.')}</p>
                        ${ministryListHtml}
                        ${equip.isCertifiedFacilitator ? '<div class="eh-mirror-badges-wrap"><span class="eh-mirror-badge eh-mirror-badge--gold">🎓 Certified FOG Equip Facilitator</span></div>' : ''}
                        <div class="eh-mirror-subhead">Event Service Roles</div>
                        ${serviceBadgesHtml}
                    </div>

                    <div class="eh-mirror-card" id="ehExternalActivitiesCard">
                        <div class="eh-mirror-card__head">
                            <h4>🌍 External Gatherings &amp; Service (${Number(ext.totalCount) || 0})</h4>
                            <button type="button" class="eh-btn-secondary eh-mirror-step-btn" data-eh-toggle-external-form="1">${this.mirrorState.externalFormOpen ? 'Hide Form' : '+ Log External Activity'}</button>
                        </div>
                        ${this.mirrorState.externalFormOpen ? `
                            <form id="ehExternalActivityForm" class="eh-leader-form" data-eh-external-form="1">
                                <div class="eh-leader-form__grid">
                                    <label class="eh-leader-field">
                                        <span>Activity Category</span>
                                        <select name="category_slug">${catOptionsHtml}</select>
                                    </label>
                                    <label class="eh-leader-field">
                                        <span>Participation Role</span>
                                        <select name="participation_role">
                                            <option value="attended">Attended</option>
                                            <option value="served">Served / Volunteered</option>
                                        </select>
                                    </label>
                                </div>
                                <div class="eh-leader-form__grid">
                                    <label class="eh-leader-field">
                                        <span>Event or Activity Title</span>
                                        <input type="text" name="title" maxlength="120" placeholder="e.g. National Youth Congress" required>
                                    </label>
                                    <label class="eh-leader-field">
                                        <span>Organization / Partner Community</span>
                                        <input type="text" name="organization" maxlength="120" placeholder="e.g. Diocesan Youth Ministry" required>
                                    </label>
                                </div>
                                <div class="eh-leader-form__grid">
                                    <label class="eh-leader-field">
                                        <span>Date</span>
                                        <input type="date" name="activity_date" value="${escapeHtml(todayDateKey)}" required>
                                    </label>
                                    <label class="eh-leader-field">
                                        <span>Private Reflection Note (optional)</span>
                                        <input type="text" name="note" maxlength="240" placeholder="What encouraged you?">
                                    </label>
                                </div>
                                <button type="submit" class="eh-btn-primary" ${this.mirrorState.savingExternal ? 'disabled' : ''}>
                                    ${this.mirrorState.savingExternal ? 'Saving…' : '🌍 Log Activity (+10 Water · +10 Sparks)'}
                                </button>
                            </form>
                        ` : ''}
                        ${extListHtml}
                    </div>

                    ${nextStepsHtml ? `
                        <div class="eh-mirror-card">
                            <div class="eh-mirror-card__head">
                                <h4>✨ How to Grow &amp; Unlock</h4>
                            </div>
                            ${nextStepsHtml}
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    },

    async submitExternalActivityForm(formEl) {
        if (!formEl || this.mirrorState.savingExternal) return;
        const fd = new FormData(formEl);
        const payload = {
            category_slug: String(fd.get('category_slug') || 'external_gathering').trim(),
            title: String(fd.get('title') || '').trim(),
            organization: String(fd.get('organization') || '').trim(),
            activity_date: String(fd.get('activity_date') || getManilaDateKeyLocal()).trim(),
            participation_role: String(fd.get('participation_role') || 'attended').trim(),
            note: String(fd.get('note') || '').trim()
        };
        if (payload.title.length < 2 || payload.organization.length < 2) {
            this.mirrorState.errorMsg = 'Please enter both the activity title and organization.';
            this.renderMirrorModal();
            return;
        }
        this.mirrorState.savingExternal = true;
        this.mirrorState.errorMsg = '';
        this.renderMirrorModal();
        try {
            const res = await fetch('/api/koinonia/activities/external', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (res.status === 202 || data.queuedOffline || data.offlineQueued) {
                this.mirrorState.externalFormOpen = false;
                this.showToast('🌍 Saved offline — External Activity will sync automatically when back online!');
            } else if (res.ok && data && data.ok) {
                this.mirrorState.externalFormOpen = false;
                this.showToast('🌍 External activity logged! +10 Living Water & +10 Ember Sparks added.');
                await Promise.all([this.fetchMirrorData(), this.fetchState()]);
            } else {
                this.mirrorState.errorMsg = (data && data.error) || 'Could not log external activity right now.';
            }
        } catch (_err) {
            this.mirrorState.errorMsg = 'Unable to log activity right now — please try again.';
        } finally {
            this.mirrorState.savingExternal = false;
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehMirrorModal')) {
                this.renderMirrorModal();
            }
        }
    },

    async submitScreenTimeSettingsForm(formEl) {
        if (!formEl || this.mirrorState.savingSettings) return;
        const fd = new FormData(formEl);
        const payload = {
            enabled: Boolean(formEl.querySelector('input[name="enabled"]') && formEl.querySelector('input[name="enabled"]').checked),
            weekday_limit_min: Number(fd.get('weekday_limit_min') || 60),
            weekend_limit_min: Number(fd.get('weekend_limit_min') || 75),
            special_boost_min: Number(fd.get('special_boost_min') || 0),
            special_boost_hours: Number(fd.get('special_boost_hours') || 0),
            special_boost_label: String(fd.get('special_boost_label') || '').trim(),
            schedule_mode: String(fd.get('schedule_mode') || 'daily').trim()
        };
        this.mirrorState.savingSettings = true;
        this.mirrorState.settingsError = '';
        this.renderCampaignModal();
        try {
            const res = await fetch('/api/koinonia/settings/screentime', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.ok) {
                await this.fetchMirrorData();
                this.showToast('⏱️ Screen-time guardrails updated for Koinonia!');
            } else {
                this.mirrorState.settingsError = (data && data.error) || 'Could not save screen-time policy.';
            }
        } catch (_err) {
            this.mirrorState.settingsError = 'Screen-time policy requires an internet connection.';
        } finally {
            this.mirrorState.savingSettings = false;
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehCampaignModal')) {
                this.renderCampaignModal();
            }
        }
    },

    async submitNewCategoryForm(formEl) {
        if (!formEl || this.mirrorState.savingCategory) return;
        const fd = new FormData(formEl);
        const payload = {
            name: String(fd.get('name') || '').trim(),
            group_key: String(fd.get('group_key') || 'fellowship').trim(),
            icon: String(fd.get('icon') || '🌟').trim() || '🌟',
            is_external: Boolean(formEl.querySelector('input[name="is_external"]') && formEl.querySelector('input[name="is_external"]').checked)
        };
        if (payload.name.length < 2) {
            this.mirrorState.categoryError = 'Please enter a category name (at least 2 characters).';
            this.renderCampaignModal();
            return;
        }
        this.mirrorState.savingCategory = true;
        this.mirrorState.categoryError = '';
        this.renderCampaignModal();
        try {
            const res = await fetch('/api/koinonia/activities/categories', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.ok) {
                await this.fetchMirrorData();
                this.showToast(`🏷️ Added activity category "${payload.name}"!`);
            } else {
                this.mirrorState.categoryError = (data && data.error) || 'Could not add category right now.';
            }
        } catch (_err) {
            this.mirrorState.categoryError = 'Adding activity categories requires an internet connection.';
        } finally {
            this.mirrorState.savingCategory = false;
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehCampaignModal')) {
                this.renderCampaignModal();
            }
        }
    },

    // ========================================================================
    // OPEN-MAP ARCHIPELAGO PLACES REGISTRY, FLY-TO & LANDMARK INSPECTOR (v167)
    // ========================================================================
    async fetchPlacesData({ includeInactive = false } = {}) {
        this.placesState.loading = true;
        try {
            const url = includeInactive ? '/api/koinonia/places?include_inactive=1' : '/api/koinonia/places';
            const res = await fetch(url, {
                method: 'GET',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok && Array.isArray(data.places)) {
                if (includeInactive) {
                    this.placesState.leaderPlaces = data.places;
                    this.placesState.places = data.places.filter((p) => p && p.isActive !== false && p.is_active !== 0);
                } else {
                    this.placesState.places = data.places;
                }
                this.placesState.canManagePlaces = Boolean(data.canManagePlaces);
                this.placesState.loaded = true;
                this.placesState.errorMsg = '';
                if (this.mode === 'sanctuary' && this.sanctuaryCtx) {
                    this.syncSanctuaryMirrorVisuals();
                    this.renderHUD();
                }
                if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehCampaignModal')) {
                    this.renderCampaignModal();
                }
                return data.places;
            }
        } catch (_err) {
            // Keep graceful offline fallback
        } finally {
            this.placesState.loading = false;
        }
        return this.placesState.places;
    },

    findPlaceBySlug(slug) {
        const key = String(slug || '').trim();
        if (!key) return null;
        const list = Array.isArray(this.placesState.places) && this.placesState.places.length > 0
            ? this.placesState.places
            : DEFAULT_ARCHIPELAGO_PLACES;
        return list.find((p) => p && p.slug === key)
            || DEFAULT_ARCHIPELAGO_PLACES.find((p) => p.slug === key)
            || null;
    },

    focusDistrict(slug = null, { showHint = false } = {}) {
        const place = slug ? this.findPlaceBySlug(slug) : null;
        this.closeHudPopovers(false);
        this.dismissSanctuaryHint();
        if (!place) {
            this.placesState.activePlaceSlug = null;
            flyCameraToPlace(this.orbitState, null, { isOverview: true, viewportWidth: window.innerWidth });
            if (this.sanctuaryCtx && this.sanctuaryCtx.playerWalker) {
                startWalkToPlace(this.sanctuaryCtx.playerWalker, null, {
                    snapIfSameTarget: false,
                    onArrive: null
                });
            }
            this.renderHUD();
            return;
        }
        this.placesState.activePlaceSlug = place.slug;
        flyCameraToPlace(this.orbitState, place, { isOverview: false, viewportWidth: window.innerWidth });
        this.renderHUD();
        if (showHint) {
            this.showToast(`${place.icon || '🏝️'} Walking to ${place.name}…`);
        }
    },

    walkToDistrictAndInspect(slug) {
        const place = this.findPlaceBySlug(slug);
        if (!place) return;
        this.closeHudPopovers(false);
        this.dismissSanctuaryHint();
        this.audio.playSoftClick();
        this.placesState.activePlaceSlug = place.slug;
        flyCameraToPlace(this.orbitState, place, { isOverview: false, viewportWidth: window.innerWidth });
        this.renderHUD();

        if (!this.webglAvailable || !this.sanctuaryCtx || !this.sanctuaryCtx.playerWalker) {
            this.renderPlaceModal(place);
            return;
        }

        startWalkToPlace(this.sanctuaryCtx.playerWalker, place, {
            snapIfSameTarget: true,
            onArrive: (arrivedPlace) => {
                if (!this.isOpenFlag || this.mode !== 'sanctuary') return;
                this.audio.playArrivalChime();
                this.renderPlaceModal(arrivedPlace || place);
            }
        });
    },

    openPlaceModal(slug) {
        const place = this.findPlaceBySlug(slug);
        if (!place) return;
        this.audio.playSoftClick();
        this.placesState.activePlaceSlug = place.slug;
        flyCameraToPlace(this.orbitState, place, { isOverview: false, viewportWidth: window.innerWidth });
        this.renderHUD();
        this.renderPlaceModal(place);
    },

    renderPlaceModal(place) {
        if (!this.sheetEl || !place) return;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;

        const status = String(place.status || 'invited');
        const statusLabel = String(place.statusLabel || (status === 'thriving' ? 'Thriving' : (status === 'active' ? 'Active' : 'Open Invitation')));
        const statusPillClass = status === 'thriving'
            ? 'eh-mirror-pill--verified'
            : (status === 'active' ? 'eh-mirror-pill--accent' : '');
        const visuals = Array.isArray(place.unlockedVisuals) ? place.unlockedVisuals : [];
        const visualsHtml = visuals.length > 0
            ? `<div class="eh-mirror-badges-wrap">
                    ${visuals.map((v) => `<span class="eh-mirror-badge eh-mirror-badge--hearth">✨ ${escapeHtml(v)}</span>`).join('')}
               </div>`
            : '<p class="eh-mirror-muted">Every landmark is a welcoming invitation — your first step here immediately lights up new props on your island.</p>';

        const upEv = place.upcomingEvent && typeof place.upcomingEvent === 'object' ? place.upcomingEvent : null;
        const upcomingEventHtml = upEv
            ? `<div class="eh-place-event-card">
                    <div class="eh-place-event-card__head">
                        <span>📅 Upcoming Gathering</span>
                        ${upEv.isPreRegistered ? '<span class="eh-mirror-pill eh-mirror-pill--verified">✓ Pre-Registered</span>' : '<span class="eh-mirror-pill eh-mirror-pill--gold">Open for Pre-Reg</span>'}
                    </div>
                    <strong>${escapeHtml(upEv.title || 'Community Gathering')}</strong>
                    <div class="eh-place-event-card__meta">${escapeHtml(upEv.date || '')}${upEv.venue ? ` · ${escapeHtml(upEv.venue)}` : ''}</div>
               </div>`
            : '';

        const pastoralHtml = place.pastoralNote
            ? `<div class="eh-blessings-note">💛 ${escapeHtml(place.pastoralNote)}</div>`
            : '';

        const ctaLabel = String(place.ctaLabel || '📅 View Events & Pre-Register');
        const portalTarget = String(place.portalTarget || place.portal_target || 'events');

        this.sheetEl.innerHTML = `
            <div id="ehPlaceModal" class="eh-sheet eh-sheet--wide" role="dialog" aria-modal="true" aria-label="${escapeHtml(place.name)}">
                <div class="eh-sheet__head">
                    <div class="eh-sheet__title-wrap">
                        <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo eh-brand-logo--sm">
                        <div>
                            <div class="eh-brand-pill__micro">KOINONIA ARCHIPELAGO · LANDMARK INSPECTOR</div>
                            <h3>${escapeHtml(place.icon || '🏝️')} ${escapeHtml(place.name)}</h3>
                            <p>${escapeHtml(place.progressLabel || statusLabel)}</p>
                        </div>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body">
                    <div class="eh-mirror-card eh-mirror-card--highlight">
                        <div class="eh-mirror-card__head">
                            <h4>🗺️ District Reflection</h4>
                            <span class="eh-mirror-pill ${statusPillClass}">${escapeHtml(statusLabel)}</span>
                        </div>
                        <p class="eh-place-desc">${escapeHtml(place.description || '')}</p>
                    </div>

                    ${upcomingEventHtml}

                    <div class="eh-mirror-card">
                        <div class="eh-mirror-card__head">
                            <h4>✨ What You’ve Unlocked Here</h4>
                            <span class="eh-mirror-pill">${visuals.length} Active</span>
                        </div>
                        ${visualsHtml}
                    </div>

                    <div class="eh-mirror-card eh-mirror-card--soft">
                        <div class="eh-mirror-card__head">
                            <h4>🌱 How to Grow &amp; Unlock More</h4>
                        </div>
                        <p class="eh-place-tip">${escapeHtml(place.nextUnlockTip || place.unlockHint || '')}</p>
                    </div>

                    ${pastoralHtml}
                </div>
                <div class="eh-sheet__footer">
                    <div class="eh-summary-actions">
                        <button type="button" class="eh-btn-primary" data-eh-portal-jump="${escapeHtml(portalTarget)}">${escapeHtml(ctaLabel)}</button>
                        <button type="button" class="eh-btn-secondary" data-ember-haven-action="close-sheet">Continue Exploring</button>
                    </div>
                </div>
            </div>
        `;
    },

    async submitNewPlaceForm(formEl) {
        if (!formEl || this.placesState.savingPlace) return;
        const fd = new FormData(formEl);
        const rawX = String(fd.get('map_x') || '').trim();
        const rawZ = String(fd.get('map_z') || '').trim();
        const payload = {
            name: String(fd.get('name') || '').trim(),
            icon: String(fd.get('icon') || '🏅').trim() || '🏅',
            district_type: String(fd.get('district_type') || 'custom').trim(),
            portal_target: String(fd.get('portal_target') || 'events').trim(),
            unlock_hint: String(fd.get('unlock_hint') || '').trim(),
            accent_color: String(fd.get('accent_color') || '#EA580C').trim()
        };
        if (rawX !== '') payload.map_x = Number(rawX);
        if (rawZ !== '') payload.map_z = Number(rawZ);

        if (payload.name.length < 2) {
            this.placesState.errorMsg = 'Please enter a landmark name (at least 2 characters).';
            this.renderCampaignModal();
            return;
        }
        this.placesState.savingPlace = true;
        this.placesState.errorMsg = '';
        this.renderCampaignModal();
        try {
            const res = await fetch('/api/koinonia/places', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.ok) {
                await this.fetchPlacesData({ includeInactive: true });
                this.showToast(`🗺️ Added 3D Landmark "${payload.name}" to the Archipelago!`);
            } else {
                this.placesState.errorMsg = (data && data.error) || 'Could not add island landmark right now.';
            }
        } catch (_err) {
            this.placesState.errorMsg = 'Adding island landmarks requires an internet connection.';
        } finally {
            this.placesState.savingPlace = false;
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehCampaignModal')) {
                this.renderCampaignModal();
            }
        }
    },

    async togglePlaceActive(placeId, nextActive) {
        const id = Number(placeId);
        if (!Number.isInteger(id) || id <= 0 || this.placesState.togglingPlaceId !== null) return;
        this.placesState.togglingPlaceId = id;
        this.placesState.errorMsg = '';
        this.renderCampaignModal();
        try {
            const res = await fetch(`/api/koinonia/places/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ is_active: Boolean(nextActive) })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.ok) {
                await this.fetchPlacesData({ includeInactive: true });
                this.showToast(nextActive ? '🗺️ Landmark is now visible on the 3D Archipelago.' : '🗺️ Landmark hidden from the 3D Archipelago.');
            } else {
                this.placesState.errorMsg = (data && data.error) || 'Unable to update landmark visibility.';
            }
        } catch (_err) {
            this.placesState.errorMsg = 'Updating island landmarks requires an internet connection.';
        } finally {
            this.placesState.togglingPlaceId = null;
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehCampaignModal')) {
                this.renderCampaignModal();
            }
        }
    },

    jumpToPortalTarget(targetKey) {
        const key = String(targetKey || '').trim().toLowerCase();
        if (key === 'alpha_journey') {
            void this.openCampaignModal(null);
            return;
        }
        if (key === 'alpha_day') {
            const chapters = Array.isArray(this.campaignState.chapters) ? this.campaignState.chapters : [];
            const s6 = chapters.find((c) => Number(c.sessionNumber) === 6);
            const s6Done = Boolean(s6 && s6.progress && s6.progress.relicUnlocked);
            void this.openCampaignModal(s6Done ? 7 : 6);
            return;
        }
        if (key === 'sanctuary') {
            void this.openMirrorModal();
            return;
        }
        if (key === 'rescue') {
            this.closeSheet();
            this.enterDailyRescue();
            return;
        }
        if (key === 'external_log') {
            this.mirrorState.externalFormOpen = true;
            this.renderMirrorModal();
            const card = this.sheetEl && this.sheetEl.querySelector('#ehExternalActivitiesCard');
            if (card && typeof card.scrollIntoView === 'function') {
                card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            return;
        }
        this.close();
        if (typeof window.switchTab === 'function') {
            if (key === 'events') {
                window.switchTab('eventsTab');
            } else if (key === 'fog_equip') {
                window.switchTab('fogEquipTab');
            } else if (key === 'ministries') {
                window.switchTab('ministriesTab');
            } else if (key === 'groups') {
                window.switchTab('discipleshipTab');
                const grpBtn = document.querySelector('[data-offline-subtab="Groups"], [data-subtab="Groups"]');
                if (grpBtn && typeof grpBtn.click === 'function') {
                    grpBtn.click();
                }
            }
        }
    },

    updateRescueHudLive() {
        const ctx = this.rescueCtx;
        if (!ctx || !this.hudEl) return;

        const timerEl = this.hudEl.querySelector('[data-eh-timer]');
        if (timerEl) {
            const totalSec = Math.ceil(ctx.timeRemaining);
            const mins = Math.floor(totalSec / 60);
            const secs = String(totalSec % 60).padStart(2, '0');
            timerEl.textContent = `⏱ ${mins}:${secs}`;
            timerEl.classList.toggle('eh-rescue-pill--urgent', totalSec <= 15);
        }

        const rescuedEl = this.hudEl.querySelector('[data-eh-rescued]');
        if (rescuedEl) {
            rescuedEl.textContent = `🐑 ${ctx.rescuedCount} / ${TOTAL_TRAVELERS}`;
        }

        const beaconsEl = this.hudEl.querySelector('[data-eh-beacons]');
        if (beaconsEl) {
            beaconsEl.textContent = `🔥 ${ctx.beaconsLit} / ${TOTAL_BEACONS}`;
        }

        const teamEl = this.hudEl.querySelector('[data-eh-team]');
        if (teamEl && ctx.isCoop) {
            const count = this.coopState.room ? Math.max(1, Number(this.coopState.room.playerCount) || 1) : 1;
            teamEl.textContent = `🤝 Team: ${count} · ${ctx.roomCode || ''}`;
        }

        const followingEl = this.hudEl.querySelector('[data-eh-following]');
        if (followingEl) {
            const count = ctx.followingIds.length;
            followingEl.hidden = count === 0;
            if (count > 0) {
                followingEl.textContent = `✨ ${count} following → Campfire`;
            }
        }

        const compassEl = this.hudEl.querySelector('[data-eh-compass]');
        if (compassEl) {
            if (ctx.followingIds.length > 0) {
                const px = ctx.playerGroup.position.x;
                const pz = ctx.playerGroup.position.z;
                const dx = -px;
                const dz = -pz;
                const dist = Math.round(Math.hypot(dx, dz));
                const arrow = this.getCompassArrow(dx, dz);
                compassEl.hidden = false;
                compassEl.textContent = `🏡 Campfire ${arrow} (${dist}m)`;
            } else {
                compassEl.hidden = true;
            }
        }

        const pulseBtn = this.hudEl.querySelector('[data-eh-pulse-btn]');
        const pulseArc = this.hudEl.querySelector('[data-eh-pulse-arc]');
        const pulseLabel = this.hudEl.querySelector('[data-eh-pulse-label]');
        if (pulseBtn && pulseArc && pulseLabel) {
            const onCd = ctx.pulseCooldown > 0;
            pulseBtn.classList.toggle('eh-pulse-btn--cooldown', onCd);
            const frac = onCd ? (ctx.pulseCooldown / FLAME_PULSE_COOLDOWN_SEC) : 0;
            pulseArc.setAttribute('stroke-dashoffset', String(Math.round(289 * frac)));
            pulseLabel.textContent = onCd ? `${Math.ceil(ctx.pulseCooldown)}s` : 'Pulse';
        }
    },

    getCompassArrow(dx, dz) {
        const ang = Math.atan2(dz, dx); // screen-space: +x right, +z down
        const deg = ((ang * 180) / Math.PI + 360) % 360;
        if (deg >= 337.5 || deg < 22.5) return '→';
        if (deg < 67.5) return '↘';
        if (deg < 112.5) return '↓';
        if (deg < 157.5) return '↙';
        if (deg < 202.5) return '←';
        if (deg < 247.5) return '↖';
        if (deg < 292.5) return '↑';
        return '↗';
    },

    // ========================================================================
    // MATTHEW 6 PRIVACY PREFERENCES, 3D POSTCARDS & YOUTH-SAFE FELLOWSHIP (v168)
    // ========================================================================
    buildPrivacyControlsCardHtml() {
        const incognitoOn = Number(this.preferencesState.incognito_mode) === 1;
        const firstNameOnlyOn = Number(this.preferencesState.share_first_name_only) !== 0;
        const savingAttr = this.preferencesState.saving ? 'disabled' : '';
        const prefErr = this.preferencesState.errorMsg
            ? `<div class="eh-coop-error" role="alert">${escapeHtml(this.preferencesState.errorMsg)}</div>`
            : '';

        return `
            <div class="eh-mirror-card eh-privacy-card" data-eh-privacy-card="1">
                <div class="eh-mirror-card__head">
                    <h4>🔒 Privacy &amp; Humility Controls (Matthew 6)</h4>
                    <span class="eh-mirror-pill ${incognitoOn ? 'eh-mirror-pill--accent' : ''}">${incognitoOn ? 'Incognito Active' : 'Community Visible'}</span>
                </div>
                ${prefErr}
                <p class="eh-mirror-muted">Grow quietly or alongside friends — your choice anytime, with zero pressure.</p>
                <label class="eh-privacy-toggle-row">
                    <span class="eh-privacy-toggle-row__text">
                        <strong>🔒 Incognito Mode</strong>
                        <small>Hide my name from live Sanctuary presence &amp; community leaderboards.</small>
                    </span>
                    <input type="checkbox" class="eh-privacy-switch" data-eh-pref-toggle="incognito_mode" ${incognitoOn ? 'checked' : ''} ${savingAttr}>
                </label>
                <label class="eh-privacy-toggle-row">
                    <span class="eh-privacy-toggle-row__text">
                        <strong>🏷️ First Name Only on Postcards</strong>
                        <small>Show only your first name on shared 3D Island postcards (zero contact info ever shown).</small>
                    </span>
                    <input type="checkbox" class="eh-privacy-switch" data-eh-pref-toggle="share_first_name_only" ${firstNameOnlyOn ? 'checked' : ''} ${savingAttr}>
                </label>
            </div>
        `;
    },

    async fetchPreferences() {
        try {
            const res = await fetch('/api/koinonia/preferences', {
                method: 'GET',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok && data.preferences) {
                this.preferencesState.loaded = true;
                this.preferencesState.incognito_mode = Number(data.preferences.incognito_mode) === 1 ? 1 : 0;
                this.preferencesState.share_first_name_only = Number(data.preferences.share_first_name_only) === 0 ? 0 : 1;
                this.preferencesState.errorMsg = '';
            }
        } catch (_err) {
            // Keep existing local defaults offline
        }
        return this.preferencesState;
    },

    async updatePreferenceFlag(prefKey, checked) {
        if (this.preferencesState.saving) return;
        const normalizedKey = prefKey === 'incognito_mode' ? 'incognito_mode' : 'share_first_name_only';
        const nextVal = checked ? 1 : 0;
        const prevVal = this.preferencesState[normalizedKey];

        this.preferencesState[normalizedKey] = nextVal;
        this.preferencesState.saving = true;
        this.preferencesState.errorMsg = '';
        this.renderHUD();

        const shareOpen = Boolean(this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehShareModal'));
        const mirrorOpen = Boolean(this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehMirrorModal'));
        if (shareOpen) this.renderShareModal();
        if (mirrorOpen) this.renderMirrorModal();

        try {
            const payload = {
                incognito_mode: this.preferencesState.incognito_mode,
                share_first_name_only: this.preferencesState.share_first_name_only
            };
            const res = await fetch('/api/koinonia/preferences', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (res.status === 202 || data.queuedOffline || data.offlineQueued) {
                this.showToast('🔒 Privacy preference saved offline — will sync automatically when back online.');
            } else if (res.ok && data && data.ok && data.preferences) {
                this.preferencesState.incognito_mode = Number(data.preferences.incognito_mode) === 1 ? 1 : 0;
                this.preferencesState.share_first_name_only = Number(data.preferences.share_first_name_only) === 0 ? 0 : 1;
                if (this.mirrorState.data) {
                    this.mirrorState.data.preferences = data.preferences;
                }
                if (normalizedKey === 'incognito_mode') {
                    this.showToast(
                        nextVal === 1
                            ? '🔒 Incognito Mode enabled — hidden from live presence & leaderboards.'
                            : '🌿 Community Visibility enabled — welcome back to Sanctuary presence!'
                    );
                    void this.sendPresenceHeartbeat();
                    void this.fetchState();
                } else {
                    this.showToast(nextVal === 1 ? '🏷️ Postcards set to First Name Only.' : '🏷️ Postcards set to safe Display Name.');
                }
            } else {
                this.preferencesState[normalizedKey] = prevVal;
                this.preferencesState.errorMsg = (data && data.error) || 'Could not update privacy preferences.';
            }
        } catch (_err) {
            this.preferencesState[normalizedKey] = prevVal;
            this.preferencesState.errorMsg = 'Unable to save privacy preferences right now.';
        } finally {
            this.preferencesState.saving = false;
            this.renderHUD();
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehShareModal')) {
                if (normalizedKey === 'share_first_name_only') {
                    void this.regeneratePostcardPreview();
                } else {
                    this.renderShareModal();
                }
            } else if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehMirrorModal')) {
                this.renderMirrorModal();
            }
        }
    },

    buildPostcardHighlightsPayload() {
        const mirror = this.mirrorState.data || {};
        const profile = (this.state && this.state.profile) || {};
        const sanctuary = (this.state && this.state.sanctuary) || {};
        const gj = mirror.growthJourney || { phaseNumber: 1, phaseName: 'Encounter' };
        const att = mirror.attendance || {};
        const fc = mirror.fireCircle || {};
        const svc = mirror.serviceRoles || {};
        const unlockedRelicsCount = Array.isArray(this.state && this.state.unlockedRelics)
            ? this.state.unlockedRelics.length
            : (Number(this.campaignState.completedCount) || 0);

        const shareFirstOnly = Number(this.preferencesState.share_first_name_only) !== 0;
        const rawName = shareFirstOnly
            ? ((mirror.identity && mirror.identity.firstName) || profile.first_name || profile.display_name || 'Guardian')
            : ((mirror.identity && mirror.identity.displayName) || profile.display_name || profile.first_name || 'Guardian');

        const milestoneLabel = `Phase ${Number(gj.phaseNumber) || 1} · ${gj.phaseName || 'Encounter'}`;
        const statsLines = [];
        const attended = Number(att.totalEventsAttended) || 0;
        if (attended > 0) {
            statsLines.push(`📅 ${attended} Gathering${attended === 1 ? '' : 's'} Attended`);
        } else {
            const stNum = Math.max(1, Math.min(7, Number(sanctuary.tree_stage) || 1));
            statsLines.push(`🔥 Stage ${stNum} · ${TREE_STAGE_NAMES[stNum - 1] || 'Burning Bush'}`);
        }
        if (fc.hasFireCircle) {
            statsLines.push('🔥 Fire Circle Hearth Lit');
        } else if (unlockedRelicsCount > 0) {
            statsLines.push(`🧭 ${unlockedRelicsCount}/10 Alpha Relics`);
        } else {
            statsLines.push(`🔥 ${Number(profile.streak_days) || 0}-Day Streak`);
        }
        if ((Number(svc.totalShiftsServed) || 0) > 0) {
            statsLines.push(`⚓ ${Number(svc.totalShiftsServed)} Event Shift${Number(svc.totalShiftsServed) === 1 ? '' : 's'} Served`);
        } else if (att.earlyBirdSeal) {
            statsLines.push('🏅 Early Bird Seal');
        } else {
            statsLines.push(`🧭 ${unlockedRelicsCount}/10 Alpha Sessions`);
        }

        const nextEvent = mirror.nextInviteEvent || null;
        return {
            firstName: rawName,
            shareFirstNameOnly: shareFirstOnly,
            milestoneLabel,
            statsLines: statsLines.slice(0, 3),
            unlockedHighlights: [],
            inviteUrl: 'https://fogmin.site',
            inviteEventTitle: nextEvent && nextEvent.title ? String(nextEvent.title) : ''
        };
    },

    async openShareModal() {
        this.audio.playSoftClick();
        // Capture current live 3D Sanctuary frame on demand via synchronous render readback
        this.postcardState.snapshotDataUrl = this.captureSnapshot();
        this.postcardState.errorMsg = '';
        this.postcardState.composing = true;
        this.renderShareModal();

        if (!this.preferencesState.loaded) {
            await this.fetchPreferences();
        }
        await this.regeneratePostcardPreview();
    },

    async regeneratePostcardPreview() {
        this.postcardState.composing = true;
        this.postcardState.errorMsg = '';
        this.renderShareModal();
        try {
            const payload = this.buildPostcardHighlightsPayload();
            const composed = await composeKoinoniaPostcard({
                snapshotDataUrl: this.postcardState.snapshotDataUrl,
                format: this.postcardState.format,
                logoSrc: '/img/logo.png',
                ...payload
            });
            this.postcardState.composedDataUrl = composed.dataUrl;
            this.postcardState.composedBlob = composed.blob;
            this.postcardState.composedFilename = composed.filename;
        } catch (_err) {
            this.postcardState.errorMsg = 'Unable to render postcard preview right now. Please try again.';
        } finally {
            this.postcardState.composing = false;
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehShareModal')) {
                this.renderShareModal();
            }
        }
    },

    renderShareModal() {
        if (!this.sheetEl) return;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;

        const fmt = this.postcardState.format === 'square' ? 'square' : 'story';
        const isComposing = Boolean(this.postcardState.composing);
        const previewUrl = this.postcardState.composedDataUrl || '';
        const errHtml = this.postcardState.errorMsg
            ? `<div class="eh-coop-error" role="alert">${escapeHtml(this.postcardState.errorMsg)}</div>`
            : '';

        const previewHtml = previewUrl
            ? `<img id="ehPostcardPreviewImg" class="eh-postcard-img eh-postcard-img--${fmt}" src="${escapeHtml(previewUrl)}" alt="Koinonia Island Postcard Preview">`
            : `<div class="eh-postcard-placeholder">${isComposing ? 'Composing your 3D Island Postcard…' : 'Preview ready shortly…'}</div>`;

        this.sheetEl.innerHTML = `
            <div id="ehShareModal" class="eh-sheet eh-sheet--wide" role="dialog" aria-modal="true" aria-label="Share Island Postcard">
                <div class="eh-sheet__head">
                    <div class="eh-sheet__title-wrap">
                        <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo">
                        <div>
                            <div class="eh-brand-pill__micro">KOINONIA · OPT-IN POSTCARD</div>
                            <h3>📸 Share Your 3D Island</h3>
                            <p>Save or share a clean keepsake postcard — strictly opt-in, generated on your device</p>
                        </div>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body">
                    ${errHtml}
                    <div class="eh-postcard-format-row" role="group" aria-label="Postcard aspect format">
                        <button type="button" class="eh-mode-btn ${fmt === 'story' ? 'eh-mode-btn--active' : ''}" data-eh-postcard-format="story">
                            <strong>📱 Story 9:16</strong>
                            <span>1080 × 1920 · IG / FB Stories</span>
                        </button>
                        <button type="button" class="eh-mode-btn ${fmt === 'square' ? 'eh-mode-btn--active' : ''}" data-eh-postcard-format="square">
                            <strong>🟦 Square 1:1</strong>
                            <span>1080 × 1080 · Feed &amp; Chat</span>
                        </button>
                    </div>

                    <div class="eh-postcard-stage eh-postcard-stage--${fmt}">
                        ${previewHtml}
                    </div>

                    <div class="eh-summary-actions">
                        <button type="button" class="eh-btn-primary" data-eh-postcard-download="1" ${isComposing || !previewUrl ? 'disabled' : ''}>⬇️ Save Postcard PNG</button>
                        <button type="button" class="eh-btn-secondary" data-eh-postcard-share="1" ${isComposing || !previewUrl ? 'disabled' : ''}>📤 Share</button>
                    </div>

                    <p class="eh-mirror-pastoral">💛 Strictly opt-in &amp; private: postcards are never auto-posted anywhere and never include your email, phone, birthday, or private journal.</p>

                    ${this.buildPrivacyControlsCardHtml()}
                </div>
            </div>
        `;
    },

    downloadComposedPostcard() {
        const dataUrl = this.postcardState.composedDataUrl;
        if (!dataUrl) {
            this.showToast('Postcard is still rendering — please wait a moment.');
            return;
        }
        try {
            const link = document.createElement('a');
            link.href = dataUrl;
            link.download = this.postcardState.composedFilename || 'koinonia-postcard.png';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            this.audio.playSoftClick();
            this.showToast('📸 Postcard PNG saved to your device!');
        } catch (_err) {
            this.showToast('Could not download postcard right now.');
        }
    },

    async shareComposedPostcard() {
        const blob = this.postcardState.composedBlob;
        const filename = this.postcardState.composedFilename || 'koinonia-postcard.png';
        if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File === 'function') {
            try {
                const file = new File([blob], filename, { type: 'image/png' });
                if (typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] })) {
                    await navigator.share({
                        files: [file],
                        title: 'Koinonia · Fire of God Ministries',
                        text: 'A living 3D world that grows when you grow in real life — join us at fogmin.site!'
                    });
                    this.showToast('📤 Postcard shared!');
                    return;
                }
            } catch (err) {
                if (err && err.name === 'AbortError') return;
                // Fall back gracefully to PNG download below
            }
        }
        this.downloadComposedPostcard();
    },

    async fetchFellowshipCheers() {
        this.fellowshipState.loading = true;
        try {
            const res = await fetch('/api/koinonia/fellowship/cheers', {
                method: 'GET',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.fellowshipState.loaded = true;
                if (data.reactions && typeof data.reactions === 'object') {
                    this.fellowshipState.reactions = data.reactions;
                }
                if (data.presets && typeof data.presets === 'object') {
                    this.fellowshipState.presets = data.presets;
                }
                this.fellowshipState.receivedToday = Array.isArray(data.receivedToday) ? data.receivedToday : [];
                this.fellowshipState.sentTodayCount = Number(data.sentTodayCount) || 0;
                this.fellowshipState.dailyLimit = Number(data.dailyLimit) || 10;
                this.fellowshipState.remainingToday = Math.max(
                    0,
                    this.fellowshipState.dailyLimit - this.fellowshipState.sentTodayCount
                );
                this.fellowshipState.teammates = Array.isArray(data.teammates) ? data.teammates : [];
                if (!this.fellowshipState.selectedTeammateId && this.fellowshipState.teammates.length > 0) {
                    this.fellowshipState.selectedTeammateId = Number(this.fellowshipState.teammates[0].youth_id);
                }
                this.fellowshipState.errorMsg = '';
            }
        } catch (_err) {
            // Keep graceful offline fallback from cached state
        } finally {
            this.fellowshipState.loading = false;
            this.renderHUD();
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehFellowshipModal')) {
                this.renderFellowshipModal();
            }
        }
    },

    async openFellowshipModal(initialTab = 'cheers') {
        this.audio.playSoftClick();
        this.fellowshipState.tab = initialTab === 'blessings' ? 'blessings' : 'cheers';
        this.fellowshipState.errorMsg = '';
        this.renderFellowshipModal();
        await this.fetchFellowshipCheers();
    },

    async sendFellowshipCheer() {
        if (this.fellowshipState.sending) return;
        const targetId = Number(this.fellowshipState.selectedTeammateId);
        const reactionCode = String(this.fellowshipState.selectedReaction || 'clap');
        const presetKey = String(this.fellowshipState.selectedPreset || 'god_bless');
        if (!Number.isSafeInteger(targetId) || targetId <= 0) {
            this.fellowshipState.errorMsg = 'Please choose a teammate to encourage first.';
            this.renderFellowshipModal();
            return;
        }
        if (this.fellowshipState.remainingToday <= 0) {
            this.fellowshipState.errorMsg = `Daily limit reached (${this.fellowshipState.dailyLimit} encouragements/day).`;
            this.renderFellowshipModal();
            return;
        }

        const teammates = this.fellowshipState.teammates.length > 0
            ? this.fellowshipState.teammates
            : ((this.state && this.state.teammates) || []);
        const targetObj = teammates.find((t) => Number(t.youth_id) === targetId);
        const targetLabel = (targetObj && (targetObj.first_name || targetObj.display_name)) || 'your teammate';

        this.fellowshipState.sending = true;
        this.fellowshipState.errorMsg = '';
        this.renderFellowshipModal();

        // Celebratory golden ember burst on the 3D Island
        this.audio.playBlessingComet();
        this.spawnBlessingComet();
        this.spawnTreeBloomRing();

        try {
            const res = await fetch('/api/koinonia/fellowship/cheer', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({
                    to_youth_id: targetId,
                    reaction_code: reactionCode,
                    preset_key: presetKey
                })
            });
            const data = await res.json().catch(() => ({}));
            const emoji = this.fellowshipState.reactions[reactionCode] || '✨';
            const phrase = this.fellowshipState.presets[presetKey] || 'God bless!';

            if (res.status === 202 || data.queuedOffline || data.offlineQueued) {
                this.fellowshipState.sentTodayCount += 1;
                this.fellowshipState.remainingToday = Math.max(0, this.fellowshipState.dailyLimit - this.fellowshipState.sentTodayCount);
                this.showToast(`${emoji} "${phrase}" for ${targetLabel} saved offline — syncs automatically!`);
            } else if (res.ok && data && data.ok) {
                this.fellowshipState.sentTodayCount = Number(data.sentTodayCount) || (this.fellowshipState.sentTodayCount + 1);
                this.fellowshipState.remainingToday = Number(data.remainingToday ?? Math.max(0, this.fellowshipState.dailyLimit - this.fellowshipState.sentTodayCount));
                if (this.state && this.state.sanctuary && Number.isFinite(Number(data.communityWaterTotal))) {
                    this.state.sanctuary.community_water_total = Number(data.communityWaterTotal);
                    if (Number.isFinite(Number(data.treeStage))) {
                        this.state.sanctuary.tree_stage = Number(data.treeStage);
                        this.rebuildCommunityTree(Number(data.treeStage), true);
                    }
                }
                this.showToast(`${emoji} Sent "${phrase}" to ${targetLabel}! +5 Living Water & +5 Tree Water`);
            } else {
                this.fellowshipState.errorMsg = (data && data.error) || 'Could not send encouragement right now.';
            }
        } catch (_err) {
            this.fellowshipState.errorMsg = 'Unable to send encouragement right now — please try again.';
        } finally {
            this.fellowshipState.sending = false;
            this.renderHUD();
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehFellowshipModal')) {
                this.renderFellowshipModal();
            }
        }
    },

    renderFellowshipModal() {
        if (!this.sheetEl || !this.state) return;
        const fs = this.fellowshipState;
        const activeTab = fs.tab === 'blessings' ? 'blessings' : 'cheers';
        const blessings = this.state.blessings || { receivedToday: [], sentCountToday: 0, remainingToday: 3, dailyCap: 3 };
        const remainingBlessings = Number(blessings.remainingToday ?? 0);

        const cheerTeammates = fs.teammates.length > 0
            ? fs.teammates
            : (Array.isArray(this.state.teammates) ? this.state.teammates : []);

        if (!fs.selectedTeammateId && cheerTeammates.length > 0) {
            fs.selectedTeammateId = Number(cheerTeammates[0].youth_id);
        }

        const reactionsEntries = Object.entries(fs.reactions || {});
        const presetsEntries = Object.entries(fs.presets || {});

        let tabBodyHtml = '';
        if (activeTab === 'cheers') {
            const errHtml = fs.errorMsg
                ? `<div class="eh-coop-error" role="alert">${escapeHtml(fs.errorMsg)}</div>`
                : '';

            const teammatePillsHtml = cheerTeammates.length > 0
                ? `<div class="eh-fellowship-teammates">
                        ${cheerTeammates.map((tm) => {
                            const id = Number(tm.youth_id);
                            const isSel = Number(fs.selectedTeammateId) === id;
                            const label = escapeHtml(tm.first_name || tm.display_name || 'Teammate');
                            return `<button type="button" class="eh-teammate-pill ${isSel ? 'eh-teammate-pill--active' : ''}" data-eh-cheer-teammate="${id}"><span>${label}</span><small>Lv.${Number(tm.lantern_level) || 1}</small></button>`;
                        }).join('')}
                   </div>`
                : `<div class="eh-mirror-muted">Connect online once to load community teammates you can encourage.</div>`;

            const reactionsHtml = reactionsEntries.map(([code, emoji]) => {
                const isSel = fs.selectedReaction === code;
                return `<button type="button" class="eh-reaction-btn ${isSel ? 'eh-reaction-btn--active' : ''}" data-eh-cheer-reaction="${escapeHtml(code)}" aria-pressed="${isSel ? 'true' : 'false'}" title="${escapeHtml(code)}">${escapeHtml(emoji)}</button>`;
            }).join('');

            const presetsHtml = presetsEntries.map(([key, phrase]) => {
                const isSel = fs.selectedPreset === key;
                return `<button type="button" class="eh-preset-btn ${isSel ? 'eh-preset-btn--active' : ''}" data-eh-cheer-preset="${escapeHtml(key)}" aria-pressed="${isSel ? 'true' : 'false'}">${escapeHtml(phrase)}</button>`;
            }).join('');

            const receivedList = Array.isArray(fs.receivedToday) ? fs.receivedToday : [];
            const receivedCheersHtml = receivedList.length > 0
                ? `<div class="eh-cheers-feed">
                        ${receivedList.map((item) => {
                            const safeCode = Object.prototype.hasOwnProperty.call(fs.reactions, item.reaction_code)
                                ? item.reaction_code
                                : 'clap';
                            const safeKey = Object.prototype.hasOwnProperty.call(fs.presets, item.preset_key)
                                ? item.preset_key
                                : 'god_bless';
                            const emoji = fs.reactions[safeCode] || '✨';
                            const phrase = fs.presets[safeKey] || 'God bless!';
                            const senderName = escapeHtml(item.from_first_name || item.from_display_name || 'A FOG Friend');
                            return `
                                <div class="eh-cheer-feed-row">
                                    <span class="eh-cheer-feed-row__emoji" aria-hidden="true">${escapeHtml(emoji)}</span>
                                    <div class="eh-cheer-feed-row__body">
                                        <strong>${senderName}</strong>
                                        <span>${escapeHtml(phrase)}</span>
                                    </div>
                                    <span class="eh-mirror-pill">+5 💧</span>
                                </div>
                            `;
                        }).join('')}
                   </div>`
                : `<p class="eh-mirror-muted">No encouragements received yet today — send one to brighten someone’s island!</p>`;

            const sendDisabled = fs.sending || fs.remainingToday <= 0 || !fs.selectedTeammateId || cheerTeammates.length === 0;
            const previewEmoji = fs.reactions[fs.selectedReaction] || '👏';
            const previewPhrase = fs.presets[fs.selectedPreset] || 'God bless!';

            tabBodyHtml = `
                ${errHtml}
                <div class="eh-blessings-note">
                    🛡️ <strong>Youth-Safe Preset Fellowship:</strong> Pick a teammate, a reaction, and an approved encouragement phrase — sends <strong>+5 Living Water</strong> to them &amp; <strong>+5 Community Tree Water</strong> (zero free-text messaging).
                </div>

                <div class="eh-mirror-card">
                    <div class="eh-mirror-card__head">
                        <h4>1. Choose a Teammate</h4>
                        <span class="eh-mirror-pill">${fs.remainingToday} / ${fs.dailyLimit} left today</span>
                    </div>
                    ${teammatePillsHtml}
                </div>

                <div class="eh-mirror-card">
                    <div class="eh-mirror-card__head">
                        <h4>2. Pick a Reaction</h4>
                    </div>
                    <div class="eh-reaction-grid" role="group" aria-label="Preset reactions">
                        ${reactionsHtml}
                    </div>
                </div>

                <div class="eh-mirror-card">
                    <div class="eh-mirror-card__head">
                        <h4>3. Pick an Encouragement Phrase</h4>
                    </div>
                    <div class="eh-preset-grid" role="group" aria-label="Approved preset phrases">
                        ${presetsHtml}
                    </div>
                </div>

                <button type="button" class="eh-btn-primary eh-fellowship-send-btn" data-eh-send-cheer="1" ${sendDisabled ? 'disabled' : ''}>
                    ${fs.sending ? 'Sending Encouragement…' : `${escapeHtml(previewEmoji)} Send Encouragement — "${escapeHtml(previewPhrase)}"`}
                </button>

                <div class="eh-mirror-card">
                    <div class="eh-mirror-card__head">
                        <h4>💛 Received Today (${receivedList.length})</h4>
                    </div>
                    ${receivedCheersHtml}
                </div>
            `;
        } else {
            const teammates = Array.isArray(this.state.teammates) ? this.state.teammates : [];
            const received = Array.isArray(blessings.receivedToday) ? blessings.receivedToday : [];
            const receivedHtml = received.length > 0
                ? `<div class="eh-blessings-note">💛 Received today: ${received.map((b) => `<strong>${escapeHtml(b.from_first_name || b.from_display_name)}</strong>`).join(', ')} sent you Living Water!</div>`
                : `<div class="eh-blessings-note">✨ Sending a Spark Blessing gives your teammate <strong>+10 Living Water</strong>, gives you <strong>+5 Ember Sparks</strong>, and grows the shared Community Tree by <strong>+10</strong>!</div>`;

            const listHtml = teammates.length > 0
                ? teammates.map((tm) => {
                    const name = escapeHtml(tm.display_name || tm.full_name || 'Teammate');
                    const initial = escapeHtml((tm.first_name || tm.display_name || 'T').charAt(0).toUpperCase());
                    const disabled = tm.blessed_today || remainingBlessings <= 0;
                    const btnText = tm.blessed_today ? '✓ Blessed' : (remainingBlessings <= 0 ? 'Cap Reached' : '✨ Send Spark');
                    return `
                        <div class="eh-list-item">
                            <div class="eh-list-item__left">
                                <span class="eh-avatar-badge" aria-hidden="true">${initial}</span>
                                <div style="min-width:0;">
                                    <div class="eh-list-item__name">${name}</div>
                                    <div class="eh-list-item__meta">🏮 Lantern Lv.${Number(tm.lantern_level) || 1} · 🔥 ${Number(tm.streak_days) || 0}d streak</div>
                                </div>
                            </div>
                            <button type="button" class="eh-btn-spark" data-ember-haven-action="send-blessing" data-to-youth-id="${Number(tm.youth_id)}" data-to-name="${name}" ${disabled ? 'disabled' : ''}>${btnText}</button>
                        </div>
                    `;
                }).join('')
                : `<div class="eh-list-item"><div class="eh-list-item__meta">No teammates loaded yet — connect online once to refresh your community list.</div></div>`;

            tabBodyHtml = `${receivedHtml}${listHtml}`;
        }

        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;
        this.sheetEl.innerHTML = `
            <div id="ehFellowshipModal" class="eh-sheet eh-sheet--wide" role="dialog" aria-modal="true" aria-label="Encourage a Teammate">
                <div class="eh-sheet__head">
                    <div>
                        <div class="eh-brand-pill__micro">KOINONIA · SAFE FELLOWSHIP</div>
                        <h3>✨ Encourage a Teammate</h3>
                        <p>${fs.remainingToday} of ${fs.dailyLimit} Preset Cheers · ${remainingBlessings} of ${Number(blessings.dailyCap) || 3} Spark Blessings left today</p>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body">
                    <div class="eh-leader-tabs" role="tablist" aria-label="Encouragement mode">
                        <button type="button" class="eh-leader-tab ${activeTab === 'cheers' ? 'eh-leader-tab--active' : ''}" data-eh-fellowship-tab="cheers" role="tab" aria-selected="${activeTab === 'cheers' ? 'true' : 'false'}">🙌 Preset Cheers (${fs.remainingToday}/${fs.dailyLimit})</button>
                        <button type="button" class="eh-leader-tab ${activeTab === 'blessings' ? 'eh-leader-tab--active' : ''}" data-eh-fellowship-tab="blessings" role="tab" aria-selected="${activeTab === 'blessings' ? 'true' : 'false'}">✨ Spark Blessings (${remainingBlessings}/${Number(blessings.dailyCap) || 3})</button>
                    </div>
                    ${tabBodyHtml}
                </div>
            </div>
        `;
    },

    renderBlessingsSheet() {
        this.fellowshipState.tab = 'blessings';
        this.renderFellowshipModal();
    },

    renderLeaderboardSheet() {
        if (!this.sheetEl || !this.state) return;
        const rows = Array.isArray(this.state.leaderboard) ? this.state.leaderboard : [];
        const sanctuary = this.state.sanctuary || {};
        const listHtml = rows.length > 0
            ? rows.map((row) => {
                const name = escapeHtml(row.display_name || row.full_name || 'FOG Guardian');
                return `
                    <div class="eh-list-item">
                        <div class="eh-list-item__left">
                            <span class="eh-avatar-badge">#${Number(row.rank) || 1}</span>
                            <div style="min-width:0;">
                                <div class="eh-list-item__name">${name}</div>
                                <div class="eh-list-item__meta">🐑 ${Number(row.total_rescued) || 0} rescued · 🔥 ${Number(row.streak_days) || 0}d streak · 🏮 Lv.${Number(row.lantern_level) || 1}</div>
                            </div>
                        </div>
                        <span class="eh-arcade-hero__pill">✨ ${Number(row.ember_sparks) || 0}</span>
                    </div>
                `;
            }).join('')
            : `<div class="eh-list-item"><div class="eh-list-item__meta">Be the first Sanctuary Guardian on the board today!</div></div>`;

        this.sheetEl.className = 'eh-sheet-backdrop';
        this.sheetEl.hidden = false;
        this.sheetEl.innerHTML = `
            <div class="eh-sheet" role="dialog" aria-label="Sanctuary Guardians Leaderboard">
                <div class="eh-sheet__head">
                    <div>
                        <h3>🏆 Sanctuary Guardians</h3>
                        <p>Community Rescued: ${Number(sanctuary.total_rescued) || 0} · Shared Water: ${Number(sanctuary.community_water_total) || 0}</p>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body">
                    ${listHtml}
                </div>
            </div>
        `;
    },

    renderRescueSummarySheet({ loading, allRescued, rescuedCount, beaconsLit, result, isCoop = false, roomCode = '' }) {
        if (!this.sheetEl) return;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;

        if (loading) {
            this.sheetEl.innerHTML = `
                <div class="eh-sheet" role="dialog" aria-label="Mission Complete">
                    <div class="eh-sheet__head">
                        <div class="eh-sheet__title-wrap">
                            <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo eh-brand-logo--sm">
                            <div>
                                <div class="eh-brand-pill__micro">FOG PORTAL · EMBER HAVEN 3D</div>
                                <h3>${allRescued ? '🌟 All Travelers Rescued!' : '🔥 Lantern Run Complete'}</h3>
                                <p>${isCoop ? `Syncing Co-Op Room ${escapeHtml(roomCode)} rewards…` : 'Recording your rescue run with Ember Haven…'}</p>
                            </div>
                        </div>
                    </div>
                    <div class="eh-sheet__body">
                        <div class="eh-summary-grid">
                            <div class="eh-summary-stat"><span>Rescued</span><strong>🐑 ${Number(rescuedCount) || 0} / ${TOTAL_TRAVELERS}</strong></div>
                            <div class="eh-summary-stat"><span>Beacons Lit</span><strong>🔥 ${Number(beaconsLit) || 0} / ${TOTAL_BEACONS}</strong></div>
                        </div>
                    </div>
                </div>
            `;
            return;
        }

        const r = result || {};
        const upgradeBanner = r.lanternUpgraded
            ? `<div class="eh-blessings-note">🏮 <strong>Lantern Upgraded to Level ${Number(r.lanternLevel) || 2}!</strong> Your light reaches even farther through the twilight mist.</div>`
            : '';
        const coopBonusBanner = r.teamworkBonusApplied
            ? `<div class="eh-blessings-note">🤝 <strong>Co-Op Teamwork Bonus (+20%)!</strong> ${Number(r.teamSize) || 2} Fire Circle guardians cleared Room ${escapeHtml(r.roomCode || roomCode)} together!</div>`
            : '';

        const primaryCtaHtml = isCoop
            ? `<button type="button" class="eh-btn-primary" data-ember-haven-action="play-coop-again">🤝 New Co-Op Room</button>`
            : `<button type="button" class="eh-btn-primary" data-ember-haven-action="play-again">🔥 Play Again</button>`;

        this.sheetEl.innerHTML = `
            <div class="eh-sheet" role="dialog" aria-label="Rescue Summary">
                <div class="eh-sheet__head">
                    <div class="eh-sheet__title-wrap">
                        <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo">
                        <div>
                            <div class="eh-brand-pill__micro">FOG PORTAL · ${isCoop ? 'CO-OP VICTORY' : 'MISSION COMPLETE'}</div>
                            <h3>${allRescued ? '🌟 Valley Cleared — Victory!' : (isCoop ? '🤝 Co-Op Lantern Rescue Complete' : '🔥 Daily Lantern Rescue Complete')}</h3>
                            <p>${isCoop ? `Room ${escapeHtml(r.roomCode || roomCode)} · Seed: ${escapeHtml((this.rescueCtx && this.rescueCtx.dailySeed) || '')}` : `Seed: ${escapeHtml((this.rescueCtx && this.rescueCtx.dailySeed) || '')}`}</p>
                        </div>
                    </div>
                </div>
                <div class="eh-sheet__body">
                    <div class="eh-summary-grid">
                        <div class="eh-summary-stat"><span>Rescued</span><strong>🐑 ${Number(r.rescuedCount) || 0} / ${TOTAL_TRAVELERS}</strong></div>
                        <div class="eh-summary-stat"><span>Beacons Lit</span><strong>🔥 ${Number(r.beaconsLit) || 0} / ${TOTAL_BEACONS}</strong></div>
                        <div class="eh-summary-stat eh-summary-stat--accent"><span>Mission Score</span><strong>${Number(r.score) || 0}</strong></div>
                        <div class="eh-summary-stat eh-summary-stat--accent"><span>Life Points</span><strong>${r.queuedOffline ? 'Queued' : `+${Number(r.lifePointsAwarded) || 0} LP`}</strong></div>
                        <div class="eh-summary-stat"><span>Ember Sparks</span><strong>✨ +${Number(r.sparksEarned) || 0}</strong></div>
                        <div class="eh-summary-stat"><span>Living Water</span><strong>💧 +${Number(r.waterEarned) || 0}</strong></div>
                    </div>
                    ${coopBonusBanner}
                    ${upgradeBanner}
                    <div class="eh-blessings-note">${escapeHtml(r.statusMessage || '')}</div>
                    <div class="eh-summary-actions">
                        ${primaryCtaHtml}
                        <button type="button" class="eh-btn-secondary" data-ember-haven-action="return-sanctuary">🏝 Return to Sanctuary</button>
                    </div>
                </div>
            </div>
        `;
    },

    closeSheet() {
        if (!this.sheetEl) return;
        const wasCoopLobby = Boolean(this.sheetEl.querySelector('#ehCoopModal'));
        this.sheetEl.hidden = true;
        this.sheetEl.innerHTML = '';
        if (wasCoopLobby && this.mode === 'sanctuary' && this.coopState.room && this.coopState.room.status === 'lobby') {
            this.leaveCoopRoom(true);
        }
    },

    showToast(message, dark = false) {
        if (!this.hudEl) return;
        const region = this.hudEl.querySelector('[data-eh-toast-region]');
        if (!region) return;
        region.innerHTML = `<div class="eh-toast ${dark ? 'eh-toast--dark' : ''}">${escapeHtml(message)}</div>`;
        if (this.toastTimer) clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => {
            if (region) region.innerHTML = '';
            this.toastTimer = null;
        }, 3600);
    },

    // ========================================================================
    // Animation Loop (Pauses automatically on document.hidden)
    // ========================================================================
    startLoop() {
        this.stopLoop();
        this.lastFrameMs = performance.now();
        const tick = (nowMs) => {
            if (!this.isOpenFlag || this.pausedByVisibility) {
                this.rafId = null;
                return;
            }
            const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
            this.lastFrameMs = nowMs;
            this.elapsedSec += dt;

            if (this.mode === 'sanctuary') {
                this.updateSanctuaryScene(dt, this.elapsedSec);
            } else if (this.mode === 'rescue') {
                this.updateRescueScene(dt, this.elapsedSec);
            } else if (this.mode === 'chapter') {
                this.updateChapterScene(dt, this.elapsedSec);
            }

            if (this.renderer && this.scene && this.camera) {
                this.renderer.render(this.scene, this.camera);
            }
            this.rafId = window.requestAnimationFrame(tick);
        };
        this.rafId = window.requestAnimationFrame(tick);
    },

    stopLoop() {
        if (this.rafId !== null) {
            window.cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    },

    // ========================================================================
    // 100% Delegated Input & Lifecycle Listeners
    // ========================================================================
    bindGlobalListeners() {
        this.unbindGlobalListeners();

        const handleResize = () => {
            if (!this.renderer || !this.camera) return;
            const w = window.innerWidth;
            const h = Math.max(1, window.innerHeight);
            this.camera.aspect = w / h;
            this.camera.updateProjectionMatrix();
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            this.renderer.setSize(w, h);
        };

        const handleVisibilityChange = () => {
            this.pausedByVisibility = Boolean(document.hidden);
            if (this.pausedByVisibility) {
                this.stopLoop();
                this.stopPresenceHeartbeat();
                this.stopPlaytimeHeartbeat();
            } else if (this.isOpenFlag) {
                if (this.webglAvailable) this.startLoop();
                if (this.mode === 'sanctuary') this.startPresenceHeartbeat();
                this.startPlaytimeHeartbeat();
            }
        };

        const handleKeyDown = (e) => {
            if (!this.isOpenFlag) return;
            if (e.code === 'Escape') {
                if (this.briefingEl && !this.briefingEl.hidden) {
                    this.closeBriefingModal(true);
                    return;
                }
                if (this.sheetEl && !this.sheetEl.hidden) {
                    const isBlockingSummary = (this.mode === 'rescue' && this.rescueCtx && this.rescueCtx.finished)
                        || (this.mode === 'chapter' && this.chapterCtx && this.chapterCtx.finished);
                    if (!isBlockingSummary) {
                        this.closeSheet();
                    }
                } else if (this.mode === 'rescue' || this.mode === 'chapter') {
                    this.returnToSanctuary();
                } else {
                    this.close();
                }
                return;
            }
            if (e.key === 'Enter' && e.target && e.target.id === 'ehCoopCodeInput') {
                e.preventDefault();
                void this.joinCoopRoom(e.target.value);
                return;
            }
            if ((this.mode === 'rescue' || this.mode === 'chapter') && (!this.briefingEl || this.briefingEl.hidden)) {
                if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
                    this.inputState.keys.add(e.code);
                    e.preventDefault();
                } else if (e.code === 'Space') {
                    e.preventDefault();
                    if (this.mode === 'chapter') {
                        this.triggerChapterAction();
                    } else {
                        this.triggerFlamePulse();
                    }
                }
            }
        };

        const handleKeyUp = (e) => {
            this.inputState.keys.delete(e.code);
        };

        const handleOverlayClick = (e) => {
            const target = e.target;
            if (target && typeof target.closest === 'function') {
                if (target.closest('[data-eh-close-briefing]')) {
                    this.closeBriefingModal(true);
                    return;
                }
                if (target.closest('[data-eh-coop-create]')) {
                    void this.createCoopRoom();
                    return;
                }
                if (target.closest('[data-eh-coop-create-ch8]')) {
                    void this.createCoopRoom({ chapterSession: 8 });
                    return;
                }
                if (target.closest('[data-eh-coop-join]')) {
                    const input = this.sheetEl && this.sheetEl.querySelector('#ehCoopCodeInput');
                    void this.joinCoopRoom(input ? input.value : '');
                    return;
                }
                if (target.closest('[data-eh-coop-copy]')) {
                    this.copyCoopRoomCode();
                    return;
                }
                if (target.closest('[data-eh-coop-start]')) {
                    void this.startCoopRoom();
                    return;
                }
                if (target.closest('[data-eh-coop-leave]')) {
                    this.leaveCoopRoom(false);
                    return;
                }
                const selectCard = target.closest('[data-eh-campaign-select]');
                if (selectCard && !selectCard.disabled) {
                    this.audio.playSoftClick();
                    this.campaignState.selectedSession = Number(selectCard.getAttribute('data-eh-campaign-select'));
                    this.renderCampaignModal();
                    return;
                }
                if (target.closest('[data-eh-campaign-back]')) {
                    this.audio.playSoftClick();
                    this.campaignState.selectedSession = null;
                    this.renderCampaignModal();
                    return;
                }
                const modeBtn = target.closest('[data-eh-campaign-mode]');
                if (modeBtn) {
                    this.audio.playSoftClick();
                    this.campaignState.selectedPlayMode = modeBtn.getAttribute('data-eh-campaign-mode') === 'after' ? 'after' : 'before';
                    this.renderCampaignModal();
                    return;
                }
                const playBtn = target.closest('[data-eh-campaign-play]');
                if (playBtn) {
                    const sessionNum = Number(playBtn.getAttribute('data-eh-campaign-play'));
                    this.enterChapterStage(sessionNum, this.campaignState.selectedPlayMode);
                    return;
                }
                const nextBtn = target.closest('[data-eh-campaign-next]');
                if (nextBtn) {
                    const nextNum = Number(nextBtn.getAttribute('data-eh-campaign-next'));
                    void this.openCampaignModal(nextNum);
                    return;
                }
                if (target.closest('[data-eh-campaign-toggle-open]')) {
                    const nextOpen = !Boolean(this.campaignState.settings && this.campaignState.settings.openAll);
                    void this.updateCampaignPacing({ openAll: nextOpen });
                    return;
                }
                const leaderTabBtn = target.closest('[data-eh-leader-tab]');
                if (leaderTabBtn) {
                    this.audio.playSoftClick();
                    this.leaderTab = leaderTabBtn.getAttribute('data-eh-leader-tab') || 'pacing';
                    this.renderCampaignModal();
                    if (this.leaderTab === 'places') {
                        void this.fetchPlacesData({ includeInactive: true });
                    }
                    return;
                }
                const togglePlaceBtn = target.closest('[data-eh-toggle-place-active]');
                if (togglePlaceBtn) {
                    this.audio.playSoftClick();
                    const pId = Number(togglePlaceBtn.getAttribute('data-eh-toggle-place-active'));
                    const nextAct = togglePlaceBtn.getAttribute('data-eh-place-next-active') === '1';
                    void this.togglePlaceActive(pId, nextAct);
                    return;
                }
                if (target.closest('[data-eh-toggle-status]')) {
                    this.toggleStatusPopover();
                    return;
                }
                if (target.closest('[data-eh-open-share]')) {
                    this.closeHudPopovers(false);
                    void this.openShareModal();
                    return;
                }
                if (target.closest('[data-eh-open-briefing]')) {
                    this.closeHudPopovers(false);
                    this.openBriefingModal();
                    return;
                }
                if (target.closest('[data-eh-toggle-view-mode]')) {
                    this.toggleHudViewMode();
                    return;
                }
                if (target.closest('[data-eh-toggle-audio]')) {
                    this.audio.toggleMute();
                    this.renderHUD();
                    return;
                }
                if (target.closest('[data-eh-close]')) {
                    this.close();
                    return;
                }
                if (target.closest('[data-eh-toggle-dock]')) {
                    this.toggleDockExpanded();
                    return;
                }
                if (target.closest('[data-eh-toggle-map]')) {
                    this.toggleMapStrip();
                    return;
                }
                if (target.closest('[data-eh-toggle-actions]')) {
                    this.toggleActionsPopover();
                    return;
                }
                if (target.closest('[data-eh-district-overview]')) {
                    this.audio.playSoftClick();
                    this.focusDistrict(null);
                    return;
                }
                const districtChip = target.closest('[data-eh-district-chip]');
                if (districtChip) {
                    const slug = districtChip.getAttribute('data-eh-district-chip');
                    if (slug) {
                        this.walkToDistrictAndInspect(slug);
                    }
                    return;
                }
                if (target.closest('[data-eh-open-leader-screentime]')) {
                    this.audio.playSoftClick();
                    this.leaderTab = 'screentime';
                    void this.openCampaignModal(null);
                    return;
                }
                if (target.closest('[data-eh-toggle-external-form]')) {
                    this.audio.playSoftClick();
                    this.mirrorState.externalFormOpen = !this.mirrorState.externalFormOpen;
                    this.mirrorState.errorMsg = '';
                    this.renderMirrorModal();
                    return;
                }
                const jumpBtn = target.closest('[data-eh-portal-jump]');
                if (jumpBtn) {
                    this.audio.playSoftClick();
                    this.jumpToPortalTarget(jumpBtn.getAttribute('data-eh-portal-jump'));
                    return;
                }
                if (target.closest('[data-eh-campaign-copy-prompt]')) {
                    this.copyCampaignPromptToClipboard();
                    return;
                }
                if (target.closest('[data-eh-campaign-copy-celebration]')) {
                    this.copyCelebrationReflectionToClipboard();
                    return;
                }
                const fruitBtn = target.closest('[data-eh-fruit-pick]');
                if (fruitBtn) {
                    this.audio.playSoftClick();
                    this.campaignState.selectedFruitChoice = fruitBtn.getAttribute('data-eh-fruit-pick') || '';
                    if (this.campaignState.lastDebriefRenderArgs) {
                        this.renderChapterDebriefSheet(this.campaignState.lastDebriefRenderArgs);
                    }
                    return;
                }
                const postcardFmtBtn = target.closest('[data-eh-postcard-format]');
                if (postcardFmtBtn) {
                    const nextFmt = postcardFmtBtn.getAttribute('data-eh-postcard-format') === 'square' ? 'square' : 'story';
                    if (this.postcardState.format !== nextFmt) {
                        this.audio.playSoftClick();
                        this.postcardState.format = nextFmt;
                        void this.regeneratePostcardPreview();
                    }
                    return;
                }
                if (target.closest('[data-eh-postcard-download]')) {
                    this.downloadComposedPostcard();
                    return;
                }
                if (target.closest('[data-eh-postcard-share]')) {
                    void this.shareComposedPostcard();
                    return;
                }
                const fellowshipTabBtn = target.closest('[data-eh-fellowship-tab]');
                if (fellowshipTabBtn) {
                    this.audio.playSoftClick();
                    this.fellowshipState.tab = fellowshipTabBtn.getAttribute('data-eh-fellowship-tab') === 'blessings' ? 'blessings' : 'cheers';
                    this.renderFellowshipModal();
                    return;
                }
                const cheerTeammateBtn = target.closest('[data-eh-cheer-teammate]');
                if (cheerTeammateBtn) {
                    this.audio.playSoftClick();
                    this.fellowshipState.selectedTeammateId = Number(cheerTeammateBtn.getAttribute('data-eh-cheer-teammate'));
                    this.fellowshipState.errorMsg = '';
                    this.renderFellowshipModal();
                    return;
                }
                const cheerReactionBtn = target.closest('[data-eh-cheer-reaction]');
                if (cheerReactionBtn) {
                    this.audio.playSoftClick();
                    this.fellowshipState.selectedReaction = cheerReactionBtn.getAttribute('data-eh-cheer-reaction') || 'clap';
                    this.renderFellowshipModal();
                    return;
                }
                const cheerPresetBtn = target.closest('[data-eh-cheer-preset]');
                if (cheerPresetBtn) {
                    this.audio.playSoftClick();
                    this.fellowshipState.selectedPreset = cheerPresetBtn.getAttribute('data-eh-cheer-preset') || 'god_bless';
                    this.renderFellowshipModal();
                    return;
                }
                if (target.closest('[data-eh-send-cheer]')) {
                    void this.sendFellowshipCheer();
                    return;
                }
            }

            const actionEl = target && typeof target.closest === 'function'
                ? target.closest('[data-ember-haven-action]')
                : null;
            if (actionEl) {
                const action = actionEl.getAttribute('data-ember-haven-action');
                this.closeHudPopovers(false);
                if (action === 'close') {
                    this.close();
                } else if (action === 'water') {
                    void this.handleWaterAction();
                } else if (action === 'enter-rescue' || action === 'play-again') {
                    this.enterDailyRescue();
                } else if (action === 'open-coop') {
                    this.openCoopLobbyModal();
                } else if (action === 'open-campaign') {
                    void this.openCampaignModal(null);
                } else if (action === 'open-mirror') {
                    void this.openMirrorModal();
                } else if (action === 'open-share') {
                    void this.openShareModal();
                } else if (action === 'open-fellowship') {
                    void this.openFellowshipModal('cheers');
                } else if (action === 'play-coop-again') {
                    this.returnToSanctuary();
                    this.openCoopLobbyModal();
                } else if (action === 'open-briefing') {
                    this.openBriefingModal();
                } else if (action === 'return-sanctuary') {
                    this.returnToSanctuary();
                } else if (action === 'open-blessings') {
                    void this.openFellowshipModal('cheers');
                } else if (action === 'open-leaderboard') {
                    this.renderLeaderboardSheet();
                } else if (action === 'close-sheet') {
                    this.closeSheet();
                } else if (action === 'send-blessing') {
                    const toId = actionEl.getAttribute('data-to-youth-id');
                    const toName = actionEl.getAttribute('data-to-name') || 'Teammate';
                    void this.handleBlessTeammate(toId, toName);
                } else if (action === 'toggle-mute') {
                    this.audio.toggleMute();
                    this.renderHUD();
                } else if (action === 'flame-pulse') {
                    this.triggerFlamePulse();
                } else if (action === 'chapter-action') {
                    this.triggerChapterAction();
                }
                return;
            }
            if (target === this.briefingEl) {
                this.closeBriefingModal(true);
                return;
            }
            // Clicking backdrop outside sheet closes non-summary sheets
            const isBlockingSummary = (this.rescueCtx && this.rescueCtx.finished)
                || (this.chapterCtx && this.chapterCtx.finished);
            if (target === this.sheetEl && !isBlockingSummary) {
                this.closeSheet();
            }
        };

        const handleOverlayChange = (e) => {
            const target = e.target;
            if (target && target.id === 'ehCampaignUnlockSelect') {
                const selectedVal = Number(target.value);
                if (Number.isInteger(selectedVal) && selectedVal >= 1 && selectedVal <= 10) {
                    void this.updateCampaignPacing({ openAll: false, unlockedUpTo: selectedVal });
                }
                return;
            }
            if (target && typeof target.getAttribute === 'function') {
                const prefKey = target.getAttribute('data-eh-pref-toggle');
                if (prefKey === 'incognito_mode' || prefKey === 'share_first_name_only') {
                    void this.updatePreferenceFlag(prefKey, Boolean(target.checked));
                }
            }
        };

        const handleOverlaySubmit = (e) => {
            const form = e.target;
            if (!form || typeof form.matches !== 'function') return;
            if (form.matches('[data-eh-external-form]')) {
                e.preventDefault();
                void this.submitExternalActivityForm(form);
            } else if (form.matches('[data-eh-screentime-form]')) {
                e.preventDefault();
                void this.submitScreenTimeSettingsForm(form);
            } else if (form.matches('[data-eh-category-form]')) {
                e.preventDefault();
                void this.submitNewCategoryForm(form);
            } else if (form.matches('[data-eh-place-form]')) {
                e.preventDefault();
                void this.submitNewPlaceForm(form);
            }
        };

        const handleCanvasPointerDown = (e) => {
            if (!this.isOpenFlag || this.mode !== 'sanctuary') return;
            this.dismissSanctuaryHint();
            this.closeHudPopovers(true);
            this.orbitState.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (this.orbitState.activePointers.size === 2) {
                const pts = Array.from(this.orbitState.activePointers.values());
                this.orbitState.pinchStartDist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
                this.orbitState.pinchStartRadius = this.orbitState.targetRadius;
                this.orbitState.wasPinch = true;
                this.orbitState.dragging = false;
                this.orbitState.pointerId = null;
                return;
            }
            if (this.orbitState.activePointers.size === 1) {
                this.orbitState.dragging = true;
                this.orbitState.wasPinch = false;
                this.orbitState.pointerId = e.pointerId;
                this.orbitState.startX = e.clientX;
                this.orbitState.startY = e.clientY;
                this.orbitState.lastX = e.clientX;
                this.orbitState.lastY = e.clientY;
                this.orbitState.movedDist = 0;
            }
        };

        const handleCanvasWheel = (e) => {
            if (!this.isOpenFlag || this.mode !== 'sanctuary') return;
            if (this.sheetEl && !this.sheetEl.hidden) return;
            e.preventDefault();
            const delta = Math.sign(e.deltaY || 0) * Math.min(3.5, Math.abs(e.deltaY || 0) * 0.02 + 1.2);
            this.orbitState.targetRadius = Math.max(
                CAMERA_MIN_RADIUS,
                Math.min(CAMERA_MAX_RADIUS, this.orbitState.targetRadius + delta)
            );
        };

        const handlePointerMove = (e) => {
            if (!this.isOpenFlag) return;
            if (this.mode === 'sanctuary' && this.orbitState.activePointers.has(e.pointerId)) {
                this.orbitState.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
                if (this.orbitState.activePointers.size >= 2) {
                    const pts = Array.from(this.orbitState.activePointers.values());
                    const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
                    const scale = this.orbitState.pinchStartDist / dist;
                    this.orbitState.targetRadius = Math.max(
                        CAMERA_MIN_RADIUS,
                        Math.min(CAMERA_MAX_RADIUS, this.orbitState.pinchStartRadius * scale)
                    );
                    return;
                }
            }
            if (this.mode === 'sanctuary' && this.orbitState.dragging && e.pointerId === this.orbitState.pointerId) {
                const dx = e.clientX - this.orbitState.lastX;
                const dy = e.clientY - this.orbitState.lastY;
                this.orbitState.lastX = e.clientX;
                this.orbitState.lastY = e.clientY;
                this.orbitState.movedDist += Math.hypot(dx, dy);
                this.orbitState.targetAzimuth -= dx * 0.0085;
                this.orbitState.targetElevation = Math.max(0.18, Math.min(1.14, this.orbitState.targetElevation + dy * 0.005));
                return;
            }
            if ((this.mode === 'rescue' || this.mode === 'chapter') && this.inputState.joyPointerId === e.pointerId) {
                const dx = e.clientX - this.inputState.joyOriginX;
                const dy = e.clientY - this.inputState.joyOriginY;
                const maxR = 42;
                const dist = Math.hypot(dx, dy);
                const clamped = Math.min(dist, maxR);
                const nx = dist > 0.001 ? (dx / dist) * (clamped / maxR) : 0;
                const ny = dist > 0.001 ? (dy / dist) * (clamped / maxR) : 0;
                this.inputState.joyX = nx;
                this.inputState.joyY = ny;
                const knob = this.hudEl && this.hudEl.querySelector('[data-eh-joystick-knob]');
                if (knob) {
                    knob.style.transform = `translate3d(${(nx * maxR).toFixed(1)}px, ${(ny * maxR).toFixed(1)}px, 0)`;
                }
            }
        };

        const handlePointerUp = (e) => {
            if (this.orbitState.activePointers.has(e.pointerId)) {
                this.orbitState.activePointers.delete(e.pointerId);
            }
            if (this.mode === 'sanctuary' && this.orbitState.dragging && e.pointerId === this.orbitState.pointerId) {
                this.orbitState.dragging = false;
                this.orbitState.pointerId = null;
                // Clean short tap (not drag or pinch): raycast Campfire Gate -> 3D Landmarks -> Relics!
                if (!this.orbitState.wasPinch && this.orbitState.movedDist < 10 && this.sanctuaryCtx && this.camera && this.renderer) {
                    const rect = this.renderer.domElement.getBoundingClientRect();
                    const ndc = new THREE.Vector2(
                        ((e.clientX - rect.left) / rect.width) * 2 - 1,
                        -((e.clientY - rect.top) / rect.height) * 2 + 1
                    );
                    this.sanctuaryCtx.raycaster.setFromCamera(ndc, this.camera);
                    const gateHits = this.sanctuaryCtx.raycaster.intersectObject(this.sanctuaryCtx.gateGroup, true);
                    if (gateHits.length > 0) {
                        this.enterDailyRescue();
                    } else {
                        const landmarkHit = pickArchipelagoLandmark(
                            this.sanctuaryCtx.raycaster,
                            ndc,
                            this.camera,
                            this.sanctuaryCtx.worldCtx
                        );
                        if (landmarkHit && landmarkHit.slug) {
                            this.walkToDistrictAndInspect(landmarkHit.slug);
                        } else if (this.sanctuaryCtx.relicsMountGroup) {
                            const relicHits = this.sanctuaryCtx.raycaster.intersectObject(this.sanctuaryCtx.relicsMountGroup, true);
                            if (relicHits.length > 0) {
                                void this.openCampaignModal(null);
                            }
                        }
                    }
                }
            }
            if (this.orbitState.activePointers.size === 0) {
                this.orbitState.wasPinch = false;
            }
            if (this.inputState.joyPointerId === e.pointerId) {
                this.inputState.joyPointerId = null;
                this.inputState.joyX = 0;
                this.inputState.joyY = 0;
                const knob = this.hudEl && this.hudEl.querySelector('[data-eh-joystick-knob]');
                if (knob) {
                    knob.style.transform = 'translate3d(0, 0, 0)';
                }
            }
        };

        const handleHudPointerDown = (e) => {
            if (!this.isOpenFlag || (this.mode !== 'rescue' && this.mode !== 'chapter')) return;
            const joyZone = e.target && typeof e.target.closest === 'function'
                ? e.target.closest('[data-eh-joystick]')
                : null;
            if (!joyZone) return;
            e.preventDefault();
            const rect = joyZone.getBoundingClientRect();
            this.inputState.joyPointerId = e.pointerId;
            this.inputState.joyOriginX = rect.left + rect.width / 2;
            this.inputState.joyOriginY = rect.top + rect.height / 2;
            handlePointerMove(e);
        };

        window.addEventListener('resize', handleResize);
        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        this.overlayEl.addEventListener('click', handleOverlayClick);
        this.overlayEl.addEventListener('change', handleOverlayChange);
        this.overlayEl.addEventListener('submit', handleOverlaySubmit);
        this.canvasHostEl.addEventListener('pointerdown', handleCanvasPointerDown);
        this.canvasHostEl.addEventListener('wheel', handleCanvasWheel, { passive: false });
        this.hudEl.addEventListener('pointerdown', handleHudPointerDown);
        window.addEventListener('pointermove', handlePointerMove);
        window.addEventListener('pointerup', handlePointerUp);
        window.addEventListener('pointercancel', handlePointerUp);

        this.boundHandlers = {
            handleResize,
            handleVisibilityChange,
            handleKeyDown,
            handleKeyUp,
            handleOverlayClick,
            handleOverlayChange,
            handleOverlaySubmit,
            handleCanvasPointerDown,
            handleCanvasWheel,
            handleHudPointerDown,
            handlePointerMove,
            handlePointerUp
        };
    },

    unbindGlobalListeners() {
        if (!this.boundHandlers) return;
        const h = this.boundHandlers;
        window.removeEventListener('resize', h.handleResize);
        document.removeEventListener('visibilitychange', h.handleVisibilityChange);
        window.removeEventListener('keydown', h.handleKeyDown);
        window.removeEventListener('keyup', h.handleKeyUp);
        if (this.overlayEl) {
            this.overlayEl.removeEventListener('click', h.handleOverlayClick);
            this.overlayEl.removeEventListener('change', h.handleOverlayChange);
            this.overlayEl.removeEventListener('submit', h.handleOverlaySubmit);
        }
        if (this.canvasHostEl) {
            this.canvasHostEl.removeEventListener('pointerdown', h.handleCanvasPointerDown);
            this.canvasHostEl.removeEventListener('wheel', h.handleCanvasWheel);
        }
        if (this.hudEl) this.hudEl.removeEventListener('pointerdown', h.handleHudPointerDown);
        window.removeEventListener('pointermove', h.handlePointerMove);
        window.removeEventListener('pointerup', h.handlePointerUp);
        window.removeEventListener('pointercancel', h.handlePointerUp);
        this.boundHandlers = null;
    }
};

// Public API on window (Triple alias for zero-downtime backward compatibility)
const KoinoniaPublicApi = {
    open: () => EmberHavenEngine.open(),
    close: () => EmberHavenEngine.close(),
    isOpen: () => EmberHavenEngine.isOpen()
};
window.Koinonia = KoinoniaPublicApi;
window.Koinonia3D = KoinoniaPublicApi;
window.EmberHaven3D = KoinoniaPublicApi;

// 100% Delegated Launch Trigger (works online & offline)
document.addEventListener('click', (event) => {
    const trigger = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('[data-launch-ember-haven], [data-launch-koinonia-3d], [data-launch-koinonia]')
        : null;
    if (!trigger) return;
    event.preventDefault();
    void EmberHavenEngine.open();
});
