/* ==========================================================================
   FOG Portal v199 — Season 1: "Dawnbreak: Abide & Rebuild" 3D Mission Engine
   public/js/koinonia-dawnbreak-3d.js

   Flagship 30-Day Solo + Weekend Co-Op Open-World Christian/Catholic Saga
   powered by vendored Three.js v0.185.1, KoinoniaScenicHorizon,
   KoinoniaAvatar & KoinoniaMobileControls:
   - Visual Quality Floor ("Main Map Bare Minimum — Aim Higher"):
     * Animated rolling ocean, foam clusters, layered mountains, drifting
       clouds & bobbing wooden sailboats via buildScenicHorizonBackdrop()
     * Detailed Harbor Chapel (stone walls, timber roof, glowing stained-glass
       windows, warm Cross-Beacon)
     * Sculpted island terrain with stone paths, hanging pier string-lanterns,
       instanced swaying palms/pines (InstancedMesh), fluttering banners &
       rising ember/firefly particles
     * Dynamic 4-Phase Sky & Lighting:
         Days 1–7   Stormy Indigo
         Days 8–15  Soft Rose Dawn
         Days 16–23 Clear Morning
         Days 24–30 Radiant Golden Sunrise
   - Core "Pause & Seek the Lord" (Quiet Anchor) Mechanic:
     * Rushing without pausing drains Lantern Resolve & leaves mist/crosswinds
       active.
     * Tapping a 1-tap preset prayer at the Quiet Anchor triggers a calm 2.5s
       golden ripple that stills the wind, illuminates hidden stepping stones,
       restores Resolve, and links teammates' lanterns (NEVER an auto-win!).
   - 4 Objective Mechanics: mist_trails, repair_supplies, calm_squall, coop_beacon
     (with Pip the Bot solo co-op fallback).
   - 60 FPS Mobile Hygiene: DPR <= 2 (<= 1.25 Eco), zero per-frame allocations,
     preserveDrawingBuffer: false, full .dispose(), Portrait+Landscape camera
     & − / + / 🔭 zoom + pinch, ❓ How to Play guide, zero PII, zero free text.
   ========================================================================== */

import * as DEFAULT_THREE from '/vendor/three/three.module.min.js';
import { buildScenicHorizonBackdrop, sampleOceanWaveHeight } from './koinonia-scenic-horizon.js?v=200';
import { triggerControlFeedback, updateJoystickVisuals } from './koinonia-mobile-controls.js?v=200';
import { createMainMapCameraRig, createActivePlayerAvatar, applyMainMapLightingAndAtmosphere, buildMainMapScenicBase, stepAvatarHeading } from './koinonia-main-map-rig.js?v=200';

const OVERLAY_ID = 'koinoniaDawnbreakOverlay';
const SEASON_SLUG = 'jan-2027-dawnbreak';

export const SKY_PHASE_PALETTES = Object.freeze({
    stormy_indigo: Object.freeze({
        key: 'stormy_indigo',
        label: 'Stormy Indigo',
        skyTop: 0x1E1B4B,
        fogHex: 0x312E81,
        fogDensity: 0.016,
        sunHex: 0x93C5FD,
        sunIntensity: 0.72,
        hemiSky: 0x6366F1,
        hemiGround: 0x1E293B,
        hemiIntensity: 0.62,
        chapelGlow: 0xF59E0B,
        chapelGlowIntensity: 1.55,
        windStrength: 4.8,
        starryMode: true
    }),
    rose_dawn: Object.freeze({
        key: 'rose_dawn',
        label: 'Soft Rose Dawn',
        skyTop: 0x4C1D95,
        fogHex: 0xFBCFE8,
        fogDensity: 0.010,
        sunHex: 0xFDBA74,
        sunIntensity: 0.96,
        hemiSky: 0xF9A8D4,
        hemiGround: 0x78350F,
        hemiIntensity: 0.76,
        chapelGlow: 0xFBBF24,
        chapelGlowIntensity: 1.25,
        windStrength: 2.8,
        starryMode: false
    }),
    clear_morning: Object.freeze({
        key: 'clear_morning',
        label: 'Clear Morning',
        skyTop: 0x0284C7,
        fogHex: 0xBAE6FD,
        fogDensity: 0.007,
        sunHex: 0xFEF08A,
        sunIntensity: 1.12,
        hemiSky: 0x7DD3FC,
        hemiGround: 0x365314,
        hemiIntensity: 0.88,
        chapelGlow: 0xFDE047,
        chapelGlowIntensity: 0.95,
        windStrength: 3.4,
        starryMode: false
    }),
    golden_sunrise: Object.freeze({
        key: 'golden_sunrise',
        label: 'Radiant Golden Sunrise',
        skyTop: 0x0369A1,
        fogHex: 0xFDE68A,
        fogDensity: 0.006,
        sunHex: 0xFDE047,
        sunIntensity: 1.28,
        hemiSky: 0xFDE68A,
        hemiGround: 0x78350F,
        hemiIntensity: 0.98,
        chapelGlow: 0xFEF08A,
        chapelGlowIntensity: 1.4,
        windStrength: 1.2,
        starryMode: false
    })
});

export const SERVANT_ROLE_META = Object.freeze({
    navigator: Object.freeze({ key: 'navigator', label: 'Navigator', icon: '🧭', accent: '#0284C7', boost: 'Reveals hidden trails farther' }),
    builder: Object.freeze({ key: 'builder', label: 'Builder', icon: '🔨', accent: '#D97706', boost: 'Faster pier & beam repairs' }),
    light_bearer: Object.freeze({ key: 'light_bearer', label: 'Light-Bearer', icon: '🏮', accent: '#EA580C', boost: 'Steadies gusts & warms NPCs' }),
    peacemaker: Object.freeze({ key: 'peacemaker', label: 'Peacemaker', icon: '🕊️', accent: '#0D9488', boost: 'Wider lantern unity aura' })
});

const DEFAULT_ANCHOR_PRAYERS = Object.freeze([
    'Lord, guide my steps before I begin.',
    'Lord, be our strength and quiet peace.',
    'Lord, unite our team to build together.'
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
 * Pure deterministic layout builder for any Dawnbreak day (1–30).
 * Guarantees central Harbor Chapel, Quiet Anchor, stone paths, pier lanterns,
 * and objective targets tailored to the day's objectiveType.
 */
export function buildDawnbreakMissionLayout(dayDef = {}) {
    const dayNum = Math.max(1, Math.min(30, Math.floor(Number(dayDef.day) || 1)));
    const objectiveType = String(dayDef.objectiveType || 'mist_trails');
    const isCoop = String(dayDef.mode || '') === 'coop' || objectiveType === 'coop_beacon';

    const layout = {
        day: dayNum,
        objectiveType,
        isCoop,
        islandRadius: 21.5,
        spawn: { x: 0, y: 0.65, z: 9.2 },
        botSpawn: { x: -2.4, y: 0.65, z: 8.6 },
        chapelPos: { x: 0, y: 0.6, z: -2.5 },
        anchorPos: { x: 0, y: 0.65, z: 3.4 },
        dockSupplyPos: { x: -8.5, y: 0.65, z: 7.2 },
        spirePos: { x: 0, y: 0.65, z: -15.5 },
        targets: [],
        steppingStones: [],
        palmCoords: [
            [-14.5, -7.2, 1.05], [-16.2, 2.4, 0.92], [-12.8, 11.4, 1.0],
            [14.2, -8.1, 1.08], [16.0, 1.8, 0.95], [13.2, 10.6, 0.98],
            [-9.5, -14.2, 1.12], [9.8, -13.8, 1.06], [-6.2, 14.5, 0.88],
            [6.8, 14.2, 0.94], [-17.0, -2.5, 0.9], [17.2, -3.1, 0.93]
        ],
        lanternPosts: [
            [-4.6, 8.8], [4.6, 8.8], [-4.6, 3.6], [4.6, 3.6],
            [-6.8, -4.2], [6.8, -4.2], [-4.2, -11.5], [4.2, -11.5]
        ],
        banners: [
            [-3.4, 1.6], [3.4, 1.6], [-3.6, -7.8], [3.6, -7.8]
        ]
    };

    if (objectiveType === 'mist_trails') {
        layout.targets = [
            { id: 't1', label: 'West Mist Marker', x: -10.5, z: 2.2, completed: false, requiresAnchor: true },
            { id: 't2', label: 'North Cove Stone', x: -7.2, z: -9.6, completed: false, requiresAnchor: true },
            { id: 't3', label: 'East Lantern Cairn', x: 9.8, z: -6.4, completed: false, requiresAnchor: true },
            { id: 't4', label: 'Harbor Spire Lookout', x: 0.0, z: -14.2, completed: false, requiresAnchor: true }
        ];
        layout.steppingStones = [
            [-5.2, 2.8], [-8.0, 2.5], [-9.2, -3.5], [-8.0, -7.0],
            [-2.4, -10.2], [3.5, -9.2], [7.2, -7.8], [4.8, -11.8]
        ];
    } else if (objectiveType === 'repair_supplies') {
        layout.targets = [
            { id: 'r1', label: 'South Pier Plank', x: -6.5, z: 11.8, completed: false, requiresCarry: true },
            { id: 'r2', label: 'Chapel Awning Beam', x: -5.4, z: -1.8, completed: false, requiresCarry: true },
            { id: 'r3', label: 'East Boardwalk Post', x: 8.6, z: 4.5, completed: false, requiresCarry: true },
            { id: 'r4', label: 'North Harbor Dock', x: 6.4, z: -11.2, completed: false, requiresCarry: true }
        ];
    } else if (objectiveType === 'calm_squall') {
        layout.targets = [
            { id: 'c1', label: 'West Bluff Islander', x: -11.0, z: -1.5, completed: false, kind: 'npc' },
            { id: 'c2', label: 'Ridge Wind Lantern', x: 0.0, z: -13.5, completed: false, kind: 'brazier' },
            { id: 'c3', label: 'East Pier Neighbor', x: 10.8, z: 2.0, completed: false, kind: 'npc' }
        ];
    } else {
        // coop_beacon (Days 7, 14, 21, 30)
        layout.targets = [
            { id: 'op1', label: 'West Co-Op Plate', x: -6.4, z: -6.8, completed: false, coopPlate: true },
            { id: 'op2', label: 'East Co-Op Plate', x: 6.4, z: -6.8, completed: false, coopPlate: true },
            { id: 'op3', label: dayNum === 30 ? 'Great Harbor Spire' : 'Harbor Team Beacon', x: 0.0, z: -14.6, completed: false, isFinalSpire: true }
        ];
    }

    return layout;
}

export class DawnbreakMissionEngine {
    constructor(opts = {}) {
        this.THREE = opts.THREE || DEFAULT_THREE;
        this.dayDef = opts.dayDef || {
            day: 1,
            title: 'First Stones in the Mist',
            week: 1,
            act: 'First Things First',
            mode: 'solo',
            activeRole: 'navigator',
            scriptureRef: 'Psalm 127:1',
            scriptureLine: 'Unless the Lord builds the house, the builders labor in vain.',
            anchorPrayers: Array.from(DEFAULT_ANCHOR_PRAYERS),
            objectiveType: 'mist_trails',
            objectiveLabel: 'Pause at the Quiet Anchor, then complete the harbor trail.',
            environmentMood: 'stormy_indigo',
            reflectionLine: 'Every faithful step begins by pausing with the Lord.',
            hangoutPrompt: 'What is one thing you want to invite God into first this week?'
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

        // Runtime state
        this.disposed = false;
        this.running = false;
        this.rafId = null;
        this.elapsedSec = 0;
        this.startedAtMs = Date.now();
        this.resolveLevel = 100; // Lantern Resolve (0..100)
        this.anchorPrayerUsed = false;
        this.prayerRippleTimer = 0; // 2.5s calm golden ripple
        this.selectedPrayerText = '';
        this.carryingSupply = false;
        this.completed = false;
        this.submitting = false;

        // Player & Pip the Bot kinematics
        this.playerPos = { x: this.layout.spawn.x, y: this.layout.spawn.y, z: this.layout.spawn.z };
        this.playerVelY = 0;
        this.playerHeading = Math.PI;
        this.botPos = { x: this.layout.botSpawn.x, y: this.layout.botSpawn.y, z: this.layout.botSpawn.z };
        this.botTargetIdx = 0;
        this.input = { moveX: 0, moveZ: 0, jump: false, action: false };
        this.zoomScale = 1.0;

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
        this.botGroup = null;
        this.anchorRingMesh = null;
        this.rippleMesh = null;
        this.linkBeamMesh = null;
        this.targetMeshes = [];
        this.stoneMeshes = [];
        this.bannerMeshes = [];
        this.palmTrunksMesh = null;
        this.palmCrownsMesh = null;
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
        this.keysDown = new Set();
    }

    initScene({ canvas = null, width = 960, height = 540 } = {}) {
        const T = this.THREE;
        this._dummy = new T.Object3D();
        this._vecA = new T.Vector3();
        this._vecB = new T.Vector3();
        this._quatA = new T.Quaternion();

        this.scene = new T.Scene();
        if (typeof T.Color === 'function') {
            this.scene.background = new T.Color(this.palette.skyTop);
        }

        const safeW = Math.max(320, Number(width) || 960);
        const safeH = Math.max(240, Number(height) || 540);
        this.camera = new T.PerspectiveCamera(safeH > safeW ? 56 : 46, safeW / safeH, 0.2, 460);

        const isEco = this.graphicsMode === 'eco';
        if (canvas && typeof T.WebGLRenderer === 'function') {
            const dpr = Math.min(isEco ? 1.25 : 2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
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

        // Main-Map Crisp Renderer & 4-Phase Dawn Lighting Rig (SRGBColorSpace + ACESFilmicToneMapping)
        const _applyLight = typeof applyMainMapLightingAndAtmosphere === 'function'
            ? applyMainMapLightingAndAtmosphere
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.applyMainMapLightingAndAtmosphere);
        if (typeof _applyLight === 'function') {
            this.lightingHandle = _applyLight(T, this.scene, this.renderer, {
                preset: this.palette.starryMode ? 'twilight' : 'dawn',
                ecoGraphics: isEco,
                isRestMode: this.palette.starryMode,
                hemiSky: this.palette.hemiSky,
                hemiGround: this.palette.hemiGround,
                hemiIntensity: Math.max(0.88, this.palette.hemiIntensity),
                sunHex: this.palette.sunHex,
                sunIntensity: Math.max(1.35, this.palette.sunIntensity),
                fogHex: this.palette.fogHex,
                fogDensity: this.palette.fogDensity,
                exposure: this.palette.starryMode ? 1.02 : 1.14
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

        // Main-Map Camera Rig (smooth avatar follow, 360 drag-orbit, pinch/wheel/HUD zoom, camera-relative movement)
        const _createRig = typeof createMainMapCameraRig === 'function'
            ? createMainMapCameraRig
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createMainMapCameraRig);
        if (typeof _createRig === 'function') {
            this.cameraRig = _createRig({
                canvas,
                azimuth: 0.0,
                elevation: 0.52,
                radius: 17.5,
                minRadius: 8.5,
                maxRadius: 38.0,
                lookX: this.playerPos.x,
                lookY: this.playerPos.y + 1.2,
                lookZ: this.playerPos.z,
                followYOffset: 1.2,
                ignoreSelector: 'button, a, input, [data-kdb-joy], [data-kdb-modal-slot], .kdb-joy-pad, .kdb-card, .kdb-hud-actions, .kdb-role-wheel'
            });
            this.cameraRig.applyViewport(this.camera, safeW, safeH);
        }

        // 1. Main-Map Scenic Base (Animated Ocean, Foam, Mountains, Clouds, Sailboats + Instanced Coastal Flora)
        const _buildScenic = typeof buildMainMapScenicBase === 'function'
            ? buildMainMapScenicBase
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.buildMainMapScenicBase);
        if (typeof _buildScenic === 'function') {
            this.scenicBase = _buildScenic(T, this.scene, {
                islandRadius: this.layout.islandRadius,
                oceanY: -0.58,
                ecoGraphics: isEco,
                isRestMode: this.palette.starryMode,
                seed: 19900 + this.layout.day,
                includeHorizon: true,
                includeIslandBase: false,
                includeNature: true,
                natureInnerRadius: this.layout.islandRadius * 0.58,
                natureOuterRadius: this.layout.islandRadius * 0.88,
                natureBaseY: 0.56,
                treeCount: 0,
                bushCount: isEco ? 12 : 22,
                flowerCount: isEco ? 16 : 30,
                boulderCount: isEco ? 10 : 16,
                isSpotAllowed: (x, z) => (Math.abs(x) > 3.8 || z < -11.5) && Math.hypot(x, z - 12.5) > 5.5
            });
            this.horizonHandle = this.scenicBase ? this.scenicBase.horizonHandle : null;
        } else if (typeof buildScenicHorizonBackdrop === 'function') {
            try {
                this.horizonHandle = buildScenicHorizonBackdrop(T, this.scene, {
                    islandRadius: this.layout.islandRadius,
                    oceanY: -0.58,
                    ecoGraphics: isEco,
                    isRestMode: this.palette.starryMode,
                    seed: 19900 + this.layout.day
                });
            } catch (_err) { this.horizonHandle = null; }
        }

        // 2. Sculpted Multi-Tier Coastal Island, Cobblestone Harbor Square & Detailed Harbor Chapel
        this._buildIslandAndChapel();

        // 3. Instanced Swaying Palms/Pines
        this._buildInstancedPalms();

        // 4. Hanging Pier String-Lanterns, Fluttering Banners & Ember/Firefly Particles
        this._buildLanternsBannersAndParticles();

        // 5. Quiet Anchor + Golden Prayer Ripple + Objective Targets
        this._buildAnchorAndObjectives();

        // 6. Universal Custom Player Avatar & Pip the Bot (for Co-Op days)
        this._buildActors();

        this._updateCamera(safeW, safeH);
        return this.scene;
    }

    _buildIslandAndChapel() {
        const T = this.THREE;
        // Multi-tier sculpted coastal headland: warm sandy beach ring + stone cliff rim + lush grassy plateau
        const shore = new T.Mesh(
            new T.CylinderGeometry(this.layout.islandRadius, this.layout.islandRadius + 2.6, 1.35, 32),
            new T.MeshStandardMaterial({ color: 0xE8CFA0, roughness: 0.9, flatShading: true })
        );
        shore.position.set(0, -0.36, 0);
        shore.receiveShadow = true;
        this.scene.add(shore);

        const cliffTrim = new T.Mesh(
            new T.CylinderGeometry(this.layout.islandRadius - 1.35, this.layout.islandRadius - 0.55, 0.52, 28),
            new T.MeshStandardMaterial({ color: 0x9CA3AF, roughness: 0.88, flatShading: true })
        );
        cliffTrim.position.set(0, 0.08, 0);
        cliffTrim.receiveShadow = true;
        this.scene.add(cliffTrim);

        const grass = new T.Mesh(
            new T.CylinderGeometry(this.layout.islandRadius - 2.1, this.layout.islandRadius - 1.2, 0.68, 32),
            new T.MeshStandardMaterial({ color: 0x4E8E49, roughness: 0.86, flatShading: true })
        );
        grass.position.set(0, 0.28, 0);
        grass.receiveShadow = true;
        this.scene.add(grass);

        // Cobblestone Harbor Square & curbed stone walkways
        const cobbleMat = new T.MeshStandardMaterial({ color: 0xCBD5E1, roughness: 0.84, flatShading: true });
        const curbMat = new T.MeshStandardMaterial({ color: 0x94A3B8, roughness: 0.86, flatShading: true });
        const square = new T.Mesh(new T.CylinderGeometry(5.6, 5.9, 0.16, 16), cobbleMat);
        square.position.set(0, 0.64, 2.5);
        square.receiveShadow = true;
        this.scene.add(square);

        const nsPath = new T.Mesh(new T.BoxGeometry(3.4, 0.15, 24.4), cobbleMat);
        nsPath.position.set(0, 0.63, -1.5);
        nsPath.receiveShadow = true;
        this.scene.add(nsPath);
        const ewPath = new T.Mesh(new T.BoxGeometry(21.2, 0.15, 2.8), cobbleMat);
        ewPath.position.set(0, 0.63, 2.5);
        ewPath.receiveShadow = true;
        this.scene.add(ewPath);

        // Elevated Chapel Terrace & stone steps
        const chapelTerrace = new T.Mesh(new T.CylinderGeometry(6.8, 7.4, 0.42, 16), curbMat);
        chapelTerrace.position.set(this.layout.chapelPos.x, 0.72, this.layout.chapelPos.z);
        chapelTerrace.receiveShadow = true;
        this.scene.add(chapelTerrace);
        for (let st = 0; st < 3; st += 1) {
            const stepMesh = new T.Mesh(new T.BoxGeometry(3.2 - st * 0.2, 0.14, 0.65), cobbleMat);
            stepMesh.position.set(this.layout.chapelPos.x, 0.68 + st * 0.1, this.layout.chapelPos.z + 5.6 - st * 0.55);
            this.scene.add(stepMesh);
        }

        // Coastal Wooden Pier with deck planks, pilings & mooring bollards
        const pierMat = new T.MeshStandardMaterial({ color: 0x92400E, roughness: 0.84, flatShading: true });
        const bollardMat = new T.MeshStandardMaterial({ color: 0x57534E, roughness: 0.85, flatShading: true });
        const pier = new T.Mesh(new T.BoxGeometry(5.8, 0.44, 7.8), pierMat);
        pier.position.set(0, 0.46, 13.4);
        pier.receiveShadow = true;
        this.scene.add(pier);
        for (let p = 0; p < 4; p += 1) {
            const pz = 10.6 + p * 2.1;
            for (const px of [-2.65, 2.65]) {
                const piling = new T.Mesh(new T.CylinderGeometry(0.16, 0.2, 2.2, 6), pierMat);
                piling.position.set(px, -0.35, pz);
                this.scene.add(piling);
                const bollard = new T.Mesh(new T.CylinderGeometry(0.14, 0.18, 0.58, 6), bollardMat);
                bollard.position.set(px * 0.92, 0.94, pz);
                this.scene.add(bollard);
            }
        }

        // Richly Detailed Harbor Chapel (stone foundation, timber roof beams, arched glowing stained glass, Cross-Beacon)
        const chapel = new T.Group();
        chapel.position.set(this.layout.chapelPos.x, this.layout.chapelPos.y + 0.26, this.layout.chapelPos.z);

        const stoneMat = new T.MeshStandardMaterial({ color: 0xE7E5E4, roughness: 0.8, flatShading: true });
        const foundationMat = new T.MeshStandardMaterial({ color: 0xA8A29E, roughness: 0.88, flatShading: true });
        const timberMat = new T.MeshStandardMaterial({ color: 0x78350F, roughness: 0.8, flatShading: true });
        const roofMat = new T.MeshStandardMaterial({ color: 0x9A3412, roughness: 0.76, flatShading: true });
        this.chapelWindowMat = new T.MeshStandardMaterial({
            color: 0xFEF08A,
            emissive: this.palette.chapelGlow,
            emissiveIntensity: Math.max(1.15, this.palette.chapelGlowIntensity),
            roughness: 0.3
        });

        const plinth = new T.Mesh(new T.BoxGeometry(6.9, 0.55, 5.9), foundationMat);
        plinth.position.set(0, 0.28, 0);
        chapel.add(plinth);

        const walls = new T.Mesh(new T.BoxGeometry(6.2, 3.7, 5.2), stoneMat);
        walls.position.set(0, 2.25, 0);
        walls.castShadow = true;
        walls.receiveShadow = true;
        chapel.add(walls);

        // Corner timber buttress beams
        for (const bx of [-3.08, 3.08]) {
            for (const bz of [-2.58, 2.58]) {
                const beam = new T.Mesh(new T.BoxGeometry(0.32, 3.85, 0.32), timberMat);
                beam.position.set(bx, 2.3, bz);
                chapel.add(beam);
            }
        }

        // Pitched timber roof + ridge beam
        const roof = new T.Mesh(new T.ConeGeometry(5.05, 2.75, 4), roofMat);
        roof.position.set(0, 5.35, 0);
        roof.rotation.y = Math.PI / 4;
        roof.castShadow = true;
        chapel.add(roof);

        // Arched sanctuary wooden doorway + warm threshold glow
        const doorFrame = new T.Mesh(new T.BoxGeometry(1.9, 2.5, 0.28), timberMat);
        doorFrame.position.set(0, 1.5, 2.58);
        chapel.add(doorFrame);
        const doorGlow = new T.Mesh(new T.BoxGeometry(1.42, 2.18, 0.32), this.chapelWindowMat);
        doorGlow.position.set(0, 1.4, 2.62);
        chapel.add(doorGlow);

        // Glowing stained-glass rose window + side lancets
        const roseWin = new T.Mesh(new T.CircleGeometry(0.68, 16), this.chapelWindowMat);
        roseWin.position.set(0, 3.35, 2.64);
        chapel.add(roseWin);

        const sideOffsets = [-1.55, 0, 1.55];
        for (let i = 0; i < sideOffsets.length; i += 1) {
            const winL = new T.Mesh(new T.BoxGeometry(0.18, 1.55, 0.72), this.chapelWindowMat);
            winL.position.set(-3.12, 2.35, sideOffsets[i]);
            chapel.add(winL);
            const winR = new T.Mesh(new T.BoxGeometry(0.18, 1.55, 0.72), this.chapelWindowMat);
            winR.position.set(3.12, 2.35, sideOffsets[i]);
            chapel.add(winR);
        }

        // Warm Cross-Beacon atop the Harbor Chapel
        const crossGroup = new T.Group();
        crossGroup.position.set(0, 7.05, 0);
        const crossMat = new T.MeshStandardMaterial({
            color: 0xFEF08A,
            emissive: 0xF59E0B,
            emissiveIntensity: 1.55,
            roughness: 0.25
        });
        const vBar = new T.Mesh(new T.BoxGeometry(0.26, 1.65, 0.26), crossMat);
        const hBar = new T.Mesh(new T.BoxGeometry(1.02, 0.24, 0.26), crossMat);
        hBar.position.set(0, 0.3, 0);
        crossGroup.add(vBar, hBar);
        chapel.add(crossGroup);
        this.crossBeaconMesh = crossGroup;

        this.scene.add(chapel);

        // Great Harbor Spire on North Bluff
        const spireBase = new T.Mesh(
            new T.CylinderGeometry(1.1, 1.65, 5.2, 8),
            new T.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.72, flatShading: true })
        );
        spireBase.position.set(this.layout.spirePos.x, 3.1, this.layout.spirePos.z);
        this.scene.add(spireBase);
        const spireLantern = new T.Mesh(
            new T.OctahedronGeometry(0.85, 0),
            new T.MeshStandardMaterial({
                color: 0xFDE047,
                emissive: 0xF59E0B,
                emissiveIntensity: this.layout.day >= 24 ? 1.8 : 0.95
            })
        );
        spireLantern.position.set(this.layout.spirePos.x, 6.2, this.layout.spirePos.z);
        this.scene.add(spireLantern);
    }

    _buildInstancedPalms() {
        const T = this.THREE;
        const coords = this.layout.palmCoords;
        if (!Array.isArray(coords) || coords.length === 0) return;

        const trunkGeom = new T.CylinderGeometry(0.18, 0.32, 3.6, 6);
        const trunkMat = new T.MeshStandardMaterial({ color: 0x78350F, roughness: 0.9 });
        const crownGeom = new T.ConeGeometry(1.65, 2.2, 7);
        const crownMat = new T.MeshStandardMaterial({ color: 0x15803D, roughness: 0.8 });

        if (typeof T.InstancedMesh === 'function') {
            this.palmTrunksMesh = new T.InstancedMesh(trunkGeom, trunkMat, coords.length);
            this.palmCrownsMesh = new T.InstancedMesh(crownGeom, crownMat, coords.length);
            for (let i = 0; i < coords.length; i += 1) {
                const [px, pz, sc] = coords[i];
                this._dummy.position.set(px, 2.1 * sc, pz);
                this._dummy.rotation.set(0, i * 0.7, 0);
                this._dummy.scale.set(sc, sc, sc);
                this._dummy.updateMatrix();
                this.palmTrunksMesh.setMatrixAt(i, this._dummy.matrix);

                this._dummy.position.set(px, 4.1 * sc, pz);
                this._dummy.updateMatrix();
                this.palmCrownsMesh.setMatrixAt(i, this._dummy.matrix);
            }
            this.scene.add(this.palmTrunksMesh);
            this.scene.add(this.palmCrownsMesh);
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
            const post = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 2.5, 6), postMat);
            post.position.set(lx, 1.85, lz);
            this.scene.add(post);
            const bulb = new T.Mesh(new T.SphereGeometry(0.24, 8, 8), bulbMat);
            bulb.position.set(lx, 3.15, lz);
            this.scene.add(bulb);
        }

        // Fluttering banners
        const bannerMat = new T.MeshStandardMaterial({
            color: this.layout.day >= 24 ? 0xF59E0B : 0x0284C7,
            roughness: 0.65,
            side: T.DoubleSide
        });
        for (let i = 0; i < this.layout.banners.length; i += 1) {
            const [bx, bz] = this.layout.banners[i];
            const pole = new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 3.4, 6), postMat);
            pole.position.set(bx, 2.3, bz);
            this.scene.add(pole);
            const flag = new T.Mesh(new T.PlaneGeometry(1.1, 0.62), bannerMat);
            flag.position.set(bx + 0.56, 3.55, bz);
            this.scene.add(flag);
            this.bannerMeshes.push(flag);
        }

        // Gentle rising ember / firefly particles (zero per-frame allocation)
        const count = this.graphicsMode === 'eco' ? 24 : 48;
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
            color: 0xFDE047,
            size: 0.24,
            transparent: true,
            opacity: 0.8
        });
        this.emberPoints = new T.Points(pGeom, pMat);
        this.scene.add(this.emberPoints);
    }

    _buildAnchorAndObjectives() {
        const T = this.THREE;
        // Quiet Anchor stone altar in front of the Harbor Chapel
        const altar = new T.Mesh(
            new T.CylinderGeometry(0.85, 1.05, 0.9, 8),
            new T.MeshStandardMaterial({ color: 0xE7E5E4, roughness: 0.7 })
        );
        altar.position.set(this.layout.anchorPos.x, 1.05, this.layout.anchorPos.z);
        this.scene.add(altar);

        // Glowing golden aura ring around Quiet Anchor
        this.anchorRingMesh = new T.Mesh(
            new T.TorusGeometry(1.7, 0.09, 8, 24),
            new T.MeshStandardMaterial({
                color: 0xFDE047,
                emissive: 0xF59E0B,
                emissiveIntensity: 1.5
            })
        );
        this.anchorRingMesh.rotation.x = Math.PI / 2;
        this.anchorRingMesh.position.set(this.layout.anchorPos.x, 0.78, this.layout.anchorPos.z);
        this.scene.add(this.anchorRingMesh);

        // Expanding 2.5s golden prayer ripple ring (hidden until prayed)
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
        this.rippleMesh.position.set(this.layout.anchorPos.x, 0.9, this.layout.anchorPos.z);
        this.rippleMesh.visible = false;
        this.scene.add(this.rippleMesh);

        // Hidden mist stepping stones (become illuminated when anchorPrayerUsed === true)
        for (let i = 0; i < this.layout.steppingStones.length; i += 1) {
            const [sx, sz] = this.layout.steppingStones[i];
            const stone = new T.Mesh(
                new T.CylinderGeometry(0.95, 1.05, 0.24, 8),
                new T.MeshStandardMaterial({
                    color: 0xFDE68A,
                    emissive: 0xF59E0B,
                    emissiveIntensity: 0.15,
                    transparent: true,
                    opacity: 0.22
                })
            );
            stone.position.set(sx, 0.66, sz);
            this.scene.add(stone);
            this.stoneMeshes.push(stone);
        }

        // Supply dock pile for repair_supplies missions
        if (this.layout.objectiveType === 'repair_supplies') {
            const crate = new T.Mesh(
                new T.BoxGeometry(1.4, 1.0, 1.4),
                new T.MeshStandardMaterial({ color: 0xD97706, emissive: 0xB45309, emissiveIntensity: 0.45 })
            );
            crate.position.set(this.layout.dockSupplyPos.x, 1.12, this.layout.dockSupplyPos.z);
            this.scene.add(crate);
        }

        // Objective target meshes
        this.targetMeshes = [];
        for (let i = 0; i < this.layout.targets.length; i += 1) {
            const t = this.layout.targets[i];
            const mesh = new T.Mesh(
                new T.CylinderGeometry(0.82, 0.92, 1.25, 10),
                new T.MeshStandardMaterial({
                    color: 0x38BDF8,
                    emissive: 0x0284C7,
                    emissiveIntensity: 0.85,
                    transparent: true,
                    opacity: t.requiresAnchor ? 0.35 : 0.95
                })
            );
            mesh.position.set(t.x, 1.25, t.z);
            this.scene.add(mesh);
            this.targetMeshes.push(mesh);
        }
    }

    _buildActors() {
        const T = this.THREE;
        // 100% Universal Custom Avatar carry-over (robeColor, hairStyle, hairColor, skinTone, accessory, displayName)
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
        this.playerGroup.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
        this.scene.add(this.playerGroup);

        // Carried supply crate indicator
        this.carryCrateMesh = new T.Mesh(
            new T.BoxGeometry(0.65, 0.55, 0.65),
            new T.MeshStandardMaterial({ color: 0xF59E0B, roughness: 0.6 })
        );
        this.carryCrateMesh.position.set(0, 1.95, 0);
        this.carryCrateMesh.visible = false;
        this.playerGroup.add(this.carryCrateMesh);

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
            bot.add(bBody);
            bot.add(bHead);
            bot.position.set(this.botPos.x, this.botPos.y, this.botPos.z);
            this.botGroup = bot;
            this.scene.add(bot);

            // Linked Golden Lantern Beam connecting Player & Pip once Anchor prayer is offered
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
     * Trigger the Quiet Anchor "Pause & Seek the Lord" 1-tap prayer.
     * NEVER auto-wins: starts a 2.5s golden ripple that stills wind, illuminates
     * hidden stepping stones, restores Resolve to 100%, and links Pip's lantern.
     */
    prayAtAnchor(prayerIndex = 0) {
        const prayers = Array.isArray(this.dayDef.anchorPrayers) && this.dayDef.anchorPrayers.length > 0
            ? this.dayDef.anchorPrayers
            : DEFAULT_ANCHOR_PRAYERS;
        const idx = Math.max(0, Math.min(prayers.length - 1, Math.floor(Number(prayerIndex) || 0)));
        this.anchorPrayerUsed = true;
        this.prayerRippleTimer = 2.5;
        this.resolveLevel = 100;
        this.selectedPrayerText = prayers[idx];

        if (this.rippleMesh) {
            this.rippleMesh.visible = true;
            this.rippleMesh.scale.set(1, 1, 1);
            if (this.rippleMesh.material) this.rippleMesh.material.opacity = 0.92;
        }
        // Illuminate hidden stepping stones & mist targets
        for (let i = 0; i < this.stoneMeshes.length; i += 1) {
            const m = this.stoneMeshes[i];
            if (m && m.material) {
                m.material.opacity = 0.96;
                m.material.emissiveIntensity = 1.1;
            }
        }
        for (let i = 0; i < this.targetMeshes.length; i += 1) {
            const tm = this.targetMeshes[i];
            if (tm && tm.material) tm.material.opacity = 0.98;
        }
        if (this.linkBeamMesh) {
            this.linkBeamMesh.visible = true;
        }
        if (this.scene && this.scene.fog) {
            this.scene.fog.density = Math.max(0.004, this.palette.fogDensity * 0.5);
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
        return (dx * dx + dz * dz) <= 18.0;
    }

    step(dtSec = 0.016) {
        if (this.disposed) return;
        const dt = Math.min(0.05, Math.max(0.001, Number(dtSec) || 0.016));
        this.elapsedSec += dt;

        // 1. Camera-relative movement & wind push (wind stills once Anchor Prayer is offered)
        const baseSpeed = this.activeRole === 'builder' && this.carryingSupply ? 7.8 : 7.2;
        const relMove = this.cameraRig
            ? this.cameraRig.getCameraRelativeMove(this.input.moveX, this.input.moveZ, this._moveScratch)
            : { x: this.input.moveX, z: this.input.moveZ };
        const moveMag = Math.hypot(relMove.x, relMove.z);
        const normDiv = moveMag > 1 ? moveMag : 1;
        let vx = (relMove.x / normDiv) * baseSpeed;
        let vz = (relMove.z / normDiv) * baseSpeed;

        const windActive = !this.anchorPrayerUsed && this.palette.windStrength > 1.5;
        if (windActive) {
            const resist = this.activeRole === 'light_bearer' ? 0.45 : 1.0;
            vx -= this.palette.windStrength * 0.45 * resist;
            // Solo hustle without pausing at the Quiet Anchor gradually drains Lantern Resolve
            if (moveMag > 0.1) {
                this.resolveLevel = Math.max(20, this.resolveLevel - dt * 5.2);
            }
        } else if (this.anchorPrayerUsed) {
            this.resolveLevel = Math.min(100, this.resolveLevel + dt * 4.0);
        }

        const nextX = this.playerPos.x + vx * dt;
        const nextZ = this.playerPos.z + vz * dt;
        const distFromCenter = Math.hypot(nextX, nextZ);
        const maxR = this.layout.islandRadius - 1.6;
        if (distFromCenter <= maxR) {
            this.playerPos.x = nextX;
            this.playerPos.z = nextZ;
        } else if (distFromCenter > 0.001) {
            this.playerPos.x = (nextX / distFromCenter) * maxR;
            this.playerPos.z = (nextZ / distFromCenter) * maxR;
        }

        if (moveMag > 0.08) {
            this.playerHeading = typeof stepAvatarHeading === 'function'
                ? stepAvatarHeading(this.playerHeading, relMove.x, relMove.z, dt, 14)
                : Math.atan2(relMove.x, relMove.z);
        }

        if (this.input.jump && this.playerPos.y <= 0.66) {
            this.playerVelY = 8.4;
            this.input.jump = false;
        }
        this.playerVelY -= 22.0 * dt;
        this.playerPos.y += this.playerVelY * dt;
        if (this.playerPos.y < 0.65) {
            this.playerPos.y = 0.65;
            this.playerVelY = 0;
        }

        if (this.playerGroup) {
            this.playerGroup.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
            this.playerGroup.rotation.y = this.playerHeading;
        }
        if (this.playerAvatar && typeof this.playerAvatar.setPose === 'function') {
            const pose = this.playerPos.y > 0.72 ? 'jumping' : (moveMag > 0.08 ? 'walking' : 'idle');
            this.playerAvatar.setPose(pose, this.elapsedSec);
        }

        // 2. Pip the Bot AI on Co-Op days
        if (this.layout.isCoop && this.botGroup) {
            const uncompleted = this.layout.targets.find((t) => !t.completed && t.coopPlate)
                || this.layout.targets.find((t) => !t.completed);
            const destX = uncompleted ? uncompleted.x : this.layout.anchorPos.x;
            const destZ = uncompleted ? uncompleted.z : this.layout.anchorPos.z;
            const bdx = destX - this.botPos.x;
            const bdz = destZ - this.botPos.z;
            const bDist = Math.hypot(bdx, bdz);
            if (bDist > 0.45) {
                const stepDist = Math.min(bDist, (this.anchorPrayerUsed ? 5.6 : 2.8) * dt);
                this.botPos.x += (bdx / bDist) * stepDist;
                this.botPos.z += (bdz / bDist) * stepDist;
            }
            this.botGroup.position.set(this.botPos.x, this.botPos.y, this.botPos.z);

            if (this.linkBeamMesh && this.linkBeamMesh.visible) {
                const mx = (this.playerPos.x + this.botPos.x) * 0.5;
                const mz = (this.playerPos.z + this.botPos.z) * 0.5;
                const span = Math.max(0.1, Math.hypot(this.playerPos.x - this.botPos.x, this.playerPos.z - this.botPos.z));
                this.linkBeamMesh.position.set(mx, 1.35, mz);
                this.linkBeamMesh.scale.set(1, span, 1);
                this.linkBeamMesh.rotation.set(0, 0, Math.PI / 2);
                this.linkBeamMesh.rotation.y = -Math.atan2(this.botPos.z - this.playerPos.z, this.botPos.x - this.playerPos.x);
            }
        }

        // 3. Prayer Golden Ripple animation (2.5s)
        if (this.prayerRippleTimer > 0) {
            this.prayerRippleTimer = Math.max(0, this.prayerRippleTimer - dt);
            if (this.rippleMesh) {
                const progress = 1 - (this.prayerRippleTimer / 2.5);
                const s = 1 + progress * 16.0;
                this.rippleMesh.scale.set(s, s, 1);
                if (this.rippleMesh.material) this.rippleMesh.material.opacity = Math.max(0, 0.9 * (1 - progress));
                if (this.prayerRippleTimer <= 0) this.rippleMesh.visible = false;
            }
        }

        // 4. Objective Interactions
        this._checkObjectives();

        // 5. Living World Animations (Ocean, Palms, Banners, Particles, Cross-Beacon)
        if (this.scenicBase && typeof this.scenicBase.update === 'function') {
            this.scenicBase.update(dt, this.elapsedSec);
        } else if (this.horizonHandle && typeof this.horizonHandle.update === 'function') {
            this.horizonHandle.update(dt, this.elapsedSec);
        }
        if (this.anchorRingMesh) {
            this.anchorRingMesh.rotation.z = this.elapsedSec * 0.8;
        }
        if (this.crossBeaconMesh) {
            this.crossBeaconMesh.rotation.y = Math.sin(this.elapsedSec * 0.6) * 0.14;
        }
        for (let i = 0; i < this.bannerMeshes.length; i += 1) {
            this.bannerMeshes[i].rotation.y = Math.sin(this.elapsedSec * 2.8 + i) * 0.25;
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
            const swayAmp = this.anchorPrayerUsed ? 0.04 : 0.11;
            for (let i = 0; i < coords.length; i += 1) {
                const [px, pz, sc] = coords[i];
                this._dummy.position.set(px, 4.1 * sc, pz);
                this._dummy.rotation.set(Math.sin(this.elapsedSec * 1.6 + i) * swayAmp, i * 0.7, Math.cos(this.elapsedSec * 1.3 + i) * swayAmp);
                this._dummy.scale.set(sc, sc, sc);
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

    _checkObjectives() {
        if (this.completed) return;

        // Pickup supply crate at Harbor Dock if repair_supplies
        if (this.layout.objectiveType === 'repair_supplies' && !this.carryingSupply) {
            const dDock = Math.hypot(this.playerPos.x - this.layout.dockSupplyPos.x, this.playerPos.z - this.layout.dockSupplyPos.z);
            if (dDock <= 2.6) {
                this.carryingSupply = true;
                if (this.carryCrateMesh) this.carryCrateMesh.visible = true;
                this._refreshHudDom();
            }
        }

        const interactRadius = this.activeRole === 'peacemaker' ? 2.75 : 2.15;
        let doneCount = 0;
        for (let i = 0; i < this.layout.targets.length; i += 1) {
            const t = this.layout.targets[i];
            if (t.completed) {
                doneCount += 1;
                continue;
            }
            // Mist trails & final spire require Quiet Anchor prayer first!
            if ((t.requiresAnchor || t.isFinalSpire) && !this.anchorPrayerUsed) continue;
            if (t.requiresCarry && !this.carryingSupply) continue;

            const dPlayer = Math.hypot(this.playerPos.x - t.x, this.playerPos.z - t.z);
            const dBot = this.layout.isCoop ? Math.hypot(this.botPos.x - t.x, this.botPos.z - t.z) : 999;
            if (dPlayer <= interactRadius || (t.coopPlate && this.anchorPrayerUsed && dBot <= 2.0)) {
                t.completed = true;
                doneCount += 1;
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
            }
        }

        if (doneCount >= this.layout.targets.length && this.anchorPrayerUsed) {
            this.completed = true;
            this._handleMissionComplete();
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

        const roleButtonsHtml = Object.keys(SERVANT_ROLE_META).map((rk) => {
            const rm = SERVANT_ROLE_META[rk];
            const unlocked = this.unlockedRoles.includes(rk);
            const active = this.activeRole === rk;
            return `<button type="button" class="kdb-role-btn${active ? ' is-active' : ''}${unlocked ? '' : ' is-locked'}" data-kdb-role="${rk}" ${unlocked ? '' : 'disabled'}><span>${rm.icon}</span><small>${escapeHtml(rm.label)}</small></button>`;
        }).join('');

        overlay.innerHTML = `
            <div class="kdb-canvas-wrap" data-kdb-canvas-wrap="1">
                <canvas class="kdb-canvas" data-kdb-canvas="1"></canvas>
            </div>
            <div class="kdb-hud-top">
                <div class="kdb-hud-title">
                    <span class="kdb-pill">Day ${this.layout.day} · ${escapeHtml(this.palette.label)}</span>
                    <strong>${escapeHtml(this.dayDef.title)}</strong>
                    <small data-kdb-objective="1">${escapeHtml(this.dayDef.objectiveLabel)}</small>
                </div>
                <div class="kdb-hud-actions">
                    <button type="button" class="kdb-icon-btn" data-kdb-zoom="-0.15" aria-label="Zoom In">＋</button>
                    <button type="button" class="kdb-icon-btn" data-kdb-zoom="0.15" aria-label="Zoom Out">−</button>
                    <button type="button" class="kdb-icon-btn" data-kdb-zoom-reset="1" aria-label="Reset Camera">🔭</button>
                    <button type="button" class="kdb-icon-btn" data-kdb-guide="1" aria-label="How to Play">❓</button>
                    <button type="button" class="kdb-icon-btn kdb-icon-btn--close" data-kdb-exit="1" aria-label="Exit Mission">✕</button>
                </div>
            </div>
            <div class="kdb-resolve-bar">
                <span>🏮 Resolve <strong data-kdb-resolve-val="1">100%</strong></span>
                <span data-kdb-progress-val="1">0 / ${this.layout.targets.length} Objectives</span>
                <span data-kdb-anchor-badge="1">🙏 Seek Quiet Anchor First</span>
            </div>
            <div class="kdb-role-wheel" aria-label="Servant Roles">${roleButtonsHtml}</div>
            <div class="kdb-controls-bottom">
                <div class="kdb-joy-pad" data-kdb-joy="1"><div class="kdb-joy-knob" data-kdb-joy-knob="1"></div></div>
                <div class="kdb-action-cluster">
                    <button type="button" class="kdb-pray-btn" data-kdb-open-prayer="1">🙏 Quiet Anchor</button>
                    <button type="button" class="kdb-jump-btn" data-kdb-jump="1">⬆ JUMP</button>
                </div>
            </div>
            <div class="kdb-modal-slot" data-kdb-modal-slot="1" hidden></div>
        `;

        document.body.appendChild(overlay);
        this.overlayEl = overlay;
        this.canvasWrapEl = overlay.querySelector('[data-kdb-canvas-wrap="1"]');
        const canvas = overlay.querySelector('[data-kdb-canvas="1"]');
        this.initScene({
            canvas,
            width: this.canvasWrapEl.clientWidth || window.innerWidth || 960,
            height: this.canvasWrapEl.clientHeight || window.innerHeight || 540
        });

        this._bindEvents();
        this._startLoop();
        return overlay;
    }

    _refreshHudDom() {
        if (!this.overlayEl) return;
        const resEl = this.overlayEl.querySelector('[data-kdb-resolve-val="1"]');
        if (resEl) resEl.textContent = `${Math.round(this.resolveLevel)}%`;
        const progEl = this.overlayEl.querySelector('[data-kdb-progress-val="1"]');
        const doneCount = this.layout.targets.filter((t) => t.completed).length;
        if (progEl) progEl.textContent = `${doneCount} / ${this.layout.targets.length} Objectives`;
        const anchorEl = this.overlayEl.querySelector('[data-kdb-anchor-badge="1"]');
        if (anchorEl) {
            anchorEl.textContent = this.anchorPrayerUsed
                ? '✨ Anchor Peace Active (Wind Stilled · Path Lit)'
                : '🙏 Walk to the Glowing Quiet Anchor First';
        }
        this.overlayEl.querySelectorAll('[data-kdb-role]').forEach((btn) => {
            btn.classList.toggle('is-active', btn.getAttribute('data-kdb-role') === this.activeRole);
        });
    }

    _openPrayerPicker() {
        if (!this.overlayEl) return;
        const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
        if (!slot) return;
        const prayers = Array.isArray(this.dayDef.anchorPrayers) && this.dayDef.anchorPrayers.length > 0
            ? this.dayDef.anchorPrayers
            : DEFAULT_ANCHOR_PRAYERS;
        slot.hidden = false;
        slot.innerHTML = `
            <div class="kdb-card" role="dialog" aria-label="Pause and Seek the Lord">
                <span class="kdb-eyebrow">🙏 Quiet Anchor · ${escapeHtml(this.dayDef.scriptureRef || 'John 15:5')}</span>
                <h3>Pause &amp; Seek the Lord</h3>
                <p class="kdb-scripture">“${escapeHtml(this.dayDef.scriptureLine || 'Apart from Me you can do nothing.')}”</p>
                <p class="kdb-sub">Tap a 1-tap prayer to send a calm golden ripple — stilling the wind, illuminating hidden stones, and restoring Lantern Resolve so you can serve faithfully.</p>
                <div class="kdb-prayer-list">
                    ${prayers.map((p, idx) => `<button type="button" class="kdb-prayer-opt" data-kdb-pick-prayer="${idx}">🙏 ${escapeHtml(p)}</button>`).join('')}
                </div>
                <button type="button" class="kdb-btn-ghost" data-kdb-close-modal="1">Return to Harbor</button>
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
                <span class="kdb-eyebrow">❓ How to Play · Season 1: Dawnbreak</span>
                <h3>Abide First, Then Rebuild</h3>
                <ul class="kdb-guide-list">
                    <li><strong>1. Pause at the Quiet Anchor:</strong> Walk to the glowing golden stone in front of the Harbor Chapel and tap <strong>🙏 Quiet Anchor</strong> to pray. This stills crosswinds, reveals hidden stepping stones, and restores Lantern Resolve.</li>
                    <li><strong>2. Serve Actively:</strong> Move with the thumbstick (or WASD / Arrow keys), tap <strong>JUMP</strong>, and switch unlocked Servant Roles (🧭 Navigator, 🔨 Builder, 🏮 Light-Bearer, 🕊️ Peacemaker).</li>
                    <li><strong>3. Weekend Co-Op:</strong> On Days 7, 14, 21 &amp; 30, Pip the Bot links lanterns with you after prayer to rebuild bridges and ignite the Spire!</li>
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
        slot.hidden = false;
        slot.innerHTML = `
            <div class="kdb-card" role="dialog" aria-label="Day Completed">
                <span class="kdb-eyebrow">🌅 Day ${this.layout.day} Complete · ${escapeHtml(this.dayDef.act || 'Dawnbreak')}</span>
                <h3>${escapeHtml(this.dayDef.title)}</h3>
                <p class="kdb-scripture">“${escapeHtml(this.dayDef.reflectionLine || '')}”</p>
                <div class="kdb-hangout-box">
                    <strong>🔥 Youth Hangout / Fire Circle Prompt</strong>
                    <p>${escapeHtml(this.dayDef.hangoutPrompt || '')}</p>
                </div>
                ${keepsakeUnlocked ? '<div class="kdb-keepsake-banner">🏆 Day 30 Complete! Your January 2027 Dawnbreak Keepsake Card is now unlocked!</div>' : ''}
                <p class="kdb-pastoral">💛 Celebrates faithfulness, teamwork &amp; participation — never a holiness score.</p>
                <button type="button" class="kdb-btn-primary" data-kdb-exit="1">Back to Chapter Map</button>
            </div>
        `;
    }

    _bindEvents() {
        if (!this.overlayEl) return;
        this.boundClick = (ev) => {
            const target = ev.target;
            if (!target || !target.closest) return;
            if (target.closest('[data-kdb-exit]')) {
                this.close();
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
                if (typeof triggerControlFeedback === 'function') triggerControlFeedback('prayer');
                return;
            }
            const roleBtn = target.closest('[data-kdb-role]');
            if (roleBtn) {
                this.switchRole(roleBtn.getAttribute('data-kdb-role'));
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
                this.input.jump = true;
                if (typeof triggerControlFeedback === 'function') triggerControlFeedback('jump');
            }
        };
        this.overlayEl.addEventListener('click', this.boundClick);

        // Virtual joystick pointer support
        const joyEl = this.overlayEl.querySelector('[data-kdb-joy="1"]');
        const knobEl = this.overlayEl.querySelector('[data-kdb-joy-knob="1"]');
        if (joyEl) {
            let activePtr = null;
            const updateJoy = (clientX, clientY) => {
                const rect = joyEl.getBoundingClientRect();
                const cx = rect.left + rect.width * 0.5;
                const cy = rect.top + rect.height * 0.5;
                const maxR = Math.max(24, rect.width * 0.42);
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
            joyEl.addEventListener('pointerdown', (e) => { activePtr = e.pointerId; updateJoy(e.clientX, e.clientY); });
            joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === activePtr) updateJoy(e.clientX, e.clientY); });
            const endJoy = (e) => {
                if (e.pointerId !== activePtr) return;
                activePtr = null;
                this.input.moveX = 0;
                this.input.moveZ = 0;
                if (knobEl && typeof updateJoystickVisuals === 'function') updateJoystickVisuals(joyEl, knobEl, 0, 0, false, { maxTravel: 32 });
            };
            joyEl.addEventListener('pointerup', endJoy);
            joyEl.addEventListener('pointercancel', endJoy);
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
            if (e.code === 'Space') this.input.jump = true;
            if (e.code === 'KeyE') this._openPrayerPicker();
            syncKeys();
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
        window.addEventListener('keydown', this.boundKeyDown);
        window.addEventListener('keyup', this.boundKeyUp);
        window.addEventListener('resize', this.boundResize);
    }

    _startLoop() {
        this.running = true;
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
        if (this.rafId && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        if (typeof window !== 'undefined') {
            if (this.boundKeyDown) window.removeEventListener('keydown', this.boundKeyDown);
            if (this.boundKeyUp) window.removeEventListener('keyup', this.boundKeyUp);
            if (this.boundResize) window.removeEventListener('resize', this.boundResize);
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
            this.overlayEl.remove();
            this.overlayEl = null;
        }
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
        return activeEngine;
    },
    close() {
        if (activeEngine) {
            activeEngine.close();
            activeEngine = null;
        }
    },
    DawnbreakMissionEngine,
    SKY_PHASE_PALETTES,
    SERVANT_ROLE_META,
    resolveMoodPalette,
    buildDawnbreakMissionLayout
};

if (typeof window !== 'undefined') {
    window.KoinoniaDawnbreak3D = KoinoniaDawnbreak3D;
}

export default KoinoniaDawnbreak3D;
