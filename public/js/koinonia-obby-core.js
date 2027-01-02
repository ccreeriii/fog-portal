/* ==========================================================================
   FOG Portal v182 — Koinonia Reusable 3D Action-Obby Physics & Course Engine
   public/js/koinonia-obby-core.js

   Zero-dependency ES module (also attaching window.KoinoniaObbyCore) built on
   vendored Three.js (/vendor/three/three.module.min.js) for Alpha Youth
   Sessions 1–10.
   - Overlay #koinoniaObbyOverlay (.kob-overlay, z-index: 13350).
   - Roblox-style mobile & desktop controls: left thumbstick / WASD+Arrows,
     right JUMP (Space, 0.13s coyote time, 0.14s jump buffer) & DASH (Shift,
     air-dash burst with 2.5s cooldown bar).
   - Reusable obstacle primitives: solid, moving (platform delta carry),
     crumbling (1.4s drop / 4.0s respawn), bounce, sweeper, vanishing,
     spotlight_debuff + clear_pad, truth_lanes (0.4s wrong-lane crumble drop,
     zero modal interruption), checkpoint, collectible (hype/shatter/fountain/
     seeker), question_pad, goal_table, and hidden_sprite.
   - Zero free-text <input>/<textarea>, 100% delegated data-kob-* listeners,
     strict escapeHtml(), Eco Graphics (DPR <= 1.25), InstancedMesh ambient
     particles, zero per-frame allocations, default WebGL backbuffer, and full
     GPU/rAF/listener dispose() with forceContextLoss().
   ========================================================================== */

import * as THREE from '/vendor/three/three.module.min.js';
import { KoinoniaMobileControls } from './koinonia-mobile-controls.js?v=255';
import { createMainMapCameraRig, createActivePlayerAvatar, applyMainMapLightingAndAtmosphere, getManilaTimeOfDayPalette, buildMainMapScenicBase, createLiveRoomSync } from './koinonia-main-map-rig.js?v=255';

function safeSampleOceanWaveHeight(x = 0, z = 0, elapsed = 0, opts = null) {
    if (typeof window !== 'undefined' && window.KoinoniaScenicHorizon && typeof window.KoinoniaScenicHorizon.sampleOceanWaveHeight === 'function') {
        return window.KoinoniaScenicHorizon.sampleOceanWaveHeight(x, z, elapsed, opts);
    }
    const px = Number(x) || 0;
    const pz = Number(z) || 0;
    const t = Number(elapsed) || 0;
    const amp = (opts && Number.isFinite(Number(opts.amplitude))) ? Number(opts.amplitude) : 0.36;
    const freq = (opts && Number.isFinite(Number(opts.frequency))) ? Number(opts.frequency) : 0.056;
    const speed = (opts && Number.isFinite(Number(opts.speed))) ? Number(opts.speed) : 1.08;
    const w1 = Math.sin(px * freq + pz * (freq * 0.64) + t * speed);
    const w2 = Math.cos(px * (-freq * 0.72) + pz * (freq * 1.15) - t * (speed * 0.84)) * 0.56;
    const w3 = Math.sin((px - pz) * (freq * 1.62) + t * (speed * 1.38)) * 0.26;
    return (w1 + w2 + w3) * (amp / 1.82);
}

function resolveMobileControls() {
    if (typeof KoinoniaMobileControls !== 'undefined' && KoinoniaMobileControls) return KoinoniaMobileControls;
    if (typeof window !== 'undefined' && window.KoinoniaMobileControls) return window.KoinoniaMobileControls;
    return null;
}

const OBBY_OVERLAY_ID = 'koinoniaObbyOverlay';
const MUTE_STORAGE_KEY = 'fog_ember_haven_muted';
const ZERO_PRESSURE_NOTE = 'Nothing is off-limits, and you don’t have to say anything at all.';
const PASTORAL_DISCLAIMER = 'Time-Attack medals and standings celebrate fun, skill, and participation — never a holiness score.';

// Tuned Roblox-style Action-Obby Physics Constants
const GRAVITY = -28.0;
const BASE_MOVE_SPEED = 7.6;
const MASK_DEBUFF_MOVE_SPEED = 4.6;
const BASE_JUMP_VY = 11.4;
const MASK_DEBUFF_JUMP_VY = 7.8;
const COYOTE_TIME_SEC = 0.13;
const JUMP_BUFFER_SEC = 0.14;
const DASH_DURATION_SEC = 0.22;
const DASH_SPEED = 16.5;
const DASH_COOLDOWN_SEC = 2.5;
const CRUMBLE_DROP_SEC = 1.4;
const CRUMBLE_RESPAWN_SEC = 4.0;
const TRUTH_WRONG_CRUMBLE_SEC = 0.4;
const PLAYER_RADIUS = 0.42;
const PLAYER_HEIGHT = 1.65;
const SWEEPER_INVULN_SEC = 0.75;

// v226 — Summit Trials 2–4P Live Race Constants (zero extra ESM imports!)
const SUMMIT_RACE_WS_PATH = '/ws/koinonia/summit';
const SUMMIT_RACE_COLORS = Object.freeze({
    gold: { hex: 0xF59E0B, css: '#F59E0B', label: 'Gold' },
    coral: { hex: 0xFB7185, css: '#FB7185', label: 'Coral' },
    cyan: { hex: 0x06B6D4, css: '#06B6D4', label: 'Cyan' },
    emerald: { hex: 0x10B981, css: '#10B981', label: 'Emerald' }
});
const SUMMIT_RACE_COLOR_ORDER = Object.freeze(['gold', 'coral', 'cyan', 'emerald']);
const SUMMIT_RACE_PRESET_CHEERS = Object.freeze([
    'Good race!',
    'Photo finish!',
    'So close!',
    'Nice jump!',
    'Wait up!',
    "Let's go!",
    '🏆',
    '🔥',
    '👏'
]);
const SUMMIT_RACE_PRESET_CHEER_SET = Object.freeze(new Set(SUMMIT_RACE_PRESET_CHEERS));
const SUMMIT_TACTICAL_CALLOUTS = Object.freeze([
    'Watch that jump!',
    'Wait up!',
    'So close!',
    'Good race!',
    'Ready!',
    'Rematch?'
]);
const SUMMIT_TACTICAL_CALLOUT_SET = Object.freeze(new Set(SUMMIT_TACTICAL_CALLOUTS));
const SUMMIT_TIER_TO_WS = Object.freeze({
    casual: 'bronze',
    bronze: 'bronze',
    skilled: 'silver',
    silver: 'silver',
    master: 'gold',
    gold: 'gold'
});

function formatRaceOrdinal(rank) {
    const n = Math.max(1, Math.floor(Number(rank) || 1));
    if (n === 1) return '🥇 1st';
    if (n === 2) return '🥈 2nd';
    if (n === 3) return '🥉 3rd';
    return `${n}th`;
}

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function formatSpeedrunMs(ms) {
    const safeMs = Math.max(0, Math.round(Number(ms) || 0));
    const totalTenths = Math.floor(safeMs / 100);
    const tenths = totalTenths % 10;
    const totalSeconds = Math.floor(totalTenths / 10);
    const seconds = totalSeconds % 60;
    const minutes = Math.floor(totalSeconds / 60);
    const mm = String(minutes).padStart(2, '0');
    const ss = String(seconds).padStart(2, '0');
    return `${mm}:${ss}.${tenths}`;
}

function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

function computeLocalMedal(elapsedMs, courseDef) {
    const goldTarget = Number(courseDef && courseDef.goldTargetMs) || 420000;
    const silverTarget = Number(courseDef && courseDef.silverTargetMs) || 560000;
    if (elapsedMs <= goldTarget) return 'gold';
    if (elapsedMs <= silverTarget) return 'silver';
    return 'bronze';
}

function medalDisplay(medal) {
    if (medal === 'gold') return { icon: '🥇', label: 'Gold Medal', cls: 'kob-medal--gold' };
    if (medal === 'silver') return { icon: '🥈', label: 'Silver Medal', cls: 'kob-medal--silver' };
    return { icon: '🥉', label: 'Bronze Medal', cls: 'kob-medal--bronze' };
}

function makeLabelTexture(text, bgHex = '#0F172A', fgHex = '#FFFDF9', accentHex = '#F59E0B') {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const canvas = document.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 88);
    ctx.fillStyle = fgHex;
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const clean = String(text || '').slice(0, 22);
    ctx.fillText(clean, 128, 48, 232);
    const tex = new THREE.CanvasTexture(canvas);
    if ('colorSpace' in tex && THREE.SRGBColorSpace) {
        tex.colorSpace = THREE.SRGBColorSpace;
    }
    return tex;
}

function createAudioHelper(initialMuted) {
    let muted = Boolean(initialMuted);
    let ctx = null;
    const ensureCtx = () => {
        if (muted || typeof window === 'undefined') return null;
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return null;
        if (!ctx) {
            try { ctx = new AudioCtor(); } catch (_e) { return null; }
        }
        if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
            ctx.resume().catch(() => {});
        }
        return ctx;
    };
    const beep = (freq, dur, type = 'sine', gainVal = 0.08, freqEnd = null) => {
        const ac = ensureCtx();
        if (!ac) return;
        try {
            const osc = ac.createOscillator();
            const g = ac.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, ac.currentTime);
            if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, ac.currentTime + dur);
            g.gain.setValueAtTime(gainVal, ac.currentTime);
            g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
            osc.connect(g);
            g.connect(ac.destination);
            osc.start();
            osc.stop(ac.currentTime + dur);
        } catch (_e) {}
    };
    return {
        get muted() { return muted; },
        setMuted(v) { muted = Boolean(v); },
        toggleMute() {
            muted = !muted;
            try {
                if (typeof localStorage !== 'undefined') {
                    localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
                }
            } catch (_e) {}
            return muted;
        },
        playJump() { beep(340, 0.11, 'triangle', 0.08, 620); },
        playDash() { beep(520, 0.14, 'sawtooth', 0.06, 980); },
        playBounce() { beep(280, 0.18, 'sine', 0.09, 880); },
        playChime() { beep(587, 0.16, 'sine', 0.08, 880); },
        playMaskHit() { beep(210, 0.18, 'sawtooth', 0.07, 130); },
        playFall() { beep(240, 0.22, 'triangle', 0.08, 110); },
        playWin() {
            beep(523, 0.14, 'triangle', 0.09, 659);
            setTimeout(() => beep(784, 0.22, 'triangle', 0.09, 1046), 110);
        },
        dispose() {
            if (ctx && typeof ctx.close === 'function') {
                try { ctx.close(); } catch (_e) {}
            }
            ctx = null;
        }
    };
}

// Pre-allocated scratch vectors (zero per-frame allocations)
const SCRATCH_CAM_TARGET = new THREE.Vector3();
const SCRATCH_CAM_DESIRED = new THREE.Vector3();
const SCRATCH_LOOK = new THREE.Vector3();
const SCRATCH_DUMMY = new THREE.Object3D();

export const KoinoniaObbyEngine = {
    isOpenFlag: false,
    course: null,
    opts: null,
    overlayEl: null,
    canvasHostEl: null,
    hudEl: null,
    modalEl: null,
    toastEl: null,
    renderer: null,
    scene: null,
    camera: null,
    horizonHandle: null,
    storybookHandle: null,
    miniMapOpen: false,
    _rtSkyIsNight: false,
    liveRoomSync: null,
    rafId: null,
    lastFrameMs: 0,
    disposed: false,
    audio: null,
    boundHandlers: [],
    texturesToDispose: [],

    // World & physics state
    world: null,
    runState: null,
    raceState: null,
    cameraZoomScale: 1.0,
    input: {
        keys: new Set(),
        joyPointerId: null,
        joyCenterX: 0,
        joyCenterY: 0,
        joyX: 0,
        joyY: 0
    },

    isOpen() {
        return Boolean(this.isOpenFlag);
    },

    open(courseDef, opts = {}) {
        if (!courseDef || !Array.isArray(courseDef.acts) || courseDef.acts.length === 0) {
            return false;
        }
        if (this.isOpenFlag) {
            this.dispose();
        }
        if (typeof document === 'undefined' || !document.body) {
            return false;
        }

        this.disposed = false;
        this.course = courseDef;
        this.opts = opts || {};
        this.texturesToDispose = [];
        this.input.keys.clear();
        this.input.joyPointerId = null;
        this.input.joyX = 0;
        this.input.joyY = 0;

        let savedMute = Boolean(opts.muted);
        if (opts.muted === undefined) {
            try {
                if (typeof localStorage !== 'undefined') {
                    savedMute = localStorage.getItem(MUTE_STORAGE_KEY) === '1';
                }
            } catch (_e) {}
        }
        this.audio = createAudioHelper(savedMute);

        const checkpoint = opts.checkpoint && typeof opts.checkpoint === 'object' ? opts.checkpoint : null;
        const resumeAct = checkpoint && Number.isInteger(Number(checkpoint.actNum)) && Number(checkpoint.actNum) >= 1 && Number(checkpoint.actNum) <= courseDef.acts.length
            ? Number(checkpoint.actNum)
            : 1;

        this.runState = {
            phase: 'briefing', // 'briefing' | 'playing' | 'summary'
            pausedByGuide: false,
            pausedByLobby: Boolean(opts.openLobbyFirst),
            countdownFrozen: false,
            liveRaceActive: false,
            actNum: resumeAct,
            elapsedMs: checkpoint ? Math.max(0, Number(checkpoint.elapsedMs) || 0) : 0,
            fallsCount: checkpoint ? Math.max(0, Number(checkpoint.fallsCount) || 0) : 0,
            spriteFound: Boolean(checkpoint && checkpoint.spriteFound),
            chosenQuestionKey: (checkpoint && checkpoint.chosenQuestionKey) ? String(checkpoint.chosenQuestionKey) : null,
            hasSavedCheckpoint: Boolean(checkpoint && resumeAct >= 1 && (resumeAct > 1 || (Number(checkpoint.elapsedMs) || 0) > 0)),
            savedActNum: resumeAct,
            bucketLevel: courseDef.meterType === 'steady_flame' ? 100 : 25,
            bucketLeakRate: 6.5,
            bucketSurgeCount: 0,
            lastOrbCategory: null,
            steadyLightSealed: Boolean(courseDef.meterType === 'steady_flame' && resumeAct > 1),
            maskDebuffActive: false,
            combo: 0,
            seekersRescued: 0,
            checkpointsReached: 0,
            totalCheckpoints: 0,
            buoyGatesPassed: 0,
            totalBuoyGates: 0,
            lanternsLit: 0,
            totalLanterns: 0,
            toastText: '',
            toastTimer: 0,
            hudAccum: 0,
            clockHoursLeft: 24,
            summaryData: null,
            submittingFinish: false
        };

        this.raceState = this._createDefaultRaceState(opts);
        this.mountOverlay();
        if (!this.initRenderer()) {
            this.dispose();
            return false;
        }
        this.miniMapOpen = false;
        this.loadAct(resumeAct);
        this.bindEvents();
        this.isOpenFlag = true;
        this.renderHudStatic();
        this.updateHudDynamic();
        const shouldOpenLobby = Boolean(this.opts.openLobbyFirst);
        const shouldSkipBriefing = Boolean(this.opts.skipBriefing || courseDef.skipBriefing);
        if (shouldOpenLobby) {
            this.runState.phase = 'playing';
            this.runState.pausedByLobby = true;
            this.raceState.status = 'lobby';
            this.renderSummitRaceLobbyModal();
        } else if (shouldSkipBriefing) {
            this.beginPlaying({ fresh: false });
        } else {
            this.renderBriefingModal();
        }
        this.startLiveRoomSync();
        this.startLoop();
        return true;
    },

    mountOverlay() {
        const existing = document.getElementById(OBBY_OVERLAY_ID);
        if (existing && existing.parentNode) {
            existing.parentNode.removeChild(existing);
        }
        const root = document.createElement('div');
        root.id = OBBY_OVERLAY_ID;
        root.className = 'kob-overlay';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', `${this.course.title} 3D Action-Obby`);
        root.innerHTML = [
            '<div class="kob-canvas-host" data-kob-canvas-host="1"></div>',
            '<div class="kob-hud" data-kob-hud="1"></div>',
            '<div class="kob-toast" data-kob-toast="1" hidden></div>',
            '<div class="kob-modal-layer" data-kob-modal-layer="1"></div>'
        ].join('');
        document.body.appendChild(root);

        this.overlayEl = root;
        this.canvasHostEl = root.querySelector('[data-kob-canvas-host="1"]');
        this.hudEl = root.querySelector('[data-kob-hud="1"]');
        this.toastEl = root.querySelector('[data-kob-toast="1"]');
        this.modalEl = root.querySelector('[data-kob-modal-layer="1"]');
    },

    initRenderer() {
        try {
            const isEco = String((this.opts && this.opts.graphicsMode) || 'standard') === 'eco';
            const renderer = new THREE.WebGLRenderer({
                antialias: !isEco,
                powerPreference: 'high-performance',
                alpha: false
            });
            const rawDpr = (typeof window !== 'undefined' && Number(window.devicePixelRatio)) || 1;
            const maxDpr = isEco ? 1.15 : 1.5;
            renderer.setPixelRatio(Math.min(rawDpr, maxDpr));
            const w = (typeof window !== 'undefined' && window.innerWidth) || 390;
            const h = (typeof window !== 'undefined' && window.innerHeight) || 844;
            renderer.setSize(w, h);
            if (renderer.shadowMap) {
                renderer.shadowMap.enabled = !isEco;
                if (THREE.PCFSoftShadowMap !== undefined) {
                    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
                }
            }
            const _applyLight = typeof applyMainMapLightingAndAtmosphere === 'function'
                ? applyMainMapLightingAndAtmosphere
                : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.applyMainMapLightingAndAtmosphere);
            if (typeof _applyLight === 'function') {
                _applyLight(THREE, null, renderer, { ecoGraphics: isEco, exposure: 1.1 });
            }
            if (this.canvasHostEl && renderer.domElement) {
                this.canvasHostEl.appendChild(renderer.domElement);
            }
            this.renderer = renderer;
            this.cameraZoomScale = 1.0;
            const aspect = w / Math.max(1, h);
            const initFov = aspect < 0.85 ? Math.min(68, 56 + (0.85 - aspect) * 28) : 58;
            this.camera = new THREE.PerspectiveCamera(initFov, aspect, 0.1, 220);
            const _createRig = typeof createMainMapCameraRig === 'function'
                ? createMainMapCameraRig
                : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createMainMapCameraRig);
            this.cameraRig = typeof _createRig === 'function' ? _createRig({
                canvas: renderer.domElement,
                azimuth: 0,
                elevation: 0.52,
                radius: 12.2,
                minRadius: 5.8,
                maxRadius: 28.0,
                minElevation: 0.16,
                maxElevation: 1.38,
                followYOffset: 1.25,
                ignoreSelector: 'button, a, input, [data-kob-joy], .kob-joy-zone, .kob-controls, .kmc-btn, .kob-topbar, .kbb-zoom-dock, .kob-modal-layer, .kob-card'
            }) : null;
            this._lastRigTargetRadius = null;
            return true;
        } catch (_err) {
            return false;
        }
    },

    disposeSceneResources({ keepCameraRig = false } = {}) {
        if (!keepCameraRig && this.cameraRig && typeof this.cameraRig.dispose === 'function') {
            try { this.cameraRig.dispose(); } catch (_e) {}
            this.cameraRig = null;
        }
        if (this.horizonHandle && typeof this.horizonHandle.dispose === 'function') {
            try { this.horizonHandle.dispose(); } catch (_e) {}
            this.horizonHandle = null;
        }
        if (this.storybookHandle && typeof this.storybookHandle.dispose === 'function') {
            try { this.storybookHandle.dispose(); } catch (_e) {}
            this.storybookHandle = null;
        }
        if (this.liveRoomSync && typeof this.liveRoomSync.dispose === 'function') {
            try { this.liveRoomSync.dispose(); } catch (_e) {}
            this.liveRoomSync = null;
        }
        if (this.world && this.world.playerAvatarHandle && typeof this.world.playerAvatarHandle.dispose === 'function') {
            try { this.world.playerAvatarHandle.dispose(); } catch (_e) {}
            this.world.playerAvatarHandle = null;
        }
        if (this.world && this.world.playerAvatarParts && typeof window !== 'undefined'
            && window.KoinoniaAvatar && typeof window.KoinoniaAvatar.disposeAvatarParts === 'function') {
            try {
                window.KoinoniaAvatar.disposeAvatarParts(this.world.playerAvatarParts);
            } catch (_e) {}
        }
        if (this.scene) {
            const seenGeo = new Set();
            const seenMat = new Set();
            this.scene.traverse((obj) => {
                if (obj.geometry && typeof obj.geometry.dispose === 'function' && !seenGeo.has(obj.geometry)) {
                    seenGeo.add(obj.geometry);
                    obj.geometry.dispose();
                }
                if (obj.material) {
                    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                    for (let i = 0; i < mats.length; i += 1) {
                        const m = mats[i];
                        if (m && typeof m.dispose === 'function' && !seenMat.has(m)) {
                            seenMat.add(m);
                            if (m.map && typeof m.map.dispose === 'function') m.map.dispose();
                            m.dispose();
                        }
                    }
                }
            });
        }
        for (let i = 0; i < this.texturesToDispose.length; i += 1) {
            const t = this.texturesToDispose[i];
            if (t && typeof t.dispose === 'function') {
                try { t.dispose(); } catch (_e) {}
            }
        }
        this.texturesToDispose = [];
        this.scene = null;
        this.world = null;
    },

    buildPlayerRig() {
        const group = new THREE.Group();
        const rawCfg = (this.opts && (this.opts.avatar || this.opts.avatarConfig)) || null;
        const _createAvatar = typeof createActivePlayerAvatar === 'function'
            ? createActivePlayerAvatar
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createActivePlayerAvatar);
        const builtAvatar = typeof _createAvatar === 'function' ? _createAvatar(THREE, {
            avatarConfig: rawCfg,
            displayName: (this.opts && this.opts.displayName) || 'Friend',
            castShadow: true,
            receiveShadow: false,
            showNameTag: true
        }) : null;
        let avatarParts = builtAvatar ? builtAvatar.avatarParts : null;
        if (builtAvatar && builtAvatar.group) {
            group.add(builtAvatar.group);
            group.userData = group.userData || {};
            group.userData.appliedAvatarConfig = { ...builtAvatar.avatarConfig };
            group.userData.displayName = builtAvatar.displayName;
        } else {
            const avatarApi = (typeof window !== 'undefined' && window.KoinoniaAvatar) || (typeof globalThis !== 'undefined' && globalThis.KoinoniaAvatar) || null;
            if (avatarApi && typeof avatarApi.buildAvatarParts === 'function') {
                try {
                    const cfg = typeof avatarApi.normalizeAvatarConfig === 'function' ? avatarApi.normalizeAvatarConfig(rawCfg || {}) : (rawCfg || {});
                    avatarParts = avatarApi.buildAvatarParts(THREE, cfg, { castShadow: true, receiveShadow: false });
                    const builtRoot = (avatarParts && avatarParts.root) || avatarParts;
                    if (builtRoot) {
                        builtRoot.userData = builtRoot.userData || {};
                        builtRoot.userData.appliedAvatarConfig = { ...cfg };
                        group.add(builtRoot);
                    }
                } catch (_e) { avatarParts = null; }
            }
            if (!avatarParts) {
                const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.05, 10), new THREE.MeshStandardMaterial({ color: 0xEA580C, roughness: 0.6 }));
                body.position.set(0, 0.55, 0);
                group.add(body);
            }
        }
        this._playerAvatarHandle = builtAvatar || null;

        // Visual Fit-In Mask debuff halo (hidden unless caught in spotlight)
        const maskRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.42, 0.06, 8, 18),
            new THREE.MeshBasicMaterial({ color: 0xE879F9 })
        );
        maskRing.position.set(0, 1.32, 0);
        maskRing.rotation.x = Math.PI * 0.5;
        maskRing.visible = false;
        group.add(maskRing);

        // Soft drop-shadow blob directly under player feet for 3D platform depth judgment
        const shadowBlob = new THREE.Mesh(
            new THREE.CircleGeometry(0.55, 16),
            new THREE.MeshBasicMaterial({
                color: 0x020617,
                transparent: true,
                opacity: 0.42,
                depthWrite: false
            })
        );
        shadowBlob.rotation.x = -Math.PI * 0.5;
        shadowBlob.position.set(0, 0.04, 0);

        return { group, avatarParts, maskRing, shadowBlob };
    },

    addFloatingSign(parentScene, text, x, y, z, accentHex = '#F59E0B', width = 2.8, height = 0.95) {
        const tex = makeLabelTexture(text, '#0F172A', '#FFFDF9', accentHex);
        if (tex) this.texturesToDispose.push(tex);
        const mat = tex
            ? new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
            : new THREE.MeshBasicMaterial({ color: accentHex, side: THREE.DoubleSide });
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
        sign.position.set(x, y, z);
        parentScene.add(sign);
        return sign;
    },

    loadAct(actNum) {
        this.disposeSceneResources({ keepCameraRig: true });
        const acts = this.course.acts;
        const idx = clamp(Number(actNum) - 1, 0, acts.length - 1);
        const act = acts[idx];
        this.runState.actNum = act.actNum;
        this.runState.maskDebuffActive = false;
        if (this.course.meterType === 'steady_flame' && act.actNum > 1) {
            this.runState.steadyLightSealed = true;
            this.runState.bucketLevel = 100;
        }
        if (act.seekersRequired) {
            this.runState.seekersRescued = 0;
        }

        const scene = new THREE.Scene();
        const isLiveBrowser = typeof window !== 'undefined' && window.location && /^https?:/.test(String(window.location.protocol || ''));
        const _getRtSky = typeof getManilaTimeOfDayPalette === 'function'
            ? getManilaTimeOfDayPalette
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.getManilaTimeOfDayPalette);
        const rtSky = (isLiveBrowser && typeof _getRtSky === 'function') ? _getRtSky() : null;
        this._rtSkyIsNight = Boolean(rtSky && rtSky.isNight);
        const visualTheme = String((this.course && this.course.visualTheme) || '');
        const isStorybookPrototype = visualTheme === 'storybook-prototype';
        const isStorybookCourse = isStorybookPrototype || visualTheme === 'storybook-regatta' || visualTheme === 'storybook-courtyard';
        const skyBgVal = (isStorybookPrototype && !this._rtSkyIsNight)
            ? '#55B9F0'
            : (visualTheme === 'storybook-regatta' && !this._rtSkyIsNight
                ? '#38BDF8'
                : (rtSky ? rtSky.skyTop : (act.skyTop || '#0EA5E9')));
        const fogHexVal = (isStorybookPrototype && !this._rtSkyIsNight)
            ? '#FDEFD4'
            : (visualTheme === 'storybook-regatta' && !this._rtSkyIsNight
                ? '#E0F7FF'
                : (rtSky ? rtSky.fogHex : (act.fogColor || '#BAE6FD')));
        const fogDensVal = (isStorybookCourse && !this._rtSkyIsNight)
            ? (visualTheme === 'storybook-courtyard' ? 0.0032 : 0.0026)
            : (rtSky ? rtSky.fogDensity : (Number(act.fogDensity) || 0.0045));
        scene.background = new THREE.Color(skyBgVal);
        scene.fog = new THREE.FogExp2(fogHexVal, fogDensVal);

        const hemi = isStorybookCourse && !this._rtSkyIsNight
            ? new THREE.HemisphereLight(visualTheme === 'storybook-courtyard' ? '#FFF1D6' : '#FFF7E6', '#4EA45C', visualTheme === 'storybook-courtyard' ? 1.18 : 1.22)
            : new THREE.HemisphereLight(rtSky ? rtSky.hemiSky : (act.sunHex || '#FEF3C7'), rtSky ? rtSky.hemiGround : (act.fogColor || '#2C3448'), rtSky ? rtSky.hemiIntensity : 1.15);
        scene.add(hemi);
        const sun = isStorybookCourse && !this._rtSkyIsNight
            ? new THREE.DirectionalLight('#FFF4D1', visualTheme === 'storybook-courtyard' ? 1.6 : 1.72)
            : new THREE.DirectionalLight(rtSky ? rtSky.sunHex : (act.sunHex || '#FFFBEB'), rtSky ? rtSky.sunIntensity : 1.45);
        const sPos = (isStorybookCourse && !this._rtSkyIsNight)
            ? [24, 38, 22]
            : ((rtSky && Array.isArray(rtSky.sunPosition)) ? rtSky.sunPosition : [18, 32, 16]);
        sun.position.set(sPos[0], sPos[1], sPos[2]);
        scene.add(sun);

        // Scenic coastal ocean & sunlit horizon backdrop for Summit Trials (never an empty dark void)
        const isEco = String((this.opts && this.opts.graphicsMode) || 'standard') === 'eco';
        let regattaOceanMesh = null;
        let regattaOceanBaseY = 0.25;
        let regattaWaveAmp = Number(act.waveAmplitude) || 0.34;
        const summitFormat = String(act.summitFormat || (this.course && this.course.summitFormat) || '');

        this.storybookHandle = null;
        if (isStorybookCourse) {
            const pbrApi = (typeof window !== 'undefined' && window.KoinoniaVisualPBR) ? window.KoinoniaVisualPBR : null;
            if (isStorybookPrototype && pbrApi && typeof pbrApi.buildStorybookIslandPrototype === 'function') {
                try {
                    this.storybookHandle = pbrApi.buildStorybookIslandPrototype(THREE, {
                        ecoGraphics: isEco,
                        isRestMode: this._rtSkyIsNight,
                        baseY: Number(act.fallY || -10) + 1.4,
                        seed: 21900 + idx
                    });
                    if (this.storybookHandle && this.storybookHandle.group) {
                        scene.add(this.storybookHandle.group);
                    }
                } catch (_err) {
                    this.storybookHandle = null;
                }
            } else if ((visualTheme === 'storybook-regatta' || visualTheme === 'storybook-courtyard')
                && pbrApi && typeof pbrApi.applyStorybookIslandAtmosphereAndTrim === 'function') {
                try {
                    const sbOpts = visualTheme === 'storybook-regatta'
                        ? {
                            preset: 'summit_regatta',
                            graphicsMode: isEco ? 'eco' : 'standard',
                            isRestMode: this._rtSkyIsNight,
                            timePhase: rtSky ? rtSky.phase : (this._rtSkyIsNight ? 'night' : 'day'),
                            islandRadius: 38,
                            baseY: -0.45,
                            includeTerrainTrim: false,
                            includeStringLights: false,
                            includeWaterfall: false,
                            includeSailboat: true,
                            includeIslets: true,
                            sailboatPos: { x: -24, y: 0.38, z: -18, rotY: 0.52, scale: 1.3 },
                            shadowPositions: [
                                { x: 9.5, y: 0.52, z: -6.0, rx: 3.0, rz: 3.8 },
                                { x: 0, y: 0.82, z: -108.0, rx: 4.6, rz: 4.0 }
                            ],
                            seed: 22520 + idx
                        }
                        : {
                            preset: 'summit_courtyard',
                            graphicsMode: isEco ? 'eco' : 'standard',
                            isRestMode: this._rtSkyIsNight,
                            timePhase: rtSky ? rtSky.phase : (this._rtSkyIsNight ? 'night' : 'sunset'),
                            islandRadius: 28,
                            baseY: -2.2,
                            centerY: 0.52,
                            terrainTrimX: 0,
                            terrainTrimY: -2.2,
                            terrainTrimZ: -16,
                            includeTerrainTrim: true,
                            includeStringLights: true,
                            stringLightOrigin: { x: 0, y: 0.52, z: 0 },
                            stringLightRadius: 7.4,
                            stringLightHeight: 3.8,
                            includeWaterfall: true,
                            waterfallPos: { x: -34, y: 2.0, z: -32, yaw: 0.72, height: 10.5, width: 3.4 },
                            includeSailboat: false,
                            includeIslets: true,
                            shadowPositions: [
                                { x: 0, y: 0.52, z: -4.2, rx: 3.2, rz: 3.2 },
                                { x: -22.5, y: 2.66, z: -10.5, rx: 3.4, rz: 3.4 },
                                { x: 22.5, y: 3.26, z: -10.5, rx: 3.4, rz: 3.4 },
                                { x: 0, y: 4.06, z: -26.2, rx: 3.6, rz: 3.4 },
                                { x: 0, y: 7.52, z: -45.4, rx: 3.8, rz: 3.8 }
                            ],
                            seed: 22530 + idx
                        };
                    this.storybookHandle = pbrApi.applyStorybookIslandAtmosphereAndTrim(THREE, scene, sbOpts);
                } catch (_err) {
                    this.storybookHandle = null;
                }
            }
        }

        if (this.course && (this.course.mode === 'summit' || this.course.mode === 'campaign')) {
            if (summitFormat === 'sail-regatta') {
                const segs = isEco ? 16 : 26;
                const oceanGeo = new THREE.PlaneGeometry(240, 240, segs, segs);
                regattaOceanMesh = new THREE.Mesh(
                    oceanGeo,
                    new THREE.MeshStandardMaterial({
                        color: act.oceanColor || '#0284C7',
                        emissive: act.oceanEmissive || '#0369A1',
                        emissiveIntensity: 0.32,
                        roughness: 0.28,
                        metalness: 0.26,
                        flatShading: true
                    })
                );
                regattaOceanMesh.rotation.x = -Math.PI * 0.5;
                regattaOceanBaseY = Number.isFinite(Number(act.waterBaseY)) ? Number(act.waterBaseY) - 0.14 : 0.36;
                regattaOceanMesh.position.set(0, regattaOceanBaseY, -54);
                scene.add(regattaOceanMesh);
            } else {
                const oceanMesh = new THREE.Mesh(
                    new THREE.PlaneGeometry(420, 420),
                    new THREE.MeshStandardMaterial({
                        color: isStorybookPrototype ? '#0EA5E9' : (act.oceanColor || '#0284C7'),
                        emissive: isStorybookPrototype ? '#06B6D4' : (act.oceanEmissive || '#0369A1'),
                        emissiveIntensity: isStorybookPrototype ? 0.38 : 0.35,
                        roughness: isStorybookPrototype ? 0.26 : 0.32,
                        metalness: isStorybookPrototype ? 0.18 : 0.24
                    })
                );
                oceanMesh.rotation.x = -Math.PI * 0.5;
                oceanMesh.position.set(0, Number(act.fallY || -10) + 1.2, -52);
                scene.add(oceanMesh);
            }

            // Distant scenic sea-stack islands & sunlit peaks framing the world
            // (Replaced by the sculpted Storybook Archipelago diorama on storybook-prototype courses)
            if (!this.storybookHandle) {
                const stackMat = new THREE.MeshStandardMaterial({
                    color: act.islandColor || '#1E3A5F',
                    roughness: 0.85
                });
                const scenicCoords = [
                    [-46, -22, 11, 14], [48, -32, 13, 18], [-50, -68, 15, 22],
                    [52, -84, 14, 24], [-34, -124, 18, 28], [36, -128, 16, 26]
                ];
                for (let si = 0; si < scenicCoords.length; si += 1) {
                    const [sx, sz, sRad, sH] = scenicCoords[si];
                    const stack = new THREE.Mesh(new THREE.ConeGeometry(sRad, sH, 7), stackMat);
                    stack.position.set(sx, (Number(act.fallY || -10) + 1.2) + sH * 0.42, sz);
                    scene.add(stack);
                }
            }
            const _buildScenic = typeof buildMainMapScenicBase === 'function'
                ? buildMainMapScenicBase
                : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.buildMainMapScenicBase);
            const _buildHorizon = (typeof window !== 'undefined' && window.KoinoniaScenicHorizon && window.KoinoniaScenicHorizon.buildScenicHorizonBackdrop) || null;
            const hOceanY = summitFormat === 'sail-regatta' ? (regattaOceanBaseY - 0.65) : (Number(act.fallY || -10) + 1.45);
            if (typeof _buildScenic === 'function') {
                try {
                    const sb = _buildScenic(THREE, scene, {
                        islandRadius: 34,
                        oceanY: hOceanY,
                        ecoGraphics: isEco,
                        isRestMode: this._rtSkyIsNight,
                        timePhase: rtSky ? rtSky.phase : null,
                        seed: 20700 + idx,
                        includeHorizon: true,
                        includeIslandBase: false,
                        includeNature: false
                    });
                    this.horizonHandle = sb ? sb.horizonHandle : null;
                } catch (_err) { this.horizonHandle = null; }
            } else if (typeof _buildHorizon === 'function') {
                try {
                    this.horizonHandle = _buildHorizon(THREE, scene, {
                        islandRadius: 34,
                        oceanY: hOceanY,
                        ecoGraphics: isEco,
                        isRestMode: this._rtSkyIsNight,
                        timePhase: rtSky ? rtSky.phase : null,
                        seed: 20700 + idx
                    });
                } catch (_err) { this.horizonHandle = null; }
            }
        }

        // Ambient floating sky motes via InstancedMesh (60 FPS GPU hygiene)
        const moteCount = isEco ? 24 : 52;
        const moteMesh = new THREE.InstancedMesh(
            new THREE.OctahedronGeometry(0.16, 0),
            new THREE.MeshBasicMaterial({ color: act.sunHex || '#FDE68A', transparent: true, opacity: 0.55 }),
            moteCount
        );
        const moteSeeds = [];
        for (let i = 0; i < moteCount; i += 1) {
            const mx = ((i * 37) % 44) - 22;
            const my = ((i * 19) % 18) + 1;
            const mz = -((i * 23) % 105) + 8;
            moteSeeds.push({ x: mx, y: my, z: mz, phase: i * 0.5 });
            SCRATCH_DUMMY.position.set(mx, my, mz);
            SCRATCH_DUMMY.scale.set(1, 1, 1);
            SCRATCH_DUMMY.updateMatrix();
            moteMesh.setMatrixAt(i, SCRATCH_DUMMY.matrix);
        }
        if (moteMesh.instanceMatrix) moteMesh.instanceMatrix.needsUpdate = true;
        scene.add(moteMesh);

        const rig = this.buildPlayerRig();
        const spawn = act.spawn || { x: 0, y: 1.0, z: 0 };
        rig.group.position.set(spawn.x, spawn.y, spawn.z);

        // Build charming low-poly Wooden Sailboat for Harbor Wave Regatta (avatar stands at the helm!)
        let sailboatGroup = null;
        let sailboatMainSail = null;
        if (summitFormat === 'sail-regatta') {
            sailboatGroup = new THREE.Group();
            sailboatGroup.name = 'RegattaWoodenSailboat';
            const hullMat = new THREE.MeshStandardMaterial({ color: 0x9A3412, roughness: 0.72 });
            const trimMat = new THREE.MeshStandardMaterial({ color: 0xF59E0B, roughness: 0.55 });
            const deckMat = new THREE.MeshStandardMaterial({ color: 0xD97706, roughness: 0.75 });
            const sailMat = new THREE.MeshStandardMaterial({ color: 0xFFFBEB, roughness: 0.48, side: THREE.DoubleSide });
            const jibMat = new THREE.MeshStandardMaterial({ color: 0xFDBA74, roughness: 0.52, side: THREE.DoubleSide });
            const lanternMat = new THREE.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xF59E0B, emissiveIntensity: 0.75 });

            const hull = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.52, 2.95), hullMat);
            hull.position.set(0, 0.14, 0);
            const bow = new THREE.Mesh(new THREE.ConeGeometry(0.78, 1.35, 4), hullMat);
            bow.rotation.x = Math.PI * 0.5;
            bow.rotation.y = Math.PI * 0.25;
            bow.position.set(0, 0.18, 1.95);
            const deck = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.12, 2.65), deckMat);
            deck.position.set(0, 0.38, 0);
            const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.6, 6), trimMat);
            mast.position.set(0, 2.05, 0.35);
            sailboatMainSail = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 2.55), sailMat);
            sailboatMainSail.position.set(0.14, 2.15, -0.52);
            sailboatMainSail.rotation.y = Math.PI * 0.42;
            const jibSail = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.85), jibMat);
            jibSail.position.set(-0.08, 1.82, 1.02);
            jibSail.rotation.y = Math.PI * 0.5;
            const bowLantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), lanternMat);
            bowLantern.position.set(0, 0.78, 1.82);

            sailboatGroup.add(hull, bow, deck, mast, sailboatMainSail, jibSail, bowLantern);
            // Position avatar proudly at the helm deck
            for (let ci = 0; ci < rig.group.children.length; ci += 1) {
                const ch = rig.group.children[ci];
                if (ch && ch.position) {
                    ch.position.y += 0.36;
                    ch.position.z -= 0.62;
                }
            }
            rig.group.add(sailboatGroup);
        }

        scene.add(rig.group);
        scene.add(rig.shadowBlob);

        const platforms = [];
        const sweepers = [];
        const spotlights = [];
        const clearPads = [];
        const checkpoints = [];
        const collectibles = [];
        const questionPads = [];
        const truthLanes = [];
        const windZones = [];
        const buoyGates = [];
        const windRings = [];
        const reefHazards = [];
        const lanternSwitches = [];
        let hiddenSprite = null;
        let goalTable = null;

        // Accept standard act.obstacles OR gracefully combine legacy split arrays (platforms/checkpoints/sweepers/goalTable)
        const obsList = Array.isArray(act.obstacles) ? [...act.obstacles] : [];
        if (obsList.length === 0) {
            if (Array.isArray(act.platforms)) {
                for (let pi = 0; pi < act.platforms.length; pi += 1) {
                    const pl = act.platforms[pi];
                    if (pl) obsList.push({ type: pl.type || 'solid', ...pl });
                }
            }
            if (Array.isArray(act.checkpoints)) {
                for (let ci = 0; ci < act.checkpoints.length; ci += 1) {
                    const cp = act.checkpoints[ci];
                    if (cp) obsList.push({ ...cp, type: 'checkpoint' });
                }
            }
            if (Array.isArray(act.sweepers)) {
                for (let swi = 0; swi < act.sweepers.length; swi += 1) {
                    const sw = act.sweepers[swi];
                    if (sw) obsList.push({ ...sw, type: 'sweeper' });
                }
            }
            if (Array.isArray(act.collectibles)) {
                for (let coi = 0; coi < act.collectibles.length; coi += 1) {
                    const co = act.collectibles[coi];
                    if (co) obsList.push({ type: co.type || 'collectible', ...co });
                }
            }
            if (act.goalTable && typeof act.goalTable === 'object') {
                obsList.push({ id: 'goal_beacon', seekersRequired: 0, ...act.goalTable, type: 'goal_table' });
            }
        }
        for (let i = 0; i < obsList.length; i += 1) {
            const def = obsList[i];
            if (!def || !def.type) continue;

            if (def.type === 'solid' || def.type === 'moving' || def.type === 'crumbling' || def.type === 'bounce' || def.type === 'vanishing') {
                const w = Number(def.w) || 3.4;
                const h = Number(def.h) || 0.7;
                const d = Number(def.d) || 3.4;
                const sbMaps = (isStorybookCourse && this.storybookHandle && this.storybookHandle.handles && this.storybookHandle.handles.surfaceMaps) || null;
                let matOpts;
                if (isStorybookCourse) {
                    const isLandmarkPad = def.id === 'start' || def.id === 'goal_pad' || String(def.id || '').startsWith('cp');
                    if (def.type === 'moving') {
                        matOpts = {
                            color: sbMaps && sbMaps.terracottaRoofMap ? 0xFFF3E0 : '#D98A4E',
                            map: (sbMaps && sbMaps.terracottaRoofMap) || undefined,
                            roughness: 0.68,
                            metalness: 0.06
                        };
                    } else if (def.type === 'crumbling') {
                        matOpts = {
                            color: '#E07A48',
                            roughness: 0.72,
                            metalness: 0.05,
                            transparent: true,
                            opacity: 1
                        };
                    } else if (def.type === 'bounce') {
                        matOpts = {
                            color: '#14B8A6',
                            emissive: '#06B6D4',
                            emissiveIntensity: 0.36,
                            roughness: 0.38,
                            metalness: 0.1
                        };
                    } else if (def.type === 'vanishing') {
                        matOpts = {
                            color: '#C084FC',
                            emissive: '#A855F7',
                            emissiveIntensity: 0.22,
                            roughness: 0.42,
                            metalness: 0.08,
                            transparent: true,
                            opacity: 1
                        };
                    } else {
                        matOpts = {
                            color: isLandmarkPad ? '#F8EFE0' : (sbMaps && sbMaps.storybookPlasterMap ? 0xFFFFFF : '#EDE2CE'),
                            map: (sbMaps && sbMaps.storybookPlasterMap) || undefined,
                            roughness: 0.76,
                            metalness: 0.04
                        };
                    }
                    if (!matOpts.map) delete matOpts.map;
                } else {
                    matOpts = {
                        color: def.color || '#334155',
                        roughness: 0.55,
                        metalness: 0.12,
                        transparent: def.type === 'vanishing' || def.type === 'crumbling',
                        opacity: 1
                    };
                }
                const mat = new THREE.MeshStandardMaterial(matOpts);
                const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
                mesh.position.set(def.x, def.y, def.z);
                if (isStorybookCourse) {
                    mesh.userData.storybookStyled = true;
                    if (def.type === 'solid') {
                        const isSpecialPad = def.id === 'start' || def.id === 'goal_pad' || String(def.id || '').startsWith('cp');
                        const capMatOpts = isSpecialPad
                            ? { color: def.id === 'goal_pad' ? '#FDE68A' : '#EAB308', roughness: 0.52, metalness: 0.12 }
                            : {
                                color: sbMaps && sbMaps.sunlitGrassMap ? 0xFFFFFF : '#54C268',
                                map: (sbMaps && sbMaps.sunlitGrassMap) || undefined,
                                roughness: 0.78,
                                metalness: 0.02
                            };
                        if (!capMatOpts.map) delete capMatOpts.map;
                        const capMesh = new THREE.Mesh(
                            new THREE.BoxGeometry(w * 0.96, 0.09, d * 0.96),
                            new THREE.MeshStandardMaterial(capMatOpts)
                        );
                        capMesh.position.set(0, h * 0.5 - 0.04, 0);
                        mesh.add(capMesh);
                    } else if (def.type === 'moving') {
                        const railMat = new THREE.MeshStandardMaterial({ color: '#7C431C', roughness: 0.8 });
                        const railL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, d * 0.94), railMat);
                        railL.position.set(-w * 0.46, h * 0.5 + 0.08, 0);
                        const railR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, d * 0.94), railMat);
                        railR.position.set(w * 0.46, h * 0.5 + 0.08, 0);
                        mesh.add(railL, railR);
                    } else if (def.type === 'bounce') {
                        const ringMesh = new THREE.Mesh(
                            new THREE.TorusGeometry(Math.min(w, d) * 0.34, 0.08, 6, 16),
                            new THREE.MeshStandardMaterial({ color: '#A5F3FC', emissive: '#22D3EE', emissiveIntensity: 0.75, roughness: 0.25 })
                        );
                        ringMesh.rotation.x = Math.PI * 0.5;
                        ringMesh.position.set(0, h * 0.5 + 0.04, 0);
                        mesh.add(ringMesh);
                    }
                }
                scene.add(mesh);

                if (def.label) {
                    this.addFloatingSign(scene, def.label, def.x, def.y + h * 0.5 + 1.45, def.z, def.color || '#F59E0B', 2.4, 0.78);
                }

                platforms.push({
                    id: def.id,
                    type: def.type,
                    def,
                    mesh,
                    baseX: def.x,
                    baseY: def.y,
                    baseZ: def.z,
                    x: def.x,
                    y: def.y,
                    z: def.z,
                    prevX: def.x,
                    prevY: def.y,
                    prevZ: def.z,
                    w,
                    h,
                    d,
                    solid: true,
                    // Crumble state
                    crumbleState: 'idle', // 'idle' | 'shaking' | 'dropped'
                    crumbleTimer: 0,
                    // Vanish state
                    vanishWarning: false,
                    // Bounce burst
                    bounceAnim: 0,
                    isSpireBridge: Boolean(def.isSpireBridge)
                });
                if (def.isSpireBridge) {
                    const lastP = platforms[platforms.length - 1];
                    lastP.solid = false;
                    lastP.mesh.visible = false;
                }
            } else if (def.type === 'wind_zone') {
                const w = Number(def.w) || 7.0;
                const d = Number(def.d) || 10.0;
                const windGroup = new THREE.Group();
                windGroup.position.set(def.x, def.y, def.z);
                const streakMat = new THREE.MeshBasicMaterial({
                    color: def.color || '#BAE6FD',
                    transparent: true,
                    opacity: 0.42,
                    depthWrite: false
                });
                const streaks = [];
                for (let si = 0; si < 4; si += 1) {
                    const st = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.16), streakMat);
                    st.position.set(-w * 0.35 + si * (w * 0.22), 0.9 + (si % 2) * 0.7, -d * 0.35 + si * (d * 0.22));
                    windGroup.add(st);
                    streaks.push(st);
                }
                scene.add(windGroup);
                if (def.label) {
                    this.addFloatingSign(scene, def.label, def.x, def.y + 2.8, def.z, '#38BDF8', 2.8, 0.76);
                }
                windZones.push({
                    id: def.id,
                    def,
                    group: windGroup,
                    streaks,
                    x: def.x,
                    y: def.y,
                    z: def.z,
                    w,
                    d,
                    forceX: Number(def.forceX) || 3.4,
                    forceZ: Number(def.forceZ) || 0,
                    warned: false
                });
            } else if (def.type === 'buoy_gate') {
                const gateGroup = new THREE.Group();
                gateGroup.position.set(def.x, def.y, def.z);
                const gateW = Number(def.width) || 8.0;
                const yaw = Number(def.rotY) || 0;
                gateGroup.rotation.y = yaw;
                const buoyMat = new THREE.MeshStandardMaterial({ color: 0xEF4444, emissive: 0xEA580C, emissiveIntensity: 0.35, roughness: 0.4 });
                const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xFBBF24, emissive: 0xF59E0B, emissiveIntensity: 0.65, roughness: 0.3 });
                const leftB = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.2, 8), buoyMat);
                leftB.position.set(-gateW * 0.5, 1.0, 0);
                const rightB = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.2, 8), buoyMat);
                rightB.position.set(gateW * 0.5, 1.0, 0);
                const ribbon = new THREE.Mesh(new THREE.BoxGeometry(gateW, 0.34, 0.34), ribbonMat);
                ribbon.position.set(0, 2.35, 0);
                gateGroup.add(leftB, rightB, ribbon);
                scene.add(gateGroup);
                if (def.label) {
                    this.addFloatingSign(scene, def.label, def.x, def.y + 3.6, def.z, '#F59E0B', 2.9, 0.8);
                }
                buoyGates.push({
                    id: def.id,
                    def,
                    group: gateGroup,
                    ribbonMat,
                    x: def.x,
                    y: def.y,
                    z: def.z,
                    radius: Math.max(3.6, gateW * 0.58),
                    passed: false
                });
            } else if (def.type === 'wind_ring') {
                const ringMesh = new THREE.Mesh(
                    new THREE.TorusGeometry(1.75, 0.22, 8, 18),
                    new THREE.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 0.72, roughness: 0.25 })
                );
                ringMesh.position.set(def.x, def.y + 1.55, def.z);
                ringMesh.rotation.y = Number(def.rotY) || 0;
                scene.add(ringMesh);
                windRings.push({
                    id: def.id,
                    mesh: ringMesh,
                    x: def.x,
                    y: def.y,
                    z: def.z,
                    radius: 2.8,
                    cooldown: 0
                });
            } else if (def.type === 'reef_hazard') {
                const rad = Number(def.radius) || 1.65;
                const kind = String(def.hazardKind || 'reef');
                let mesh;
                if (kind === 'log') {
                    mesh = new THREE.Mesh(
                        new THREE.CylinderGeometry(0.42, 0.42, rad * 2.2, 8),
                        new THREE.MeshStandardMaterial({ color: 0x78350F, roughness: 0.85 })
                    );
                    mesh.rotation.z = Math.PI * 0.5;
                    mesh.rotation.y = Number(def.rotY) || 0;
                } else if (kind === 'whirlpool') {
                    mesh = new THREE.Mesh(
                        new THREE.TorusGeometry(rad * 0.85, 0.28, 8, 16),
                        new THREE.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0EA5E9, emissiveIntensity: 0.5 })
                    );
                    mesh.rotation.x = Math.PI * 0.5;
                } else {
                    mesh = new THREE.Mesh(
                        new THREE.ConeGeometry(rad, 1.8, 6),
                        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 })
                    );
                }
                mesh.position.set(def.x, def.y + 0.35, def.z);
                scene.add(mesh);
                reefHazards.push({
                    id: def.id,
                    kind,
                    mesh,
                    x: def.x,
                    y: def.y,
                    z: def.z,
                    radius: rad,
                    hopClearY: Number(def.hopClearY) || 1.35
                });
            } else if (def.type === 'lantern_switch') {
                const swGroup = new THREE.Group();
                swGroup.position.set(def.x, def.y, def.z);
                const base = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.9, 1.05, 0.55, 10),
                    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 })
                );
                base.position.set(0, 0.28, 0);
                const lanternMat = new THREE.MeshStandardMaterial({
                    color: 0x94A3B8,
                    emissive: 0x38BDF8,
                    emissiveIntensity: 0.35,
                    roughness: 0.3
                });
                const globe = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 1), lanternMat);
                globe.position.set(0, 1.55, 0);
                swGroup.add(base, globe);
                scene.add(swGroup);
                if (def.label) {
                    this.addFloatingSign(scene, def.label, def.x, def.y + 2.85, def.z, '#F59E0B', 3.0, 0.82);
                }
                lanternSwitches.push({
                    id: def.id,
                    label: def.label || 'Sky Lantern',
                    group: swGroup,
                    globe,
                    lanternMat,
                    x: def.x,
                    y: def.y,
                    z: def.z,
                    radius: 2.35,
                    lit: false
                });
            } else if (def.type === 'scenic_prop') {
                const propGroup = new THREE.Group();
                propGroup.position.set(def.x, def.y, def.z);
                const kind = String(def.propKind || 'pine');
                if (kind === 'pine' || kind === 'palm') {
                    // v212 branching pine (mountain peaks) & v216 sculpted arching coconut palm (coastal)
                    const isCoastalTropical = kind === 'palm' || (Number(def.y) || 0) < 6.0;
                    const pbrGlobal = (typeof window !== 'undefined' && window.KoinoniaVisualPBR) ? window.KoinoniaVisualPBR : null;
                    if (isCoastalTropical && pbrGlobal && typeof pbrGlobal.buildCurvedCoconutPalm === 'function') {
                        const sculptedPalm = pbrGlobal.buildCurvedCoconutPalm(THREE, null, {
                            leanYaw: (Number(def.x) || 0) >= 0 ? 0.35 : Math.PI - 0.35,
                            lean: 0.72,
                            scale: Number(def.scale) || 1.0,
                            graphicsMode: isEco ? 'eco' : 'standard'
                        });
                        propGroup.add(sculptedPalm);
                    } else if (isCoastalTropical) {
                        // Sculpted fallback arched V-folded fronds + curved ringed trunk (zero BoxGeometry planks!)
                        const trunkSegs = 6;
                        const leanDir = (Number(def.x) || 0) >= 0 ? 1 : -1;
                        const barkMat = new THREE.MeshStandardMaterial({ color: 0x9C6B3E, roughness: 0.88 });
                        let cx = 0; let cy = 0;
                        for (let s = 0; s < trunkSegs; s += 1) {
                            const bend = (s + 0.5) * 0.08 * leanDir;
                            const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.18 - s * 0.016, 0.24 - s * 0.016, 0.72, 7), barkMat);
                            const dx = Math.sin(bend) * 0.66;
                            const dy = Math.cos(bend) * 0.66;
                            seg.position.set(cx + dx * 0.5, cy + dy * 0.5, 0);
                            seg.rotation.z = -bend;
                            propGroup.add(seg);
                            cx += dx; cy += dy;
                        }
                        const nutMat = new THREE.MeshStandardMaterial({ color: 0x65A30D, roughness: 0.62 });
                        for (let ci = 0; ci < 4; ci += 1) {
                            const ca = (ci / 4) * Math.PI * 2;
                            const nut = new THREE.Mesh(new THREE.SphereGeometry(0.17, 6, 5), nutMat);
                            nut.position.set(cx + Math.cos(ca) * 0.22, cy - 0.16, Math.sin(ca) * 0.22);
                            nut.scale.set(0.9, 1.24, 0.9);
                            propGroup.add(nut);
                        }
                        let frondGeo;
                        const Attr = THREE.Float32BufferAttribute || THREE.BufferAttribute;
                        if (typeof THREE.BufferGeometry === 'function' && typeof Attr === 'function') {
                            const frondPos = new Float32Array(7 * 4 * 9);
                            let fp = 0;
                            const frRings = [];
                            for (let r = 0; r <= 7; r += 1) {
                                const t = r / 7;
                                const z = t * 2.45;
                                const ym = Math.sin(t * Math.PI * 0.78) * 0.52 - Math.pow(t, 2.05) * 0.76;
                                const pr = (r === 0 || r === 7) ? 0 : Math.pow(Math.sin(t * Math.PI), 0.76) * (1 - 0.16 * t);
                                const hw = 0.4 * pr;
                                frRings.push({ l: [-hw, ym - 0.14 * pr, z], m: [0, ym + 0.05 * pr, z], r: [hw, ym - 0.14 * pr, z] });
                            }
                            const pushT = (a, b, c) => {
                                frondPos[fp++] = a[0]; frondPos[fp++] = a[1]; frondPos[fp++] = a[2];
                                frondPos[fp++] = b[0]; frondPos[fp++] = b[1]; frondPos[fp++] = b[2];
                                frondPos[fp++] = c[0]; frondPos[fp++] = c[1]; frondPos[fp++] = c[2];
                            };
                            for (let r = 0; r < 7; r += 1) {
                                const a = frRings[r]; const b = frRings[r + 1];
                                pushT(a.l, a.m, b.m); pushT(a.l, b.m, b.l);
                                pushT(a.m, a.r, b.r); pushT(a.m, b.r, b.m);
                            }
                            frondGeo = new THREE.BufferGeometry();
                            if (typeof frondGeo.setAttribute === 'function') {
                                frondGeo.setAttribute('position', new Attr(frondPos, 3));
                            }
                            if (typeof frondGeo.computeVertexNormals === 'function') frondGeo.computeVertexNormals();
                        } else {
                            frondGeo = new THREE.ConeGeometry(0.32, 2.35, 5);
                        }
                        const leafMat = new THREE.MeshStandardMaterial({ color: 0x22C55E, roughness: 0.72, side: THREE.DoubleSide });
                        for (let fi = 0; fi < 7; fi += 1) {
                            const fa = (fi / 7) * Math.PI * 2;
                            const frond = new THREE.Mesh(frondGeo, leafMat);
                            frond.position.set(cx, cy + (fi % 2 === 0 ? 0.1 : -0.02), 0);
                            frond.rotation.y = fa;
                            frond.rotation.x = fi % 2 === 0 ? -0.14 : 0.08;
                            propGroup.add(frond);
                        }
                    } else {
                        const barkMat = new THREE.MeshStandardMaterial({ color: 0x7C5335, roughness: 0.9 });
                        const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803D, roughness: 0.78 });
                        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 2.3, 7), barkMat);
                        trunk.position.set(0, 1.15, 0);
                        propGroup.add(trunk);
                        const limbGeo = new THREE.CylinderGeometry(0.06, 0.11, 1.35, 5);
                        for (let bi = 0; bi < 4; bi += 1) {
                            const ang = (bi / 4) * Math.PI * 2 + 0.3;
                            const limb = new THREE.Mesh(limbGeo, barkMat);
                            limb.position.set(Math.cos(ang) * 0.45, 1.45 + (bi % 2) * 0.45, Math.sin(ang) * 0.45);
                            limb.rotation.z = -Math.cos(ang) * 0.78;
                            limb.rotation.x = Math.sin(ang) * 0.78;
                            propGroup.add(limb);
                        }
                        const foliageLow = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.5, 7), leafMat);
                        foliageLow.position.set(0, 2.55, 0);
                        const foliageMid = new THREE.Mesh(new THREE.ConeGeometry(1.32, 2.1, 7), leafMat);
                        foliageMid.position.set(0, 3.85, 0);
                        const foliageTop = new THREE.Mesh(new THREE.ConeGeometry(0.78, 1.45, 7), leafMat);
                        foliageTop.position.set(0, 4.9, 0);
                        propGroup.add(foliageLow); propGroup.add(foliageMid); propGroup.add(foliageTop);
                    }
                } else if (kind === 'waterfall') {
                    const mist = new THREE.Mesh(
                        new THREE.BoxGeometry(Number(def.w) || 2.8, Number(def.h) || 14.0, 0.9),
                        new THREE.MeshBasicMaterial({ color: 0x7DD3FC, transparent: true, opacity: 0.55 })
                    );
                    mist.position.set(0, (Number(def.h) || 14.0) * 0.5, 0);
                    propGroup.add(mist);
                } else if (kind === 'rock_arch') {
                    const archMat = new THREE.MeshStandardMaterial({ color: 0x64748B, roughness: 0.88 });
                    const pL = new THREE.Mesh(new THREE.BoxGeometry(2.6, 8.5, 2.8), archMat);
                    pL.position.set(-5.8, 4.2, 0);
                    const pR = new THREE.Mesh(new THREE.BoxGeometry(2.6, 8.5, 2.8), archMat);
                    pR.position.set(5.8, 4.2, 0);
                    const top = new THREE.Mesh(new THREE.BoxGeometry(14.6, 2.2, 3.0), archMat);
                    top.position.set(0, 8.4, 0);
                    propGroup.add(pL, pR, top);
                } else if (kind === 'harbor_crane') {
                    const woodMat = new THREE.MeshStandardMaterial({ color: 0xB45309, roughness: 0.75 });
                    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9.0, 1.4), woodMat);
                    tower.position.set(0, 4.5, 0);
                    const boom = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.8, 0.8), woodMat);
                    boom.position.set(3.2, 8.6, 0);
                    propGroup.add(tower, boom);
                } else if (kind === 'fountain') {
                    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.5 });
                    const waterMat = new THREE.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0EA5E9, emissiveIntensity: 0.55 });
                    const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.7, 0.75, 14), stoneMat);
                    basin.position.set(0, 0.38, 0);
                    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.9, 2.6, 10), waterMat);
                    jet.position.set(0, 1.6, 0);
                    propGroup.add(basin, jet);
                } else {
                    const spire = new THREE.Mesh(
                        new THREE.ConeGeometry(Number(def.radius) || 2.6, Number(def.h) || 8.0, 6),
                        new THREE.MeshStandardMaterial({ color: def.color || '#64748B', roughness: 0.85 })
                    );
                    spire.position.set(0, (Number(def.h) || 8.0) * 0.5, 0);
                    propGroup.add(spire);
                }
                scene.add(propGroup);
            } else if (def.type === 'sweeper') {
                const pivot = new THREE.Group();
                pivot.position.set(def.x, def.y, def.z);
                const len = Number(def.length) || 5.0;
                const rad = Number(def.radius) || 0.34;
                const beam = new THREE.Mesh(
                    new THREE.CylinderGeometry(rad, rad, len, 10),
                    new THREE.MeshStandardMaterial({ color: def.color || '#FB923C', emissive: def.color || '#FB923C', emissiveIntensity: 0.35 })
                );
                beam.rotation.z = Math.PI * 0.5;
                const hub = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.42, 0.48, 0.8, 10),
                    new THREE.MeshStandardMaterial({ color: 0x0F172A, roughness: 0.4 })
                );
                pivot.add(beam, hub);
                scene.add(pivot);
                sweepers.push({
                    id: def.id,
                    def,
                    pivot,
                    x: def.x,
                    y: def.y,
                    z: def.z,
                    halfLen: len * 0.5,
                    radius: rad,
                    speed: Number(def.speed) || 1.8,
                    angle: Number(def.phase) || 0
                });
            } else if (def.type === 'spotlight_debuff') {
                const rad = Number(def.radius) || 2.3;
                const ring = new THREE.Mesh(
                    new THREE.CylinderGeometry(rad * 0.6, rad, 5.2, 16, 1, true),
                    new THREE.MeshBasicMaterial({
                        color: def.color || '#E879F9',
                        transparent: true,
                        opacity: 0.28,
                        side: THREE.DoubleSide,
                        depthWrite: false
                    })
                );
                ring.position.set(def.x, def.y + 2.5, def.z);
                scene.add(ring);
                spotlights.push({
                    id: def.id,
                    def,
                    mesh: ring,
                    baseX: def.x,
                    baseZ: def.z,
                    x: def.x,
                    y: def.y,
                    z: def.z,
                    radius: rad,
                    axis: def.axis || 'x',
                    amp: Number(def.amp) || 2.2,
                    speed: Number(def.speed) || 1.8,
                    phase: Number(def.phase) || 0
                });
            } else if (def.type === 'clear_pad') {
                const w = Number(def.w) || 3.4;
                const h = Number(def.h) || 0.25;
                const d = Number(def.d) || 2.6;
                const pad = new THREE.Mesh(
                    new THREE.BoxGeometry(w, h, d),
                    new THREE.MeshStandardMaterial({
                        color: def.color || '#34D399',
                        emissive: def.color || '#34D399',
                        emissiveIntensity: 0.55
                    })
                );
                pad.position.set(def.x, def.y, def.z);
                scene.add(pad);
                if (def.label) {
                    this.addFloatingSign(scene, def.label, def.x, def.y + 1.65, def.z, '#34D399', 2.6, 0.78);
                }
                clearPads.push({ id: def.id, def, mesh: pad, x: def.x, y: def.y, z: def.z, w, d });
            } else if (def.type === 'truth_lanes') {
                const lanes = Array.isArray(def.lanes) ? def.lanes : [];
                const lw = Number(def.laneWidth) || 3.2;
                const ld = Number(def.laneDepth) || 8.6;
                if (def.prompt) {
                    this.addFloatingSign(scene, def.prompt, 0, def.y + 3.6, def.z + ld * 0.42, '#FBBF24', 5.2, 1.05);
                }
                for (let li = 0; li < lanes.length; li += 1) {
                    const lane = lanes[li];
                    const mat = new THREE.MeshStandardMaterial({
                        color: 0x4F46E5,
                        roughness: 0.45,
                        transparent: true,
                        opacity: 1
                    });
                    const mesh = new THREE.Mesh(new THREE.BoxGeometry(lw, 0.65, ld), mat);
                    mesh.position.set(lane.x, def.y, def.z);
                    scene.add(mesh);
                    this.addFloatingSign(scene, lane.label, lane.x, def.y + 1.85, def.z + ld * 0.2, '#38BDF8', 2.8, 0.85);
                    const laneObj = {
                        id: `${def.id}-lane-${li}`,
                        spanId: def.id,
                        type: 'truth_lane',
                        def: lane,
                        mesh,
                        baseX: lane.x,
                        baseY: def.y,
                        baseZ: def.z,
                        x: lane.x,
                        y: def.y,
                        z: def.z,
                        prevX: lane.x,
                        prevY: def.y,
                        prevZ: def.z,
                        w: lw,
                        h: 0.65,
                        d: ld,
                        solid: true,
                        isTruth: Boolean(lane.isTruth),
                        locked: false,
                        crumbleState: 'idle',
                        crumbleTimer: 0
                    };
                    platforms.push(laneObj);
                    truthLanes.push(laneObj);
                }
            } else if (def.type === 'checkpoint') {
                const arch = new THREE.Group();
                arch.position.set(def.x, def.y, def.z);
                const archMat = new THREE.MeshStandardMaterial({
                    color: def.color || '#F59E0B',
                    emissive: def.color || '#F59E0B',
                    emissiveIntensity: 0.45
                });
                const leftP = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.2, 0.45), archMat);
                leftP.position.set(-1.9, 1.6, 0);
                const rightP = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.2, 0.45), archMat);
                rightP.position.set(1.9, 1.6, 0);
                const topB = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.48, 0.55), archMat);
                topB.position.set(0, 3.2, 0);
                arch.add(leftP, rightP, topB);
                scene.add(arch);
                if (def.label) {
                    this.addFloatingSign(scene, def.label, def.x, def.y + 4.1, def.z, '#F59E0B', 2.8, 0.8);
                }
                checkpoints.push({
                    id: def.id,
                    def,
                    mesh: arch,
                    x: def.x,
                    y: def.y,
                    z: def.z,
                    radius: 2.35,
                    actFinish: Boolean(def.actFinish),
                    triggered: false
                });
            } else if (def.type === 'collectible') {
                const orbMesh = new THREE.Mesh(
                    new THREE.OctahedronGeometry(0.55, 1),
                    new THREE.MeshStandardMaterial({
                        color: def.color || '#38BDF8',
                        emissive: def.color || '#38BDF8',
                        emissiveIntensity: 0.6
                    })
                );
                orbMesh.position.set(def.x, def.y, def.z);
                scene.add(orbMesh);
                if (def.label) {
                    this.addFloatingSign(scene, def.label, def.x, def.y + 1.15, def.z, def.color || '#F59E0B', 2.2, 0.68);
                }
                collectibles.push({
                    id: def.id,
                    def,
                    mesh: orbMesh,
                    x: def.x,
                    y: def.y,
                    z: def.z,
                    collected: false
                });
            } else if (def.type === 'hidden_sprite') {
                const spriteMesh = new THREE.Mesh(
                    new THREE.OctahedronGeometry(0.62, 0),
                    new THREE.MeshStandardMaterial({
                        color: 0xFDE047,
                        emissive: 0xF59E0B,
                        emissiveIntensity: 0.85
                    })
                );
                spriteMesh.position.set(def.x, def.y, def.z);
                spriteMesh.visible = !this.runState.spriteFound;
                scene.add(spriteMesh);
                hiddenSprite = {
                    id: def.id,
                    def,
                    mesh: spriteMesh,
                    x: def.x,
                    y: def.y,
                    z: def.z,
                    collected: Boolean(this.runState.spriteFound)
                };
            } else if (def.type === 'question_pad') {
                const w = Number(def.w) || 3.6;
                const h = Number(def.h) || 0.35;
                const d = Number(def.d) || 3.2;
                const pad = new THREE.Mesh(
                    new THREE.BoxGeometry(w, h, d),
                    new THREE.MeshStandardMaterial({
                        color: def.color || '#F59E0B',
                        emissive: def.color || '#F59E0B',
                        emissiveIntensity: 0.4
                    })
                );
                pad.position.set(def.x, def.y, def.z);
                scene.add(pad);
                this.addFloatingSign(scene, def.label || def.questionKey, def.x, def.y + 1.5, def.z, def.color || '#F59E0B', 3.0, 0.92);
                questionPads.push({
                    id: def.id,
                    questionKey: def.questionKey,
                    label: def.label || def.questionKey,
                    mesh: pad,
                    x: def.x,
                    y: def.y,
                    z: def.z,
                    w,
                    d
                });
            } else if (def.type === 'goal_table') {
                const w = Number(def.w) || 3.2;
                const h = Number(def.h) || 0.7;
                const d = Number(def.d) || 3.2;
                const isSummitBeacon = Boolean(this.course && (this.course.mode === 'summit' || this.course.mode === 'campaign'));
                const tbl = new THREE.Group();
                tbl.position.set(def.x, def.y, def.z);
                const pedestal = new THREE.Mesh(
                    new THREE.CylinderGeometry(w * 0.55, w * 0.48, h, 14),
                    new THREE.MeshStandardMaterial({
                        color: 0xF59E0B,
                        emissive: 0xD97706,
                        emissiveIntensity: 0.55
                    })
                );
                tbl.add(pedestal);
                if (isSummitBeacon) {
                    const beam = new THREE.Mesh(
                        new THREE.CylinderGeometry(0.45, 0.78, 12.0, 12, 1, true),
                        new THREE.MeshBasicMaterial({
                            color: 0xFDE047,
                            transparent: true,
                            opacity: 0.34,
                            side: THREE.DoubleSide,
                            depthWrite: false
                        })
                    );
                    beam.position.set(0, 6.2, 0);
                    const crown = new THREE.Mesh(
                        new THREE.OctahedronGeometry(0.95, 0),
                        new THREE.MeshStandardMaterial({
                            color: 0xFEF08A,
                            emissive: 0xF59E0B,
                            emissiveIntensity: 0.85
                        })
                    );
                    crown.position.set(0, 2.3, 0);
                    tbl.add(beam, crown);
                }
                scene.add(tbl);
                this.addFloatingSign(scene, def.label || (isSummitBeacon ? 'SUMMIT BEACON' : 'Welcome Table'), def.x, def.y + (isSummitBeacon ? 3.8 : 2.0), def.z, '#F59E0B', 3.4, 0.92);
                const reqSeekers = def.seekersRequired !== undefined
                    ? Math.max(0, Number(def.seekersRequired))
                    : (isSummitBeacon ? 0 : 4);
                goalTable = {
                    id: def.id,
                    def,
                    mesh: tbl,
                    x: def.x,
                    y: def.y,
                    z: def.z,
                    radius: w * 0.8,
                    seekersRequired: reqSeekers
                };
            }
        }

        this.runState.checkpointsReached = 0;
        this.runState.totalCheckpoints = checkpoints.length;
        this.runState.buoyGatesPassed = 0;
        this.runState.totalBuoyGates = buoyGates.length;
        this.runState.lanternsLit = 0;
        this.runState.totalLanterns = lanternSwitches.length;

        this.scene = scene;
        if (THREE && typeof THREE.Mesh === 'function' && typeof THREE.TorusGeometry === 'function') {
            try {
                const spRing = new THREE.Mesh(
                    new THREE.TorusGeometry(0.98, 0.085, 8, 24),
                    new THREE.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0284C7, emissiveIntensity: 0.9, roughness: 0.35, transparent: true, opacity: 0.85 })
                );
                spRing.rotation.x = Math.PI * 0.5;
                spRing.position.set(spawn.x, spawn.y + 0.08, spawn.z);
                scene.add(spRing);
            } catch (_e) {}
        }
        this.world = {
            act,
            summitFormat,
            regattaOceanMesh,
            regattaOceanBaseY,
            regattaWaveAmp,
            sailboatGroup,
            sailboatMainSail,
            moteMesh,
            moteSeeds,
            playerGroup: rig.group,
            playerAvatarParts: rig.avatarParts,
            maskRing: rig.maskRing,
            shadowBlob: rig.shadowBlob,
            startSpawnPos: new THREE.Vector3(spawn.x, spawn.y, spawn.z),
            respawnPos: new THREE.Vector3(spawn.x, spawn.y, spawn.z),
            vel: new THREE.Vector3(0, 0, 0),
            facingYaw: Math.PI, // facing -Z forward
            grounded: true,
            standingPlatform: null,
            coyoteTimer: COYOTE_TIME_SEC,
            jumpBufferTimer: 0,
            dashTimer: 0,
            dashCooldown: 0,
            dashDirX: 0,
            dashDirZ: -1,
            windBoostTimer: 0,
            invulnTimer: 0,
            simTime: 0,
            platforms,
            sweepers,
            spotlights,
            clearPads,
            checkpoints,
            collectibles,
            questionPads,
            truthLanes,
            windZones,
            buoyGates,
            windRings,
            reefHazards,
            lanternSwitches,
            hiddenSprite,
            goalTable
        };

        // Snap camera immediately behind player (wider ocean vista for sailboat regatta)
        const camY = summitFormat === 'sail-regatta' ? 8.2 : (summitFormat === 'courtyard-explorer' ? 8.6 : 6.4);
        const camZ = summitFormat === 'sail-regatta' ? 12.6 : (summitFormat === 'courtyard-explorer' ? 11.4 : 9.2);
        if (this.cameraRig) {
            const initR = Math.hypot(camY, camZ);
            const initEl = Math.atan2(camY, camZ);
            this.cameraRig.state.defaultRadius = initR;
            this.cameraRig.state.defaultElevation = initEl;
            this.cameraRig.state.targetRadius = initR * (Number(this.cameraZoomScale) || 1.0);
            this.cameraRig.state.radius = this.cameraRig.state.targetRadius;
            this.cameraRig.state.targetElevation = initEl;
            this.cameraRig.state.elevation = initEl;
            this.cameraRig.state.targetAzimuth = 0;
            this.cameraRig.state.azimuth = 0;
            this.cameraRig.setFollowTarget(spawn.x, spawn.y, spawn.z, true);
            this.cameraRig.update(this.camera, 0, spawn);
        } else {
            this.camera.position.set(spawn.x, spawn.y + camY, spawn.z + camZ);
            this.camera.lookAt(spawn.x, spawn.y + 1.2, spawn.z - 2.4);
        }
    },

    beginPlaying({ fresh = false } = {}) {
        if (!this.runState) return;
        if (fresh) {
            this.runState.actNum = 1;
            this.runState.elapsedMs = 0;
            this.runState.fallsCount = 0;
            this.runState.spriteFound = false;
            this.runState.chosenQuestionKey = null;
            this.runState.steadyLightSealed = false;
            this.runState.bucketLevel = this.course.meterType === 'steady_flame' ? 100 : 25;
            this.runState.bucketLeakRate = 6.5;
            this.runState.lastOrbCategory = null;
            this.loadAct(1);
        }
        this.runState.phase = 'playing';
        if (this.modalEl) {
            this.modalEl.innerHTML = '';
            this.modalEl.hidden = true;
        }
        this.renderHudStatic();
        this.updateHudDynamic();
        const act = this.world && this.world.act;
        if (act && act.cue) {
            this.showToast(`Act ${act.actNum}/4 · ${act.title}: ${act.cue}`, 3.8);
        }
    },

    requestJump() {
        if (!this.world || !this.runState || this.runState.phase !== 'playing') return false;
        this.world.jumpBufferTimer = JUMP_BUFFER_SEC;
        const mc = resolveMobileControls();
        if (mc && typeof mc.triggerControlFeedback === 'function') {
            mc.triggerControlFeedback('jump', !(this.audio && this.audio.muted));
        }
        return this.tryConsumeJump();
    },

    tryConsumeJump() {
        const w = this.world;
        if (!w || w.jumpBufferTimer <= 0) return false;
        if (w.grounded || w.coyoteTimer > 0) {
            const jumpVy = this.runState.maskDebuffActive ? MASK_DEBUFF_JUMP_VY : BASE_JUMP_VY;
            w.vel.y = jumpVy;
            w.grounded = false;
            w.standingPlatform = null;
            w.coyoteTimer = 0;
            w.jumpBufferTimer = 0;
            if (this.audio) this.audio.playJump();
            return true;
        }
        return false;
    },

    requestDash() {
        const w = this.world;
        if (!w || !this.runState || this.runState.phase !== 'playing') return false;
        if (w.dashCooldown > 0 || w.dashTimer > 0) return false;

        let rawX = this.getMoveInputX();
        let rawZ = this.getMoveInputZ();
        let dx = rawX;
        let dz = rawZ;
        if (this.cameraRig && typeof this.cameraRig.getCameraRelativeMove === 'function' && Math.abs(this.cameraRig.state.azimuth) > 0.01) {
            const mv = this.cameraRig.getCameraRelativeMove(rawX, rawZ);
            dx = mv.x;
            dz = mv.z;
        }
        const len = Math.hypot(dx, dz);
        if (len > 0.15) {
            dx /= len;
            dz /= len;
            w.facingYaw = Math.atan2(dx, dz);
            if (w.playerGroup) w.playerGroup.rotation.y = w.facingYaw;
        } else {
            dx = Math.sin(w.facingYaw);
            dz = Math.cos(w.facingYaw);
        }
        w.dashDirX = dx;
        w.dashDirZ = dz;
        w.dashTimer = DASH_DURATION_SEC;
        w.dashCooldown = DASH_COOLDOWN_SEC;
        const dashSpd = w.summitFormat === 'sail-regatta' ? 18.2 : DASH_SPEED;
        w.vel.x = dx * dashSpd;
        w.vel.z = dz * dashSpd;
        if (w.vel.y < 1.2) w.vel.y = 1.6; // crisp air-dash suspension
        if (this.audio) this.audio.playDash();
        const mc = resolveMobileControls();
        if (mc && typeof mc.triggerControlFeedback === 'function') {
            mc.triggerControlFeedback('dash', !(this.audio && this.audio.muted));
        }
        if (mc && typeof mc.updateDashCooldownRing === 'function' && this.hudEl) {
            mc.updateDashCooldownRing(this.hudEl, 0);
        }
        return true;
    },

    getMoveInputX() {
        let x = this.input.joyX || 0;
        if (this.input.keys.has('KeyA') || this.input.keys.has('ArrowLeft')) x -= 1;
        if (this.input.keys.has('KeyD') || this.input.keys.has('ArrowRight')) x += 1;
        return clamp(x, -1, 1);
    },

    getMoveInputZ() {
        let z = this.input.joyY || 0;
        if (this.input.keys.has('KeyW') || this.input.keys.has('ArrowUp')) z -= 1;
        if (this.input.keys.has('KeyS') || this.input.keys.has('ArrowDown')) z += 1;
        return clamp(z, -1, 1);
    },

    showToast(text, durationSec = 2.6) {
        if (!this.runState) return;
        this.runState.toastText = String(text || '');
        this.runState.toastTimer = Math.max(0.5, Number(durationSec) || 2.6);
        if (this.toastEl) {
            this.toastEl.textContent = this.runState.toastText;
            this.toastEl.hidden = !this.runState.toastText;
        }
    },

    respawnAtCheckpoint(countFall = true, reason = '') {
        const w = this.world;
        if (!w || !this.runState) return;
        if (countFall) {
            this.runState.fallsCount += 1;
            this.runState.combo = 0;
        }
        w.playerGroup.position.copy(w.respawnPos);
        w.vel.set(0, 0, 0);
        w.grounded = true;
        w.standingPlatform = null;
        w.coyoteTimer = COYOTE_TIME_SEC;
        w.jumpBufferTimer = 0;
        w.dashTimer = 0;
        this.runState.maskDebuffActive = false;
        if (w.maskRing) w.maskRing.visible = false;
        if (this.audio) this.audio.playFall();
        if (reason) this.showToast(reason, 2.0);
        this.updateHudDynamic();
    },

    stepSimulation(dtRaw) {
        const dt = clamp(Number(dtRaw) || 0.016, 0.001, 0.05);
        const w = this.world;
        const rs = this.runState;
        if (!w || !rs) return;

        w.simTime += dt;

        // Animate ambient motes cleanly without allocations
        if (w.moteMesh && w.moteSeeds) {
            for (let i = 0; i < w.moteSeeds.length; i += 1) {
                const s = w.moteSeeds[i];
                SCRATCH_DUMMY.position.set(s.x, s.y + Math.sin(w.simTime * 1.4 + s.phase) * 0.45, s.z);
                SCRATCH_DUMMY.rotation.set(0, w.simTime + s.phase, 0);
                SCRATCH_DUMMY.scale.set(1, 1, 1);
                SCRATCH_DUMMY.updateMatrix();
                w.moteMesh.setMatrixAt(i, SCRATCH_DUMMY.matrix);
            }
            if (w.moteMesh.instanceMatrix) w.moteMesh.instanceMatrix.needsUpdate = true;
        }

        if (rs.toastTimer > 0) {
            rs.toastTimer = Math.max(0, rs.toastTimer - dt);
            if (rs.toastTimer === 0 && this.toastEl) {
                this.toastEl.hidden = true;
            }
        }

        if (rs.phase !== 'playing' || rs.pausedByGuide || rs.pausedByLobby) {
            return;
        }

        if (rs.countdownFrozen) {
            if (this.horizonHandle && typeof this.horizonHandle.update === 'function') {
                this.horizonHandle.update(this.world ? this.world.simTime : 0, Boolean(this._rtSkyIsNight));
            }
            if (this.storybookHandle && typeof this.storybookHandle.update === 'function') {
                const simT = this.world ? this.world.simTime : 0;
                if (Number(this.storybookHandle.version) >= 225) {
                    this.storybookHandle.update(dt, simT);
                } else {
                    this.storybookHandle.update(simT, dt);
                }
            }
            this.syncRemoteRacers(dt);
            this.applyFollowCamera(dt, false);
            return;
        }

        rs.elapsedMs += dt * 1000;

        // Pre-Session Act 4 scenic 24h clock countdown visual
        if (this.course.mode === 'pre' && rs.actNum === 4) {
            rs.clockHoursLeft = Math.max(0, 24 - ((w.simTime * 0.35) % 24));
        }

        // Leaking Bucket Meter decay (Pre-Session) vs Steady Light (After-Session)
        if (this.course.meterType === 'leaking_bucket') {
            rs.bucketLevel = Math.max(0, rs.bucketLevel - rs.bucketLeakRate * dt);
        } else if (rs.steadyLightSealed) {
            rs.bucketLevel = 100;
        }

        // Update timers
        if (w.dashCooldown > 0) w.dashCooldown = Math.max(0, w.dashCooldown - dt);
        if (w.windBoostTimer > 0) w.windBoostTimer = Math.max(0, w.windBoostTimer - dt);
        if (w.invulnTimer > 0) w.invulnTimer = Math.max(0, w.invulnTimer - dt);
        if (w.jumpBufferTimer > 0) w.jumpBufferTimer = Math.max(0, w.jumpBufferTimer - dt);

        // Animate live ocean swells in Harbor Wave Regatta
        if (w.summitFormat === 'sail-regatta' && w.regattaOceanMesh && w.regattaOceanMesh.geometry
            && w.regattaOceanMesh.geometry.attributes && w.regattaOceanMesh.geometry.attributes.position) {
            const pAttr = w.regattaOceanMesh.geometry.attributes.position;
            if (typeof pAttr.getX === 'function' && typeof pAttr.setZ === 'function') {
                const ox = w.regattaOceanMesh.position.x;
                const oz = w.regattaOceanMesh.position.z;
                for (let vi = 0; vi < pAttr.count; vi += 1) {
                    const lx = pAttr.getX(vi);
                    const ly = pAttr.getY(vi);
                    const wx = ox + lx;
                    const wz = oz - ly;
                    const h = safeSampleOceanWaveHeight(wx, wz, w.simTime, { amplitude: w.regattaWaveAmp });
                    pAttr.setZ(vi, h);
                }
                pAttr.needsUpdate = true;
            }
        }

        // 1. Update all platforms (moving, crumbling, vanishing, bounce, truth_lane)
        for (let i = 0; i < w.platforms.length; i += 1) {
            const p = w.platforms[i];
            p.prevX = p.x;
            p.prevY = p.y;
            p.prevZ = p.z;

            if (p.type === 'moving') {
                const off = Math.sin(w.simTime * (Number(p.def.speed) || 1.5) + (Number(p.def.phase) || 0)) * (Number(p.def.amp) || 2.5);
                if (p.def.axis === 'y') p.y = p.baseY + off;
                else if (p.def.axis === 'z') p.z = p.baseZ + off;
                else p.x = p.baseX + off;
                p.mesh.position.set(p.x, p.y, p.z);
            } else if (p.type === 'crumbling') {
                if (p.crumbleState === 'shaking') {
                    p.crumbleTimer += dt;
                    const shake = Math.sin(w.simTime * 55) * 0.12;
                    p.mesh.position.set(p.baseX + shake, p.baseY, p.baseZ);
                    if (p.crumbleTimer >= CRUMBLE_DROP_SEC) {
                        p.crumbleState = 'dropped';
                        p.crumbleTimer = 0;
                        p.solid = false;
                        p.mesh.visible = false;
                    }
                } else if (p.crumbleState === 'dropped') {
                    p.crumbleTimer += dt;
                    if (p.crumbleTimer >= CRUMBLE_RESPAWN_SEC) {
                        p.crumbleState = 'idle';
                        p.crumbleTimer = 0;
                        p.solid = true;
                        p.mesh.visible = true;
                        p.mesh.position.set(p.baseX, p.baseY, p.baseZ);
                    }
                }
            } else if (p.type === 'truth_lane') {
                if (!p.locked && p.crumbleState === 'shaking') {
                    p.crumbleTimer += dt;
                    const shake = Math.sin(w.simTime * 68) * 0.14;
                    p.mesh.position.set(p.baseX + shake, p.baseY, p.baseZ);
                    if (p.crumbleTimer >= TRUTH_WRONG_CRUMBLE_SEC) {
                        p.crumbleState = 'dropped';
                        p.crumbleTimer = 0;
                        p.solid = false;
                        p.mesh.visible = false;
                    }
                } else if (p.crumbleState === 'dropped') {
                    p.crumbleTimer += dt;
                    if (p.crumbleTimer >= 2.2) {
                        p.crumbleState = 'idle';
                        p.crumbleTimer = 0;
                        p.solid = true;
                        p.mesh.visible = true;
                        p.mesh.position.set(p.baseX, p.baseY, p.baseZ);
                    }
                }
            } else if (p.type === 'vanishing') {
                const cycle = Number(p.def.cycleSec || p.def.period) || 3.4;
                const onSec = Number(p.def.onSec) || Math.max(1.4, cycle * 0.62);
                const t = (w.simTime + (Number(p.def.phase) || 0)) % cycle;
                const isOn = t < onSec;
                p.solid = isOn;
                p.mesh.visible = isOn;
                p.vanishWarning = isOn && (onSec - t) < 0.7;
                if (p.mesh.material) {
                    p.mesh.material.opacity = p.vanishWarning ? (0.45 + Math.abs(Math.sin(w.simTime * 22)) * 0.5) : 1;
                }
            } else if (p.type === 'bounce' && p.bounceAnim > 0) {
                p.bounceAnim = Math.max(0, p.bounceAnim - dt * 4);
                p.mesh.scale.set(1 + p.bounceAnim * 0.14, 1 - p.bounceAnim * 0.25, 1 + p.bounceAnim * 0.14);
            }
        }

        // Carry player cleanly with standing moving platform delta BEFORE player motion
        if (w.grounded && w.standingPlatform && w.standingPlatform.solid) {
            const sp = w.standingPlatform;
            const dx = sp.x - sp.prevX;
            const dy = sp.y - sp.prevY;
            const dz = sp.z - sp.prevZ;
            w.playerGroup.position.x += dx;
            w.playerGroup.position.y += dy;
            w.playerGroup.position.z += dz;
        }

        // 2. Player horizontal movement + Air-Dash (or Sailboat Steering & Wind-Gust Boost)
        const pos = w.playerGroup.position;
        const prevY = pos.y;
        const isSailRegatta = w.summitFormat === 'sail-regatta';

        if (w.dashTimer > 0) {
            w.dashTimer = Math.max(0, w.dashTimer - dt);
            const dashSpd = isSailRegatta ? 18.2 : DASH_SPEED;
            w.vel.x = w.dashDirX * dashSpd;
            w.vel.z = w.dashDirZ * dashSpd;
        } else {
            const rawInX = this.getMoveInputX();
            const rawInZ = this.getMoveInputZ();
            let inX = rawInX;
            let inZ = rawInZ;
            if (this.cameraRig && typeof this.cameraRig.getCameraRelativeMove === 'function' && Math.abs(this.cameraRig.state.azimuth) > 0.01) {
                const mv = this.cameraRig.getCameraRelativeMove(rawInX, rawInZ);
                inX = mv.x;
                inZ = mv.z;
            }
            const mag = Math.hypot(inX, inZ);
            const sailBoost = (isSailRegatta && w.windBoostTimer > 0) ? 1.48 : 1.0;
            const speed = isSailRegatta
                ? (11.2 * sailBoost)
                : (rs.maskDebuffActive ? MASK_DEBUFF_MOVE_SPEED : BASE_MOVE_SPEED);
            if (mag > 0.05) {
                const nx = inX / Math.max(1, mag);
                const nz = inZ / Math.max(1, mag);
                if (isSailRegatta) {
                    w.vel.x += (nx * speed - w.vel.x) * Math.min(1, dt * 4.5);
                    w.vel.z += (nz * speed - w.vel.z) * Math.min(1, dt * 4.5);
                } else {
                    w.vel.x = nx * speed;
                    w.vel.z = nz * speed;
                }
                w.facingYaw = Math.atan2(nx, nz);
                w.playerGroup.rotation.y = w.facingYaw;
            } else {
                const drag = isSailRegatta ? 2.4 : 14;
                w.vel.x *= Math.max(0, 1 - dt * drag);
                w.vel.z *= Math.max(0, 1 - dt * drag);
            }
        }

        // Alpine Wind Gust Corridors (gentle lateral breeze in Sky Ridge Run)
        if (w.windZones && w.windZones.length > 0) {
            for (let i = 0; i < w.windZones.length; i += 1) {
                const wz = w.windZones[i];
                for (let si = 0; si < wz.streaks.length; si += 1) {
                    const st = wz.streaks[si];
                    const dir = wz.forceX >= 0 ? 1 : -1;
                    st.position.x += dir * dt * 4.5;
                    if (st.position.x > wz.w * 0.45) st.position.x = -wz.w * 0.45;
                    if (st.position.x < -wz.w * 0.45) st.position.x = wz.w * 0.45;
                }
                if (Math.abs(pos.x - wz.x) <= wz.w * 0.5 && Math.abs(pos.z - wz.z) <= wz.d * 0.5 && Math.abs(pos.y - wz.y) < 3.2) {
                    pos.x += wz.forceX * dt;
                    pos.z += wz.forceZ * dt;
                    if (!wz.warned) {
                        wz.warned = true;
                        this.showToast('🌬️ Alpine Wind Gust — lean into the breeze!', 1.8);
                    }
                }
            }
        }

        // Coyote time & buffered jump
        if (w.grounded) {
            w.coyoteTimer = COYOTE_TIME_SEC;
        } else {
            w.coyoteTimer = Math.max(0, w.coyoteTimer - dt);
        }
        this.tryConsumeJump();

        // Gravity & integration
        w.vel.y += GRAVITY * dt;
        pos.x += w.vel.x * dt;
        pos.y += w.vel.y * dt;
        pos.z += w.vel.z * dt;

        // 3. Landing: Live Rolling Ocean Surface (Sailboat Regatta) vs Platform Collisions
        let landedPlatform = null;
        let highestSupportY = -999;

        if (isSailRegatta) {
            const waterBaseY = Number.isFinite(Number(w.act && w.act.waterBaseY)) ? Number(w.act.waterBaseY) : 0.5;
            // Sheltered harbor mooring near (0,0) eases smoothly into live open-bay swells
            const bayFactor = Math.min(1, Math.hypot(pos.x, pos.z) / 8.0);
            const waveH = safeSampleOceanWaveHeight(pos.x, pos.z, w.simTime, { amplitude: w.regattaWaveAmp }) * bayFactor;
            const waterY = waterBaseY + waveH;
            highestSupportY = waterY;

            // Keep sailboat inside wide coastal bay bounds
            pos.x = clamp(pos.x, -46, 46);
            pos.z = clamp(pos.z, -120, 14);

            if (pos.y <= waterY + 0.04 && w.vel.y <= 0) {
                pos.y = waterY;
                w.vel.y = 0;
                w.grounded = true;
                w.standingPlatform = null;
                w.coyoteTimer = COYOTE_TIME_SEC;
                this.tryConsumeJump();
            } else {
                w.grounded = false;
                w.standingPlatform = null;
            }

            // Authentic wave pitch/roll + fluttering sail on boat mesh
            if (w.sailboatGroup) {
                const waveFwd = safeSampleOceanWaveHeight(pos.x, pos.z - 1.2, w.simTime, { amplitude: w.regattaWaveAmp }) * bayFactor;
                const waveSide = safeSampleOceanWaveHeight(pos.x + 1.2, pos.z, w.simTime, { amplitude: w.regattaWaveAmp }) * bayFactor;
                w.sailboatGroup.rotation.x = clamp((waveFwd - waveH) * 0.45, -0.18, 0.18);
                w.sailboatGroup.rotation.z = clamp((waveH - waveSide) * 0.45, -0.22, 0.22);
                if (w.sailboatMainSail) {
                    const boostFlutter = (w.dashTimer > 0 || w.windBoostTimer > 0) ? 0.22 : 0.08;
                    w.sailboatMainSail.rotation.y = Math.PI * 0.42 + Math.sin(w.simTime * 5.2) * boostFlutter;
                }
            }
        } else {
            for (let i = 0; i < w.platforms.length; i += 1) {
                const p = w.platforms[i];
                if (!p.solid) continue;
                const halfW = p.w * 0.5 + PLAYER_RADIUS * 0.72;
                const halfD = p.d * 0.5 + PLAYER_RADIUS * 0.72;
                if (Math.abs(pos.x - p.x) <= halfW && Math.abs(pos.z - p.z) <= halfD) {
                    const topY = p.y + p.h * 0.5;
                    if (topY <= pos.y + 0.35 && topY > highestSupportY) {
                        highestSupportY = topY;
                    }
                    if (w.vel.y <= 0 && prevY >= topY - 0.45 && pos.y <= topY + 0.14) {
                        if (!landedPlatform || topY > (landedPlatform.y + landedPlatform.h * 0.5)) {
                            landedPlatform = p;
                        }
                    }
                }
            }

            if (landedPlatform) {
                const topY = landedPlatform.y + landedPlatform.h * 0.5;
                pos.y = topY;
                w.vel.y = 0;
                w.grounded = true;
                w.standingPlatform = landedPlatform;
                w.coyoteTimer = COYOTE_TIME_SEC;

                // Trigger platform-specific effects on touchdown
                if (landedPlatform.type === 'bounce') {
                    const launchVy = Number(landedPlatform.def.launchVy || landedPlatform.def.bounceVy) || 18.0;
                    w.vel.y = launchVy;
                    w.grounded = false;
                    w.standingPlatform = null;
                    landedPlatform.bounceAnim = 1;
                    if (this.audio) this.audio.playBounce();
                    if (landedPlatform.def.isAnchorPad) {
                        this.showToast('⚓ Anchor Pad Launch — Steady Light holds firm!', 1.8);
                    }
                } else if (landedPlatform.type === 'crumbling' && landedPlatform.crumbleState === 'idle') {
                    landedPlatform.crumbleState = 'shaking';
                    landedPlatform.crumbleTimer = 0;
                } else if (landedPlatform.type === 'truth_lane') {
                    if (landedPlatform.isTruth) {
                        if (!landedPlatform.locked) {
                            landedPlatform.locked = true;
                            rs.combo += 1;
                            if (landedPlatform.mesh.material && landedPlatform.mesh.material.color) {
                                landedPlatform.mesh.material.color.setHex(0x10B981);
                            }
                            if (this.audio) this.audio.playChime();
                            this.showToast(`✨ Truth Bridge Locked! (x${rs.combo} Combo)`, 1.8);
                        }
                    } else if (landedPlatform.crumbleState === 'idle') {
                        landedPlatform.crumbleState = 'shaking';
                        landedPlatform.crumbleTimer = 0;
                        if (landedPlatform.mesh.material && landedPlatform.mesh.material.color) {
                            landedPlatform.mesh.material.color.setHex(0xEF4444);
                        }
                        if (this.audio) this.audio.playMaskHit();
                    }
                }
                // Instant jump-buffer execution upon touchdown
                this.tryConsumeJump();
            } else {
                w.grounded = false;
                w.standingPlatform = null;
            }
        }

        // Update drop-shadow blob directly under avatar feet
        if (w.shadowBlob) {
            if (highestSupportY > -500) {
                w.shadowBlob.visible = true;
                w.shadowBlob.position.set(pos.x, highestSupportY + 0.04, pos.z);
                const heightDiff = Math.max(0, pos.y - highestSupportY);
                const sc = clamp(1 - heightDiff * 0.08, 0.35, 1.0);
                w.shadowBlob.scale.set(sc, sc, 1);
            } else {
                w.shadowBlob.visible = false;
            }
        }

        // 4. Sweeper beams (rotating knockback hazards)
        for (let i = 0; i < w.sweepers.length; i += 1) {
            const sw = w.sweepers[i];
            sw.angle += sw.speed * dt;
            sw.pivot.rotation.y = sw.angle;
            if (w.invulnTimer <= 0 && Math.abs((pos.y + 0.7) - sw.y) < 0.85) {
                const cosA = Math.cos(-sw.angle);
                const sinA = Math.sin(-sw.angle);
                const relX = pos.x - sw.x;
                const relZ = pos.z - sw.z;
                const localX = relX * cosA - relZ * sinA;
                const localZ = relX * sinA + relZ * cosA;
                if (Math.abs(localX) <= sw.halfLen + PLAYER_RADIUS * 0.5 && Math.abs(localZ) <= sw.radius + PLAYER_RADIUS) {
                    w.invulnTimer = SWEEPER_INVULN_SEC;
                    const pushDir = localZ >= 0 ? 1 : -1;
                    pos.z += pushDir * 1.45;
                    w.vel.y = Math.max(w.vel.y, 5.5);
                    if (this.audio) this.audio.playMaskHit();
                    this.showToast('💥 Sweeper hit — jump over the beam!', 1.6);
                }
            }
        }

        // 5. Spotlight debuff zones (Pre-Session Act 3 Fit-In Mask) & Clear Pads
        for (let i = 0; i < w.spotlights.length; i += 1) {
            const sp = w.spotlights[i];
            const off = Math.sin(w.simTime * sp.speed + sp.phase) * sp.amp;
            if (sp.axis === 'z') sp.z = sp.baseZ + off;
            else sp.x = sp.baseX + off;
            sp.mesh.position.set(sp.x, sp.y + 2.5, sp.z);
            const distXZ = Math.hypot(pos.x - sp.x, pos.z - sp.z);
            if (distXZ <= sp.radius && Math.abs(pos.y - sp.y) < 2.2) {
                if (!rs.maskDebuffActive) {
                    rs.maskDebuffActive = true;
                    if (w.maskRing) w.maskRing.visible = true;
                    if (this.audio) this.audio.playMaskHit();
                    this.showToast('🎭 Fit-In Mask snapped on! Air-Dash a green Drop-the-Mask pad!', 2.5);
                }
            }
        }

        for (let i = 0; i < w.clearPads.length; i += 1) {
            const cp = w.clearPads[i];
            if (Math.abs(pos.x - cp.x) <= cp.w * 0.5 + 0.5 && Math.abs(pos.z - cp.z) <= cp.d * 0.5 + 0.5 && Math.abs(pos.y - cp.y) < 1.8) {
                if (rs.maskDebuffActive) {
                    rs.maskDebuffActive = false;
                    if (w.maskRing) w.maskRing.visible = false;
                    if (this.audio) this.audio.playChime();
                    this.showToast('✨ Mask Dropped — full jump restored!', 1.8);
                }
            }
        }

        // 6. Collectibles (Hype Orbs, Shatter Orbs, Living Flame Fountain, Seekers)
        for (let i = 0; i < w.collectibles.length; i += 1) {
            const c = w.collectibles[i];
            if (c.collected) continue;
            c.mesh.rotation.y += dt * 2.2;
            const dist = Math.hypot(pos.x - c.x, pos.y + 0.7 - c.y, pos.z - c.z);
            if (dist < 1.35) {
                c.collected = true;
                c.mesh.visible = false;
                const kind = c.def.orbKind || 'hype';
                if (kind === 'hype') {
                    const cat = String(c.def.orbCategory || 'hype');
                    if (rs.lastOrbCategory === cat) {
                        if (this.audio) this.audio.playMaskHit();
                        this.showToast(`🪣 Same ${c.def.label} again — bucket didn’t refill!`, 2.2);
                    } else {
                        rs.lastOrbCategory = cat;
                        rs.bucketSurgeCount += 1;
                        rs.bucketLevel = Math.min(100, rs.bucketLevel + 35);
                        rs.bucketLeakRate = Math.min(28, rs.bucketLeakRate + 4.5);
                        if (this.audio) this.audio.playChime();
                        this.showToast(`⚡ ${c.def.label} surge! Bucket leaks faster now...`, 2.2);
                    }
                } else if (kind === 'shatter') {
                    if (this.audio) this.audio.playMaskHit();
                    this.showToast('💨 Hype orb shattered — keep heading to the Living Flame!', 2.0);
                } else if (kind === 'fountain_seal') {
                    rs.steadyLightSealed = true;
                    rs.bucketLevel = 100;
                    if (this.audio) this.audio.playWin();
                    this.showToast('🔥 Steady Light Sealed — your bucket never leaks again!', 2.6);
                } else if (kind === 'seeker') {
                    rs.seekersRescued += 1;
                    this.spawnGoldenSeekerBridge(c);
                    if (this.audio) this.audio.playChime();
                    const req = (w.act && w.act.seekersRequired) || 4;
                    this.showToast(`🏮 Seeker ${rs.seekersRescued}/${req} guided! Golden bridge lit to Welcome Table!`, 2.4);
                }
            }
        }

        // 7. Hidden Ember Sprite
        if (w.hiddenSprite && !w.hiddenSprite.collected) {
            w.hiddenSprite.mesh.rotation.y += dt * 2.8;
            const hs = w.hiddenSprite;
            if (Math.hypot(pos.x - hs.x, pos.y + 0.7 - hs.y, pos.z - hs.z) < 1.45) {
                hs.collected = true;
                hs.mesh.visible = false;
                rs.spriteFound = true;
                if (this.audio) this.audio.playWin();
                this.showToast('✨ Hidden Ember Sprite Found!', 2.6);
                this.updateHudDynamic();
            }
        }

        // 8. Checkpoints & Act Transitions
        for (let i = 0; i < w.checkpoints.length; i += 1) {
            const cp = w.checkpoints[i];
            if (cp.triggered) continue;
            if (Math.hypot(pos.x - cp.x, pos.z - cp.z) <= cp.radius && Math.abs(pos.y - cp.y) < 2.2) {
                cp.triggered = true;
                this.reportLayeredGoal('cp-' + (cp.def && cp.def.id ? cp.def.id : i), cp.x, cp.y, cp.z);
                rs.checkpointsReached = Math.min(rs.totalCheckpoints || checkpoints.length, (Number(rs.checkpointsReached) || 0) + 1);
                w.respawnPos.set(cp.x, cp.y + 0.6, cp.z);
                if (this.audio) this.audio.playChime();
                if (cp.actFinish && rs.actNum < this.course.acts.length) {
                    const nextAct = rs.actNum + 1;
                    this.notifyActCheckpoint(nextAct);
                    this.loadAct(nextAct);
                    this.renderHudStatic();
                    this.updateHudDynamic();
                    const nextActObj = this.world && this.world.act;
                    if (nextActObj) {
                        this.showToast(`Act ${nextAct}/${this.course.acts.length} · ${nextActObj.title}: ${nextActObj.cue || ''}`, 3.6);
                    }
                    return;
                }
                this.updateHudDynamic();
                this.showToast(`🚩 Checkpoint Saved (${cp.def.label || `${rs.checkpointsReached}/${rs.totalCheckpoints}`})`, 1.8);
                if (this.raceState && this.raceState.active && this.raceState.status === 'racing') {
                    this.sendRaceCheckpointHit();
                } else {
                    this.openStepPrompt({
                        id: 'cp-' + (cp.def && cp.def.id ? cp.def.id : i),
                        icon: '🚩',
                        title: (cp.def && cp.def.label) ? cp.def.label : `Checkpoint ${rs.checkpointsReached}`,
                        stepLabel: `${rs.checkpointsReached}/${rs.totalCheckpoints}`
                    });
                }
            }
        }

        // 8B. Harbor Wave Regatta — Coastal Buoy Gates, Golden Wind Rings & Reef/Log Hazards
        if (w.buoyGates && w.buoyGates.length > 0) {
            for (let i = 0; i < w.buoyGates.length; i += 1) {
                const bg = w.buoyGates[i];
                const bob = safeSampleOceanWaveHeight(bg.x, bg.z, w.simTime, { amplitude: w.regattaWaveAmp });
                bg.group.position.y = bg.y + bob;
                if (!bg.passed && Math.hypot(pos.x - bg.x, pos.z - bg.z) <= bg.radius) {
                    bg.passed = true;
                    this.reportLayeredGoal('buoy-' + (bg.id || i), bg.x, bg.y, bg.z);
                    rs.buoyGatesPassed += 1;
                    if (bg.ribbonMat && bg.ribbonMat.color && typeof bg.ribbonMat.color.setHex === 'function') {
                        bg.ribbonMat.color.setHex(0x22C55E);
                    }
                    if (this.audio) this.audio.playChime();
                    this.showToast(`⛵ Buoy Gate ${rs.buoyGatesPassed}/${w.buoyGates.length} Cleared!`, 1.8);
                    this.updateHudDynamic();
                    if (this.raceState && this.raceState.active && this.raceState.status === 'racing') {
                        this.sendRaceCheckpointHit();
                    } else {
                        this.openStepPrompt({
                            id: 'buoy-' + (bg.id || i),
                            icon: '⛵',
                            title: bg.label || `Buoy Gate ${rs.buoyGatesPassed}`,
                            stepLabel: `${rs.buoyGatesPassed}/${w.buoyGates.length}`
                        });
                    }
                }
            }
        }
        if (w.windRings && w.windRings.length > 0) {
            for (let i = 0; i < w.windRings.length; i += 1) {
                const wr = w.windRings[i];
                wr.mesh.rotation.z += dt * 1.8;
                if (wr.cooldown > 0) wr.cooldown = Math.max(0, wr.cooldown - dt);
                if (wr.cooldown <= 0 && Math.hypot(pos.x - wr.x, pos.z - wr.z) <= wr.radius) {
                    wr.cooldown = 3.0;
                    w.windBoostTimer = 1.8;
                    if (this.audio) this.audio.playDash();
                    this.showToast('💨 Golden Wind Ring — Sail Surge!', 1.6);
                }
            }
        }
        if (w.reefHazards && w.reefHazards.length > 0) {
            for (let i = 0; i < w.reefHazards.length; i += 1) {
                const rh = w.reefHazards[i];
                if (rh.kind === 'whirlpool') {
                    rh.mesh.rotation.z += dt * 2.8;
                }
                const dist = Math.hypot(pos.x - rh.x, pos.z - rh.z);
                if (w.invulnTimer <= 0 && dist <= rh.radius + 0.55 && pos.y < rh.y + rh.hopClearY) {
                    w.invulnTimer = 0.9;
                    rs.fallsCount += 1;
                    w.vel.x *= -0.35;
                    w.vel.z *= -0.35;
                    if (this.audio) this.audio.playMaskHit();
                    this.showToast(rh.kind === 'log' ? '🪵 Drift log bump — tap WAVE-HOP to leap over!' : '🌊 Reef bump — steer clear or Wave-Hop!', 1.8);
                    this.updateHudDynamic();
                }
            }
        }

        // 8C. Starlight Courtyard — Open-Map 3 Sky Lantern Switches (Any Order) -> Raises Spire Skybridge!
        if (w.lanternSwitches && w.lanternSwitches.length > 0) {
            for (let i = 0; i < w.lanternSwitches.length; i += 1) {
                const sw = w.lanternSwitches[i];
                sw.globe.rotation.y += dt * (sw.lit ? 3.2 : 1.2);
                if (!sw.lit && Math.hypot(pos.x - sw.x, pos.z - sw.z) <= sw.radius && Math.abs(pos.y - sw.y) < 2.4) {
                    this.activateLanternSwitch(sw);
                    if (this.raceState && this.raceState.active && this.raceState.status === 'racing') {
                        this.sendRaceCheckpointHit();
                    } else {
                        this.openStepPrompt({
                            id: 'lantern-' + (sw.id || i),
                            icon: '🏮',
                            title: sw.label || 'Sky Lantern Lit',
                            stepLabel: `${rs.lanternsLit}/${w.lanternSwitches.length}`
                        });
                    }
                }
            }
        }

        // 9. Pre-Session Act 4 Big Question Sky-Pads (Finish trigger)
        for (let i = 0; i < w.questionPads.length; i += 1) {
            const qp = w.questionPads[i];
            if (Math.abs(pos.x - qp.x) <= qp.w * 0.5 + 0.3 && Math.abs(pos.z - qp.z) <= qp.d * 0.5 + 0.3 && Math.abs(pos.y - qp.y) < 1.4) {
                rs.chosenQuestionKey = qp.questionKey;
                this.completeCourse();
                return;
            }
        }

        // 10. Goal Table / Summit Finish Beacon / Harbor Lighthouse Arch / Golden Spire Beacon
        if (w.goalTable) {
            const gt = w.goalTable;
            const dist = Math.hypot(pos.x - gt.x, pos.z - gt.z);
            const finishRad = isSailRegatta ? Math.max(gt.radius, 4.4) : gt.radius;
            if (dist <= finishRad && Math.abs(pos.y - gt.y) < 2.6) {
                const needsLanterns = w.lanternSwitches && w.lanternSwitches.length > 0 && rs.lanternsLit < w.lanternSwitches.length;
                const needsBuoys = w.buoyGates && w.buoyGates.length > 0 && rs.buoyGatesPassed < w.buoyGates.length;
                if (needsLanterns) {
                    this.showToast(`🏮 Light all ${w.lanternSwitches.length} Sky Lanterns first (${rs.lanternsLit}/${w.lanternSwitches.length})!`, 2.0);
                } else if (needsBuoys) {
                    this.showToast(`⛵ Sail through all ${w.buoyGates.length} Buoy Gates first (${rs.buoyGatesPassed}/${w.buoyGates.length})!`, 2.0);
                } else if (rs.seekersRescued >= gt.seekersRequired) {
                    this.completeCourse();
                    return;
                }
            }
        }

        // 11. Fall detection (Sailboat Regatta stays safely afloat on live waves — zero void falls!)
        const fallY = Number(w.act && w.act.fallY) || -10;
        if (!isSailRegatta && pos.y < fallY) {
            this.respawnAtCheckpoint(true, 'Respawned at last checkpoint');
        }

        // 12. Smooth angled follow-camera with portrait compensation + zoomScale (zero per-frame allocations)
        if (this.horizonHandle && typeof this.horizonHandle.update === 'function') {
            this.horizonHandle.update(this.world ? this.world.simTime : 0, Boolean(this._rtSkyIsNight));
        }
        if (this.storybookHandle && typeof this.storybookHandle.update === 'function') {
            const simT = this.world ? this.world.simTime : 0;
            if (Number(this.storybookHandle.version) >= 225) {
                this.storybookHandle.update(dt, simT);
            } else {
                this.storybookHandle.update(simT, dt);
            }
        }
        if (this.liveRoomSync) {
            this.liveRoomSync.syncPeerMeshes(dt);
            this.liveRoomSync.updateBeacons(this.world ? this.world.simTime : 0);
        }
        this.syncRemoteRacers(dt);
        if (this.raceState && this.raceState.active && this.raceState.status === 'racing') {
            this.maybeSendRacePos();
        }
        this.applyFollowCamera(dt, false);

        // Throttled live HUD update (~15 Hz for crisp tenths-of-second timer)
        rs.hudAccum += dt;
        if (rs.hudAccum >= 0.065) {
            rs.hudAccum = 0;
            this.updateHudDynamic();
        }
    },

    activateLanternSwitch(sw) {
        if (!sw || sw.lit || !this.world || !this.runState) return false;
        sw.lit = true;
        this.reportLayeredGoal('lantern-' + (sw.id || 'sw'), sw.x, sw.y, sw.z);
        this.runState.lanternsLit = Math.min(
            this.world.lanternSwitches.length,
            (Number(this.runState.lanternsLit) || 0) + 1
        );
        if (sw.lanternMat && sw.lanternMat.color && typeof sw.lanternMat.color.setHex === 'function') {
            sw.lanternMat.color.setHex(0xFDE047);
            sw.lanternMat.emissiveIntensity = 0.95;
        }
        // Beam golden light toward central Starlight Fountain
        if (this.scene) {
            const dist = Math.max(2, Math.hypot(sw.x, sw.z));
            const beam = new THREE.Mesh(
                new THREE.BoxGeometry(0.28, 0.28, dist),
                new THREE.MeshBasicMaterial({ color: 0xFDE047, transparent: true, opacity: 0.72 })
            );
            beam.position.set(sw.x * 0.5, sw.y + 1.5, sw.z * 0.5);
            beam.rotation.y = Math.atan2(sw.x, sw.z);
            this.scene.add(beam);
        }
        if (this.audio) this.audio.playChime();
        const total = this.world.lanternSwitches.length;
        if (this.runState.lanternsLit >= total) {
            // Raise the Starlight Spire Skybridge!
            for (let i = 0; i < this.world.platforms.length; i += 1) {
                const p = this.world.platforms[i];
                if (p.isSpireBridge) {
                    p.solid = true;
                    p.mesh.visible = true;
                }
            }
            if (this.audio) this.audio.playWin();
            this.showToast(`✨ All ${total}/${total} Sky Lanterns Lit — Starlight Spire Skybridge Raised!`, 3.0);
        } else {
            this.showToast(`🏮 ${sw.label || 'Sky Lantern'} Lit (${this.runState.lanternsLit}/${total})!`, 2.2);
        }
        this.updateHudDynamic();
        return true;
    },

    spawnGoldenSeekerBridge(seekerCollectible) {
        if (!this.scene || !this.world || !seekerCollectible || !seekerCollectible.def || !seekerCollectible.def.bridgeTo) return;
        const fromX = seekerCollectible.x;
        const fromY = seekerCollectible.y - 1.1;
        const fromZ = seekerCollectible.z;
        const to = seekerCollectible.def.bridgeTo;
        const midX = (fromX + to.x) * 0.5;
        const midY = (fromY + to.y) * 0.5;
        const midZ = (fromZ + to.z) * 0.5;
        const len = Math.max(2, Math.hypot(fromX - to.x, fromZ - to.z));
        const mat = new THREE.MeshStandardMaterial({
            color: 0xFBBF24,
            emissive: 0xF59E0B,
            emissiveIntensity: 0.65
        });
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, len), mat);
        bridge.position.set(midX, midY, midZ);
        bridge.rotation.y = Math.atan2(fromX - to.x, fromZ - to.z);
        this.scene.add(bridge);
    },

    notifyActCheckpoint(nextActNum) {
        const rs = this.runState;
        if (!rs || !this.opts || typeof this.opts.onActCheckpoint !== 'function') return;
        try {
            this.opts.onActCheckpoint({
                sessionNumber: this.course.sessionNumber,
                mode: this.course.mode,
                actNum: nextActNum,
                elapsedMs: Math.round(rs.elapsedMs),
                fallsCount: rs.fallsCount,
                spriteFound: Boolean(rs.spriteFound),
                chosenQuestionKey: rs.chosenQuestionKey || null
            });
        } catch (_e) {}
    },

    async handleSaveAndExit() {
        const rs = this.runState;
        if (!rs) {
            this.close();
            return;
        }
        const payload = {
            sessionNumber: this.course.sessionNumber,
            mode: this.course.mode,
            actNum: rs.actNum,
            elapsedMs: Math.round(rs.elapsedMs),
            fallsCount: rs.fallsCount,
            spriteFound: Boolean(rs.spriteFound),
            chosenQuestionKey: rs.chosenQuestionKey || null
        };
        if (this.opts && typeof this.opts.onSaveExit === 'function') {
            try {
                await this.opts.onSaveExit(payload);
            } catch (_e) {}
        } else {
            this.notifyActCheckpoint(rs.actNum);
        }
        this.close();
    },

    async completeCourse() {
        const rs = this.runState;
        if (!rs || rs.phase === 'summary') return;
        rs.phase = 'summary';
        rs.submittingFinish = true;
        if (this.audio) this.audio.playWin();

        const finalElapsedMs = Math.round(rs.elapsedMs);
        if (this.raceState && this.raceState.active) {
            const safeMs = Math.max(8000, finalElapsedMs);
            this._sendSummitWs({
                type: 'racer_finished',
                elapsedMs: safeMs,
                falls: rs.fallsCount,
                zeroFall: rs.fallsCount === 0
            });
            this.raceState.localFinished = true;
            this.raceState.localFinishMs = safeMs;
            this.raceState.localFalls = rs.fallsCount;
            this.renderRacePodiumModal();
            const completeHandler = this.opts && (typeof this.opts.onComplete === 'function'
                ? this.opts.onComplete
                : (typeof this.opts.onFinish === 'function' ? this.opts.onFinish : null));
            if (completeHandler) {
                try {
                    await completeHandler({
                        sessionNumber: this.course.sessionNumber,
                        mode: this.course.mode,
                        actsCleared: this.course.acts.length,
                        elapsedMs: safeMs,
                        fallsCount: rs.fallsCount,
                        spriteFound: Boolean(rs.spriteFound),
                        chosenQuestionKey: rs.chosenQuestionKey || null,
                        liveRace: true
                    });
                } catch (_e) {}
            }
            if (this.runState) this.runState.submittingFinish = false;
            return;
        }
        const localMedal = computeLocalMedal(finalElapsedMs, this.course);
        const fallbackSummary = {
            elapsedMs: finalElapsedMs,
            fallsCount: rs.fallsCount,
            zeroFallCleared: rs.fallsCount === 0,
            spriteFound: Boolean(rs.spriteFound),
            medal: localMedal,
            chosenQuestionKey: rs.chosenQuestionKey || null,
            relicUnlocked: true,
            leaderboard: [],
            callerStanding: null
        };
        rs.summaryData = fallbackSummary;
        this.renderSummaryModal();

        const completeHandler = this.opts && (typeof this.opts.onComplete === 'function'
            ? this.opts.onComplete
            : (typeof this.opts.onFinish === 'function' ? this.opts.onFinish : null));
        if (completeHandler) {
            try {
                const serverData = await completeHandler({
                    sessionNumber: this.course.sessionNumber,
                    mode: this.course.mode,
                    actsCleared: this.course.acts.length,
                    elapsedMs: finalElapsedMs,
                    fallsCount: rs.fallsCount,
                    spriteFound: Boolean(rs.spriteFound),
                    chosenQuestionKey: rs.chosenQuestionKey || null
                });
                if (serverData && typeof serverData === 'object' && this.runState) {
                    const rr = serverData.runResult || {};
                    this.runState.summaryData = {
                        ...fallbackSummary,
                        medal: rr.medal || fallbackSummary.medal,
                        zeroFallCleared: rr.zeroFallCleared !== undefined ? Boolean(rr.zeroFallCleared) : fallbackSummary.zeroFallCleared,
                        relicUnlocked: serverData.relicUnlocked !== undefined ? Boolean(serverData.relicUnlocked) : true,
                        leaderboard: Array.isArray(serverData.leaderboard) ? serverData.leaderboard : [],
                        callerStanding: serverData.callerStanding || null,
                        lifePointsAwarded: Number(serverData.lifePointsAwarded || 0),
                        offlineQueued: Boolean(serverData.offlineQueued)
                    };
                }
            } catch (_e) {}
        }
        if (this.runState) {
            this.runState.submittingFinish = false;
            this.renderSummaryModal();
        }
    },

    renderHudStatic() {
        if (!this.hudEl || !this.course || !this.runState) return;
        const rs = this.runState;
        const totalActs = this.course.acts.length;
        const isSummit = this.course.mode === 'summit' || this.course.mode === 'campaign';
        const isCampaign = this.course.mode === 'campaign';
        const summitFmt = String((this.world && this.world.summitFormat) || (this.course && this.course.summitFormat) || '');
        const isSailRegatta = isSummit && summitFmt === 'sail-regatta';
        const isCourtyard = isSummit && summitFmt === 'courtyard-explorer';
        const isPre = this.course.mode === 'pre';
        const meterIcon = isSummit ? (isSailRegatta ? '⛵' : (isCourtyard ? '🏮' : '🚩')) : (isPre ? '🪣' : '🔥');
        const audioIcon = this.audio && this.audio.muted ? '🔇' : '🔊';
        const titleBadgeText = isCampaign
            ? `${escapeHtml(this.course.icon || '📖')} ${escapeHtml(this.course.title)}`
            : (isSummit
                ? `${escapeHtml(this.course.icon || '⛰️')} ${escapeHtml(this.course.title)}`
                : `Act ${rs.actNum}/${totalActs} · ${escapeHtml(this.course.title)}`);
        const meterInitialText = isSummit
            ? (isSailRegatta
                ? `⛵ Buoys ${Number(rs.buoyGatesPassed) || 0}/${Number(rs.totalBuoyGates) || 6} · Checkpoint ${Number(rs.checkpointsReached) || 0}/${Number(rs.totalCheckpoints) || 5}`
                : (isCourtyard
                    ? `🏮 ${Number(rs.lanternsLit) || 0}/${Number(rs.totalLanterns) || 3} · Checkpoint ${Number(rs.checkpointsReached) || 0}/${Number(rs.totalCheckpoints) || 5}`
                    : `🚩 Checkpoint ${Number(rs.checkpointsReached) || 0}/${Number(rs.totalCheckpoints) || 5}`))
            : `${meterIcon} ${escapeHtml(this.course.meterLabel || 'Flame')} ${Math.round(rs.bucketLevel)}%`;
        const spriteInitialText = isSummit
            ? `✨ ${rs.spriteFound ? '1/1' : '0/1'} Bonus Gem`
            : `✨ ${rs.spriteFound ? '1/1' : '0/1'}`;
        const saveBtnHtml = isSummit
            ? ''
            : '<button type="button" class="kob-icon-btn kob-save-btn" data-kob-action="save-exit" aria-label="Save and Exit">💾 Save &amp; Exit</button>';

        const jumpLabelText = isSailRegatta ? 'HOP' : 'JUMP';
        const dashLabelText = isSailRegatta ? 'GUST' : 'DASH';
        const mc = resolveMobileControls();
        const actionPadHtml = (mc && typeof mc.renderProActionButtonsHtml === 'function')
            ? mc.renderProActionButtonsHtml({
                wrapperClass: 'kob-action-pad kmc-action-arc',
                jumpAttr: 'data-kob-action="jump"',
                dashAttr: 'data-kob-action="dash"',
                jumpClass: 'kob-btn-jump',
                dashClass: 'kob-btn-dash',
                jumpLabel: jumpLabelText,
                dashLabel: dashLabelText,
                dashFillBarAttr: 'data-kob-dash-fill="1"'
            })
            : `<div class="kob-action-pad kmc-action-arc">
                    <button type="button" class="kmc-btn kmc-btn--dash is-ready kob-btn-dash" data-kob-action="dash" aria-label="${dashLabelText}">
                        <svg class="kmc-cooldown-svg" viewBox="0 0 100 100" aria-hidden="true">
                            <circle class="kmc-cooldown-svg__track" cx="50" cy="50" r="45"></circle>
                            <circle class="kmc-cooldown-svg__arc" data-kmc-dash-ring="1" cx="50" cy="50" r="45" stroke-dasharray="282.74" stroke-dashoffset="0"></circle>
                        </svg>
                        <svg class="kmc-icon kmc-icon--dash" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                            <path d="M5 12.5H19.5M3 18.5H24.5M7 24.5H17.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" opacity="0.72"></path>
                            <path d="M18.5 8.5L31 18.5L18.5 28.5L22.2 18.5L18.5 8.5Z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"></path>
                        </svg>
                        <span class="kmc-btn__caption">${dashLabelText}</span>
                        <span class="kmc-sr-bar" aria-hidden="true"><span data-kob-dash-fill="1" style="width:100%"></span></span>
                    </button>
                    <button type="button" class="kmc-btn kmc-btn--jump kob-btn-jump" data-kob-action="jump" aria-label="${jumpLabelText}">
                        <svg class="kmc-icon kmc-icon--jump" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                            <path d="M10.5 17.5L18 9.5L25.5 17.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"></path>
                            <path d="M12.5 24.5L18 18.5L23.5 24.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.82"></path>
                            <path d="M13 28.5H23" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity="0.55"></path>
                        </svg>
                        <span class="kmc-btn__caption">${jumpLabelText}</span>
                    </button>
                </div>`;

        const fallsBadgeInitial = isSailRegatta
            ? (rs.fallsCount === 0 ? '👑 Zero-Bump' : `Bumps: ${rs.fallsCount}`)
            : (rs.fallsCount === 0 ? '👑 Zero-Fall' : `Falls: ${rs.fallsCount}`);

        const showPingChip = Boolean(this.raceState && this.raceState.showPingBadge);
        const pingChipHtml = showPingChip
            ? '<span class="kob-ping-chip" data-kob-ping-chip="1" hidden>-- ms</span>'
            : '';
        const tacticalButtonsHtml = SUMMIT_TACTICAL_CALLOUTS.map((co) => (
            `<button type="button" class="kob-race-cheer-chip k-callout-chip" data-kob-action="race-send-callout" data-kob-callout="${escapeHtml(co)}">${escapeHtml(co)}</button>`
        )).join('');
        const cheerButtonsHtml = SUMMIT_RACE_PRESET_CHEERS.map((ch) => (
            `<button type="button" class="kob-race-cheer-chip" data-kob-action="race-send-cheer" data-kob-cheer="${escapeHtml(ch)}">${escapeHtml(ch)}</button>`
        )).join('');

        this.hudEl.innerHTML = `
            <div class="kob-topbar">
                <div class="kob-topbar__left">
                    <span class="kob-pill kob-pill--act" data-kob-hud-act="1">${titleBadgeText}</span>
                    <span class="kob-pill kob-pill--timer" data-kob-hud-timer="1">⏱️ ${formatSpeedrunMs(rs.elapsedMs)}</span>
                    <span class="kob-pill kob-pill--falls" data-kob-hud-falls="1">${fallsBadgeInitial}</span>
                    <span class="kob-pill kob-pill--meter" data-kob-hud-meter="1">${meterInitialText}</span>
                    <span class="kob-pill kob-pill--sprite" data-kob-hud-sprite="1">${spriteInitialText}</span>
                </div>
                <div class="kob-topbar__right">
                    ${pingChipHtml}
                    ${saveBtnHtml}
                    <button type="button" class="kob-icon-btn" data-kob-action="open-guide" aria-label="Goal &amp; How to Play" title="Goal &amp; How to Play">❓</button>
                    <button type="button" class="kob-icon-btn" data-kob-action="toggle-audio" aria-label="Toggle Sound">${audioIcon}</button>
                    <button type="button" class="kob-icon-btn kob-icon-btn--close" data-kob-action="close" aria-label="Close">✕</button>
                </div>
            </div>
            <div class="kob-race-strip" data-kob-race-strip="1" hidden>
                <span class="kob-race-rank" data-kob-race-rank="1">🏁 Live Race</span>
                <button type="button" class="kob-race-cheers-btn" data-kob-action="race-toggle-cheers" aria-label="Tactical Callouts and Preset Cheers">📣 Cheers</button>
                <button type="button" class="kob-race-cheers-btn" data-kob-action="race-toggle-squad-chat" aria-label="Squad Chat">💬 Squad</button>
            </div>
            <div class="kob-race-cheer-tray" data-kob-race-cheer-tray="1" hidden>
                <div class="k-callout-section">
                    <div class="k-callout-label">⚡ Tactical Callouts</div>
                    <div class="k-callout-row">${tacticalButtonsHtml}</div>
                </div>
                <div class="k-callout-section">
                    <div class="k-callout-label">📣 Preset Cheers</div>
                    <div class="k-callout-row">${cheerButtonsHtml}</div>
                </div>
            </div>
            <div class="k-squad-chat-drawer" data-kob-squad-chat-drawer="1" hidden></div>
            <div class="kob-race-reconnect" data-kob-race-reconnect="1" hidden>Reconnecting…</div>
            <div class="kob-race-countdown" data-kob-race-countdown="1" hidden></div>
            <div class="kbb-zoom-dock kob-zoom-dock kob-zoom-controls" aria-label="Camera &amp; Map Controls">
                <button type="button" class="kbb-zoom-btn" data-kob-action="zoom-out" aria-label="Zoom Out" title="Zoom Out">−</button>
                <button type="button" class="kbb-zoom-btn" data-kob-action="zoom-in" aria-label="Zoom In" title="Zoom In">+</button>
                <button type="button" class="kbb-zoom-btn" data-kob-action="zoom-reset" aria-label="Reset Camera" title="Reset Camera">🔭</button>
                <button type="button" class="kbb-zoom-btn${this.miniMapOpen ? ' is-active' : ''}" data-kob-action="toggle-minimap" aria-label="Toggle Mini-Map" title="Toggle Mini-Map">🗺️</button>
                <span class="k-zoom-badge" data-kob-zoom-badge="1" hidden>100%</span>
            </div>
            <div class="kdb-minimap-wrap kob-minimap-wrap" data-kob-minimap-wrap="1" data-no-orbit="1" ${this.miniMapOpen ? '' : 'hidden'}>
                <canvas class="kdb-minimap-canvas" data-kob-minimap-canvas="1" width="144" height="144" aria-label="Course Mini-Map Radar"></canvas>
            </div>
            <div class="kob-controls">
                <div class="kob-joy-zone kmc-joy-zone" data-kob-joy-zone="1" aria-label="Movement Joystick">
                    <div class="kob-joy-base kmc-joy-pad" data-kob-joy-base="1">
                        <div class="kob-joy-knob kmc-joy-knob" data-kob-joy-knob="1"></div>
                    </div>
                </div>
                ${actionPadHtml}
            </div>
        `;
    },

    updateHudDynamic() {
        if (!this.hudEl || !this.runState || !this.course) return;
        if (this.miniMapOpen) this.renderMiniMap();
        const rs = this.runState;
        const timerEl = this.hudEl.querySelector('[data-kob-hud-timer="1"]');
        if (timerEl) {
            const clockSuffix = (this.course.mode === 'pre' && rs.actNum === 4)
                ? ` · 🕰️ ${Math.ceil(rs.clockHoursLeft)}h`
                : '';
            timerEl.textContent = `⏱️ ${formatSpeedrunMs(rs.elapsedMs)}${clockSuffix}`;
        }
        const summitFmt = String((this.world && this.world.summitFormat) || (this.course && this.course.summitFormat) || '');
        const fallsEl = this.hudEl.querySelector('[data-kob-hud-falls="1"]');
        if (fallsEl) {
            fallsEl.textContent = summitFmt === 'sail-regatta'
                ? (rs.fallsCount === 0 ? '👑 Zero-Bump' : `Bumps: ${rs.fallsCount}`)
                : (rs.fallsCount === 0 ? '👑 Zero-Fall' : `Falls: ${rs.fallsCount}`);
        }
        const meterEl = this.hudEl.querySelector('[data-kob-hud-meter="1"]');
        if (meterEl) {
            if (this.course.mode === 'summit' || this.course.mode === 'campaign') {
                const cpDone = Number(rs.checkpointsReached) || 0;
                const cpTotal = Number(rs.totalCheckpoints) || 5;
                if (summitFmt === 'sail-regatta') {
                    const bgDone = Number(rs.buoyGatesPassed) || 0;
                    const bgTotal = Number(rs.totalBuoyGates) || 6;
                    meterEl.textContent = `⛵ Buoys ${bgDone}/${bgTotal} · Checkpoint ${cpDone}/${cpTotal}`;
                } else if (summitFmt === 'courtyard-explorer') {
                    const ltDone = Number(rs.lanternsLit) || 0;
                    const ltTotal = Number(rs.totalLanterns) || 3;
                    meterEl.textContent = `🏮 ${ltDone}/${ltTotal}${ltDone >= ltTotal ? ' ✨' : ''} · Checkpoint ${cpDone}/${cpTotal}`;
                } else {
                    meterEl.textContent = `🚩 Checkpoint ${cpDone}/${cpTotal}`;
                }
            } else if (this.course.meterType === 'leaking_bucket') {
                const maskTag = rs.maskDebuffActive ? ' · 🎭 Masked' : '';
                meterEl.textContent = `🪣 ${this.course.meterLabel || 'Bucket'} ${Math.round(rs.bucketLevel)}%${maskTag}`;
            } else {
                const seekerTag = (rs.actNum === 4) ? ` · 🏮 ${rs.seekersRescued}/4` : '';
                const sealTag = rs.steadyLightSealed ? 'Sealed 100%' : 'Seek Fountain';
                meterEl.textContent = `🔥 ${this.course.meterLabel || 'Steady Light'}: ${sealTag}${seekerTag}`;
            }
        }
        const spriteEl = this.hudEl.querySelector('[data-kob-hud-sprite="1"]');
        if (spriteEl) {
            spriteEl.textContent = (this.course.mode === 'summit' || this.course.mode === 'campaign')
                ? `✨ ${rs.spriteFound ? '1/1' : '0/1'} Bonus Gem`
                : `✨ ${rs.spriteFound ? '1/1' : '0/1'}`;
        }
        const dashFillEl = this.hudEl.querySelector('[data-kob-dash-fill="1"]');
        if (this.world) {
            const readyRatio = clamp(1 - (this.world.dashCooldown / DASH_COOLDOWN_SEC), 0, 1);
            if (dashFillEl) {
                dashFillEl.style.width = `${Math.round(readyRatio * 100)}%`;
            }
            const mc = resolveMobileControls();
            if (mc && typeof mc.updateDashCooldownRing === 'function') {
                mc.updateDashCooldownRing(this.hudEl, readyRatio);
            }
        }
    },

    renderBriefingModal() {
        if (!this.modalEl || !this.course || !this.runState) return;
        const rs = this.runState;
        const hasResume = Boolean(rs.hasSavedCheckpoint && rs.savedActNum >= 1);
        const totalActs = this.course.acts.length;
        const actPreview = this.course.acts.map((a) => (
            `<li class="kob-act-row"><strong>Act ${a.actNum}: ${escapeHtml(a.title)}</strong> <span>${escapeHtml(a.subtitle)}</span></li>`
        )).join('');

        const isSummit = this.course.mode === 'summit' || this.course.mode === 'campaign';
        const eyebrowText = isSummit
            ? `SUMMIT TRIALS · ${escapeHtml(this.course.modeLabel || '3D OBBY')}`
            : `ALPHA YOUTH SESSION ${Number(this.course.sessionNumber)} · ${escapeHtml(this.course.modeLabel || '')}`;
        const titleIcon = isSummit ? escapeHtml(this.course.icon || '⛰️') : (this.course.mode === 'pre' ? '⚡' : '🔥');

        this.modalEl.hidden = false;
        this.modalEl.innerHTML = `
            <div class="kob-card" role="document">
                <div class="kob-card__eyebrow">${eyebrowText}</div>
                <h2 class="kob-card__title">${titleIcon} ${escapeHtml(this.course.title)}</h2>
                <p class="kob-card__sub">${escapeHtml(this.course.durationLabel)} · Gold ≤ ${formatSpeedrunMs(this.course.goldTargetMs)} · Silver ≤ ${formatSpeedrunMs(this.course.silverTargetMs)}</p>
                <p class="kob-card__body">${escapeHtml(this.course.briefingIntro)}</p>
                <ul class="kob-act-list">${actPreview}</ul>
                <div class="kob-tip-box">🎮 ${escapeHtml(this.course.briefingTip)}</div>
                <div class="kob-note-box">💛 ${escapeHtml(ZERO_PRESSURE_NOTE)}</div>
                <div class="kob-card__actions">
                    ${hasResume
                        ? `<button type="button" class="kob-btn kob-btn--primary" data-kob-action="resume">▶ Resume Act ${rs.savedActNum}/${totalActs}</button>
                           <button type="button" class="kob-btn kob-btn--secondary" data-kob-action="start-fresh">↺ Start Fresh (Act 1)</button>`
                        : `<button type="button" class="kob-btn kob-btn--primary" data-kob-action="start-fresh">▶ Tap to Start Act 1/${totalActs}</button>`}
                    <button type="button" class="kob-btn kob-btn--ghost" data-kob-action="close">← Back to Island</button>
                </div>
            </div>
        `;
    },

    renderSummaryModal() {
        if (!this.modalEl || !this.course || !this.runState) return;
        if (this.course.suppressBuiltInSummary) {
            this.modalEl.hidden = true;
            this.modalEl.innerHTML = '';
            return;
        }
        const rs = this.runState;
        const data = rs.summaryData || {};
        const md = medalDisplay(data.medal || 'bronze');
        const altMode = this.course.mode === 'pre' ? 'after' : 'pre';
        const altLabel = altMode === 'after' ? '🔥 Switch to After-Session: Life to the Full' : '⚡ Switch to Pre-Session: The Leaking Bucket';

        const qList = Array.isArray(this.course.bigQuestions) ? this.course.bigQuestions : [];
        const pickedQ = data.chosenQuestionKey
            ? qList.find((q) => q.key === data.chosenQuestionKey)
            : null;

        const board = Array.isArray(data.leaderboard) ? data.leaderboard : [];
        const boardHtml = board.length > 0
            ? `<ol class="kob-lb-list">${board.slice(0, 15).map((row) => (
                `<li class="kob-lb-row ${row.isSelf ? 'kob-lb-row--self' : ''}">
                    <span class="kob-lb-rank">#${Number(row.rank)}</span>
                    <span class="kob-lb-name">${escapeHtml(row.displayName)}</span>
                    <span class="kob-lb-meta">${row.zeroFallCleared ? '👑 ' : ''}${formatSpeedrunMs(row.bestMs)} · ${Number(row.bestFalls)}f</span>
                </li>`
            )).join('')}</ol>`
            : '<p class="kob-lb-empty">Complete online to view Top 15 Time-Attack Standings.</p>';

        const standing = data.callerStanding;
        const incognitoNoteHtml = standing && standing.isIncognito
            ? `<div class="kob-incognito-note">🔒 ${escapeHtml(standing.note || 'Hidden from public rankings (Incognito ON)')}</div>`
            : '';

        this.modalEl.hidden = false;
        this.modalEl.innerHTML = `
            <div class="kob-card kob-card--summary" role="document">
                <div class="kob-card__eyebrow">TIME-ATTACK FINISH · ${escapeHtml(this.course.title)}</div>
                <h2 class="kob-card__title">${md.icon} ${escapeHtml(md.label)}</h2>
                <div class="kob-stats-grid">
                    <div class="kob-stat"><span>Final Time</span><strong>${formatSpeedrunMs(data.elapsedMs)}</strong></div>
                    <div class="kob-stat"><span>Falls</span><strong>${Number(data.fallsCount || 0)}${data.zeroFallCleared ? ' · 👑 Zero-Fall Crown' : ''}</strong></div>
                    <div class="kob-stat"><span>Hidden Sprite</span><strong>${data.spriteFound ? '✨ Found' : '◯ Missed'}</strong></div>
                </div>
                ${pickedQ
                    ? `<div class="kob-question-box"><strong>💬 Your Big Question Sky-Pad:</strong> ${escapeHtml(pickedQ.label)}</div>`
                    : ''}
                ${data.relicUnlocked
                    ? `<div class="kob-relic-box">🏆 Sanctuary Relic Unlocked: <strong>${escapeHtml(this.course.relicName)}</strong>${data.lifePointsAwarded > 0 ? ` · +${Number(data.lifePointsAwarded)} FOG Life Points` : ''}</div>`
                    : ''}
                <div class="kob-note-box">💛 ${escapeHtml(ZERO_PRESSURE_NOTE)}</div>
                <div class="kob-lb-wrap">
                    <div class="kob-lb-head">🏆 Top 15 Time-Attack Standings</div>
                    ${incognitoNoteHtml}
                    ${boardHtml}
                    <p class="kob-disclaimer">${escapeHtml(PASTORAL_DISCLAIMER)}</p>
                </div>
                <div class="kob-card__actions">
                    <button type="button" class="kob-btn kob-btn--primary" data-kob-action="play-again">↻ Play Again</button>
                    <button type="button" class="kob-btn kob-btn--secondary" data-kob-action="switch-mode" data-kob-next-mode="${altMode}">${escapeHtml(altLabel)}</button>
                    <button type="button" class="kob-btn kob-btn--ghost" data-kob-action="close">← Back to Island</button>
                </div>
            </div>
        `;
    },

    _resolvePlayerPos() {
        const w = this.world;
        if (w && w.playerPos && Number.isFinite(w.playerPos.x)) return w.playerPos;
        if (w && w.pos && Number.isFinite(w.pos.x)) return w.pos;
        if (this.player && this.player.pos && Number.isFinite(this.player.pos.x)) return this.player.pos;
        if (w && w.playerGroup && w.playerGroup.position && Number.isFinite(w.playerGroup.position.x)) return w.playerGroup.position;
        return { x: 0, y: 1, z: 0 };
    },

    applyFollowCamera(dt = 0.016, immediate = false) {
        if (!this.camera) return;
        const w = this.world || {};
        const pos = this._resolvePlayerPos();
        const isSailRegatta = Boolean(w.isSailRegatta || w.summitFormat === 'sail-regatta');
        const vw = (this.canvasHostEl && this.canvasHostEl.clientWidth) || (typeof window !== 'undefined' && window.innerWidth) || 390;
        const vh = Math.max(1, (this.canvasHostEl && this.canvasHostEl.clientHeight) || (typeof window !== 'undefined' && window.innerHeight) || 844);
        const aspect = Math.max(0.38, vw / vh);
        const isPortrait = aspect < 0.85;
        const zScale = clamp(Number(this.cameraZoomScale) || 1.0, 0.60, 1.85);
        this.cameraZoomScale = Math.round(zScale * 100) / 100;
        const portraitDistMult = isPortrait ? Math.min(1.28, 1 + (0.85 - aspect) * 0.68) : 1.0;
        const baseY = isSailRegatta ? 8.2 : (w.summitFormat === 'courtyard-explorer' ? 8.6 : 6.4);
        const baseZ = (isSailRegatta ? 12.6 : (w.summitFormat === 'courtyard-explorer' ? 11.4 : 9.2)) * portraitDistMult;
        const baseRadius = Math.hypot(baseY, baseZ);
        if (this.cameraRig) {
            const rigR = Number(this.cameraRig.state.targetRadius);
            if (this._lastRigTargetRadius !== null && Number.isFinite(rigR) && Math.abs(rigR - this._lastRigTargetRadius) > 0.01 && baseRadius > 0.1) {
                const derivedScale = clamp(Math.round((rigR / baseRadius) * 100) / 100, 0.60, 1.85);
                this.cameraZoomScale = derivedScale;
                this._lastRigTargetRadius = rigR;
            } else {
                const desiredR = clamp(baseRadius * this.cameraZoomScale, this.cameraRig.state.minRadius, this.cameraRig.state.maxRadius);
                this.cameraRig.state.targetRadius = desiredR;
                this._lastRigTargetRadius = desiredR;
                if (immediate) this.cameraRig.state.radius = desiredR;
            }
            if (immediate) {
                this.cameraRig.state.radius = this.cameraRig.state.targetRadius;
                this.cameraRig.state.azimuth = this.cameraRig.state.targetAzimuth;
                this.cameraRig.state.elevation = this.cameraRig.state.targetElevation;
                this.cameraRig.setFollowTarget(pos.x, pos.y, pos.z, true);
            }
            this.cameraRig.update(this.camera, immediate ? 0 : dt, pos);
            return;
        }
        const camOffY = baseY * (0.72 + 0.28 * zScale);
        const camOffZ = baseZ * zScale;
        SCRATCH_CAM_TARGET.set(pos.x, pos.y + camOffY, pos.z + camOffZ);
        if (immediate) {
            this.camera.position.copy(SCRATCH_CAM_TARGET);
        } else {
            SCRATCH_CAM_DESIRED.copy(this.camera.position).lerp(SCRATCH_CAM_TARGET, Math.min(1, dt * 7.5));
            this.camera.position.copy(SCRATCH_CAM_DESIRED);
        }
        SCRATCH_LOOK.set(pos.x, pos.y + 1.25, pos.z - 2.4);
        this.camera.lookAt(SCRATCH_LOOK.x, SCRATCH_LOOK.y, SCRATCH_LOOK.z);
    },

    toggleMiniMap(forceState) {
        this.miniMapOpen = typeof forceState === 'boolean' ? forceState : !this.miniMapOpen;
        if (this.hudEl) {
            const wrap = this.hudEl.querySelector('[data-kob-minimap-wrap="1"]');
            if (wrap) wrap.hidden = !this.miniMapOpen;
            const btn = this.hudEl.querySelector('[data-kob-action="toggle-minimap"]');
            if (btn && btn.classList) btn.classList.toggle('is-active', this.miniMapOpen);
        }
        if (this.miniMapOpen) this.renderMiniMap();
        return this.miniMapOpen;
    },

    renderMiniMap() {
        if (!this.miniMapOpen || !this.hudEl || !this.world) return false;
        const canvas = this.hudEl.querySelector('[data-kob-minimap-canvas="1"]');
        if (!canvas || typeof canvas.getContext !== 'function') return false;
        const ctx = canvas.getContext('2d');
        if (!ctx) return false;
        const w = this.world;
        const pos = this._resolvePlayerPos();
        const cw = canvas.width || 144;
        const ch = canvas.height || 144;
        const getXZ = (item) => {
            if (!item) return null;
            const x = Number.isFinite(item.x) ? item.x : (item.def && Number.isFinite(item.def.x) ? item.def.x : (item.mesh && item.mesh.position ? item.mesh.position.x : NaN));
            const z = Number.isFinite(item.z) ? item.z : (item.def && Number.isFinite(item.def.z) ? item.def.z : (item.mesh && item.mesh.position ? item.mesh.position.z : NaN));
            return (Number.isFinite(x) && Number.isFinite(z)) ? { x, z } : null;
        };
        let minX = pos.x - 16, maxX = pos.x + 16, minZ = pos.z - 16, maxZ = pos.z + 16;
        const expand = (pt) => {
            if (!pt) return;
            if (pt.x < minX) minX = pt.x; if (pt.x > maxX) maxX = pt.x;
            if (pt.z < minZ) minZ = pt.z; if (pt.z > maxZ) maxZ = pt.z;
        };
        const plats = Array.isArray(w.platforms) ? w.platforms : [];
        for (let i = 0; i < plats.length; i += 1) expand(getXZ(plats[i]));
        const cps = Array.isArray(w.checkpoints) ? w.checkpoints : [];
        for (let i = 0; i < cps.length; i += 1) expand(getXZ(cps[i]));
        const buoys = Array.isArray(w.buoyGates) ? w.buoyGates : [];
        for (let i = 0; i < buoys.length; i += 1) expand(getXZ(buoys[i]));
        const lanterns = Array.isArray(w.lanternSwitches) ? w.lanternSwitches : [];
        for (let i = 0; i < lanterns.length; i += 1) expand(getXZ(lanterns[i]));
        if (w.portalPos) expand(getXZ(w.portalPos));
        const pad = 10;
        const spanX = Math.max(24, (maxX - minX) + 12);
        const spanZ = Math.max(24, (maxZ - minZ) + 12);
        const span = Math.max(spanX, spanZ);
        const midX = (minX + maxX) * 0.5;
        const midZ = (minZ + maxZ) * 0.5;
        const toX = (wx) => pad + ((wx - (midX - span * 0.5)) / span) * (cw - pad * 2);
        const toY = (wz) => pad + ((wz - (midZ - span * 0.5)) / span) * (ch - pad * 2);
        ctx.clearRect(0, 0, cw, ch);
        ctx.fillStyle = '#0E4B68';
        ctx.fillRect(0, 0, cw, ch);
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1;
        for (let g = 24; g < cw; g += 24) {
            ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, ch); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(cw, g); ctx.stroke();
        }
        // Course platforms / terrain
        ctx.fillStyle = 'rgba(254, 243, 199, 0.78)';
        for (let i = 0; i < plats.length; i += 1) {
            const p = plats[i];
            const pt = getXZ(p);
            if (!pt) continue;
            const pw = Math.max(3, ((Number(p.w) || 4) / span) * (cw - pad * 2));
            const pd = Math.max(3, ((Number(p.d) || 4) / span) * (ch - pad * 2));
            ctx.fillRect(toX(pt.x) - pw * 0.5, toY(pt.z) - pd * 0.5, pw, pd);
        }
        // Checkpoints & Finish Goal
        for (let i = 0; i < cps.length; i += 1) {
            const cp = cps[i];
            const pt = getXZ(cp);
            if (!pt) continue;
            const isGoal = Boolean(cp.isGoal || (cp.def && cp.def.isGoal));
            ctx.beginPath();
            ctx.arc(toX(pt.x), toY(pt.z), isGoal ? 5.4 : 3.4, 0, Math.PI * 2);
            ctx.fillStyle = cp.reached ? '#10B981' : (isGoal ? '#FACC15' : '#FB923C');
            ctx.fill();
        }
        // Buoy gates & Lantern switches
        for (let i = 0; i < buoys.length; i += 1) {
            const b = buoys[i];
            const pt = getXZ(b);
            if (!pt) continue;
            ctx.beginPath(); ctx.arc(toX(pt.x), toY(pt.z), 3.8, 0, Math.PI * 2);
            ctx.fillStyle = b.passed ? '#22C55E' : '#38BDF8'; ctx.fill();
        }
        for (let i = 0; i < lanterns.length; i += 1) {
            const lt = lanterns[i];
            const pt = getXZ(lt);
            if (!pt) continue;
            ctx.beginPath(); ctx.arc(toX(pt.x), toY(pt.z), 4.0, 0, Math.PI * 2);
            ctx.fillStyle = lt.lit ? '#22C55E' : '#FDE047'; ctx.fill();
        }
        // Finish portal / beacon
        if (w.portalPos) {
            const pt = getXZ(w.portalPos);
            if (pt) {
                ctx.beginPath(); ctx.arc(toX(pt.x), toY(pt.z), 5.4, 0, Math.PI * 2);
                ctx.fillStyle = '#FACC15'; ctx.fill();
                ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.4; ctx.stroke();
            }
        }
        // Live online friends in this trial/chapter
        if (this.liveRoomSync && typeof this.liveRoomSync.drawPeersOnMiniMap === 'function') {
            this.liveRoomSync.drawPeersOnMiniMap(ctx, toX, toY);
        }
        // Live Summit Race opponents (color-coded dots)
        if (this.raceState && this.raceState.remoteRacers && this.raceState.remoteRacers.size > 0) {
            const raceColors = { gold: '#F59E0B', coral: '#FB7185', cyan: '#06B6D4', emerald: '#10B981' };
            for (const r of this.raceState.remoteRacers.values()) {
                if (!r || !Number.isFinite(r.currentX) || !Number.isFinite(r.currentZ)) continue;
                ctx.beginPath();
                ctx.arc(toX(r.currentX), toY(r.currentZ), 4.6, 0, Math.PI * 2);
                ctx.fillStyle = raceColors[r.color] || '#38BDF8';
                ctx.fill();
                ctx.strokeStyle = '#FFFFFF';
                ctx.lineWidth = 1.4;
                ctx.stroke();
            }
        }
        // Live player heading arrow
        const px = toX(pos.x);
        const py = toY(pos.z);
        const yaw = Number(w.facingYaw) || 0;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.PI - yaw);
        ctx.fillStyle = '#EA580C';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(4.5, 5);
        ctx.lineTo(0, 2.5);
        ctx.lineTo(-4.5, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        return true;
    },

    startLiveRoomSync() {
        if (this.liveRoomSync && typeof this.liveRoomSync.dispose === 'function') {
            try { this.liveRoomSync.dispose(); } catch (_e) {}
            this.liveRoomSync = null;
        }
        if (!this.scene || !this.course) return;
        const _mkSync = typeof createLiveRoomSync === 'function'
            ? createLiveRoomSync
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createLiveRoomSync);
        if (typeof _mkSync !== 'function') return;
        const hubKey = this.course.mode === 'campaign' ? 'campaigns' : 'summit_trials';
        const rawSlug = String(this.course.slug || this.course.courseSlug || this.course.id || 'course').toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 32) || 'course';
        const actNum = (this.runState && Number(this.runState.actNum)) || 1;
        const roomKey = `${hubKey}:${rawSlug}:act${actNum}`;
        this.liveRoomSync = _mkSync({
            THREE,
            scene: this.scene,
            hubKey,
            roomKey,
            getPlayerPose: () => {
                const p = this._resolvePlayerPos();
                return { x: p.x, y: p.y, z: p.z, heading: Number(this.world && this.world.facingYaw) || 0 };
            },
            onBeaconsUpdated: (bMap) => this.syncExistingLayeredBeacons(bMap)
        });
        this.liveRoomSync.start();
    },

    syncExistingLayeredBeacons(beaconsMap) {
        if (!this.liveRoomSync || !this.world || !beaconsMap) return;
        const w = this.world;
        const cps = Array.isArray(w.checkpoints) ? w.checkpoints : [];
        for (let i = 0; i < cps.length; i += 1) {
            const cp = cps[i];
            const gid = 'cp-' + (cp.def && cp.def.id ? cp.def.id : i);
            if (beaconsMap[gid]) this.liveRoomSync.applyLayeredBeacon(gid, cp.x, cp.y, cp.z, beaconsMap[gid]);
        }
        const buoys = Array.isArray(w.buoyGates) ? w.buoyGates : [];
        for (let i = 0; i < buoys.length; i += 1) {
            const bg = buoys[i];
            const gid = 'buoy-' + (bg.id || i);
            if (beaconsMap[gid]) this.liveRoomSync.applyLayeredBeacon(gid, bg.x, bg.y, bg.z, beaconsMap[gid]);
        }
        const lts = Array.isArray(w.lanternSwitches) ? w.lanternSwitches : [];
        for (let i = 0; i < lts.length; i += 1) {
            const sw = lts[i];
            const gid = 'lantern-' + (sw.id || 'sw');
            if (beaconsMap[gid]) this.liveRoomSync.applyLayeredBeacon(gid, sw.x, sw.y, sw.z, beaconsMap[gid]);
        }
    },

    reportLayeredGoal(goalId, x, y, z) {
        if (!this.liveRoomSync || !goalId) return;
        this.liveRoomSync.reportGoalCompleted(goalId, x, y, z);
    },

    showZoomFeedback(scale) {
        const badge = this.hudEl && this.hudEl.querySelector('[data-kob-zoom-badge]');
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

    adjustZoom(delta) {
        this.cameraZoomScale = clamp(Math.round(((Number(this.cameraZoomScale) || 1.0) + (Number(delta) || 0)) * 100) / 100, 0.60, 1.85);
        this._lastRigTargetRadius = null;
        this.applyFollowCamera(0.016, true);
        this.showZoomFeedback(this.cameraZoomScale);
        return this.cameraZoomScale;
    },

    resetCameraZoom() {
        this.cameraZoomScale = 1.0;
        this._lastRigTargetRadius = null;
        if (this.cameraRig) {
            this.cameraRig.recenter(this._resolvePlayerPos(), { immediate: true });
        }
        this.applyFollowCamera(0.016, true);
        this.showZoomFeedback(this.cameraZoomScale);
        return this.cameraZoomScale;
    },

    getCameraState() {
        return {
            zoomScale: this.cameraZoomScale,
            fov: this.camera ? this.camera.fov : 58,
            aspect: this.camera ? this.camera.aspect : 1.33,
            position: this.camera && this.camera.position
                ? { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z }
                : null
        };
    },

    getGuideContent() {
        if (this.course && this.course.guide && typeof this.course.guide === 'object') {
            return this.course.guide;
        }
        const summitFmt = String((this.world && this.world.summitFormat) || (this.course && this.course.summitFormat) || '');
        if (summitFmt === 'sail-regatta') {
            return {
                title: `⛵ ${this.course ? this.course.title : 'Harbor Wave Regatta'}`,
                goal: 'Steer your wooden sailboat across live ocean waves, pass through all 6 Coastal Buoy Gates, and cross the Harbor Finish Arch!',
                steps: [
                    'Steer left/right and forward with the left thumbstick (or WASD / Arrow keys).',
                    'Tap HOP (Space) to hop cleanly over sea buoys and rolling wave crests.',
                    'Tap GUST (Shift) for a brisk tailwind speed burst through straightaways!'
                ],
                tip: 'Use − / + / 🔭 (or 2-finger pinch) to zoom out for a panoramic harbor view of upcoming buoy gates.'
            };
        }
        if (summitFmt === 'courtyard-explorer') {
            return {
                title: `🏮 ${this.course ? this.course.title : 'Starlight Courtyard'}`,
                goal: 'Explore the sunlit courtyard rooftops, light all 3 Sky Lantern Switches, and cross the raised skybridge to the Spire Beacon!',
                steps: [
                    'Move with the left thumbstick (or WASD / Arrow keys) and tap JUMP (Space) + DASH (Shift) across rooftop awnings.',
                    'Touch all 3 glowing Sky Lantern pedestals around the courtyard to raise the golden Starlight Skybridge.',
                    'Cross the skybridge to the Beacon to finish your run!'
                ],
                tip: 'Tap − / + / 🔭 or pinch to widen your view across the courtyard terraces.'
            };
        }
        return {
            title: `${(this.course && this.course.icon) || '⛰️'} ${(this.course && this.course.title) || 'Summit Trials'}`,
            goal: (this.course && this.course.goalLabel) || 'Climb through each checkpoint, avoid falls, and reach the Summit Beacon for Bronze, Silver, or Gold!',
            steps: [
                'Move with the left thumbstick (or WASD / Arrow keys).',
                'Tap JUMP (Space) for responsive hops (with coyote time) and DASH (Shift) for an air-dash boost across wider gaps.',
                'Hit glowing Checkpoints along the ascent so respawns stay right with you.'
            ],
            tip: 'Use − / + / 🔭 or 2-finger pinch to zoom in or out anytime.'
        };
    },

    getThemedStepPrompt(meta = {}) {
        const title = String(meta.title || 'Step Reached');
        const icon = String(meta.icon || '💡');
        const stepLabel = String(meta.stepLabel || '');
        const cTitle = String((this.course && (this.course.title || this.course.name)) || 'Summit Journey');
        const isSea = /regatta|sea|harbor|buoy|sail/i.test(cTitle + ' ' + title);
        const isLight = /lantern|courtyard|starlight|light|fire/i.test(cTitle + ' ' + title);
        if (isSea) {
            return {
                id: String(meta.id || 'step'), icon, title, stepLabel,
                themeTag: cTitle,
                question: 'When winds shift on the course, what helps you steer steady?',
                choices: ['Stay calm & adjust', 'Look ahead to the next buoy', 'Encourage the crew']
            };
        }
        if (isLight) {
            return {
                id: String(meta.id || 'step'), icon, title, stepLabel,
                themeTag: cTitle,
                question: 'One more lantern is glowing! What small kindness brightens someone else’s week?',
                choices: ['A warm check-in', 'Honest gratitude', 'Showing up when needed']
            };
        }
        return {
            id: String(meta.id || 'step'), icon, title, stepLabel,
            themeTag: cTitle,
            question: 'Checkpoint secured! What helps you keep climbing when a jump gets tricky?',
            choices: ['Reset & try again', 'Break it into small steps', 'Celebrate progress so far']
        };
    },

    openStepPrompt(meta = {}) {
        if (this.opts && this.opts.disableStepPrompts) return false;
        if (!this.runState || !this.modalEl || this.runState.phase !== 'playing' || this.runState.pausedByGuide || this.disposed) return false;
        const prompt = this.getThemedStepPrompt(meta);
        this._activeStepPrompt = prompt;
        this.runState.pausedByGuide = true;
        if (this.input && this.input.keys) this.input.keys.clear();
        if (this.input) this.input.joyPointerId = null;
        const choicesHtml = prompt.choices.map((label, ci) =>
            `<button type="button" class="k-step-choice" data-kob-action="step-prompt-choice" data-kob-choice-idx="${ci}">${escapeHtml(label)}</button>`
        ).join('');
        this.modalEl.hidden = false;
        this.modalEl.innerHTML = `
            <div class="k-step-backdrop" data-kob-step-modal="1" data-no-orbit="1">
                <div class="k-step-card" role="dialog" aria-modal="true" aria-label="Checkpoint Prompt">
                    <div class="k-step-head">
                        <span class="k-step-eyebrow">${escapeHtml(prompt.icon)} ${escapeHtml(prompt.themeTag)}${prompt.stepLabel ? ' · ' + escapeHtml(prompt.stepLabel) : ''}</span>
                        <h4>${escapeHtml(prompt.title)}</h4>
                    </div>
                    <p class="k-step-question">${escapeHtml(prompt.question)}</p>
                    <div class="k-step-choices">${choicesHtml}</div>
                    <div class="k-step-custom">
                        <input type="text" class="k-step-note-input" data-kob-step-note="1" maxlength="140" placeholder="Or write a quick private thought..." aria-label="Private thought" />
                        <button type="button" class="k-step-save-btn" data-kob-action="step-prompt-save">Save &amp; Go</button>
                    </div>
                    <div class="k-step-foot">
                        <small>🔒 Private to your device — timer paused while open.</small>
                        <button type="button" class="k-step-skip-btn" data-kob-action="step-prompt-skip">Skip →</button>
                    </div>
                </div>
            </div>
        `;
        return true;
    },

    closeStepPrompt(noteText = '', choiceLabel = '') {
        if (!Array.isArray(this._privateStepNotes)) this._privateStepNotes = [];
        if (this._activeStepPrompt && (noteText || choiceLabel)) {
            this._privateStepNotes.push({
                stepId: this._activeStepPrompt.id,
                choice: String(choiceLabel || '').slice(0, 80),
                note: String(noteText || '').slice(0, 140),
                savedAt: Date.now()
            });
            this.showToast('✨ Thought saved privately! Go!', 1.6);
        }
        if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function') {
            try { document.activeElement.blur(); } catch (_e) {}
        }
        this._activeStepPrompt = null;
        this.closeGuideModal();
    },

    openGuideModal() {
        if (!this.runState || !this.modalEl) return;
        if (this.runState.phase === 'summary') return;
        this.runState.pausedByGuide = true;
        this.modalEl.hidden = false;
        const g = this.getGuideContent();
        this.modalEl.innerHTML = `
            <div class="k-guide-backdrop" data-kob-guide-modal="1">
                <div class="k-guide-card" role="dialog" aria-modal="true" aria-label="Goal and How to Play">
                    <div class="k-guide-head">
                        <div>
                            <span class="kst-eyebrow">🎯 Goal &amp; How to Play</span>
                            <h3 class="k-guide-title">${escapeHtml(g.title)}</h3>
                        </div>
                        <button type="button" class="kst-close" data-kob-action="resume-guide" aria-label="Close Guide">✕</button>
                    </div>
                    <div class="k-guide-body" data-scrollable="1">
                        <div class="k-guide-goal"><strong>Goal:</strong> ${escapeHtml(g.goal)}</div>
                        <ul class="k-guide-list">
                            ${(g.steps || []).map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
                        </ul>
                        ${g.tip ? `<p class="k-guide-tip">💡 ${escapeHtml(g.tip)}</p>` : ''}
                    </div>
                    <div class="k-guide-foot">
                        <button type="button" class="kst-btn kst-btn--primary" data-kob-action="resume-guide">Got It — Resume Game</button>
                    </div>
                </div>
            </div>
        `;
    },

    closeGuideModal() {
        if (!this.runState) return;
        this.runState.pausedByGuide = false;
        if (this.modalEl && this.runState.phase === 'playing') {
            this.modalEl.innerHTML = '';
            this.modalEl.hidden = true;
        }
        this.lastFrameMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    },

    bindEvents() {
        this.unbindEvents();
        const addListener = (target, evt, fn, opts) => {
            if (!target || typeof target.addEventListener !== 'function') return;
            target.addEventListener(evt, fn, opts);
            this.boundHandlers.push({ target, evt, fn, opts });
        };

        const onClick = (e) => {
            const btn = e && e.target && typeof e.target.closest === 'function'
                ? e.target.closest('[data-kob-action]')
                : null;
            if (!btn) return;
            const action = btn.getAttribute('data-kob-action');
            if (action === 'close') {
                if (this.raceState && this.raceState.active && (this.raceState.status === 'racing' || this.raceState.status === 'countdown')) {
                    this.openRaceExitConfirm();
                } else {
                    this.close();
                }
            } else if (action === 'stay-match') {
                if (this.modalEl) {
                    this.modalEl.hidden = true;
                    this.modalEl.innerHTML = '';
                }
            } else if (action === 'confirm-leave-match') {
                const onRet = this._pendingReturnSummit && this.opts && typeof this.opts.onReturnSummit === 'function'
                    ? this.opts.onReturnSummit
                    : null;
                this._pendingReturnSummit = false;
                this.close();
                if (onRet) onRet();
            } else if (action === 'open-guide') {
                this.openGuideModal();
            } else if (action === 'resume-guide') {
                this.closeGuideModal();
            } else if (action === 'step-prompt-choice') {
                const idx = Number(btn.getAttribute('data-kob-choice-idx'));
                const label = (this._activeStepPrompt && this._activeStepPrompt.choices && this._activeStepPrompt.choices[idx]) || '';
                this.closeStepPrompt('', label);
            } else if (action === 'step-prompt-save') {
                const inp = (this.modalEl && typeof this.modalEl.querySelector === 'function') ? this.modalEl.querySelector('[data-kob-step-note="1"]') : null;
                this.closeStepPrompt(inp ? String(inp.value || '').trim() : '', '');
            } else if (action === 'step-prompt-skip') {
                this.closeStepPrompt('', '');
            } else if (action === 'zoom-out') {
                this.adjustZoom(0.16);
            } else if (action === 'zoom-in') {
                this.adjustZoom(-0.16);
            } else if (action === 'zoom-reset') {
                this.resetCameraZoom();
            } else if (action === 'toggle-minimap') {
                this.toggleMiniMap();
            } else if (action === 'save-exit') {
                void this.handleSaveAndExit();
            } else if (action === 'toggle-audio') {
                if (this.audio) {
                    const muted = this.audio.toggleMute();
                    btn.textContent = muted ? '🔇' : '🔊';
                    if (this.opts && typeof this.opts.onAudioToggle === 'function') {
                        this.opts.onAudioToggle(muted);
                    }
                }
            } else if (action === 'resume') {
                this.beginPlaying({ fresh: false });
            } else if (action === 'start-fresh' || action === 'play-again') {
                this.beginPlaying({ fresh: true });
            } else if (action === 'jump') {
                if ((Date.now() - (this._lastJumpPtrAt || 0)) < 450) return;
                this.requestJump();
            } else if (action === 'dash') {
                if ((Date.now() - (this._lastDashPtrAt || 0)) < 450) return;
                this.requestDash();
            } else if (action === 'switch-mode') {
                const nextMode = btn.getAttribute('data-kob-next-mode') === 'after' ? 'after' : 'pre';
                const cb = this.opts && typeof this.opts.onSwitchMode === 'function' ? this.opts.onSwitchMode : null;
                this.close();
                if (cb) cb(nextMode);
            } else if (action === 'race-play-solo') {
                this.startSoloFromLobby();
            } else if (action === 'race-host') {
                this.hostSummitRace();
            } else if (action === 'race-quick-match') {
                this.quickMatchSummitRace();
            } else if (action === 'race-join-code') {
                const inp = (this.modalEl && typeof this.modalEl.querySelector === 'function')
                    ? this.modalEl.querySelector('[data-kob-race-code="1"]')
                    : null;
                const code = inp ? String(inp.value || '').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) : '';
                this.joinSummitRaceByCode(code);
            } else if (action === 'race-toggle-ready') {
                this.toggleSummitRaceReady();
            } else if (action === 'race-start') {
                this.startSummitRaceCountdown();
            } else if (action === 'race-leave') {
                this.leaveSummitRaceRoom();
            } else if (action === 'race-back-summit') {
                if (this.raceState && this.raceState.active && (this.raceState.status === 'racing' || this.raceState.status === 'countdown')) {
                    this._pendingReturnSummit = true;
                    this.openRaceExitConfirm();
                    return;
                }
                const onRet = this.opts && typeof this.opts.onReturnSummit === 'function' ? this.opts.onReturnSummit : null;
                this.close();
                if (onRet) onRet();
            } else if (action === 'race-toggle-cheers') {
                if (this.raceState) {
                    this.raceState.cheersOpen = !this.raceState.cheersOpen;
                    const tray = this.hudEl && this.hudEl.querySelector('[data-kob-race-cheer-tray="1"]');
                    if (tray) tray.hidden = !this.raceState.cheersOpen;
                    if (this.raceState.cheersOpen && this.raceState.squadChatOpen) {
                        this.raceState.squadChatOpen = false;
                        this.renderSummitSquadChatDrawer();
                    }
                }
            } else if (action === 'race-send-callout') {
                const co = btn.getAttribute('data-kob-callout') || '';
                this.sendSummitTacticalCallout(co);
                if (this.raceState) {
                    this.raceState.cheersOpen = false;
                    const tray = this.hudEl && this.hudEl.querySelector('[data-kob-race-cheer-tray="1"]');
                    if (tray) tray.hidden = true;
                }
            } else if (action === 'race-send-cheer') {
                const ch = btn.getAttribute('data-kob-cheer') || '';
                this.sendSummitPresetCheer(ch);
                if (this.raceState) {
                    this.raceState.cheersOpen = false;
                    const tray = this.hudEl && this.hudEl.querySelector('[data-kob-race-cheer-tray="1"]');
                    if (tray) tray.hidden = true;
                }
            } else if (action === 'race-toggle-squad-chat') {
                if (this.raceState) {
                    this.raceState.squadChatOpen = !this.raceState.squadChatOpen;
                    if (this.raceState.squadChatOpen && this.raceState.cheersOpen) {
                        this.raceState.cheersOpen = false;
                        const tray = this.hudEl && this.hudEl.querySelector('[data-kob-race-cheer-tray="1"]');
                        if (tray) tray.hidden = true;
                    }
                    this.renderSummitSquadChatDrawer();
                }
            } else if (action === 'race-close-squad-chat') {
                if (this.raceState) {
                    this.raceState.squadChatOpen = false;
                    this.renderSummitSquadChatDrawer();
                }
            } else if (action === 'race-mute-squad-chat') {
                if (this.raceState) {
                    this.raceState.squadChatMuted = !this.raceState.squadChatMuted;
                    this.renderSummitSquadChatDrawer();
                }
            } else if (action === 'race-send-squad-chat') {
                const inp = this.hudEl && this.hudEl.querySelector('[data-kob-squad-chat-input="1"]');
                if (inp) {
                    const sent = this.sendSummitSquadChat(inp.value);
                    if (sent) inp.value = '';
                }
            } else if (action === 'race-rematch') {
                this.requestSummitRematch();
            }
        };

        const onPointerDown = (e) => {
            if (!e || !e.target || typeof e.target.closest !== 'function') return;
            const actionBtn = e.target.closest('[data-kob-action]');
            if (actionBtn) {
                const act = actionBtn.getAttribute('data-kob-action');
                if (act === 'jump') {
                    if (typeof e.preventDefault === 'function') e.preventDefault();
                    if (typeof e.stopPropagation === 'function') e.stopPropagation();
                    this._lastJumpPtrAt = Date.now();
                    this.requestJump();
                    return;
                }
                if (act === 'dash') {
                    if (typeof e.preventDefault === 'function') e.preventDefault();
                    if (typeof e.stopPropagation === 'function') e.stopPropagation();
                    this._lastDashPtrAt = Date.now();
                    this.requestDash();
                    return;
                }
            }
            const joyZone = e.target.closest('[data-kob-joy-zone="1"]');
            if (joyZone && this.input.joyPointerId === null) {
                if (typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof e.stopPropagation === 'function') e.stopPropagation();
                this.input.joyPointerId = e.pointerId !== undefined ? e.pointerId : 1;
                const rect = typeof joyZone.getBoundingClientRect === 'function'
                    ? joyZone.getBoundingClientRect()
                    : { left: 20, top: 600, width: 176, height: 176 };
                const baseCx = rect.left + rect.width * 0.5;
                const baseCy = rect.top + rect.height * 0.5;
                const ptX = Number.isFinite(Number(e.clientX)) ? Number(e.clientX) : baseCx;
                const ptY = Number.isFinite(Number(e.clientY)) ? Number(e.clientY) : baseCy;
                const floatX = Math.max(-24, Math.min(24, ptX - baseCx));
                const floatY = Math.max(-24, Math.min(24, ptY - baseCy));
                this.input.joyFloatX = floatX;
                this.input.joyFloatY = floatY;
                this.input.joyCenterX = baseCx + floatX;
                this.input.joyCenterY = baseCy + floatY;
                this.input.joyWasEdge = false;
                const mc = resolveMobileControls();
                if (mc && typeof mc.triggerControlFeedback === 'function') {
                    mc.triggerControlFeedback('stick_engage', !(this.audio && this.audio.muted));
                }
                this.updateJoystickFromPoint(e.clientX, e.clientY);
            }
        };

        const onPointerMove = (e) => {
            if (this.input.joyPointerId === null) return;
            const pid = e.pointerId !== undefined ? e.pointerId : 1;
            if (pid !== this.input.joyPointerId) return;
            this.updateJoystickFromPoint(e.clientX, e.clientY);
        };

        const onPointerUp = (e) => {
            if (this.input.joyPointerId === null) return;
            const pid = e.pointerId !== undefined ? e.pointerId : 1;
            if (pid !== this.input.joyPointerId) return;
            this.input.joyPointerId = null;
            this.input.joyX = 0;
            this.input.joyY = 0;
            this.input.joyFloatX = 0;
            this.input.joyFloatY = 0;
            this.input.joyWasEdge = false;
            this.syncJoystickKnob();
        };

        const onKeyDown = (e) => {
            if (!this.isOpenFlag) return;
            const code = e.code || e.key || '';
            if (code === 'Escape') {
                if (this.runState && this.runState.pausedByGuide) {
                    this.closeGuideModal();
                    return;
                }
                this.close();
                return;
            }
            if (this.runState && (this.runState.pausedByGuide || this.runState.pausedByLobby || this.runState.countdownFrozen)) return;
            this.input.keys.add(code);
            if (code === 'Space' || code === ' ') {
                if (typeof e.preventDefault === 'function') e.preventDefault();
                this.requestJump();
            } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Shift') {
                this.requestDash();
            }
        };

        const onKeyUp = (e) => {
            this.input.keys.delete(e.code || e.key || '');
        };

        const onResize = () => {
            if (!this.renderer || !this.camera || typeof window === 'undefined') return;
            const w = (this.canvasHostEl && this.canvasHostEl.clientWidth) || window.innerWidth || 390;
            const h = Math.max(1, (this.canvasHostEl && this.canvasHostEl.clientHeight) || window.innerHeight || 844);
            const aspect = w / h;
            this.camera.fov = aspect < 0.85 ? Math.min(68, 56 + (0.85 - aspect) * 26) : 58;
            this.camera.aspect = aspect;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(w, h);
            this.applyFollowCamera(0.016, true);
        };

        const pinchPointers = new Map();
        let lastPinchDist = null;
        let lastTouchPinchDist = null;
        const onCanvasWheel = (e) => {
            if (!this.isOpenFlag || (this.runState && this.runState.pausedByGuide)) return;
            if (typeof e.preventDefault === 'function') e.preventDefault();
            this.adjustZoom(e.deltaY > 0 ? 0.12 : -0.12);
        };
        const onCanvasTouchStart = (e) => {
            if (!e.touches || e.touches.length !== 2) return;
            if (typeof e.preventDefault === 'function') e.preventDefault();
            const t0 = e.touches[0];
            const t1 = e.touches[1];
            lastTouchPinchDist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        };
        const onCanvasTouchMove = (e) => {
            if (!e.touches || e.touches.length !== 2 || (this.runState && this.runState.pausedByGuide)) return;
            if (typeof e.preventDefault === 'function') e.preventDefault();
            const t0 = e.touches[0];
            const t1 = e.touches[1];
            const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
            if (lastTouchPinchDist && Math.abs(dist - lastTouchPinchDist) > 1.5) {
                this.adjustZoom((lastTouchPinchDist - dist) * 0.0055);
            }
            lastTouchPinchDist = dist;
        };
        const onCanvasTouchEnd = (e) => {
            if (!e.touches || e.touches.length < 2) lastTouchPinchDist = null;
        };
        const onCanvasPtrDown = (e) => {
            pinchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pinchPointers.size === 2) {
                const pts = Array.from(pinchPointers.values());
                lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            }
        };
        const onCanvasPtrMove = (e) => {
            if (!pinchPointers.has(e.pointerId)) return;
            pinchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pinchPointers.size === 2 && lastTouchPinchDist === null && !(this.runState && this.runState.pausedByGuide)) {
                const pts = Array.from(pinchPointers.values());
                const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
                if (lastPinchDist && Math.abs(dist - lastPinchDist) > 1.5) {
                    this.adjustZoom((lastPinchDist - dist) * 0.0055);
                }
                lastPinchDist = dist;
            }
        };
        const onCanvasPtrUp = (e) => {
            pinchPointers.delete(e.pointerId);
            if (pinchPointers.size < 2) lastPinchDist = null;
        };

        addListener(this.canvasHostEl, 'wheel', onCanvasWheel, { passive: false });
        addListener(this.canvasHostEl, 'touchstart', onCanvasTouchStart, { passive: false });
        addListener(this.canvasHostEl, 'touchmove', onCanvasTouchMove, { passive: false });
        addListener(this.canvasHostEl, 'touchend', onCanvasTouchEnd, { passive: true });
        addListener(this.canvasHostEl, 'touchcancel', onCanvasTouchEnd, { passive: true });
        addListener(this.canvasHostEl, 'pointerdown', onCanvasPtrDown);
        addListener(typeof window !== 'undefined' ? window : null, 'pointermove', onCanvasPtrMove);
        addListener(typeof window !== 'undefined' ? window : null, 'pointerup', onCanvasPtrUp);
        addListener(typeof window !== 'undefined' ? window : null, 'pointercancel', onCanvasPtrUp);
        addListener(this.overlayEl, 'click', onClick);
        addListener(this.overlayEl, 'pointerdown', onPointerDown);
        addListener(typeof window !== 'undefined' ? window : null, 'pointermove', onPointerMove);
        addListener(typeof window !== 'undefined' ? window : null, 'pointerup', onPointerUp);
        addListener(typeof window !== 'undefined' ? window : null, 'pointercancel', onPointerUp);
        addListener(typeof window !== 'undefined' ? window : null, 'keydown', onKeyDown);
        addListener(typeof window !== 'undefined' ? window : null, 'keyup', onKeyUp);
        addListener(typeof window !== 'undefined' ? window : null, 'resize', onResize);
        addListener(typeof window !== 'undefined' ? window : null, 'orientationchange', onResize);
    },

    updateJoystickFromPoint(clientX, clientY) {
        const dx = (Number(clientX) || 0) - this.input.joyCenterX;
        const dy = (Number(clientY) || 0) - this.input.joyCenterY;
        const maxR = 44;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, maxR);
        const angle = Math.atan2(dy, dx);
        this.input.joyX = dist > 4 ? (Math.cos(angle) * clamped) / maxR : 0;
        this.input.joyY = dist > 4 ? (Math.sin(angle) * clamped) / maxR : 0;
        this.syncJoystickKnob();
    },

    syncJoystickKnob() {
        const active = this.input.joyPointerId !== null;
        const pad = this.hudEl && this.hudEl.querySelector('[data-kob-joy-base="1"]');
        const knob = this.hudEl && this.hudEl.querySelector('[data-kob-joy-knob="1"]');
        const mc = resolveMobileControls();
        if (mc && typeof mc.updateJoystickVisuals === 'function') {
            const st = mc.updateJoystickVisuals(pad, knob, this.input.joyX, this.input.joyY, active, {
                maxTravel: 40,
                floatingOffsetX: this.input.joyFloatX || 0,
                floatingOffsetY: this.input.joyFloatY || 0
            });
            if (active && st.isEdge && !this.input.joyWasEdge) {
                this.input.joyWasEdge = true;
                if (typeof mc.triggerControlFeedback === 'function') {
                    mc.triggerControlFeedback('stick_edge', !(this.audio && this.audio.muted));
                }
            } else if (!st.isEdge) {
                this.input.joyWasEdge = false;
            }
        } else if (knob && knob.style) {
            knob.style.transform = `translate(${Math.round(this.input.joyX * 36)}px, ${Math.round(this.input.joyY * 36)}px)`;
        }
    },

    unbindEvents() {
        for (let i = 0; i < this.boundHandlers.length; i += 1) {
            const h = this.boundHandlers[i];
            if (h.target && typeof h.target.removeEventListener === 'function') {
                h.target.removeEventListener(h.evt, h.fn, h.opts);
            }
        }
        this.boundHandlers = [];
    },

    startLoop() {
        if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;
        this.lastFrameMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        const tick = (now) => {
            if (!this.isOpenFlag || this.disposed) return;
            const current = Number(now) || ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now());
            const dt = (current - this.lastFrameMs) / 1000;
            this.lastFrameMs = current;
            if (typeof document === 'undefined' || !document.hidden) {
                this.stepSimulation(dt);
                if (this.renderer && this.scene && this.camera) {
                    this.renderer.render(this.scene, this.camera);
                }
            }
            this.rafId = window.requestAnimationFrame(tick);
        };
        this.rafId = window.requestAnimationFrame(tick);
    },

    close() {
        const onClose = this.opts && typeof this.opts.onClose === 'function' ? this.opts.onClose : null;
        this.dispose();
        if (onClose) {
            try { onClose(); } catch (_e) {}
        }
    },

    dispose() {
        this.disposed = true;
        this.isOpenFlag = false;
        if (this.zoomBadgeTimer) {
            clearTimeout(this.zoomBadgeTimer);
            this.zoomBadgeTimer = null;
        }
        if (this.rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
            window.cancelAnimationFrame(this.rafId);
        }
        this.rafId = null;
        this.cleanupSummitRaceResources();
        this.unbindEvents();
        this.input.keys.clear();
        this.input.joyPointerId = null;
        this.disposeSceneResources();
        if (this.renderer) {
            try {
                if (typeof this.renderer.dispose === 'function') this.renderer.dispose();
                if (typeof this.renderer.forceContextLoss === 'function') this.renderer.forceContextLoss();
            } catch (_e) {}
            this.renderer = null;
        }
        if (this.audio && typeof this.audio.dispose === 'function') {
            this.audio.dispose();
        }
        this.audio = null;
        if (this.overlayEl && this.overlayEl.parentNode) {
            this.overlayEl.parentNode.removeChild(this.overlayEl);
        }
        this.overlayEl = null;
        this.canvasHostEl = null;
        this.hudEl = null;
        this.modalEl = null;
        this.toastEl = null;
        this.camera = null;
        this.course = null;
        this.opts = null;
        this.runState = null;
        this.raceState = null;
    },

    // =========================================================================
    // v226 — Summit Trials 2–4P Live Race Lobby, WebSocket Client, 3D Opponents
    //        & Finish Podium (inline helpers — zero extra ESM imports!)
    // =========================================================================
    _createDefaultRaceState(opts = {}) {
        return {
            openLobbyFirst: Boolean(opts.openLobbyFirst),
            showPingBadge: Boolean(opts.showPingBadge),
            active: false,
            status: opts.openLobbyFirst ? 'lobby' : 'solo',
            ws: null,
            connected: false,
            reconnecting: false,
            reconnectTimer: null,
            reconnectAttempts: 0,
            pingTimer: null,
            countdownTimer: null,
            countdownTargetTs: 0,
            pingMs: null,
            lastPosSendAt: 0,
            code: null,
            selfActorKey: null,
            selfColor: 'gold',
            selfSlot: 0,
            room: null,
            standings: [],
            podium: null,
            cheersOpen: false,
            squadChatOpen: false,
            squadChatMuted: false,
            squadChatEligibility: { eligible: false, mode: 'off', minEvents: 1, attendedCount: 0, remainingEvents: 1, reasonCode: 'SQUAD_CHAT_DISABLED' },
            chatMessages: [],
            localFinished: false,
            localFinishMs: 0,
            localFalls: 0,
            remoteRacers: new Map(),
            lastSentCheckpoint: -1,
            errorMsg: '',
            pendingAction: null
        };
    },

    _getSummitCourseSlug() {
        return String((this.course && (this.course.courseSlug || this.course.slug)) || 'sky-ridge-run');
    },

    _getSummitWsTier() {
        const raw = String((this.course && this.course.tier) || 'casual').toLowerCase();
        return SUMMIT_TIER_TO_WS[raw] || 'bronze';
    },

    _computeLocalRaceProgress() {
        const rs = this.runState;
        const w = this.world;
        if (!rs || !w) return { checkpointIndex: 0, progress: 0 };
        const isSail = w.summitFormat === 'sail-regatta';
        const isCourtyard = w.summitFormat === 'courtyard-explorer';
        const cpIndex = isSail
            ? (Number(rs.buoyGatesPassed) || 0)
            : (isCourtyard ? (Number(rs.lanternsLit) || 0) : (Number(rs.checkpointsReached) || 0));
        const cpTotal = isSail
            ? Math.max(1, Number(rs.totalBuoyGates) || 6)
            : (isCourtyard ? Math.max(1, Number(rs.totalLanterns) || 3) : Math.max(1, Number(rs.totalCheckpoints) || 5));
        let prog = clamp(cpIndex / (cpTotal + 1), 0, 0.96);
        if (w.goalTable && w.startSpawnPos) {
            const p = this._resolvePlayerPos();
            const totalDist = Math.max(1, Math.hypot(w.goalTable.x - w.startSpawnPos.x, w.goalTable.z - w.startSpawnPos.z));
            const remDist = Math.hypot(w.goalTable.x - p.x, w.goalTable.z - p.z);
            const distRatio = clamp(1 - (remDist / totalDist), 0, 0.99);
            prog = clamp(Math.max(prog, prog * 0.65 + distRatio * 0.35), 0, 0.99);
        }
        return { checkpointIndex: cpIndex, progress: Math.round(prog * 1000) / 1000 };
    },

    _sendSummitWs(payload) {
        const st = this.raceState;
        if (!st || !st.ws || st.ws.readyState !== 1) return false;
        try {
            st.ws.send(JSON.stringify(payload));
            return true;
        } catch (_err) {
            return false;
        }
    },

    updatePingMs(ms) {
        if (!this.raceState) return;
        const val = Math.max(0, Math.round(Number(ms) || 0));
        this.raceState.pingMs = val;
        if (!this.raceState.showPingBadge || !this.hudEl) return;
        const chip = this.hudEl.querySelector('[data-kob-ping-chip="1"]');
        if (!chip) return;
        chip.hidden = false;
        chip.textContent = `${val} ms`;
        const tone = val < 100 ? 'kob-ping-chip--good' : (val < 200 ? 'kob-ping-chip--warn' : 'kob-ping-chip--bad');
        chip.className = `kob-ping-chip ${tone}`;
    },

    sendSummitPresetCheer(cheer) {
        const clean = typeof cheer === 'string' ? cheer.trim() : '';
        if (!SUMMIT_RACE_PRESET_CHEER_SET.has(clean)) return false;
        this._sendSummitWs({ type: 'preset_cheer', cheer: clean });
        const selfName = (this.opts && this.opts.displayName) || 'You';
        this.showToast(`📣 ${selfName}: ${clean}`, 2.0);
        return true;
    },

    sendSummitTacticalCallout(callout) {
        const clean = typeof callout === 'string' ? callout.trim() : '';
        if (!SUMMIT_TACTICAL_CALLOUT_SET.has(clean)) return false;
        this._sendSummitWs({ type: 'tactical_callout', callout: clean });
        const selfName = (this.opts && this.opts.displayName) || 'You';
        this.showToast(`⚡ ${selfName}: ${clean}`, 2.2);
        return true;
    },

    sendSummitSquadChat(rawText) {
        const st = this.raceState;
        if (!st || !st.code || !st.squadChatEligibility || !st.squadChatEligibility.eligible) return false;
        const clean = String(rawText == null ? '' : rawText).replace(/[\x00-\x1F\x7F]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!clean || clean.length > 100) return false;
        return this._sendSummitWs({ type: 'squad_chat', text: clean });
    },

    renderSummitSquadChatDrawer() {
        if (!this.hudEl || !this.raceState) return;
        const drawer = this.hudEl.querySelector('[data-kob-squad-chat-drawer="1"]');
        if (!drawer) return;
        const st = this.raceState;
        if (!st.squadChatOpen || !st.code) {
            drawer.hidden = true;
            drawer.innerHTML = '';
            return;
        }
        const elig = st.squadChatEligibility || { eligible: false, mode: 'off', minEvents: 1, attendedCount: 0, remainingEvents: 1, reasonCode: 'SQUAD_CHAT_DISABLED' };
        let bodyHtml = '';
        if (elig.eligible) {
            const listHtml = st.squadChatMuted
                ? '<div class="k-squad-chat-empty">🔇 Room chat is muted for this session. Tap Unmute to view messages.</div>'
                : (st.chatMessages.length > 0
                    ? st.chatMessages.map((m) => `<div class="k-squad-chat-msg"><strong>${escapeHtml(m.displayName || 'Racer')}:</strong> <span>${escapeHtml(m.text || '')}</span></div>`).join('')
                    : '<div class="k-squad-chat-empty">Ephemeral room chat — messages vanish when the race room closes.</div>');
            bodyHtml = `
                <div class="k-squad-chat-log" data-kob-squad-chat-log="1">${listHtml}</div>
                <div class="k-squad-chat-compose">
                    <input type="text" class="k-squad-chat-input" data-kob-squad-chat-input="1" maxlength="100" placeholder="Message squad (max 100 chars)..." autocomplete="off" aria-label="Squad Chat Message">
                    <button type="button" class="k-squad-chat-send" data-kob-action="race-send-squad-chat">Send</button>
                </div>
            `;
        } else if (elig.reasonCode === 'FACE_TO_FACE_REQUIRED') {
            bodyHtml = `
                <div class="k-squad-chat-lock-card">
                    <p>🔒 Squad Chat unlocks after attending <strong>${Number(elig.minEvents) || 1}</strong> face-to-face FOG gathering(s)! Progress: <strong>${Number(elig.attendedCount) || 0} / ${Number(elig.minEvents) || 1}</strong> — Join our next gathering in person to unlock!</p>
                    <p class="k-squad-chat-lock-hint">Meanwhile, tap <strong>⚡ Tactical Callouts</strong> (📣) for instant 1-tap race callouts!</p>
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
                    <p class="k-squad-chat-lock-hint">Use <strong>⚡ Tactical Callouts</strong> (📣) for instant zero-lag race calls!</p>
                </div>
            `;
        }
        drawer.innerHTML = `
            <div class="k-squad-chat-head">
                <strong>💬 Squad Chat</strong>
                <div class="k-squad-chat-head-actions">
                    ${elig.eligible ? `<button type="button" class="k-squad-chat-mute-btn${st.squadChatMuted ? ' is-muted' : ''}" data-kob-action="race-mute-squad-chat">${st.squadChatMuted ? '🔊 Unmute' : '🔇 Mute Room Chat'}</button>` : ''}
                    <button type="button" class="k-squad-chat-close-btn" data-kob-action="race-close-squad-chat" aria-label="Close Squad Chat">✕</button>
                </div>
            </div>
            ${bodyHtml}
        `;
        drawer.hidden = false;
        const logEl = drawer.querySelector('[data-kob-squad-chat-log="1"]');
        if (logEl) logEl.scrollTop = logEl.scrollHeight;
    },

    upsertRemoteRacer(peer) {
        if (!peer || !peer.actorKey || !this.raceState) return null;
        if (this.raceState.selfActorKey && peer.actorKey === this.raceState.selfActorKey) return null;
        const st = this.raceState;
        const ak = String(peer.actorKey);
        const colKey = SUMMIT_RACE_COLORS[peer.color] ? peer.color : SUMMIT_RACE_COLOR_ORDER[(st.remoteRacers.size + 1) % 4];
        const colMeta = SUMMIT_RACE_COLORS[colKey];
        const spawn = (this.world && this.world.startSpawnPos) || { x: 0, y: 0.52, z: 0 };
        const px = Number.isFinite(Number(peer.x)) ? Number(peer.x) : spawn.x + ((Number(peer.slot) || 1) - 1.5) * 1.1;
        const py = Number.isFinite(Number(peer.y)) ? Number(peer.y) : spawn.y;
        const pz = Number.isFinite(Number(peer.z)) ? Number(peer.z) : spawn.z + 0.5;
        const pyaw = Number.isFinite(Number(peer.yaw)) ? Number(peer.yaw) : Math.PI;

        let rec = st.remoteRacers.get(ak);
        if (!rec) {
            let group = null;
            let avatarHandle = null;
            let ringMesh = null;
            if (this.scene && THREE) {
                group = new THREE.Group();
                const _createAv = typeof createActivePlayerAvatar === 'function'
                    ? createActivePlayerAvatar
                    : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createActivePlayerAvatar);
                if (typeof _createAv === 'function') {
                    try {
                        avatarHandle = _createAv(THREE, {
                            avatarConfig: peer.avatar || null,
                            displayName: String(peer.displayName || 'Racer').slice(0, 8),
                            castShadow: false,
                            receiveShadow: false,
                            showNameTag: true
                        });
                        if (avatarHandle && avatarHandle.group) group.add(avatarHandle.group);
                    } catch (_e) {
                        avatarHandle = null;
                    }
                }
                if (!avatarHandle || !avatarHandle.group) {
                    const body = new THREE.Mesh(
                        new THREE.CylinderGeometry(0.28, 0.34, 1.1, 10),
                        new THREE.MeshStandardMaterial({ color: colMeta.hex, roughness: 0.55 })
                    );
                    body.position.set(0, 0.58, 0);
                    group.add(body);
                }
                ringMesh = new THREE.Mesh(
                    new THREE.TorusGeometry(0.62, 0.08, 8, 22),
                    new THREE.MeshStandardMaterial({
                        color: colMeta.hex,
                        emissive: colMeta.hex,
                        emissiveIntensity: 0.85,
                        roughness: 0.3
                    })
                );
                ringMesh.rotation.x = Math.PI * 0.5;
                ringMesh.position.set(0, 0.08, 0);
                group.add(ringMesh);
                group.position.set(px, py, pz);
                group.rotation.y = pyaw;
                this.scene.add(group);
            }
            rec = {
                actorKey: ak,
                displayName: String(peer.displayName || 'Racer').slice(0, 8),
                color: colKey,
                slot: Number(peer.slot) || 0,
                avatar: peer.avatar || null,
                group,
                avatarHandle,
                ringMesh,
                currentX: px,
                currentY: py,
                currentZ: pz,
                currentYaw: pyaw,
                targetX: px,
                targetY: py,
                targetZ: pz,
                targetYaw: pyaw,
                checkpointIndex: Number(peer.checkpointIndex) || 0,
                progress: Number(peer.progress) || 0
            };
            st.remoteRacers.set(ak, rec);
        } else {
            rec.displayName = String(peer.displayName || rec.displayName).slice(0, 8);
            rec.color = colKey;
            if (Number.isFinite(Number(peer.x))) rec.targetX = Number(peer.x);
            if (Number.isFinite(Number(peer.y))) rec.targetY = Number(peer.y);
            if (Number.isFinite(Number(peer.z))) rec.targetZ = Number(peer.z);
            if (Number.isFinite(Number(peer.yaw))) rec.targetYaw = Number(peer.yaw);
            if (Number.isFinite(Number(peer.checkpointIndex))) rec.checkpointIndex = Number(peer.checkpointIndex);
            if (Number.isFinite(Number(peer.progress))) rec.progress = Number(peer.progress);
        }
        return rec;
    },

    removeRemoteRacer(actorKey) {
        if (!this.raceState || !actorKey) return;
        const rec = this.raceState.remoteRacers.get(String(actorKey));
        if (!rec) return;
        this.raceState.remoteRacers.delete(String(actorKey));
        if (rec.avatarHandle && typeof rec.avatarHandle.dispose === 'function') {
            try { rec.avatarHandle.dispose(); } catch (_e) {}
        }
        if (rec.group) {
            if (typeof rec.group.traverse === 'function') {
                rec.group.traverse((obj) => {
                    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
                        try { obj.geometry.dispose(); } catch (_e) {}
                    }
                    if (obj.material) {
                        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                        for (let i = 0; i < mats.length; i += 1) {
                            const m = mats[i];
                            if (m && typeof m.dispose === 'function') {
                                if (m.map && typeof m.map.dispose === 'function') {
                                    try { m.map.dispose(); } catch (_e) {}
                                }
                                try { m.dispose(); } catch (_e) {}
                            }
                        }
                    }
                });
            }
            if (this.scene && typeof this.scene.remove === 'function') {
                try { this.scene.remove(rec.group); } catch (_e) {}
            }
        }
    },

    openRaceExitConfirm() {
        if (!this.modalEl) {
            this.close();
            return;
        }
        this.modalEl.hidden = false;
        this.modalEl.innerHTML = `
            <div class="kob-race-lobby-card" role="dialog" aria-modal="true" aria-label="Leave active co-op match">
                <div class="kob-card__eyebrow">🏁 ACTIVE LIVE RACE</div>
                <h3>Leave active co-op match?</h3>
                <p>You are currently racing live with other players. Leave now and disconnect from this race?</p>
                <div class="k-match-exit-confirm__actions">
                    <button type="button" class="kst-btn kst-btn--primary" data-kob-action="stay-match">Stay in Match</button>
                    <button type="button" class="kst-btn kst-btn--ghost" data-kob-action="confirm-leave-match">Leave Match</button>
                </div>
            </div>
        `;
    },

    syncRemoteRacers(dt) {
        if (!this.raceState || !this.raceState.remoteRacers || this.raceState.remoteRacers.size === 0) return;
        const alpha = Math.min(1, Math.max(0.001, Math.min(0.1, Number(dt) || 0.016)) * 14);
        const simT = this.world ? this.world.simTime : 0;
        for (const rec of this.raceState.remoteRacers.values()) {
            rec.currentX += (rec.targetX - rec.currentX) * alpha;
            rec.currentY += (rec.targetY - rec.currentY) * alpha;
            rec.currentZ += (rec.targetZ - rec.currentZ) * alpha;
            let dYaw = rec.targetYaw - rec.currentYaw;
            while (dYaw > Math.PI) dYaw -= Math.PI * 2;
            while (dYaw < -Math.PI) dYaw += Math.PI * 2;
            rec.currentYaw += dYaw * alpha;
            if (rec.group) {
                rec.group.position.set(rec.currentX, rec.currentY, rec.currentZ);
                rec.group.rotation.y = rec.currentYaw;
            }
            if (rec.ringMesh && rec.ringMesh.scale) {
                const pulse = 1 + Math.sin(simT * 4.5 + rec.slot) * 0.06;
                rec.ringMesh.scale.set(pulse, pulse, 1);
            }
        }
    },

    maybeSendRacePos() {
        const st = this.raceState;
        if (!st || !st.active || st.status !== 'racing' || !this.world) return;
        const now = Date.now();
        if ((now - (st.lastPosSendAt || 0)) < 90) return;
        const pos = this._resolvePlayerPos();
        const prog = this._computeLocalRaceProgress();
        const rx = Math.round(pos.x * 100) / 100;
        const ry = Math.round(pos.y * 100) / 100;
        const rz = Math.round(pos.z * 100) / 100;
        const ryaw = Math.round((Number(this.world.facingYaw) || Math.PI) * 100) / 100;
        const last = st._lastSentPos || null;
        const movedEnough = !last
            || Math.abs(rx - last.x) >= 0.02
            || Math.abs(ry - last.y) >= 0.02
            || Math.abs(rz - last.z) >= 0.02
            || Math.abs(ryaw - last.yaw) >= 0.03
            || prog.checkpointIndex !== last.cp
            || (now - (st._lastSentPosAt || 0)) >= 600;
        if (!movedEnough) return;
        st.lastPosSendAt = now;
        st._lastSentPosAt = now;
        st._lastSentPos = { x: rx, y: ry, z: rz, yaw: ryaw, cp: prog.checkpointIndex };
        const speedXZ = Math.hypot(this.world.vel.x, this.world.vel.z);
        const pose = this.world.dashTimer > 0
            ? 'dash'
            : (!this.world.grounded ? 'jumping' : (speedXZ > 0.4 ? 'walking' : 'idle'));
        this._sendSummitWs({
            type: 'racer_pos',
            x: rx,
            y: ry,
            z: rz,
            yaw: ryaw,
            pose,
            checkpointIndex: prog.checkpointIndex,
            progress: prog.progress
        });
    },

    sendRaceCheckpointHit() {
        const st = this.raceState;
        if (!st || !st.active || st.status !== 'racing') return;
        const prog = this._computeLocalRaceProgress();
        if (prog.checkpointIndex <= st.lastSentCheckpoint) return;
        st.lastSentCheckpoint = prog.checkpointIndex;
        this._sendSummitWs({
            type: 'checkpoint_hit',
            checkpointIndex: prog.checkpointIndex,
            progress: prog.progress
        });
    },

    startSoloFromLobby() {
        this.cleanupSummitRaceResources({ keepShowPing: true });
        if (this.raceState) {
            this.raceState.status = 'solo';
            this.raceState.active = false;
        }
        if (this.runState) {
            this.runState.pausedByLobby = false;
            this.runState.countdownFrozen = false;
            this.runState.liveRaceActive = false;
            this.runState.phase = 'playing';
        }
        if (this.modalEl) {
            this.modalEl.innerHTML = '';
            this.modalEl.hidden = true;
        }
        this.refreshRaceHudDom();
        this.lastFrameMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    },

    hostSummitRace() {
        const payload = { type: 'create_room', courseSlug: this._getSummitCourseSlug(), tier: this._getSummitWsTier() };
        this.connectSummitRaceWs(payload);
    },

    quickMatchSummitRace() {
        const payload = { type: 'quick_match', courseSlug: this._getSummitCourseSlug(), tier: this._getSummitWsTier() };
        this.connectSummitRaceWs(payload);
    },

    joinSummitRaceByCode(code) {
        const clean = String(code || '').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
        if (clean.length !== 4) {
            if (this.raceState) this.raceState.errorMsg = 'Enter a 4-letter race room code.';
            this.renderSummitRaceLobbyModal();
            return;
        }
        this.connectSummitRaceWs({ type: 'join_room', code: clean });
    },

    toggleSummitRaceReady() {
        const st = this.raceState;
        if (!st || !st.room) return;
        const me = (st.room.players || []).find((p) => p.actorKey === st.selfActorKey);
        const nextReady = me ? !me.ready : true;
        this._sendSummitWs({ type: 'set_ready', ready: nextReady });
    },

    startSummitRaceCountdown() {
        this._sendSummitWs({ type: 'start_race' });
    },

    leaveSummitRaceRoom() {
        this._sendSummitWs({ type: 'leave_room' });
        if (this.raceState) {
            this.raceState.code = null;
            this.raceState.room = null;
            this.raceState.active = false;
            this.raceState.status = 'lobby';
            this.raceState.standings = [];
            this.raceState.podium = null;
            this.raceState.squadChatOpen = false;
            this.raceState.chatMessages = [];
            this.raceState.errorMsg = '';
            this.renderSummitSquadChatDrawer();
            for (const ak of Array.from(this.raceState.remoteRacers.keys())) {
                this.removeRemoteRacer(ak);
            }
        }
        if (this.runState) {
            this.runState.pausedByLobby = true;
            this.runState.countdownFrozen = false;
            this.runState.liveRaceActive = false;
        }
        this.refreshRaceHudDom();
        this.renderSummitRaceLobbyModal();
    },

    requestSummitRematch() {
        this._sendSummitWs({ type: 'rematch' });
    },

    connectSummitRaceWs(initialAction) {
        const st = this.raceState;
        if (!st) return;
        st.errorMsg = '';
        st.pendingAction = initialAction || null;
        if (st.ws && st.ws.readyState === 1) {
            if (initialAction) this._sendSummitWs(initialAction);
            return;
        }
        const WsCtor = (typeof WebSocket !== 'undefined') ? WebSocket : (typeof window !== 'undefined' ? window.WebSocket : null);
        if (!WsCtor || typeof window === 'undefined' || !window.location) {
            st.errorMsg = 'Live Race requires an active browser connection.';
            this.renderSummitRaceLobbyModal();
            return;
        }
        if (st.ws) {
            try { st.ws.close(); } catch (_e) {}
            st.ws = null;
        }
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${proto}//${window.location.host}${SUMMIT_RACE_WS_PATH}`;
        let ws;
        try {
            ws = new WsCtor(wsUrl);
        } catch (_err) {
            st.errorMsg = 'Unable to connect to Summit Live Race server.';
            this.renderSummitRaceLobbyModal();
            return;
        }
        st.ws = ws;
        ws.onopen = () => {
            if (this.disposed || st.ws !== ws) return;
            st.connected = true;
            st.reconnecting = false;
            st.reconnectAttempts = 0;
            this.refreshRaceHudDom();
            if (st.pingTimer && typeof clearInterval === 'function') clearInterval(st.pingTimer);
            if (typeof setInterval === 'function') {
                st.pingTimer = setInterval(() => {
                    if (st.ws && st.ws.readyState === 1) {
                        this._sendSummitWs({ type: 'ping', clientTs: Date.now() });
                    }
                }, 5000);
            }
            this._sendSummitWs({ type: 'ping', clientTs: Date.now() });
            if (st.pendingAction) {
                const act = st.pendingAction;
                st.pendingAction = null;
                this._sendSummitWs(act);
            }
        };
        ws.onmessage = (ev) => {
            if (this.disposed || st.ws !== ws) return;
            let msg = null;
            try { msg = JSON.parse(String(ev.data || '')); } catch (_e) { return; }
            if (msg && typeof msg === 'object') this._handleSummitWsMessage(msg);
        };
        ws.onclose = () => {
            if (this.disposed || st.ws !== ws) return;
            st.connected = false;
            if (st.pingTimer && typeof clearInterval === 'function') {
                clearInterval(st.pingTimer);
                st.pingTimer = null;
            }
            if (st.active && st.code && st.reconnectAttempts < 4 && typeof setTimeout === 'function') {
                st.reconnecting = true;
                st.reconnectAttempts += 1;
                this.refreshRaceHudDom();
                const rejoinCode = st.code;
                st.reconnectTimer = setTimeout(() => {
                    st.reconnectTimer = null;
                    if (!this.disposed && st.active) {
                        this.connectSummitRaceWs({ type: 'join_room', code: rejoinCode });
                    }
                }, 1400 * st.reconnectAttempts);
            } else {
                st.reconnecting = false;
                this.refreshRaceHudDom();
            }
        };
        ws.onerror = () => {};
    },

    _syncRoomPeers(room) {
        if (!room || !Array.isArray(room.players) || !this.raceState) return;
        const activeKeys = new Set();
        for (let i = 0; i < room.players.length; i += 1) {
            const p = room.players[i];
            if (!p || !p.actorKey || p.actorKey === this.raceState.selfActorKey) continue;
            activeKeys.add(p.actorKey);
            this.upsertRemoteRacer(p);
        }
        for (const ak of Array.from(this.raceState.remoteRacers.keys())) {
            if (!activeKeys.has(ak)) this.removeRemoteRacer(ak);
        }
    },

    _startCountdownOverlay(countdownMs) {
        const st = this.raceState;
        if (!st) return;
        if (st.countdownTimer && typeof clearInterval === 'function') {
            clearInterval(st.countdownTimer);
            st.countdownTimer = null;
        }
        const endTs = Date.now() + Math.max(500, Number(countdownMs) || 3000);
        st.countdownTargetTs = endTs;
        const updateLabel = () => {
            const el = this.hudEl && this.hudEl.querySelector('[data-kob-race-countdown="1"]');
            if (!el) return;
            const remSec = Math.ceil((endTs - Date.now()) / 1000);
            if (remSec > 0) {
                el.textContent = String(remSec);
                el.hidden = false;
            }
        };
        updateLabel();
        if (typeof setInterval === 'function') {
            st.countdownTimer = setInterval(updateLabel, 120);
        }
    },

    _handleSummitWsMessage(msg) {
        const st = this.raceState;
        if (!st) return;
        const type = String(msg.type || '');
        if (type === 'pong') {
            const sent = Number(msg.clientTs);
            if (Number.isFinite(sent)) this.updatePingMs(Math.max(1, Date.now() - sent));
            return;
        }
        if (type === 'welcome') {
            st.selfActorKey = msg.actorKey || st.selfActorKey;
            if (msg.squadChatEligibility) st.squadChatEligibility = msg.squadChatEligibility;
            return;
        }
        if (type === 'error') {
            if (msg.eligibility) {
                st.squadChatEligibility = msg.eligibility;
                if (st.squadChatOpen) this.renderSummitSquadChatDrawer();
            }
            st.errorMsg = msg.error || 'Race error.';
            this.showToast(`⚠️ ${st.errorMsg}`, 2.4);
            if (st.status === 'lobby' || st.status === 'waiting') this.renderSummitRaceLobbyModal();
            return;
        }
        if (type === 'room_joined') {
            st.active = true;
            st.code = msg.code;
            st.selfActorKey = msg.selfActorKey || st.selfActorKey;
            st.selfColor = msg.selfColor || 'gold';
            st.selfSlot = Number(msg.selfSlot) || 0;
            st.room = msg.room || null;
            st.status = (msg.room && msg.room.status) || 'waiting';
            st.standings = (msg.room && msg.room.standings) || [];
            if (msg.squadChatEligibility) st.squadChatEligibility = msg.squadChatEligibility;
            st.errorMsg = '';
            this._syncRoomPeers(st.room);
            this.refreshRaceHudDom();
            if (st.squadChatOpen) this.renderSummitSquadChatDrawer();
            if (st.status === 'waiting') this.renderSummitRaceLobbyModal();
            return;
        }
        if (type === 'room_state') {
            st.room = msg.room || st.room;
            if (msg.squadChatEligibility) st.squadChatEligibility = msg.squadChatEligibility;
            if (st.room) {
                st.status = st.room.status || st.status;
                st.standings = st.room.standings || st.standings;
                this._syncRoomPeers(st.room);
            }
            this.refreshRaceHudDom();
            if (st.squadChatOpen) this.renderSummitSquadChatDrawer();
            if (st.status === 'waiting') this.renderSummitRaceLobbyModal();
            return;
        }
        if (type === 'race_countdown') {
            st.active = true;
            st.status = 'countdown';
            st.room = msg.room || st.room;
            st.podium = null;
            st.localFinished = false;
            st.lastSentCheckpoint = -1;
            if (this.runState) {
                this.runState.phase = 'playing';
                this.runState.pausedByLobby = false;
                this.runState.countdownFrozen = true;
                this.runState.liveRaceActive = true;
                this.runState.elapsedMs = 0;
                this.runState.fallsCount = 0;
                this.runState.checkpointsReached = 0;
                this.runState.buoyGatesPassed = 0;
                this.runState.lanternsLit = 0;
            }
            this.loadAct(1);
            this._syncRoomPeers(st.room);
            if (this.modalEl) {
                this.modalEl.innerHTML = '';
                this.modalEl.hidden = true;
            }
            this._startCountdownOverlay(msg.countdownMs || 3000);
            this.refreshRaceHudDom();
            this.updateHudDynamic();
            return;
        }
        if (type === 'race_go') {
            if (st.countdownTimer && typeof clearInterval === 'function') {
                clearInterval(st.countdownTimer);
                st.countdownTimer = null;
            }
            st.status = 'racing';
            st.room = msg.room || st.room;
            if (this.runState) {
                this.runState.countdownFrozen = false;
                this.runState.pausedByLobby = false;
                this.runState.elapsedMs = 0;
            }
            const cdEl = this.hudEl && this.hudEl.querySelector('[data-kob-race-countdown="1"]');
            if (cdEl) {
                cdEl.textContent = 'GO!';
                cdEl.hidden = false;
                if (typeof setTimeout === 'function') {
                    setTimeout(() => { if (cdEl) cdEl.hidden = true; }, 750);
                }
            }
            if (this.audio) this.audio.playWin();
            this.refreshRaceHudDom();
            return;
        }
        if (type === 'racer_pos') {
            this.upsertRemoteRacer(msg);
            return;
        }
        if (type === 'standings_update' || type === 'checkpoint_hit' || type === 'racer_finished') {
            if (Array.isArray(msg.standings)) st.standings = msg.standings;
            this.refreshRaceHudDom();
            if (type === 'racer_finished' && msg.displayName && msg.actorKey !== st.selfActorKey) {
                this.showToast(`🏁 ${msg.displayName} crossed the finish line!`, 2.0);
            }
            if (st.localFinished && this.runState && this.runState.phase === 'summary') {
                this.renderRacePodiumModal();
            }
            return;
        }
        if (type === 'race_finished') {
            st.status = 'finished';
            st.podium = Array.isArray(msg.podium) ? msg.podium : (msg.standings || []);
            st.standings = st.podium;
            st.room = msg.room || st.room;
            if (this.runState) {
                this.runState.phase = 'summary';
                this.runState.countdownFrozen = false;
            }
            this.refreshRaceHudDom();
            this.renderRacePodiumModal();
            return;
        }
        if (type === 'rematch_ready') {
            st.status = 'waiting';
            st.podium = null;
            st.localFinished = false;
            st.room = msg.room || st.room;
            st.standings = (st.room && st.room.standings) || [];
            if (this.runState) {
                this.runState.phase = 'playing';
                this.runState.pausedByLobby = true;
                this.runState.countdownFrozen = false;
            }
            this.refreshRaceHudDom();
            this.renderSummitRaceLobbyModal();
            return;
        }
        if (type === 'preset_cheer') {
            const who = msg.displayName || 'Racer';
            const ch = msg.cheer || '';
            if (who && ch) this.showToast(`📣 ${who}: ${ch}`, 2.2);
            return;
        }
        if (type === 'tactical_callout') {
            const who = msg.displayName || 'Racer';
            const co = msg.callout || '';
            if (who && co) this.showToast(`⚡ ${who}: ${co}`, 2.4);
            return;
        }
        if (type === 'squad_chat') {
            st.chatMessages.push({
                id: msg.id || String(Date.now()),
                actorKey: msg.actorKey || '',
                displayName: msg.displayName || 'Racer',
                color: msg.color || 'gold',
                text: msg.text || '',
                serverTs: msg.serverTs || Date.now()
            });
            if (st.chatMessages.length > 30) st.chatMessages.splice(0, st.chatMessages.length - 30);
            if (!st.squadChatMuted) {
                if (st.squadChatOpen) {
                    this.renderSummitSquadChatDrawer();
                } else if (msg.actorKey !== st.selfActorKey) {
                    this.showToast(`💬 ${msg.displayName || 'Racer'}: ${msg.text || ''}`, 2.4);
                }
            }
        }
    },

    refreshRaceHudDom() {
        if (!this.hudEl || !this.raceState) return;
        const st = this.raceState;
        const showStrip = Boolean(st.active && (st.status === 'racing' || st.status === 'countdown'));
        const list = Array.isArray(st.standings) ? st.standings : [];
        const myRow = list.find((r) => r.actorKey === st.selfActorKey);
        const total = Math.max(1, list.length || (st.room ? st.room.playerCount : 1));
        const rankStr = myRow ? formatRaceOrdinal(myRow.rank) : '🏁 1st';
        const cpDone = this.runState ? (Number(this.runState.checkpointsReached) || 0) : 0;
        const cpTot = this.runState ? (Number(this.runState.totalCheckpoints) || 5) : 5;
        const rankText = `${rankStr} / ${total} · CP ${cpDone}/${cpTot}`;
        const sig = `${showStrip}|${Boolean(st.reconnecting)}|${showStrip ? rankText : ''}`;
        if (sig === st._lastHudSig) return;
        st._lastHudSig = sig;
        const strip = this.hudEl.querySelector('[data-kob-race-strip="1"]');
        const rankEl = this.hudEl.querySelector('[data-kob-race-rank="1"]');
        const recEl = this.hudEl.querySelector('[data-kob-race-reconnect="1"]');
        if (strip) strip.hidden = !showStrip;
        if (recEl) recEl.hidden = !st.reconnecting;
        if (rankEl && showStrip) {
            rankEl.textContent = rankText;
        }
    },

    renderSummitRaceLobbyModal() {
        if (!this.modalEl || !this.course || !this.raceState) return;
        const st = this.raceState;
        const inRoom = Boolean(st.room && st.code && st.status === 'waiting');
        this.modalEl.hidden = false;

        if (inRoom) {
            const players = Array.isArray(st.room.players) ? st.room.players : [];
            const isHost = st.room.hostActorKey === st.selfActorKey;
            const me = players.find((p) => p.actorKey === st.selfActorKey);
            const myReady = Boolean(me && me.ready);
            const rosterHtml = players.map((p) => {
                const col = SUMMIT_RACE_COLORS[p.color] || SUMMIT_RACE_COLORS.gold;
                return `
                    <div class="kob-race-player">
                        <span><span class="kob-race-dot" style="background:${col.css}"></span> <strong>${escapeHtml(p.displayName)}</strong>${p.isHost ? ' 👑' : ''}</span>
                        <span class="kob-race-status">${p.ready ? '✅ Ready' : '⏳ Waiting'}</span>
                    </div>
                `;
            }).join('');

            this.modalEl.innerHTML = `
                <div class="kob-race-lobby-card" role="document" data-kob-race-lobby="1">
                    <div class="kob-race-lobby-head">
                        <div>
                            <div class="kob-card__eyebrow">🏁 SUMMIT LIVE RACE ROOM</div>
                            <h3>${escapeHtml(this.course.icon || '⛰️')} ${escapeHtml(this.course.title)}</h3>
                        </div>
                        <button type="button" class="kst-close" data-kob-action="race-back-summit" aria-label="Back to Summit Trials">✕</button>
                    </div>
                    ${st.errorMsg ? `<div class="kst-error">${escapeHtml(st.errorMsg)}</div>` : ''}
                    <div class="kob-race-code-banner">
                        <span>Room Code: <strong>${escapeHtml(st.code)}</strong></span>
                        <span>${players.length}/4 Racers</span>
                    </div>
                    <div class="kob-race-roster">${rosterHtml}</div>
                    <div class="kob-race-lobby-actions">
                        <button type="button" class="kst-btn kst-btn--secondary" data-kob-action="race-toggle-ready">${myReady ? '✅ Ready (Tap to Cancel)' : '✋ Ready Up'}</button>
                        <button type="button" class="kst-btn kst-btn--secondary" data-kob-action="race-toggle-squad-chat">💬 Squad</button>
                        ${isHost
                            ? '<button type="button" class="kst-btn kst-btn--primary" data-kob-action="race-start">▶ Start Race</button>'
                            : '<span class="kob-race-wait-hint">Waiting for host to start countdown…</span>'}
                    </div>
                    <div class="kob-race-lobby-foot">
                        <button type="button" class="kst-btn kst-btn--ghost" data-kob-action="race-leave">← Leave Room</button>
                        <button type="button" class="kst-btn kst-btn--ghost" data-kob-action="race-back-summit">← Back to Summit Trials</button>
                    </div>
                </div>
            `;
            return;
        }

        this.modalEl.innerHTML = `
            <div class="kob-race-lobby-card" role="document" data-kob-race-lobby="1">
                <div class="kob-race-lobby-head">
                    <div>
                        <div class="kob-card__eyebrow">⛰️ SUMMIT TRIALS · CHOOSE MODE</div>
                        <h3>${escapeHtml(this.course.icon || '⛰️')} ${escapeHtml(this.course.title)}</h3>
                    </div>
                    <button type="button" class="kst-close" data-kob-action="race-back-summit" aria-label="Back to Summit Trials">✕</button>
                </div>
                ${st.errorMsg ? `<div class="kst-error">${escapeHtml(st.errorMsg)}</div>` : ''}
                <button type="button" class="kst-btn kst-btn--primary kob-race-solo-btn" data-kob-action="race-play-solo">▶ Play Solo Time-Attack</button>
                <div class="kob-race-divider">🏁 LIVE 2–4P RACE</div>
                <div class="kob-race-lobby-actions">
                    <button type="button" class="kst-btn kst-btn--secondary" data-kob-action="race-host">🏠 Host Race</button>
                    <button type="button" class="kst-btn kst-btn--secondary" data-kob-action="race-quick-match">⚡ Quick Match</button>
                </div>
                <div class="kob-race-join-row">
                    <input type="text" class="kob-race-code-input" data-kob-race-code="1" maxlength="4" placeholder="CODE" autocomplete="off" aria-label="4-Letter Race Room Code" />
                    <button type="button" class="kst-btn kst-btn--ghost" data-kob-action="race-join-code">Join 4-Letter Code</button>
                </div>
                <div class="kob-race-lobby-foot">
                    <button type="button" class="kst-btn kst-btn--ghost" data-kob-action="race-back-summit">← Back to Summit Trials</button>
                </div>
            </div>
        `;
    },

    renderRacePodiumModal() {
        if (!this.modalEl || !this.course || !this.raceState) return;
        const st = this.raceState;
        const list = (Array.isArray(st.podium) && st.podium.length > 0) ? st.podium : (st.standings || []);
        const isFinal = st.status === 'finished';
        const rowsHtml = list.map((row) => {
            const col = SUMMIT_RACE_COLORS[row.color] || SUMMIT_RACE_COLORS.gold;
            const timeLabel = row.finished && row.finishMs
                ? formatSpeedrunMs(row.finishMs)
                : (row.dnf ? 'DNF' : 'Racing…');
            const crownBadge = row.zeroFall ? ' 👑 Zero-Fall' : '';
            return `
                <div class="kob-podium-row ${row.actorKey === st.selfActorKey ? 'is-self' : ''}">
                    <span class="kob-podium-place">${escapeHtml(formatRaceOrdinal(row.rank))}</span>
                    <span class="kob-podium-name"><span class="kob-race-dot" style="background:${col.css}"></span> ${escapeHtml(row.displayName)}${crownBadge}</span>
                    <span class="kob-podium-meta">${Number(row.falls || 0)}f · <strong>${escapeHtml(timeLabel)}</strong></span>
                </div>
            `;
        }).join('');
        const cheerRowHtml = SUMMIT_RACE_PRESET_CHEERS.slice(0, 6).map((ch) => (
            `<button type="button" class="kob-race-cheer-pill" data-kob-action="race-send-cheer" data-kob-cheer="${escapeHtml(ch)}">${escapeHtml(ch)}</button>`
        )).join('');

        this.modalEl.hidden = false;
        this.modalEl.innerHTML = `
            <div class="kob-race-lobby-card kob-podium-card" role="document" data-kob-race-podium="1">
                <div class="kob-race-lobby-head">
                    <div>
                        <div class="kob-card__eyebrow">🏁 ${isFinal ? 'FINISH PODIUM' : 'CROSSED FINISH · WAITING FOR RACERS'}</div>
                        <h3>${escapeHtml(this.course.icon || '⛰️')} ${escapeHtml(this.course.title)}</h3>
                    </div>
                    <button type="button" class="kst-close" data-kob-action="race-back-summit" aria-label="Back to Summit Trials">✕</button>
                </div>
                <div class="kob-podium-list">${rowsHtml || '<div class="kst-empty">Computing final standings…</div>'}</div>
                <div class="kob-podium-cheers">${cheerRowHtml}</div>
                <div class="kob-race-lobby-actions">
                    <button type="button" class="kst-btn kst-btn--primary" data-kob-action="race-rematch">🔁 Rematch</button>
                    <button type="button" class="kst-btn kst-btn--ghost" data-kob-action="race-back-summit">← Back to Summit Trials</button>
                </div>
            </div>
        `;
    },

    cleanupSummitRaceResources({ keepShowPing = false } = {}) {
        const st = this.raceState;
        if (!st) return;
        if (st.pingTimer && typeof clearInterval === 'function') {
            clearInterval(st.pingTimer);
            st.pingTimer = null;
        }
        if (st.countdownTimer && typeof clearInterval === 'function') {
            clearInterval(st.countdownTimer);
            st.countdownTimer = null;
        }
        if (st.reconnectTimer && typeof clearTimeout === 'function') {
            clearTimeout(st.reconnectTimer);
            st.reconnectTimer = null;
        }
        if (st.ws) {
            const oldWs = st.ws;
            st.ws = null;
            oldWs.onopen = null;
            oldWs.onmessage = null;
            oldWs.onclose = null;
            oldWs.onerror = null;
            try { oldWs.close(); } catch (_e) {}
        }
        st.connected = false;
        st.reconnecting = false;
        st.active = false;
        st.code = null;
        st.room = null;
        st.standings = [];
        st.podium = null;
        st.squadChatOpen = false;
        st.chatMessages = [];
        if (!keepShowPing) st.showPingBadge = false;
        for (const ak of Array.from(st.remoteRacers.keys())) {
            this.removeRemoteRacer(ak);
        }
        st.remoteRacers.clear();
    }
};

export const KoinoniaObbyCore = Object.freeze({
    open: (courseDef, opts) => KoinoniaObbyEngine.open(courseDef, opts),
    close: () => KoinoniaObbyEngine.close(),
    dispose: () => KoinoniaObbyEngine.dispose(),
    isOpen: () => KoinoniaObbyEngine.isOpen(),
    adjustZoom: (delta) => KoinoniaObbyEngine.adjustZoom(delta),
    resetCameraZoom: () => KoinoniaObbyEngine.resetCameraZoom(),
    getCameraState: () => KoinoniaObbyEngine.getCameraState(),
    formatSpeedrunMs
});

if (typeof window !== 'undefined') {
    window.KoinoniaObbyCore = KoinoniaObbyCore;
    window.KoinoniaObbyEngine = KoinoniaObbyEngine;
}
