/* ==========================================================================
   FOG Portal v190 — Koinonia Phase 3: Builders Bay 2–4P Co-Op Harbor Engine
   public/js/koinonia-builders-bay.js

   Self-contained playable 3D harbor teamwork engine powered by vendored
   Three.js v0.185.1, KoinoniaScenicHorizon, KoinoniaAvatar & KoinoniaMobileControls:
   - 3 Cooperative Missions:
       1. bridge-crossing — Dual-Switch Bridge Crossing (3 drawbridges + Lighthouse Pier)
       2. lantern-relay   — Rising-Tide Lantern Relay (5 Storm Beacons + relay pass burst)
       3. supply-rescue   — Village Supply Rescue (6 crates incl. 2 heavy double-carry + Splash Bubble revives)
   - Supports 2–4P live co-op via 4-letter squad code (?join=CODE) & SSE stream
     PLUS Solo + Friendly Harbor Bot ("Pip") practice mode on 1 phone!
   - Strict 60 FPS mobile WebGL hygiene: DPR <= 2 (<= 1.25 Eco), InstancedMesh
     pilings & lanterns, zero per-frame allocations, preserveDrawingBuffer: false,
     full dispose() & forceContextLoss().
   - Strict Youth Safety: 6 whitelisted preset teamwork callouts ONLY (zero text input),
     zero PII (<=8-char names), crisp solid #FFFFFF iOS-scrollable modals,
     100% delegated data-kbb-* listeners, escapeHtml().
   ========================================================================== */

import * as DEFAULT_THREE from '/vendor/three/three.module.min.js';
import { buildScenicHorizonBackdrop, sampleOceanWaveHeight } from './koinonia-scenic-horizon.js?v=247';
import { triggerControlFeedback, updateJoystickVisuals } from './koinonia-mobile-controls.js?v=247';
import { createMainMapCameraRig, createActivePlayerAvatar, applyMainMapLightingAndAtmosphere, stepAvatarHeading } from './koinonia-main-map-rig.js?v=247';

const OVERLAY_ID = 'koinoniaBuildersBayOverlay';

export const BUILDERS_MISSIONS = Object.freeze([
    Object.freeze({
        slug: 'bridge-crossing',
        title: 'Dual-Switch Bridge Crossing',
        shortTitle: 'Bridge Crossing',
        icon: '🌉',
        description: 'Hold glowing pressure plates to raise 3 sequential harbor drawbridges, latch each lock lever permanently, and cross together to the Lighthouse Pier.',
        goalLabel: '3 Drawbridges + Lighthouse',
        goldTargetMs: 55000,
        silverTargetMs: 85000,
        accentHex: '#EA580C'
    }),
    Object.freeze({
        slug: 'lantern-relay',
        title: 'Rising-Tide Lantern Relay',
        shortTitle: 'Lantern Relay',
        icon: '🏮',
        description: 'Pick up and pass glowing lanterns across rising tidal timber docks for a relay speed burst, lighting all 5 Storm Beacons.',
        goalLabel: '5 Storm Beacons',
        goldTargetMs: 60000,
        silverTargetMs: 95000,
        accentHex: '#D97706'
    }),
    Object.freeze({
        slug: 'supply-rescue',
        title: 'Village Supply Rescue',
        shortTitle: 'Supply Rescue',
        icon: '📦',
        description: 'Deliver 6 harbor supply crates (2 heavy golden double-carry crates move 2x faster together!) and pop teammates out of Splash Bubbles.',
        goalLabel: '6 Supply Crates',
        goldTargetMs: 65000,
        silverTargetMs: 100000,
        accentHex: '#0284C7'
    })
]);

export const BUILDERS_CALLOUTS = Object.freeze({
    hold_switch: 'Hold the switch!',
    cross_now: 'Cross now!',
    pass_lantern: 'Pass the lantern!',
    help_carry: 'Help carry this!',
    got_you: "I've got you!",
    great_team: 'Great teamwork!'
});

const GRAVITY = -26.0;
const JUMP_VY = 10.6;
const BASE_MOVE_SPEED = 7.4;

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function formatBuildersTimeMs(ms) {
    const safe = Math.max(0, Math.round(Number(ms) || 0));
    const totalSec = Math.floor(safe / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    const tenths = Math.floor((safe % 1000) / 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function getMissionMeta(slug) {
    return BUILDERS_MISSIONS.find((m) => m.slug === slug) || BUILDERS_MISSIONS[0];
}

/**
 * Pure deterministic layout builder for all 3 Builders Bay harbor missions.
 * Guarantees wide solid Harbor Start Pier (topY = 0.60, spawn y = 0.62) and >= 6 colliders.
 */
export function buildHarborMissionLayout(missionSlug = 'bridge-crossing') {
    const mission = getMissionMeta(missionSlug);
    const slug = mission.slug;
    const platforms = [];
    const addDock = (id, x, z, w, d, kind = 'dock', extra = {}) => {
        const h = Number(extra.h) || 1.2;
        const y = Number(extra.y) || 0;
        platforms.push({
            id,
            x,
            y,
            z,
            w,
            h,
            d,
            topY: y + h * 0.5,
            kind,
            active: extra.active !== undefined ? Boolean(extra.active) : true,
            bridgeIndex: extra.bridgeIndex !== undefined ? extra.bridgeIndex : -1,
            lowTide: Boolean(extra.lowTide),
            color: extra.color || (kind === 'bridge' ? '#B45309' : (kind === 'goal' ? '#F59E0B' : '#92400E'))
        });
    };

    const layout = {
        missionSlug: slug,
        spawn: { x: 0, y: 0.62, z: 1.0 },
        botSpawn: { x: -2.2, y: 0.62, z: 0.2 },
        platforms,
        plates: [],
        levers: [],
        lighthouseGoal: null,
        lanternPickup: null,
        beacons: [],
        crates: [],
        dropZone: null,
        pilingCoords: [],
        lanternPostCoords: []
    };

    if (slug === 'bridge-crossing') {
        addDock('start_pier', 0, 0, 9.2, 8.2, 'start');
        addDock('bridge_0', 0, -7.8, 4.6, 7.6, 'bridge', { active: false, bridgeIndex: 0, h: 0.5, y: 0.35 });
        addDock('pier_1', 0, -15.6, 9.0, 8.0, 'dock');
        addDock('bridge_1', 0, -23.4, 4.6, 7.6, 'bridge', { active: false, bridgeIndex: 1, h: 0.5, y: 0.35 });
        addDock('pier_2', 0, -31.2, 9.0, 8.0, 'dock');
        addDock('bridge_2', 0, -39.0, 4.6, 7.6, 'bridge', { active: false, bridgeIndex: 2, h: 0.5, y: 0.35 });
        addDock('lighthouse_pier', 0, -47.2, 10.6, 8.8, 'goal');

        layout.plates = [
            { id: 'p0a', bridgeIndex: 0, plate: 'A', x: -2.4, y: 0.64, z: -2.6, pressed: false },
            { id: 'p0b', bridgeIndex: 0, plate: 'B', x: 2.4, y: 0.64, z: -2.6, pressed: false },
            { id: 'p1a', bridgeIndex: 1, plate: 'A', x: -2.4, y: 0.64, z: -18.0, pressed: false },
            { id: 'p1b', bridgeIndex: 1, plate: 'B', x: 2.4, y: 0.64, z: -18.0, pressed: false },
            { id: 'p2a', bridgeIndex: 2, plate: 'A', x: -2.4, y: 0.64, z: -33.6, pressed: false },
            { id: 'p2b', bridgeIndex: 2, plate: 'B', x: 2.4, y: 0.64, z: -33.6, pressed: false }
        ];
        layout.levers = [
            { id: 'l0', bridgeIndex: 0, x: 0, y: 0.64, z: -12.8, locked: false },
            { id: 'l1', bridgeIndex: 1, x: 0, y: 0.64, z: -28.4, locked: false },
            { id: 'l2', bridgeIndex: 2, x: 0, y: 0.64, z: -44.2, locked: false }
        ];
        layout.lighthouseGoal = { x: 0, y: 0.64, z: -48.6, radius: 2.4 };
    } else if (slug === 'lantern-relay') {
        addDock('start_pier', 0, 0, 9.4, 8.2, 'start');
        addDock('tide_walk_1', 0, -7.8, 4.8, 7.6, 'dock', { lowTide: true, color: '#78350F' });
        addDock('beacon_pier_1', -4.2, -14.8, 12.6, 6.8, 'dock');
        addDock('tide_walk_2', 2.4, -21.8, 4.8, 7.6, 'dock', { lowTide: true, color: '#78350F' });
        addDock('beacon_pier_2', 4.0, -28.8, 12.8, 6.8, 'dock');
        addDock('tide_walk_3', -2.0, -35.8, 4.8, 7.6, 'dock', { lowTide: true, color: '#78350F' });
        addDock('beacon_pier_3', 0, -43.2, 12.6, 8.2, 'goal');
        addDock('side_jetty', 6.4, -14.8, 5.2, 5.4, 'dock');

        layout.lanternPickup = { x: 0, y: 0.64, z: -2.2 };
        layout.beacons = [
            { index: 0, x: -8.2, y: 0.64, z: -14.8, lit: false },
            { index: 1, x: 6.4, y: 0.64, z: -14.8, lit: false },
            { index: 2, x: 8.2, y: 0.64, z: -28.8, lit: false },
            { index: 3, x: -3.6, y: 0.64, z: -43.2, lit: false },
            { index: 4, x: 3.6, y: 0.64, z: -43.2, lit: false }
        ];
    } else {
        // supply-rescue
        addDock('start_pier', 0, 0, 10.6, 8.8, 'start');
        addDock('west_link', -7.8, -1.6, 6.2, 4.4, 'dock');
        addDock('west_cargo', -13.2, -5.2, 7.2, 9.6, 'dock', { lowTide: true });
        addDock('east_link', 7.8, -1.6, 6.2, 4.4, 'dock');
        addDock('east_cargo', 13.2, -5.2, 7.2, 9.6, 'dock', { lowTide: true });
        addDock('north_link', 0, -8.2, 5.2, 8.0, 'dock');
        addDock('north_cargo', 0, -15.4, 13.0, 7.2, 'dock', { lowTide: true });
        addDock('outer_quay', 0, -22.2, 9.6, 6.8, 'dock', { lowTide: true });

        layout.dropZone = { x: 0, y: 0.64, z: 2.2, radius: 2.8 };
        layout.crates = [
            { index: 0, heavy: false, x: -13.2, z: -2.6, homeX: -13.2, homeZ: -2.6, status: 'dock', carriedBy: null },
            { index: 1, heavy: false, x: -13.2, z: -7.8, homeX: -13.2, homeZ: -7.8, status: 'dock', carriedBy: null },
            { index: 2, heavy: false, x: 13.2, z: -2.6, homeX: 13.2, homeZ: -2.6, status: 'dock', carriedBy: null },
            { index: 3, heavy: false, x: 13.2, z: -7.8, homeX: 13.2, homeZ: -7.8, status: 'dock', carriedBy: null },
            { index: 4, heavy: true, x: -3.2, z: -15.6, homeX: -3.2, homeZ: -15.6, status: 'dock', carriedBy: null },
            { index: 5, heavy: true, x: 3.2, z: -22.0, homeX: 3.2, homeZ: -22.0, status: 'dock', carriedBy: null }
        ];
    }

    // Generate deterministic timber piling & string-lantern coordinates for InstancedMesh
    for (let i = 0; i < platforms.length; i += 1) {
        const p = platforms[i];
        if (p.kind === 'bridge') continue;
        const hw = Math.max(1.2, p.w * 0.44);
        const hd = Math.max(1.2, p.d * 0.44);
        layout.pilingCoords.push(
            [p.x - hw, p.z - hd],
            [p.x + hw, p.z - hd],
            [p.x - hw, p.z + hd],
            [p.x + hw, p.z + hd]
        );
        layout.lanternPostCoords.push([p.x - hw, p.z], [p.x + hw, p.z]);
    }

    return layout;
}

function getKoinoniaAvatarApi() {
    if (typeof window !== 'undefined' && window.KoinoniaAvatar && typeof window.KoinoniaAvatar === 'object') {
        return window.KoinoniaAvatar;
    }
    if (typeof globalThis !== 'undefined' && globalThis.KoinoniaAvatar && typeof globalThis.KoinoniaAvatar === 'object') {
        return globalThis.KoinoniaAvatar;
    }
    return null;
}

function normalizeBuildersAvatarConfig(raw) {
    const api = getKoinoniaAvatarApi();
    if (api && typeof api.normalizeAvatarConfig === 'function') {
        return api.normalizeAvatarConfig(raw);
    }
    if (api && typeof api.sanitize === 'function') {
        return api.sanitize(raw);
    }
    const src = (raw && typeof raw === 'object') ? raw : {};
    return {
        robeColor: typeof src.robeColor === 'string' ? src.robeColor : (typeof src.robe === 'string' ? src.robe : 'ember-orange'),
        hairStyle: typeof src.hairStyle === 'string' ? src.hairStyle : 'short',
        hairColor: typeof src.hairColor === 'string' ? src.hairColor : 'espresso',
        skinTone: typeof src.skinTone === 'string' ? src.skinTone : 'tone-3',
        accessory: typeof src.accessory === 'string' ? src.accessory : (typeof src.prop === 'string' ? src.prop : 'none')
    };
}

function resolveBuildersRobeHex(cfg, fallbackHex = 0xEA580C) {
    const api = getKoinoniaAvatarApi();
    if (api && typeof api.getRobeHex === 'function' && cfg && cfg.robeColor) {
        const parsed = parseInt(String(api.getRobeHex(cfg.robeColor) || '').replace('#', ''), 16);
        if (Number.isFinite(parsed)) return parsed;
    }
    return fallbackHex;
}

function resolveBuildersSkinHex(cfg, fallbackHex = 0xF1C29B) {
    const api = getKoinoniaAvatarApi();
    if (api && typeof api.getSkinHex === 'function' && cfg && cfg.skinTone) {
        const parsed = parseInt(String(api.getSkinHex(cfg.skinTone) || '').replace('#', ''), 16);
        if (Number.isFinite(parsed)) return parsed;
    }
    return fallbackHex;
}

function buildStylizedCharacter(T, avatarCfg = {}, fallbackColor = 0xEA580C, trackedAvatarNodes = null, displayName = '') {
    const clean = normalizeBuildersAvatarConfig(avatarCfg);
    if (typeof createActivePlayerAvatar === 'function' && displayName) {
        const built = createActivePlayerAvatar(T, {
            avatarConfig: clean,
            displayName,
            scale: 1.0,
            showNameTag: true
        });
        if (built && built.group) {
            if (Array.isArray(trackedAvatarNodes) && built.avatarParts) trackedAvatarNodes.push(built.avatarParts);
            built.group.userData = built.group.userData || {};
            built.group.userData.appliedAvatarConfig = { ...built.avatarConfig };
            built.group.userData.displayName = built.displayName;
            built.group._avatarHandle = built;
            return built.group;
        }
    }
    const api = getKoinoniaAvatarApi();
    const buildFn = api && (typeof api.buildAvatarParts === 'function'
        ? api.buildAvatarParts
        : (typeof api.buildAvatarMesh === 'function' ? api.buildAvatarMesh : null));
    if (buildFn) {
        try {
            const built = buildFn(T, clean, { scale: 1.0 });
            const root = (built && built.root) || built;
            if (root) {
                if (!root.userData) root.userData = {};
                root.userData.appliedAvatarConfig = { ...clean };
                if (Array.isArray(trackedAvatarNodes)) trackedAvatarNodes.push(root);
                return root;
            }
        } catch (_err) {}
    }
    const g = new T.Group();
    const robeHex = avatarCfg && Object.keys(avatarCfg).length > 0 ? resolveBuildersRobeHex(clean, fallbackColor) : fallbackColor;
    const skinHex = resolveBuildersSkinHex(clean, 0xF1C29B);
    const body = new T.Mesh(
        new T.CylinderGeometry(0.32, 0.42, 1.15, 8),
        new T.MeshStandardMaterial({ color: robeHex, roughness: 0.72 })
    );
    body.position.y = 0.62;
    g.add(body);
    const head = new T.Mesh(
        new T.SphereGeometry(0.28, 10, 8),
        new T.MeshStandardMaterial({ color: skinHex, roughness: 0.75 })
    );
    head.position.y = 1.4;
    g.add(head);
    if (!g.userData) g.userData = {};
    g.userData.appliedAvatarConfig = { ...clean };
    return g;
}

/**
 * Playable 3D Harbor Simulation & Renderer Controller.
 * Accepts optional `threeLib` override for deterministic Node VM physics tests.
 */
export function createBuildersBayEngine(options = {}) {
    const T = options.threeLib || options.THREE || DEFAULT_THREE;
    const missionSlug = getMissionMeta(options.missionSlug).slug;
    const mode = options.mode === 'coop' ? 'coop' : 'solo_bot';
    const graphicsMode = options.graphicsMode === 'eco' ? 'eco' : 'standard';
    const audioEnabled = options.muted !== true;
    const layout = buildHarborMissionLayout(missionSlug);
    const playerAvatarConfig = normalizeBuildersAvatarConfig(options.avatar || options.avatarConfig || null);
    const playerDisplayName = String(options.displayName || 'Friend').slice(0, 24);
    let cameraRig = null;
    let lightingHandle = null;
    const moveScratch = { x: 0, z: 0, dx: 0, dz: 0 };
    const trackedAvatarNodes = [];

    const state = {
        missionSlug,
        mode,
        running: false,
        disposed: false,
        elapsedMs: 0,
        falls: 0,
        bridgesLockedCount: 0,
        beaconsLitCount: 0,
        deliveredCount: 0,
        relaysCount: 0,
        revivesCount: 0,
        completed: false,
        carryingLantern: false,
        botCarryingLantern: false,
        relayBoostSec: 0,
        carryingCrateIdx: -1,
        botCarryingCrateIdx: -1,
        playerSplashed: false,
        botSplashed: false,
        tideWaveTimer: 0,
        tideHeight: 0,
        statusPrompt: '',
        player: {
            x: layout.spawn.x,
            y: layout.spawn.y,
            z: layout.spawn.z,
            vx: 0,
            vy: 0,
            vz: 0,
            rotY: 0,
            grounded: true,
            lastSafeX: layout.spawn.x,
            lastSafeY: layout.spawn.y,
            lastSafeZ: layout.spawn.z
        },
        bot: {
            active: mode === 'solo_bot',
            name: 'Pip',
            x: layout.botSpawn.x,
            y: layout.botSpawn.y,
            z: layout.botSpawn.z,
            rotY: 0,
            targetX: layout.botSpawn.x,
            targetZ: layout.botSpawn.z
        },
        peers: new Map(), // actorKey -> { x, y, z, rotY, displayName, mesh }
        input: { moveX: 0, moveY: 0, jumpQueued: false, actionQueued: false, keys: new Set() }
    };

    // Pre-allocated scratch math objects (zero per-frame heap allocations)
    const tmpDummy = typeof T.Object3D === 'function' ? new T.Object3D() : null;
    let renderer = null;
    let scene = null;
    let camera = null;
    let horizon = null;
    let playerMesh = null;
    let botMesh = null;
    let carriedLanternMesh = null;
    let splashBubbleMesh = null;
    let tidePlaneMesh = null;
    let rafId = null;
    let lastFrameMs = 0;
    let poseSyncAcc = 0;
    let paused = false;
    const camState = {
        zoomScale: 1.0,
        yawOffset: 0,
        aspect: 1.33
    };

    const bridgeMeshes = new Map();
    const plateMeshes = new Map();
    const leverMeshes = new Map();
    const beaconMeshes = new Map();
    const crateMeshes = new Map();
    const disposableGeos = [];
    const disposableMats = [];

    function trackGeo(g) { if (g) disposableGeos.push(g); return g; }
    function trackMat(m) { if (m) disposableMats.push(m); return m; }

    function initScene(canvasHost) {
        if (!canvasHost || !T || typeof T.Scene !== 'function' || typeof T.WebGLRenderer !== 'function') {
            return false;
        }
        scene = new T.Scene();
        if (typeof T.Color === 'function') {
            scene.background = new T.Color(0x0369A1);
        }
        if (typeof T.FogExp2 === 'function') {
            scene.fog = new T.FogExp2(0x38BDF8, 0.0085);
        }

        const w = Math.max(320, Number(canvasHost.clientWidth) || (typeof window !== 'undefined' ? window.innerWidth : 640) || 640);
        const h = Math.max(240, Number(canvasHost.clientHeight) || (typeof window !== 'undefined' ? window.innerHeight : 480) || 480);
        camState.aspect = w / Math.max(1, h);
        const initPortrait = camState.aspect < 0.85;
        const initFov = initPortrait ? Math.min(66, 54 + (0.85 - camState.aspect) * 32) : 54;
        camera = new T.PerspectiveCamera(initFov, camState.aspect, 0.35, 320);
        const initDist = initPortrait ? 13.5 : 10.5;
        camera.position.set(state.player.x, state.player.y + 7.8, state.player.z + initDist);
        if (typeof camera.lookAt === 'function') {
            camera.lookAt(state.player.x, state.player.y + 1.1, state.player.z - 2.4);
        }

        try {
            renderer = new T.WebGLRenderer({
                antialias: graphicsMode !== 'eco',
                alpha: false,
                powerPreference: graphicsMode === 'eco' ? 'low-power' : 'high-performance',
                preserveDrawingBuffer: false
            });
        } catch (_err) {
            renderer = null;
            return false;
        }
        const maxDpr = graphicsMode === 'eco' ? 1.15 : 1.5;
        const dpr = Math.min(Number((typeof window !== 'undefined' && window.devicePixelRatio) || 1), maxDpr);
        if (typeof renderer.setPixelRatio === 'function') renderer.setPixelRatio(dpr);
        if (typeof renderer.setSize === 'function') renderer.setSize(w, h, true);
        if (renderer.domElement && renderer.domElement.style) {
            renderer.domElement.style.display = 'block';
            renderer.domElement.style.width = '100%';
            renderer.domElement.style.height = '100%';
            renderer.domElement.style.touchAction = 'none';
        }
        if (renderer.domElement && typeof canvasHost.appendChild === 'function') {
            canvasHost.innerHTML = '';
            canvasHost.appendChild(renderer.domElement);
        }

        // Main-Map Crisp Renderer & Coastal Lighting Rig (SRGBColorSpace + ACESFilmicToneMapping)
        const _applyLight = typeof applyMainMapLightingAndAtmosphere === 'function'
            ? applyMainMapLightingAndAtmosphere
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.applyMainMapLightingAndAtmosphere);
        if (typeof _applyLight === 'function') {
            lightingHandle = _applyLight(T, scene, renderer, {
                preset: 'coastal',
                ecoGraphics: graphicsMode === 'eco',
                hemiSky: 0xFFF7ED,
                hemiGround: 0x0C4A6E,
                hemiIntensity: 1.05,
                sunHex: 0xFDE68A,
                sunIntensity: 1.45,
                fogHex: 0x38BDF8,
                fogDensity: 0.0068,
                exposure: 1.12
            });
        } else {
            if (typeof T.HemisphereLight === 'function') scene.add(new T.HemisphereLight(0xFFF7ED, 0x0C4A6E, 1.05));
            if (typeof T.DirectionalLight === 'function') {
                const sun = new T.DirectionalLight(0xFDE68A, 1.15);
                sun.position.set(22, 34, 18);
                scene.add(sun);
            }
        }

        // Main-Map Camera Rig (smooth avatar follow, 360 drag-orbit, pinch/wheel zoom, camera-relative movement)
        const _createRig = typeof createMainMapCameraRig === 'function'
            ? createMainMapCameraRig
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createMainMapCameraRig);
        if (typeof _createRig === 'function') {
            cameraRig = _createRig({
                canvas: renderer ? renderer.domElement : null,
                azimuth: 0,
                elevation: 0.58,
                radius: initDist,
                minRadius: 6.5,
                maxRadius: 28.0,
                lookX: state.player.x,
                lookY: state.player.y + 1.1,
                lookZ: state.player.z,
                followYOffset: 1.1
            });
            cameraRig.applyViewport(camera, w, h);
        }

        // Scenic Living Ocean & Horizon
        try {
            horizon = buildScenicHorizonBackdrop(T, scene, {
                islandRadius: 30,
                oceanY: -1.15,
                ecoGraphics: graphicsMode === 'eco',
                seed: 19001
            });
        } catch (_err) {
            horizon = null;
        }

        // Solid Harbor Docks & Drawbridges
        for (let i = 0; i < layout.platforms.length; i += 1) {
            const p = layout.platforms[i];
            const geo = trackGeo(new T.BoxGeometry(p.w, p.h, p.d));
            const mat = trackMat(new T.MeshStandardMaterial({
                color: p.color,
                roughness: 0.78,
                metalness: 0.08
            }));
            const mesh = new T.Mesh(geo, mat);
            mesh.position.set(p.x, p.y, p.z);
            scene.add(mesh);
            if (p.kind === 'bridge') {
                bridgeMeshes.set(p.bridgeIndex, mesh);
                mesh.rotation.x = p.active ? 0 : -0.62;
                mesh.position.y = p.active ? p.y : p.y + 1.4;
            }
        }

        // InstancedMesh Harbor Timber Pilings (zero draw-call bloat!)
        if (typeof T.InstancedMesh === 'function' && tmpDummy && layout.pilingCoords.length > 0) {
            const pilingGeo = trackGeo(new T.CylinderGeometry(0.22, 0.26, 3.2, 6));
            const pilingMat = trackMat(new T.MeshStandardMaterial({ color: 0x57341B, roughness: 0.9 }));
            const pilingInst = new T.InstancedMesh(pilingGeo, pilingMat, layout.pilingCoords.length);
            for (let i = 0; i < layout.pilingCoords.length; i += 1) {
                const [px, pz] = layout.pilingCoords[i];
                tmpDummy.position.set(px, -0.35, pz);
                tmpDummy.rotation.set(0, 0, 0);
                tmpDummy.scale.set(1, 1, 1);
                tmpDummy.updateMatrix();
                pilingInst.setMatrixAt(i, tmpDummy.matrix);
            }
            if (pilingInst.instanceMatrix) pilingInst.instanceMatrix.needsUpdate = true;
            scene.add(pilingInst);
        }

        // InstancedMesh Warm Harbor Lanterns
        if (typeof T.InstancedMesh === 'function' && tmpDummy && layout.lanternPostCoords.length > 0) {
            const lanGeo = trackGeo(new T.SphereGeometry(0.22, 8, 6));
            const lanMat = trackMat(new T.MeshStandardMaterial({
                color: 0xFEF08A,
                emissive: 0xF59E0B,
                emissiveIntensity: 0.85
            }));
            const lanInst = new T.InstancedMesh(lanGeo, lanMat, layout.lanternPostCoords.length);
            for (let i = 0; i < layout.lanternPostCoords.length; i += 1) {
                const [lx, lz] = layout.lanternPostCoords[i];
                tmpDummy.position.set(lx, 2.05, lz);
                tmpDummy.rotation.set(0, 0, 0);
                tmpDummy.scale.set(1, 1, 1);
                tmpDummy.updateMatrix();
                lanInst.setMatrixAt(i, tmpDummy.matrix);
            }
            if (lanInst.instanceMatrix) lanInst.instanceMatrix.needsUpdate = true;
            scene.add(lanInst);
        }

        // Mission-Specific Interactive Props
        if (missionSlug === 'bridge-crossing') {
            for (let i = 0; i < layout.plates.length; i += 1) {
                const pl = layout.plates[i];
                const m = new T.Mesh(
                    trackGeo(new T.CylinderGeometry(0.95, 1.05, 0.18, 12)),
                    trackMat(new T.MeshStandardMaterial({
                        color: 0xEA580C,
                        emissive: 0x9A3412,
                        emissiveIntensity: 0.4,
                        polygonOffset: true,
                        polygonOffsetFactor: -1,
                        polygonOffsetUnits: -1
                    }))
                );
                m.position.set(pl.x, pl.y + 0.04, pl.z);
                m.receiveShadow = false;
                scene.add(m);
                plateMeshes.set(pl.id, m);
            }
            for (let i = 0; i < layout.levers.length; i += 1) {
                const lv = layout.levers[i];
                const m = new T.Mesh(
                    trackGeo(new T.BoxGeometry(0.45, 1.3, 0.45)),
                    trackMat(new T.MeshStandardMaterial({ color: 0xF59E0B, emissive: 0xB45309, emissiveIntensity: 0.35 }))
                );
                m.position.set(lv.x, lv.y + 0.65, lv.z);
                scene.add(m);
                leverMeshes.set(lv.id, m);
            }
            // Coastal Lighthouse Goal Tower
            if (layout.lighthouseGoal) {
                const tower = new T.Mesh(
                    trackGeo(new T.CylinderGeometry(1.1, 1.65, 6.2, 10)),
                    trackMat(new T.MeshStandardMaterial({ color: 0xFAF8F5, roughness: 0.5 }))
                );
                tower.position.set(layout.lighthouseGoal.x, 3.6, layout.lighthouseGoal.z - 2.2);
                scene.add(tower);
                const lamp = new T.Mesh(
                    trackGeo(new T.SphereGeometry(0.9, 10, 8)),
                    trackMat(new T.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xEA580C, emissiveIntensity: 1.1 }))
                );
                lamp.position.set(layout.lighthouseGoal.x, 7.1, layout.lighthouseGoal.z - 2.2);
                scene.add(lamp);
            }
        } else if (missionSlug === 'lantern-relay') {
            if (layout.lanternPickup) {
                const brazier = new T.Mesh(
                    trackGeo(new T.CylinderGeometry(0.65, 0.8, 0.9, 10)),
                    trackMat(new T.MeshStandardMaterial({ color: 0xF59E0B, emissive: 0xEA580C, emissiveIntensity: 0.6 }))
                );
                brazier.position.set(layout.lanternPickup.x, 1.05, layout.lanternPickup.z);
                scene.add(brazier);
            }
            for (let i = 0; i < layout.beacons.length; i += 1) {
                const bc = layout.beacons[i];
                const m = new T.Mesh(
                    trackGeo(new T.CylinderGeometry(0.45, 0.65, 2.5, 10)),
                    trackMat(new T.MeshStandardMaterial({ color: 0x475569, emissive: 0x1E293B, emissiveIntensity: 0.25 }))
                );
                m.position.set(bc.x, 1.85, bc.z);
                scene.add(m);
                beaconMeshes.set(bc.index, m);
            }
            // Animated Rising Tide Water Sheet
            if (typeof T.PlaneGeometry === 'function') {
                tidePlaneMesh = new T.Mesh(
                    trackGeo(new T.PlaneGeometry(34, 58, 1, 1)),
                    trackMat(new T.MeshStandardMaterial({
                        color: 0x38BDF8,
                        transparent: true,
                        opacity: 0.42,
                        roughness: 0.3,
                        polygonOffset: true,
                        polygonOffsetFactor: -1,
                        polygonOffsetUnits: -1
                    }))
                );
                tidePlaneMesh.rotation.x = -Math.PI / 2;
                tidePlaneMesh.position.set(0, -0.35, -22);
                tidePlaneMesh.receiveShadow = false;
                scene.add(tidePlaneMesh);
            }
        } else if (missionSlug === 'supply-rescue') {
            if (layout.dropZone) {
                const store = new T.Mesh(
                    trackGeo(new T.BoxGeometry(4.4, 2.6, 2.2)),
                    trackMat(new T.MeshStandardMaterial({ color: 0xFFF7ED, emissive: 0xEA580C, emissiveIntensity: 0.22 }))
                );
                store.position.set(layout.dropZone.x, 1.9, layout.dropZone.z + 1.8);
                scene.add(store);
            }
            for (let i = 0; i < layout.crates.length; i += 1) {
                const cr = layout.crates[i];
                const sz = cr.heavy ? 1.15 : 0.85;
                const m = new T.Mesh(
                    trackGeo(new T.BoxGeometry(sz, sz, sz)),
                    trackMat(new T.MeshStandardMaterial({
                        color: cr.heavy ? 0xF59E0B : 0xD97706,
                        emissive: cr.heavy ? 0xEA580C : 0x78350F,
                        emissiveIntensity: cr.heavy ? 0.42 : 0.15
                    }))
                );
                m.position.set(cr.x, 0.62 + sz * 0.5, cr.z);
                scene.add(m);
                crateMeshes.set(cr.index, m);
            }
        }

        // Local Player Mesh + Carried Lantern + Splash Bubble (carries custom avatar look!)
        playerMesh = buildStylizedCharacter(T, playerAvatarConfig, 0xEA580C, trackedAvatarNodes, playerDisplayName);
        playerMesh.position.set(state.player.x, state.player.y, state.player.z);
        scene.add(playerMesh);

        carriedLanternMesh = new T.Mesh(
            trackGeo(new T.SphereGeometry(0.26, 8, 6)),
            trackMat(new T.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xEA580C, emissiveIntensity: 1.1 }))
        );
        carriedLanternMesh.visible = false;
        scene.add(carriedLanternMesh);

        splashBubbleMesh = new T.Mesh(
            trackGeo(new T.SphereGeometry(1.05, 12, 10)),
            trackMat(new T.MeshStandardMaterial({ color: 0x7DD3FC, transparent: true, opacity: 0.46, roughness: 0.18 }))
        );
        splashBubbleMesh.visible = false;
        scene.add(splashBubbleMesh);

        // Friendly Harbor Bot ("Pip") in Solo Practice Mode
        if (state.bot.active) {
            botMesh = buildStylizedCharacter(T, { robeColor: 'sky-blue', hairStyle: 'cap', accessory: 'lantern' }, 0x0284C7, trackedAvatarNodes);
            botMesh.position.set(state.bot.x, state.bot.y, state.bot.z);
            scene.add(botMesh);
        }

        return true;
    }

    function findSupportingPlatformY(x, z, footY) {
        let bestTop = -Infinity;
        for (let i = 0; i < layout.platforms.length; i += 1) {
            const p = layout.platforms[i];
            if (!p.active) continue;
            const halfW = p.w * 0.5 + 0.34;
            const halfD = p.d * 0.5 + 0.34;
            if (Math.abs(x - p.x) <= halfW && Math.abs(z - p.z) <= halfD) {
                if (footY >= p.topY - 0.85 && p.topY > bestTop) {
                    bestTop = p.topY;
                }
            }
        }
        return bestTop;
    }

    function emitNetworkAction(action, payload = {}) {
        if (typeof options.onAction === 'function') {
            options.onAction(action, payload);
        }
    }

    function checkAndApplyMissionRules(dt) {
        const pl = state.player;
        const bot = state.bot;

        if (missionSlug === 'bridge-crossing') {
            // Friendly Bot ("Pip") walks onto the next unlocked bridge's Pressure Plate A!
            if (bot.active) {
                const nextIdx = layout.levers.findIndex((l) => !l.locked);
                if (nextIdx >= 0) {
                    const targetPlate = layout.plates.find((p) => p.bridgeIndex === nextIdx && p.plate === 'A');
                    if (targetPlate) {
                        bot.targetX = targetPlate.x;
                        bot.targetZ = targetPlate.z;
                    }
                } else if (layout.lighthouseGoal) {
                    bot.targetX = layout.lighthouseGoal.x - 1.5;
                    bot.targetZ = layout.lighthouseGoal.z + 1.0;
                }
            }

            // Evaluate plates
            for (let i = 0; i < layout.plates.length; i += 1) {
                const plate = layout.plates[i];
                let pressed = Math.hypot(pl.x - plate.x, pl.z - plate.z) <= 1.45;
                if (!pressed && bot.active && Math.hypot(bot.x - plate.x, bot.z - plate.z) <= 1.45) {
                    pressed = true;
                }
                if (!pressed) {
                    for (const peer of state.peers.values()) {
                        if (Math.hypot((peer.x || 0) - plate.x, (peer.z || 0) - plate.z) <= 1.45) {
                            pressed = true;
                            break;
                        }
                    }
                }
                if (plate.pressed !== pressed) {
                    plate.pressed = pressed;
                    emitNetworkAction('plate_state', { bridgeIndex: plate.bridgeIndex, plate: plate.plate, pressed });
                }
                const pm = plateMeshes.get(plate.id);
                if (pm && pm.position) {
                    pm.position.y = pressed ? plate.y - 0.06 : plate.y;
                }
            }

            // Evaluate bridges & lock levers
            let lockedCount = 0;
            for (let bIdx = 0; bIdx < 3; bIdx += 1) {
                const lv = layout.levers[bIdx];
                const anyPlate = layout.plates.some((p) => p.bridgeIndex === bIdx && p.pressed);
                const brPlat = layout.platforms.find((p) => p.bridgeIndex === bIdx);
                const raised = Boolean(lv.locked || anyPlate);
                if (brPlat) brPlat.active = raised;
                const bm = bridgeMeshes.get(bIdx);
                if (bm) {
                    const targetRot = raised ? 0 : -0.62;
                    const targetY = raised ? (brPlat ? brPlat.y : 0.35) : (brPlat ? brPlat.y + 1.4 : 1.75);
                    bm.rotation.x += (targetRot - bm.rotation.x) * Math.min(1, dt * 8);
                    bm.position.y += (targetY - bm.position.y) * Math.min(1, dt * 8);
                }
                if (!lv.locked && Math.hypot(pl.x - lv.x, pl.z - lv.z) <= 1.85) {
                    lv.locked = true;
                    if (brPlat) brPlat.active = true;
                    triggerControlFeedback('interact', audioEnabled);
                    emitNetworkAction('lock_bridge', { bridgeIndex: bIdx });
                    const lm = leverMeshes.get(lv.id);
                    if (lm && lm.material && lm.material.color && typeof lm.material.color.setHex === 'function') {
                        lm.material.color.setHex(0x16A34A);
                    }
                }
                if (lv.locked) lockedCount += 1;
            }
            state.bridgesLockedCount = lockedCount;

            if (lockedCount >= 3 && layout.lighthouseGoal && Math.hypot(pl.x - layout.lighthouseGoal.x, pl.z - layout.lighthouseGoal.z) <= layout.lighthouseGoal.radius) {
                triggerVictory();
            }
            state.statusPrompt = lockedCount < 3
                ? `Hold plates & latch Bridge ${lockedCount + 1}/3 Lock Lever!`
                : 'All 3 Bridges Locked! Cross to the Lighthouse Beacon!';
        } else if (missionSlug === 'lantern-relay') {
            const elapsedSec = state.elapsedMs * 0.001;
            state.tideHeight = sampleOceanWaveHeight(pl.x, pl.z, elapsedSec, { amplitude: 0.45 }) + Math.sin(elapsedSec * 1.1) * 0.35;
            if (tidePlaneMesh) {
                tidePlaneMesh.position.y = -0.25 + state.tideHeight * 0.5;
            }
            if (state.relayBoostSec > 0) {
                state.relayBoostSec = Math.max(0, state.relayBoostSec - dt);
            }

            // Pick up lantern at start brazier
            if (!state.carryingLantern && layout.lanternPickup && Math.hypot(pl.x - layout.lanternPickup.x, pl.z - layout.lanternPickup.z) <= 1.9) {
                state.carryingLantern = true;
                triggerControlFeedback('interact', audioEnabled);
                emitNetworkAction('pickup_lantern', {});
            }

            // Friendly Bot ("Pip") moves toward the next unlit beacon to receive relay passes
            const nextBeacon = layout.beacons.find((b) => !b.lit);
            if (bot.active && nextBeacon) {
                if (state.botCarryingLantern) {
                    bot.targetX = nextBeacon.x;
                    bot.targetZ = nextBeacon.z;
                    if (Math.hypot(bot.x - nextBeacon.x, bot.z - nextBeacon.z) <= 1.8) {
                        nextBeacon.lit = true;
                        state.botCarryingLantern = false;
                        state.carryingLantern = true; // Pass warm spark back to player
                        state.relayBoostSec = 3.5;
                        emitNetworkAction('light_beacon', { beaconIndex: nextBeacon.index });
                    }
                } else {
                    bot.targetX = (pl.x + nextBeacon.x) * 0.5;
                    bot.targetZ = (pl.z + nextBeacon.z) * 0.5;
                }
            }

            // Player action: Pass Lantern for Relay Boost
            if (state.input.actionQueued && state.carryingLantern) {
                state.relaysCount += 1;
                state.relayBoostSec = 3.5;
                if (bot.active && nextBeacon) {
                    state.carryingLantern = false;
                    state.botCarryingLantern = true;
                }
                triggerControlFeedback('dash', audioEnabled);
                emitNetworkAction('pass_lantern', {});
            }

            // Player lighting any unlit beacon on approach
            let litCount = 0;
            for (let i = 0; i < layout.beacons.length; i += 1) {
                const bc = layout.beacons[i];
                if (!bc.lit && state.carryingLantern && Math.hypot(pl.x - bc.x, pl.z - bc.z) <= 2.15) {
                    bc.lit = true;
                    triggerControlFeedback('interact', audioEnabled);
                    emitNetworkAction('light_beacon', { beaconIndex: bc.index });
                }
                const bm = beaconMeshes.get(bc.index);
                if (bm && bc.lit && bm.material && bm.material.color && typeof bm.material.color.setHex === 'function') {
                    bm.material.color.setHex(0xF59E0B);
                }
                if (bc.lit) litCount += 1;
            }
            state.beaconsLitCount = litCount;
            if (litCount >= layout.beacons.length) {
                triggerVictory();
            }
            state.statusPrompt = state.carryingLantern
                ? `Light Storm Beacons (${litCount}/5) · Tap ACTION to Pass Lantern!`
                : `Grab a Lantern at the Harbor Brazier (${litCount}/5 lit)`;
        } else if (missionSlug === 'supply-rescue') {
            // Periodic gentle tide splash if standing on an outer low-tide dock without bubble
            state.tideWaveTimer += dt;
            if (state.tideWaveTimer >= 9.0 && !state.playerSplashed) {
                state.tideWaveTimer = 0;
                const onOuter = layout.platforms.some((p) => p.lowTide && Math.abs(pl.x - p.x) <= p.w * 0.5 && Math.abs(pl.z - p.z) <= p.d * 0.5);
                if (onOuter) {
                    state.playerSplashed = true;
                    emitNetworkAction('splash', {});
                }
            }

            // Friendly Bot ("Pip") prioritizes reviving splashed player, then helping carry crates!
            if (bot.active) {
                if (state.playerSplashed) {
                    bot.targetX = pl.x;
                    bot.targetZ = pl.z;
                    if (Math.hypot(bot.x - pl.x, bot.z - pl.z) <= 1.8) {
                        state.playerSplashed = false;
                        state.revivesCount += 1;
                        triggerControlFeedback('interact', audioEnabled);
                        emitNetworkAction('revive', {});
                    }
                } else if (state.carryingCrateIdx >= 0 && layout.crates[state.carryingCrateIdx] && layout.crates[state.carryingCrateIdx].heavy) {
                    // Co-carry heavy golden crate alongside player for 2x speed!
                    bot.targetX = pl.x - 1.1;
                    bot.targetZ = pl.z;
                } else {
                    const nextCrate = layout.crates.find((c) => c.status === 'dock');
                    if (nextCrate) {
                        bot.targetX = nextCrate.x;
                        bot.targetZ = nextCrate.z;
                    }
                }
            }

            // Player action: Revive splashed teammate OR Pick up / Deliver crate
            if (state.input.actionQueued) {
                if (state.botSplashed && Math.hypot(pl.x - bot.x, pl.z - bot.z) <= 2.4) {
                    state.botSplashed = false;
                    state.revivesCount += 1;
                    triggerControlFeedback('interact', audioEnabled);
                    emitNetworkAction('revive', {});
                } else if (state.carryingCrateIdx < 0) {
                    const nearby = layout.crates.find((c) => c.status === 'dock' && Math.hypot(pl.x - c.x, pl.z - c.z) <= 2.2);
                    if (nearby) {
                        nearby.status = 'carried';
                        state.carryingCrateIdx = nearby.index;
                        triggerControlFeedback('interact', audioEnabled);
                        emitNetworkAction('pickup_crate', { crateIndex: nearby.index });
                    }
                }
            }

            // Auto-pickup when stepping right onto a dock crate if hands free
            if (state.carryingCrateIdx < 0 && !state.playerSplashed) {
                const touching = layout.crates.find((c) => c.status === 'dock' && Math.hypot(pl.x - c.x, pl.z - c.z) <= 1.35);
                if (touching) {
                    touching.status = 'carried';
                    state.carryingCrateIdx = touching.index;
                    triggerControlFeedback('interact', audioEnabled);
                    emitNetworkAction('pickup_crate', { crateIndex: touching.index });
                }
            }

            // Follow carried crate + deliver at Village Storefront
            if (state.carryingCrateIdx >= 0) {
                const cr = layout.crates[state.carryingCrateIdx];
                if (cr) {
                    cr.x = pl.x;
                    cr.z = pl.z;
                    const cm = crateMeshes.get(cr.index);
                    if (cm) cm.position.set(pl.x, pl.y + 1.65, pl.z);
                    if (layout.dropZone && Math.hypot(pl.x - layout.dropZone.x, pl.z - layout.dropZone.z) <= layout.dropZone.radius) {
                        cr.status = 'delivered';
                        state.carryingCrateIdx = -1;
                        if (cm) cm.visible = false;
                        triggerControlFeedback('interact', audioEnabled);
                        emitNetworkAction('deliver_crate', { crateIndex: cr.index });
                    }
                }
            }

            const deliveredCount = layout.crates.filter((c) => c.status === 'delivered').length;
            state.deliveredCount = deliveredCount;
            if (deliveredCount >= layout.crates.length) {
                triggerVictory();
            }
            state.statusPrompt = state.playerSplashed
                ? '💦 In a Splash Bubble! Wait for Pip or a teammate to Revive you!'
                : (state.carryingCrateIdx >= 0
                    ? `Carry crate to the Village Storefront! (${deliveredCount}/6)`
                    : `Collect harbor supply crates (${deliveredCount}/6 delivered)`);
        }

        state.input.actionQueued = false;
    }

    function triggerVictory() {
        if (state.completed) return;
        state.completed = true;
        state.running = false;
        if (typeof options.onComplete === 'function') {
            options.onComplete({
                missionSlug: state.missionSlug,
                mode: state.mode,
                elapsedMs: Math.max(1000, Math.round(state.elapsedMs)),
                bridgesLockedCount: state.bridgesLockedCount,
                beaconsLitCount: state.beaconsLitCount,
                deliveredCount: state.deliveredCount,
                relaysCount: state.relaysCount,
                revivesCount: state.revivesCount,
                falls: state.falls
            });
        }
    }

    /**
     * Deterministic fixed-timestep physics step (used by RAF loop and Node VM tests).
     */
    function step(rawDt) {
        if (state.disposed || state.completed || paused) return;
        const dt = Math.max(0.001, Math.min(0.05, Number(rawDt) || 0.016));
        state.elapsedMs += dt * 1000;

        // Gather movement vector from joystick + keyboard
        let mx = Number(state.input.moveX) || 0;
        let my = Number(state.input.moveY) || 0;
        if (state.input.keys.has('KeyA') || state.input.keys.has('ArrowLeft')) mx -= 1;
        if (state.input.keys.has('KeyD') || state.input.keys.has('ArrowRight')) mx += 1;
        if (state.input.keys.has('KeyW') || state.input.keys.has('ArrowUp')) my -= 1;
        if (state.input.keys.has('KeyS') || state.input.keys.has('ArrowDown')) my += 1;

        const mag = Math.hypot(mx, my);
        if (mag > 1) { mx /= mag; my /= mag; }

        let speed = BASE_MOVE_SPEED;
        if (state.relayBoostSec > 0) speed *= 1.42;
        if (state.carryingCrateIdx >= 0 && layout.crates[state.carryingCrateIdx] && layout.crates[state.carryingCrateIdx].heavy) {
            const partnerNear = (state.bot.active && Math.hypot(state.bot.x - state.player.x, state.bot.z - state.player.z) <= 2.8)
                || Array.from(state.peers.values()).some((p) => Math.hypot((p.x || 0) - state.player.x, (p.z || 0) - state.player.z) <= 2.8);
            speed *= partnerNear ? 1.15 : 0.58; // 2x faster with teammate co-carry!
        }
        if (state.playerSplashed) speed = 0;

        const pl = state.player;
        const relMove = cameraRig
            ? cameraRig.getCameraRelativeMove(mx, my, moveScratch)
            : { x: mx, z: my };
        pl.vx = relMove.x * speed;
        pl.vz = relMove.z * speed;
        if (Math.hypot(pl.vx, pl.vz) > 0.15) {
            pl.rotY = typeof stepAvatarHeading === 'function'
                ? stepAvatarHeading(pl.rotY, pl.vx, pl.vz, dt, 14)
                : Math.atan2(pl.vx, pl.vz);
        }

        if (state.input.jumpQueued && pl.grounded && !state.playerSplashed) {
            pl.vy = JUMP_VY;
            pl.grounded = false;
            triggerControlFeedback('jump', audioEnabled);
        }
        state.input.jumpQueued = false;

        pl.vy += GRAVITY * dt;
        pl.x += pl.vx * dt;
        pl.z += pl.vz * dt;
        pl.y += pl.vy * dt;

        const supportY = findSupportingPlatformY(pl.x, pl.z, pl.y);
        if (supportY > -Infinity && pl.y <= supportY + 0.04 && pl.vy <= 0) {
            pl.y = supportY + 0.02;
            pl.vy = 0;
            pl.grounded = true;
            pl.lastSafeX = pl.x;
            pl.lastSafeY = pl.y;
            pl.lastSafeZ = pl.z;
        } else {
            pl.grounded = false;
        }

        // Safe respawn if falling into harbor water
        if (pl.y < -2.4) {
            state.falls += 1;
            pl.x = pl.lastSafeX;
            pl.y = pl.lastSafeY + 0.25;
            pl.z = pl.lastSafeZ;
            pl.vx = 0;
            pl.vy = 0;
            pl.vz = 0;
            pl.grounded = true;
        }

        // Update Friendly Harbor Bot ("Pip") smooth pursuit
        if (state.bot.active) {
            const dx = state.bot.targetX - state.bot.x;
            const dz = state.bot.targetZ - state.bot.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.12) {
                const stepDist = Math.min(dist, 5.8 * dt);
                state.bot.x += (dx / dist) * stepDist;
                state.bot.z += (dz / dist) * stepDist;
                state.bot.rotY = Math.atan2(dx, dz);
            }
            const botSupport = findSupportingPlatformY(state.bot.x, state.bot.z, state.bot.y + 0.5);
            state.bot.y = botSupport > -Infinity ? botSupport + 0.02 : 0.62;
        }

        checkAndApplyMissionRules(dt);

        // Update 3D visuals
        if (playerMesh) {
            playerMesh.position.set(pl.x, pl.y, pl.z);
            playerMesh.rotation.y = pl.rotY;
            if (playerMesh._avatarHandle && typeof playerMesh._avatarHandle.setPose === 'function') {
                const moving = Math.hypot(pl.vx, pl.vz) > 0.15;
                playerMesh._avatarHandle.setPose(!pl.grounded ? 'jumping' : (moving ? 'walking' : 'idle'), state.elapsedMs * 0.001);
            }
        }
        if (botMesh && state.bot.active) {
            botMesh.position.set(state.bot.x, state.bot.y, state.bot.z);
            botMesh.rotation.y = state.bot.rotY;
        }
        if (carriedLanternMesh) {
            carriedLanternMesh.visible = Boolean(state.carryingLantern);
            if (state.carryingLantern) {
                carriedLanternMesh.position.set(pl.x + 0.55, pl.y + 1.15 + Math.sin(state.elapsedMs * 0.008) * 0.08, pl.z);
            }
        }
        if (splashBubbleMesh) {
            splashBubbleMesh.visible = Boolean(state.playerSplashed);
            if (state.playerSplashed) {
                splashBubbleMesh.position.set(pl.x, pl.y + 0.95, pl.z);
            }
        }
        if (camera) {
            applyCameraTarget(dt, false);
        }
        if (horizon && typeof horizon.update === 'function') {
            horizon.update(state.elapsedMs * 0.001, false);
        }

        // Smooth remote peer interpolation (lerp, zero per-frame allocations)
        if (state.peers && state.peers.size > 0) {
            const peerAlpha = Math.min(1, dt * 14);
            for (const peer of state.peers.values()) {
                if (!peer) continue;
                const tx = Number.isFinite(peer.targetX) ? peer.targetX : peer.x;
                const ty = Number.isFinite(peer.targetY) ? peer.targetY : peer.y;
                const tz = Number.isFinite(peer.targetZ) ? peer.targetZ : peer.z;
                const tr = Number.isFinite(peer.targetRotY) ? peer.targetRotY : peer.rotY;
                peer.x += (tx - peer.x) * peerAlpha;
                peer.y += (ty - peer.y) * peerAlpha;
                peer.z += (tz - peer.z) * peerAlpha;
                let dRot = tr - peer.rotY;
                while (dRot > Math.PI) dRot -= Math.PI * 2;
                while (dRot < -Math.PI) dRot += Math.PI * 2;
                peer.rotY += dRot * peerAlpha;
                if (peer.mesh) {
                    peer.mesh.position.set(peer.x, peer.y, peer.z);
                    peer.mesh.rotation.y = peer.rotY;
                }
            }
        }

        // Periodic compact live pose broadcast in 2–4P Co-Op (rounded + idle skip + 600ms keepalive)
        if (mode === 'coop') {
            poseSyncAcc += dt;
            if (poseSyncAcc >= 0.1) {
                const rx = Math.round(pl.x * 100) / 100;
                const ry = Math.round(pl.y * 100) / 100;
                const rz = Math.round(pl.z * 100) / 100;
                const rr = Math.round(pl.rotY * 100) / 100;
                const last = state._lastSentPose || null;
                const nowMs = state.elapsedMs;
                const movedEnough = !last
                    || Math.abs(rx - last.x) >= 0.02
                    || Math.abs(ry - last.y) >= 0.02
                    || Math.abs(rz - last.z) >= 0.02
                    || Math.abs(rr - last.rotY) >= 0.03
                    || (nowMs - (state._lastSentPoseMs || 0)) >= 600;
                if (movedEnough) {
                    poseSyncAcc = 0;
                    state._lastSentPose = { x: rx, y: ry, z: rz, rotY: rr };
                    state._lastSentPoseMs = nowMs;
                    emitNetworkAction('move', { x: rx, y: ry, z: rz, rotY: rr, avatar: playerAvatarConfig });
                }
            }
        }

        if (typeof options.onHudTick === 'function') {
            options.onHudTick(getSnapshot());
        }
    }

    function applyCameraTarget(dt = 0.016, immediate = false) {
        if (!camera) return;
        const pl = state.player;
        const aspect = Math.max(0.38, camState.aspect || 1.33);
        const isPortrait = aspect < 0.85;
        const zScale = Math.max(0.60, Math.min(1.85, Number(camState.zoomScale) || 1.0));
        camState.zoomScale = Math.round(zScale * 100) / 100;
        const vFov = isPortrait ? Math.min(66, 54 + (0.85 - aspect) * 28) : 54;
        camera.fov = vFov;
        camera.aspect = aspect;
        if (cameraRig) {
            const baseDist = isPortrait ? 13.4 : 10.5;
            cameraRig.state.targetRadius = Math.max(cameraRig.state.minRadius, Math.min(cameraRig.state.maxRadius, baseDist * zScale));
            if (immediate) {
                cameraRig.state.radius = cameraRig.state.targetRadius;
                cameraRig.state.azimuth = cameraRig.state.targetAzimuth;
                cameraRig.setFollowTarget(pl.x, pl.y, pl.z, true);
            }
            cameraRig.update(camera, immediate ? 0 : dt, pl);
            if (typeof camera.updateProjectionMatrix === 'function') {
                camera.updateProjectionMatrix();
            }
            return;
        }
        const baseDist = isPortrait ? 13.4 : 10.5;
        const baseHeight = isPortrait ? 8.2 : 7.8;
        const dist = baseDist * zScale;
        const height = baseHeight * (0.72 + 0.28 * zScale);
        const desiredX = pl.x + Math.sin(camState.yawOffset) * dist;
        const desiredY = pl.y + height;
        const desiredZ = pl.z + Math.cos(camState.yawOffset) * dist;
        const lerpF = immediate ? 1 : Math.min(1, dt * 8.5);
        camera.position.x += (desiredX - camera.position.x) * lerpF;
        camera.position.y += (desiredY - camera.position.y) * lerpF;
        camera.position.z += (desiredZ - camera.position.z) * lerpF;
        if (typeof camera.lookAt === 'function') {
            camera.lookAt(pl.x, pl.y + 1.1, pl.z - 2.4);
        }
        if (typeof camera.updateProjectionMatrix === 'function') {
            camera.updateProjectionMatrix();
        }
    }

    function applyRemoteRoomState(room) {
        if (!room) return;
        if (Array.isArray(room.players)) {
            const selfKey = options && options.actorKey ? String(options.actorKey) : '';
            for (let i = 0; i < room.players.length; i += 1) {
                const p = room.players[i];
                if (!p || !p.actorKey || (selfKey && String(p.actorKey) === selfKey)) continue;
                const peerAvatar = p.avatar || p.avatarConfig || null;
                if (peerAvatar || !state.peers.has(p.actorKey)) {
                    applyRemotePose({
                        actorKey: p.actorKey,
                        displayName: p.displayName || 'Friend',
                        x: Number.isFinite(Number(p.x)) ? Number(p.x) : (i % 2 === 0 ? -1.4 : 1.4),
                        y: Number.isFinite(Number(p.y)) ? Number(p.y) : 0.62,
                        z: Number.isFinite(Number(p.z)) ? Number(p.z) : 1.2,
                        rotY: Number(p.rotY) || 0,
                        avatar: peerAvatar
                    });
                }
            }
        }
        if (!room.buildersState) return;
        const bs = room.buildersState;
        if (Array.isArray(bs.bridges)) {
            for (let i = 0; i < bs.bridges.length; i += 1) {
                const br = bs.bridges[i];
                if (layout.levers[i] && br.locked) layout.levers[i].locked = true;
                const bp = layout.platforms.find((p) => p.bridgeIndex === i);
                if (bp) bp.active = Boolean(br.raised || br.locked);
            }
            state.bridgesLockedCount = Number(bs.bridgesLockedCount) || 0;
        }
        if (Array.isArray(bs.beacons)) {
            for (let i = 0; i < bs.beacons.length && i < layout.beacons.length; i += 1) {
                if (bs.beacons[i]) layout.beacons[i].lit = true;
            }
            state.beaconsLitCount = Number(bs.beaconsLitCount) || 0;
        }
        if (Array.isArray(bs.crates)) {
            for (let i = 0; i < bs.crates.length && i < layout.crates.length; i += 1) {
                if (bs.crates[i].status === 'delivered') {
                    layout.crates[i].status = 'delivered';
                    const cm = crateMeshes.get(i);
                    if (cm) cm.visible = false;
                }
            }
            state.deliveredCount = Number(bs.deliveredCount) || 0;
        }
        if (Number.isFinite(Number(bs.relaysCount))) state.relaysCount = Math.max(state.relaysCount, Number(bs.relaysCount));
        if (Number.isFinite(Number(bs.revivesCount))) state.revivesCount = Math.max(state.revivesCount, Number(bs.revivesCount));
        if (bs.completed && !state.completed) {
            triggerVictory();
        }
    }

    function applyRemotePose(pose) {
        if (!pose || !pose.actorKey) return;
        const incomingAvatarRaw = pose.avatar || pose.avatarConfig || null;
        const incomingAvatar = incomingAvatarRaw ? normalizeBuildersAvatarConfig(incomingAvatarRaw) : null;
        let peer = state.peers.get(pose.actorKey);
        if (!peer) {
            const initialCfg = incomingAvatar || { robeColor: 'ocean-teal', hairStyle: 'short', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'none' };
            const mesh = scene ? buildStylizedCharacter(T, initialCfg, 0x0EA5E9, trackedAvatarNodes) : null;
            if (mesh && scene) scene.add(mesh);
            peer = {
                actorKey: pose.actorKey,
                displayName: pose.displayName || 'Friend',
                avatar: { ...initialCfg },
                x: 0,
                y: 0.62,
                z: 0,
                rotY: 0,
                mesh
            };
            state.peers.set(pose.actorKey, peer);
        } else if (incomingAvatar) {
            const changed = !peer.avatar
                || peer.avatar.robeColor !== incomingAvatar.robeColor
                || peer.avatar.hairStyle !== incomingAvatar.hairStyle
                || peer.avatar.hairColor !== incomingAvatar.hairColor
                || peer.avatar.skinTone !== incomingAvatar.skinTone
                || peer.avatar.accessory !== incomingAvatar.accessory;
            peer.avatar = { ...incomingAvatar };
            if (changed && peer.mesh) {
                const api = getKoinoniaAvatarApi();
                if (api && typeof api.applyAvatarAppearance === 'function' && peer.mesh.userData && peer.mesh.userData.koinoniaAvatar) {
                    api.applyAvatarAppearance(peer.mesh, T, incomingAvatar);
                }
                if (!peer.mesh.userData) peer.mesh.userData = {};
                peer.mesh.userData.appliedAvatarConfig = { ...incomingAvatar };
            }
        }
        const nx = Number(pose.x) || 0;
        const ny = Number(pose.y) || 0.62;
        const nz = Number(pose.z) || 0;
        const nrot = Number(pose.rotY) || 0;
        if (!Number.isFinite(peer.targetX)) {
            peer.x = nx;
            peer.y = ny;
            peer.z = nz;
            peer.rotY = nrot;
            if (peer.mesh) {
                peer.mesh.position.set(peer.x, peer.y, peer.z);
                peer.mesh.rotation.y = peer.rotY;
            }
        }
        peer.targetX = nx;
        peer.targetY = ny;
        peer.targetZ = nz;
        peer.targetRotY = nrot;
    }

    function start() {
        if (state.disposed || state.running) return;
        state.running = true;
        lastFrameMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        const tick = (now) => {
            if (!state.running || state.disposed) return;
            const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) / 1000));
            lastFrameMs = now;
            step(dt);
            if (renderer && scene && camera && typeof renderer.render === 'function') {
                renderer.render(scene, camera);
            }
            if (typeof requestAnimationFrame === 'function') {
                rafId = requestAnimationFrame(tick);
            }
        };
        if (typeof requestAnimationFrame === 'function') {
            rafId = requestAnimationFrame(tick);
        }
    }

    function resize(width, height) {
        if (!renderer || !camera) return;
        const w = Math.max(320, Number(width) || 640);
        const h = Math.max(240, Number(height) || 480);
        camState.aspect = w / h;
        applyCameraTarget(0.016, true);
        if (typeof renderer.setSize === 'function') renderer.setSize(w, h, true);
        if (renderer.domElement && renderer.domElement.style) {
            renderer.domElement.style.width = '100%';
            renderer.domElement.style.height = '100%';
        }
    }

    function setZoomScale(nextScale) {
        const clamped = Math.max(0.60, Math.min(1.85, Number(nextScale) || 1.0));
        camState.zoomScale = Math.round(clamped * 100) / 100;
        applyCameraTarget(0.016, true);
        return camState.zoomScale;
    }

    function adjustZoom(delta) {
        return setZoomScale(camState.zoomScale + (Number(delta) || 0));
    }

    function addCameraYaw(deltaRad) {
        camState.yawOffset = Math.max(-1.25, Math.min(1.25, camState.yawOffset + (Number(deltaRad) || 0)));
        if (cameraRig) {
            cameraRig.rotateBy(Number(deltaRad) || 0, 0);
        }
        applyCameraTarget(0.016, true);
        return camState.yawOffset;
    }

    function resetCamera() {
        camState.zoomScale = 1.0;
        camState.yawOffset = 0;
        if (cameraRig) {
            cameraRig.recenter(state.player, { immediate: true });
        }
        applyCameraTarget(0.016, true);
        return camState.zoomScale;
    }

    function setPaused(flag) {
        paused = Boolean(flag);
        if (!paused) {
            lastFrameMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        }
    }

    function dispose() {
        if (state.disposed) return;
        state.disposed = true;
        state.running = false;
        if (rafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        if (cameraRig && typeof cameraRig.dispose === 'function') {
            try { cameraRig.dispose(); } catch (_err) {}
            cameraRig = null;
        }
        if (lightingHandle && typeof lightingHandle.dispose === 'function') {
            try { lightingHandle.dispose(); } catch (_err) {}
            lightingHandle = null;
        }
        if (horizon && typeof horizon.dispose === 'function') {
            try { horizon.dispose(); } catch (_err) {}
            horizon = null;
        }
        const avatarApi = getKoinoniaAvatarApi();
        if (avatarApi && typeof avatarApi.disposeAvatarParts === 'function') {
            for (let i = 0; i < trackedAvatarNodes.length; i += 1) {
                try { avatarApi.disposeAvatarParts(trackedAvatarNodes[i]); } catch (_err) {}
            }
        }
        trackedAvatarNodes.length = 0;
        for (let i = 0; i < disposableGeos.length; i += 1) {
            if (disposableGeos[i] && typeof disposableGeos[i].dispose === 'function') {
                try { disposableGeos[i].dispose(); } catch (_err) {}
            }
        }
        for (let i = 0; i < disposableMats.length; i += 1) {
            if (disposableMats[i] && typeof disposableMats[i].dispose === 'function') {
                try { disposableMats[i].dispose(); } catch (_err) {}
            }
        }
        disposableGeos.length = 0;
        disposableMats.length = 0;
        if (renderer) {
            if (typeof renderer.forceContextLoss === 'function') {
                try { renderer.forceContextLoss(); } catch (_err) {}
            }
            if (typeof renderer.dispose === 'function') {
                try { renderer.dispose(); } catch (_err) {}
            }
            renderer = null;
        }
        scene = null;
        camera = null;
    }

    function getSnapshot() {
        return {
            missionSlug: state.missionSlug,
            mode: state.mode,
            elapsedMs: Math.round(state.elapsedMs),
            falls: state.falls,
            bridgesLockedCount: state.bridgesLockedCount,
            beaconsLitCount: state.beaconsLitCount,
            deliveredCount: state.deliveredCount,
            relaysCount: state.relaysCount,
            revivesCount: state.revivesCount,
            completed: state.completed,
            playerSplashed: state.playerSplashed,
            statusPrompt: state.statusPrompt,
            colliderCount: layout.platforms.length,
            player: { ...state.player },
            bot: { ...state.bot }
        };
    }

    return {
        layout,
        state,
        initScene,
        start,
        step,
        resize,
        dispose,
        applyRemoteRoomState,
        applyRemotePose,
        getSnapshot,
        setZoomScale,
        adjustZoom,
        addCameraYaw,
        resetCamera,
        setPaused,
        getPlayerAvatarConfig() { return { ...playerAvatarConfig }; },
        getPeerAvatarConfigs() {
            const out = {};
            for (const [k, p] of state.peers.entries()) {
                out[k] = p && p.avatar ? { ...p.avatar } : null;
            }
            return out;
        },
        getCameraState() {
            return {
                ...camState,
                fov: camera ? camera.fov : 54,
                position: camera && camera.position ? { x: camera.position.x, y: camera.position.y, z: camera.position.z } : null
            };
        },
        setPlayerSpawn(x, y, z) {
            if (Number.isFinite(Number(x))) { state.player.x = Number(x); state.player.lastSafeX = Number(x); }
            if (Number.isFinite(Number(y))) { state.player.y = Number(y); state.player.lastSafeY = Number(y); }
            if (Number.isFinite(Number(z))) { state.player.z = Number(z); state.player.lastSafeZ = Number(z); }
        },
        setMoveVector(x, y) { state.input.moveX = x; state.input.moveY = y; },
        queueJump() { state.input.jumpQueued = true; },
        queueAction() { state.input.actionQueued = true; },
        setKey(code, pressed) {
            if (pressed) state.input.keys.add(code);
            else state.input.keys.delete(code);
        }
    };
}

/**
 * Full UI Controller (`window.KoinoniaBuildersBay`) managing Lobby, Live 2–4P SSE Squad,
 * 3D Play Canvas + Pro Mobile Controls, 6 Preset Teamwork Callouts & Victory Postcard.
 */
const KoinoniaBuildersBay = {
    isOpenFlag: false,
    overlayEl: null,
    engine: null,
    sseSource: null,
    opts: {},
    uiState: {
        view: 'lobby', // 'lobby' | 'playing' | 'victory'
        selectedMission: 'bridge-crossing',
        room: null,
        isLocalHost: false,
        joinCodeInput: '',
        calloutsOpen: false,
        guideOpen: false,
        calloutToast: '',
        leaderboard: [],
        personalBests: [],
        loadingBoard: false,
        errorMsg: '',
        victoryResult: null
    },
    boundClick: null,
    boundKeyDown: null,
    boundKeyUp: null,
    boundResize: null,
    joyState: { active: false, pointerId: null },

    isOpen() {
        return Boolean(this.isOpenFlag);
    },

    isCallerHost(room) {
        if (!room) return false;
        if (this.uiState.isLocalHost) return true;
        const selfKey = this.opts && this.opts.actorKey ? String(this.opts.actorKey) : '';
        if (selfKey && room.hostActorKey && String(room.hostActorKey) === selfKey) return true;
        if (selfKey && Array.isArray(room.players)) {
            const me = room.players.find((p) => p && String(p.actorKey) === selfKey);
            if (me && me.isHost) return true;
        }
        return false;
    },

    getMissionGuide(slug) {
        if (slug === 'lantern-relay') {
            return {
                title: '🏮 Rising-Tide Lantern Relay',
                goal: 'Light all 5 Storm Beacons across the tidal timber docks before the tide slows you down.',
                steps: [
                    'Walk to the Harbor Brazier on the Start Pier to pick up a glowing storm lantern.',
                    'Move with the left joystick (or WASD / Arrow keys) and tap JUMP (Space) over tidal gaps.',
                    'Tap PASS (E) to relay the lantern to Pip or a teammate for a 3.5-second teamwork speed burst!',
                    'Approach each of the 5 Storm Beacons while carrying the lantern to light them up.'
                ],
                tip: 'Tap 💬 in the top bar for preset teamwork callouts, and use − / + / 🔭 (or pinch) to adjust your harbor view.'
            };
        }
        if (slug === 'supply-rescue') {
            return {
                title: '📦 Village Supply Rescue',
                goal: 'Deliver all 6 harbor supply crates to the glowing Village Storefront.',
                steps: [
                    'Walk onto or tap GRAB (E) beside any crate to pick it up, then bring it to the Village Storefront.',
                    'Two golden crates are heavy double-carry crates — carry them beside Pip or a teammate for 2× speed!',
                    'Watch out for low-tide splash waves on outer docks. If a teammate is caught in a Splash Bubble, tap GRAB (E) near them to revive them!'
                ],
                tip: 'Tap 💬 to call "Help carry this!" or "I\'ve got you!" anytime.'
            };
        }
        return {
            title: '🌉 Dual-Switch Bridge Crossing',
            goal: 'Raise and permanently latch all 3 harbor drawbridges, then cross together to the Lighthouse Pier.',
            steps: [
                'Stand on an orange glowing Pressure Plate (or let Pip / a teammate hold one) to lower the drawbridge ahead.',
                'Cross the raised drawbridge and step up to the golden Lock Lever on the far side to latch it permanently open!',
                'Repeat for all 3 bridges, then cross the final pier to the Coastal Lighthouse Beacon.'
            ],
            tip: 'Use − / + / 🔭 or pinch-to-zoom for a wider view of plates and bridges, and tap 💬 to signal "Hold the switch!" or "Cross now!"'
        };
    },

    open(options = {}) {
        this.opts = (options && typeof options === 'object') ? options : {};
        this.isOpenFlag = true;
        this.uiState.view = 'lobby';
        this.uiState.errorMsg = '';
        this.uiState.calloutToast = '';
        this.uiState.calloutsOpen = false;
        this.uiState.guideOpen = false;
        this.uiState.victoryResult = null;
        if (this.opts.missionSlug) {
            this.uiState.selectedMission = getMissionMeta(this.opts.missionSlug).slug;
        }
        if (this.opts.room && this.opts.room.code) {
            this.uiState.room = this.opts.room;
            this.uiState.isLocalHost = Boolean(this.opts.isHost);
        }
        this.ensureOverlay();
        this.render();
        void this.fetchMissionsAndBoard();
        if (this.uiState.room && this.uiState.room.code) {
            this.connectRoomStream(this.uiState.room.code);
            if (this.opts.skipPreGameLobby && typeof this.launchPlay === 'function') {
                this.launchPlay('coop');
            }
        } else if (this.opts.autoJoinRoomCode || this.opts.joinCode) {
            const rawCode = String(this.opts.autoJoinRoomCode || this.opts.joinCode).trim().toUpperCase();
            const isHostRole = Boolean(this.opts.isHost || this.opts.partyRole === 'host');
            this.uiState.joinCodeInput = rawCode.slice(0, 6);
            this.uiState.isLocalHost = isHostRole;
            if (this.opts.skipPreGameLobby) {
                this.uiState.room = { code: rawCode, missionSlug: this.uiState.selectedMission, players: [] };
                this.connectRoomStream(rawCode);
                if (typeof this.launchPlay === 'function') {
                    this.launchPlay('coop');
                }
            } else {
                void this.joinRoom(this.uiState.joinCodeInput);
            }
        }
    },

    close() {
        if (!this.isOpenFlag) return;
        this.isOpenFlag = false;
        this.teardownEngineAndStream();
        this.unbindListeners();
        if (this.overlayEl && this.overlayEl.parentNode) {
            this.overlayEl.parentNode.removeChild(this.overlayEl);
        }
        this.overlayEl = null;
        if (this.opts && typeof this.opts.onClose === 'function') {
            this.opts.onClose();
        }
    },

    teardownEngineAndStream() {
        if (this.zoomBadgeTimer) {
            clearTimeout(this.zoomBadgeTimer);
            this.zoomBadgeTimer = null;
        }
        if (Array.isArray(this.stageCleanupFns)) {
            while (this.stageCleanupFns.length > 0) {
                const fn = this.stageCleanupFns.pop();
                try { if (typeof fn === 'function') fn(); } catch (_err) {}
            }
        }
        if (this.sseSource) {
            try { this.sseSource.close(); } catch (_err) {}
            this.sseSource = null;
        }
        if (this.engine) {
            this.engine.dispose();
            this.engine = null;
        }
    },

    showZoomFeedback(scale) {
        const badge = this.overlayEl && this.overlayEl.querySelector('[data-kbb-zoom-badge]');
        if (!badge) return;
        const pct = Math.round((1 / Math.max(0.5, Number(scale) || 1.0)) * 100);
        badge.textContent = `🔍 ${pct}%`;
        badge.hidden = false;
        if (this.zoomBadgeTimer) clearTimeout(this.zoomBadgeTimer);
        this.zoomBadgeTimer = setTimeout(() => {
            if (badge) badge.hidden = true;
            this.zoomBadgeTimer = null;
        }, 1200);
    },

    ensureOverlay() {
        if (this.overlayEl && this.overlayEl.parentNode === document.body) {
            this.overlayEl.hidden = false;
            this.overlayEl.style.display = 'flex';
            this.overlayEl.style.zIndex = '13375';
            return;
        }
        const existing = document.getElementById(OVERLAY_ID);
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        this.overlayEl = document.createElement('div');
        this.overlayEl.id = OVERLAY_ID;
        this.overlayEl.className = 'kbb-overlay';
        this.overlayEl.hidden = false;
        this.overlayEl.style.display = 'flex';
        this.overlayEl.style.zIndex = '13375';
        this.overlayEl.setAttribute('role', 'dialog');
        this.overlayEl.setAttribute('aria-modal', 'true');
        this.overlayEl.setAttribute('aria-label', 'Builders Bay 2 to 4 Player Co-Op');
        document.body.appendChild(this.overlayEl);
        this.bindListeners();
    },

    unbindListeners() {
        if (this.overlayEl && this.boundClick) {
            this.overlayEl.removeEventListener('click', this.boundClick);
            if (this.boundActionPointerDown) this.overlayEl.removeEventListener('pointerdown', this.boundActionPointerDown);
        }
        if (this.boundKeyDown) window.removeEventListener('keydown', this.boundKeyDown);
        if (this.boundKeyUp) window.removeEventListener('keyup', this.boundKeyUp);
        if (this.boundResize) {
            window.removeEventListener('resize', this.boundResize);
            window.removeEventListener('orientationchange', this.boundResize);
        }
        this.boundClick = null;
        this.boundKeyDown = null;
        this.boundKeyUp = null;
        this.boundResize = null;
    },

    openMatchExitConfirm(returnPlayHub = false) {
        if (!this.overlayEl) {
            const cb = returnPlayHub && this.opts && typeof this.opts.onReturnPlayHub === 'function' ? this.opts.onReturnPlayHub : null;
            this.close();
            if (cb) cb();
            return;
        }
        this._pendingReturnPlayHub = Boolean(returnPlayHub);
        let box = this.overlayEl.querySelector('[data-kbb-exit-confirm="1"]');
        if (!box && typeof document !== 'undefined') {
            box = document.createElement('div');
            box.className = 'k-match-exit-confirm';
            box.setAttribute('data-kbb-exit-confirm', '1');
            box.innerHTML = `
                <div class="k-match-exit-confirm__card" role="dialog" aria-modal="true" aria-label="Leave active co-op match">
                    <h4>Leave active co-op match?</h4>
                    <p>Your squad is building together right now. Leave and disconnect from this room?</p>
                    <div class="k-match-exit-confirm__actions">
                        <button type="button" class="kst-btn kst-btn--primary" data-kbb-stay-match="1">Stay in Match</button>
                        <button type="button" class="kst-btn kst-btn--ghost" data-kbb-confirm-leave-match="1">Leave Match</button>
                    </div>
                </div>
            `;
            this.overlayEl.appendChild(box);
        } else if (box) {
            box.hidden = false;
        }
    },

    bindListeners() {
        this.unbindListeners();
        this.boundClick = (event) => {
            const target = event.target;
            if (!target || !target.closest) return;
            if (target.closest('[data-kbb-stay-match]')) {
                const box = this.overlayEl && this.overlayEl.querySelector('[data-kbb-exit-confirm="1"]');
                if (box) box.remove();
                this._pendingReturnPlayHub = false;
                return;
            }
            if (target.closest('[data-kbb-confirm-leave-match]')) {
                const retHub = Boolean(this._pendingReturnPlayHub);
                this._pendingReturnPlayHub = false;
                const cb = retHub && this.opts && typeof this.opts.onReturnPlayHub === 'function' ? this.opts.onReturnPlayHub : null;
                this.close();
                if (cb) cb();
                return;
            }
            if (target.closest('[data-kbb-back-play-hub]')) {
                if (this.uiState && this.uiState.view === 'playing' && this.uiState.mode === 'coop' && this.uiState.room) {
                    this.openMatchExitConfirm(true);
                    return;
                }
                const cb = this.opts && typeof this.opts.onReturnPlayHub === 'function' ? this.opts.onReturnPlayHub : null;
                this.close();
                if (cb) cb();
                return;
            }
            if (target.closest('[data-kbb-close]')) {
                if (this.uiState && this.uiState.view === 'playing' && this.uiState.mode === 'coop' && this.uiState.room) {
                    this.openMatchExitConfirm(false);
                    return;
                }
                this.close();
                return;
            }
            const missionBtn = target.closest('[data-kbb-mission]');
            if (missionBtn) {
                const nextSlug = getMissionMeta(missionBtn.getAttribute('data-kbb-mission')).slug;
                this.uiState.selectedMission = nextSlug;
                this.uiState.errorMsg = '';
                if (this.uiState.room && this.uiState.room.code && (this.uiState.room.status === 'lobby' || this.uiState.room.status === 'waiting')) {
                    void this.postRoomAction(this.uiState.room.code, 'set_mission', { missionSlug: nextSlug });
                }
                this.render();
                void this.fetchLeaderboard();
                return;
            }
            if (target.closest('[data-kbb-play-solo]')) {
                this.uiState.errorMsg = '';
                this.launchPlay('solo_bot');
                return;
            }
            if (target.closest('[data-kbb-open-party-room]')) {
                this.uiState.errorMsg = '';
                const missionSlug = this.uiState.selectedMission || 'bridge-crossing';
                if (typeof window !== 'undefined' && window.EmberHaven3D && typeof window.EmberHaven3D.openGamePartyRoom === 'function') {
                    this.close();
                    void window.EmberHaven3D.openGamePartyRoom({ gameMode: 'builders_bay', subMode: missionSlug });
                } else {
                    void this.createRoom();
                }
                return;
            }
            if (target.closest('[data-kbb-host-room]')) {
                this.uiState.errorMsg = '';
                void this.createRoom();
                return;
            }
            if (target.closest('[data-kbb-join-room]')) {
                this.uiState.errorMsg = '';
                const inp = this.overlayEl && this.overlayEl.querySelector('[data-kbb-code-input]');
                void this.joinRoom(inp ? inp.value : this.uiState.joinCodeInput);
                return;
            }
            if (target.closest('[data-kbb-start-room]')) {
                void this.startRoomMission();
                return;
            }
            if (target.closest('[data-kbb-cancel-lobby]')) {
                void this.cancelMissionToLobby();
                return;
            }
            if (target.closest('[data-kbb-leave-squad]')) {
                void this.leaveCurrentSquad();
                return;
            }
            if (target.closest('[data-kbb-cancel-new-squad]')) {
                void this.cancelAndResetSquad();
                return;
            }
            if (target.closest('[data-kbb-open-guide]')) {
                this.uiState.calloutsOpen = false;
                this.syncCalloutTray();
                this.setGuideOpen(true);
                return;
            }
            if (target.closest('[data-kbb-resume-guide]')) {
                this.setGuideOpen(false);
                return;
            }
            if (target.closest('[data-kbb-zoom-out]')) {
                if (this.engine) this.showZoomFeedback(this.engine.adjustZoom(0.16));
                return;
            }
            if (target.closest('[data-kbb-zoom-in]')) {
                if (this.engine) this.showZoomFeedback(this.engine.adjustZoom(-0.16));
                return;
            }
            if (target.closest('[data-kbb-zoom-reset]')) {
                if (this.engine) this.showZoomFeedback(this.engine.resetCamera());
                return;
            }
            const copyBtn = target.closest('[data-kbb-copy-code]');
            if (copyBtn) {
                const code = copyBtn.getAttribute('data-kbb-copy-code') || '';
                const url = `https://koinonia.fogmin.site/?join=${encodeURIComponent(code)}`;
                if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(url).catch(() => {});
                }
                this.uiState.calloutToast = `🔗 Invite link copied: ${url}`;
                this.render();
                return;
            }
            if (target.closest('[data-kbb-toggle-callouts]')) {
                this.uiState.calloutsOpen = !this.uiState.calloutsOpen;
                this.syncCalloutTray();
                return;
            }
            const calloutBtn = target.closest('[data-kbb-send-callout]');
            if (calloutBtn) {
                const key = calloutBtn.getAttribute('data-kbb-send-callout');
                void this.sendCallout(key);
                this.uiState.calloutsOpen = false;
                this.syncCalloutTray();
                return;
            }
            if (this.uiState.calloutsOpen && !target.closest('[data-kbb-callout-tray]')) {
                this.uiState.calloutsOpen = false;
                this.syncCalloutTray();
            }
            if (target.closest('[data-kbb-jump]')) {
                if ((Date.now() - (this._lastJumpPtrAt || 0)) < 450) return;
                if (this.engine) this.engine.queueJump();
                return;
            }
            if (target.closest('[data-kbb-action]')) {
                if ((Date.now() - (this._lastActionPtrAt || 0)) < 450) return;
                if (this.engine) this.engine.queueAction();
                return;
            }
            if (target.closest('[data-kbb-back-lobby]')) {
                this.teardownEngineAndStream();
                this.uiState.view = 'lobby';
                this.render();
                void this.fetchLeaderboard();
                return;
            }
            if (target.closest('[data-kbb-share-postcard]')) {
                void this.shareVictoryPostcard();
                return;
            }
            if (target.closest('[data-kbb-guest-register]')) {
                const roomCode = this.uiState.room && this.uiState.room.code ? this.uiState.room.code : '';
                const joinUrl = roomCode
                    ? `/play/join?return=/play&join=${encodeURIComponent(roomCode)}`
                    : '/play/join?return=/play';
                if (typeof window !== 'undefined' && window.location && typeof window.location.assign === 'function') {
                    window.location.assign(joinUrl);
                }
            }
        };
        this.overlayEl.addEventListener('click', this.boundClick);
        this.boundActionPointerDown = (e) => {
            const target = e && e.target && typeof e.target.closest === 'function' ? e.target : null;
            if (!target) return;
            if (target.closest('[data-kbb-jump]')) {
                if (typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof e.stopPropagation === 'function') e.stopPropagation();
                this._lastJumpPtrAt = Date.now();
                if (this.engine) this.engine.queueJump();
                return;
            }
            if (target.closest('[data-kbb-action]')) {
                if (typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof e.stopPropagation === 'function') e.stopPropagation();
                this._lastActionPtrAt = Date.now();
                if (this.engine) this.engine.queueAction();
            }
        };
        this.overlayEl.addEventListener('pointerdown', this.boundActionPointerDown);

        this.boundKeyDown = (e) => {
            if (!this.isOpenFlag) return;
            if (e.key === 'Escape') {
                if (this.uiState.guideOpen) {
                    this.setGuideOpen(false);
                    return;
                }
                if (this.uiState.calloutsOpen) {
                    this.uiState.calloutsOpen = false;
                    this.syncCalloutTray();
                    return;
                }
                if (this.uiState.view !== 'playing') {
                    this.close();
                    return;
                }
            }
            if (this.engine && !this.uiState.guideOpen) {
                this.engine.setKey(e.code, true);
                if (e.code === 'Space') this.engine.queueJump();
                if (e.code === 'KeyE' || e.code === 'Enter') this.engine.queueAction();
            }
        };
        this.boundKeyUp = (e) => {
            if (this.engine) this.engine.setKey(e.code, false);
        };
        this.boundResize = () => {
            if (this.engine && this.overlayEl) {
                const host = this.overlayEl.querySelector('[data-kbb-canvas-host]');
                if (host) this.engine.resize(host.clientWidth, host.clientHeight);
            }
        };
        window.addEventListener('keydown', this.boundKeyDown);
        window.addEventListener('keyup', this.boundKeyUp);
        window.addEventListener('resize', this.boundResize);
        window.addEventListener('orientationchange', this.boundResize);
    },

    async fetchMissionsAndBoard() {
        this.uiState.loadingBoard = true;
        this.render();
        try {
            const [mRes, bRes] = await Promise.all([
                fetch('/api/koinonia/public/builders/missions', { credentials: 'same-origin', cache: 'no-store' }),
                fetch(`/api/koinonia/public/builders/leaderboard?mission=${encodeURIComponent(this.uiState.selectedMission)}`, { credentials: 'same-origin', cache: 'no-store' })
            ]);
            const mData = mRes.ok ? await mRes.json().catch(() => null) : null;
            const bData = bRes.ok ? await bRes.json().catch(() => null) : null;
            if (mData && Array.isArray(mData.personalBests)) this.uiState.personalBests = mData.personalBests;
            if (bData && Array.isArray(bData.entries)) this.uiState.leaderboard = bData.entries;
        } catch (_err) {}
        this.uiState.loadingBoard = false;
        if (this.uiState.view === 'lobby') this.render();
    },

    async fetchLeaderboard() {
        this.uiState.loadingBoard = true;
        try {
            const res = await fetch(`/api/koinonia/public/builders/leaderboard?mission=${encodeURIComponent(this.uiState.selectedMission)}`, { credentials: 'same-origin', cache: 'no-store' });
            const data = res.ok ? await res.json().catch(() => null) : null;
            this.uiState.leaderboard = (data && Array.isArray(data.entries)) ? data.entries : [];
        } catch (_err) {
            this.uiState.leaderboard = [];
        }
        this.uiState.loadingBoard = false;
        if (this.uiState.view === 'lobby') this.render();
    },

    async createRoom() {
        this.uiState.errorMsg = '';
        try {
            const res = await fetch('/api/koinonia/public/builders/rooms', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({
                    missionSlug: this.uiState.selectedMission,
                    avatar: normalizeBuildersAvatarConfig(this.opts.avatar || this.opts.avatarConfig || null)
                })
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok || !data.room) {
                this.uiState.errorMsg = (data && data.error) || 'Could not create squad room.';
                this.render();
                return;
            }
            this.uiState.room = data.room;
            this.uiState.isLocalHost = true;
            this.connectRoomStream(data.room.code);
            this.render();
        } catch (_err) {
            this.uiState.errorMsg = 'Network error creating squad room.';
            this.render();
        }
    },

    async cancelMissionToLobby() {
        const code = this.uiState.room && this.uiState.room.code;
        if (this.engine) {
            this.engine.dispose();
            this.engine = null;
        }
        this.uiState.guideOpen = false;
        this.uiState.calloutsOpen = false;
        if (code && this.isCallerHost(this.uiState.room)) {
            const res = await this.postRoomAction(code, 'cancel_to_lobby', { type: 'cancel_to_lobby' });
            if (res && res.room) {
                this.uiState.room = res.room;
            }
        }
        this.uiState.view = 'lobby';
        this.uiState.errorMsg = '';
        this.uiState.calloutToast = '⏹ Squad returned to Lobby — ready to wait for friends or switch missions!';
        this.render();
        void this.fetchLeaderboard();
    },

    async leaveCurrentSquad() {
        const code = this.uiState.room && this.uiState.room.code;
        if (code) {
            await this.postRoomAction(code, 'leave', { type: 'leave' });
        }
        this.teardownEngineAndStream();
        this.uiState.room = null;
        this.uiState.isLocalHost = false;
        this.uiState.guideOpen = false;
        this.uiState.calloutsOpen = false;
        this.uiState.view = 'lobby';
        this.uiState.errorMsg = '';
        this.render();
        void this.fetchLeaderboard();
    },

    async cancelAndResetSquad() {
        const code = this.uiState.room && this.uiState.room.code;
        if (code) {
            const act = this.isCallerHost(this.uiState.room) ? 'close_room' : 'leave';
            await this.postRoomAction(code, act, { type: act });
        }
        this.teardownEngineAndStream();
        this.uiState.room = null;
        this.uiState.isLocalHost = false;
        this.uiState.errorMsg = '';
        this.uiState.calloutToast = '';
        this.uiState.view = 'lobby';
        this.render();
        void this.fetchLeaderboard();
    },

    setGuideOpen(openFlag) {
        this.uiState.guideOpen = Boolean(openFlag);
        if (this.engine && typeof this.engine.setPaused === 'function') {
            this.engine.setPaused(this.uiState.guideOpen);
        }
        const modal = this.overlayEl && this.overlayEl.querySelector('[data-kbb-guide-modal]');
        if (modal) modal.hidden = !this.uiState.guideOpen;
    },

    async joinRoom(rawCode) {
        const code = String(rawCode || '').trim().toUpperCase().slice(0, 4);
        if (code.length !== 4) {
            this.uiState.errorMsg = 'Enter a 4-letter squad code.';
            this.render();
            return;
        }
        this.uiState.errorMsg = '';
        try {
            const res = await fetch(`/api/koinonia/public/builders/rooms/${encodeURIComponent(code)}/join`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({
                    avatar: normalizeBuildersAvatarConfig(this.opts.avatar || this.opts.avatarConfig || null)
                })
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.ok || !data.room) {
                this.uiState.errorMsg = (data && data.error) || 'Could not join squad room.';
                this.render();
                return;
            }
            this.uiState.room = data.room;
            this.uiState.isLocalHost = false;
            if (data.room.missionSlug) this.uiState.selectedMission = getMissionMeta(data.room.missionSlug).slug;
            this.connectRoomStream(data.room.code);
            if (data.room.status === 'active' || data.room.status === 'running') {
                this.launchPlay('coop');
                if (data.room.buildersState && this.engine) {
                    this.engine.applyRemoteRoomState(data.room);
                }
            } else {
                this.render();
            }
        } catch (_err) {
            this.uiState.errorMsg = 'Network error joining squad room.';
            this.render();
        }
    },

    connectRoomStream(code) {
        if (this.sseSource) {
            try { this.sseSource.close(); } catch (_err) {}
            this.sseSource = null;
        }
        if (typeof EventSource !== 'function' || !code) return;
        try {
            const es = new EventSource(`/api/koinonia/public/builders/rooms/${encodeURIComponent(code)}/stream`);
            const handleRoomLaunchIfActive = (roomObj) => {
                if (!roomObj) return;
                this.uiState.room = roomObj;
                if (roomObj.missionSlug) {
                    this.uiState.selectedMission = getMissionMeta(roomObj.missionSlug).slug;
                }
                const isActive = roomObj.status === 'active' || roomObj.status === 'running';
                if (isActive && this.uiState.view === 'lobby') {
                    this.launchPlay('coop');
                } else if (this.engine) {
                    this.engine.applyRemoteRoomState(roomObj);
                } else if (this.uiState.view === 'lobby') {
                    this.render();
                }
            };
            es.addEventListener('mission_started', (ev) => {
                try {
                    const payload = JSON.parse(ev.data);
                    const roomObj = (payload && payload.room) || this.uiState.room;
                    if (roomObj) {
                        if (payload && payload.missionSlug) roomObj.missionSlug = payload.missionSlug;
                        roomObj.status = (payload && payload.status) || 'active';
                    }
                    handleRoomLaunchIfActive(roomObj);
                } catch (_err) {}
            });
            es.addEventListener('player_joined', (ev) => {
                try {
                    const payload = JSON.parse(ev.data);
                    if (payload && payload.room) this.uiState.room = payload.room;
                    if (payload && payload.displayName) {
                        this.showCalloutToast(`⚓ ${payload.displayName} joined the squad!`);
                    }
                    if (this.engine && payload && payload.actorKey) {
                        const joinedPlayer = payload.room && Array.isArray(payload.room.players)
                            ? payload.room.players.find((p) => p && String(p.actorKey) === String(payload.actorKey))
                            : null;
                        this.engine.applyRemotePose({
                            actorKey: payload.actorKey,
                            displayName: payload.displayName || 'Friend',
                            avatar: payload.avatar || (joinedPlayer && (joinedPlayer.avatar || joinedPlayer.avatarConfig)) || null,
                            x: payload.spawn ? payload.spawn.x : 0,
                            y: payload.spawn ? payload.spawn.y : 0.62,
                            z: payload.spawn ? payload.spawn.z : 1.0,
                            rotY: 0
                        });
                    } else if (this.uiState.view === 'lobby') {
                        this.render();
                    }
                } catch (_err) {}
            });
            es.addEventListener('room_reset', (ev) => {
                try {
                    const payload = JSON.parse(ev.data);
                    if (this.engine) {
                        this.engine.dispose();
                        this.engine = null;
                    }
                    if (payload && payload.room) this.uiState.room = payload.room;
                    this.uiState.guideOpen = false;
                    this.uiState.calloutsOpen = false;
                    this.uiState.view = 'lobby';
                    this.uiState.calloutToast = '⏹ Host returned squad to Lobby.';
                    this.render();
                } catch (_err) {}
            });
            es.addEventListener('room_closed', () => {
                this.teardownEngineAndStream();
                this.uiState.room = null;
                this.uiState.isLocalHost = false;
                this.uiState.guideOpen = false;
                this.uiState.calloutsOpen = false;
                this.uiState.view = 'lobby';
                this.uiState.calloutToast = '⏹ Host closed the squad room.';
                this.render();
            });
            es.addEventListener('builders_state', (ev) => {
                try {
                    handleRoomLaunchIfActive(JSON.parse(ev.data));
                } catch (_err) {}
            });
            es.addEventListener('builders_pose', (ev) => {
                try {
                    if (this.engine) this.engine.applyRemotePose(JSON.parse(ev.data));
                } catch (_err) {}
            });
            es.addEventListener('builders_event', (ev) => {
                try {
                    const payload = JSON.parse(ev.data);
                    if (this.engine && payload && payload.buildersState) {
                        this.engine.applyRemoteRoomState({ buildersState: payload.buildersState });
                    }
                } catch (_err) {}
            });
            es.addEventListener('builders_callout', (ev) => {
                try {
                    const c = JSON.parse(ev.data);
                    this.showCalloutToast(`📣 ${c.displayName || 'Squad'}: ${c.label || ''}`);
                } catch (_err) {}
            });
            this.sseSource = es;
        } catch (_err) {}
    },

    async startRoomMission() {
        const code = this.uiState.room && this.uiState.room.code;
        if (!code) return;
        this.uiState.errorMsg = '';
        const res = await this.postRoomAction(code, 'start', {
            type: 'start',
            missionSlug: this.uiState.selectedMission
        });
        if (!res || !res.ok) {
            this.uiState.errorMsg = (res && res.error) || 'Could not start the 3D Harbor Mission — only the squad host can start.';
            this.render();
            return;
        }
        if (res.room) {
            this.uiState.room = res.room;
            if (res.room.missionSlug) {
                this.uiState.selectedMission = getMissionMeta(res.room.missionSlug).slug;
            }
        }
        if (this.uiState.view !== 'playing') {
            this.launchPlay('coop');
        }
    },

    async postRoomAction(code, action, payload = {}) {
        if (!code) return null;
        try {
            const res = await fetch(`/api/koinonia/public/builders/rooms/${encodeURIComponent(code)}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({ action, type: action, ...payload })
            });
            return await res.json().catch(() => null);
        } catch (_err) {
            return null;
        }
    },

    async sendCallout(calloutKey) {
        const label = BUILDERS_CALLOUTS[calloutKey];
        if (!label) return;
        this.showCalloutToast(`📣 You: ${label}`);
        const code = this.uiState.room && this.uiState.room.code;
        if (code) {
            await this.postRoomAction(code, 'callout', { calloutKey });
        }
    },

    showCalloutToast(text) {
        this.uiState.calloutToast = String(text || '');
        const el = this.overlayEl && this.overlayEl.querySelector('[data-kbb-callout-banner]');
        if (el) {
            el.textContent = this.uiState.calloutToast;
            el.hidden = !this.uiState.calloutToast;
            setTimeout(() => {
                if (el.textContent === text) el.hidden = true;
            }, 3400);
        }
    },

    syncCalloutTray() {
        const tray = this.overlayEl && this.overlayEl.querySelector('[data-kbb-callout-tray]');
        const isOpen = Boolean(this.uiState.calloutsOpen);
        if (tray) tray.hidden = !isOpen;
        const hud = this.overlayEl && this.overlayEl.querySelector('.kbb-hud');
        if (hud && hud.classList) {
            hud.classList.toggle('kbb-hud--callouts-open', isOpen);
        }
        const zoomDock = this.overlayEl && this.overlayEl.querySelector('.kbb-zoom-dock');
        if (zoomDock) {
            zoomDock.setAttribute('aria-hidden', isOpen ? 'true' : 'false');
        }
    },

    launchPlay(mode = 'solo_bot') {
        if (this.engine) {
            this.engine.dispose();
            this.engine = null;
        }
        const threeRef = (typeof window !== 'undefined' && window.THREE) || DEFAULT_THREE;
        if (!threeRef || typeof threeRef.WebGLRenderer !== 'function') {
            this.uiState.view = 'lobby';
            this.uiState.errorMsg = '3D Harbor engine is unavailable on this browser (WebGL/Three.js missing).';
            this.render();
            return false;
        }

        this.uiState.view = 'playing';
        this.uiState.errorMsg = '';
        this.uiState.calloutsOpen = false;
        this.render();

        const host = this.overlayEl && this.overlayEl.querySelector('[data-kbb-canvas-host]');
        const roomCode = mode === 'coop' && this.uiState.room ? this.uiState.room.code : null;
        const resolvedAvatar = normalizeBuildersAvatarConfig(this.opts.avatar || this.opts.avatarConfig || null);
        this.engine = createBuildersBayEngine({
            THREE: threeRef,
            threeLib: this.opts.threeLib || threeRef,
            missionSlug: this.uiState.selectedMission,
            mode,
            graphicsMode: this.opts.graphicsMode || 'standard',
            avatar: resolvedAvatar,
            avatarConfig: resolvedAvatar,
            actorKey: this.opts && this.opts.actorKey ? String(this.opts.actorKey) : '',
            muted: Boolean(this.opts.muted),
            onAction: (action, payload) => {
                if (roomCode) void this.postRoomAction(roomCode, action, payload);
            },
            onHudTick: (snap) => this.updatePlayingHud(snap),
            onComplete: (summary) => { void this.handleMissionComplete(summary); }
        });

        const mounted = this.engine.initScene(host);
        if (!mounted) {
            this.engine.dispose();
            this.engine = null;
            this.uiState.view = 'lobby';
            this.uiState.errorMsg = '3D Harbor WebGL canvas could not initialize on this device. Try Eco mode or refresh the page.';
            this.render();
            return false;
        }

        if (host) {
            const w = host.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 640);
            const h = host.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 480);
            this.engine.resize(w, h);
            if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => {
                    if (this.engine && host) {
                        this.engine.resize(
                            host.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : w),
                            host.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : h)
                        );
                    }
                });
            }
        }

        // Hydrate connected co-op teammates immediately so peers appear on the Start Pier right away
        if (mode === 'coop' && this.uiState.room && Array.isArray(this.uiState.room.players)) {
            const selfKey = this.opts && this.opts.actorKey ? String(this.opts.actorKey) : '';
            for (let i = 0; i < this.uiState.room.players.length; i += 1) {
                const p = this.uiState.room.players[i];
                if (!p || !p.actorKey || (selfKey && p.actorKey === selfKey)) continue;
                this.engine.applyRemotePose({
                    actorKey: p.actorKey,
                    displayName: p.displayName || 'Friend',
                    avatar: p.avatar || p.avatarConfig || null,
                    x: Number.isFinite(Number(p.x)) ? Number(p.x) : (i % 2 === 0 ? -1.4 : 1.4),
                    y: 0.62,
                    z: Number.isFinite(Number(p.z)) ? Number(p.z) : 1.2,
                    rotY: 0
                });
            }
        }

        this.bindJoystick();
        this.bindCameraGestures(host);
        if (mode === 'coop' && this.uiState.room && Array.isArray(this.uiState.room.players)) {
            const selfKey = this.opts && this.opts.actorKey ? String(this.opts.actorKey) : '';
            const me = selfKey ? this.uiState.room.players.find((p) => p && String(p.actorKey) === selfKey) : null;
            if (me && Number.isFinite(Number(me.x)) && Number.isFinite(Number(me.z))) {
                this.engine.setPlayerSpawn(Number(me.x), Number(me.y) || 0.62, Number(me.z));
            }
            if (this.uiState.room.buildersState) {
                this.engine.applyRemoteRoomState(this.uiState.room);
            }
        }
        this.engine.start();
        return true;
    },

    bindCameraGestures(host) {
        if (!host) return;
        if (!Array.isArray(this.stageCleanupFns)) this.stageCleanupFns = [];
        const activePointers = new Map();
        let lastPinchDist = null;
        let lastTouchPinchDist = null;
        let orbitPointerId = null;
        let lastOrbitX = 0;

        const addStageListener = (target, evt, fn, opts) => {
            if (!target || typeof target.addEventListener !== 'function') return;
            target.addEventListener(evt, fn, opts);
            this.stageCleanupFns.push(() => {
                try { target.removeEventListener(evt, fn, opts); } catch (_err) {}
            });
        };

        const onWheel = (ev) => {
            if (!this.engine || this.uiState.guideOpen) return;
            if (typeof ev.preventDefault === 'function') ev.preventDefault();
            this.showZoomFeedback(this.engine.adjustZoom(ev.deltaY > 0 ? 0.12 : -0.12));
        };

        // Dedicated non-passive 2-finger Touch pinch for iOS Safari / Android Chrome / PWA
        const onTouchStart = (ev) => {
            if (!ev.touches || ev.touches.length !== 2) return;
            if (typeof ev.preventDefault === 'function') ev.preventDefault();
            orbitPointerId = null;
            const t0 = ev.touches[0];
            const t1 = ev.touches[1];
            lastTouchPinchDist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        };
        const onTouchMove = (ev) => {
            if (!ev.touches || ev.touches.length !== 2 || !this.engine || this.uiState.guideOpen) return;
            if (typeof ev.preventDefault === 'function') ev.preventDefault();
            const t0 = ev.touches[0];
            const t1 = ev.touches[1];
            const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
            if (lastTouchPinchDist && Math.abs(dist - lastTouchPinchDist) > 1.5) {
                this.showZoomFeedback(this.engine.adjustZoom((lastTouchPinchDist - dist) * 0.0055));
            }
            lastTouchPinchDist = dist;
        };
        const onTouchEnd = (ev) => {
            if (!ev.touches || ev.touches.length < 2) lastTouchPinchDist = null;
        };

        const onPtrDown = (ev) => {
            activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
            if (activePointers.size === 1) {
                orbitPointerId = ev.pointerId;
                lastOrbitX = ev.clientX;
                lastPinchDist = null;
            } else if (activePointers.size === 2) {
                orbitPointerId = null;
                const pts = Array.from(activePointers.values());
                lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            }
        };
        const onPtrMove = (ev) => {
            if (!activePointers.has(ev.pointerId) || !this.engine || this.uiState.guideOpen) return;
            activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
            if (activePointers.size === 2 && lastTouchPinchDist === null) {
                const pts = Array.from(activePointers.values());
                const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
                if (lastPinchDist && Math.abs(dist - lastPinchDist) > 1.5) {
                    this.showZoomFeedback(this.engine.adjustZoom((lastPinchDist - dist) * 0.0055));
                }
                lastPinchDist = dist;
            } else if (activePointers.size === 1 && orbitPointerId === ev.pointerId && lastTouchPinchDist === null) {
                const dx = ev.clientX - lastOrbitX;
                lastOrbitX = ev.clientX;
                if (Math.abs(dx) > 1) {
                    this.engine.addCameraYaw(-dx * 0.006);
                }
            }
        };
        const releasePtr = (ev) => {
            if (!activePointers.has(ev.pointerId)) return;
            activePointers.delete(ev.pointerId);
            if (orbitPointerId === ev.pointerId) orbitPointerId = null;
            if (activePointers.size < 2) lastPinchDist = null;
        };

        addStageListener(host, 'wheel', onWheel, { passive: false });
        addStageListener(host, 'touchstart', onTouchStart, { passive: false });
        addStageListener(host, 'touchmove', onTouchMove, { passive: false });
        addStageListener(host, 'touchend', onTouchEnd, { passive: true });
        addStageListener(host, 'touchcancel', onTouchEnd, { passive: true });
        addStageListener(host, 'pointerdown', onPtrDown);
        addStageListener(typeof window !== 'undefined' ? window : host, 'pointermove', onPtrMove);
        addStageListener(typeof window !== 'undefined' ? window : host, 'pointerup', releasePtr);
        addStageListener(typeof window !== 'undefined' ? window : host, 'pointercancel', releasePtr);
    },

    bindJoystick() {
        const pad = this.overlayEl && this.overlayEl.querySelector('[data-kbb-joystick]');
        const knob = this.overlayEl && this.overlayEl.querySelector('[data-kbb-joystick-knob]');
        if (!pad || !knob) return;
        const onStart = (ev) => {
            if (this.joyState.active && this.joyState.pointerId !== null && ev.pointerId !== this.joyState.pointerId) return;
            if (typeof ev.preventDefault === 'function') ev.preventDefault();
            if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
            this.joyState.active = true;
            this.joyState.pointerId = ev.pointerId !== undefined ? ev.pointerId : 1;
            this.handleJoystickMove(pad, knob, ev.clientX, ev.clientY);
        };
        const onMove = (ev) => {
            if (!this.joyState.active || (this.joyState.pointerId !== null && ev.pointerId !== this.joyState.pointerId)) return;
            this.handleJoystickMove(pad, knob, ev.clientX, ev.clientY);
        };
        const resetJoy = () => {
            if (!this.joyState.active && this.joyState.pointerId === null) return;
            this.joyState.active = false;
            this.joyState.pointerId = null;
            updateJoystickVisuals(pad, knob, 0, 0, false);
            if (this.engine) this.engine.setMoveVector(0, 0);
        };
        const onEnd = (ev) => {
            if (!this.joyState.active) return;
            if (ev && ev.pointerId !== undefined && this.joyState.pointerId !== null && ev.pointerId !== this.joyState.pointerId) return;
            resetJoy();
        };
        const onVisChange = () => {
            if (typeof document !== 'undefined' && document.hidden) resetJoy();
        };
        pad.addEventListener('pointerdown', onStart);
        pad.addEventListener('pointermove', onMove);
        pad.addEventListener('pointerup', onEnd);
        pad.addEventListener('pointercancel', onEnd);
        pad.addEventListener('lostpointercapture', resetJoy);
        if (typeof window !== 'undefined') {
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onEnd);
            window.addEventListener('pointercancel', onEnd);
            window.addEventListener('blur', resetJoy);
            window.addEventListener('orientationchange', resetJoy);
            if (Array.isArray(this.stageListeners)) {
                this.stageListeners.push(
                    { el: window, type: 'pointermove', fn: onMove },
                    { el: window, type: 'pointerup', fn: onEnd },
                    { el: window, type: 'pointercancel', fn: onEnd },
                    { el: window, type: 'blur', fn: resetJoy },
                    { el: window, type: 'orientationchange', fn: resetJoy }
                );
            }
        }
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', onVisChange);
            if (Array.isArray(this.stageListeners)) {
                this.stageListeners.push({ el: document, type: 'visibilitychange', fn: onVisChange });
            }
        }
        updateJoystickVisuals(pad, knob, 0, 0, false);
    },

    handleJoystickMove(pad, knob, clientX, clientY) {
        const rect = pad.getBoundingClientRect ? pad.getBoundingClientRect() : { left: 0, top: 0, width: 120, height: 120 };
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const maxR = Math.max(30, rect.width * 0.36);
        const res = updateJoystickVisuals(pad, knob, clientX - cx, clientY - cy, true, { maxRadius: maxR, maxTravel: maxR, isPixels: true });
        if (this.engine) this.engine.setMoveVector(res.nx, res.ny);
    },

    updatePlayingHud(snap) {
        if (!this.overlayEl || !snap) return;
        const timerStr = formatBuildersTimeMs(snap.elapsedMs);
        const objStr = snap.missionSlug === 'bridge-crossing'
            ? `${snap.bridgesLockedCount}/3`
            : (snap.missionSlug === 'lantern-relay'
                ? `${snap.beaconsLitCount}/5 · ${snap.relaysCount} relays`
                : `${snap.deliveredCount}/6`);
        const promptStr = snap.statusPrompt || '';
        const sig = `${timerStr}|${objStr}|${promptStr}`;
        if (sig === this._lastHudSig) return;
        this._lastHudSig = sig;
        const timerEl = this.overlayEl.querySelector('[data-kbb-timer]');
        if (timerEl) timerEl.textContent = timerStr;
        const objEl = this.overlayEl.querySelector('[data-kbb-objective]');
        if (objEl) objEl.textContent = objStr;
        const promptEl = this.overlayEl.querySelector('[data-kbb-prompt]');
        if (promptEl && promptStr) promptEl.textContent = promptStr;
    },

    async handleMissionComplete(summary) {
        const teamSize = summary.mode === 'coop' && this.uiState.room
            ? Math.max(1, Number(this.uiState.room.playerCount) || 2)
            : 1;
        const elapsedMs = Math.max(8000, Number(summary.elapsedMs) || 8000);
        let serverRes = null;
        try {
            const res = await fetch('/api/koinonia/public/builders/complete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({
                    missionSlug: summary.missionSlug,
                    mode: summary.mode,
                    elapsedMs,
                    teamSize,
                    revivesCount: summary.revivesCount || 0,
                    relaysCount: summary.relaysCount || 0,
                    roomCode: this.uiState.room ? this.uiState.room.code : null
                })
            });
            if (res.ok) serverRes = await res.json().catch(() => null);
        } catch (_err) {}

        const mission = getMissionMeta(summary.missionSlug);
        const fallbackMedal = elapsedMs <= mission.goldTargetMs ? 'gold' : (elapsedMs <= mission.silverTargetMs ? 'silver' : 'bronze');
        this.uiState.victoryResult = {
            ...summary,
            elapsedMs,
            teamSize,
            medal: (serverRes && serverRes.medal) || fallbackMedal,
            lanternsAdded: (serverRes && serverRes.lanternsAdded) || 15,
            communityGoal: serverRes && serverRes.communityGoal ? serverRes.communityGoal : null
        };
        if (this.engine) {
            this.engine.dispose();
            this.engine = null;
        }
        this.uiState.view = 'victory';
        this.render();
        if (this.opts && typeof this.opts.onMissionCompleted === 'function') {
            this.opts.onMissionCompleted(this.uiState.victoryResult);
        }
    },

    async shareVictoryPostcard() {
        const res = this.uiState.victoryResult;
        if (!res) return;
        const mission = getMissionMeta(res.missionSlug);
        const shareUrl = `https://koinonia.fogmin.site/?ref=builders${this.uiState.room && this.uiState.room.code ? `&join=${encodeURIComponent(this.uiState.room.code)}` : ''}`;
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            try {
                await navigator.share({
                    title: `Builders Bay — ${mission.shortTitle}`,
                    text: `We cleared ${mission.title} in ${formatBuildersTimeMs(res.elapsedMs)} (${String(res.medal).toUpperCase()} Medal)! Join our Koinonia harbor squad:`,
                    url: shareUrl
                });
                return;
            } catch (_err) {}
        }
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(shareUrl).catch(() => {});
        }
        this.uiState.calloutToast = `📸 Squad Postcard link copied: ${shareUrl}`;
        this.render();
    },

    render() {
        if (!this.overlayEl) return;
        const mission = getMissionMeta(this.uiState.selectedMission);

        if (this.uiState.view === 'playing') {
            const actionLabel = mission.slug === 'lantern-relay'
                ? 'PASS'
                : (mission.slug === 'supply-rescue' ? 'GRAB' : 'USE');
            const isCoop = Boolean(this.uiState.room && this.uiState.room.code);
            const isHost = isCoop && this.isCallerHost(this.uiState.room);
            const guide = this.getMissionGuide(mission.slug);
            const exitBtnHtml = isCoop
                ? (isHost
                    ? `<button type="button" class="kbb-hud-btn kbb-hud-btn--wide kbb-hud-btn--lobby" data-kbb-cancel-lobby="1" aria-label="Back to Lobby" title="Back to Lobby">← Lobby</button>`
                    : `<button type="button" class="kbb-hud-btn kbb-hud-btn--wide kbb-hud-btn--lobby" data-kbb-leave-squad="1" aria-label="Leave Squad" title="Leave Squad">← Leave</button>`)
                : `<button type="button" class="kbb-hud-btn" data-kbb-back-lobby="1" aria-label="Exit Mission">✕</button>`;

            const compactGoalInit = mission.slug === 'bridge-crossing'
                ? '0/3'
                : (mission.slug === 'lantern-relay' ? '0/5' : '0/6');

            this.overlayEl.innerHTML = `
                <div class="kbb-stage">
                    <div class="kbb-canvas-host" data-kbb-canvas-host="1"></div>
                    <div class="kbb-hud">
                        <div class="kbb-topbar">
                            <div class="kbb-topbar__row1">
                                <div class="kbb-pill kbb-pill--mission">
                                    <strong>${escapeHtml(mission.icon)} ${escapeHtml(mission.shortTitle)}</strong>
                                    <span class="kbb-pill__sep" aria-hidden="true">·</span>
                                    <span class="kbb-pill__count" data-kbb-objective="1">${escapeHtml(compactGoalInit)}</span>
                                </div>
                                <div class="kbb-topbar__right">
                                    <span class="kbb-pill kbb-pill--timer" data-kbb-timer="1">00:00.0</span>
                                    <button type="button" class="kbb-hud-btn" data-kbb-open-guide="1" aria-label="Goal &amp; How to Play" title="Goal &amp; How to Play">❓</button>
                                    <button type="button" class="kbb-hud-btn" data-kbb-toggle-callouts="1" aria-label="Preset Teamwork Callouts" title="Quick Callouts">💬</button>
                                    ${exitBtnHtml}
                                </div>
                            </div>
                        </div>
                        <div class="kbb-prompt-bar" data-kbb-prompt="1">Work together to complete ${escapeHtml(mission.shortTitle)}!</div>
                        <div class="kbb-zoom-dock kbb-zoom-controls" aria-label="Camera Zoom Controls">
                            <button type="button" class="kbb-zoom-btn" data-kbb-zoom-out="1" aria-label="Zoom Out" title="Zoom Out">−</button>
                            <button type="button" class="kbb-zoom-btn" data-kbb-zoom-in="1" aria-label="Zoom In" title="Zoom In">+</button>
                            <button type="button" class="kbb-zoom-btn" data-kbb-zoom-reset="1" aria-label="Reset Camera" title="Reset Camera">🔭</button>
                            <span class="k-zoom-badge" data-kbb-zoom-badge="1" hidden>100%</span>
                        </div>
                        <div class="kbb-callout-banner" data-kbb-callout-banner="1" hidden></div>
                        <div class="kbb-callout-tray" data-kbb-callout-tray="1" hidden>
                            <div class="kbb-callout-tray__head">💬 Quick Teamwork Callouts</div>
                            <div class="kbb-callout-tray__grid">
                                ${Object.entries(BUILDERS_CALLOUTS).map(([k, lbl]) => `
                                    <button type="button" class="kbb-callout-chip" data-kbb-send-callout="${escapeHtml(k)}">${escapeHtml(lbl)}</button>
                                `).join('')}
                            </div>
                        </div>
                        <div class="kbb-controls">
                            <div class="kbb-joystick kmc-joy-pad" data-kbb-joystick="1" role="application" aria-label="Move Joystick">
                                <div class="kmc-joy-knob" data-kbb-joystick-knob="1"></div>
                            </div>
                            <div class="kbb-action-pad">
                                <button type="button" class="kmc-btn kmc-btn--dash" data-kbb-action="1"><span class="kmc-btn__caption">${escapeHtml(actionLabel)}</span></button>
                                <button type="button" class="kmc-btn kmc-btn--jump" data-kbb-jump="1"><span class="kmc-btn__caption">JUMP</span></button>
                            </div>
                        </div>
                    </div>
                    <div class="k-guide-backdrop" data-kbb-guide-modal="1" ${this.uiState.guideOpen ? '' : 'hidden'}>
                        <div class="k-guide-card" role="dialog" aria-modal="true" aria-label="Goal and How to Play">
                            <div class="k-guide-head">
                                <div>
                                    <span class="kst-eyebrow">🎯 Goal &amp; How to Play</span>
                                    <h3 class="k-guide-title">${escapeHtml(guide.title)}</h3>
                                </div>
                                <button type="button" class="kst-close" data-kbb-resume-guide="1" aria-label="Close Guide">✕</button>
                            </div>
                            <div class="k-guide-body" data-scrollable="1">
                                <div class="k-guide-goal"><strong>Mission Goal:</strong> ${escapeHtml(guide.goal)}</div>
                                <ul class="k-guide-list">
                                    ${guide.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
                                </ul>
                                <p class="k-guide-tip">💡 ${escapeHtml(guide.tip)}</p>
                            </div>
                            <div class="k-guide-foot">
                                <button type="button" class="kst-btn kst-btn--primary" data-kbb-resume-guide="1">Got It — Resume Game</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            return;
        }

        if (this.uiState.view === 'victory' && this.uiState.victoryResult) {
            const vr = this.uiState.victoryResult;
            const medalBadge = vr.medal === 'gold' ? '🥇 Gold Teamwork Medal' : (vr.medal === 'silver' ? '🥈 Silver Teamwork Medal' : '🥉 Bronze Teamwork Medal');
            const isGuest = this.opts && this.opts.actorMode === 'guest';
            this.overlayEl.innerHTML = `
                <div class="kbb-card">
                    <div class="kbb-head">
                        <div>
                            <div class="kst-head-nav"><button type="button" class="kst-back-link" data-kbb-back-play-hub="1">← Play Hub</button><span class="kst-eyebrow">Builders Bay · Complete</span></div>
                            <h2 class="kst-title">⚓ ${escapeHtml(mission.title)}</h2>
                        </div>
                        <button type="button" class="kst-close" data-kbb-close="1" aria-label="Close">✕</button>
                    </div>
                    <div class="kbb-body" data-scrollable="1">
                        <div class="kst-result-hero">
                            <div class="kst-medal-pill">${escapeHtml(medalBadge)}</div>
                            <div class="kst-stats-row">
                                <div class="kst-stat"><span>Clear Time</span><strong>${escapeHtml(formatBuildersTimeMs(vr.elapsedMs))}</strong></div>
                                <div class="kst-stat"><span>Teamwork</span><strong>${vr.missionSlug === 'bridge-crossing' ? `${vr.bridgesLockedCount}/3 Bridges` : (vr.missionSlug === 'lantern-relay' ? `${vr.relaysCount} Relays` : `${vr.revivesCount} Revives`)}</strong></div>
                                <div class="kst-stat"><span>Island Goal</span><strong>+${Number(vr.lanternsAdded) || 15} 🏮</strong></div>
                            </div>
                        </div>
                        ${this.uiState.calloutToast ? `<div class="kcf-alert kcf-alert--ok">${escapeHtml(this.uiState.calloutToast)}</div>` : ''}
                        <div class="kst-actions">
                            <button type="button" class="kst-btn kst-btn--primary" data-kbb-share-postcard="1">📸 Share Squad Postcard</button>
                            <button type="button" class="kst-btn kst-btn--secondary" data-kbb-back-lobby="1">⚓ Play Another Mission</button>
                        </div>
                        ${isGuest ? `
                            <div class="kst-guest-cta">
                                <span>Save your squad progress &amp; join Torchbearers!</span>
                                <button type="button" class="kst-link-btn" data-kbb-guest-register="1">Save Progress &amp; Register →</button>
                            </div>
                        ` : ''}
                    </div>
                </div>
            `;
            return;
        }

        // Lobby View
        const room = this.uiState.room;
        const missionsHtml = BUILDERS_MISSIONS.map((m) => {
            const sel = m.slug === this.uiState.selectedMission;
            const pb = this.uiState.personalBests.find((b) => b.missionSlug === m.slug);
            return `
                <button type="button" class="kst-course-card ${sel ? 'is-selected' : ''}" data-kbb-mission="${escapeHtml(m.slug)}">
                    <div class="kst-course-card__top">
                        <strong>${escapeHtml(m.icon)} ${escapeHtml(m.title)}</strong>
                        ${pb ? `<span class="kst-featured-tag">${escapeHtml(formatBuildersTimeMs(pb.bestMs))}</span>` : ''}
                    </div>
                    <span class="kst-course-card__sub">${escapeHtml(m.description)}</span>
                </button>
            `;
        }).join('');

        const roomPanelHtml = room
            ? `
                <div class="eh-goal-banner">
                    <div class="eh-goal-banner__head">
                        <strong>🤝 Builders Party Connected</strong>
                        <span class="eh-sports-live-badge">${Number(room.playerCount)} / ${Number(room.maxPlayers)} Ready</span>
                    </div>
                    <small>Mission: ${escapeHtml(getMissionMeta(room.missionSlug).shortTitle)}</small>
                    <div class="kcf-members-row" style="margin-top:8px;">
                        ${(room.players || []).map((p) => `<span class="kcf-member-chip"><strong>${escapeHtml(p.displayName)}</strong><small>${p.isHost ? 'Host' : (p.actorType === 'guest' ? 'Guest' : 'Member')}</small></span>`).join('')}
                    </div>
                    <div class="kst-actions" style="margin-top:10px;margin-bottom:0;">
                        <button type="button" class="kst-btn kst-btn--primary" data-kbb-start-room="1">🚀 Start Harbor Mission</button>
                        <button type="button" class="kst-btn kst-btn--ghost" data-kbb-cancel-new-squad="1">🔄 Leave Squad</button>
                    </div>
                </div>
            `
            : `
                <div class="kst-actions">
                    <button type="button" class="kst-btn kst-btn--primary" data-kbb-play-solo="1">🤖 Play Solo + Bot (Pip)</button>
                    <button type="button" class="kst-btn kst-btn--secondary" data-kbb-open-party-room="1">🤝 Play with Friends (Party Room)</button>
                </div>
            `;

        const boardHtml = this.uiState.leaderboard.length > 0
            ? this.uiState.leaderboard.map((e) => `
                <div class="kst-board-row">
                    <strong>#${Number(e.rank)}</strong>
                    <span>${escapeHtml(e.displayName)}</span>
                    <span>${escapeHtml(formatBuildersTimeMs(e.bestMs))}</span>
                    <span>${e.medal === 'gold' ? '🥇' : (e.medal === 'silver' ? '🥈' : '🥉')}</span>
                </div>
            `).join('')
            : `<div class="kst-note">${this.uiState.loadingBoard ? 'Loading harbor standings…' : 'Be the first squad on today’s Builders Bay board!'}</div>`;

        this.overlayEl.innerHTML = `
            <div class="kbb-card">
                <div class="kbb-head">
                    <div>
                        <div class="kst-head-nav"><button type="button" class="kst-back-link" data-kbb-back-play-hub="1">← Play Hub</button><span class="kst-eyebrow">Builders Bay · 2–4P Co-Op</span></div>
                        <h2 class="kst-title">⚓ Harbor Missions</h2>
                    </div>
                    <button type="button" class="kst-close" data-kbb-close="1" aria-label="Close">✕</button>
                </div>
                <div class="kbb-body" data-scrollable="1">
                    <p class="kst-desc">Team up with 2–4 friends (Guests &amp; FOG Members together) or practice right away with Friendly Harbor Bot <strong>Pip</strong>. Safe preset callouts only!</p>
                    ${this.uiState.errorMsg ? `<div class="kcf-alert kcf-alert--err">${escapeHtml(this.uiState.errorMsg)}</div>` : ''}
                    ${this.uiState.calloutToast ? `<div class="kcf-alert kcf-alert--ok">${escapeHtml(this.uiState.calloutToast)}</div>` : ''}
                    <div class="kst-section-label">Choose a Cooperative Mission</div>
                    <div class="kst-courses-grid">${missionsHtml}</div>
                    ${roomPanelHtml}
                    <div class="kst-board">
                        <div class="kst-board__head">🏆 Top Squads — ${escapeHtml(mission.shortTitle)}</div>
                        <div class="kst-board__list">${boardHtml}</div>
                    </div>
                </div>
            </div>
        `;
    }
};

const exportedApi = {
    open: (...args) => KoinoniaBuildersBay.open(...args),
    close: () => KoinoniaBuildersBay.close(),
    isOpen: () => KoinoniaBuildersBay.isOpen(),
    BUILDERS_MISSIONS,
    BUILDERS_CALLOUTS,
    buildHarborMissionLayout,
    createBuildersBayEngine,
    formatBuildersTimeMs
};

if (typeof window !== 'undefined') {
    window.KoinoniaBuildersBay = exportedApi;
}

export { KoinoniaBuildersBay };
export default exportedApi;
