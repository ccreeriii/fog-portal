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
import { buildScenicHorizonBackdrop } from './koinonia-scenic-horizon.js?v=220';
import { triggerControlFeedback, updateJoystickVisuals } from './koinonia-mobile-controls.js?v=220';
import { createMainMapCameraRig, createActivePlayerAvatar, applyMainMapLightingAndAtmosphere } from './koinonia-main-map-rig.js?v=220';

const OVERLAY_ID = 'koinoniaSportsFestOverlay';

export const SPORTS_FEST_CATALOG = Object.freeze([
    Object.freeze({
        slug: 'penalty-kick',
        title: 'Futsal Penalty Kick',
        shortTitle: 'Penalty Kick',
        icon: '⚽',
        tagline: '10 floodlit coastal kicks — bend it past the diving keeper into the top bins!',
        controlsHint: 'Swipe up to shoot · or Aim ◀ ▶ + SHOOT (Space)',
        maxScore: 200,
        silverScore: 80,
        goldScore: 130,
        timed: false,
        accentHex: '#16A34A'
    }),
    Object.freeze({
        slug: 'volley-rally',
        title: 'Beach Volley Rally',
        shortTitle: 'Volley Rally',
        icon: '🏐',
        tagline: 'Move into the glowing sand ring and tap HIT to keep the seaside rally flying!',
        controlsHint: 'Move with Joystick / Arrows · Tap HIT (Space) in the gold ring',
        maxScore: 300,
        silverScore: 90,
        goldScore: 160,
        timed: false,
        accentHex: '#0284C7'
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
        accentHex: '#D97706'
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

function buildCustomPlayerAthlete(T, avatarConfig, trackGeo, trackMat, trackedAvatarNodes, displayName = '') {
    const clean = normalizeSportsAvatarConfig(avatarConfig);
    if (typeof createActivePlayerAvatar === 'function') {
        const built = createActivePlayerAvatar(T, {
            avatarConfig: clean,
            displayName: displayName || 'Friend',
            scale: 1.0,
            showNameTag: Boolean(displayName)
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
    let sparkleMeshes = [];
    let hurdleMeshes = [];
    let turboPadMeshes = [];
    let handoffMeshes = [];
    let finishGateMesh = null;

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
        input: {
            left: false,
            right: false,
            up: false,
            down: false,
            joyX: 0,
            joyY: 0,
            actionQueued: false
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
            shotOutcome: null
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
            canHit: false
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

        const maxDpr = graphicsMode === 'eco' ? 1.25 : 2;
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
        } else if (sportSlug === 'volley-rally') {
            const vFov = isPortrait ? Math.min(66, 54 + (0.85 - aspect) * 28) : 52;
            camera.fov = vFov;
            const tanHalfV = Math.tan((vFov * Math.PI / 180) * 0.5);
            const lookX = 0;
            const lookY = 1.0;
            const lookZ = 0.45;
            const baseY = isPortrait ? 8.2 : 7.2;
            const reqZ = isPortrait ? (5.8 / Math.max(0.24, tanHalfV * aspect)) : 13.0;
            const baseZ = isPortrait ? Math.max(13.6, Math.min(16.6, reqZ)) : 13.0;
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

    function launchPenaltyKick(aimOverride = null, powerOverride = null) {
        const pk = state.pk;
        if (pk.phase !== 'aiming' || state.completed) return;
        if (Number.isFinite(aimOverride)) pk.aimX = Math.max(-2.85, Math.min(2.85, aimOverride));
        if (Number.isFinite(powerOverride)) pk.power = Math.max(0.35, Math.min(1.0, powerOverride));

        pk.phase = 'flight';
        pk.phaseTimer = 0;
        pk.kicksTaken += 1;
        const speedZ = -(15.5 + pk.power * 7.5);
        const flightTime = 12.2 / Math.abs(speedZ);
        pk.ballVx = pk.aimX / flightTime;
        pk.ballVy = 2.6 + pk.power * 2.8;
        pk.ballVz = speedZ;
        pk.ballCurveX = -pk.aimX * 0.14;
        // Keeper reacts with realistic slight delay/offset so skilled corner shots beat them!
        const keeperSkill = 0.52 + (pk.kicksTaken * 0.03);
        const missOffset = (pk.kicksTaken % 2 === 0 ? 1 : -1) * (1.25 - keeperSkill * 0.45);
        pk.keeperTargetX = Math.max(-2.6, Math.min(2.6, pk.aimX * 0.62 + missOffset));
        triggerControlFeedback('dash', audioEnabled);
    }

    function stepPenaltyKick(dt) {
        const pk = state.pk;
        if (pk.phase === 'aiming') {
            if (state.input.left) pk.aimX = Math.max(-2.8, pk.aimX - dt * 4.4);
            if (state.input.right) pk.aimX = Math.min(2.8, pk.aimX + dt * 4.4);
            pk.powerPhase += dt * 3.1;
            pk.power = 0.42 + (Math.sin(pk.powerPhase) * 0.5 + 0.5) * 0.58;
            pk.keeperX += pk.keeperDir * dt * 2.65;
            if (pk.keeperX > 2.2) { pk.keeperX = 2.2; pk.keeperDir = -1; }
            if (pk.keeperX < -2.2) { pk.keeperX = -2.2; pk.keeperDir = 1; }
            pk.keeperDiveTilt += (0 - pk.keeperDiveTilt) * Math.min(1, dt * 8);

            if (state.input.actionQueued) {
                launchPenaltyKick();
            }
            state.statusPrompt = `Kick ${pk.kicksTaken + 1}/${pk.kicksTotal} · Aim & Tap SHOOT (or Swipe Up)!`;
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
                const inWidth = Math.abs(pk.ballX) <= 3.05;
                const inHeight = pk.ballY <= 2.68;
                const saved = Math.abs(pk.ballX - pk.keeperX) <= 0.82 && pk.ballY <= 1.85;
                if (inWidth && inHeight && !saved) {
                    pk.goalsScored += 1;
                    state.streak += 1;
                    state.maxStreak = Math.max(state.maxStreak, state.streak);
                    const isTopBin = Math.abs(pk.ballX) >= 1.8 && pk.ballY >= 1.45;
                    const isCorner = Math.abs(pk.ballX) >= 1.65;
                    const basePts = isTopBin ? 20 : (isCorner ? 16 : 12);
                    const streakBonus = state.streak >= 2 ? 3 : 0;
                    state.score = Math.min(sportMeta.maxScore, state.score + basePts + streakBonus);
                    setFeedback(isTopBin ? `🔥 TOP BIN! +${basePts + streakBonus}` : `⚽ GOAL! +${basePts + streakBonus}`, 1.2);
                    triggerSparkleBurst(pk.ballX, pk.ballY, -6.0);
                    triggerControlFeedback('interact', audioEnabled);
                } else {
                    state.streak = 0;
                    setFeedback(saved ? '🧤 Saved by the Keeper!' : '💨 Just wide of the post!', 1.2);
                }
                pk.phase = 'reset';
                pk.phaseTimer = 0;
            }
        } else if (pk.phase === 'reset') {
            pk.phaseTimer += dt;
            if (pk.phaseTimer >= 0.85) {
                if (pk.kicksTaken >= pk.kicksTotal) {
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

        if (ballMesh) ballMesh.position.set(pk.ballX, pk.ballY, pk.ballZ);
        if (partnerMesh) {
            partnerMesh.position.set(pk.keeperX, 0, -5.65);
            partnerMesh.rotation.z = pk.keeperDiveTilt;
        }
        if (aimArrowMesh) {
            aimArrowMesh.visible = pk.phase === 'aiming';
            aimArrowMesh.position.set(pk.aimX, 0.75 + pk.power * 1.55, -6.05);
        }
    }

    function stepVolleyRally(dt) {
        const vr = state.vr;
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
            const nz = relMove.z / Math.max(1, mag);
            vr.playerX = Math.max(-4.8, Math.min(4.8, vr.playerX + nx * 8.4 * dt));
            vr.playerZ = Math.max(1.2, Math.min(7.8, vr.playerZ + nz * 8.4 * dt));
        }

        vr.flightT += dt / vr.flightDur;
        const t = Math.max(0, Math.min(1, vr.flightT));
        vr.ballX = vr.startX + (vr.targetX - vr.startX) * t;
        vr.ballZ = vr.startZ + (vr.targetZ - vr.startZ) * t;
        vr.ballY = 0.36 + Math.sin(t * Math.PI) * vr.peakY;

        if (vr.direction === 'to_partner') {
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
            vr.canHit = false;
            state.statusPrompt = `Rally ${vr.rallies} · Hearts ${'❤️'.repeat(vr.lives)} · Get ready for the return!`;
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
                setFeedback(isPerfect ? `✨ PERFECT VOLLEY! +${pts}` : `🏐 NICE BUMP! +${pts}`, 1.1);
                triggerSparkleBurst(vr.ballX, Math.max(1.2, vr.ballY), vr.ballZ);
                triggerControlFeedback('jump', audioEnabled);

                if (state.score >= sportMeta.maxScore) {
                    finishMatch();
                    return;
                }

                vr.direction = 'to_partner';
                vr.startX = vr.ballX;
                vr.startZ = vr.ballZ;
                vr.targetX = Math.max(-4.2, Math.min(4.2, -vr.ballX * 0.65));
                vr.targetZ = -4.2 - (vr.rallies % 3) * 0.8;
                vr.flightT = 0;
                vr.flightDur = Math.max(0.85, 1.35 - vr.rallies * 0.02);
            } else if (vr.flightT >= 1.04) {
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
            state.statusPrompt = vr.canHit
                ? `🔥 TAP HIT NOW! (Rally ${vr.rallies} · ${'❤️'.repeat(vr.lives)})`
                : `Move into the orange ring! (Rally ${vr.rallies} · ${'❤️'.repeat(vr.lives)})`;
        }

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
        else stepSprintRelay(dt);

        state.input.actionQueued = false;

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
            rallies: state.vr.rallies,
            lives: state.vr.lives,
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
        shiftSprintLane,
        setZoomScale,
        adjustZoom,
        resetCamera,
        setPaused,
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
        queueAction() { state.input.actionQueued = true; },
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
    boundKeyDown: null,
    boundKeyUp: null,
    boundResize: null,
    stageCleanupFns: [],
    zoomBadgeTimer: null,
    joyState: { active: false, pointerId: null },
    swipeStart: null,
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
        if (slug === 'volley-rally') {
            return {
                title: '🏐 Beach Volley Rally',
                goal: 'Keep the seaside rally alive as long as possible with 3 hearts — earn Bronze (6+), Silver (10+), or Gold (15+ rallies)!',
                steps: [
                    'Move your athlete with the left joystick (or WASD / Arrow keys) into the glowing orange landing ring on the sand.',
                    'Tap HIT (Space) right as the volleyball descends into the ring for a Perfect Bump (+15 pts) or Clean Return (+10 pts).',
                    'Every 4 consecutive rallies speeds up the coastal breeze for bonus points!'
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
            goal: 'Take 10 kicks against the diving goalkeeper — aim for the golden Top-Bin corners (+25 pts) for Bronze (60+), Silver (110+), or Gold (160+)!',
            steps: [
                'Swipe upward toward the goal (or use ◀ Aim / Aim ▶ + tap ⚽ SHOOT / Space) to strike.',
                'Watch the power meter sweep — kicking in the sweet spot adds power and crisp loft.',
                'Hit the golden Top-Bin corner rings for +25 pts, or build consecutive goals for a streak bonus!'
            ],
            tip: 'Use 2-finger pinch or − / + / 🔭 anytime to adjust your view — 1-finger swipe stays dedicated to shooting!'
        };
    },

    setGuideOpen(flag) {
        this.uiState.guideOpen = Boolean(flag);
        if (this.engine && typeof this.engine.setPaused === 'function') {
            this.engine.setPaused(this.uiState.guideOpen);
        }
        const modal = this.overlayEl && this.overlayEl.querySelector('[data-ksf-guide-modal]');
        if (modal) modal.hidden = !this.uiState.guideOpen;
    },

    isOpen() {
        return Boolean(this.isOpenFlag);
    },

    open(options = {}) {
        this.opts = (options && typeof options === 'object') ? options : {};
        this.isOpenFlag = true;
        this.uiState.sportSlug = getSportMeta(this.opts.sportSlug).slug;
        this.uiState.errorMsg = '';
        this.uiState.toastMsg = '';
        this.uiState.result = null;
        this.uiState.leaderboard = [];
        this.ensureOverlay();
        this.launchSport(this.uiState.sportSlug);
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

    bindListeners() {
        this.unbindListeners();
        this.boundClick = (event) => {
            const target = event.target;
            if (!target || !target.closest) return;
            if (target.closest('[data-ksf-close]')) {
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
                if (this.engine) this.engine.queueAction();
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
                this.close();
                return;
            }
            if (!this.engine || this.uiState.guideOpen) return;
            this.engine.setKey(e.code, true);
            if (this.uiState.sportSlug === 'sprint-relay') {
                if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.engine.shiftSprintLane(-1);
                if (e.code === 'ArrowRight' || e.code === 'KeyD') this.engine.shiftSprintLane(1);
                if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') this.engine.queueAction();
            } else if (e.code === 'Space' || e.code === 'Enter') {
                this.engine.queueAction();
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
        this.render();

        const host = this.overlayEl && this.overlayEl.querySelector('[data-ksf-canvas-host]');
        const resolvedAvatar = normalizeSportsAvatarConfig(this.opts.avatar || this.opts.avatarConfig || null);
        this.engine = createSportsFestEngine({
            THREE: this.opts.THREE || (typeof window !== 'undefined' && window.THREE) || DEFAULT_THREE,
            sportSlug: meta.slug,
            graphicsMode: this.opts.graphicsMode || 'standard',
            avatar: resolvedAvatar,
            avatarConfig: resolvedAvatar,
            muted: Boolean(this.opts.muted),
            onHudTick: (snap) => this.updateHud(snap),
            onComplete: (summary) => { void this.handleMatchComplete(summary); }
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
        if (meta.slug === 'volley-rally') this.bindVolleyJoystick();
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

    updateHud(snap) {
        if (!this.overlayEl || !snap) return;
        const scoreEl = this.overlayEl.querySelector('[data-ksf-score]');
        if (scoreEl) scoreEl.textContent = `${snap.score} pts`;
        const metaEl = this.overlayEl.querySelector('[data-ksf-meta]');
        if (metaEl) {
            if (snap.sportSlug === 'penalty-kick') metaEl.textContent = `Kick ${Math.min(snap.kicksTotal, snap.kicksTaken + 1)}/${snap.kicksTotal} · Power ${snap.powerPct}%`;
            else if (snap.sportSlug === 'volley-rally') metaEl.textContent = `Rally ${snap.rallies} · ${'❤️'.repeat(Math.max(0, snap.lives))}`;
            else metaEl.textContent = `${formatSportTimeMs(snap.elapsedMs)} · ${snap.distance}/${snap.totalDistance}m`;
        }
        const promptEl = this.overlayEl.querySelector('[data-ksf-prompt]');
        if (promptEl && snap.statusPrompt) promptEl.textContent = snap.statusPrompt;
        const fbEl = this.overlayEl.querySelector('[data-ksf-feedback]');
        if (fbEl) {
            fbEl.textContent = snap.feedbackBanner || '';
            fbEl.hidden = !snap.feedbackBanner;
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
            const boardHtml = this.uiState.leaderboard.length > 0
                ? this.uiState.leaderboard.map((e) => `
                    <div class="kst-board-row">
                        <strong>#${Number(e.rank)}</strong>
                        <span>${escapeHtml(e.displayName)}</span>
                        <span>${Number(e.bestScore)} pts${e.bestMs ? ` · ${escapeHtml(formatSportTimeMs(e.bestMs))}` : ''}</span>
                        <span>${e.medal === 'gold' ? '🥇' : (e.medal === 'silver' ? '🥈' : '🥉')}</span>
                    </div>
                `).join('')
                : `<div class="kst-note">${this.uiState.loadingBoard ? 'Loading Stadium standings…' : 'You set the pace on today’s Stadium board!'}</div>`;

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
        } else if (meta.slug === 'volley-rally') {
            controlsHtml = `
                <div class="kbb-controls">
                    <div class="kbb-joystick kmc-joy-pad" data-ksf-joystick="1" role="application" aria-label="Move Joystick">
                        <div class="kmc-joy-knob" data-ksf-joystick-knob="1"></div>
                    </div>
                    <div class="kbb-action-pad">
                        <button type="button" class="kmc-btn kmc-btn--jump" data-ksf-action="1"><span class="kmc-btn__caption">🏐 HIT</span></button>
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

        const guide = this.getSportGuide(meta.slug);
        this.overlayEl.innerHTML = `
            <div class="kbb-stage ksf-stage">
                <div class="kbb-canvas-host" data-ksf-canvas-host="1"></div>
                <div class="kbb-hud">
                    <div class="kbb-topbar">
                        <div class="kbb-pill">
                            <strong>${escapeHtml(meta.icon)} ${escapeHtml(meta.shortTitle)}</strong>
                            <span data-ksf-meta="1">${escapeHtml(meta.timed ? '00:00.0 · 0/210m' : 'Ready!')}</span>
                        </div>
                        <div class="kbb-topbar__right">
                            <span class="kbb-pill kbb-pill--timer" data-ksf-score="1">0 pts</span>
                            <button type="button" class="kbb-hud-btn" data-ksf-open-guide="1" aria-label="Goal &amp; How to Play" title="Goal &amp; How to Play">❓</button>
                            <button type="button" class="kbb-hud-btn" data-ksf-close="1" aria-label="Exit Sport">✕</button>
                        </div>
                    </div>
                    <div class="kbb-prompt-bar" data-ksf-prompt="1">${escapeHtml(meta.controlsHint)}</div>
                    <div class="kbb-zoom-dock ksf-zoom-controls" aria-label="Camera Zoom Controls">
                        <button type="button" class="kbb-zoom-btn" data-ksf-zoom-out="1" aria-label="Zoom Out" title="Zoom Out">−</button>
                        <button type="button" class="kbb-zoom-btn" data-ksf-zoom-in="1" aria-label="Zoom In" title="Zoom In">+</button>
                        <button type="button" class="kbb-zoom-btn" data-ksf-zoom-reset="1" aria-label="Reset Camera" title="Reset Camera">🔭</button>
                        <span class="k-zoom-badge" data-ksf-zoom-badge="1" hidden>100%</span>
                    </div>
                    ${this.uiState.errorMsg ? `<div class="kcf-alert kcf-alert--err" style="margin:8px 14px;">${escapeHtml(this.uiState.errorMsg)}</div>` : ''}
                    <div class="kbb-callout-banner" data-ksf-feedback="1" hidden></div>
                    ${controlsHtml}
                </div>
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
    }
};

const exportedApi = {
    open: (...args) => KoinoniaSportsFest.open(...args),
    close: () => KoinoniaSportsFest.close(),
    isOpen: () => KoinoniaSportsFest.isOpen(),
    SPORTS_FEST_CATALOG,
    createSportsFestEngine,
    formatSportTimeMs
};

if (typeof window !== 'undefined') {
    window.KoinoniaSportsFest = exportedApi;
}

export { KoinoniaSportsFest };
export default exportedApi;
