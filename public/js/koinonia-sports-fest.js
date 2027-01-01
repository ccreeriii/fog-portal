/* ==========================================================================
   FOG Portal v191 — Koinonia Phase 4A: Sports Fest Stadium 3D Arcade Engine
   public/js/koinonia-sports-fest.js

   Self-contained vendored Three.js v0.185.1 overlay (.ksf-overlay, z-index 13380)
   powering the 3 new playable coastal Sports Fest Stadium games:
   1. penalty-kick — ⚽ Futsal Penalty Kick (10 kicks, diving keeper, top-bin bonus)
   2. volley-rally — 🏐 Beach Volley Rally (golden sand court, glowing landing ring)
   3. sprint-relay — 🏃 Sprint Relay Dash (3-lane coastal track, hurdles, turbo pads, 2 baton handoffs)

   Strict 60 FPS Mobile WebGL & Safety Hygiene:
   - DPR <= 2 (<= 1.25 Eco), InstancedMesh stadium lights/cones/flags
   - Zero per-frame allocations, preserveDrawingBuffer: false
   - Full dispose() & forceContextLoss() on exit/switch
   - 100% delegated data-ksf-* listeners, strict escapeHtml(), zero PII,
     zero free-text chat, fun & sportsmanship framing ONLY.
   ========================================================================== */

import * as DEFAULT_THREE from '/vendor/three/three.module.min.js';
import { buildScenicHorizonBackdrop } from './koinonia-scenic-horizon.js?v=247';
import { triggerControlFeedback, updateJoystickVisuals } from './koinonia-mobile-controls.js?v=247';
import { createMainMapCameraRig, createActivePlayerAvatar, applyMainMapLightingAndAtmosphere } from './koinonia-main-map-rig.js?v=247';

const OVERLAY_ID = 'koinoniaSportsFestOverlay';

export const SPORTS_PRESET_CHEERS = Object.freeze([
    'Nice shot!',
    'Good rally!',
    'Great save!',
    "Let's go!",
    'Well played!',
    '👏',
    '🔥',
    '🙌'
]);

export const SPORTS_TACTICAL_CALLOUTS = Object.freeze([
    'Mine!',
    'Yours!',
    'Lob it!',
    'Watch the line!',
    'Nice save!',
    'Ready!',
    'Rematch?'
]);

export const SPORTS_FEST_CATALOG = Object.freeze([
    Object.freeze({
        slug: 'penalty-kick',
        title: 'Futsal Penalty Kick',
        shortTitle: 'Penalty Kick',
        icon: '⚽',
        tagline: '10 floodlit coastal kicks or 3v3 Crew Showdown — bend it past the diving keeper into the top bins!',
        controlsHint: 'Swipe up to shoot · or Aim ◀ ▶ + SHOOT (Space)',
        maxScore: 200,
        silverScore: 80,
        goldScore: 130,
        timed: false,
        accentHex: '#16A34A',
        supportsMultiplayer: true,
        modes: Object.freeze(['showdown_3v3'])
    }),
    Object.freeze({
        slug: 'volley-rally',
        title: 'Beach Volley Rally',
        shortTitle: 'Volley Rally',
        icon: '🏐',
        tagline: 'Move into the glowing sand ring and tap HIT — solo or live 2v2 / 3v3 crew!',
        controlsHint: 'Move with Joystick / Arrows · Tap HIT (Space) in the gold ring',
        maxScore: 300,
        silverScore: 90,
        goldScore: 160,
        timed: false,
        accentHex: '#0284C7',
        supportsMultiplayer: true,
        modes: Object.freeze(['2v2', '3v3'])
    }),
    Object.freeze({
        slug: 'sprint-relay',
        title: 'Sprint Relay Dash',
        shortTitle: 'Sprint Relay',
        icon: '🏃',
        tagline: 'Dash 210m down the coastal track — jump hurdles, hit turbo pads & nail 2 baton handoffs!',
        controlsHint: 'Swipe / ◀ ▶ Lanes (A/D) · Tap JUMP (Space) over hurdles',
        maxScore: 300,
        silverScore: 110,
        goldScore: 170,
        timed: true,
        goldMs: 26000,
        silverMs: 34000,
        accentHex: '#D97706',
        supportsMultiplayer: false
    }),
    Object.freeze({
        slug: 'pickleball',
        title: 'Coastal Pickleball',
        shortTitle: 'Pickleball',
        icon: '🏓',
        tagline: 'Sunlit seaside court with Kitchen rules — rally to 7 Solo vs. Bot or Live 1v1 / 2v2!',
        controlsHint: 'Move with Joystick / WASD · Tap SWING (drive) or Hold (lob/dink)',
        maxScore: 250,
        silverScore: 70,
        goldScore: 120,
        timed: false,
        accentHex: '#0D9488',
        supportsMultiplayer: true,
        modes: Object.freeze(['1v1', '2v2'])
    }),
    Object.freeze({
        slug: 'beach-tennis',
        title: 'Beach Tennis',
        shortTitle: 'Beach Tennis',
        icon: '🎾',
        tagline: 'Sunlit sand court with coral-and-cyan tape — smash zero-bounce sand volleys Solo or Live 1v1 / 2v2!',
        controlsHint: 'Move with Joystick / WASD · Tap SMASH (volley) or Hold (deep lob)',
        maxScore: 250,
        silverScore: 70,
        goldScore: 120,
        timed: false,
        accentHex: '#F97316',
        supportsMultiplayer: true,
        modes: Object.freeze(['1v1', '2v2'])
    })
]);

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function formatSportTimeMs(ms) {
    const safe = Math.max(0, Math.round(Number(ms) || 0));
    const totalSec = Math.floor(safe / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    const tenths = Math.floor((safe % 1000) / 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function getSportMeta(slug) {
    const clean = String(slug || '').trim().toLowerCase();
    return SPORTS_FEST_CATALOG.find((s) => s.slug === clean) || SPORTS_FEST_CATALOG[0];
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

function normalizeSportsAvatarConfig(raw) {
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

function resolveAvatarHex(avatarConfig, fallbackHex = 0xEA580C) {
    const api = getKoinoniaAvatarApi();
    if (api && typeof api.getRobeHex === 'function' && avatarConfig && avatarConfig.robeColor) {
        const str = String(api.getRobeHex(avatarConfig.robeColor) || '').replace('#', '');
        const parsed = parseInt(str, 16);
        if (Number.isFinite(parsed)) return parsed;
    }
    return fallbackHex;
}

function resolveSkinHex(avatarConfig, fallbackHex = 0xD99B6C) {
    const api = getKoinoniaAvatarApi();
    if (api && typeof api.getSkinHex === 'function' && avatarConfig && avatarConfig.skinTone) {
        const str = String(api.getSkinHex(avatarConfig.skinTone) || '').replace('#', '');
        const parsed = parseInt(str, 16);
        if (Number.isFinite(parsed)) return parsed;
    }
    return fallbackHex;
}

function resolveHairHex(avatarConfig, fallbackHex = 0x3B2314) {
    const api = getKoinoniaAvatarApi();
    if (api && typeof api.getHairHex === 'function' && avatarConfig && avatarConfig.hairColor) {
        const str = String(api.getHairHex(avatarConfig.hairColor) || '').replace('#', '');
        const parsed = parseInt(str, 16);
        if (Number.isFinite(parsed)) return parsed;
    }
    return fallbackHex;
}

function buildStylizedAthlete(T, robeHex = 0xEA580C, skinHex = 0xD99B6C, trackGeo, trackMat, hairHex = 0xFFFFFF) {
    const group = new T.Group();
    const body = new T.Mesh(
        trackGeo(new T.CylinderGeometry(0.32, 0.38, 1.05, 8)),
        trackMat(new T.MeshStandardMaterial({ color: robeHex, roughness: 0.65 }))
    );
    body.position.y = 0.65;
    const head = new T.Mesh(
        trackGeo(new T.SphereGeometry(0.28, 10, 8)),
        trackMat(new T.MeshStandardMaterial({ color: skinHex, roughness: 0.6 }))
    );
    head.position.y = 1.42;
    const cap = new T.Mesh(
        trackGeo(new T.CylinderGeometry(0.26, 0.3, 0.16, 8)),
        trackMat(new T.MeshStandardMaterial({ color: hairHex, roughness: 0.5 }))
    );
    cap.position.y = 1.62;
    group.add(body, head, cap);
    return group;
}

function buildCustomPlayerAthlete(T, avatarConfig, trackGeo, trackMat, trackedAvatarNodes, displayName = '', athleteOpts = {}) {
    const clean = normalizeSportsAvatarConfig(avatarConfig);
    const showNameTag = Boolean(athleteOpts && athleteOpts.showNameTag === true && displayName);
    if (typeof createActivePlayerAvatar === 'function') {
        const built = createActivePlayerAvatar(T, {
            avatarConfig: clean,
            displayName: displayName || 'Friend',
            scale: 1.0,
            showNameTag
        });
        if (built && built.group) {
            if (showNameTag && athleteOpts && athleteOpts.compactRemoteTag && built.nameTag) {
                if (built.nameTag.position) built.nameTag.position.y = (Number(built.nameTag.position.y) || 2.15) + 0.35;
                if (built.nameTag.scale && typeof built.nameTag.scale.multiplyScalar === 'function') {
                    built.nameTag.scale.multiplyScalar(0.76);
                }
            }
            if (Array.isArray(trackedAvatarNodes) && built.avatarParts) trackedAvatarNodes.push(built.avatarParts);
            built.group.userData = built.group.userData || {};
            built.group.userData.appliedAvatarConfig = { ...built.avatarConfig };
            built.group.userData.displayName = built.displayName || displayName || 'Friend';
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
            const built = buildFn(T, clean, { scale: 1.15 });
            const root = (built && built.root) || built;
            if (root) {
                if (!root.userData) root.userData = {};
                root.userData.appliedAvatarConfig = { ...clean };
                if (Array.isArray(trackedAvatarNodes)) trackedAvatarNodes.push(root);
                return root;
            }
        } catch (_err) {}
    }
    const fallback = buildStylizedAthlete(
        T,
        resolveAvatarHex(clean, 0xEA580C),
        resolveSkinHex(clean, 0xD99B6C),
        trackGeo,
        trackMat,
        resolveHairHex(clean, 0x3B2314)
    );
    if (!fallback.userData) fallback.userData = {};
    fallback.userData.appliedAvatarConfig = { ...clean };
    return fallback;
}

/**
 * Pure + WebGL 3D engine for all 3 Sports Fest Stadium arcade events.
 * Supports injected THREE for headless Node VM verification as well as live browsers.
 */
export function createSportsFestEngine(options = {}) {
    const T = options.THREE || (typeof window !== 'undefined' && window.THREE) || DEFAULT_THREE;
    const sportMeta = getSportMeta(options.sportSlug);
    const sportSlug = sportMeta.slug;
    const graphicsMode = options.graphicsMode === 'eco' ? 'eco' : 'standard';
    const audioEnabled = !options.muted;
    const playerAvatarConfig = normalizeSportsAvatarConfig(options.avatar || options.avatarConfig || null);
    const playerDisplayName = String(options.displayName || 'Friend').slice(0, 24);
    let cameraRig = null;
    let lightingHandle = null;
    const moveScratch = { x: 0, z: 0, dx: 0, dz: 0 };
    const playerHex = resolveAvatarHex(playerAvatarConfig, 0xEA580C);
    const trackedAvatarNodes = [];

    const geometries = [];
    const materials = [];
    const trackGeo = (g) => { if (g) geometries.push(g); return g; };
    const trackMat = (m) => { if (m) materials.push(m); return m; };

    let scene = null;
    let camera = null;
    let renderer = null;
    let horizon = null;
    let rafId = null;
    let lastFrameMs = 0;

    // Shared pre-allocated dummy for InstancedMesh setup (zero per-frame allocations)
    const setupDummy = typeof T.Object3D === 'function' ? new T.Object3D() : null;

    // Sport-specific scene mesh references
    let playerMesh = null;
    let partnerMesh = null;
    let ballMesh = null;
    let landingRingMesh = null;
    let aimArrowMesh = null;
    let kitchenRimMesh = null;
    let paddleMesh = null;
    let racketMesh = null;
    let sparkleMeshes = [];
    let hurdleMeshes = [];
    let turboPadMeshes = [];
    let handoffMeshes = [];
    let finishGateMesh = null;
    const remotePeers = new Map(); // actorKey -> { group, x, z, targetX, targetZ, team, displayName, swingTimer }
    let liveMultiMode = Boolean(options.liveMultiplayer);
    let selfTeam = options.team === 'wave' ? 'wave' : 'sun';
    let lastPosEmitMs = 0;

    // Deterministic simulation state
    const state = {
        sportSlug,
        running: false,
        disposed: false,
        completed: false,
        elapsedMs: 0,
        score: 0,
        streak: 0,
        maxStreak: 0,
        statusPrompt: sportMeta.controlsHint,
        feedbackBanner: '',
        feedbackTimer: 0,
        liveMultiplayer: liveMultiMode,
        selfTeam,
        input: {
            left: false,
            right: false,
            up: false,
            down: false,
            joyX: 0,
            joyY: 0,
            actionQueued: false,
            shotKind: 'drive'
        },
        // Penalty Kick state
        pk: {
            kicksTaken: 0,
            kicksTotal: 10,
            goalsScored: 0,
            aimX: 0, // -2.8 .. 2.8
            powerPhase: 0,
            power: 0.72,
            phase: 'aiming', // 'aiming' | 'flight' | 'reset'
            phaseTimer: 0,
            ballX: 0,
            ballY: 0.24,
            ballZ: 6.2,
            ballVx: 0,
            ballVy: 0,
            ballVz: 0,
            ballCurveX: 0,
            keeperX: 0,
            keeperDir: 1,
            keeperTargetX: 0,
            keeperDiveTilt: 0,
            shotOutcome: null,
            remoteFlight: false
        },
        // 3v3 Crew Showdown state (used when penalty-kick runs live showdown_3v3)
        showdown: {
            active: false,
            status: 'waiting',
            isMyTurn: false,
            awaitingServerTurn: false,
            activeActorKey: null,
            activeTeam: null,
            activeDisplayName: '',
            turnIndex: 0,
            totalTurns: 12,
            turnDeadlineAt: null,
            teamScores: { sun: 0, wave: 0 },
            winnerTeam: null
        },
        // Volley Rally state
        vr: {
            lives: 3,
            rallies: 0,
            playerX: 0,
            playerZ: 4.5,
            partnerX: 0,
            partnerZ: -4.5,
            ballX: 0,
            ballY: 2.2,
            ballZ: -3.5,
            startX: 0,
            startZ: -3.5,
            targetX: 0,
            targetZ: 4.2,
            flightT: 0,
            flightDur: 1.55,
            direction: 'to_player', // 'to_player' | 'to_partner'
            peakY: 4.6,
            canHit: false,
            touchCount: 1,
            touchLabel: 'Bump',
            teamScores: { sun: 0, wave: 0 },
            variant: options.variant === 'vs' ? 'vs' : 'coop',
            modeLabel: options.mode || 'solo',
            activeShotId: ''
        },
        // Coastal Pickleball state
        pb: {
            playerScore: 0,
            opponentScore: 0,
            winPoints: 7,
            rallies: 0,
            kitchenFaults: 0,
            inKitchen: false,
            kitchenZLimit: 2.15,
            playerX: 0,
            playerZ: 4.8,
            opponentX: 0,
            opponentZ: -4.8,
            ballX: 0,
            ballY: 1.4,
            ballZ: -4.2,
            startX: 0,
            startZ: -4.2,
            targetX: 0,
            targetZ: 4.1,
            flightT: 0,
            flightDur: 1.35,
            bounceT: 0.72,
            ballBounced: false,
            direction: 'to_player', // 'to_player' | 'to_opponent'
            peakY: 2.85,
            canHit: false,
            swingAnimTimer: 0,
            activeShotId: '',
            modeLabel: options.mode || 'solo'
        },
        // Beach Tennis state (zero-bounce coastal sand court)
        bt: {
            playerScore: 0,
            opponentScore: 0,
            winPoints: 7,
            rallies: 0,
            sandAces: 0,
            playerX: 0,
            playerZ: 5.4,
            opponentX: 0,
            opponentZ: -5.4,
            ballX: 0,
            ballY: 2.2,
            ballZ: -4.8,
            startX: 0,
            startZ: -4.8,
            targetX: 0,
            targetZ: 4.9,
            flightT: 0,
            flightDur: 1.38,
            direction: 'to_player', // 'to_player' | 'to_opponent'
            peakY: 4.3,
            canHit: false,
            swingAnimTimer: 0,
            activeShotId: '',
            modeLabel: options.mode || 'solo'
        },
        // Sprint Relay state
        sr: {
            distance: 0,
            totalDistance: 210,
            lane: 0, // -1, 0, 1
            laneX: 0,
            playerY: 0,
            playerVy: 0,
            speed: 9.2,
            boostTimer: 0,
            stumbleTimer: 0,
            hurdlesCleared: 0,
            handoffsDone: 0,
            hurdles: [],
            turboPads: [],
            handoffs: [
                { z: 70, done: false },
                { z: 140, done: false }
            ]
        }
    };

    // Build deterministic Sprint Relay course obstacles (spaced so a normal run is ~16–26s, safely >= 10000ms)
    if (sportSlug === 'sprint-relay') {
        const hurdlePattern = [-1, 0, 1, 0, -1, 1, 0, -1, 1, 0, -1, 1];
        for (let i = 0; i < hurdlePattern.length; i += 1) {
            state.sr.hurdles.push({
                id: i,
                dist: 18 + i * 16,
                lane: hurdlePattern[i],
                cleared: false,
                hit: false
            });
        }
        const turboPattern = [1, -1, 0, 1, -1, 0];
        for (let i = 0; i < turboPattern.length; i += 1) {
            state.sr.turboPads.push({
                id: i,
                dist: 26 + i * 30,
                lane: turboPattern[i],
                used: false
            });
        }
    }

    function setFeedback(text, duration = 1.45) {
        state.feedbackBanner = String(text || '');
        state.feedbackTimer = duration;
    }

    function triggerSparkleBurst(cx, cy, cz) {
        for (let i = 0; i < sparkleMeshes.length; i += 1) {
            const sp = sparkleMeshes[i];
            sp.mesh.visible = true;
            sp.mesh.position.set(cx, cy, cz);
            const ang = (i / sparkleMeshes.length) * Math.PI * 2;
            sp.vx = Math.cos(ang) * (2.2 + (i % 3) * 0.8);
            sp.vy = 2.6 + (i % 4) * 0.7;
            sp.vz = Math.sin(ang) * (1.8 + (i % 2) * 0.7);
            sp.life = 0.75;
        }
    }

    function buildStadiumInstancedProps(sc) {
        if (!setupDummy || typeof T.InstancedMesh !== 'function') return;
        // 4 Stadium Floodlight Poles + Glowing Lamps (InstancedMesh)
        const poleGeo = trackGeo(new T.CylinderGeometry(0.16, 0.24, 10.5, 6));
        const poleMat = trackMat(new T.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }));
        const poleInst = new T.InstancedMesh(poleGeo, poleMat, 4);

        const lampGeo = trackGeo(new T.BoxGeometry(1.4, 0.45, 0.45));
        const lampMat = trackMat(new T.MeshStandardMaterial({ color: 0xFFFBEB, emissive: 0xFDE047, emissiveIntensity: 1.1 }));
        const lampInst = new T.InstancedMesh(lampGeo, lampMat, 4);

        const poleCoords = [[-11, -12], [11, -12], [-11, 10], [11, 10]];
        for (let i = 0; i < poleCoords.length; i += 1) {
            const [px, pz] = poleCoords[i];
            setupDummy.position.set(px, 5.25, pz);
            setupDummy.rotation.set(0, 0, 0);
            setupDummy.scale.set(1, 1, 1);
            setupDummy.updateMatrix();
            poleInst.setMatrixAt(i, setupDummy.matrix);

            setupDummy.position.set(px, 10.5, pz);
            setupDummy.rotation.set(0.25, px < 0 ? 0.55 : -0.55, 0);
            setupDummy.updateMatrix();
            lampInst.setMatrixAt(i, setupDummy.matrix);
        }
        if (poleInst.instanceMatrix) poleInst.instanceMatrix.needsUpdate = true;
        if (lampInst.instanceMatrix) lampInst.instanceMatrix.needsUpdate = true;
        sc.add(poleInst, lampInst);

        // 12 Stadium Flags / Cones (InstancedMesh)
        const coneGeo = trackGeo(new T.ConeGeometry(0.28, 0.75, 6));
        const coneMat = trackMat(new T.MeshStandardMaterial({ color: 0xEA580C, roughness: 0.55 }));
        const coneInst = new T.InstancedMesh(coneGeo, coneMat, 12);
        for (let i = 0; i < 12; i += 1) {
            const side = i % 2 === 0 ? -7.8 : 7.8;
            const zPos = -10 + Math.floor(i / 2) * 3.8;
            setupDummy.position.set(side, 0.38, zPos);
            setupDummy.rotation.set(0, 0, 0);
            setupDummy.scale.set(1, 1, 1);
            setupDummy.updateMatrix();
            coneInst.setMatrixAt(i, setupDummy.matrix);
        }
        if (coneInst.instanceMatrix) coneInst.instanceMatrix.needsUpdate = true;
        sc.add(coneInst);
    }

    function initScene(canvasHost) {
        if (!canvasHost || !T || typeof T.Scene !== 'function' || typeof T.WebGLRenderer !== 'function') {
            return false;
        }
        scene = new T.Scene();
        if (typeof T.Color === 'function') {
            scene.background = new T.Color(sportSlug === 'penalty-kick' ? 0x0C4A6E : 0x0284C7);
        }
        if (typeof T.FogExp2 === 'function') {
            scene.fog = new T.FogExp2(0x38BDF8, 0.0085);
        }

        const w = Math.max(320, Number(canvasHost.clientWidth) || (typeof window !== 'undefined' ? window.innerWidth : 640) || 640);
        const h = Math.max(240, Number(canvasHost.clientHeight) || (typeof window !== 'undefined' ? window.innerHeight : 480) || 480);
        camState.aspect = w / Math.max(1, h);
        camera = new T.PerspectiveCamera(54, camState.aspect, 0.2, 420);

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
                hemiSky: 0xFFFBEB,
                hemiGround: 0x0F172A,
                hemiIntensity: 1.12,
                sunHex: 0xFEF3C7,
                sunIntensity: 1.45,
                fogHex: 0x38BDF8,
                fogDensity: 0.0068,
                exposure: 1.12
            });
        } else {
            if (typeof T.HemisphereLight === 'function') scene.add(new T.HemisphereLight(0xFFFBEB, 0x0F172A, 1.15));
            if (typeof T.DirectionalLight === 'function') {
                const sun = new T.DirectionalLight(0xFEF3C7, 1.2);
                sun.position.set(16, 28, 18);
                scene.add(sun);
            }
        }

        // Main-Map Camera Rig (smooth drag-orbit, pinch/wheel zoom & recenter while preserving sport aim controls)
        const _createRig = typeof createMainMapCameraRig === 'function'
            ? createMainMapCameraRig
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createMainMapCameraRig);
        if (typeof _createRig === 'function') {
            cameraRig = _createRig({
                canvas: renderer ? renderer.domElement : null,
                azimuth: 0,
                elevation: sportSlug === 'penalty-kick' ? 0.28 : 0.42,
                radius: sportSlug === 'penalty-kick' ? 14.0 : 13.5,
                minRadius: 7.0,
                maxRadius: 26.0,
                lookY: 1.0,
                camHeightOffset: 0.35
            });
        }

        try {
            horizon = buildScenicHorizonBackdrop(T, scene, {
                islandRadius: 34,
                oceanY: -1.45,
                ecoGraphics: graphicsMode === 'eco',
                seed: 19101
            });
        } catch (_err) {
            horizon = null;
        }

        buildStadiumInstancedProps(scene);

        // Pre-allocate 8 sparkle celebration particles (zero per-frame allocations)
        sparkleMeshes = [];
        const spGeo = trackGeo(new T.OctahedronGeometry(0.16, 0));
        const spMat = trackMat(new T.MeshBasicMaterial({ color: 0xFDE047 }));
        for (let i = 0; i < 8; i += 1) {
            const m = new T.Mesh(spGeo, spMat);
            m.visible = false;
            scene.add(m);
            sparkleMeshes.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0 });
        }

        if (sportSlug === 'penalty-kick') {
            buildPenaltyKickScene();
        } else if (sportSlug === 'volley-rally') {
            buildVolleyRallyScene();
        } else if (sportSlug === 'pickleball') {
            buildPickleballScene();
        } else if (sportSlug === 'beach-tennis') {
            buildBeachTennisScene();
        } else {
            buildSprintRelayScene();
        }
        applyCameraFraming();

        return true;
    }

    let paused = false;
    const camState = {
        zoomScale: 1.0,
        aspect: 1.33
    };

    function applyCameraFraming() {
        if (!camera) return;
        const aspect = Math.max(0.38, camState.aspect || 1.33);
        const isPortrait = aspect < 0.85;
        const zScale = Math.max(0.60, Math.min(1.85, Number(camState.zoomScale) || 1.0));
        camState.zoomScale = Math.round(zScale * 100) / 100;
        camera.aspect = aspect;
        if (sportSlug === 'penalty-kick') {
            // Aspect-aware horizontal frustum fit so goal (6.4m + dive margin) & foreground striker/ball frame cleanly
            const vFov = isPortrait
                ? Math.min(64, Math.max(58.5, 58.5 + (0.85 - aspect) * 5.2))
                : 52;
            camera.fov = vFov;
            const tanHalfV = Math.tan((vFov * Math.PI / 180) * 0.5);
            const lookX = 0;
            const lookY = isPortrait ? 0.92 : 0.98;
            const lookZ = isPortrait ? 0.15 : -0.8;
            const baseX = 0;
            const baseY = isPortrait ? 5.05 : 4.45;
            const reqDistToGoal = isPortrait ? (5.25 / Math.max(0.22, tanHalfV * aspect)) : 19.4;
            const baseZ = isPortrait ? Math.max(13.6, Math.min(15.2, -6.2 + reqDistToGoal)) : 13.0;
            camera.position.set(
                lookX + (baseX - lookX) * zScale,
                lookY + (baseY - lookY) * (0.72 + 0.28 * zScale),
                lookZ + (baseZ - lookZ) * zScale
            );
            if (typeof camera.lookAt === 'function') camera.lookAt(lookX, lookY, lookZ);
        } else if (sportSlug === 'volley-rally' || sportSlug === 'pickleball' || sportSlug === 'beach-tennis') {
            const isBt = sportSlug === 'beach-tennis';
            const vFov = isPortrait ? Math.min(66, 54 + (0.85 - aspect) * 28) : 52;
            camera.fov = vFov;
            const tanHalfV = Math.tan((vFov * Math.PI / 180) * 0.5);
            const sideSign = (liveMultiMode && selfTeam === 'wave') ? -1 : 1;
            const lookX = 0;
            const lookY = isBt ? 1.15 : 1.0;
            const lookZ = (isBt ? 0.55 : 0.45) * sideSign;
            const baseY = isPortrait ? (isBt ? 8.6 : 8.2) : (isBt ? 7.6 : 7.2);
            const reqZ = isPortrait ? ((isBt ? 6.35 : 5.8) / Math.max(0.24, tanHalfV * aspect)) : (isBt ? 14.2 : 13.0);
            const baseZ = (isPortrait ? Math.max(isBt ? 14.4 : 13.6, Math.min(isBt ? 17.6 : 16.6, reqZ)) : (isBt ? 14.2 : 13.0)) * sideSign;
            camera.position.set(
                0,
                lookY + (baseY - lookY) * (0.72 + 0.28 * zScale),
                lookZ + (baseZ - lookZ) * zScale
            );
            if (typeof camera.lookAt === 'function') camera.lookAt(lookX, lookY, lookZ);
        } else {
            const vFov = isPortrait ? Math.min(65, 54 + (0.85 - aspect) * 24) : 54;
            camera.fov = vFov;
            const sr = state.sr;
            const baseY = (isPortrait ? 5.5 : 4.8) * (0.74 + 0.26 * zScale);
            const baseZ = (isPortrait ? 9.2 : 7.8) * zScale;
            camera.position.set(sr.laneX * 0.45, baseY + sr.playerY * 0.35, -sr.distance + baseZ);
            if (typeof camera.lookAt === 'function') {
                camera.lookAt(sr.laneX * 0.35, 1.05, -sr.distance - 10);
            }
        }
        if (typeof camera.updateProjectionMatrix === 'function') camera.updateProjectionMatrix();
    }

    function setZoomScale(nextScale) {
        const clamped = Math.max(0.60, Math.min(1.85, Number(nextScale) || 1.0));
        camState.zoomScale = Math.round(clamped * 100) / 100;
        if (cameraRig) {
            cameraRig.state.targetRadius = Math.max(cameraRig.state.minRadius, Math.min(cameraRig.state.maxRadius, cameraRig.state.defaultRadius * camState.zoomScale));
            cameraRig.state.radius = cameraRig.state.targetRadius;
        }
        applyCameraFraming();
        return camState.zoomScale;
    }

    function adjustZoom(delta) {
        return setZoomScale(camState.zoomScale + (Number(delta) || 0));
    }

    function resetCamera() {
        if (cameraRig) {
            cameraRig.recenter(null, { immediate: true });
        }
        return setZoomScale(1.0);
    }

    function setPaused(flag) {
        paused = Boolean(flag);
        if (!paused) {
            lastFrameMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        }
    }

    function buildPenaltyKickScene() {
        camera.position.set(0, 3.8, 12.2);
        if (typeof camera.lookAt === 'function') camera.lookAt(0, 1.35, -6.5);

        // Coastal Futsal Turf Pitch
        const pitch = new T.Mesh(
            trackGeo(new T.BoxGeometry(16, 0.4, 24)),
            trackMat(new T.MeshStandardMaterial({ color: 0x15803D, roughness: 0.85 }))
        );
        pitch.position.set(0, -0.2, 0);
        scene.add(pitch);

        // Penalty box chalk line
        const boxLine = new T.Mesh(
            trackGeo(new T.BoxGeometry(9.6, 0.03, 0.14)),
            trackMat(new T.MeshBasicMaterial({ color: 0xF8FAFC }))
        );
        boxLine.position.set(0, 0.02, 2.2);
        scene.add(boxLine);

        // Futsal Goal Frame (width 6.4m, height 2.7m at z = -6.2)
        const postMat = trackMat(new T.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.35 }));
        const leftPost = new T.Mesh(trackGeo(new T.CylinderGeometry(0.11, 0.11, 2.7, 8)), postMat);
        leftPost.position.set(-3.2, 1.35, -6.2);
        const rightPost = new T.Mesh(trackGeo(new T.CylinderGeometry(0.11, 0.11, 2.7, 8)), postMat);
        rightPost.position.set(3.2, 1.35, -6.2);
        const crossbar = new T.Mesh(trackGeo(new T.CylinderGeometry(0.11, 0.11, 6.5, 8)), postMat);
        crossbar.rotation.z = Math.PI / 2;
        crossbar.position.set(0, 2.7, -6.2);
        const netBack = new T.Mesh(
            trackGeo(new T.BoxGeometry(6.3, 2.65, 0.12)),
            trackMat(new T.MeshStandardMaterial({ color: 0xE2E8F0, transparent: true, opacity: 0.32 }))
        );
        netBack.position.set(0, 1.32, -7.4);
        scene.add(leftPost, rightPost, crossbar, netBack);

        // Top-Bin Golden Target Rings
        const binMat = trackMat(new T.MeshBasicMaterial({ color: 0xFDE047, transparent: true, opacity: 0.72 }));
        const binGeo = trackGeo(new T.TorusGeometry(0.52, 0.06, 8, 18));
        const leftBin = new T.Mesh(binGeo, binMat);
        leftBin.position.set(-2.35, 2.05, -6.15);
        const rightBin = new T.Mesh(binGeo, binMat);
        rightBin.position.set(2.35, 2.05, -6.15);
        scene.add(leftBin, rightBin);

        // Animated Low-Poly Goalkeeper
        partnerMesh = buildStylizedAthlete(T, 0x0284C7, 0xD99B6C, trackGeo, trackMat);
        partnerMesh.position.set(0, 0, -5.65);
        scene.add(partnerMesh);

        // Striker Player Avatar behind the ball (carries custom avatar look!)
        playerMesh = buildCustomPlayerAthlete(T, playerAvatarConfig, trackGeo, trackMat, trackedAvatarNodes, playerDisplayName);
        playerMesh.position.set(-0.85, 0, 7.6);
        playerMesh.rotation.y = Math.PI;
        scene.add(playerMesh);

        // Futsal Ball
        ballMesh = new T.Mesh(
            trackGeo(new T.SphereGeometry(0.26, 12, 10)),
            trackMat(new T.MeshStandardMaterial({ color: 0xFFFBEB, roughness: 0.35 }))
        );
        ballMesh.position.set(0, 0.26, 6.2);
        scene.add(ballMesh);

        // Aim Sight Marker on goal plane
        aimArrowMesh = new T.Mesh(
            trackGeo(new T.RingGeometry(0.24, 0.38, 16)),
            trackMat(new T.MeshBasicMaterial({ color: 0xF97316, side: T.DoubleSide || 2 }))
        );
        aimArrowMesh.position.set(0, 1.35, -6.05);
        scene.add(aimArrowMesh);
    }

    function buildVolleyRallyScene() {
        camera.position.set(0, 6.8, 12.6);
        if (typeof camera.lookAt === 'function') camera.lookAt(0, 1.2, 0);

        // Golden Sand Beach Court
        const sand = new T.Mesh(
            trackGeo(new T.BoxGeometry(14, 0.45, 20)),
            trackMat(new T.MeshStandardMaterial({ color: 0xFCD34D, roughness: 0.92 }))
        );
        sand.position.set(0, -0.22, 0);
        scene.add(sand);

        // Stretched Beach Net across z = 0
        const postMat = trackMat(new T.MeshStandardMaterial({ color: 0x78350F, roughness: 0.85 }));
        const pL = new T.Mesh(trackGeo(new T.CylinderGeometry(0.11, 0.13, 3.1, 8)), postMat);
        pL.position.set(-5.6, 1.55, 0);
        const pR = new T.Mesh(trackGeo(new T.CylinderGeometry(0.11, 0.13, 3.1, 8)), postMat);
        pR.position.set(5.6, 1.55, 0);
        const netMesh = new T.Mesh(
            trackGeo(new T.BoxGeometry(11.1, 1.25, 0.08)),
            trackMat(new T.MeshStandardMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.58 }))
        );
        netMesh.position.set(0, 2.15, 0);
        scene.add(pL, pR, netMesh);

        // Glowing Sand Landing Ring
        landingRingMesh = new T.Mesh(
            trackGeo(new T.RingGeometry(0.75, 1.15, 24)),
            trackMat(new T.MeshBasicMaterial({ color: 0xF97316, transparent: true, opacity: 0.88, side: T.DoubleSide || 2 }))
        );
        landingRingMesh.rotation.x = -Math.PI / 2;
        landingRingMesh.position.set(0, 0.06, 4.2);
        scene.add(landingRingMesh);

        // Player & Seaside Partner Avatars (carries custom avatar look!)
        playerMesh = buildCustomPlayerAthlete(T, playerAvatarConfig, trackGeo, trackMat, trackedAvatarNodes, playerDisplayName);
        playerMesh.position.set(0, 0, 4.5);
        playerMesh.rotation.y = Math.PI;
        scene.add(playerMesh);

        partnerMesh = buildStylizedAthlete(T, 0x0EA5E9, 0xF1C29B, trackGeo, trackMat);
        partnerMesh.position.set(0, 0, -4.5);
        scene.add(partnerMesh);

        // Beach Volleyball
        ballMesh = new T.Mesh(
            trackGeo(new T.SphereGeometry(0.32, 12, 10)),
            trackMat(new T.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xF59E0B, emissiveIntensity: 0.2, roughness: 0.4 }))
        );
        ballMesh.position.set(0, 2.2, -3.5);
        scene.add(ballMesh);
    }

    function buildPickleballScene() {
        camera.position.set(0, 7.2, 13.2);
        if (typeof camera.lookAt === 'function') camera.lookAt(0, 1.0, 0.4);

        // Warm Coastal Sand Apron
        const apron = new T.Mesh(
            trackGeo(new T.BoxGeometry(16.5, 0.44, 22.5)),
            trackMat(new T.MeshStandardMaterial({ color: 0xFDE68A, roughness: 0.92 }))
        );
        apron.position.set(0, -0.24, 0);
        scene.add(apron);

        // Sunlit Teal Pickleball Playing Surface (9.2m x 14.8m)
        const court = new T.Mesh(
            trackGeo(new T.BoxGeometry(9.2, 0.08, 14.8)),
            trackMat(new T.MeshStandardMaterial({ color: 0x0F766E, roughness: 0.72 }))
        );
        court.position.set(0, -0.01, 0);
        scene.add(court);

        // Distinctly Shaded 7-Foot Non-Volley Zones ("The Kitchen") on both sides of the net
        const kitchenMat = trackMat(new T.MeshStandardMaterial({ color: 0x14B8A6, emissive: 0x0D9488, emissiveIntensity: 0.18, roughness: 0.65 }));
        const kitchenNear = new T.Mesh(trackGeo(new T.BoxGeometry(9.0, 0.04, 2.15)), kitchenMat);
        kitchenNear.position.set(0, 0.03, 1.075);
        const kitchenFar = new T.Mesh(trackGeo(new T.BoxGeometry(9.0, 0.04, 2.15)), kitchenMat);
        kitchenFar.position.set(0, 0.03, -1.075);
        scene.add(kitchenNear, kitchenFar);

        // Amber Warning Rim around Player Kitchen Zone (glows when player steps inside Kitchen)
        kitchenRimMesh = new T.Mesh(
            trackGeo(new T.BoxGeometry(9.12, 0.06, 0.18)),
            trackMat(new T.MeshBasicMaterial({ color: 0xF59E0B, transparent: true, opacity: 0.45 }))
        );
        kitchenRimMesh.position.set(0, 0.055, 2.15);
        scene.add(kitchenRimMesh);

        // Crisp White Court Boundary & Service Lines
        const lineMat = trackMat(new T.MeshBasicMaterial({ color: 0xFFFFFF }));
        const lineGeoSide = trackGeo(new T.BoxGeometry(0.11, 0.03, 14.8));
        const lineGeoBase = trackGeo(new T.BoxGeometry(9.2, 0.03, 0.11));
        const lineGeoCenter = trackGeo(new T.BoxGeometry(0.09, 0.03, 5.25));
        const sideL = new T.Mesh(lineGeoSide, lineMat); sideL.position.set(-4.6, 0.05, 0);
        const sideR = new T.Mesh(lineGeoSide, lineMat); sideR.position.set(4.6, 0.05, 0);
        const baseN = new T.Mesh(lineGeoBase, lineMat); baseN.position.set(0, 0.05, 7.4);
        const baseF = new T.Mesh(lineGeoBase, lineMat); baseF.position.set(0, 0.05, -7.4);
        const kitchenLineN = new T.Mesh(lineGeoBase, lineMat); kitchenLineN.position.set(0, 0.05, 2.15);
        const kitchenLineF = new T.Mesh(lineGeoBase, lineMat); kitchenLineF.position.set(0, 0.05, -2.15);
        const centerN = new T.Mesh(lineGeoCenter, lineMat); centerN.position.set(0, 0.05, 4.78);
        const centerF = new T.Mesh(lineGeoCenter, lineMat); centerF.position.set(0, 0.05, -4.78);
        scene.add(sideL, sideR, baseN, baseF, kitchenLineN, kitchenLineF, centerN, centerF);

        // Central Mesh Pickleball Net across z = 0
        const postMat = trackMat(new T.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.6 }));
        const pL = new T.Mesh(trackGeo(new T.CylinderGeometry(0.09, 0.1, 1.35, 8)), postMat);
        pL.position.set(-4.85, 0.68, 0);
        const pR = new T.Mesh(trackGeo(new T.CylinderGeometry(0.09, 0.1, 1.35, 8)), postMat);
        pR.position.set(4.85, 0.68, 0);
        const netMesh = new T.Mesh(
            trackGeo(new T.BoxGeometry(9.6, 0.92, 0.06)),
            trackMat(new T.MeshStandardMaterial({ color: 0x0F172A, transparent: true, opacity: 0.45 }))
        );
        netMesh.position.set(0, 0.62, 0);
        const netTape = new T.Mesh(
            trackGeo(new T.BoxGeometry(9.65, 0.1, 0.08)),
            trackMat(new T.MeshBasicMaterial({ color: 0xFFFFFF }))
        );
        netTape.position.set(0, 1.1, 0);
        scene.add(pL, pR, netMesh, netTape);

        // Coastal Shoreline Palms (InstancedMesh for mobile 60 FPS)
        if (setupDummy && typeof T.InstancedMesh === 'function') {
            const trunkGeo = trackGeo(new T.CylinderGeometry(0.14, 0.22, 4.2, 6));
            const trunkMat = trackMat(new T.MeshStandardMaterial({ color: 0x92400E, roughness: 0.85 }));
            const crownGeo = trackGeo(new T.ConeGeometry(1.55, 1.35, 7));
            const crownMat = trackMat(new T.MeshStandardMaterial({ color: 0x15803D, roughness: 0.72 }));
            const palmCoords = [[-7.2, -9.2], [7.2, -9.2], [-7.5, 0], [7.5, 0], [-7.2, 8.8], [7.2, 8.8]];
            const trunks = new T.InstancedMesh(trunkGeo, trunkMat, palmCoords.length);
            const crowns = new T.InstancedMesh(crownGeo, crownMat, palmCoords.length);
            for (let i = 0; i < palmCoords.length; i += 1) {
                const [px, pz] = palmCoords[i];
                setupDummy.position.set(px, 2.0, pz);
                setupDummy.rotation.set(0, 0, px < 0 ? 0.08 : -0.08);
                setupDummy.scale.set(1, 1, 1);
                setupDummy.updateMatrix();
                trunks.setMatrixAt(i, setupDummy.matrix);
                setupDummy.position.set(px + (px < 0 ? -0.15 : 0.15), 4.3, pz);
                setupDummy.rotation.set(0, i * 0.7, 0);
                setupDummy.updateMatrix();
                crowns.setMatrixAt(i, setupDummy.matrix);
            }
            if (trunks.instanceMatrix) trunks.instanceMatrix.needsUpdate = true;
            if (crowns.instanceMatrix) crowns.instanceMatrix.needsUpdate = true;
            scene.add(trunks, crowns);
        }

        // Glowing Target Landing Ring
        landingRingMesh = new T.Mesh(
            trackGeo(new T.RingGeometry(0.58, 0.92, 24)),
            trackMat(new T.MeshBasicMaterial({ color: 0xF59E0B, transparent: true, opacity: 0.9, side: T.DoubleSide || 2 }))
        );
        landingRingMesh.rotation.x = -Math.PI / 2;
        landingRingMesh.position.set(0, 0.07, 4.1);
        scene.add(landingRingMesh);

        // Local Player Custom Avatar + Paddle
        playerMesh = buildCustomPlayerAthlete(T, playerAvatarConfig, trackGeo, trackMat, trackedAvatarNodes, playerDisplayName);
        playerMesh.position.set(0, 0, 4.8);
        playerMesh.rotation.y = Math.PI;
        paddleMesh = new T.Mesh(
            trackGeo(new T.BoxGeometry(0.32, 0.44, 0.06)),
            trackMat(new T.MeshStandardMaterial({ color: 0xEA580C, roughness: 0.4 }))
        );
        paddleMesh.position.set(0.42, 0.95, -0.22);
        playerMesh.add(paddleMesh);
        scene.add(playerMesh);

        // Solo Practice Bot (hidden when live WS opponents join)
        partnerMesh = buildStylizedAthlete(T, 0x0284C7, 0xF1C29B, trackGeo, trackMat);
        partnerMesh.position.set(0, 0, -4.8);
        scene.add(partnerMesh);

        // Perforated Neon Wiffle Pickleball
        ballMesh = new T.Mesh(
            trackGeo(new T.SphereGeometry(0.22, 12, 10)),
            trackMat(new T.MeshStandardMaterial({ color: 0xD9F99D, emissive: 0x84CC16, emissiveIntensity: 0.35, roughness: 0.35 }))
        );
        ballMesh.position.set(0, 1.4, -4.2);
        scene.add(ballMesh);
    }

    function buildBeachTennisScene() {
        camera.position.set(0, 7.6, 14.2);
        if (typeof camera.lookAt === 'function') camera.lookAt(0, 1.15, 0.55);

        // Warm Sunlit Shoreline Sand Apron
        const apron = new T.Mesh(
            trackGeo(new T.BoxGeometry(19.0, 0.46, 25.0)),
            trackMat(new T.MeshStandardMaterial({ color: 0xFEF3C7, roughness: 0.94 }))
        );
        apron.position.set(0, -0.25, 0);
        scene.add(apron);

        // Larger Groomed Warm Coastal Sand Court (10.2m x 16.4m)
        const sandCourt = new T.Mesh(
            trackGeo(new T.BoxGeometry(10.2, 0.08, 16.4)),
            trackMat(new T.MeshStandardMaterial({ color: 0xFCD34D, roughness: 0.9 }))
        );
        sandCourt.position.set(0, -0.01, 0);
        scene.add(sandCourt);

        // Vivid Coral Outer Boundary Tape & Bright Cyan Inner Service / Attack Lines
        const coralTapeMat = trackMat(new T.MeshBasicMaterial({ color: 0xFB7185 }));
        const cyanTapeMat = trackMat(new T.MeshBasicMaterial({ color: 0x06B6D4 }));
        const sideGeo = trackGeo(new T.BoxGeometry(0.14, 0.035, 16.4));
        const baseGeo = trackGeo(new T.BoxGeometry(10.2, 0.035, 0.14));
        const attackGeo = trackGeo(new T.BoxGeometry(10.0, 0.03, 0.11));
        const centerGeo = trackGeo(new T.BoxGeometry(0.1, 0.03, 16.2));
        const sL = new T.Mesh(sideGeo, coralTapeMat); sL.position.set(-5.1, 0.055, 0);
        const sR = new T.Mesh(sideGeo, coralTapeMat); sR.position.set(5.1, 0.055, 0);
        const bN = new T.Mesh(baseGeo, coralTapeMat); bN.position.set(0, 0.055, 8.2);
        const bF = new T.Mesh(baseGeo, coralTapeMat); bF.position.set(0, 0.055, -8.2);
        const aN = new T.Mesh(attackGeo, cyanTapeMat); aN.position.set(0, 0.05, 3.0);
        const aF = new T.Mesh(attackGeo, cyanTapeMat); aF.position.set(0, 0.05, -3.0);
        const cLine = new T.Mesh(centerGeo, cyanTapeMat); cLine.position.set(0, 0.048, 0);
        scene.add(sL, sR, bN, bF, aN, aF, cLine);

        // Taller Beach Tennis Center Net (top tape at y = 1.78m across z = 0)
        const postMat = trackMat(new T.MeshStandardMaterial({ color: 0x0E7490, roughness: 0.55 }));
        const pL = new T.Mesh(trackGeo(new T.CylinderGeometry(0.1, 0.12, 2.05, 8)), postMat);
        pL.position.set(-5.45, 1.02, 0);
        const pR = new T.Mesh(trackGeo(new T.CylinderGeometry(0.1, 0.12, 2.05, 8)), postMat);
        pR.position.set(5.45, 1.02, 0);
        const netMesh = new T.Mesh(
            trackGeo(new T.BoxGeometry(10.8, 0.96, 0.07)),
            trackMat(new T.MeshStandardMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.52 }))
        );
        netMesh.position.set(0, 1.32, 0);
        const topTape = new T.Mesh(
            trackGeo(new T.BoxGeometry(10.85, 0.12, 0.09)),
            trackMat(new T.MeshBasicMaterial({ color: 0xFB7185 }))
        );
        topTape.position.set(0, 1.82, 0);
        scene.add(pL, pR, netMesh, topTape);

        // Palm-Fringed Coastal Shoreline Backdrop (InstancedMesh for mobile 60 FPS)
        if (setupDummy && typeof T.InstancedMesh === 'function') {
            const trunkGeo = trackGeo(new T.CylinderGeometry(0.15, 0.24, 4.8, 6));
            const trunkMat = trackMat(new T.MeshStandardMaterial({ color: 0x92400E, roughness: 0.85 }));
            const crownGeo = trackGeo(new T.ConeGeometry(1.75, 1.45, 7));
            const crownMat = trackMat(new T.MeshStandardMaterial({ color: 0x16A34A, roughness: 0.72 }));
            const palmCoords = [[-8.4, -10.5], [8.4, -10.5], [-8.8, -2.5], [8.8, -2.5], [-8.6, 5.5], [8.6, 5.5], [-7.8, 10.2], [7.8, 10.2]];
            const trunks = new T.InstancedMesh(trunkGeo, trunkMat, palmCoords.length);
            const crowns = new T.InstancedMesh(crownGeo, crownMat, palmCoords.length);
            for (let i = 0; i < palmCoords.length; i += 1) {
                const [px, pz] = palmCoords[i];
                setupDummy.position.set(px, 2.3, pz);
                setupDummy.rotation.set(0, 0, px < 0 ? 0.11 : -0.11);
                setupDummy.scale.set(1, 1, 1);
                setupDummy.updateMatrix();
                trunks.setMatrixAt(i, setupDummy.matrix);
                setupDummy.position.set(px + (px < 0 ? -0.22 : 0.22), 4.9, pz);
                setupDummy.rotation.set(0, i * 0.65, 0);
                setupDummy.updateMatrix();
                crowns.setMatrixAt(i, setupDummy.matrix);
            }
            if (trunks.instanceMatrix) trunks.instanceMatrix.needsUpdate = true;
            if (crowns.instanceMatrix) crowns.instanceMatrix.needsUpdate = true;
            scene.add(trunks, crowns);
        }

        // Glowing Cyan-Coral Sand Volley Landing Ring
        landingRingMesh = new T.Mesh(
            trackGeo(new T.RingGeometry(0.66, 1.04, 24)),
            trackMat(new T.MeshBasicMaterial({ color: 0x06B6D4, transparent: true, opacity: 0.92, side: T.DoubleSide || 2 }))
        );
        landingRingMesh.rotation.x = -Math.PI / 2;
        landingRingMesh.position.set(0, 0.08, 4.9);
        scene.add(landingRingMesh);

        // Local Player Custom Avatar + Beach Tennis Racket Carry-Over
        playerMesh = buildCustomPlayerAthlete(T, playerAvatarConfig, trackGeo, trackMat, trackedAvatarNodes, playerDisplayName);
        playerMesh.position.set(0, 0, 5.4);
        playerMesh.rotation.y = Math.PI;
        racketMesh = new T.Group();
        const rHandle = new T.Mesh(
            trackGeo(new T.CylinderGeometry(0.04, 0.045, 0.36, 6)),
            trackMat(new T.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.5 }))
        );
        rHandle.position.y = -0.18;
        const rHead = new T.Mesh(
            trackGeo(new T.CylinderGeometry(0.24, 0.24, 0.05, 10)),
            trackMat(new T.MeshStandardMaterial({ color: 0xFB7185, emissive: 0x06B6D4, emissiveIntensity: 0.2, roughness: 0.38 }))
        );
        rHead.rotation.x = Math.PI / 2;
        rHead.position.y = 0.14;
        racketMesh.add(rHandle, rHead);
        racketMesh.position.set(0.45, 1.02, -0.24);
        playerMesh.add(racketMesh);
        scene.add(playerMesh);

        // Solo Practice Bot (hidden when live WS opponents join)
        partnerMesh = buildStylizedAthlete(T, 0x06B6D4, 0xF1C29B, trackGeo, trackMat);
        partnerMesh.position.set(0, 0, -5.4);
        scene.add(partnerMesh);

        // High-Visibility Neon Tennis Ball
        ballMesh = new T.Mesh(
            trackGeo(new T.SphereGeometry(0.23, 12, 10)),
            trackMat(new T.MeshStandardMaterial({ color: 0xBEF264, emissive: 0x84CC16, emissiveIntensity: 0.42, roughness: 0.32 }))
        );
        ballMesh.position.set(0, 2.2, -4.8);
        scene.add(ballMesh);
    }

    function buildSprintRelayScene() {
        camera.position.set(0, 4.8, 7.6);
        if (typeof camera.lookAt === 'function') camera.lookAt(0, 1.2, -12);

        // 3-Lane Coastal Terracotta Running Track
        const track = new T.Mesh(
            trackGeo(new T.BoxGeometry(9.2, 0.4, 240)),
            trackMat(new T.MeshStandardMaterial({ color: 0xC2410C, roughness: 0.82 }))
        );
        track.position.set(0, -0.2, -108);
        scene.add(track);

        // Crisp White Lane Dividers
        const divMat = trackMat(new T.MeshBasicMaterial({ color: 0xFFF7ED }));
        const divGeo = trackGeo(new T.BoxGeometry(0.12, 0.04, 236));
        const d1 = new T.Mesh(divGeo, divMat);
        d1.position.set(-1.4, 0.02, -108);
        const d2 = new T.Mesh(divGeo, divMat);
        d2.position.set(1.4, 0.02, -108);
        scene.add(d1, d2);

        // Hurdles
        hurdleMeshes = [];
        const hurdleGeo = trackGeo(new T.BoxGeometry(2.1, 0.95, 0.24));
        const hurdleMat = trackMat(new T.MeshStandardMaterial({ color: 0xF8FAFC, emissive: 0xEA580C, emissiveIntensity: 0.22 }));
        for (let i = 0; i < state.sr.hurdles.length; i += 1) {
            const h = state.sr.hurdles[i];
            const m = new T.Mesh(hurdleGeo, hurdleMat);
            m.position.set(h.lane * 2.8, 0.48, -h.dist);
            scene.add(m);
            hurdleMeshes.push(m);
        }

        // Golden Turbo Boost Pads
        turboPadMeshes = [];
        const padGeo = trackGeo(new T.BoxGeometry(2.0, 0.08, 2.4));
        const padMat = trackMat(new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 0.75 }));
        for (let i = 0; i < state.sr.turboPads.length; i += 1) {
            const p = state.sr.turboPads[i];
            const m = new T.Mesh(padGeo, padMat);
            m.position.set(p.lane * 2.8, 0.05, -p.dist);
            scene.add(m);
            turboPadMeshes.push(m);
        }

        // 2 Animated Baton Handoff Zones (70m & 140m)
        handoffMeshes = [];
        for (let i = 0; i < state.sr.handoffs.length; i += 1) {
            const hz = state.sr.handoffs[i].z;
            const zoneStrip = new T.Mesh(
                trackGeo(new T.BoxGeometry(8.6, 0.06, 2.2)),
                trackMat(new T.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0284C7, emissiveIntensity: 0.65 }))
            );
            zoneStrip.position.set(0, 0.04, -hz);
            const teammate = buildStylizedAthlete(T, 0x0284C7, 0xF1C29B, trackGeo, trackMat);
            teammate.position.set(3.2, 0, -hz);
            scene.add(zoneStrip, teammate);
            handoffMeshes.push({ zoneStrip, teammate });
        }

        // Finish Gate Arch at 210m
        finishGateMesh = new T.Mesh(
            trackGeo(new T.BoxGeometry(9.4, 0.7, 0.5)),
            trackMat(new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xEA580C, emissiveIntensity: 0.6 }))
        );
        finishGateMesh.position.set(0, 3.6, -state.sr.totalDistance);
        scene.add(finishGateMesh);

        // Sprinter Avatar (carries custom avatar look!)
        playerMesh = buildCustomPlayerAthlete(T, playerAvatarConfig, trackGeo, trackMat, trackedAvatarNodes, playerDisplayName);
        playerMesh.position.set(0, 0, 0);
        playerMesh.rotation.y = Math.PI;
        scene.add(playerMesh);
    }

    function launchPenaltyKick(aimOverride = null, powerOverride = null, opts = {}) {
        const pk = state.pk;
        const isRemote = Boolean(opts && opts.remote);
        if (!isRemote && state.showdown.active && (!state.showdown.isMyTurn || state.showdown.awaitingServerTurn || state.showdown.status !== 'playing')) {
            return;
        }
        if (pk.phase !== 'aiming' || state.completed) return;
        if (Number.isFinite(aimOverride)) pk.aimX = Math.max(-2.85, Math.min(2.85, aimOverride));
        if (Number.isFinite(powerOverride)) pk.power = Math.max(0.35, Math.min(1.0, powerOverride));

        pk.phase = 'flight';
        pk.phaseTimer = 0;
        pk.remoteFlight = isRemote;
        if (!state.showdown.active) {
            pk.kicksTaken += 1;
        }
        const speedZ = -(15.5 + pk.power * 7.5);
        const flightTime = 12.2 / Math.abs(speedZ);
        pk.ballVx = pk.aimX / flightTime;
        pk.ballVy = 2.6 + pk.power * 2.8;
        pk.ballVz = speedZ;
        pk.ballCurveX = -pk.aimX * 0.14;
        // Keeper reacts with realistic slight delay/offset so skilled corner shots beat them!
        const kickIdx = state.showdown.active ? (state.showdown.turnIndex + 1) : pk.kicksTaken;
        const keeperSkill = 0.52 + ((kickIdx % 10) * 0.03);
        const missOffset = (kickIdx % 2 === 0 ? 1 : -1) * (1.25 - keeperSkill * 0.45);
        pk.keeperTargetX = Math.max(-2.6, Math.min(2.6, pk.aimX * 0.62 + missOffset));
        triggerControlFeedback('dash', audioEnabled);
    }

    function triggerRemotePenaltyShot({ aimX = 0, power = 0.78, scored = false, quality = 'goal', displayName = 'Friend' } = {}) {
        if (sportSlug !== 'penalty-kick') return;
        const pk = state.pk;
        pk.phase = 'aiming';
        pk.ballX = 0;
        pk.ballY = 0.26;
        pk.ballZ = 6.2;
        pk.aimX = Math.max(-2.85, Math.min(2.85, Number(aimX) || 0));
        pk.power = Math.max(0.35, Math.min(1.0, Number(power) || 0.78));
        pk.shotOutcome = { scored: Boolean(scored), quality, displayName };
        launchPenaltyKick(pk.aimX, pk.power, { remote: true });
    }

    function triggerSidelineCheer(team = null) {
        for (const peer of remotePeers.values()) {
            if (!team || peer.team === team) {
                peer.swingTimer = 0.55;
            }
        }
    }

    function setShowdownState(sd, selfActorKey = null) {
        if (!sd) {
            state.showdown.active = false;
            state.showdown.status = 'waiting';
            state.showdown.isMyTurn = false;
            state.showdown.awaitingServerTurn = false;
            return;
        }
        state.showdown.active = true;
        state.showdown.status = sd.winnerTeam ? 'finished' : 'playing';
        state.showdown.activeActorKey = sd.activeActorKey || null;
        state.showdown.activeTeam = sd.activeTeam || null;
        state.showdown.activeDisplayName = sd.activeDisplayName || '';
        state.showdown.turnIndex = Number(sd.turnIndex) || 0;
        state.showdown.totalTurns = Number(sd.totalTurns) || 12;
        state.showdown.turnDeadlineAt = sd.turnDeadlineAt || null;
        if (sd.teamScores) {
            state.showdown.teamScores = {
                sun: Number(sd.teamScores.sun) || 0,
                wave: Number(sd.teamScores.wave) || 0
            };
        }
        state.showdown.winnerTeam = sd.winnerTeam || null;
        state.showdown.isMyTurn = Boolean(selfActorKey && sd.activeActorKey && sd.activeActorKey === selfActorKey && !sd.winnerTeam);
        state.showdown.awaitingServerTurn = false;
    }

    function stepPenaltyKick(dt) {
        const pk = state.pk;
        const sd = state.showdown;
        if (pk.phase === 'aiming') {
            if (!sd.active || sd.isMyTurn) {
                if (state.input.left) pk.aimX = Math.max(-2.8, pk.aimX - dt * 4.4);
                if (state.input.right) pk.aimX = Math.min(2.8, pk.aimX + dt * 4.4);
            }
            pk.powerPhase += dt * 3.1;
            pk.power = 0.42 + (Math.sin(pk.powerPhase) * 0.5 + 0.5) * 0.58;
            pk.keeperX += pk.keeperDir * dt * 2.65;
            if (pk.keeperX > 2.2) { pk.keeperX = 2.2; pk.keeperDir = -1; }
            if (pk.keeperX < -2.2) { pk.keeperX = -2.2; pk.keeperDir = 1; }
            pk.keeperDiveTilt += (0 - pk.keeperDiveTilt) * Math.min(1, dt * 8);

            if (state.input.actionQueued && (!sd.active || (sd.isMyTurn && !sd.awaitingServerTurn && sd.status === 'playing'))) {
                launchPenaltyKick();
            }
            if (sd.active) {
                if (sd.status === 'finished') {
                    const winText = sd.winnerTeam === 'tie' ? '🤝 Draw!' : (sd.winnerTeam === 'sun' ? '☀️ Team Sun Wins!' : '🌊 Team Wave Wins!');
                    state.statusPrompt = `⚔️ 3v3 Final: Sun ${sd.teamScores.sun} – ${sd.teamScores.wave} Wave · ${winText}`;
                } else if (sd.isMyTurn) {
                    const secLeft = sd.turnDeadlineAt ? Math.max(0, Math.ceil((sd.turnDeadlineAt - Date.now()) / 1000)) : 12;
                    state.statusPrompt = `🎯 Your Turn — ${secLeft}s · Aim & Tap SHOOT!`;
                } else {
                    const teamTag = sd.activeTeam === 'wave' ? 'Team Wave' : 'Team Sun';
                    state.statusPrompt = `📣 Watching ${sd.activeDisplayName || 'Teammate'} (${teamTag}) · Tap 📣 to cheer!`;
                }
            } else {
                state.statusPrompt = `Kick ${pk.kicksTaken + 1}/${pk.kicksTotal} · Aim & Tap SHOOT (or Swipe Up)!`;
            }
        } else if (pk.phase === 'flight') {
            pk.phaseTimer += dt;
            pk.ballVx += pk.ballCurveX * dt;
            pk.ballVy -= 6.8 * dt;
            pk.ballX += pk.ballVx * dt;
            pk.ballY = Math.max(0.24, pk.ballY + pk.ballVy * dt);
            pk.ballZ += pk.ballVz * dt;

            // Keeper dives toward target
            pk.keeperX += (pk.keeperTargetX - pk.keeperX) * Math.min(1, dt * 5.8);
            pk.keeperDiveTilt = Math.max(-0.85, Math.min(0.85, (pk.keeperX - pk.keeperTargetX) * 0.45));

            if (pk.ballZ <= -6.0) {
                if (pk.remoteFlight && pk.shotOutcome) {
                    const rOut = pk.shotOutcome;
                    if (rOut.scored) {
                        setFeedback(`⚽ ${rOut.displayName} SCORED! (${String(rOut.quality || 'goal').replace('_', ' ').toUpperCase()})`, 1.25);
                        triggerSparkleBurst(pk.ballX, pk.ballY, -6.0);
                        triggerSidelineCheer();
                    } else {
                        setFeedback(`🧤 ${rOut.displayName} — Saved/Wide!`, 1.15);
                    }
                    pk.remoteFlight = false;
                    pk.shotOutcome = null;
                    pk.phase = 'reset';
                    pk.phaseTimer = 0;
                } else {
                    const inWidth = Math.abs(pk.ballX) <= 3.05;
                    const inHeight = pk.ballY <= 2.68;
                    const saved = Math.abs(pk.ballX - pk.keeperX) <= 0.82 && pk.ballY <= 1.85;
                    const scored = Boolean(inWidth && inHeight && !saved);
                    let pts = 0;
                    let quality = saved ? 'save' : 'miss';
                    if (scored) {
                        pk.goalsScored += 1;
                        state.streak += 1;
                        state.maxStreak = Math.max(state.maxStreak, state.streak);
                        const isTopBin = Math.abs(pk.ballX) >= 1.8 && pk.ballY >= 1.45;
                        const isCorner = Math.abs(pk.ballX) >= 1.65;
                        const basePts = isTopBin ? 20 : (isCorner ? 16 : 12);
                        const streakBonus = state.streak >= 2 ? 3 : 0;
                        pts = Math.min(25, basePts + streakBonus);
                        quality = isTopBin ? 'top_bin' : (isCorner ? 'corner' : 'goal');
                        state.score = Math.min(sportMeta.maxScore, state.score + pts);
                        setFeedback(isTopBin ? `🔥 TOP BIN! +${pts}` : `⚽ GOAL! +${pts}`, 1.2);
                        triggerSparkleBurst(pk.ballX, pk.ballY, -6.0);
                        triggerSidelineCheer(selfTeam);
                        triggerControlFeedback('interact', audioEnabled);
                    } else {
                        state.streak = 0;
                        setFeedback(saved ? '🧤 Saved by the Keeper!' : '💨 Just wide of the post!', 1.2);
                    }
                    if (sd.active && sd.isMyTurn && typeof options.onShowdownTurnShot === 'function') {
                        sd.awaitingServerTurn = true;
                        options.onShowdownTurnShot({
                            scored,
                            points: pts,
                            quality,
                            aimX: pk.aimX,
                            power: pk.power
                        });
                    }
                    pk.phase = 'reset';
                    pk.phaseTimer = 0;
                }
            }
        } else if (pk.phase === 'reset') {
            pk.phaseTimer += dt;
            if (pk.phaseTimer >= 0.85) {
                if (!sd.active && pk.kicksTaken >= pk.kicksTotal) {
                    finishMatch();
                    return;
                }
                pk.phase = 'aiming';
                pk.ballX = 0;
                pk.ballY = 0.26;
                pk.ballZ = 6.2;
                pk.ballVx = 0;
                pk.ballVy = 0;
                pk.ballVz = 0;
                pk.aimX = 0;
            }
        }

        updateRemotePeers(dt);

        if (ballMesh) ballMesh.position.set(pk.ballX, pk.ballY, pk.ballZ);
        if (partnerMesh) {
            partnerMesh.position.set(pk.keeperX, 0, -5.65);
            partnerMesh.rotation.z = pk.keeperDiveTilt;
        }
        if (aimArrowMesh) {
            aimArrowMesh.visible = pk.phase === 'aiming' && (!sd.active || sd.isMyTurn);
            aimArrowMesh.position.set(pk.aimX, 0.75 + pk.power * 1.55, -6.05);
        }
    }

    function syncRoomPlayers(playersList = [], selfActorKey = null) {
        if (!scene || !Array.isArray(playersList)) return;
        const activeKeys = new Set();
        for (let i = 0; i < playersList.length; i += 1) {
            const p = playersList[i];
            if (!p || !p.actorKey) continue;
            if (selfActorKey && p.actorKey === selfActorKey) {
                selfTeam = p.team === 'wave' ? 'wave' : 'sun';
                state.selfTeam = selfTeam;
                const sideSign = selfTeam === 'wave' ? -1 : 1;
                if (sportSlug === 'pickleball') {
                    state.pb.playerX = Number.isFinite(Number(p.x)) ? Number(p.x) : 0;
                    state.pb.playerZ = Number.isFinite(Number(p.z)) ? Number(p.z) : (4.8 * sideSign);
                    if (playerMesh) playerMesh.rotation.y = selfTeam === 'wave' ? 0 : Math.PI;
                } else if (sportSlug === 'beach-tennis') {
                    state.bt.playerX = Number.isFinite(Number(p.x)) ? Number(p.x) : 0;
                    state.bt.playerZ = Number.isFinite(Number(p.z)) ? Number(p.z) : (5.4 * sideSign);
                    if (playerMesh) playerMesh.rotation.y = selfTeam === 'wave' ? 0 : Math.PI;
                } else if (sportSlug === 'volley-rally') {
                    state.vr.playerX = Number.isFinite(Number(p.x)) ? Number(p.x) : 0;
                    state.vr.playerZ = Number.isFinite(Number(p.z)) ? Number(p.z) : (4.5 * sideSign);
                    if (playerMesh) playerMesh.rotation.y = selfTeam === 'wave' ? 0 : Math.PI;
                }
                applyCameraFraming();
                continue;
            }
            activeKeys.add(p.actorKey);
            let peer = remotePeers.get(p.actorKey);
            if (!peer) {
                const grp = buildCustomPlayerAthlete(T, p.avatar || null, trackGeo, trackMat, trackedAvatarNodes, p.displayName || 'Friend', {
                    showNameTag: sportSlug !== 'penalty-kick',
                    compactRemoteTag: true
                });
                const spawnX = sportSlug === 'penalty-kick' ? (p.team === 'wave' ? 5.2 : -5.2) : (Number(p.x) || 0);
                const spawnZ = sportSlug === 'penalty-kick' ? (Number(p.z) || 5.2) : (Number(p.z) || -4.5);
                grp.position.set(spawnX, 0, spawnZ);
                grp.rotation.y = sportSlug === 'penalty-kick' ? (p.team === 'wave' ? -Math.PI * 0.65 : Math.PI * 0.65) : (p.team === 'wave' ? 0 : Math.PI);
                scene.add(grp);
                peer = {
                    group: grp,
                    actorKey: p.actorKey,
                    team: p.team === 'wave' ? 'wave' : 'sun',
                    displayName: p.displayName || 'Friend',
                    x: spawnX,
                    z: spawnZ,
                    targetX: spawnX,
                    targetZ: spawnZ,
                    swingTimer: 0
                };
                remotePeers.set(p.actorKey, peer);
            } else {
                peer.team = p.team === 'wave' ? 'wave' : 'sun';
                if (sportSlug !== 'penalty-kick') {
                    if (Number.isFinite(Number(p.x))) peer.targetX = Number(p.x);
                    if (Number.isFinite(Number(p.z))) peer.targetZ = Number(p.z);
                }
            }
        }
        for (const [key, peer] of remotePeers.entries()) {
            if (!activeKeys.has(key)) {
                if (scene && peer.group) scene.remove(peer.group);
                remotePeers.delete(key);
            }
        }
        if (partnerMesh && (sportSlug === 'pickleball' || sportSlug === 'beach-tennis' || sportSlug === 'volley-rally')) {
            partnerMesh.visible = !liveMultiMode || remotePeers.size === 0;
        }
    }

    function applyRemotePlayerPos(msg) {
        if (!msg || !msg.actorKey) return;
        const peer = remotePeers.get(msg.actorKey);
        if (!peer) return;
        if (Number.isFinite(Number(msg.x))) peer.targetX = Number(msg.x);
        if (Number.isFinite(Number(msg.z))) peer.targetZ = Number(msg.z);
        if (msg.swing) peer.swingTimer = 0.25;
    }

    function applyRemoteShotArc(msg) {
        if (!msg) return;
        const durSec = Math.max(0.32, Math.min(3.0, (Number(msg.durationMs) || 1050) / 1000));
        if (sportSlug === 'pickleball') {
            const pb = state.pb;
            if (msg.shotId && pb.activeShotId === msg.shotId) return;
            pb.activeShotId = String(msg.shotId || '');
            pb.startX = Number.isFinite(Number(msg.fromX)) ? Number(msg.fromX) : pb.ballX;
            pb.startZ = Number.isFinite(Number(msg.fromZ)) ? Number(msg.fromZ) : pb.ballZ;
            pb.targetX = Number.isFinite(Number(msg.targetX)) ? Number(msg.targetX) : 0;
            pb.targetZ = Number.isFinite(Number(msg.targetZ)) ? Number(msg.targetZ) : (selfTeam === 'sun' ? 4.2 : -4.2);
            pb.peakY = Math.max(1.2, Math.min(6.5, Number(msg.arcHeight) || 2.8));
            pb.flightDur = durSec;
            pb.flightT = 0;
            pb.ballBounced = false;
            const headedToMySide = selfTeam === 'sun' ? pb.targetZ > 0 : pb.targetZ < 0;
            pb.direction = headedToMySide ? 'to_player' : 'to_opponent';
            if (Number.isFinite(Number(msg.rallyCount))) pb.rallies = Number(msg.rallyCount);
        } else if (sportSlug === 'beach-tennis') {
            const bt = state.bt;
            if (msg.shotId && bt.activeShotId === msg.shotId) return;
            bt.activeShotId = String(msg.shotId || '');
            bt.startX = Number.isFinite(Number(msg.fromX)) ? Number(msg.fromX) : bt.ballX;
            bt.startZ = Number.isFinite(Number(msg.fromZ)) ? Number(msg.fromZ) : bt.ballZ;
            bt.targetX = Number.isFinite(Number(msg.targetX)) ? Number(msg.targetX) : 0;
            bt.targetZ = Number.isFinite(Number(msg.targetZ)) ? Number(msg.targetZ) : (selfTeam === 'sun' ? 4.9 : -4.9);
            bt.peakY = Math.max(2.1, Math.min(7.2, Number(msg.arcHeight) || 4.2));
            bt.flightDur = durSec;
            bt.flightT = 0;
            const headedToMySide = selfTeam === 'sun' ? bt.targetZ > 0 : bt.targetZ < 0;
            bt.direction = headedToMySide ? 'to_player' : 'to_opponent';
            if (Number.isFinite(Number(msg.rallyCount))) bt.rallies = Number(msg.rallyCount);
        } else if (sportSlug === 'volley-rally') {
            const vr = state.vr;
            if (msg.shotId && vr.activeShotId === msg.shotId) return;
            vr.activeShotId = String(msg.shotId || '');
            vr.startX = Number.isFinite(Number(msg.fromX)) ? Number(msg.fromX) : vr.ballX;
            vr.startZ = Number.isFinite(Number(msg.fromZ)) ? Number(msg.fromZ) : vr.ballZ;
            vr.targetX = Number.isFinite(Number(msg.targetX)) ? Number(msg.targetX) : 0;
            vr.targetZ = Number.isFinite(Number(msg.targetZ)) ? Number(msg.targetZ) : (selfTeam === 'sun' ? 4.2 : -4.2);
            vr.peakY = Math.max(2.0, Math.min(7.5, Number(msg.arcHeight) || 4.4));
            vr.flightDur = durSec;
            vr.flightT = 0;
            const headedToMySide = selfTeam === 'sun' ? vr.targetZ > 0 : vr.targetZ < 0;
            vr.direction = headedToMySide ? 'to_player' : 'to_partner';
            const tc = Math.max(1, Math.min(3, Number(msg.touchCount) || 1));
            vr.touchCount = tc;
            vr.touchLabel = tc === 1 ? 'Bump' : (tc === 2 ? 'Set' : 'Spike');
            if (Number.isFinite(Number(msg.rallyCount))) vr.rallies = Number(msg.rallyCount);
        }
    }

    function setLiveMultiplayerState({ active = false, team = 'sun', mode = 'solo', variant = 'coop' } = {}) {
        liveMultiMode = Boolean(active);
        selfTeam = team === 'wave' ? 'wave' : 'sun';
        state.liveMultiplayer = liveMultiMode;
        state.selfTeam = selfTeam;
        if (sportSlug === 'pickleball') {
            state.pb.modeLabel = mode || (liveMultiMode ? '1v1' : 'solo');
        } else if (sportSlug === 'beach-tennis') {
            state.bt.modeLabel = mode || (liveMultiMode ? '1v1' : 'solo');
        } else if (sportSlug === 'volley-rally') {
            state.vr.modeLabel = mode || (liveMultiMode ? '2v2' : 'solo');
            state.vr.variant = variant === 'vs' ? 'vs' : 'coop';
        }
        if (partnerMesh && (sportSlug === 'pickleball' || sportSlug === 'beach-tennis' || sportSlug === 'volley-rally')) {
            partnerMesh.visible = !liveMultiMode || remotePeers.size === 0;
        }
        applyCameraFraming();
    }

    function updateRemotePeers(dt) {
        const alpha = Math.min(1, dt * 14);
        for (const peer of remotePeers.values()) {
            peer.x += (peer.targetX - peer.x) * alpha;
            peer.z += (peer.targetZ - peer.z) * alpha;
            if (peer.swingTimer > 0) peer.swingTimer = Math.max(0, peer.swingTimer - dt);
            if (peer.group) {
                peer.group.position.set(peer.x, peer.swingTimer > 0 ? 0.14 : 0, peer.z);
            }
        }
    }

    let lastSentPosX = null;
    let lastSentPosZ = null;
    function maybeEmitLocalPos(x, z, swing = false) {
        if (!liveMultiMode || typeof options.onLocalPlayerPos !== 'function') return;
        const now = state.elapsedMs;
        if (!swing && (now - lastPosEmitMs) < 90) return;
        const rx = Math.round(x * 100) / 100;
        const rz = Math.round(z * 100) / 100;
        if (!swing && lastSentPosX !== null && Math.abs(rx - lastSentPosX) < 0.02 && Math.abs(rz - lastSentPosZ) < 0.02 && (now - lastPosEmitMs) < 600) {
            return;
        }
        lastPosEmitMs = now;
        lastSentPosX = rx;
        lastSentPosZ = rz;
        options.onLocalPlayerPos({ x: rx, z: rz, swing });
    }

    function resetPickleballServe(toPlayer = true) {
        const pb = state.pb;
        const mySign = (liveMultiMode && selfTeam === 'wave') ? -1 : 1;
        pb.flightT = 0;
        pb.ballBounced = false;
        pb.flightDur = 1.32;
        pb.peakY = 2.8;
        pb.activeShotId = '';
        if (toPlayer) {
            pb.direction = 'to_player';
            pb.startX = pb.opponentX;
            pb.startZ = -4.6 * mySign;
            pb.targetX = Math.max(-3.6, Math.min(3.6, Math.sin(pb.rallies * 1.9 + pb.playerScore) * 3.1));
            pb.targetZ = (3.4 + ((pb.rallies + pb.opponentScore) % 3) * 1.15) * mySign;
        } else {
            pb.direction = 'to_opponent';
            pb.startX = pb.playerX;
            pb.startZ = pb.playerZ;
            pb.targetX = Math.max(-3.6, Math.min(3.6, -pb.playerX * 0.55));
            pb.targetZ = -4.6 * mySign;
        }
    }

    function stepPickleball(dt) {
        const pb = state.pb;
        const mySign = (liveMultiMode && selfTeam === 'wave') ? -1 : 1;
        let mx = state.input.joyX;
        let mz = state.input.joyY;
        if (state.input.left) mx -= 1;
        if (state.input.right) mx += 1;
        if (state.input.up) mz -= 1;
        if (state.input.down) mz += 1;
        const relMove = cameraRig
            ? cameraRig.getCameraRelativeMove(mx, mz, moveScratch)
            : { x: mx, z: mz };
        const mag = Math.hypot(relMove.x, relMove.z);
        if (mag > 0.05) {
            const nx = relMove.x / Math.max(1, mag);
            const nz = (relMove.z / Math.max(1, mag)) * mySign;
            pb.playerX = Math.max(-4.4, Math.min(4.4, pb.playerX + nx * 8.6 * dt));
            const nextZ = pb.playerZ + nz * 8.6 * dt;
            if (mySign > 0) {
                pb.playerZ = Math.max(0.45, Math.min(7.2, nextZ));
            } else {
                pb.playerZ = Math.min(-0.45, Math.max(-7.2, nextZ));
            }
        }

        // Kitchen zone check (7-foot Non-Volley Zone: 0 < |z| <= 2.15 on player's side)
        pb.inKitchen = (mySign > 0)
            ? (pb.playerZ > 0 && pb.playerZ <= pb.kitchenZLimit)
            : (pb.playerZ < 0 && pb.playerZ >= -pb.kitchenZLimit);

        if (pb.swingAnimTimer > 0) pb.swingAnimTimer = Math.max(0, pb.swingAnimTimer - dt);

        pb.flightT += dt / pb.flightDur;
        const t = Math.max(0, Math.min(1.12, pb.flightT));
        pb.ballBounced = t >= pb.bounceT;
        const clampedT = Math.min(1, t);
        pb.ballX = pb.startX + (pb.targetX - pb.startX) * clampedT;
        pb.ballZ = pb.startZ + (pb.targetZ - pb.startZ) * clampedT;

        if (t <= pb.bounceT) {
            const u = t / pb.bounceT;
            pb.ballY = 0.22 + Math.sin(u * Math.PI) * pb.peakY;
        } else {
            const u = Math.min(1, (t - pb.bounceT) / (1 - pb.bounceT));
            pb.ballY = 0.22 + Math.sin(u * Math.PI) * Math.max(0.85, pb.peakY * 0.42);
        }

        if (pb.direction === 'to_opponent') {
            if (!liveMultiMode) {
                pb.opponentX += (pb.targetX - pb.opponentX) * Math.min(1, dt * 5.2);
                pb.opponentZ += (Math.max(-6.8, Math.min(-2.4, pb.targetZ)) - pb.opponentZ) * Math.min(1, dt * 5.2);
                if (pb.flightT >= 0.96) {
                    const botDist = Math.hypot(pb.opponentX - pb.targetX, pb.opponentZ - pb.targetZ);
                    const botMisses = pb.rallies >= 3 && (botDist > 1.75 || (pb.rallies % 5 === 4));
                    if (botMisses) {
                        pb.playerScore += 1;
                        state.score = Math.min(sportMeta.maxScore, state.score + 20);
                        setFeedback(`🏓 POINT! You ${pb.playerScore} – ${pb.opponentScore} Bot (+20)`, 1.3);
                        triggerSparkleBurst(pb.ballX, 1.0, pb.ballZ);
                        triggerControlFeedback('interact', audioEnabled);
                        if (pb.playerScore >= pb.winPoints) {
                            state.score = Math.min(sportMeta.maxScore, state.score + 35);
                            finishMatch();
                            return;
                        }
                        resetPickleballServe(true);
                    } else {
                        pb.direction = 'to_player';
                        pb.startX = pb.ballX;
                        pb.startZ = pb.ballZ;
                        const seed = ((pb.rallies + 1) * 1.618 + pb.playerScore * 0.37) % 1;
                        pb.targetX = (seed - 0.5) * 7.4;
                        // Mix baseline drives and soft kitchen dinks so players experience Kitchen rules!
                        pb.targetZ = (pb.rallies % 3 === 2) ? 1.65 : (3.2 + (pb.rallies % 3) * 1.35);
                        pb.flightT = 0;
                        pb.ballBounced = false;
                        pb.flightDur = Math.max(0.92, 1.35 - pb.rallies * 0.02);
                        pb.peakY = pb.targetZ <= 2.15 ? 2.15 : 2.95;
                    }
                }
            } else if (pb.flightT >= 1.08) {
                pb.flightT = 1.08;
            }
            pb.canHit = false;
            state.statusPrompt = pb.inKitchen
                ? `⚠️ Kitchen Zone · Score ${pb.playerScore}–${pb.opponentScore} (Wait for bounce!)`
                : `🏓 Score ${pb.playerScore}–${pb.opponentScore} · Rally ${pb.rallies}`;
        } else {
            const distToTarget = Math.hypot(pb.playerX - pb.targetX, pb.playerZ - pb.targetZ);
            pb.canHit = t >= 0.45 && t <= 1.06 && distToTarget <= 2.45;

            if (state.input.actionQueued) {
                pb.swingAnimTimer = 0.24;
                maybeEmitLocalPos(pb.playerX, pb.playerZ, true);
                if (pb.canHit) {
                    // Kitchen Fault Enforcement: volleying BEFORE the bounce while standing in the Kitchen!
                    if (pb.inKitchen && !pb.ballBounced) {
                        pb.kitchenFaults += 1;
                        pb.opponentScore += 1;
                        state.streak = 0;
                        setFeedback('🚫 Kitchen Fault! Let it bounce inside the Kitchen!', 1.6);
                        if (liveMultiMode && typeof options.onLocalRallyPoint === 'function') {
                            options.onLocalRallyPoint({ scoringTeam: selfTeam === 'sun' ? 'wave' : 'sun', reason: 'kitchen_fault' });
                        }
                        if (!liveMultiMode && pb.opponentScore >= pb.winPoints) {
                            finishMatch();
                            return;
                        }
                        resetPickleballServe(true);
                    } else {
                        const isLob = state.input.shotKind === 'lob';
                        const isDink = pb.inKitchen && pb.ballBounced;
                        const isPerfect = distToTarget <= 1.25;
                        const pts = isDink ? 16 : (isPerfect ? 15 : 10);
                        pb.rallies += 1;
                        state.streak += 1;
                        state.maxStreak = Math.max(state.maxStreak, state.streak);
                        state.score = Math.min(sportMeta.maxScore, state.score + pts);
                        const label = isDink
                            ? `🎯 Clean Kitchen Dink! +${pts}`
                            : (isLob ? `🌈 High Coastal Lob! +${pts}` : (isPerfect ? `🔥 Crisp Drive! +${pts}` : `🏓 Nice Return! +${pts}`));
                        setFeedback(label, 1.2);
                        triggerSparkleBurst(pb.ballX, Math.max(1.0, pb.ballY), pb.ballZ);
                        triggerControlFeedback('jump', audioEnabled);

                        const targetX = Math.max(-4.1, Math.min(4.1, -pb.playerX * 0.72 + (isLob ? 0.6 : -0.6)));
                        const targetZ = (isDink ? -1.75 : (isLob ? -6.2 : -4.8)) * mySign;
                        const arcHeight = isLob ? 4.6 : (isDink ? 1.95 : 2.65);
                        const flightDur = isLob ? 1.45 : (isDink ? 1.05 : 1.08);
                        const shotId = `pb-${Date.now().toString(36)}-${pb.rallies}`;

                        pb.direction = 'to_opponent';
                        pb.startX = pb.ballX;
                        pb.startZ = pb.ballZ;
                        pb.targetX = targetX;
                        pb.targetZ = targetZ;
                        pb.peakY = arcHeight;
                        pb.flightDur = flightDur;
                        pb.flightT = 0;
                        pb.ballBounced = false;
                        pb.activeShotId = shotId;

                        if (liveMultiMode && typeof options.onLocalShotArc === 'function') {
                            options.onLocalShotArc({
                                shotId,
                                fromX: pb.startX,
                                fromZ: pb.startZ,
                                targetX,
                                targetZ,
                                arcHeight,
                                durationMs: Math.round(flightDur * 1000),
                                power: isLob ? 0.75 : 0.95,
                                hitQuality: isDink ? 'dink' : (isLob ? 'lob' : (isPerfect ? 'perfect' : 'drive')),
                                touchCount: 1
                            });
                        }
                    }
                }
            } else if (pb.flightT >= 1.08) {
                pb.opponentScore += 1;
                state.streak = 0;
                setFeedback(`Missed return! Score ${pb.playerScore}–${pb.opponentScore}`, 1.2);
                if (liveMultiMode && typeof options.onLocalRallyPoint === 'function') {
                    options.onLocalRallyPoint({ scoringTeam: selfTeam === 'sun' ? 'wave' : 'sun', reason: 'miss' });
                }
                if (!liveMultiMode && pb.opponentScore >= pb.winPoints) {
                    finishMatch();
                    return;
                }
                resetPickleballServe(true);
            }

            state.statusPrompt = pb.inKitchen
                ? (pb.ballBounced
                    ? `🎯 Bounced! Tap SWING for a clean Kitchen Dink!`
                    : `⚠️ IN KITCHEN — Let the ball bounce before swinging!`)
                : (pb.canHit
                    ? `🔥 TAP SWING NOW! (${pb.playerScore}–${pb.opponentScore})`
                    : `Move into the ring · Score ${pb.playerScore}–${pb.opponentScore}`);
        }

        maybeEmitLocalPos(pb.playerX, pb.playerZ, false);
        updateRemotePeers(dt);

        if (playerMesh) playerMesh.position.set(pb.playerX, 0, pb.playerZ);
        if (paddleMesh) paddleMesh.rotation.x = pb.swingAnimTimer > 0 ? -0.9 : 0;
        if (partnerMesh) partnerMesh.position.set(pb.opponentX, 0, pb.opponentZ);
        if (ballMesh) ballMesh.position.set(pb.ballX, pb.ballY, pb.ballZ);
        if (kitchenRimMesh) {
            kitchenRimMesh.position.z = pb.kitchenZLimit * mySign;
            if (kitchenRimMesh.material) {
                kitchenRimMesh.material.opacity = pb.inKitchen ? 0.96 : 0.35;
                if (kitchenRimMesh.material.color && typeof kitchenRimMesh.material.color.setHex === 'function') {
                    kitchenRimMesh.material.color.setHex(pb.inKitchen ? 0xEF4444 : 0xF59E0B);
                }
            }
        }
        if (landingRingMesh) {
            landingRingMesh.visible = pb.direction === 'to_player';
            landingRingMesh.position.set(pb.targetX, 0.07, pb.targetZ);
            const pulse = pb.canHit ? 1.18 : (0.88 + Math.sin(state.elapsedMs * 0.01) * 0.08);
            landingRingMesh.scale.set(pulse, pulse, 1);
        }
    }

    function resetBeachTennisServe(toPlayer = true) {
        const bt = state.bt;
        const mySign = (liveMultiMode && selfTeam === 'wave') ? -1 : 1;
        bt.flightT = 0;
        bt.flightDur = 1.38;
        bt.peakY = 4.35;
        bt.activeShotId = '';
        if (toPlayer) {
            bt.direction = 'to_player';
            bt.startX = bt.opponentX;
            bt.startZ = -5.2 * mySign;
            bt.targetX = Math.max(-4.3, Math.min(4.3, Math.sin(bt.rallies * 1.85 + bt.playerScore) * 3.8));
            bt.targetZ = (3.8 + ((bt.rallies + bt.opponentScore) % 3) * 1.35) * mySign;
        } else {
            bt.direction = 'to_opponent';
            bt.startX = bt.playerX;
            bt.startZ = bt.playerZ;
            bt.targetX = Math.max(-4.3, Math.min(4.3, -bt.playerX * 0.65));
            bt.targetZ = -5.4 * mySign;
        }
    }

    function stepBeachTennis(dt) {
        const bt = state.bt;
        const mySign = (liveMultiMode && selfTeam === 'wave') ? -1 : 1;
        let mx = state.input.joyX;
        let mz = state.input.joyY;
        if (state.input.left) mx -= 1;
        if (state.input.right) mx += 1;
        if (state.input.up) mz -= 1;
        if (state.input.down) mz += 1;
        const relMove = cameraRig
            ? cameraRig.getCameraRelativeMove(mx, mz, moveScratch)
            : { x: mx, z: mz };
        const mag = Math.hypot(relMove.x, relMove.z);
        if (mag > 0.05) {
            const nx = relMove.x / Math.max(1, mag);
            const nz = (relMove.z / Math.max(1, mag)) * mySign;
            bt.playerX = Math.max(-4.9, Math.min(4.9, bt.playerX + nx * 9.0 * dt));
            const nextZ = bt.playerZ + nz * 9.0 * dt;
            bt.playerZ = mySign > 0
                ? Math.max(0.85, Math.min(8.0, nextZ))
                : Math.min(-0.85, Math.max(-8.0, nextZ));
        }

        if (bt.swingAnimTimer > 0) bt.swingAnimTimer = Math.max(0, bt.swingAnimTimer - dt);

        // Zero-bounce high-arc beach tennis trajectory over tall 1.8m net
        bt.flightT += dt / bt.flightDur;
        const t = Math.max(0, Math.min(1.06, bt.flightT));
        const clampedT = Math.min(1, t);
        bt.ballX = bt.startX + (bt.targetX - bt.startX) * clampedT;
        bt.ballZ = bt.startZ + (bt.targetZ - bt.startZ) * clampedT;
        bt.ballY = 0.24 + Math.sin(clampedT * Math.PI) * bt.peakY;

        if (bt.direction === 'to_opponent') {
            if (!liveMultiMode) {
                bt.opponentX += (bt.targetX - bt.opponentX) * Math.min(1, dt * 5.0);
                bt.opponentZ += (Math.max(-7.6, Math.min(-2.2, bt.targetZ)) - bt.opponentZ) * Math.min(1, dt * 5.0);
                if (bt.flightT >= 0.96) {
                    const botDist = Math.hypot(bt.opponentX - bt.targetX, bt.opponentZ - bt.targetZ);
                    const botMisses = bt.rallies >= 2 && (botDist > 1.75 || (bt.rallies % 4 === 3));
                    if (botMisses) {
                        bt.playerScore += 1;
                        state.score = Math.min(sportMeta.maxScore, state.score + 20);
                        setFeedback(`🎾 POINT! You ${bt.playerScore} – ${bt.opponentScore} Bot (+20)`, 1.3);
                        triggerSparkleBurst(bt.ballX, 1.4, bt.ballZ);
                        triggerControlFeedback('interact', audioEnabled);
                        if (bt.playerScore >= bt.winPoints) {
                            state.score = Math.min(sportMeta.maxScore, state.score + 35);
                            finishMatch();
                            return;
                        }
                        resetBeachTennisServe(true);
                    } else {
                        bt.direction = 'to_player';
                        bt.startX = bt.ballX;
                        bt.startZ = bt.ballZ;
                        const seed = ((bt.rallies + 1) * 1.618 + bt.playerScore * 0.41) % 1;
                        bt.targetX = (seed - 0.5) * 8.4;
                        bt.targetZ = 3.2 + (bt.rallies % 3) * 1.6;
                        bt.flightT = 0;
                        bt.flightDur = Math.max(0.95, 1.38 - bt.rallies * 0.02);
                        bt.peakY = 4.2 + (bt.rallies % 2) * 0.55;
                    }
                }
            } else if (bt.flightT >= 1.04) {
                bt.flightT = 1.04;
            }
            bt.canHit = false;
            state.statusPrompt = `🎾 Score ${bt.playerScore}–${bt.opponentScore} · Rally ${bt.rallies} (Zero-Bounce Sand!)`;
        } else {
            const distToTarget = Math.hypot(bt.playerX - bt.targetX, bt.playerZ - bt.targetZ);
            bt.canHit = t >= 0.48 && t <= 1.0 && distToTarget <= 2.55;

            if (state.input.actionQueued) {
                bt.swingAnimTimer = 0.28;
                maybeEmitLocalPos(bt.playerX, bt.playerZ, true);
                if (bt.canHit) {
                    const isLob = state.input.shotKind === 'lob';
                    const isSandAce = !isLob && t >= 0.56 && t <= 0.88 && distToTarget <= 1.4;
                    const pts = isSandAce ? 20 : (isLob ? 12 : 15);
                    bt.rallies += 1;
                    if (isSandAce) bt.sandAces += 1;
                    state.streak += 1;
                    state.maxStreak = Math.max(state.maxStreak, state.streak);
                    state.score = Math.min(sportMeta.maxScore, state.score + pts);
                    const label = isSandAce
                        ? `⚡ Sand Ace! +${pts}`
                        : (isLob ? `🌈 Cross-Court Lob! +${pts}` : `🎾 Crisp Sand Volley! +${pts}`);
                    setFeedback(label, 1.25);
                    triggerSparkleBurst(bt.ballX, Math.max(1.5, bt.ballY), bt.ballZ);
                    triggerControlFeedback('jump', audioEnabled);

                    const targetX = Math.max(-4.5, Math.min(4.5, -bt.playerX * 0.78 + (isLob ? 0.85 : -0.85)));
                    const targetZ = (isLob ? -7.2 : (isSandAce ? -5.8 : -4.9)) * mySign;
                    const arcHeight = isLob ? 6.2 : (isSandAce ? 3.55 : 4.25);
                    const flightDur = isLob ? 1.52 : (isSandAce ? 0.92 : 1.12);
                    const shotId = `bt-${Date.now().toString(36)}-${bt.rallies}`;

                    bt.direction = 'to_opponent';
                    bt.startX = bt.ballX;
                    bt.startZ = bt.ballZ;
                    bt.targetX = targetX;
                    bt.targetZ = targetZ;
                    bt.peakY = arcHeight;
                    bt.flightDur = flightDur;
                    bt.flightT = 0;
                    bt.activeShotId = shotId;

                    if (liveMultiMode && typeof options.onLocalShotArc === 'function') {
                        options.onLocalShotArc({
                            shotId,
                            fromX: bt.startX,
                            fromZ: bt.startZ,
                            targetX,
                            targetZ,
                            arcHeight,
                            durationMs: Math.round(flightDur * 1000),
                            power: isSandAce ? 1.15 : (isLob ? 0.78 : 0.95),
                            hitQuality: isSandAce ? 'sand_ace' : (isLob ? 'lob' : 'smash'),
                            touchCount: 1
                        });
                    }
                }
            } else if (bt.flightT >= 1.02) {
                // Zero-bounce sand drop -> opponent scores!
                bt.opponentScore += 1;
                state.streak = 0;
                setFeedback(`Sand touch! Score ${bt.playerScore}–${bt.opponentScore}`, 1.2);
                if (liveMultiMode && typeof options.onLocalRallyPoint === 'function') {
                    options.onLocalRallyPoint({ scoringTeam: selfTeam === 'sun' ? 'wave' : 'sun', reason: 'miss' });
                }
                if (!liveMultiMode && bt.opponentScore >= bt.winPoints) {
                    finishMatch();
                    return;
                }
                resetBeachTennisServe(true);
            }

            state.statusPrompt = bt.canHit
                ? `⚡ TAP SMASH (or Hold Lob) — Zero-Bounce Sand! (${bt.playerScore}–${bt.opponentScore})`
                : `Move to cyan ring before sand bounce · Score ${bt.playerScore}–${bt.opponentScore}`;
        }

        maybeEmitLocalPos(bt.playerX, bt.playerZ, false);
        updateRemotePeers(dt);

        if (playerMesh) playerMesh.position.set(bt.playerX, bt.swingAnimTimer > 0.14 ? 0.18 : 0, bt.playerZ);
        if (racketMesh) racketMesh.rotation.x = bt.swingAnimTimer > 0 ? -1.15 : 0;
        if (partnerMesh) partnerMesh.position.set(bt.opponentX, 0, bt.opponentZ);
        if (ballMesh) ballMesh.position.set(bt.ballX, bt.ballY, bt.ballZ);
        if (landingRingMesh) {
            landingRingMesh.visible = bt.direction === 'to_player';
            landingRingMesh.position.set(bt.targetX, 0.08, bt.targetZ);
            const pulse = bt.canHit ? 1.2 : (0.88 + Math.sin(state.elapsedMs * 0.01) * 0.08);
            landingRingMesh.scale.set(pulse, pulse, 1);
        }
    }

    function stepVolleyRally(dt) {
        const vr = state.vr;
        const mySign = (liveMultiMode && selfTeam === 'wave') ? -1 : 1;
        let mx = state.input.joyX;
        let mz = state.input.joyY;
        if (state.input.left) mx -= 1;
        if (state.input.right) mx += 1;
        if (state.input.up) mz -= 1;
        if (state.input.down) mz += 1;
        const relMove = cameraRig
            ? cameraRig.getCameraRelativeMove(mx, mz, moveScratch)
            : { x: mx, z: mz };
        const mag = Math.hypot(relMove.x, relMove.z);
        if (mag > 0.05) {
            const nx = relMove.x / Math.max(1, mag);
            const nz = (relMove.z / Math.max(1, mag)) * mySign;
            vr.playerX = Math.max(-4.8, Math.min(4.8, vr.playerX + nx * 8.4 * dt));
            const nextZ = vr.playerZ + nz * 8.4 * dt;
            vr.playerZ = mySign > 0
                ? Math.max(1.2, Math.min(7.8, nextZ))
                : Math.min(-1.2, Math.max(-7.8, nextZ));
        }

        vr.flightT += dt / vr.flightDur;
        const t = Math.max(0, Math.min(1, vr.flightT));
        vr.ballX = vr.startX + (vr.targetX - vr.startX) * t;
        vr.ballZ = vr.startZ + (vr.targetZ - vr.startZ) * t;
        vr.ballY = 0.36 + Math.sin(t * Math.PI) * vr.peakY;

        if (vr.direction === 'to_partner') {
            if (!liveMultiMode) {
                vr.partnerX += (vr.targetX - vr.partnerX) * Math.min(1, dt * 6);
                vr.partnerZ += (vr.targetZ - vr.partnerZ) * Math.min(1, dt * 6);
                if (vr.flightT >= 1) {
                    // Partner volleys back over the net to a reachable spot
                    vr.direction = 'to_player';
                    vr.startX = vr.ballX;
                    vr.startZ = vr.ballZ;
                    const seed = (vr.rallies * 1.618 + state.elapsedMs * 0.001) % 1;
                    vr.targetX = (seed - 0.5) * 7.2;
                    vr.targetZ = 2.6 + ((vr.rallies % 3) * 1.45);
                    vr.flightT = 0;
                    vr.flightDur = Math.max(0.95, 1.55 - vr.rallies * 0.025);
                    vr.peakY = 4.2 + (vr.rallies % 2) * 0.5;
                }
            }
            vr.canHit = false;
            state.statusPrompt = liveMultiMode
                ? `Live ${vr.modeLabel} · ${vr.touchLabel} (${vr.touchCount}/3) · Rally ${vr.rallies}`
                : `Rally ${vr.rallies} · Hearts ${'❤️'.repeat(vr.lives)} · Get ready for the return!`;
        } else {
            const distToTarget = Math.hypot(vr.playerX - vr.targetX, vr.playerZ - vr.targetZ);
            vr.canHit = t >= 0.62 && t <= 1.0 && distToTarget <= 2.35;

            if (state.input.actionQueued && vr.canHit) {
                const isPerfect = t >= 0.8 && distToTarget <= 1.35;
                const pts = isPerfect ? 15 : 10;
                vr.rallies += 1;
                state.streak += 1;
                state.maxStreak = Math.max(state.maxStreak, state.streak);
                state.score = Math.min(sportMeta.maxScore, state.score + pts);
                const nextTouch = (vr.touchCount % 3) + 1;
                vr.touchCount = nextTouch;
                vr.touchLabel = nextTouch === 1 ? 'Bump' : (nextTouch === 2 ? 'Set' : 'Spike');
                const hitLabel = liveMultiMode
                    ? (nextTouch === 3 ? `⚡ SPIKE! +${pts}` : (nextTouch === 2 ? `🙌 CLEAN SET! +${pts}` : `🏐 NICE BUMP! +${pts}`))
                    : (isPerfect ? `✨ PERFECT VOLLEY! +${pts}` : `🏐 NICE BUMP! +${pts}`);
                setFeedback(hitLabel, 1.1);
                triggerSparkleBurst(vr.ballX, Math.max(1.2, vr.ballY), vr.ballZ);
                triggerControlFeedback('jump', audioEnabled);

                if (!liveMultiMode && state.score >= sportMeta.maxScore) {
                    finishMatch();
                    return;
                }

                const targetX = Math.max(-4.2, Math.min(4.2, -vr.ballX * 0.65));
                const targetZ = (-4.2 - (vr.rallies % 3) * 0.8) * mySign;
                const flightDur = Math.max(0.85, 1.35 - vr.rallies * 0.02);
                const shotId = `vr-${Date.now().toString(36)}-${vr.rallies}`;

                vr.direction = 'to_partner';
                vr.startX = vr.ballX;
                vr.startZ = vr.ballZ;
                vr.targetX = targetX;
                vr.targetZ = targetZ;
                vr.flightT = 0;
                vr.flightDur = flightDur;
                vr.activeShotId = shotId;

                if (liveMultiMode && typeof options.onLocalShotArc === 'function') {
                    options.onLocalShotArc({
                        shotId,
                        fromX: vr.startX,
                        fromZ: vr.startZ,
                        targetX,
                        targetZ,
                        arcHeight: vr.peakY,
                        durationMs: Math.round(flightDur * 1000),
                        power: nextTouch === 3 ? 1.1 : 0.85,
                        hitQuality: nextTouch === 3 ? 'spike' : (nextTouch === 2 ? 'set' : 'bump'),
                        touchCount: nextTouch
                    });
                }
            } else if (vr.flightT >= 1.04) {
                if (liveMultiMode) {
                    if (typeof options.onLocalRallyPoint === 'function') {
                        options.onLocalRallyPoint({
                            scoringTeam: vr.variant === 'coop' ? 'coop' : (selfTeam === 'sun' ? 'wave' : 'sun'),
                            reason: 'miss',
                            rallyCount: vr.rallies
                        });
                    }
                    vr.direction = 'to_partner';
                    vr.startX = 0;
                    vr.startZ = 3.5 * mySign;
                    vr.targetX = 0;
                    vr.targetZ = -4.5 * mySign;
                    vr.flightT = 0;
                    vr.flightDur = 1.25;
                } else {
                    vr.lives -= 1;
                    state.streak = 0;
                    setFeedback(vr.lives > 0 ? 'Sand drop! Shake it off & rally!' : 'Match Complete!', 1.2);
                    if (vr.lives <= 0) {
                        finishMatch();
                        return;
                    }
                    vr.direction = 'to_partner';
                    vr.startX = 0;
                    vr.startZ = 3.5;
                    vr.targetX = 0;
                    vr.targetZ = -4.5;
                    vr.flightT = 0;
                    vr.flightDur = 1.25;
                }
            }
            state.statusPrompt = liveMultiMode
                ? (vr.canHit ? `🔥 TAP HIT (${vr.touchLabel} ${vr.touchCount}/3)!` : `Live ${vr.modeLabel} · Move to ring · ${vr.touchLabel} (${vr.touchCount}/3)`)
                : (vr.canHit
                    ? `🔥 TAP HIT NOW! (Rally ${vr.rallies} · ${'❤️'.repeat(vr.lives)})`
                    : `Move into the orange ring! (Rally ${vr.rallies} · ${'❤️'.repeat(vr.lives)})`);
        }

        maybeEmitLocalPos(vr.playerX, vr.playerZ, false);
        updateRemotePeers(dt);

        if (playerMesh) playerMesh.position.set(vr.playerX, 0, vr.playerZ);
        if (partnerMesh) partnerMesh.position.set(vr.partnerX, 0, vr.partnerZ);
        if (ballMesh) ballMesh.position.set(vr.ballX, vr.ballY, vr.ballZ);
        if (landingRingMesh) {
            landingRingMesh.visible = vr.direction === 'to_player';
            landingRingMesh.position.set(vr.targetX, 0.06, vr.targetZ);
            const pulse = vr.canHit ? 1.18 : (0.85 + Math.sin(state.elapsedMs * 0.01) * 0.08);
            landingRingMesh.scale.set(pulse, pulse, 1);
        }
    }

    function shiftSprintLane(delta) {
        if (sportSlug !== 'sprint-relay' || state.completed) return;
        state.sr.lane = Math.max(-1, Math.min(1, state.sr.lane + delta));
        triggerControlFeedback('stick_engage', audioEnabled);
    }

    function stepSprintRelay(dt) {
        const sr = state.sr;
        if (sr.boostTimer > 0) sr.boostTimer = Math.max(0, sr.boostTimer - dt);
        if (sr.stumbleTimer > 0) sr.stumbleTimer = Math.max(0, sr.stumbleTimer - dt);

        if (state.input.actionQueued && sr.playerY <= 0.04) {
            sr.playerVy = 11.4;
            triggerControlFeedback('jump', audioEnabled);
        }

        // Jump arc
        sr.playerVy -= 28.0 * dt;
        sr.playerY += sr.playerVy * dt;
        if (sr.playerY < 0) {
            sr.playerY = 0;
            sr.playerVy = 0;
        }

        const targetLaneX = sr.lane * 2.8;
        sr.laneX += (targetLaneX - sr.laneX) * Math.min(1, dt * 12);

        const baseSpeed = 9.4;
        const speedMult = sr.boostTimer > 0 ? 1.42 : (sr.stumbleTimer > 0 ? 0.62 : 1.0);
        sr.speed = baseSpeed * speedMult;
        sr.distance += sr.speed * dt;

        // Check hurdles
        for (let i = 0; i < sr.hurdles.length; i += 1) {
            const h = sr.hurdles[i];
            if (h.cleared || h.hit) continue;
            if (Math.abs(sr.distance - h.dist) <= 0.85) {
                if (sr.lane === h.lane) {
                    if (sr.playerY >= 0.72) {
                        h.cleared = true;
                        sr.hurdlesCleared += 1;
                        state.score = Math.min(sportMeta.maxScore, state.score + 12);
                        setFeedback('🏃 Clean Hurdle! +12', 0.9);
                    } else {
                        h.hit = true;
                        sr.stumbleTimer = 0.75;
                        setFeedback('⚡ Clipped a hurdle — keep pushing!', 0.95);
                    }
                } else if (sr.distance > h.dist + 0.6) {
                    h.cleared = true;
                }
            }
        }

        // Check golden turbo boost pads
        for (let i = 0; i < sr.turboPads.length; i += 1) {
            const pad = sr.turboPads[i];
            if (pad.used) continue;
            if (Math.abs(sr.distance - pad.dist) <= 1.25 && sr.lane === pad.lane) {
                pad.used = true;
                sr.boostTimer = 2.0;
                state.score = Math.min(sportMeta.maxScore, state.score + 15);
                setFeedback('⚡ TURBO BOOST! +15', 1.1);
                triggerSparkleBurst(sr.laneX, 1.2, -sr.distance);
                triggerControlFeedback('dash', audioEnabled);
            }
        }

        // Check 2 Baton Handoff Zones
        for (let i = 0; i < sr.handoffs.length; i += 1) {
            const ho = sr.handoffs[i];
            if (!ho.done && sr.distance >= ho.z) {
                ho.done = true;
                sr.handoffsDone += 1;
                sr.boostTimer = 2.4;
                state.score = Math.min(sportMeta.maxScore, state.score + 25);
                setFeedback(`🤝 Baton Handoff ${sr.handoffsDone}/2! +25`, 1.4);
                triggerSparkleBurst(sr.laneX, 1.4, -sr.distance);
                triggerControlFeedback('interact', audioEnabled);
            }
        }

        // Progress score & finish line
        const pct = Math.min(1, sr.distance / sr.totalDistance);
        state.statusPrompt = `${Math.round(sr.distance)}m / ${sr.totalDistance}m · Hand-offs ${sr.handoffsDone}/2`;

        if (playerMesh) {
            playerMesh.position.set(sr.laneX, sr.playerY, -sr.distance);
        }
        if (camera) {
            applyCameraFraming();
        }

        if (pct >= 1) {
            const finishBonus = state.elapsedMs <= 24000 ? 60 : (state.elapsedMs <= 32000 ? 40 : 25);
            state.score = Math.min(sportMeta.maxScore, state.score + finishBonus);
            finishMatch();
        }
    }

    function finishMatch() {
        if (state.completed) return;
        state.completed = true;
        state.running = false;
        if (rafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        if (typeof options.onComplete === 'function') {
            options.onComplete({
                sportSlug,
                score: Math.max(0, Math.min(sportMeta.maxScore, Math.round(state.score))),
                elapsedMs: Math.max(10000, Math.round(state.elapsedMs)),
                maxStreak: state.maxStreak,
                kicksScored: state.pk.goalsScored,
                rallies: state.vr.rallies,
                hurdlesCleared: state.sr.hurdlesCleared,
                handoffsDone: state.sr.handoffsDone
            });
        }
    }

    function step(dtRaw = 0.016) {
        if (state.disposed || state.completed || paused) return;
        const dt = Math.min(0.05, Math.max(0.001, Number(dtRaw) || 0.016));
        state.elapsedMs += dt * 1000;

        if (state.feedbackTimer > 0) {
            state.feedbackTimer = Math.max(0, state.feedbackTimer - dt);
            if (state.feedbackTimer <= 0) state.feedbackBanner = '';
        }

        if (sportSlug === 'penalty-kick') stepPenaltyKick(dt);
        else if (sportSlug === 'volley-rally') stepVolleyRally(dt);
        else if (sportSlug === 'pickleball') stepPickleball(dt);
        else if (sportSlug === 'beach-tennis') stepBeachTennis(dt);
        else stepSprintRelay(dt);

        state.input.actionQueued = false;
        state.input.shotKind = 'drive';

        // Update pre-allocated sparkle particles
        for (let i = 0; i < sparkleMeshes.length; i += 1) {
            const sp = sparkleMeshes[i];
            if (sp.life <= 0) continue;
            sp.life -= dt;
            if (sp.life <= 0) {
                sp.mesh.visible = false;
            } else {
                sp.vy -= 9.5 * dt;
                sp.mesh.position.x += sp.vx * dt;
                sp.mesh.position.y += sp.vy * dt;
                sp.mesh.position.z += sp.vz * dt;
                sp.mesh.rotation.y += dt * 6;
            }
        }

        if (horizon && typeof horizon.update === 'function') {
            horizon.update(state.elapsedMs * 0.001, false);
        }

        // Keep zoomScale actively applied on every frame (never overwritten)
        if (camera) {
            applyCameraFraming();
        }

        if (typeof options.onHudTick === 'function') {
            options.onHudTick(getSnapshot());
        }
    }

    function getSnapshot() {
        return {
            sportSlug,
            score: Math.round(state.score),
            elapsedMs: Math.round(state.elapsedMs),
            streak: state.streak,
            statusPrompt: state.statusPrompt,
            feedbackBanner: state.feedbackBanner,
            kicksTaken: state.pk.kicksTaken,
            kicksTotal: state.pk.kicksTotal,
            goalsScored: state.pk.goalsScored,
            powerPct: Math.round(state.pk.power * 100),
            rallies: sportSlug === 'pickleball' ? state.pb.rallies : (sportSlug === 'beach-tennis' ? state.bt.rallies : state.vr.rallies),
            lives: state.vr.lives,
            touchCount: state.vr.touchCount,
            touchLabel: state.vr.touchLabel,
            pbPlayerScore: state.pb.playerScore,
            pbOpponentScore: state.pb.opponentScore,
            btPlayerScore: state.bt.playerScore,
            btOpponentScore: state.bt.opponentScore,
            sandAces: state.bt.sandAces,
            inKitchen: state.pb.inKitchen,
            kitchenFaults: state.pb.kitchenFaults,
            showdown: { ...state.showdown, teamScores: { ...state.showdown.teamScores } },
            liveMultiplayer: liveMultiMode,
            remotePeerCount: remotePeers.size,
            distance: Math.round(state.sr.distance),
            totalDistance: state.sr.totalDistance,
            handoffsDone: state.sr.handoffsDone,
            completed: state.completed
        };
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
            if (state.running && !state.disposed && typeof requestAnimationFrame === 'function') {
                rafId = requestAnimationFrame(tick);
            }
        };
        if (typeof requestAnimationFrame === 'function') {
            rafId = requestAnimationFrame(tick);
        }
    }

    function resize(width, height) {
        const w = Math.max(300, Number(width) || 640);
        const h = Math.max(220, Number(height) || 480);
        camState.aspect = w / h;
        applyCameraFraming();
        if (renderer && typeof renderer.setSize === 'function') {
            renderer.setSize(w, h, true);
        }
        if (renderer && renderer.domElement && renderer.domElement.style) {
            renderer.domElement.style.width = '100%';
            renderer.domElement.style.height = '100%';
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
        for (const peer of remotePeers.values()) {
            if (scene && peer.group) {
                try { scene.remove(peer.group); } catch (_err) {}
            }
        }
        remotePeers.clear();
        const avatarApi = getKoinoniaAvatarApi();
        if (avatarApi && typeof avatarApi.disposeAvatarParts === 'function') {
            for (let i = 0; i < trackedAvatarNodes.length; i += 1) {
                try { avatarApi.disposeAvatarParts(trackedAvatarNodes[i]); } catch (_err) {}
            }
        }
        trackedAvatarNodes.length = 0;
        for (let i = 0; i < geometries.length; i += 1) {
            try { if (geometries[i] && typeof geometries[i].dispose === 'function') geometries[i].dispose(); } catch (_err) {}
        }
        for (let i = 0; i < materials.length; i += 1) {
            try { if (materials[i] && typeof materials[i].dispose === 'function') materials[i].dispose(); } catch (_err) {}
        }
        geometries.length = 0;
        materials.length = 0;
        if (renderer) {
            try { if (typeof renderer.dispose === 'function') renderer.dispose(); } catch (_err) {}
            try { if (typeof renderer.forceContextLoss === 'function') renderer.forceContextLoss(); } catch (_err) {}
            renderer = null;
        }
        scene = null;
        camera = null;
    }

    return {
        sportSlug,
        state,
        initScene,
        start,
        step,
        resize,
        dispose,
        getSnapshot,
        launchPenaltyKick,
        triggerRemotePenaltyShot,
        triggerSidelineCheer,
        setShowdownState,
        shiftSprintLane,
        setZoomScale,
        adjustZoom,
        resetCamera,
        setPaused,
        syncRoomPlayers,
        applyRemotePlayerPos,
        applyRemoteShotArc,
        setLiveMultiplayerState,
        getPlayerAvatarConfig() {
            return { ...playerAvatarConfig };
        },
        getPlayerMesh() {
            return playerMesh;
        },
        getCameraState() {
            return {
                ...camState,
                fov: camera ? camera.fov : 54,
                position: camera && camera.position ? { x: camera.position.x, y: camera.position.y, z: camera.position.z } : null
            };
        },
        queueAction(shotKind = 'drive') {
            state.input.actionQueued = true;
            state.input.shotKind = shotKind === 'lob' ? 'lob' : 'drive';
        },
        setMoveVector(x, y) { state.input.joyX = Number(x) || 0; state.input.joyY = Number(y) || 0; },
        setKey(code, pressed) {
            const on = Boolean(pressed);
            if (code === 'ArrowLeft' || code === 'KeyA') state.input.left = on;
            if (code === 'ArrowRight' || code === 'KeyD') state.input.right = on;
            if (code === 'ArrowUp' || code === 'KeyW') state.input.up = on;
            if (code === 'ArrowDown' || code === 'KeyS') state.input.down = on;
        }
    };
}

const KoinoniaSportsFest = {
    overlayEl: null,
    isOpenFlag: false,
    opts: {},
    engine: null,
    boundClick: null,
    boundActionPointerDown: null,
    boundActionPointerUp: null,
    boundKeyDown: null,
    boundKeyUp: null,
    boundResize: null,
    stageCleanupFns: [],
    zoomBadgeTimer: null,
    swingHoldStartMs: 0,
    joyState: { active: false, pointerId: null },
    swipeStart: null,
    ws: null,
    wsPingTimer: null,
    wsReconnectTimer: null,
    wsReconnectAttempt: 0,
    wsManualClose: false,
    mpState: {
        lobbyOpen: false,
        cheerTrayOpen: false,
        squadChatOpen: false,
        squadChatMuted: false,
        squadChatEligibility: { eligible: false, mode: 'off', minEvents: 1, attendedCount: 0, remainingEvents: 1, reasonCode: 'SQUAD_CHAT_DISABLED' },
        chatMessages: [],
        connected: false,
        reconnecting: false,
        pingMs: null,
        selectedMode: '1v1',
        selectedVariant: 'coop',
        room: null,
        selfActorKey: null,
        selfTeam: 'sun',
        statusNote: ''
    },
    uiState: {
        view: 'playing', // 'playing' | 'result'
        sportSlug: 'penalty-kick',
        guideOpen: false,
        errorMsg: '',
        toastMsg: '',
        result: null,
        leaderboard: [],
        loadingBoard: false
    },

    getSportGuide(slug) {
        if (slug === 'beach-tennis') {
            return {
                title: '🎾 Beach Tennis',
                goal: 'Smash zero-bounce sand volleys to 7 points (Solo vs. Bot, or Live 1v1 / 2v2 Doubles) — earn Bronze, Silver (70+), or Gold (120+)!',
                steps: [
                    'Move across the sunlit sand court with the left joystick (or WASD / Arrow keys) into the glowing cyan ring.',
                    'Tap SMASH (Space) before the ball hits the sand for an overhead smash — sweet-spot timing awards an ⚡ Sand Ace! (+20 pts)!',
                    'Hold & release SMASH for a deep cross-court coastal lob over the taller beach tennis net.',
                    'Tap 🌐 Live anytime to Host a 4-letter Room Code, Join a friend, or Quick Match 1v1 / 2v2 Doubles.'
                ],
                tip: 'Never let the ball bounce on the sand! Use 📣 for quick preset sports cheers and − / + / 🔭 to zoom.'
            };
        }
        if (slug === 'pickleball') {
            return {
                title: '🏓 Coastal Pickleball',
                goal: 'Rally to 7 points on the sunlit coastal court (Solo vs. Bot, or Live 1v1 / 2v2 Doubles) — earn Bronze, Silver (70+), or Gold (120+)!',
                steps: [
                    'Move into the glowing landing ring using the left joystick (or WASD / Arrow keys).',
                    'Tap SWING (Space) for a crisp drive, or hold & release SWING for a high coastal lob.',
                    'Respect the Kitchen! Standing inside the shaded Non-Volley Zone lights the amber rim — let the ball bounce before swinging to hit a clean Kitchen Dink (volleying early triggers a Kitchen Fault!).',
                    'Tap 🌐 Live anytime to Host a 4-letter Room Code, Join a friend, or Quick Match 1v1 / 2v2 Doubles.'
                ],
                tip: 'Use 📣 for quick preset sports cheers — and − / + / 🔭 (or 2-finger pinch) to zoom your court view.'
            };
        }
        if (slug === 'volley-rally') {
            return {
                title: '🏐 Beach Volley Rally',
                goal: 'Keep the seaside rally alive in Solo (3 hearts) or Live 2v2 / 3v3 Crew mode — earn Bronze, Silver (90+), or Gold (160+)!',
                steps: [
                    'Move your athlete with the left joystick (or WASD / Arrow keys) into the glowing orange landing ring on the sand.',
                    'Tap HIT (Space) right as the volleyball descends into the ring for a Perfect Bump (+15 pts) or Clean Return (+10 pts).',
                    'Tap 🌐 Live to join 2v2 or 3v3 Co-Op / Vs with the 3-touch teamwork indicator (Bump → Set → Spike)!'
                ],
                tip: 'Use − / + / 🔭 (or 2-finger pinch) to zoom out and track high lobs across the whole beach court.'
            };
        }
        if (slug === 'sprint-relay') {
            return {
                title: '🏃 Sprint Relay Dash',
                goal: 'Race 210m down the coastal track, dodge hurdles, and nail 2 Baton Handoffs for Bronze, Silver, or Gold!',
                steps: [
                    'Tap ◀ Lane / Lane ▶ (swipe left/right or A/D) to switch cleanly between the 3 lanes.',
                    'Tap JUMP (swipe up or Space) to leap cleanly over glowing hurdles.',
                    'Hit both glowing Baton Handoff zones cleanly for +25 bonus points and a speed surge!'
                ],
                tip: 'Clear 210m under 24s for the maximum +60 finish bonus and Gold Medal!'
            };
        }
        return {
            title: '⚽ Futsal Penalty Kick',
            goal: 'Take 10 solo kicks or battle in a ⚔️ 3v3 Crew Showdown (Team Sun vs. Team Wave) — aim for the golden Top-Bin corners (+20 pts) for Bronze, Silver (80+), or Gold (130+)!',
            steps: [
                'Swipe upward toward the goal (or use ◀ Aim / Aim ▶ + tap ⚽ SHOOT / Space) to strike.',
                'Watch the power meter sweep — kicking in the sweet spot adds power and crisp loft.',
                'In ⚔️ 3v3 Crew Showdown, teams alternate rapid 12-second penalty turns while sidelined teammates cheer with 📣!',
                'Hit the golden Top-Bin corner rings for bonus points, or build consecutive goals for a streak bonus!'
            ],
            tip: 'Use 2-finger pinch or − / + / 🔭 anytime to adjust your view — 1-finger swipe stays dedicated to shooting!'
        };
    },

    syncEnginePaused() {
        if (this.engine && typeof this.engine.setPaused === 'function') {
            this.engine.setPaused(Boolean(this.uiState.guideOpen || this.mpState.lobbyOpen));
        }
    },

    setGuideOpen(flag) {
        this.uiState.guideOpen = Boolean(flag);
        this.syncEnginePaused();
        const modal = this.overlayEl && this.overlayEl.querySelector('[data-ksf-guide-modal]');
        if (modal) modal.hidden = !this.uiState.guideOpen;
    },

    setLobbyOpen(flag) {
        this.mpState.lobbyOpen = Boolean(flag);
        if (!this.mpState.lobbyOpen) {
            this.mpState.preGameWaiting = false;
        }
        this.syncEnginePaused();
        const panel = this.overlayEl && this.overlayEl.querySelector('[data-ksf-mp-panel]');
        if (panel) {
            panel.hidden = !this.mpState.lobbyOpen;
            if (this.mpState.lobbyOpen) this.updateLobbyDom();
        }
    },

    setCheerTrayOpen(flag) {
        this.mpState.cheerTrayOpen = Boolean(flag);
        const tray = this.overlayEl && this.overlayEl.querySelector('[data-ksf-cheer-tray]');
        if (tray) tray.hidden = !this.mpState.cheerTrayOpen;
    },

    updatePingMs(rttMs) {
        const safeMs = Number.isFinite(Number(rttMs)) ? Math.max(1, Math.round(Number(rttMs))) : null;
        this.mpState.pingMs = safeMs;
        if (!this.opts || !this.opts.showPingBadge || !this.overlayEl) return;
        const chip = this.overlayEl.querySelector('[data-ksf-ping-chip]');
        if (!chip) return;
        if (safeMs === null) {
            chip.hidden = true;
            chip.textContent = '-- ms';
            return;
        }
        chip.hidden = false;
        chip.textContent = `${safeMs} ms`;
        chip.className = 'ksf-ping-chip ' + (safeMs < 100 ? 'ksf-ping-chip--good' : (safeMs < 200 ? 'ksf-ping-chip--warn' : 'ksf-ping-chip--bad'));
    },

    updateReconnectPill(visible, text = 'Reconnecting...') {
        const el = this.overlayEl && this.overlayEl.querySelector('[data-ksf-reconnect-pill]');
        if (!el) return;
        el.hidden = !visible;
        el.textContent = text;
    },

    getSportsWsUrl() {
        if (this.opts && typeof this.opts.wsUrl === 'string' && this.opts.wsUrl) return this.opts.wsUrl;
        if (typeof window === 'undefined' || !window.location || !window.location.host) return null;
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${proto}//${window.location.host}/ws/koinonia/sports`;
    },

    disconnectSportsWs({ preserveState = false } = {}) {
        this.wsManualClose = !preserveState;
        if (this.wsPingTimer) {
            clearInterval(this.wsPingTimer);
            this.wsPingTimer = null;
        }
        if (this.wsReconnectTimer) {
            clearTimeout(this.wsReconnectTimer);
            this.wsReconnectTimer = null;
        }
        if (this.ws) {
            try {
                if (this.ws.readyState === 1) {
                    this.ws.send(JSON.stringify({ type: 'leave_room' }));
                }
            } catch (_err) {}
            try {
                this.ws.onopen = null;
                this.ws.onmessage = null;
                this.ws.onerror = null;
                this.ws.onclose = null;
                this.ws.close(1000, 'exit');
            } catch (_err) {}
            this.ws = null;
        }
        this.mpState.connected = false;
        if (!preserveState) {
            this.mpState.reconnecting = false;
            this.mpState.room = null;
            this.mpState.pingMs = null;
            this.mpState.squadChatOpen = false;
            this.mpState.chatMessages = [];
            this.wsReconnectAttempt = 0;
            this.renderSquadChatDrawer();
            this.updatePingMs(null);
            this.updateReconnectPill(false);
            if (this.engine && typeof this.engine.setLiveMultiplayerState === 'function') {
                this.engine.setLiveMultiplayerState({ active: false, team: 'sun', mode: 'solo' });
                if (typeof this.engine.setShowdownState === 'function') {
                    this.engine.setShowdownState(null, null);
                }
                this.engine.syncRoomPlayers([], null);
            }
        }
    },

    sendWs(payload) {
        if (!this.ws || this.ws.readyState !== 1) return false;
        try {
            this.ws.send(JSON.stringify(payload));
            return true;
        } catch (_err) {
            return false;
        }
    },

    ensureSportsWsConnected(onReadyAction = null) {
        if (this.ws && this.ws.readyState === 1) {
            if (typeof onReadyAction === 'function') onReadyAction();
            return true;
        }
        const WsCtor = (this.opts && this.opts.WebSocket) || (typeof window !== 'undefined' && window.WebSocket) || (typeof globalThis !== 'undefined' && globalThis.WebSocket);
        const wsUrl = this.getSportsWsUrl();
        if (typeof WsCtor !== 'function' || !wsUrl) {
            this.mpState.statusNote = 'Live multiplayer unavailable offline — Solo Practice is always ready!';
            this.updateLobbyDom();
            return false;
        }
        if (this.ws && this.ws.readyState === 0) {
            this._pendingWsAction = onReadyAction;
            return true;
        }
        this.wsManualClose = false;
        this._pendingWsAction = onReadyAction;
        try {
            const socket = new WsCtor(wsUrl);
            this.ws = socket;
            socket.onopen = () => {
                if (this.ws !== socket) return;
                this.mpState.connected = true;
                this.mpState.reconnecting = false;
                this.wsReconnectAttempt = 0;
                this.updateReconnectPill(false);
                this.sendWs({ type: 'ping', clientTs: Date.now() });
                if (this.wsPingTimer) clearInterval(this.wsPingTimer);
                this.wsPingTimer = setInterval(() => {
                    this.sendWs({ type: 'ping', clientTs: Date.now() });
                }, 4000);
                if (typeof this._pendingWsAction === 'function') {
                    const fn = this._pendingWsAction;
                    this._pendingWsAction = null;
                    fn();
                } else if (this.mpState.room && this.mpState.room.code) {
                    this.sendWs({ type: 'join_room', code: this.mpState.room.code });
                }
                this.updateLobbyDom();
            };
            socket.onmessage = (ev) => {
                if (this.ws !== socket) return;
                let msg = null;
                try { msg = JSON.parse(String(ev.data || '')); } catch (_err) { return; }
                this.handleWsMessage(msg);
            };
            socket.onerror = () => {
                this.mpState.statusNote = 'Connection hiccup — falling back gracefully if offline.';
                this.updateLobbyDom();
            };
            socket.onclose = () => {
                if (this.ws !== socket) return;
                this.ws = null;
                this.mpState.connected = false;
                if (this.wsPingTimer) {
                    clearInterval(this.wsPingTimer);
                    this.wsPingTimer = null;
                }
                if (!this.wsManualClose && this.isOpenFlag && this.mpState.room && this.wsReconnectAttempt < 5) {
                    this.wsReconnectAttempt += 1;
                    const delay = Math.min(12000, 1000 * Math.pow(2, this.wsReconnectAttempt - 1));
                    this.mpState.reconnecting = true;
                    this.updateReconnectPill(true, 'Reconnecting...');
                    this.wsReconnectTimer = setTimeout(() => {
                        this.wsReconnectTimer = null;
                        if (this.isOpenFlag && !this.wsManualClose) this.ensureSportsWsConnected();
                    }, delay);
                } else if (!this.wsManualClose && this.mpState.room) {
                    this.mpState.reconnecting = false;
                    this.updateReconnectPill(false);
                    this.mpState.statusNote = 'Offline — continuing cleanly in Solo mode.';
                    this.updateLobbyDom();
                }
            };
            return true;
        } catch (_err) {
            this.mpState.statusNote = 'Could not open live sports connection — Solo mode is ready!';
            this.updateLobbyDom();
            return false;
        }
    },

    handleWsMessage(msg) {
        if (!msg || typeof msg !== 'object') return;
        const type = String(msg.type || '');
        if (type === 'pong') {
            const clientTs = Number(msg.clientTs);
            if (Number.isFinite(clientTs)) {
                this.updatePingMs(Math.max(1, Date.now() - clientTs));
            }
            return;
        }
        if (type === 'welcome') {
            this.mpState.selfActorKey = msg.actorKey || this.mpState.selfActorKey;
            return;
        }
        if (type === 'error') {
            if (msg.eligibility) {
                this.mpState.squadChatEligibility = msg.eligibility;
                if (this.mpState.squadChatOpen) this.renderSquadChatDrawer();
            }
            this.mpState.statusNote = String(msg.error || 'Unable to complete room action.');
            this.updateLobbyDom();
            return;
        }
        if (type === 'room_joined' || type === 'room_state' || type === 'match_started') {
            if (msg.room) {
                this.mpState.room = msg.room;
                if (msg.selfActorKey) this.mpState.selfActorKey = msg.selfActorKey;
                if (msg.selfTeam) this.mpState.selfTeam = msg.selfTeam;
                if (msg.squadChatEligibility) this.mpState.squadChatEligibility = msg.squadChatEligibility;
                this.mpState.statusNote = type === 'match_started' ? 'Match Live!' : `Room ${msg.room.code} ready`;
                if (this.engine) {
                    this.engine.setLiveMultiplayerState({
                        active: msg.room.status === 'playing' || (msg.room.players && msg.room.players.length > 1),
                        team: this.mpState.selfTeam,
                        mode: msg.room.mode,
                        variant: msg.room.variant
                    });
                    if (msg.room.showdown && typeof this.engine.setShowdownState === 'function') {
                        this.engine.setShowdownState(msg.room.showdown, this.mpState.selfActorKey);
                    }
                    this.engine.syncRoomPlayers(msg.room.players || [], this.mpState.selfActorKey);
                }
                if (type === 'match_started') {
                    this.setLobbyOpen(false);
                }
                this.updateLobbyDom();
                if (this.mpState.squadChatOpen) this.renderSquadChatDrawer();
            }
            return;
        }
        if (type === 'turn_result') {
            if (this.engine && msg.actorKey !== this.mpState.selfActorKey && typeof this.engine.triggerRemotePenaltyShot === 'function') {
                this.engine.triggerRemotePenaltyShot({
                    aimX: msg.aimX,
                    power: msg.power,
                    scored: Boolean(msg.scored),
                    quality: msg.quality,
                    displayName: msg.displayName || 'Friend'
                });
            }
            if (this.overlayEl && msg.teamScores) {
                const fb = this.overlayEl.querySelector('[data-ksf-feedback]');
                if (fb) {
                    const tag = msg.timedOut ? '⏱️ Turn timed out' : (msg.scored ? `⚽ ${String(msg.displayName || 'Friend')} +${Number(msg.points) || 0}!` : `🧤 ${String(msg.displayName || 'Friend')} missed!`);
                    fb.textContent = tag;
                    fb.hidden = false;
                }
            }
            return;
        }
        if (type === 'showdown_state') {
            if (msg.room) this.mpState.room = msg.room;
            if (this.engine && typeof this.engine.setShowdownState === 'function') {
                this.engine.setShowdownState(msg.showdown || (msg.room && msg.room.showdown) || null, this.mpState.selfActorKey);
                if (msg.room && Array.isArray(msg.room.players)) {
                    this.engine.syncRoomPlayers(msg.room.players, this.mpState.selfActorKey);
                }
            }
            if (this.engine) this.updateHud(this.engine.getSnapshot());
            this.updateLobbyDom();
            return;
        }
        if (type === 'player_pos') {
            if (this.engine && typeof this.engine.applyRemotePlayerPos === 'function') {
                this.engine.applyRemotePlayerPos(msg);
            }
            return;
        }
        if (type === 'shot_arc') {
            if (this.engine && typeof this.engine.applyRemoteShotArc === 'function') {
                this.engine.applyRemoteShotArc(msg);
            }
            return;
        }
        if (type === 'rally_point') {
            if (this.mpState.room && msg.scores) {
                this.mpState.room.scores = { ...msg.scores };
            }
            if (this.engine && this.engine.state && this.engine.state.pb && msg.scores) {
                const isWave = this.mpState.selfTeam === 'wave';
                this.engine.state.pb.playerScore = isWave ? msg.scores.wave : msg.scores.sun;
                this.engine.state.pb.opponentScore = isWave ? msg.scores.sun : msg.scores.wave;
            }
            if (this.engine && this.engine.state && this.engine.state.bt && msg.scores) {
                const isWave = this.mpState.selfTeam === 'wave';
                this.engine.state.bt.playerScore = isWave ? msg.scores.wave : msg.scores.sun;
                this.engine.state.bt.opponentScore = isWave ? msg.scores.sun : msg.scores.wave;
            }
            if (msg.reason === 'kitchen_fault' && this.overlayEl) {
                const fb = this.overlayEl.querySelector('[data-ksf-feedback]');
                if (fb) { fb.textContent = '🚫 Kitchen Fault!'; fb.hidden = false; }
            }
            return;
        }
        if (type === 'preset_cheer') {
            if (this.engine && typeof this.engine.triggerSidelineCheer === 'function') {
                this.engine.triggerSidelineCheer(msg.team || null);
            }
            const cheerText = `${String(msg.displayName || 'Friend')}: ${String(msg.cheer || '')}`;
            const fb = this.overlayEl && this.overlayEl.querySelector('[data-ksf-feedback]');
            if (fb) {
                fb.textContent = `📣 ${cheerText}`;
                fb.hidden = false;
            }
            return;
        }
        if (type === 'tactical_callout') {
            const calloutText = `${String(msg.displayName || 'Friend')}: ${String(msg.callout || '')}`;
            const fb = this.overlayEl && this.overlayEl.querySelector('[data-ksf-feedback]');
            if (fb) {
                fb.textContent = `⚡ ${calloutText}`;
                fb.hidden = false;
            }
            if (typeof triggerControlFeedback === 'function') triggerControlFeedback('interact');
            return;
        }
        if (type === 'squad_chat') {
            this.mpState.chatMessages.push({
                id: msg.id || String(Date.now()),
                actorKey: msg.actorKey || '',
                displayName: msg.displayName || 'Friend',
                color: msg.color || 'gold',
                text: msg.text || '',
                serverTs: msg.serverTs || Date.now()
            });
            if (this.mpState.chatMessages.length > 30) {
                this.mpState.chatMessages.splice(0, this.mpState.chatMessages.length - 30);
            }
            if (!this.mpState.squadChatMuted) {
                if (this.mpState.squadChatOpen) {
                    this.renderSquadChatDrawer();
                } else {
                    const fb = this.overlayEl && this.overlayEl.querySelector('[data-ksf-feedback]');
                    if (fb) {
                        fb.textContent = `💬 ${String(msg.displayName || 'Friend')}: ${String(msg.text || '')}`;
                        fb.hidden = false;
                    }
                }
            }
        }
    },

    sendPresetCheer(cheer) {
        if (!SPORTS_PRESET_CHEERS.includes(cheer)) return;
        this.setCheerTrayOpen(false);
        if (this.mpState.connected && this.mpState.room) {
            this.sendWs({ type: 'preset_cheer', cheer });
        } else {
            const fb = this.overlayEl && this.overlayEl.querySelector('[data-ksf-feedback]');
            if (fb) {
                fb.textContent = `📣 ${cheer}`;
                fb.hidden = false;
            }
        }
    },

    sendTacticalCallout(callout) {
        if (!SPORTS_TACTICAL_CALLOUTS.includes(callout)) return;
        this.setCheerTrayOpen(false);
        if (this.mpState.connected && this.mpState.room) {
            this.sendWs({ type: 'tactical_callout', callout });
        } else {
            const fb = this.overlayEl && this.overlayEl.querySelector('[data-ksf-feedback]');
            if (fb) {
                fb.textContent = `⚡ ${callout}`;
                fb.hidden = false;
            }
        }
    },

    sendSquadChat(rawText) {
        if (!this.mpState.room || !this.mpState.squadChatEligibility || !this.mpState.squadChatEligibility.eligible) return false;
        const clean = String(rawText == null ? '' : rawText).replace(/[\x00-\x1F\x7F]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!clean || clean.length > 100) return false;
        return this.sendWs({ type: 'squad_chat', text: clean });
    },

    renderSquadChatDrawer() {
        if (!this.overlayEl) return;
        const drawer = this.overlayEl.querySelector('[data-ksf-squad-chat-drawer="1"]');
        if (!drawer) return;
        if (!this.mpState.squadChatOpen || !this.mpState.room) {
            drawer.hidden = true;
            drawer.innerHTML = '';
            return;
        }
        const elig = this.mpState.squadChatEligibility || { eligible: false, mode: 'off', minEvents: 1, attendedCount: 0, remainingEvents: 1, reasonCode: 'SQUAD_CHAT_DISABLED' };
        let bodyHtml = '';
        if (elig.eligible) {
            const listHtml = this.mpState.squadChatMuted
                ? '<div class="k-squad-chat-empty">🔇 Room chat is muted for this session. Tap Unmute to view messages.</div>'
                : (this.mpState.chatMessages.length > 0
                    ? this.mpState.chatMessages.map((m) => `<div class="k-squad-chat-msg"><strong>${escapeHtml(m.displayName || 'Friend')}:</strong> <span>${escapeHtml(m.text || '')}</span></div>`).join('')
                    : '<div class="k-squad-chat-empty">Ephemeral room chat — messages vanish when the room closes.</div>');
            bodyHtml = `
                <div class="k-squad-chat-log" data-ksf-squad-chat-log="1">${listHtml}</div>
                <div class="k-squad-chat-compose">
                    <input type="text" class="k-squad-chat-input" data-ksf-squad-chat-input="1" maxlength="100" placeholder="Message squad (max 100 chars)..." autocomplete="off" aria-label="Squad Chat Message">
                    <button type="button" class="k-squad-chat-send" data-ksf-squad-chat-send="1">Send</button>
                </div>
            `;
        } else if (elig.reasonCode === 'FACE_TO_FACE_REQUIRED') {
            bodyHtml = `
                <div class="k-squad-chat-lock-card">
                    <p>🔒 Squad Chat unlocks after attending <strong>${Number(elig.minEvents) || 1}</strong> face-to-face FOG gathering(s)! Progress: <strong>${Number(elig.attendedCount) || 0} / ${Number(elig.minEvents) || 1}</strong> — Join our next gathering in person to unlock!</p>
                    <p class="k-squad-chat-lock-hint">Meanwhile, tap <strong>⚡ Tactical Callouts</strong> (📣) for instant 1-tap play calls!</p>
                </div>
            `;
        } else {
            const lockCopy = elig.reasonCode === 'SQUAD_CHAT_ADULTS_ONLY'
                ? '🔒 Squad Chat is currently set to 18+ verified members.'
                : (elig.reasonCode === 'GUEST_CHAT_LOCKED'
                    ? '🔒 Sign in with a verified FOG member account to unlock Squad Chat.'
                    : '🔒 Squad Chat is currently turned off by ministry leaders.');
            bodyHtml = `
                <div class="k-squad-chat-lock-card">
                    <p>${escapeHtml(lockCopy)}</p>
                    <p class="k-squad-chat-lock-hint">Use <strong>⚡ Tactical Callouts</strong> (📣) for instant zero-lag court calls!</p>
                </div>
            `;
        }
        drawer.innerHTML = `
            <div class="k-squad-chat-head">
                <strong>💬 Squad Chat</strong>
                <div class="k-squad-chat-head-actions">
                    ${elig.eligible ? `<button type="button" class="k-squad-chat-mute-btn${this.mpState.squadChatMuted ? ' is-muted' : ''}" data-ksf-squad-chat-mute="1">${this.mpState.squadChatMuted ? '🔊 Unmute' : '🔇 Mute Room Chat'}</button>` : ''}
                    <button type="button" class="k-squad-chat-close-btn" data-ksf-squad-chat-close="1" aria-label="Close Squad Chat">✕</button>
                </div>
            </div>
            ${bodyHtml}
        `;
        drawer.hidden = false;
        const logEl = drawer.querySelector('[data-ksf-squad-chat-log="1"]');
        if (logEl) logEl.scrollTop = logEl.scrollHeight;
    },

    updateLobbyDom() {
        if (!this.overlayEl) return;
        const body = this.overlayEl.querySelector('[data-ksf-mp-body]');
        if (!body) return;
        const meta = getSportMeta(this.uiState.sportSlug);
        const isRacketSport = meta.slug === 'pickleball' || meta.slug === 'beach-tennis';
        const isShowdown = meta.slug === 'penalty-kick';
        const modes = isRacketSport
            ? [{ mode: '1v1', variant: 'vs', label: '1v1 Live' }, { mode: '2v2', variant: 'vs', label: '2v2 Doubles' }]
            : (isShowdown
                ? [{ mode: 'showdown_3v3', variant: 'showdown', label: '⚔️ 3v3 Crew Showdown' }]
                : [
                    { mode: '2v2', variant: 'coop', label: '2v2 Co-Op' },
                    { mode: '3v3', variant: 'coop', label: '3v3 Co-Op' },
                    { mode: '2v2', variant: 'vs', label: '2v2 Vs' },
                    { mode: '3v3', variant: 'vs', label: '3v3 Vs' }
                ]);

        const room = this.mpState.room;
        if (room) {
            const isHost = room.hostActorKey === this.mpState.selfActorKey;
            const playersHtml = (room.players || []).map((p) => `
                <div class="ksf-mp-player">
                    <strong>${escapeHtml(p.displayName)} ${p.isHost ? '👑' : ''}</strong>
                    <span>${p.team === 'sun' ? '☀️ Team Sun' : '🌊 Team Wave'} · ${p.ready ? '✅ Ready' : 'Waiting'}</span>
                </div>
            `).join('');
            const modeTag = room.mode === 'showdown_3v3' ? '3v3 SHOWDOWN' : room.mode.toUpperCase();
            body.innerHTML = `
                <div class="ksf-mp-room-code">
                    <div>
                        <small style="display:block;color:#0F766E;font-weight:700;">LIVE PARTY SQUAD (${escapeHtml(modeTag)})</small>
                        <strong style="font-size:1.05rem;">🤝 Match Room Connected</strong>
                    </div>
                    <span class="eh-sports-live-badge">${Number(room.playerCount)}/${Number(room.maxPlayers)} Players</span>
                </div>
                <div class="ksf-mp-roster">${playersHtml}</div>
                ${this.mpState.statusNote ? `<div class="kst-note">${escapeHtml(this.mpState.statusNote)}</div>` : ''}
                <div class="kst-actions">
                    <button type="button" class="kst-btn kst-btn--secondary" data-ksf-mp-ready="1">✅ Toggle Ready</button>
                    <button type="button" class="kst-btn kst-btn--secondary" data-ksf-squad-chat-toggle="1">💬 Squad</button>
                    ${isHost ? `<button type="button" class="kst-btn kst-btn--primary" data-ksf-mp-start="1">▶ Start Match</button>` : ''}
                    <button type="button" class="kst-btn kst-btn--ghost" data-ksf-mp-leave="1">Leave Room</button>
                </div>
            `;
            return;
        }

        const modePillsHtml = modes.map((m) => {
            const active = this.mpState.selectedMode === m.mode && (!isRacketSport && !isShowdown ? this.mpState.selectedVariant === m.variant : true);
            return `<button type="button" class="ksf-mp-mode-btn ${active ? 'is-active' : ''}" data-ksf-mp-mode="${escapeHtml(m.mode)}" data-ksf-mp-variant="${escapeHtml(m.variant)}">${escapeHtml(m.label)}</button>`;
        }).join('');

        const soloBtnLabel = isShowdown
            ? (this.mpState.preGameWaiting ? '▶ Play Solo (10 Kicks)' : '▶ Resume Solo (10 Kicks)')
            : (this.mpState.preGameWaiting ? '▶ Play Solo Game' : '▶ Resume Solo Game');
        const dividerLabel = isShowdown ? 'OR ⚔️ 3v3 CREW SHOWDOWN' : 'OR LIVE CO-OP / BATTLE';
        body.innerHTML = `
            <div class="ksf-mp-section">
                <button type="button" class="kst-btn kst-btn--primary" data-ksf-mp-close="1" style="width:100%;">${soloBtnLabel}</button>
            </div>
            <div class="ksf-mp-divider"><span>${dividerLabel}</span></div>
            <div class="ksf-mp-modes">${modePillsHtml}</div>
            <button type="button" class="kst-btn kst-btn--primary" data-ksf-open-party-room="1" data-ksf-open-online-lobby="1" style="width:100%;margin-top:4px;">🤝 Play with Friends (Party Room)</button>
            <div class="kst-actions" style="margin-top:6px;">
                <button type="button" class="kst-btn kst-btn--secondary" data-ksf-mp-quick="1" style="width:100%;">⚡ Quick Match</button>
            </div>
            ${this.mpState.statusNote ? `<div class="kst-note">${escapeHtml(this.mpState.statusNote)}</div>` : ''}
            <button type="button" class="kst-btn kst-btn--ghost" data-ksf-close="1">← Back to Play Sports</button>
        `;
    },

    isOpen() {
        return Boolean(this.isOpenFlag);
    },

    open(options = {}) {
        this.opts = (options && typeof options === 'object') ? options : {};
        this.isOpenFlag = true;
        const meta = getSportMeta(this.opts.sportSlug);
        this.uiState.sportSlug = meta.slug;
        this.uiState.errorMsg = '';
        this.uiState.toastMsg = '';
        this.uiState.result = null;
        this.uiState.leaderboard = [];
        this.mpState.lobbyOpen = false;
        this.mpState.cheerTrayOpen = false;
        this.mpState.selectedMode = (meta.slug === 'pickleball' || meta.slug === 'beach-tennis')
            ? '1v1'
            : (meta.slug === 'penalty-kick' ? 'showdown_3v3' : '2v2');
        this.mpState.selectedVariant = (meta.slug === 'pickleball' || meta.slug === 'beach-tennis')
            ? 'vs'
            : (meta.slug === 'penalty-kick' ? 'showdown' : 'coop');
        this.mpState.statusNote = '';
        this.ensureOverlay();
        this.launchSport(this.uiState.sportSlug);
        const rawAutoRoomCode = this.opts && (this.opts.autoJoinRoomCode || this.opts.joinRoomCode);
        const skipLobby = Boolean(this.opts && (this.opts.skipPreGameLobby || this.opts.skipLobby === true));
        const shouldShowPreGame = Boolean(
            !skipLobby && meta.supportsMultiplayer && (
                this.opts.openLobbyFirst === true ||
                (meta.slug !== 'penalty-kick' && !this.opts.THREE && this.opts.skipLobby !== true)
            )
        );
        if (shouldShowPreGame) {
            this.mpState.preGameWaiting = true;
            this.setLobbyOpen(true);
        } else {
            this.mpState.preGameWaiting = false;
            this.setLobbyOpen(false);
        }
        if (rawAutoRoomCode && meta.supportsMultiplayer) {
            const internalCode = String(rawAutoRoomCode).trim().toUpperCase();
            if (!skipLobby) this.setLobbyOpen(true);
            this.ensureSportsWsConnected(() => {
                this.sendWs({
                    type: 'create_room',
                    sportSlug: this.uiState.sportSlug,
                    mode: this.mpState.selectedMode,
                    variant: this.mpState.selectedVariant,
                    roomCode: internalCode,
                    quickMatch: false
                });
            });
        }
    },

    close() {
        if (!this.isOpenFlag) return;
        this.isOpenFlag = false;
        this.teardownEngine();
        this.unbindListeners();
        if (this.overlayEl && this.overlayEl.parentNode) {
            this.overlayEl.parentNode.removeChild(this.overlayEl);
        }
        this.overlayEl = null;
        if (this.opts && typeof this.opts.onClose === 'function') {
            this.opts.onClose();
        }
    },

    teardownEngine() {
        this.disconnectSportsWs({ preserveState: false });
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
        if (this.engine) {
            this.engine.dispose();
            this.engine = null;
        }
    },

    showZoomFeedback(scale) {
        const badge = this.overlayEl && this.overlayEl.querySelector('[data-ksf-zoom-badge]');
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
            this.overlayEl.style.zIndex = '13380';
            return;
        }
        const existing = document.getElementById(OVERLAY_ID);
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        this.overlayEl = document.createElement('div');
        this.overlayEl.id = OVERLAY_ID;
        this.overlayEl.className = 'ksf-overlay';
        this.overlayEl.hidden = false;
        this.overlayEl.style.display = 'flex';
        this.overlayEl.style.zIndex = '13380';
        this.overlayEl.setAttribute('role', 'dialog');
        this.overlayEl.setAttribute('aria-modal', 'true');
        this.overlayEl.setAttribute('aria-label', 'Sports Fest Stadium 3D Arcade');
        document.body.appendChild(this.overlayEl);
        this.bindListeners();
    },

    unbindListeners() {
        if (this.overlayEl && this.boundClick) {
            this.overlayEl.removeEventListener('click', this.boundClick);
            if (this.boundActionPointerDown) this.overlayEl.removeEventListener('pointerdown', this.boundActionPointerDown);
            if (this.boundActionPointerUp) this.overlayEl.removeEventListener('pointerup', this.boundActionPointerUp);
        }
        if (this.boundKeyDown) window.removeEventListener('keydown', this.boundKeyDown);
        if (this.boundKeyUp) window.removeEventListener('keyup', this.boundKeyUp);
        if (this.boundResize) {
            window.removeEventListener('resize', this.boundResize);
            window.removeEventListener('orientationchange', this.boundResize);
        }
        this.boundClick = null;
        this.boundActionPointerDown = null;
        this.boundActionPointerUp = null;
        this.boundKeyDown = null;
        this.boundKeyUp = null;
        this.boundResize = null;
    },

    openMatchExitConfirm() {
        if (!this.overlayEl) {
            this.close();
            return;
        }
        let box = this.overlayEl.querySelector('[data-ksf-exit-confirm="1"]');
        if (!box && typeof document !== 'undefined') {
            box = document.createElement('div');
            box.className = 'k-match-exit-confirm';
            box.setAttribute('data-ksf-exit-confirm', '1');
            box.innerHTML = `
                <div class="k-match-exit-confirm__card" role="dialog" aria-modal="true" aria-label="Leave active co-op match">
                    <h4>Leave active co-op match?</h4>
                    <p>You are in a live multiplayer match right now. Leave and disconnect from this room?</p>
                    <div class="k-match-exit-confirm__actions">
                        <button type="button" class="kst-btn kst-btn--primary" data-ksf-stay-match="1">Stay in Match</button>
                        <button type="button" class="kst-btn kst-btn--ghost" data-ksf-confirm-leave-match="1">Leave Match</button>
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
            if (target.closest('[data-ksf-stay-match]')) {
                const box = this.overlayEl && this.overlayEl.querySelector('[data-ksf-exit-confirm="1"]');
                if (box) box.remove();
                return;
            }
            if (target.closest('[data-ksf-confirm-leave-match]')) {
                this.close();
                return;
            }
            if (target.closest('[data-ksf-close]')) {
                if (this.uiState && this.uiState.view === 'playing' && this.mpState && this.mpState.room) {
                    this.openMatchExitConfirm();
                    return;
                }
                this.close();
                return;
            }
            if (target.closest('[data-ksf-open-guide]')) {
                this.setGuideOpen(true);
                return;
            }
            if (target.closest('[data-ksf-resume-guide]')) {
                this.setGuideOpen(false);
                return;
            }
            if (target.closest('[data-ksf-open-mp]')) {
                this.setLobbyOpen(!this.mpState.lobbyOpen);
                return;
            }
            if (target.closest('[data-ksf-mp-close]')) {
                this.setLobbyOpen(false);
                return;
            }
            const modeBtn = target.closest('[data-ksf-mp-mode]');
            if (modeBtn) {
                this.mpState.selectedMode = modeBtn.getAttribute('data-ksf-mp-mode') || this.mpState.selectedMode;
                this.mpState.selectedVariant = modeBtn.getAttribute('data-ksf-mp-variant') || this.mpState.selectedVariant;
                this.updateLobbyDom();
                return;
            }
            if (target.closest('[data-ksf-open-online-lobby]')) {
                const slug = (this.uiState && this.uiState.sportSlug) || 'pickleball';
                const modeMap = {
                    pickleball: 'pickleball',
                    'volley-rally': 'beach_volley',
                    'beach-tennis': 'beach_tennis',
                    hoops: 'hoops_showdown',
                    'penalty-kick': 'penalty_showdown'
                };
                const mode = modeMap[slug] || 'pickleball';
                const rc = (this.mpState && this.mpState.roomCode) || '';
                if (typeof window !== 'undefined' && window.EmberHaven3D && typeof window.EmberHaven3D.openGamePartyRoom === 'function') {
                    this.close();
                    void window.EmberHaven3D.openGamePartyRoom({ gameMode: mode, subMode: this.mpState.selectedMode || '' });
                } else if (typeof window !== 'undefined' && window.EmberHaven3D && typeof window.EmberHaven3D.openOnlineLobbyModal === 'function') {
                    this.close();
                    void window.EmberHaven3D.openOnlineLobbyModal({ mode, roomCode: rc });
                }
                return;
            }
            if (target.closest('[data-ksf-mp-host]')) {
                this.ensureSportsWsConnected(() => {
                    this.sendWs({
                        type: 'create_room',
                        sportSlug: this.uiState.sportSlug,
                        mode: this.mpState.selectedMode,
                        variant: this.mpState.selectedVariant,
                        quickMatch: false
                    });
                });
                return;
            }
            if (target.closest('[data-ksf-mp-quick]')) {
                this.ensureSportsWsConnected(() => {
                    this.sendWs({
                        type: 'create_room',
                        sportSlug: this.uiState.sportSlug,
                        mode: this.mpState.selectedMode,
                        variant: this.mpState.selectedVariant,
                        quickMatch: true
                    });
                });
                return;
            }
            if (target.closest('[data-ksf-mp-join]')) {
                const inp = this.overlayEl && this.overlayEl.querySelector('[data-ksf-mp-code-input]');
                const code = inp ? String(inp.value || '').trim().toUpperCase().replace(/[^A-Z]/g, '') : '';
                if (code.length !== 4) {
                    this.mpState.statusNote = 'Enter a 4-letter Room Code (e.g. ABCD).';
                    this.updateLobbyDom();
                    return;
                }
                this.ensureSportsWsConnected(() => {
                    this.sendWs({ type: 'join_room', code });
                });
                return;
            }
            if (target.closest('[data-ksf-mp-ready]')) {
                const cur = this.mpState.room && Array.isArray(this.mpState.room.players)
                    ? this.mpState.room.players.find((p) => p.actorKey === this.mpState.selfActorKey)
                    : null;
                this.sendWs({ type: 'set_ready', ready: !(cur && cur.ready) });
                return;
            }
            if (target.closest('[data-ksf-mp-start]')) {
                this.sendWs({ type: 'start_match' });
                return;
            }
            if (target.closest('[data-ksf-mp-leave]')) {
                this.disconnectSportsWs({ preserveState: false });
                this.mpState.statusNote = 'Left live room — back in Solo mode.';
                this.updateLobbyDom();
                return;
            }
            if (target.closest('[data-ksf-toggle-cheers]')) {
                this.setCheerTrayOpen(!this.mpState.cheerTrayOpen);
                if (this.mpState.cheerTrayOpen && this.mpState.squadChatOpen) {
                    this.mpState.squadChatOpen = false;
                    this.renderSquadChatDrawer();
                }
                return;
            }
            const calloutBtn = target.closest('[data-ksf-callout]');
            if (calloutBtn) {
                this.sendTacticalCallout(calloutBtn.getAttribute('data-ksf-callout') || '');
                return;
            }
            const cheerBtn = target.closest('[data-ksf-cheer]');
            if (cheerBtn) {
                this.sendPresetCheer(cheerBtn.getAttribute('data-ksf-cheer') || '');
                return;
            }
            if (target.closest('[data-ksf-squad-chat-toggle]')) {
                this.mpState.squadChatOpen = !this.mpState.squadChatOpen;
                if (this.mpState.squadChatOpen && this.mpState.cheerTrayOpen) {
                    this.setCheerTrayOpen(false);
                }
                this.renderSquadChatDrawer();
                return;
            }
            if (target.closest('[data-ksf-squad-chat-close]')) {
                this.mpState.squadChatOpen = false;
                this.renderSquadChatDrawer();
                return;
            }
            if (target.closest('[data-ksf-squad-chat-mute]')) {
                this.mpState.squadChatMuted = !this.mpState.squadChatMuted;
                this.renderSquadChatDrawer();
                return;
            }
            if (target.closest('[data-ksf-squad-chat-send]')) {
                const inp = this.overlayEl && this.overlayEl.querySelector('[data-ksf-squad-chat-input="1"]');
                if (inp) {
                    const sent = this.sendSquadChat(inp.value);
                    if (sent) inp.value = '';
                }
                return;
            }
            if (target.closest('[data-ksf-zoom-out]')) {
                if (this.engine) this.showZoomFeedback(this.engine.adjustZoom(0.16));
                return;
            }
            if (target.closest('[data-ksf-zoom-in]')) {
                if (this.engine) this.showZoomFeedback(this.engine.adjustZoom(-0.16));
                return;
            }
            if (target.closest('[data-ksf-zoom-reset]')) {
                if (this.engine) this.showZoomFeedback(this.engine.resetCamera());
                return;
            }
            const switchBtn = target.closest('[data-ksf-switch-sport]');
            if (switchBtn) {
                this.launchSport(switchBtn.getAttribute('data-ksf-switch-sport'));
                return;
            }
            if (target.closest('[data-ksf-play-again]')) {
                this.launchSport(this.uiState.sportSlug);
                return;
            }
            if (target.closest('[data-ksf-action]')) {
                if ((Date.now() - (this._lastActionPtrAt || 0)) < 450) return;
                if (this.engine) this.engine.queueAction('drive');
                return;
            }
            if (target.closest('[data-ksf-lane-left]')) {
                if (this.engine) this.engine.shiftSprintLane(-1);
                return;
            }
            if (target.closest('[data-ksf-lane-right]')) {
                if (this.engine) this.engine.shiftSprintLane(1);
                return;
            }
            if (target.closest('[data-ksf-aim-left]')) {
                if (this.engine && this.engine.state && this.engine.state.pk) {
                    this.engine.state.pk.aimX = Math.max(-2.8, this.engine.state.pk.aimX - 0.55);
                }
                return;
            }
            if (target.closest('[data-ksf-aim-right]')) {
                if (this.engine && this.engine.state && this.engine.state.pk) {
                    this.engine.state.pk.aimX = Math.min(2.8, this.engine.state.pk.aimX + 0.55);
                }
                return;
            }
            if (target.closest('[data-ksf-share-postcard]')) {
                void this.shareSportsPostcard();
                return;
            }
            if (target.closest('[data-ksf-guest-register]')) {
                const url = `/play/join?return=/play`;
                if (typeof window !== 'undefined' && window.location && typeof window.location.assign === 'function') {
                    window.location.assign(url);
                }
            }
        };
        this.overlayEl.addEventListener('click', this.boundClick);
        this.boundActionPointerDown = (e) => {
            const target = e && e.target && typeof e.target.closest === 'function' ? e.target : null;
            if (!target) return;
            if (target.closest('[data-ksf-action]')) {
                if (typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof e.stopPropagation === 'function') e.stopPropagation();
                this._lastActionPtrAt = Date.now();
                if (this.uiState.sportSlug === 'pickleball' || this.uiState.sportSlug === 'beach-tennis') {
                    this.swingHoldStartMs = Date.now();
                } else if (this.engine) {
                    this.engine.queueAction('drive');
                }
            }
        };
        this.boundActionPointerUp = (e) => {
            if ((this.uiState.sportSlug !== 'pickleball' && this.uiState.sportSlug !== 'beach-tennis') || !this.swingHoldStartMs) return;
            const heldMs = Date.now() - this.swingHoldStartMs;
            this.swingHoldStartMs = 0;
            if (this.engine) this.engine.queueAction(heldMs >= 240 ? 'lob' : 'drive');
        };
        this.overlayEl.addEventListener('pointerdown', this.boundActionPointerDown);
        this.overlayEl.addEventListener('pointerup', this.boundActionPointerUp);

        this.boundKeyDown = (e) => {
            if (!this.isOpenFlag) return;
            if (e.key === 'Escape') {
                if (this.uiState.guideOpen) {
                    this.setGuideOpen(false);
                    return;
                }
                if (this.mpState.lobbyOpen) {
                    this.setLobbyOpen(false);
                    return;
                }
                this.close();
                return;
            }
            if (!this.engine || this.uiState.guideOpen || this.mpState.lobbyOpen) return;
            this.engine.setKey(e.code, true);
            if (this.uiState.sportSlug === 'sprint-relay') {
                if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.engine.shiftSprintLane(-1);
                if (e.code === 'ArrowRight' || e.code === 'KeyD') this.engine.shiftSprintLane(1);
                if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') this.engine.queueAction();
            } else if (e.code === 'Space' || e.code === 'Enter') {
                this.engine.queueAction(e.shiftKey ? 'lob' : 'drive');
            }
        };
        this.boundKeyUp = (e) => {
            if (this.engine) this.engine.setKey(e.code, false);
        };
        this.boundResize = () => {
            if (this.engine && this.overlayEl) {
                const host = this.overlayEl.querySelector('[data-ksf-canvas-host]');
                if (host) this.engine.resize(host.clientWidth, host.clientHeight);
            }
        };
        window.addEventListener('keydown', this.boundKeyDown);
        window.addEventListener('keyup', this.boundKeyUp);
        window.addEventListener('resize', this.boundResize);
        window.addEventListener('orientationchange', this.boundResize);
    },

    launchSport(sportSlug) {
        this.teardownEngine();
        const meta = getSportMeta(sportSlug);
        this.uiState.sportSlug = meta.slug;
        this.uiState.view = 'playing';
        this.uiState.guideOpen = false;
        this.uiState.errorMsg = '';
        this.uiState.toastMsg = '';
        this.uiState.result = null;
        this.mpState.lobbyOpen = false;
        this.mpState.cheerTrayOpen = false;
        this.mpState.selectedMode = (meta.slug === 'pickleball' || meta.slug === 'beach-tennis')
            ? '1v1'
            : (meta.slug === 'penalty-kick' ? 'showdown_3v3' : '2v2');
        this.mpState.selectedVariant = (meta.slug === 'pickleball' || meta.slug === 'beach-tennis')
            ? 'vs'
            : (meta.slug === 'penalty-kick' ? 'showdown' : 'coop');
        this.render();

        const host = this.overlayEl && this.overlayEl.querySelector('[data-ksf-canvas-host]');
        const resolvedAvatar = normalizeSportsAvatarConfig(this.opts.avatar || this.opts.avatarConfig || null);
        this.engine = createSportsFestEngine({
            THREE: this.opts.THREE || (typeof window !== 'undefined' && window.THREE) || DEFAULT_THREE,
            sportSlug: meta.slug,
            graphicsMode: this.opts.graphicsMode || 'standard',
            avatar: resolvedAvatar,
            avatarConfig: resolvedAvatar,
            displayName: this.opts.displayName || 'Friend',
            muted: Boolean(this.opts.muted),
            onHudTick: (snap) => this.updateHud(snap),
            onComplete: (summary) => { void this.handleMatchComplete(summary); },
            onLocalPlayerPos: (pos) => {
                if (this.mpState.connected && this.mpState.room) {
                    this.sendWs({ type: 'player_pos', x: pos.x, z: pos.z, swing: Boolean(pos.swing) });
                }
            },
            onLocalShotArc: (arc) => {
                if (this.mpState.connected && this.mpState.room) {
                    this.sendWs({ type: 'shot_arc', ...arc });
                }
            },
            onLocalRallyPoint: (pt) => {
                if (this.mpState.connected && this.mpState.room) {
                    this.sendWs({ type: 'rally_point', ...pt });
                }
            },
            onShowdownTurnShot: (shot) => {
                if (this.mpState.connected && this.mpState.room) {
                    this.sendWs({ type: 'turn_shot', ...shot });
                }
            }
        });

        const mounted = this.engine.initScene(host);
        if (!mounted) {
            this.teardownEngine();
            this.uiState.errorMsg = '3D Stadium WebGL canvas could not start on this device. Try Eco mode or refresh.';
            this.render();
            return false;
        }
        if (host) {
            const w = host.clientWidth || (typeof window !== 'undefined' && window.innerWidth) || 640;
            const h = host.clientHeight || (typeof window !== 'undefined' && window.innerHeight) || 480;
            this.engine.resize(w, h);
            if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => {
                    if (this.engine && host) {
                        this.engine.resize(
                            host.clientWidth || (typeof window !== 'undefined' && window.innerWidth) || w,
                            host.clientHeight || (typeof window !== 'undefined' && window.innerHeight) || h
                        );
                    }
                });
            }
        }
        this.bindStageGestures(host);
        if (meta.slug === 'volley-rally' || meta.slug === 'pickleball' || meta.slug === 'beach-tennis') this.bindVolleyJoystick();
        this.engine.start();
        return true;
    },

    bindStageGestures(host) {
        if (!host) return;
        const activePointers = new Map();
        let lastPinchDist = null;
        let lastTouchPinchDist = null;
        let wasPinching = false;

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
            wasPinching = true;
            this.swipeStart = null;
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
            if (!ev.touches || ev.touches.length < 2) {
                lastTouchPinchDist = null;
                if (!ev.touches || ev.touches.length === 0) wasPinching = false;
            }
        };

        const onPtrDown = (ev) => {
            activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
            if (activePointers.size === 2) {
                wasPinching = true;
                this.swipeStart = null;
                const pts = Array.from(activePointers.values());
                lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
                return;
            }
            if (activePointers.size === 1) {
                wasPinching = false;
                this.swipeStart = { x: ev.clientX, y: ev.clientY, t: Date.now() };
            }
        };
        const onPtrMove = (ev) => {
            if (!activePointers.has(ev.pointerId)) return;
            activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
            if (activePointers.size === 2 && this.engine && !this.uiState.guideOpen && lastTouchPinchDist === null) {
                const pts = Array.from(activePointers.values());
                const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
                if (lastPinchDist && Math.abs(dist - lastPinchDist) > 1.5) {
                    this.showZoomFeedback(this.engine.adjustZoom((lastPinchDist - dist) * 0.0055));
                }
                lastPinchDist = dist;
            }
        };
        const finishPtr = (ev) => {
            if (!activePointers.has(ev.pointerId)) return;
            activePointers.delete(ev.pointerId);
            if (activePointers.size < 2) lastPinchDist = null;
            if (wasPinching || this.uiState.guideOpen) {
                if (activePointers.size === 0) wasPinching = false;
                this.swipeStart = null;
                return;
            }
            if (!this.swipeStart || !this.engine) return;
            const dx = ev.clientX - this.swipeStart.x;
            const dy = ev.clientY - this.swipeStart.y;
            this.swipeStart = null;
            if (this.uiState.sportSlug === 'penalty-kick' && dy < -32) {
                const aim = Math.max(-2.8, Math.min(2.8, dx / 48));
                const power = Math.max(0.45, Math.min(1.0, Math.abs(dy) / 160));
                this.engine.launchPenaltyKick(aim, power);
            } else if (this.uiState.sportSlug === 'sprint-relay') {
                if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) {
                    this.engine.shiftSprintLane(dx > 0 ? 1 : -1);
                } else if (dy < -28) {
                    this.engine.queueAction();
                }
            }
        };

        addStageListener(host, 'wheel', onWheel, { passive: false });
        addStageListener(host, 'touchstart', onTouchStart, { passive: false });
        addStageListener(host, 'touchmove', onTouchMove, { passive: false });
        addStageListener(host, 'touchend', onTouchEnd, { passive: true });
        addStageListener(host, 'touchcancel', onTouchEnd, { passive: true });
        addStageListener(host, 'pointerdown', onPtrDown);
        addStageListener(typeof window !== 'undefined' ? window : host, 'pointermove', onPtrMove);
        addStageListener(typeof window !== 'undefined' ? window : host, 'pointerup', finishPtr);
        addStageListener(typeof window !== 'undefined' ? window : host, 'pointercancel', finishPtr);
    },

    bindVolleyJoystick() {
        const pad = this.overlayEl && this.overlayEl.querySelector('[data-ksf-joystick]');
        const knob = this.overlayEl && this.overlayEl.querySelector('[data-ksf-joystick-knob]');
        if (!pad || !knob) return;
        const onMove = (ev) => {
            if (!this.joyState.active) return;
            if (this.joyState.pointerId !== null && ev.pointerId !== undefined && ev.pointerId !== this.joyState.pointerId) return;
            const rect = pad.getBoundingClientRect ? pad.getBoundingClientRect() : { left: 0, top: 0, width: 120, height: 120 };
            const cx = rect.left + rect.width * 0.5;
            const cy = rect.top + rect.height * 0.5;
            const maxR = Math.max(30, rect.width * 0.36);
            const res = updateJoystickVisuals(pad, knob, ev.clientX - cx, ev.clientY - cy, true, { maxRadius: maxR, maxTravel: maxR, isPixels: true });
            if (this.engine) this.engine.setMoveVector(res.nx, res.ny);
        };
        const onStart = (ev) => {
            if (this.joyState.active && this.joyState.pointerId !== null && ev.pointerId !== this.joyState.pointerId) return;
            if (typeof ev.preventDefault === 'function') ev.preventDefault();
            if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
            this.joyState.active = true;
            this.joyState.pointerId = ev.pointerId !== undefined ? ev.pointerId : 1;
            onMove(ev);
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
        const addJoyListener = (el, evt, fn) => {
            if (!el || typeof el.addEventListener !== 'function') return;
            el.addEventListener(evt, fn);
            this.stageCleanupFns.push(() => {
                try { el.removeEventListener(evt, fn); } catch (_err) {}
            });
        };
        addJoyListener(pad, 'pointerdown', onStart);
        addJoyListener(pad, 'pointermove', onMove);
        addJoyListener(pad, 'pointerup', onEnd);
        addJoyListener(pad, 'pointercancel', onEnd);
        addJoyListener(pad, 'lostpointercapture', resetJoy);
        if (typeof window !== 'undefined') {
            addJoyListener(window, 'pointermove', onMove);
            addJoyListener(window, 'pointerup', onEnd);
            addJoyListener(window, 'pointercancel', onEnd);
            addJoyListener(window, 'blur', resetJoy);
            addJoyListener(window, 'orientationchange', resetJoy);
        }
        if (typeof document !== 'undefined') {
            addJoyListener(document, 'visibilitychange', onVisChange);
        }
        updateJoystickVisuals(pad, knob, 0, 0, false);
    },

    updateHud(snap) {
        if (!this.overlayEl || !snap) return;
        let metaText = '';
        if (snap.sportSlug === 'penalty-kick') {
            if (snap.showdown && snap.showdown.active) {
                metaText = `⚔️ 3v3 · ☀️ ${snap.showdown.teamScores.sun} – ${snap.showdown.teamScores.wave} 🌊`;
            } else {
                metaText = `Kick ${Math.min(snap.kicksTotal, snap.kicksTaken + 1)}/${snap.kicksTotal} · Power ${snap.powerPct}%`;
            }
        } else if (snap.sportSlug === 'pickleball') metaText = `Score ${snap.pbPlayerScore}–${snap.pbOpponentScore} · Rally ${snap.rallies}`;
        else if (snap.sportSlug === 'beach-tennis') metaText = `Score ${snap.btPlayerScore}–${snap.btOpponentScore} · Rally ${snap.rallies}`;
        else if (snap.sportSlug === 'volley-rally') metaText = snap.liveMultiplayer
            ? `Live · ${snap.touchLabel} (${snap.touchCount}/3) · Rally ${snap.rallies}`
            : `Rally ${snap.rallies} · ${'❤️'.repeat(Math.max(0, snap.lives))}`;
        else metaText = `${formatSportTimeMs(snap.elapsedMs)} · ${snap.distance}/${snap.totalDistance}m`;

        let sdBarText = '';
        const sdActive = Boolean(snap.sportSlug === 'penalty-kick' && snap.showdown && snap.showdown.active);
        if (sdActive) {
            const sd = snap.showdown;
            const turnSec = sd.turnDeadlineAt ? Math.max(0, Math.ceil((sd.turnDeadlineAt - Date.now()) / 1000)) : 12;
            const turnPill = sd.status === 'finished'
                ? (sd.winnerTeam === 'tie' ? '🤝 Tie!' : (sd.winnerTeam === 'sun' ? '🏆 Team Sun Wins!' : '🏆 Team Wave Wins!'))
                : (sd.isMyTurn
                    ? `🎯 Your Turn — ${turnSec}s`
                    : `📣 Watching ${sd.activeDisplayName || 'Teammate'} (${sd.activeTeam === 'wave' ? 'Team Wave' : 'Team Sun'})`);
            sdBarText = `☀️ Sun ${sd.teamScores.sun}  VS  ${sd.teamScores.wave} Wave 🌊 · ${turnPill}`;
        }

        const touchText = snap.sportSlug === 'volley-rally' && snap.liveMultiplayer
            ? `🏐 ${snap.touchLabel} (${snap.touchCount}/3) · Bump → Set → Spike`
            : '';
        const hudSig = `${snap.score}|${metaText}|${sdActive ? sdBarText : ''}|${touchText}|${snap.statusPrompt || ''}|${snap.feedbackBanner || ''}`;
        if (hudSig === this._lastHudSig) return;
        this._lastHudSig = hudSig;

        const scoreEl = this.overlayEl.querySelector('[data-ksf-score]');
        if (scoreEl) scoreEl.textContent = `${snap.score} pts`;
        const metaEl = this.overlayEl.querySelector('[data-ksf-meta]');
        if (metaEl) metaEl.textContent = metaText;
        const sdBar = this.overlayEl.querySelector('[data-ksf-showdown-bar]');
        if (sdBar && snap.sportSlug === 'penalty-kick') {
            sdBar.hidden = !sdActive;
            if (sdActive) sdBar.textContent = sdBarText;
        }
        const touchEl = this.overlayEl.querySelector('[data-ksf-touch-indicator]');
        if (touchEl && snap.sportSlug === 'volley-rally') {
            touchEl.hidden = !snap.liveMultiplayer;
            if (touchText) touchEl.textContent = touchText;
        }
        const promptEl = this.overlayEl.querySelector('[data-ksf-prompt]');
        if (promptEl && snap.statusPrompt) promptEl.textContent = snap.statusPrompt;
        const fbEl = this.overlayEl.querySelector('[data-ksf-feedback]');
        if (fbEl && snap.feedbackBanner) {
            fbEl.textContent = snap.feedbackBanner;
            fbEl.hidden = false;
        } else if (fbEl && !snap.feedbackBanner && !fbEl.textContent.startsWith('📣')) {
            fbEl.textContent = '';
            fbEl.hidden = true;
        }
    },

    async handleMatchComplete(summary) {
        const meta = getSportMeta(summary.sportSlug);
        let serverRes = null;
        try {
            const res = await fetch('/api/koinonia/public/sports/score', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({
                    sportSlug: meta.slug,
                    score: summary.score,
                    elapsedMs: summary.elapsedMs
                })
            });
            if (res.ok) serverRes = await res.json().catch(() => null);
        } catch (_err) {}

        const fallbackMedal = meta.timed
            ? (summary.elapsedMs <= meta.goldMs || summary.score >= meta.goldScore ? 'gold' : (summary.elapsedMs <= meta.silverMs || summary.score >= meta.silverScore ? 'silver' : 'bronze'))
            : (summary.score >= meta.goldScore ? 'gold' : (summary.score >= meta.silverScore ? 'silver' : 'bronze'));

        this.uiState.result = {
            ...summary,
            medal: (serverRes && serverRes.medal) || fallbackMedal,
            personalBest: (serverRes && serverRes.personalBest) || summary.score,
            lanternsAdded: (serverRes && serverRes.lanternsAdded) || 10,
            communityGoal: serverRes && serverRes.communityGoal ? serverRes.communityGoal : null
        };
        this.teardownEngine();
        this.uiState.view = 'result';
        this.uiState.loadingBoard = true;
        this.render();

        if (this.opts && typeof this.opts.onSportCompleted === 'function') {
            this.opts.onSportCompleted(this.uiState.result);
        }

        try {
            const bRes = await fetch(`/api/koinonia/public/sports/leaderboard?sport=${encodeURIComponent(meta.slug)}`, {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const bData = bRes.ok ? await bRes.json().catch(() => null) : null;
            this.uiState.leaderboard = (bData && Array.isArray(bData.entries)) ? bData.entries : [];
        } catch (_err) {
            this.uiState.leaderboard = [];
        }
        this.uiState.loadingBoard = false;
        if (this.uiState.view === 'result') this.render();
    },

    async shareSportsPostcard() {
        const res = this.uiState.result;
        if (!res) return;
        const meta = getSportMeta(res.sportSlug);
        const shareUrl = `https://koinonia.fogmin.site/?ref=sports&sport=${encodeURIComponent(meta.slug)}`;
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            try {
                await navigator.share({
                    title: `Koinonia Sports Fest — ${meta.title}`,
                    text: `I scored ${res.score} pts (${String(res.medal).toUpperCase()} Medal) in ${meta.title} at Koinonia Sports Fest! Play free:`,
                    url: shareUrl
                });
                return;
            } catch (_err) {}
        }
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(shareUrl).catch(() => {});
        }
        this.uiState.toastMsg = `📸 Sports Postcard link copied: ${shareUrl}`;
        this.render();
    },

    render() {
        if (!this.overlayEl) return;
        const meta = getSportMeta(this.uiState.sportSlug);

        if (this.uiState.view === 'result' && this.uiState.result) {
            const r = this.uiState.result;
            const medalLabel = r.medal === 'gold' ? '🥇 Gold Medal' : (r.medal === 'silver' ? '🥈 Silver Medal' : '🥉 Bronze Medal');
            const isGuest = this.opts && this.opts.actorMode === 'guest';
            const diamondPodiumFn = typeof window !== 'undefined' && window.KoinoniaDiamondPodium && typeof window.KoinoniaDiamondPodium.renderDiamondPodiumLeaderboardHtml === 'function'
                ? window.KoinoniaDiamondPodium.renderDiamondPodiumLeaderboardHtml
                : null;
            const boardHtml = this.uiState.leaderboard.length > 0
                ? (diamondPodiumFn
                    ? diamondPodiumFn(this.uiState.leaderboard, {
                        boardKey: `sports-fest-${meta.slug}`,
                        disclaimer: false,
                        formatMetric: (e) => `${Number(e.bestScore) || 0} pts`,
                        formatSubMeta: (e) => (e.bestMs ? formatSportTimeMs(e.bestMs) : '')
                    })
                    : this.uiState.leaderboard.map((e) => `
                        <div class="kst-board-row">
                            <strong>#${Number(e.rank)}</strong>
                            <span>${escapeHtml(e.displayName)}</span>
                            <span>${Number(e.bestScore)} pts${e.bestMs ? ` · ${escapeHtml(formatSportTimeMs(e.bestMs))}` : ''}</span>
                            <span>${e.medal === 'gold' ? '🥇' : (e.medal === 'silver' ? '🥈' : '🥉')}</span>
                        </div>
                    `).join(''))
                : `<div class="kst-note">${this.uiState.loadingBoard ? 'Loading Stadium standings…' : 'You set the pace on today’s Stadium podium!'}</div>`;

            const otherSportsHtml = SPORTS_FEST_CATALOG
                .filter((s) => s.slug !== meta.slug)
                .map((s) => `<button type="button" class="kst-btn kst-btn--ghost" data-ksf-switch-sport="${escapeHtml(s.slug)}">${escapeHtml(s.icon)} ${escapeHtml(s.shortTitle)}</button>`)
                .join('');

            this.overlayEl.innerHTML = `
                <div class="kbb-card ksf-card">
                    <div class="kbb-head">
                        <div>
                            <span class="kst-eyebrow">Sports Fest Stadium · Final Score</span>
                            <h2 class="kst-title">${escapeHtml(meta.icon)} ${escapeHtml(meta.title)}</h2>
                        </div>
                        <button type="button" class="kst-close" data-ksf-close="1" aria-label="Close">✕</button>
                    </div>
                    <div class="kbb-body" data-scrollable="1">
                        <div class="kst-result-hero">
                            <div class="kst-medal-pill">${escapeHtml(medalLabel)}</div>
                            <div class="kst-stats-row">
                                <div class="kst-stat"><span>Score</span><strong>${Number(r.score)} pts</strong></div>
                                ${meta.timed
                                    ? `<div class="kst-stat"><span>Clear Time</span><strong>${escapeHtml(formatSportTimeMs(r.elapsedMs))}</strong></div>`
                                    : `<div class="kst-stat"><span>Personal Best</span><strong>${Number(r.personalBest)} pts</strong></div>`}
                                <div class="kst-stat"><span>Island Goal</span><strong>+${Number(r.lanternsAdded) || 10} 🏮</strong></div>
                            </div>
                        </div>
                        ${this.uiState.toastMsg ? `<div class="kcf-alert kcf-alert--ok">${escapeHtml(this.uiState.toastMsg)}</div>` : ''}
                        <div class="kst-actions">
                            <button type="button" class="kst-btn kst-btn--primary" data-ksf-play-again="1">🔄 Play Again</button>
                            <button type="button" class="kst-btn kst-btn--secondary" data-ksf-share-postcard="1">📸 Share Sports Postcard</button>
                        </div>
                        <div class="kst-actions">${otherSportsHtml}</div>
                        ${isGuest ? `
                            <div class="kst-guest-cta">
                                <span>Save your Sports Fest medals across devices!</span>
                                <button type="button" class="kst-link-btn" data-ksf-guest-register="1">Save Medal &amp; Register →</button>
                            </div>
                        ` : ''}
                        <div class="kst-board">
                            <div class="kst-board__head">🏆 Top-15 Standings — ${escapeHtml(meta.shortTitle)}</div>
                            <div class="kst-board__list">${boardHtml}</div>
                        </div>
                    </div>
                </div>
            `;
            return;
        }

        // Playing View
        let controlsHtml = '';
        if (meta.slug === 'penalty-kick') {
            controlsHtml = `
                <div class="ksf-controls-row">
                    <div class="ksf-lane-btns">
                        <button type="button" class="ksf-ctrl-btn" data-ksf-aim-left="1" aria-label="Aim Left">◀ Aim</button>
                        <button type="button" class="ksf-ctrl-btn" data-ksf-aim-right="1" aria-label="Aim Right">Aim ▶</button>
                    </div>
                    <button type="button" class="kmc-btn kmc-btn--jump ksf-shoot-btn" data-ksf-action="1"><span class="kmc-btn__caption">⚽ SHOOT</span></button>
                </div>
            `;
        } else if (meta.slug === 'volley-rally' || meta.slug === 'pickleball' || meta.slug === 'beach-tennis') {
            const actionCaption = meta.slug === 'pickleball'
                ? '🏓 SWING'
                : (meta.slug === 'beach-tennis' ? '🎾 SMASH' : '🏐 HIT');
            controlsHtml = `
                <div class="kbb-controls">
                    <div class="kbb-joystick kmc-joy-pad" data-ksf-joystick="1" role="application" aria-label="Move Joystick">
                        <div class="kmc-joy-knob" data-ksf-joystick-knob="1"></div>
                    </div>
                    <div class="kbb-action-pad">
                        <button type="button" class="kmc-btn kmc-btn--jump" data-ksf-action="1"><span class="kmc-btn__caption">${actionCaption}</span></button>
                    </div>
                </div>
            `;
        } else {
            controlsHtml = `
                <div class="ksf-controls-row">
                    <div class="ksf-lane-btns">
                        <button type="button" class="ksf-ctrl-btn" data-ksf-lane-left="1" aria-label="Left Lane">◀ Lane</button>
                        <button type="button" class="ksf-ctrl-btn" data-ksf-lane-right="1" aria-label="Right Lane">Lane ▶</button>
                    </div>
                    <button type="button" class="kmc-btn kmc-btn--jump" data-ksf-action="1"><span class="kmc-btn__caption">⬆️ JUMP</span></button>
                </div>
            `;
        }

        const supportsMp = Boolean(meta.supportsMultiplayer);
        const showPingBadge = Boolean(this.opts && this.opts.showPingBadge);
        const cheerTrayHtml = supportsMp
            ? `<div class="ksf-cheer-tray" data-ksf-cheer-tray="1" hidden>
                <div class="k-callout-section">
                    <div class="k-callout-label">⚡ Tactical Callouts</div>
                    <div class="k-callout-row">${SPORTS_TACTICAL_CALLOUTS.map((co) => `<button type="button" class="ksf-cheer-chip k-callout-chip" data-ksf-callout="${escapeHtml(co)}">${escapeHtml(co)}</button>`).join('')}</div>
                </div>
                <div class="k-callout-section">
                    <div class="k-callout-label">📣 Preset Cheers</div>
                    <div class="k-callout-row">${SPORTS_PRESET_CHEERS.map((c) => `<button type="button" class="ksf-cheer-chip" data-ksf-cheer="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('')}</div>
                </div>
            </div>
            <div class="k-squad-chat-drawer" data-ksf-squad-chat-drawer="1" hidden></div>`
            : '';

        const guide = this.getSportGuide(meta.slug);
        const playerIgn = String((this.opts && this.opts.displayName) || 'Friend').slice(0, 24);
        this.overlayEl.innerHTML = `
            <div class="kbb-stage ksf-stage">
                <div class="kbb-canvas-host" data-ksf-canvas-host="1"></div>
                <div class="kbb-hud">
                    <div class="kbb-topbar">
                        <div class="kbb-pill">
                            <strong>${escapeHtml(meta.icon)} ${escapeHtml(meta.shortTitle)}</strong>
                            <span data-ksf-meta="1">${escapeHtml(meta.timed ? '00:00.0 · 0/210m' : ((meta.slug === 'pickleball' || meta.slug === 'beach-tennis') ? 'Score 0–0 · Rally 0' : 'Ready!'))}</span>
                        </div>
                        <div class="kbb-topbar__right">
                            <span class="ksf-ign-pill" data-ksf-ign-pill="1">👤 ${escapeHtml(playerIgn)}</span>
                            ${showPingBadge ? `<span class="ksf-ping-chip ksf-ping-chip--good" data-ksf-ping-chip="1" hidden>-- ms</span>` : ''}
                            <span class="kbb-pill kbb-pill--timer" data-ksf-score="1">0 pts</span>
                            ${supportsMp ? `<button type="button" class="kbb-hud-btn" data-ksf-open-mp="1" aria-label="Live Multiplayer Lobby" title="Live Multiplayer">🌐</button>` : ''}
                            ${supportsMp ? `<button type="button" class="kbb-hud-btn" data-ksf-toggle-cheers="1" aria-label="Tactical Callouts and Preset Cheers" title="Callouts &amp; Cheers">📣</button>` : ''}
                            ${supportsMp ? `<button type="button" class="kbb-hud-btn" data-ksf-squad-chat-toggle="1" aria-label="Squad Chat" title="Squad Chat">💬</button>` : ''}
                            <button type="button" class="kbb-hud-btn" data-ksf-open-guide="1" aria-label="Goal &amp; How to Play" title="Goal &amp; How to Play">❓</button>
                            <button type="button" class="kbb-hud-btn" data-ksf-close="1" aria-label="Exit Sport">✕</button>
                        </div>
                    </div>
                    ${meta.slug === 'penalty-kick' ? `<div class="ksf-showdown-bar" data-ksf-showdown-bar="1" hidden>☀️ Sun 0  VS  0 Wave 🌊</div>` : ''}
                    <div class="kbb-prompt-bar" data-ksf-prompt="1">${escapeHtml(meta.controlsHint)}</div>
                    ${meta.slug === 'volley-rally' ? `<div style="display:flex;justify-content:center;pointer-events:none;"><span class="ksf-touch-pill" data-ksf-touch-indicator="1" hidden>🏐 Bump (1/3) · Bump → Set → Spike</span></div>` : ''}
                    <div class="ksf-reconnect-pill" data-ksf-reconnect-pill="1" hidden>Reconnecting...</div>
                    <div class="kbb-zoom-dock ksf-zoom-controls" aria-label="Camera Zoom Controls">
                        <button type="button" class="kbb-zoom-btn" data-ksf-zoom-out="1" aria-label="Zoom Out" title="Zoom Out">−</button>
                        <button type="button" class="kbb-zoom-btn" data-ksf-zoom-in="1" aria-label="Zoom In" title="Zoom In">+</button>
                        <button type="button" class="kbb-zoom-btn" data-ksf-zoom-reset="1" aria-label="Reset Camera" title="Reset Camera">🔭</button>
                        <span class="k-zoom-badge" data-ksf-zoom-badge="1" hidden>100%</span>
                    </div>
                    ${this.uiState.errorMsg ? `<div class="kcf-alert kcf-alert--err" style="margin:8px 14px;">${escapeHtml(this.uiState.errorMsg)}</div>` : ''}
                    <div class="kbb-callout-banner" data-ksf-feedback="1" hidden></div>
                    ${cheerTrayHtml}
                    ${controlsHtml}
                </div>
                ${supportsMp ? `
                    <div class="ksf-mp-panel" data-ksf-mp-panel="1" hidden>
                        <div class="ksf-mp-card" role="dialog" aria-modal="true" aria-label="Live Multiplayer Lobby">
                            <div class="ksf-mp-head">
                                <div>
                                    <span class="kst-eyebrow">🎮 Choose Mode &amp; Live Lobby</span>
                                    <h3 class="k-guide-title">${escapeHtml(meta.icon)} ${escapeHtml(meta.title)}</h3>
                                </div>
                                <button type="button" class="kst-close" data-ksf-mp-close="1" aria-label="Close Lobby">✕</button>
                            </div>
                            <div data-ksf-mp-body="1"></div>
                        </div>
                    </div>
                ` : ''}
                <div class="k-guide-backdrop" data-ksf-guide-modal="1" ${this.uiState.guideOpen ? '' : 'hidden'}>
                    <div class="k-guide-card" role="dialog" aria-modal="true" aria-label="Goal and How to Play">
                        <div class="k-guide-head">
                            <div>
                                <span class="kst-eyebrow">🎯 Goal &amp; How to Play</span>
                                <h3 class="k-guide-title">${escapeHtml(guide.title)}</h3>
                            </div>
                            <button type="button" class="kst-close" data-ksf-resume-guide="1" aria-label="Close Guide">✕</button>
                        </div>
                        <div class="k-guide-body" data-scrollable="1">
                            <div class="k-guide-goal"><strong>Game Goal:</strong> ${escapeHtml(guide.goal)}</div>
                            <ul class="k-guide-list">
                                ${guide.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
                            </ul>
                            <p class="k-guide-tip">💡 ${escapeHtml(guide.tip)}</p>
                        </div>
                        <div class="k-guide-foot">
                            <button type="button" class="kst-btn kst-btn--primary" data-ksf-resume-guide="1">Got It — Resume Game</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        if (supportsMp) this.updateLobbyDom();
    }
};

const exportedApi = {
    open: (...args) => KoinoniaSportsFest.open(...args),
    close: () => KoinoniaSportsFest.close(),
    isOpen: () => KoinoniaSportsFest.isOpen(),
    SPORTS_FEST_CATALOG,
    SPORTS_PRESET_CHEERS,
    SPORTS_TACTICAL_CALLOUTS,
    createSportsFestEngine,
    formatSportTimeMs
};

if (typeof window !== 'undefined') {
    window.KoinoniaSportsFest = exportedApi;
}

export { KoinoniaSportsFest };
export default exportedApi;
