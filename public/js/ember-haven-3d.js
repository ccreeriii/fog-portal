/* ==========================================================================
   FOG Portal v170 — Koinonia (Living Community Island & Alpha Youth Companion)
   Expanded Open-Map 3D Archipelago (8 Core Districts + Dynamic Custom Landmarks),
   Stylized Burning Bush Centerpiece & 12-Seat Apostles Campfire Circle (0–11),
   Dedicated Settings Gear Hub (Matthew 6 Incognito, Controls, Audio, Eco Graphics),
   Free-Roam Character Movement (Thumbstick, WASD/Arrows, Tap-to-Walk & Seat Picking),
   Proximity & Tap-to-Greet Youth-Safe Preset Fellowship,
   Throttled Live Presence & 40+ Smart Crowd Scaling (12 Inner + InstancedMesh Outer Ring),
   Animated Bridge-Aware Character Walk-to-Landmark Exploration,
   Real-Life Community Mirror Engine, Role/Committee 3D Visual Accessories,
   1-Tap Shareable Island Postcards (Story 9:16 & Square 1:1),
   Alpha Youth 10-Session Companion & Dedicated Alpha Youth Day Amphitheater,
   Healthy Screen-Time Guardrails & Starry Rest Mode,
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
} from './ember-haven-chapters.js?v=234';
import {
    DEFAULT_ARCHIPELAGO_PLACES,
    PUBLIC_GENERAL_DISTRICTS,
    getDistrictChipLabel,
    createArchipelagoWorld,
    mountTorchLabsGlbOverrides,
    syncArchipelagoLandmarks,
    updateArchipelagoWorld,
    pickArchipelagoLandmark,
    flyCameraToPlace,
    updateArchipelagoCamera,
    CAMERA_MIN_RADIUS,
    CAMERA_MAX_RADIUS,
    ISLAND_WALK_RADIUS,
    formatAvatarFirstName,
    buildBurningBushCenterpiece,
    buildCampfireSeatingCircle,
    CAMPFIRE_SEAT_COUNT,
    pickCampfireSeat,
    createPilgrimAvatar,
    createReactionFloatSprite,
    createPlayerWalkerController,
    previewLocalAvatar,
    setAvatarPreviewYawOffset,
    startWalkToPlace,
    startWalkToSeat,
    startWalkToPoint,
    stepFreeRoamWalker,
    createOuterCrowdManager,
    updatePlayerWalk
} from './koinonia-world-map.js?v=234';
import {
    loadTorchLabsLandmark
} from './koinonia-glb-loader.js?v=234';
import {
    composeKoinoniaPostcard
} from './koinonia-postcard.js?v=234';
import {
    KoinoniaSports
} from './koinonia-sports.js?v=234';
import {
    KoinoniaStoryRescue
} from './koinonia-story-rescue.js?v=234';
import {
    KoinoniaObbyCore,
    formatSpeedrunMs
} from './koinonia-obby-core.js?v=234';
import {
    KoinoniaAlphaSession1
} from './koinonia-alpha-session1.js?v=234';
import {
    KoinoniaAlphaSession2
} from './koinonia-alpha-session2.js?v=234';
import {
    buildScenicHorizonBackdrop
} from './koinonia-scenic-horizon.js?v=234';
import {
    KoinoniaAlphaHub
} from './koinonia-alpha-hub.js?v=234';
import { KoinoniaMobileControls } from './koinonia-mobile-controls.js?v=234';
import { KoinoniaSummitTrials } from './koinonia-summit-trials.js?v=234';
import { createMainMapCameraRig, stepAvatarHeading } from './koinonia-main-map-rig.js?v=234';

const TREE_STAGE_THRESHOLDS = [0, 100, 300, 600, 1000, 1600, 2500];

function resolveMobileControls() {
    if (typeof KoinoniaMobileControls !== 'undefined' && KoinoniaMobileControls) return KoinoniaMobileControls;
    if (typeof window !== 'undefined' && window.KoinoniaMobileControls) return window.KoinoniaMobileControls;
    return null;
}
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
const UI_PREFS_STORAGE_KEY = 'fog_koinonia_ui_prefs_v1';
const PRESENCE_POLL_MS = 4000;
const PRESENCE_PUSH_THROTTLE_MS = 180;
const PRESENCE_SSE_KEEPALIVE_MS = 12000;
const GREET_PROXIMITY_RADIUS = 2.65;
const PLAYTIME_HEARTBEAT_MS = 30000;
const GREET_PHRASE_OPTIONS = Object.freeze([
    { key: 'hi', label: 'Hi!' },
    { key: 'god_bless', label: 'God bless!' },
    { key: 'great_job', label: 'Great job!' },
    { key: 'lets_go', label: "Let's go!" },
    { key: 'praying', label: 'Praying for you.' },
    { key: 'see_you_gig', label: 'See you at GiG!' }
]);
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
    const name = String(member.name || member.full_name || 'Explorer').trim() || 'Explorer';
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
            first_name: name.split(/\s+/)[0] || 'Explorer',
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
function disposeMaterial(mat, seenMats) {
    if (!mat) return;
    if (Array.isArray(mat)) {
        mat.forEach((m) => disposeMaterial(m, seenMats));
        return;
    }
    if (seenMats) {
        if (seenMats.has(mat)) return;
        seenMats.add(mat);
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
    const avatarApi = (typeof window !== 'undefined' && window.KoinoniaAvatar && typeof window.KoinoniaAvatar === 'object')
        ? window.KoinoniaAvatar
        : ((typeof globalThis !== 'undefined' && globalThis.KoinoniaAvatar && typeof globalThis.KoinoniaAvatar === 'object')
            ? globalThis.KoinoniaAvatar
            : null);
    const avatarNodes = [];
    root.traverse((obj) => {
        if (obj && obj.userData && obj.userData.koinoniaAvatar) {
            avatarNodes.push(obj);
        }
    });
    for (let i = 0; i < avatarNodes.length; i += 1) {
        const node = avatarNodes[i];
        if (node.parent) node.parent.remove(node);
        if (avatarApi && typeof avatarApi.disposeAvatarParts === 'function') {
            avatarApi.disposeAvatarParts(node);
        }
    }
    const seenGeos = new Set();
    const seenMats = new Set();
    root.traverse((obj) => {
        if (obj.geometry && typeof obj.geometry.dispose === 'function' && !seenGeos.has(obj.geometry)) {
            seenGeos.add(obj.geometry);
            obj.geometry.dispose();
        }
        if (obj.material) {
            disposeMaterial(obj.material, seenMats);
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
        dockCollapsed: false,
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

    // v182–v184 — Alpha Youth Mini-Island State (Sessions 1 & 2 Pre/Post Modes, Table Card, Leader Insights & Standings)
    alphaObbyState: {
        loading: false,
        session1: null,
        session2: null,
        bySession: { 1: null, 2: null },
        standingsOpen: false,
        standingsTab: 'pre',
        tableCardOpen: false,
        tableCardTab: 'pre',
        leaderInsightsOpen: false,
        leaderInsightsTab: 'pre',
        leaderInsights: null,
        leaderInsightsBySession: { 1: null, 2: null },
        leaderInsightsLoading: false
    },

    // v180 — All-Season Story Rescue & Story Treasury State (Wave 1 & Wave 2 Complete: 7 Playable Stories · 35 Unique Worlds)
    storyState: {
        loaded: false,
        loading: false,
        featuredStorySlug: 'good-samaritan',
        seasonalSpotlightSlug: 'good-samaritan',
        stories: [
            {
                slug: 'good-samaritan',
                icon: '🫒',
                title: 'The Good Samaritan',
                subtitle: 'Mercy on the Jericho Road',
                scriptureRef: 'Luke 10:25–37',
                seasonTag: 'all_season',
                seasonLabel: 'All Seasons',
                playable: true,
                archived: false,
                comingInWave2: false,
                mode: 'five_level',
                levelCount: 5,
                challengeTier: 'hard_pilot',
                lifelinesPerLevel: 2,
                levels: [
                    { levelNum: 1, title: 'Jerusalem Market & Herbalist Shop', zoneBadge: 'Market & Shop', dioramaType: 'market_shop_interior' },
                    { levelNum: 2, title: 'Jericho Rocky Ravine', zoneBadge: 'Rocky Ravine', dioramaType: 'canyon_ambush' },
                    { levelNum: 3, title: 'Briar Forest & Broken Bridge', zoneBadge: 'Briar Bridge', dioramaType: 'forest_bridge' },
                    { levelNum: 4, title: 'Crossroads Courtyard', zoneBadge: 'Courtyard Wings', dioramaType: 'courtyard_wings' },
                    { levelNum: 5, title: 'The Roadside Inn', zoneBadge: 'Roadside Inn', dioramaType: 'inn_interior_finale' }
                ],
                template: 'escort_mercy',
                parSeconds: 195,
                sparkHook: 'On the Jericho road, mercy slows down to help a hurting neighbor.',
                storyCardEcho: 'True love is shown by slowing down to care for the neighbor right in front of us.',
                catechismEcho: 'Caring for the wounded and welcoming strangers reflects the Corporal Works of Mercy in everyday Catholic life (CCC 2447 theme).',
                fullStorySummary: [
                    'On the rocky road from Jerusalem to Jericho, robbers left a traveler hurt beside the trail.',
                    'A Samaritan traveler slowed down, tended his wounds with oil and wine, lifted him onto his donkey, and brought him to a safe inn.'
                ],
                progress: { completions: 0, bronzeUnlocked: false, silverUnlocked: false, goldUnlocked: false, bestSeconds: null, lastPlayedAt: null }
            },
            {
                slug: 'lost-sheep',
                icon: '🐑',
                title: 'The Lost Sheep',
                subtitle: 'One Voice in the Mist',
                scriptureRef: 'Luke 15:1–7',
                seasonTag: 'all_season',
                seasonLabel: 'All Seasons',
                playable: true,
                archived: false,
                comingInWave2: false,
                mode: 'five_level',
                levelCount: 5,
                challengeTier: 'hard_pilot',
                lifelinesPerLevel: 2,
                levels: [
                    { levelNum: 1, title: 'Morning Sheepfold & Gatehouse', zoneBadge: 'Sheepfold Yard', dioramaType: 'sheepfold_yard' },
                    { levelNum: 2, title: 'Windy Ridge & Stone Trails', zoneBadge: 'Windy Ridge', dioramaType: 'hillside_terraces' },
                    { levelNum: 3, title: 'Misty Thicket & Bramble Maze', zoneBadge: 'Misty Thicket', dioramaType: 'misty_thicket_search' },
                    { levelNum: 4, title: 'Echo Caves & Ledge Bridges', zoneBadge: 'Echo Caves', dioramaType: 'cliff_cave_alcoves' },
                    { levelNum: 5, title: 'Village Celebration Hall', zoneBadge: 'Village Hall', dioramaType: 'village_feast_return' }
                ],
                template: 'search_shepherd',
                parSeconds: 195,
                sparkHook: 'Ninety-nine rest safely, while one lost sheep calls from misty hills.',
                storyCardEcho: 'No one is ever too small or too far away for God’s patient, joyful love.',
                catechismEcho: 'Like the Good Shepherd seeking the hundredth sheep, God’s mercy always seeks us out and welcomes us home in Reconciliation.',
                fullStorySummary: [
                    'A shepherd with one hundred sheep left ninety-nine safely in the meadow to search the hills for one missing lamb.',
                    'When he found it, he joyfully carried it home and invited friends to celebrate.'
                ],
                progress: { completions: 0, bronzeUnlocked: false, silverUnlocked: false, goldUnlocked: false, bestSeconds: null, lastPlayedAt: null }
            },
            {
                slug: 'loaves-and-fishes',
                icon: '🍞',
                title: 'Loaves & Fishes',
                subtitle: 'Generosity on the Hillside',
                scriptureRef: 'John 6:1–14',
                seasonTag: 'all_season',
                seasonLabel: 'All Seasons',
                playable: true,
                archived: false,
                comingInWave2: false,
                mode: 'five_level',
                levelCount: 5,
                challengeTier: 'hard_pilot',
                lifelinesPerLevel: 2,
                levels: [
                    { levelNum: 1, title: 'Galilean Shore & Fishing Pier', zoneBadge: 'Fishing Pier', dioramaType: 'lakeside_shore_gathering' },
                    { levelNum: 2, title: 'Terrace Supply Camp', zoneBadge: 'Supply Camp', dioramaType: 'hillside_market_supplies' },
                    { levelNum: 3, title: 'Grassy Amphitheater & Seating Rings', zoneBadge: 'Seating Rings', dioramaType: 'amphitheater_seating' },
                    { levelNum: 4, title: 'Stewardship Lanes & Serving Plaza', zoneBadge: 'Serving Plaza', dioramaType: 'sharing_lanes_courtyard' },
                    { levelNum: 5, title: 'Sunset Meadow & Storehouse', zoneBadge: 'Storehouse', dioramaType: 'twelve_baskets_finale' }
                ],
                template: 'gather_multiply',
                parSeconds: 195,
                sparkHook: 'Five loaves and two fish multiply when shared with hungry crowds.',
                storyCardEcho: 'Even small gifts offered with open hands can nourish a whole community.',
                catechismEcho: 'Offering our small gifts with gratitude points toward the Eucharist, where Christ gives himself to feed and unite his people.',
                fullStorySummary: [
                    'When a huge crowd grew hungry on a hillside by Galilee, a young boy offered five barley loaves and two small fish.',
                    'Jesus gave thanks and shared them until everyone had plenty, filling twelve baskets of leftovers.'
                ],
                progress: { completions: 0, bronzeUnlocked: false, silverUnlocked: false, goldUnlocked: false, bestSeconds: null, lastPlayedAt: null }
            },
            {
                slug: 'road-to-emmaus',
                icon: '🔥',
                title: 'Road to Emmaus',
                subtitle: 'Hearts Burning on the Trail',
                scriptureRef: 'Luke 24:13–35',
                seasonTag: 'all_season',
                seasonLabel: 'All Seasons',
                playable: true,
                archived: false,
                comingInWave2: false,
                mode: 'five_level',
                levelCount: 5,
                challengeTier: 'hard_pilot',
                lifelinesPerLevel: 2,
                levels: [
                    { levelNum: 1, title: 'Jerusalem Outer Gate', zoneBadge: 'Outer Gate', dioramaType: 'emmaus_gate_departure' },
                    { levelNum: 2, title: 'Dusty Waystone Road', zoneBadge: 'Waystone Road', dioramaType: 'emmaus_waystone_path' },
                    { levelNum: 3, title: "Prophets' Terrace & Scroll Garden", zoneBadge: 'Scroll Garden', dioramaType: 'emmaus_scroll_terrace' },
                    { levelNum: 4, title: 'Evening Crossroad & Forked Lanterns', zoneBadge: 'Dusk Crossroad', dioramaType: 'emmaus_dusk_crossroad' },
                    { levelNum: 5, title: 'Emmaus Hearth & Table', zoneBadge: 'Hearth & Table', dioramaType: 'emmaus_hearth_table' }
                ],
                template: 'escort_mercy',
                parSeconds: 195,
                sparkHook: 'Walk an evening road where conversation and breaking bread rekindle hope.',
                storyCardEcho: 'Even when hope feels dim, Christ walks beside us and meets us at the table.',
                catechismEcho: 'Listening to Scripture and breaking bread together mirrors the Word and Table of Sunday Mass.',
                fullStorySummary: [
                    'Two discouraged friends walked seven miles from Jerusalem to Emmaus, talking through all they had witnessed.',
                    'A quiet stranger joined them on the trail, opened the Scriptures, and revealed himself in the breaking of bread.'
                ],
                progress: { completions: 0, bronzeUnlocked: false, silverUnlocked: false, goldUnlocked: false, bestSeconds: null, lastPlayedAt: null }
            },
            {
                slug: 'parable-of-the-sower',
                icon: '🌾',
                title: 'Parable of the Sower',
                subtitle: 'Seeds on Open Soil',
                scriptureRef: 'Matthew 13:1–23',
                seasonTag: 'all_season',
                seasonLabel: 'All Seasons',
                playable: true,
                archived: false,
                comingInWave2: false,
                mode: 'five_level',
                levelCount: 5,
                challengeTier: 'hard_pilot',
                lifelinesPerLevel: 2,
                levels: [
                    { levelNum: 1, title: 'The Lakeside Field Shed', zoneBadge: 'Field Shed', dioramaType: 'sower_field_shed' },
                    { levelNum: 2, title: 'Hard-Packed Footpath', zoneBadge: 'Footpath Edges', dioramaType: 'sower_footpath_edges' },
                    { levelNum: 3, title: 'Rocky Quarry Terrace', zoneBadge: 'Rocky Terrace', dioramaType: 'sower_rocky_terrace' },
                    { levelNum: 4, title: 'Thorn Patch & Overgrown Garden', zoneBadge: 'Thorn Patch', dioramaType: 'sower_thorn_patch' },
                    { levelNum: 5, title: 'Good Soil Harvest Barn', zoneBadge: 'Harvest Barn', dioramaType: 'sower_harvest_barn' }
                ],
                template: 'gather_multiply',
                parSeconds: 195,
                sparkHook: 'Scatter generous seeds across sunlit fields and tend open, welcoming soil.',
                storyCardEcho: 'A listening, open heart lets God’s word take deep root and bear lasting fruit.',
                catechismEcho: 'Nurturing daily prayer and kindness keeps our hearts open soil for God’s grace to grow.',
                fullStorySummary: [
                    'Sitting by the lake, Jesus told a story about a farmer scattering seed across paths, rocky ground, thorns, and good soil.',
                    'The seed planted in open, welcoming soil grew deep roots and yielded a harvest many times over.'
                ],
                progress: { completions: 0, bronzeUnlocked: false, silverUnlocked: false, goldUnlocked: false, bestSeconds: null, lastPlayedAt: null }
            },
            {
                slug: 'daniels-steady-light',
                icon: '🦁',
                title: "Daniel's Steady Light",
                subtitle: 'Courage Under the Stars',
                scriptureRef: 'Daniel 6',
                seasonTag: 'all_season',
                seasonLabel: 'All Seasons',
                playable: true,
                archived: false,
                comingInWave2: false,
                mode: 'five_level',
                levelCount: 5,
                challengeTier: 'hard_pilot',
                lifelinesPerLevel: 2,
                levels: [
                    { levelNum: 1, title: 'Royal Scroll Courtroom', zoneBadge: 'Scroll Courtroom', dioramaType: 'daniel_scroll_courtroom' },
                    { levelNum: 2, title: 'Upper Window Prayer Chamber', zoneBadge: 'Prayer Chamber', dioramaType: 'daniel_window_chamber' },
                    { levelNum: 3, title: 'Palace Courtyard & Decoy Traps', zoneBadge: 'Palace Courtyard', dioramaType: 'daniel_palace_courtyard' },
                    { levelNum: 4, title: 'The Stone-Sealed Den', zoneBadge: 'Stone-Sealed Den', dioramaType: 'daniel_stone_den' },
                    { levelNum: 5, title: 'Dawn Watch & Stone Roll-Back', zoneBadge: 'Dawn Ascent', dioramaType: 'daniel_dawn_ascent' }
                ],
                template: 'search_shepherd',
                parSeconds: 205,
                sparkHook: 'Keep a steady, peaceful light alive when courage is tested in the dark.',
                storyCardEcho: 'Quiet faithfulness in daily prayer builds steady courage when hard moments arrive.',
                catechismEcho: 'Persevering in daily prayer anchors our hearts in trust, peace, and quiet courage.',
                fullStorySummary: [
                    'Even when jealous rivals passed a harsh decree forbidding prayer, Daniel kept praying peacefully by his open window with gratitude.',
                    'Placed into the stone-sealed den overnight, Daniel trusted God’s calm presence and stepped into sunrise safe and unharmed.'
                ],
                progress: { completions: 0, bronzeUnlocked: false, silverUnlocked: false, goldUnlocked: false, bestSeconds: null, lastPlayedAt: null }
            },
            {
                slug: 'david-smooth-stones',
                icon: '🪨',
                title: 'David & the Smooth Stones',
                subtitle: 'Courage by the Brook',
                scriptureRef: '1 Samuel 17',
                seasonTag: 'all_season',
                seasonLabel: 'All Seasons',
                playable: true,
                archived: false,
                comingInWave2: false,
                mode: 'five_level',
                levelCount: 5,
                challengeTier: 'hard_pilot',
                lifelinesPerLevel: 2,
                levels: [
                    { levelNum: 1, title: "Shepherd's Pasture & Provision Cart", zoneBadge: "Shepherd's Pasture", dioramaType: 'david_pasture_camp' },
                    { levelNum: 2, title: 'Ridge Camp & Armor Tent', zoneBadge: 'Armor Tent', dioramaType: 'david_armor_tent' },
                    { levelNum: 3, title: 'Valley Brook & Five Smooth Stones', zoneBadge: 'Valley Brook', dioramaType: 'david_valley_brook' },
                    { levelNum: 4, title: 'The Valley Echo Ridge', zoneBadge: 'Echo Ridge', dioramaType: 'david_echo_ridge' },
                    { levelNum: 5, title: 'Elah Sunrise Clearing', zoneBadge: 'Elah Clearing', dioramaType: 'david_valley_victory' }
                ],
                template: 'search_shepherd',
                parSeconds: 205,
                sparkHook: 'Gather five smooth stones by the brook and step forward with humble trust.',
                storyCardEcho: 'Courage comes not from looking big, but from trusting God with who we already are.',
                catechismEcho: 'God equips young people with everyday gifts and quiet courage to serve their community.',
                fullStorySummary: [
                    'In the Valley of Elah, a young shepherd named David set aside heavy armor, chose five smooth stones from the stream, and stepped forward in humble trust.',
                    'Trusting God rather than outward strength, he brought peace and joyful relief to his community.'
                ],
                progress: { completions: 0, bronzeUnlocked: false, silverUnlocked: false, goldUnlocked: false, bestSeconds: null, lastPlayedAt: null }
            }
        ],
        progressBySlug: {},
        levelProgressBySlug: {},
        checkpointsBySlug: {},
        topScoreBySlug: {},
        stampCounts: { bronze: 0, silver: 0, gold: 0, totalUnlocked: 0, maxPlayableStamps: 21 },
        dailyRewardedReplaysUsed: 0,
        dailyRewardedReplaysRemaining: 3,
        dailyReplayCap: 3,
        disclaimer: 'Stories and stamps celebrate curiosity and participation — never a holiness score.',
        viewingStorySlug: null,
        fullStoryExpanded: false,
        standingsSlug: null,
        standingsLoading: false,
        standingsData: null,
        standingsError: '',
        errorMsg: ''
    },

    // Live Sanctuary Presence & 40+ Smart Crowd State (v170 — Throttled push + 9s visible poll)
    presenceTimer: null,
    presenceOnlineCount: 1,
    presenceVisitors: [],
    presenceInnerCircle: [],
    presenceOuterCrowd: [],
    presenceMembers: [],
    presenceLastPushAt: 0,
    presenceDirty: false,
    presenceLastMoving: false,
    selectedSeatIndex: 0,

    // Local-Only UI Preferences (v170 — persisted in localStorage under fog_koinonia_ui_prefs_v1)
    uiPrefs: {
        joystick: true,
        tapToWalk: true,
        graphicsMode: 'standard' // 'standard' | 'eco'
    },

    // v193 — Live Peer Greetings, Co-Op/Campfire Invites & Hide-Popups Inbox State (ZERO SQLite writes)
    peerInboxState: {
        notifications: [],
        unreadCount: 0,
        seenIds: new Set(),
        bannerNotif: null,
        bannerTimer: null,
        hidePopups: false,
        selectedPeer: null,
        selectedEmote: 'wave',
        sending: false,
        myCampfireCode: null,
        myCampfireName: null
    },

    loadHideGreetingPopupsPref() {
        let hidePopups = Boolean(this.peerInboxState && this.peerInboxState.hidePopups);
        try {
            if (typeof localStorage !== 'undefined') {
                hidePopups = localStorage.getItem('koinonia_hide_greeting_popups') === '1';
            }
        } catch (_err) {}
        if (this.peerInboxState && typeof this.peerInboxState === 'object') {
            this.peerInboxState.hidePopups = hidePopups;
        }
        return hidePopups;
    },

    setHideGreetingPopups(flag) {
        const next = Boolean(flag);
        if (this.peerInboxState && typeof this.peerInboxState === 'object') {
            this.peerInboxState.hidePopups = next;
        }
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem('koinonia_hide_greeting_popups', next ? '1' : '0');
            }
        } catch (_err) {}
        if (next) {
            this.dismissIncomingGreetingBanner();
        }
        this.syncGreetingsBadgeUi();
        if (this.sheetEl && !this.sheetEl.hidden) {
            if (this.sheetEl.querySelector('#ehSettingsModal')) this.renderSettingsModal();
            else if (this.sheetEl.querySelector('#ehGreetingsInboxModal')) this.openGreetingsInboxModal();
        }
    },

    // Public Open-World State (v187–v188 — Strict Public Mode vs Member Portal Mode)
    publicModeState: {
        active: false,
        worldMode: 'member', // 'public' | 'member'
        actorMode: 'member', // 'member' | 'guest'
        unlimitedBeta: false,
        publicTimeLimitEnabled: false,
        profile: null,
        joinCode: null,
        campfireCode: null,
        courseSlug: null,
        featuredEvent: null,
        worldLoop: null,
        publicCoopRoom: null,
        publicCoopCallouts: null,
        onRequestUpgrade: null,
        onPublicGameCompleted: null
    },

    isPublicWorldMode() {
        return Boolean(this.publicModeState && this.publicModeState.worldMode === 'public');
    },

    getLocalPlayerDisplayName() {
        if (this.preferencesState && this.preferencesState.koinonia_alias) {
            return formatAvatarFirstName(this.preferencesState.koinonia_alias);
        }
        const pubProfile = this.publicModeState && this.publicModeState.profile;
        if (pubProfile && pubProfile.koinoniaAlias) {
            return formatAvatarFirstName(pubProfile.koinoniaAlias);
        }
        if (pubProfile && pubProfile.displayName) {
            return formatAvatarFirstName(pubProfile.displayName);
        }
        const p = (this.state && this.state.profile) || {};
        const raw = p.first_name || p.display_name || p.full_name
            || ((typeof window !== 'undefined' && window.currentMember && window.currentMember.name) || 'Explorer');
        return formatAvatarFirstName(raw);
    },

    updateLocalPlayerName(rawName) {
        const safeName = formatAvatarFirstName(rawName || 'Explorer');
        if (this.publicModeState && this.publicModeState.profile) {
            this.publicModeState.profile = {
                ...this.publicModeState.profile,
                displayName: safeName
            };
        }
        if (this.state && this.state.profile) {
            this.state.profile.display_name = safeName;
            this.state.profile.full_name = safeName;
            this.state.profile.first_name = safeName;
        }
        if (this.sanctuaryCtx && this.sanctuaryCtx.playerWalker && this.sanctuaryCtx.playerWalker.avatar
            && typeof this.sanctuaryCtx.playerWalker.avatar.setName === 'function') {
            this.sanctuaryCtx.playerWalker.avatar.setName(safeName);
        }
        this.renderHUD();
        void this.sendPresenceHeartbeat({ forcePush: true });
        return safeName;
    },

    getActiveDistrictPlaces() {
        const pubDistricts = (typeof PUBLIC_GENERAL_DISTRICTS !== 'undefined' && Array.isArray(PUBLIC_GENERAL_DISTRICTS))
            ? PUBLIC_GENERAL_DISTRICTS
            : [];
        if (this.isPublicWorldMode()) {
            return [...pubDistricts];
        }
        const base = (Array.isArray(this.placesState.places) && this.placesState.places.length > 0
            ? this.placesState.places.filter((p) => p && p.isActive !== false && p.is_active !== 0)
            : [...DEFAULT_ARCHIPELAGO_PLACES]);
        const seen = new Set(base.map((p) => String(p.slug || '').toLowerCase()));
        const extras = [
            { slug: 'summit-trials', mapX: 16.5, mapZ: 6.5 },
            { slug: 'builders-bay', mapX: -16.2, mapZ: -5.5 }
        ];
        const merged = [...base];
        for (let i = 0; i < extras.length; i += 1) {
            const ex = extras[i];
            if (seen.has(ex.slug)) continue;
            const tpl = pubDistricts.find((d) => d.slug === ex.slug);
            if (tpl) {
                merged.push({ ...tpl, mapX: ex.mapX, mapZ: ex.mapZ });
                seen.add(ex.slug);
            }
        }
        return merged;
    },
    viewportResizeObserver: null,
    viewportResizeTimer: null,
    orientationResetUnbind: null,

    // Proximity & Tap-to-Greet Safe Fellowship Popover State (v170 + v231 Showcase Card)
    greetState: {
        open: false,
        sending: false,
        targetYouthId: null,
        targetActorKey: null,
        targetName: '',
        targetRing: 'inner',
        targetBadgeKind: 'member',
        targetShowcase: null,
        activeTooltipSlug: null,
        selectedReaction: 'clap',
        nearbyYouthId: null,
        nearbyName: '',
        nearbyRing: 'inner'
    },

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

    // v171 — Sports Fest Grounds & Free-Throw Hoops State
    sportsState: {
        loaded: false,
        loading: false,
        activeTab: 'overview', // 'overview' | 'challenges' | 'leaderboard'
        decliningId: null,
        errorMsg: '',
        overview: null
    },

    sportsHubState: {
        tab: 'sports', // 'sports' | 'leaderboard'
        boardSport: 'hoops', // 'hoops' | 'penalty-kick' | 'volley-rally' | 'sprint-relay'
        personalBests: {},
        leaderboard: [],
        loading: false
    },

    // Matthew 6 Privacy & Humility Preferences State (v168)
    preferencesState: {
        loaded: false,
        saving: false,
        incognito_mode: 0,
        share_first_name_only: 1,
        errorMsg: ''
    },

    // v172 + v231 — Koinonia Avatar Customization & 5-Tier Claimable Unlocks State (Live-Camera Bottom Sheet)
    avatarState: {
        loaded: false,
        loading: false,
        saving: false,
        open: false,
        dirty: false,
        activeTab: 'robe', // 'robe' | 'hair' | 'skin' | 'prop' | 'headwear' | 'back' | 'aura' | 'badges'
        saved: {
            robeColor: 'ember-orange',
            hairStyle: 'short',
            hairColor: 'espresso',
            skinTone: 'tone-3',
            accessory: 'none'
        },
        savedExtras: {
            headwear: 'none',
            backGear: 'none',
            aura: 'none',
            pinnedBadges: [],
            hideBadges: false,
            roomPrivacy: 'private'
        },
        config: null,
        draft: {
            robeColor: 'ember-orange',
            hairStyle: 'short',
            hairColor: 'espresso',
            skinTone: 'tone-3',
            accessory: 'none',
            headwear: 'none',
            backGear: 'none',
            aura: 'none'
        },
        draftExtras: {
            headwear: 'none',
            backGear: 'none',
            aura: 'none',
            pinnedBadges: [],
            hideBadges: false,
            roomPrivacy: 'private'
        },
        unlocksLoaded: false,
        unlocksLoading: false,
        claiming: false,
        unlockToastShown: false,
        unlocks: null,
        previewLockInfo: null,
        basePreviewYawOffset: 0,
        previewYawOffset: 0,
        savedCamera: null,
        errorMsg: '',
        offlineNotice: ''
    },

    // v232 — Ember Gallery (Wall of Faith + Keepsake Shelf) & Welcome-Back Grace Report State
    galleryState: {
        loading: false,
        loaded: false,
        savingFrame: false,
        savingPrivacy: false,
        targetYouthId: null,
        data: null,
        zoomedEventId: null,
        errorMsg: ''
    },
    graceReportState: {
        loading: false,
        loaded: false,
        dismissing: false,
        claiming: false,
        autoChecked: false,
        data: null,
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
        pinchStartRadius: 44.5,
        wasPinch: false,
        startX: 0,
        startY: 0,
        lastX: 0,
        lastY: 0,
        movedDist: 0,
        azimuth: 0.42,
        targetAzimuth: 0.42,
        elevation: 0.46,
        targetElevation: 0.46,
        radius: 44.5,
        targetRadius: 44.5,
        lookX: 0,
        lookY: 1.6,
        lookZ: 0,
        targetLookX: 0,
        targetLookY: 1.6,
        targetLookZ: 0,
        focusSlug: null,
        avatarPreviewActive: false,
        minRadiusOverride: null
    },
    walkingStatusLabel: '',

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
        this.loadUiPrefs();
    },

    isTouchOrPortraitViewport() {
        try {
            const coarse = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
                && window.matchMedia('(pointer: coarse)').matches;
            const narrow = typeof window !== 'undefined' && (window.innerWidth <= 900 || window.innerHeight > window.innerWidth);
            return Boolean(coarse || narrow);
        } catch (_err) {
            return true;
        }
    },

    loadUiPrefs() {
        const defaultJoy = this.isTouchOrPortraitViewport();
        const prefs = {
            joystick: defaultJoy,
            tapToWalk: true,
            graphicsMode: 'standard'
        };
        try {
            const raw = localStorage.getItem(UI_PREFS_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    if (typeof parsed.joystick === 'boolean') prefs.joystick = parsed.joystick;
                    if (typeof parsed.tapToWalk === 'boolean') prefs.tapToWalk = parsed.tapToWalk;
                    if (parsed.graphicsMode === 'eco' || parsed.graphicsMode === 'standard') {
                        prefs.graphicsMode = parsed.graphicsMode;
                    }
                }
            }
        } catch (_err) {}
        this.uiPrefs = prefs;
    },

    saveUiPrefs() {
        try {
            localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify({
                joystick: Boolean(this.uiPrefs.joystick),
                tapToWalk: Boolean(this.uiPrefs.tapToWalk),
                graphicsMode: this.uiPrefs.graphicsMode === 'eco' ? 'eco' : 'standard'
            }));
        } catch (_err) {}
    },

    applyGraphicsMode() {
        const isEco = this.uiPrefs && this.uiPrefs.graphicsMode === 'eco';
        if (this.renderer) {
            const maxDpr = isEco ? 1.25 : 2;
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
            this.renderer.shadowMap.enabled = !isEco;
        }
        const ctx = this.sanctuaryCtx;
        if (ctx) {
            if (ctx.sunLight) ctx.sunLight.castShadow = !isEco;
            if (ctx.worldCtx && ctx.worldCtx.emberPoints && ctx.worldCtx.emberPoints.material) {
                ctx.worldCtx.emberPoints.material.opacity = isEco ? 0.32 : 0.78;
            }
            if (ctx.burningBushHandle && ctx.burningBushHandle.emberPoints && ctx.burningBushHandle.emberPoints.material) {
                ctx.burningBushHandle.emberPoints.material.opacity = isEco ? 0.34 : 0.8;
            }
        }
    },

    getFeatureAccessCatalog() {
        if (this.featureAccessState && Array.isArray(this.featureAccessState.catalog) && this.featureAccessState.catalog.length > 0) return this.featureAccessState.catalog;
        return [
            { key: 'alpha_youth', label: 'Alpha Youth Companion', group: 'Core Hubs', icon: '🧭', defaultNote: 'Launching June 2027' },
            { key: 'story_rescue', label: 'Bible Story Rescue', group: 'Core Hubs', icon: '📖', defaultNote: 'Coming Soon' },
            { key: 'campaigns', label: 'Harbor Crew Campaigns', group: 'Core Hubs', icon: '🗺️', defaultNote: 'Coming Soon' },
            { key: 'campfires', label: 'Community Campfires', group: 'Core Hubs', icon: '🔥', defaultNote: 'Coming Soon' },
            { key: 'live_stage', label: 'Torchbearers Live Stage', group: 'Core Hubs', icon: '🎤', defaultNote: 'Coming Soon' },
            { key: 'builders_bay', label: 'Builders Bay Co-Op', group: 'Play Hub Games', icon: '⚓', defaultNote: 'Coming Soon' },
            { key: 'summit_trials', label: 'Summit Trials Parkour', group: 'Play Hub Games', icon: '⛰️', defaultNote: 'Coming Soon' },
            { key: 'sports_fest', label: 'Sports Fest Stadium', group: 'Play Hub Games', icon: '🏅', defaultNote: 'Coming Soon' }
        ];
    },
    getFeatureAccessState(featureKey) {
        const flags = (this.featureAccessState && this.featureAccessState.flags) || {};
        const entry = flags[featureKey] || { state: 'live', note: '' };
        const state = String(entry.state || 'live');
        const note = String(entry.note || '').trim();
        const isLeader = Boolean((this.featureAccessState && this.featureAccessState.canPreviewFeatures) || this.canManageAnyLeaderControl());
        const sc = (this.featureAccessState && this.featureAccessState.myTesterScopes) || {};
        const isTesterPreview = Boolean(
            sc.preview_coming_soon
            || (featureKey === 'alpha_youth' && sc.test_alpha_youth)
            || (featureKey === 'campaigns' && sc.test_dawnbreak)
            || ((featureKey === 'builders_bay' || featureKey === 'summit_trials' || featureKey === 'sports_fest') && sc.test_sports_builders)
        );
        if (state === 'live') return { state, note, visible: true, playable: true, badge: '' };
        if (state === 'hidden') return { state, note, visible: false, playable: false, badge: 'Hidden' };
        if (state === 'leaders_only') return (isLeader || isTesterPreview) ? { state, note, visible: true, playable: true, badge: isLeader ? 'Leaders Only' : 'Test Crew' } : { state, note, visible: false, playable: false, badge: '' };
        if (state === 'coming_soon') return (isLeader || isTesterPreview) ? { state, note, visible: true, playable: true, badge: isLeader ? 'Leader Preview' : 'Test Crew' } : { state, note, visible: true, playable: false, badge: note || 'Coming Soon' };
        return { state: 'live', note: '', visible: true, playable: true, badge: '' };
    },
    renderFeatureCardHtml(featureKey, cardHtml) {
        const vis = this.getFeatureAccessState(featureKey);
        if (vis.state === 'live') return cardHtml;
        if (!vis.visible) return '';
        if (!vis.playable) return cardHtml.replace('<button type="button" class="', '<button type="button" disabled aria-disabled="true" class="eh-public-hub-card--locked ').replace('</button>', '<span class="eh-feature-pill eh-feature-pill--soon">🔒 ' + escapeHtml(vis.badge) + '</span></button>');
        return cardHtml.replace('</button>', '<span class="eh-feature-pill eh-feature-pill--preview">👑 ' + escapeHtml(vis.badge) + '</span></button>');
    },
    async fetchFeatureAccessConfig() {
        if (!this.featureAccessState) this.featureAccessState = { loaded: false, saving: false, errorMsg: '', flags: {}, catalog: [], canManageFeatures: false, canPreviewFeatures: false };
        const isGuest = Boolean(this.publicModeState && this.publicModeState.actorMode === 'guest');
        try {
            const res = await fetch(isGuest ? '/api/koinonia/public/config' : '/api/koinonia/settings/features', { credentials: 'same-origin', cache: 'no-store' });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.featureAccessState.flags = (data.features && typeof data.features === 'object') ? data.features : {};
                if (Array.isArray(data.catalog)) this.featureAccessState.catalog = data.catalog;
                if (typeof data.canManageFeatures === 'boolean') this.featureAccessState.canManageFeatures = data.canManageFeatures;
                if (typeof data.canPreviewFeatures === 'boolean') this.featureAccessState.canPreviewFeatures = data.canPreviewFeatures;
                if (typeof data.canModerateIgns === 'boolean') this.featureAccessState.canModerateIgns = data.canModerateIgns;
                if (data.myTesterScopes && typeof data.myTesterScopes === 'object') this.featureAccessState.myTesterScopes = data.myTesterScopes;
                if (typeof data.canSubmitFeedback === 'boolean') this.featureAccessState.canSubmitFeedback = data.canSubmitFeedback;
                if (typeof data.accessMode === 'string') this.featureAccessState.accessMode = data.accessMode;
                if (typeof data.guestModeEnabled === 'boolean') this.featureAccessState.guestModeEnabled = data.guestModeEnabled;
                if (typeof data.canEnterKoinonia === 'boolean') this.featureAccessState.canEnterKoinonia = data.canEnterKoinonia;
                if (typeof data.canViewOnlineRoster === 'boolean') this.featureAccessState.canViewOnlineRoster = data.canViewOnlineRoster;
                this.featureAccessState.loaded = true;
                if (this.isOpenFlag) {
                    if (this.featureAccessState.accessMode === 'testers_only' && this.featureAccessState.canEnterKoinonia === false) {
                        this.renderClosedBetaGateOverlay();
                    } else {
                        this.renderHUD();
                        this.syncTorchLabsFeedbackFab();
                        this.syncLeaderOnlinePill();
                        if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehSettingsModal')) {
                            this.renderSettingsModal();
                        }
                    }
                }
            }
        } catch (_err) {}
        return this.featureAccessState;
    },
    async saveFeatureAccessForm(formEl) {
        if (!this.featureAccessState) this.featureAccessState = { loaded: true, saving: false, errorMsg: '', flags: {}, catalog: [], canManageFeatures: true, canPreviewFeatures: true };
        if (this.featureAccessState.saving) return;
        this.featureAccessState.saving = true;
        this.featureAccessState.errorMsg = '';
        const features = {};
        for (const item of this.getFeatureAccessCatalog()) {
            const stEl = formEl.querySelector('[name="state_' + item.key + '"]');
            const noteEl = formEl.querySelector('[name="note_' + item.key + '"]');
            const entry = { state: stEl ? String(stEl.value || 'live') : 'live', note: noteEl ? String(noteEl.value || '').trim().slice(0, 60) : '' };
            if (item.key === 'campaigns') {
                const ptEl = formEl.querySelector('[name="playtest_unlock_all_campaigns"]');
                if (ptEl) entry.playtestUnlockAll = Boolean(ptEl.checked);
            }
            features[item.key] = entry;
        }
        const accessModeEl = formEl.querySelector('[name="koinonia_access_mode"]');
        const guestModeEl = formEl.querySelector('[name="guest_mode_enabled"]');
        const payload = { features };
        if (accessModeEl) payload.accessMode = String(accessModeEl.value || 'open');
        if (guestModeEl) payload.guestModeEnabled = Boolean(guestModeEl.checked);
        try {
            const res = await fetch('/api/koinonia/settings/features', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', cache: 'no-store', body: JSON.stringify(payload) });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok) { this.featureAccessState.errorMsg = (data && data.error) || 'Could not save feature access.'; this.showToast(this.featureAccessState.errorMsg); }
            else {
                this.featureAccessState.flags = data.features || features;
                if (typeof data.accessMode === 'string') this.featureAccessState.accessMode = data.accessMode;
                if (typeof data.guestModeEnabled === 'boolean') this.featureAccessState.guestModeEnabled = data.guestModeEnabled;
                this.showToast('🎛️ Koinonia Feature Access saved!');
                this.renderHUD();
                this.syncTorchLabsFeedbackFab();
            }
        } catch (_err) { this.featureAccessState.errorMsg = 'Network error saving feature access.'; this.showToast(this.featureAccessState.errorMsg); }
        finally { this.featureAccessState.saving = false; if (this.sheetEl && this.sheetEl.querySelector('#ehCampaignModal')) this.renderCampaignModal(); }
    },
    canManageAnyLeaderControl() {
        const mirrorData = this.mirrorState && this.mirrorState.data;
        const stInfo = (mirrorData && mirrorData.screenTime) || null;
        return Boolean(
            (this.campaignState && this.campaignState.canManagePacing)
            || (stInfo && stInfo.canManageSettings)
            || (this.placesState && this.placesState.canManagePlaces)
            || (this.featureAccessState && (this.featureAccessState.canManageFeatures || this.featureAccessState.canModerateIgns))
        );
    },
    canModeratePlayerIgns() { return Boolean(this.featureAccessState && this.featureAccessState.canModerateIgns); },
    async fetchIgnModerationList() {
        if (!this.ignModState) this.ignModState = { loading: false, busyKey: '', players: [], errorMsg: '' };
        this.ignModState.loading = true; this.ignModState.errorMsg = '';
        try {
            const res = await fetch('/api/koinonia/moderation/igns', { credentials: 'same-origin', cache: 'no-store' });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) this.ignModState.players = Array.isArray(data.players) ? data.players : [];
            else this.ignModState.errorMsg = (data && data.error) || 'Unable to load player IGNs.';
        } catch (_e) { this.ignModState.errorMsg = 'Network error loading player IGNs.'; }
        finally { this.ignModState.loading = false; if (this.sheetEl && this.sheetEl.querySelector('#ehCampaignModal')) this.renderCampaignModal(); }
    },
    async censorPlayerIgn({ actorKey = '', actorType = '', targetId = '' } = {}) {
        if (!this.ignModState) this.ignModState = { loading: false, busyKey: '', players: [], errorMsg: '' };
        this.ignModState.busyKey = actorKey || targetId;
        try {
            const res = await fetch('/api/koinonia/moderation/igns/censor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', cache: 'no-store', body: JSON.stringify({ actorKey, actorType, targetId, lockHours: 24 }) });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok) { this.showToast((data && data.error) || 'Could not update nickname.'); return; }
            this.showToast('💛 Renamed to "' + data.assignedAlias + '" (24h shield active).');
            if (this.sheetEl && this.sheetEl.querySelector('#ehCampaignModal')) void this.fetchIgnModerationList();
            else if (this.sheetEl && this.sheetEl.querySelector('#ehQuickActionsModal')) void this.pollPresenceSnapshot().then(() => this.renderQuickActionsModal());
        } catch (_e) { this.showToast('Network error moderating nickname.'); }
        finally { this.ignModState.busyKey = ''; }
    },
    async unlockPlayerIgn(actorType, targetId) {
        try {
            const res = await fetch('/api/koinonia/moderation/igns/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', cache: 'no-store', body: JSON.stringify({ actorType, targetId }) });
            if (res.ok) { this.showToast('🔓 Player nickname unlocked.'); void this.fetchIgnModerationList(); }
        } catch (_e) {}
    },
    canManageTestCrew() { return Boolean(this.featureAccessState && this.featureAccessState.canManageFeatures); },
    canSubmitTesterNote() { return Boolean(this.featureAccessState && this.featureAccessState.canSubmitFeedback); },
    canViewOnlineRoster() { return Boolean(this.featureAccessState && this.featureAccessState.canViewOnlineRoster); },
    async fetchTorchLabsAssets() {
        if (!this.torchLabsAssetsState) {
            this.torchLabsAssetsState = { loading: false, loaded: false, budgets: null, slots: [], files: [], errorMsg: '' };
        }
        this.torchLabsAssetsState.loading = true;
        this.torchLabsAssetsState.errorMsg = '';
        try {
            const res = await fetch('/api/koinonia/torchlabs/assets', { credentials: 'same-origin', cache: 'no-store' });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.torchLabsAssetsState.budgets = data.budgets || null;
                this.torchLabsAssetsState.slots = Array.isArray(data.slots) ? data.slots : [];
                this.torchLabsAssetsState.files = Array.isArray(data.files) ? data.files : [];
                this.torchLabsAssetsState.loaded = true;
            } else {
                this.torchLabsAssetsState.errorMsg = (data && data.error) || 'Unable to load TorchLabs 3D assets.';
            }
        } catch (_err) {
            this.torchLabsAssetsState.errorMsg = 'Network error loading TorchLabs 3D assets.';
        } finally {
            this.torchLabsAssetsState.loading = false;
            if (this.sheetEl && this.sheetEl.querySelector('#ehCampaignModal')) this.renderCampaignModal();
        }
    },
    async fetchTestCrewData(query = '') {
        if (!this.testCrewState) this.testCrewState = { loading: false, query: '', testers: [], candidates: [], feedback: [], errorMsg: '' };
        this.testCrewState.loading = true;
        this.testCrewState.errorMsg = '';
        if (typeof query === 'string') this.testCrewState.query = query.trim();
        try {
            const qParam = this.testCrewState.query ? `?q=${encodeURIComponent(this.testCrewState.query)}` : '';
            const [tRes, fRes] = await Promise.all([
                fetch(`/api/koinonia/moderation/testers${qParam}`, { credentials: 'same-origin', cache: 'no-store' }),
                fetch('/api/koinonia/moderation/tester-feedback', { credentials: 'same-origin', cache: 'no-store' })
            ]);
            const tData = await tRes.json().catch(() => null);
            const fData = await fRes.json().catch(() => null);
            if (tRes.ok && tData && tData.ok) {
                this.testCrewState.testers = Array.isArray(tData.testers) ? tData.testers : [];
                this.testCrewState.candidates = Array.isArray(tData.candidates) ? tData.candidates : [];
            } else {
                this.testCrewState.errorMsg = (tData && tData.error) || 'Unable to load Test Crew.';
            }
            if (fRes.ok && fData && fData.ok) {
                this.testCrewState.feedback = Array.isArray(fData.items) ? fData.items : [];
            }
        } catch (_err) {
            this.testCrewState.errorMsg = 'Network error loading Test Crew.';
        } finally {
            this.testCrewState.loading = false;
            if (this.sheetEl && this.sheetEl.querySelector('#ehCampaignModal')) this.renderCampaignModal();
        }
    },
    async saveTestCrewScopes(youthId, scopes, note = '') {
        try {
            const res = await fetch(`/api/koinonia/moderation/testers/${encodeURIComponent(youthId)}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({ scopes, note })
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok) { this.showToast((data && data.error) || 'Could not save tester scopes.'); return; }
            this.showToast('🧪 Test Crew scopes saved!');
            void this.fetchTestCrewData(this.testCrewState ? this.testCrewState.query : '');
        } catch (_err) {
            this.showToast('Network error saving tester scopes.');
        }
    },
    async revokeTestCrew(youthId) {
        try {
            const res = await fetch(`/api/koinonia/moderation/testers/${encodeURIComponent(youthId)}`, {
                method: 'DELETE',
                credentials: 'same-origin',
                cache: 'no-store'
            });
            if (res.ok) {
                this.showToast('🧪 Tester access revoked.');
                void this.fetchTestCrewData(this.testCrewState ? this.testCrewState.query : '');
            }
        } catch (_err) {}
    },
    async resolveTesterFeedback(id) {
        try {
            const res = await fetch(`/api/koinonia/moderation/tester-feedback/${encodeURIComponent(id)}/resolve`, {
                method: 'POST',
                credentials: 'same-origin',
                cache: 'no-store'
            });
            if (res.ok) {
                this.showToast('✅ Tester note marked resolved.');
                void this.fetchTestCrewData(this.testCrewState ? this.testCrewState.query : '');
            }
        } catch (_err) {}
    },
    openTesterNoteModal() {
        if (!this.sheetEl) return;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;
        this.sheetEl.innerHTML = `
            <div class="eh-sheet eh-sheet--mirror eh-public-modal kpub-modal" id="ehTesterNoteModal" role="dialog" aria-modal="true" aria-label="Submit Tester Note">
                <div class="eh-sheet__head">
                    <div><span class="eh-eyebrow">🧪 Test Crew Feedback</span><h3>💡 Send a Tester Note</h3></div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body">
                    <form class="eh-leader-form" data-eh-tester-note-form="1">
                        <label style="display:flex;flex-direction:column;gap:4px;font-size:12.5px;font-weight:700;">Area
                            <select name="area">
                                <option value="dawnbreak">Dawnbreak 3D</option>
                                <option value="overworld_map">Overworld Map</option>
                                <option value="controls_camera">Controls / Camera</option>
                                <option value="alpha_youth">Alpha Youth</option>
                                <option value="builders_bay">Builders Bay</option>
                                <option value="summit_trials">Summit Trials</option>
                                <option value="sports_fest">Sports Fest</option>
                                <option value="general">General</option>
                            </select>
                        </label>
                        <label style="display:flex;flex-direction:column;gap:4px;font-size:12.5px;font-weight:700;">Category
                            <select name="category">
                                <option value="bug">🐞 Bug</option>
                                <option value="controls">🎮 Controls</option>
                                <option value="ui_mobile">📱 Mobile UI</option>
                                <option value="gameplay">⭐ Gameplay</option>
                                <option value="idea">💡 Idea</option>
                            </select>
                        </label>
                        <label style="display:flex;flex-direction:column;gap:4px;font-size:12.5px;font-weight:700;">Message (max 400 chars)
                            <textarea name="message" rows="4" maxlength="400" required placeholder="What happened or what felt awesome?"></textarea>
                        </label>
                        <button type="submit" class="eh-btn-primary">📨 Send Tester Note</button>
                    </form>
                </div>
            </div>
        `;
    },
    async submitTesterFeedbackForm(formEl) {
        const area = formEl.querySelector('[name="area"]')?.value || 'general';
        const category = formEl.querySelector('[name="category"]')?.value || 'bug';
        const message = formEl.querySelector('[name="message"]')?.value || '';
        try {
            const res = await fetch('/api/koinonia/tester-feedback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({ area, category, message })
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok) {
                this.showToast((data && data.error) || 'Could not send tester note.');
                return;
            }
            this.showToast('💡 Tester note sent! Thank you for helping test Koinonia!');
            this.closeSheet(true);
        } catch (_err) {
            this.showToast('Network error sending tester note.');
        }
    },
    renderClosedBetaGateOverlay() {
        this.removeTorchLabsFeedbackFab();
        if (!this.sheetEl) return;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;
        this.sheetEl.innerHTML = `
            <div class="eh-sheet eh-sheet--mirror eh-public-modal kpub-modal" id="ehClosedBetaModal" role="dialog" aria-modal="true" aria-label="TorchLabs Closed Beta">
                <div class="eh-sheet__head">
                    <div><span class="eh-eyebrow">🔥 TorchLabs Closed Beta</span><h3>Invite-Only Testing</h3></div>
                </div>
                <div class="eh-sheet__body">
                    <p style="margin:0 0 14px;line-height:1.5;color:#334155;">Koinonia is currently open only to approved <strong>TorchLabs Testers</strong> and Ministry Leaders while we test new 3D worlds and features. Ask Torchbearers leadership if you would like to join the Tester Team!</p>
                    <button type="button" class="eh-btn-primary" data-eh-closed-beta-exit="1" style="width:100%;">← Return to FOG Portal</button>
                </div>
            </div>
        `;
        this.bindTorchLabsGlobalListeners();
    },
    detectCurrentTesterContext() {
        try {
            if (typeof window !== 'undefined' && window.KoinoniaDawnbreak3D && typeof window.KoinoniaDawnbreak3D.isOpen === 'function' && window.KoinoniaDawnbreak3D.isOpen()) {
                const d = window.KoinoniaDawnbreak3D.activeDay || (window.KoinoniaDawnbreak3D.state && window.KoinoniaDawnbreak3D.state.dayNum) || '';
                return { area: 'dawnbreak', contextLabel: d ? ('Dawnbreak · Day ' + d) : 'Dawnbreak 3D' };
            }
            if (typeof KoinoniaSummitTrials !== 'undefined' && KoinoniaSummitTrials && typeof KoinoniaSummitTrials.isOpen === 'function' && KoinoniaSummitTrials.isOpen()) {
                const slug = (KoinoniaSummitTrials.state && KoinoniaSummitTrials.state.selectedCourse) || '';
                return { area: 'summit_trials', contextLabel: slug ? ('Summit Trials · ' + slug) : 'Summit Trials' };
            }
            if (typeof KoinoniaObbyCore !== 'undefined' && KoinoniaObbyCore && typeof KoinoniaObbyCore.isOpen === 'function' && KoinoniaObbyCore.isOpen()) {
                return { area: 'summit_trials', contextLabel: '3D Parkour Course' };
            }
            if (typeof window !== 'undefined' && window.KoinoniaBuildersBay && typeof window.KoinoniaBuildersBay.isOpen === 'function' && window.KoinoniaBuildersBay.isOpen()) {
                return { area: 'builders_bay', contextLabel: 'Builders Bay Co-Op' };
            }
            if ((typeof window !== 'undefined' && window.KoinoniaSportsFest && typeof window.KoinoniaSportsFest.isOpen === 'function' && window.KoinoniaSportsFest.isOpen()) || (typeof KoinoniaSports !== 'undefined' && KoinoniaSports && typeof KoinoniaSports.isOpen === 'function' && KoinoniaSports.isOpen())) {
                return { area: 'sports_fest', contextLabel: 'Sports Fest' };
            }
            if (typeof KoinoniaAlphaHub !== 'undefined' && KoinoniaAlphaHub && typeof KoinoniaAlphaHub.isOpen === 'function' && KoinoniaAlphaHub.isOpen()) {
                return { area: 'alpha_youth', contextLabel: 'Alpha Youth' };
            }
            if (typeof KoinoniaStoryRescue !== 'undefined' && KoinoniaStoryRescue && typeof KoinoniaStoryRescue.isOpen === 'function' && KoinoniaStoryRescue.isOpen()) {
                return { area: 'general', contextLabel: 'Bible Story Rescue' };
            }
        } catch (_err) {}
        return { area: 'overworld_map', contextLabel: 'Main Island' };
    },
    bindTorchLabsGlobalListeners() {
        if (this._torchLabsListenersBound || typeof document === 'undefined') return;
        this._torchLabsListenersBound = true;
        document.addEventListener('click', (ev) => {
            const t = ev.target;
            if (!t || !t.closest) return;
            if (t.closest('[data-eh-closed-beta-exit]')) {
                ev.preventDefault();
                this.close();
                return;
            }
            if (t.closest('[data-eh-torchlabs-fab]')) {
                ev.preventDefault();
                this.openTorchLabsFeedbackOverlay();
                return;
            }
            if (t.closest('[data-eh-torchlabs-close]')) {
                ev.preventDefault();
                this.closeTorchLabsFeedbackOverlay();
                return;
            }
            if (t.closest('[data-eh-open-online-roster]')) {
                ev.preventDefault();
                void this.openOnlineRosterOverlay();
                return;
            }
            if (t.closest('[data-eh-online-roster-refresh]')) {
                ev.preventDefault();
                void this.refreshOnlineRosterModal();
                return;
            }
            if (t.closest('[data-eh-online-roster-close]')) {
                ev.preventDefault();
                this.closeOnlineRosterOverlay();
                return;
            }
            const rosterBackdrop = document.getElementById('ehOnlineRosterOverlay');
            if (rosterBackdrop && t === rosterBackdrop) {
                this.closeOnlineRosterOverlay();
                return;
            }
            const backdrop = document.getElementById('ehTorchLabsFeedbackOverlay');
            if (backdrop && t === backdrop) {
                this.closeTorchLabsFeedbackOverlay();
            }
        });
        document.addEventListener('submit', (ev) => {
            const form = ev.target && ev.target.closest ? ev.target.closest('[data-eh-torchlabs-feedback-form]') : null;
            if (!form) return;
            ev.preventDefault();
            void this.submitTorchLabsObservation(form);
        });
    },
    syncTorchLabsFeedbackFab() {
        if (typeof document === 'undefined' || !document.body) return;
        const blockedByBeta = Boolean(this.featureAccessState && this.featureAccessState.accessMode === 'testers_only' && this.featureAccessState.canEnterKoinonia === false);
        const shouldShow = Boolean(this.isOpenFlag && this.canSubmitTesterNote() && !blockedByBeta);
        let fab = document.getElementById('ehTorchLabsFab');
        if (!shouldShow) {
            if (fab && fab.parentNode) fab.parentNode.removeChild(fab);
            return;
        }
        this.bindTorchLabsGlobalListeners();
        if (!fab) {
            fab = document.createElement('button');
            fab.type = 'button';
            fab.id = 'ehTorchLabsFab';
            fab.className = 'eh-torchlabs-fab';
            fab.setAttribute('data-eh-torchlabs-fab', '1');
            fab.setAttribute('aria-label', 'Send TorchLabs Observation');
            fab.innerHTML = '<span class="eh-torchlabs-fab__flame" aria-hidden="true">🔥</span><span class="eh-torchlabs-fab__label">Lab</span>';
            document.body.appendChild(fab);
        }
    },
    syncLeaderOnlinePill() {
        if (typeof document === 'undefined' || !document.body) return;
        const blockedByBeta = Boolean(this.featureAccessState && this.featureAccessState.accessMode === 'testers_only' && this.featureAccessState.canEnterKoinonia === false);
        const shouldShow = Boolean(this.isOpenFlag && this.canViewOnlineRoster() && !blockedByBeta);
        let pill = document.getElementById('ehLeaderOnlinePill');
        if (!shouldShow) {
            if (pill && pill.parentNode) pill.parentNode.removeChild(pill);
            return;
        }
        this.bindTorchLabsGlobalListeners();
        const cnt = Math.max(1, Number(this.presenceOnlineCount) || 1);
        if (!pill) {
            pill = document.createElement('button');
            pill.type = 'button';
            pill.id = 'ehLeaderOnlinePill';
            pill.className = 'eh-leader-online-pill';
            pill.setAttribute('data-eh-open-online-roster', '1');
            pill.setAttribute('aria-label', 'View Online Players (Leaders Only)');
            document.body.appendChild(pill);
        }
        pill.innerHTML = '<span class="eh-leader-online-pill__dot" aria-hidden="true">🟢</span><span class="eh-leader-online-pill__cnt">' + cnt + '</span>';
    },
    removeLeaderOnlinePill() {
        if (typeof document === 'undefined') return;
        const pill = document.getElementById('ehLeaderOnlinePill');
        if (pill && pill.parentNode) pill.parentNode.removeChild(pill);
        this.closeOnlineRosterOverlay();
    },
    closeOnlineRosterOverlay() {
        if (typeof document === 'undefined') return;
        const ov = document.getElementById('ehOnlineRosterOverlay');
        if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
    },
    async openOnlineRosterOverlay() {
        if (!this.canViewOnlineRoster() || typeof document === 'undefined' || !document.body) return;
        this.closeOnlineRosterOverlay();
        this.bindTorchLabsGlobalListeners();
        const ov = document.createElement('div');
        ov.id = 'ehOnlineRosterOverlay';
        ov.className = 'eh-torchlabs-overlay';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.setAttribute('aria-label', 'Online Players in Koinonia');
        ov.innerHTML = `
            <div class="eh-torchlabs-modal eh-online-roster-modal">
                <div class="eh-torchlabs-modal__head">
                    <div>
                        <span class="eh-torchlabs-eyebrow">👑 Leader Access Only</span>
                        <h3 class="eh-torchlabs-title">Online in Koinonia</h3>
                    </div>
                    <div style="display:flex;gap:6px;align-items:center;">
                        <button type="button" class="eh-torchlabs-close" data-eh-online-roster-refresh="1" aria-label="Refresh">🔄</button>
                        <button type="button" class="eh-torchlabs-close" data-eh-online-roster-close="1" aria-label="Close">✕</button>
                    </div>
                </div>
                <div id="ehOnlineRosterBody" class="eh-online-roster-body">Loading live players...</div>
            </div>
        `;
        document.body.appendChild(ov);
        await this.refreshOnlineRosterModal();
    },
    async refreshOnlineRosterModal() {
        if (typeof document === 'undefined') return;
        const bodyEl = document.getElementById('ehOnlineRosterBody');
        if (!bodyEl) return;
        bodyEl.innerHTML = '<p class="eh-online-roster-empty">Refreshing live roster...</p>';
        try {
            const res = await fetch('/api/koinonia/moderation/online-roster', { credentials: 'same-origin', cache: 'no-store' });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok) {
                bodyEl.innerHTML = '<p class="eh-online-roster-empty">' + escapeHtml((data && data.error) || 'Unable to load online roster.') + '</p>';
                return;
            }
            const totalOnline = Number(data.totalOnline) || 0;
            const incogCount = Number(data.incognitoCount) || 0;
            const sseCount = Number(data.sseConnections) || 0;
            const players = Array.isArray(data.players) ? data.players : [];
            const counts = (data.countsByHub && typeof data.countsByHub === 'object') ? data.countsByHub : {};
            const hubLabels = [['dawnbreak', 'Dawnbreak'], ['summit_trials', 'Summit'], ['sports_fest', 'Sports'], ['builders_bay', 'Builders'], ['campaigns', 'Campaigns'], ['story_rescue', 'Stories'], ['alpha_youth', 'Alpha']];
            const activeHubs = hubLabels.filter(([k]) => Number(counts[k]) > 0).map(([k, lbl]) => `<span class="eh-online-roster-chip">${escapeHtml(lbl)}: ${Number(counts[k])}</span>`).join('');
            const summaryHtml = `<div class="eh-online-roster-summary">
                <span class="eh-online-roster-chip eh-online-roster-chip--green">🟢 ${totalOnline} Online</span>
                <span class="eh-online-roster-chip">📡 ${sseCount} Live</span>
                ${incogCount > 0 ? `<span class="eh-online-roster-chip">🔒 ${incogCount} Incognito</span>` : ''}
                ${activeHubs}
            </div>`;
            const rowsHtml = players.length > 0
                ? players.map((pl) => {
                    const realPart = (pl.actorType === 'member' && pl.portalName)
                        ? ` <span class="eh-online-roster-real">— ${escapeHtml(pl.portalName)}</span>`
                        : '';
                    const badgeCls = pl.roleBadge === 'TorchLabs Tester' ? 'eh-online-roster-badge--tester' : (pl.roleBadge === 'Guest' ? 'eh-online-roster-badge--guest' : '');
                    return `<div class="eh-online-roster-row">
                        <div class="eh-online-roster-row__main">
                            <strong>${escapeHtml(pl.displayName || 'Friend')}</strong>${realPart}
                            <small>${escapeHtml(pl.location || 'Main Island')} · ${Number(pl.lastSeenSec) || 0}s ago</small>
                        </div>
                        <span class="eh-online-roster-badge ${badgeCls}">${escapeHtml(pl.roleBadge || 'Member')}</span>
                    </div>`;
                }).join('')
                : '<p class="eh-online-roster-empty">No visible players detected in the last 45 seconds.</p>';
            bodyEl.innerHTML = summaryHtml + '<div class="eh-online-roster-list">' + rowsHtml + '</div>';
            const pill = document.getElementById('ehLeaderOnlinePill');
            if (pill) {
                const cntEl = pill.querySelector('.eh-leader-online-pill__cnt');
                if (cntEl && totalOnline > 0) cntEl.textContent = String(totalOnline);
            }
        } catch (_err) {
            bodyEl.innerHTML = '<p class="eh-online-roster-empty">Network error loading online roster.</p>';
        }
    },
    removeTorchLabsFeedbackFab() {
        if (typeof document === 'undefined') return;
        const fab = document.getElementById('ehTorchLabsFab');
        if (fab && fab.parentNode) fab.parentNode.removeChild(fab);
        this.closeTorchLabsFeedbackOverlay();
    },
    closeTorchLabsFeedbackOverlay() {
        if (typeof document === 'undefined') return;
        const ov = document.getElementById('ehTorchLabsFeedbackOverlay');
        if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
    },
    openTorchLabsFeedbackOverlay() {
        if (typeof document === 'undefined' || !document.body) return;
        this.closeTorchLabsFeedbackOverlay();
        this.bindTorchLabsGlobalListeners();
        const ctx = this.detectCurrentTesterContext();
        const areas = [
            ['dawnbreak', 'Dawnbreak 3D'],
            ['overworld_map', 'Main Island'],
            ['controls_camera', 'Controls / Camera'],
            ['summit_trials', 'Summit Trials'],
            ['builders_bay', 'Builders Bay'],
            ['sports_fest', 'Sports Fest'],
            ['alpha_youth', 'Alpha Youth'],
            ['general', 'General']
        ];
        const areaOpts = areas.map(([val, lbl]) => `<option value="${escapeHtml(val)}" ${val === ctx.area ? 'selected' : ''}>${escapeHtml(lbl)}</option>`).join('');
        const ov = document.createElement('div');
        ov.id = 'ehTorchLabsFeedbackOverlay';
        ov.className = 'eh-torchlabs-overlay';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.setAttribute('aria-label', 'TorchLabs Tester Observation');
        ov.innerHTML = `
            <div class="eh-torchlabs-modal">
                <div class="eh-torchlabs-modal__head">
                    <div>
                        <span class="eh-torchlabs-eyebrow">🔥 TorchLabs Tester Note</span>
                        <h3 class="eh-torchlabs-title">Share Your Observation</h3>
                    </div>
                    <button type="button" class="eh-torchlabs-close" data-eh-torchlabs-close="1" aria-label="Close">✕</button>
                </div>
                <div class="eh-torchlabs-ctx">📍 Testing: <strong>${escapeHtml(ctx.contextLabel)}</strong></div>
                <form class="eh-torchlabs-form" data-eh-torchlabs-feedback-form="1">
                    <input type="hidden" name="contextLabel" value="${escapeHtml(ctx.contextLabel)}">
                    <div class="eh-torchlabs-row">
                        <label>Area<select name="area">${areaOpts}</select></label>
                        <label>Type<select name="category">
                            <option value="bug">🐞 Bug / Issue</option>
                            <option value="ui_mobile">📱 Change / UI</option>
                            <option value="idea">💡 Idea / Add</option>
                            <option value="controls">🎮 Controls / Cam</option>
                            <option value="gameplay">⭐ Observation</option>
                        </select></label>
                    </div>
                    <label>What did you observe or want changed? (max 340 chars)
                        <textarea name="message" rows="4" maxlength="340" required placeholder="Example: Day 8 jump feels tight, or add a glowing signpost here..."></textarea>
                    </label>
                    <div class="eh-torchlabs-status" data-eh-torchlabs-status="1"></div>
                    <div class="eh-torchlabs-actions">
                        <button type="button" class="eh-btn-secondary" data-eh-torchlabs-close="1">Cancel</button>
                        <button type="submit" class="eh-btn-primary" data-eh-torchlabs-submit="1">🔥 Send to TorchLabs</button>
                    </div>
                </form>
            </div>
        `;
        document.body.appendChild(ov);
        const ta = ov.querySelector('textarea[name="message"]');
        if (ta && typeof ta.focus === 'function') ta.focus();
    },
    async submitTorchLabsObservation(formEl) {
        const area = formEl.querySelector('[name="area"]')?.value || 'general';
        const category = formEl.querySelector('[name="category"]')?.value || 'bug';
        const ctxLabel = String(formEl.querySelector('[name="contextLabel"]')?.value || '').trim();
        const rawMsg = String(formEl.querySelector('[name="message"]')?.value || '').trim();
        const statusEl = formEl.querySelector('[data-eh-torchlabs-status]');
        const btnEl = formEl.querySelector('[data-eh-torchlabs-submit]');
        const prefixed = (ctxLabel ? '[' + ctxLabel + '] ' : '') + rawMsg;
        const message = prefixed.slice(0, 400);
        if (btnEl) btnEl.disabled = true;
        if (statusEl) statusEl.textContent = 'Sending to TorchLabs Inbox...';
        try {
            const res = await fetch('/api/koinonia/tester-feedback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({ area, category, message })
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok) {
                if (statusEl) statusEl.textContent = (data && data.error) || 'Could not send note.';
                if (btnEl) btnEl.disabled = false;
                return;
            }
            if (statusEl) statusEl.textContent = '✅ Sent to TorchLabs Inbox! Thank you!';
            this.showToast('🔥 TorchLabs note saved! Thank you for testing!');
            setTimeout(() => this.closeTorchLabsFeedbackOverlay(), 650);
        } catch (_err) {
            if (statusEl) statusEl.textContent = 'Network error sending note.';
            if (btnEl) btnEl.disabled = false;
        }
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
        const hud = this.hudState && typeof this.hudState === 'object' ? this.hudState : null;
        const greet = this.greetState && typeof this.greetState === 'object' ? this.greetState : null;
        const hadOpen = Boolean(
            (hud && (hud.statusPopoverOpen || hud.actionsPopoverOpen))
            || (greet && greet.open)
        );
        if (hud) {
            hud.statusPopoverOpen = false;
            hud.actionsPopoverOpen = false;
        }
        if (greet) {
            greet.open = false;
        }
        if (hadOpen && shouldRender && typeof this.renderHUD === 'function') {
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
        this.hudState.actionsPopoverOpen = false;
        this.hudState.statusPopoverOpen = false;
        if (this.isPublicWorldMode()) {
            const nextCollapsed = !Boolean(this.hudState.dockCollapsed);
            this.hudState.dockCollapsed = nextCollapsed;
            this.hudState.dockExpanded = !nextCollapsed;
            if (nextCollapsed) {
                this.hudState.mapStripOpen = false;
            }
        } else if (this.hudState.dockExpanded) {
            this.hudState.dockExpanded = false;
            this.hudState.mapStripOpen = false;
            this.hudState.dockCollapsed = false;
        } else if (this.hudState.mapStripOpen) {
            this.hudState.mapStripOpen = false;
            this.hudState.dockCollapsed = false;
        } else {
            this.hudState.dockExpanded = true;
            this.hudState.dockCollapsed = false;
            this.hudState.mapStripOpen = true;
        }
        this.renderHUD();
    },

    toggleMapStrip() {
        this.audio.playSoftClick();
        const nextOpen = !Boolean(this.hudState.mapStripOpen);
        this.hudState.mapStripOpen = nextOpen;
        if (nextOpen) {
            this.hudState.dockCollapsed = false;
        }
        this.hudState.actionsPopoverOpen = false;
        this.renderHUD();
        if (nextOpen) {
            this.syncMapStripScrollIndicators(true);
        }
    },

    syncMapStripScrollIndicators(nudgeOnFirstOpen = false) {
        if (!this.hudEl) return;
        const wrap = this.hudEl.querySelector('[data-eh-map-strip-wrap]');
        const strip = this.hudEl.querySelector('#ehMapDrawer');
        if (!wrap || !strip) return;

        const leftBtn = wrap.querySelector('[data-eh-map-scroll="left"]');
        const rightBtn = wrap.querySelector('[data-eh-map-scroll="right"]');

        if (!strip.dataset.ehScrollBound) {
            strip.dataset.ehScrollBound = '1';
            strip.addEventListener('scroll', () => {
                this.syncMapStripScrollIndicators(false);
            }, { passive: true });
        }

        const update = () => {
            const scrollLeft = Number(strip.scrollLeft) || 0;
            const clientWidth = Number(strip.clientWidth) || 0;
            const scrollWidth = Number(strip.scrollWidth) || 0;
            const canLeft = scrollLeft > 4;
            const canRight = (scrollLeft + clientWidth) < (scrollWidth - 4);
            wrap.classList.toggle('has-scroll-left', canLeft);
            wrap.classList.toggle('has-scroll-right', canRight);
            if (leftBtn) leftBtn.hidden = !canLeft;
            if (rightBtn) {
                rightBtn.hidden = !canRight;
                if (nudgeOnFirstOpen && canRight && !this._mapStripNudgedOnce) {
                    this._mapStripNudgedOnce = true;
                    rightBtn.classList.add('eh-map-scroll-btn--nudge');
                    setTimeout(() => rightBtn.classList.remove('eh-map-scroll-btn--nudge'), 1900);
                }
            }
        };

        update();
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(update);
        }
    },

    scrollMapStripByDirection(direction) {
        if (!this.hudEl) return;
        const strip = this.hudEl.querySelector('#ehMapDrawer');
        if (!strip) return;
        const dir = direction === 'left' ? -1 : 1;
        const step = Math.max(140, Math.round((Number(strip.clientWidth) || 240) * 0.65));
        const delta = dir * step;
        if (typeof strip.scrollBy === 'function') {
            try {
                strip.scrollBy({ left: delta, behavior: 'smooth' });
            } catch (_err) {
                strip.scrollLeft = (Number(strip.scrollLeft) || 0) + delta;
            }
        } else {
            strip.scrollLeft = (Number(strip.scrollLeft) || 0) + delta;
        }
        this.syncMapStripScrollIndicators(false);
        setTimeout(() => this.syncMapStripScrollIndicators(false), 280);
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

    async open(options = {}) {
        if (this.isOpenFlag) return;
        this.isOpenFlag = true;
        this.mode = 'sanctuary';
        this.state = createOfflineDefaultState();
        this.loadHudModePreference();

        const opts = (options && typeof options === 'object') ? options : {};
        const resolvedActorMode = opts.actorMode === 'guest' ? 'guest' : 'member';
        const isExplorerProfile = Boolean(opts.profile && opts.profile.isExploring);
        const resolvedWorldMode = (opts.worldMode === 'public' || opts.publicMode === true || resolvedActorMode === 'guest' || isExplorerProfile)
            ? 'public'
            : 'member';
        this.publicModeState = {
            active: Boolean(opts.publicMode || resolvedWorldMode === 'public'),
            worldMode: resolvedWorldMode,
            actorMode: resolvedActorMode,
            unlimitedBeta: Boolean(opts.unlimitedBeta),
            publicTimeLimitEnabled: Boolean(opts.publicTimeLimitEnabled),
            profile: opts.profile || null,
            joinCode: opts.joinCode || null,
            campfireCode: opts.campfireCode || null,
            courseSlug: opts.courseSlug || null,
            featuredEvent: opts.featuredEvent || null,
            worldLoop: null,
            publicCoopRoom: null,
            publicCoopCallouts: null,
            onRequestUpgrade: typeof opts.onRequestUpgrade === 'function' ? opts.onRequestUpgrade : null,
            onPublicGameCompleted: typeof opts.onPublicGameCompleted === 'function' ? opts.onPublicGameCompleted : null
        };
        if (this.publicModeState.profile) {
            if (this.publicModeState.profile.displayName) {
                const safeGuestName = formatAvatarFirstName(this.publicModeState.profile.displayName);
                this.publicModeState.profile = { ...this.publicModeState.profile, displayName: safeGuestName };
                if (this.state && this.state.profile) {
                    this.state.profile.display_name = safeGuestName;
                    this.state.profile.full_name = safeGuestName;
                    this.state.profile.first_name = safeGuestName;
                }
            }
            if (this.publicModeState.profile.avatar) {
                const mergedAvatar = this.sanitizeAvatarConfigSafe({
                    ...(this.avatarState.saved || {}),
                    ...(this.avatarState.config || {}),
                    ...this.publicModeState.profile.avatar
                });
                this.avatarState.config = { ...mergedAvatar };
                this.avatarState.saved = { ...mergedAvatar };
                this.avatarState.draft = { ...mergedAvatar };
                this.avatarState.loaded = true;
            }
        }
        this.hudState.dockCollapsed = false;
        this.hudState.dockExpanded = false;
        this.hudState.mapStripOpen = false;

        this.ensureOverlayDOM();
        this.overlayEl.hidden = false;
        this.overlayEl.setAttribute('aria-hidden', 'false');
        document.body.classList.add('eh-body-locked');

        this.bindGlobalListeners();
        this.initRenderer();
        this.renderHUD();
        this.syncTorchLabsFeedbackFab();
        this.syncLeaderOnlinePill();
        this.scheduleHintAutoFade();

        if (this.webglAvailable) {
            this.buildSanctuaryScene();
            this.applyAspectCompensatedViewport();
            this.startLoop();
        } else {
            this.renderWebGLFallback();
            this.startPresenceHeartbeat();
        }

        if (this.isPublicWorldMode()) {
            this.placesState.places = [...PUBLIC_GENERAL_DISTRICTS];
            this.syncSanctuaryMirrorVisuals();
            this.renderHUD();
            await this.fetchPublicWorldLoop();
            void this.fetchFeatureAccessConfig();
            void this.fetchLiveStageData();
            if (this.publicModeState.campfireCode) {
                this.openCampfiresUI({ campfireCode: this.publicModeState.campfireCode });
            } else if (this.publicModeState.courseSlug) {
                this.openSummitTrials({ courseSlug: this.publicModeState.courseSlug });
            } else if (this.publicModeState.joinCode) {
                this.openPublicBuildersCoopModal(this.publicModeState.joinCode);
            }
            if (this.publicModeState.actorMode === 'guest') {
                return;
            }
        }

        if (!this.isPublicWorldMode()) {
            this.maybeShowFirstLaunchBriefing();
        }
        await Promise.all([
            this.fetchState(),
            this.fetchPreferences(),
            this.fetchFeatureAccessConfig(),
            this.fetchMirrorData(),
            this.fetchAvatarConfig(),
            this.fetchUnlocksState({ notifyIfUnclaimed: true }),
            this.fetchStoriesData({ rerenderIfOpen: false }),
            this.fetchPublicWorldLoop()
        ]);
        this.maybePromptMemberAlias();
        if (!this.isPublicWorldMode()) {
            void this.fetchGraceReport({ autoOpenIfDue: true });
        }
        if (!this.publicModeState.unlimitedBeta) {
            this.startPlaytimeHeartbeat();
        }
    },

    close() {
        if (!this.isOpenFlag) return;
        this.isOpenFlag = false;
        this.galleryState.zoomedEventId = null;
        this.graceReportState.autoChecked = false;
        this.avatarState.open = false;
        this.avatarState.dirty = false;
        this.avatarState.savedCamera = null;
        this.avatarState.errorMsg = '';
        this.avatarState.offlineNotice = '';
        this.orbitState.avatarPreviewActive = false;
        this.orbitState.minRadiusOverride = null;
        if (typeof KoinoniaSports !== 'undefined' && KoinoniaSports && typeof KoinoniaSports.isOpen === 'function' && KoinoniaSports.isOpen()) {
            KoinoniaSports.close();
        }
        if (typeof KoinoniaStoryRescue !== 'undefined' && KoinoniaStoryRescue && typeof KoinoniaStoryRescue.isOpen === 'function' && KoinoniaStoryRescue.isOpen()) {
            KoinoniaStoryRescue.close();
        }
        if (typeof KoinoniaObbyCore !== 'undefined' && KoinoniaObbyCore && typeof KoinoniaObbyCore.isOpen === 'function' && KoinoniaObbyCore.isOpen()) {
            KoinoniaObbyCore.close();
        }
        if (typeof KoinoniaAlphaHub !== 'undefined' && KoinoniaAlphaHub && typeof KoinoniaAlphaHub.isOpen === 'function' && KoinoniaAlphaHub.isOpen()) {
            KoinoniaAlphaHub.close();
        }
        if (typeof KoinoniaSummitTrials !== 'undefined' && KoinoniaSummitTrials && typeof KoinoniaSummitTrials.isOpen === 'function' && KoinoniaSummitTrials.isOpen()) {
            KoinoniaSummitTrials.close();
        }
        if (typeof window !== 'undefined' && window.KoinoniaBuildersBay && typeof window.KoinoniaBuildersBay.isOpen === 'function' && window.KoinoniaBuildersBay.isOpen()) {
            window.KoinoniaBuildersBay.close();
        }
        if (typeof window !== 'undefined' && window.KoinoniaSportsFest && typeof window.KoinoniaSportsFest.isOpen === 'function' && window.KoinoniaSportsFest.isOpen()) {
            window.KoinoniaSportsFest.close();
        }
        if (this.liveStageCountdownTimer) {
            clearInterval(this.liveStageCountdownTimer);
            this.liveStageCountdownTimer = null;
        }
        if (typeof window !== 'undefined' && window.KoinoniaCampfiresUI && typeof window.KoinoniaCampfiresUI.isOpen === 'function' && window.KoinoniaCampfiresUI.isOpen()) {
            window.KoinoniaCampfiresUI.close();
        }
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
        this.removeTorchLabsFeedbackFab();
        this.removeLeaderOnlinePill();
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
            if (this.sanctuaryCtx.outerCrowdManager && typeof this.sanctuaryCtx.outerCrowdManager.dispose === 'function') {
                this.sanctuaryCtx.outerCrowdManager.dispose();
            }
            if (this.sanctuaryCtx.reactionFloats && this.sanctuaryCtx.reactionFloats.length > 0) {
                for (let i = 0; i < this.sanctuaryCtx.reactionFloats.length; i += 1) {
                    const rf = this.sanctuaryCtx.reactionFloats[i];
                    if (rf && rf.sprite) {
                        if (rf.sprite.parent) rf.sprite.parent.remove(rf.sprite);
                        disposeObjectTree(rf.sprite);
                    }
                }
                this.sanctuaryCtx.reactionFloats = [];
            }
            if (this.sanctuaryCtx.worldCtx && typeof this.sanctuaryCtx.worldCtx.dispose === 'function') {
                this.sanctuaryCtx.worldCtx.dispose();
            }
            if (this.sanctuaryCtx.scenicHorizon && typeof this.sanctuaryCtx.scenicHorizon.dispose === 'function') {
                this.sanctuaryCtx.scenicHorizon.dispose();
            }
        }
        if (this.rescueCtx && this.rescueCtx.avatarParts) {
            const rescueAvatarParts = this.rescueCtx.avatarParts;
            if (rescueAvatarParts.parent) {
                rescueAvatarParts.parent.remove(rescueAvatarParts);
            }
            const avatarApi = this.getKoinoniaAvatarHelper();
            if (avatarApi && typeof avatarApi.disposeAvatarParts === 'function') {
                avatarApi.disposeAvatarParts(rescueAvatarParts);
            } else {
                disposeObjectTree(rescueAvatarParts);
            }
            this.rescueCtx.avatarParts = null;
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
        if (this.rescueCtx && this.rescueCtx.cameraRig && typeof this.rescueCtx.cameraRig.dispose === 'function') {
            try { this.rescueCtx.cameraRig.dispose(); } catch (_err) {}
            this.rescueCtx.cameraRig = null;
        }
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
        scene.fog = new THREE.FogExp2(0x2a1f36, 0.0038);

        const camera = new THREE.PerspectiveCamera(46, window.innerWidth / Math.max(1, window.innerHeight), 0.25, 480);
        this.placesState.activePlaceSlug = null;
        this.walkingStatusLabel = '';
        this.orbitState.avatarPreviewActive = false;
        this.orbitState.minRadiusOverride = null;
        this.orbitState.azimuth = 0.42;
        this.orbitState.targetAzimuth = 0.42;
        flyCameraToPlace(this.orbitState, null, { isOverview: true, viewportWidth: window.innerWidth });
        this.orbitState.elevation = this.orbitState.targetElevation;
        this.orbitState.radius = this.orbitState.targetRadius;
        this.orbitState.lookX = this.orbitState.targetLookX;
        this.orbitState.lookY = this.orbitState.targetLookY;
        this.orbitState.lookZ = this.orbitState.targetLookZ;

        // v183 — Reusable Scenic Horizon Backdrop (Ocean, Distant Mountain Ring, Drifting Clouds & Layered Sunset/Starry Sky)
        const horizonBuilder = (typeof buildScenicHorizonBackdrop === 'function')
            ? buildScenicHorizonBackdrop
            : (typeof window !== 'undefined' && window.KoinoniaScenicHorizon && typeof window.KoinoniaScenicHorizon.buildScenicHorizonBackdrop === 'function'
                ? window.KoinoniaScenicHorizon.buildScenicHorizonBackdrop
                : null);
        const walkRad = (typeof ISLAND_WALK_RADIUS === 'number' && Number.isFinite(ISLAND_WALK_RADIUS))
            ? ISLAND_WALK_RADIUS
            : 23.2;
        const ecoGraphics = Boolean(this.uiPrefs && this.uiPrefs.graphicsMode === 'eco');
        const initialRest = this.isRestModeActive();
        const isLiveBrowser = typeof window !== 'undefined' && window.location && /^https?:/.test(String(window.location.protocol || ''));
        const _getRtSky = typeof window !== 'undefined' && window.KoinoniaMainMapRig && typeof window.KoinoniaMainMapRig.getManilaTimeOfDayPalette === 'function'
            ? window.KoinoniaMainMapRig.getManilaTimeOfDayPalette
            : null;
        const rtSky = (isLiveBrowser && _getRtSky) ? _getRtSky() : null;
        const rtSkyPhase = rtSky ? rtSky.phase : null;
        let scenicHorizon = null;
        let goldenSkyDome = null;
        let starrySkyDome = null;
        let starField = null;

        if (horizonBuilder) {
            scenicHorizon = horizonBuilder(THREE, scene, {
                islandRadius: walkRad + 1.5,
                ecoGraphics,
                isRestMode: initialRest || Boolean(rtSky && rtSky.isNight),
                timePhase: rtSkyPhase
            });
            goldenSkyDome = scenicHorizon ? scenicHorizon.goldenSkyDome : null;
            starrySkyDome = scenicHorizon ? scenicHorizon.starrySkyDome : null;
            starField = scenicHorizon ? scenicHorizon.starField : null;
        } else {
            goldenSkyDome = createGradientSkyDome(0x1b1938, 0xc8643a, 0x3b223d, 220);
            scene.add(goldenSkyDome);
            starrySkyDome = createGradientSkyDome(0x070b1e, 0x16224a, 0x1e1b4b, 218);
            starrySkyDome.visible = false;
            scene.add(starrySkyDome);
        }

        // Golden-hour / Manila real-time lights (expanded shadow frustum across the spacious 1.48x open-map archipelago)
        const hemi = new THREE.HemisphereLight(rtSky ? rtSky.hemiSky : 0xffeed2, rtSky ? rtSky.hemiGround : 0x3a6445, rtSky ? rtSky.hemiIntensity : 1.04);
        scene.add(hemi);

        const sun = new THREE.DirectionalLight(rtSky ? rtSky.sunHex : 0xffdfa8, rtSky ? rtSky.sunIntensity : 1.85);
        sun.position.set(28, 36, 22);
        sun.castShadow = true;
        sun.shadow.mapSize.width = 1024;
        sun.shadow.mapSize.height = 1024;
        sun.shadow.camera.near = 2;
        sun.shadow.camera.far = 128;
        sun.shadow.camera.left = -38;
        sun.shadow.camera.right = 38;
        sun.shadow.camera.top = 38;
        sun.shadow.camera.bottom = -38;
        sun.shadow.bias = -0.0005;
        scene.add(sun);

        const fillLight = new THREE.DirectionalLight(0x88b4ff, 0.44);
        fillLight.position.set(-28, 16, -24);
        scene.add(fillLight);

        // Floating Archipelago Root (gently bobs above the ocean)
        const islandGroup = new THREE.Group();
        scene.add(islandGroup);

        const rng = mulberry32(42167);
        const worldCtx = createArchipelagoWorld({
            scene,
            islandGroup,
            rng,
            hasScenicHorizon: Boolean(scenicHorizon),
            ecoGraphics,
            isRestMode: initialRest,
            timePhase: rtSkyPhase
        });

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

        // 12-Seat Apostles Campfire Circle surrounding the Burning Bush (v170, indices 0–11, 30° apart)
        const seatingCircle = buildCampfireSeatingCircle(THREE);
        islandGroup.add(seatingCircle.group);

        // Signed-in Player's 3D Pilgrim Avatar (Seat 0 default + Free-Roam & Seat-Picking Controller)
        const seat0 = seatingCircle.seats[0];
        this.selectedSeatIndex = 0;
        const initialPlayerName = this.getLocalPlayerDisplayName();
        const playerAvatar = createPilgrimAvatar({
            name: initialPlayerName,
            colorIndex: 0,
            isSelf: true,
            seated: true,
            avatar: this.avatarState ? this.avatarState.saved : null
        });
        islandGroup.add(playerAvatar.group);
        const playerWalker = createPlayerWalkerController({
            avatar: playerAvatar,
            seat0,
            parentGroup: islandGroup
        });

        // Transient VFX group (water arcs, bloom shockwave, blessing comets, tap-to-walk ripple)
        const vfxGroup = new THREE.Group();
        islandGroup.add(vfxGroup);

        // Live Online Teammates around the 12-seat Burning Bush circle (up to 11 other inner avatars)
        const presenceGroup = new THREE.Group();
        islandGroup.add(presenceGroup);

        // Outer Meadow Crowd Ring (Members 13–48 rendered via shared InstancedMesh)
        const outerCrowdManager = createOuterCrowdManager(islandGroup, THREE);

        // Reusable warm proximity greeting ring highlight (zero per-frame allocations)
        const proximityRing = new THREE.Mesh(
            new THREE.RingGeometry(0.54, 0.72, 24),
            new THREE.MeshBasicMaterial({
                color: 0xf59e0b,
                transparent: true,
                opacity: 0.78,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        proximityRing.rotation.x = -Math.PI / 2;
        proximityRing.position.set(0, 0.6, 0);
        proximityRing.visible = false;
        islandGroup.add(proximityRing);

        // 3D Alpha Youth Sanctuary Relics Ring (scaled cleanly outside the 12-seat campfire circle)
        const relicsMountGroup = new THREE.Group();
        relicsMountGroup.scale.set(1.4, 1.0, 1.4);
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
            outerCrowdManager,
            proximityRing,
            reactionFloats: [],
            relicsMountGroup,
            relicsHandle: null,
            scenicHorizon,
            goldenSkyDome,
            starrySkyDome,
            starField,
            hemiLight: hemi,
            sunLight: sun,
            fillLight,
            rtSkyPhase,
            restModeActive: false,
            activeVfx: [],
            treeStage: 1,
            bloomPulse: 0,
            raycaster: new THREE.Raycaster(),
            _tapNdc: new THREE.Vector2(),
            _groundPlane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.58),
            _groundHit: new THREE.Vector3()
        };

        const currentStage = this.state && this.state.sanctuary ? this.state.sanctuary.tree_stage : 1;
        this.rebuildCommunityTree(currentStage, false);
        this.syncSanctuaryRelics();
        this.syncSanctuaryMirrorVisuals();
        this.applySanctuaryRestModeVisuals(this.isRestModeActive());
        this.applyGraphicsMode();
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
        if (ctx.scenicHorizon && typeof ctx.scenicHorizon.update === 'function') {
            ctx.scenicHorizon.update(this.elapsedTime || 0, ctx.restModeActive);
        }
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
        if (ctx.worldCtx && ctx.worldCtx.storybookTrim && typeof ctx.worldCtx.storybookTrim.setTimeOfDay === 'function') {
            ctx.worldCtx.storybookTrim.setTimeOfDay({
                isRestMode: ctx.restModeActive,
                timePhase: ctx.restModeActive ? 'night' : (ctx.rtSkyPhase || 'day')
            });
        }
    },

    syncSanctuaryMirrorVisuals() {
        const ctx = this.sanctuaryCtx;
        if (!ctx || !ctx.worldCtx) return;
        const isPublic = this.isPublicWorldMode();
        const relicsList = Array.isArray(this.state && this.state.unlockedRelics)
            ? this.state.unlockedRelics
            : (Array.isArray(this.campaignState.unlockedRelics) ? this.campaignState.unlockedRelics : []);
        const goalUnlocked = Boolean(
            this.publicModeState
            && this.publicModeState.worldLoop
            && this.publicModeState.worldLoop.communityGoal
            && this.publicModeState.worldLoop.communityGoal.unlocked
        );
        const hasUpcomingLiveEvent = Boolean(
            (this.publicModeState && this.publicModeState.liveStage && this.publicModeState.liveStage.hasUpcomingEvents)
            || (this.publicModeState && this.publicModeState.featuredEvent)
        );
        syncArchipelagoLandmarks(ctx.worldCtx, {
            places: this.getActiveDistrictPlaces(),
            mirrorData: isPublic ? null : (this.mirrorState && this.mirrorState.data),
            unlockedRelics: isPublic ? [] : relicsList,
            treeStage: ctx.treeStage || 1,
            worldMode: isPublic ? 'public' : 'member',
            communityGoalUnlocked: goalUnlocked,
            hasUpcomingLiveEvent
        });
        if (typeof mountTorchLabsGlbOverrides === 'function') {
            const gfxMode = (this.settings && this.settings.ecoGraphics) ? 'eco' : 'standard';
            void mountTorchLabsGlbOverrides(ctx.worldCtx, {
                graphicsMode: gfxMode,
                loadLandmarkFn: loadTorchLabsLandmark
            });
        }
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
    // LIVE SANCTUARY PRESENCE SYNC & 40+ SMART CROWD (v191 — Unified Guest + Member 4s Live Sync)
    // ========================================================================
    getPeerPresenceKey(peer) {
        if (!peer || typeof peer !== 'object') return '';
        if (peer.actorKey) return String(peer.actorKey).trim();
        if (peer.id !== undefined && peer.id !== null && String(peer.id).trim() !== '') return String(peer.id).trim();
        const yId = Number(peer.youthId !== undefined ? peer.youthId : peer.youth_id);
        if (Number.isInteger(yId) && yId > 0) return `member_${yId}`;
        return '';
    },

    getMyActorKey() {
        if (this.publicModeState && this.publicModeState.profile && this.publicModeState.profile.actorKey) {
            return String(this.publicModeState.profile.actorKey).trim();
        }
        return this.presenceSelfActorKey ? String(this.presenceSelfActorKey).trim() : '';
    },

    startPresenceStream() {
        this.stopPresenceStream();
        if (typeof EventSource === 'undefined') return;
        if (!this.isOpenFlag || this.mode !== 'sanctuary' || this.pausedByVisibility || this.isSubGameOpen()) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (typeof window !== 'undefined' && window.koinoniaAuthStatus === 'offline-readonly') return;
        try {
            const es = new EventSource('/api/koinonia/public/presence/stream', { withCredentials: true });
            this.presenceEventSource = es;
            this.presenceStreamReady = false;
            es.addEventListener('open', () => { this.presenceStreamReady = true; });
            es.addEventListener('snapshot', (ev) => { this.presenceStreamReady = true; try { const d = JSON.parse(ev.data); if (d && d.ok) this.applyPresenceSnapshot(d); } catch (_e) {} });
            es.addEventListener('peer_move', (ev) => { this.presenceStreamReady = true; try { const d = JSON.parse(ev.data); if (d && d.ok && d.peer) this.applyRealtimePeerMove(d.peer); } catch (_e) {} });
            es.addEventListener('peer_remove', (ev) => { try { const d = JSON.parse(ev.data); if (d && d.actorKey) this.applyRealtimePeerRemove(d.actorKey); } catch (_e) {} });
            es.addEventListener('inbox_event', (ev) => { try { const d = JSON.parse(ev.data); if (d && d.notification) this.applyRealtimeInboxEvent(d.notification, d.unreadNotificationsCount); } catch (_e) {} });
            es.addEventListener('error', () => { this.presenceStreamReady = false; });
        } catch (_err) { this.presenceStreamReady = false; }
    },
    stopPresenceStream() {
        this.presenceStreamReady = false;
        if (this.presenceEventSource) { try { this.presenceEventSource.close(); } catch (_err) {} this.presenceEventSource = null; }
    },
    applyRealtimePeerMove(peer) {
        if (!peer || !peer.actorKey) return;
        const myKey = this.getMyActorKey();
        if (myKey && peer.actorKey === myKey) return;
        const nextPeer = { ...peer, isSelf: false };
        const upsert = (arr) => {
            const list = Array.isArray(arr) ? arr.slice() : [];
            const idx = list.findIndex((item) => item && this.getPeerPresenceKey(item) === peer.actorKey);
            if (idx >= 0) list[idx] = { ...list[idx], ...nextPeer }; else list.push(nextPeer);
            return list.slice(0, 60);
        };
        this.presenceMembers = upsert(this.presenceMembers);
        this.presenceVisitors = upsert(this.presenceVisitors);
        this.presenceInnerCircle = upsert(this.presenceInnerCircle).slice(0, CAMPFIRE_SEAT_COUNT);
        const nonSelfCount = this.presenceVisitors.filter((v) => v && !v.isSelf).length;
        const isIncog = Number(this.preferencesState && this.preferencesState.incognito_mode) === 1;
        this.presenceOnlineCount = Math.max(this.presenceOnlineCount || 1, isIncog ? nonSelfCount : nonSelfCount + 1);
        const pillText = isIncog ? `🔒 Hidden (Incognito) · ${this.presenceOnlineCount} online` : `🟢 ${this.presenceOnlineCount} online`;
        (this.hudEl ? this.hudEl.querySelectorAll('[data-eh-online-pill]') : []).forEach((pill) => { pill.textContent = pillText; });
        this.syncLeaderOnlinePill();
        this.syncSanctuaryPresenceSprites();
    },
    applyRealtimePeerRemove(actorKey) {
        if (!actorKey) return;
        const k = String(actorKey);
        const drop = (arr) => (Array.isArray(arr) ? arr.filter((item) => item && this.getPeerPresenceKey(item) !== k) : []);
        this.presenceMembers = drop(this.presenceMembers);
        this.presenceVisitors = drop(this.presenceVisitors);
        this.presenceInnerCircle = drop(this.presenceInnerCircle);
        this.presenceOuterCrowd = drop(this.presenceOuterCrowd);
        this.syncSanctuaryPresenceSprites();
    },
    applyRealtimeInboxEvent(notification, unreadCount) {
        if (!notification || !this.peerInboxState) return;
        const list = Array.isArray(this.peerInboxState.notifications) ? this.peerInboxState.notifications.slice() : [];
        if (!list.some((n) => n && n.id === notification.id)) list.unshift(notification);
        const computedUnread = Number.isFinite(Number(unreadCount)) ? Math.max(0, Number(unreadCount)) : list.filter((n) => n && !n.read).length;
        this.ingestIncomingNotifications({ incomingNotifications: list.slice(0, 25), unreadNotificationsCount: computedUnread });
    },
    startPresenceHeartbeat() {
        this.stopPresenceHeartbeat();
        if (!this.isOpenFlag || this.mode !== 'sanctuary' || this.pausedByVisibility) return;
        this.startPresenceStream();
        void this.sendPresenceHeartbeat({ forcePush: true });
        this.presenceTimer = setInterval(() => {
            if (document.hidden || !this.isOpenFlag || this.mode !== 'sanctuary' || this.isSubGameOpen()) return;
            const nowMs = Date.now();
            if (this.presenceDirty || (nowMs - this.presenceLastPushAt) >= PRESENCE_SSE_KEEPALIVE_MS) void this.sendPresenceHeartbeat({ forcePush: true });
            else if (!this.presenceStreamReady) void this.pollPresenceSnapshot();
        }, PRESENCE_POLL_MS);
    },
    stopPresenceHeartbeat() {
        this.stopPresenceStream();
        if (this.presenceTimer !== null) { clearInterval(this.presenceTimer); this.presenceTimer = null; }
    },

    getLocalPresencePayload() {
        const ctx = this.sanctuaryCtx;
        const walker = ctx && ctx.playerWalker;
        const pos = walker && walker.avatar ? walker.avatar.group.position : null;
        const rotY = walker && walker.avatar ? walker.avatar.group.rotation.y : 0;
        const seatIdx = walker && walker.state === 'seated' && Number.isInteger(walker.currentSeatIndex)
            ? walker.currentSeatIndex
            : null;
        const state = walker ? (walker.state || 'seated') : 'seated';
        return {
            x: pos ? Number(pos.x.toFixed(2)) : 0,
            z: pos ? Number(pos.z.toFixed(2)) : 4.45,
            facingY: Number((Number(rotY) || 0).toFixed(3)),
            heading: Number((Number(rotY) || 0).toFixed(3)),
            seatIndex: seatIdx,
            seat: seatIdx,
            state
        };
    },

    applyPresenceSnapshot(data) {
        if (!data || !data.ok) return;
        if (data.actorKey) {
            this.presenceSelfActorKey = String(data.actorKey);
        }
        const isIncog = typeof data.incognito === 'boolean'
            ? data.incognito
            : (Number(this.preferencesState.incognito_mode) === 1);
        if (typeof data.incognito === 'boolean') {
            this.preferencesState.incognito_mode = data.incognito ? 1 : 0;
        }
        const rawTotal = data.totalOnline !== undefined ? data.totalOnline : data.onlineCount;
        this.presenceOnlineCount = isIncog
            ? Math.max(0, Number(rawTotal) || 0)
            : Math.max(1, Number(rawTotal) || 1);
        const unifiedList = Array.isArray(data.members) && data.members.length > 0
            ? data.members.slice(0, 60)
            : (Array.isArray(data.visitors) ? data.visitors.slice(0, 60) : (Array.isArray(data.peers) ? data.peers.slice(0, 60) : []));
        this.presenceInnerCircle = Array.isArray(data.innerCircle) && data.innerCircle.length > 0
            ? data.innerCircle.slice(0, CAMPFIRE_SEAT_COUNT)
            : unifiedList.slice(0, CAMPFIRE_SEAT_COUNT);
        this.presenceOuterCrowd = Array.isArray(data.outerCrowd)
            ? data.outerCrowd.slice(0, 36)
            : unifiedList.slice(CAMPFIRE_SEAT_COUNT, CAMPFIRE_SEAT_COUNT + 36);
        this.presenceMembers = unifiedList;
        this.presenceVisitors = Array.isArray(data.peers)
            ? data.peers.slice(0, 60)
            : (Array.isArray(data.visitors)
                ? data.visitors.filter((m) => m && !m.isSelf).slice(0, 60)
                : this.presenceMembers.filter((m) => m && !m.isSelf));

        const onlinePills = this.hudEl ? this.hudEl.querySelectorAll('[data-eh-online-pill]') : [];
        const pillText = this.preferencesState.incognito_mode === 1
            ? `🔒 Hidden (Incognito) · ${this.presenceOnlineCount} online`
            : `🟢 ${this.presenceOnlineCount} online`;
        onlinePills.forEach((pill) => {
            pill.textContent = pillText;
        });
        this.syncLeaderOnlinePill();
        if (this.hudState && this.hudState.statusPopoverOpen) {
            this.renderHUD();
        }
        this.ingestIncomingNotifications(data);
        this.syncSanctuaryPresenceSprites();
    },

    ingestIncomingNotifications(data) {
        if (!data || !this.peerInboxState) return;
        this.loadHideGreetingPopupsPref();
        const incoming = Array.isArray(data.incomingNotifications) ? data.incomingNotifications : null;
        if (!incoming) return;
        this.peerInboxState.notifications = incoming;
        this.peerInboxState.unreadCount = Number.isFinite(Number(data.unreadNotificationsCount))
            ? Math.max(0, Number(data.unreadNotificationsCount))
            : incoming.filter((n) => n && !n.read).length;

        let newestUnread = null;
        for (let i = 0; i < incoming.length; i += 1) {
            const item = incoming[i];
            if (!item || !item.id) continue;
            if (!item.read && !this.peerInboxState.seenIds.has(item.id)) {
                this.peerInboxState.seenIds.add(item.id);
                if (!newestUnread) newestUnread = item;
            }
        }

        if (newestUnread && !this.peerInboxState.hidePopups && !this.isSubGameOpen()) {
            this.showIncomingGreetingBanner(newestUnread);
        }
        this.syncGreetingsBadgeUi();
    },

    showIncomingGreetingBanner(notif) {
        if (!notif || !this.hudEl) return;
        this.peerInboxState.bannerNotif = notif;
        if (this.peerInboxState.bannerTimer) {
            clearTimeout(this.peerInboxState.bannerTimer);
            this.peerInboxState.bannerTimer = null;
        }
        let bannerEl = this.hudEl.querySelector('#ehIncomingGreetingBanner');
        if (!bannerEl) {
            bannerEl = document.createElement('div');
            bannerEl.id = 'ehIncomingGreetingBanner';
            bannerEl.className = 'eh-incoming-banner';
            bannerEl.setAttribute('role', 'status');
            bannerEl.setAttribute('aria-live', 'polite');
            this.hudEl.appendChild(bannerEl);
        }
        const safeFrom = escapeHtml(formatAvatarFirstName(notif.fromName || 'Friend'));
        const safeEmoji = escapeHtml(notif.emoteEmoji || (notif.kind === 'coop_invite' ? '⚓' : (notif.kind === 'campfire_invite' ? '🔥' : '👋')));
        const safeLabel = escapeHtml(notif.label || 'Hi there!');
        let primaryActionHtml = '';
        if (notif.kind === 'coop_invite' && notif.code) {
            primaryActionHtml = `<button type="button" class="eh-incoming-btn eh-incoming-btn--primary" data-eh-accept-coop-invite="${escapeHtml(notif.code)}" data-eh-notif-id="${escapeHtml(notif.id)}">⚓ Join Co-Op Squad</button>`;
        } else if (notif.kind === 'campfire_invite' && notif.code) {
            primaryActionHtml = `<button type="button" class="eh-incoming-btn eh-incoming-btn--primary" data-eh-accept-campfire-invite="${escapeHtml(notif.code)}" data-eh-notif-id="${escapeHtml(notif.id)}">🔥 Join Campfire</button>`;
        } else if (notif.fromActorKey) {
            primaryActionHtml = `<button type="button" class="eh-incoming-btn eh-incoming-btn--primary" data-eh-wave-back="${escapeHtml(notif.fromActorKey)}" data-eh-wave-name="${safeFrom}" data-eh-notif-id="${escapeHtml(notif.id)}">👋 Wave Back</button>`;
        }

        bannerEl.hidden = false;
        bannerEl.innerHTML = `
            <div class="eh-incoming-banner__top">
                <span class="eh-incoming-banner__emoji" aria-hidden="true">${safeEmoji}</span>
                <div class="eh-incoming-banner__copy">
                    <strong>${safeFrom}</strong>
                    <span>${safeLabel}</span>
                </div>
                <button type="button" class="eh-incoming-close" data-eh-dismiss-banner="1" aria-label="Dismiss notification">✕</button>
            </div>
            <div class="eh-incoming-banner__actions">
                ${primaryActionHtml}
                <button type="button" class="eh-incoming-btn eh-incoming-btn--ghost" data-eh-hide-popups-now="1">🔕 Hide Pop-ups</button>
            </div>
        `;
        if (this.audio && typeof this.audio.playArrivalChime === 'function') {
            this.audio.playArrivalChime();
        }
        this.peerInboxState.bannerTimer = setTimeout(() => {
            this.dismissIncomingGreetingBanner();
        }, 9000);
    },

    dismissIncomingGreetingBanner() {
        if (this.peerInboxState.bannerTimer) {
            clearTimeout(this.peerInboxState.bannerTimer);
            this.peerInboxState.bannerTimer = null;
        }
        this.peerInboxState.bannerNotif = null;
        const bannerEl = this.hudEl && this.hudEl.querySelector('#ehIncomingGreetingBanner');
        if (bannerEl) {
            bannerEl.hidden = true;
            bannerEl.innerHTML = '';
        }
    },

    syncGreetingsBadgeUi() {
        if (!this.hudEl) return;
        const btn = this.hudEl.querySelector('#ehGreetingsBadgeBtn');
        if (!btn) return;
        const unread = Math.max(0, Number(this.peerInboxState.unreadCount) || 0);
        const hiddenMode = Boolean(this.peerInboxState.hidePopups);
        const showBadge = unread > 0 || hiddenMode;
        btn.hidden = !showBadge;
        if (!showBadge) return;
        if (unread > 0) {
            btn.innerHTML = `${hiddenMode ? '<span aria-hidden="true">🔕</span>' : ''}<span aria-hidden="true">💌</span> <strong data-eh-greetings-count="1">${unread}</strong>`;
            btn.classList.add('eh-greetings-badge--unread');
            btn.setAttribute('aria-label', `${unread} unread greetings or invites`);
        } else {
            btn.innerHTML = `<span aria-hidden="true">🔕</span> <span data-eh-greetings-count="1">0</span>`;
            btn.classList.remove('eh-greetings-badge--unread');
            btn.setAttribute('aria-label', 'Greeting pop-ups hidden — tap to open Greetings Inbox');
        }
    },

    async ackPeerNotifications({ ids = null, all = false } = {}) {
        try {
            const res = await fetch('/api/koinonia/public/inbox/ack', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({ ids, all })
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.peerInboxState.notifications = Array.isArray(data.incomingNotifications) ? data.incomingNotifications : [];
                this.peerInboxState.unreadCount = Number(data.unreadNotificationsCount) || 0;
                this.syncGreetingsBadgeUi();
            }
        } catch (_err) {}
    },

    async refreshMyActiveCampfireForInvite() {
        try {
            const res = await fetch('/api/koinonia/campfires/mine', {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = res.ok ? await res.json().catch(() => null) : null;
            const list = data && Array.isArray(data.campfires) ? data.campfires : [];
            const active = list.find((c) => c && c.inviteCode && (c.status === 'active' || c.status === 'pending_steward' || c.status === 'needs_steward')) || null;
            this.peerInboxState.myCampfireCode = active ? String(active.inviteCode) : null;
            this.peerInboxState.myCampfireName = active ? String(active.displayName || active.presetName || 'My Campfire') : null;
        } catch (_err) {}
    },

    getOnlinePeersForQuickActions() {
        const myKey = this.getMyActorKey();
        const myYouthId = this.getMyYouthId();
        const raw = Array.isArray(this.presenceMembers) && this.presenceMembers.length > 0 ? this.presenceMembers : (Array.isArray(this.presenceVisitors) ? this.presenceVisitors : []);
        const seen = new Set();
        const list = [];
        for (let i = 0; i < raw.length; i += 1) {
            const p = raw[i];
            if (!p || p.isSelf || p.incognito || Number(p.incognito_mode) === 1) continue;
            const key = this.getPeerPresenceKey(p);
            if (!key || (myKey && key === myKey) || seen.has(key)) continue;
            const yId = Number(p.youthId !== undefined ? p.youthId : p.youth_id);
            if (myYouthId > 0 && Number.isInteger(yId) && yId === myYouthId) continue;
            seen.add(key);
            list.push({ actorKey: key, displayName: formatAvatarFirstName(p.displayName || p.firstName || (p.badgeKind === 'guest' ? 'Guest' : 'Friend')), avatar: p.avatar || null, badgeKind: p.badgeKind === 'member' || (Number.isInteger(yId) && yId > 0) ? 'member' : 'guest' });
        }
        return list;
    },
    openQuickActionsModal(initialTab = 'greetings') {
        if (!this.sheetEl) return;
        if (!this.quickActionsState) this.quickActionsState = { tab: 'greetings', targetKey: '__ALL__', emote: 'wave', missionSlug: 'bridge-crossing', sending: false };
        if (initialTab === 'greetings' || initialTab === 'coop') this.quickActionsState.tab = initialTab;
        this.audio.playSoftClick();
        this.closeHudPopovers(false);
        this.renderQuickActionsModal();
        void this.pollPresenceSnapshot().then(() => { if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehQuickActionsModal')) this.renderQuickActionsModal(); });
    },
    renderQuickActionsModal() {
        if (!this.sheetEl) return;
        const st = this.quickActionsState || (this.quickActionsState = { tab: 'greetings', targetKey: '__ALL__', emote: 'wave', missionSlug: 'bridge-crossing', sending: false });
        const peers = this.getOnlinePeersForQuickActions();
        if (st.targetKey !== '__ALL__' && !peers.some((p) => p.actorKey === st.targetKey)) st.targetKey = '__ALL__';
        const selectedPeer = st.targetKey === '__ALL__' ? null : peers.find((p) => p.actorKey === st.targetKey);
        const targetLabel = selectedPeer ? selectedPeer.displayName : `Everyone Online (${peers.length})`;
        const emotes = [['wave', '👋'], ['clap', '👏'], ['heart', '❤️'], ['fire', '🔥'], ['pray', '🙏'], ['star', '⭐']];
        const presets = [
            { code: 'hi_there', label: '👋 Hi there!' }, { code: 'lets_play', label: '🎮 Let’s play!' },
            { code: 'great_work', label: '🌟 Great job!' }, { code: 'welcome', label: '🏝️ Welcome!' },
            { code: 'good_game', label: '🏅 Good game!' }, { code: 'god_bless', label: '🙏 God bless!' },
            { code: 'lets_go', label: '🔥 Let’s go!' }, { code: 'nice_shot', label: '🏀 Nice shot!' }
        ];
        const missions = [
            { slug: 'bridge-crossing', icon: '🌉', title: 'Dual-Switch Bridge Crossing' },
            { slug: 'lantern-relay', icon: '🏮', title: 'Rising-Tide Lantern Relay' },
            { slug: 'supply-rescue', icon: '📦', title: 'Village Supply Rescue' }
        ];
        const recipientChipsHtml = `<button type="button" class="eh-qa-target-chip ${st.targetKey === '__ALL__' ? 'eh-qa-target-chip--active' : ''}" data-eh-qa-target="__ALL__" aria-pressed="${st.targetKey === '__ALL__' ? 'true' : 'false'}"><span aria-hidden="true">🌟</span> <strong>Everyone Online</strong> <span class="eh-qa-count">${peers.length}</span></button>` + peers.map((p) => `<button type="button" class="eh-qa-target-chip ${st.targetKey === p.actorKey ? 'eh-qa-target-chip--active' : ''}" data-eh-qa-target="${escapeHtml(p.actorKey)}" aria-pressed="${st.targetKey === p.actorKey ? 'true' : 'false'}"><span class="eh-avatar-dot" style="background:${escapeHtml(this.getAvatarRobeHex(p.avatar && p.avatar.robeColor))}" aria-hidden="true"></span><span>${escapeHtml(p.displayName)}</span></button>`).join('');
        const modPeerHtml = (selectedPeer && this.canModeratePlayerIgns() && !/^I Am Loved(?: \d+)?$/.test(selectedPeer.displayName || '')) ? `<div style="margin-top:8px;"><button type="button" class="eh-btn-secondary eh-btn-sm" data-eh-censor-ign="1" data-eh-actor-key="${escapeHtml(selectedPeer.actorKey)}">🛡️ Rename ${escapeHtml(selectedPeer.displayName)} → "I Am Loved"</button></div>` : '';
        const emptyNoteHtml = (peers.length === 0 ? '<p class="eh-qa-empty-note">No other visible players are on the island right now (incognito members stay private). You can still host a Co-Op Squad and share your 4-letter code!</p>' : '') + modPeerHtml;
        const tabBodyHtml = st.tab === 'coop'
            ? `<div class="eh-mirror-card"><div class="eh-mirror-card__head"><h4>1. Choose a Builders Bay Mission</h4><span class="eh-mirror-pill">2–4P Co-Op</span></div><div class="eh-qa-mission-grid">${missions.map((m) => `<button type="button" class="eh-qa-mission-btn ${st.missionSlug === m.slug ? 'eh-qa-mission-btn--active' : ''}" data-eh-qa-mission="${escapeHtml(m.slug)}" aria-pressed="${st.missionSlug === m.slug ? 'true' : 'false'}"><span aria-hidden="true">${m.icon}</span> <span>${escapeHtml(m.title)}</span></button>`).join('')}</div></div><div class="eh-mirror-card eh-mirror-card--highlight"><div class="eh-mirror-card__head"><h4>2. Who Should We Invite?</h4><span class="eh-mirror-pill eh-mirror-pill--verified">${peers.length} Online</span></div><div class="eh-qa-target-list" role="group" aria-label="Select Co-Op invite recipient">${recipientChipsHtml}</div>${emptyNoteHtml}<button type="button" class="eh-btn-primary eh-qa-submit-btn" data-eh-qa-send-coop="1" ${st.sending ? 'disabled' : ''}>🚀 Invite ${escapeHtml(targetLabel)} &amp; Open Squad Lobby</button></div>`
            : `<div class="eh-mirror-card"><div class="eh-mirror-card__head"><h4>1. Send To</h4><span class="eh-mirror-pill eh-mirror-pill--verified">${peers.length} Online</span></div><div class="eh-qa-target-list" role="group" aria-label="Select greeting recipient">${recipientChipsHtml}</div>${emptyNoteHtml}</div><div class="eh-mirror-card"><div class="eh-mirror-card__head"><h4>2. Pick Emote &amp; Preset Greeting</h4><span class="eh-mirror-pill">Safe Presets Only</span></div><div class="eh-peer-emotes" role="group" aria-label="Choose emote">${emotes.map(([k, emo]) => `<button type="button" class="eh-greet-emote-btn ${st.emote === k ? 'eh-greet-emote-btn--active' : ''}" data-eh-qa-emote="${escapeHtml(k)}" aria-pressed="${st.emote === k ? 'true' : 'false'}">${emo}</button>`).join('')}</div><div class="eh-peer-preset-grid">${presets.map((p) => `<button type="button" class="eh-greet-phrase-btn" data-eh-qa-send-greeting="${escapeHtml(p.code)}" ${st.sending || peers.length === 0 ? 'disabled' : ''}>${escapeHtml(p.label)}</button>`).join('')}</div></div>`;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;
        this.sheetEl.innerHTML = `<div id="ehQuickActionsModal" class="eh-sheet eh-sheet--mirror eh-public-modal kpub-modal" role="dialog" aria-modal="true" aria-label="Island Quick Actions"><div class="eh-sheet__head"><div><span class="eh-eyebrow">Live Island Fellowship</span><h3>⚡ Quick Actions</h3></div><button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button></div><div class="eh-sheet__body" data-scrollable="1"><div class="eh-qa-tabs" role="tablist"><button type="button" role="tab" class="eh-qa-tab ${st.tab === 'greetings' ? 'eh-qa-tab--active' : ''}" data-eh-qa-tab="greetings" aria-selected="${st.tab === 'greetings' ? 'true' : 'false'}">👋 Send Greetings</button><button type="button" role="tab" class="eh-qa-tab ${st.tab === 'coop' ? 'eh-qa-tab--active' : ''}" data-eh-qa-tab="coop" aria-selected="${st.tab === 'coop' ? 'true' : 'false'}">⚓ Invite to Co-Op</button></div>${tabBodyHtml}<div class="eh-blessings-note">🛡️ Incognito members stay private. Zero free-text chat — safe preset greetings &amp; squad invites only.</div></div></div>`;
    },
    async handleQuickSendGreeting(presetCode) {
        const st = this.quickActionsState;
        if (!st || !presetCode || st.sending) return;
        const peers = this.getOnlinePeersForQuickActions();
        if (peers.length === 0) { this.showToast('No other visible players online to greet right now.'); return; }
        st.sending = true;
        try {
            const isAll = st.targetKey === '__ALL__';
            const selPeer = isAll ? null : peers.find((p) => p.actorKey === st.targetKey);
            const res = await fetch('/api/koinonia/public/cheers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', cache: 'no-store', body: JSON.stringify({ targetActorKey: isAll ? '__ALL__' : st.targetKey, broadcastAll: isAll, presetCode, emote: st.emote || 'wave' }) });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                if (isAll) { peers.forEach((p) => this.spawnReactionFloatOverAvatar(p.actorKey, data.emoteEmoji || '👋')); const c = Number(data.deliveredCount) || peers.length; this.showToast(`${data.emoteEmoji || '👋'} Sent “${data.calloutLabel || 'Hi!'}” to ${c} online player${c === 1 ? '' : 's'}!`); }
                else { this.spawnReactionFloatOverAvatar(st.targetKey, data.emoteEmoji || '👋'); this.showToast(`${data.emoteEmoji || '👋'} Sent “${data.calloutLabel || 'Hi!'}” to ${selPeer ? selPeer.displayName : 'Friend'}!`); }
                this.closeSheet();
            } else { this.showToast((data && data.error) || 'Wait a moment before sending another greeting.'); }
        } catch (_err) { this.showToast('Unable to send greeting right now.'); } finally { st.sending = false; }
    },
    async handleQuickSendCoopInvite() {
        const st = this.quickActionsState;
        if (!st || st.sending) return;
        st.sending = true;
        try {
            const isAll = st.targetKey === '__ALL__';
            const res = await fetch('/api/koinonia/public/peer-invite', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', cache: 'no-store', body: JSON.stringify({ targetActorKey: isAll ? '__ALL__' : st.targetKey, broadcastAll: isAll, inviteKind: 'coop', missionSlug: st.missionSlug || 'bridge-crossing' }) });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok && data.room && data.code) {
                const c = Number(data.deliveredCount) || 0;
                this.showToast(isAll ? (c > 0 ? `⚓ Co-Op invite (${data.code}) sent to ${c} online player${c === 1 ? '' : 's'}! Opening Squad Lobby…` : `⚓ Squad (${data.code}) ready! Share your code or wait for friends.`) : `⚓ Co-Op invite (${data.code}) sent! Opening Squad Lobby…`);
                this.closeSheet();
                await this.openPublicBuildersCoopModal('', { room: data.room, isHost: true });
            } else { this.showToast((data && data.error) || 'Could not send Co-Op invite right now.'); }
        } catch (_err) { this.showToast('Network error sending Co-Op invite.'); } finally { st.sending = false; }
    },

    findPresencePeerRecord(youthId, actorKey = null) {
        const lists = [
            this.presenceInnerCircle,
            this.presenceMembers,
            this.presenceVisitors,
            this.presenceOuterCrowd
        ];
        const yId = Number(youthId);
        for (let l = 0; l < lists.length; l += 1) {
            const arr = lists[l];
            if (!Array.isArray(arr)) continue;
            for (let i = 0; i < arr.length; i += 1) {
                const m = arr[i];
                if (!m) continue;
                if (actorKey && m.actorKey && String(m.actorKey) === String(actorKey)) return m;
                if (Number.isInteger(yId) && yId > 0 && Number(m.youthId) === yId) return m;
            }
        }
        return null;
    },

    renderAvatarShowcaseCardHtml(showcase, displayName, badgeKind = 'member', activeTooltipSlug = null) {
        const isGuest = badgeKind === 'guest';
        const safeName = formatAvatarFirstName(displayName || (isGuest ? 'Guest' : 'Friend'));
        const sc = showcase && typeof showcase === 'object' ? showcase : null;
        const hideBadges = Boolean(sc && sc.hideBadges);
        const highestTitle = !isGuest && !hideBadges && sc && sc.highestTitle ? String(sc.highestTitle) : null;
        const highestTier = (sc && sc.highestTitleTier) || 'starter';
        const highestIcon = (sc && sc.highestTitleIcon) || '🧭';
        const pinned = (!isGuest && !hideBadges && sc && Array.isArray(sc.pinnedBadges)) ? sc.pinnedBadges.slice(0, 3) : [];
        const attended = (!isGuest && !hideBadges && sc && Number.isFinite(Number(sc.attendedEvents))) ? Number(sc.attendedEvents) : null;
        const served = (!isGuest && !hideBadges && sc && Number.isFinite(Number(sc.servedEvents))) ? Number(sc.servedEvents) : null;
        const activeBadge = activeTooltipSlug ? pinned.find((b) => b && b.slug === activeTooltipSlug) : null;

        const titlePillHtml = highestTitle
            ? `<span class="eh-showcase-title-pill eh-tier-pill--${escapeHtml(highestTier)}">${escapeHtml(highestIcon)} ${escapeHtml(highestTitle)}</span>`
            : `<span class="eh-showcase-title-pill eh-tier-pill--starter">${isGuest ? '🏝️ Island Explorer' : '🔥 Torchbearers Friend'}</span>`;

        const badgesHtml = pinned.length > 0
            ? `<div class="eh-showcase-badges" role="group" aria-label="Pinned community badges">
                    ${pinned.map((b) => {
                        const isOpen = activeTooltipSlug === b.slug;
                        return `<button type="button" class="eh-showcase-badge-chip eh-tier-border--${escapeHtml(b.tier || 'starter')} ${isOpen ? 'eh-showcase-badge-chip--active' : ''}" data-eh-showcase-badge="${escapeHtml(b.slug)}" aria-pressed="${isOpen ? 'true' : 'false'}" title="${escapeHtml(b.name)}">
                            <span aria-hidden="true">${escapeHtml(b.icon || '🏅')}</span>
                            <span>${escapeHtml(b.name)}</span>
                        </button>`;
                    }).join('')}
               </div>`
            : '';

        const tooltipHtml = activeBadge
            ? `<div class="eh-showcase-badge-tooltip" role="status">
                    <strong>${escapeHtml(activeBadge.icon || '🏅')} ${escapeHtml(activeBadge.name)}</strong>
                    <span>(${escapeHtml(activeBadge.tierLabel || 'Community')} · ${Number(activeBadge.value) || 0} pts) — ${escapeHtml(activeBadge.howEarned || 'Community milestone')}</span>
               </div>`
            : '';

        const activityParts = [];
        if (attended !== null && attended > 0) activityParts.push(`${attended} ${attended === 1 ? 'Gathering' : 'Gatherings'}`);
        if (served !== null && served > 0) activityParts.push(`${served} ${served === 1 ? 'Event' : 'Events'} Served`);
        const activityStripHtml = !isGuest && !hideBadges && activityParts.length > 0
            ? `<div class="eh-showcase-activity" data-eh-showcase-activity="1">${escapeHtml(activityParts.join(' · '))}</div>`
            : '';

        return `
            <div class="eh-showcase-card" data-eh-avatar-showcase="1">
                <div class="eh-showcase-card__top">
                    <strong class="eh-showcase-card__ign">${escapeHtml(safeName)}</strong>
                    ${titlePillHtml}
                </div>
                ${badgesHtml}
                ${tooltipHtml}
                ${activityStripHtml}
            </div>
        `;
    },

    openPeerActionSheet(peer) {
        if (!peer || !peer.actorKey || !this.sheetEl) return;
        const safeName = formatAvatarFirstName(peer.displayName || peer.firstName || 'Friend');
        const matched = this.findPresencePeerRecord(peer.youthId, peer.actorKey);
        this.peerInboxState.selectedPeer = {
            actorKey: String(peer.actorKey),
            displayName: safeName,
            avatar: peer.avatar || (matched && matched.avatar) || null,
            youthId: Number(peer.youthId) > 0 ? Number(peer.youthId) : (matched && Number(matched.youthId) > 0 ? Number(matched.youthId) : null),
            badgeKind: peer.badgeKind || (matched && matched.badgeKind) || (Number(peer.youthId) > 0 ? 'member' : 'guest'),
            showcase: peer.showcase || (matched && matched.showcase) || null,
            activeTooltipSlug: null
        };
        this.peerInboxState.sending = false;
        this.audio.playSoftClick();
        this.closeHudPopovers(false);
        this.renderPeerActionSheet();
        void this.refreshMyActiveCampfireForInvite().then(() => {
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehPeerActionModal')) {
                this.renderPeerActionSheet();
            }
        });
    },

    renderPeerActionSheet() {
        const peer = this.peerInboxState && this.peerInboxState.selectedPeer;
        if (!peer || !this.sheetEl) return;
        const robeHex = this.getAvatarRobeHex(peer.avatar && peer.avatar.robeColor);
        const showcaseCardHtml = this.renderAvatarShowcaseCardHtml(
            peer.showcase,
            peer.displayName,
            peer.badgeKind,
            peer.activeTooltipSlug || null
        );
        const emotes = [
            ['wave', '👋'],
            ['clap', '👏'],
            ['heart', '❤️'],
            ['fire', '🔥'],
            ['pray', '🙏'],
            ['star', '⭐']
        ];
        const presets = [
            { code: 'hi_there', label: '👋 Hi there!' },
            { code: 'lets_play', label: '🎮 Let’s play!' },
            { code: 'great_work', label: '🌟 Great job!' },
            { code: 'welcome', label: '🏝️ Welcome!' },
            { code: 'good_game', label: '🏅 Good game!' },
            { code: 'god_bless', label: '🙏 God bless!' },
            { code: 'lets_go', label: '🔥 Let’s go!' },
            { code: 'nice_shot', label: '🏀 Nice shot!' }
        ];
        const cfCode = this.peerInboxState.myCampfireCode;
        const cfName = this.peerInboxState.myCampfireName || 'My Campfire';

        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;
        this.sheetEl.innerHTML = `
            <div id="ehPeerActionModal" class="eh-sheet eh-sheet--mirror eh-public-modal kpub-modal" role="dialog" aria-modal="true" aria-label="Friend Actions for ${escapeHtml(peer.displayName)}">
                <div class="eh-sheet__head">
                    <div class="eh-peer-head-chip">
                        <span class="eh-avatar-dot eh-avatar-dot--lg" style="background:${escapeHtml(robeHex)}" aria-hidden="true"></span>
                        <div>
                            <span class="eh-eyebrow">${peer.badgeKind === 'member' ? 'Torchbearers Friend' : 'Island Explorer'}</span>
                            <h3>${escapeHtml(peer.displayName)}</h3>
                        </div>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body" data-scrollable="1">
                    ${showcaseCardHtml}
                    <div class="eh-mirror-card">
                        <div class="eh-mirror-card__head">
                            <h4>👋 Send Greeting / Preset Message</h4>
                            <span class="eh-mirror-pill">Safe Presets Only</span>
                        </div>
                        <div class="eh-peer-emotes" role="group" aria-label="Choose emote">
                            ${emotes.map(([key, emo]) => {
                                const active = this.peerInboxState.selectedEmote === key;
                                return `<button type="button" class="eh-greet-emote-btn ${active ? 'eh-greet-emote-btn--active' : ''}" data-eh-peer-emote="${escapeHtml(key)}" aria-pressed="${active ? 'true' : 'false'}">${emo}</button>`;
                            }).join('')}
                        </div>
                        <div class="eh-peer-preset-grid">
                            ${presets.map((p) => `
                                <button type="button" class="eh-greet-phrase-btn" data-eh-send-peer-greeting="${escapeHtml(p.code)}" ${this.peerInboxState.sending ? 'disabled' : ''}>${escapeHtml(p.label)}</button>
                            `).join('')}
                        </div>
                    </div>

                    <div class="eh-mirror-card eh-mirror-card--highlight">
                        <div class="eh-mirror-card__head">
                            <h4>⚓ Play Together</h4>
                            <span class="eh-mirror-pill eh-mirror-pill--verified">1-Tap Invite</span>
                        </div>
                        <div class="eh-peer-invite-stack">
                            ${peer.youthId && peer.showcase && peer.showcase.roomPrivacy === 'community' ? `<button type="button" class="eh-btn-secondary" data-eh-visit-gallery="${Number(peer.youthId)}">🖼️ Visit ${escapeHtml(peer.displayName)}’s Ember Gallery</button>` : ''}
                            <button type="button" class="eh-btn-primary" data-eh-invite-peer-coop="1" ${this.peerInboxState.sending ? 'disabled' : ''}>⚓ Invite ${escapeHtml(peer.displayName)} to Builders Bay Co-Op</button>
                            ${cfCode ? `<button type="button" class="eh-btn-secondary" data-eh-invite-peer-campfire="${escapeHtml(cfCode)}" ${this.peerInboxState.sending ? 'disabled' : ''}>🔥 Invite to ${escapeHtml(cfName)} (${escapeHtml(cfCode)})</button>` : ''}
                        </div>
                    </div>
                    <div class="eh-blessings-note">🛡️ Youth-safe fellowship: zero free-text chat, zero personal contact details.</div>
                </div>
            </div>
        `;
    },

    async sendPeerGreeting(targetActorKey, presetCode, emoteOverride = null, targetName = '') {
        if (!targetActorKey || !presetCode || this.peerInboxState.sending) return;
        this.peerInboxState.sending = true;
        try {
            const emote = emoteOverride || this.peerInboxState.selectedEmote || 'wave';
            const res = await fetch('/api/koinonia/public/cheers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({ targetActorKey, presetCode, emote })
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.spawnReactionFloatOverAvatar(targetActorKey, data.emoteEmoji || '👋');
                this.showToast(`${data.emoteEmoji || '👋'} Sent “${data.calloutLabel || 'Hi!'}” to ${formatAvatarFirstName(targetName || (this.peerInboxState.selectedPeer && this.peerInboxState.selectedPeer.displayName) || 'Friend')}!`);
                if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehPeerActionModal')) {
                    this.closeSheet();
                }
            } else {
                this.showToast((data && data.error) || 'Wait a moment before sending another greeting.');
            }
        } catch (_err) {
            this.showToast('Unable to send greeting right now.');
        } finally {
            this.peerInboxState.sending = false;
        }
    },

    async sendPeerInvite(targetActorKey, inviteKind, code = null) {
        if (!targetActorKey || this.peerInboxState.sending) return;
        this.peerInboxState.sending = true;
        try {
            const res = await fetch('/api/koinonia/public/peer-invite', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({
                    targetActorKey,
                    inviteKind,
                    code: code || undefined,
                    missionSlug: 'bridge-crossing'
                })
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                if (inviteKind === 'coop' && data.room && data.code) {
                    this.showToast(`⚓ Co-Op invite (${data.code}) sent! Opening your Squad Lobby…`);
                    this.closeSheet();
                    await this.openPublicBuildersCoopModal('', { room: data.room, isHost: true });
                } else {
                    this.showToast(`🔥 Campfire invite (${data.code || code}) sent!`);
                    this.closeSheet();
                }
            } else {
                this.showToast((data && data.error) || 'Could not send invite right now.');
            }
        } catch (_err) {
            this.showToast('Network error sending invite.');
        } finally {
            this.peerInboxState.sending = false;
        }
    },

    openGreetingsInboxModal() {
        if (!this.sheetEl) return;
        this.loadHideGreetingPopupsPref();
        this.audio.playSoftClick();
        this.closeHudPopovers(false);
        const list = Array.isArray(this.peerInboxState.notifications) ? this.peerInboxState.notifications : [];
        const hiddenOn = Boolean(this.peerInboxState.hidePopups);
        const rowsHtml = list.length > 0
            ? list.map((n) => {
                const emoji = escapeHtml(n.emoteEmoji || (n.kind === 'coop_invite' ? '⚓' : (n.kind === 'campfire_invite' ? '🔥' : '👋')));
                const from = escapeHtml(formatAvatarFirstName(n.fromName || 'Friend'));
                const label = escapeHtml(n.label || 'Hi there!');
                let ctaBtn = '';
                if (n.kind === 'coop_invite' && n.code) {
                    ctaBtn = `<button type="button" class="eh-btn-primary eh-btn-sm" data-eh-accept-coop-invite="${escapeHtml(n.code)}" data-eh-notif-id="${escapeHtml(n.id)}">⚓ Join Co-Op Squad</button>`;
                } else if (n.kind === 'campfire_invite' && n.code) {
                    ctaBtn = `<button type="button" class="eh-btn-primary eh-btn-sm" data-eh-accept-campfire-invite="${escapeHtml(n.code)}" data-eh-notif-id="${escapeHtml(n.id)}">🔥 Join Campfire</button>`;
                } else if (n.fromActorKey) {
                    ctaBtn = `<button type="button" class="eh-btn-secondary eh-btn-sm" data-eh-wave-back="${escapeHtml(n.fromActorKey)}" data-eh-wave-name="${from}" data-eh-notif-id="${escapeHtml(n.id)}">👋 Wave Back</button>`;
                }
                return `
                    <div class="eh-inbox-row ${n.read ? 'is-read' : 'is-unread'}">
                        <div class="eh-inbox-row__main">
                            <span class="eh-inbox-row__emoji" aria-hidden="true">${emoji}</span>
                            <div>
                                <strong>${from} ${n.read ? '' : '<span class="eh-mirror-pill eh-mirror-pill--accent">New</span>'}</strong>
                                <div class="eh-inbox-row__label">${label}</div>
                            </div>
                        </div>
                        <div class="eh-inbox-row__act">${ctaBtn}</div>
                    </div>
                `;
            }).join('')
            : '<div class="eh-mirror-card"><p class="eh-mirror-muted" style="margin:0;">No recent greetings or invites yet. Tap any friend’s 3D avatar around the island to say hi or invite them to Builders Bay Co-Op!</p></div>';

        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;
        this.sheetEl.innerHTML = `
            <div id="ehGreetingsInboxModal" class="eh-sheet eh-sheet--mirror eh-public-modal kpub-modal" role="dialog" aria-modal="true" aria-label="Greetings and Invites Inbox">
                <div class="eh-sheet__head">
                    <div>
                        <span class="eh-eyebrow">Koinonia Live Fellowship</span>
                        <h3>💌 Greetings &amp; Invites Inbox</h3>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body" data-scrollable="1">
                    <div class="eh-mirror-card">
                        <label class="eh-privacy-toggle-row" style="margin:0;">
                            <span class="eh-privacy-toggle-row__text">
                                <strong>🔕 Hide Live Greeting Pop-ups</strong>
                                <small>${hiddenOn ? 'Quiet mode active — greetings stay neatly in this inbox.' : 'Show floating pop-ups whenever friends greet or invite you.'}</small>
                            </span>
                            <input type="checkbox" class="eh-privacy-switch" data-eh-local-pref="hideGreetingPopups" ${hiddenOn ? 'checked' : ''}>
                        </label>
                    </div>
                    ${list.some((n) => !n.read) ? `<div style="display:flex;justify-content:flex-end;margin-bottom:8px;"><button type="button" class="eh-btn-secondary eh-btn-sm" data-eh-mark-all-read="1">✓ Mark All Read</button></div>` : ''}
                    <div class="eh-inbox-list">${rowsHtml}</div>
                </div>
            </div>
        `;
    },

    async pollPresenceSnapshot() {
        if (!this.isOpenFlag || this.mode !== 'sanctuary' || this.pausedByVisibility || this.isSubGameOpen()) return;
        if (!navigator.onLine || window.koinoniaAuthStatus === 'offline-readonly') return;
        const usePublicEndpoint = Boolean(
            this.publicModeState && (this.publicModeState.actorMode === 'guest' || this.publicModeState.active)
        );
        const endpoint = usePublicEndpoint ? '/api/koinonia/public/presence' : '/api/koinonia/presence';
        try {
            const res = await fetch(endpoint, {
                method: 'GET',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok) return;
            this.applyPresenceSnapshot(data);
        } catch (_err) {
            // Presence is best-effort and never blocks exploration
        }
    },

    async sendPresenceHeartbeat({ forcePush = false } = {}) {
        if (!this.isOpenFlag || this.mode !== 'sanctuary' || this.pausedByVisibility || this.isSubGameOpen()) return;
        if (!navigator.onLine || window.koinoniaAuthStatus === 'offline-readonly') return;
        const nowMs = Date.now();
        if (!forcePush && (nowMs - this.presenceLastPushAt) < PRESENCE_PUSH_THROTTLE_MS) {
            return;
        }
        this.presenceLastPushAt = nowMs;
        this.presenceDirty = false;
        const usePublicEndpoint = Boolean(
            this.publicModeState && (this.publicModeState.actorMode === 'guest' || this.publicModeState.active)
        );
        try {
            const payload = this.getLocalPresencePayload();
            if (usePublicEndpoint) {
                const res = await fetch('/api/koinonia/public/presence', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    cache: 'no-store',
                    body: JSON.stringify({
                        seat: payload.seatIndex,
                        x: payload.x,
                        z: payload.z,
                        heading: payload.facingY,
                        state: payload.state
                    })
                });
                const data = await res.json().catch(() => null);
                if (res.ok && data && data.ok) {
                    this.applyPresenceSnapshot(data);
                }
                return;
            }
            const res = await fetch('/api/koinonia/presence', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok) return;
            this.applyPresenceSnapshot(data);
        } catch (_err) {
            // Presence is best-effort and never blocks gameplay
        }
    },

    syncSanctuaryPresenceSprites() {
        const ctx = this.sanctuaryCtx;
        if (!ctx || !ctx.presenceGroup || !ctx.presenceMeshes) return;

        // Refresh signed-in or guest player's formatted nickname (<= 8 chars) and saved look
        if (ctx.playerWalker && ctx.playerWalker.avatar) {
            ctx.playerWalker.avatar.setName(this.getLocalPlayerDisplayName());
            if (this.avatarState && !this.avatarState.open && this.avatarState.saved) {
                const ex = this.avatarState.savedExtras || {};
                previewLocalAvatar(ctx.playerWalker, {
                    ...this.avatarState.saved,
                    headwear: ex.headwear || 'none',
                    backGear: ex.backGear || 'none',
                    aura: ex.aura || 'none'
                });
            }
        }

        const myYouthId = this.getMyYouthId();
        const myActorKey = this.getMyActorKey();
        const seats = (ctx.seatingCircle && Array.isArray(ctx.seatingCircle.seats)) ? ctx.seatingCircle.seats : [];
        const mySeatIdx = (ctx.playerWalker && ctx.playerWalker.state === 'seated' && Number.isInteger(ctx.playerWalker.currentSeatIndex))
            ? ctx.playerWalker.currentSeatIndex
            : null;

        const isSelfPeer = (v) => {
            if (!v) return true;
            if (v.isSelf) return true;
            const k = this.getPeerPresenceKey(v);
            if (myActorKey && k && k === myActorKey) return true;
            const yId = Number(v.youthId !== undefined ? v.youthId : v.youth_id);
            if (myYouthId > 0 && Number.isInteger(yId) && yId === myYouthId) return true;
            return false;
        };

        // Inner 12-seat circle + roaming island peers: keyed strictly by actorKey || id || youth_id (NEVER drops null-youth_id Guests!)
        const rawInner = (Array.isArray(this.presenceInnerCircle) && this.presenceInnerCircle.length > 0)
            ? this.presenceInnerCircle
            : (Array.isArray(this.presenceVisitors) ? this.presenceVisitors : []);
        const innerOthers = rawInner
            .filter((v) => {
                if (!v || isSelfPeer(v)) return false;
                if (v.incognito || Number(v.incognito_mode) === 1) return false;
                return Boolean(this.getPeerPresenceKey(v));
            })
            .slice(0, CAMPFIRE_SEAT_COUNT - 1);
        const activeInnerKeys = new Set(innerOthers.map((v) => this.getPeerPresenceKey(v)));

        // Remove & dispose departed inner avatars cleanly
        for (const [peerKey, entry] of ctx.presenceMeshes.entries()) {
            if (!activeInnerKeys.has(peerKey)) {
                ctx.presenceGroup.remove(entry.group);
                if (entry.avatar && typeof entry.avatar.dispose === 'function') {
                    entry.avatar.dispose();
                } else {
                    disposeObjectTree(entry.group);
                }
                ctx.presenceMeshes.delete(peerKey);
            }
        }

        const occupiedSeatIndices = new Set();
        if (mySeatIdx !== null) occupiedSeatIndices.add(mySeatIdx);

        const claimSeat = (preferredSeat) => {
            if (Number.isInteger(preferredSeat) && preferredSeat >= 0 && preferredSeat < seats.length && !occupiedSeatIndices.has(preferredSeat)) {
                occupiedSeatIndices.add(preferredSeat);
                return preferredSeat;
            }
            for (let s = 0; s < seats.length; s += 1) {
                if (!occupiedSeatIndices.has(s)) {
                    occupiedSeatIndices.add(s);
                    return s;
                }
            }
            return null;
        };

        innerOthers.forEach((v, idx) => {
            const peerKey = this.getPeerPresenceKey(v);
            const numericYouthId = Number(v.youthId !== undefined ? v.youthId : v.youth_id);
            const safeYouthId = Number.isInteger(numericYouthId) && numericYouthId > 0 ? numericYouthId : null;
            const safeName = formatAvatarFirstName(v.displayName || v.firstName || (v.badgeKind === 'guest' ? 'Guest' : 'Friend'));
            const rawSeat = v.seat !== undefined ? v.seat : v.seatIndex;
            const hasExplicitSeat = rawSeat !== null && rawSeat !== undefined && Number.isInteger(Number(rawSeat));
            const hasCoords = Number.isFinite(Number(v.x)) && Number.isFinite(Number(v.z));
            const isRoaming = !hasExplicitSeat && (v.state === 'walking' || v.state === 'standing' || hasCoords);
            const preferredSeat = hasExplicitSeat
                ? Number(rawSeat)
                : (Number.isInteger(v.assignedSeatIndex) ? v.assignedSeatIndex : null);
            const chosenSeat = !isRoaming ? claimSeat(preferredSeat) : null;
            const seat = chosenSeat !== null ? seats[chosenSeat] : null;
            const clampedX = Math.max(-28, Math.min(28, Number(v.x) || 0));
            const clampedZ = Math.max(-28, Math.min(28, Number(v.z) || 5.4));
            const targetX = seat ? seat.x : clampedX;
            const targetY = seat ? seat.y : 0.56;
            const targetZ = seat ? seat.z : clampedZ;
            const rawHeading = v.heading !== undefined ? v.heading : v.facingY;
            const targetFacing = seat ? seat.facingY : (Number.isFinite(Number(rawHeading)) ? Number(rawHeading) : 0);
            const poseState = seat ? 'seated' : (v.state === 'walking' ? 'walking' : 'standing');

            const combinedPeerAvatar = v.avatar
                ? {
                    ...v.avatar,
                    ...(v.avatarExtras && typeof v.avatarExtras === 'object' ? v.avatarExtras : {})
                }
                : null;

            const existing = ctx.presenceMeshes.get(peerKey);
            if (existing) {
                existing.youthId = safeYouthId;
                existing.firstName = safeName;
                existing.avatarData = combinedPeerAvatar;
                existing.showcase = v.showcase || null;
                existing.badgeKind = v.badgeKind || (safeYouthId ? 'member' : 'guest');
                existing.seatIndex = chosenSeat;
                existing.targetX = targetX;
                existing.targetY = targetY;
                existing.targetZ = targetZ;
                existing.targetFacing = targetFacing;
                existing.poseState = poseState;
                if (existing.group && existing.group.userData) {
                    existing.group.userData.peerActorKey = peerKey;
                    existing.group.userData.peerName = safeName;
                    existing.group.userData.peerAvatar = combinedPeerAvatar;
                    existing.group.userData.peerShowcase = v.showcase || null;
                }
                if (existing.avatar && typeof existing.avatar.setName === 'function') {
                    existing.avatar.setName(safeName);
                }
                if (combinedPeerAvatar && existing.avatar && typeof existing.avatar.setAvatarAppearance === 'function') {
                    existing.avatar.setAvatarAppearance(combinedPeerAvatar);
                }
                return;
            }

            const hashSeed = peerKey.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
            const colorIdx = 1 + ((Math.abs(Number(v.colorIndex) || hashSeed || idx) + (chosenSeat || idx)) % 11);
            const avatar = createPilgrimAvatar({
                name: safeName,
                colorIndex: colorIdx,
                isSelf: false,
                seated: poseState === 'seated',
                youthId: safeYouthId,
                actorKey: peerKey,
                showNameTag: true,
                avatar: combinedPeerAvatar
            });
            avatar.group.userData.peerActorKey = peerKey;
            avatar.group.userData.peerName = safeName;
            avatar.group.userData.peerAvatar = combinedPeerAvatar;
            avatar.group.userData.peerShowcase = v.showcase || null;
            avatar.group.position.set(targetX, targetY, targetZ);
            avatar.group.rotation.y = targetFacing;
            avatar.setPose(poseState, 0, (chosenSeat || idx) * 1.15);

            ctx.presenceGroup.add(avatar.group);
            ctx.presenceMeshes.set(peerKey, {
                actorKey: peerKey,
                youthId: safeYouthId,
                firstName: safeName,
                avatarData: combinedPeerAvatar,
                showcase: v.showcase || null,
                badgeKind: v.badgeKind || (safeYouthId ? 'member' : 'guest'),
                group: avatar.group,
                avatar,
                seatIndex: chosenSeat,
                targetX,
                targetY,
                targetZ,
                targetFacing,
                poseState,
                phase: (chosenSeat || idx) * 1.15 + idx * 0.4
            });
        });

        // Outer Meadow Crowd Ring (Peers 13–48 rendered via THREE.InstancedMesh, zero floating pills unless tapped/nearby)
        if (ctx.outerCrowdManager && typeof ctx.outerCrowdManager.sync === 'function') {
            const outerOthers = (Array.isArray(this.presenceOuterCrowd) ? this.presenceOuterCrowd : [])
                .filter((v) => v && !isSelfPeer(v) && !v.incognito && Number(v.incognito_mode) !== 1 && Boolean(this.getPeerPresenceKey(v)));
            ctx.outerCrowdManager.sync(outerOthers);
        }
    },

    spawnReactionFloatOverAvatar(targetYouthId, emoji = '🙏') {
        const ctx = this.sanctuaryCtx;
        if (!ctx || !ctx.islandGroup || !Array.isArray(ctx.reactionFloats)) return;
        const id = Number(targetYouthId);
        let wx = 0;
        let wy = 2.6;
        let wz = 0;
        let innerEntry = ctx.presenceMeshes && (ctx.presenceMeshes.get(String(targetYouthId)) || ctx.presenceMeshes.get(`member_${id}`));
        if (!innerEntry && ctx.presenceMeshes) {
            for (const entry of ctx.presenceMeshes.values()) {
                if (entry && Number(entry.youthId) === id && id > 0) {
                    innerEntry = entry;
                    break;
                }
            }
        }
        if (innerEntry && innerEntry.group) {
            wx = innerEntry.group.position.x;
            wy = innerEntry.group.position.y + 2.45;
            wz = innerEntry.group.position.z;
        } else if (ctx.outerCrowdManager && Array.isArray(ctx.outerCrowdManager.activeMembers)) {
            const outerEntry = ctx.outerCrowdManager.activeMembers.find((m) => Number(m.youthId) === id || m.actorKey === String(targetYouthId));
            if (outerEntry) {
                wx = outerEntry.x;
                wy = outerEntry.y + 2.25;
                wz = outerEntry.z;
            }
        }
        const sprite = createReactionFloatSprite(emoji);
        sprite.position.set(wx, wy, wz);
        ctx.islandGroup.add(sprite);
        ctx.reactionFloats.push({
            sprite,
            startY: wy,
            age: 0,
            duration: 1.55
        });
    },

    spawnTapGroundRipple(x, y, z) {
        const ctx = this.sanctuaryCtx;
        if (!ctx || !ctx.vfxGroup) return;
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.18, 0.34, 20),
            new THREE.MeshBasicMaterial({
                color: 0xfdba74,
                transparent: true,
                opacity: 0.85,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x, y + 0.06, z);
        ctx.vfxGroup.add(ring);
        ctx.activeVfx.push({
            kind: 'tap_ripple',
            mesh: ring,
            age: 0,
            duration: 0.55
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

        // Animate Player Pilgrim Avatar: Free-Roam (Thumbstick / WASD / Arrows) OR Auto-Walk / Seated
        if (ctx.playerWalker) {
            const modalOpen = Boolean((this.sheetEl && !this.sheetEl.hidden) || (this.briefingEl && !this.briefingEl.hidden));
            let inX = 0;
            let inZ = 0;
            if (!modalOpen) {
                if (this.inputState.keys.has('KeyA') || this.inputState.keys.has('ArrowLeft')) inX -= 1;
                if (this.inputState.keys.has('KeyD') || this.inputState.keys.has('ArrowRight')) inX += 1;
                if (this.inputState.keys.has('KeyW') || this.inputState.keys.has('ArrowUp')) inZ -= 1;
                if (this.inputState.keys.has('KeyS') || this.inputState.keys.has('ArrowDown')) inZ += 1;
                if (Math.hypot(this.inputState.joyX, this.inputState.joyY) > 0.06) {
                    inX += this.inputState.joyX;
                    inZ += this.inputState.joyY;
                }
            }
            const mag = Math.hypot(inX, inZ);
            if (mag > 0.06) {
                // Camera-relative free-roam direction (zero per-frame allocations)
                const az = Number(this.orbitState.azimuth) || 0;
                const sinAz = Math.sin(az);
                const cosAz = Math.cos(az);
                const worldDx = inX * cosAz + inZ * sinAz;
                const worldDz = -inX * sinAz + inZ * cosAz;
                const moved = stepFreeRoamWalker(ctx.playerWalker, worldDx, worldDz, dt, t);
                if (moved) {
                    if (this.walkingStatusLabel) this.setWalkingStatusLabel('');
                    this.presenceDirty = true;
                    this.presenceLastMoving = true;
                    this.selectedSeatIndex = null;
                    if (ctx.seatingCircle && typeof ctx.seatingCircle.setHighlightedSeat === 'function') {
                        ctx.seatingCircle.setHighlightedSeat(null);
                    }
                    const pPos = ctx.playerWalker.avatar.group.position;
                    this.orbitState.targetLookX = pPos.x * 0.72;
                    this.orbitState.targetLookZ = pPos.z * 0.72;
                    this.orbitState.focusSlug = '__roam__';
                    if ((Date.now() - this.presenceLastPushAt) >= PRESENCE_PUSH_THROTTLE_MS) {
                        void this.sendPresenceHeartbeat({ forcePush: false });
                    }
                }
            } else {
                if (this.presenceLastMoving) {
                    this.presenceLastMoving = false;
                    if (!ctx.playerWalker.activeWalk && ctx.playerWalker.state === 'walking') {
                        ctx.playerWalker.state = 'standing';
                    }
                    if (this.presenceDirty) {
                        void this.sendPresenceHeartbeat({ forcePush: true });
                    }
                }
                const wasAutoWalking = Boolean(this.presenceAutoWalkMoving);
                updatePlayerWalk(ctx.playerWalker, dt, t);
                const isNowAutoWalking = Boolean(ctx.playerWalker && ctx.playerWalker.state === 'walking');
                if (isNowAutoWalking) {
                    this.presenceAutoWalkMoving = true;
                    this.presenceDirty = true;
                    if ((Date.now() - this.presenceLastPushAt) >= PRESENCE_PUSH_THROTTLE_MS) void this.sendPresenceHeartbeat({ forcePush: false });
                } else if (wasAutoWalking) {
                    this.presenceAutoWalkMoving = false;
                    this.presenceDirty = true;
                    void this.sendPresenceHeartbeat({ forcePush: true });
                }
                // v183 — Smooth camera follow tracking the avatar while walking to a tapped landmark
                if (
                    ctx.playerWalker.state === 'walking'
                    && ctx.playerWalker.activeWalk
                    && !ctx.playerWalker.activeWalk.isReturnHome
                    && ctx.playerWalker.activeWalk.targetSlug
                    && !this.orbitState.dragging
                ) {
                    const pPos = ctx.playerWalker.avatar.group.position;
                    const isNarrow = typeof window !== 'undefined' && Number(window.innerWidth) < 620;
                    this.orbitState.targetLookX = pPos.x;
                    this.orbitState.targetLookY = 1.6;
                    this.orbitState.targetLookZ = pPos.z;
                    this.orbitState.targetRadius = isNarrow ? 21.5 : 17.8;
                    this.orbitState.targetElevation = 0.44;
                    this.orbitState.focusSlug = '__walk__';
                }
            }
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
            } else if (fx.kind === 'tap_ripple') {
                const sc = 1 + p * 2.8;
                fx.mesh.scale.set(sc, sc, 1);
                fx.mesh.material.opacity = (1 - p) * 0.85;
            } else if (fx.kind === 'comet') {
                const ang = p * Math.PI * 3.2 + fx.spinOffset;
                const rad = 0.4 + p * 4.5;
                fx.mesh.position.set(Math.cos(ang) * rad, 2.2 + p * 16.5, Math.sin(ang) * rad);
                fx.mesh.material.opacity = (1 - p) * 0.95;
            }
        }

        // Live online teammates around the 12-seat Burning Bush circle (inner 11 others + roaming lerp)
        const playerPos = ctx.playerWalker && ctx.playerWalker.avatar ? ctx.playerWalker.avatar.group.position : null;
        let nearestDist = GREET_PROXIMITY_RADIUS;
        let nearestMember = null;
        const posLerp = dt > 0 ? 1 - Math.exp(-dt * 14.0) : 1;

        if (ctx.presenceMeshes && ctx.presenceMeshes.size > 0) {
            for (const entry of ctx.presenceMeshes.values()) {
                if (entry && entry.group) {
                    entry.group.position.x += (entry.targetX - entry.group.position.x) * posLerp;
                    entry.group.position.y += (entry.targetY - entry.group.position.y) * posLerp;
                    entry.group.position.z += (entry.targetZ - entry.group.position.z) * posLerp;
                    let dYaw = entry.targetFacing - entry.group.rotation.y;
                    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
                    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
                    entry.group.rotation.y += dYaw * posLerp;
                    if (entry.avatar && typeof entry.avatar.setPose === 'function') {
                        entry.avatar.setPose(entry.poseState || 'seated', t, entry.phase || 0);
                    }
                    if (playerPos) {
                        const d = Math.hypot(entry.group.position.x - playerPos.x, entry.group.position.z - playerPos.z);
                        if (d < nearestDist) {
                            nearestDist = d;
                            nearestMember = {
                                youthId: entry.youthId,
                                firstName: entry.firstName,
                                x: entry.group.position.x,
                                y: entry.group.position.y,
                                z: entry.group.position.z,
                                ring: 'inner'
                            };
                        }
                    }
                }
            }
        }

        // Outer Meadow Crowd Ring (InstancedMesh update + proximity check)
        if (ctx.outerCrowdManager) {
            ctx.outerCrowdManager.update(t);
            if (playerPos && Array.isArray(ctx.outerCrowdManager.activeMembers)) {
                const outerList = ctx.outerCrowdManager.activeMembers;
                for (let i = 0; i < outerList.length; i += 1) {
                    const om = outerList[i];
                    const d = Math.hypot(om.x - playerPos.x, om.z - playerPos.z);
                    if (d < nearestDist) {
                        nearestDist = d;
                        nearestMember = om;
                    }
                }
            }
            if (nearestMember && nearestMember.ring === 'outer') {
                ctx.outerCrowdManager.setFocusMember(nearestMember);
            } else if (!this.greetState.open || this.greetState.targetRing !== 'outer') {
                ctx.outerCrowdManager.setFocusMember(null);
            }
        }

        // Update proximity highlight ring & floating "Greet" cue pill (zero per-frame allocations)
        if (ctx.proximityRing) {
            if (nearestMember) {
                ctx.proximityRing.visible = true;
                ctx.proximityRing.position.set(nearestMember.x, nearestMember.y + 0.06, nearestMember.z);
                const ringPulse = 1 + Math.sin(t * 4.5) * 0.08;
                ctx.proximityRing.scale.set(ringPulse, ringPulse, 1);
            } else {
                ctx.proximityRing.visible = false;
            }
        }
        const nextNearId = nearestMember ? Number(nearestMember.youthId) : null;
        if (nextNearId !== this.greetState.nearbyYouthId) {
            this.greetState.nearbyYouthId = nextNearId;
            this.greetState.nearbyName = nearestMember ? nearestMember.firstName : '';
            this.greetState.nearbyRing = nearestMember ? nearestMember.ring : 'inner';
            const cueBtn = this.hudEl && this.hudEl.querySelector('[data-eh-proximity-greet]');
            if (cueBtn) {
                if (nextNearId) {
                    cueBtn.hidden = false;
                    cueBtn.setAttribute('data-eh-greet-youth-id', String(nextNearId));
                    cueBtn.setAttribute('data-eh-greet-name', this.greetState.nearbyName);
                    cueBtn.setAttribute('data-eh-greet-ring', this.greetState.nearbyRing);
                    cueBtn.textContent = `👋 Greet ${this.greetState.nearbyName}`;
                } else {
                    cueBtn.hidden = true;
                }
            }
        }

        // Floating 3D greeting reaction sprites
        if (Array.isArray(ctx.reactionFloats) && ctx.reactionFloats.length > 0) {
            for (let i = ctx.reactionFloats.length - 1; i >= 0; i -= 1) {
                const rf = ctx.reactionFloats[i];
                rf.age += dt;
                const p = rf.age / rf.duration;
                if (p >= 1) {
                    if (rf.sprite && rf.sprite.parent) rf.sprite.parent.remove(rf.sprite);
                    disposeObjectTree(rf.sprite);
                    ctx.reactionFloats.splice(i, 1);
                    continue;
                }
                rf.sprite.position.y = rf.startY + p * 1.45;
                rf.sprite.material.opacity = p < 0.7 ? 1 : Math.max(0, (1 - p) / 0.3);
            }
        }

        // Gently animate unlocked 3D Sanctuary Relics
        if (ctx.relicsHandle) {
            updateSanctuaryRelics(ctx.relicsHandle, dt, t);
        }

        // Animate Reusable Scenic Horizon Backdrop (Ocean shimmer, drifting clouds & stars)
        if (ctx.scenicHorizon && typeof ctx.scenicHorizon.update === 'function') {
            ctx.scenicHorizon.update(t, Boolean(ctx.restModeActive));
        } else if (ctx.starField && ctx.starField.visible) {
            ctx.starField.rotation.y += dt * 0.015;
        }

        // Animate Expanded 3D Archipelago World & District Landmarks (v167–v183)
        if (ctx.worldCtx) {
            updateArchipelagoWorld(ctx.worldCtx, dt, t, this.placesState.activePlaceSlug);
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
        if (this.avatarState && !this.avatarState.loaded && !this.avatarState.loading && typeof this.fetchAvatarConfig === 'function') {
            void this.fetchAvatarConfig();
        }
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
        if (this.avatarState && !this.avatarState.loaded && !this.avatarState.loading && typeof this.fetchAvatarConfig === 'function') {
            void this.fetchAvatarConfig();
        }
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
        // Carry forward any already-resolved island walker avatar look before teardown clears sanctuaryCtx
        const preTeardownAvatar = this.sanctuaryCtx
            && this.sanctuaryCtx.playerWalker
            && this.sanctuaryCtx.playerWalker.avatar
            && this.sanctuaryCtx.playerWalker.avatar.avatarConfig;
        if (this.avatarState && !this.avatarState.loaded && preTeardownAvatar) {
            this.avatarState.saved = this.sanitizeAvatarConfigSafe(preTeardownAvatar);
        }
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

        // Stylized Low-Poly Pilgrim / Shepherd Avatar (v172 KoinoniaAvatar sync + safe legacy fallback) + Warm PointLight Lantern
        const playerGroup = new THREE.Group();
        const spawnX = myCoopPlayer ? (Number(myCoopPlayer.x) || 0) : 0;
        const spawnZ = myCoopPlayer ? (Number(myCoopPlayer.z) || 3.6) : 3.6;
        playerGroup.position.set(spawnX, 0, spawnZ);

        const savedAvatarConfig = (typeof this.getActivePlayerAvatarConfig === 'function'
            ? this.getActivePlayerAvatarConfig()
            : this.sanitizeAvatarConfigSafe(this.avatarState && this.avatarState.saved));
        const avatarApi = this.getKoinoniaAvatarHelper();
        const canUseCustomAvatar = Boolean(
            avatarApi
            && typeof avatarApi.buildAvatarParts === 'function'
            && typeof avatarApi.applyAvatarAppearance === 'function'
            && typeof THREE.Group === 'function'
            && typeof THREE.BoxGeometry === 'function'
            && typeof THREE.DodecahedronGeometry === 'function'
        );

        let avatarParts = null;
        let cloak = null;
        if (canUseCustomAvatar) {
            avatarParts = avatarApi.buildAvatarParts(THREE, savedAvatarConfig, {
                castShadow: true,
                receiveShadow: false,
                scale: 1.82
            });
            avatarParts.position.set(0, 0.02, 0);
            playerGroup.add(avatarParts);
            cloak = avatarParts;
        } else {
            cloak = new THREE.Mesh(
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
        }

        // Preserve distinct Co-Op team color ground indicator (Gold/Coral/Teal/Violet) alongside custom avatar
        let coopTeamRing = null;
        if (isCoop) {
            coopTeamRing = new THREE.Mesh(
                new THREE.RingGeometry(0.68, 0.94, 24),
                new THREE.MeshBasicMaterial({
                    color: myColor.cloak,
                    transparent: true,
                    opacity: 0.62,
                    side: THREE.DoubleSide,
                    depthWrite: false
                })
            );
            coopTeamRing.rotation.x = -Math.PI / 2;
            coopTeamRing.position.y = 0.08;
            coopTeamRing.name = 'coop-local-team-ring';
            playerGroup.add(coopTeamRing);
        }

        // Staff + Swinging Lantern (mirror to opposite side when right-hand prop or angled back-shoulder guitar is equipped)
        const staffGroup = new THREE.Group();
        staffGroup.name = 'rescue-lantern-staff';
        const mirrorStaffSide = Boolean(
            avatarParts
            && savedAvatarConfig
            && (savedAvatarConfig.accessory === 'pilgrim-staff'
                || savedAvatarConfig.accessory === 'lantern'
                || savedAvatarConfig.accessory === 'compass'
                || savedAvatarConfig.accessory === 'guitar')
        );
        staffGroup.position.set(mirrorStaffSide ? -0.54 : (avatarParts ? 0.54 : 0.46), 0.95, 0.22);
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
            cameraRig: (typeof createMainMapCameraRig === 'function' ? createMainMapCameraRig({
                canvas: this.renderer ? this.renderer.domElement : null,
                azimuth: 0,
                elevation: 0.76,
                radius: 16.5,
                minRadius: 8.5,
                maxRadius: 28.0,
                lookX: spawnX,
                lookY: 0.9,
                lookZ: spawnZ,
                followYOffset: 0.9
            }) : null),
            isCoop,
            roomCode: isCoop ? coopRoom.code : null,
            dailySeed,
            lanternLevel,
            baseFogDensity,
            baseLanternDist,
            baseLanternIntensity,
            playerGroup,
            cloak,
            avatarParts,
            avatarConfig: savedAvatarConfig,
            coopTeamRing,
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

        const relMove = ctx.cameraRig
            ? ctx.cameraRig.getCameraRelativeMove(moveX, moveZ)
            : { x: moveX, z: moveZ };
        const mag = Math.hypot(relMove.x, relMove.z);
        const speed = (ctx.slowTimer > 0 ? 4.2 : 8.4) * (mag > 1 ? 1 / mag : 1);
        if (mag > 0.05) {
            const dx = relMove.x * speed * dt;
            const dz = relMove.z * speed * dt;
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
            ctx.facingAngle = typeof stepAvatarHeading === 'function'
                ? stepAvatarHeading(ctx.facingAngle || 0, relMove.x, relMove.z, dt, 14)
                : Math.atan2(relMove.x, relMove.z);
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

        // Smooth Main-Map camera follow (supports drag-orbit, pinch-zoom & wheel zoom)
        if (ctx.cameraRig) {
            ctx.cameraRig.update(this.camera, dt, ctx.playerGroup.position);
        } else {
            const targetCamX = px;
            const targetCamY = 12.2;
            const targetCamZ = pz + 11.2;
            const camLerp = 1 - Math.exp(-dt * 6.5);
            this.camera.position.x += (targetCamX - this.camera.position.x) * camLerp;
            this.camera.position.y += (targetCamY - this.camera.position.y) * camLerp;
            this.camera.position.z += (targetCamZ - this.camera.position.z) * camLerp;
            this.camera.lookAt(px, 0.9, pz);
        }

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
                            <h4 class="eh-briefing-card__title">1. Burning Bush 12-Seat Circle, Free-Roam &amp; Safe Greetings</h4>
                            <p class="eh-briefing-card__copy">Gather around the sacred <strong>Burning Bush</strong> with 12 Apostles camp seats and an outer meadow circle for 40+ online teammates. Walk freely with the thumbstick, <strong>WASD / Arrow keys</strong>, or tap-to-walk, tap any open bench to sit, tap any teammate to send safe preset greetings, and tap <strong>⚙️</strong> anytime for Incognito Privacy, controls &amp; Eco graphics.</p>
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
        if (this.isOpenFlag && this.mode === 'sanctuary') {
            this.renderHUD();
        }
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
                if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehSettingsModal')) {
                    this.renderSettingsModal();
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
        const jobs = [this.fetchCampaignData()];
        const selNum = Number(preselectSession);
        if (selNum === 1 || selNum === 2) {
            jobs.push(this.fetchAlphaObbyData(selNum, { rerenderIfOpen: false }));
        } else {
            if (!this.alphaObbyState.bySession[1]) jobs.push(this.fetchAlphaObbyData(1, { rerenderIfOpen: false }));
            if (!this.alphaObbyState.bySession[2]) jobs.push(this.fetchAlphaObbyData(2, { rerenderIfOpen: false }));
        }
        await Promise.all(jobs);
        if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehCampaignModal')) {
            this.renderCampaignModal();
        }
    },

    getAlphaSessionData(sessionNumber = 1) {
        const num = Number(sessionNumber) === 2 ? 2 : 1;
        this.alphaObbyState.bySession = this.alphaObbyState.bySession || { 1: this.alphaObbyState.session1, 2: this.alphaObbyState.session2 };
        return this.alphaObbyState.bySession[num] || (num === 1 ? this.alphaObbyState.session1 : this.alphaObbyState.session2) || null;
    },

    setAlphaSessionData(sessionNumber, data) {
        const num = Number(sessionNumber) === 2 ? 2 : 1;
        this.alphaObbyState.bySession = this.alphaObbyState.bySession || { 1: null, 2: null };
        this.alphaObbyState.bySession[num] = data;
        if (num === 1) this.alphaObbyState.session1 = data;
        if (num === 2) this.alphaObbyState.session2 = data;
    },

    ensureAlphaSessionBucket(sessionNumber = 1) {
        let bucket = this.getAlphaSessionData(sessionNumber);
        if (!bucket) {
            bucket = {
                checkpoints: { pre: null, after: null },
                personalBest: { pre: null, after: null },
                myResponses: { pre: [], after: [] },
                leaderboards: { pre: [], after: [] },
                callerStanding: { pre: null, after: null }
            };
            this.setAlphaSessionData(sessionNumber, bucket);
        }
        return bucket;
    },

    async fetchAlphaObbyData(sessionNumber = 1, { rerenderIfOpen = false } = {}) {
        const num = Number(sessionNumber) || 1;
        if (num !== 1 && num !== 2) return null;
        this.alphaObbyState.loading = true;
        try {
            const res = await fetch(`/api/koinonia/alpha-obby/${num}`, { credentials: 'same-origin' });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.setAlphaSessionData(num, data);
            }
        } catch (_err) {
            // Keep graceful offline fallback state
        } finally {
            this.alphaObbyState.loading = false;
            if (rerenderIfOpen && this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehCampaignModal')) {
                this.renderCampaignModal();
            }
        }
        return this.getAlphaSessionData(num);
    },

    async saveAlphaObbyCheckpoint(payload, sessionNumber = null) {
        if (!payload || !payload.mode) return null;
        const num = Number(sessionNumber || payload.sessionNumber) === 2 ? 2 : 1;
        const stageNum = Number(payload.stageNum || payload.actNum) || 1;
        try {
            const res = await fetch(`/api/koinonia/alpha-obby/${num}/checkpoint`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Idempotency-Key': `fog-obby-cp-${num}-${payload.mode}-${Date.now()}`
                },
                credentials: 'same-origin',
                body: JSON.stringify({
                    mode: payload.mode,
                    stageNum,
                    actNum: stageNum,
                    elapsedMs: Math.max(0, Math.round(Number(payload.elapsedMs) || 0)),
                    fallsCount: Math.max(0, Math.round(Number(payload.fallsCount) || 0)),
                    spriteFound: Boolean(payload.spriteFound),
                    chosenQuestionKey: payload.chosenQuestionKey || null
                })
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok && data.checkpoint) {
                const bucket = this.ensureAlphaSessionBucket(num);
                bucket.checkpoints = bucket.checkpoints || { pre: null, after: null };
                bucket.checkpoints[payload.mode] = data.checkpoint;
                return data.checkpoint;
            }
        } catch (_err) {
            // Offline outbox queues automatically when offline
        }
        return null;
    },

    async saveAlphaSessionResponses(payload, sessionNumber = null) {
        if (!payload || !payload.mode || !Array.isArray(payload.responses) || payload.responses.length === 0) return null;
        const num = Number(sessionNumber || payload.sessionNumber) === 2 ? 2 : 1;
        try {
            const res = await fetch(`/api/koinonia/alpha-obby/${num}/responses`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Idempotency-Key': `fog-alpha-resp-${num}-${payload.mode}-${Date.now()}`
                },
                credentials: 'same-origin',
                body: JSON.stringify({
                    mode: payload.mode,
                    responses: payload.responses
                })
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok && Array.isArray(data.myResponses)) {
                const bucket = this.ensureAlphaSessionBucket(num);
                bucket.myResponses = bucket.myResponses || { pre: [], after: [] };
                bucket.myResponses[payload.mode] = data.myResponses;
                return data.myResponses;
            }
        } catch (_err) {
            // Offline outbox queues automatically when offline
        }
        return null;
    },

    async fetchAlphaLeaderInsights(sessionNumber = 1, { rerenderIfOpen = true } = {}) {
        const num = typeof sessionNumber === 'object'
            ? (Number(this.campaignState && this.campaignState.selectedSession) === 2 ? 2 : 1)
            : (Number(sessionNumber) === 2 ? 2 : 1);
        const shouldRerender = typeof sessionNumber === 'object'
            ? (sessionNumber.rerenderIfOpen !== false)
            : rerenderIfOpen;
        this.alphaObbyState.leaderInsightsLoading = true;
        try {
            const res = await fetch(`/api/koinonia/alpha-obby/${num}/leader-insights`, { credentials: 'same-origin' });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.alphaObbyState.leaderInsightsBySession = this.alphaObbyState.leaderInsightsBySession || { 1: null, 2: null };
                this.alphaObbyState.leaderInsightsBySession[num] = data;
                if (num === 1) this.alphaObbyState.leaderInsights = data;
            }
        } catch (_err) {
            // Keep existing insights if offline
        } finally {
            this.alphaObbyState.leaderInsightsLoading = false;
            if (shouldRerender && this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehCampaignModal')) {
                this.renderCampaignModal();
            }
        }
        return (this.alphaObbyState.leaderInsightsBySession && this.alphaObbyState.leaderInsightsBySession[num]) || null;
    },

    async completeAlphaObbyRun(payload, sessionNumber = null) {
        if (!payload || !payload.mode) return null;
        const num = Number(sessionNumber || payload.sessionNumber) === 2 ? 2 : 1;
        try {
            const res = await fetch(`/api/koinonia/alpha-obby/${num}/complete`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Idempotency-Key': `fog-obby-done-${num}-${payload.mode}-${Date.now()}`
                },
                credentials: 'same-origin',
                body: JSON.stringify({
                    mode: payload.mode,
                    stagesCleared: 4,
                    actsCleared: 4,
                    elapsedMs: Math.max(60000, Math.round(Number(payload.elapsedMs) || 60000)),
                    fallsCount: Math.max(0, Math.round(Number(payload.fallsCount) || 0)),
                    spriteFound: Boolean(payload.spriteFound),
                    chosenQuestionKey: payload.chosenQuestionKey || null
                })
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                const bucket = this.ensureAlphaSessionBucket(num);
                if (bucket.checkpoints) bucket.checkpoints[payload.mode] = null;
                if (bucket.personalBest && data.personalBest) bucket.personalBest[payload.mode] = data.personalBest;
                if (bucket.leaderboards && Array.isArray(data.leaderboard)) bucket.leaderboards[payload.mode] = data.leaderboard;
                if (bucket.callerStanding && data.callerStanding) bucket.callerStanding[payload.mode] = data.callerStanding;
                return data;
            }
        } catch (_err) {
            return { offlineQueued: true };
        }
        return null;
    },

    openAlphaSession1Obby(mode = 'pre') {
        return this.openAlphaMiniIsland(1, mode);
    },

    openAlphaMiniIsland(sessionNumber = 1, mode = 'pre') {
        const num = Number(sessionNumber) === 2 ? 2 : 1;
        if (this.isRestModeActive()) {
            this.showToast('🌙 Starry Rest Mode is active — 3D courses rest until tomorrow’s Manila reset. My Journey & your Island stay open!');
            return;
        }
        if (!this.webglAvailable) {
            this.showToast('3D Alpha Mini-Island requires WebGL on this device.');
            return;
        }
        const hubEngine = (typeof KoinoniaAlphaHub !== 'undefined' && KoinoniaAlphaHub)
            || (typeof window !== 'undefined' ? window.KoinoniaAlphaHub : null);
        const pack = num === 2
            ? ((typeof KoinoniaAlphaSession2 !== 'undefined' && KoinoniaAlphaSession2)
                || (typeof window !== 'undefined' ? window.KoinoniaAlphaSession2 : null))
            : ((typeof KoinoniaAlphaSession1 !== 'undefined' && KoinoniaAlphaSession1)
                || (typeof window !== 'undefined' ? window.KoinoniaAlphaSession1 : null));
        if (!hubEngine || typeof hubEngine.open !== 'function' || !pack || typeof pack.getHubCampaign !== 'function') {
            this.showToast(`Could not start Session ${num} Mini-Island — please refresh and try again.`);
            return;
        }
        const cleanMode = mode === 'after' ? 'after' : 'pre';
        const campaignDef = pack.getHubCampaign(cleanMode);
        const sessData = this.getAlphaSessionData(num);
        const checkpoint = sessData && sessData.checkpoints ? sessData.checkpoints[cleanMode] : null;
        const existingResponses = sessData && sessData.myResponses && Array.isArray(sessData.myResponses[cleanMode])
            ? sessData.myResponses[cleanMode]
            : [];
        const savedAvatar = this.getActivePlayerAvatarConfig();
        const displayName = this.getLocalPlayerDisplayName();

        this.audio.playSoftClick();
        this.closeSheet();
        this.inputState.keys.clear();
        this.stopLoop();

        try {
            const opened = hubEngine.open(campaignDef, {
                checkpoint,
                existingResponses,
                avatar: savedAvatar,
                avatarConfig: savedAvatar,
                displayName,
                graphicsMode: (this.uiPrefs && this.uiPrefs.graphicsMode) || 'standard',
                isRestMode: this.isRestModeActive(),
                muted: Boolean(this.audio && this.audio.muted),
                onAudioToggle: (muted) => {
                    if (this.audio && Boolean(this.audio.muted) !== Boolean(muted)) {
                        this.audio.toggleMute();
                        this.renderHUD();
                    }
                },
                onSaveResponses: (respPayload) => {
                    void this.saveAlphaSessionResponses(respPayload, num);
                },
                onStageCheckpoint: (cpPayload) => {
                    void this.saveAlphaObbyCheckpoint(cpPayload, num);
                },
                onSaveExit: async (cpPayload) => {
                    await this.saveAlphaObbyCheckpoint(cpPayload, num);
                    const stNum = Number(cpPayload.stageNum || cpPayload.actNum) || 1;
                    this.showToast(`💾 Session ${num} progress saved at Stage ${stNum}/4!`);
                },
                onComplete: async (donePayload) => {
                    return await this.completeAlphaObbyRun(donePayload, num);
                },
                onSwitchMode: (nextMode) => {
                    this.openAlphaMiniIsland(num, nextMode);
                },
                onClose: () => {
                    if (!this.isOpenFlag) return;
                    if (this.webglAvailable) this.startLoop();
                    this.renderHUD();
                    void this.fetchAlphaObbyData(num, { rerenderIfOpen: false });
                    void this.fetchCampaignData();
                    void this.fetchState();
                }
            });
            if (!opened) {
                throw new Error('KoinoniaAlphaHub.open returned false');
            }
        } catch (err) {
            console.error('[AlphaHub]', err);
            try { if (typeof hubEngine.dispose === 'function') hubEngine.dispose(); } catch (_e) {}
            if (this.isOpenFlag && this.webglAvailable) this.startLoop();
            this.showToast(`Could not start Session ${num} Mini-Island — please refresh and try again.`);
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
            avatarConfig: this.sanitizeAvatarConfigSafe(this.avatarState && this.avatarState.saved),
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
            const sessNum = ch ? Number(ch.sessionNumber) : 0;
            if (ch && (sessNum === 1 || sessNum === 2)) {
                const sessData = this.getAlphaSessionData(sessNum) || {};
                const cps = sessData.checkpoints || {};
                const pbs = sessData.personalBest || {};
                const lbs = sessData.leaderboards || {};
                const standings = sessData.callerStanding || {};
                const myResponses = sessData.myResponses || { pre: [], after: [] };
                const preResps = Array.isArray(myResponses.pre) ? myResponses.pre : [];
                const afterResps = Array.isArray(myResponses.after) ? myResponses.after : [];
                const hasTableCard = preResps.length > 0 || afterResps.length > 0;
                const canViewInsights = Boolean(sessData.canViewLeaderInsights);
                const preCp = cps.pre || null;
                const afterCp = cps.after || null;
                const preCpStage = preCp ? Number(preCp.stageNum || preCp.actNum) || 0 : 0;
                const afterCpStage = afterCp ? Number(afterCp.stageNum || afterCp.actNum) || 0 : 0;
                const preBest = pbs.pre || null;
                const afterBest = pbs.after || null;
                const prog = ch.progress || {};
                const standingsOpen = Boolean(this.alphaObbyState.standingsOpen);
                const sTab = this.alphaObbyState.standingsTab === 'after' ? 'after' : 'pre';
                const activeBoard = Array.isArray(lbs[sTab]) ? lbs[sTab] : [];
                const activeCallerStanding = standings[sTab] || null;
                const tableCardOpen = Boolean(this.alphaObbyState.tableCardOpen);
                const tcTab = this.alphaObbyState.tableCardTab === 'after' ? 'after' : 'pre';
                const leaderInsightsOpen = Boolean(canViewInsights && this.alphaObbyState.leaderInsightsOpen);
                const liTab = this.alphaObbyState.leaderInsightsTab === 'after' ? 'after' : 'pre';
                const formatMs = (typeof formatSpeedrunMs === 'function') ? formatSpeedrunMs : ((ms) => `${Math.round((Number(ms) || 0) / 1000)}s`);
                const medalBadge = (m) => (m === 'gold' ? '🥇 Gold' : (m === 'silver' ? '🥈 Silver' : (m === 'bronze' ? '🥉 Bronze' : '')));

                const preMeta = preBest
                    ? `Best: ${formatMs(preBest.bestMs)} · ${medalBadge(preBest.medal)}${preBest.zeroFallCleared ? ' · 👑 Zero-Fall' : ''}`
                    : `4 Stages · 10 Survey Gates · ${preResps.length}/10 answered`;
                const afterMeta = afterBest
                    ? `Best: ${formatMs(afterBest.bestMs)} · ${medalBadge(afterBest.medal)}${afterBest.zeroFallCleared ? ' · 👑 Zero-Fall' : ''}`
                    : `4 Stages · 6 Mastery Locks + 4 Echo Gates · ${afterResps.length}/10 answered`;

                const sessPack = sessNum === 2
                    ? ((typeof KoinoniaAlphaSession2 !== 'undefined' && KoinoniaAlphaSession2)
                        || (typeof window !== 'undefined' ? window.KoinoniaAlphaSession2 : null))
                    : ((typeof KoinoniaAlphaSession1 !== 'undefined' && KoinoniaAlphaSession1)
                        || (typeof window !== 'undefined' ? window.KoinoniaAlphaSession1 : null));
                const gateCatalog = (sessData && sessData.gates) || (sessPack && sessPack.gates) || { pre: [], after: [] };

                const hubCopy = sessNum === 2
                    ? {
                        hubLabel: 'Center Galilean Harbor Table',
                        preTitle: '⚡ Pre-Session: Who Is He? (4 Stages)',
                        preDesc: 'Spoiler-free warm-up across Hall of Fame Plaza, Fact-Check Harbor, Pressure Court & The Storm Boat Deck. 10 reflection gates with private Table Card & auto-pausing timer.',
                        afterTitle: '🔥 Post-Session: More Than a Man (4 Stages)',
                        afterDesc: 'Episode 2 Mastery Mini-Island: Historical Archives, Unconditional Court, Storm of Galilee & True Friend Cove (6 Mastery Locks including Romans 8:28 + 4 Personal Echo Gates).'
                    }
                    : {
                        hubLabel: 'Center Welcome Table',
                        preTitle: '⚡ Pre-Session: Welcome to the Conversation (4 Stages)',
                        preDesc: 'Spoiler-free warm-up across Morning Rush, The Hype Tower, Masks & 24 Hours & The Open Table. 10 survey gates with private Table Card & auto-pausing timer.',
                        afterTitle: '🔥 Post-Session: Life to the Full (4 Stages)',
                        afterDesc: 'Episode 1 Mastery Mini-Island: Beyond the Hype, The Leaking Bucket, Unmasked & Known, and Welcome to the Table (6 Mastery Locks + 4 Personal Echo Gates).'
                    };

                let tableCardPanelHtml = '';
                if (tableCardOpen && hasTableCard) {
                    const tcGates = Array.isArray(gateCatalog[tcTab]) ? gateCatalog[tcTab] : [];
                    const tcList = tcTab === 'after' ? afterResps : preResps;
                    const tcById = new Map(tcList.map((r) => [r.questionId, r]));
                    tableCardPanelHtml = `
                        <div class="eh-companion-card eh-tablecard-panel" data-eh-table-card-panel="1">
                            <div class="eh-obby-standings__head">
                                <span class="eh-companion-card__label">📋 My Session ${sessNum} Table Card (Private)</span>
                                <div class="eh-obby-standings__tabs">
                                    <button type="button" class="eh-mode-btn ${tcTab === 'pre' ? 'eh-mode-btn--active' : ''}" data-eh-table-card-tab="pre">⚡ Pre-Session (${preResps.length}/10)</button>
                                    <button type="button" class="eh-mode-btn ${tcTab === 'after' ? 'eh-mode-btn--active' : ''}" data-eh-table-card-tab="after">🔥 Post-Session (${afterResps.length}/10)</button>
                                </div>
                            </div>
                            <ol class="eh-tablecard-list">
                                ${tcGates.map((g, idx) => {
                                    const ans = tcById.get(g.questionId);
                                    let label = 'Not answered yet';
                                    if (ans) {
                                        if (ans.selectedChoiceKey === 'other' && ans.customAnswerText) {
                                            label = `My Own Answer: "${ans.customAnswerText}"`;
                                        } else {
                                            const chObj = (g.choices || []).find((c) => c.key === ans.selectedChoiceKey);
                                            label = chObj ? chObj.label : ans.selectedChoiceKey;
                                        }
                                    }
                                    return `<li class="eh-tablecard-row"><strong>Q${idx + 1}. ${escapeHtml(g.prompt)}</strong><span>${escapeHtml(label)}</span></li>`;
                                }).join('')}
                            </ol>
                            <p class="eh-chapter-card__sub">Private to you for Saturday’s Fire Circle — zero pressure to share aloud.</p>
                        </div>
                    `;
                }

                let leaderInsightsPanelHtml = '';
                if (leaderInsightsOpen) {
                    const insMap = this.alphaObbyState.leaderInsightsBySession || {};
                    const ins = insMap[sessNum] || (sessNum === 1 ? this.alphaObbyState.leaderInsights : null);
                    const modeIns = ins && ins[liTab] ? ins[liTab] : null;
                    leaderInsightsPanelHtml = `
                        <div class="eh-companion-card eh-leader-insights" data-eh-leader-insights-panel="1">
                            <div class="eh-obby-standings__head">
                                <span class="eh-companion-card__label">📊 Session ${sessNum} Leader Prep Insights (Anonymous)</span>
                                <div class="eh-obby-standings__tabs">
                                    <button type="button" class="eh-mode-btn ${liTab === 'pre' ? 'eh-mode-btn--active' : ''}" data-eh-leader-insights-tab="pre">⚡ Pre-Session</button>
                                    <button type="button" class="eh-mode-btn ${liTab === 'after' ? 'eh-mode-btn--active' : ''}" data-eh-leader-insights-tab="after">🔥 Post-Session</button>
                                </div>
                            </div>
                            ${this.alphaObbyState.leaderInsightsLoading
                                ? '<p class="eh-chapter-card__sub">Loading anonymous group prep insights…</p>'
                                : (modeIns
                                    ? `
                                        <p class="eh-chapter-card__sub">Anonymous respondents: <strong>${Number(modeIns.totalRespondents) || 0}</strong> · Zero youth names or IDs are ever shown.</p>
                                        <div class="eh-insights-questions">
                                            ${(modeIns.questions || []).map((q) => (
                                                `<div class="eh-insights-q">
                                                    <div class="eh-insights-q__title">Stage ${Number(q.stageNum)} · ${escapeHtml(q.prompt)}</div>
                                                    <div class="eh-insights-bars">
                                                        ${(q.choices || []).filter((c) => c.count > 0 || q.totalAnswers === 0).slice(0, 5).map((c) => (
                                                            `<div class="eh-insights-bar-row"><span>${escapeHtml(c.label)}</span><strong>${Number(c.percentage)}% (${Number(c.count)})</strong></div>`
                                                        )).join('')}
                                                    </div>
                                                </div>`
                                            )).join('')}
                                        </div>
                                        ${Array.isArray(modeIns.customNotes) && modeIns.customNotes.length > 0
                                            ? `<div class="eh-insights-notes">
                                                    <span class="eh-companion-card__label">Anonymous Youth Expectations &amp; Own Answers</span>
                                                    <ul>
                                                        ${modeIns.customNotes.map((n) => (
                                                            `<li><small>${escapeHtml(n.questionPrompt)}</small><p>“${escapeHtml(n.text)}”</p></li>`
                                                        )).join('')}
                                                    </ul>
                                               </div>`
                                            : '<p class="eh-chapter-card__sub">No anonymous custom notes submitted yet.</p>'}
                                    `
                                    : '<p class="eh-chapter-card__sub">Unable to load anonymous insights right now.</p>')}
                        </div>
                    `;
                }

                const standingsPanelHtml = standingsOpen
                    ? `
                        <div class="eh-companion-card eh-obby-standings" data-eh-obby-standings-panel="1">
                            <div class="eh-obby-standings__head">
                                <span class="eh-companion-card__label">🏆 Session ${sessNum} Time-Attack Standings (Top 15)</span>
                                <div class="eh-obby-standings__tabs">
                                    <button type="button" class="eh-mode-btn ${sTab === 'pre' ? 'eh-mode-btn--active' : ''}" data-eh-obby-standings-tab="pre">⚡ Pre-Session</button>
                                    <button type="button" class="eh-mode-btn ${sTab === 'after' ? 'eh-mode-btn--active' : ''}" data-eh-obby-standings-tab="after">🔥 Post-Session</button>
                                </div>
                            </div>
                            ${activeCallerStanding && activeCallerStanding.isIncognito
                                ? `<div class="eh-blessings-note">🔒 ${escapeHtml(activeCallerStanding.note || 'Hidden from public rankings (Incognito ON)')}${activeCallerStanding.bestMs ? ` · Your Private Best: ${formatMs(activeCallerStanding.bestMs)}` : ''}</div>`
                                : ''}
                            ${activeBoard.length > 0
                                ? `<ol class="eh-obby-lb-list">${activeBoard.slice(0, 15).map((r) => (
                                    `<li class="eh-obby-lb-row ${r.isSelf ? 'eh-obby-lb-row--self' : ''}">
                                        <span>#${Number(r.rank)} ${escapeHtml(r.displayName)}</span>
                                        <span>${r.zeroFallCleared ? '👑 ' : ''}${formatMs(r.bestMs)} · ${Number(r.bestFalls)}f</span>
                                    </li>`
                                )).join('')}</ol>`
                                : '<p class="eh-chapter-card__sub">No completed runs recorded yet — set the first time!</p>'}
                            <p class="eh-chapter-card__sub">Time-Attack medals and standings celebrate fun, skill, and participation — never a holiness score.</p>
                        </div>
                    `
                    : '';

                this.sheetEl.innerHTML = `
                    <div id="ehCampaignModal" class="eh-sheet eh-sheet--wide" role="dialog" aria-label="Session ${sessNum} Mini-Island Companion">
                        <div class="eh-sheet__head">
                            <div class="eh-sheet__title-wrap">
                                <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo eh-brand-logo--sm">
                                <div>
                                    <div class="eh-brand-pill__micro">FOG PORTAL · SESSION ${sessNum} · MINI-ISLAND SURVEY-CAMPAIGN · ${escapeHtml(ch.weekLabel)}</div>
                                    <h3>${escapeHtml(ch.title)}</h3>
                                    <p>4-Stage Mini-Island · ${escapeHtml(hubCopy.hubLabel)} · Relic: ${escapeHtml(ch.relicName)}</p>
                                </div>
                            </div>
                            <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                        </div>
                        <div class="eh-sheet__body">
                            <button type="button" class="eh-coop-link-btn" style="align-self:flex-start;padding-left:0;" data-eh-campaign-back="1">← Back to All 10 Sessions</button>

                            <div class="eh-companion-card">
                                <span class="eh-companion-card__label">Choose Your 4-Stage Mini-Island Mode</span>
                                <div class="eh-obby-mode-grid">
                                    <div class="eh-obby-mode-card">
                                        <div class="eh-obby-mode-card__title">${escapeHtml(hubCopy.preTitle)}</div>
                                        <p class="eh-obby-mode-card__desc">${escapeHtml(hubCopy.preDesc)}</p>
                                        <div class="eh-obby-mode-card__meta">${escapeHtml(preMeta)}</div>
                                        <button type="button" class="eh-btn-primary eh-btn-full" data-eh-obby-play="pre" data-eh-obby-session="${sessNum}">
                                            ${preCpStage ? `▶ Resume Stage ${preCpStage}/4` : '⚡ Play Pre-Session (Stage 1/4)'}
                                        </button>
                                    </div>
                                    <div class="eh-obby-mode-card eh-obby-mode-card--after">
                                        <div class="eh-obby-mode-card__title">${escapeHtml(hubCopy.afterTitle)}</div>
                                        <p class="eh-obby-mode-card__desc">${escapeHtml(hubCopy.afterDesc)}</p>
                                        <div class="eh-obby-mode-card__meta">${escapeHtml(afterMeta)}</div>
                                        <button type="button" class="eh-btn-primary eh-btn-full" data-eh-obby-play="after" data-eh-obby-session="${sessNum}">
                                            ${afterCpStage ? `▶ Resume Stage ${afterCpStage}/4` : '🔥 Play Post-Session (Stage 1/4)'}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div class="eh-companion-card">
                                <div class="eh-chapter-card__badges">
                                    <span class="eh-relic-chip ${prog.relicUnlocked ? 'eh-relic-chip--earned' : ''}">🏆 Relic: ${escapeHtml(ch.relicName)}</span>
                                    <span class="eh-relic-chip">💧 +20 Water · ✨ +15 Sparks · +15 LP (once)</span>
                                    ${hasTableCard ? '<button type="button" class="eh-btn-secondary" data-eh-table-card-toggle="1">📋 My Table Card</button>' : ''}
                                    ${canViewInsights ? '<button type="button" class="eh-btn-secondary" data-eh-leader-insights-toggle="1">📊 Leader Prep Insights</button>' : ''}
                                    <button type="button" class="eh-btn-secondary" data-eh-obby-standings-toggle="1">🏆 Session ${sessNum} Standings</button>
                                </div>
                            </div>

                            ${tableCardPanelHtml}
                            ${leaderInsightsPanelHtml}
                            ${standingsPanelHtml}

                            <div class="eh-blessings-note">💛 <strong>Keep In Mind:</strong> Nothing is off-limits, and you don’t have to say anything at all.</div>
                        </div>
                    </div>
                `;
                return;
            }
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
        const canManageAnyLeaderControl = typeof this.canManageAnyLeaderControl === 'function'
            ? this.canManageAnyLeaderControl()
            : Boolean(
                cs.canManagePacing
                || (stInfo && stInfo.canManageSettings)
                || (this.placesState && this.placesState.canManagePlaces)
                || (this.featureAccessState && (this.featureAccessState.canManageFeatures || this.featureAccessState.canModerateIgns))
            );
        const activeLeaderTab = ['pacing', 'screentime', 'categories', 'places', 'features', 'moderation', 'testers', 'assets3d'].includes(this.leaderTab)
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
            const stPublicLimitEnabled = stInfo ? Boolean(stInfo.publicTimeLimitEnabled || stInfo.public_time_limit_enabled) : false;
            const stGuestModeEnabled = stInfo && stInfo.guestModeEnabled !== undefined
                ? Boolean(stInfo.guestModeEnabled)
                : true;
            const stWeekday = stInfo ? Number(stInfo.weekdayLimitMin || 60) : 60;
            const stWeekend = stInfo ? Number(stInfo.weekendLimitMin || 75) : 75;
            const stBoostMin = stInfo ? Number(stInfo.specialBoostMin || 0) : 0;
            const stBoostLabel = stInfo ? String(stInfo.specialBoostLabel || '') : '';
            const stMode = stInfo ? String(stInfo.scheduleMode || 'daily') : 'daily';
            const stSquadChatMode = stInfo && stInfo.squadChatMode ? String(stInfo.squadChatMode) : 'off';
            const stSquadChatMinEvents = stInfo && Number.isFinite(Number(stInfo.squadChatMinEvents))
                ? Math.max(1, Math.min(10, Math.floor(Number(stInfo.squadChatMinEvents))))
                : 1;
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
                        <div class="eh-leader-form__row">
                            <label class="eh-leader-check">
                                <input type="checkbox" name="public_time_limit_enabled" ${stPublicLimitEnabled ? 'checked' : ''}>
                                <span>Enforce Time Limit on Public Open-World Beta (/play)</span>
                            </label>
                        </div>
                        <div class="eh-leader-form__row">
                            <label class="eh-leader-check">
                                <input type="checkbox" name="guest_mode_enabled" ${stGuestModeEnabled ? 'checked' : ''}>
                                <span>Enable Public Zero-Login Guest Mode (/play Kill-Switch)</span>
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
                    <form id="ehSquadChatPolicyForm" class="eh-leader-form eh-squad-chat-policy-card" data-eh-squad-chat-policy-form="1">
                        <div class="eh-squad-chat-policy-card__head">
                            <strong>💬 Co-Op Squad Chat Policy</strong>
                            <span class="eh-squad-chat-policy-card__badge">${stSquadChatMode === 'off' ? 'OFF · Callouts Only' : (stSquadChatMode === 'adults_only' ? `18+ · ${stSquadChatMinEvents}+ Events` : `Verified All · ${stSquadChatMinEvents}+ Events`)}</span>
                        </div>
                        <p class="eh-chapter-card__sub">Control room-only Squad Chat across Dawnbreak Co-Op, Sports Fest, and Summit Live Races. Tactical Callouts stay available to all players; Squad Chat messages are ephemeral (never saved to the database) and gated by verified face-to-face FOG check-ins.</p>
                        ${this.mirrorState.squadChatError ? `<div class="eh-coop-error">${escapeHtml(this.mirrorState.squadChatError)}</div>` : ''}
                        <div class="eh-leader-form__grid">
                            <label class="eh-leader-field">
                                <span>Squad Chat Mode</span>
                                <select name="squad_chat_mode" data-eh-squad-chat-mode="1">
                                    <option value="off" ${stSquadChatMode === 'off' ? 'selected' : ''}>OFF (Tactical Callouts Only)</option>
                                    <option value="adults_only" ${stSquadChatMode === 'adults_only' ? 'selected' : ''}>18+ Only (In-Person Verified)</option>
                                    <option value="verified_all" ${stSquadChatMode === 'verified_all' ? 'selected' : ''}>All In-Person Verified</option>
                                </select>
                            </label>
                            <label class="eh-leader-field">
                                <span>Face-to-Face Check-In Threshold (1–10 events)</span>
                                <input type="number" name="squad_chat_min_events" data-eh-squad-chat-min-events="1" min="1" max="10" value="${stSquadChatMinEvents}" required>
                            </label>
                        </div>
                        <div class="eh-squad-chat-presets" role="group" aria-label="Quick Check-In Threshold Presets">
                            <span class="eh-squad-chat-presets__label">Quick Pick:</span>
                            ${[1, 2, 3, 5].map((n) => `<button type="button" class="eh-squad-chat-preset-btn ${stSquadChatMinEvents === n ? 'is-active' : ''}" data-eh-squad-chat-preset="${n}">${n} ${n === 1 ? 'Event' : 'Events'}</button>`).join('')}
                        </div>
                        <button type="submit" class="eh-btn-primary" ${this.mirrorState.savingSquadChatPolicy ? 'disabled' : ''}>
                            ${this.mirrorState.savingSquadChatPolicy ? 'Saving…' : '💬 Save Co-Op Squad Chat Policy'}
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
            } else if (activeLeaderTab === 'features') {
                const fState = this.featureAccessState || { flags: {}, canManageFeatures: false, saving: false, errorMsg: '' };
                const canEditFeat = Boolean(fState.canManageFeatures);
                const fErr = fState.errorMsg ? `<div class="eh-coop-error">${escapeHtml(fState.errorMsg)}</div>` : '';
                const featRowsHtml = this.getFeatureAccessCatalog().map((item) => {
                    const cur = (fState.flags && fState.flags[item.key]) || { state: 'live', note: '' };
                    const st = String(cur.state || 'live');
                    const dis = canEditFeat ? '' : 'disabled';
                    const playtestToggle = item.key === 'campaigns'
                        ? `<label class="eh-playtest-toggle" style="display:flex;align-items:center;gap:6px;margin-top:6px;font-size:12px;color:#334155;"><input type="checkbox" name="playtest_unlock_all_campaigns" ${cur.playtestUnlockAll ? 'checked' : ''} ${dis}> 🔓 Season 1 Playtest Unlock All (Days 1–30)</label>`
                        : '';
                    return `<div class="eh-feature-row" data-eh-feature-row="${escapeHtml(item.key)}"><div class="eh-feature-row__meta"><strong>${escapeHtml(item.icon)} ${escapeHtml(item.label)}</strong><small>${escapeHtml(item.group)}</small>${playtestToggle}</div><div class="eh-feature-row__controls"><select name="state_${escapeHtml(item.key)}" ${dis}><option value="live" ${st === 'live' ? 'selected' : ''}>🟢 Live</option><option value="coming_soon" ${st === 'coming_soon' ? 'selected' : ''}>🔒 Coming Soon</option><option value="leaders_only" ${st === 'leaders_only' ? 'selected' : ''}>👑 Leaders Only</option><option value="hidden" ${st === 'hidden' ? 'selected' : ''}>🙈 Hidden</option></select><input type="text" name="note_${escapeHtml(item.key)}" maxlength="60" value="${escapeHtml(cur.note || '')}" placeholder="${escapeHtml(item.defaultNote || 'Optional note')}" ${dis}></div></div>`;
                }).join('');
                const curAccessMode = String(fState.accessMode || 'open');
                const curGuestEnabled = fState.guestModeEnabled !== false;
                const accessGateHtml = `<div class="eh-feature-row eh-feature-row--gate" style="flex-direction:column;align-items:stretch;gap:8px;margin-bottom:10px;border:1.5px solid #F59E0B;background:#FFFBEB;"><div><strong>🔥 TorchLabs World Access Control</strong><small style="display:block;color:#92400E;">Lock Koinonia to Approved Test Crew &amp; Leaders while testing, or open to all members.</small></div><select name="koinonia_access_mode" ${canEditFeat ? '' : 'disabled'}><option value="open" ${curAccessMode === 'open' ? 'selected' : ''}>🟢 Open to Community</option><option value="testers_only" ${curAccessMode === 'testers_only' ? 'selected' : ''}>🔥 TorchLabs Closed Beta (Approved Testers &amp; Leaders Only)</option></select><label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#78350F;"><input type="checkbox" name="guest_mode_enabled" ${curGuestEnabled ? 'checked' : ''} ${canEditFeat ? '' : 'disabled'}> Allow Public Guest Entry (/play) — automatically paused during Closed Beta</label></div>`;
                leaderBodyHtml = `${fErr}<p class="eh-chapter-card__sub" style="margin-bottom:10px;">Control Koinonia Closed Beta access and which modules/games are Live, Coming Soon, Leaders Only, or Hidden.</p><form id="ehFeatureAccessForm" class="eh-leader-form" data-eh-feature-access-form="1">${accessGateHtml}<div class="eh-feature-list">${featRowsHtml}</div>${canEditFeat ? `<button type="submit" class="eh-btn-primary" ${fState.saving ? 'disabled' : ''}>${fState.saving ? 'Saving…' : '💾 Save Feature Access'}</button>` : '<div class="eh-blessings-note">🔒 View-only. Ask a Superadmin to grant Koinonia Feature Access permission.</div>'}</form>`;
            } else if (activeLeaderTab === 'moderation') {
                const mSt = this.ignModState || (this.ignModState = { loading: false, busyKey: '', players: [], errorMsg: '' });
                if (!mSt.loading && mSt.players.length === 0 && !mSt._fetchedOnce) { mSt._fetchedOnce = true; void this.fetchIgnModerationList(); }
                const mErr = mSt.errorMsg ? `<div class="eh-coop-error">${escapeHtml(mSt.errorMsg)}</div>` : '';
                const rowsHtml = mSt.players.map((p) => `<div class="eh-feature-row"><div class="eh-feature-row__meta"><strong>${p.online ? '🟢 ' : '⚪ '}${escapeHtml(p.displayName)}</strong><small>${p.actorType === 'guest' ? 'Guest' : 'Member'}${p.isLocked ? ' · Shielded 24h' : ''}</small></div><div class="eh-feature-row__controls">${p.isModerated ? '' : `<button type="button" class="eh-btn-secondary eh-btn-sm" data-eh-censor-ign="1" data-eh-actor-key="${escapeHtml(p.actorKey)}" data-eh-actor-type="${escapeHtml(p.actorType)}" data-eh-target-id="${escapeHtml(p.targetId)}">💛 I Am Loved</button>`}${p.isLocked ? `<button type="button" class="eh-btn-secondary eh-btn-sm" data-eh-unlock-ign="1" data-eh-actor-type="${escapeHtml(p.actorType)}" data-eh-target-id="${escapeHtml(p.targetId)}">🔓 Unlock</button>` : ''}</div></div>`).join('');
                leaderBodyHtml = `${mErr}<p class="eh-chapter-card__sub" style="margin-bottom:10px;">Gently replace any unpleasant IGN with <strong>"I Am Loved"</strong> (auto-numbered 1, 2, 3...) and apply a 24-hour nickname shield.</p><div style="margin-bottom:8px;"><button type="button" class="eh-btn-secondary eh-btn-sm" data-eh-refresh-igns="1">🔄 Refresh Player List</button></div><div class="eh-feature-list">${mSt.loading ? '<p class="eh-chapter-card__sub">Loading active IGNs…</p>' : (rowsHtml || '<p class="eh-chapter-card__sub">No active player IGNs found yet.</p>')}</div>`;
            } else if (activeLeaderTab === 'testers') {
                const tc = this.testCrewState || (this.testCrewState = { loading: false, query: '', testers: [], candidates: [], feedback: [], errorMsg: '' });
                if (!tc.loading && !tc._fetchedOnce) { tc._fetchedOnce = true; void this.fetchTestCrewData(''); }
                const tcErr = tc.errorMsg ? `<div class="eh-coop-error">${escapeHtml(tc.errorMsg)}</div>` : '';
                const scopeDefs = [
                    ['playtest_all_days', 'Days 1–30'],
                    ['preview_coming_soon', 'Preview Soon'],
                    ['test_alpha_youth', 'Alpha'],
                    ['test_dawnbreak', 'Dawnbreak'],
                    ['test_sports_builders', 'Sports/Bay'],
                    ['can_submit_feedback', 'Feedback']
                ];
                const candHtml = tc.candidates.length > 0
                    ? `<div class="eh-feature-list" style="margin-bottom:10px;">${tc.candidates.map((c) => `<div class="eh-feature-row"><div class="eh-feature-row__meta"><strong>${escapeHtml(c.name)}</strong><small>${escapeHtml(c.affiliationType || 'Member')}</small></div><button type="button" class="eh-btn-secondary eh-btn-sm" data-eh-add-tester="${Number(c.youthId)}">＋ Add Tester</button></div>`).join('')}</div>`
                    : '';
                const testersHtml = tc.testers.map((t) => {
                    const checks = scopeDefs.map(([sk, sl]) => `<label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;margin-right:8px;"><input type="checkbox" name="scope_${sk}" ${t.scopes && t.scopes[sk] ? 'checked' : ''}>${sl}</label>`).join('');
                    return `<form class="eh-feature-row" data-eh-tester-row-form="${Number(t.youthId)}" style="flex-direction:column;align-items:stretch;gap:6px;">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                            <strong>🧪 ${escapeHtml(t.name)} <small style="font-weight:500;color:#64748B;">(${escapeHtml(t.affiliationType || 'Member')})</small></strong>
                            <div style="display:flex;gap:6px;">
                                <button type="submit" class="eh-btn-primary eh-btn-sm">Save</button>
                                <button type="button" class="eh-btn-secondary eh-btn-sm" data-eh-revoke-tester="${Number(t.youthId)}">Revoke</button>
                            </div>
                        </div>
                        <div style="display:flex;flex-wrap:wrap;gap:4px;">${checks}</div>
                    </form>`;
                }).join('');
                const fbHtml = tc.feedback.map((f) => `<div class="eh-feature-row"><div class="eh-feature-row__meta"><strong>${f.status === 'resolved' ? '✅' : '💡'} ${escapeHtml(f.name)} · ${escapeHtml(f.area)} (${escapeHtml(f.category)})</strong><small>${escapeHtml(f.message)}</small></div>${f.status === 'open' ? `<button type="button" class="eh-btn-secondary eh-btn-sm" data-eh-resolve-feedback="${Number(f.id)}">✓ Resolve</button>` : '<small style="color:#10B981;font-weight:700;">Resolved</small>'}</div>`).join('');
                leaderBodyHtml = `${tcErr}
                    <p class="eh-chapter-card__sub" style="margin-bottom:8px;">Grant per-user Test Crew scopes without giving Admin access, and review tester feedback notes.</p>
                    <form data-eh-tester-search-form="1" style="display:flex;gap:6px;margin-bottom:10px;">
                        <input type="text" name="q" value="${escapeHtml(tc.query || '')}" placeholder="Search member by name…" style="flex:1;padding:6px 10px;border-radius:8px;border:1px solid #CBD5E1;">
                        <button type="submit" class="eh-btn-secondary eh-btn-sm">🔍 Search</button>
                    </form>
                    ${candHtml}
                    <div class="eh-feature-list" style="margin-bottom:12px;">${tc.loading ? '<p class="eh-chapter-card__sub">Loading Test Crew…</p>' : (testersHtml || '<p class="eh-chapter-card__sub">No Test Crew members added yet.</p>')}</div>
                    <strong style="display:block;font-size:12.5px;margin-bottom:6px;">📥 Tester Feedback Inbox (${tc.feedback.length})</strong>
                    <div class="eh-feature-list">${fbHtml || '<p class="eh-chapter-card__sub">No tester notes yet.</p>'}</div>`;
            } else if (activeLeaderTab === 'assets3d' && this.canManageTestCrew()) {
                const aSt = this.torchLabsAssetsState || (this.torchLabsAssetsState = { loading: false, loaded: false, budgets: null, slots: [], files: [], errorMsg: '' });
                if (!aSt.loading && !aSt._fetchedOnce) { aSt._fetchedOnce = true; void this.fetchTorchLabsAssets(); }
                const aErr = aSt.errorMsg ? `<div class="eh-coop-error">${escapeHtml(aSt.errorMsg)}</div>` : '';
                const b = aSt.budgets || { maxFileBytes: 358400, maxTriangles: 8000, maxMaterials: 6, maxTextureDimension: 512 };
                const maxKb = Math.round((Number(b.maxFileBytes) || 358400) / 1024);
                const maxTris = Number(b.maxTriangles) || 8000;
                const maxMats = Number(b.maxMaterials) || 6;
                const maxTex = Number(b.maxTextureDimension) || 512;
                const cliCmd = 'node scripts/validate-torchlabs-glb.js public/models/torchlabs/your-model.glb';
                const slotsRowsHtml = (Array.isArray(aSt.slots) ? aSt.slots : []).map((sl) => {
                    const isGlb = sl.status === 'active_glb';
                    const badgeCls = isGlb ? 'eh-assets3d-pill eh-assets3d-pill--active' : 'eh-assets3d-pill';
                    const badgeTxt = isGlb ? `✅ Active .glb (${sl.file || ''})` : '🌿 Procedural Storybook';
                    return `<div class="eh-assets3d-row">
                        <div class="eh-assets3d-row__meta">
                            <strong>${escapeHtml(sl.label || sl.slug)}</strong>
                            <small><code>${escapeHtml(sl.slug)}</code> · max ${Number(sl.maxTriangles || maxTris).toLocaleString('en-US')} tris</small>
                        </div>
                        <span class="${badgeCls}">${escapeHtml(badgeTxt)}</span>
                    </div>`;
                }).join('');
                const filesRowsHtml = (Array.isArray(aSt.files) ? aSt.files : []).map((f) => {
                    const st = f.stats || {};
                    const kb = ((Number(st.fileBytes) || 0) / 1024).toFixed(2);
                    const tris = Number(st.triangleCount) || 0;
                    const mats = Number(st.materialCount) || 0;
                    const statusBadge = f.ok
                        ? '<span class="eh-assets3d-pill eh-assets3d-pill--active">✅ PASS</span>'
                        : '<span class="eh-assets3d-pill eh-assets3d-pill--fail">❌ FAIL</span>';
                    return `<div class="eh-assets3d-row">
                        <div class="eh-assets3d-row__meta">
                            <strong>📦 ${escapeHtml(f.fileName)}</strong>
                            <small>${escapeHtml(kb)} KB · ${tris.toLocaleString('en-US')} tris · ${mats} mat${mats === 1 ? '' : 's'}</small>
                        </div>
                        ${statusBadge}
                    </div>`;
                }).join('');
                leaderBodyHtml = `${aErr}
                    <div class="eh-assets3d-card" data-eh-assets3d-panel="1">
                        <div class="eh-assets3d-head">
                            <strong>📱 Mobile 60 FPS .glb Budgets (Auto Procedural Fallback)</strong>
                            <button type="button" class="eh-btn-secondary eh-btn-sm" data-eh-refresh-assets3d="1" ${aSt.loading ? 'disabled' : ''}>${aSt.loading ? 'Scanning…' : '🔄 Refresh'}</button>
                        </div>
                        <div class="eh-assets3d-budgets">
                            <span class="eh-assets3d-chip">📦 &le; ${maxKb} KB</span>
                            <span class="eh-assets3d-chip">🔺 &le; ${maxTris.toLocaleString('en-US')} tris</span>
                            <span class="eh-assets3d-chip">🎨 &le; ${maxMats} materials</span>
                            <span class="eh-assets3d-chip">🖼️ &le; ${maxTex}px textures</span>
                            <span class="eh-assets3d-chip">🔒 .glb only · Zero external URIs</span>
                        </div>
                        <div class="eh-assets3d-cli">
                            <code>${escapeHtml(cliCmd)}</code>
                            <button type="button" class="eh-btn-secondary eh-btn-sm" data-eh-copy-glb-cli="1">📋 Copy CLI</button>
                        </div>
                        <div class="eh-assets3d-section-title">🏝️ Whitelisted Landmark Slots (${(aSt.slots || []).length})</div>
                        <div class="eh-assets3d-list">${aSt.loading && !aSt.loaded ? '<p class="eh-chapter-card__sub">Loading slots…</p>' : (slotsRowsHtml || '<p class="eh-chapter-card__sub">No slots found in manifest.</p>')}</div>
                        <div class="eh-assets3d-section-title">📂 Validated .glb Files in public/models/torchlabs/ (${(aSt.files || []).length})</div>
                        <div class="eh-assets3d-list">${aSt.loading && !aSt.loaded ? '<p class="eh-chapter-card__sub">Validating .glb files…</p>' : (filesRowsHtml || '<p class="eh-chapter-card__sub">No .glb files found yet.</p>')}</div>
                    </div>`;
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
                        <button type="button" class="eh-leader-tab ${activeLeaderTab === 'features' ? 'eh-leader-tab--active' : ''}" data-eh-leader-tab="features">🎛️ Feature Access</button>
                        ${this.canModeratePlayerIgns() ? `<button type="button" class="eh-leader-tab ${activeLeaderTab === 'moderation' ? 'eh-leader-tab--active' : ''}" data-eh-leader-tab="moderation">🛡️ IGN Shield</button>` : ''}
                        ${this.canManageTestCrew() ? `<button type="button" class="eh-leader-tab ${activeLeaderTab === 'testers' ? 'eh-leader-tab--active' : ''}" data-eh-leader-tab="testers">🧪 Test Crew</button>` : ''}
                        ${this.canManageTestCrew() ? `<button type="button" class="eh-leader-tab ${activeLeaderTab === 'assets3d' ? 'eh-leader-tab--active' : ''}" data-eh-leader-tab="assets3d">🎨 3D Assets</button>` : ''}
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
                            <div class="kst-head-nav"><button type="button" class="kst-back-link" data-eh-open-public-play="1" data-eh-alpha-back-hub="1">← Play Hub</button><div class="eh-brand-pill__micro">FOG PORTAL · ${escapeHtml(settings.seasonLabel || 'Alpha Youth Series')}</div></div>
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
                        <button type="button" class="eh-icon-btn eh-icon-btn--audio ${this.audio.muted ? 'eh-icon-btn--muted' : ''}" data-ember-haven-action="toggle-mute" aria-label="Toggle sound"><span class="eh-audio-icon" aria-hidden="true">${muteIcon}</span></button>
                        <button type="button" class="eh-icon-btn" data-ember-haven-action="return-sanctuary" aria-label="Return to Sanctuary">← Island</button>
                    </div>
                </div>
                <div class="eh-toast-region" data-eh-toast-region="1" aria-live="polite"></div>
                <div class="eh-chapter-prompt-banner" data-eh-chapter-prompt="1" aria-live="polite" hidden></div>
                <div class="eh-rescue-controls">
                    <div class="eh-joystick-zone kmc-joy-pad" data-eh-joystick="1" aria-label="Movement joystick">
                        <span class="kmc-joy-hit" aria-hidden="true"></span>
                        <div class="eh-joystick-knob kmc-joy-knob" data-eh-joystick-knob="1"></div>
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
            this.hudEl.classList.remove('eh-hud--sanctuary', 'eh-hud--map-open', 'eh-hud--avatar-preview');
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
                        <button type="button" class="eh-icon-btn eh-icon-btn--audio ${this.audio.muted ? 'eh-icon-btn--muted' : ''}" data-ember-haven-action="toggle-mute" aria-label="Toggle sound"><span class="eh-audio-icon" aria-hidden="true">${muteIcon}</span></button>
                        <button type="button" class="eh-icon-btn" data-ember-haven-action="return-sanctuary" aria-label="Return to Sanctuary">← Island</button>
                    </div>
                </div>
                <div class="eh-toast-region" data-eh-toast-region="1" aria-live="polite"></div>
                <div class="eh-rescue-controls">
                    <div class="eh-joystick-zone kmc-joy-pad" data-eh-joystick="1" aria-label="Movement joystick">
                        <span class="kmc-joy-hit" aria-hidden="true"></span>
                        <div class="eh-joystick-knob kmc-joy-knob" data-eh-joystick-knob="1"></div>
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
        this.hudEl.classList.toggle('eh-hud--avatar-preview', Boolean(this.avatarState && this.avatarState.open));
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
        const isUnlimitedPublicBeta = Boolean(
            this.publicModeState && this.publicModeState.active && !this.publicModeState.publicTimeLimitEnabled
        );
        const isRestMode = Boolean(!isUnlimitedPublicBeta && st && st.enabled && st.isRestMode);
        const phaseLabel = this.publicModeState && this.publicModeState.actorMode === 'guest'
            ? `Guest · ${(this.publicModeState.profile && this.publicModeState.profile.displayName) || 'Explorer'}`
            : (mirrorData && mirrorData.growthJourney
                ? `Phase ${Number(mirrorData.growthJourney.phaseNumber) || 1} · ${mirrorData.growthJourney.phaseName || 'Encounter'}`
                : 'Real-Life Mirror');

        const isFullView = this.hudState.mode === 'full';
        const statusOpen = Boolean(this.hudState.statusPopoverOpen);
        const dockExpanded = Boolean(this.hudState.dockExpanded);
        const dockCollapsed = Boolean(this.hudState.dockCollapsed);
        const mapStripVisible = Boolean(this.hudState.mapStripOpen && !dockCollapsed);
        this.hudEl.classList.toggle('eh-hud--map-open', mapStripVisible);
        const actionsOpen = Boolean(!dockExpanded && !dockCollapsed && this.hudState.actionsPopoverOpen);
        const showHint = !this.hudState.hintDismissed;

        let screenTimeChipHtml = '';
        let screenTimePopoverChipHtml = '';
        if (this.publicModeState && this.publicModeState.actorMode === 'guest') {
            screenTimeChipHtml = '<button type="button" class="eh-stat-chip eh-stat-chip--upgrade" data-eh-public-upgrade="1">✨ Save Progress</button>';
            screenTimePopoverChipHtml = '<button type="button" class="eh-status-popover__chip" data-eh-public-upgrade="1">✨ Save Progress &amp; Join</button>';
        } else if (!isUnlimitedPublicBeta && st && st.enabled) {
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

        const isPublicWorld = this.isPublicWorldMode();
        const activePlaces = this.getActiveDistrictPlaces();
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
            ? `🔒 Hidden (Incognito) · ${onlineCount} online`
            : `🟢 ${onlineCount} online`;

        const myYouthId = this.getMyYouthId();
        const myActorKey = this.getMyActorKey();
        const rosterMembers = Array.isArray(this.presenceMembers) ? this.presenceMembers.slice(0, 60) : [];
        const rosterHtml = rosterMembers.length > 0
            ? `<div class="eh-online-roster-wrap">
                    <div class="eh-online-roster__head">
                        <span>Online Around Burning Bush (${onlineCount})</span>
                        <span>${rosterMembers.length} shown</span>
                    </div>
                    <div class="eh-online-roster" role="list" aria-label="Online community members">
                        ${rosterMembers.map((m) => {
                            const peerKey = this.getPeerPresenceKey(m);
                            const id = Number(m.youthId);
                            const isMe = Boolean(m.isSelf)
                                || (myActorKey && peerKey && peerKey === myActorKey)
                                || (myYouthId > 0 && Number.isInteger(id) && id === myYouthId);
                            const safeName = escapeHtml(formatAvatarFirstName(m.displayName || m.firstName || 'Friend'));
                            const seatNum = m.seat !== undefined && m.seat !== null ? Number(m.seat) : (Number.isInteger(m.assignedSeatIndex) ? m.assignedSeatIndex : null);
                            const seatTag = seatNum !== null && Number.isInteger(seatNum)
                                ? `Seat ${seatNum + 1}`
                                : (m.ring === 'outer' ? 'Meadow' : (m.badgeKind === 'guest' ? 'Guest · Island' : 'Island'));
                            const greetBtn = isMe
                                ? '<span class="eh-online-roster__you">You</span>'
                                : `<button type="button" class="eh-online-roster__greet" data-eh-peer-actions="${escapeHtml(peerKey)}" data-eh-peer-name="${safeName}" data-eh-peer-kind="${escapeHtml(m.badgeKind || (Number.isInteger(id) && id > 0 ? 'member' : 'guest'))}">👋 Greet</button>`;
                            return `
                                <div class="eh-online-roster__row" role="listitem" data-eh-peer-key="${escapeHtml(peerKey)}">
                                    <span class="eh-online-roster__dot" aria-hidden="true"></span>
                                    <span class="eh-online-roster__name">${safeName}</span>
                                    <span class="eh-online-roster__seat">${escapeHtml(seatTag)}</span>
                                    ${greetBtn}
                                </div>
                            `;
                        }).join('')}
                    </div>
               </div>`
            : '';

        const savedRobeHex = this.getAvatarRobeHex(this.avatarState && this.avatarState.saved && this.avatarState.saved.robeColor);
        const statusPopoverHtml = `
            <div id="ehStatusPopover" class="eh-status-popover" role="region" aria-label="Koinonia Status" ${statusOpen ? '' : 'hidden'}>
                <div class="eh-status-popover__head">
                    <span class="eh-brand-pill__micro">BURNING BUSH · 12-SEAT CIRCLE</span>
                    ${isIncognito ? '<span class="eh-status-popover__incognito-tag">🔒 Hidden (Incognito)</span>' : `<span class="eh-status-popover__sub">${escapeHtml(this.getLocalPlayerDisplayName())}</span>`}
                </div>
                <div class="eh-status-popover__avatar-row">
                    <span class="eh-status-popover__avatar-meta">
                        <span class="eh-avatar-dot" style="background:${escapeHtml(savedRobeHex)}" aria-hidden="true"></span>
                        <span>Island Avatar</span>
                    </span>
                    <button type="button" class="eh-status-popover__avatar-btn" data-eh-open-avatar="1" aria-label="Customize Look">👕 Customize Look</button>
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
                    <span class="eh-status-popover__chip ${isIncognito ? 'eh-status-popover__chip--incognito' : 'eh-status-popover__chip--online'}" data-eh-online-pill="1" ${this.canViewOnlineRoster() ? 'data-eh-open-online-roster="1" role="button" tabindex="0" style="cursor:pointer;" title="View Online Players (Leaders Only)"' : ''}>${escapeHtml(onlineText)}</span>
                    ${screenTimePopoverChipHtml}
                </div>
                ${rosterHtml}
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
                    <span class="eh-stat-chip ${isIncognito ? 'eh-stat-chip--incognito' : 'eh-stat-chip--online'}" data-eh-online-pill="1" ${this.canViewOnlineRoster() ? 'data-eh-open-online-roster="1" role="button" tabindex="0" style="cursor:pointer;" title="View Online Players (Leaders Only)"' : ''}>${escapeHtml(onlineText)}</span>
                    ${screenTimeChipHtml}
                    <button type="button" class="eh-guardians-btn" data-ember-haven-action="open-leaderboard" aria-label="Sanctuary Guardians Leaderboard">🏆 Guardians</button>
               </div>`
            : '';

        const actionsPopoverHtml = (!isPublicWorld && actionsOpen)
            ? `<div id="ehActionsPopover" class="eh-actions-popover" role="menu" aria-label="FOG Formation & Quick Actions">
                    <button type="button" class="eh-dock-btn eh-dock-btn--mirror" data-ember-haven-action="open-mirror">
                        <span class="eh-dock-btn__icon" aria-hidden="true">🌿</span>
                        <span class="eh-actions-popover__copy">
                            <span class="eh-dock-btn__label">My Journey</span>
                            <span class="eh-dock-btn__sub">${escapeHtml(phaseLabel)}</span>
                        </span>
                    </button>
                    <button type="button" class="eh-dock-btn eh-dock-btn--gallery" data-eh-open-ember-gallery="1">
                        <span class="eh-dock-btn__icon" aria-hidden="true">🖼️</span>
                        <span class="eh-actions-popover__copy">
                            <span class="eh-dock-btn__label">Ember Gallery</span>
                            <span class="eh-dock-btn__sub">Wall of Faith &amp; Keepsakes</span>
                        </span>
                    </button>
                    ${(() => { const v = this.getFeatureAccessState('alpha_youth'); if (!v.visible) return ''; return `<button type="button" class="eh-dock-btn eh-dock-btn--journey ${v.playable ? '' : 'eh-dock-btn--resting'}" ${v.playable ? 'data-ember-haven-action="open-campaign"' : 'disabled'}><span class="eh-dock-btn__icon" aria-hidden="true">${v.playable ? '🧭' : '🔒'}</span><span class="eh-actions-popover__copy"><span class="eh-dock-btn__label">Alpha Youth</span><span class="eh-dock-btn__sub">${v.badge ? escapeHtml(v.badge) : `${unlockedRelicsCount} / 10 Sessions`}</span></span></button>`; })()}
                    ${(() => { const v = this.getFeatureAccessState('story_rescue'); if (!v.visible) return ''; return `<button type="button" class="eh-dock-btn eh-dock-btn--primary ${(isRestMode || !v.playable) ? 'eh-dock-btn--resting' : ''}" ${v.playable ? 'data-ember-haven-action="open-rescue-mode"' : 'disabled'}><span class="eh-dock-btn__icon" aria-hidden="true">${!v.playable ? '🔒' : (isRestMode ? '🌙' : '📖')}</span><span class="eh-actions-popover__copy"><span class="eh-dock-btn__label">Story &amp; Rescue</span><span class="eh-dock-btn__sub">${v.badge ? escapeHtml(v.badge) : (isRestMode ? 'Resting' : 'Stories · 90s Run')}</span></span></button>`; })()}
                    <button type="button" class="eh-dock-btn ${wateredToday ? 'eh-dock-btn--done' : ''}" data-ember-haven-action="water">
                        <span class="eh-dock-btn__icon" aria-hidden="true">${wateredToday ? '✅' : '💧'}</span>
                        <span class="eh-actions-popover__copy">
                            <span class="eh-dock-btn__label">${wateredToday ? 'Tended Today' : 'Tend & Water'}</span>
                            <span class="eh-dock-btn__sub">${wateredToday ? '+Streak active' : '+25 Water · +15 LP'}</span>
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
                    ${this.canManageAnyLeaderControl() ? `
                    <button type="button" class="eh-dock-btn" data-eh-open-leader-settings="1">
                        <span class="eh-dock-btn__icon" aria-hidden="true">⚙️</span>
                        <span class="eh-actions-popover__copy">
                            <span class="eh-dock-btn__label">Leader Controls</span>
                            <span class="eh-dock-btn__sub">Pacing &amp; Oversight</span>
                        </span>
                    </button>` : ''}
               </div>`
            : '';

        const publicGoalData = this.publicModeState && this.publicModeState.worldLoop && this.publicModeState.worldLoop.communityGoal;
        const publicGoalPct = publicGoalData ? Number(publicGoalData.percent) || 0 : 0;
        const dockBodyHtml = isPublicWorld
            ? `<div class="eh-dock-slim eh-dock-slim--public" data-eh-dock-public="1" role="toolbar" aria-label="Koinonia Public Open-World Controls">
                    <button type="button" class="eh-dock-slim-btn" data-eh-open-campfires="1" title="Community-Stewarded Campfires">
                        <span aria-hidden="true">🔥</span><span>Campfires</span>
                    </button>
                    <button type="button" class="eh-dock-slim-btn" data-eh-open-public-play="1" title="Play Summit Trials, Hoops &amp; Co-Op">
                        <span aria-hidden="true">🎮</span><span>Play</span>
                    </button>
                    <button type="button" class="eh-dock-slim-btn ${mapStripVisible ? 'eh-dock-slim-btn--active' : ''}" data-eh-toggle-map="1" aria-pressed="${mapStripVisible ? 'true' : 'false'}" title="Island Map &amp; 6 General Open-World Locations">
                        <span aria-hidden="true">🗺️</span><span>Map</span>
                    </button>
                    <button type="button" class="eh-dock-slim-btn" data-eh-open-world-loop="1" title="Daily Values Theme &amp; Shared Community Goal (${publicGoalPct}%)">
                        <span aria-hidden="true">🌟</span><span>Goals</span>
                    </button>
               </div>`
            : (dockExpanded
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
                    <button type="button" class="eh-dock-btn" data-eh-open-campfires="1">
                        <span class="eh-dock-btn__icon" aria-hidden="true">🔥</span>
                        <span class="eh-dock-btn__label">Campfires</span>
                        <span class="eh-dock-btn__sub">Groups &amp; Queue</span>
                    </button>
                    <button type="button" class="eh-dock-btn eh-dock-btn--primary ${isRestMode ? 'eh-dock-btn--resting' : ''}" data-eh-open-public-play="1">
                        <span class="eh-dock-btn__icon" aria-hidden="true">${isRestMode ? '🌙' : '🎮'}</span>
                        <span class="eh-dock-btn__label">Play Hub</span>
                        <span class="eh-dock-btn__sub">Summit · Hoops · Stories</span>
                    </button>
                    <button type="button" class="eh-dock-btn eh-dock-btn--coop" data-eh-open-world-loop="1">
                        <span class="eh-dock-btn__icon" aria-hidden="true">🌟</span>
                        <span class="eh-dock-btn__label">Daily Goals</span>
                        <span class="eh-dock-btn__sub">Goal Bar ${publicGoalPct}%</span>
                    </button>
                    <button type="button" class="eh-dock-btn ${wateredToday ? 'eh-dock-btn--done' : ''}" data-ember-haven-action="water">
                        <span class="eh-dock-btn__icon" aria-hidden="true">${wateredToday ? '✅' : '💧'}</span>
                        <span class="eh-dock-btn__label">${wateredToday ? 'Tended Today' : 'Tend & Water'}</span>
                        <span class="eh-dock-btn__sub">${wateredToday ? '+Streak active' : '+25 Water · +15 LP'}</span>
                    </button>
               </div>`
            : `<div class="eh-dock-slim eh-dock-slim--member" data-eh-dock-slim="1" role="toolbar" aria-label="Koinonia Unified Member Controls">
                    <button type="button" class="eh-dock-slim-btn" data-eh-open-campfires="1" title="Community-Stewarded Campfires, Companion Queue &amp; Shepherd Oversight">
                        <span aria-hidden="true">🔥</span><span>Campfires</span>
                    </button>
                    <button type="button" class="eh-dock-slim-btn" data-eh-open-public-play="1" title="Play Summit Trials, Sports Fest Hoops, Builders Bay Co-Op &amp; Stories">
                        <span aria-hidden="true">🎮</span><span>Play</span>
                    </button>
                    <button type="button" class="eh-dock-slim-btn" data-eh-open-world-loop="1" title="Daily Values Theme &amp; Shared Community Goal (${publicGoalPct}%)">
                        <span aria-hidden="true">🌟</span><span>Goals</span>
                    </button>
                    <button type="button" class="eh-dock-slim-btn ${mapStripVisible ? 'eh-dock-slim-btn--active' : ''}" data-eh-toggle-map="1" aria-pressed="${mapStripVisible ? 'true' : 'false'}" title="Island Districts &amp; Landmarks">
                        <span aria-hidden="true">🗺️</span><span>Map</span>
                    </button>
                    <button type="button" class="eh-dock-slim-btn ${actionsOpen ? 'eh-dock-slim-btn--active' : ''}" data-eh-toggle-actions="1" aria-expanded="${actionsOpen ? 'true' : 'false'}" title="My Journey, Alpha Youth, Story Rescue &amp; Formation">
                        <span aria-hidden="true">🌿</span><span>FOG</span>
                    </button>
               </div>`);

        const isModalBlockingRoam = Boolean((this.sheetEl && !this.sheetEl.hidden) || (this.briefingEl && !this.briefingEl.hidden) || (this.avatarState && this.avatarState.open));
        const showRoamJoystick = Boolean(this.uiPrefs && this.uiPrefs.joystick && !dockExpanded && !isModalBlockingRoam && !this.greetState.open);
        const roamJoystickHtml = showRoamJoystick
            ? `<div class="eh-roam-joystick kmc-joy-pad" data-eh-joystick="1" data-eh-sanctuary-joystick="1" role="application" aria-label="Free-roam virtual thumbstick">
                    <span class="kmc-joy-hit" aria-hidden="true"></span>
                    <div class="eh-roam-joystick__knob kmc-joy-knob" data-eh-joystick-knob="1"></div>
               </div>`
            : '';

        const hasNearbyGreet = Boolean(this.greetState.nearbyYouthId && !this.greetState.open && !isModalBlockingRoam);
        const proximityCueHtml = `<button type="button" class="eh-proximity-cue" data-eh-proximity-greet="1" data-eh-greet-youth-id="${Number(this.greetState.nearbyYouthId) || ''}" data-eh-greet-name="${escapeHtml(this.greetState.nearbyName || '')}" data-eh-greet-ring="${escapeHtml(this.greetState.nearbyRing || 'inner')}" ${hasNearbyGreet ? '' : 'hidden'}>👋 Greet ${escapeHtml(this.greetState.nearbyName || '')}</button>`;
        const walkingPillHtml = `<div class="eh-walk-status-pill" data-eh-walk-status-pill="1" role="status" aria-live="polite" ${this.walkingStatusLabel ? '' : 'hidden'}>🚶 ${escapeHtml(this.walkingStatusLabel || '')}</div>`;

        const greetReactions = this.fellowshipState && this.fellowshipState.reactions
            ? Object.entries(this.fellowshipState.reactions)
            : [['clap', '👏'], ['pray', '🙏'], ['fire', '🔥'], ['growth', '🌱'], ['heart', '❤️']];
        const greetShowcaseHtml = this.greetState.open && this.greetState.targetYouthId
            ? this.renderAvatarShowcaseCardHtml(
                this.greetState.targetShowcase,
                this.greetState.targetName || 'Friend',
                this.greetState.targetBadgeKind || 'member',
                this.greetState.activeTooltipSlug || null
            )
            : '';
        const greetPopoverHtml = this.greetState.open && this.greetState.targetYouthId
            ? `<div id="ehGreetPopover" class="eh-greet-popover" role="dialog" aria-label="Greet ${escapeHtml(this.greetState.targetName)}">
                    <div class="eh-greet-popover__head">
                        <div class="eh-greet-popover__title">
                            <span class="eh-greet-popover__badge" aria-hidden="true">👋</span>
                            <div>
                                <strong>Greet ${escapeHtml(formatAvatarFirstName(this.greetState.targetName || 'Friend'))}</strong>
                                <small>${cheersRemaining} of ${Number(this.fellowshipState.dailyLimit) || 10} safe greetings left today</small>
                            </div>
                        </div>
                        <button type="button" class="eh-greet-popover__close" data-eh-close-greet="1" aria-label="Close Greet Popover">✕</button>
                    </div>
                    ${greetShowcaseHtml}
                    <div class="eh-greet-popover__emotes" role="group" aria-label="Preset emotes">
                        ${greetReactions.map(([code, emoji]) => {
                            const sel = this.greetState.selectedReaction === code;
                            return `<button type="button" class="eh-greet-emote-btn ${sel ? 'eh-greet-emote-btn--active' : ''}" data-eh-greet-emote="${escapeHtml(code)}" aria-pressed="${sel ? 'true' : 'false'}" title="${escapeHtml(code)}">${escapeHtml(emoji)}</button>`;
                        }).join('')}
                    </div>
                    <div class="eh-greet-popover__phrases" role="group" aria-label="Safe preset phrases">
                        ${GREET_PHRASE_OPTIONS.map((opt) => (
                            `<button type="button" class="eh-greet-phrase-btn" data-eh-greet-phrase="${escapeHtml(opt.key)}" ${this.greetState.sending || cheersRemaining <= 0 ? 'disabled' : ''}>${escapeHtml(opt.label)}</button>`
                        )).join('')}
                    </div>
                    ${this.greetState.targetShowcase && this.greetState.targetShowcase.roomPrivacy === 'community' ? `
                    <div class="eh-greet-popover__gallery-row">
                        <button type="button" class="eh-greet-visit-gallery-btn" data-eh-visit-gallery="${Number(this.greetState.targetYouthId)}">🖼️ Visit Gallery</button>
                    </div>` : ''}
               </div>`
            : '';

        this.hudEl.innerHTML = `
            <div class="eh-topbar-wrap">
                <div class="eh-topbar">
                    <div class="eh-topbar__left">
                        <button type="button" class="eh-brand-pill eh-brand-pill--trigger" data-eh-toggle-status="1" aria-expanded="${statusOpen ? 'true' : 'false'}" aria-controls="ehStatusPopover" title="Toggle Koinonia Status &amp; Online Roster">
                            <img src="/img/logo.png" alt="FOG" class="eh-brand-logo eh-brand-logo--24">
                            <span class="eh-brand-pill__title">Koinonia</span>
                            <span class="eh-brand-pill__stage-dot ${isIncognito ? 'eh-brand-pill__stage-dot--incognito' : ''}" aria-hidden="true"></span>
                            <span class="eh-brand-pill__chevron" aria-hidden="true">${statusOpen ? '▴' : '▾'}</span>
                        </button>
                    </div>
                    <div class="eh-topbar__actions">
                        <button type="button" class="eh-icon-btn eh-icon-btn--square eh-icon-btn--share" data-eh-open-share="1" aria-label="Share Postcard" title="Share Postcard">📸</button>
                        <button type="button" class="eh-icon-btn eh-icon-btn--square eh-icon-btn--settings ${isIncognito ? 'eh-icon-btn--incognito-on' : ''}" data-eh-open-settings="1" aria-label="${isIncognito ? 'Settings (Incognito Active)' : 'Settings'}" title="${isIncognito ? 'Settings · Incognito Active' : 'Settings'}"><span aria-hidden="true">⚙️</span>${isIncognito ? '<span class="eh-settings-badge" data-eh-incognito-badge="1" aria-hidden="true"></span>' : ''}</button>
                        <button type="button" class="eh-icon-btn eh-icon-btn--square" data-eh-open-briefing="1" aria-label="Guide" title="Guide">❓</button>
                        <button type="button" class="eh-icon-btn eh-icon-btn--square eh-icon-btn--audio ${this.audio.muted ? 'eh-icon-btn--muted' : ''}" data-eh-toggle-audio="1" aria-label="Toggle Audio" title="${this.audio.muted ? 'Unmute Audio' : 'Mute Audio'}"><span class="eh-audio-icon" aria-hidden="true">${muteIcon}</span></button>
                        <button type="button" class="eh-icon-btn eh-icon-btn--square eh-icon-btn--close" data-eh-close="1" aria-label="Close Koinonia" title="Close Koinonia">✕</button>
                    </div>
                </div>
                ${statusPopoverHtml}
                ${fullInfoBarHtml}
            </div>
            ${restBannerHtml}
            <div class="eh-toast-region" data-eh-toast-region="1" aria-live="polite"></div>
            ${roamJoystickHtml}
            ${greetPopoverHtml}
            <div class="eh-sanctuary-dock">
                <div class="eh-right-fab-stack" data-eh-right-fab-stack="1">
                    <button type="button" id="ehGreetingsBadgeBtn" class="eh-greetings-badge" data-eh-open-greetings-inbox="1" hidden aria-label="Greetings and Invites Inbox"></button>
                    <button type="button" id="ehQuickActionsBtn" class="eh-quick-actions-fab" data-eh-open-quick-actions="1" aria-label="Quick Actions: Send Greetings or Invite to Co-Op" title="Quick Actions"><span aria-hidden="true">⚡</span><span>Actions</span></button>
                </div>
                ${walkingPillHtml}
                ${proximityCueHtml}
                <span class="eh-hint-pill ${showHint ? '' : 'eh-hint-pill--hidden'}" data-eh-hint-pill="1" ${showHint ? '' : 'hidden'}>${isRestMode ? 'Starry Rest Mode · Drag to orbit or tap any landmark to explore' : 'Drag to orbit · Tap any seat, ground, or landmark to walk &amp; explore'}</span>
                ${mapStripVisible ? `<div class="eh-map-strip-wrap" data-eh-map-strip-wrap="1">
                    <button type="button" class="eh-map-scroll-btn eh-map-scroll-btn--left" data-eh-map-scroll="left" aria-label="Scroll map locations left" hidden>‹</button>
                    <div id="ehMapDrawer" class="eh-district-bar eh-map-pills" data-eh-district-bar="1" role="navigation" aria-label="Island Map Quick Jump">${districtChipsHtml}</div>
                    <button type="button" class="eh-map-scroll-btn eh-map-scroll-btn--right" data-eh-map-scroll="right" aria-label="Scroll map locations right" hidden>›</button>
                </div>` : ''}
                ${actionsPopoverHtml}
                <div class="eh-dock-shell ${dockCollapsed ? 'eh-dock-shell--collapsed' : ''}" data-eh-dock-shell="1">
                    <button type="button" class="eh-dock-handle" data-eh-toggle-dock="1" aria-expanded="${isPublicWorld ? (!dockCollapsed ? 'true' : 'false') : (dockExpanded || mapStripVisible ? 'true' : 'false')}" aria-label="${(isPublicWorld ? !dockCollapsed : (dockExpanded || mapStripVisible)) ? 'Collapse dock' : 'Expand dock'}" title="${(isPublicWorld ? !dockCollapsed : (dockExpanded || mapStripVisible)) ? 'Collapse dock' : 'Expand dock'}">
                        <span aria-hidden="true">${(isPublicWorld ? !dockCollapsed : (dockExpanded || mapStripVisible)) ? '▾' : '▴'}</span>
                    </button>
                    ${dockCollapsed ? '' : dockBodyHtml}
                </div>
            </div>
        `;
        if (mapStripVisible) {
            this.syncMapStripScrollIndicators(false);
        }
        this.syncGreetingsBadgeUi();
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
                } else if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehSettingsModal')) {
                    this.renderSettingsModal();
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
                            <button type="button" class="eh-btn-primary eh-mirror-step-btn" data-eh-open-ember-gallery="1">🖼️ Open Ember Gallery</button>
                            <button type="button" class="eh-btn-secondary eh-mirror-step-btn" data-eh-open-grace-report="1">✨ Grace Report</button>
                            <button type="button" class="eh-btn-secondary eh-mirror-step-btn" data-ember-haven-action="open-share">📸 Share Island Postcard</button>
                            <button type="button" class="eh-btn-secondary eh-mirror-step-btn" data-ember-haven-action="open-fellowship">✨ Encourage a Teammate</button>
                        </div>
                    </div>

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
            public_time_limit_enabled: Boolean(formEl.querySelector('input[name="public_time_limit_enabled"]') && formEl.querySelector('input[name="public_time_limit_enabled"]').checked),
            guest_mode_enabled: Boolean(formEl.querySelector('input[name="guest_mode_enabled"]') && formEl.querySelector('input[name="guest_mode_enabled"]').checked),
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

    async submitSquadChatPolicyForm(formEl) {
        if (!formEl || this.mirrorState.savingSquadChatPolicy) return;
        const fd = new FormData(formEl);
        const squadChatMode = String(fd.get('squad_chat_mode') || 'off').trim().toLowerCase();
        const squadChatMinEvents = Math.max(1, Math.min(10, Math.floor(Number(fd.get('squad_chat_min_events') || 1))));
        this.mirrorState.savingSquadChatPolicy = true;
        this.mirrorState.squadChatError = '';
        this.renderCampaignModal();
        try {
            const res = await fetch('/api/koinonia/settings/policy', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ squadChatMode, squadChatMinEvents })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.ok) {
                await this.fetchMirrorData();
                this.showToast('💬 Co-Op Squad Chat policy updated!');
            } else {
                this.mirrorState.squadChatError = (data && data.error) || 'Could not save Co-Op Squad Chat policy.';
            }
        } catch (_err) {
            this.mirrorState.squadChatError = 'Saving Co-Op Squad Chat policy requires an internet connection.';
        } finally {
            this.mirrorState.savingSquadChatPolicy = false;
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
        const activeList = this.getActiveDistrictPlaces();
        return activeList.find((p) => p && p.slug === key)
            || (!this.isPublicWorldMode() ? DEFAULT_ARCHIPELAGO_PLACES.find((p) => p && p.slug === key) : null)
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

    setWalkingStatusLabel(label = '') {
        this.walkingStatusLabel = String(label || '');
        const pill = this.hudEl && this.hudEl.querySelector('[data-eh-walk-status-pill]');
        if (pill) {
            if (this.walkingStatusLabel) {
                pill.hidden = false;
                pill.textContent = `🚶 ${this.walkingStatusLabel}`;
            } else {
                pill.hidden = true;
                pill.textContent = '';
            }
        }
    },

    walkToDistrictAndInspect(slug) {
        const place = this.findPlaceBySlug(slug);
        if (!place) return;
        this.closeHudPopovers(false);
        this.dismissSanctuaryHint();
        this.audio.playSoftClick();
        this.placesState.activePlaceSlug = place.slug;

        if (!this.webglAvailable || !this.sanctuaryCtx || !this.sanctuaryCtx.playerWalker) {
            this.setWalkingStatusLabel('');
            flyCameraToPlace(this.orbitState, place, { isOverview: false, viewportWidth: window.innerWidth });
            this.renderHUD();
            this.renderPlaceModal(place);
            return;
        }

        // Do NOT open #ehPlaceModal yet! Follow the avatar walking across the spacious island first.
        const walkResult = startWalkToPlace(this.sanctuaryCtx.playerWalker, place, {
            snapIfSameTarget: true,
            onArrive: (arrivedPlace) => {
                this.setWalkingStatusLabel('');
                if (!this.isOpenFlag || this.mode !== 'sanctuary') return;
                const dest = arrivedPlace || place;
                flyCameraToPlace(this.orbitState, dest, { isOverview: false, viewportWidth: window.innerWidth });
                this.audio.playArrivalChime();
                this.renderPlaceModal(arrivedPlace || place);
            }
        });

        if (walkResult && walkResult.mode === 'walking') {
            this.setWalkingStatusLabel(`Walking to ${place.name}…`);
        } else {
            this.setWalkingStatusLabel('');
        }
        this.renderHUD();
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

    async fetchSportsOverview({ rerenderIfOpen = true } = {}) {
        if (this.sportsState.loading) return this.sportsState.overview;
        this.sportsState.loading = true;
        this.sportsState.errorMsg = '';
        try {
            const res = await fetch('/api/koinonia/sports/overview', { credentials: 'same-origin' });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.sportsState.overview = data;
                this.sportsState.loaded = true;
            } else if (data && data.error) {
                this.sportsState.errorMsg = String(data.error);
            }
        } catch (_err) {
            this.sportsState.errorMsg = 'Offline — Free-Throw Hoops solo mode is still ready to play!';
        } finally {
            this.sportsState.loading = false;
            if (rerenderIfOpen && this.sheetEl && !this.sheetEl.hidden) {
                const modal = this.sheetEl.querySelector('#ehPlaceModal[data-eh-place-slug="sports-fest-grounds"]');
                if (modal) {
                    const place = this.findPlaceBySlug('sports-fest-grounds');
                    if (place) this.renderPlaceModal(place, { skipAutoFetch: true });
                }
            }
        }
        return this.sportsState.overview;
    },

    launchFreeThrowHoops(challenge = null) {
        this.audio.playSoftClick();
        this.closeSheet();
        this.stopLoop();
        const isPublic = this.isPublicWorldMode();
        const mirrorData = this.mirrorState && this.mirrorState.data;
        const isRestMode = !isPublic && Boolean(mirrorData && mirrorData.screenTime && mirrorData.screenTime.isRestMode);
        const overview = this.sportsState && this.sportsState.overview;
        const personalBest = Number(
            (isPublic && this.publicModeState && this.publicModeState.profile && this.publicModeState.profile.progress && this.publicModeState.profile.progress.hoopsBestScore)
            || (overview && overview.personalBest && overview.personalBest.bestScore)
            || 0
        ) || 0;

        const activeAvatar = this.getActivePlayerAvatarConfig();
        const displayName = this.getLocalPlayerDisplayName();
        KoinoniaSports.open({
            publicMode: isPublic,
            actorMode: (this.publicModeState && this.publicModeState.actorMode) || 'member',
            graphicsMode: (this.uiPrefs && this.uiPrefs.graphicsMode) || 'standard',
            avatar: activeAvatar,
            avatarConfig: activeAvatar,
            displayName,
            isRestMode,
            muted: Boolean(this.audio && this.audio.muted),
            personalBest,
            challenge: isPublic ? null : (challenge || null),
            overviewData: isPublic ? null : (overview || null),
            openLobbyFirst: true,
            showPingBadge: Boolean(this.canSubmitTesterNote() || this.canViewOnlineRoster()),
            onPublicRoundComplete: (data) => {
                if (data && data.communityGoal && this.publicModeState && this.publicModeState.worldLoop) {
                    this.publicModeState.worldLoop.communityGoal = data.communityGoal;
                    this.syncSanctuaryMirrorVisuals();
                    this.renderHUD();
                }
                if (this.publicModeState && typeof this.publicModeState.onPublicGameCompleted === 'function') {
                    this.publicModeState.onPublicGameCompleted({ hoopsBestScore: data && data.personalBest ? data.personalBest : 0 });
                }
            },
            onAudioToggle: (muted) => {
                if (this.audio && Boolean(this.audio.muted) !== Boolean(muted)) {
                    this.audio.toggleMute();
                    this.renderHUD();
                }
            },
            onClose: () => {
                if (!this.isOpenFlag) return;
                this.startLoop();
                if (isPublic) {
                    void this.fetchPublicWorldLoop();
                } else {
                    void this.fetchSportsOverview({ rerenderIfOpen: false });
                    void this.fetchPlacesData();
                }
                this.openSportsFestHub({ tab: 'sports' });
            }
        });
    },

    // ========================================================================
    // v174 — Story Rescue Engine & Story Treasury Album (#ehRescueModeModal & #ehStoryTreasuryModal)
    // ========================================================================
    async fetchStoriesData({ rerenderIfOpen = true } = {}) {
        if (this.storyState.loading) return this.storyState;
        this.storyState.loading = true;
        try {
            const res = await fetch('/api/koinonia/stories', {
                method: 'GET',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                if (Array.isArray(data.stories) && data.stories.length > 0) {
                    this.storyState.stories = data.stories.filter((s) => s && !s.archived);
                }
                if (typeof data.featuredStorySlug === 'string' && data.featuredStorySlug) {
                    this.storyState.featuredStorySlug = data.featuredStorySlug;
                    this.storyState.seasonalSpotlightSlug = data.featuredStorySlug;
                } else if (typeof data.seasonalSpotlightSlug === 'string' && data.seasonalSpotlightSlug) {
                    this.storyState.featuredStorySlug = data.seasonalSpotlightSlug;
                    this.storyState.seasonalSpotlightSlug = data.seasonalSpotlightSlug;
                }
                if (data.progressBySlug && typeof data.progressBySlug === 'object') {
                    this.storyState.progressBySlug = data.progressBySlug;
                }
                if (data.levelProgressBySlug && typeof data.levelProgressBySlug === 'object') {
                    this.storyState.levelProgressBySlug = data.levelProgressBySlug;
                }
                if (data.checkpointsBySlug && typeof data.checkpointsBySlug === 'object') {
                    this.storyState.checkpointsBySlug = data.checkpointsBySlug;
                }
                if (data.topScoreBySlug && typeof data.topScoreBySlug === 'object') {
                    this.storyState.topScoreBySlug = data.topScoreBySlug;
                }
                if (data.stampCounts && typeof data.stampCounts === 'object') {
                    this.storyState.stampCounts = data.stampCounts;
                }
                if (Number.isFinite(Number(data.dailyRewardedReplaysUsed))) {
                    this.storyState.dailyRewardedReplaysUsed = Number(data.dailyRewardedReplaysUsed);
                }
                if (Number.isFinite(Number(data.dailyRewardedReplaysRemaining))) {
                    this.storyState.dailyRewardedReplaysRemaining = Number(data.dailyRewardedReplaysRemaining);
                }
                if (Number.isFinite(Number(data.dailyReplayCap))) {
                    this.storyState.dailyReplayCap = Number(data.dailyReplayCap);
                }
                if (typeof data.disclaimer === 'string' && data.disclaimer) {
                    this.storyState.disclaimer = data.disclaimer;
                }
                this.storyState.loaded = true;
                this.storyState.errorMsg = '';
            }
        } catch (_err) {
            this.storyState.errorMsg = 'Offline — Playable Story Adventures stay ready to play and will sync automatically!';
        } finally {
            this.storyState.loading = false;
            if (rerenderIfOpen && this.sheetEl && !this.sheetEl.hidden) {
                if (this.sheetEl.querySelector('#ehStoryTreasuryModal')) {
                    this.renderStoryTreasuryModal();
                } else if (this.sheetEl.querySelector('#ehRescueModeModal')) {
                    this.renderRescueModeModal();
                }
            }
        }
        return this.storyState;
    },

    findStoryBySlug(slug) {
        const key = String(slug || '').trim().toLowerCase();
        const list = Array.isArray(this.storyState.stories) ? this.storyState.stories : [];
        return list.find((s) => s.slug === key) || null;
    },

    getStoryCheckpointSafe(slug) {
        const key = String(slug || '').trim().toLowerCase();
        const cp = (this.storyState.checkpointsBySlug && this.storyState.checkpointsBySlug[key]) || null;
        if (cp && typeof cp === 'object') {
            const highest = Math.max(1, Math.min(5, Number(cp.highestUnlockedLevel) || 1));
            const current = Math.max(1, Math.min(highest, Number(cp.currentLevel) || 1));
            return {
                currentLevel: current,
                highestUnlockedLevel: highest,
                campaignScore: Math.max(0, Number(cp.campaignScore) || 0),
                levelsCleared: Math.max(0, Math.min(5, Number(cp.levelsCleared) || 0)),
                lastSavedSecondsLeft: cp.lastSavedSecondsLeft != null ? Number(cp.lastSavedSecondsLeft) : null,
                lastSavedAt: cp.lastSavedAt || null
            };
        }
        return {
            currentLevel: 1,
            highestUnlockedLevel: 1,
            campaignScore: 0,
            levelsCleared: 0,
            lastSavedSecondsLeft: null,
            lastSavedAt: null
        };
    },

    async openStoryStandings(slug) {
        const cleanSlug = String(slug || '').trim().toLowerCase();
        if (!cleanSlug) return;
        this.audio.playSoftClick();
        this.storyState.standingsSlug = cleanSlug;
        this.storyState.standingsLoading = true;
        this.storyState.standingsData = null;
        this.storyState.standingsError = '';
        this.rerenderActiveStoryModal();
        try {
            const res = await fetch(`/api/koinonia/stories/${encodeURIComponent(cleanSlug)}/leaderboard`, {
                method: 'GET',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.storyState.standingsData = data;
            } else {
                this.storyState.standingsError = 'Rankings sync when back online.';
            }
        } catch (_err) {
            this.storyState.standingsError = 'Rankings sync when back online.';
        } finally {
            this.storyState.standingsLoading = false;
            this.rerenderActiveStoryModal();
        }
    },

    rerenderActiveStoryModal() {
        if (!this.sheetEl || this.sheetEl.hidden) return;
        if (this.sheetEl.querySelector('#ehStoryTreasuryModal')) {
            this.renderStoryTreasuryModal();
        } else if (this.sheetEl.querySelector('#ehRescueModeModal')) {
            this.renderRescueModeModal();
        }
    },

    renderStoryStandingsPanel() {
        if (!this.storyState.standingsSlug) return '';
        const story = this.findStoryBySlug(this.storyState.standingsSlug);
        const data = this.storyState.standingsData;
        const standing = data && data.callerStanding ? data.callerStanding : null;
        const players = data && Array.isArray(data.topPlayers) ? data.topPlayers.slice(0, 10) : [];
        const totalPlayers = data ? Math.max(0, Number(data.totalPlayers) || 0) : 0;
        const disclaimer = (data && data.disclaimer)
            || 'Story Game Best — celebrates fun, focus & participation, not a holiness score.';

        return `
            <div class="eh-story-standings-panel" data-eh-story-standings-panel="${escapeHtml(this.storyState.standingsSlug)}">
                <div class="eh-story-standings-panel__head">
                    <h4>🏆 ${escapeHtml((story && story.title) || this.storyState.standingsSlug)} · Top Players</h4>
                    <button type="button" class="eh-btn-ghost" data-eh-story-close-standings="1">✕ Close</button>
                </div>
                ${this.storyState.standingsLoading ? '<p class="ksr-rank-loading">Loading Story Standings…</p>' : ''}
                ${this.storyState.standingsError ? `<p class="ksr-offline-note">📡 ${escapeHtml(this.storyState.standingsError)}</p>` : ''}
                ${standing ? (standing.isIncognito
                    ? `<div class="ksr-standing-banner ksr-standing-banner--incognito"><strong>Your Score: ${Number(standing.score) || 0} pts</strong><small>🔒 Hidden from public rankings (Incognito ON)</small></div>`
                    : `<div class="ksr-standing-banner"><strong>Your Score: ${Number(standing.score) || 0} pts</strong> · <span>${standing.rank ? `#${standing.rank} of ${totalPlayers}` : 'Play a level to post your score!'}</span></div>`
                ) : ''}
                ${!this.storyState.standingsLoading && players.length > 0 ? `
                    <ol class="ksr-rank-list">
                        ${players.map((p) => `
                            <li class="ksr-rank-row ${p.isSelf ? 'ksr-rank-row--self' : ''}">
                                <span class="ksr-rank-num">#${Number(p.rank) || 1}</span>
                                <span class="ksr-rank-dot" style="background:#EA580C" aria-hidden="true"></span>
                                <span class="ksr-rank-name">${escapeHtml(p.displayName || 'Friend')}${p.isSelf ? ' <em>(YOU)</em>' : ''}</span>
                                <span class="ksr-rank-lv">Lv ${Number(p.levelsCleared) || 0}/5</span>
                                <strong class="ksr-rank-pts">${Number(p.campaignScore) || 0} pts</strong>
                            </li>
                        `).join('')}
                    </ol>
                ` : (!this.storyState.standingsLoading && !this.storyState.standingsError ? '<p class="ksr-rank-empty">No scores posted yet — be the first to play!</p>' : '')}
                <p class="ksr-disclaimer">${escapeHtml(disclaimer)}</p>
            </div>
        `;
    },

    renderFiveLevelCardBlock(s, isRestMode) {
        const cp = this.getStoryCheckpointSafe(s.slug);
        const lvMap = (this.storyState.levelProgressBySlug && this.storyState.levelProgressBySlug[s.slug]) || s.levelProgress || {};
        const pct = Math.round((cp.levelsCleared / 5) * 100);
        const topScore = (this.storyState.topScoreBySlug && this.storyState.topScoreBySlug[s.slug]) || s.topScore || 0;
        const fallbackZonesBySlug = {
            'good-samaritan': ['Market & Shop', 'Rocky Ravine', 'Briar Bridge', 'Courtyard Wings', 'Roadside Inn'],
            'lost-sheep': ['Sheepfold Yard', 'Windy Ridge', 'Misty Thicket', 'Echo Caves', 'Village Hall'],
            'loaves-and-fishes': ['Fishing Pier', 'Supply Camp', 'Seating Rings', 'Serving Plaza', 'Storehouse']
        };
        const fallbackZones = fallbackZonesBySlug[s.slug] || fallbackZonesBySlug['good-samaritan'];
        const storyLevels = Array.isArray(s.levels) ? s.levels : [];
        const chipsHtml = [1, 2, 3, 4, 5].map((lvNum) => {
            const lvProg = lvMap[lvNum] || lvMap[String(lvNum)] || {};
            const lvMeta = storyLevels[lvNum - 1] || {};
            const zoneLabel = lvMeta.zoneBadge || fallbackZones[lvNum - 1] || `World ${lvNum}`;
            const cleared = Boolean(lvProg.completed);
            const unlocked = lvNum <= cp.highestUnlockedLevel;
            const isCur = lvNum === cp.currentLevel;
            const cls = cleared
                ? 'eh-story-lv-chip eh-story-lv-chip--cleared'
                : (unlocked ? `eh-story-lv-chip ${isCur ? 'eh-story-lv-chip--current' : ''}` : 'eh-story-lv-chip eh-story-lv-chip--locked');
            const icon = cleared ? '✅' : (unlocked ? '◯' : '🔒');
            return `<button type="button" class="${cls}" data-eh-story-play="${escapeHtml(s.slug)}" data-eh-story-level="${lvNum}" data-eh-diorama-type="${escapeHtml(lvMeta.dioramaType || '')}" ${(unlocked && !isRestMode) ? '' : 'disabled'}>${icon} Lv ${lvNum} <span class="eh-story-lv-zone">${escapeHtml(zoneLabel)}</span></button>`;
        }).join('');
        return `
            <div class="eh-story-five-meta">
                <div class="eh-story-progress-row">
                    <span>Lv ${cp.levelsCleared}/5 Cleared</span>
                    <span>Best ${cp.campaignScore} pts${topScore > 0 ? ` · Top ${topScore}` : ''}</span>
                </div>
                <div class="eh-story-progress-bar" aria-label="Story level progress"><div class="eh-story-progress-fill" style="width:${pct}%"></div></div>
                <div class="eh-story-lv-chips" aria-label="Select Level 1 to 5">${chipsHtml}</div>
            </div>
        `;
    },

    openRescueModeModal() {
        this.audio.playSoftClick();
        this.closeHudPopovers(false);
        this.storyState.standingsSlug = null;
        this.renderRescueModeModal();
        if (!this.storyState.loaded && !this.storyState.loading) {
            void this.fetchStoriesData({ rerenderIfOpen: true });
        }
    },

    renderRescueModeModal() {
        if (!this.sheetEl) return;
        const isRestMode = this.isRestModeActive();
        const spotlight = this.findStoryBySlug(this.storyState.featuredStorySlug || this.storyState.seasonalSpotlightSlug || 'good-samaritan')
            || this.findStoryBySlug('good-samaritan')
            || (this.storyState.stories && this.storyState.stories[0]);
        const isFiveSpotlight = Boolean(spotlight && spotlight.mode === 'five_level');
        const spotCp = isFiveSpotlight ? this.getStoryCheckpointSafe(spotlight.slug) : null;
        const stamps = this.storyState.stampCounts || { bronze: 0, silver: 0, gold: 0, totalUnlocked: 0, maxPlayableStamps: 21 };

        this.sheetEl.hidden = false;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.innerHTML = `
            <div id="ehRescueModeModal" class="eh-sheet eh-sheet--wide" role="dialog" aria-modal="true" aria-label="Choose Rescue Adventure">
                <div class="eh-sheet__head">
                    <div class="eh-sheet__title-wrap">
                        <span class="eh-sheet__badge" aria-hidden="true">🔥</span>
                        <div>
                            <button type="button" class="kst-back-link" data-eh-open-public-play="1" data-eh-rescue-back-hub="1">← Play Hub</button>
                            <h3>Campfire Gate · Choose Your Journey</h3>
                            <p>Play a 3D Bible Story Adventure or jump into the classic 90-second Daily Lantern Rescue.</p>
                        </div>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body">
                    ${isRestMode ? '<div class="eh-blessings-note">🌙 Starry Rest Mode is active — mini-games rest until tomorrow’s Manila reset, while your Story Treasury cards stay open to read!</div>' : ''}
                    ${this.renderStoryStandingsPanel()}
                    <div class="eh-rescue-mode-grid">
                        <div class="eh-rescue-mode-card eh-rescue-mode-card--story">
                            <div class="eh-rescue-mode-card__top">
                                <span class="eh-mirror-pill eh-mirror-pill--accent">📖 All-Season Story Rescue · 35 Unique Worlds</span>
                                <span class="eh-mirror-pill">🏅 ${Number(stamps.totalUnlocked) || 0}/${Number(stamps.maxPlayableStamps) || 21} Stamps</span>
                            </div>
                            <h4>Playable Bible &amp; Catechism 3D Stories</h4>
                            <p class="eh-mirror-muted">Explore 35 unique 3D diorama worlds across 7 playable 5-level stories — The Good Samaritan, The Lost Sheep, Loaves &amp; Fishes, Road to Emmaus, Parable of the Sower, Daniel’s Steady Light &amp; David &amp; the Smooth Stones — with 3 Lantern Charges, ×1–×4 Combo, physical Echo Gates, Bonus Relics, Save/Resume &amp; Standings year-round.</p>
                            ${spotlight ? `
                                <div class="eh-story-spotlight-pill">
                                    <span>${escapeHtml(spotlight.icon || '🫒')} <strong>All-Season Spotlight:</strong> ${escapeHtml(spotlight.title)} <small>(${escapeHtml(spotlight.scriptureRef || '')})</small>${spotlight.challengeTier === 'hard_pilot' ? ' <span class="eh-mirror-pill eh-mirror-pill--challenge" data-eh-hard-challenge-badge="1">🧠 Hard Challenge</span>' : ''}</span>
                                </div>
                                ${isFiveSpotlight ? this.renderFiveLevelCardBlock(spotlight, isRestMode) : ''}
                            ` : ''}
                            <div class="eh-rescue-mode-card__actions">
                                ${spotlight ? `<button type="button" class="eh-btn-primary" data-eh-story-play="${escapeHtml(spotlight.slug)}" ${isFiveSpotlight && spotCp ? `data-eh-story-level="${spotCp.currentLevel}"` : ''} ${isRestMode ? 'disabled' : ''}>▶ ${isFiveSpotlight && spotCp ? `Resume Level ${spotCp.currentLevel}` : `Play ${escapeHtml(spotlight.title)}`}</button>` : ''}
                                ${spotlight ? `<button type="button" class="eh-btn-secondary" data-eh-story-standings="${escapeHtml(spotlight.slug)}">🏆 Standings</button>` : ''}
                                <button type="button" class="eh-btn-secondary" data-eh-open-story-treasury="1">📚 Open Story Treasury</button>
                            </div>
                        </div>

                        <div class="eh-rescue-mode-card">
                            <div class="eh-rescue-mode-card__top">
                                <span class="eh-mirror-pill">⚡ 90s Quick Rescue</span>
                                <span class="eh-mirror-pill">Solo &amp; 2–4P Co-Op</span>
                            </div>
                            <h4>Classic Daily Lantern Rescue</h4>
                            <p class="eh-mirror-muted">Light 3 Campfire Beacons and guide 7 Lost Travelers home in 90 seconds — solo or together in a 2–4 player Fire Circle Co-Op room (+20% Teamwork Bonus).</p>
                            <div class="eh-rescue-mode-card__actions">
                                <button type="button" class="eh-btn-primary" data-ember-haven-action="enter-rescue" ${isRestMode ? 'disabled' : ''}>🔥 Play 90s Solo</button>
                                <button type="button" class="eh-btn-secondary" data-ember-haven-action="open-coop" ${isRestMode ? 'disabled' : ''}>🤝 2–4P Co-Op</button>
                            </div>
                        </div>
                    </div>
                    <p class="eh-story-disclaimer">${escapeHtml(this.storyState.disclaimer)}</p>
                </div>
            </div>
        `;
    },

    async openStoryTreasuryModal() {
        this.audio.playSoftClick();
        this.closeHudPopovers(false);
        this.storyState.viewingStorySlug = null;
        this.storyState.fullStoryExpanded = false;
        this.storyState.standingsSlug = null;
        this.renderStoryTreasuryModal();
        await this.fetchStoriesData({ rerenderIfOpen: true });
    },

    renderStoryTreasuryModal() {
        if (!this.sheetEl) return;
        const isRestMode = this.isRestModeActive();
        const stories = Array.isArray(this.storyState.stories) ? this.storyState.stories.filter((s) => s && !s.archived) : [];
        const playableStories = stories.filter((s) => s.playable);
        const wave2Stories = stories.filter((s) => !s.playable);
        const stamps = this.storyState.stampCounts || { bronze: 0, silver: 0, gold: 0, totalUnlocked: 0, maxPlayableStamps: 21 };
        const spotlightSlug = this.storyState.featuredStorySlug || this.storyState.seasonalSpotlightSlug || 'good-samaritan';
        const viewingStory = this.storyState.viewingStorySlug ? this.findStoryBySlug(this.storyState.viewingStorySlug) : null;

        const formatBestTime = (sec) => {
            if (sec === null || sec === undefined) return 'Not yet completed';
            const n = Math.max(0, Math.floor(Number(sec) || 0));
            return `Best ${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
        };

        const renderStoryCardViewer = (s) => {
            if (!s) return '';
            const paragraphs = Array.isArray(s.fullStorySummary) ? s.fullStorySummary : [];
            const prog = (this.storyState.progressBySlug && this.storyState.progressBySlug[s.slug]) || s.progress || {};
            return `
                <div class="eh-story-viewer-card" data-eh-story-viewer="${escapeHtml(s.slug)}">
                    <div class="eh-story-viewer-card__head">
                        <div>
                            <span class="eh-mirror-pill eh-mirror-pill--accent">${escapeHtml(s.icon || '📖')} ${escapeHtml(s.scriptureRef || '')}</span>
                            <h4>${escapeHtml(s.title)} — Story Card</h4>
                        </div>
                        <button type="button" class="eh-btn-ghost" data-eh-story-card="">✕ Close Card</button>
                    </div>
                    <p class="eh-story-viewer-card__echo">${escapeHtml(s.storyCardEcho || '')}</p>
                    <div class="eh-story-viewer-card__catholic">
                        <strong>Catholic Life Echo (Optional):</strong> ${escapeHtml(s.catechismEcho || '')}
                    </div>
                    <div class="eh-story-viewer-card__stamps">
                        <span class="${prog.bronzeUnlocked ? 'eh-stamp-lit' : 'eh-stamp-dim'}">${prog.bronzeUnlocked ? '✅' : '◯'} Bronze</span>
                        <span class="${prog.silverUnlocked ? 'eh-stamp-lit' : 'eh-stamp-dim'}">${prog.silverUnlocked ? '✅' : '◯'} Silver (Sprite)</span>
                        <span class="${prog.goldUnlocked ? 'eh-stamp-lit' : 'eh-stamp-dim'}">${prog.goldUnlocked ? '✅' : '◯'} Gold (Par Time)</span>
                    </div>
                    <button type="button" class="eh-btn-secondary eh-story-full-btn" data-eh-story-toggle-full="1" aria-expanded="${this.storyState.fullStoryExpanded ? 'true' : 'false'}">
                        📖 Read the Full Story ${this.storyState.fullStoryExpanded ? '▴' : '▾'}
                    </button>
                    ${this.storyState.fullStoryExpanded ? `
                        <div class="eh-story-full-text">
                            ${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
                        </div>
                    ` : ''}
                </div>
            `;
        };

        this.sheetEl.hidden = false;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.innerHTML = `
            <div id="ehStoryTreasuryModal" class="eh-sheet eh-sheet--wide" role="dialog" aria-modal="true" aria-label="Story Treasury Album">
                <div class="eh-sheet__head">
                    <div class="eh-sheet__title-wrap">
                        <span class="eh-sheet__badge" aria-hidden="true">📚</span>
                        <div>
                            <h3>Story Treasury · All-Season Album</h3>
                            <p>🥉 ${Number(stamps.bronze) || 0}/${playableStories.length || 7} · 🥈 ${Number(stamps.silver) || 0}/${playableStories.length || 7} · 🥇 ${Number(stamps.gold) || 0}/${playableStories.length || 7} · ${Number(this.storyState.dailyRewardedReplaysRemaining) || 0}/${Number(this.storyState.dailyReplayCap) || 3} rewarded replays left today</p>
                        </div>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close Story Treasury">✕</button>
                </div>
                <div class="eh-sheet__body">
                    ${this.storyState.errorMsg ? `<div class="eh-blessings-note">${escapeHtml(this.storyState.errorMsg)}</div>` : ''}
                    ${this.renderStoryStandingsPanel()}
                    ${viewingStory ? renderStoryCardViewer(viewingStory) : ''}
                    <div class="eh-story-section-label">Wave 1 &amp; Wave 2 · All 7 Playable 3D Story Adventures (35 Unique Worlds)</div>
                    <div class="eh-story-album-grid">
                        ${playableStories.map((s) => {
                            const prog = (this.storyState.progressBySlug && this.storyState.progressBySlug[s.slug]) || s.progress || {};
                            const isSpot = s.slug === spotlightSlug;
                            const isFive = s.mode === 'five_level';
                            const cp = isFive ? this.getStoryCheckpointSafe(s.slug) : null;
                            const unlockedCard = Boolean(prog.bronzeUnlocked || (cp && cp.levelsCleared > 0));
                            return `
                                <article class="eh-story-card ${isSpot ? 'eh-story-card--spotlight' : ''}" data-eh-story-slug="${escapeHtml(s.slug)}">
                                    <div class="eh-story-card__top">
                                        <span class="eh-story-card__icon" aria-hidden="true">${escapeHtml(s.icon || '📖')}</span>
                                        <div class="eh-story-card__badges">
                                            <span class="eh-mirror-pill">${escapeHtml(s.scriptureRef || '')}</span>
                                            ${isFive ? '<span class="eh-mirror-pill eh-mirror-pill--accent">5 Levels</span>' : ''}
                                            ${s.challengeTier === 'hard_pilot' ? '<span class="eh-mirror-pill eh-mirror-pill--challenge" data-eh-hard-challenge-badge="1">🧠 Hard Challenge</span>' : ''}
                                            ${isSpot ? '<span class="eh-mirror-pill eh-mirror-pill--accent">✨ Spotlight</span>' : ''}
                                        </div>
                                    </div>
                                    <h4 class="eh-story-card__title">${escapeHtml(s.title)}</h4>
                                    <p class="eh-story-card__sub">${escapeHtml(s.subtitle || '')}</p>
                                    ${isFive
                                        ? this.renderFiveLevelCardBlock(s, isRestMode)
                                        : `
                                            <div class="eh-story-card__stamps" aria-label="Stamps earned">
                                                <span class="${prog.bronzeUnlocked ? 'eh-stamp-lit' : 'eh-stamp-dim'}" title="Bronze: Complete Story">${prog.bronzeUnlocked ? '✅' : '◯'}🥉</span>
                                                <span class="${prog.silverUnlocked ? 'eh-stamp-lit' : 'eh-stamp-dim'}" title="Silver: Hidden Ember Sprite">${prog.silverUnlocked ? '✅' : '◯'}🥈</span>
                                                <span class="${prog.goldUnlocked ? 'eh-stamp-lit' : 'eh-stamp-dim'}" title="Gold: Beat Par Time">${prog.goldUnlocked ? '✅' : '◯'}🥇</span>
                                                <span class="eh-story-card__best">${escapeHtml(formatBestTime(prog.bestSeconds))}</span>
                                            </div>
                                        `}
                                    <div class="eh-story-card__actions">
                                        <button type="button" class="eh-btn-primary" data-eh-story-play="${escapeHtml(s.slug)}" ${isFive && cp ? `data-eh-story-level="${cp.currentLevel}"` : ''} ${isRestMode ? 'disabled' : ''}>▶ ${isFive && cp ? `Resume Level ${cp.currentLevel}` : 'Play Story'}</button>
                                        ${isFive
                                            ? `<button type="button" class="eh-btn-secondary" data-eh-story-standings="${escapeHtml(s.slug)}">🏆 Standings</button>`
                                            : `<button type="button" class="eh-btn-secondary" data-eh-story-card="${escapeHtml(s.slug)}" ${unlockedCard ? '' : 'disabled'} title="${unlockedCard ? 'View Story Card & Catechism Echo' : 'Complete once to unlock Story Card'}">${unlockedCard ? '📖 Story Card' : '🔒 Card'}</button>`}
                                    </div>
                                    ${isFive && unlockedCard ? `<button type="button" class="eh-btn-ghost" data-eh-story-card="${escapeHtml(s.slug)}">📖 Read Story Card</button>` : ''}
                                </article>
                            `;
                        }).join('')}
                    </div>

                    ${wave2Stories.length > 0 ? `
                        <div class="eh-story-section-label">Coming Soon · Preview</div>
                        <div class="eh-story-album-grid eh-story-album-grid--wave2">
                            ${wave2Stories.map((s) => `
                                <article class="eh-story-card eh-story-card--locked" data-eh-story-slug="${escapeHtml(s.slug)}">
                                    <div class="eh-story-card__top">
                                        <span class="eh-story-card__icon" aria-hidden="true">${escapeHtml(s.icon || '📖')}</span>
                                        <span class="eh-mirror-pill">Coming Soon</span>
                                    </div>
                                    <h4 class="eh-story-card__title">${escapeHtml(s.title)}</h4>
                                    <p class="eh-story-card__sub">${escapeHtml(s.scriptureRef || '')} · ${escapeHtml(s.subtitle || '')}</p>
                                </article>
                            `).join('')}
                        </div>
                    ` : ''}
                    <p class="eh-story-disclaimer">${escapeHtml(this.storyState.disclaimer)}</p>
                </div>
                <div class="eh-sheet__footer">
                    <button type="button" class="eh-btn-secondary" data-eh-open-rescue-mode="1">← Rescue Mode Chooser</button>
                    <button type="button" class="eh-btn-ghost" data-ember-haven-action="close-sheet">Close</button>
                </div>
            </div>
        `;
    },

    isSubGameOpen() {
        const sportsOpen = typeof KoinoniaSports !== 'undefined'
            && KoinoniaSports
            && typeof KoinoniaSports.isOpen === 'function'
            && KoinoniaSports.isOpen();
        const storyOpen = typeof KoinoniaStoryRescue !== 'undefined'
            && KoinoniaStoryRescue
            && typeof KoinoniaStoryRescue.isOpen === 'function'
            && KoinoniaStoryRescue.isOpen();
        const summitOpen = typeof KoinoniaSummitTrials !== 'undefined'
            && KoinoniaSummitTrials
            && typeof KoinoniaSummitTrials.isOpen === 'function'
            && KoinoniaSummitTrials.isOpen();
        const buildersOpen = typeof window !== 'undefined'
            && window.KoinoniaBuildersBay
            && typeof window.KoinoniaBuildersBay.isOpen === 'function'
            && window.KoinoniaBuildersBay.isOpen();
        const sportsFestOpen = typeof window !== 'undefined'
            && window.KoinoniaSportsFest
            && typeof window.KoinoniaSportsFest.isOpen === 'function'
            && window.KoinoniaSportsFest.isOpen();
        return Boolean(sportsOpen || storyOpen || summitOpen || buildersOpen || sportsFestOpen);
    },

    launchStoryRescue(slug, levelNum = null) {
        if (this.isRestModeActive()) {
            this.showToast('🌙 Starry Rest Mode is active — Story Rescue rests until tomorrow’s Manila reset. Your Story Cards remain open to read!');
            return;
        }
        if (!this.webglAvailable) {
            this.showToast('3D Story Rescue requires WebGL on this device.');
            return;
        }
        const story = this.findStoryBySlug(slug);
        if (story && !story.playable) {
            this.showToast('This story adventure is coming in Wave 2!');
            return;
        }
        const storyEngine = (typeof KoinoniaStoryRescue !== 'undefined' && KoinoniaStoryRescue)
            || (typeof window !== 'undefined' ? window.KoinoniaStoryRescue : null);
        if (!storyEngine || typeof storyEngine.open !== 'function') {
            console.error('[StoryRescue]', new Error('KoinoniaStoryRescue module is not loaded.'));
            this.showToast('Could not start Story Rescue — please refresh and try again.');
            return;
        }

        this.audio.playSoftClick();
        this.closeSheet();
        this.inputState.keys.clear();
        this.stopLoop();
        const mirrorData = this.mirrorState && this.mirrorState.data;
        const isRestMode = Boolean(mirrorData && mirrorData.screenTime && mirrorData.screenTime.isRestMode);
        const savedAvatar = this.getActivePlayerAvatarConfig();
        const displayName = this.getLocalPlayerDisplayName();
        const checkpoint = story && story.mode === 'five_level' ? this.getStoryCheckpointSafe(story.slug) : null;
        const resolvedLevelNum = Number.isInteger(Number(levelNum)) && Number(levelNum) >= 1
            ? Number(levelNum)
            : (checkpoint ? checkpoint.currentLevel : 1);

        try {
            const opened = storyEngine.open(slug, {
                story: story || null,
                levelNum: resolvedLevelNum,
                checkpoint,
                levelProgress: (story && this.storyState.levelProgressBySlug && this.storyState.levelProgressBySlug[story.slug]) || null,
                avatar: savedAvatar,
                avatarConfig: savedAvatar,
                displayName,
                graphicsMode: (this.uiPrefs && this.uiPrefs.graphicsMode) || 'standard',
                isRestMode,
                muted: Boolean(this.audio && this.audio.muted),
                onAudioToggle: (muted) => {
                    if (this.audio && Boolean(this.audio.muted) !== Boolean(muted)) {
                        this.audio.toggleMute();
                        this.renderHUD();
                    }
                },
                onProgressUpdated: (update) => {
                    if (update && update.slug && update.checkpoint) {
                        this.storyState.checkpointsBySlug[update.slug] = update.checkpoint;
                    }
                },
                onOpenTreasury: () => {
                    if (!this.isOpenFlag) return;
                    void this.openStoryTreasuryModal();
                },
                onClose: () => {
                    if (!this.isOpenFlag) return;
                    if (this.webglAvailable) this.startLoop();
                    this.renderHUD();
                    void this.fetchStoriesData({ rerenderIfOpen: false });
                    void this.fetchState();
                }
            });
            if (!opened) {
                throw new Error(`KoinoniaStoryRescue.open returned false for "${slug}"`);
            }
        } catch (err) {
            console.error('[StoryRescue]', err);
            try {
                if (typeof storyEngine.dispose === 'function') {
                    storyEngine.dispose();
                }
            } catch (_disposeErr) {}
            if (this.isOpenFlag && this.webglAvailable) {
                this.startLoop();
            }
            this.showToast('Could not start Story Rescue — please refresh and try again.');
        }
    },

    async declineSportsChallenge(challengeId) {
        const id = Number(challengeId);
        if (!Number.isInteger(id) || id <= 0 || this.sportsState.decliningId !== null) return;
        this.sportsState.decliningId = id;
        const place = this.findPlaceBySlug('sports-fest-grounds');
        if (place) this.renderPlaceModal(place, { skipAutoFetch: true });
        try {
            const res = await fetch(`/api/koinonia/sports/challenges/${id}/decline`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Idempotency-Key': `fog-hoops-decline-${id}-${Date.now()}`
                },
                credentials: 'same-origin',
                body: JSON.stringify({})
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.ok) {
                this.showToast('🤝 Challenge politely declined.');
                await this.fetchSportsOverview({ rerenderIfOpen: true });
            } else {
                this.sportsState.errorMsg = (data && data.error) || 'Could not decline challenge right now.';
            }
        } catch (_err) {
            this.sportsState.errorMsg = 'Responding to challenges requires an internet connection.';
        } finally {
            this.sportsState.decliningId = null;
            const currentPlace = this.findPlaceBySlug('sports-fest-grounds');
            if (currentPlace && this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehPlaceModal[data-eh-place-slug="sports-fest-grounds"]')) {
                this.renderPlaceModal(currentPlace, { skipAutoFetch: true });
            }
        }
    },

    renderSportsFestModalBody(place) {
        const ov = this.sportsState.overview;
        const tab = this.sportsState.activeTab || 'overview';
        const syncedEv = (ov && Array.isArray(ov.syncedEvents) && ov.syncedEvents[0]) || place.upcomingEvent || null;
        const pb = (ov && ov.personalBest) || { bestScore: 0, bestShotsMade: 0, bestStreak: 0, roundsPlayed: 0 };
        const rewards = (ov && ov.dailyRewards) || { rewardedToday: 0, dailyCap: 5, remainingToday: 5, sparksPerRound: 5 };
        const ch = (ov && ov.challenges) || { pendingCount: 0, incoming: [], outgoing: [], recentCompleted: [] };
        const lb = (ov && Array.isArray(ov.leaderboard)) ? ov.leaderboard : [];
        const isIncognito = Boolean(ov && ov.incognitoMode);

        const syncedEventHtml = syncedEv
            ? `<div class="eh-place-event-card ks-synced-event-card">
                    <div class="eh-place-event-card__head">
                        <span>🏅 Live Synced Sports Fest Event</span>
                        ${syncedEv.isPreRegistered ? '<span class="eh-mirror-pill eh-mirror-pill--verified">✓ Pre-Registered</span>' : '<span class="eh-mirror-pill eh-mirror-pill--gold">Open for Pre-Reg</span>'}
                    </div>
                    <strong>${escapeHtml(syncedEv.title || 'FOG Sports Fest')}</strong>
                    <div class="eh-place-event-card__meta">${escapeHtml(syncedEv.date || '')}${syncedEv.venue ? ` · ${escapeHtml(syncedEv.venue)}` : ''}</div>
                    <div class="ks-synced-event-card__actions">
                        <button type="button" class="eh-btn-secondary ks-mini-btn" data-eh-portal-jump="events">${syncedEv.isPreRegistered ? '📅 View Event in Portal' : '📅 Pre-Register for Sports Fest'}</button>
                    </div>
               </div>`
            : '';

        const realLifeBonusHtml = `
            <div class="eh-mirror-card eh-mirror-card--soft ks-bonus-callout">
                <div class="eh-mirror-card__head">
                    <h4>🌟 Real-Life Sports Fest Bonus</h4>
                    <span class="eh-mirror-pill eh-mirror-pill--accent">In-Person First</span>
                </div>
                <p class="eh-place-tip">${escapeHtml(place.realLifeBonusNote || 'Attending a real-life FOG Sports Fest earns a richer Real-Life Activity Bonus via Portal Check-In or the External Activity Log!')}</p>
            </div>
        `;

        const tabsHtml = `
            <div class="ks-modal-tabs" role="tablist" aria-label="Sports Fest sections">
                <button type="button" class="ks-modal-tab ${tab === 'overview' ? 'ks-modal-tab--active' : ''}" data-eh-sports-tab="overview" role="tab" aria-selected="${tab === 'overview' ? 'true' : 'false'}">🏀 Overview</button>
                <button type="button" class="ks-modal-tab ${tab === 'challenges' ? 'ks-modal-tab--active' : ''}" data-eh-sports-tab="challenges" role="tab" aria-selected="${tab === 'challenges' ? 'true' : 'false'}">🤝 Challenges${ch.pendingCount > 0 ? ` (${ch.pendingCount})` : ''}</button>
                <button type="button" class="ks-modal-tab ${tab === 'leaderboard' ? 'ks-modal-tab--active' : ''}" data-eh-sports-tab="leaderboard" role="tab" aria-selected="${tab === 'leaderboard' ? 'true' : 'false'}">🏆 Top 15</button>
            </div>
        `;

        let tabContentHtml = '';
        if (tab === 'challenges') {
            const incomingHtml = ch.incoming.length > 0
                ? ch.incoming.map((item) => `
                    <div class="ks-challenge-row">
                        <div class="ks-challenge-row__info">
                            <strong>${escapeHtml(item.challengerName)}</strong> · “${escapeHtml(item.presetPhrase)}”
                            <div class="eh-mirror-muted">Score to beat: ${Number(item.challengerScore) || 0} pts (${Number(item.challengerShotsMade) || 0}/10)</div>
                        </div>
                        <div class="ks-challenge-row__btns">
                            <button type="button" class="eh-btn-primary ks-mini-btn" data-eh-accept-hoops-challenge="${Number(item.id)}">🏀 Play</button>
                            <button type="button" class="eh-btn-secondary ks-mini-btn" data-eh-decline-hoops-challenge="${Number(item.id)}"${this.sportsState.decliningId === item.id ? ' disabled' : ''}>Decline</button>
                        </div>
                    </div>
                `).join('')
                : '<p class="eh-mirror-muted">No pending incoming challenges yet — play a 10-shot round to invite a friend!</p>';

            const outgoingHtml = ch.outgoing.length > 0
                ? `<div class="ks-sub-block"><h5>Sent Challenges (${ch.outgoing.length})</h5>${ch.outgoing.map((item) => `
                    <div class="ks-challenge-row ks-challenge-row--compact">
                        <span>To <strong>${escapeHtml(item.opponentName)}</strong> · “${escapeHtml(item.presetPhrase)}”</span>
                        <span class="eh-mirror-pill">Your Score: ${Number(item.challengerScore) || 0}</span>
                    </div>
                `).join('')}</div>`
                : '';

            const completedHtml = ch.recentCompleted.length > 0
                ? `<div class="ks-sub-block"><h5>Recent Completed Matches</h5>${ch.recentCompleted.slice(0, 5).map((item) => `
                    <div class="ks-challenge-row ks-challenge-row--compact">
                        <span><strong>${escapeHtml(item.challengerName)}</strong> (${Number(item.challengerScore) || 0}) vs <strong>${escapeHtml(item.opponentName)}</strong> (${Number(item.opponentScore) || 0})</span>
                        <span class="eh-mirror-pill ${item.outcome === 'win' ? 'eh-mirror-pill--verified' : ''}">${item.outcome === 'tie' ? 'Tie' : (item.outcome === 'win' ? 'Won' : 'Good Game')}</span>
                    </div>
                `).join('')}</div>`
                : '';

            tabContentHtml = `
                <div class="eh-mirror-card">
                    <div class="eh-mirror-card__head">
                        <h4>🤝 Friendly Hoops Challenges</h4>
                        <span class="eh-mirror-pill">Preset Phrases Only</span>
                    </div>
                    ${incomingHtml}
                    ${outgoingHtml}
                    ${completedHtml}
                </div>
            `;
        } else if (tab === 'leaderboard') {
            const lbRowsHtml = lb.length > 0
                ? `<div class="ks-lb-list">${lb.map((row) => `
                    <div class="ks-lb-row ${row.isMe ? 'ks-lb-row--me' : ''}">
                        <span class="ks-lb-rank">#${Number(row.rank)}</span>
                        <span class="ks-lb-name">${escapeHtml(row.firstName)}${row.isMe ? ' (You)' : ''}</span>
                        <span class="ks-lb-stat">${Number(row.bestShotsMade)}/10 · <strong>${Number(row.bestScore)} pts</strong></span>
                    </div>
                `).join('')}</div>`
                : '<p class="eh-mirror-muted">Be the first to sink a 10-shot round on the Sports Fest leaderboard!</p>';

            tabContentHtml = `
                <div class="eh-mirror-card">
                    <div class="eh-mirror-card__head">
                        <h4>🏆 Free-Throw Hoops Top 15</h4>
                        <span class="eh-mirror-pill">Fun &amp; Fellowship</span>
                    </div>
                    ${isIncognito ? '<div class="eh-blessings-note">🔒 Incognito Mode is ON — you stay hidden from the public leaderboard while tracking your private Personal Best (' + Number(pb.bestScore) + ' pts).</div>' : ''}
                    ${lbRowsHtml}
                </div>
            `;
        } else {
            tabContentHtml = `
                <div class="eh-mirror-card eh-mirror-card--highlight">
                    <div class="eh-mirror-card__head">
                        <h4>🏀 Free-Throw Hoops (10-Shot Round)</h4>
                        <span class="eh-mirror-pill eh-mirror-pill--accent">${rewards.remainingToday}/${rewards.dailyCap} Bonus Left Today</span>
                    </div>
                    <p class="eh-place-desc">${escapeHtml(place.description || '')}</p>
                    <div class="ks-summary-grid">
                        <div class="ks-stat-box"><span>Personal Best</span><strong>${Number(pb.bestScore) || 0} pts</strong></div>
                        <div class="ks-stat-box"><span>Best Made</span><strong>${Number(pb.bestShotsMade) || 0} / 10</strong></div>
                        <div class="ks-stat-box"><span>Best Streak</span><strong>${Number(pb.bestStreak) || 0}</strong></div>
                        <div class="ks-stat-box"><span>Pending Matches</span><strong>${Number(ch.pendingCount) || 0}</strong></div>
                    </div>
                </div>
                ${syncedEventHtml}
                ${realLifeBonusHtml}
            `;
        }

        const errHtml = this.sportsState.errorMsg
            ? `<div class="eh-blessings-note">ℹ️ ${escapeHtml(this.sportsState.errorMsg)}</div>`
            : '';

        return `${tabsHtml}${tabContentHtml}${errHtml}<div class="eh-blessings-note">💛 ${escapeHtml(place.pastoralNote || 'Sports points celebrate fun, fellowship & participation — separate from Faith Quest & Growth Journey, and never a holiness score.')}</div>`;
    },

    // ========================================================================
    // v188 — Public Open-World Loop, Summit Trials, Campfires & Builders Bay Co-Op
    // ========================================================================
    async fetchPublicWorldLoop() {
        try {
            const res = await fetch('/api/koinonia/public/world-loop', {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.publicModeState.worldLoop = data;
                this.syncSanctuaryMirrorVisuals();
                this.renderHUD();
            }
            return data;
        } catch (_err) {
            return null;
        }
    },

    openCampfiresUI(opts = {}) {
        const cfVis = this.getFeatureAccessState('campfires');
        if (!cfVis.playable) { this.showToast(cfVis.badge ? '🔒 Campfires: ' + cfVis.badge : 'Campfires is currently unavailable.'); return; }
        const api = typeof window !== 'undefined' ? window.KoinoniaCampfiresUI : null;
        if (!api || typeof api.open !== 'function') {
            this.showToast('Campfires is loading — try again in a moment.');
            return;
        }
        this.closeSheet();
        api.open({
            campfireCode: opts.campfireCode || '',
            onGoalUpdated: (goal) => {
                if (this.publicModeState && this.publicModeState.worldLoop) {
                    this.publicModeState.worldLoop.communityGoal = goal;
                    this.syncSanctuaryMirrorVisuals();
                    this.renderHUD();
                }
            },
            onLaunchCoop: () => {
                if (this.isPublicWorldMode()) {
                    this.openPublicBuildersCoopModal();
                } else {
                    this.openCoopModal();
                }
            }
        });
    },

    openSummitTrials(opts = {}) {
        this.closeSheet();
        this.stopLoop();
        const wl = this.publicModeState && this.publicModeState.worldLoop;
        const activeAvatar = this.getActivePlayerAvatarConfig();
        const displayName = this.getLocalPlayerDisplayName();
        KoinoniaSummitTrials.open({
            onReturnPlayHub: () => { if (this.isOpenFlag) this.openPublicPlayHub(); },
            courseSlug: opts.courseSlug || null,
            featuredCourseSlug: (wl && wl.featuredCourseSlug) || 'sky-ridge-run',
            graphicsMode: (this.uiPrefs && this.uiPrefs.graphicsMode) || 'standard',
            avatar: activeAvatar,
            avatarConfig: activeAvatar,
            displayName,
            muted: Boolean(this.audio && this.audio.muted),
            actorMode: (this.publicModeState && this.publicModeState.actorMode) || 'member',
            openLobbyFirst: true,
            showPingBadge: Boolean(this.canSubmitTesterNote() || this.canViewOnlineRoster()),
            onRequestUpgrade: (msg) => {
                if (this.publicModeState && typeof this.publicModeState.onRequestUpgrade === 'function') {
                    this.publicModeState.onRequestUpgrade(msg);
                }
            },
            onRunCompleted: (result) => {
                if (result && result.communityGoal && this.publicModeState && this.publicModeState.worldLoop) {
                    this.publicModeState.worldLoop.communityGoal = result.communityGoal;
                    this.syncSanctuaryMirrorVisuals();
                    this.renderHUD();
                }
                if (this.publicModeState && typeof this.publicModeState.onPublicGameCompleted === 'function') {
                    this.publicModeState.onPublicGameCompleted({ gamesCompleted: 1 });
                }
            },
            onClose: () => {
                if (!this.isOpenFlag) return;
                this.startLoop();
                if (this.isPublicWorldMode()) {
                    void this.fetchPublicWorldLoop();
                }
                this.openSportsFestHub({ tab: 'sports' });
            }
        });
    },

    buildGuestPlayJoinUrl() {
        const params = new URLSearchParams();
        params.set('return', '/play');
        const joinCode = (this.publicModeState && this.publicModeState.joinCode)
            || (this.publicModeState && this.publicModeState.publicCoopRoom && this.publicModeState.publicCoopRoom.code)
            || '';
        const cfCode = (this.publicModeState && this.publicModeState.campfireCode) || '';
        if (joinCode) params.set('join', String(joinCode).trim().toUpperCase().slice(0, 8));
        if (cfCode) params.set('campfire', String(cfCode).trim().toUpperCase().slice(0, 8));
        return `/play/join?${params.toString()}`;
    },

    openPublicPlayHub() {
        if (!this.sheetEl) return;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;
        const wl = this.publicModeState && this.publicModeState.worldLoop;
        const theme = (wl && wl.theme) || { icon: '🌟', title: 'Everyday Values', tagline: 'Play, encourage, and grow together!' };
        const isMember = !this.isPublicWorldMode();
        const formationCards = isMember ? [
            this.renderFeatureCardHtml('story_rescue', `<button type="button" class="eh-public-hub-card" data-ember-haven-action="open-rescue-mode"><span class="eh-public-hub-card__head"><span class="eh-public-hub-card__icon">📖</span><strong>Bible Story Rescue</strong><span class="eh-hub-live-pill" data-eh-hub-count="story_rescue" hidden></span></span><small>Interactive 3D Bible stories &amp; 90s Rescue Run</small></button>`),
            this.renderFeatureCardHtml('alpha_youth', `<button type="button" class="eh-public-hub-card" data-ember-haven-action="open-campaign"><span class="eh-public-hub-card__head"><span class="eh-public-hub-card__icon">🧭</span><strong>Alpha Youth (10 Sessions)</strong><span class="eh-hub-live-pill" data-eh-hub-count="alpha_youth" hidden></span></span><small>Action-obby companion chapters &amp; Relics</small></button>`)
        ].filter(Boolean).join('') : '';
        const memberFormationHtml = formationCards ? `<div class="eh-member-formation-strip" data-eh-member-formation="1"><div class="eh-member-formation-strip__label">Member Formation Adventures</div><div class="eh-member-formation-strip__grid">${formationCards}</div></div>` : '';

        this.sheetEl.innerHTML = `
            <div class="eh-sheet eh-sheet--mirror eh-public-modal kpub-modal" role="dialog" aria-modal="true" aria-label="Play Hub">
                <div class="eh-sheet__head">
                    <div>
                        <span class="eh-eyebrow">${isMember ? 'Koinonia Unified Play Hub' : 'Koinonia Open-World Play'}</span>
                        <h3>🎮 ${isMember ? 'Play &amp; Adventures' : 'Play Hub'}</h3>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body" data-scrollable="1">
                    ${this.renderFeatureCardHtml('campaigns', `<button type="button" class="eh-public-hub-card eh-public-hub-card--dawnbreak" data-eh-open-dawnbreak="1"><span class="eh-public-hub-card__head"><span class="eh-public-hub-card__icon">🌅</span><strong>Season 1: Dawnbreak (30-Day Adventure)</strong><span class="eh-hub-live-pill" data-eh-hub-count="dawnbreak" hidden></span></span><small>Jan 2027 · Harbor Crew · 5 Island Biomes &amp; Weekend Co-Op</small></button>`)}
                    <div class="eh-public-hub-grid" data-eh-play-hub-grid="1">
                        ${this.renderFeatureCardHtml('sports_fest', `<button type="button" class="eh-public-hub-card eh-public-hub-card--sports" data-eh-open-sports-hub="1"><span class="eh-public-hub-card__head"><span class="eh-public-hub-card__icon">🏅</span><strong>Play Sports</strong><span class="eh-hub-live-pill" data-eh-hub-count="sports_fest" hidden></span></span><small>Hoops, Penalty Kick, Beach Volley &amp; Sprint Relay</small></button>`)}
                        ${this.renderFeatureCardHtml('builders_bay', `<button type="button" class="eh-public-hub-card" data-eh-open-public-coop="1"><span class="eh-public-hub-card__head"><span class="eh-public-hub-card__icon">⚓</span><strong>Builders Bay</strong><span class="eh-hub-live-pill" data-eh-hub-count="builders_bay" hidden></span></span><small>2–4P harbor co-op with friends or Pip the Bot</small></button>`)}
                        ${this.renderFeatureCardHtml('summit_trials', `<button type="button" class="eh-public-hub-card" data-eh-open-summit="1"><span class="eh-public-hub-card__head"><span class="eh-public-hub-card__icon">⛰️</span><strong>Summit Trials</strong><span class="eh-hub-live-pill" data-eh-hub-count="summit_trials" hidden></span></span><small>Alpine Cliff, Sailboat Regatta &amp; Starlight Courtyard</small></button>`)}
                        ${this.renderFeatureCardHtml('campaigns', `<button type="button" class="eh-public-hub-card" data-eh-open-campaigns="1"><span class="eh-public-hub-card__head"><span class="eh-public-hub-card__icon">📖</span><strong>Campaigns</strong><span class="eh-hub-live-pill" data-eh-hub-count="campaigns" hidden></span></span><small>Harbor Crew Chronicles — 4 island story chapters</small></button>`)}
                        <button type="button" class="eh-public-hub-card" data-eh-open-world-loop="1"><span class="eh-public-hub-card__head"><span class="eh-public-hub-card__icon">${escapeHtml(theme.icon)}</span><strong>Everyday Hero Quests</strong></span><small>${escapeHtml(theme.title)} theme &amp; Shared Community Goal</small></button>
                        ${this.renderFeatureCardHtml('live_stage', `<button type="button" class="eh-public-hub-card" data-eh-open-live-stage="1"><span class="eh-public-hub-card__head"><span class="eh-public-hub-card__icon">🎤</span><strong>Torchbearers Live Stage</strong></span><small>Meet the real-life community behind Koinonia</small></button>`)}
                    </div>
                    ${memberFormationHtml}
                    <div class="eh-blessings-note">💛 Play, teamwork &amp; mastery milestones — never a holiness score.</div>
                </div>
            </div>
        `;
        void this.refreshPlayHubLiveCounts();
    },

    async refreshPlayHubLiveCounts() {
        if (!this.sheetEl || this.sheetEl.hidden) return;
        try {
            const res = await fetch('/api/koinonia/public/live-activity', { credentials: 'same-origin', cache: 'no-store' });
            if (!res.ok) return;
            const data = await res.json().catch(() => null);
            const counts = (data && data.ok && data.countsByHub) ? data.countsByHub : null;
            if (!counts || !this.sheetEl) return;
            const pills = this.sheetEl.querySelectorAll('[data-eh-hub-count]');
            for (let i = 0; i < pills.length; i += 1) {
                const el = pills[i];
                const key = el.getAttribute('data-eh-hub-count') || '';
                const n = Math.max(0, Number(counts[key]) || 0);
                if (n > 0) {
                    el.textContent = `🟢 ${n} playing`;
                    el.hidden = false;
                } else {
                    el.textContent = '';
                    el.hidden = true;
                }
            }
        } catch (_err) {}
    },

    getSportsFestHubCatalog() {
        return [
            {
                slug: 'hoops',
                icon: '🏀',
                title: 'Free-Throw Hoops',
                badge: 'Solo · 3v3 Live',
                subtitle: '10-shot sunset free throws or 3v3 Live Hoops Showdown (Team Sun vs. Team Wave)!',
                launchAttr: 'data-eh-launch-hoops="1"',
                silverScore: 80,
                goldScore: 120,
                timed: false
            },
            {
                slug: 'penalty-kick',
                icon: '⚽',
                title: 'Futsal Penalty Kick',
                badge: 'Solo · 3v3 Live',
                subtitle: '10 floodlit coastal kicks or 3v3 Crew Showdown — bend it past the diving keeper!',
                launchAttr: 'data-eh-launch-sport="penalty-kick"',
                silverScore: 80,
                goldScore: 130,
                timed: false
            },
            {
                slug: 'beach-tennis',
                icon: '🎾',
                title: 'Beach Tennis',
                badge: 'Solo · 1v1 · 2v2 Live',
                subtitle: 'Sunlit coastal sand court with coral-and-cyan tape — smash zero-bounce volleys Solo or Live 1v1 & 2v2!',
                launchAttr: 'data-eh-launch-sport="beach-tennis"',
                silverScore: 70,
                goldScore: 120,
                timed: false
            },
            {
                slug: 'volley-rally',
                icon: '🏐',
                title: 'Beach Volley Rally',
                badge: 'Solo · 2v2 · 3v3 Live',
                subtitle: 'Step into the glowing sand ring — play Solo or team up live in 2v2 / 3v3 Co-Op & Vs!',
                launchAttr: 'data-eh-launch-sport="volley-rally"',
                silverScore: 90,
                goldScore: 160,
                timed: false
            },
            {
                slug: 'pickleball',
                icon: '🏓',
                title: 'Coastal Pickleball',
                badge: 'Solo · 1v1 · 2v2 Live',
                subtitle: 'Sunlit seaside court with Kitchen rules — rally solo vs. bot or live 1v1 & 2v2 doubles!',
                launchAttr: 'data-eh-launch-sport="pickleball"',
                silverScore: 70,
                goldScore: 120,
                timed: false
            },
            {
                slug: 'sprint-relay',
                icon: '🏃',
                title: 'Sprint Relay Dash',
                subtitle: '3-lane coastal track — leap hurdles, hit turbo pads & nail 2 baton handoffs.',
                launchAttr: 'data-eh-launch-sport="sprint-relay"',
                silverScore: 110,
                goldScore: 170,
                timed: true
            }
        ];
    },

    formatSportsHubTimeMs(ms) {
        const safe = Math.max(0, Math.round(Number(ms) || 0));
        if (!safe) return '';
        const totalSec = Math.floor(safe / 1000);
        const mins = Math.floor(totalSec / 60);
        const secs = totalSec % 60;
        const tenths = Math.floor((safe % 1000) / 100);
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
    },

    openSportsFestHub({ tab = 'sports', boardSport = null } = {}) {
        if (!this.sheetEl) return;
        this.sportsHubState.tab = tab === 'leaderboard' ? 'leaderboard' : 'sports';
        if (boardSport) this.sportsHubState.boardSport = boardSport;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;
        this.renderSportsFestHubModal();
        void this.fetchSportsFestHubData();
    },

    async fetchSportsFestHubData() {
        this.sportsHubState.loading = true;
        try {
            const boardSport = this.sportsHubState.boardSport || 'hoops';
            const [ovRes, lbRes] = await Promise.all([
                fetch('/api/koinonia/public/sports/overview', { credentials: 'same-origin', cache: 'no-store' }),
                fetch(`/api/koinonia/public/sports/leaderboard?sport=${encodeURIComponent(boardSport)}`, { credentials: 'same-origin', cache: 'no-store' })
            ]);
            const ovData = ovRes.ok ? await ovRes.json().catch(() => null) : null;
            const lbData = lbRes.ok ? await lbRes.json().catch(() => null) : null;
            if (ovData && ovData.ok && ovData.personalBests && typeof ovData.personalBests === 'object') {
                this.sportsHubState.personalBests = ovData.personalBests;
            }
            if (lbData && lbData.ok && Array.isArray(lbData.entries)) {
                this.sportsHubState.leaderboard = lbData.entries;
            } else {
                this.sportsHubState.leaderboard = [];
            }
        } catch (_err) {
            // Keep existing personalBests/leaderboard gracefully when offline
        } finally {
            this.sportsHubState.loading = false;
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('[data-eh-sports-hub-modal="1"]')) {
                this.renderSportsFestHubModal();
            }
        }
    },

    renderSportsFestHubModal() {
        if (!this.sheetEl) return;
        const catalog = this.getSportsFestHubCatalog();
        const tab = this.sportsHubState.tab === 'leaderboard' ? 'leaderboard' : 'sports';
        const boardSport = this.sportsHubState.boardSport || 'hoops';
        const bests = this.sportsHubState.personalBests || {};
        const guestHoopsBest = Number(
            (this.publicModeState && this.publicModeState.profile && this.publicModeState.profile.progress && this.publicModeState.profile.progress.hoopsBestScore)
            || (this.sportsState && this.sportsState.overview && this.sportsState.overview.personalBest && this.sportsState.overview.personalBest.bestScore)
            || 0
        ) || 0;

        const medalFor = (bestObj, sport) => {
            const score = Number(bestObj && bestObj.bestScore) || 0;
            const explicit = bestObj && bestObj.medal ? String(bestObj.medal).toLowerCase() : '';
            if (explicit === 'gold' || score >= sport.goldScore) return { icon: '🥇', label: 'Gold' };
            if (explicit === 'silver' || score >= sport.silverScore) return { icon: '🥈', label: 'Silver' };
            if (score > 0 || explicit === 'bronze') return { icon: '🥉', label: 'Bronze' };
            return { icon: '🏅', label: 'Unplayed' };
        };

        const sportsListHtml = catalog.map((sport) => {
            const rawBest = bests[sport.slug] || (sport.slug === 'hoops' && guestHoopsBest > 0 ? { bestScore: guestHoopsBest } : null);
            const score = Number(rawBest && rawBest.bestScore) || 0;
            const timeStr = sport.timed && rawBest && rawBest.bestMs ? ` · ${this.formatSportsHubTimeMs(rawBest.bestMs)}` : '';
            const medal = medalFor(rawBest, sport);
            const bestLabel = score > 0
                ? `${medal.icon} ${medal.label} · Best ${score} pts${timeStr}`
                : '🥉 Ready for your first match';
            return `
                <div class="eh-sports-hub-card">
                    <div class="eh-sports-hub-card__info">
                        <div class="eh-sports-hub-card__head">
                            <strong>${escapeHtml(sport.icon)} ${escapeHtml(sport.title)}${sport.badge ? ` <span class="eh-sports-live-badge">${escapeHtml(sport.badge)}</span>` : ''}</strong>
                            <span class="eh-mirror-pill ${score >= sport.goldScore ? 'eh-mirror-pill--gold' : (score > 0 ? 'eh-mirror-pill--verified' : '')}">${escapeHtml(bestLabel)}</span>
                        </div>
                        <p class="eh-sports-hub-card__sub">${escapeHtml(sport.subtitle)}</p>
                    </div>
                    <button type="button" class="eh-btn-primary eh-sports-hub-card__play" ${sport.launchAttr}>▶ Play ${escapeHtml(sport.icon)}</button>
                </div>
            `;
        }).join('');

        const boardPillsHtml = catalog.map((sport) => `
            <button type="button" class="eh-sports-board-pill ${boardSport === sport.slug ? 'is-active' : ''}" data-eh-sports-hub-board="${escapeHtml(sport.slug)}">
                ${escapeHtml(sport.icon)} ${escapeHtml(sport.title.split(' ')[0])}
            </button>
        `).join('');

        const entries = Array.isArray(this.sportsHubState.leaderboard) ? this.sportsHubState.leaderboard : [];
        const activeSportMeta = catalog.find((s) => s.slug === boardSport) || catalog[0];
        const boardRowsHtml = entries.length > 0
            ? entries.map((row) => `
                <div class="kst-board-row">
                    <strong>#${Number(row.rank)}</strong>
                    <span>${escapeHtml(row.displayName)}</span>
                    <span>${Number(row.bestScore)} pts${row.bestMs ? ` · ${escapeHtml(this.formatSportsHubTimeMs(row.bestMs))}` : ''}</span>
                    <span>${row.medal === 'gold' ? '🥇' : (row.medal === 'silver' ? '🥈' : '🥉')}</span>
                </div>
            `).join('')
            : `<div class="kst-note">${this.sportsHubState.loading ? 'Loading Stadium Top-15 standings…' : `No scores yet for ${escapeHtml(activeSportMeta.title)} — be the first on today’s board!`}</div>`;

        const contentHtml = tab === 'leaderboard'
            ? `
                <div class="eh-sports-board-pills">${boardPillsHtml}</div>
                <div class="kst-board" style="margin-top:8px;">
                    <div class="kst-board__head">🏆 Top-15 Standings — ${escapeHtml(activeSportMeta.icon)} ${escapeHtml(activeSportMeta.title)}</div>
                    <div class="kst-board__list">${boardRowsHtml}</div>
                </div>
                <div class="eh-public-modal-actions" style="margin-top:12px;">
                    <button type="button" class="eh-btn-primary" ${activeSportMeta.launchAttr}>▶ Play ${escapeHtml(activeSportMeta.title)}</button>
                </div>
            `
            : `
                <div class="eh-sports-hub-list">${sportsListHtml}</div>
            `;

        this.sheetEl.innerHTML = `
            <div class="eh-sheet eh-sheet--mirror eh-public-modal kpub-modal" data-eh-sports-hub-modal="1" role="dialog" aria-modal="true" aria-label="Sports Fest Hub">
                <div class="eh-sheet__head">
                    <div>
                        <button type="button" class="kst-back-link" data-eh-open-public-play="1" data-eh-sports-back-hub="1">← Play Hub</button>
                        <button type="button" class="eh-back-link" data-eh-open-public-play="1">← Back to Play</button>
                        <span class="eh-eyebrow">Sports Fest Stadium · 6 Playable 3D Events</span>
                        <h3>🏅 Play Sports</h3>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body" data-scrollable="1">
                    <div class="ks-modal-tabs" role="tablist" aria-label="Sports Fest Hub tabs">
                        <button type="button" class="ks-modal-tab ${tab === 'sports' ? 'ks-modal-tab--active' : ''}" data-eh-sports-hub-tab="sports" role="tab" aria-selected="${tab === 'sports' ? 'true' : 'false'}">🏅 All 6 Sports</button>
                        <button type="button" class="ks-modal-tab ${tab === 'leaderboard' ? 'ks-modal-tab--active' : ''}" data-eh-sports-hub-tab="leaderboard" role="tab" aria-selected="${tab === 'leaderboard' ? 'true' : 'false'}">🏆 Top-15 Standings</button>
                    </div>
                    ${contentHtml}
                    <div class="eh-blessings-note">💛 Every match adds +10 🏮 to today’s Shared Community Goal · Bronze, Silver &amp; Gold medals celebrate fun &amp; sportsmanship — never a holiness score.</div>
                </div>
            </div>
        `;
    },

    async openWorldLoopDrawer() {
        if (!this.sheetEl) return;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;
        const wl = (await this.fetchPublicWorldLoop()) || this.publicModeState.worldLoop;
        if (!wl) {
            this.sheetEl.innerHTML = `<div class="eh-sheet eh-public-modal kpub-modal"><div class="eh-sheet__head"><h3>🌟 Daily Goals</h3><button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet">✕</button></div><div class="eh-sheet__body" data-scrollable="1"><p>Could not load today’s goals right now.</p></div></div>`;
            return;
        }
        const theme = wl.theme || {};
        const goal = wl.communityGoal || { currentPoints: 0, targetPoints: 250, percent: 0, contributorsCount: 0, unlocked: false };
        const quests = Array.isArray(wl.dailyQuests) ? wl.dailyQuests : [];
        const titles = Array.isArray(wl.masteryTitles) ? wl.masteryTitles : [];

        const questsHtml = quests.map((q) => {
            let actionHtml = q.claimed
                ? '<span class="eh-mirror-pill eh-mirror-pill--verified">✓ Completed</span>'
                : (q.kind === 'summit'
                    ? `<button type="button" class="eh-btn-primary eh-btn-sm" data-eh-open-summit="1">Play Summit</button>`
                    : (q.kind === 'hoops'
                        ? `<button type="button" class="eh-btn-primary eh-btn-sm" data-eh-launch-hoops="1">Play Hoops</button>`
                        : `<div class="eh-cove-choices">${(theme.coveChoices || []).map((c) => `
                            <button type="button" class="eh-cove-choice-btn" data-eh-claim-quest="${escapeHtml(q.id)}" data-eh-choice-key="${escapeHtml(c.key)}">${escapeHtml(c.label)}</button>
                        `).join('')}</div>`));
            return `
                <div class="eh-quest-card">
                    <div class="eh-quest-card__top">
                        <strong>${escapeHtml(q.icon)} ${escapeHtml(q.title)}</strong>
                        <span class="eh-mirror-pill">+${Number(q.lanternPoints) || 10} 🏮</span>
                    </div>
                    <p class="eh-quest-card__desc">${escapeHtml(q.description)}</p>
                    <div class="eh-quest-card__act">${actionHtml}</div>
                </div>
            `;
        }).join('');

        const titlesHtml = titles.map((t) => `
            <span class="eh-mastery-chip ${t.unlocked ? 'is-unlocked' : ''}" title="${escapeHtml(t.desc)}">
                ${escapeHtml(t.icon)} ${escapeHtml(t.label)}
            </span>
        `).join('');

        this.sheetEl.innerHTML = `
            <div class="eh-sheet eh-sheet--mirror eh-public-modal kpub-modal" role="dialog" aria-modal="true" aria-label="Daily Values & Community Goal">
                <div class="eh-sheet__head">
                    <div>
                        <button type="button" class="kst-back-link" data-eh-open-public-play="1" data-eh-quests-back-hub="1">← Play Hub</button>
                        <span class="eh-eyebrow">${escapeHtml(theme.dayName || 'Today')}’s Values Theme</span>
                        <h3>${escapeHtml(theme.icon || '🌟')} ${escapeHtml(theme.title || 'Community Goals')}</h3>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body" data-scrollable="1">
                    <p class="eh-place-desc">${escapeHtml(theme.tagline || '')}</p>

                    <div class="eh-goal-banner ${goal.unlocked ? 'is-unlocked' : ''}">
                        <div class="eh-goal-banner__head">
                            <strong>🏮 Shared Community Goal Bar</strong>
                            <span>${Number(goal.currentPoints)} / ${Number(goal.targetPoints)} (${Number(goal.percent)}%)</span>
                        </div>
                        <div class="eh-progress-track">
                            <div class="eh-progress-fill" style="width:${Math.max(3, Math.min(100, Number(goal.percent) || 0))}%"></div>
                        </div>
                        <small>${goal.unlocked ? '🎆 100% Unlocked! Golden Sunset Celebration Lanterns are shining across Koinonia Island!' : `${Number(goal.contributorsCount) || 0} players contributing today — reach 100% to light Sunset Celebration Lanterns!`}</small>
                    </div>

                    <div class="eh-section-stack">
                        <h4>🎯 Today’s 3 Cross-District Quests</h4>
                        ${questsHtml}
                    </div>

                    <div class="eh-section-stack">
                        <h4>🏅 Personal Mastery Titles &amp; Unlocks</h4>
                        <div class="eh-mastery-wrap">${titlesHtml}</div>
                    </div>
                    <div class="eh-blessings-note">💛 ${escapeHtml(wl.pastoralNote || 'Celebrates fun, teamwork, and everyday growth — never a holiness score.')}</div>
                </div>
            </div>
        `;
    },

    async claimWorldLoopQuest(questId, choiceKey = null) {
        try {
            const res = await fetch('/api/koinonia/public/world-loop/quest-claim', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({ questId, choiceKey })
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.showToast(data.alreadyClaimed ? 'Already completed today!' : `🌟 Quest complete! +${Number(data.lanternsAdded) || 8} lanterns to today’s Goal Bar!`);
                await this.openWorldLoopDrawer();
            } else {
                this.showToast((data && data.error) || 'Could not claim quest.');
            }
        } catch (_err) {
            this.showToast('Unable to reach server right now.');
        }
    },

    renderPublicDistrictModal(place) {
        if (!this.sheetEl || !place) return;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;

        const slug = String(place.slug || '');
        let actionRowHtml = '';
        let extraBodyHtml = '';

        if (slug === 'campfire-commons') {
            actionRowHtml = `
                <button type="button" class="eh-btn-primary" data-eh-open-campfires="1">🔥 Open Campfires</button>
                <button type="button" class="eh-btn-secondary" data-eh-open-avatar="1">👕 Customize Avatar</button>
            `;
        } else if (slug === 'sports-fest-grounds') {
            this.openSportsFestHub({ tab: 'sports' });
            return;
        } else if (slug === 'summit-trials') {
            actionRowHtml = `
                <button type="button" class="eh-btn-primary" data-eh-open-summit="1">⛰️ Launch Summit Trials</button>
            `;
        } else if (slug === 'builders-bay') {
            actionRowHtml = `
                <button type="button" class="eh-btn-primary" data-eh-open-public-coop="1">⚓ Launch 2–4P Builders Co-Op</button>
            `;
        } else if (slug === 'adventure-values-cove') {
            actionRowHtml = `
                <button type="button" class="eh-btn-primary" data-eh-open-world-loop="1">🧭 Open Today’s Values &amp; Quests</button>
            `;
        } else if (slug === 'torchbearers-live-stage') {
            void this.openLiveStageModal();
            return;
        }

        this.sheetEl.innerHTML = `
            <div class="eh-sheet eh-sheet--mirror eh-public-modal kpub-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(place.name)}">
                <div class="eh-sheet__head">
                    <div>
                        <span class="eh-eyebrow">Koinonia Open-World District</span>
                        <h3>${escapeHtml(place.icon || '🏝️')} ${escapeHtml(place.name)}</h3>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body" data-scrollable="1">
                    <p class="eh-place-desc">${escapeHtml(place.description || '')}</p>
                    ${extraBodyHtml}
                    <div class="eh-place-tip">${escapeHtml(place.unlockHint || '')}</div>
                    <div class="eh-public-modal-actions">${actionRowHtml}</div>
                </div>
            </div>
        `;
    },

    async openSportsFestGame(sportSlug = 'penalty-kick') {
        let sfApi = (typeof window !== 'undefined' && window.KoinoniaSportsFest && typeof window.KoinoniaSportsFest.open === 'function')
            ? window.KoinoniaSportsFest
            : null;
        if (!sfApi) {
            try {
                const mod = await import('./koinonia-sports-fest.js?v=234');
                sfApi = (mod && (mod.default || mod.KoinoniaSportsFest))
                    || (typeof window !== 'undefined' ? window.KoinoniaSportsFest : null);
            } catch (_err) {
                sfApi = null;
            }
        }
        if (!sfApi || typeof sfApi.open !== 'function') {
            this.showToast('⚠️ Sports Fest 3D Stadium could not load right now. Please refresh and try again.');
            return;
        }
        this.closeSheet();
        this.stopLoop();
        const activeAvatar = this.getActivePlayerAvatarConfig();
        const displayName = this.getLocalPlayerDisplayName();
        sfApi.open({
            sportSlug,
            graphicsMode: (this.uiPrefs && this.uiPrefs.graphicsMode) || 'standard',
            avatar: activeAvatar,
            avatarConfig: activeAvatar,
            displayName,
            muted: Boolean(this.audio && this.audio.muted),
            actorMode: (this.publicModeState && this.publicModeState.actorMode) || 'member',
            showPingBadge: Boolean(this.canSubmitTesterNote() || this.canViewOnlineRoster()),
            openLobbyFirst: true,
            onSportCompleted: (result) => {
                if (result && result.communityGoal && this.publicModeState && this.publicModeState.worldLoop) {
                    this.publicModeState.worldLoop.communityGoal = result.communityGoal;
                    this.syncSanctuaryMirrorVisuals();
                    this.renderHUD();
                }
                if (this.publicModeState && typeof this.publicModeState.onPublicGameCompleted === 'function') {
                    this.publicModeState.onPublicGameCompleted({ gamesCompleted: 1 });
                }
            },
            onClose: () => {
                if (!this.isOpenFlag) return;
                this.startLoop();
                if (this.isPublicWorldMode()) {
                    void this.fetchPublicWorldLoop();
                }
                this.openSportsFestHub({ tab: 'sports' });
            }
        });
    },

    formatLiveStageCountdown(totalSec) {
        const s = Math.max(0, Math.floor(Number(totalSec) || 0));
        if (s <= 0) return 'Happening Soon!';
        const d = Math.floor(s / 86400);
        const h = Math.floor((s % 86400) / 3600);
        const m = Math.floor((s % 3600) / 60);
        return `${d}d ${h}h ${m}m`;
    },

    async fetchLiveStageData() {
        try {
            const res = await fetch('/api/koinonia/public/live-stage', {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = res.ok ? await res.json().catch(() => null) : null;
            if (data && data.ok) {
                if (!this.publicModeState) this.publicModeState = {};
                this.publicModeState.liveStage = {
                    ...data,
                    fetchedAtMs: Date.now()
                };
                if (data.hasUpcomingEvents && data.featuredEvent) {
                    this.publicModeState.featuredEvent = data.featuredEvent;
                }
                this.syncSanctuaryMirrorVisuals();
                return this.publicModeState.liveStage;
            }
        } catch (_err) {}
        return (this.publicModeState && this.publicModeState.liveStage) || null;
    },

    async openLiveStageModal() {
        if (!this.sheetEl) return;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;
        const stageData = await this.fetchLiveStageData();
        this.renderLiveStageModal(stageData);
    },

    renderLiveStageModal(stageData) {
        if (!this.sheetEl) return;
        if (this.liveStageCountdownTimer) {
            clearInterval(this.liveStageCountdownTimer);
            this.liveStageCountdownTimer = null;
        }
        const data = stageData || (this.publicModeState && this.publicModeState.liveStage) || {
            hasUpcomingEvents: false,
            featuredEvent: {
                id: null,
                title: 'Weekly Torchbearers Gathering · Cebu City',
                eventDate: '',
                eventTime: 'Saturdays · 3:00 PM',
                locationLabel: 'Fire of God Ministries · Cebu City',
                categoryTag: 'Weekly Gathering',
                descriptionShort: 'Fun group games, acoustic music, snacks, and real friendships — friendly for newcomers with zero pressure.',
                countdownSeconds: 0,
                isFallback: true
            },
            events: []
        };
        const feat = data.featuredEvent || {};
        const events = Array.isArray(data.events) ? data.events : [];
        const isGuest = Boolean(this.publicModeState && this.publicModeState.actorMode === 'guest');
        const elapsedSinceFetch = data.fetchedAtMs ? Math.floor((Date.now() - data.fetchedAtMs) / 1000) : 0;
        const remainSec = Math.max(0, (Number(feat.countdownSeconds) || 0) - elapsedSinceFetch);

        const joinHref = feat.id
            ? `/play/join?return=/play&event=${encodeURIComponent(String(feat.id))}`
            : '/play/join?return=/play';

        let ctaHtml = '';
        if (isGuest) {
            ctaHtml = `
                <div class="eh-live-optional-cta">
                    <a href="${escapeHtml(joinHref)}" class="eh-btn-primary eh-btn-full" style="text-decoration:none;text-align:center;">🌱 Interested? Learn How to Join &amp; Save Progress (Optional)</a>
                    <small class="eh-live-optional-note">Free · Optional · Bring a friend or parent</small>
                </div>
            `;
        } else if (feat.id) {
            ctaHtml = feat.isPreRegistered
                ? `<div class="eh-live-stage-rsvp-row">
                       <span class="eh-mirror-pill eh-mirror-pill--verified">✓ Pre-Registered</span>
                       <button type="button" class="eh-btn-primary" data-eh-portal-jump="events">🎟️ View My Check-In QR</button>
                   </div>`
                : `<div class="eh-live-stage-rsvp-row">
                       <button type="button" class="eh-btn-primary" data-eh-live-stage-rsvp="${Number(feat.id)}">📅 Optional Pre-Register</button>
                       <button type="button" class="eh-btn-secondary" data-eh-portal-jump="events">View Check-In QR</button>
                   </div>`;
        } else {
            ctaHtml = `<button type="button" class="eh-btn-primary" data-eh-portal-jump="events">📅 View Upcoming Gatherings &amp; Check-In QR</button>`;
        }

        const scheduleRowsHtml = events.length > 1
            ? `<div class="eh-section-stack">
                   <h4>📅 More Upcoming Gatherings</h4>
                   ${events.slice(1).map((ev) => `
                       <div class="eh-place-event-card">
                           <div class="eh-place-event-card__head">
                               <strong>${escapeHtml(ev.title)}</strong>
                               <span class="eh-mirror-pill">${escapeHtml(ev.categoryTag || 'Gathering')}</span>
                           </div>
                           <div class="eh-place-event-card__meta">${escapeHtml(ev.eventDate || 'Upcoming')} · ${escapeHtml(ev.eventTime || '')} · ${escapeHtml(ev.locationLabel || '')}</div>
                       </div>
                   `).join('')}
               </div>`
            : '';

        this.sheetEl.innerHTML = `
            <div class="eh-sheet eh-sheet--mirror eh-public-modal kpub-modal" data-eh-live-stage-modal="1" role="dialog" aria-modal="true" aria-label="Torchbearers Live Stage">
                <div class="eh-sheet__head">
                    <div>
                        <div class="kst-head-nav"><button type="button" class="kst-back-link" data-eh-open-public-play="1" data-eh-livestage-back-hub="1">← Play Hub</button><span class="eh-eyebrow">Torchbearers Live Stage · Real-Life Community</span></div>
                        <h3>🎤 Meet Torchbearers Youth</h3>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body" data-scrollable="1">
                    <p class="eh-live-intro">Many Koinonia players also hang out together in real life with Torchbearers Youth. Curious what we’re about? Look around at your own pace — no pressure.</p>

                    <div class="eh-live-about-card" data-eh-about-torchbearers="1">
                        <div class="eh-live-about-card__head">
                            <h4>🌱 About Torchbearers &amp; Parent Info</h4>
                            <span class="eh-mirror-pill eh-mirror-pill--verified">Safe · Youth-First</span>
                        </div>
                        <div class="eh-live-about-item">
                            <strong>Who We Are</strong>
                            <p><strong>Torchbearers Youth</strong> is the youth ministry of <strong>Fire of God Ministries</strong> — a positive <strong>Catholic Charismatic youth community</strong> in Cebu City, Philippines &amp; partner communities, built around genuine friendships, teamwork, music, sports, service, and joyful faith.</p>
                            <p style="margin-top:8px;">Want to see our community photos, gatherings, and updates? <a href="https://www.facebook.com/fireofgodministriesccc" target="_blank" rel="noopener noreferrer" class="eh-live-fb-link">Visit Fire of God Ministries on Facebook →</a></p>
                        </div>
                        <div class="eh-live-about-item">
                            <strong>What Happens at Gatherings</strong>
                            <p>Fun group games, acoustic/live music, snacks, honest conversations, and mentored small groups — friendly for newcomers and zero pressure to speak or join anything right away.</p>
                        </div>
                        <div class="eh-live-about-item">
                            <strong>For Parents &amp; Guardians</strong>
                            <p>Supervised community gatherings, safe youth-first standards (no stranger free-text chat online, approved community companions in Campfires), and parents/guardians are always welcome to visit or ask questions.</p>
                        </div>
                    </div>

                    <div class="eh-live-stage-hero">
                        <div class="eh-live-stage-hero__top">
                            <span class="eh-mirror-pill eh-mirror-pill--gold">${escapeHtml(feat.categoryTag || 'Upcoming Gathering')}</span>
                            ${remainSec > 0 ? `<span class="eh-live-stage-countdown" data-eh-live-countdown="1">⏳ ${escapeHtml(this.formatLiveStageCountdown(remainSec))}</span>` : ''}
                        </div>
                        <h4 style="margin:8px 0 4px;">${escapeHtml(feat.title || 'Torchbearers Gathering')}</h4>
                        <p class="eh-place-desc" style="margin:4px 0 8px;">${escapeHtml(feat.descriptionShort || '')}</p>
                        <div class="eh-place-event-card__meta">📅 ${escapeHtml(feat.eventDate || 'Weekly')} · 🕒 ${escapeHtml(feat.eventTime || '3:00 PM')} · 📍 ${escapeHtml(feat.locationLabel || 'Cebu City')}</div>
                    </div>

                    <div class="eh-public-modal-actions">${ctaHtml}</div>
                    ${scheduleRowsHtml}
                    <div class="eh-blessings-note">💛 Explore online or visit in person whenever you’re ready — everyone is welcome, with zero obligation.</div>
                </div>
            </div>
        `;

        if (remainSec > 0) {
            const baseEndMs = Date.now() + remainSec * 1000;
            this.liveStageCountdownTimer = setInterval(() => {
                if (!this.sheetEl || this.sheetEl.hidden) {
                    clearInterval(this.liveStageCountdownTimer);
                    this.liveStageCountdownTimer = null;
                    return;
                }
                const el = this.sheetEl.querySelector('[data-eh-live-countdown]');
                if (el) {
                    const left = Math.max(0, Math.floor((baseEndMs - Date.now()) / 1000));
                    el.textContent = `⏳ ${this.formatLiveStageCountdown(left)}`;
                }
            }, 30000);
        }
    },

    async preRegisterLiveStageEvent(eventId) {
        const id = Number(eventId);
        if (!Number.isInteger(id) || id <= 0) return;
        try {
            const res = await fetch(`/api/koinonia/public/live-stage/${id}/preregister`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({})
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.showToast('🎟️ You’re pre-registered! Your Check-In QR Pass is ready in the Portal.');
                await this.openLiveStageModal();
            } else {
                this.showToast((data && data.error) || 'Could not complete pre-registration right now.');
            }
        } catch (_err) {
            this.showToast('Unable to reach server right now.');
        }
    },

    async openPublicBuildersCoopModal(prefillJoinCode = '', extraOpts = {}) {
        let buildersApi = (typeof window !== 'undefined' && window.KoinoniaBuildersBay && typeof window.KoinoniaBuildersBay.open === 'function')
            ? window.KoinoniaBuildersBay
            : null;
        if (!buildersApi) {
            try {
                const mod = await import('./koinonia-builders-bay.js?v=234');
                buildersApi = (mod && (mod.default || mod.KoinoniaBuildersBay))
                    || (typeof window !== 'undefined' ? window.KoinoniaBuildersBay : null);
            } catch (_err) {
                buildersApi = null;
            }
        }
        if (!buildersApi || typeof buildersApi.open !== 'function') {
            this.showToast('⚠️ Builders Bay 3D could not load right now. Please refresh and try again.');
            return;
        }
        this.closeSheet();
        this.stopLoop();
        const activeAvatar = this.getActivePlayerAvatarConfig();
        const displayName = this.getLocalPlayerDisplayName();
        buildersApi.open({
            onReturnPlayHub: () => { if (this.isOpenFlag) this.openPublicPlayHub(); },
            joinCode: prefillJoinCode || (this.publicModeState && this.publicModeState.joinCode) || '',
            room: extraOpts && extraOpts.room ? extraOpts.room : null,
            isHost: Boolean(extraOpts && extraOpts.isHost),
            graphicsMode: (this.uiPrefs && this.uiPrefs.graphicsMode) || 'standard',
            avatar: activeAvatar,
            avatarConfig: activeAvatar,
            displayName,
            muted: Boolean(this.audio && this.audio.muted),
            actorMode: (this.publicModeState && this.publicModeState.actorMode) || 'member',
            actorKey: this.getMyActorKey(),
            onMissionCompleted: (result) => {
                if (result && result.communityGoal && this.publicModeState && this.publicModeState.worldLoop) {
                    this.publicModeState.worldLoop.communityGoal = result.communityGoal;
                    this.syncSanctuaryMirrorVisuals();
                    this.renderHUD();
                }
                if (this.publicModeState && typeof this.publicModeState.onPublicGameCompleted === 'function') {
                    this.publicModeState.onPublicGameCompleted({ gamesCompleted: 1 });
                }
            },
            onClose: () => {
                if (!this.isOpenFlag) return;
                this.startLoop();
                if (this.isPublicWorldMode()) {
                    void this.fetchPublicWorldLoop();
                }
            }
        });
    },

    async openDawnbreakHub() {
        if (!this.sheetEl) return;
        if (!this.dawnbreakState) {
            this.dawnbreakState = { loading: false, data: null, selectedWeek: 1, selectedDay: 1, viewMode: 'map', activeTab: 'map', pulseLoading: false, pulseData: null, pulseError: '', errorMsg: '' };
        }
        this.dawnbreakState.loading = true;
        this.dawnbreakState.errorMsg = '';
        this.renderDawnbreakChapterModal();
        try {
            const res = await fetch('/api/koinonia/public/season/jan-2027-dawnbreak', { credentials: 'same-origin', cache: 'no-store' });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok) {
                this.dawnbreakState.errorMsg = (data && data.error) || 'Unable to load Season 1: Dawnbreak right now.';
            } else {
                this.dawnbreakState.data = data;
                const highest = (data.progress && Number(data.progress.highestCompletedDay)) || 0;
                const nextDay = Math.min(30, highest + 1);
                this.dawnbreakState.selectedWeek = nextDay <= 7 ? 1 : (nextDay <= 14 ? 2 : (nextDay <= 21 ? 3 : 4));
                this.dawnbreakState.selectedDay = nextDay;
                if (!this.dawnbreakState.viewMode) this.dawnbreakState.viewMode = 'map';
                if (!this.dawnbreakState.activeTab) this.dawnbreakState.activeTab = 'map';
            }
        } catch (_err) {
            this.dawnbreakState.errorMsg = 'Network error loading Season 1: Dawnbreak.';
        } finally {
            this.dawnbreakState.loading = false;
            this.renderDawnbreakChapterModal();
        }
        void this.loadDawnbreakPulseSummary();
    },

    async loadDawnbreakPulseSummary() {
        if (!this.dawnbreakState) {
            this.dawnbreakState = { loading: false, data: null, selectedWeek: 1, selectedDay: 1, viewMode: 'map', activeTab: 'pulse', pulseLoading: false, pulseData: null, pulseError: '', errorMsg: '' };
        }
        this.dawnbreakState.pulseLoading = true;
        this.dawnbreakState.pulseError = '';
        if (this.dawnbreakState.activeTab === 'pulse') {
            this.renderDawnbreakChapterModal();
        }
        try {
            const res = await fetch('/api/koinonia/public/season/jan-2027-dawnbreak/pulse/summary', { credentials: 'same-origin', cache: 'no-store' });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok) {
                this.dawnbreakState.pulseError = (data && data.error) || 'Sign in or enter as a guest to track your Community Pulse history.';
            } else {
                this.dawnbreakState.pulseData = data;
            }
        } catch (_err) {
            this.dawnbreakState.pulseError = 'Unable to load Community Pulse summary right now.';
        } finally {
            this.dawnbreakState.pulseLoading = false;
            if (this.dawnbreakState.activeTab === 'pulse') {
                this.renderDawnbreakChapterModal();
            }
        }
    },

    buildDawnbreakPulsePanelHtml(pulseData, loading = false, errorMsg = '') {
        if (loading && !pulseData) {
            return `<div class="eh-db-pulse-panel" data-eh-db-pulse-panel="1"><p class="eh-chapter-card__sub">Loading your Community Pulse scores, weekly recaps &amp; leaderboard…</p></div>`;
        }
        if (!pulseData) {
            return `<div class="eh-db-pulse-panel" data-eh-db-pulse-panel="1"><div class="eh-blessings-note">📊 ${escapeHtml(errorMsg || 'Play any Dawnbreak day and answer the Survey Says prompts to start your Community Pulse history!')}</div></div>`;
        }
        const grand = pulseData.grandSummary || { totalPoints: 0, maxPoints: 4500, topMatches: 0, answersCount: 0, totalQuestions: 90, daysAnswered: 0, totalDays: 30 };
        const weeks = Array.isArray(pulseData.weeklySummaries) ? pulseData.weeklySummaries : [];
        const daily = Array.isArray(pulseData.dailyHistory) ? pulseData.dailyHistory : [];
        const leaders = Array.isArray(pulseData.leaderboard) ? pulseData.leaderboard : [];
        const grandPct = Math.min(100, Math.round(((Number(grand.totalPoints) || 0) / Math.max(1, Number(grand.maxPoints) || 4500)) * 100));

        const weeksHtml = weeks.map((w) => {
            const wpct = Math.min(100, Math.round(((Number(w.totalPoints) || 0) / Math.max(1, Number(w.maxPoints) || 1050)) * 100));
            return `
                <div class="eh-db-pulse-week-card" data-eh-pulse-week="${Number(w.week) || 1}">
                    <div class="eh-db-pulse-week-card__head">
                        <strong>Week ${Number(w.week) || 1}: ${escapeHtml(w.act || '')}</strong>
                        <span>${Number(w.totalPoints) || 0} / ${Number(w.maxPoints) || 0} pts</span>
                    </div>
                    <div class="eh-db-pulse-bar"><div class="eh-db-pulse-bar__fill" style="width:${wpct}%"></div></div>
                    <div class="eh-db-pulse-week-card__meta">
                        <span>Days ${Number(w.dayStart) || 1}–${Number(w.dayEnd) || 7} · ${Number(w.daysAnswered) || 0}/${Number(w.totalDays) || 7} answered</span>
                        <span>🏆 ${Number(w.topMatches) || 0} #1 matches</span>
                    </div>
                </div>
            `;
        }).join('');

        const historyHtml = daily.length > 0
            ? daily.map((d) => {
                const stepsHtml = (Array.isArray(d.steps) ? d.steps : []).map((s) => {
                    const rk = Number(s.rankMatched) || 4;
                    return `
                        <div class="eh-db-pulse-step-row">
                            <div class="eh-db-pulse-step-q">Step ${(Number(s.stepIndex) || 0) + 1}: ${escapeHtml(s.question || '')}</div>
                            <div class="eh-db-pulse-step-a">
                                <span class="eh-db-pulse-rank eh-db-pulse-rank--r${rk}">#${rk}</span>
                                <span class="eh-db-pulse-pick">${escapeHtml(s.choiceLabel || '')}</span>
                                <strong class="eh-db-pulse-pts">+${Number(s.pointsEarned) || 0} pts</strong>
                            </div>
                        </div>
                    `;
                }).join('');
                return `
                    <details class="eh-db-pulse-day-fold">
                        <summary>
                            <span><strong>Day ${Number(d.day) || 1}:</strong> ${escapeHtml(d.dayTitle || '')}</span>
                            <span class="eh-db-pulse-day-pts">${Number(d.totalPoints) || 0} pts · 🏆 ${Number(d.topMatches) || 0}</span>
                        </summary>
                        <div class="eh-db-pulse-day-body">${stepsHtml}</div>
                    </details>
                `;
            }).join('')
            : `<p class="eh-db-pulse-empty">No survey answers recorded yet — complete any goal in Season 1: Dawnbreak to see your daily Survey Says log here!</p>`;

        const leaderboardHtml = leaders.length > 0
            ? leaders.map((l) => `
                <div class="eh-db-pulse-lb-row${l.isSelf ? ' is-self' : ''}">
                    <span class="eh-db-pulse-lb-rank">#${Number(l.rank) || 1}</span>
                    <span class="eh-db-pulse-lb-name">${escapeHtml(l.displayName || 'Friend')}${l.isSelf ? ' (You)' : ''}</span>
                    <span class="eh-db-pulse-lb-meta">🏆 ${Number(l.topMatches) || 0} · ${Number(l.daysAnswered) || 0}d</span>
                    <strong class="eh-db-pulse-lb-pts">${Number(l.totalPoints) || 0} pts</strong>
                </div>
            `).join('')
            : `<p class="eh-db-pulse-empty">Be the first on the crew leaderboard by answering a Dawnbreak Survey Says prompt!</p>`;

        return `
            <div class="eh-db-pulse-panel" data-eh-db-pulse-panel="1">
                <div class="eh-db-pulse-hero">
                    <div class="eh-db-pulse-hero__eyebrow">📊 SURVEY SAYS · MY COMMUNITY PULSE</div>
                    <div class="eh-db-pulse-hero__stats">
                        <div class="eh-db-pulse-stat"><strong>${Number(grand.totalPoints) || 0}</strong><small>Pulse Pts</small></div>
                        <div class="eh-db-pulse-stat"><strong>🏆 ${Number(grand.topMatches) || 0}</strong><small>#1 Top Matches</small></div>
                        <div class="eh-db-pulse-stat"><strong>${Number(grand.daysAnswered) || 0}/30</strong><small>Days Answered</small></div>
                    </div>
                    <p class="eh-db-pulse-pastoral">💛 ${escapeHtml(pulseData.pastoralNote || 'Community Survey Game — see how your crew thinks! Never a holiness score.')}</p>
                </div>

                <div class="eh-db-pulse-section">
                    <h4>📅 Weekly &amp; 30-Day Recaps</h4>
                    <div class="eh-db-pulse-weeks">${weeksHtml}</div>
                    <div class="eh-db-pulse-grand-card">
                        <div class="eh-db-pulse-week-card__head">
                            <strong>🌅 30-Day Grand Summary</strong>
                            <span>${Number(grand.totalPoints) || 0} / ${Number(grand.maxPoints) || 4500} pts (${grandPct}%)</span>
                        </div>
                        <div class="eh-db-pulse-bar"><div class="eh-db-pulse-bar__fill eh-db-pulse-bar__fill--gold" style="width:${grandPct}%"></div></div>
                        <div class="eh-db-pulse-week-card__meta">
                            <span>${Number(grand.answersCount) || 0}/${Number(grand.totalQuestions) || 90} prompts answered</span>
                            <span>🏆 ${Number(grand.topMatches) || 0} #1 Top Matches</span>
                        </div>
                    </div>
                </div>

                <div class="eh-db-pulse-section">
                    <h4>🗂️ Daily Answer History</h4>
                    <div class="eh-db-pulse-history">${historyHtml}</div>
                </div>

                <div class="eh-db-pulse-section">
                    <h4>🏅 Community Pulse Leaderboard (Top 15)</h4>
                    <div class="eh-db-pulse-leaderboard">${leaderboardHtml}</div>
                    <small class="eh-db-pulse-privacy-note">🔒 Honors Matthew 6 Incognito Mode — safe crew nicknames only, zero personal info.</small>
                </div>
            </div>
        `;
    },

    buildDawnbreakOverworldMapHtml(data, selectedDayNum) {
        const days = Array.isArray(data && data.days) ? data.days : [];
        const dayByNum = Object.create(null);
        for (let i = 0; i < days.length; i += 1) dayByNum[days[i].day] = days[i];
        const highest = (data && data.progress && Number(data.progress.highestCompletedDay)) || 0;
        const currentNextDay = Math.min(30, highest + 1);
        const st = this.dawnbreakState || {};
        const focusedRegion = st.focusedRegion || null;
        const focusedDay = Number(st.focusedDay) || null;

        const REGIONS = [
            { key: "harbor_port", icon: "\u2693", label: "Harbor Port", weekTag: "Wk 1", viewBox: "185 205 260 190", days: [1, 2, 3, 4, 5, 6] },
            { key: "open_sea_voyage", icon: "\u26F5", label: "Sea Channel", weekTag: "Wk 2", viewBox: "375 185 265 205", days: [7, 11, 12, 13, 14] },
            { key: "mountain_ridge", icon: "\u26F0\uFE0F", label: "Highland Ridge", weekTag: "Wk 2-3", viewBox: "40 25 275 215", days: [8, 9, 10, 15, 16, 17, 18, 21] },
            { key: "coral_lagoon", icon: "\u{1FAB8}", label: "Coral Lagoon", weekTag: "Wk 3-4", viewBox: "25 245 245 195", days: [19, 20, 22, 23, 24, 25] },
            { key: "spire_terraces", icon: "\u{1F305}", label: "Sunspire Town", weekTag: "Wk 4", viewBox: "310 15 290 195", days: [26, 27, 28, 29, 30] }
        ];
        const NODE_POS = {
            1: [256, 312], 2: [294, 336], 3: [338, 332], 4: [364, 298], 5: [332, 266], 6: [284, 274],
            7: [426, 304], 11: [472, 336], 12: [528, 322], 13: [576, 276], 14: [552, 226],
            8: [212, 198], 9: [152, 184], 10: [204, 150], 15: [128, 138], 16: [184, 108], 17: [110, 94], 18: [164, 68], 21: [232, 82],
            19: [176, 290], 20: [122, 314], 22: [80, 356], 23: [132, 386], 24: [186, 376], 25: [218, 340],
            26: [368, 160], 27: [420, 134], 28: [478, 124], 29: [524, 92], 30: [460, 62]
        };

        const activeRegionObj = focusedRegion ? REGIONS.find((r) => r.key === focusedRegion) || null : null;
        const focusedDayPos = focusedDay && NODE_POS[focusedDay] ? NODE_POS[focusedDay] : null;
        const focusedDayObj = focusedDay ? (dayByNum[focusedDay] || null) : null;
        const zoomLevel = (activeRegionObj && focusedDayPos) ? 3 : (activeRegionObj ? 2 : 1);
        const isZoomed = zoomLevel >= 2;

        let activeViewBox = "0 0 640 460";
        if (zoomLevel === 3 && focusedDayPos) {
            const vw = 166;
            const vh = 120;
            const vx = Math.max(0, Math.min(640 - vw, Math.round(focusedDayPos[0] - vw / 2)));
            const vy = Math.max(0, Math.min(460 - vh, Math.round(focusedDayPos[1] - vh / 2)));
            activeViewBox = vx + " " + vy + " " + vw + " " + vh;
        } else if (zoomLevel === 2 && activeRegionObj) {
            activeViewBox = activeRegionObj.viewBox;
        }

        const routePts = (nums) => nums.map((n) => (NODE_POS[n] ? NODE_POS[n][0] + "," + NODE_POS[n][1] : "")).filter(Boolean).join(" ");
        const nodesSvg = [];
        for (let dayNum = 1; dayNum <= 30; dayNum += 1) {
            const pos = NODE_POS[dayNum];
            if (!pos) continue;
            const d = dayByNum[dayNum] || { day: dayNum, completed: false, unlocked: false, mode: "solo", title: "Day " + dayNum, region: "harbor_port" };
            const isSelected = Number(selectedDayNum) === dayNum;
            const isFocusedDay = zoomLevel === 3 && focusedDay === dayNum;
            const isCurrent = d.unlocked && !d.completed && dayNum === currentNextDay;
            const inFocus = zoomLevel === 1 || (zoomLevel === 2 && activeRegionObj && activeRegionObj.days.includes(dayNum)) || isFocusedDay;
            let fill = "#475569";
            let stroke = "#94A3B8";
            let stateClass = "is-locked";
            if (d.completed) { fill = "#059669"; stroke = "#FDE68A"; stateClass = "is-done"; }
            else if (isCurrent) { fill = "#D97706"; stroke = "#FEF08A"; stateClass = "is-current"; }
            else if (d.unlocked) { fill = "#0284C7"; stroke = "#E0F2FE"; stateClass = "is-unlocked"; }
            const r = d.mode === 'coop' ? 15 : 13.5;
            const shortTitle = String(d.title || "").length > 20 ? String(d.title).slice(0, 19) + "\u2026" : String(d.title || "");
            let captionSvg = "";
            if (isFocusedDay) {
                const actionLabel = d.unlocked ? (d.completed ? "\u25B6 TAP TO REPLAY DAY " + dayNum : "\u25B6 TAP TO PLAY DAY " + dayNum) : "\u{1F512} DAY " + dayNum + " LOCKED";
                const pillFill = d.unlocked ? "#D97706" : "#475569";
                captionSvg = `<circle cx="${pos[0]}" cy="${pos[1]}" r="${r + 7}" fill="rgba(245,158,11,0.10)" stroke="#FDE047" stroke-width="2.2" stroke-dasharray="4 3" style="cursor:pointer;"></circle>`
                    + `<rect x="${pos[0] - 58}" y="${pos[1] - r - 18}" width="116" height="14" rx="6" fill="rgba(24,18,14,0.92)" stroke="rgba(253,230,138,0.65)" stroke-width="0.9" pointer-events="none"></rect>`
                    + `<text x="${pos[0]}" y="${pos[1] - r - 8.5}" text-anchor="middle" fill="#FFFBEB" font-size="7.2" font-weight="800" pointer-events="none">${escapeHtml(shortTitle)}</text>`
                    + `<rect x="${pos[0] - 52}" y="${pos[1] + r + 4}" width="104" height="15" rx="7.5" fill="${pillFill}" stroke="#FEF08A" stroke-width="1" style="cursor:pointer;"></rect>`
                    + `<text x="${pos[0]}" y="${pos[1] + r + 14}" text-anchor="middle" fill="#FFFFFF" font-size="6.8" font-weight="900" pointer-events="none">${actionLabel}</text>`;
            } else if (zoomLevel === 2 && inFocus) {
                captionSvg = `<rect x="${pos[0] - 42}" y="${pos[1] + r + 3}" width="84" height="13" rx="5" fill="rgba(24,18,14,0.86)" stroke="rgba(253,230,138,0.45)" stroke-width="0.7" pointer-events="none"></rect>`
                    + `<text x="${pos[0]}" y="${pos[1] + r + 12}" text-anchor="middle" fill="#FFFBEB" font-size="7" font-weight="700" pointer-events="none">${escapeHtml(shortTitle)}</text>`;
            }
            nodesSvg.push(`<g class="eh-db-map-node ${stateClass}${isSelected ? " is-selected" : ""}${isFocusedDay ? " is-day-focused" : ""}" data-eh-dawnbreak-select-day="${dayNum}" data-eh-db-node-region="${escapeHtml(d.region || "harbor_port")}" opacity="${inFocus ? "1" : (zoomLevel === 3 ? "0.22" : "0.28")}" role="button" tabindex="0" aria-label="Day ${dayNum}: ${escapeHtml(d.title || "")}">${isCurrent ? `<circle class="eh-db-node-pulse" cx="${pos[0]}" cy="${pos[1]}" r="${r + 5}" fill="none" stroke="#FDE047" stroke-width="2.2"></circle>` : ""}<circle class="eh-db-node-ring" cx="${pos[0]}" cy="${pos[1]}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${isSelected || isFocusedDay ? "3" : "1.8"}"></circle><text x="${pos[0]}" y="${pos[1] + 4}" text-anchor="middle" fill="#FFFFFF" font-size="${isFocusedDay ? "11.5" : "9.5"}" font-weight="800" pointer-events="none">${dayNum}</text>${captionSvg}</g>`);
        }

        const regionChipsHtml = REGIONS.map((reg) => {
            const doneInReg = reg.days.filter((dn) => dayByNum[dn] && dayByNum[dn].completed).length;
            const isAct = focusedRegion === reg.key;
            return `<button type="button" class="eh-db-reg-chip${isAct ? " is-active" : ""}" data-eh-dawnbreak-region="${reg.key}">${reg.icon} ${escapeHtml(reg.label)} <span>${doneInReg}/${reg.days.length}</span></button>`;
        }).join("");

        let mapNavBarHtml = `<div class="eh-db-map-nav-bar" data-eh-db-zoom-level="1"><span class="eh-db-zoom-title">\u{1F9ED} Step 1 of 3 \u00B7 Tap any Region to zoom in</span></div>`;
        if (zoomLevel === 2 && activeRegionObj) {
            mapNavBarHtml = `<div class="eh-db-map-nav-bar" data-eh-db-zoom-level="2"><button type="button" class="eh-db-zoom-back-btn" data-eh-dawnbreak-zoom-out="1">\u2190 Full Map</button><span class="eh-db-zoom-title">${activeRegionObj.icon} ${escapeHtml(activeRegionObj.label)} \u00B7 Tap a Day to zoom closer</span></div>`;
        } else if (zoomLevel === 3 && activeRegionObj && focusedDayObj) {
            mapNavBarHtml = `<div class="eh-db-map-nav-bar" data-eh-db-zoom-level="3"><div class="eh-db-zoom-crumbs"><button type="button" class="eh-db-zoom-back-btn" data-eh-dawnbreak-zoom-out="1">\u2190 Full Map</button><button type="button" class="eh-db-zoom-back-btn" data-eh-dawnbreak-region="${activeRegionObj.key}">\u2190 ${escapeHtml(activeRegionObj.label)}</button></div><span class="eh-db-zoom-title">Day ${focusedDay}: ${focusedDayObj.unlocked ? "Tap Day " + focusedDay + " to Play!" : "Locked"}</span></div>`;
        }

        return `
            <div class="eh-db-reg-strip" role="tablist" aria-label="Zoom to Region">
                <button type="button" class="eh-db-reg-chip${!isZoomed ? " is-active" : ""}" data-eh-dawnbreak-zoom-out="1">\u{1F5FA}\uFE0F All</button>
                ${regionChipsHtml}
            </div>
            ${mapNavBarHtml}
            <div class="eh-db-overworld-wrap kdb-map-canvas kdb-overworld-map${isZoomed ? " is-zoomed" : ""}${zoomLevel === 3 ? " is-day-zoomed" : ""}" data-eh-db-overworld="1" data-eh-db-zoom="${zoomLevel}">
                <svg class="eh-db-overworld-svg" width="100%" height="100%" viewBox="${activeViewBox}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Dawnbreak 30-Day Archipelago Overworld Map">
                    <defs>
                        <linearGradient id="dbSeaGrad" x1="0" y1="0" x2="0.4" y2="1">
                            <stop offset="0%" stop-color="#0C243B"></stop>
                            <stop offset="50%" stop-color="#123A58"></stop>
                            <stop offset="100%" stop-color="#0E4B5A"></stop>
                        </linearGradient>
                        <radialGradient id="dbReefGlow" cx="50%" cy="50%" r="50%">
                            <stop offset="0%" stop-color="#2DD4BF" stop-opacity="0.58"></stop>
                            <stop offset="65%" stop-color="#0D9488" stop-opacity="0.22"></stop>
                            <stop offset="100%" stop-color="#0E4B5A" stop-opacity="0"></stop>
                        </radialGradient>
                        <pattern id="dbChartGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(254,243,199,0.06)" stroke-width="0.8"></path>
                        </pattern>
                        <filter id="dbLandShadow" x="-10%" y="-10%" width="120%" height="120%">
                            <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#04101C" flood-opacity="0.55"></feDropShadow>
                        </filter>
                    </defs>
                    <rect x="0" y="0" width="640" height="460" fill="url(#dbSeaGrad)"></rect>
                    <rect x="0" y="0" width="640" height="460" fill="url(#dbChartGrid)"></rect>
                    <path d="M22,228 Q160,210 310,232 T620,214" fill="none" stroke="rgba(186,230,253,0.09)" stroke-width="1.2"></path>
                    <path d="M18,424 Q200,404 390,428 T624,408" fill="none" stroke="rgba(186,230,253,0.09)" stroke-width="1.2"></path>
                    <g opacity="0.85">
                        <circle cx="598" cy="48" r="22" fill="rgba(24,18,14,0.62)" stroke="rgba(253,230,138,0.55)" stroke-width="1.2"></circle>
                        <circle cx="598" cy="48" r="16" fill="none" stroke="rgba(253,230,138,0.22)" stroke-width="0.8" stroke-dasharray="2 3"></circle>
                        <polygon points="598,32 602,48 598,44 594,48" fill="#F59E0B"></polygon>
                        <polygon points="598,64 602,48 598,52 594,48" fill="#CBD5E1" opacity="0.7"></polygon>
                        <text x="598" y="23" text-anchor="middle" fill="#FEF3C7" font-size="8.5" font-weight="800">N</text>
                    </g>

                    <!-- REGION 4: Crystal Coral Reef Lagoon (SW) -->
                    <g class="eh-db-region-hit" data-eh-dawnbreak-region="coral_lagoon" role="button" tabindex="0" aria-label="Zoom to Coral Lagoon">
                        <ellipse cx="148" cy="346" rx="108" ry="68" fill="url(#dbReefGlow)"></ellipse>
                        <path d="M58,348 L74,306 L114,276 L176,272 L222,298 L236,342 L212,388 L156,412 L94,404 L58,374 Z" fill="#134E4A" fill-opacity="0.78" stroke="#5EEAD4" stroke-width="2" filter="url(#dbLandShadow)"></path>
                        <path d="M84,344 L106,304 L164,296 L204,322 L198,366 L152,388 L100,378 Z" fill="#0F766E" fill-opacity="0.65" stroke="#99F6E4" stroke-width="1" stroke-dasharray="3 3"></path>
                        <rect x="64" y="416" width="144" height="19" rx="9" fill="rgba(24,18,14,0.8)" stroke="rgba(94,234,212,0.5)" stroke-width="1"></rect>
                        <text x="136" y="429" text-anchor="middle" fill="#CCFBF1" font-size="9.5" font-weight="800">\u{1FAB8} CORAL LAGOON \u00B7 WK 3-4</text>
                    </g>

                    <!-- REGION 3: Highland Switchback Ridge (NW) -->
                    <g class="eh-db-region-hit" data-eh-dawnbreak-region="mountain_ridge" role="button" tabindex="0" aria-label="Zoom to Highland Ridge">
                        <path d="M68,166 L82,102 L126,56 L192,46 L252,66 L278,122 L262,188 L216,224 L138,224 L84,202 Z" fill="#14532D" stroke="#D6C7B5" stroke-width="2.2" filter="url(#dbLandShadow)"></path>
                        <path d="M96,156 L112,104 L162,72 L226,82 L248,136 L220,186 L146,196 Z" fill="#166534" stroke="rgba(187,247,208,0.35)" stroke-width="1.2"></path>
                        <path d="M124,142 L154,94 L208,104 L216,152 L162,168 Z" fill="#15803D" stroke="rgba(254,243,199,0.28)" stroke-width="1"></path>
                        <polygon points="150,92 172,58 194,92" fill="#334155" stroke="#CBD5E1" stroke-width="1"></polygon>
                        <polygon points="164,72 172,58 180,72" fill="#F8FAFC"></polygon>
                        <rect x="82" y="20" width="166" height="19" rx="9" fill="rgba(24,18,14,0.8)" stroke="rgba(134,239,172,0.5)" stroke-width="1"></rect>
                        <text x="165" y="33" text-anchor="middle" fill="#DCFCE7" font-size="9.5" font-weight="800">\u26F0\uFE0F HIGHLAND RIDGE \u00B7 WK 2-3</text>
                    </g>

                    <!-- REGION 1: Harbor Port & Docks (Center Hub) -->
                    <g class="eh-db-region-hit" data-eh-dawnbreak-region="harbor_port" role="button" tabindex="0" aria-label="Zoom to Harbor Port">
                        <path d="M232,272 L280,248 L362,250 L392,286 L384,344 L334,364 L256,356 L226,316 Z" fill="#C29B6B" stroke="#FEF3C7" stroke-width="2" filter="url(#dbLandShadow)"></path>
                        <path d="M244,278 L286,258 L354,260 L376,292 L368,334 L326,350 L264,344 L240,312 Z" fill="#3F6212" stroke="rgba(254,243,199,0.45)" stroke-width="1.2"></path>
                        <rect x="358" y="302" width="46" height="13" rx="3" fill="#78350F" stroke="#FDE68A" stroke-width="1.2"></rect>
                        <rect x="382" y="280" width="11" height="35" rx="2" fill="#92400E" stroke="#FDE68A" stroke-width="1"></rect>
                        <rect x="236" y="370" width="150" height="19" rx="9" fill="rgba(24,18,14,0.85)" stroke="rgba(251,191,36,0.75)" stroke-width="1.1"></rect>
                        <text x="311" y="383" text-anchor="middle" fill="#FEF3C7" font-size="9.5" font-weight="800">\u2693 HARBOR PORT \u00B7 WK 1</text>
                    </g>

                    <!-- REGION 2: Open Sea & Lighthouse Channel (East/SE) -->
                    <g class="eh-db-region-hit" data-eh-dawnbreak-region="open_sea_voyage" role="button" tabindex="0" aria-label="Zoom to Sea Channel">
                        <path d="M406,298 L452,244 L538,204 L604,220 L616,286 L576,354 L494,370 L422,342 Z" fill="rgba(14,116,144,0.34)" stroke="#7DD3FC" stroke-width="1.5" stroke-dasharray="5 4"></path>
                        <polygon points="532,226 558,208 584,224 574,248 538,246" fill="#94A3B8" stroke="#FEF08A" stroke-width="1.6" filter="url(#dbLandShadow)"></polygon>
                        <polygon points="484,322 504,312 518,330 494,342" fill="#475569" stroke="#CBD5E1" stroke-width="1.1"></polygon>
                        <path d="M556,222 L614,194 L614,244 Z" fill="rgba(254,240,138,0.16)"></path>
                        <rect x="424" y="374" width="166" height="19" rx="9" fill="rgba(24,18,14,0.8)" stroke="rgba(125,211,252,0.55)" stroke-width="1"></rect>
                        <text x="507" y="387" text-anchor="middle" fill="#E0F2FE" font-size="9.5" font-weight="800">\u26F5 SEA CHANNEL \u00B7 WK 2</text>
                    </g>

                    <!-- REGION 5: Sunspire Terraced Town (NE Finale) -->
                    <g class="eh-db-region-hit" data-eh-dawnbreak-region="spire_terraces" role="button" tabindex="0" aria-label="Zoom to Sunspire Town">
                        <path d="M336,154 L362,88 L434,42 L526,48 L568,94 L548,158 L478,188 L376,184 Z" fill="#9A3412" stroke="#FDE68A" stroke-width="2" filter="url(#dbLandShadow)"></path>
                        <path d="M364,148 L392,94 L456,64 L528,76 L532,138 L466,166 L388,164 Z" fill="#C2410C" stroke="rgba(254,243,199,0.45)" stroke-width="1.2"></path>
                        <path d="M402,126 L434,76 L496,74 L504,118 L452,136 Z" fill="#D97706" stroke="rgba(254,240,138,0.65)" stroke-width="1.2"></path>
                        <circle cx="460" cy="62" r="20" fill="rgba(253,224,71,0.22)"></circle>
                        <rect x="366" y="18" width="174" height="19" rx="9" fill="rgba(24,18,14,0.85)" stroke="rgba(253,224,71,0.75)" stroke-width="1.1"></rect>
                        <text x="453" y="31" text-anchor="middle" fill="#FEF3C7" font-size="9.5" font-weight="800">\u{1F305} SUNSPIRE TOWN \u00B7 WK 4</text>
                    </g>

                    <!-- Tactical Dotted Route Network -->
                    <polyline points="${routePts([1, 2, 3, 4, 5, 6, 7, 11, 12, 13, 14])}" fill="none" stroke="rgba(255,251,235,0.72)" stroke-width="2" stroke-dasharray="4 4" stroke-linecap="round"></polyline>
                    <polyline points="${routePts([6, 8, 9, 10, 15, 16, 17, 18, 21])}" fill="none" stroke="rgba(253,224,71,0.78)" stroke-width="2" stroke-dasharray="4 4" stroke-linecap="round"></polyline>
                    <polyline points="${routePts([8, 19, 20, 22, 23, 24, 25, 1])}" fill="none" stroke="rgba(153,246,228,0.78)" stroke-width="2" stroke-dasharray="4 4" stroke-linecap="round"></polyline>
                    <polyline points="${routePts([21, 26, 27, 28, 29, 30])}" fill="none" stroke="rgba(251,191,36,0.9)" stroke-width="2.4" stroke-dasharray="5 3" stroke-linecap="round"></polyline>
                    <line x1="552" y1="226" x2="478" y2="124" stroke="rgba(255,251,235,0.45)" stroke-width="1.6" stroke-dasharray="3 5"></line>

                    <!-- 30 Interactive Day Nodes -->
                    ${nodesSvg.join("")}
                </svg>
            </div>
        `;
    },

    renderDawnbreakChapterModal() {
        if (!this.sheetEl) return;
        const st = this.dawnbreakState || { loading: false, data: null, selectedWeek: 1, selectedDay: 1, viewMode: 'map', errorMsg: '' };
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;

        if (st.loading && !st.data) {
            this.sheetEl.innerHTML = `<div class="eh-sheet eh-sheet--mirror eh-public-modal kpub-modal" role="dialog" aria-modal="true" aria-label="Season 1: Dawnbreak"><div class="eh-sheet__head"><div><span class="eh-eyebrow">January 2027 · Season 1</span><h3>🌅 Dawnbreak: Harbor Crew</h3></div><button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button></div><div class="eh-sheet__body"><p class="eh-chapter-card__sub">Loading your 30-day archipelago map…</p></div></div>`;
            return;
        }

        const data = st.data;
        if (!data) {
            this.sheetEl.innerHTML = `<div class="eh-sheet eh-sheet--mirror eh-public-modal kpub-modal" role="dialog" aria-modal="true" aria-label="Season 1: Dawnbreak"><div class="eh-sheet__head"><div><span class="eh-eyebrow">January 2027 · Season 1</span><h3>🌅 Dawnbreak: Harbor Crew</h3></div><button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button></div><div class="eh-sheet__body"><div class="eh-coop-error">${escapeHtml(st.errorMsg || 'Season 1 is currently unavailable.')}</div></div></div>`;
            return;
        }

        const prog = data.progress || {};
        const completedCount = Number(prog.completedCount) || 0;
        const pct = Math.min(100, Math.round((completedCount / 30) * 100));
        const unlockedRoles = Array.isArray(prog.unlockedRoles) ? prog.unlockedRoles : ['navigator'];
        const rolesHtml = (Array.isArray(data.roles) ? data.roles : []).map((r) => {
            const has = unlockedRoles.includes(r.key);
            return `<span class="eh-db-role-badge${has ? ' is-unlocked' : ' is-locked'}">${escapeHtml(r.icon)} ${escapeHtml(r.label)}${has ? ' ✓' : ' 🔒'}</span>`;
        }).join('');

        const regions = Array.isArray(data.regions) ? data.regions : [];
        const regionByKey = Object.create(null);
        for (let i = 0; i < regions.length; i += 1) regionByKey[regions[i].key] = regions[i];

        const allDays = Array.isArray(data.days) ? data.days : [];
        const selDayNum = Math.max(1, Math.min(30, Number(st.selectedDay) || 1));
        const selectedDay = allDays.find((d) => d.day === selDayNum) || allDays[0] || null;
        const selRegion = selectedDay ? (regionByKey[selectedDay.region] || { icon: '⚓', label: 'Harbor Port & Docks' }) : { icon: '⚓', label: 'Harbor Port & Docks' };
        const viewMode = st.viewMode === 'list' ? 'list' : 'map';

        const weeks = Array.isArray(data.weeks) ? data.weeks : [];
        const selWeek = Math.max(1, Math.min(4, Number(st.selectedWeek) || 1));
        const activeWeek = weeks.find((w) => w.week === selWeek) || weeks[0] || { week: 1, act: 'Good Start, Good Crew', scriptureRef: 'Ecclesiastes 4:9', scriptureQuote: '' };
        const weekTabsHtml = weeks.map((w) => `<button type="button" class="eh-db-week-tab${w.week === selWeek ? ' is-active' : ''}" data-eh-dawnbreak-week="${w.week}">Wk ${w.week}: ${escapeHtml(w.act)}</button>`).join('');

        const weekDays = allDays.filter((d) => d.week === selWeek);
        const daysHtml = weekDays.map((d) => {
            const modeTag = d.mode === 'coop' ? '🤝 2–4P Co-Op' : (d.mode === 'reflection' ? '✨ Reflection' : '🧭 Solo');
            const stateBadge = d.completed ? '✅ Done' : (d.unlocked ? '▶ Play' : '🔒 Locked');
            const rMeta = regionByKey[d.region] || { icon: '⚓', shortLabel: 'Harbor' };
            return `<button type="button" class="eh-db-day-card${d.completed ? ' is-done' : ''}${d.mode === 'coop' ? ' is-coop' : ''}${!d.unlocked ? ' is-locked' : ''}" data-eh-launch-dawnbreak-day="${d.day}" ${d.unlocked ? '' : 'disabled'}>
                <div class="eh-db-day-card__top"><strong>Day ${d.day} · ${escapeHtml(rMeta.icon)}</strong><span>${modeTag}</span></div>
                <div class="eh-db-day-card__title">${escapeHtml(d.title)}</div>
                <div class="eh-db-day-card__foot"><small>💛 ${escapeHtml(d.characterTrait || 'Teamwork')}</small><span class="eh-db-day-card__state">${stateBadge}</span></div>
            </button>`;
        }).join('');

        const drawerHtml = selectedDay ? (() => {
            const modeLabel = selectedDay.mode === 'coop' ? '🤝 2–4P Co-Op (or Pip Bot)' : (selectedDay.mode === 'reflection' ? '✨ Solo Reflection' : '🧭 Solo Adventure');
            const playLabel = selectedDay.unlocked
                ? (selectedDay.completed ? `▶ Replay Day ${selectedDay.day}` : `▶ Play Day ${selectedDay.day}`)
                : `🔒 Day ${selectedDay.day} Locked`;
            return `
                <div class="eh-db-drawer eh-db-drawer--minimal" data-eh-db-drawer="1">
                    <div class="eh-db-drawer__top">
                        <div class="eh-db-drawer__meta">
                            <span class="eh-db-drawer__sub">${escapeHtml(selRegion.icon)} ${escapeHtml(selRegion.label)} · ${modeLabel}</span>
                            <h4 class="eh-db-drawer__title">Day ${selectedDay.day}: ${escapeHtml(selectedDay.title)}</h4>
                        </div>
                        <button type="button" class="eh-btn-primary eh-btn-sm" data-eh-launch-dawnbreak-day="${selectedDay.day}" ${selectedDay.unlocked ? '' : 'disabled'}>${playLabel}</button>
                    </div>
                    <details class="eh-db-details-fold">
                        <summary>Mission brief &amp; prompt</summary>
                        <p class="eh-db-drawer__brief">${escapeHtml(selectedDay.objectiveLabel || '')}</p>
                        <div class="eh-db-drawer__badges" style="margin-top:6px;">
                            <span class="eh-db-badge eh-db-badge--trait">💛 ${escapeHtml(selectedDay.characterTrait || 'Teamwork')}</span>
                        </div>
                        <small class="eh-db-drawer__prompt">🔥 ${escapeHtml(selectedDay.hangoutPrompt || '')}</small>
                    </details>
                </div>
            `;
        })() : '';

        const keepsake = data.keepsake || {};
        const keepsakePulse = keepsake.pulseSummary || (st.pulseData && st.pulseData.grandSummary) || null;
        const keepsakePulseLine = keepsakePulse
            ? `<div class="eh-db-keepsake__pulse">📊 30-Day Community Pulse: <strong>${Number(keepsakePulse.totalPoints) || 0} pts</strong> · 🏆 ${Number(keepsakePulse.topMatches) || 0} #1 Matches · ${Number(keepsakePulse.daysAnswered) || 0}/30 days</div>`
            : '';
        const keepsakeHtml = keepsake.unlocked
            ? `<div class="eh-db-keepsake eh-db-keepsake--unlocked">
                <div><div class="eh-db-keepsake__title">🏆 ${escapeHtml(keepsake.title)}</div><p>${escapeHtml(keepsake.scriptureLine || '')} (${escapeHtml(keepsake.scriptureRef || '')})</p>${keepsakePulseLine}</div>
                <button type="button" class="eh-btn-primary eh-btn-sm" data-eh-print-keepsake="1">🖨️ Print / Share Keepsake</button>
            </div>`
            : `<div class="eh-db-keepsake"><div class="eh-db-keepsake__title">🌅 Day-30 Dawnbreak Keepsake Card</div><small class="eh-db-keepsake__sub">Complete Day 30: Light the Sunspire to unlock your printable January Keepsake Card (${completedCount}/30 days).</small></div>`;

        const activeTab = st.activeTab === 'pulse' ? 'pulse' : 'map';
        const mainViewHtml = activeTab === 'pulse'
            ? this.buildDawnbreakPulsePanelHtml(st.pulseData, Boolean(st.pulseLoading), st.pulseError || '')
            : (viewMode === 'map'
                ? `
                    ${this.buildDawnbreakOverworldMapHtml(data, selDayNum)}
                    ${drawerHtml}
                `
                : `
                    <div class="eh-db-week-tabs">${weekTabsHtml}</div>
                    <div class="eh-db-act-banner">
                        <strong>Week ${activeWeek.week}: ${escapeHtml(activeWeek.act)} · ${escapeHtml(activeWeek.scriptureRef)}</strong>
                        <small>“${escapeHtml(activeWeek.scriptureQuote || '')}”</small>
                    </div>
                    <div class="eh-db-days-grid">${daysHtml}</div>
                `);

        this.sheetEl.innerHTML = `
            <div class="eh-sheet eh-sheet--mirror eh-public-modal kpub-modal eh-db-modal" id="ehDawnbreakModal" role="dialog" aria-modal="true" aria-label="Season 1: Dawnbreak">
                <div class="eh-sheet__head">
                    <div>
                        <div class="kst-head-nav"><button type="button" class="kst-back-link" data-eh-open-public-play="1" data-eh-dawnbreak-back-hub="1">← Play Hub</button><span class="eh-eyebrow">🌅 ${escapeHtml(data.subtitle || 'January 2027 · 30-Day Archipelago Adventure')} ${data.playtestUnlockAll ? '· 🔓 Playtest Unlock All' : ''}</span></div>
                        <h3>${escapeHtml(data.title || 'Dawnbreak: Harbor Crew')}</h3>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body eh-db-body--minimal" data-scrollable="1">
                    <div class="eh-db-main-tabs" role="tablist" aria-label="Dawnbreak Sections">
                        <button type="button" class="eh-db-main-tab${activeTab === 'map' ? ' is-active' : ''}" data-eh-dawnbreak-tab="map" role="tab" aria-selected="${activeTab === 'map' ? 'true' : 'false'}">🗺️ 30-Day Map</button>
                        <button type="button" class="eh-db-main-tab${activeTab === 'pulse' ? ' is-active' : ''}" data-eh-dawnbreak-tab="pulse" role="tab" aria-selected="${activeTab === 'pulse' ? 'true' : 'false'}">📊 Pulse &amp; History</button>
                    </div>
                    <div class="eh-db-top-strip">
                        <div class="eh-db-sky-progress eh-db-sky-progress--slim">
                            <div class="eh-db-sky-progress__head">
                                <strong>${completedCount} / 30 Days</strong>
                                <span>${pct}%</span>
                            </div>
                            <div class="eh-db-sky-bar"><div class="eh-db-sky-bar__fill" style="width:${pct}%"></div></div>
                        </div>
                        <button type="button" class="eh-db-more-toggle${st.moreOpen ? ' is-open' : ''}" data-eh-db-more-toggle="1" aria-expanded="${st.moreOpen ? 'true' : 'false'}">☰ Roles &amp; List ${st.moreOpen ? '▴' : '▾'}</button>
                    </div>
                    <div class="eh-db-more-panel" data-eh-db-more-panel="1" ${st.moreOpen ? '' : 'hidden'}>
                        <div class="eh-db-view-bar">
                            <div class="eh-db-view-toggle" role="tablist" aria-label="Overworld View Mode">
                                <button type="button" class="eh-db-view-btn${viewMode === 'map' ? ' is-active' : ''}" data-eh-dawnbreak-view="map">🗺️ Archipelago Map</button>
                                <button type="button" class="eh-db-view-btn${viewMode === 'list' ? ' is-active' : ''}" data-eh-dawnbreak-view="list">📋 List View</button>
                            </div>
                            <div class="eh-db-map-legend">
                                <span><i class="eh-db-legend-dot eh-db-legend-dot--done"></i>Done</span>
                                <span><i class="eh-db-legend-dot eh-db-legend-dot--current"></i>Next</span>
                                <span><i class="eh-db-legend-dot eh-db-legend-dot--unlocked"></i>Unlocked</span>
                                <span><i class="eh-db-legend-dot eh-db-legend-dot--locked"></i>Locked</span>
                            </div>
                        </div>
                        <div class="eh-db-roles-strip">${rolesHtml}</div>
                        ${keepsakeHtml}
                        <div class="eh-blessings-note">💛 ${escapeHtml(data.pastoralNote || 'Dawnbreak celebrates friendship, teamwork, and showing up for each other — never a holiness score.')}</div>
                    </div>
                    ${activeTab === 'map' && viewMode === 'list' ? '<button type="button" class="eh-db-back-map-btn" data-eh-dawnbreak-view="map">← Back to Archipelago Map</button>' : ''}
                    ${mainViewHtml}
                </div>
            </div>
        `;
    },

    async launchDawnbreakDay(dayNum) {
        const st = this.dawnbreakState;
        const data = st && st.data;
        const dayDef = data && Array.isArray(data.days) ? data.days.find((d) => d.day === Number(dayNum)) : null;
        if (!dayDef || !dayDef.unlocked) {
            this.showToast('🔒 Complete earlier days first to unlock this day.');
            return;
        }
        let dbApi = (typeof window !== 'undefined' && window.KoinoniaDawnbreak3D && typeof window.KoinoniaDawnbreak3D.open === 'function')
            ? window.KoinoniaDawnbreak3D
            : null;
        if (!dbApi) {
            try {
                const mod = await import('./koinonia-dawnbreak-3d.js?v=234');
                dbApi = (mod && (mod.default || mod.KoinoniaDawnbreak3D))
                    || (typeof window !== 'undefined' ? window.KoinoniaDawnbreak3D : null);
            } catch (_err) {
                dbApi = null;
            }
        }
        if (!dbApi || typeof dbApi.open !== 'function') {
            this.showToast('⚠️ Season 1: Dawnbreak 3D engine could not load. Please refresh.');
            return;
        }
        this.closeSheet();
        this.stopLoop();
        const activeAvatar = this.getActivePlayerAvatarConfig();
        const displayName = this.getLocalPlayerDisplayName();
        const unlockedRoles = (data.progress && Array.isArray(data.progress.unlockedRoles)) ? data.progress.unlockedRoles : ['navigator'];
        dbApi.open({
            dayDef,
            unlockedRoles,
            graphicsMode: (this.uiPrefs && this.uiPrefs.graphicsMode) || 'standard',
            avatar: activeAvatar,
            avatarConfig: activeAvatar,
            displayName,
            openLobbyFirst: true,
            showPingBadge: Boolean(this.canSubmitTesterNote() || this.canViewOnlineRoster()),
            onComplete: (result) => {
                if (result && result.communityGoal && this.publicModeState && this.publicModeState.worldLoop) {
                    this.publicModeState.worldLoop.communityGoal = result.communityGoal;
                    this.syncSanctuaryMirrorVisuals();
                    this.renderHUD();
                }
            },
            onClose: () => {
                if (!this.isOpenFlag) return;
                this.startLoop();
                void this.openDawnbreakHub();
            }
        });
    },

    async openCampaignsHub() {
        let campApi = (typeof window !== 'undefined' && window.KoinoniaCampaigns && typeof window.KoinoniaCampaigns.open === 'function')
            ? window.KoinoniaCampaigns
            : null;
        if (!campApi) {
            try {
                const mod = await import('./koinonia-campaigns.js?v=234');
                campApi = (mod && (mod.default || mod.KoinoniaCampaigns))
                    || (typeof window !== 'undefined' ? window.KoinoniaCampaigns : null);
            } catch (_err) {
                campApi = null;
            }
        }
        if (!campApi || typeof campApi.open !== 'function') {
            this.showToast('⚠️ Koinonia Campaigns could not load right now. Please refresh and try again.');
            return;
        }
        this.closeSheet();
        this.stopLoop();
        const activeAvatar = this.getActivePlayerAvatarConfig();
        const displayName = this.getLocalPlayerDisplayName();
        campApi.open({
            onReturnPlayHub: () => { if (this.isOpenFlag) this.openPublicPlayHub(); },
            graphicsMode: (this.uiPrefs && this.uiPrefs.graphicsMode) || 'standard',
            avatar: activeAvatar,
            avatarConfig: activeAvatar,
            displayName,
            muted: Boolean(this.audio && this.audio.muted),
            actorMode: (this.publicModeState && this.publicModeState.actorMode) || 'member',
            onChapterCompleted: (result) => {
                if (result && result.communityGoal && this.publicModeState && this.publicModeState.worldLoop) {
                    this.publicModeState.worldLoop.communityGoal = result.communityGoal;
                    this.syncSanctuaryMirrorVisuals();
                    this.renderHUD();
                }
                if (this.publicModeState && typeof this.publicModeState.onPublicGameCompleted === 'function') {
                    this.publicModeState.onPublicGameCompleted({ gamesCompleted: 1 });
                }
            },
            onClose: () => {
                if (!this.isOpenFlag) return;
                this.startLoop();
                if (this.isPublicWorldMode()) {
                    void this.fetchPublicWorldLoop();
                }
            }
        });
    },

    renderPlaceModal(place, { skipAutoFetch = false } = {}) {
        if (!this.sheetEl || !place) return;
        if (this.isPublicWorldMode()) {
            this.renderPublicDistrictModal(place);
            return;
        }
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;

        const slugLower = String(place.slug || '').trim().toLowerCase();
        const isSportsFest = slugLower === 'sports-fest-grounds';
        const isSummitDistrict = slugLower === 'summit-trials';
        const isBuildersDistrict = slugLower === 'builders-bay';
        if (isSportsFest && !skipAutoFetch) {
            void this.fetchSportsOverview({ rerenderIfOpen: true });
        }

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

        const bodyHtml = isSportsFest
            ? this.renderSportsFestModalBody(place)
            : `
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
            `;

        const footerActionsHtml = isSportsFest
            ? `
                <button type="button" class="eh-btn-primary" data-eh-launch-hoops="1">🏀 Hoops</button>
                <button type="button" class="eh-btn-primary" data-eh-launch-sport="penalty-kick">⚽ Penalty Kick</button>
                <button type="button" class="eh-btn-primary" data-eh-launch-sport="volley-rally">🏐 Volley Rally</button>
                <button type="button" class="eh-btn-primary" data-eh-launch-sport="pickleball">🏓 Pickleball</button>
                <button type="button" class="eh-btn-primary" data-eh-launch-sport="sprint-relay">🏃 Sprint Relay</button>
                <button type="button" class="eh-btn-secondary" data-eh-portal-jump="events">${escapeHtml(ctaLabel)}</button>
                <button type="button" class="eh-btn-secondary" data-ember-haven-action="close-sheet">Continue Exploring</button>
            `
            : (isSummitDistrict
                ? `
                    <button type="button" class="eh-btn-primary" data-eh-open-summit="1">⛰️ Launch Summit Trials</button>
                    <button type="button" class="eh-btn-secondary" data-ember-haven-action="close-sheet">Continue Exploring</button>
                `
                : (isBuildersDistrict
                    ? `
                        <button type="button" class="eh-btn-primary" data-eh-open-public-coop="1">⚓ Launch 2–4P Builders Co-Op</button>
                        <button type="button" class="eh-btn-secondary" data-ember-haven-action="close-sheet">Continue Exploring</button>
                    `
                    : (slugLower === 'home_sanctuary'
                        ? `
                            <button type="button" class="eh-btn-primary" data-eh-open-ember-gallery="1">🖼️ Open Ember Gallery</button>
                            <button type="button" class="eh-btn-secondary" data-eh-portal-jump="${escapeHtml(portalTarget)}">${escapeHtml(ctaLabel)}</button>
                            <button type="button" class="eh-btn-secondary" data-ember-haven-action="close-sheet">Continue Exploring</button>
                        `
                        : `
                            <button type="button" class="eh-btn-primary" data-eh-portal-jump="${escapeHtml(portalTarget)}">${escapeHtml(ctaLabel)}</button>
                            <button type="button" class="eh-btn-secondary" data-ember-haven-action="close-sheet">Continue Exploring</button>
                        `)));

        this.sheetEl.innerHTML = `
            <div id="ehPlaceModal" data-eh-place-slug="${escapeHtml(place.slug || '')}" class="eh-sheet eh-sheet--wide" role="dialog" aria-modal="true" aria-label="${escapeHtml(place.name)}">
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
                    ${bodyHtml}
                </div>
                <div class="eh-sheet__footer">
                    <div class="eh-summary-actions">
                        ${footerActionsHtml}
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
    // MATTHEW 6 PRIVACY, SETTINGS GEAR HUB (#ehSettingsModal) & SAFE GREETING (v170)
    // ========================================================================
    buildPostcardNamePrivacyCardHtml() {
        const firstNameOnlyOn = Number(this.preferencesState.share_first_name_only) !== 0;
        const savingAttr = this.preferencesState.saving ? 'disabled' : '';
        return `
            <div class="eh-mirror-card eh-privacy-card" data-eh-privacy-card="1">
                <div class="eh-mirror-card__head">
                    <h4>🏷️ Postcard Privacy</h4>
                    <button type="button" class="eh-coop-link-btn" data-eh-open-settings="1">⚙️ Privacy &amp; Settings</button>
                </div>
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

    openSettingsModal() {
        if (this.audio && typeof this.audio.playSoftClick === 'function') {
            this.audio.playSoftClick();
        }
        if (typeof this.closeHudPopovers === 'function') {
            this.closeHudPopovers(false);
        }
        this.renderSettingsModal();
        if (typeof this.renderHUD === 'function') {
            this.renderHUD();
        }
        const rerenderIfOpen = () => {
            if (this.sheetEl && !this.sheetEl.hidden && typeof this.sheetEl.querySelector === 'function' && this.sheetEl.querySelector('#ehSettingsModal')) {
                this.renderSettingsModal();
            }
        };
        if (typeof this.fetchPreferences === 'function') {
            void Promise.resolve(this.fetchPreferences()).then(rerenderIfOpen).catch(() => {});
        }
        const isGuestActor = Boolean(this.publicModeState && this.publicModeState.actorMode === 'guest');
        const hasLeaderControl = typeof this.canManageAnyLeaderControl === 'function'
            ? Boolean(this.canManageAnyLeaderControl())
            : false;
        const featureAccessLoaded = Boolean(this.featureAccessState && this.featureAccessState.loaded);
        if (!isGuestActor && (!hasLeaderControl || !featureAccessLoaded)) {
            if (typeof this.fetchFeatureAccessConfig === 'function') {
                void Promise.resolve(this.fetchFeatureAccessConfig()).then(rerenderIfOpen).catch(() => {});
            }
            if (!hasLeaderControl && typeof this.fetchMirrorData === 'function') {
                void Promise.resolve(this.fetchMirrorData()).then(rerenderIfOpen).catch(() => {});
            }
            if (!hasLeaderControl && typeof this.fetchCampaignData === 'function') {
                void Promise.resolve(this.fetchCampaignData()).then(rerenderIfOpen).catch(() => {});
            }
        }
    },

    renderSettingsModal() {
        if (!this.sheetEl) return;
        const openAccordions = new Set();
        if (typeof this.sheetEl.querySelectorAll === 'function') {
            const existingAccordions = Array.from(
                this.sheetEl.querySelectorAll('#ehSettingsModal details[data-eh-settings-accordion]') || []
            );
            for (const el of existingAccordions) {
                if (!el) continue;
                const isOpen = Boolean(el.open || (typeof el.hasAttribute === 'function' && el.hasAttribute('open')));
                if (!isOpen) continue;
                const key = typeof el.getAttribute === 'function' ? el.getAttribute('data-eh-settings-accordion') : null;
                if (key) openAccordions.add(key);
            }
            if (openAccordions.size === 0) {
                const openAttrNodes = Array.from(
                    this.sheetEl.querySelectorAll('#ehSettingsModal details[open][data-eh-settings-accordion]') || []
                );
                for (const el of openAttrNodes) {
                    const key = el && typeof el.getAttribute === 'function' ? el.getAttribute('data-eh-settings-accordion') : null;
                    if (key) openAccordions.add(key);
                }
            }
        }
        const accOpen = (key) => (openAccordions.has(key) ? 'open' : '');
        const prefs = (this.preferencesState && typeof this.preferencesState === 'object') ? this.preferencesState : {};
        const incognitoOn = Number(prefs.incognito_mode) === 1;
        const firstNameOnlyOn = Number(prefs.share_first_name_only) !== 0;
        const savingAttr = prefs.saving ? 'disabled' : '';
        const soundOn = !(this.audio && this.audio.muted);
        const joyOn = Boolean(this.uiPrefs && this.uiPrefs.joystick);
        const tapWalkOn = Boolean(this.uiPrefs && this.uiPrefs.tapToWalk);
        const isEco = Boolean(this.uiPrefs && this.uiPrefs.graphicsMode === 'eco');
        const isFullView = Boolean(this.hudState && this.hudState.mode === 'full');
        const isLeader = typeof this.canManageAnyLeaderControl === 'function' ? Boolean(this.canManageAnyLeaderControl()) : false;
        const canTesterNote = typeof this.canSubmitTesterNote === 'function' ? Boolean(this.canSubmitTesterNote()) : false;
        const isGuestActor = Boolean(this.publicModeState && this.publicModeState.actorMode === 'guest');
        const currentGuestName = typeof this.getLocalPlayerDisplayName === 'function'
            ? this.getLocalPlayerDisplayName()
            : 'Explorer';
        const savedRobeColor = this.avatarState && this.avatarState.saved && this.avatarState.saved.robeColor;
        const savedRobeHex = typeof this.getAvatarRobeHex === 'function'
            ? this.getAvatarRobeHex(savedRobeColor)
            : '#EA580C';
        const hideBadgesOn = Boolean(this.avatarState && this.avatarState.savedExtras && this.avatarState.savedExtras.hideBadges);
        const hidePopupsPref = typeof this.loadHideGreetingPopupsPref === 'function'
            ? Boolean(this.loadHideGreetingPopupsPref())
            : Boolean(this.peerInboxState && this.peerInboxState.hidePopups);
        const hidePopupsChecked = Boolean((this.peerInboxState && this.peerInboxState.hidePopups) || hidePopupsPref);
        const guestNicknameCardHtml = isGuestActor
            ? `
                    <details class="eh-mirror-card eh-settings-accordion" data-eh-settings-guest-name="1" data-eh-settings-accordion="identity" ${accOpen('identity')}>
                        <summary class="eh-mirror-card__head eh-settings-accordion__head">
                            <h4>🏷️ Island Nickname</h4>
                            <span class="eh-settings-accordion__meta"><span class="eh-mirror-pill">Max 8 chars</span><span class="eh-settings-accordion__chev" aria-hidden="true">▾</span></span>
                        </summary>
                        <div class="eh-settings-accordion__body">
                            <p class="eh-mirror-muted">Update the nickname shown above your avatar around the campfire (no full names or contact info).</p>
                            <form class="eh-guest-rename-form" data-eh-guest-rename-form="1">
                                <input type="text" class="eh-guest-rename-input" name="displayName" maxlength="8" autocomplete="off" spellcheck="false" value="${escapeHtml(currentGuestName)}" placeholder="Nickname" required>
                                <button type="submit" class="eh-btn-primary eh-btn-sm">Save</button>
                            </form>
                        </div>
                    </details>
              `
            : `
                    <details class="eh-mirror-card eh-settings-accordion" data-eh-settings-member-alias="1" data-eh-settings-accordion="identity" ${accOpen('identity')}>
                        <summary class="eh-mirror-card__head eh-settings-accordion__head">
                            <h4>🏷️ Koinonia Alias / IGN</h4>
                            <span class="eh-settings-accordion__meta"><span class="eh-mirror-pill">Privacy Shield</span><span class="eh-settings-accordion__chev" aria-hidden="true">▾</span></span>
                        </summary>
                        <div class="eh-settings-accordion__body">
                            <p class="eh-mirror-muted">Your in-game nickname shown on the island, Co-Op, and leaderboards instead of your real Portal name (2–8 characters).</p>
                            <form class="eh-guest-rename-form" data-eh-member-alias-form="1">
                                <input type="text" class="eh-guest-rename-input" name="alias" maxlength="8" minlength="2" autocomplete="off" spellcheck="false" value="${escapeHtml(prefs.koinonia_alias || '')}" placeholder="e.g. Blaze7" required>
                                <button type="button" class="eh-btn-secondary eh-btn-sm" data-eh-randomize-alias="1" title="Randomize IGN">🎲</button>
                                <button type="submit" class="eh-btn-primary eh-btn-sm">Save</button>
                            </form>
                        </div>
                    </details>
              `;
        const prefErr = prefs.errorMsg
            ? `<div class="eh-coop-error" role="alert">${escapeHtml(prefs.errorMsg)}</div>`
            : '';

        const html = `
            <div id="ehSettingsModal" class="eh-sheet eh-sheet--wide" role="dialog" aria-modal="true" aria-label="Koinonia Settings">
                <div class="eh-sheet__head">
                    <div class="eh-sheet__title-wrap">
                        <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo eh-brand-logo--sm">
                        <div>
                            <div class="eh-brand-pill__micro">KOINONIA · SETTINGS HUB</div>
                            <h3>⚙️ Settings &amp; Privacy</h3>
                            <p>Tap any section to expand your look, privacy, controls, audio &amp; graphics</p>
                        </div>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close Settings">✕</button>
                </div>
                <div class="eh-sheet__body" data-scrollable="1">
                    ${prefErr}
                    ${guestNicknameCardHtml}
                    ${canTesterNote ? `<details class="eh-mirror-card eh-settings-accordion" data-eh-settings-tester="1" data-eh-settings-accordion="tester" ${accOpen('tester')}><summary class="eh-mirror-card__head eh-settings-accordion__head"><h4>🧪 Test Crew Feedback</h4><span class="eh-settings-accordion__meta"><span class="eh-mirror-pill">TorchLabs</span><span class="eh-settings-accordion__chev" aria-hidden="true">▾</span></span></summary><div class="eh-settings-accordion__body"><div class="eh-privacy-toggle-row"><span class="eh-privacy-toggle-row__text"><strong>Send Feedback</strong><small>Spot a bug or mobile controls issue? Send a quick note to the dev crew.</small></span><button type="button" class="eh-btn-primary eh-btn-sm" data-eh-open-tester-note="1">💡 Tester Note</button></div></div></details>` : ''}
                    <details class="eh-mirror-card eh-avatar-settings-card eh-settings-accordion" data-eh-settings-avatar="1" data-eh-settings-accordion="avatar" ${accOpen('avatar')}>
                        <summary class="eh-mirror-card__head eh-settings-accordion__head">
                            <h4>👕 Island Avatar</h4>
                            <span class="eh-settings-accordion__meta"><span class="eh-mirror-pill"><span class="eh-avatar-dot" style="background:${escapeHtml(savedRobeHex)}" aria-hidden="true"></span> Live Look</span><span class="eh-settings-accordion__chev" aria-hidden="true">▾</span></span>
                        </summary>
                        <div class="eh-settings-accordion__body">
                            <div class="eh-privacy-toggle-row">
                                <span class="eh-privacy-toggle-row__text">
                                    <strong>Customize Your Island Look</strong>
                                    <small>Pick your outfit, hair style, skin tone, and unlocked gear (never a holiness score).</small>
                                </span>
                                <button type="button" class="eh-btn-primary eh-mirror-step-btn" data-eh-open-avatar="1">👕 Customize Look</button>
                            </div>
                        </div>
                    </details>
                    <details class="eh-mirror-card eh-privacy-card eh-settings-accordion" data-eh-settings-privacy="1" data-eh-settings-accordion="privacy" ${accOpen('privacy')}>
                        <summary class="eh-mirror-card__head eh-settings-accordion__head">
                            <h4>🔒 Privacy (Matthew 6)</h4>
                            <span class="eh-settings-accordion__meta"><span class="eh-mirror-pill ${incognitoOn ? 'eh-mirror-pill--accent' : ''}">${incognitoOn ? 'Hidden (Incognito)' : 'Community Visible'}</span><span class="eh-settings-accordion__chev" aria-hidden="true">▾</span></span>
                        </summary>
                        <div class="eh-settings-accordion__body">
                            <label class="eh-privacy-toggle-row">
                                <span class="eh-privacy-toggle-row__text">
                                    <strong>🔒 Incognito Mode</strong>
                                    <small>Hide my avatar &amp; name from teammates and leaderboards</small>
                                </span>
                                <input type="checkbox" class="eh-privacy-switch" data-eh-pref-toggle="incognito_mode" ${incognitoOn ? 'checked' : ''} ${savingAttr}>
                            </label>
                            <label class="eh-privacy-toggle-row">
                                <span class="eh-privacy-toggle-row__text">
                                    <strong>🏷️ First Name Only on Postcards</strong>
                                    <small>Show only your first name on shared island postcards (zero contact info ever shown).</small>
                                </span>
                                <input type="checkbox" class="eh-privacy-switch" data-eh-pref-toggle="share_first_name_only" ${firstNameOnlyOn ? 'checked' : ''} ${savingAttr}>
                            </label>
                            ${!isGuestActor ? `
                            <label class="eh-privacy-toggle-row">
                                <span class="eh-privacy-toggle-row__text">
                                    <strong>🛡️ Hide My Badges &amp; Counts</strong>
                                    <small>Keep your community titles, pinned badges, and gathering counts private on your showcase card.</small>
                                </span>
                                <input type="checkbox" class="eh-privacy-switch" data-eh-toggle-hide-badges="1" ${hideBadgesOn ? 'checked' : ''} ${savingAttr}>
                            </label>` : ''}
                        </div>
                    </details>

                    <details class="eh-mirror-card eh-settings-accordion" data-eh-settings-controls="1" data-eh-settings-accordion="controls" ${accOpen('controls')}>
                        <summary class="eh-mirror-card__head eh-settings-accordion__head">
                            <h4>🕹️ Controls</h4>
                            <span class="eh-settings-accordion__meta"><span class="eh-mirror-pill">Device Prefs</span><span class="eh-settings-accordion__chev" aria-hidden="true">▾</span></span>
                        </summary>
                        <div class="eh-settings-accordion__body">
                            <label class="eh-privacy-toggle-row">
                                <span class="eh-privacy-toggle-row__text">
                                    <strong>🕹️ Virtual Joystick</strong>
                                    <small>Show the bottom-left thumbstick for free-roam walking around the island.</small>
                                </span>
                                <input type="checkbox" class="eh-privacy-switch" data-eh-local-pref="joystick" ${joyOn ? 'checked' : ''}>
                            </label>
                            <label class="eh-privacy-toggle-row">
                                <span class="eh-privacy-toggle-row__text">
                                    <strong>👆 Tap-to-Walk</strong>
                                    <small>Tap open island ground to walk there, or tap any of the 12 camp benches to sit.</small>
                                </span>
                                <input type="checkbox" class="eh-privacy-switch" data-eh-local-pref="tapToWalk" ${tapWalkOn ? 'checked' : ''}>
                            </label>
                            <div class="eh-privacy-toggle-row">
                                <span class="eh-privacy-toggle-row__text">
                                    <strong>👁️ HUD View Layout</strong>
                                    <small>Switch between clean Minimal View and expanded Full View stats bar.</small>
                                </span>
                                <button type="button" class="eh-btn-secondary eh-mirror-step-btn" data-eh-toggle-view-mode="1" aria-pressed="${isFullView ? 'true' : 'false'}">${isFullView ? 'Full View' : 'Minimal View'}</button>
                            </div>
                        </div>
                    </details>

                    <details class="eh-mirror-card eh-settings-accordion" data-eh-settings-notifications="1" data-eh-settings-accordion="notifications" ${accOpen('notifications')}>
                        <summary class="eh-mirror-card__head eh-settings-accordion__head">
                            <h4>🔔 Notifications</h4>
                            <span class="eh-settings-accordion__meta"><span class="eh-mirror-pill">${hidePopupsPref ? 'Quiet Mode' : 'Live Pop-ups'}</span><span class="eh-settings-accordion__chev" aria-hidden="true">▾</span></span>
                        </summary>
                        <div class="eh-settings-accordion__body">
                            <label class="eh-privacy-toggle-row">
                                <span class="eh-privacy-toggle-row__text">
                                    <strong>🔕 Hide Greeting Pop-ups</strong>
                                    <small>Keep incoming friend greetings and co-op invites in the bottom counter badge instead of showing pop-up banners.</small>
                                </span>
                                <input type="checkbox" class="eh-privacy-switch" data-eh-local-pref="hideGreetingPopups" ${hidePopupsChecked ? 'checked' : ''}>
                            </label>
                        </div>
                    </details>

                    <details class="eh-mirror-card eh-settings-accordion" data-eh-settings-audio="1" data-eh-settings-accordion="audio" ${accOpen('audio')}>
                        <summary class="eh-mirror-card__head eh-settings-accordion__head">
                            <h4>🔊 Audio</h4>
                            <span class="eh-settings-accordion__meta"><span class="eh-mirror-pill">${soundOn ? 'On' : 'Muted'}</span><span class="eh-settings-accordion__chev" aria-hidden="true">▾</span></span>
                        </summary>
                        <div class="eh-settings-accordion__body">
                            <label class="eh-privacy-toggle-row">
                                <span class="eh-privacy-toggle-row__text">
                                    <strong>${soundOn ? '🔊 Sound Effects On' : '🔇 Sound Effects Muted'}</strong>
                                    <small>Synced with the top-bar speaker icon for clicks, chimes, and celebration tones.</small>
                                </span>
                                <input type="checkbox" class="eh-privacy-switch" data-eh-local-pref="sound" ${soundOn ? 'checked' : ''}>
                            </label>
                        </div>
                    </details>

                    <details class="eh-mirror-card eh-settings-accordion" data-eh-settings-graphics="1" data-eh-settings-accordion="graphics" ${accOpen('graphics')}>
                        <summary class="eh-mirror-card__head eh-settings-accordion__head">
                            <h4>✨ Graphics</h4>
                            <span class="eh-settings-accordion__meta"><span class="eh-mirror-pill">${isEco ? 'Eco Mode' : 'Standard'}</span><span class="eh-settings-accordion__chev" aria-hidden="true">▾</span></span>
                        </summary>
                        <div class="eh-settings-accordion__body">
                            <div class="eh-mode-grid" role="group" aria-label="Graphics performance mode">
                                <button type="button" class="eh-mode-btn ${!isEco ? 'eh-mode-btn--active' : ''}" data-eh-graphics-mode="standard" aria-pressed="${!isEco ? 'true' : 'false'}">
                                    <strong>✨ Standard</strong>
                                    <span>Full warm embers &amp; crisp shadows</span>
                                </button>
                                <button type="button" class="eh-mode-btn ${isEco ? 'eh-mode-btn--active' : ''}" data-eh-graphics-mode="eco" aria-pressed="${isEco ? 'true' : 'false'}">
                                    <strong>🍃 Eco Mode</strong>
                                    <span>Lighter embers &amp; shadows for older phones</span>
                                </button>
                            </div>
                        </div>
                    </details>

                    ${isLeader ? `
                        <div class="eh-mirror-card eh-mirror-card--highlight" data-eh-settings-leader="1">
                            <div class="eh-mirror-card__head">
                                <h4>🛡️ Leader Controls</h4>
                                <span class="eh-mirror-pill eh-mirror-pill--accent">Authorized</span>
                            </div>
                            <p class="eh-mirror-muted">Manage feature rollout, screen-time limits, Squad Chat policy, activity categories, and custom island places.</p>
                            <button type="button" class="eh-btn-primary eh-mirror-step-btn" data-eh-open-leader-settings="1">🛡️ Open Leader Controls</button>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;

        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.innerHTML = html;
        this.sheetEl.hidden = false;
    },

    // ========================================================================
    // v172 — Live-Camera Koinonia Avatar Customizer (#ehAvatarModal)
    //        Reuses the live island Three.js camera & WebGLRenderer (ZERO 2nd context)
    // ========================================================================
    getKoinoniaAvatarHelper() {
        if (typeof window !== 'undefined' && window.KoinoniaAvatar && typeof window.KoinoniaAvatar === 'object') {
            return window.KoinoniaAvatar;
        }
        if (typeof globalThis !== 'undefined' && globalThis.KoinoniaAvatar && typeof globalThis.KoinoniaAvatar === 'object') {
            return globalThis.KoinoniaAvatar;
        }
        return null;
    },

    getAvatarRobeHex(robeColor) {
        const api = this.getKoinoniaAvatarHelper();
        if (api && typeof api.getRobeHex === 'function') {
            return api.getRobeHex(robeColor);
        }
        return '#EA580C';
    },

    sanitizeAvatarConfigSafe(input) {
        const api = this.getKoinoniaAvatarHelper();
        if (api && typeof api.normalizeAvatarConfig === 'function') {
            return api.normalizeAvatarConfig(input);
        }
        if (api && typeof api.sanitize === 'function') {
            return api.sanitize(input);
        }
        const src = input && typeof input === 'object' ? input : {};
        return {
            robeColor: typeof src.robeColor === 'string' ? src.robeColor : (typeof src.robe === 'string' ? src.robe : 'ember-orange'),
            hairStyle: typeof src.hairStyle === 'string' ? src.hairStyle : 'short',
            hairColor: typeof src.hairColor === 'string' ? src.hairColor : 'espresso',
            skinTone: typeof src.skinTone === 'string' ? src.skinTone : 'tone-3',
            accessory: typeof src.accessory === 'string' ? src.accessory : (typeof src.prop === 'string' ? src.prop : 'none')
        };
    },

    getActivePlayerAvatarConfig() {
        const hasValues = (obj) => Boolean(obj && typeof obj === 'object' && Object.keys(obj).length > 0);
        const isNonDefault = (obj) => {
            if (!hasValues(obj)) return false;
            const norm = this.sanitizeAvatarConfigSafe(obj);
            return norm.robeColor !== 'ember-orange'
                || norm.hairStyle !== 'short'
                || norm.hairColor !== 'espresso'
                || norm.skinTone !== 'tone-3'
                || norm.accessory !== 'none';
        };
        // Priority 1: Live in-memory customized avatar (state.avatar / publicSession.avatar / state.profile.avatar / active draft / loaded saved)
        const liveCandidates = [
            this.state && this.state.avatar,
            this.publicSession && this.publicSession.avatar,
            this.avatarState && this.avatarState.dirty && this.avatarState.draft,
            this.avatarState && this.avatarState.loaded && this.avatarState.saved,
            this.avatarState && this.avatarState.config,
            this.publicModeState && this.publicModeState.profile && this.publicModeState.profile.avatar,
            this.state && this.state.profile && this.state.profile.avatar
        ];
        for (let i = 0; i < liveCandidates.length; i += 1) {
            if (isNonDefault(liveCandidates[i])) {
                return this.sanitizeAvatarConfigSafe(liveCandidates[i]);
            }
        }
        // Priority 2: Latest saved Guest or Member avatar config
        const savedCandidates = [
            this.state && this.state.avatar,
            this.publicSession && this.publicSession.avatar,
            this.avatarState && this.avatarState.saved,
            this.avatarState && this.avatarState.config,
            this.publicModeState && this.publicModeState.profile && this.publicModeState.profile.avatar,
            this.state && this.state.profile && this.state.profile.avatar
        ];
        for (let i = 0; i < savedCandidates.length; i += 1) {
            if (hasValues(savedCandidates[i])) {
                return this.sanitizeAvatarConfigSafe(savedCandidates[i]);
            }
        }
        // Priority 3: Safe default fallback ONLY if truly unset
        return this.sanitizeAvatarConfigSafe({});
    },

    getAvatarCatalogOptions() {
        const api = this.getKoinoniaAvatarHelper();
        if (api && api.KOINONIA_AVATAR_OPTIONS) {
            return api.KOINONIA_AVATAR_OPTIONS;
        }
        return {
            robeColor: [
                { id: 'ember-orange', label: 'Ember Orange', hex: '#EA580C' },
                { id: 'sky-blue', label: 'Sky Blue', hex: '#0284C7' },
                { id: 'forest-green', label: 'Forest Green', hex: '#15803D' },
                { id: 'royal-purple', label: 'Royal Purple', hex: '#7C3AED' },
                { id: 'sand-gold', label: 'Sand Gold', hex: '#D97706' },
                { id: 'coral-rose', label: 'Coral Rose', hex: '#E11D48' },
                { id: 'ocean-teal', label: 'Ocean Teal', hex: '#0D9488' },
                { id: 'warm-slate', label: 'Warm Slate', hex: '#475569' },
                { id: 'cream-linen', label: 'Cream Linen', hex: '#E7DCC8' },
                { id: 'olive-sage', label: 'Olive Sage', hex: '#657C4A' }
            ],
            hairStyle: [
                { id: 'short', label: 'Short' },
                { id: 'curly', label: 'Curly' },
                { id: 'long', label: 'Long' },
                { id: 'ponytail', label: 'Ponytail' },
                { id: 'cap', label: 'Cap' },
                { id: 'headband', label: 'Headband' }
            ],
            hairColor: [
                { id: 'espresso', label: 'Espresso', hex: '#3B2314' },
                { id: 'warm-black', label: 'Warm Black', hex: '#1F1B18' },
                { id: 'chestnut', label: 'Chestnut', hex: '#6B3E26' },
                { id: 'auburn', label: 'Auburn', hex: '#9A3412' },
                { id: 'golden-brown', label: 'Golden Brown', hex: '#A16207' },
                { id: 'silver', label: 'Silver', hex: '#CBD5E1' }
            ],
            skinTone: [
                { id: 'tone-1', label: 'Tone 1', hex: '#FDE2C8' },
                { id: 'tone-2', label: 'Tone 2', hex: '#F1C29B' },
                { id: 'tone-3', label: 'Tone 3', hex: '#D99B6C' },
                { id: 'tone-4', label: 'Tone 4', hex: '#B8764B' },
                { id: 'tone-5', label: 'Tone 5', hex: '#8D5524' },
                { id: 'tone-6', label: 'Tone 6', hex: '#5C3820' }
            ],
            accessory: [
                { id: 'none', label: 'None', propNote: 'Classic island robe' },
                { id: 'lantern', label: 'Lantern', propNote: 'Campfire gathering prop' },
                { id: 'pilgrim-staff', label: 'Pilgrim Staff', propNote: 'Island walking prop' },
                { id: 'guitar', label: 'Guitar', propNote: 'Youth Hangout Cove jam-out prop' },
                { id: 'apron', label: 'Service Apron', propNote: 'Hospitality & ministry fellowship prop' },
                { id: 'compass', label: 'Compass', propNote: 'Archipelago exploration prop' },
                { id: 'alpha-pin', label: 'Alpha Pin', propNote: 'Alpha Youth participation keepsake' }
            ]
        };
    },

    applyRescuePlayerAvatar(config) {
        const ctx = this.rescueCtx;
        if (!ctx || !ctx.avatarParts) return null;
        const api = this.getKoinoniaAvatarHelper();
        if (!api || typeof api.applyAvatarAppearance !== 'function') return null;
        const applied = api.applyAvatarAppearance(ctx.avatarParts, THREE, config);
        if (applied) {
            ctx.avatarConfig = { ...applied };
            if (ctx.staffGroup) {
                const mirrorStaffSide = applied.accessory === 'pilgrim-staff'
                    || applied.accessory === 'lantern'
                    || applied.accessory === 'compass'
                    || applied.accessory === 'guitar';
                ctx.staffGroup.position.x = mirrorStaffSide ? -0.54 : 0.54;
            }
        }
        return applied;
    },

    async fetchAvatarConfig() {
        if (this.avatarState.loading) return this.avatarState.saved;
        this.avatarState.loading = true;
        try {
            const res = await fetch('/api/koinonia/avatar', {
                method: 'GET',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok && data.avatar) {
                const clean = this.sanitizeAvatarConfigSafe(data.avatar);
                const ex = data.extras && typeof data.extras === 'object' ? data.extras : {};
                const cleanExtras = {
                    headwear: typeof ex.headwear === 'string' ? ex.headwear : 'none',
                    backGear: typeof ex.backGear === 'string' ? ex.backGear : 'none',
                    aura: typeof ex.aura === 'string' ? ex.aura : 'none',
                    pinnedBadges: Array.isArray(ex.pinnedBadges) ? ex.pinnedBadges.slice(0, 3) : [],
                    hideBadges: Boolean(ex.hideBadges),
                    roomPrivacy: typeof ex.roomPrivacy === 'string' && ex.roomPrivacy === 'community' ? 'community' : 'private'
                };
                const combinedLook = {
                    ...clean,
                    headwear: cleanExtras.headwear,
                    backGear: cleanExtras.backGear,
                    aura: cleanExtras.aura
                };
                this.avatarState.loaded = true;
                this.avatarState.saved = { ...clean };
                this.avatarState.savedExtras = { ...cleanExtras };
                this.avatarState.config = { ...combinedLook };
                if (!this.avatarState.open || !this.avatarState.dirty) {
                    this.avatarState.draft = { ...combinedLook };
                    this.avatarState.draftExtras = { ...cleanExtras, pinnedBadges: [...cleanExtras.pinnedBadges] };
                    if (this.sanctuaryCtx && this.sanctuaryCtx.playerWalker) {
                        previewLocalAvatar(this.sanctuaryCtx.playerWalker, combinedLook);
                    }
                    if (this.mode === 'rescue' && this.rescueCtx && this.rescueCtx.avatarParts) {
                        this.applyRescuePlayerAvatar(combinedLook);
                    }
                    if (this.mode === 'chapter' && this.chapterCtx && this.chapterCtx.stage && typeof this.chapterCtx.stage.setPlayerAvatar === 'function') {
                        this.chapterCtx.stage.setPlayerAvatar(combinedLook);
                    }
                }
                if (this.avatarState.open && this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehAvatarModal')) {
                    this.renderAvatarModal();
                } else if (this.isOpenFlag && this.mode === 'sanctuary' && this.hudState && this.hudState.statusPopoverOpen) {
                    this.renderHUD();
                }
            }
        } catch (_err) {
            // Fall back cleanly to default avatar config offline
        } finally {
            this.avatarState.loading = false;
        }
        return this.avatarState.saved;
    },

    async fetchUnlocksState({ notifyIfUnclaimed = false } = {}) {
        if (this.publicModeState && this.publicModeState.actorMode === 'guest') return null;
        if (this.avatarState.unlocksLoading) return this.avatarState.unlocks;
        this.avatarState.unlocksLoading = true;
        try {
            const res = await fetch('/api/koinonia/unlocks', {
                method: 'GET',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.avatarState.unlocks = data;
                this.avatarState.unlocksLoaded = true;
                if (data.extras && typeof data.extras === 'object') {
                    this.avatarState.savedExtras = {
                        ...this.avatarState.savedExtras,
                        ...data.extras,
                        pinnedBadges: Array.isArray(data.extras.pinnedBadges) ? data.extras.pinnedBadges.slice(0, 3) : []
                    };
                    if (!this.avatarState.dirty) {
                        this.avatarState.draftExtras = {
                            ...this.avatarState.savedExtras,
                            pinnedBadges: [...this.avatarState.savedExtras.pinnedBadges]
                        };
                    }
                }
                const unclaimedCount = Array.isArray(data.unclaimedSlugs) ? data.unclaimedSlugs.length : 0;
                if (notifyIfUnclaimed && unclaimedCount > 0 && !this.avatarState.unlockToastShown) {
                    this.avatarState.unlockToastShown = true;
                    this.showToast(`🎁 You have ${unclaimedCount} new community ${unclaimedCount === 1 ? 'reward' : 'rewards'} ready to claim in Customize Look!`);
                }
                if (this.avatarState.open && this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehAvatarModal')) {
                    this.renderAvatarModal();
                }
            }
        } catch (_err) {
            // Gracefully stay usable offline with starter catalog
        } finally {
            this.avatarState.unlocksLoading = false;
        }
        return this.avatarState.unlocks;
    },

    async claimUnlockReward(slug, { claimAll = false } = {}) {
        if (this.avatarState.claiming) return;
        this.avatarState.claiming = true;
        this.avatarState.errorMsg = '';
        if (this.avatarState.open && this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehAvatarModal')) {
            this.renderAvatarModal();
        }
        try {
            const idempotencyKey = `fog-koinonia-claim-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const res = await fetch('/api/koinonia/unlocks/claim', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-Idempotency-Key': idempotencyKey
                },
                credentials: 'same-origin',
                body: JSON.stringify(claimAll ? { claimAll: true } : { slug })
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                if (data.unlocks) {
                    this.avatarState.unlocks = { ok: true, ...data.unlocks };
                    this.avatarState.unlocksLoaded = true;
                }
                this.audio.playArrivalChime();
                const claimedCount = Array.isArray(data.claimedNow) ? data.claimedNow.length : 0;
                const unlockedNames = Array.isArray(data.newlyUnlockedItems)
                    ? data.newlyUnlockedItems.map((i) => i && i.label).filter(Boolean)
                    : [];
                const msg = unlockedNames.length > 0
                    ? `🎁 Claimed! Unlocked: ${unlockedNames.join(', ')}`
                    : (claimedCount > 0 ? `🎁 Claimed ${claimedCount} community ${claimedCount === 1 ? 'reward' : 'rewards'}!` : '🎁 Reward ready in your wardrobe!');
                this.showToast(msg);
                this.refreshAvatarPreviewLockInfo();
                void this.sendPresenceHeartbeat({ forcePush: true });
            } else {
                this.avatarState.errorMsg = (data && (data.message || data.error)) || 'Could not claim that reward right now.';
            }
        } catch (_err) {
            this.avatarState.offlineNotice = 'Connection hiccup — try claiming your reward again once online.';
        } finally {
            this.avatarState.claiming = false;
            if (this.avatarState.open && this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehAvatarModal')) {
                this.renderAvatarModal();
            }
        }
    },

    findLockedItemsInDraft() {
        const unlocks = this.avatarState && this.avatarState.unlocks;
        if (!unlocks || !unlocks.items) return [];
        const draft = this.avatarState.draft || {};
        const locked = [];
        const slots = ['robeColor', 'accessory', 'headwear', 'backGear', 'aura'];
        for (let i = 0; i < slots.length; i += 1) {
            const slot = slots[i];
            const val = draft[slot];
            if (!val || val === 'none') continue;
            const list = Array.isArray(unlocks.items[slot]) ? unlocks.items[slot] : [];
            const meta = list.find((item) => item && item.id === val);
            if (meta && !meta.unlocked) {
                locked.push(meta);
            }
        }
        return locked;
    },

    refreshAvatarPreviewLockInfo() {
        const lockedList = this.findLockedItemsInDraft();
        this.avatarState.previewLockInfo = lockedList.length > 0 ? lockedList[0] : null;
        return lockedList;
    },

    clearLockedPreviewItems() {
        this.audio.playSoftClick();
        const saved = this.sanitizeAvatarConfigSafe(this.avatarState.saved);
        const savedEx = this.avatarState.savedExtras || {};
        const locked = this.findLockedItemsInDraft();
        const patch = {};
        for (let i = 0; i < locked.length; i += 1) {
            const slot = locked[i].slot;
            if (slot === 'robeColor' || slot === 'accessory') {
                patch[slot] = saved[slot] || (slot === 'robeColor' ? 'ember-orange' : 'none');
            } else {
                patch[slot] = savedEx[slot] || 'none';
            }
        }
        this.previewAvatarDraft(patch);
    },

    togglePinnedBadge(slug) {
        const cleanSlug = String(slug || '').trim().toLowerCase();
        if (!cleanSlug) return;
        const unlocks = this.avatarState.unlocks;
        const claimedSet = new Set(Array.isArray(unlocks && unlocks.claimedSlugs) ? unlocks.claimedSlugs : ['island-explorer']);
        if (!claimedSet.has(cleanSlug)) return;
        this.audio.playSoftClick();
        const current = Array.isArray(this.avatarState.draftExtras.pinnedBadges)
            ? [...this.avatarState.draftExtras.pinnedBadges]
            : [];
        const idx = current.indexOf(cleanSlug);
        if (idx >= 0) {
            current.splice(idx, 1);
        } else {
            if (current.length >= 3) {
                this.showToast('You can pin up to 3 badges on your showcase card. Unpin one first to swap.');
                return;
            }
            current.push(cleanSlug);
        }
        this.avatarState.draftExtras = { ...this.avatarState.draftExtras, pinnedBadges: current };
        this.avatarState.dirty = true;
        if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehAvatarModal')) {
            this.renderAvatarModal();
        }
    },

    async updateHideBadgesSetting(nextHidden, { persistImmediately = false } = {}) {
        const flag = Boolean(nextHidden);
        if (!this.avatarState || typeof this.avatarState !== 'object') {
            this.avatarState = {};
        }
        this.avatarState.draftExtras = { ...(this.avatarState.draftExtras || {}), hideBadges: flag };
        if (!persistImmediately) {
            this.avatarState.dirty = true;
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehAvatarModal')) {
                this.renderAvatarModal();
            }
            return;
        }
        this.avatarState.savedExtras = { ...(this.avatarState.savedExtras || {}), hideBadges: flag };
        try {
            const idempotencyKey = `fog-koinonia-hidebadges-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const res = await fetch('/api/koinonia/avatar', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-Idempotency-Key': idempotencyKey
                },
                credentials: 'same-origin',
                body: JSON.stringify({ hideBadges: flag })
            });
            if (res.ok) {
                this.showToast(flag ? '🛡️ Badges & counts hidden on your showcase card.' : '🏅 Badges & counts visible on your showcase card.');
                void this.sendPresenceHeartbeat({ forcePush: true });
            }
        } catch (_err) {
            this.showToast('Could not update badge privacy right now.');
        }
        if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehSettingsModal')) {
            this.renderSettingsModal();
        }
    },

    frameCameraForAvatarPreview() {
        const ctx = this.sanctuaryCtx;
        const walker = ctx && ctx.playerWalker;
        const avatarGroup = walker && walker.avatar && walker.avatar.group;
        if (!avatarGroup) return;

        // Pause any in-flight walk so the avatar stands steady while customizing
        if (walker.activeWalk) {
            walker.activeWalk = null;
            if (walker.state === 'walking') {
                walker.state = 'standing';
            }
        }

        if (!this.avatarState.savedCamera) {
            this.avatarState.savedCamera = {
                azimuth: this.orbitState.azimuth,
                targetAzimuth: this.orbitState.targetAzimuth,
                elevation: this.orbitState.elevation,
                targetElevation: this.orbitState.targetElevation,
                radius: this.orbitState.radius,
                targetRadius: this.orbitState.targetRadius,
                lookX: this.orbitState.lookX,
                targetLookX: this.orbitState.targetLookX,
                lookY: this.orbitState.lookY,
                targetLookY: this.orbitState.targetLookY,
                lookZ: this.orbitState.lookZ,
                targetLookZ: this.orbitState.targetLookZ,
                focusSlug: this.orbitState.focusSlug
            };
        }

        const pos = avatarGroup.position;
        const avatarRotY = Number(avatarGroup.rotation.y) || 0;
        // Frame from outward side of the Burning Bush circle so the glowing bush sits cleanly behind the avatar
        const distFromOrigin = Math.hypot(pos.x, pos.z);
        const desiredAzimuth = distFromOrigin > 1.2 ? Math.atan2(pos.x, pos.z) : avatarRotY;
        let azDelta = desiredAzimuth - this.orbitState.azimuth;
        while (azDelta > Math.PI) azDelta -= Math.PI * 2;
        while (azDelta < -Math.PI) azDelta += Math.PI * 2;
        const targetAzimuth = this.orbitState.azimuth + azDelta;

        // Aim slightly below waist so full-body avatar sits cleanly in the upper half above the bottom sheet
        const isNarrow = window.innerWidth < 620;
        this.orbitState.avatarPreviewActive = true;
        this.orbitState.minRadiusOverride = 3.1;
        this.orbitState.focusSlug = '__avatar_preview__';
        this.orbitState.targetLookX = pos.x;
        this.orbitState.targetLookY = pos.y + (isNarrow ? 0.36 : 0.48);
        this.orbitState.targetLookZ = pos.z;
        this.orbitState.targetRadius = isNarrow ? 4.35 : 3.95;
        this.orbitState.targetElevation = 0.14;
        this.orbitState.targetAzimuth = targetAzimuth;

        // Face avatar smoothly toward the live camera for front-on preview + turntable turns
        let faceDelta = desiredAzimuth - avatarRotY;
        while (faceDelta > Math.PI) faceDelta -= Math.PI * 2;
        while (faceDelta < -Math.PI) faceDelta += Math.PI * 2;
        this.avatarState.basePreviewYawOffset = faceDelta;
        this.avatarState.previewYawOffset = 0;
        walker.avatarPreviewActive = true;
        setAvatarPreviewYawOffset(walker, faceDelta);
    },

    restoreCameraFromAvatarPreview() {
        const ctx = this.sanctuaryCtx;
        const walker = ctx && ctx.playerWalker;
        if (walker) {
            walker.avatarPreviewActive = false;
            setAvatarPreviewYawOffset(walker, 0);
        }
        this.orbitState.avatarPreviewActive = false;
        this.orbitState.minRadiusOverride = null;

        const savedCam = this.avatarState.savedCamera;
        if (savedCam) {
            this.orbitState.targetAzimuth = savedCam.targetAzimuth;
            this.orbitState.targetElevation = savedCam.targetElevation;
            this.orbitState.targetRadius = savedCam.targetRadius;
            this.orbitState.targetLookX = savedCam.targetLookX;
            this.orbitState.targetLookY = savedCam.targetLookY;
            this.orbitState.targetLookZ = savedCam.targetLookZ;
            this.orbitState.focusSlug = savedCam.focusSlug;
            this.avatarState.savedCamera = null;
        }
        this.avatarState.basePreviewYawOffset = 0;
        this.avatarState.previewYawOffset = 0;
    },

    openAvatarModal() {
        if (this.mode !== 'sanctuary') return;
        this.audio.playSoftClick();
        this.closeHudPopovers(false);
        if (this.greetState && this.greetState.open) {
            this.greetState.open = false;
        }
        this.avatarState.open = true;
        this.avatarState.dirty = false;
        this.avatarState.errorMsg = '';
        this.avatarState.offlineNotice = '';
        this.avatarState.previewLockInfo = null;
        const savedEx = this.avatarState.savedExtras || { headwear: 'none', backGear: 'none', aura: 'none', pinnedBadges: [], hideBadges: false, roomPrivacy: 'private' };
        this.avatarState.draft = {
            ...this.sanitizeAvatarConfigSafe(this.avatarState.saved),
            headwear: savedEx.headwear || 'none',
            backGear: savedEx.backGear || 'none',
            aura: savedEx.aura || 'none'
        };
        this.avatarState.draftExtras = {
            ...savedEx,
            pinnedBadges: Array.isArray(savedEx.pinnedBadges) ? [...savedEx.pinnedBadges] : []
        };

        if (this.sanctuaryCtx && this.sanctuaryCtx.playerWalker) {
            previewLocalAvatar(this.sanctuaryCtx.playerWalker, this.avatarState.draft);
            this.frameCameraForAvatarPreview();
        }
        this.renderAvatarModal();
        this.renderHUD();

        if (!this.avatarState.loaded) {
            void this.fetchAvatarConfig();
        }
        void this.fetchUnlocksState({ notifyIfUnclaimed: false });
    },

    previewAvatarDraft(partialUpdate) {
        const merged = {
            ...this.avatarState.draft,
            ...(partialUpdate || {})
        };
        const nextDraft = this.sanitizeAvatarConfigSafe(merged);
        if (nextDraft.headwear === undefined) nextDraft.headwear = merged.headwear || 'none';
        if (nextDraft.backGear === undefined) nextDraft.backGear = merged.backGear || 'none';
        if (nextDraft.aura === undefined) nextDraft.aura = merged.aura || 'none';
        this.avatarState.draft = nextDraft;
        this.avatarState.draftExtras = {
            ...(this.avatarState.draftExtras || {}),
            headwear: nextDraft.headwear,
            backGear: nextDraft.backGear,
            aura: nextDraft.aura
        };
        this.avatarState.dirty = true;
        this.avatarState.errorMsg = '';
        this.avatarState.offlineNotice = '';
        this.refreshAvatarPreviewLockInfo();
        if (this.sanctuaryCtx && this.sanctuaryCtx.playerWalker) {
            previewLocalAvatar(this.sanctuaryCtx.playerWalker, nextDraft);
        }
        if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehAvatarModal')) {
            this.renderAvatarModal();
        }
    },

    turnAvatarPreview(direction) {
        this.audio.playSoftClick();
        const step = direction === 'left' ? -Math.PI / 4 : Math.PI / 4;
        this.avatarState.previewYawOffset = (Number(this.avatarState.previewYawOffset) || 0) + step;
        if (this.sanctuaryCtx && this.sanctuaryCtx.playerWalker) {
            setAvatarPreviewYawOffset(
                this.sanctuaryCtx.playerWalker,
                (Number(this.avatarState.basePreviewYawOffset) || 0) + this.avatarState.previewYawOffset
            );
        }
    },

    resetAvatarDraftToDefault() {
        this.audio.playSoftClick();
        const api = this.getKoinoniaAvatarHelper();
        const defaultCfg = (api && api.DEFAULT_AVATAR_CONFIG)
            ? { ...api.DEFAULT_AVATAR_CONFIG, headwear: 'none', backGear: 'none', aura: 'none' }
            : { robeColor: 'ember-orange', hairStyle: 'short', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'none', headwear: 'none', backGear: 'none', aura: 'none' };
        this.previewAvatarDraft(defaultCfg);
    },

    cancelAvatarCustomization({ skipCloseSheet = false } = {}) {
        const savedEx = this.avatarState.savedExtras || { headwear: 'none', backGear: 'none', aura: 'none', pinnedBadges: [], hideBadges: false, roomPrivacy: 'private' };
        const savedCfg = {
            ...this.sanitizeAvatarConfigSafe(this.avatarState.saved),
            headwear: savedEx.headwear || 'none',
            backGear: savedEx.backGear || 'none',
            aura: savedEx.aura || 'none'
        };
        this.avatarState.open = false;
        this.avatarState.dirty = false;
        this.avatarState.errorMsg = '';
        this.avatarState.offlineNotice = '';
        this.avatarState.previewLockInfo = null;
        this.avatarState.draft = { ...savedCfg };
        this.avatarState.draftExtras = { ...savedEx, pinnedBadges: Array.isArray(savedEx.pinnedBadges) ? [...savedEx.pinnedBadges] : [] };

        if (this.sanctuaryCtx && this.sanctuaryCtx.playerWalker) {
            previewLocalAvatar(this.sanctuaryCtx.playerWalker, savedCfg);
        }
        this.restoreCameraFromAvatarPreview();

        if (!skipCloseSheet && this.sheetEl) {
            this.sheetEl.hidden = true;
            this.sheetEl.innerHTML = '';
            this.sheetEl.className = 'eh-sheet-backdrop';
            if (this.isOpenFlag && this.mode === 'sanctuary') {
                this.renderHUD();
            }
        }
    },

    async saveAvatarLook() {
        if (this.avatarState.saving) return;
        const lockedPreview = this.refreshAvatarPreviewLockInfo();
        if (lockedPreview.length > 0) {
            this.avatarState.errorMsg = `Previewing locked gear (${lockedPreview[0].label}). Earn & claim it or swap back before saving.`;
            this.renderAvatarModal();
            return;
        }
        const baseClean = this.sanitizeAvatarConfigSafe(this.avatarState.draft);
        const draftEx = this.avatarState.draftExtras || {};
        const payload = {
            robeColor: baseClean.robeColor,
            hairStyle: baseClean.hairStyle,
            hairColor: baseClean.hairColor,
            skinTone: baseClean.skinTone,
            accessory: baseClean.accessory,
            headwear: baseClean.headwear || draftEx.headwear || 'none',
            backGear: baseClean.backGear || draftEx.backGear || 'none',
            aura: baseClean.aura || draftEx.aura || 'none',
            pinnedBadges: Array.isArray(draftEx.pinnedBadges) ? draftEx.pinnedBadges.slice(0, 3) : [],
            hideBadges: Boolean(draftEx.hideBadges)
        };
        this.avatarState.saving = true;
        this.avatarState.errorMsg = '';
        this.avatarState.offlineNotice = '';
        this.renderAvatarModal();

        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            this.avatarState.saving = false;
            this.avatarState.offlineNotice = 'You appear to be offline right now. Your preview stays ready here — tap Save Look once back online, or Cancel to keep your previous saved look.';
            this.renderAvatarModal();
            return;
        }

        try {
            const idempotencyKey = `fog-koinonia-avatar-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const res = await fetch('/api/koinonia/avatar', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-Idempotency-Key': idempotencyKey
                },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => null);

            if (res.status === 202 || (data && (data.queuedOffline || data.offlineQueued))) {
                const combinedQueued = { ...baseClean, headwear: payload.headwear, backGear: payload.backGear, aura: payload.aura };
                this.avatarState.saved = { ...baseClean };
                this.avatarState.savedExtras = { ...draftEx, headwear: payload.headwear, backGear: payload.backGear, aura: payload.aura, pinnedBadges: payload.pinnedBadges, hideBadges: payload.hideBadges };
                this.avatarState.config = { ...combinedQueued };
                this.avatarState.draft = { ...combinedQueued };
                this.avatarState.loaded = true;
                this.avatarState.open = false;
                this.avatarState.dirty = false;
                this.restoreCameraFromAvatarPreview();
                if (this.sheetEl) {
                    this.sheetEl.hidden = true;
                    this.sheetEl.innerHTML = '';
                    this.sheetEl.className = 'eh-sheet-backdrop';
                }
                this.renderHUD();
                this.showToast('👕 Look saved offline — will sync automatically when you reconnect.');
                return;
            }

            if (res.ok && data && data.ok && data.avatar) {
                const savedClean = this.sanitizeAvatarConfigSafe(data.avatar);
                const savedEx = data.extras && typeof data.extras === 'object'
                    ? {
                        headwear: data.extras.headwear || 'none',
                        backGear: data.extras.backGear || 'none',
                        aura: data.extras.aura || 'none',
                        pinnedBadges: Array.isArray(data.extras.pinnedBadges) ? data.extras.pinnedBadges.slice(0, 3) : [],
                        hideBadges: Boolean(data.extras.hideBadges),
                        roomPrivacy: data.extras.roomPrivacy === 'community' ? 'community' : 'private'
                    }
                    : { ...draftEx, headwear: payload.headwear, backGear: payload.backGear, aura: payload.aura, pinnedBadges: payload.pinnedBadges, hideBadges: payload.hideBadges };
                const combinedSaved = {
                    ...savedClean,
                    headwear: savedEx.headwear,
                    backGear: savedEx.backGear,
                    aura: savedEx.aura
                };
                this.avatarState.saved = { ...savedClean };
                this.avatarState.savedExtras = { ...savedEx };
                this.avatarState.config = { ...combinedSaved };
                this.avatarState.draft = { ...combinedSaved };
                this.avatarState.draftExtras = { ...savedEx, pinnedBadges: [...savedEx.pinnedBadges] };
                if (this.publicModeState && this.publicModeState.profile) {
                    this.publicModeState.profile = { ...this.publicModeState.profile, avatar: { ...savedClean } };
                }
                this.avatarState.loaded = true;
                this.avatarState.open = false;
                this.avatarState.dirty = false;
                this.avatarState.previewLockInfo = null;
                if (this.sanctuaryCtx && this.sanctuaryCtx.playerWalker) {
                    previewLocalAvatar(this.sanctuaryCtx.playerWalker, combinedSaved);
                }
                this.restoreCameraFromAvatarPreview();
                if (this.sheetEl) {
                    this.sheetEl.hidden = true;
                    this.sheetEl.innerHTML = '';
                    this.sheetEl.className = 'eh-sheet-backdrop';
                }
                this.renderHUD();
                this.audio.playArrivalChime();
                const isIncog = Number(this.preferencesState && this.preferencesState.incognito_mode) === 1;
                this.showToast(
                    isIncog
                        ? '👕 Look saved! (Your Matthew 6 Incognito privacy stays active.)'
                        : '👕 Look saved! Teammates around the Burning Bush can see your new look.'
                );
                void this.sendPresenceHeartbeat({ forcePush: true });
                return;
            }

            this.avatarState.errorMsg = (data && (data.message || data.error)) || 'Could not save your avatar look right now. Please try again.';
        } catch (_err) {
            this.avatarState.offlineNotice = 'Connection hiccup — we could not reach the server yet. Your preview stays ready here; try Save Look again in a moment or tap Cancel.';
        } finally {
            this.avatarState.saving = false;
            if (this.avatarState.open && this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehAvatarModal')) {
                this.renderAvatarModal();
            }
        }
    },

    renderAvatarModal() {
        if (!this.sheetEl) return;
        const api = this.getKoinoniaAvatarHelper();
        const opts = this.getAvatarCatalogOptions();
        const extOpts = (api && api.AVATAR_EXTENDED_OPTIONS) || opts;
        const unlocks = this.avatarState.unlocks;
        const draft = this.sanitizeAvatarConfigSafe(this.avatarState.draft);
        const draftEx = this.avatarState.draftExtras || { headwear: 'none', backGear: 'none', aura: 'none', pinnedBadges: [], hideBadges: false };
        const draftHeadwear = draft.headwear || draftEx.headwear || 'none';
        const draftBackGear = draft.backGear || draftEx.backGear || 'none';
        const draftAura = draft.aura || draftEx.aura || 'none';
        const validTabs = ['robe', 'hair', 'skin', 'prop', 'headwear', 'back', 'aura', 'badges'];
        const tab = validTabs.includes(this.avatarState.activeTab) ? this.avatarState.activeTab : 'robe';
        const saving = Boolean(this.avatarState.saving || this.avatarState.claiming);
        const disabledAttr = saving ? 'disabled' : '';
        const lockedPreviewList = this.refreshAvatarPreviewLockInfo();
        const hasLockedPreview = lockedPreviewList.length > 0;
        const activeLock = hasLockedPreview ? lockedPreviewList[0] : null;

        const unclaimedSlugs = Array.isArray(unlocks && unlocks.unclaimedSlugs) ? unlocks.unclaimedSlugs : [];
        const claimBannerHtml = unclaimedSlugs.length > 0
            ? `<div class="eh-unlock-claim-banner" data-eh-claim-banner="1">
                    <div class="eh-unlock-claim-banner__copy">
                        <strong>🎁 Claim ${unclaimedSlugs.length} New ${unclaimedSlugs.length === 1 ? 'Reward' : 'Rewards'}!</strong>
                        <small>You earned new community gear &amp; badges from your participation.</small>
                    </div>
                    <button type="button" class="eh-unlock-claim-btn" data-eh-claim-unlock-all="1" ${disabledAttr}>🎁 Claim All</button>
               </div>`
            : '';

        const lockStripHtml = activeLock
            ? `<div class="eh-avatar-lock-strip" data-eh-avatar-lock-strip="1" role="status">
                    <div class="eh-avatar-lock-strip__text">
                        <strong>🔒 👀 Try On Preview · ${escapeHtml(activeLock.label)}</strong>
                        <small>${escapeHtml(activeLock.requirementHint || 'Earn this milestone to unlock')} · Progress: ${Number(activeLock.progress) || 0} / ${Number(activeLock.target) || 1} ${escapeHtml(activeLock.unitLabel || '')}</small>
                    </div>
                    <div class="eh-avatar-lock-strip__actions">
                        ${activeLock.claimable
                            ? `<button type="button" class="eh-unlock-claim-btn eh-unlock-claim-btn--sm" data-eh-claim-unlock="${escapeHtml(activeLock.requiredSlug)}" ${disabledAttr}>🎁 Claim Now</button>`
                            : (activeLock.isRealLife
                                ? `<button type="button" class="eh-btn-primary eh-btn-xs" data-eh-open-upcoming-events="1">📅 Upcoming Events</button>`
                                : '')}
                        <button type="button" class="eh-btn-secondary eh-btn-xs" data-eh-clear-locked-preview="1">Swap Back</button>
                    </div>
               </div>`
            : '';

        const errHtml = this.avatarState.errorMsg
            ? `<div class="eh-coop-error" role="alert">${escapeHtml(this.avatarState.errorMsg)}</div>`
            : '';
        const offlineHtml = this.avatarState.offlineNotice
            ? `<div class="eh-avatar-offline-note" role="status">${escapeHtml(this.avatarState.offlineNotice)}</div>`
            : '';

        const resolveSlotItems = (slotKey, fallbackList) => {
            if (unlocks && unlocks.items && Array.isArray(unlocks.items[slotKey]) && unlocks.items[slotKey].length > 0) {
                return unlocks.items[slotKey];
            }
            return (fallbackList || []).map((item) => ({
                slot: slotKey,
                id: item.id,
                label: item.label,
                hex: item.hex || null,
                propNote: item.propNote || '',
                tier: 'starter',
                tierLabel: 'Starter',
                value: 10,
                unlocked: true,
                claimable: false,
                progress: 1,
                target: 1
            }));
        };

        const renderTierTag = (item) => {
            const tier = item.tier || 'starter';
            const tierShort = tier === 'digital_keepsake' ? 'Digital' : (tier === 'legend' ? 'Legend' : (item.tierLabel || 'Starter'));
            return `<span class="eh-tier-mini eh-tier-mini--${escapeHtml(tier)}">${escapeHtml(tierShort)} · ${Number(item.value) || 10}</span>`;
        };

        let panelHtml = '';
        if (tab === 'robe') {
            const robeItems = resolveSlotItems('robeColor', extOpts.robeColor || opts.robeColor);
            const activeRobe = robeItems.find((o) => o.id === draft.robeColor) || { label: 'Ember Orange' };
            panelHtml = `
                <div class="eh-avatar-section">
                    <div class="eh-avatar-section__head">
                        <span>Outfits &amp; Robe Colors</span>
                        <small>${escapeHtml(activeRobe.label)} · Real-Life tiers outrank Digital Keepsakes</small>
                    </div>
                    <div class="eh-avatar-swatch-grid eh-avatar-swatch-grid--robe" role="radiogroup" aria-label="Outfit color swatches">
                        ${robeItems.map((item) => {
                            const sel = draft.robeColor === item.id;
                            const isLocked = item.unlocked === false;
                            return `
                                <button type="button" class="eh-avatar-swatch eh-tier-border--${escapeHtml(item.tier || 'starter')} ${sel ? 'eh-avatar-swatch--active' : ''} ${isLocked ? 'eh-avatar-item--locked' : ''}" data-eh-avatar-pick="robeColor" data-eh-avatar-value="${escapeHtml(item.id)}" role="radio" aria-checked="${sel ? 'true' : 'false'}" aria-label="${escapeHtml(item.label)}${isLocked ? ' (Locked — Try On)' : ''}" title="${escapeHtml(item.label)}" ${disabledAttr}>
                                    <span class="eh-avatar-swatch__circle" style="background:${escapeHtml(item.hex || this.getAvatarRobeHex(item.id))}">${isLocked ? '<span class="eh-lock-pip" aria-hidden="true">🔒</span>' : ''}</span>
                                    <span class="eh-avatar-swatch__label">${escapeHtml(item.label)}</span>
                                    ${renderTierTag(item)}
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        } else if (tab === 'hair') {
            panelHtml = `
                <div class="eh-avatar-section">
                    <div class="eh-avatar-section__head">
                        <span>Hair Style</span>
                        <small>${escapeHtml((opts.hairStyle.find((o) => o.id === draft.hairStyle) || {}).label || 'Short')}</small>
                    </div>
                    <div class="eh-avatar-chip-grid" role="radiogroup" aria-label="Hair styles">
                        ${opts.hairStyle.map((item) => {
                            const sel = draft.hairStyle === item.id;
                            return `<button type="button" class="eh-avatar-chip ${sel ? 'eh-avatar-chip--active' : ''}" data-eh-avatar-pick="hairStyle" data-eh-avatar-value="${escapeHtml(item.id)}" role="radio" aria-checked="${sel ? 'true' : 'false'}" ${disabledAttr}>${escapeHtml(item.label)}</button>`;
                        }).join('')}
                    </div>
                </div>
                <div class="eh-avatar-section">
                    <div class="eh-avatar-section__head">
                        <span>Hair Color</span>
                        <small>${escapeHtml((opts.hairColor.find((o) => o.id === draft.hairColor) || {}).label || 'Espresso')}</small>
                    </div>
                    <div class="eh-avatar-swatch-grid eh-avatar-swatch-grid--six" role="radiogroup" aria-label="Hair color swatches">
                        ${opts.hairColor.map((item) => {
                            const sel = draft.hairColor === item.id;
                            return `
                                <button type="button" class="eh-avatar-swatch ${sel ? 'eh-avatar-swatch--active' : ''}" data-eh-avatar-pick="hairColor" data-eh-avatar-value="${escapeHtml(item.id)}" role="radio" aria-checked="${sel ? 'true' : 'false'}" aria-label="${escapeHtml(item.label)}" title="${escapeHtml(item.label)}" ${disabledAttr}>
                                    <span class="eh-avatar-swatch__circle" style="background:${escapeHtml(item.hex)}"></span>
                                    <span class="eh-avatar-swatch__label">${escapeHtml(item.label)}</span>
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        } else if (tab === 'skin') {
            panelHtml = `
                <div class="eh-avatar-section">
                    <div class="eh-avatar-section__head">
                        <span>Skin Tone</span>
                        <small>${escapeHtml((opts.skinTone.find((o) => o.id === draft.skinTone) || {}).label || 'Tone 3')}</small>
                    </div>
                    <div class="eh-avatar-swatch-grid eh-avatar-swatch-grid--six" role="radiogroup" aria-label="Skin tone swatches">
                        ${opts.skinTone.map((item) => {
                            const sel = draft.skinTone === item.id;
                            return `
                                <button type="button" class="eh-avatar-swatch ${sel ? 'eh-avatar-swatch--active' : ''}" data-eh-avatar-pick="skinTone" data-eh-avatar-value="${escapeHtml(item.id)}" role="radio" aria-checked="${sel ? 'true' : 'false'}" aria-label="${escapeHtml(item.label)}" title="${escapeHtml(item.label)}" ${disabledAttr}>
                                    <span class="eh-avatar-swatch__circle eh-avatar-swatch__circle--lg" style="background:${escapeHtml(item.hex)}"></span>
                                    <span class="eh-avatar-swatch__label">${escapeHtml(item.label)}</span>
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        } else if (tab === 'prop' || tab === 'headwear' || tab === 'back' || tab === 'aura') {
            const slotMeta = tab === 'prop'
                ? { key: 'accessory', title: 'Held Gear & Participation Props', selected: draft.accessory, fallback: extOpts.accessory || opts.accessory }
                : tab === 'headwear'
                    ? { key: 'headwear', title: 'Headwear', selected: draftHeadwear, fallback: extOpts.headwear || [] }
                    : tab === 'back'
                        ? { key: 'backGear', title: 'Shoulder & Back Gear', selected: draftBackGear, fallback: extOpts.backGear || [] }
                        : { key: 'aura', title: 'Footstep & Presence Auras', selected: draftAura, fallback: extOpts.aura || [] };
            const slotItems = resolveSlotItems(slotMeta.key, slotMeta.fallback);
            panelHtml = `
                <div class="eh-avatar-section">
                    <div class="eh-avatar-section__head">
                        <span>${escapeHtml(slotMeta.title)}</span>
                        <small>Fun fellowship gear · never a holiness score</small>
                    </div>
                    <div class="eh-avatar-prop-grid" role="radiogroup" aria-label="${escapeHtml(slotMeta.title)}">
                        ${slotItems.map((item) => {
                            const sel = slotMeta.selected === item.id;
                            const isLocked = item.unlocked === false;
                            return `
                                <button type="button" class="eh-avatar-prop-chip eh-tier-border--${escapeHtml(item.tier || 'starter')} ${sel ? 'eh-avatar-prop-chip--active' : ''} ${isLocked ? 'eh-avatar-item--locked' : ''}" data-eh-avatar-pick="${escapeHtml(slotMeta.key)}" data-eh-avatar-value="${escapeHtml(item.id)}" role="radio" aria-checked="${sel ? 'true' : 'false'}" ${disabledAttr}>
                                    <div class="eh-avatar-prop-chip__top">
                                        <strong>${isLocked ? '🔒 ' : ''}${escapeHtml(item.label)}</strong>
                                        ${renderTierTag(item)}
                                    </div>
                                    <small>${isLocked ? `👀 Try On · ${escapeHtml(item.requirementHint || 'Locked')}` : escapeHtml(item.propNote || 'Community participation prop')}</small>
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        } else {
            // Badges tab: Pin up to 3 claimed badges + Claim unclaimed rewards + Hide My Badges & Counts humility toggle
            const badgesList = Array.isArray(unlocks && unlocks.badges) ? unlocks.badges : [];
            const pinnedSet = new Set(Array.isArray(draftEx.pinnedBadges) ? draftEx.pinnedBadges : []);
            const hideBadgesOn = Boolean(draftEx.hideBadges);
            panelHtml = `
                <div class="eh-avatar-section">
                    <div class="eh-avatar-section__head">
                        <span>Pinned Showcase Badges (${pinnedSet.size} / 3)</span>
                        <small>Real-Life faithfulness &amp; service · never a holiness score</small>
                    </div>
                    <label class="eh-privacy-toggle-row eh-avatar-humility-row">
                        <span class="eh-privacy-toggle-row__text">
                            <strong>🛡️ Hide My Badges &amp; Counts</strong>
                            <small>Keep your titles, badges, and gathering counts private on your showcase card.</small>
                        </span>
                        <input type="checkbox" class="eh-privacy-switch" data-eh-wardrobe-hide-badges="1" ${hideBadgesOn ? 'checked' : ''} ${disabledAttr}>
                    </label>
                    <div class="eh-badge-ladder-grid" role="list" aria-label="Community badges and milestones">
                        ${badgesList.map((b) => {
                            const isPinned = pinnedSet.has(b.slug);
                            const pct = Math.max(0, Math.min(100, Math.round(((Number(b.progress) || 0) / Math.max(1, Number(b.target) || 1)) * 100)));
                            return `
                                <div class="eh-badge-card eh-tier-border--${escapeHtml(b.tier || 'starter')} ${b.claimed ? 'eh-badge-card--claimed' : ''}" role="listitem">
                                    <div class="eh-badge-card__head">
                                        <strong>${escapeHtml(b.icon || '🏅')} ${escapeHtml(b.name)}</strong>
                                        ${renderTierTag(b)}
                                    </div>
                                    <small class="eh-badge-card__desc">${escapeHtml(b.howEarned || '')}</small>
                                    <div class="eh-badge-card__foot">
                                        <span class="eh-badge-card__prog">${Number(b.progress) || 0} / ${Number(b.target) || 1} ${escapeHtml(b.unitLabel || '')} (${pct}%)</span>
                                        ${b.claimable
                                            ? `<button type="button" class="eh-unlock-claim-btn eh-unlock-claim-btn--xs" data-eh-claim-unlock="${escapeHtml(b.slug)}" ${disabledAttr}>🎁 Claim</button>`
                                            : (b.claimed
                                                ? `<button type="button" class="eh-badge-pin-btn ${isPinned ? 'eh-badge-pin-btn--pinned' : ''}" data-eh-toggle-pin-badge="${escapeHtml(b.slug)}" aria-pressed="${isPinned ? 'true' : 'false'}" ${disabledAttr}>${isPinned ? '📌 Pinned' : 'Pin'}</button>`
                                                : `<span class="eh-badge-locked-tag">🔒 Locked</span>`)}
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        }

        const tabs = [
            { id: 'robe', label: 'Robe' },
            { id: 'hair', label: 'Hair' },
            { id: 'skin', label: 'Skin' },
            { id: 'prop', label: 'Prop' },
            { id: 'headwear', label: 'Headwear' },
            { id: 'back', label: 'Back' },
            { id: 'aura', label: 'Aura' },
            { id: 'badges', label: 'Badges' }
        ];
        const tabDisplayLabels = {
            robe: 'Outfits',
            hair: 'Hair',
            skin: 'Skin',
            prop: 'Gear',
            headwear: 'Headwear',
            back: 'Back',
            aura: 'Aura',
            badges: unclaimedSlugs.length > 0 ? `Badges (${unclaimedSlugs.length})` : 'Badges'
        };

        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--avatar';
        this.sheetEl.hidden = false;
        this.sheetEl.innerHTML = `
            <div id="ehAvatarModal" class="eh-sheet eh-sheet--avatar" role="dialog" aria-modal="true" aria-label="Customize Koinonia Avatar">
                <div class="eh-avatar-sheet__head">
                    <div class="eh-avatar-sheet__title">
                        <h3>👕 Customize Look</h3>
                        <p>Optional island fellowship look · never a holiness score</p>
                    </div>
                    <div class="eh-avatar-sheet__turn-bar">
                        <button type="button" class="eh-avatar-turn-btn" data-eh-avatar-turn="left" aria-label="Turn avatar left" title="Turn left">↺</button>
                        <button type="button" class="eh-avatar-turn-btn" data-eh-avatar-turn="right" aria-label="Turn avatar right" title="Turn right">↻</button>
                        <button type="button" class="eh-sheet__close" data-eh-avatar-cancel="1" aria-label="Cancel and close customizer">✕</button>
                    </div>
                </div>
                <div class="eh-avatar-tabs eh-avatar-tabs--expanded" role="tablist" aria-label="Avatar customization categories">
                    ${tabs.map((t) => {
                        const isAct = tab === t.id;
                        const labelText = tabDisplayLabels[t.id] || t.label;
                        return `<button type="button" class="eh-avatar-tab ${isAct ? 'eh-avatar-tab--active' : ''}" data-eh-avatar-tab="${escapeHtml(t.id)}" role="tab" aria-selected="${isAct ? 'true' : 'false'}">${escapeHtml(labelText)}</button>`;
                    }).join('')}
                </div>
                <div class="eh-avatar-sheet__body">
                    ${claimBannerHtml}
                    ${lockStripHtml}
                    ${errHtml}
                    ${offlineHtml}
                    ${panelHtml}
                </div>
                <div class="eh-avatar-sheet__footer">
                    <button type="button" class="eh-btn-secondary eh-avatar-footer-btn" data-eh-avatar-reset="1" ${disabledAttr}>Reset</button>
                    <button type="button" class="eh-btn-secondary eh-avatar-footer-btn" data-eh-avatar-cancel="1" ${disabledAttr}>Cancel</button>
                    <button type="button" class="eh-btn-primary eh-avatar-footer-btn eh-avatar-footer-btn--save" data-eh-avatar-save="1" ${disabledAttr || (hasLockedPreview ? 'disabled' : '')}>${saving ? 'Saving…' : (hasLockedPreview ? 'Locked Preview' : 'Save Look')}</button>
                </div>
            </div>
        `;
    },

    // ========================================================================
    // v232 — EMBER GALLERY (WALL OF FAITH + DIGITAL KEEPSAKE SHELF)
    //        & WELCOME-BACK GRACE REPORT
    // ========================================================================
    isSubgameOverlayActive() {
        const checks = [
            typeof KoinoniaSports !== 'undefined' && KoinoniaSports && typeof KoinoniaSports.isOpen === 'function' && KoinoniaSports.isOpen(),
            typeof KoinoniaStoryRescue !== 'undefined' && KoinoniaStoryRescue && typeof KoinoniaStoryRescue.isOpen === 'function' && KoinoniaStoryRescue.isOpen(),
            typeof KoinoniaObbyCore !== 'undefined' && KoinoniaObbyCore && typeof KoinoniaObbyCore.isOpen === 'function' && KoinoniaObbyCore.isOpen(),
            typeof window !== 'undefined' && window.KoinoniaDawnbreak && typeof window.KoinoniaDawnbreak.isOpen === 'function' && window.KoinoniaDawnbreak.isOpen(),
            typeof window !== 'undefined' && window.KoinoniaBuildersBay && typeof window.KoinoniaBuildersBay.isOpen === 'function' && window.KoinoniaBuildersBay.isOpen(),
            typeof window !== 'undefined' && window.KoinoniaSummitTrials && typeof window.KoinoniaSummitTrials.isOpen === 'function' && window.KoinoniaSummitTrials.isOpen()
        ];
        return checks.some(Boolean);
    },

    async fetchEmberGallery(targetYouthId = null) {
        const cleanTarget = Number(targetYouthId) > 0 ? Number(targetYouthId) : null;
        this.galleryState.loading = true;
        this.galleryState.targetYouthId = cleanTarget;
        this.galleryState.errorMsg = '';
        try {
            const url = cleanTarget
                ? `/api/koinonia/gallery?targetYouthId=${encodeURIComponent(String(cleanTarget))}`
                : '/api/koinonia/gallery';
            const res = await fetch(url, {
                method: 'GET',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.galleryState.data = data;
                this.galleryState.loaded = true;
                this.galleryState.errorMsg = '';
                if (data.isSelf && this.avatarState && this.avatarState.savedExtras) {
                    const rp = data.roomPrivacy === 'community' ? 'community' : 'private';
                    this.avatarState.savedExtras.roomPrivacy = rp;
                    if (this.avatarState.draftExtras) this.avatarState.draftExtras.roomPrivacy = rp;
                }
            } else {
                this.galleryState.data = null;
                this.galleryState.errorMsg = (data && (data.message || data.error)) || 'Could not load Ember Gallery right now.';
            }
        } catch (_err) {
            this.galleryState.errorMsg = 'Ember Gallery needs an internet connection to load your framed memories.';
        } finally {
            this.galleryState.loading = false;
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehEmberGalleryModal')) {
                this.renderEmberGalleryModal();
            }
        }
    },

    async openEmberGalleryModal(targetYouthId = null) {
        this.audio.playSoftClick();
        this.closeHudPopovers(false);
        if (this.greetState && this.greetState.open) {
            this.greetState.open = false;
            this.renderHUD();
        }
        const isGuestPublic = Boolean(this.publicModeState && this.publicModeState.actorMode === 'guest');
        this.galleryState.zoomedEventId = null;
        this.galleryState.errorMsg = '';
        if (isGuestPublic && !targetYouthId) {
            this.galleryState.loading = false;
            this.galleryState.data = {
                ok: true,
                isSelf: true,
                ownerDisplayName: this.getLocalPlayerDisplayName(),
                roomPrivacy: 'private',
                wallOfFaith: [],
                digitalKeepsakeShelf: [],
                emptyCuriosityFrames: 3,
                nextUpcomingEvent: null,
                pastoralNote: 'Every Wall of Faith frame celebrates real-life gathering, grace, and fellowship — never a holiness score.'
            };
            this.renderEmberGalleryModal();
            return;
        }
        this.galleryState.data = null;
        this.galleryState.loading = true;
        this.renderEmberGalleryModal();
        await this.fetchEmberGallery(targetYouthId);
    },

    async selectGalleryFramePhoto(eventId, photoUrl) {
        const eId = Number(eventId);
        const url = String(photoUrl || '').trim();
        if (!Number.isInteger(eId) || eId <= 0 || !url || this.galleryState.savingFrame) return;
        this.galleryState.savingFrame = true;
        this.galleryState.errorMsg = '';
        if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehEmberGalleryModal')) {
            this.renderEmberGalleryModal();
        }
        try {
            const idempotencyKey = `fog-koinonia-frame-${eId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            const res = await fetch('/api/koinonia/gallery/frame', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-Idempotency-Key': idempotencyKey
                },
                credentials: 'same-origin',
                body: JSON.stringify({ eventId: eId, photoUrl: url })
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok && data.frame) {
                if (this.galleryState.data && Array.isArray(this.galleryState.data.wallOfFaith)) {
                    this.galleryState.data.wallOfFaith = this.galleryState.data.wallOfFaith.map((f) => (
                        Number(f.eventId) === eId ? { ...f, ...data.frame } : f
                    ));
                }
                this.showToast('🖼️ Wall of Faith frame updated!');
            } else {
                this.galleryState.errorMsg = (data && (data.message || data.error)) || 'Could not update frame photo.';
            }
        } catch (_err) {
            this.galleryState.errorMsg = 'Updating a framed photo requires an internet connection.';
        } finally {
            this.galleryState.savingFrame = false;
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehEmberGalleryModal')) {
                this.renderEmberGalleryModal();
            }
        }
    },

    async toggleGalleryRoomPrivacy(nextPrivacy) {
        const clean = nextPrivacy === 'community' ? 'community' : 'private';
        if (this.galleryState.savingPrivacy) return;
        this.galleryState.savingPrivacy = true;
        this.galleryState.errorMsg = '';
        if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehEmberGalleryModal')) {
            this.renderEmberGalleryModal();
        }
        try {
            const idempotencyKey = `fog-koinonia-privacy-${clean}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            const res = await fetch('/api/koinonia/avatar', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-Idempotency-Key': idempotencyKey
                },
                credentials: 'same-origin',
                body: JSON.stringify({ roomPrivacy: clean })
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                if (this.galleryState.data) this.galleryState.data.roomPrivacy = clean;
                if (this.avatarState && this.avatarState.savedExtras) this.avatarState.savedExtras.roomPrivacy = clean;
                if (this.avatarState && this.avatarState.draftExtras) this.avatarState.draftExtras.roomPrivacy = clean;
                this.showToast(clean === 'community'
                    ? '🌍 Ember Gallery is now Community Visible so friends can celebrate with you.'
                    : '🔒 Ember Gallery is now Private (only visible to you).');
            } else {
                this.galleryState.errorMsg = (data && (data.message || data.error)) || 'Unable to update gallery privacy.';
            }
        } catch (_err) {
            this.galleryState.errorMsg = 'Updating gallery privacy requires an internet connection.';
        } finally {
            this.galleryState.savingPrivacy = false;
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehEmberGalleryModal')) {
                this.renderEmberGalleryModal();
            }
        }
    },

    renderEmberGalleryModal() {
        if (!this.sheetEl) return;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;

        const data = this.galleryState.data;
        const loading = Boolean(this.galleryState.loading);
        const errMsg = this.galleryState.errorMsg || '';
        const isSelf = !data || data.isSelf !== false;
        const ownerName = data && data.ownerDisplayName ? data.ownerDisplayName : this.getLocalPlayerDisplayName();
        const roomPrivacy = (data && data.roomPrivacy === 'community') ? 'community' : 'private';
        const wallFrames = (data && Array.isArray(data.wallOfFaith)) ? data.wallOfFaith : [];
        const keepsakes = (data && Array.isArray(data.digitalKeepsakeShelf)) ? data.digitalKeepsakeShelf : [];
        const emptyCount = data ? (Number(data.emptyCuriosityFrames) || 0) : 3;
        const nextEv = data && data.nextUpcomingEvent ? data.nextUpcomingEvent : null;
        const zoomedId = Number(this.galleryState.zoomedEventId) || null;
        const zoomedFrame = zoomedId ? wallFrames.find((f) => Number(f.eventId) === zoomedId) : null;

        const headerControlsHtml = isSelf
            ? `<div class="eh-gallery-controls-bar">
                    <button type="button" class="eh-btn-secondary eh-gallery-ctrl-btn" data-eh-open-grace-report="1">✨ Grace Report</button>
                    <div class="eh-gallery-privacy-group" role="group" aria-label="Room Privacy">
                        <span class="eh-gallery-privacy-label">Gallery:</span>
                        <button type="button" class="eh-gallery-privacy-btn ${roomPrivacy === 'private' ? 'is-active' : ''}" data-eh-gallery-privacy="private" aria-pressed="${roomPrivacy === 'private' ? 'true' : 'false'}" ${this.galleryState.savingPrivacy ? 'disabled' : ''}>🔒 Private</button>
                        <button type="button" class="eh-gallery-privacy-btn ${roomPrivacy === 'community' ? 'is-active' : ''}" data-eh-gallery-privacy="community" aria-pressed="${roomPrivacy === 'community' ? 'true' : 'false'}" ${this.galleryState.savingPrivacy ? 'disabled' : ''}>🌍 Community Visible</button>
                    </div>
               </div>`
            : `<div class="eh-gallery-controls-bar">
                    <span class="eh-mirror-pill eh-mirror-pill--verified">🌍 Visiting Community Gallery</span>
                    <button type="button" class="eh-btn-secondary eh-gallery-ctrl-btn" data-eh-open-ember-gallery="1">← My Ember Gallery</button>
               </div>`;

        let zoomHtml = '';
        if (zoomedFrame) {
            const zIsSteward = zoomedFrame.frameStyle === 'gold_steward';
            const zPhotos = Array.isArray(zoomedFrame.availablePhotos) ? zoomedFrame.availablePhotos : [];
            const zImgHtml = zoomedFrame.selectedPhotoUrl
                ? `<img src="${escapeHtml(zoomedFrame.selectedPhotoUrl)}" alt="${escapeHtml(zoomedFrame.eventName)}" class="eh-gallery-zoom__img">`
                : `<div class="eh-gallery-stamp eh-gallery-stamp--lg">
                        <span class="eh-gallery-stamp__seal" aria-hidden="true">${escapeHtml((zoomedFrame.fallbackStamp && zoomedFrame.fallbackStamp.badgeIcon) || '🔥')}</span>
                        <strong>${escapeHtml(zoomedFrame.eventName)}</strong>
                        <span>${escapeHtml(zoomedFrame.eventDate || 'FOG Gathering')} · ${escapeHtml(zoomedFrame.siteName || 'FOG Center')}</span>
                        <small>${escapeHtml((zoomedFrame.fallbackStamp && zoomedFrame.fallbackStamp.subtitle) || 'Verified Gathering Memory')}</small>
                   </div>`;
            const pickerStripHtml = (isSelf && zPhotos.length > 1)
                ? `<div class="eh-gallery-picker" data-eh-gallery-photo-picker="1">
                        <div class="eh-gallery-picker__head">🖼️ Pick Event Photo (${zPhotos.length} highlights)</div>
                        <div class="eh-gallery-picker__strip">
                            ${zPhotos.map((ph, idx) => {
                                const isSel = ph.url === zoomedFrame.selectedPhotoUrl;
                                return `<button type="button" class="eh-gallery-pick-thumb ${isSel ? 'is-selected' : ''}" data-eh-gallery-pick-photo="${escapeHtml(ph.url)}" data-eh-gallery-event-id="${Number(zoomedFrame.eventId)}" ${this.galleryState.savingFrame ? 'disabled' : ''} title="${escapeHtml(ph.caption || `Highlight ${idx + 1}`)}">
                                    <img src="${escapeHtml(ph.url)}" alt="${escapeHtml(ph.caption || `Highlight ${idx + 1}`)}" loading="lazy">
                                    <span>${isSel ? '✓ Framed' : (ph.source === 'poster' ? 'Poster' : `Photo ${idx + 1}`)}</span>
                                </button>`;
                            }).join('')}
                        </div>
                   </div>`
                : '';
            zoomHtml = `
                <div id="ehGalleryZoomPanel" class="eh-gallery-zoom-panel ${zIsSteward ? 'eh-gallery-zoom-panel--steward' : 'eh-gallery-zoom-panel--gatherer'}">
                    <div class="eh-gallery-zoom__head">
                        <div>
                            <span class="eh-gallery-frame-badge ${zIsSteward ? 'eh-gallery-frame-badge--steward' : 'eh-gallery-frame-badge--gatherer'}">${zIsSteward ? '🌟 Gold-Trimmed Steward Frame' : '🪵 Warm Oak Gatherer Frame'}</span>
                            <h4>${escapeHtml(zoomedFrame.eventName)}</h4>
                            <p>${escapeHtml(zoomedFrame.eventDate || '')}${zoomedFrame.siteName ? ` · ${escapeHtml(zoomedFrame.siteName)}` : ''}${zoomedFrame.servedRole ? ` · Served as ${escapeHtml(zoomedFrame.servedRole)}` : ''}</p>
                        </div>
                        <button type="button" class="eh-btn-secondary eh-gallery-ctrl-btn" data-eh-gallery-zoom-close="1">✕ Close View</button>
                    </div>
                    <div class="eh-gallery-zoom__media">${zImgHtml}</div>
                    ${pickerStripHtml}
                </div>
            `;
        }

        let wallContentHtml = '';
        if (loading) {
            wallContentHtml = '<div class="eh-gallery-loading">🖼️ Arranging your sunlit Wall of Faith gallery…</div>';
        } else if (errMsg) {
            wallContentHtml = `<div class="eh-coop-error" role="alert">${escapeHtml(errMsg)}</div>`;
        } else if (wallFrames.length > 0) {
            wallContentHtml = `
                <div class="eh-gallery-grid" data-eh-wall-of-faith="1">
                    ${wallFrames.map((frame) => {
                        const isSteward = frame.frameStyle === 'gold_steward';
                        const photoCount = Array.isArray(frame.availablePhotos) ? frame.availablePhotos.length : 0;
                        const mediaHtml = frame.selectedPhotoUrl
                            ? `<img src="${escapeHtml(frame.selectedPhotoUrl)}" alt="${escapeHtml(frame.eventName)}" class="eh-gallery-frame__img" loading="lazy">`
                            : `<div class="eh-gallery-stamp">
                                    <span class="eh-gallery-stamp__seal" aria-hidden="true">${escapeHtml((frame.fallbackStamp && frame.fallbackStamp.badgeIcon) || '🔥')}</span>
                                    <strong>${escapeHtml((frame.fallbackStamp && frame.fallbackStamp.title) || frame.eventName)}</strong>
                                    <small>${escapeHtml((frame.fallbackStamp && frame.fallbackStamp.subtitle) || 'Commemorative Stamp')}</small>
                               </div>`;
                        return `
                            <button type="button" class="eh-gallery-frame ${isSteward ? 'eh-gallery-frame--steward' : 'eh-gallery-frame--gatherer'}" data-eh-gallery-zoom-event="${Number(frame.eventId)}">
                                <div class="eh-gallery-frame__mat">${mediaHtml}</div>
                                <div class="eh-gallery-frame__plaque">
                                    <div class="eh-gallery-frame__title">${escapeHtml(frame.eventName)}</div>
                                    <div class="eh-gallery-frame__meta">${escapeHtml(frame.eventDate || 'FOG Gathering')}${frame.siteName ? ` · ${escapeHtml(frame.siteName)}` : ''}</div>
                                    <div class="eh-gallery-frame__tags">
                                        <span class="eh-gallery-frame-badge ${isSteward ? 'eh-gallery-frame-badge--steward' : 'eh-gallery-frame-badge--gatherer'}">${isSteward ? `🌟 ${escapeHtml(frame.servedRole)}` : '🪵 Gatherer Memory'}</span>
                                        ${isSelf && photoCount > 1 ? `<span class="eh-gallery-frame-pick-hint">🖼️ ${photoCount} photos</span>` : ''}
                                    </div>
                                </div>
                            </button>
                        `;
                    }).join('')}
                </div>
            `;
        } else {
            const slots = Math.max(1, Math.min(3, emptyCount || 3));
            const curiosityHtml = Array.from({ length: slots }, (_, idx) => `
                <div class="eh-gallery-curiosity-frame" data-eh-curiosity-frame="${idx + 1}">
                    <span class="eh-gallery-curiosity-frame__icon" aria-hidden="true">${idx === 0 ? '✨' : (idx === 1 ? '🔥' : '🤝')}</span>
                    <strong>${idx === 0 ? 'Your First Wall of Faith Memory' : (idx === 1 ? 'Gathering & Fellowship Frame' : 'Steward Serving Frame')}</strong>
                    <p>${idx === 0
                        ? 'Check in at our next real-life gathering to hang your first photo!'
                        : 'Every FOG gathering you attend adds a warm framed keepsake here.'}</p>
                </div>
            `).join('');
            const nextEvBannerHtml = nextEv
                ? `<div class="eh-gallery-next-ev">
                        <div>
                            <strong>📅 Up Next: ${escapeHtml(nextEv.name)}</strong>
                            <small>${escapeHtml(nextEv.eventDate || '')}${nextEv.timeLabel12h ? ` · ${escapeHtml(nextEv.timeLabel12h)}` : ''}${nextEv.venue ? ` · ${escapeHtml(nextEv.venue)}` : ''}</small>
                        </div>
                        <button type="button" class="eh-btn-primary eh-gallery-ctrl-btn" data-eh-open-upcoming-events="1">📅 Upcoming Events &amp; Pre-Register</button>
                   </div>`
                : `<div class="eh-gallery-next-ev">
                        <div>
                            <strong>📅 Ready for your next FOG gathering?</strong>
                            <small>There is always a warm seat waiting for you — check upcoming events anytime.</small>
                        </div>
                        <button type="button" class="eh-btn-primary eh-gallery-ctrl-btn" data-eh-open-upcoming-events="1">📅 Upcoming Events &amp; Pre-Register</button>
                   </div>`;
            wallContentHtml = `
                <div class="eh-gallery-curiosity-grid">${curiosityHtml}</div>
                ${nextEvBannerHtml}
            `;
        }

        const keepsakeShelfHtml = `
            <section class="eh-keepsake-shelf" data-eh-keepsake-shelf="1" aria-label="Digital Keepsake Shelf">
                <div class="eh-keepsake-shelf__head">
                    <div>
                        <h4>🪵 Digital Keepsake Shelf</h4>
                        <p>Fun island game trophies (Story Rescue, Dawnbreak, Sports Fest, Summit Trials) — displayed humbly beside your higher-value Wall of Faith.</p>
                    </div>
                    <span class="eh-keepsake-tier-pill">Digital Keepsakes</span>
                </div>
                ${keepsakes.length > 0
                    ? `<div class="eh-keepsake-grid">
                            ${keepsakes.map((k) => `
                                <div class="eh-keepsake-card ${k.claimed ? 'is-claimed' : (k.earned ? 'is-claimable' : 'is-locked')}">
                                    <span class="eh-keepsake-card__icon" aria-hidden="true">${escapeHtml(k.icon || '🏅')}</span>
                                    <div class="eh-keepsake-card__body">
                                        <strong>${escapeHtml(k.name)}</strong>
                                        <small>${k.claimed ? '✓ On Shelf' : (k.claimable ? '🎁 Ready to Claim' : `${Number(k.progress) || 0} / ${Number(k.target) || 1} ${escapeHtml(k.unitLabel || '')}`)}</small>
                                    </div>
                                </div>
                            `).join('')}
                       </div>`
                    : '<p class="eh-mirror-muted">Complete island adventures to place compact digital keepsakes along this wooden shelf.</p>'}
            </section>
        `;

        this.sheetEl.innerHTML = `
            <div id="ehEmberGalleryModal" class="eh-sheet eh-sheet--wide eh-sheet--gallery" role="dialog" aria-modal="true" aria-label="Ember Gallery and Wall of Faith">
                <div class="eh-sheet__head eh-gallery-head">
                    <div class="eh-sheet__title-wrap">
                        <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo eh-brand-logo--sm">
                        <div>
                            <div class="eh-brand-pill__micro">EMBER GALLERY · WALL OF FAITH</div>
                            <h3>🖼️ ${isSelf ? 'My Ember Gallery' : `${escapeHtml(ownerName)}’s Ember Gallery`}</h3>
                            <p>Celebrating real-life gatherings, grace, and faithfulness together</p>
                        </div>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close Ember Gallery">✕</button>
                </div>
                <div class="eh-sheet__body" data-scrollable="1">
                    ${headerControlsHtml}
                    ${zoomHtml}
                    <section class="eh-gallery-wall" aria-label="Wall of Faith">
                        <div class="eh-gallery-wall__head">
                            <div>
                                <h4>🔥 Wall of Faith</h4>
                                <p>Verified FOG gatherings framed in warm oak — and gold-trimmed frames for events where you served.</p>
                            </div>
                            <span class="eh-mirror-pill eh-mirror-pill--gold">${wallFrames.length} ${wallFrames.length === 1 ? 'Frame' : 'Frames'}</span>
                        </div>
                        ${wallContentHtml}
                    </section>
                    ${keepsakeShelfHtml}
                    <div class="eh-blessings-note">💛 ${escapeHtml((data && data.pastoralNote) || 'Every Wall of Faith frame celebrates real-life gathering, grace, and fellowship — never a holiness score.')}</div>
                </div>
            </div>
        `;
    },

    async fetchGraceReport({ autoOpenIfDue = false } = {}) {
        if (this.graceReportState.loading) return;
        this.graceReportState.loading = true;
        this.graceReportState.errorMsg = '';
        try {
            const res = await fetch('/api/koinonia/grace-report', {
                method: 'GET',
                headers: { Accept: 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.graceReportState.data = data;
                this.graceReportState.loaded = true;
                this.graceReportState.errorMsg = '';
                if (autoOpenIfDue && data.shouldAutoOpen === true && !this.graceReportState.autoChecked) {
                    this.graceReportState.autoChecked = true;
                    const busy = !this.isOpenFlag
                        || this.mode !== 'sanctuary'
                        || Boolean(this.sheetEl && !this.sheetEl.hidden)
                        || Boolean(this.briefingEl && !this.briefingEl.hidden)
                        || Boolean(this.avatarState && this.avatarState.open)
                        || this.isSubgameOverlayActive();
                    if (!busy) {
                        this.renderGraceReportModal();
                    }
                }
            } else {
                this.graceReportState.errorMsg = (data && (data.message || data.error)) || 'Could not load Welcome-Back Grace Report.';
            }
        } catch (_err) {
            this.graceReportState.errorMsg = 'Grace Report needs an internet connection to refresh.';
        } finally {
            this.graceReportState.loading = false;
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehGraceReportModal')) {
                this.renderGraceReportModal();
            }
        }
    },

    async openGraceReportModal() {
        this.audio.playSoftClick();
        this.closeHudPopovers(false);
        this.graceReportState.errorMsg = '';
        this.renderGraceReportModal();
        await this.fetchGraceReport({ autoOpenIfDue: false });
    },

    async dismissGraceReportModal({ openGalleryAfter = false } = {}) {
        if (this.graceReportState.dismissing) return;
        this.graceReportState.dismissing = true;
        try {
            const res = await fetch('/api/koinonia/grace-report/dismiss', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({})
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok && this.graceReportState.data) {
                this.graceReportState.data.shouldAutoOpen = false;
                this.graceReportState.data.graceReportSeenAt = data.graceReportSeenAt || new Date().toISOString();
            }
        } catch (_err) {
            // Non-blocking dismiss
        } finally {
            this.graceReportState.dismissing = false;
            if (openGalleryAfter) {
                void this.openEmberGalleryModal(null);
            } else {
                this.closeSheet();
            }
        }
    },

    async claimRewardsFromGraceReport() {
        if (this.graceReportState.claiming) return;
        this.graceReportState.claiming = true;
        if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehGraceReportModal')) {
            this.renderGraceReportModal();
        }
        try {
            await this.claimUnlockMilestone({ claimAll: true });
            await this.fetchGraceReport({ autoOpenIfDue: false });
        } finally {
            this.graceReportState.claiming = false;
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehGraceReportModal')) {
                this.renderGraceReportModal();
            }
        }
    },

    renderGraceReportModal() {
        if (!this.sheetEl) return;
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;

        const data = this.graceReportState.data;
        const loading = Boolean(this.graceReportState.loading && !data);
        const errMsg = this.graceReportState.errorMsg || '';
        const rl = (data && data.realLifeHighlights) || {};
        const play = (data && data.koinoniaPlayRecap) || {};
        const nextEv = (data && data.nextWeekSpotlight) || null;

        const recentEvents = Array.isArray(rl.recentEvents) ? rl.recentEvents : [];
        const realLifeUnlocks = Array.isArray(rl.realLifeUnlocks) ? rl.realLifeUnlocks : [];
        const recentPlays = Array.isArray(play.recentPlays) ? play.recentPlays : [];
        const unclaimedCount = Number(play.unclaimedRewardsCount) || 0;

        const section1Html = `
            <section class="eh-grace-section eh-grace-section--reallife" aria-label="Real-Life Highlights and Unlocks">
                <div class="eh-grace-section__head">
                    <h4>1. Real-Life Highlights &amp; Unlocks</h4>
                    <span class="eh-mirror-pill eh-mirror-pill--gold">Top Spotlight</span>
                </div>
                <div class="eh-grace-stats-row">
                    <div class="eh-grace-stat">
                        <strong>${Number(rl.totalAttendedEvents) || 0}</strong>
                        <span>Gatherings Attended</span>
                    </div>
                    <div class="eh-grace-stat">
                        <strong>${Number(rl.totalServedEvents) || 0}</strong>
                        <span>Events Served</span>
                    </div>
                    <div class="eh-grace-stat">
                        <strong>${Number(rl.newFramedPhotosCount) || 0}</strong>
                        <span>Wall Frames Added</span>
                    </div>
                    <div class="eh-grace-stat">
                        <strong>+${Number(rl.realLifeLifePointsEarned) || 0}</strong>
                        <span>Real-Life LP</span>
                    </div>
                </div>
                ${recentEvents.length > 0
                    ? `<div class="eh-grace-event-strip">
                            ${recentEvents.slice(0, 4).map((ev) => `
                                <div class="eh-grace-event-chip ${ev.frameStyle === 'gold_steward' ? 'is-steward' : ''}">
                                    ${ev.photoUrl ? `<img src="${escapeHtml(ev.photoUrl)}" alt="${escapeHtml(ev.eventName)}" class="eh-grace-event-chip__thumb" loading="lazy">` : `<span class="eh-grace-event-chip__stamp" aria-hidden="true">${ev.frameStyle === 'gold_steward' ? '🌟' : '🔥'}</span>`}
                                    <div class="eh-grace-event-chip__copy">
                                        <strong>${escapeHtml(ev.eventName)}</strong>
                                        <small>${escapeHtml(ev.eventDate || '')}${ev.servedRole ? ` · Served (${escapeHtml(ev.servedRole)})` : ''}</small>
                                    </div>
                                </div>
                            `).join('')}
                       </div>`
                    : ''}
                ${realLifeUnlocks.length > 0
                    ? `<div class="eh-grace-badges-wrap">
                            ${realLifeUnlocks.slice(0, 6).map((b) => `<span class="eh-mirror-badge eh-mirror-badge--gold">${escapeHtml(b.icon || '✨')} ${escapeHtml(b.name)}</span>`).join('')}
                       </div>`
                    : ''}
                <p class="eh-grace-encouragement">💛 ${escapeHtml(rl.encouragementCopy || 'There is always a warm seat waiting for you at our next real-life gathering — no pressure, just grace and fellowship.')}</p>
            </section>
        `;

        const section2Html = `
            <section class="eh-grace-section" aria-label="Koinonia Play Recap">
                <div class="eh-grace-section__head">
                    <h4>2. Koinonia Play Recap</h4>
                    <span class="eh-mirror-pill">✨ ${Number(play.sparksTotal) || 0} Sparks</span>
                </div>
                ${unclaimedCount > 0
                    ? `<div class="eh-grace-claim-callout">
                            <span>🎁 You have <strong>${unclaimedCount}</strong> ready-to-claim ${unclaimedCount === 1 ? 'reward' : 'rewards'} waiting!</span>
                            <button type="button" class="eh-btn-primary eh-gallery-ctrl-btn" data-eh-grace-claim-rewards="1" ${this.graceReportState.claiming ? 'disabled' : ''}>${this.graceReportState.claiming ? 'Claiming…' : `🎁 Claim Rewards (${unclaimedCount})`}</button>
                       </div>`
                    : ''}
                ${recentPlays.length > 0
                    ? `<div class="eh-grace-play-list">
                            ${recentPlays.slice(0, 4).map((p) => `
                                <div class="eh-grace-play-row">
                                    <span aria-hidden="true">${escapeHtml(p.icon || '🎮')}</span>
                                    <strong>${escapeHtml(p.label)}</strong>
                                    <small>${escapeHtml(p.detail || '')}</small>
                                </div>
                            `).join('')}
                       </div>`
                    : `<p class="eh-mirror-muted">${escapeHtml(play.summaryCopy || 'Try Bible Story Rescue, Dawnbreak, Sports Fest, or Summit Trials anytime for fellowship fun!')}</p>`}
            </section>
        `;

        const section3Html = `
            <section class="eh-grace-section eh-grace-section--nextweek" aria-label="Next Week in Real Life">
                <div class="eh-grace-section__head">
                    <h4>3. Next Week in Real Life</h4>
                    <span class="eh-mirror-pill eh-mirror-pill--verified">${nextEv && nextEv.alreadyPreRegistered ? '✓ Pre-Registered' : 'Upcoming Gathering'}</span>
                </div>
                ${nextEv
                    ? `<div class="eh-grace-spotlight-card">
                            ${nextEv.posterUrl ? `<img src="${escapeHtml(nextEv.posterUrl)}" alt="${escapeHtml(nextEv.name)}" class="eh-grace-spotlight__poster" loading="lazy">` : '<div class="eh-grace-spotlight__poster eh-grace-spotlight__poster--fallback" aria-hidden="true">🔥</div>'}
                            <div class="eh-grace-spotlight__body">
                                <strong>${escapeHtml(nextEv.name)}</strong>
                                <div class="eh-grace-spotlight__meta">📅 ${escapeHtml(nextEv.eventDate || '')}${nextEv.timeLabel12h ? ` · 🕒 ${escapeHtml(nextEv.timeLabel12h)}` : ''}</div>
                                <div class="eh-grace-spotlight__meta">📍 ${escapeHtml(nextEv.venue || nextEv.siteName || 'FOG Center')}</div>
                                <p class="eh-grace-spotlight__teaser">✨ ${escapeHtml(nextEv.unlockTeaser || 'Pre-register & check in to unlock Promise Keeper + your next Wall of Faith photo!')}</p>
                                <button type="button" class="eh-btn-primary eh-gallery-ctrl-btn" data-eh-open-upcoming-events="1">${nextEv.alreadyPreRegistered ? '📅 View Event Details' : '🎟️ 1-Tap Pre-Register / View Event'}</button>
                            </div>
                       </div>`
                    : `<div class="eh-grace-spotlight-empty">
                            <p>Check the Events tab to see our next FOG gathering and save your seat with one tap.</p>
                            <button type="button" class="eh-btn-secondary eh-gallery-ctrl-btn" data-eh-open-upcoming-events="1">📅 View Upcoming Events</button>
                       </div>`}
            </section>
        `;

        this.sheetEl.innerHTML = `
            <div id="ehGraceReportModal" class="eh-sheet eh-sheet--wide eh-sheet--grace-report" role="dialog" aria-modal="true" aria-label="Welcome-Back Grace Report">
                <div class="eh-sheet__head eh-grace-head">
                    <div class="eh-sheet__title-wrap">
                        <img src="/img/logo.png" alt="FOG Portal" class="eh-brand-logo eh-brand-logo--sm">
                        <div>
                            <div class="eh-brand-pill__micro">WELCOME BACK · GRACE REPORT</div>
                            <h3>✨ Welcome Back, ${escapeHtml(this.getLocalPlayerDisplayName())}!</h3>
                            <p>Celebrating real-life gatherings, joyful play, and what’s up next</p>
                        </div>
                    </div>
                    <button type="button" class="eh-sheet__close" data-eh-grace-dismiss="1" aria-label="Dismiss Grace Report">✕</button>
                </div>
                <div class="eh-sheet__body" data-scrollable="1">
                    ${loading ? '<div class="eh-gallery-loading">✨ Preparing your Welcome-Back Grace Report…</div>' : ''}
                    ${errMsg ? `<div class="eh-coop-error" role="alert">${escapeHtml(errMsg)}</div>` : ''}
                    ${!loading ? `${section1Html}${section2Html}${section3Html}` : ''}
                </div>
                <div class="eh-sheet__footer eh-grace-footer">
                    <button type="button" class="eh-btn-secondary" data-eh-grace-open-gallery="1">🖼️ Open Ember Gallery</button>
                    <button type="button" class="eh-btn-primary" data-eh-grace-dismiss="1" ${this.graceReportState.dismissing ? 'disabled' : ''}>${this.graceReportState.dismissing ? 'Opening Island…' : 'Continue to Island'}</button>
                </div>
            </div>
        `;
    },

    openGreetPopover(youthId, rawName, ring = 'inner') {
        const id = Number(youthId);
        if (!Number.isInteger(id) || id <= 0 || id === this.getMyYouthId()) return;
        const matched = this.findPresencePeerRecord(id, null);
        this.audio.playSoftClick();
        this.hudState.statusPopoverOpen = false;
        this.hudState.actionsPopoverOpen = false;
        this.greetState.open = true;
        this.greetState.targetYouthId = id;
        this.greetState.targetActorKey = matched && matched.actorKey ? String(matched.actorKey) : null;
        this.greetState.targetName = formatAvatarFirstName(rawName || (matched && (matched.displayName || matched.firstName)) || 'Friend');
        this.greetState.targetRing = ring === 'outer' ? 'outer' : 'inner';
        this.greetState.targetBadgeKind = (matched && matched.badgeKind) || 'member';
        this.greetState.targetShowcase = (matched && matched.showcase) || null;
        this.greetState.activeTooltipSlug = null;
        this.renderHUD();
    },

    closeGreetPopover() {
        if (!this.greetState.open) return;
        this.greetState.open = false;
        if (this.sanctuaryCtx && this.sanctuaryCtx.outerCrowdManager) {
            this.sanctuaryCtx.outerCrowdManager.setFocusMember(null);
        }
        this.renderHUD();
    },

    async sendQuickGreet(presetKey) {
        if (this.greetState.sending || !this.greetState.targetYouthId) return;
        const targetId = Number(this.greetState.targetYouthId);
        const targetName = formatAvatarFirstName(this.greetState.targetName || 'Friend');
        const reactionCode = String(this.greetState.selectedReaction || 'clap');
        const cleanPreset = String(presetKey || 'god_bless');
        const emoji = (this.fellowshipState.reactions && this.fellowshipState.reactions[reactionCode]) || '🙏';

        this.greetState.sending = true;
        this.renderHUD();

        this.audio.playBlessingComet();
        this.spawnReactionFloatOverAvatar(targetId, emoji);

        try {
            const res = await fetch('/api/koinonia/fellowship/cheers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({
                    to_youth_id: targetId,
                    reaction_code: reactionCode,
                    preset_key: cleanPreset
                })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.ok) {
                this.fellowshipState.sentTodayCount = Number(data.sentTodayCount) || (this.fellowshipState.sentTodayCount + 1);
                this.fellowshipState.remainingToday = Number(data.remainingToday ?? Math.max(0, (Number(this.fellowshipState.dailyLimit) || 10) - this.fellowshipState.sentTodayCount));
                const sparkAwarded = Number(data.rewards && data.rewards.fellowshipSparks) || 0;
                if (sparkAwarded > 0 && this.state && this.state.profile) {
                    this.state.profile.ember_sparks = (Number(this.state.profile.ember_sparks) || 0) + sparkAwarded;
                }
                const phraseText = (data.cheer && data.cheer.preset_label) || 'God bless!';
                const suffix = sparkAwarded > 0
                    ? `+${sparkAwarded} Fellowship spark`
                    : `${this.fellowshipState.remainingToday} left today`;
                this.showToast(`${emoji} Greeted ${targetName}: "${phraseText}" (${suffix})`);
                this.greetState.open = false;
            } else {
                this.showToast((data && data.error) || 'Could not send greeting right now.');
            }
        } catch (_err) {
            this.showToast('Unable to send greeting while offline.');
        } finally {
            this.greetState.sending = false;
            this.renderHUD();
        }
    },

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
                    <span class="eh-mirror-pill ${incognitoOn ? 'eh-mirror-pill--accent' : ''}">${incognitoOn ? 'Hidden (Incognito)' : 'Community Visible'}</span>
                </div>
                ${prefErr}
                <p class="eh-mirror-muted">Grow quietly or alongside friends — your choice anytime, with zero pressure.</p>
                <label class="eh-privacy-toggle-row">
                    <span class="eh-privacy-toggle-row__text">
                        <strong>🔒 Incognito Mode</strong>
                        <small>Hide my avatar &amp; name from teammates and leaderboards</small>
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
                this.preferencesState.koinonia_alias = data.preferences.koinonia_alias ? String(data.preferences.koinonia_alias).trim() : '';
                this.preferencesState.aliasLoaded = true;
                if (this.preferencesState.koinonia_alias) this.updateLocalPlayerName(this.preferencesState.koinonia_alias);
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
        const settingsOpen = Boolean(this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehSettingsModal'));
        if (shareOpen) this.renderShareModal();
        if (mirrorOpen) this.renderMirrorModal();
        if (settingsOpen) this.renderSettingsModal();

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
                    void this.sendPresenceHeartbeat({ forcePush: true });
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
            } else if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehSettingsModal')) {
                this.renderSettingsModal();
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
            inviteEventTitle: nextEvent && nextEvent.title ? String(nextEvent.title) : '',
            avatar: this.avatarState && this.avatarState.saved ? { ...this.avatarState.saved } : null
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

                    ${this.buildPostcardNamePrivacyCardHtml()}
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

    closeSheet(force = false) {
        if (!this.sheetEl) return;
        if (!force && this.aliasGateActive && this.sheetEl.querySelector('#ehMemberAliasModal')) {
            this.showToast('Please choose a Koinonia nickname first to protect your real name.');
            return;
        }
        const wasCoopLobby = Boolean(this.sheetEl.querySelector('#ehCoopModal'));
        const wasAvatarModal = Boolean(this.sheetEl.querySelector('#ehAvatarModal') || (this.avatarState && this.avatarState.open));
        if (wasAvatarModal) {
            this.cancelAvatarCustomization({ skipCloseSheet: true });
        }
        this.sheetEl.hidden = true;
        this.sheetEl.innerHTML = '';
        this.sheetEl.className = 'eh-sheet-backdrop';
        if (wasCoopLobby && this.mode === 'sanctuary' && this.coopState.room && this.coopState.room.status === 'lobby') {
            this.leaveCoopRoom(true);
        }
        if (this.isOpenFlag && this.mode === 'sanctuary') {
            this.renderHUD();
        }
    },

    showToast(message, dark = false) {
        const html = `<div class="eh-toast ${dark ? 'eh-toast--dark' : ''}">${escapeHtml(message)}</div>`;
        const region = this.hudEl && this.hudEl.querySelector('[data-eh-toast-region]');
        if (region) {
            region.innerHTML = html;
        }
        // Also mirror into a top-layer toast slot on overlayEl so messages are NEVER hidden behind open modals
        let topSlot = this.overlayEl && this.overlayEl.querySelector('[data-eh-top-toast]');
        if (!topSlot && this.overlayEl && typeof document !== 'undefined' && typeof document.createElement === 'function') {
            topSlot = document.createElement('div');
            topSlot.className = 'eh-top-toast-layer';
            topSlot.setAttribute('data-eh-top-toast', '1');
            this.overlayEl.appendChild(topSlot);
        }
        if (topSlot && this.sheetEl && !this.sheetEl.hidden) {
            topSlot.innerHTML = html;
        } else if (topSlot) {
            topSlot.innerHTML = '';
        }
        if (this.toastTimer) clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => {
            if (region) region.innerHTML = '';
            if (topSlot) topSlot.innerHTML = '';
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

    applyAspectCompensatedViewport() {
        if (!this.renderer || !this.camera) return;
        const vv = typeof window !== 'undefined' && window.visualViewport ? window.visualViewport : null;
        const w = Math.max(1, Math.round((vv && vv.width) || window.innerWidth || 1));
        const h = Math.max(1, Math.round((vv && vv.height) || window.innerHeight || 1));
        const mc = resolveMobileControls();
        const camMetrics = mc && typeof mc.computeAspectCompensatedCamera === 'function'
            ? mc.computeAspectCompensatedCamera(w, h, { baseFov: 54, maxPortraitFov: 70 })
            : { aspect: w / h, fov: (w / h) < 1 ? 68 : 54, pullbackScale: (w / h) < 1 ? 1.12 : 1 };

        this.camera.aspect = camMetrics.aspect;
        this.camera.fov = camMetrics.fov;
        this.camera.updateProjectionMatrix();
        if (this.orbitState) {
            this.orbitState.portraitPullbackScale = camMetrics.pullbackScale;
        }
        const dprCap = (this.uiPrefs && this.uiPrefs.graphicsMode === 'eco') ? 1.25 : 2;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
        this.renderer.setSize(w, h, false);
    },

    resetJoystickOnOrientationChange() {
        this.inputState.joyPointerId = null;
        this.inputState.joyX = 0;
        this.inputState.joyY = 0;
        this.inputState.joyWasEdge = false;
        this.inputState.keys.clear();
        const mc = resolveMobileControls();
        const padEl = this.hudEl ? this.hudEl.querySelector('[data-eh-joystick], [data-eh-roam-joystick]') : null;
        const knobEl = padEl ? padEl.querySelector('.eh-joystick-knob, .eh-roam-joystick__knob') : null;
        if (mc && typeof mc.updateJoystickVisuals === 'function' && padEl) {
            mc.updateJoystickVisuals(padEl, knobEl, 0, 0, false, { maxTravel: 40 });
        }
    },

    // ========================================================================
    // 100% Delegated Input & Lifecycle Listeners
    // ========================================================================
    bindGlobalListeners() {
        this.unbindGlobalListeners();

        const handleResize = () => {
            if (this.viewportResizeTimer) {
                clearTimeout(this.viewportResizeTimer);
            }
            this.applyAspectCompensatedViewport();
            this.syncMapStripScrollIndicators(false);
            // Handle iOS ~250ms rotation animation without stale canvas size or context rebuild
            this.viewportResizeTimer = setTimeout(() => {
                this.viewportResizeTimer = null;
                this.applyAspectCompensatedViewport();
                this.syncMapStripScrollIndicators(false);
            }, 260);
        };

        const handleVisibilityChange = () => {
            this.pausedByVisibility = Boolean(document.hidden);
            if (this.pausedByVisibility) {
                this.stopLoop();
                this.stopPresenceHeartbeat();
                this.stopPlaytimeHeartbeat();
                this.inputState.keys.clear();
            } else if (this.isOpenFlag) {
                if (this.webglAvailable && !this.isSubGameOpen()) this.startLoop();
                if (this.mode === 'sanctuary') this.startPresenceHeartbeat();
                this.startPlaytimeHeartbeat();
            }
        };

        const handleWindowFocus = () => {
            if (!this.isOpenFlag || document.hidden || this.mode !== 'sanctuary') return;
            void this.pollPresenceSnapshot();
        };

        const handleKeyDown = (e) => {
            if (!this.isOpenFlag || this.isSubGameOpen()) return;
            if (e.code === 'Escape') {
                if (this.greetState && this.greetState.open) {
                    this.closeGreetPopover();
                    return;
                }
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
            const activeEl = document.activeElement;
            const tagName = activeEl && activeEl.tagName ? activeEl.tagName.toUpperCase() : '';
            const isTypingTarget = tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT'
                || Boolean(activeEl && activeEl.isContentEditable);
            const anyModalOpen = Boolean((this.sheetEl && !this.sheetEl.hidden) || (this.briefingEl && !this.briefingEl.hidden));

            if (this.mode === 'sanctuary' && !anyModalOpen && !isTypingTarget) {
                if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
                    this.dismissSanctuaryHint();
                    this.closeHudPopovers(true);
                    this.inputState.keys.add(e.code);
                    e.preventDefault();
                }
                return;
            }
            if ((this.mode === 'rescue' || this.mode === 'chapter') && (!this.briefingEl || this.briefingEl.hidden) && !isTypingTarget) {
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
            if (this.isSubGameOpen()) return;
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
                    const pickedSession = Number(selectCard.getAttribute('data-eh-campaign-select'));
                    this.campaignState.selectedSession = pickedSession;
                    this.alphaObbyState.standingsOpen = false;
                    this.alphaObbyState.tableCardOpen = false;
                    this.alphaObbyState.leaderInsightsOpen = false;
                    this.renderCampaignModal();
                    if (pickedSession === 1 || pickedSession === 2) {
                        void this.fetchAlphaObbyData(pickedSession, { rerenderIfOpen: true });
                    }
                    return;
                }
                const obbyPlayBtn = target.closest('[data-eh-obby-play]');
                if (obbyPlayBtn) {
                    const obbyMode = obbyPlayBtn.getAttribute('data-eh-obby-play') === 'after' ? 'after' : 'pre';
                    const obbySess = Number(obbyPlayBtn.getAttribute('data-eh-obby-session') || this.campaignState.selectedSession) === 2 ? 2 : 1;
                    this.openAlphaMiniIsland(obbySess, obbyMode);
                    return;
                }
                if (target.closest('[data-eh-obby-standings-toggle]')) {
                    this.audio.playSoftClick();
                    this.alphaObbyState.standingsOpen = !this.alphaObbyState.standingsOpen;
                    const activeSess = Number(this.campaignState.selectedSession) === 2 ? 2 : 1;
                    this.renderCampaignModal();
                    if (this.alphaObbyState.standingsOpen) {
                        void this.fetchAlphaObbyData(activeSess, { rerenderIfOpen: true });
                    }
                    return;
                }
                const obbyStandingsTab = target.closest('[data-eh-obby-standings-tab]');
                if (obbyStandingsTab) {
                    this.audio.playSoftClick();
                    this.alphaObbyState.standingsTab = obbyStandingsTab.getAttribute('data-eh-obby-standings-tab') === 'after' ? 'after' : 'pre';
                    this.renderCampaignModal();
                    return;
                }
                if (target.closest('[data-eh-table-card-toggle]')) {
                    this.audio.playSoftClick();
                    this.alphaObbyState.tableCardOpen = !this.alphaObbyState.tableCardOpen;
                    this.renderCampaignModal();
                    return;
                }
                const tcTabBtn = target.closest('[data-eh-table-card-tab]');
                if (tcTabBtn) {
                    this.audio.playSoftClick();
                    this.alphaObbyState.tableCardTab = tcTabBtn.getAttribute('data-eh-table-card-tab') === 'after' ? 'after' : 'pre';
                    this.renderCampaignModal();
                    return;
                }
                if (target.closest('[data-eh-leader-insights-toggle]')) {
                    this.audio.playSoftClick();
                    this.alphaObbyState.leaderInsightsOpen = !this.alphaObbyState.leaderInsightsOpen;
                    const activeSess = Number(this.campaignState.selectedSession) === 2 ? 2 : 1;
                    this.renderCampaignModal();
                    if (this.alphaObbyState.leaderInsightsOpen) {
                        void this.fetchAlphaLeaderInsights(activeSess, { rerenderIfOpen: true });
                    }
                    return;
                }
                const liTabBtn = target.closest('[data-eh-leader-insights-tab]');
                if (liTabBtn) {
                    this.audio.playSoftClick();
                    this.alphaObbyState.leaderInsightsTab = liTabBtn.getAttribute('data-eh-leader-insights-tab') === 'after' ? 'after' : 'pre';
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
                    } else if (this.leaderTab === 'assets3d') {
                        void this.fetchTorchLabsAssets();
                    }
                    return;
                }
                const chatPresetBtn = target.closest('[data-eh-squad-chat-preset]');
                if (chatPresetBtn) {
                    this.audio.playSoftClick();
                    const n = Math.max(1, Math.min(10, Math.floor(Number(chatPresetBtn.getAttribute('data-eh-squad-chat-preset') || 1))));
                    const form = chatPresetBtn.closest('[data-eh-squad-chat-policy-form]');
                    const input = form && form.querySelector('[data-eh-squad-chat-min-events="1"]');
                    if (input) input.value = String(n);
                    if (form) {
                        form.querySelectorAll('[data-eh-squad-chat-preset]').forEach((b) => {
                            b.classList.toggle('is-active', Number(b.getAttribute('data-eh-squad-chat-preset')) === n);
                        });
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
                if (target.closest('[data-eh-open-settings]')) {
                    this.openSettingsModal();
                    return;
                }
                if (target.closest('[data-eh-open-avatar]')) {
                    this.openAvatarModal();
                    return;
                }
                const avatarTabBtn = target.closest('[data-eh-avatar-tab]');
                if (avatarTabBtn) {
                    this.audio.playSoftClick();
                    const nextTab = avatarTabBtn.getAttribute('data-eh-avatar-tab') || 'robe';
                    this.avatarState.activeTab = nextTab;
                    this.renderAvatarModal();
                    return;
                }
                const avatarPickBtn = target.closest('[data-eh-avatar-pick]');
                if (avatarPickBtn) {
                    this.audio.playSoftClick();
                    const field = avatarPickBtn.getAttribute('data-eh-avatar-pick');
                    const val = avatarPickBtn.getAttribute('data-eh-avatar-value');
                    if (field && val) {
                        this.previewAvatarDraft({ [field]: val });
                    }
                    return;
                }
                const avatarTurnBtn = target.closest('[data-eh-avatar-turn]');
                if (avatarTurnBtn) {
                    const dir = avatarTurnBtn.getAttribute('data-eh-avatar-turn') === 'left' ? 'left' : 'right';
                    this.turnAvatarPreview(dir);
                    return;
                }
                if (target.closest('[data-eh-avatar-reset]')) {
                    this.resetAvatarDraftToDefault();
                    return;
                }
                if (target.closest('[data-eh-avatar-cancel]')) {
                    this.audio.playSoftClick();
                    this.cancelAvatarCustomization();
                    return;
                }
                if (target.closest('[data-eh-avatar-save]')) {
                    void this.saveAvatarLook();
                    return;
                }
                if (target.closest('[data-eh-claim-unlock-all]')) {
                    void this.claimUnlockReward(null, { claimAll: true });
                    return;
                }
                const claimUnlockBtn = target.closest('[data-eh-claim-unlock]');
                if (claimUnlockBtn) {
                    const slug = claimUnlockBtn.getAttribute('data-eh-claim-unlock');
                    if (slug) void this.claimUnlockReward(slug, { claimAll: false });
                    return;
                }
                const pinBadgeBtn = target.closest('[data-eh-toggle-pin-badge]');
                if (pinBadgeBtn) {
                    const slug = pinBadgeBtn.getAttribute('data-eh-toggle-pin-badge');
                    if (slug) this.togglePinnedBadge(slug);
                    return;
                }
                if (target.closest('[data-eh-clear-locked-preview]')) {
                    this.clearLockedPreviewItems();
                    return;
                }
                if (target.closest('[data-eh-open-ember-gallery]')) {
                    void this.openEmberGalleryModal(null);
                    return;
                }
                const visitGalleryBtn = target.closest('[data-eh-visit-gallery]');
                if (visitGalleryBtn) {
                    const targetId = Number(visitGalleryBtn.getAttribute('data-eh-visit-gallery'));
                    if (Number.isInteger(targetId) && targetId > 0) {
                        void this.openEmberGalleryModal(targetId);
                    }
                    return;
                }
                const galleryPrivacyBtn = target.closest('[data-eh-gallery-privacy]');
                if (galleryPrivacyBtn) {
                    const nextPriv = galleryPrivacyBtn.getAttribute('data-eh-gallery-privacy');
                    if (nextPriv === 'private' || nextPriv === 'community') {
                        void this.toggleGalleryRoomPrivacy(nextPriv);
                    }
                    return;
                }
                const zoomFrameBtn = target.closest('[data-eh-gallery-zoom-event]');
                if (zoomFrameBtn) {
                    const evId = Number(zoomFrameBtn.getAttribute('data-eh-gallery-zoom-event'));
                    if (Number.isInteger(evId) && evId > 0) {
                        this.audio.playSoftClick();
                        this.galleryState.zoomedEventId = evId;
                        this.renderEmberGalleryModal();
                    }
                    return;
                }
                if (target.closest('[data-eh-gallery-zoom-close]')) {
                    this.audio.playSoftClick();
                    this.galleryState.zoomedEventId = null;
                    this.renderEmberGalleryModal();
                    return;
                }
                const pickPhotoBtn = target.closest('[data-eh-gallery-pick-photo]');
                if (pickPhotoBtn) {
                    const pUrl = pickPhotoBtn.getAttribute('data-eh-gallery-pick-photo') || '';
                    const evId = Number(pickPhotoBtn.getAttribute('data-eh-gallery-event-id'));
                    if (pUrl && Number.isInteger(evId) && evId > 0) {
                        void this.selectGalleryFramePhoto(evId, pUrl);
                    }
                    return;
                }
                if (target.closest('[data-eh-open-grace-report]')) {
                    void this.openGraceReportModal();
                    return;
                }
                if (target.closest('[data-eh-grace-dismiss]')) {
                    void this.dismissGraceReportModal({ openGalleryAfter: false });
                    return;
                }
                if (target.closest('[data-eh-grace-open-gallery]')) {
                    void this.dismissGraceReportModal({ openGalleryAfter: true });
                    return;
                }
                if (target.closest('[data-eh-grace-claim-rewards]')) {
                    void this.claimRewardsFromGraceReport();
                    return;
                }
                if (target.closest('[data-eh-open-upcoming-events]')) {
                    if (this.avatarState && this.avatarState.open) {
                        this.cancelAvatarCustomization({ skipCloseSheet: false });
                    }
                    this.close();
                    if (typeof window !== 'undefined' && typeof window.switchTab === 'function') {
                        window.switchTab('eventsTab');
                    }
                    return;
                }
                const showcaseBadgeBtn = target.closest('[data-eh-showcase-badge]');
                if (showcaseBadgeBtn) {
                    const slug = showcaseBadgeBtn.getAttribute('data-eh-showcase-badge') || '';
                    this.audio.playSoftClick();
                    if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehPeerActionModal') && this.peerInboxState && this.peerInboxState.selectedPeer) {
                        this.peerInboxState.selectedPeer.activeTooltipSlug =
                            this.peerInboxState.selectedPeer.activeTooltipSlug === slug ? null : slug;
                        this.renderPeerActionSheet();
                    } else if (this.greetState && this.greetState.open) {
                        this.greetState.activeTooltipSlug =
                            this.greetState.activeTooltipSlug === slug ? null : slug;
                        this.renderHUD();
                    }
                    return;
                }
                const gfxBtn = target.closest('[data-eh-graphics-mode]');
                if (gfxBtn) {
                    const nextGfx = gfxBtn.getAttribute('data-eh-graphics-mode') === 'eco' ? 'eco' : 'standard';
                    this.audio.playSoftClick();
                    this.uiPrefs.graphicsMode = nextGfx;
                    this.saveUiPrefs();
                    this.applyGraphicsMode();
                    if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehSettingsModal')) {
                        this.renderSettingsModal();
                    }
                    this.showToast(nextGfx === 'eco' ? '🍃 Eco Graphics Mode enabled (lighter embers & shadows).' : '✨ Standard Graphics Mode enabled.');
                    return;
                }
                if (target.closest('[data-eh-open-leader-settings]')) {
                    this.audio.playSoftClick();
                    this.leaderTab = 'screentime';
                    void this.openCampaignModal(null);
                    return;
                }
                const proxBtn = target.closest('[data-eh-proximity-greet]');
                if (proxBtn) {
                    const yId = Number(proxBtn.getAttribute('data-eh-greet-youth-id'));
                    const yName = proxBtn.getAttribute('data-eh-greet-name') || 'Friend';
                    const yRing = proxBtn.getAttribute('data-eh-greet-ring') || 'inner';
                    if (yId > 0) this.openGreetPopover(yId, yName, yRing);
                    return;
                }
                const rosterGreetBtn = target.closest('[data-eh-greet-member]');
                if (rosterGreetBtn) {
                    const yId = Number(rosterGreetBtn.getAttribute('data-eh-greet-member'));
                    const yName = rosterGreetBtn.getAttribute('data-eh-greet-name') || 'Friend';
                    const yRing = rosterGreetBtn.getAttribute('data-eh-greet-ring') || 'inner';
                    if (yId > 0) this.openGreetPopover(yId, yName, yRing);
                    return;
                }
                const greetEmoteBtn = target.closest('[data-eh-greet-emote]');
                if (greetEmoteBtn) {
                    this.audio.playSoftClick();
                    this.greetState.selectedReaction = greetEmoteBtn.getAttribute('data-eh-greet-emote') || 'clap';
                    this.renderHUD();
                    return;
                }
                const greetPhraseBtn = target.closest('[data-eh-greet-phrase]');
                if (greetPhraseBtn) {
                    const phraseKey = greetPhraseBtn.getAttribute('data-eh-greet-phrase') || 'god_bless';
                    void this.sendQuickGreet(phraseKey);
                    return;
                }
                if (target.closest('[data-eh-close-greet]')) {
                    this.closeGreetPopover();
                    return;
                }
                if (target.closest('[data-eh-open-briefing]')) {
                    this.closeHudPopovers(false);
                    this.openBriefingModal();
                    return;
                }
                if (target.closest('[data-eh-toggle-view-mode]')) {
                    this.toggleHudViewMode();
                    if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehSettingsModal')) {
                        this.renderSettingsModal();
                    }
                    return;
                }
                if (target.closest('[data-eh-toggle-audio]')) {
                    this.audio.toggleMute();
                    this.renderHUD();
                    if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehSettingsModal')) {
                        this.renderSettingsModal();
                    }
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
                const mapScrollBtn = target.closest('[data-eh-map-scroll]');
                if (mapScrollBtn) {
                    this.audio.playSoftClick();
                    this.scrollMapStripByDirection(mapScrollBtn.getAttribute('data-eh-map-scroll'));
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
                if (target.closest('[data-eh-public-upgrade]')) {
                    const joinUrl = this.buildGuestPlayJoinUrl();
                    if (typeof window !== 'undefined' && window.location && typeof window.location.assign === 'function') {
                        window.location.assign(joinUrl);
                    } else if (this.publicModeState && typeof this.publicModeState.onRequestUpgrade === 'function') {
                        this.publicModeState.onRequestUpgrade();
                    }
                    return;
                }
                if (target.closest('[data-eh-open-campfires]')) {
                    this.audio.playSoftClick();
                    this.closeHudPopovers(false);
                    this.openCampfiresUI();
                    return;
                }
                if (target.closest('[data-eh-open-summit]')) {
                    this.audio.playSoftClick();
                    this.closeHudPopovers(false);
                    const btn = target.closest('[data-eh-open-summit]');
                    const slug = btn.getAttribute('data-eh-summit-course') || null;
                    this.openSummitTrials({ courseSlug: slug });
                    return;
                }
                if (target.closest('[data-eh-open-public-play]')) {
                    this.audio.playSoftClick();
                    this.closeHudPopovers(false);
                    this.openPublicPlayHub();
                    return;
                }
                if (target.closest('[data-eh-open-sports-hub]')) {
                    this.audio.playSoftClick();
                    this.closeHudPopovers(false);
                    this.openSportsFestHub({ tab: 'sports' });
                    return;
                }
                const sportsHubTabBtn = target.closest('[data-eh-sports-hub-tab]');
                if (sportsHubTabBtn) {
                    this.audio.playSoftClick();
                    const nextTab = sportsHubTabBtn.getAttribute('data-eh-sports-hub-tab') === 'leaderboard' ? 'leaderboard' : 'sports';
                    this.sportsHubState.tab = nextTab;
                    this.renderSportsFestHubModal();
                    if (nextTab === 'leaderboard') void this.fetchSportsFestHubData();
                    return;
                }
                const sportsHubBoardBtn = target.closest('[data-eh-sports-hub-board]');
                if (sportsHubBoardBtn) {
                    this.audio.playSoftClick();
                    const nextSport = sportsHubBoardBtn.getAttribute('data-eh-sports-hub-board') || 'hoops';
                    this.sportsHubState.boardSport = nextSport;
                    this.sportsHubState.tab = 'leaderboard';
                    this.renderSportsFestHubModal();
                    void this.fetchSportsFestHubData();
                    return;
                }
                if (target.closest('[data-eh-open-world-loop]')) {
                    this.audio.playSoftClick();
                    this.closeHudPopovers(false);
                    void this.openWorldLoopDrawer();
                    return;
                }
                if (target.closest('[data-eh-open-public-coop]')) {
                    this.audio.playSoftClick();
                    this.closeHudPopovers(false);
                    void this.openPublicBuildersCoopModal();
                    return;
                }
                if (target.closest('[data-eh-open-campaigns]')) {
                    this.audio.playSoftClick();
                    this.closeHudPopovers(false);
                    void this.openCampaignsHub();
                    return;
                }
                if (target.closest('[data-eh-open-dawnbreak]')) {
                    this.audio.playSoftClick();
                    this.closeHudPopovers(false);
                    void this.openDawnbreakHub();
                    return;
                }
                const dbTabBtn = target.closest('[data-eh-dawnbreak-tab]');
                if (dbTabBtn) {
                    this.audio.playSoftClick();
                    if (!this.dawnbreakState) this.dawnbreakState = { loading: false, data: null, selectedWeek: 1, selectedDay: 1, viewMode: 'map', activeTab: 'map', pulseLoading: false, pulseData: null, pulseError: '', errorMsg: '' };
                    const nextTab = dbTabBtn.getAttribute('data-eh-dawnbreak-tab') === 'pulse' ? 'pulse' : 'map';
                    this.dawnbreakState.activeTab = nextTab;
                    this.renderDawnbreakChapterModal();
                    if (nextTab === 'pulse') {
                        void this.loadDawnbreakPulseSummary();
                    }
                    return;
                }
                const dbMoreBtn = target.closest('[data-eh-db-more-toggle]');
                if (dbMoreBtn) {
                    this.audio.playSoftClick();
                    if (!this.dawnbreakState) this.dawnbreakState = { loading: false, data: null, selectedWeek: 1, selectedDay: 1, viewMode: 'map', moreOpen: false, errorMsg: '' };
                    this.dawnbreakState.moreOpen = !this.dawnbreakState.moreOpen;
                    this.renderDawnbreakChapterModal();
                    return;
                }
                const dbViewBtn = target.closest('[data-eh-dawnbreak-view]');
                if (dbViewBtn) {
                    this.audio.playSoftClick();
                    if (!this.dawnbreakState) this.dawnbreakState = { loading: false, data: null, selectedWeek: 1, selectedDay: 1, viewMode: 'map', errorMsg: '' };
                    this.dawnbreakState.viewMode = dbViewBtn.getAttribute('data-eh-dawnbreak-view') === 'list' ? 'list' : 'map';
                    this.renderDawnbreakChapterModal();
                    return;
                }
                const dbZoomOutBtn = target.closest('[data-eh-dawnbreak-zoom-out]');
                if (dbZoomOutBtn) {
                    if (!this.dawnbreakState) this.dawnbreakState = { loading: false, data: null, selectedWeek: 1, selectedDay: 1, viewMode: "map", focusedRegion: null, focusedDay: null, errorMsg: "" };
                    this.dawnbreakState.focusedRegion = null;
                    this.dawnbreakState.focusedDay = null;
                    this.renderDawnbreakChapterModal();
                    return;
                }
                const dbSelectNode = target.closest('[data-eh-dawnbreak-select-day]');
                if (dbSelectNode) {
                    const dayNum = Number(dbSelectNode.getAttribute('data-eh-dawnbreak-select-day'));
                    const nodeReg = dbSelectNode.getAttribute('data-eh-db-node-region') || null;
                    if (dayNum >= 1 && dayNum <= 30) {
                        if (!this.dawnbreakState) this.dawnbreakState = { loading: false, data: null, selectedWeek: 1, selectedDay: dayNum, viewMode: "map", focusedRegion: null, focusedDay: null, errorMsg: "" };
                        const daysArr = (this.dawnbreakState.data && Array.isArray(this.dawnbreakState.data.days)) ? this.dawnbreakState.data.days : [];
                        const dayObj = daysArr.find((dd) => Number(dd.day) === dayNum) || null;
                        const curRegion = this.dawnbreakState.focusedRegion || null;
                        const wasZoomed = Boolean(curRegion && Number(this.dawnbreakState.focusedDay) === dayNum);
                        this.dawnbreakState.selectedDay = dayNum;
                        if (dayObj && dayObj.week) this.dawnbreakState.selectedWeek = dayObj.week;
                        if (wasZoomed && dayObj && dayObj.unlocked) {
                            void this.launchDawnbreakDay(dayNum);
                            return;
                        }
                        if (!curRegion) {
                            // Level 1 -> Level 2 (Region zoom)
                            this.dawnbreakState.focusedRegion = nodeReg || (dayObj && dayObj.region) || "harbor_port";
                            this.dawnbreakState.focusedDay = null;
                        } else {
                            // Level 2 -> Level 3 (Day Focus zoom)
                            this.dawnbreakState.focusedRegion = nodeReg || curRegion;
                            this.dawnbreakState.focusedDay = dayNum;
                        }
                        this.renderDawnbreakChapterModal();
                    }
                    return;
                }
                const dbRegionBtn = target.closest('[data-eh-dawnbreak-region]');
                if (dbRegionBtn) {
                    const regKey = dbRegionBtn.getAttribute('data-eh-dawnbreak-region') || null;
                    if (regKey) {
                        if (!this.dawnbreakState) this.dawnbreakState = { loading: false, data: null, selectedWeek: 1, selectedDay: 1, viewMode: "map", focusedRegion: null, focusedDay: null, errorMsg: "" };
                        this.dawnbreakState.focusedRegion = regKey;
                        this.dawnbreakState.focusedDay = null;
                        const daysArr = (this.dawnbreakState.data && Array.isArray(this.dawnbreakState.data.days)) ? this.dawnbreakState.data.days : [];
                        const regDays = daysArr.filter((dd) => dd.region === regKey);
                        const pick = regDays.find((dd) => dd.unlocked && !dd.completed) || regDays.find((dd) => dd.unlocked) || regDays[0];
                        if (pick) {
                            this.dawnbreakState.selectedDay = pick.day;
                            if (pick.week) this.dawnbreakState.selectedWeek = pick.week;
                        }
                        this.renderDawnbreakChapterModal();
                    }
                    return;
                }
                const dbWeekBtn = target.closest('[data-eh-dawnbreak-week]');
                if (dbWeekBtn) {
                    this.audio.playSoftClick();
                    if (!this.dawnbreakState) this.dawnbreakState = { loading: false, data: null, selectedWeek: 1, selectedDay: 1, viewMode: 'list', errorMsg: '' };
                    this.dawnbreakState.selectedWeek = Number(dbWeekBtn.getAttribute('data-eh-dawnbreak-week')) || 1;
                    this.renderDawnbreakChapterModal();
                    return;
                }
                const dbDayBtn = target.closest('[data-eh-launch-dawnbreak-day]');
                if (dbDayBtn) {
                    this.audio.playSoftClick();
                    void this.launchDawnbreakDay(Number(dbDayBtn.getAttribute('data-eh-launch-dawnbreak-day')));
                    return;
                }
                if (target.closest('[data-eh-print-keepsake]')) {
                    this.audio.playSoftClick();
                    if (typeof window !== 'undefined' && typeof window.print === 'function') window.print();
                    return;
                }
                const randAliasBtn = target.closest('[data-eh-randomize-alias]');
                if (randAliasBtn) {
                    const form = randAliasBtn.closest('form') || (this.sheetEl && this.sheetEl.querySelector('[data-eh-member-alias-form]'));
                    const inp = form && form.querySelector('input[name="alias"]');
                    if (inp) { inp.value = this.generateRandomKoinoniaAlias(); inp.focus(); }
                    return;
                }
                if (target.closest('[data-eh-alias-exit]')) {
                    this.aliasGateActive = false;
                    this.closeSheet(true);
                    this.close();
                    return;
                }
                const censorBtn = target.closest('[data-eh-censor-ign]');
                if (censorBtn) { void this.censorPlayerIgn({ actorKey: censorBtn.getAttribute('data-eh-actor-key') || '', actorType: censorBtn.getAttribute('data-eh-actor-type') || '', targetId: censorBtn.getAttribute('data-eh-target-id') || '' }); return; }
                const unlockBtn = target.closest('[data-eh-unlock-ign]');
                if (unlockBtn) { void this.unlockPlayerIgn(unlockBtn.getAttribute('data-eh-actor-type') || '', unlockBtn.getAttribute('data-eh-target-id') || ''); return; }
                if (target.closest('[data-eh-refresh-igns]')) { void this.fetchIgnModerationList(); return; }
                if (target.closest('[data-eh-refresh-assets3d]')) { void this.fetchTorchLabsAssets(); return; }
                if (target.closest('[data-eh-copy-glb-cli]')) {
                    const cliCmd = 'node scripts/validate-torchlabs-glb.js public/models/torchlabs/your-model.glb';
                    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                        navigator.clipboard.writeText(cliCmd).then(() => {
                            this.showToast('📋 Validator CLI command copied!');
                        }).catch(() => {
                            this.showToast('CLI: ' + cliCmd);
                        });
                    } else {
                        this.showToast('CLI: ' + cliCmd);
                    }
                    return;
                }
                if (target.closest('[data-eh-open-tester-note]')) { this.openTesterNoteModal(); return; }
                const addTesterBtn = target.closest('[data-eh-add-tester]');
                if (addTesterBtn) {
                    const yid = Number(addTesterBtn.getAttribute('data-eh-add-tester'));
                    if (yid > 0) void this.saveTestCrewScopes(yid, { playtest_all_days: true, preview_coming_soon: true, can_submit_feedback: true });
                    return;
                }
                const revokeTesterBtn = target.closest('[data-eh-revoke-tester]');
                if (revokeTesterBtn) {
                    const yid = Number(revokeTesterBtn.getAttribute('data-eh-revoke-tester'));
                    if (yid > 0) void this.revokeTestCrew(yid);
                    return;
                }
                const resolveFbBtn = target.closest('[data-eh-resolve-feedback]');
                if (resolveFbBtn) {
                    const fid = Number(resolveFbBtn.getAttribute('data-eh-resolve-feedback'));
                    if (fid > 0) void this.resolveTesterFeedback(fid);
                    return;
                }
                if (target.closest('[data-eh-open-quick-actions]')) { this.openQuickActionsModal('greetings'); return; }
                const qaTabBtn = target.closest('[data-eh-qa-tab]');
                if (qaTabBtn) { this.openQuickActionsModal(qaTabBtn.getAttribute('data-eh-qa-tab') || 'greetings'); return; }
                const qaTargetBtn = target.closest('[data-eh-qa-target]');
                if (qaTargetBtn && this.quickActionsState) { this.quickActionsState.targetKey = qaTargetBtn.getAttribute('data-eh-qa-target') || '__ALL__'; this.renderQuickActionsModal(); return; }
                const qaEmoteBtn = target.closest('[data-eh-qa-emote]');
                if (qaEmoteBtn && this.quickActionsState) { this.quickActionsState.emote = qaEmoteBtn.getAttribute('data-eh-qa-emote') || 'wave'; this.renderQuickActionsModal(); return; }
                const qaMissionBtn = target.closest('[data-eh-qa-mission]');
                if (qaMissionBtn && this.quickActionsState) { this.quickActionsState.missionSlug = qaMissionBtn.getAttribute('data-eh-qa-mission') || 'bridge-crossing'; this.renderQuickActionsModal(); return; }
                const qaSendGreetBtn = target.closest('[data-eh-qa-send-greeting]');
                if (qaSendGreetBtn) { void this.handleQuickSendGreeting(qaSendGreetBtn.getAttribute('data-eh-qa-send-greeting')); return; }
                if (target.closest('[data-eh-qa-send-coop]')) { void this.handleQuickSendCoopInvite(); return; }
                if (target.closest('[data-eh-open-greetings-inbox]')) {
                    this.openGreetingsInboxModal();
                    return;
                }
                if (target.closest('[data-eh-dismiss-banner]')) {
                    this.dismissIncomingGreetingBanner();
                    return;
                }
                if (target.closest('[data-eh-hide-popups-now]')) {
                    this.setHideGreetingPopups(true);
                    this.showToast('🔕 Greeting pop-ups hidden — check the bottom 💌 badge anytime!');
                    return;
                }
                if (target.closest('[data-eh-mark-all-read]')) {
                    void this.ackPeerNotifications({ all: true }).then(() => {
                        if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehGreetingsInboxModal')) {
                            this.openGreetingsInboxModal();
                        }
                    });
                    return;
                }
                const peerActBtn = target.closest('[data-eh-peer-actions]');
                if (peerActBtn) {
                    const pKey = peerActBtn.getAttribute('data-eh-peer-actions');
                    const pName = peerActBtn.getAttribute('data-eh-peer-name') || 'Friend';
                    const pKind = peerActBtn.getAttribute('data-eh-peer-kind') || 'guest';
                    this.openPeerActionSheet({ actorKey: pKey, displayName: pName, badgeKind: pKind });
                    return;
                }
                const peerEmoteBtn = target.closest('[data-eh-peer-emote]');
                if (peerEmoteBtn) {
                    this.peerInboxState.selectedEmote = peerEmoteBtn.getAttribute('data-eh-peer-emote') || 'wave';
                    this.renderPeerActionSheet();
                    return;
                }
                const sendPeerGreetingBtn = target.closest('[data-eh-send-peer-greeting]');
                if (sendPeerGreetingBtn) {
                    const pCode = sendPeerGreetingBtn.getAttribute('data-eh-send-peer-greeting');
                    const sel = this.peerInboxState && this.peerInboxState.selectedPeer;
                    if (sel && sel.actorKey) {
                        void this.sendPeerGreeting(sel.actorKey, pCode, this.peerInboxState.selectedEmote, sel.displayName);
                    }
                    return;
                }
                if (target.closest('[data-eh-invite-peer-coop]')) {
                    const sel = this.peerInboxState && this.peerInboxState.selectedPeer;
                    if (sel && sel.actorKey) {
                        void this.sendPeerInvite(sel.actorKey, 'coop');
                    }
                    return;
                }
                const invCfBtn = target.closest('[data-eh-invite-peer-campfire]');
                if (invCfBtn) {
                    const sel = this.peerInboxState && this.peerInboxState.selectedPeer;
                    const cfCode = invCfBtn.getAttribute('data-eh-invite-peer-campfire');
                    if (sel && sel.actorKey && cfCode) {
                        void this.sendPeerInvite(sel.actorKey, 'campfire', cfCode);
                    }
                    return;
                }
                const waveBackBtn = target.closest('[data-eh-wave-back]');
                if (waveBackBtn) {
                    const tKey = waveBackBtn.getAttribute('data-eh-wave-back');
                    const tName = waveBackBtn.getAttribute('data-eh-wave-name') || 'Friend';
                    const nId = waveBackBtn.getAttribute('data-eh-notif-id');
                    this.dismissIncomingGreetingBanner();
                    if (nId) void this.ackPeerNotifications({ ids: [nId] });
                    void this.sendPeerGreeting(tKey, 'hi_there', 'wave', tName);
                    return;
                }
                const accCoopBtn = target.closest('[data-eh-accept-coop-invite]');
                if (accCoopBtn) {
                    const roomCode = accCoopBtn.getAttribute('data-eh-accept-coop-invite');
                    const nId = accCoopBtn.getAttribute('data-eh-notif-id');
                    this.dismissIncomingGreetingBanner();
                    if (nId) void this.ackPeerNotifications({ ids: [nId] });
                    if (roomCode) void this.openPublicBuildersCoopModal(roomCode);
                    return;
                }
                const accCfBtn = target.closest('[data-eh-accept-campfire-invite]');
                if (accCfBtn) {
                    const cfCode = accCfBtn.getAttribute('data-eh-accept-campfire-invite');
                    const nId = accCfBtn.getAttribute('data-eh-notif-id');
                    this.dismissIncomingGreetingBanner();
                    if (nId) void this.ackPeerNotifications({ ids: [nId] });
                    if (cfCode && typeof this.openCampfiresModal === 'function') {
                        this.openCampfiresModal({ joinCode: cfCode });
                    } else if (cfCode && window.KoinoniaCampfires && typeof window.KoinoniaCampfires.open === 'function') {
                        window.KoinoniaCampfires.open({ joinCode: cfCode });
                    }
                    return;
                }
                const claimBtn = target.closest('[data-eh-claim-quest]');
                if (claimBtn) {
                    this.audio.playSoftClick();
                    void this.claimWorldLoopQuest(
                        claimBtn.getAttribute('data-eh-claim-quest'),
                        claimBtn.getAttribute('data-eh-choice-key') || null
                    );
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
                if (target.closest('[data-eh-launch-hoops]')) {
                    this.launchFreeThrowHoops(null);
                    return;
                }
                const launchSportBtn = target.closest('[data-eh-launch-sport]');
                if (launchSportBtn) {
                    this.audio.playSoftClick();
                    this.closeHudPopovers(false);
                    void this.openSportsFestGame(launchSportBtn.getAttribute('data-eh-launch-sport') || 'penalty-kick');
                    return;
                }
                if (target.closest('[data-eh-open-live-stage]')) {
                    this.audio.playSoftClick();
                    this.closeHudPopovers(false);
                    void this.openLiveStageModal();
                    return;
                }
                const rsvpBtn = target.closest('[data-eh-live-stage-rsvp]');
                if (rsvpBtn) {
                    this.audio.playSoftClick();
                    void this.preRegisterLiveStageEvent(rsvpBtn.getAttribute('data-eh-live-stage-rsvp'));
                    return;
                }
                const sportsTabBtn = target.closest('[data-eh-sports-tab]');
                if (sportsTabBtn) {
                    this.audio.playSoftClick();
                    const nextTab = sportsTabBtn.getAttribute('data-eh-sports-tab') || 'overview';
                    this.sportsState.activeTab = nextTab;
                    const sfPlace = this.findPlaceBySlug('sports-fest-grounds');
                    if (sfPlace) this.renderPlaceModal(sfPlace, { skipAutoFetch: true });
                    return;
                }
                const acceptChBtn = target.closest('[data-eh-accept-hoops-challenge]');
                if (acceptChBtn) {
                    const chId = Number(acceptChBtn.getAttribute('data-eh-accept-hoops-challenge'));
                    const ov = this.sportsState.overview;
                    const incoming = ov && ov.challenges && Array.isArray(ov.challenges.incoming) ? ov.challenges.incoming : [];
                    const matched = incoming.find((c) => Number(c.id) === chId) || null;
                    if (matched) {
                        this.launchFreeThrowHoops(matched);
                    }
                    return;
                }
                const declineChBtn = target.closest('[data-eh-decline-hoops-challenge]');
                if (declineChBtn) {
                    const chId = Number(declineChBtn.getAttribute('data-eh-decline-hoops-challenge'));
                    void this.declineSportsChallenge(chId);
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
                const storyPlayBtn = target.closest('[data-eh-story-play]');
                if (storyPlayBtn) {
                    const slug = storyPlayBtn.getAttribute('data-eh-story-play');
                    const rawLv = storyPlayBtn.getAttribute('data-eh-story-level');
                    const parsedLv = rawLv ? Number(rawLv) : null;
                    if (slug) this.launchStoryRescue(slug, Number.isInteger(parsedLv) && parsedLv >= 1 ? parsedLv : null);
                    return;
                }
                const storyStandingsBtn = target.closest('[data-eh-story-standings]');
                if (storyStandingsBtn) {
                    const slug = storyStandingsBtn.getAttribute('data-eh-story-standings');
                    if (slug) void this.openStoryStandings(slug);
                    return;
                }
                if (target.closest('[data-eh-story-close-standings]')) {
                    this.audio.playSoftClick();
                    this.storyState.standingsSlug = null;
                    this.storyState.standingsData = null;
                    this.storyState.standingsError = '';
                    this.rerenderActiveStoryModal();
                    return;
                }
                const storyCardBtn = target.closest('[data-eh-story-card]');
                if (storyCardBtn) {
                    this.audio.playSoftClick();
                    const slug = storyCardBtn.getAttribute('data-eh-story-card') || '';
                    this.storyState.viewingStorySlug = slug || null;
                    this.storyState.fullStoryExpanded = false;
                    this.renderStoryTreasuryModal();
                    return;
                }
                if (target.closest('[data-eh-story-toggle-full]')) {
                    this.audio.playSoftClick();
                    this.storyState.fullStoryExpanded = !this.storyState.fullStoryExpanded;
                    this.renderStoryTreasuryModal();
                    return;
                }
                if (target.closest('[data-eh-open-story-treasury]')) {
                    void this.openStoryTreasuryModal();
                    return;
                }
                if (target.closest('[data-eh-open-rescue-mode]')) {
                    this.openRescueModeModal();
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
                } else if (action === 'open-rescue-mode') {
                    this.openRescueModeModal();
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
                    const mc = resolveMobileControls();
                    if (mc && typeof mc.triggerControlFeedback === 'function') {
                        mc.triggerControlFeedback('interact', !(this.audio && this.audio.muted));
                    }
                    this.triggerFlamePulse();
                } else if (action === 'chapter-action') {
                    const mc = resolveMobileControls();
                    if (mc && typeof mc.triggerControlFeedback === 'function') {
                        mc.triggerControlFeedback('interact', !(this.audio && this.audio.muted));
                    }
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
                    return;
                }
                if (target.getAttribute('data-eh-toggle-hide-badges') === '1') {
                    void this.updateHideBadgesSetting(Boolean(target.checked), { persistImmediately: true });
                    return;
                }
                if (target.getAttribute('data-eh-wardrobe-hide-badges') === '1') {
                    void this.updateHideBadgesSetting(Boolean(target.checked), { persistImmediately: false });
                    return;
                }
                const localPrefKey = target.getAttribute('data-eh-local-pref');
                if (localPrefKey === 'joystick' || localPrefKey === 'tapToWalk') {
                    this.uiPrefs[localPrefKey] = Boolean(target.checked);
                    this.saveUiPrefs();
                    this.audio.playSoftClick();
                    this.renderHUD();
                    if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehSettingsModal')) {
                        this.renderSettingsModal();
                    }
                    return;
                }
                if (localPrefKey === 'hideGreetingPopups') {
                    this.setHideGreetingPopups(Boolean(target.checked));
                    this.audio.playSoftClick();
                    return;
                }
                if (localPrefKey === 'sound') {
                    const wantSound = Boolean(target.checked);
                    if (wantSound === Boolean(this.audio.muted)) {
                        this.audio.toggleMute();
                    }
                    this.renderHUD();
                    if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehSettingsModal')) {
                        this.renderSettingsModal();
                    }
                    return;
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
            } else if (form.matches('[data-eh-squad-chat-policy-form]')) {
                e.preventDefault();
                void this.submitSquadChatPolicyForm(form);
            } else if (form.matches('[data-eh-category-form]')) {
                e.preventDefault();
                void this.submitNewCategoryForm(form);
            } else if (form.matches('[data-eh-place-form]')) {
                e.preventDefault();
                void this.submitNewPlaceForm(form);
            } else if (form.matches('[data-eh-guest-rename-form]')) {
                e.preventDefault();
                const input = form.querySelector('input[name="displayName"]');
                const desired = input ? String(input.value || '').trim() : '';
                void this.submitGuestNicknameUpdate(desired);
            }
        };

        const handleOverlayTouchMove = (e) => {
            if (!e || !e.target || typeof e.target.closest !== 'function') return;
            if (e.target.closest('.eh-modal, .eh-sheet, .eh-sheet__body, .kpub-modal, .kcf-modal, .kcf-sheet, .kst-modal, .kst-card, [data-scrollable="1"]')) {
                return;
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
                if (this.avatarState && this.avatarState.open) {
                    this.avatarState.previewYawOffset = (Number(this.avatarState.previewYawOffset) || 0) + dx * 0.014;
                    if (this.sanctuaryCtx && this.sanctuaryCtx.playerWalker) {
                        setAvatarPreviewYawOffset(
                            this.sanctuaryCtx.playerWalker,
                            (Number(this.avatarState.basePreviewYawOffset) || 0) + this.avatarState.previewYawOffset
                        );
                    }
                    return;
                }
                this.orbitState.targetAzimuth -= dx * 0.0085;
                this.orbitState.targetElevation = Math.max(0.18, Math.min(1.14, this.orbitState.targetElevation + dy * 0.005));
                return;
            }
            if ((this.mode === 'rescue' || this.mode === 'chapter' || this.mode === 'sanctuary') && this.inputState.joyPointerId === e.pointerId) {
                const dx = e.clientX - this.inputState.joyOriginX;
                const dy = e.clientY - this.inputState.joyOriginY;
                const maxR = this.mode === 'sanctuary' ? 40 : 44;
                const dist = Math.hypot(dx, dy);
                const clamped = Math.min(dist, maxR);
                const nx = dist > 0.001 ? (dx / dist) * (clamped / maxR) : 0;
                const ny = dist > 0.001 ? (dy / dist) * (clamped / maxR) : 0;
                this.inputState.joyX = nx;
                this.inputState.joyY = ny;
                const pad = this.hudEl && this.hudEl.querySelector('[data-eh-joystick]');
                const knob = this.hudEl && this.hudEl.querySelector('[data-eh-joystick-knob]');
                const mc = resolveMobileControls();
                if (mc && typeof mc.updateJoystickVisuals === 'function') {
                    const st = mc.updateJoystickVisuals(pad, knob, nx, ny, true, { maxTravel: maxR });
                    if (st.isEdge && !this.inputState.joyWasEdge) {
                        this.inputState.joyWasEdge = true;
                        if (typeof mc.triggerControlFeedback === 'function') {
                            mc.triggerControlFeedback('stick_edge', !(this.audio && this.audio.muted));
                        }
                    } else if (!st.isEdge) {
                        this.inputState.joyWasEdge = false;
                    }
                } else if (knob) {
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
                if (this.avatarState && this.avatarState.open) {
                    return;
                }
                // Clean short tap (not drag or pinch): Online Avatars -> Camp Seats (0–11) -> Gate -> Landmarks -> Relics -> Ground Tap-to-Walk
                if (!this.orbitState.wasPinch && this.orbitState.movedDist < 10 && this.sanctuaryCtx && this.camera && this.renderer) {
                    const ctx = this.sanctuaryCtx;
                    const rect = this.renderer.domElement.getBoundingClientRect();
                    const ndc = ctx._tapNdc;
                    ndc.set(
                        ((e.clientX - rect.left) / rect.width) * 2 - 1,
                        -((e.clientY - rect.top) / rect.height) * 2 + 1
                    );
                    ctx.raycaster.setFromCamera(ndc, this.camera);

                    // 1. Tap inner online teammate/guest avatar -> Peer Action Sheet (Greet / Co-Op Invite / Campfire Invite)
                    let handledTap = false;
                    if (ctx.presenceGroup && ctx.presenceMeshes && ctx.presenceMeshes.size > 0) {
                        const avatarHits = ctx.raycaster.intersectObject(ctx.presenceGroup, true);
                        for (let h = 0; h < avatarHits.length; h += 1) {
                            let cur = avatarHits[h].object;
                            while (cur) {
                                if (cur.userData && cur.userData.peerActorKey) {
                                    const pKey = String(cur.userData.peerActorKey);
                                    const entry = ctx.presenceMeshes.get(pKey);
                                    this.openPeerActionSheet({
                                        actorKey: pKey,
                                        displayName: (entry && entry.firstName) || cur.userData.peerName || 'Friend',
                                        avatar: (entry && entry.avatarData) || cur.userData.peerAvatar || null,
                                        youthId: entry ? entry.youthId : (Number(cur.userData.avatarYouthId) || null),
                                        badgeKind: entry ? entry.badgeKind : 'guest'
                                    });
                                    handledTap = true;
                                    break;
                                }
                                if (cur.userData && Number(cur.userData.avatarYouthId) > 0) {
                                    const yId = Number(cur.userData.avatarYouthId);
                                    const entry = ctx.presenceMeshes.get(yId) || Array.from(ctx.presenceMeshes.values()).find((e) => e && Number(e.youthId) === yId);
                                    if (entry && entry.actorKey) {
                                        this.openPeerActionSheet({
                                            actorKey: entry.actorKey,
                                            displayName: entry.firstName || 'Friend',
                                            avatar: entry.avatarData || null,
                                            youthId: yId,
                                            badgeKind: 'member'
                                        });
                                    } else {
                                        this.openGreetPopover(yId, (entry && entry.firstName) || 'Friend', 'inner');
                                    }
                                    handledTap = true;
                                    break;
                                }
                                cur = cur.parent;
                            }
                            if (handledTap) break;
                        }
                    }

                    // 2. Tap outer meadow crowd avatar (InstancedMesh instanceId) -> Peer Action Sheet
                    if (!handledTap && ctx.outerCrowdManager && ctx.outerCrowdManager.cloakInst && ctx.outerCrowdManager.cloakInst.count > 0) {
                        const crowdHits = ctx.raycaster.intersectObject(ctx.outerCrowdManager.cloakInst, false);
                        if (crowdHits.length > 0 && Number.isInteger(crowdHits[0].instanceId)) {
                            const memberObj = ctx.outerCrowdManager.activeMembers[crowdHits[0].instanceId];
                            if (memberObj && (memberObj.peerActorKey || memberObj.actorKey || memberObj.youthId > 0)) {
                                ctx.outerCrowdManager.setFocusMember(memberObj);
                                const pKey = memberObj.peerActorKey || memberObj.actorKey;
                                if (pKey) {
                                    this.openPeerActionSheet({
                                        actorKey: pKey,
                                        displayName: memberObj.peerName || memberObj.firstName || 'Friend',
                                        avatar: memberObj.peerAvatar || memberObj.avatar || null,
                                        youthId: memberObj.youthId || null,
                                        badgeKind: memberObj.badgeKind || 'guest'
                                    });
                                } else {
                                    this.openGreetPopover(memberObj.youthId, memberObj.firstName, 'outer');
                                }
                                handledTap = true;
                            }
                        }
                    }

                    // 3. Tap wooden camp seat (0–11) -> walk & sit on that bench (or open Peer Action Sheet for occupant)
                    if (!handledTap && ctx.seatingCircle) {
                        const pickedSeat = pickCampfireSeat(ctx.raycaster, ndc, this.camera, ctx.seatingCircle);
                        if (pickedSeat) {
                            let occupant = null;
                            if (ctx.presenceMeshes) {
                                for (const entry of ctx.presenceMeshes.values()) {
                                    if (entry && entry.seatIndex === pickedSeat.index) {
                                        occupant = entry;
                                        break;
                                    }
                                }
                            }
                            if (occupant) {
                                if (occupant.actorKey) {
                                    this.openPeerActionSheet({
                                        actorKey: occupant.actorKey,
                                        displayName: occupant.firstName || 'Friend',
                                        avatar: occupant.avatarData || null,
                                        youthId: occupant.youthId || null,
                                        badgeKind: occupant.badgeKind || 'guest'
                                    });
                                } else {
                                    this.openGreetPopover(occupant.youthId, occupant.firstName, 'inner');
                                }
                            } else if (ctx.playerWalker) {
                                this.audio.playSoftClick();
                                this.selectedSeatIndex = pickedSeat.index;
                                ctx.seatingCircle.setHighlightedSeat(pickedSeat.index);
                                startWalkToSeat(ctx.playerWalker, pickedSeat, {
                                    onArrive: () => {
                                        this.audio.playArrivalChime();
                                        void this.sendPresenceHeartbeat({ forcePush: true });
                                    }
                                });
                                void this.sendPresenceHeartbeat({ forcePush: true });
                            }
                            handledTap = true;
                        }
                    }

                    // 4. Campfire Gate -> Rescue Mode Chooser (Story Rescue + 90s Quick Rescue)
                    if (!handledTap) {
                        const gateHits = ctx.raycaster.intersectObject(ctx.gateGroup, true);
                        if (gateHits.length > 0) {
                            this.openRescueModeModal();
                            handledTap = true;
                        }
                    }

                    // 5. 3D Landmarks -> Animated walk-to-landmark + #ehPlaceModal
                    if (!handledTap) {
                        const landmarkHit = pickArchipelagoLandmark(
                            ctx.raycaster,
                            ndc,
                            this.camera,
                            ctx.worldCtx
                        );
                        if (landmarkHit && landmarkHit.slug) {
                            this.walkToDistrictAndInspect(landmarkHit.slug);
                            handledTap = true;
                        }
                    }

                    // 6. Sanctuary Relics -> 10-Session Journey
                    if (!handledTap && ctx.relicsMountGroup) {
                        const relicHits = ctx.raycaster.intersectObject(ctx.relicsMountGroup, true);
                        if (relicHits.length > 0) {
                            void this.openCampaignModal(null);
                            handledTap = true;
                        }
                    }

                    // 7. Open Ground Tap-to-Walk (when enabled in Settings)
                    if (!handledTap && this.uiPrefs && this.uiPrefs.tapToWalk && ctx.playerWalker && ctx._groundPlane && ctx._groundHit) {
                        const hitPt = ctx.raycaster.ray.intersectPlane(ctx._groundPlane, ctx._groundHit);
                        if (hitPt && Math.hypot(hitPt.x, hitPt.z) <= 22.5) {
                            this.audio.playSoftClick();
                            this.selectedSeatIndex = null;
                            if (ctx.seatingCircle && typeof ctx.seatingCircle.setHighlightedSeat === 'function') {
                                ctx.seatingCircle.setHighlightedSeat(null);
                            }
                            const walkInfo = startWalkToPoint(ctx.playerWalker, hitPt.x, hitPt.z, {
                                onArrive: () => {
                                    void this.sendPresenceHeartbeat({ forcePush: true });
                                }
                            });
                            if (walkInfo && walkInfo.target) {
                                this.spawnTapGroundRipple(walkInfo.target.x, walkInfo.target.y, walkInfo.target.z);
                            }
                            void this.sendPresenceHeartbeat({ forcePush: false });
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
                this.inputState.joyWasEdge = false;
                const pad = this.hudEl && this.hudEl.querySelector('[data-eh-joystick]');
                const knob = this.hudEl && this.hudEl.querySelector('[data-eh-joystick-knob]');
                const mc = resolveMobileControls();
                if (mc && typeof mc.updateJoystickVisuals === 'function') {
                    mc.updateJoystickVisuals(pad, knob, 0, 0, false, { maxTravel: 40 });
                } else if (knob) {
                    knob.style.transform = 'translate3d(0, 0, 0)';
                }
            }
        };

        const handleHudPointerDown = (e) => {
            if (!this.isOpenFlag || (this.mode !== 'rescue' && this.mode !== 'chapter' && this.mode !== 'sanctuary')) return;
            const joyZone = e.target && typeof e.target.closest === 'function'
                ? e.target.closest('[data-eh-joystick]')
                : null;
            if (!joyZone) return;
            e.preventDefault();
            if (this.mode === 'sanctuary') {
                this.dismissSanctuaryHint();
                this.closeHudPopovers(false);
            }
            const rect = joyZone.getBoundingClientRect();
            this.inputState.joyPointerId = e.pointerId;
            this.inputState.joyOriginX = rect.left + rect.width / 2;
            this.inputState.joyOriginY = rect.top + rect.height / 2;
            this.inputState.joyWasEdge = false;
            const mc = resolveMobileControls();
            if (mc && typeof mc.triggerControlFeedback === 'function') {
                mc.triggerControlFeedback('stick_engage', !(this.audio && this.audio.muted));
            }
            handlePointerMove(e);
        };

        window.addEventListener('resize', handleResize);
        if (typeof window.visualViewport !== 'undefined' && window.visualViewport) {
            window.visualViewport.addEventListener('resize', handleResize);
        }
        if (typeof ResizeObserver === 'function' && this.canvasHostEl) {
            try {
                this.viewportResizeObserver = new ResizeObserver(() => handleResize());
                this.viewportResizeObserver.observe(this.canvasHostEl);
            } catch (_err) {
                this.viewportResizeObserver = null;
            }
        }
        const mcForOrient = resolveMobileControls();
        if (mcForOrient && typeof mcForOrient.bindOrientationJoystickReset === 'function') {
            this.orientationResetUnbind = mcForOrient.bindOrientationJoystickReset(() => {
                this.resetJoystickOnOrientationChange();
                handleResize();
            });
        } else {
            const onOrient = () => {
                this.resetJoystickOnOrientationChange();
                handleResize();
            };
            window.addEventListener('orientationchange', onOrient);
            this.orientationResetUnbind = () => window.removeEventListener('orientationchange', onOrient);
        }
        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('focus', handleWindowFocus);
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        this.overlayEl.addEventListener('click', handleOverlayClick);
        this.overlayEl.addEventListener('change', handleOverlayChange);
        this.overlayEl.addEventListener('submit', (ev) => {
            const aliasForm = ev.target && ev.target.closest ? ev.target.closest('[data-eh-member-alias-form]') : null;
            if (aliasForm) { ev.preventDefault(); const inp = aliasForm.querySelector('input[name="alias"]'); void this.submitMemberAliasUpdate(inp ? inp.value : ''); return; }
            const featForm = ev.target && ev.target.closest ? ev.target.closest('[data-eh-feature-access-form]') : null;
            if (featForm) { ev.preventDefault(); void this.saveFeatureAccessForm(featForm); return; }
            const tSearchForm = ev.target && ev.target.closest ? ev.target.closest('[data-eh-tester-search-form]') : null;
            if (tSearchForm) { ev.preventDefault(); const q = tSearchForm.querySelector('[name="q"]')?.value || ''; void this.fetchTestCrewData(q); return; }
            const tRowForm = ev.target && ev.target.closest ? ev.target.closest('[data-eh-tester-row-form]') : null;
            if (tRowForm) {
                ev.preventDefault();
                const yid = Number(tRowForm.getAttribute('data-eh-tester-row-form'));
                const scopes = {};
                for (const sk of ['playtest_all_days', 'preview_coming_soon', 'test_alpha_youth', 'test_dawnbreak', 'test_sports_builders', 'can_submit_feedback']) {
                    const cb = tRowForm.querySelector(`[name="scope_${sk}"]`);
                    scopes[sk] = Boolean(cb && cb.checked);
                }
                if (yid > 0) void this.saveTestCrewScopes(yid, scopes);
                return;
            }
            const tNoteForm = ev.target && ev.target.closest ? ev.target.closest('[data-eh-tester-note-form]') : null;
            if (tNoteForm) { ev.preventDefault(); void this.submitTesterFeedbackForm(tNoteForm); return; }
            handleOverlaySubmit(ev);
        });
        this.overlayEl.addEventListener('touchmove', handleOverlayTouchMove, { passive: true });
        this.canvasHostEl.addEventListener('pointerdown', handleCanvasPointerDown);
        this.canvasHostEl.addEventListener('wheel', handleCanvasWheel, { passive: false });
        this.hudEl.addEventListener('pointerdown', handleHudPointerDown);
        window.addEventListener('pointermove', handlePointerMove);
        window.addEventListener('pointerup', handlePointerUp);
        window.addEventListener('pointercancel', handlePointerUp);

        this.boundHandlers = {
            handleResize,
            handleVisibilityChange,
            handleWindowFocus,
            handleKeyDown,
            handleKeyUp,
            handleOverlayClick,
            handleOverlayChange,
            handleOverlaySubmit,
            handleOverlayTouchMove,
            handleCanvasPointerDown,
            handleCanvasWheel,
            handleHudPointerDown,
            handlePointerMove,
            handlePointerUp
        };
    },

    generateRandomKoinoniaAlias() {
        const words = ['Blaze', 'Spark', 'Torch', 'Beacon', 'Harbor', 'Cedar', 'Nova', 'Sol', 'Ember', 'Crest', 'Lumen', 'Wave'];
        const word = words[Math.floor(Math.random() * words.length)];
        const num = Math.floor(10 + Math.random() * 89);
        return (word.slice(0, 6) + num).slice(0, 8);
    },

    maybePromptMemberAlias() {
        const isGuest = Boolean(this.publicModeState && this.publicModeState.actorMode === 'guest');
        if (isGuest || !this.isOpenFlag) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (typeof window !== 'undefined' && window.koinoniaAuthStatus === 'offline-readonly') return;
        const pubNeeds = Boolean(this.publicModeState && this.publicModeState.profile && this.publicModeState.profile.needsAlias);
        const prefLoaded = Boolean(this.preferencesState && this.preferencesState.aliasLoaded);
        const hasAlias = Boolean(this.preferencesState && this.preferencesState.koinonia_alias);
        if ((prefLoaded && !hasAlias) || (pubNeeds && !hasAlias)) {
            this.openMemberAliasModal({ required: true });
        }
    },

    openMemberAliasModal({ required = true, errorMsg = '' } = {}) {
        if (!this.sheetEl) return;
        this.aliasGateActive = Boolean(required);
        const currentVal = (this.preferencesState && this.preferencesState.koinonia_alias) || '';
        const errHtml = errorMsg ? `<div class="eh-coop-error" role="alert">${escapeHtml(errorMsg)}</div>` : '';
        this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';
        this.sheetEl.hidden = false;
        this.sheetEl.innerHTML = `
            <div id="ehMemberAliasModal" class="eh-sheet eh-sheet--mirror eh-public-modal kpub-modal" role="dialog" aria-modal="true" aria-label="Choose Your Koinonia Nickname">
                <div class="eh-sheet__head">
                    <div>
                        <span class="eh-eyebrow">🛡️ Youth Privacy Shield</span>
                        <h3>🏷️ Choose Your Koinonia IGN</h3>
                    </div>
                    ${required ? '' : '<button type="button" class="eh-sheet__close" data-ember-haven-action="close-sheet" aria-label="Close">✕</button>'}
                </div>
                <div class="eh-sheet__body" data-scrollable="1">
                    <p class="eh-alias-intro">For your safety and privacy, Koinonia uses a fun <strong>in-game nickname (IGN)</strong> instead of your real Portal name on the island, Co-Op rooms, and leaderboards.</p>
                    ${errHtml}
                    <form id="ehMemberAliasForm" class="eh-alias-form" data-eh-member-alias-form="1">
                        <label class="eh-alias-label" for="ehMemberAliasInput">Your In-Game Nickname (2–8 letters/numbers)</label>
                        <div class="eh-alias-input-row">
                            <input id="ehMemberAliasInput" type="text" name="alias" class="eh-guest-rename-input" maxlength="8" minlength="2" autocomplete="off" spellcheck="false" value="${escapeHtml(currentVal)}" placeholder="e.g. Blaze7" required>
                            <button type="button" class="eh-btn-secondary" data-eh-randomize-alias="1" title="Generate a fun nickname">🎲 Random</button>
                        </div>
                        <button type="submit" class="eh-btn-primary eh-qa-submit-btn">✅ Save IGN &amp; Enter Koinonia</button>
                    </form>
                    <div class="eh-blessings-note">🔒 Avoid real full names, emails, or phone numbers. You can change your IGN anytime in ⚙️ Settings.</div>
                    ${required ? '<div class="eh-alias-exit-wrap"><button type="button" class="eh-link-btn" data-eh-alias-exit="1">Exit Koinonia for now</button></div>' : ''}
                </div>
            </div>
        `;
    },

    async submitMemberAliasUpdate(rawAlias) {
        const cleaned = String(rawAlias || '').trim();
        if (cleaned.length < 2) {
            if (this.aliasGateActive) this.openMemberAliasModal({ required: true, errorMsg: 'Please enter 2 to 8 letters or numbers.' });
            else this.showToast('Nickname must be 2 to 8 letters or numbers.');
            return;
        }
        try {
            const res = await fetch('/api/koinonia/alias', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({ alias: cleaned })
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok) {
                const msg = (data && data.error) || 'Could not save nickname right now.';
                if (this.aliasGateActive) this.openMemberAliasModal({ required: true, errorMsg: msg });
                else this.showToast(msg);
                return;
            }
            this.preferencesState.koinonia_alias = data.alias;
            this.preferencesState.aliasLoaded = true;
            if (this.publicModeState && this.publicModeState.profile) {
                this.publicModeState.profile.koinoniaAlias = data.alias;
                this.publicModeState.profile.needsAlias = false;
            }
            this.aliasGateActive = false;
            this.updateLocalPlayerName(data.alias);
            this.showToast(`🏷️ Welcome to Koinonia, ${data.alias}!`);
            if (this.sheetEl && this.sheetEl.querySelector('#ehMemberAliasModal')) {
                this.closeSheet(true);
            } else if (this.sheetEl && this.sheetEl.querySelector('#ehSettingsModal')) {
                this.renderSettingsModal();
            }
        } catch (_err) {
            this.showToast('Network error saving nickname.');
        }
    },

    async submitGuestNicknameUpdate(rawName) {
        const cleaned = String(rawName || '').trim();
        if (!cleaned) {
            this.showToast('Enter a nickname (2–8 letters/numbers).');
            return;
        }
        try {
            const res = await fetch('/api/koinonia/public/guest', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({ displayName: cleaned })
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok || !data.profile) {
                this.showToast((data && data.error) || 'Could not update nickname.');
                return;
            }
            const nextName = this.updateLocalPlayerName(data.profile.displayName);
            this.showToast(`🏷️ Island nameplate updated to "${nextName}"!`);
            if (this.sheetEl && !this.sheetEl.hidden && this.sheetEl.querySelector('#ehSettingsModal')) {
                this.renderSettingsModal();
            }
        } catch (_err) {
            this.showToast('Unable to update nickname right now.');
        }
    },

    unbindGlobalListeners() {
        if (this.viewportResizeTimer) {
            clearTimeout(this.viewportResizeTimer);
            this.viewportResizeTimer = null;
        }
        if (this.viewportResizeObserver) {
            try { this.viewportResizeObserver.disconnect(); } catch (_err) {}
            this.viewportResizeObserver = null;
        }
        if (typeof this.orientationResetUnbind === 'function') {
            try { this.orientationResetUnbind(); } catch (_err) {}
            this.orientationResetUnbind = null;
        }
        if (!this.boundHandlers) return;
        const h = this.boundHandlers;
        window.removeEventListener('resize', h.handleResize);
        if (typeof window.visualViewport !== 'undefined' && window.visualViewport) {
            window.visualViewport.removeEventListener('resize', h.handleResize);
        }
        document.removeEventListener('visibilitychange', h.handleVisibilityChange);
        window.removeEventListener('focus', h.handleWindowFocus);
        window.removeEventListener('keydown', h.handleKeyDown);
        window.removeEventListener('keyup', h.handleKeyUp);
        if (this.overlayEl) {
            this.overlayEl.removeEventListener('click', h.handleOverlayClick);
            this.overlayEl.removeEventListener('change', h.handleOverlayChange);
            this.overlayEl.removeEventListener('submit', h.handleOverlaySubmit);
            if (h.handleOverlayTouchMove) {
                this.overlayEl.removeEventListener('touchmove', h.handleOverlayTouchMove);
            }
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
    open: (options) => EmberHavenEngine.open(options),
    close: () => EmberHavenEngine.close(),
    isOpen: () => EmberHavenEngine.isOpen(),
    updateLocalPlayerName: (name) => EmberHavenEngine.updateLocalPlayerName(name)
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
