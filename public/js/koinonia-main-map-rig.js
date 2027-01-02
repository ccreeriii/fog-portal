/* ==========================================================================
   FOG Portal v200 — Koinonia Main-Map Standard Shared Rig, Avatar & Aesthetics
   public/js/koinonia-main-map-rig.js

   Reusable zero-dependency ES module (also attaching window.KoinoniaMainMapRig)
   enforcing the exact Main Map feel across EVERY Koinonia 3D game:
   1. createMainMapCameraRig(options)
      - Smooth damped avatar follow (targetLookX/Y/Z)
      - Full 360-degree 1-finger / mouse drag-to-orbit (azimuth + polar/elevation)
      - 2-finger pinch-to-zoom, desktop mouse wheel zoom, and + / - / recenter HUD controls
      - Portrait/landscape responsive FOV & pullback compensation
      - Exact Main Map camera-relative movement vector math:
          worldDx = inX * cosAz + inZ * sinAz
          worldDz = -inX * sinAz + inZ * cosAz
      - Clean .dispose() removing all DOM pointer/wheel listeners
   2. createActivePlayerAvatar(THREE, opts)
      - Universal custom avatar carry-over via EmberHavenEngine.getActivePlayerAvatarConfig()
        + passed avatarConfig + KoinoniaAvatar.sanitize / buildAvatarParts
      - Preserves custom display name including "I Am Loved" (and numbered variants)
      - Walk / idle / jump setPose animation & clean .dispose()
   3. applyMainMapLightingAndAtmosphere(THREE, scene, renderer, opts)
      - SRGBColorSpace, ACESFilmicToneMapping, crisp toneMappingExposure, DPR <= 2 (<= 1.25 Eco)
      - Main Map warm directional sun + sky/ground HemisphereLight + cool rim/fill + fog
   4. buildMainMapScenicBase(THREE, scene, opts)
      - Wires koinonia-scenic-horizon.js (animated ocean, foam, mountains, clouds, sailboats)
      - Optional sculpted multi-tier coastal island base + InstancedMesh palms/pines, bushes,
        wildflowers, coastal boulders & warm glowing lanterns (60 FPS, zero per-frame allocations)
   ========================================================================== */

import * as DEFAULT_THREE from '/vendor/three/three.module.min.js';
import { KoinoniaVisualPBR } from './koinonia-visual-pbr.js?v=257';
import { buildScenicHorizonBackdrop } from './koinonia-scenic-horizon.js?v=257';

export const MAIN_MAP_RIG_VERSION = 200;

export const MAIN_MAP_CAMERA_DEFAULTS = Object.freeze({
    azimuth: 0.42,
    elevation: 0.46,
    radius: 20.0,
    minRadius: 7.5,
    maxRadius: 56.0,
    minElevation: 0.18,
    maxElevation: 1.14,
    lookY: 1.4,
    camHeightOffset: 0.9,
    damping: 6.8,
    followDamping: 7.5,
    rotateSensitivity: 0.0085,
    pitchSensitivity: 0.005,
    wheelStep: 2.2,
    zoomButtonStep: 3.2,
    baseFov: 46,
    maxPortraitFov: 62
});

export const MAIN_MAP_LIGHTING_PRESETS = Object.freeze({
    golden: Object.freeze({
        hemiSky: 0xffd7a8,
        hemiGround: 0x2c3448,
        hemiIntensity: 0.94,
        sunHex: 0xffc98b,
        sunIntensity: 1.85,
        fillHex: 0x88b4ff,
        fillIntensity: 0.44,
        fogHex: 0x2a243d,
        fogDensity: 0.0042,
        exposure: 1.12
    }),
    dawn: Object.freeze({
        hemiSky: 0xffe4c4,
        hemiGround: 0x2c3c4c,
        hemiIntensity: 0.98,
        sunHex: 0xffd39a,
        sunIntensity: 1.82,
        fillHex: 0x93c5fd,
        fillIntensity: 0.46,
        fogHex: 0x3b2d4a,
        fogDensity: 0.0046,
        exposure: 1.14
    }),
    coastal: Object.freeze({
        hemiSky: 0xfff3d6,
        hemiGround: 0x1e3a5f,
        hemiIntensity: 1.0,
        sunHex: 0xffd79e,
        sunIntensity: 1.88,
        fillHex: 0x7dd3fc,
        fillIntensity: 0.48,
        fogHex: 0x38bdf8,
        fogDensity: 0.0036,
        exposure: 1.14
    }),
    twilight: Object.freeze({
        hemiSky: 0x93c5fd,
        hemiGround: 0x171b2d,
        hemiIntensity: 0.72,
        sunHex: 0xbcd4ff,
        sunIntensity: 0.95,
        fillHex: 0xfdba74,
        fillIntensity: 0.36,
        fogHex: 0x13162b,
        fogDensity: 0.0072,
        exposure: 0.98
    })
});

function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
}

function createSeededRng(seed = 200101) {
    let s = (Number(seed) || 200101) >>> 0;
    return function nextRand() {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Compute responsive vertical FOV & portrait pullback scale matching Main Map.
 */
export function computeResponsiveCameraMetrics(width, height, baseFov = 46, maxPortraitFov = 62) {
    const safeW = Math.max(1, Number(width) || 1024);
    const safeH = Math.max(1, Number(height) || 768);
    const aspect = safeW / safeH;
    let fov = Number(baseFov) || 46;
    let pullbackScale = 1.0;
    if (aspect < 0.85) {
        fov = Math.min(Number(maxPortraitFov) || 62, fov + (0.85 - aspect) * 28);
        pullbackScale = Math.min(1.36, 1 + (0.85 - aspect) * 0.42);
    } else if (aspect < 1.15) {
        fov = fov + (1.15 - aspect) * 8;
        pullbackScale = 1 + (1.15 - aspect) * 0.14;
    }
    return {
        aspect,
        fov: Number(fov.toFixed(2)),
        pullbackScale: Number(pullbackScale.toFixed(3)),
        isPortrait: aspect < 0.9
    };
}

/**
 * Shortest-angle smooth avatar facing turn helper (exact Main Map feel).
 */
export function stepAvatarHeading(currentYaw, moveX, moveZ, dt, turnSpeed = 14) {
    const cur = Number(currentYaw) || 0;
    if (Math.hypot(moveX, moveZ) < 0.001) return cur;
    const desiredY = Math.atan2(moveX, moveZ);
    let deltaY = desiredY - cur;
    while (deltaY > Math.PI) deltaY -= Math.PI * 2;
    while (deltaY < -Math.PI) deltaY += Math.PI * 2;
    const stepDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    return cur + deltaY * Math.min(1, stepDt * (Number(turnSpeed) || 14));
}

/**
 * Create a reusable Main-Map camera & movement rig for any Koinonia 3D game.
 *
 * Features:
 * - Smooth damped avatar follow (`followTarget` / `update(camera, dt, targetPos)`)
 * - Full 360-degree 1-finger / mouse drag orbit (`azimuth` + `elevation` / `polar`)
 * - 2-finger pinch-to-zoom, desktop mouse wheel zoom, and HUD `+ / - / recenter`
 * - Exact Main-Map camera-relative movement vector (`getCameraRelativeMove(inX, inZ)`)
 * - Full `.dispose()` event listener cleanup
 */
export function createMainMapCameraRig(options = {}) {
    const cfg = options && typeof options === 'object' ? options : {};
    const minRadius = clampNum(cfg.minRadius, 2.0, 200, MAIN_MAP_CAMERA_DEFAULTS.minRadius);
    const maxRadius = clampNum(cfg.maxRadius, minRadius + 1, 300, MAIN_MAP_CAMERA_DEFAULTS.maxRadius);
    const minElevation = clampNum(cfg.minElevation, 0.05, 1.45, MAIN_MAP_CAMERA_DEFAULTS.minElevation);
    const maxElevation = clampNum(cfg.maxElevation, minElevation + 0.05, 1.5, MAIN_MAP_CAMERA_DEFAULTS.maxElevation);
    const initAz = Number.isFinite(Number(cfg.azimuth)) ? Number(cfg.azimuth) : MAIN_MAP_CAMERA_DEFAULTS.azimuth;
    const initEl = clampNum(cfg.elevation, minElevation, maxElevation, MAIN_MAP_CAMERA_DEFAULTS.elevation);
    const initRad = clampNum(cfg.radius, minRadius, maxRadius, MAIN_MAP_CAMERA_DEFAULTS.radius);
    const initLookX = Number(cfg.lookX) || 0;
    const initLookY = Number.isFinite(Number(cfg.lookY)) ? Number(cfg.lookY) : MAIN_MAP_CAMERA_DEFAULTS.lookY;
    const initLookZ = Number(cfg.lookZ) || 0;
    const camHeightOffset = Number.isFinite(Number(cfg.camHeightOffset)) ? Number(cfg.camHeightOffset) : MAIN_MAP_CAMERA_DEFAULTS.camHeightOffset;
    const damping = clampNum(cfg.damping, 1.0, 30.0, MAIN_MAP_CAMERA_DEFAULTS.damping);
    const followDamping = clampNum(cfg.followDamping, 1.0, 30.0, MAIN_MAP_CAMERA_DEFAULTS.followDamping);
    const rotateSensitivity = clampNum(cfg.rotateSensitivity, 0.001, 0.05, MAIN_MAP_CAMERA_DEFAULTS.rotateSensitivity);
    const pitchSensitivity = clampNum(cfg.pitchSensitivity, 0.001, 0.03, MAIN_MAP_CAMERA_DEFAULTS.pitchSensitivity);
    const wheelStep = clampNum(cfg.wheelStep, 0.4, 10, MAIN_MAP_CAMERA_DEFAULTS.wheelStep);
    const zoomButtonStep = clampNum(cfg.zoomButtonStep, 0.5, 14, MAIN_MAP_CAMERA_DEFAULTS.zoomButtonStep);
    const baseFov = clampNum(cfg.baseFov, 30, 80, MAIN_MAP_CAMERA_DEFAULTS.baseFov);
    const maxPortraitFov = clampNum(cfg.maxPortraitFov, baseFov, 85, MAIN_MAP_CAMERA_DEFAULTS.maxPortraitFov);
    const followYOffset = Number.isFinite(Number(cfg.followYOffset)) ? Number(cfg.followYOffset) : initLookY;
    const CORE_IGNORE_SELECTOR = 'button, a, input, select, textarea, [data-no-orbit], [data-eh-joystick], [data-eh-roam-joystick], [data-kdb-joy], [data-kdb-jump], [data-kdb-dash], [data-kdb-role], [data-kdb-role-trigger], [data-kdb-role-toggle], [data-kdb-minimap-toggle], [data-kdb-hud], [data-db-joy], [data-kbb-joystick], [data-kbb-jump], [data-kbb-action], [data-bb-joy], [data-ksf-joystick], [data-ksf-action], [data-sf-joy], [data-ks-joy], [data-ksr-joystick], [data-sr-joy], [data-kah-joystick], [data-kah-jump], [data-kah-dash], [data-ah-joy], [data-kob-joy], [data-kob-joy-zone], [data-kob-action], [data-ob-joy], [data-kmc-action-arc], .kmc-joy-pad, .kmc-joy-zone, .kmc-action-arc, .kmc-btn, .eh-joy, .eh-joystick-zone, .eh-roam-joystick, .kdb-joy-pad, .kdb-jump-btn, .kdb-dash-btn, .kdb-controls-bottom, .kdb-action-cluster, .kdb-hud-top, .kdb-hud-actions, .kdb-role-wheel, .kdb-role-pill, .kdb-role-drawer, .kdb-minimap-wrap, .kdb-modal-slot, .db-joy, .bb-joy, .sf-joy, .ks-joy, .sr-joy, .ah-joy, .ob-joy';
    const ignoreSelector = typeof cfg.ignoreSelector === 'string' && cfg.ignoreSelector.trim()
        ? `${CORE_IGNORE_SELECTOR}, ${cfg.ignoreSelector.trim()}`
        : CORE_IGNORE_SELECTOR;

    const state = {
        dragging: false,
        pointerId: null,
        activePointers: new Map(),
        pinchStartDist: 0,
        pinchStartRadius: initRad,
        wasPinch: false,
        startX: 0,
        startY: 0,
        lastX: 0,
        lastY: 0,
        movedDist: 0,
        azimuth: initAz,
        targetAzimuth: initAz,
        elevation: initEl,
        targetElevation: initEl,
        radius: initRad,
        targetRadius: initRad,
        lookX: initLookX,
        lookY: initLookY,
        lookZ: initLookZ,
        targetLookX: initLookX,
        targetLookY: initLookY,
        targetLookZ: initLookZ,
        portraitPullbackScale: 1.0,
        defaultAzimuth: initAz,
        defaultElevation: initEl,
        defaultRadius: initRad,
        minRadius,
        maxRadius,
        minElevation,
        maxElevation,
        disposed: false
    };

    // Scratch output object for zero-allocation camera-relative movement
    const _moveOut = { x: 0, z: 0, dx: 0, dz: 0 };

    let attachedCanvas = null;
    let attachedWin = null;
    let boundDown = null;
    let boundMove = null;
    let boundUp = null;
    let boundWheel = null;
    let hudBindings = [];

    function shouldIgnoreTarget(target) {
        if (!target || typeof target.closest !== 'function') return false;
        try {
            return Boolean(target.closest(ignoreSelector));
        } catch (_err) {
            return false;
        }
    }

    function setTargetRadius(nextRad) {
        state.targetRadius = clampNum(nextRad, state.minRadius, state.maxRadius, state.targetRadius);
        return state.targetRadius;
    }

    function setTargetElevation(nextEl) {
        state.targetElevation = clampNum(nextEl, state.minElevation, state.maxElevation, state.targetElevation);
        return state.targetElevation;
    }

    function rotateBy(deltaAzimuth = 0, deltaElevation = 0) {
        const dAz = Number(deltaAzimuth) || 0;
        const dEl = Number(deltaElevation) || 0;
        state.targetAzimuth += dAz;
        setTargetElevation(state.targetElevation + dEl);
        return { targetAzimuth: state.targetAzimuth, targetElevation: state.targetElevation };
    }

    function zoomBy(deltaRadius = 0) {
        return setTargetRadius(state.targetRadius + (Number(deltaRadius) || 0));
    }

    function zoomIn(step = zoomButtonStep) {
        return zoomBy(-Math.abs(Number(step) || zoomButtonStep));
    }

    function zoomOut(step = zoomButtonStep) {
        return zoomBy(Math.abs(Number(step) || zoomButtonStep));
    }

    function recenter(targetPos = null, opts = {}) {
        state.targetAzimuth = Number.isFinite(Number(opts.azimuth)) ? Number(opts.azimuth) : state.defaultAzimuth;
        setTargetElevation(Number.isFinite(Number(opts.elevation)) ? Number(opts.elevation) : state.defaultElevation);
        setTargetRadius(Number.isFinite(Number(opts.radius)) ? Number(opts.radius) : state.defaultRadius);
        if (targetPos && typeof targetPos === 'object') {
            state.targetLookX = Number(targetPos.x) || 0;
            state.targetLookY = (Number(targetPos.y) || 0) + followYOffset;
            state.targetLookZ = Number(targetPos.z) || 0;
        }
        if (opts.immediate) {
            state.azimuth = state.targetAzimuth;
            state.elevation = state.targetElevation;
            state.radius = state.targetRadius;
            state.lookX = state.targetLookX;
            state.lookY = state.targetLookY;
            state.lookZ = state.targetLookZ;
        }
    }

    function setFollowTarget(x, y, z, immediate = false) {
        state.targetLookX = Number(x) || 0;
        state.targetLookY = (Number(y) || 0) + followYOffset;
        state.targetLookZ = Number(z) || 0;
        if (immediate) {
            state.lookX = state.targetLookX;
            state.lookY = state.targetLookY;
            state.lookZ = state.targetLookZ;
        }
    }

    /**
     * Exact Main-Map camera-relative movement vector math.
     * Pushing forward (inZ = -1) always moves in the direction the camera faces.
     */
    function getCameraRelativeMove(inX = 0, inZ = 0, out = null) {
        const ix = Number(inX) || 0;
        const iz = Number(inZ) || 0;
        const az = Number(state.azimuth) || 0;
        const sinAz = Math.sin(az);
        const cosAz = Math.cos(az);
        const worldDx = ix * cosAz + iz * sinAz;
        const worldDz = -ix * sinAz + iz * cosAz;
        const dest = out && typeof out === 'object' ? out : _moveOut;
        dest.x = worldDx;
        dest.z = worldDz;
        dest.dx = worldDx;
        dest.dz = worldDz;
        return dest;
    }

    function applyViewport(camera, width, height) {
        const metrics = computeResponsiveCameraMetrics(width, height, baseFov, maxPortraitFov);
        state.portraitPullbackScale = metrics.pullbackScale;
        if (camera) {
            camera.aspect = metrics.aspect;
            camera.fov = metrics.fov;
            if (typeof camera.updateProjectionMatrix === 'function') {
                camera.updateProjectionMatrix();
            }
        }
        return metrics;
    }

    function update(camera, dt = 0.016, targetPos = null) {
        if (state.disposed) return;
        if (targetPos && typeof targetPos === 'object') {
            state.targetLookX = Number(targetPos.x) || 0;
            state.targetLookY = (Number(targetPos.y) || 0) + followYOffset;
            state.targetLookZ = Number(targetPos.z) || 0;
        }

        const stepDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
        const orbitLerp = stepDt > 0 ? 1 - Math.exp(-stepDt * damping) : 1;
        const lookLerp = stepDt > 0 ? 1 - Math.exp(-stepDt * followDamping) : 1;

        state.targetRadius = clampNum(state.targetRadius, state.minRadius, state.maxRadius, state.defaultRadius);
        state.targetElevation = clampNum(state.targetElevation, state.minElevation, state.maxElevation, state.defaultElevation);

        state.azimuth += (state.targetAzimuth - state.azimuth) * orbitLerp;
        state.elevation += (state.targetElevation - state.elevation) * orbitLerp;
        state.radius += (state.targetRadius - state.radius) * orbitLerp;
        state.lookX += (state.targetLookX - state.lookX) * lookLerp;
        state.lookY += (state.targetLookY - state.lookY) * lookLerp;
        state.lookZ += (state.targetLookZ - state.lookZ) * lookLerp;

        if (!camera || !camera.position) return;
        const effectiveRadius = state.radius * (Number(state.portraitPullbackScale) || 1.0);
        const el = state.elevation;
        const az = state.azimuth;
        const cx = state.lookX + Math.sin(az) * Math.cos(el) * effectiveRadius;
        const cy = state.lookY + Math.sin(el) * effectiveRadius + camHeightOffset;
        const cz = state.lookZ + Math.cos(az) * Math.cos(el) * effectiveRadius;
        if (typeof camera.position.set === 'function') {
            camera.position.set(cx, cy, cz);
        } else {
            camera.position.x = cx;
            camera.position.y = cy;
            camera.position.z = cz;
        }
        if (typeof camera.lookAt === 'function') {
            camera.lookAt(state.lookX, state.lookY, state.lookZ);
        }
    }

    function handlePointerDown(e) {
        if (state.disposed || !e) return;
        if (typeof cfg.shouldAllowOrbit === 'function' && !cfg.shouldAllowOrbit(e)) return;
        if (shouldIgnoreTarget(e.target)) return;
        const pid = e.pointerId !== undefined ? e.pointerId : 1;
        const cx = Number(e.clientX) || 0;
        const cy = Number(e.clientY) || 0;
        state.activePointers.set(pid, { x: cx, y: cy });

        if (state.activePointers.size === 2) {
            const pts = Array.from(state.activePointers.values());
            state.pinchStartDist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
            state.pinchStartRadius = state.targetRadius;
            state.wasPinch = true;
            state.dragging = false;
            state.pointerId = null;
            return;
        }
        if (state.activePointers.size === 1) {
            state.dragging = true;
            state.wasPinch = false;
            state.pointerId = pid;
            state.startX = cx;
            state.startY = cy;
            state.lastX = cx;
            state.lastY = cy;
            state.movedDist = 0;
        }
    }

    function handlePointerMove(e) {
        if (state.disposed || !e) return;
        const pid = e.pointerId !== undefined ? e.pointerId : 1;
        const cx = Number(e.clientX) || 0;
        const cy = Number(e.clientY) || 0;

        if (state.activePointers.has(pid)) {
            state.activePointers.set(pid, { x: cx, y: cy });
            if (state.activePointers.size >= 2) {
                const pts = Array.from(state.activePointers.values());
                const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
                const scale = state.pinchStartDist / dist;
                setTargetRadius(state.pinchStartRadius * scale);
                return;
            }
        }
        if (state.dragging && pid === state.pointerId) {
            const dx = cx - state.lastX;
            const dy = cy - state.lastY;
            state.lastX = cx;
            state.lastY = cy;
            state.movedDist += Math.hypot(dx, dy);
            state.targetAzimuth -= dx * rotateSensitivity;
            setTargetElevation(state.targetElevation + dy * pitchSensitivity);
        }
    }

    function handlePointerUp(e) {
        if (!e) return;
        const pid = e.pointerId !== undefined ? e.pointerId : 1;
        if (state.activePointers.has(pid)) {
            state.activePointers.delete(pid);
        }
        if (state.dragging && pid === state.pointerId) {
            state.dragging = false;
            state.pointerId = null;
        }
        if (state.activePointers.size === 0) {
            state.wasPinch = false;
        }
    }

    function handleWheel(e) {
        if (state.disposed || !e) return;
        if (typeof cfg.shouldAllowOrbit === 'function' && !cfg.shouldAllowOrbit(e)) return;
        if (typeof e.preventDefault === 'function') e.preventDefault();
        const dy = Number(e.deltaY) || 0;
        if (dy === 0) return;
        const delta = Math.sign(dy) * Math.min(3.8, Math.abs(dy) * 0.02 + wheelStep * 0.55);
        zoomBy(delta);
    }

    function detach() {
        if (attachedCanvas && typeof attachedCanvas.removeEventListener === 'function') {
            if (boundDown) attachedCanvas.removeEventListener('pointerdown', boundDown);
            if (boundWheel) attachedCanvas.removeEventListener('wheel', boundWheel);
        }
        if (attachedWin && typeof attachedWin.removeEventListener === 'function') {
            if (boundMove) attachedWin.removeEventListener('pointermove', boundMove);
            if (boundUp) {
                attachedWin.removeEventListener('pointerup', boundUp);
                attachedWin.removeEventListener('pointercancel', boundUp);
            }
        }
        for (let i = 0; i < hudBindings.length; i += 1) {
            const b = hudBindings[i];
            if (b && b.el && typeof b.el.removeEventListener === 'function') {
                b.el.removeEventListener('click', b.fn);
            }
        }
        hudBindings = [];
        attachedCanvas = null;
        attachedWin = null;
        boundDown = null;
        boundMove = null;
        boundUp = null;
        boundWheel = null;
        state.activePointers.clear();
        state.dragging = false;
        state.pointerId = null;
    }

    function attach(canvasEl, attachOpts = {}) {
        detach();
        if (!canvasEl || state.disposed) return false;
        attachedCanvas = canvasEl;
        attachedWin = attachOpts.windowObj || (typeof window !== 'undefined' ? window : canvasEl);
        boundDown = (e) => handlePointerDown(e);
        boundMove = (e) => handlePointerMove(e);
        boundUp = (e) => handlePointerUp(e);
        boundWheel = (e) => handleWheel(e);

        if (typeof attachedCanvas.addEventListener === 'function') {
            attachedCanvas.addEventListener('pointerdown', boundDown);
            attachedCanvas.addEventListener('wheel', boundWheel, { passive: false });
        }
        if (attachedWin && typeof attachedWin.addEventListener === 'function') {
            attachedWin.addEventListener('pointermove', boundMove);
            attachedWin.addEventListener('pointerup', boundUp);
            attachedWin.addEventListener('pointercancel', boundUp);
        }
        return true;
    }

    function bindHudZoomButtons(rootEl, opts = {}) {
        if (!rootEl || typeof rootEl.querySelector !== 'function') return 0;
        const zoomInEl = rootEl.querySelector(opts.zoomInSelector || '[data-rig-zoom-in]');
        const zoomOutEl = rootEl.querySelector(opts.zoomOutSelector || '[data-rig-zoom-out]');
        const recenterEl = rootEl.querySelector(opts.recenterSelector || '[data-rig-recenter]');
        let bound = 0;
        const addClick = (el, fn) => {
            if (!el || typeof el.addEventListener !== 'function') return;
            el.addEventListener('click', fn);
            hudBindings.push({ el, fn });
            bound += 1;
        };
        addClick(zoomInEl, () => zoomIn());
        addClick(zoomOutEl, () => zoomOut());
        addClick(recenterEl, () => {
            const pos = typeof opts.getTargetPos === 'function' ? opts.getTargetPos() : null;
            recenter(pos);
        });
        return bound;
    }

    function dispose() {
        detach();
        state.disposed = true;
    }

    if (cfg.canvas) {
        attach(cfg.canvas, { windowObj: cfg.windowObj });
    }

    return {
        isMainMapCameraRig: true,
        version: MAIN_MAP_RIG_VERSION,
        state,
        get azimuth() { return state.azimuth; },
        get targetAzimuth() { return state.targetAzimuth; },
        get elevation() { return state.elevation; },
        get targetElevation() { return state.targetElevation; },
        get polar() { return Math.PI / 2 - state.elevation; },
        get targetPolar() { return Math.PI / 2 - state.targetElevation; },
        get radius() { return state.radius; },
        get targetRadius() { return state.targetRadius; },
        attach,
        detach,
        bindHudZoomButtons,
        applyViewport,
        setFollowTarget,
        update,
        rotateBy,
        zoomBy,
        zoomIn,
        zoomOut,
        recenter,
        getCameraRelativeMove,
        stepAvatarHeading,
        handlePointerDown,
        handlePointerMove,
        handlePointerUp,
        handleWheel,
        dispose
    };
}

/**
 * Resolve the active player's saved custom avatar config across ALL Koinonia games.
 * Checks passed config -> EmberHavenEngine.getActivePlayerAvatarConfig() -> KoinoniaAvatar.sanitize.
 */
export function resolveActivePlayerAvatarConfig(rawConfig = null) {
    const g = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : {});
    const avatarApi = (g && g.KoinoniaAvatar) || null;
    const sanitizeFn = avatarApi && (typeof avatarApi.sanitize === 'function'
        ? avatarApi.sanitize
        : (typeof avatarApi.normalizeAvatarConfig === 'function' ? avatarApi.normalizeAvatarConfig : null));

    const hasKeys = (obj) => Boolean(obj && typeof obj === 'object' && !Array.isArray(obj) && Object.keys(obj).length > 0);
    let source = hasKeys(rawConfig) ? rawConfig : null;

    if (!source && g && g.EmberHavenEngine && typeof g.EmberHavenEngine.getActivePlayerAvatarConfig === 'function') {
        try {
            const fromEngine = g.EmberHavenEngine.getActivePlayerAvatarConfig();
            if (hasKeys(fromEngine)) source = fromEngine;
        } catch (_err) {
            // safe fallback
        }
    }

    const base = source || {};
    const sanitized = sanitizeFn ? sanitizeFn(base) : {
        robeColor: String(base.robeColor || base.robe_color || 'ember-orange'),
        hairStyle: String(base.hairStyle || base.hair_style || 'short'),
        hairColor: String(base.hairColor || base.hair_color || 'espresso'),
        skinTone: String(base.skinTone || base.skin_tone || 'tone-3'),
        accessory: String(base.accessory || 'none')
    };

    return { ...sanitized };
}

/**
 * Resolve the active player's display name, always preserving "I Am Loved" (and numbered variants).
 */
export function resolveActivePlayerDisplayName(rawName = '') {
    const direct = String(rawName == null ? '' : rawName).trim();
    if (/^I Am Loved(?: \d+)?$/.test(direct)) return direct;
    if (direct) return direct.slice(0, 24);
    const g = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : {});
    if (g && g.EmberHavenEngine && typeof g.EmberHavenEngine.getLocalPlayerDisplayName === 'function') {
        try {
            const engineName = String(g.EmberHavenEngine.getLocalPlayerDisplayName() || '').trim();
            if (/^I Am Loved(?: \d+)?$/.test(engineName)) return engineName;
            if (engineName) return engineName.slice(0, 24);
        } catch (_err) {
            // safe fallback
        }
    }
    return 'Friend';
}

function buildNameplateSprite(T, displayName) {
    if (!displayName || typeof document === 'undefined' || typeof T.CanvasTexture !== 'function' || typeof T.Sprite !== 'function') {
        return null;
    }
    try {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.clearRect(0, 0, 256, 64);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(12, 10, 232, 44, 22);
        } else {
            ctx.rect(12, 10, 232, 44);
        }
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#FFFBEB';
        ctx.font = '700 24px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(displayName).slice(0, 18), 128, 33);
        const tex = new T.CanvasTexture(canvas);
        if ('colorSpace' in tex && T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
        const mat = new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
        const sprite = new T.Sprite(mat);
        sprite.scale.set(2.15, 0.54, 1);
        sprite.position.set(0, 2.38, 0);
        return sprite;
    } catch (_err) {
        return null;
    }
}

/**
 * Build the active player's full custom 3D avatar using window.KoinoniaAvatar.buildAvatarParts
 * (with exact robe color, hair style, hair color, skin tone, accessory prop, optional nameplate,
 * and smooth idle/walking/jumping setPose animation).
 */
export function createActivePlayerAvatar(THREE = DEFAULT_THREE, opts = {}) {
    const T = THREE || DEFAULT_THREE;
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const rawAvatar = cfg.avatarConfig || cfg.avatar || null;
    const avatarConfig = resolveActivePlayerAvatarConfig(rawAvatar);
    const displayName = resolveActivePlayerDisplayName(cfg.displayName || cfg.name || '');
    const scale = Number.isFinite(Number(cfg.scale)) ? Number(cfg.scale) : 1.0;
    const castShadow = cfg.castShadow !== false;
    const showNameTag = cfg.showNameTag !== false;

    const g = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : {});
    const avatarApi = (g && g.KoinoniaAvatar) || null;
    const group = new T.Group();
    const bodyPivot = new T.Group();
    group.add(bodyPivot);

    let avatarParts = null;
    let builtWithKoinoniaAvatar = false;

    if (avatarApi && typeof avatarApi.buildAvatarParts === 'function') {
        try {
            avatarParts = avatarApi.buildAvatarParts(T, avatarConfig, {
                castShadow,
                receiveShadow: Boolean(cfg.receiveShadow),
                scale
            });
            if (avatarParts) {
                bodyPivot.add(avatarParts);
                builtWithKoinoniaAvatar = true;
            }
        } catch (_err) {
            avatarParts = null;
        }
    }

    if (!avatarParts) {
        // Color-faithful stylized fallback (honors exact custom robe/skin/hair hexes!)
        const robeHexStr = avatarApi && typeof avatarApi.getRobeHex === 'function'
            ? avatarApi.getRobeHex(avatarConfig.robeColor) : '#EA580C';
        const skinHexStr = avatarApi && typeof avatarApi.getSkinHex === 'function'
            ? avatarApi.getSkinHex(avatarConfig.skinTone) : '#D99B6C';
        const hairHexStr = avatarApi && typeof avatarApi.getHairHex === 'function'
            ? avatarApi.getHairHex(avatarConfig.hairColor) : '#3B2314';
        const parseHex = (h, fb) => {
            const p = parseInt(String(h || '').replace('#', ''), 16);
            return Number.isFinite(p) ? p : fb;
        };

        const body = new T.Mesh(
            new T.CylinderGeometry(0.28 * scale, 0.42 * scale, 1.05 * scale, 8),
            new T.MeshStandardMaterial({ color: parseHex(robeHexStr, 0xEA580C), roughness: 0.72, flatShading: true })
        );
        body.position.set(0, 0.58 * scale, 0);
        body.castShadow = castShadow;

        const head = new T.Mesh(
            new T.SphereGeometry(0.26 * scale, 10, 10),
            new T.MeshStandardMaterial({ color: parseHex(skinHexStr, 0xD99B6C), roughness: 0.65 })
        );
        head.position.set(0, 1.32 * scale, 0);
        head.castShadow = castShadow;

        const hair = new T.Mesh(
            new T.SphereGeometry(0.275 * scale, 9, 8),
            new T.MeshStandardMaterial({ color: parseHex(hairHexStr, 0x3B2314), roughness: 0.78, flatShading: true })
        );
        hair.position.set(0, 1.41 * scale, -0.02 * scale);
        hair.scale.set(1.02, 0.72, 1.02);

        bodyPivot.add(body, head, hair);
        avatarParts = bodyPivot;
    }

    let nameplate = null;
    if (showNameTag) {
        nameplate = buildNameplateSprite(T, displayName);
        if (nameplate) {
            if (scale !== 1.0 && nameplate.position) {
                nameplate.position.y = 2.25 * scale;
            }
            group.add(nameplate);
        }
    }

    group.userData = group.userData || {};
    group.userData.isActivePlayerAvatar = true;
    group.userData.isSelf = true;
    group.userData.displayName = displayName;
    group.userData.peerName = displayName;
    group.userData.appliedAvatarConfig = { ...avatarConfig };
    group.userData.koinoniaAvatar = { config: { ...avatarConfig } };

    function setPose(pose = 'idle', elapsed = 0, stridePhase = 0) {
        const t = Number(elapsed) || 0;
        const phase = Number(stridePhase) || t * 9.5;
        if (pose === 'walking' || pose === 'running') {
            bodyPivot.position.y = Math.abs(Math.sin(phase)) * 0.14 * scale;
            bodyPivot.rotation.z = Math.sin(phase) * 0.065;
            bodyPivot.rotation.x = 0.05;
        } else if (pose === 'jumping') {
            bodyPivot.position.y = 0.08 * scale;
            bodyPivot.rotation.z = 0;
            bodyPivot.rotation.x = -0.08;
        } else {
            bodyPivot.position.y = Math.sin(t * 2.4) * 0.025 * scale;
            bodyPivot.rotation.z = 0;
            bodyPivot.rotation.x = 0;
        }
    }

    function dispose() {
        if (builtWithKoinoniaAvatar && avatarApi && typeof avatarApi.disposeAvatarParts === 'function' && avatarParts) {
            try { avatarApi.disposeAvatarParts(avatarParts); } catch (_err) {}
        }
        if (typeof group.traverse === 'function') {
            group.traverse((obj) => {
                if (obj.geometry && typeof obj.geometry.dispose === 'function') {
                    try { obj.geometry.dispose(); } catch (_err) {}
                }
                if (obj.material) {
                    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                    for (let i = 0; i < mats.length; i += 1) {
                        const m = mats[i];
                        if (m && m.map && typeof m.map.dispose === 'function') {
                            try { m.map.dispose(); } catch (_err) {}
                        }
                        if (m && typeof m.dispose === 'function') {
                            try { m.dispose(); } catch (_err) {}
                        }
                    }
                }
            });
        }
    }

    return {
        group,
        bodyPivot,
        avatarParts,
        nameplate,
        avatarConfig: { ...avatarConfig },
        displayName,
        builtWithKoinoniaAvatar,
        setPose,
        dispose
    };
}

/**
 * Apply the exact Main Map renderer polish, lighting rig & atmospheric fog to any 3D game.
 */
export function getManilaTimeOfDayPalette(nowDate = new Date()) {
    let hour = 12;
    try {
        const d = nowDate instanceof Date ? nowDate : new Date(nowDate);
        const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', hour: '2-digit', hour12: false }).formatToParts(d);
        const hPart = parts.find((p) => p.type === 'hour');
        const parsed = hPart ? Number(hPart.value) : NaN;
        if (Number.isFinite(parsed)) hour = parsed % 24;
    } catch (_err) {
        hour = (new Date().getUTCHours() + 8) % 24;
    }
    if (hour >= 5 && hour < 10) {
        return {
            phase: 'morning', hour, label: 'Golden Dawn', preset: 'dawn', isNight: false,
            skyTop: 0x38BDF8, hemiSky: 0xFFF6E6, hemiGround: 0x82D4C9, hemiIntensity: 1.08,
            sunHex: 0xFFE3B3, sunIntensity: 1.84, fillHex: 0x99D8FA, fillIntensity: 0.44,
            rimHex: 0xFFDCA6, rimIntensity: 0.44,
            fogHex: 0xCFECEB, fogDensity: 0.0034, exposure: 1.15, sunPosition: [30, 26, 20]
        };
    }
    if (hour >= 10 && hour < 16) {
        return {
            phase: 'day', hour, label: 'Bright Daylight', preset: 'coastal', isNight: false,
            skyTop: 0x0EA5E9, hemiSky: 0xFFF8EB, hemiGround: 0x7DD3C8, hemiIntensity: 1.12,
            sunHex: 0xFFF3D4, sunIntensity: 1.88, fillHex: 0x8FD6F8, fillIntensity: 0.44,
            rimHex: 0xFFE3A8, rimIntensity: 0.42,
            fogHex: 0xBCEEEB, fogDensity: 0.0032, exposure: 1.16, sunPosition: [18, 44, 16]
        };
    }
    if (hour >= 16 && hour < 19) {
        return {
            phase: 'sunset', hour, label: 'Golden Sunset', preset: 'golden', isNight: false,
            skyTop: 0x2E325A, hemiSky: 0xFFE2C2, hemiGround: 0xE59B72, hemiIntensity: 1.0,
            sunHex: 0xFFC58A, sunIntensity: 1.86, fillHex: 0x93B8F2, fillIntensity: 0.42,
            rimHex: 0xFFB870, rimIntensity: 0.50,
            fogHex: 0xF2B88B, fogDensity: 0.0038, exposure: 1.12, sunPosition: [-28, 22, 24]
        };
    }
    return {
        phase: 'night', hour, label: 'Starry Night', preset: 'twilight', isNight: true,
        skyTop: 0x0F172A, hemiSky: 0x93C5FD, hemiGround: 0x1E2A4A, hemiIntensity: 0.68,
        sunHex: 0xC7DCFF, sunIntensity: 0.78, fillHex: 0x5B7BB2, fillIntensity: 0.34,
        rimHex: 0xFDBA74, rimIntensity: 0.24,
        fogHex: 0x121B36, fogDensity: 0.0056, exposure: 1.04, sunPosition: [-22, 32, -18]
    };
}

export function applyMainMapLightingAndAtmosphere(THREE = DEFAULT_THREE, scene = null, renderer = null, opts = {}) {
    const T = THREE || DEFAULT_THREE;
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const isEco = Boolean(cfg.ecoGraphics || cfg.graphicsMode === 'eco');
    const isRestMode = Boolean(cfg.isRestMode || cfg.starryMode);
    const presetKey = cfg.preset || (isRestMode ? 'twilight' : 'golden');
    const basePreset = MAIN_MAP_LIGHTING_PRESETS[presetKey] || MAIN_MAP_LIGHTING_PRESETS.golden;

    const hemiSky = cfg.hemiSky !== undefined ? cfg.hemiSky : basePreset.hemiSky;
    const hemiGround = cfg.hemiGround !== undefined ? cfg.hemiGround : basePreset.hemiGround;
    const hemiIntensity = Number.isFinite(Number(cfg.hemiIntensity)) ? Number(cfg.hemiIntensity) : basePreset.hemiIntensity;
    const sunHex = cfg.sunHex !== undefined ? cfg.sunHex : basePreset.sunHex;
    const sunIntensity = Number.isFinite(Number(cfg.sunIntensity)) ? Number(cfg.sunIntensity) : basePreset.sunIntensity;
    const fillHex = cfg.fillHex !== undefined ? cfg.fillHex : basePreset.fillHex;
    const fillIntensity = Number.isFinite(Number(cfg.fillIntensity)) ? Number(cfg.fillIntensity) : basePreset.fillIntensity;
    const fogHex = cfg.fogHex !== undefined ? cfg.fogHex : basePreset.fogHex;
    const fogDensity = Number.isFinite(Number(cfg.fogDensity)) ? Number(cfg.fogDensity) : basePreset.fogDensity;
    const exposure = Number.isFinite(Number(cfg.exposure)) ? Number(cfg.exposure) : basePreset.exposure;

    if (renderer) {
        const dprCap = isEco ? 1.25 : 2;
        const rawDpr = (typeof window !== 'undefined' && Number(window.devicePixelRatio)) || 1;
        if (typeof renderer.setPixelRatio === 'function') {
            renderer.setPixelRatio(Math.min(dprCap, rawDpr));
        }
        if (T.SRGBColorSpace !== undefined) {
            renderer.outputColorSpace = T.SRGBColorSpace;
        }
        if (T.ACESFilmicToneMapping !== undefined) {
            renderer.toneMapping = T.ACESFilmicToneMapping;
        }
        renderer.toneMappingExposure = exposure;
        if (renderer.shadowMap) {
            renderer.shadowMap.enabled = !isEco;
            if (T.PCFShadowMap !== undefined) {
                renderer.shadowMap.type = T.PCFShadowMap;
            }
        }
    }

    let hemi = null;
    let sun = null;
    let fillLight = null;
    let fog = null;

    if (scene) {
        if (cfg.addFog !== false && typeof T.FogExp2 === 'function') {
            fog = new T.FogExp2(fogHex, fogDensity);
            scene.fog = fog;
        }
        if (typeof T.HemisphereLight === 'function') {
            hemi = new T.HemisphereLight(hemiSky, hemiGround, hemiIntensity);
            scene.add(hemi);
        }
        if (typeof T.DirectionalLight === 'function') {
            sun = new T.DirectionalLight(sunHex, sunIntensity);
            const sunPos = Array.isArray(cfg.sunPosition) ? cfg.sunPosition : [28, 36, 22];
            if (sun.position && typeof sun.position.set === 'function') {
                sun.position.set(sunPos[0], sunPos[1], sunPos[2]);
            }
            if (!isEco && cfg.castShadows !== false) {
                sun.castShadow = true;
                if (sun.shadow) {
                    if (sun.shadow.mapSize) {
                        sun.shadow.mapSize.width = 1024;
                        sun.shadow.mapSize.height = 1024;
                    }
                    if (sun.shadow.camera) {
                        const extent = Number(cfg.shadowExtent) || 38;
                        sun.shadow.camera.near = 2;
                        sun.shadow.camera.far = 128;
                        sun.shadow.camera.left = -extent;
                        sun.shadow.camera.right = extent;
                        sun.shadow.camera.top = extent;
                        sun.shadow.camera.bottom = -extent;
                    }
                    sun.shadow.bias = -0.0005;
                }
            }
            scene.add(sun);

            fillLight = new T.DirectionalLight(fillHex, fillIntensity);
            const fillPos = Array.isArray(cfg.fillPosition) ? cfg.fillPosition : [-28, 16, -24];
            if (fillLight.position && typeof fillLight.position.set === 'function') {
                fillLight.position.set(fillPos[0], fillPos[1], fillPos[2]);
            }
            scene.add(fillLight);
        }
    }

    return {
        preset: presetKey,
        hemi,
        sun,
        fillLight,
        fog,
        dispose() {
            if (!scene) return;
            if (hemi && typeof scene.remove === 'function') scene.remove(hemi);
            if (sun && typeof scene.remove === 'function') scene.remove(sun);
            if (fillLight && typeof scene.remove === 'function') scene.remove(fillLight);
        }
    };
}

/**
 * Build the Main Map's crisp scenic base:
 * - Animated ocean, foam, distant mountains, clouds & bobbing sailboats via koinonia-scenic-horizon.js
 * - Optional sculpted multi-tier coastal island trim & InstancedMesh lush nature
 *   (palms/pines, bushes, wildflowers, coastal boulders & warm string lanterns).
 */
export function buildMainMapScenicBase(THREE = DEFAULT_THREE, scene = null, opts = {}) {
    const T = THREE || DEFAULT_THREE;
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const islandRadius = Number.isFinite(Number(cfg.islandRadius)) ? Number(cfg.islandRadius) : 26;
    const oceanY = Number.isFinite(Number(cfg.oceanY)) ? Number(cfg.oceanY) : -0.6;
    const isEco = Boolean(cfg.ecoGraphics || cfg.graphicsMode === 'eco');
    const isRestMode = Boolean(cfg.isRestMode || cfg.starryMode);
    const seed = Number.isFinite(Number(cfg.seed)) ? Number(cfg.seed) : 200200;

    const group = new T.Group();
    if (scene && typeof scene.add === 'function') {
        scene.add(group);
    }

    // 1. Scenic Horizon Backdrop (3-argument call: THREE, scene, opts)
    let horizonHandle = null;
    const horizonFn = typeof buildScenicHorizonBackdrop === 'function'
        ? buildScenicHorizonBackdrop
        : (typeof window !== 'undefined' && window.KoinoniaScenicHorizon && window.KoinoniaScenicHorizon.buildScenicHorizonBackdrop);

    if (typeof horizonFn === 'function' && scene && cfg.includeHorizon !== false) {
        try {
            horizonHandle = horizonFn(T, scene, {
                timePhase: cfg.timePhase || null,
                islandRadius,
                oceanY,
                ecoGraphics: isEco,
                isRestMode,
                seed
            });
        } catch (_err) {
            horizonHandle = null;
        }
    }

    const disposableGeos = [];
    const disposableMats = [];
    const natureHandles = {
        palmTrunks: null,
        palmCrowns: null,
        bushes: null,
        flowers: null,
        boulders: null,
        lanterns: null
    };

    const trackGeo = (g) => { if (g) disposableGeos.push(g); return g; };
    const trackMat = (m) => { if (m) disposableMats.push(m); return m; };

    // 2. Optional sculpted multi-tier coastal island base
    if (cfg.includeIslandBase) {
        const shoreGeo = trackGeo(new T.CylinderGeometry(islandRadius * 1.03, islandRadius * 1.12, 0.9, 28));
        const shoreMat = trackMat(new T.MeshStandardMaterial({ color: 0xe6cfa0, roughness: 0.9, flatShading: true }));
        const shoreMesh = new T.Mesh(shoreGeo, shoreMat);
        shoreMesh.position.set(0, -0.32, 0);
        shoreMesh.receiveShadow = true;
        group.add(shoreMesh);

        const plateauGeo = trackGeo(new T.CylinderGeometry(islandRadius * 0.9, islandRadius * 0.95, 0.72, 24));
        const plateauMat = trackMat(new T.MeshStandardMaterial({
            color: cfg.grassColor !== undefined ? cfg.grassColor : 0x4b8e48,
            roughness: 0.88,
            flatShading: true
        }));
        const plateauMesh = new T.Mesh(plateauGeo, plateauMat);
        plateauMesh.position.set(0, 0.16, 0);
        plateauMesh.receiveShadow = true;
        group.add(plateauMesh);
    }

    // 3. Optional InstancedMesh lush coastal nature ring (zero draw-call bloat)
    if (cfg.includeNature && typeof T.InstancedMesh === 'function') {
        const rng = createSeededRng(seed + 77);
        const dummy = new T.Object3D();
        const innerR = Number.isFinite(Number(cfg.natureInnerRadius)) ? Number(cfg.natureInnerRadius) : islandRadius * 0.62;
        const outerR = Number.isFinite(Number(cfg.natureOuterRadius)) ? Number(cfg.natureOuterRadius) : islandRadius * 0.88;
        const treeCount = Number.isFinite(Number(cfg.treeCount)) ? Number(cfg.treeCount) : (isEco ? 10 : 18);
        const bushCount = Number.isFinite(Number(cfg.bushCount)) ? Number(cfg.bushCount) : (isEco ? 12 : 22);
        const flowerCount = Number.isFinite(Number(cfg.flowerCount)) ? Number(cfg.flowerCount) : (isEco ? 14 : 26);
        const boulderCount = Number.isFinite(Number(cfg.boulderCount)) ? Number(cfg.boulderCount) : (isEco ? 8 : 14);
        const baseY = Number.isFinite(Number(cfg.natureBaseY)) ? Number(cfg.natureBaseY) : 0.45;
        const isAllowed = typeof cfg.isSpotAllowed === 'function' ? cfg.isSpotAllowed : () => true;

        const pickRingSpots = (count, minR, maxR) => {
            const spots = [];
            let attempts = 0;
            while (spots.length < count && attempts < count * 8) {
                attempts += 1;
                const ang = rng() * Math.PI * 2;
                const r = minR + rng() * Math.max(1, maxR - minR);
                const x = Math.cos(ang) * r;
                const z = Math.sin(ang) * r;
                if (!isAllowed(x, z)) continue;
                spots.push({ x, z, scale: 0.8 + rng() * 0.55, rotY: rng() * Math.PI * 2 });
            }
            return spots;
        };

        const treeSpots = pickRingSpots(treeCount, innerR, outerR);
        if (treeSpots.length > 0) {
            const trunkGeo = trackGeo(new T.CylinderGeometry(0.14, 0.24, 2.3, 6));
            const trunkMat = trackMat(new T.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9, flatShading: true }));
            const crownGeo = trackGeo(new T.ConeGeometry(1.18, 2.55, 7));
            const crownMat = trackMat(new T.MeshStandardMaterial({ color: 0x2f7d46, roughness: 0.82, flatShading: true }));
            const trunks = new T.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
            const crowns = new T.InstancedMesh(crownGeo, crownMat, treeSpots.length);
            trunks.castShadow = !isEco;
            crowns.castShadow = !isEco;

            for (let i = 0; i < treeSpots.length; i += 1) {
                const s = treeSpots[i];
                dummy.position.set(s.x, baseY + 1.15 * s.scale, s.z);
                dummy.rotation.set(0, s.rotY, 0);
                dummy.scale.set(s.scale, s.scale, s.scale);
                dummy.updateMatrix();
                trunks.setMatrixAt(i, dummy.matrix);

                dummy.position.set(s.x, baseY + 2.85 * s.scale, s.z);
                dummy.updateMatrix();
                crowns.setMatrixAt(i, dummy.matrix);
            }
            trunks.instanceMatrix.needsUpdate = true;
            crowns.instanceMatrix.needsUpdate = true;
            group.add(trunks, crowns);
            natureHandles.palmTrunks = trunks;
            natureHandles.palmCrowns = crowns;
        }

        const bushSpots = pickRingSpots(bushCount, innerR * 0.9, outerR * 0.98);
        if (bushSpots.length > 0) {
            const bushGeo = trackGeo(new T.DodecahedronGeometry(0.58, 0));
            const bushMat = trackMat(new T.MeshStandardMaterial({ color: 0x3f8f4e, roughness: 0.86, flatShading: true }));
            const bushes = new T.InstancedMesh(bushGeo, bushMat, bushSpots.length);
            for (let i = 0; i < bushSpots.length; i += 1) {
                const s = bushSpots[i];
                dummy.position.set(s.x, baseY + 0.34 * s.scale, s.z);
                dummy.rotation.set(0, s.rotY, 0);
                dummy.scale.set(s.scale * 1.15, s.scale * 0.8, s.scale);
                dummy.updateMatrix();
                bushes.setMatrixAt(i, dummy.matrix);
            }
            bushes.instanceMatrix.needsUpdate = true;
            group.add(bushes);
            natureHandles.bushes = bushes;
        }

        const flowerSpots = pickRingSpots(flowerCount, innerR * 0.85, outerR * 0.96);
        if (flowerSpots.length > 0) {
            const flGeo = trackGeo(new T.OctahedronGeometry(0.18, 0));
            const flMat = trackMat(new T.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.25, roughness: 0.6 }));
            const flowers = new T.InstancedMesh(flGeo, flMat, flowerSpots.length);
            for (let i = 0; i < flowerSpots.length; i += 1) {
                const s = flowerSpots[i];
                dummy.position.set(s.x, baseY + 0.16, s.z);
                dummy.rotation.set(0, s.rotY, 0);
                dummy.scale.set(s.scale, s.scale, s.scale);
                dummy.updateMatrix();
                flowers.setMatrixAt(i, dummy.matrix);
            }
            flowers.instanceMatrix.needsUpdate = true;
            group.add(flowers);
            natureHandles.flowers = flowers;
        }

        const boulderSpots = pickRingSpots(boulderCount, outerR * 0.94, islandRadius * 1.02);
        if (boulderSpots.length > 0) {
            const bGeo = trackGeo(new T.DodecahedronGeometry(0.68, 0));
            const bMat = trackMat(new T.MeshStandardMaterial({ color: 0x78716c, roughness: 0.92, flatShading: true }));
            const boulders = new T.InstancedMesh(bGeo, bMat, boulderSpots.length);
            for (let i = 0; i < boulderSpots.length; i += 1) {
                const s = boulderSpots[i];
                dummy.position.set(s.x, baseY - 0.12, s.z);
                dummy.rotation.set(0.2, s.rotY, 0.1);
                dummy.scale.set(s.scale * 1.2, s.scale * 0.72, s.scale);
                dummy.updateMatrix();
                boulders.setMatrixAt(i, dummy.matrix);
            }
            boulders.instanceMatrix.needsUpdate = true;
            group.add(boulders);
            natureHandles.boulders = boulders;
        }
    }

    return {
        group,
        horizonHandle,
        natureHandles,
        update(dt, elapsed) {
            if (horizonHandle && typeof horizonHandle.update === 'function') {
                horizonHandle.update(dt, elapsed);
            }
        },
        setRestMode(rest) {
            if (horizonHandle && typeof horizonHandle.setRestMode === 'function') {
                horizonHandle.setRestMode(Boolean(rest));
            }
        },
        dispose() {
            if (horizonHandle && typeof horizonHandle.dispose === 'function') {
                try { horizonHandle.dispose(); } catch (_err) {}
            }
            for (let i = 0; i < disposableGeos.length; i += 1) {
                try { disposableGeos[i].dispose(); } catch (_err) {}
            }
            for (let i = 0; i < disposableMats.length; i += 1) {
                try { disposableMats[i].dispose(); } catch (_err) {}
            }
            if (scene && typeof scene.remove === 'function') {
                scene.remove(group);
            }
        }
    };
}

export const BEACON_LAYER_COLORS = Object.freeze(['#F59E0B', '#0EA5E9', '#F43F5E', '#10B981', '#8B5CF6', '#EC4899']);

export function createLiveRoomSync(opts = {}) {
    const T = opts.THREE || DEFAULT_THREE;
    const scene = opts.scene || null;
    const hubKey = String(opts.hubKey || 'summit_trials');
    const roomKey = String(opts.roomKey || 'default-room');
    const getPlayerPose = typeof opts.getPlayerPose === 'function' ? opts.getPlayerPose : (() => ({ x: 0, y: 0, z: 0, heading: 0 }));
    const pollMs = Math.max(1500, Number(opts.pollMs) || 2500);
    const onPeersUpdated = typeof opts.onPeersUpdated === 'function' ? opts.onPeersUpdated : null;
    const onBeaconsUpdated = typeof opts.onBeaconsUpdated === 'function' ? opts.onBeaconsUpdated : null;

    const isLiveBrowser = typeof window !== 'undefined'
        && window.location
        && /^https?:/.test(String(window.location.protocol || ''))
        && typeof fetch === 'function';

    let disposed = false;
    let timerId = null;
    let peers = [];
    let beacons = {};
    const peerEntries = new Map(); // actorKey -> { group, targetX, targetY, targetZ, targetYaw, dispose }
    const beaconEntries = new Map(); // goalId -> { group, rings, layerCount }

    function disposeObjectTree(rootObj) {
        if (!rootObj) return;
        if (scene && typeof scene.remove === 'function') {
            try { scene.remove(rootObj); } catch (_e) {}
        }
        if (typeof rootObj.traverse === 'function') {
            rootObj.traverse((node) => {
                if (node && node.geometry && typeof node.geometry.dispose === 'function') {
                    try { node.geometry.dispose(); } catch (_e) {}
                }
                if (node && node.material) {
                    const mats = Array.isArray(node.material) ? node.material : [node.material];
                    for (let i = 0; i < mats.length; i += 1) {
                        if (mats[i] && typeof mats[i].dispose === 'function') {
                            try { mats[i].dispose(); } catch (_e) {}
                        }
                    }
                }
            });
        }
    }

    function buildPeerMesh(peer) {
        if (!scene || !T || typeof T.Group !== 'function') return null;
        let handle = null;
        try {
            if (typeof createActivePlayerAvatar === 'function') {
                handle = createActivePlayerAvatar(T, {
                    avatarConfig: peer.avatar || {},
                    displayName: peer.displayName || 'Friend',
                    scale: 0.94
                });
            }
        } catch (_e) { handle = null; }
        const group = (handle && handle.group) ? handle.group : new T.Group();
        if (!handle && typeof T.Mesh === 'function' && typeof T.CylinderGeometry === 'function') {
            const body = new T.Mesh(
                new T.CylinderGeometry(0.28, 0.34, 1.1, 8),
                new T.MeshStandardMaterial({ color: 0x0EA5E9, emissive: 0x0284C7, emissiveIntensity: 0.35 })
            );
            body.position.y = 0.65;
            group.add(body);
        }
        // Subtle live cyan presence halo ring at feet so friends stand out cleanly
        if (typeof T.Mesh === 'function' && typeof T.TorusGeometry === 'function') {
            const halo = new T.Mesh(
                new T.TorusGeometry(0.55, 0.055, 6, 18),
                new T.MeshBasicMaterial({ color: 0x38BDF8, transparent: true, opacity: 0.85 })
            );
            halo.rotation.x = Math.PI * 0.5;
            halo.position.y = 0.08;
            group.add(halo);
        }
        group.position.set(Number(peer.x) || 0, Number(peer.y) || 0, Number(peer.z) || 0);
        scene.add(group);
        return {
            group,
            targetX: Number(peer.x) || 0,
            targetY: Number(peer.y) || 0,
            targetZ: Number(peer.z) || 0,
            targetYaw: Number(peer.heading) || 0,
            dispose() {
                if (handle && typeof handle.dispose === 'function') { try { handle.dispose(); } catch (_e) {} }
                disposeObjectTree(group);
            }
        };
    }

    function setPeers(nextPeers) {
        peers = Array.isArray(nextPeers) ? nextPeers.slice(0, 32) : [];
        const liveKeys = new Set();
        for (let i = 0; i < peers.length; i += 1) {
            const p = peers[i];
            if (!p || !p.actorKey) continue;
            liveKeys.add(p.actorKey);
            const existing = peerEntries.get(p.actorKey);
            if (existing) {
                existing.targetX = Number(p.x) || 0;
                existing.targetY = Number(p.y) || 0;
                existing.targetZ = Number(p.z) || 0;
                existing.targetYaw = Number(p.heading) || 0;
            } else {
                const built = buildPeerMesh(p);
                if (built) peerEntries.set(p.actorKey, built);
            }
        }
        for (const [k, ent] of peerEntries.entries()) {
            if (!liveKeys.has(k)) {
                ent.dispose();
                peerEntries.delete(k);
            }
        }
        if (onPeersUpdated) { try { onPeersUpdated(peers); } catch (_e) {} }
    }

    function applyLayeredBeacon(goalId, x, y, z, beaconInfo = null) {
        if (!scene || !T || typeof T.Group !== 'function' || !goalId) return false;
        const info = beaconInfo || beacons[goalId] || { goalId, count: 1, layers: [BEACON_LAYER_COLORS[0]], radiant: false };
        const layers = Array.isArray(info.layers) && info.layers.length > 0 ? info.layers : [BEACON_LAYER_COLORS[0]];
        const existing = beaconEntries.get(goalId);
        if (existing && existing.layerCount === layers.length) {
            existing.group.position.set(Number(x) || 0, Number(y) || 0, Number(z) || 0);
            return true;
        }
        if (existing) {
            disposeObjectTree(existing.group);
            beaconEntries.delete(goalId);
        }
        const grp = new T.Group();
        grp.position.set(Number(x) || 0, Number(y) || 0, Number(z) || 0);
        const rings = [];
        for (let i = 0; i < layers.length; i += 1) {
            const hexStr = String(layers[i] || BEACON_LAYER_COLORS[i % BEACON_LAYER_COLORS.length]);
            const hexNum = parseInt(hexStr.replace('#', ''), 16) || 0xF59E0B;
            const radius = 1.15 + i * 0.24;
            if (typeof T.Mesh === 'function' && typeof T.TorusGeometry === 'function') {
                const mat = new T.MeshStandardMaterial({
                    color: hexNum,
                    emissive: hexNum,
                    emissiveIntensity: 1.25 + (i * 0.14),
                    roughness: 0.28,
                    transparent: true,
                    opacity: 0.92
                });
                const ring = new T.Mesh(new T.TorusGeometry(radius, 0.085, 8, 24), mat);
                ring.rotation.x = Math.PI * 0.5;
                ring.position.y = 0.24 + i * 0.34;
                grp.add(ring);
                rings.push(ring);
            }
        }
        scene.add(grp);
        beaconEntries.set(goalId, { group: grp, rings, layerCount: layers.length });
        return true;
    }

    function setBeacons(nextBeacons) {
        if (nextBeacons && typeof nextBeacons === 'object') {
            beacons = { ...beacons, ...nextBeacons };
            if (onBeaconsUpdated) { try { onBeaconsUpdated(beacons); } catch (_e) {} }
        }
    }

    async function pushHeartbeat() {
        if (disposed || !isLiveBrowser) return;
        try {
            const pose = getPlayerPose() || { x: 0, y: 0, z: 0, heading: 0 };
            const res = await fetch('/api/koinonia/public/live-activity', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({
                    hubKey,
                    roomKey,
                    x: Number(pose.x) || 0,
                    y: Number(pose.y) || 0,
                    z: Number(pose.z) || 0,
                    heading: Number(pose.heading) || 0
                })
            });
            if (disposed || !res.ok) return;
            const data = await res.json().catch(() => null);
            if (!disposed && data && data.ok) {
                if (Array.isArray(data.peers)) setPeers(data.peers);
                if (data.beacons) setBeacons(data.beacons);
            }
        } catch (_err) {}
    }

    function reportGoalCompleted(goalId, x = 0, y = 0, z = 0) {
        if (disposed || !goalId) return;
        const cur = beacons[goalId];
        const nextCount = Math.max(1, cur ? cur.count : 1);
        const optimistic = cur || { goalId, count: nextCount, layers: [BEACON_LAYER_COLORS[0]], radiant: false };
        beacons[goalId] = optimistic;
        applyLayeredBeacon(goalId, x, y, z, optimistic);
        if (!isLiveBrowser) return;
        void fetch('/api/koinonia/public/goal-beacon', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            cache: 'no-store',
            body: JSON.stringify({ roomKey, goalId })
        }).then((r) => (r.ok ? r.json() : null)).then((data) => {
            if (disposed || !data || !data.ok) return;
            if (data.beacons) setBeacons(data.beacons);
            if (data.beacon) applyLayeredBeacon(goalId, x, y, z, data.beacon);
        }).catch(() => {});
    }

    return {
        hubKey,
        roomKey,
        start() {
            if (disposed || !isLiveBrowser || timerId !== null) return;
            void pushHeartbeat();
            timerId = setInterval(() => { void pushHeartbeat(); }, pollMs);
        },
        setPeers,
        setBeacons,
        getPeers() { return peers; },
        getBeacons() { return beacons; },
        applyLayeredBeacon,
        reportGoalCompleted,
        syncPeerMeshes(dtSec = 0.016) {
            const alpha = Math.min(1, Math.max(0.08, (Number(dtSec) || 0.016) * 8));
            for (const ent of peerEntries.values()) {
                if (!ent || !ent.group || !ent.group.position) continue;
                ent.group.position.x += (ent.targetX - ent.group.position.x) * alpha;
                ent.group.position.y += (ent.targetY - ent.group.position.y) * alpha;
                ent.group.position.z += (ent.targetZ - ent.group.position.z) * alpha;
                if (ent.group.rotation) ent.group.rotation.y = ent.targetYaw;
            }
        },
        updateBeacons(elapsedSec = 0) {
            const t = Number(elapsedSec) || 0;
            for (const ent of beaconEntries.values()) {
                if (!ent || !Array.isArray(ent.rings)) continue;
                for (let i = 0; i < ent.rings.length; i += 1) {
                    const r = ent.rings[i];
                    if (r && r.rotation) r.rotation.z = t * (i % 2 === 0 ? 0.9 : -1.1) + i;
                }
            }
        },
        drawPeersOnMiniMap(ctx, toX, toY) {
            if (!ctx || typeof toX !== 'function' || typeof toY !== 'function') return 0;
            let drawn = 0;
            for (let i = 0; i < peers.length; i += 1) {
                const p = peers[i];
                if (!p) continue;
                const px = toX(Number(p.x) || 0);
                const py = toY(Number(p.z) || 0);
                ctx.beginPath();
                ctx.arc(px, py, 3.8, 0, Math.PI * 2);
                ctx.fillStyle = '#38BDF8';
                ctx.fill();
                ctx.strokeStyle = '#FFFFFF';
                ctx.lineWidth = 1.4;
                ctx.stroke();
                drawn += 1;
            }
            return drawn;
        },
        dispose() {
            if (disposed) return;
            disposed = true;
            if (timerId !== null) { clearInterval(timerId); timerId = null; }
            if (isLiveBrowser) {
                void fetch('/api/koinonia/public/live-activity', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    keepalive: true,
                    body: JSON.stringify({ action: 'leave', hubKey, roomKey })
                }).catch(() => {});
            }
            for (const ent of peerEntries.values()) ent.dispose();
            peerEntries.clear();
            for (const ent of beaconEntries.values()) disposeObjectTree(ent.group);
            beaconEntries.clear();
            peers = [];
        }
    };
}

export const KoinoniaMainMapRig = Object.freeze({
    version: MAIN_MAP_RIG_VERSION,
    MAIN_MAP_CAMERA_DEFAULTS,
    MAIN_MAP_LIGHTING_PRESETS,
    computeResponsiveCameraMetrics,
    stepAvatarHeading,
    createMainMapCameraRig,
    resolveActivePlayerAvatarConfig,
    resolveActivePlayerDisplayName,
    createActivePlayerAvatar,
    getManilaTimeOfDayPalette,
    applyMainMapLightingAndAtmosphere,
    buildMainMapScenicBase,
    BEACON_LAYER_COLORS,
    createLiveRoomSync
});

if (typeof window !== 'undefined') {
    window.KoinoniaMainMapRig = KoinoniaMainMapRig;
}

export default KoinoniaMainMapRig;
