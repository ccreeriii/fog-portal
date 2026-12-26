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
import { KoinoniaMobileControls } from './koinonia-mobile-controls.js?v=191';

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
    rafId: null,
    lastFrameMs: 0,
    disposed: false,
    audio: null,
    boundHandlers: [],
    texturesToDispose: [],

    // World & physics state
    world: null,
    runState: null,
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
            toastText: '',
            toastTimer: 0,
            hudAccum: 0,
            clockHoursLeft: 24,
            summaryData: null,
            submittingFinish: false
        };

        this.mountOverlay();
        if (!this.initRenderer()) {
            this.dispose();
            return false;
        }
        this.loadAct(resumeAct);
        this.bindEvents();
        this.isOpenFlag = true;
        this.renderHudStatic();
        this.updateHudDynamic();
        const shouldSkipBriefing = Boolean(this.opts.skipBriefing || courseDef.skipBriefing);
        if (shouldSkipBriefing) {
            this.beginPlaying({ fresh: false });
        } else {
            this.renderBriefingModal();
        }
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
            const maxDpr = isEco ? 1.25 : 2;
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
            if (this.canvasHostEl && renderer.domElement) {
                this.canvasHostEl.appendChild(renderer.domElement);
            }
            this.renderer = renderer;
            this.camera = new THREE.PerspectiveCamera(58, w / Math.max(1, h), 0.1, 220);
            return true;
        } catch (_err) {
            return false;
        }
    },

    disposeSceneResources() {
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
        let avatarParts = null;
        const avatarApi = (typeof window !== 'undefined' && window.KoinoniaAvatar) || null;
        if (avatarApi && typeof avatarApi.buildAvatarParts === 'function') {
            try {
                const cfg = (this.opts && this.opts.avatarConfig) || {};
                avatarParts = avatarApi.buildAvatarParts(THREE, cfg, {
                    castShadow: true,
                    receiveShadow: false
                });
                const builtRoot = (avatarParts && avatarParts.root) || avatarParts;
                if (builtRoot) {
                    group.add(builtRoot);
                }
            } catch (_e) {
                avatarParts = null;
            }
        }
        if (!avatarParts) {
            const body = new THREE.Mesh(
                new THREE.CylinderGeometry(0.28, 0.36, 1.05, 10),
                new THREE.MeshStandardMaterial({ color: 0xEA580C, roughness: 0.6 })
            );
            body.position.set(0, 0.55, 0);
            const head = new THREE.Mesh(
                new THREE.SphereGeometry(0.24, 10, 8),
                new THREE.MeshStandardMaterial({ color: 0xD99B6C, roughness: 0.65 })
            );
            head.position.set(0, 1.25, 0);
            group.add(body, head);
        }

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
        this.disposeSceneResources();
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
        scene.background = new THREE.Color(act.skyTop || '#0F172A');
        scene.fog = new THREE.FogExp2(act.fogColor || '#1E293B', Number(act.fogDensity) || 0.0085);

        const hemi = new THREE.HemisphereLight(act.sunHex || '#FEF3C7', act.fogColor || '#1E293B', 1.15);
        scene.add(hemi);
        const sun = new THREE.DirectionalLight(act.sunHex || '#FFFBEB', 1.25);
        sun.position.set(16, 28, 14);
        scene.add(sun);

        // Scenic coastal ocean & sunlit horizon backdrop for Summit Trials (never an empty dark void)
        if (this.course && this.course.mode === 'summit') {
            const oceanMesh = new THREE.Mesh(
                new THREE.PlaneGeometry(420, 420),
                new THREE.MeshStandardMaterial({
                    color: act.oceanColor || '#0284C7',
                    emissive: act.oceanEmissive || '#0369A1',
                    emissiveIntensity: 0.35,
                    roughness: 0.32,
                    metalness: 0.24
                })
            );
            oceanMesh.rotation.x = -Math.PI * 0.5;
            oceanMesh.position.set(0, Number(act.fallY || -10) + 1.2, -52);
            scene.add(oceanMesh);

            // Distant scenic sea-stack islands & sunlit cloud puffs framing the climb
            const stackMat = new THREE.MeshStandardMaterial({
                color: act.islandColor || '#1E3A5F',
                roughness: 0.85
            });
            const scenicCoords = [
                [-38, -22, 11, 14], [42, -32, 13, 18], [-44, -68, 15, 22],
                [46, -84, 14, 24], [-28, -118, 18, 28], [32, -124, 16, 26]
            ];
            for (let si = 0; si < scenicCoords.length; si += 1) {
                const [sx, sz, sRad, sH] = scenicCoords[si];
                const stack = new THREE.Mesh(new THREE.ConeGeometry(sRad, sH, 7), stackMat);
                stack.position.set(sx, (Number(act.fallY || -10) + 1.2) + sH * 0.42, sz);
                scene.add(stack);
            }
        }

        // Ambient floating sky motes via InstancedMesh (60 FPS GPU hygiene)
        const isEco = String((this.opts && this.opts.graphicsMode) || 'standard') === 'eco';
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
                const mat = new THREE.MeshStandardMaterial({
                    color: def.color || '#334155',
                    roughness: 0.55,
                    metalness: 0.12,
                    transparent: def.type === 'vanishing' || def.type === 'crumbling',
                    opacity: 1
                });
                const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
                mesh.position.set(def.x, def.y, def.z);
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
                    bounceAnim: 0
                });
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
                const isSummitBeacon = Boolean(this.course && this.course.mode === 'summit');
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

        this.scene = scene;
        this.world = {
            act,
            moteMesh,
            moteSeeds,
            playerGroup: rig.group,
            playerAvatarParts: rig.avatarParts,
            maskRing: rig.maskRing,
            shadowBlob: rig.shadowBlob,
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
            hiddenSprite,
            goalTable
        };

        // Snap camera immediately behind player
        this.camera.position.set(spawn.x, spawn.y + 6.4, spawn.z + 9.2);
        this.camera.lookAt(spawn.x, spawn.y + 1.2, spawn.z - 2.4);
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

        let dx = this.getMoveInputX();
        let dz = this.getMoveInputZ();
        const len = Math.hypot(dx, dz);
        if (len > 0.15) {
            dx /= len;
            dz /= len;
        } else {
            dx = Math.sin(w.facingYaw);
            dz = Math.cos(w.facingYaw);
        }
        w.dashDirX = dx;
        w.dashDirZ = dz;
        w.dashTimer = DASH_DURATION_SEC;
        w.dashCooldown = DASH_COOLDOWN_SEC;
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

        if (rs.phase !== 'playing') {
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
        if (w.invulnTimer > 0) w.invulnTimer = Math.max(0, w.invulnTimer - dt);
        if (w.jumpBufferTimer > 0) w.jumpBufferTimer = Math.max(0, w.jumpBufferTimer - dt);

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

        // 2. Player horizontal movement + Air-Dash
        const pos = w.playerGroup.position;
        const prevY = pos.y;

        if (w.dashTimer > 0) {
            w.dashTimer = Math.max(0, w.dashTimer - dt);
            w.vel.x = w.dashDirX * DASH_SPEED;
            w.vel.z = w.dashDirZ * DASH_SPEED;
        } else {
            const inX = this.getMoveInputX();
            const inZ = this.getMoveInputZ();
            const mag = Math.hypot(inX, inZ);
            const speed = rs.maskDebuffActive ? MASK_DEBUFF_MOVE_SPEED : BASE_MOVE_SPEED;
            if (mag > 0.05) {
                const nx = inX / Math.max(1, mag);
                const nz = inZ / Math.max(1, mag);
                w.vel.x = nx * speed;
                w.vel.z = nz * speed;
                w.facingYaw = Math.atan2(nx, nz);
                w.playerGroup.rotation.y = w.facingYaw;
            } else {
                w.vel.x *= Math.max(0, 1 - dt * 14);
                w.vel.z *= Math.max(0, 1 - dt * 14);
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

        // 3. Platform landing & ground projection for drop-shadow blob
        let landedPlatform = null;
        let highestSupportY = -999;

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

        // 10. After-Session Act 4 Welcome Table Goal (Finish trigger once 4 Seekers rescued)
        if (w.goalTable) {
            const gt = w.goalTable;
            const dist = Math.hypot(pos.x - gt.x, pos.z - gt.z);
            if (dist <= gt.radius && Math.abs(pos.y - gt.y) < 1.8) {
                if (rs.seekersRescued >= gt.seekersRequired) {
                    this.completeCourse();
                    return;
                }
            }
        }

        // 11. Fall detection
        const fallY = Number(w.act && w.act.fallY) || -10;
        if (pos.y < fallY) {
            this.respawnAtCheckpoint(true, 'Respawned at last checkpoint');
        }

        // 12. Smooth angled follow-camera (zero per-frame allocations)
        SCRATCH_CAM_TARGET.set(pos.x, pos.y + 6.4, pos.z + 9.2);
        SCRATCH_CAM_DESIRED.copy(this.camera.position).lerp(SCRATCH_CAM_TARGET, Math.min(1, dt * 6.5));
        this.camera.position.copy(SCRATCH_CAM_DESIRED);
        SCRATCH_LOOK.set(pos.x, pos.y + 1.25, pos.z - 2.4);
        this.camera.lookAt(SCRATCH_LOOK.x, SCRATCH_LOOK.y, SCRATCH_LOOK.z);

        // Throttled live HUD update (~15 Hz for crisp tenths-of-second timer)
        rs.hudAccum += dt;
        if (rs.hudAccum >= 0.065) {
            rs.hudAccum = 0;
            this.updateHudDynamic();
        }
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
        const isSummit = this.course.mode === 'summit';
        const isPre = this.course.mode === 'pre';
        const meterIcon = isSummit ? '🚩' : (isPre ? '🪣' : '🔥');
        const audioIcon = this.audio && this.audio.muted ? '🔇' : '🔊';
        const titleBadgeText = isSummit
            ? `${escapeHtml(this.course.icon || '⛰️')} ${escapeHtml(this.course.title)}`
            : `Act ${rs.actNum}/${totalActs} · ${escapeHtml(this.course.title)}`;
        const meterInitialText = isSummit
            ? `🚩 Checkpoint ${Number(rs.checkpointsReached) || 0}/${Number(rs.totalCheckpoints) || 5}`
            : `${meterIcon} ${escapeHtml(this.course.meterLabel || 'Flame')} ${Math.round(rs.bucketLevel)}%`;
        const spriteInitialText = isSummit
            ? `✨ ${rs.spriteFound ? '1/1' : '0/1'} Bonus Gem`
            : `✨ ${rs.spriteFound ? '1/1' : '0/1'}`;
        const saveBtnHtml = isSummit
            ? ''
            : '<button type="button" class="kob-icon-btn kob-save-btn" data-kob-action="save-exit" aria-label="Save and Exit">💾 Save &amp; Exit</button>';

        const mc = resolveMobileControls();
        const actionPadHtml = (mc && typeof mc.renderProActionButtonsHtml === 'function')
            ? mc.renderProActionButtonsHtml({
                wrapperClass: 'kob-action-pad kmc-action-arc',
                jumpAttr: 'data-kob-action="jump"',
                dashAttr: 'data-kob-action="dash"',
                jumpClass: 'kob-btn-jump',
                dashClass: 'kob-btn-dash',
                dashFillBarAttr: 'data-kob-dash-fill="1"'
            })
            : `<div class="kob-action-pad kmc-action-arc">
                    <button type="button" class="kmc-btn kmc-btn--dash is-ready kob-btn-dash" data-kob-action="dash" aria-label="Air Dash">
                        <svg class="kmc-cooldown-svg" viewBox="0 0 100 100" aria-hidden="true">
                            <circle class="kmc-cooldown-svg__track" cx="50" cy="50" r="45"></circle>
                            <circle class="kmc-cooldown-svg__arc" data-kmc-dash-ring="1" cx="50" cy="50" r="45" stroke-dasharray="282.74" stroke-dashoffset="0"></circle>
                        </svg>
                        <svg class="kmc-icon kmc-icon--dash" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                            <path d="M5 12.5H19.5M3 18.5H24.5M7 24.5H17.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" opacity="0.72"></path>
                            <path d="M18.5 8.5L31 18.5L18.5 28.5L22.2 18.5L18.5 8.5Z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"></path>
                        </svg>
                        <span class="kmc-btn__caption">DASH</span>
                        <span class="kmc-sr-bar" aria-hidden="true"><span data-kob-dash-fill="1" style="width:100%"></span></span>
                    </button>
                    <button type="button" class="kmc-btn kmc-btn--jump kob-btn-jump" data-kob-action="jump" aria-label="Jump">
                        <svg class="kmc-icon kmc-icon--jump" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                            <path d="M10.5 17.5L18 9.5L25.5 17.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"></path>
                            <path d="M12.5 24.5L18 18.5L23.5 24.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.82"></path>
                            <path d="M13 28.5H23" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity="0.55"></path>
                        </svg>
                        <span class="kmc-btn__caption">JUMP</span>
                    </button>
                </div>`;

        this.hudEl.innerHTML = `
            <div class="kob-topbar">
                <div class="kob-topbar__left">
                    <span class="kob-pill kob-pill--act" data-kob-hud-act="1">${titleBadgeText}</span>
                    <span class="kob-pill kob-pill--timer" data-kob-hud-timer="1">⏱️ ${formatSpeedrunMs(rs.elapsedMs)}</span>
                    <span class="kob-pill kob-pill--falls" data-kob-hud-falls="1">${rs.fallsCount === 0 ? '👑 Zero-Fall' : `Falls: ${rs.fallsCount}`}</span>
                    <span class="kob-pill kob-pill--meter" data-kob-hud-meter="1">${meterInitialText}</span>
                    <span class="kob-pill kob-pill--sprite" data-kob-hud-sprite="1">${spriteInitialText}</span>
                </div>
                <div class="kob-topbar__right">
                    ${saveBtnHtml}
                    <button type="button" class="kob-icon-btn" data-kob-action="toggle-audio" aria-label="Toggle Sound">${audioIcon}</button>
                    <button type="button" class="kob-icon-btn kob-icon-btn--close" data-kob-action="close" aria-label="Close">✕</button>
                </div>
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
        const rs = this.runState;
        const timerEl = this.hudEl.querySelector('[data-kob-hud-timer="1"]');
        if (timerEl) {
            const clockSuffix = (this.course.mode === 'pre' && rs.actNum === 4)
                ? ` · 🕰️ ${Math.ceil(rs.clockHoursLeft)}h`
                : '';
            timerEl.textContent = `⏱️ ${formatSpeedrunMs(rs.elapsedMs)}${clockSuffix}`;
        }
        const fallsEl = this.hudEl.querySelector('[data-kob-hud-falls="1"]');
        if (fallsEl) {
            fallsEl.textContent = rs.fallsCount === 0 ? '👑 Zero-Fall' : `Falls: ${rs.fallsCount}`;
        }
        const meterEl = this.hudEl.querySelector('[data-kob-hud-meter="1"]');
        if (meterEl) {
            if (this.course.mode === 'summit') {
                const cpDone = Number(rs.checkpointsReached) || 0;
                const cpTotal = Number(rs.totalCheckpoints) || 5;
                meterEl.textContent = `🚩 Checkpoint ${cpDone}/${cpTotal}`;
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
            spriteEl.textContent = this.course.mode === 'summit'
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

        const isSummit = this.course.mode === 'summit';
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
                this.close();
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
                this.requestJump();
            } else if (action === 'dash') {
                this.requestDash();
            } else if (action === 'switch-mode') {
                const nextMode = btn.getAttribute('data-kob-next-mode') === 'after' ? 'after' : 'pre';
                const cb = this.opts && typeof this.opts.onSwitchMode === 'function' ? this.opts.onSwitchMode : null;
                this.close();
                if (cb) cb(nextMode);
            }
        };

        const onPointerDown = (e) => {
            if (!e || !e.target || typeof e.target.closest !== 'function') return;
            const actionBtn = e.target.closest('[data-kob-action]');
            if (actionBtn) {
                const act = actionBtn.getAttribute('data-kob-action');
                if (act === 'jump') {
                    this.requestJump();
                    return;
                }
                if (act === 'dash') {
                    this.requestDash();
                    return;
                }
            }
            const joyZone = e.target.closest('[data-kob-joy-zone="1"]');
            if (joyZone && this.input.joyPointerId === null) {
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
                this.close();
                return;
            }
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
            const w = window.innerWidth || 390;
            const h = Math.max(1, window.innerHeight || 844);
            this.camera.aspect = w / h;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(w, h);
        };

        addListener(this.overlayEl, 'click', onClick);
        addListener(this.overlayEl, 'pointerdown', onPointerDown);
        addListener(typeof window !== 'undefined' ? window : null, 'pointermove', onPointerMove);
        addListener(typeof window !== 'undefined' ? window : null, 'pointerup', onPointerUp);
        addListener(typeof window !== 'undefined' ? window : null, 'pointercancel', onPointerUp);
        addListener(typeof window !== 'undefined' ? window : null, 'keydown', onKeyDown);
        addListener(typeof window !== 'undefined' ? window : null, 'keyup', onKeyUp);
        addListener(typeof window !== 'undefined' ? window : null, 'resize', onResize);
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
        if (this.rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
            window.cancelAnimationFrame(this.rafId);
        }
        this.rafId = null;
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
    }
};

export const KoinoniaObbyCore = Object.freeze({
    open: (courseDef, opts) => KoinoniaObbyEngine.open(courseDef, opts),
    close: () => KoinoniaObbyEngine.close(),
    dispose: () => KoinoniaObbyEngine.dispose(),
    isOpen: () => KoinoniaObbyEngine.isOpen(),
    formatSpeedrunMs
});

if (typeof window !== 'undefined') {
    window.KoinoniaObbyCore = KoinoniaObbyCore;
    window.KoinoniaObbyEngine = KoinoniaObbyEngine;
}
