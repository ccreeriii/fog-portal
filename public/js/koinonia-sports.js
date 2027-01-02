/* ==========================================================================
   FOG Portal v171 — Koinonia Sports Fest Grounds: 3D Free-Throw Hoops Mini-Game
   public/js/koinonia-sports.js

   Self-contained, mobile-first low-poly 3D outdoor half-court Free-Throw Hoops:
   - Vendored Three.js (/vendor/three/three.module.min.js) — zero external CDNs.
   - Matches island atmosphere: Golden Hour sky or Starry Rest Mode.
   - Respects Koinonia Eco Graphics Mode (DPR <= 1.25, shadows off) and Audio ON/OFF.
   - Mobile-first controls: Touch swipe/drag upward OR hold-and-release power meter
     + left/right aim slider (plus keyboard Space & Arrow/A/D keys).
   - 10-shot rounds (~30–45s), ballistic arc physics, clean swish (+15) vs.
     backboard/soft rim bucket (+10) + consecutive streak bonus (+3 per streak),
     subtle particle bursts, floating shot counter, Personal Best, and always-visible
     top-right ✕ Close button.
   - Youth-safe friend challenges with strictly whitelisted preset phrases only.
   - Complete GPU dispose() of geometries/materials/textures, listener cleanup,
     and rAF cancellation on close(). Uses default WebGL backbuffer for 60 FPS.
   ========================================================================== */

import * as THREE from '/vendor/three/three.module.min.js';
import { createMainMapCameraRig, createActivePlayerAvatar, applyMainMapLightingAndAtmosphere } from './koinonia-main-map-rig.js?v=257';
import { configureCrispRendererAndShadows, createStorybookSurfaceMaps, getSunlitAtmospherePalette } from './koinonia-visual-pbr.js?v=257';

const SPORTS_OVERLAY_ID = 'koinoniaSportsOverlay';
const MUTE_STORAGE_KEY = 'fog_ember_haven_muted';
const SHOTS_PER_ROUND = 10;
const BASE_POINTS_PER_MAKE = 10;
const SWISH_BONUS_POINTS = 5;
const STREAK_BONUS_STEP = 3;
const GRAVITY = -15.8;

const PRESET_CHALLENGE_PHRASES = Object.freeze([
    'Beat my score!',
    'Friendly match!',
    "Let's shoot hoops!",
    'Good game!'
]);

const HOOPS_PRESET_CHEERS = Object.freeze([
    'Nice shot!',
    'Good rally!',
    'Great save!',
    "Let's go!",
    'Well played!',
    '👏',
    '🔥',
    '🙌'
]);

const HOOPS_TACTICAL_CALLOUTS = Object.freeze([
    'Mine!',
    'Yours!',
    'Lob it!',
    'Watch the line!',
    'Nice save!',
    'Ready!',
    'Rematch?'
]);

const HOOP_POS = Object.freeze({ x: 0, y: 3.18, z: -0.62 });
const BACKBOARD_Z = -1.1;
const BALL_START = Object.freeze({ x: 0, y: 1.82, z: 5.15 });
const BALL_RADIUS = 0.24;

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function generateIdempotencyKey(prefix = 'sports') {
    const rand = Math.random().toString(36).slice(2, 10);
    return `fog-${prefix}-${Date.now()}-${rand}`;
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
    root.traverse((obj) => {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') {
            obj.geometry.dispose();
        }
        if (obj.material) {
            disposeMaterial(obj.material);
        }
    });
}

function createSkyDome(isRestMode) {
    const radius = 92;
    const geom = new THREE.SphereGeometry(radius, 20, 14);
    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const topC = new THREE.Color(isRestMode ? 0x0b1026 : 0x3b82f6);
    const midC = new THREE.Color(isRestMode ? 0x1e1b4b : 0xfb923c);
    const botC = new THREE.Color(isRestMode ? 0x312e81 : 0xfef3c7);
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

class SportsAudio {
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

    playTone(freq, { type = 'sine', startOffset = 0, duration = 0.22, gain = 0.1, endFreq = null } = {}) {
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
        env.gain.linearRampToValueAtTime(gain, now + Math.min(0.025, duration * 0.2));
        env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(env);
        env.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
    }

    playRelease() {
        this.playTone(260, { type: 'triangle', duration: 0.12, gain: 0.08, endFreq: 420 });
    }

    playSwish(streak = 1) {
        const pitchBoost = Math.min(1.45, 1 + Math.max(0, streak - 1) * 0.06);
        this.playTone(587.33 * pitchBoost, { type: 'sine', startOffset: 0, duration: 0.18, gain: 0.1 });
        this.playTone(880 * pitchBoost, { type: 'triangle', startOffset: 0.06, duration: 0.26, gain: 0.1 });
        this.playTone(1174.66 * pitchBoost, { type: 'sine', startOffset: 0.12, duration: 0.3, gain: 0.08 });
    }

    playBucket(streak = 1) {
        const pitchBoost = Math.min(1.35, 1 + Math.max(0, streak - 1) * 0.05);
        this.playTone(440 * pitchBoost, { type: 'triangle', startOffset: 0, duration: 0.16, gain: 0.09 });
        this.playTone(659.25 * pitchBoost, { type: 'sine', startOffset: 0.07, duration: 0.24, gain: 0.1 });
    }

    playBackboard() {
        this.playTone(170, { type: 'square', duration: 0.07, gain: 0.05, endFreq: 110 });
    }

    playRimClank() {
        this.playTone(320, { type: 'sawtooth', startOffset: 0, duration: 0.11, gain: 0.06, endFreq: 195 });
        this.playTone(510, { type: 'triangle', startOffset: 0.02, duration: 0.09, gain: 0.04, endFreq: 280 });
    }

    playBounce() {
        this.playTone(145, { type: 'sine', duration: 0.09, gain: 0.07, endFreq: 75 });
    }

    playRoundEnd() {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        for (let i = 0; i < notes.length; i += 1) {
            this.playTone(notes[i], { type: 'triangle', startOffset: i * 0.085, duration: 0.36, gain: 0.1 });
        }
    }

    dispose() {
        if (this.ctx && typeof this.ctx.close === 'function') {
            this.ctx.close().catch(() => {});
        }
        this.ctx = null;
    }
}

export function createHoopsBallisticVelocity(aimNormalized, powerNormalized) {
    const aim = Math.max(-1, Math.min(1, Number(aimNormalized) || 0));
    const power = Math.max(0.18, Math.min(1, Number(powerNormalized) || 0.76));

    // Sweet spot power is around 0.76 -> lands dead center at hoop z = -0.62
    const targetX = aim * 1.18;
    const powerDelta = (power - 0.76) * 4.9;
    const targetZ = HOOP_POS.z - powerDelta;
    const flightTime = Math.max(0.82, Math.min(1.18, 0.96 + (power - 0.76) * 0.22));

    const vx = (targetX - BALL_START.x) / flightTime;
    const vz = (targetZ - BALL_START.z) / flightTime;
    const vy = (HOOP_POS.y - BALL_START.y - 0.5 * GRAVITY * flightTime * flightTime) / flightTime;
    return { vx, vy, vz, flightTime };
}

const KoinoniaSportsEngine = {
    isOpenFlag: false,
    options: {},
    overlayEl: null,
    canvasHostEl: null,
    hudEl: null,
    summaryEl: null,

    renderer: null,
    scene: null,
    camera: null,
    rafId: null,
    lastFrameMs: 0,
    elapsedSec: 0,
    pausedByVisibility: false,
    pausedByGuide: false,
    pausedByLobby: false,
    cameraZoomScale: 1.0,
    playerAvatarConfig: null,
    playerAvatarRoot: null,
    zoomBadgeTimer: null,
    ws: null,
    wsPingTimer: null,
    wsReconnectTimer: null,
    wsReconnectAttempt: 0,
    wsManualClose: false,
    _pendingWsAction: null,
    sidelinePeers: new Map(),
    mpState: {
        lobbyOpen: false,
        preGameWaiting: false,
        cheerTrayOpen: false,
        squadChatOpen: false,
        squadChatMuted: false,
        squadChatEligibility: { eligible: false, mode: 'off', minEvents: 1, attendedCount: 0, remainingEvents: 1, reasonCode: 'SQUAD_CHAT_DISABLED' },
        chatMessages: [],
        connected: false,
        reconnecting: false,
        pingMs: null,
        room: null,
        selfActorKey: null,
        selfTeam: 'sun',
        statusNote: '',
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
        }
    },

    audio: new SportsAudio(),
    boundHandlers: null,

    // Scene references
    courtCtx: null,

    // Gameplay state
    gameState: {
        shotsTaken: 0,
        shotsMade: 0,
        swishes: 0,
        score: 0,
        streak: 0,
        maxStreak: 0,
        personalBest: 0,
        aim: 0,              // -1..1
        power: 0.76,         // 0..1
        charging: false,
        chargeDir: 1,
        phase: 'ready',      // 'ready' | 'flying' | 'resolving' | 'finished'
        shotResultBanner: '',
        shotResultTone: 'warm',
        bannerTimer: 0,
        resolveTimer: 0,
        // Ball physics
        ballPos: { x: BALL_START.x, y: BALL_START.y, z: BALL_START.z },
        ballVel: { x: 0, y: 0, z: 0 },
        ballCheckedHoop: false,
        ballHitBackboard: false,
        ballMadeThisShot: false,
        ballSwishThisShot: false,
        ballBounceCount: 0,
        netFlare: 0,
        // Swipe tracking
        swipePointerId: null,
        swipeStartX: 0,
        swipeStartY: 0,
        swipeCurX: 0,
        swipeCurY: 0,
        // Server sync + friend challenge context
        submitting: false,
        submitResult: null,
        submitError: '',
        challengeContext: null,
        overviewData: null,
        selectedOpponentId: null,
        selectedPhrase: PRESET_CHALLENGE_PHRASES[0],
        sendingChallenge: false,
        challengeSentMsg: '',
        challengeError: ''
    },

    isOpen() {
        return Boolean(this.isOpenFlag);
    },

    resolveAvatarConfig(raw) {
        const api = (typeof window !== 'undefined' && window.KoinoniaAvatar)
            || (typeof globalThis !== 'undefined' && globalThis.KoinoniaAvatar)
            || null;
        if (api && typeof api.normalizeAvatarConfig === 'function') return api.normalizeAvatarConfig(raw);
        if (api && typeof api.sanitize === 'function') return api.sanitize(raw);
        const src = (raw && typeof raw === 'object') ? raw : {};
        return {
            robeColor: typeof src.robeColor === 'string' ? src.robeColor : (typeof src.robe === 'string' ? src.robe : 'ember-orange'),
            hairStyle: typeof src.hairStyle === 'string' ? src.hairStyle : 'short',
            hairColor: typeof src.hairColor === 'string' ? src.hairColor : 'espresso',
            skinTone: typeof src.skinTone === 'string' ? src.skinTone : 'tone-3',
            accessory: typeof src.accessory === 'string' ? src.accessory : (typeof src.prop === 'string' ? src.prop : 'none')
        };
    },

    open(opts = {}) {
        if (this.isOpenFlag) {
            this.close();
        }
        this.isOpenFlag = true;
        this.options = opts && typeof opts === 'object' ? { ...opts } : {};
        this.playerAvatarConfig = this.resolveAvatarConfig(this.options.avatar || this.options.avatarConfig || null);

        this.audio.syncFromStorage();
        if (typeof this.options.muted === 'boolean') {
            this.audio.setMuted(this.options.muted);
        }

        const overview = this.options.overviewData || null;
        const initBest = Number(
            this.options.personalBest
            || (overview && overview.personalBest && overview.personalBest.bestScore)
            || 0
        ) || 0;

        this.resetRoundState({
            personalBest: initBest,
            challengeContext: this.options.challenge || null,
            overviewData: overview
        });

        this.ensureOverlayDOM();
        this.overlayEl.hidden = false;
        this.overlayEl.setAttribute('aria-hidden', 'false');
        this.summaryEl.hidden = true;
        this.summaryEl.innerHTML = '';

        this.initRenderer();
        this.buildCourtScene();
        this.pausedByLobby = false;
        this.mpState.lobbyOpen = false;
        this.mpState.preGameWaiting = false;
        this.mpState.cheerTrayOpen = false;
        this.mpState.statusNote = '';
        this.mpState.room = null;
        this.resetShowdownState();
        this.renderHUD();
        this.bindListeners();
        this.startLoop();

        const rawAutoRoomCode = this.options && (this.options.autoJoinRoomCode || this.options.joinRoomCode);
        const skipLobby = Boolean(this.options && this.options.skipPreGameLobby);
        const shouldShowPreGame = Boolean(
            !skipLobby && this.options.openLobbyFirst === true && !this.options.challenge
        );
        if (shouldShowPreGame) {
            this.mpState.preGameWaiting = true;
            this.setLobbyOpen(true);
        } else {
            this.mpState.preGameWaiting = false;
        }
        if (rawAutoRoomCode && typeof this.ensureSportsWsConnected === 'function') {
            const internalCode = String(rawAutoRoomCode).trim().toUpperCase();
            const isHostRole = Boolean(this.options.isPartyHost || this.options.partyRole === 'host');
            this.ensureSportsWsConnected(() => {
                if (isHostRole) {
                    this.sendWs({
                        type: 'create_room',
                        sportSlug: 'free-throw-hoops',
                        mode: 'showdown_3v3',
                        roomCode: internalCode,
                        quickMatch: false
                    });
                } else {
                    this.sendWs({ type: 'join_room', code: internalCode });
                }
            });
        }

        if (!overview) {
            void this.refreshOverviewSilent();
        }
    },

    close() {
        if (!this.isOpenFlag && !this.overlayEl) return;
        const onCloseCb = this.options && typeof this.options.onClose === 'function' ? this.options.onClose : null;
        const summarySnapshot = this.gameState.submitResult || null;
        this.isOpenFlag = false;
        this.dispose();
        if (onCloseCb) {
            try {
                onCloseCb(summarySnapshot);
            } catch (_err) {}
        }
    },

    dispose() {
        this.disconnectSportsWs({ preserveState: false });
        this.stopLoop();
        this.unbindListeners();
        this.teardownScene();
        this.disposeRenderer();
        this.audio.dispose();

        if (this.overlayEl) {
            if (this.canvasHostEl) this.canvasHostEl.innerHTML = '';
            if (this.hudEl) this.hudEl.innerHTML = '';
            if (this.summaryEl) {
                this.summaryEl.hidden = true;
                this.summaryEl.innerHTML = '';
            }
            if (this.overlayEl.parentNode) {
                this.overlayEl.parentNode.removeChild(this.overlayEl);
            }
            this.overlayEl = null;
            this.canvasHostEl = null;
            this.hudEl = null;
            this.summaryEl = null;
        }
        this.options = {};
    },

    resetRoundState({ personalBest, challengeContext, overviewData } = {}) {
        const gs = this.gameState;
        gs.shotsTaken = 0;
        gs.shotsMade = 0;
        gs.swishes = 0;
        gs.score = 0;
        gs.streak = 0;
        gs.maxStreak = 0;
        if (personalBest !== undefined) gs.personalBest = Math.max(0, Number(personalBest) || 0);
        if (challengeContext !== undefined) gs.challengeContext = challengeContext;
        if (overviewData !== undefined) gs.overviewData = overviewData;
        gs.aim = 0;
        gs.power = 0.76;
        gs.charging = false;
        gs.chargeDir = 1;
        gs.phase = 'ready';
        gs.shotResultBanner = '';
        gs.bannerTimer = 0;
        gs.resolveTimer = 0;
        gs.submitting = false;
        gs.submitResult = null;
        gs.submitError = '';
        gs.sendingChallenge = false;
        gs.challengeSentMsg = '';
        gs.challengeError = '';
        gs.swipePointerId = null;
        this.resetBallToLine();
    },

    resetBallToLine() {
        const gs = this.gameState;
        gs.ballPos = { x: BALL_START.x + gs.aim * 0.25, y: BALL_START.y, z: BALL_START.z };
        gs.ballVel = { x: 0, y: 0, z: 0 };
        gs.ballCheckedHoop = false;
        gs.ballHitBackboard = false;
        gs.ballMadeThisShot = false;
        gs.ballSwishThisShot = false;
        gs.ballBounceCount = 0;
        gs.phase = gs.shotsTaken >= SHOTS_PER_ROUND ? 'finished' : 'ready';
    },

    ensureOverlayDOM() {
        let el = document.getElementById(SPORTS_OVERLAY_ID);
        if (!el) {
            el = document.createElement('div');
            el.id = SPORTS_OVERLAY_ID;
            el.className = 'ks-overlay';
            el.setAttribute('role', 'dialog');
            el.setAttribute('aria-modal', 'true');
            el.setAttribute('aria-label', 'Free-Throw Hoops 3D Mini-Game');
            el.innerHTML = `
                <div class="ks-canvas-host" data-ks-canvas-host="1"></div>
                <div class="ks-hud" data-ks-hud="1"></div>
                <div class="ks-summary-backdrop" data-ks-summary="1" hidden></div>
            `;
            document.body.appendChild(el);
        }
        this.overlayEl = el;
        this.canvasHostEl = el.querySelector('[data-ks-canvas-host]');
        this.hudEl = el.querySelector('[data-ks-hud]');
        this.summaryEl = el.querySelector('[data-ks-summary]');
    },

    initRenderer() {
        this.disposeRenderer();
        const isEco = String(this.options.graphicsMode || 'standard') === 'eco';
        try {
            // Strictly omit preserveDrawingBuffer for 60 FPS mobile GPU hygiene
            const renderer = new THREE.WebGLRenderer({
                antialias: !isEco,
                powerPreference: 'high-performance'
            });
            const maxDpr = isEco ? 1.15 : 1.5;
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
            renderer.setSize(window.innerWidth, window.innerHeight);
            renderer.shadowMap.enabled = !isEco;
            if (!isEco) {
                renderer.shadowMap.type = THREE.PCFSoftShadowMap !== undefined ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
            }
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            renderer.toneMappingExposure = 1.08;
            renderer.outputColorSpace = THREE.SRGBColorSpace;

            this.canvasHostEl.innerHTML = '';
            this.canvasHostEl.appendChild(renderer.domElement);
            this.renderer = renderer;
        } catch (_err) {
            this.renderer = null;
            if (this.canvasHostEl) {
                this.canvasHostEl.innerHTML = `
                    <div class="ks-webgl-fallback">
                        <div class="ks-webgl-fallback__card">
                            <div style="font-size:2rem;">🏀</div>
                            <h3>3D Hoops View Unavailable</h3>
                            <p>WebGL could not initialize on this device. Return to Sports Fest Grounds to view upcoming real-life Sports Fest events!</p>
                            <button type="button" class="eh-btn-primary" data-ks-action="close">Back to Island</button>
                        </div>
                    </div>
                `;
            }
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

    buildCourtScene() {
        this.teardownScene();
        if (!this.renderer) return;

        const isEco = String(this.options.graphicsMode || 'standard') === 'eco';
        const isRestMode = Boolean(this.options.isRestMode);

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(isRestMode ? 0x131630 : 0xfde6c4, 0.014);

        const aspect = Math.max(0.4, window.innerWidth / Math.max(1, window.innerHeight));
        const camera = new THREE.PerspectiveCamera(aspect < 0.85 ? Math.min(66, 50 + (0.85 - aspect) * 34) : 48, aspect, 0.1, 180);
        this.cameraZoomScale = 1.0;
        this.camera = camera;
        this.applyCourtCameraFraming();

        // Sky dome
        scene.add(createSkyDome(isRestMode));

        // Optional stars in Starry Rest Mode
        if (isRestMode) {
            const starCount = isEco ? 45 : 110;
            const starPos = new Float32Array(starCount * 3);
            for (let i = 0; i < starCount; i += 1) {
                const theta = (i * 2.39996) % (Math.PI * 2);
                const phi = 0.15 + ((i * 0.37) % 1.05);
                const r = 68;
                starPos[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
                starPos[i * 3 + 1] = Math.cos(phi) * r + 8;
                starPos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
            }
            const starGeo = new THREE.BufferGeometry();
            starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
            const starMat = new THREE.PointsMaterial({ color: 0xfef3c7, size: 0.42, transparent: true, opacity: 0.82 });
            scene.add(new THREE.Points(starGeo, starMat));
        }

        // v238 Crisp Renderer, Manila Time-of-Day Palette & Procedural Surface Maps (with safe headless fallback)
        const timePhase = isRestMode ? 'night' : String((this.options && this.options.timePhase) || 'day').toLowerCase();
        const _getPalette = typeof getSunlitAtmospherePalette === 'function'
            ? getSunlitAtmospherePalette
            : (typeof window !== 'undefined' && window.KoinoniaVisualPBR && window.KoinoniaVisualPBR.getSunlitAtmospherePalette);
        const crispPalette = typeof _getPalette === 'function' ? _getPalette(timePhase, isRestMode) : null;
        const _createMaps = typeof createStorybookSurfaceMaps === 'function'
            ? createStorybookSurfaceMaps
            : (typeof window !== 'undefined' && window.KoinoniaVisualPBR && window.KoinoniaVisualPBR.createStorybookSurfaceMaps);
        this.surfaceMaps = typeof _createMaps === 'function'
            ? _createMaps(THREE, { graphicsMode: isEco ? 'eco' : 'standard', seed: 248099 })
            : null;
        if (crispPalette && scene.fog && scene.fog.color && typeof scene.fog.color.setHex === 'function') {
            scene.fog.color.setHex(crispPalette.fogHex);
        }

        // Lighting via Main-Map Rig + v238 Crisp Shadow Calibration
        const _applyLight = typeof applyMainMapLightingAndAtmosphere === 'function'
            ? applyMainMapLightingAndAtmosphere
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.applyMainMapLightingAndAtmosphere);
        let crispSunLight = null;
        if (typeof _applyLight === 'function') {
            this.lightingHandle = _applyLight(THREE, scene, this.renderer, {
                preset: isRestMode ? 'twilight' : 'golden',
                ecoGraphics: isEco,
                isRestMode,
                hemiSky: crispPalette ? crispPalette.hemiSky : (isRestMode ? 0x93c5fd : 0xfff7ed),
                hemiGround: crispPalette ? crispPalette.hemiGround : (isRestMode ? 0x1e293b : 0x4c8d56),
                hemiIntensity: crispPalette ? crispPalette.hemiIntensity : (isRestMode ? 0.78 : 1.05),
                sunHex: crispPalette ? crispPalette.sunHex : (isRestMode ? 0xfdba74 : 0xfff1d6),
                sunIntensity: crispPalette ? crispPalette.sunIntensity : (isRestMode ? 1.15 : 1.55),
                sunPosition: [8, 15, 10],
                shadowExtent: 11,
                addFog: false,
                exposure: 1.08
            });
            crispSunLight = this.lightingHandle && this.lightingHandle.sunLight ? this.lightingHandle.sunLight : null;
        } else {
            scene.add(new THREE.HemisphereLight(
                crispPalette ? crispPalette.hemiSky : (isRestMode ? 0x93c5fd : 0xfff7ed),
                crispPalette ? crispPalette.hemiGround : (isRestMode ? 0x1e293b : 0x4c8d56),
                crispPalette ? crispPalette.hemiIntensity : (isRestMode ? 0.75 : 1.05)
            ));
            const sunLight = new THREE.DirectionalLight(
                crispPalette ? crispPalette.sunHex : (isRestMode ? 0xfdba74 : 0xfff1d6),
                crispPalette ? crispPalette.sunIntensity : (isRestMode ? 1.15 : 1.55)
            );
            sunLight.position.set(8, 15, 10);
            scene.add(sunLight);
            crispSunLight = sunLight;
        }
        const _configCrisp = typeof configureCrispRendererAndShadows === 'function'
            ? configureCrispRendererAndShadows
            : (typeof window !== 'undefined' && window.KoinoniaVisualPBR && window.KoinoniaVisualPBR.configureCrispRendererAndShadows);
        if (typeof _configCrisp === 'function') {
            _configCrisp(THREE, this.renderer, crispSunLight, {
                graphicsMode: isEco ? 'eco' : 'standard',
                isRestMode,
                timePhase
            });
        }

        // Main-Map Camera Rig for smooth drag-orbit, pinch-zoom, wheel zoom & recenter around the court
        const _createRig = typeof createMainMapCameraRig === 'function'
            ? createMainMapCameraRig
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createMainMapCameraRig);
        this.cameraRig = typeof _createRig === 'function' ? _createRig({
            canvas: this.renderer ? this.renderer.domElement : null,
            azimuth: 0,
            elevation: 0.08,
            radius: 9.2,
            minRadius: 5.5,
            maxRadius: 17.5,
            lookX: 0,
            lookY: 2.55,
            lookZ: -0.4,
            camHeightOffset: 0.12,
            shouldAllowOrbit: () => !(this.gameState && this.gameState.aiming)
        }) : null;

        if (isRestMode) {
            const flood = new THREE.PointLight(0xffb454, 2.2, 22);
            flood.position.set(0, 6.2, 1.5);
            scene.add(flood);
        }

        // Meadow Surround (v238 painterly grass surface map when available)
        const meadowMatOpts = { color: (this.surfaceMaps && this.surfaceMaps.sunlitGrassMap && !isRestMode) ? 0xffffff : (isRestMode ? 0x264b36 : 0x4c8d56), roughness: 0.92, flatShading: true };
        if (this.surfaceMaps && this.surfaceMaps.sunlitGrassMap && !isRestMode) meadowMatOpts.map = this.surfaceMaps.sunlitGrassMap;
        const meadow = new THREE.Mesh(
            new THREE.CircleGeometry(46, 32),
            new THREE.MeshStandardMaterial(meadowMatOpts)
        );
        meadow.rotation.x = -Math.PI / 2;
        meadow.position.y = -0.05;
        meadow.receiveShadow = true;
        scene.add(meadow);

        // Coastal Spectator Bleachers flanking the outdoor half-court
        const bleacherWoodMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78 });
        const bleacherFrameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
        for (const side of [-1, 1]) {
            for (let tier = 0; tier < 2; tier += 1) {
                const bench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 7.6), bleacherWoodMat);
                bench.position.set(side * (7.2 + tier * 0.72), 0.34 + tier * 0.42, 1.8);
                bench.receiveShadow = true;
                scene.add(bench);
            }
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 7.6), bleacherFrameMat);
            rail.position.set(side * 8.32, 0.55, 1.8);
            scene.add(rail);
        }

        // Low-poly Pine Tree Ring around the Outdoor Court (InstancedMesh for 60 FPS)
        const pinePositions = [
            [-9.5, -6.5, 1.1], [-6.8, -8.8, 1.25], [-2.5, -10.2, 1.0],
            [2.8, -10.0, 1.15], [7.2, -8.5, 1.2], [9.8, -5.5, 1.05],
            [-10.2, 0.5, 1.0], [10.4, 1.0, 1.1], [-9.2, 5.2, 0.95], [9.4, 5.6, 0.95]
        ];
        const trunkInst = new THREE.InstancedMesh(
            new THREE.CylinderGeometry(0.18, 0.28, 1.6, 6),
            new THREE.MeshStandardMaterial({ color: 0x6d4c3d, roughness: 0.9, flatShading: true }),
            pinePositions.length
        );
        const crownInst = new THREE.InstancedMesh(
            new THREE.ConeGeometry(1.25, 3.2, 7),
            new THREE.MeshStandardMaterial({ color: isRestMode ? 0x1e4d3a : 0x2f6f4e, roughness: 0.84, flatShading: true }),
            pinePositions.length
        );
        const dummy = new THREE.Object3D();
        for (let i = 0; i < pinePositions.length; i += 1) {
            const [px, pz, sc] = pinePositions[i];
            dummy.position.set(px, 0.8 * sc, pz);
            dummy.rotation.set(0, i * 0.7, 0);
            dummy.scale.setScalar(sc);
            dummy.updateMatrix();
            trunkInst.setMatrixAt(i, dummy.matrix);

            dummy.position.set(px, 2.55 * sc, pz);
            dummy.updateMatrix();
            crownInst.setMatrixAt(i, dummy.matrix);
        }
        trunkInst.instanceMatrix.needsUpdate = true;
        crownInst.instanceMatrix.needsUpdate = true;
        scene.add(trunkInst, crownInst);

        // Painted Outdoor Half-Court Slab (v238 cobblestone apron + crisp polygonOffset markings)
        const slabMatOpts = { color: (this.surfaceMaps && this.surfaceMaps.cobblestonePlazaMap) ? 0xfaf5ee : 0xe7ddd1, roughness: 0.86 };
        if (this.surfaceMaps && this.surfaceMaps.cobblestonePlazaMap) slabMatOpts.map = this.surfaceMaps.cobblestonePlazaMap;
        const slabBorder = new THREE.Mesh(
            new THREE.BoxGeometry(11.6, 0.14, 11.4),
            new THREE.MeshStandardMaterial(slabMatOpts)
        );
        slabBorder.position.set(0, 0.02, 2.2);
        slabBorder.receiveShadow = true;
        scene.add(slabBorder);

        const courtFloor = new THREE.Mesh(
            new THREE.BoxGeometry(10.4, 0.04, 10.2),
            new THREE.MeshStandardMaterial({ color: 0xc86432, roughness: 0.74 })
        );
        courtFloor.position.set(0, 0.1, 2.2);
        courtFloor.receiveShadow = true;
        scene.add(courtFloor);

        // Painted Key Lane
        const keyLane = new THREE.Mesh(
            new THREE.BoxGeometry(3.4, 0.02, 4.9),
            new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.7 })
        );
        keyLane.position.set(0, 0.13, 0.95);
        keyLane.receiveShadow = true;
        scene.add(keyLane);

        // Court Lines (polygonOffset anti-flicker separation)
        const lineMat = new THREE.MeshBasicMaterial({ color: 0xfff7ed, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
        const ftLine = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.015, 0.09), lineMat);
        ftLine.position.set(0, 0.145, 3.4);
        const baseline = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.015, 0.09), lineMat);
        baseline.position.set(0, 0.145, -1.55);
        const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.015, 9.8), lineMat);
        sideL.position.set(-5.0, 0.145, 2.2);
        const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.015, 9.8), lineMat);
        sideR.position.set(5.0, 0.145, 2.2);
        const keyCircle = new THREE.Mesh(
            new THREE.RingGeometry(1.62, 1.72, 28),
            new THREE.MeshBasicMaterial({ color: 0xfff7ed, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
        );
        keyCircle.rotation.x = -Math.PI / 2;
        keyCircle.position.set(0, 0.146, 3.4);
        scene.add(ftLine, baseline, sideL, sideR, keyCircle);

        // Hoop Stanchion + Backboard + Shooter Square + Orange Rim + Animated Net
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.42 });
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.85, 8), poleMat);
        pole.position.set(0, 1.95, -2.15);
        pole.castShadow = !isEco;
        scene.add(pole);

        const pad = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.26, 1.7, 8),
            new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.72 })
        );
        pad.position.set(0, 0.9, -2.15);
        scene.add(pad);

        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 1.15), poleMat);
        arm.position.set(0, 3.55, -1.62);
        scene.add(arm);

        const backboard = new THREE.Mesh(
            new THREE.BoxGeometry(2.15, 1.38, 0.09),
            new THREE.MeshStandardMaterial({
                color: 0xfafaf9,
                roughness: 0.24,
                metalness: 0.08
            })
        );
        backboard.position.set(0, 3.62, BACKBOARD_Z);
        backboard.castShadow = !isEco;
        scene.add(backboard);

        const boardFrame = new THREE.Mesh(
            new THREE.BoxGeometry(2.24, 1.46, 0.05),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
        );
        boardFrame.position.set(0, 3.62, BACKBOARD_Z - 0.04);
        scene.add(boardFrame);

        const shooterSq = new THREE.Mesh(
            new THREE.BoxGeometry(0.76, 0.52, 0.105),
            new THREE.MeshBasicMaterial({ color: 0xea580c })
        );
        shooterSq.position.set(0, 3.44, BACKBOARD_Z + 0.005);
        scene.add(shooterSq);

        const shooterInner = new THREE.Mesh(
            new THREE.BoxGeometry(0.62, 0.4, 0.11),
            new THREE.MeshBasicMaterial({ color: 0xfafaf9 })
        );
        shooterInner.position.set(0, 3.44, BACKBOARD_Z + 0.008);
        scene.add(shooterInner);

        const rimMesh = new THREE.Mesh(
            new THREE.TorusGeometry(0.41, 0.048, 8, 22),
            new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xc2410c, emissiveIntensity: 0.28, roughness: 0.3 })
        );
        rimMesh.rotation.x = Math.PI / 2;
        rimMesh.position.set(HOOP_POS.x, HOOP_POS.y, HOOP_POS.z);
        scene.add(rimMesh);

        const netMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.39, 0.23, 0.62, 12, 1, true),
            new THREE.MeshStandardMaterial({
                color: 0xffffff,
                roughness: 0.8,
                wireframe: true
            })
        );
        netMesh.position.set(HOOP_POS.x, HOOP_POS.y - 0.33, HOOP_POS.z);
        scene.add(netMesh);

        // Festive Sports Fest Pennant String overhead (InstancedMesh)
        const pennantCount = 10;
        const penGeo = new THREE.ConeGeometry(0.22, 0.48, 3);
        penGeo.rotateZ(Math.PI);
        const penMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: 0xf97316,
            emissiveIntensity: isRestMode ? 0.8 : 0.22,
            roughness: 0.45,
            flatShading: true
        });
        const penInst = new THREE.InstancedMesh(penGeo, penMat, pennantCount);
        const penCol = new THREE.Color();
        const penPalette = [0xf97316, 0xfacc15, 0x38bdf8, 0xfb7185, 0x34d399];
        for (let i = 0; i < pennantCount; i += 1) {
            const f = (i + 0.5) / pennantCount;
            const px = -5.2 + f * 10.4;
            const sag = Math.sin(f * Math.PI) * 0.48;
            dummy.position.set(px, 5.15 - sag, -2.2);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 0.3);
            dummy.updateMatrix();
            penInst.setMatrixAt(i, dummy.matrix);
            penCol.setHex(penPalette[i % penPalette.length]);
            penInst.setColorAt(i, penCol);
        }
        penInst.instanceMatrix.needsUpdate = true;
        if (penInst.instanceColor) penInst.instanceColor.needsUpdate = true;
        scene.add(penInst);

        // Basketball Mesh (low-poly sphere + dark seam rings)
        const ballGroup = new THREE.Group();
        const ballSphere = new THREE.Mesh(
            new THREE.SphereGeometry(BALL_RADIUS, 16, 12),
            new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55 })
        );
        ballSphere.castShadow = !isEco;
        const seamMat = new THREE.MeshBasicMaterial({ color: 0x292524 });
        const seam1 = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS + 0.004, 0.011, 5, 20), seamMat);
        const seam2 = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS + 0.004, 0.011, 5, 20), seamMat);
        seam2.rotation.y = Math.PI / 2;
        ballGroup.add(ballSphere, seam1, seam2);
        ballGroup.position.set(BALL_START.x, BALL_START.y, BALL_START.z);
        scene.add(ballGroup);

        // Subtle Dotted Aiming Arc Preview (InstancedMesh, 10 dots)
        const arcDotCount = 10;
        const arcDots = new THREE.InstancedMesh(
            new THREE.SphereGeometry(0.055, 7, 6),
            new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.8 }),
            arcDotCount
        );
        scene.add(arcDots);

        // Custom Player Shooter Avatar standing beside the free-throw line (universal Main-Map avatar carry-over!)
        this.playerAvatarRoot = null;
        this.playerAvatarHandle = null;
        const cleanAvatar = this.playerAvatarConfig || this.resolveAvatarConfig(this.options && (this.options.avatar || this.options.avatarConfig));
        const _createAvatar = typeof createActivePlayerAvatar === 'function'
            ? createActivePlayerAvatar
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createActivePlayerAvatar);
        const builtAvatar = typeof _createAvatar === 'function' ? _createAvatar(THREE, {
            avatarConfig: cleanAvatar,
            displayName: (this.options && this.options.displayName) || 'Friend',
            scale: 1.05,
            castShadow: !isEco,
            showNameTag: false
        }) : null;
        if (builtAvatar && builtAvatar.group) {
            const avatarRoot = builtAvatar.group;
            avatarRoot.position.set(-0.92, 0.02, BALL_START.z + 0.55);
            avatarRoot.rotation.y = Math.PI - 0.18;
            if (!avatarRoot.userData) avatarRoot.userData = {};
            avatarRoot.userData.appliedAvatarConfig = { ...builtAvatar.avatarConfig };
            avatarRoot.userData.displayName = builtAvatar.displayName;
            scene.add(avatarRoot);
            this.playerAvatarRoot = avatarRoot;
            this.playerAvatarHandle = builtAvatar;
            this.playerAvatarConfig = { ...builtAvatar.avatarConfig };
        } else {
            const avatarApi = (typeof window !== 'undefined' && window.KoinoniaAvatar) || (typeof globalThis !== 'undefined' && globalThis.KoinoniaAvatar) || null;
            const buildAvatarFn = avatarApi && (typeof avatarApi.buildAvatarParts === 'function' ? avatarApi.buildAvatarParts : null);
            if (buildAvatarFn) {
                try {
                    const built = buildAvatarFn(THREE, cleanAvatar, { scale: 1.05, castShadow: !isEco });
                    const avatarRoot = (built && built.root) || built;
                    if (avatarRoot) {
                        avatarRoot.position.set(-0.92, 0.02, BALL_START.z + 0.55);
                        avatarRoot.rotation.y = Math.PI - 0.18;
                        avatarRoot.userData = avatarRoot.userData || {};
                        avatarRoot.userData.appliedAvatarConfig = { ...cleanAvatar };
                        scene.add(avatarRoot);
                        this.playerAvatarRoot = avatarRoot;
                    }
                } catch (_err) {}
            }
        }

        // Subtle Particle Burst Group for Made Baskets
        const burstGroup = new THREE.Group();
        scene.add(burstGroup);

        this.scene = scene;
        this.camera = camera;
        this.applyCourtCameraFraming();
        this.courtCtx = {
            ballGroup,
            rimMesh,
            netMesh,
            arcDots,
            arcDotCount,
            burstGroup,
            burstParticles: [],
            playerAvatarRoot: this.playerAvatarRoot,
            isEco
        };
        this.updateAimArcPreview();
    },

    teardownScene() {
        if (this.cameraRig && typeof this.cameraRig.dispose === 'function') {
            try { this.cameraRig.dispose(); } catch (_err) {}
            this.cameraRig = null;
        }
        if (this.playerAvatarHandle && typeof this.playerAvatarHandle.dispose === 'function') {
            try { this.playerAvatarHandle.dispose(); } catch (_err) {}
            this.playerAvatarHandle = null;
        }
        if (this.lightingHandle && typeof this.lightingHandle.dispose === 'function') {
            try { this.lightingHandle.dispose(); } catch (_err) {}
            this.lightingHandle = null;
        }
        if (this.surfaceMaps && typeof this.surfaceMaps.dispose === 'function') {
            try { this.surfaceMaps.dispose(); } catch (_err) {}
            this.surfaceMaps = null;
        }
        if (this.zoomBadgeTimer) {
            clearTimeout(this.zoomBadgeTimer);
            this.zoomBadgeTimer = null;
        }
        if (this.sidelinePeers && this.sidelinePeers.size > 0) {
            for (const peer of this.sidelinePeers.values()) {
                if (this.scene && peer && peer.group) {
                    try { this.scene.remove(peer.group); } catch (_err) {}
                }
                if (peer && peer.handle && typeof peer.handle.dispose === 'function') {
                    try { peer.handle.dispose(); } catch (_err) {}
                }
            }
            this.sidelinePeers.clear();
        }
        if (this.playerAvatarRoot) {
            const avatarApi = (typeof window !== 'undefined' && window.KoinoniaAvatar)
                || (typeof globalThis !== 'undefined' && globalThis.KoinoniaAvatar)
                || null;
            if (avatarApi && typeof avatarApi.disposeAvatarParts === 'function') {
                try { avatarApi.disposeAvatarParts(this.playerAvatarRoot); } catch (_err) {}
            }
            this.playerAvatarRoot = null;
        }
        if (this.courtCtx && this.courtCtx.burstGroup) {
            while (this.courtCtx.burstGroup.children.length > 0) {
                const c = this.courtCtx.burstGroup.children[0];
                this.courtCtx.burstGroup.remove(c);
                disposeObjectTree(c);
            }
            this.courtCtx.burstParticles = [];
        }
        if (this.scene) {
            disposeObjectTree(this.scene);
            this.scene = null;
        }
        this.camera = null;
        this.courtCtx = null;
    },

    updateAimArcPreview() {
        const ctx = this.courtCtx;
        const gs = this.gameState;
        if (!ctx || !ctx.arcDots) return;
        const showArc = gs.phase === 'ready';
        ctx.arcDots.visible = showArc;
        if (!showArc) return;

        const vel = createHoopsBallisticVelocity(gs.aim, gs.power);
        const dummy = new THREE.Object3D();
        const startX = BALL_START.x + gs.aim * 0.25;
        for (let i = 0; i < ctx.arcDotCount; i += 1) {
            const frac = (i + 1) / (ctx.arcDotCount + 1);
            const t = frac * vel.flightTime * 0.72;
            const px = startX + vel.vx * t;
            const py = BALL_START.y + vel.vy * t + 0.5 * GRAVITY * t * t;
            const pz = BALL_START.z + vel.vz * t;
            dummy.position.set(px, Math.max(0.25, py), pz);
            const sc = Math.max(0.45, 1.15 - frac * 0.6);
            dummy.scale.setScalar(sc);
            dummy.updateMatrix();
            ctx.arcDots.setMatrixAt(i, dummy.matrix);
        }
        ctx.arcDots.instanceMatrix.needsUpdate = true;
    },

    spawnMakeParticles(isSwish) {
        const ctx = this.courtCtx;
        if (!ctx || !ctx.burstGroup) return;
        const count = ctx.isEco ? (isSwish ? 10 : 6) : (isSwish ? 22 : 12);
        for (let i = 0; i < count; i += 1) {
            const ang = (i / count) * Math.PI * 2 + Math.random() * 0.35;
            const speed = 1.6 + Math.random() * 2.1;
            const color = isSwish
                ? (i % 2 === 0 ? 0xfef08a : 0xf97316)
                : (i % 2 === 0 ? 0xfdba74 : 0x38bdf8);
            const mesh = new THREE.Mesh(
                new THREE.OctahedronGeometry(isSwish ? 0.11 : 0.085, 0),
                new THREE.MeshBasicMaterial({
                    color,
                    transparent: true,
                    opacity: 0.95,
                    depthWrite: false
                })
            );
            mesh.position.set(HOOP_POS.x, HOOP_POS.y, HOOP_POS.z);
            ctx.burstGroup.add(mesh);
            ctx.burstParticles.push({
                mesh,
                vx: Math.cos(ang) * speed,
                vy: 2.1 + Math.random() * 2.4,
                vz: Math.sin(ang) * speed,
                age: 0,
                duration: 0.75 + Math.random() * 0.25
            });
        }
    },

    launchShot(aimOverride = null, powerOverride = null, opts = {}) {
        const gs = this.gameState;
        const isRemote = Boolean(opts && opts.remote);
        const sd = this.mpState.showdown;
        if (!isRemote && sd.active && (!sd.isMyTurn || sd.awaitingServerTurn || sd.status !== 'playing')) {
            return;
        }
        if (gs.phase !== 'ready' || (!sd.active && gs.shotsTaken >= SHOTS_PER_ROUND)) return;

        if (aimOverride !== null && Number.isFinite(Number(aimOverride))) {
            gs.aim = Math.max(-1, Math.min(1, Number(aimOverride)));
        }
        if (powerOverride !== null && Number.isFinite(Number(powerOverride))) {
            gs.power = Math.max(0.22, Math.min(1, Number(powerOverride)));
        }
        gs.charging = false;

        const vel = createHoopsBallisticVelocity(gs.aim, gs.power);
        gs.ballPos = { x: BALL_START.x + gs.aim * 0.25, y: BALL_START.y, z: BALL_START.z };
        gs.ballVel = { x: vel.vx, y: vel.vy, z: vel.vz };
        gs.ballCheckedHoop = false;
        gs.ballHitBackboard = false;
        gs.ballMadeThisShot = false;
        gs.ballSwishThisShot = false;
        gs.ballBounceCount = 0;
        gs.remoteFlight = isRemote;
        if (!sd.active) {
            gs.shotsTaken += 1;
        }
        gs.phase = 'flying';
        this.audio.playRelease();
        this.updateAimArcPreview();
        this.updateHudCountersLive();
    },

    setShotBanner(text, tone = 'warm') {
        this.gameState.shotResultBanner = text;
        this.gameState.shotResultTone = tone;
        this.gameState.bannerTimer = 1.25;
        const bannerEl = this.hudEl && this.hudEl.querySelector('[data-ks-banner]');
        if (bannerEl) {
            bannerEl.textContent = text;
            bannerEl.className = `ks-shot-banner ks-shot-banner--${tone}`;
            bannerEl.hidden = !text;
        }
    },

    stepPhysics(dt) {
        const gs = this.gameState;
        const ctx = this.courtCtx;
        if (!ctx) return;

        // Update burst particles
        for (let i = ctx.burstParticles.length - 1; i >= 0; i -= 1) {
            const p = ctx.burstParticles[i];
            p.age += dt;
            const u = p.age / p.duration;
            if (u >= 1) {
                ctx.burstGroup.remove(p.mesh);
                disposeObjectTree(p.mesh);
                ctx.burstParticles.splice(i, 1);
                continue;
            }
            p.mesh.position.x += p.vx * dt;
            p.mesh.position.y += p.vy * dt;
            p.mesh.position.z += p.vz * dt;
            p.vy -= 7.2 * dt;
            p.mesh.rotation.y += dt * 7;
            p.mesh.material.opacity = Math.max(0, 1 - u);
            p.mesh.scale.setScalar(Math.max(0.15, 1 - u * 0.7));
        }

        // Net flare animation
        if (gs.netFlare > 0) {
            gs.netFlare = Math.max(0, gs.netFlare - dt * 2.4);
            const flare = 1 + Math.sin(gs.netFlare * Math.PI) * 0.28;
            ctx.netMesh.scale.set(flare, 1 - Math.sin(gs.netFlare * Math.PI) * 0.14, flare);
        } else {
            ctx.netMesh.scale.set(1, 1, 1);
        }

        // Fade banner
        if (gs.bannerTimer > 0) {
            gs.bannerTimer = Math.max(0, gs.bannerTimer - dt);
            if (gs.bannerTimer === 0) {
                const bannerEl = this.hudEl && this.hudEl.querySelector('[data-ks-banner]');
                if (bannerEl) bannerEl.hidden = true;
            }
        }

        // Power bar oscillation while holding Shoot / Space
        if (gs.phase === 'ready' && gs.charging) {
            gs.power += gs.chargeDir * dt * 1.15;
            if (gs.power >= 1) {
                gs.power = 1;
                gs.chargeDir = -1;
            } else if (gs.power <= 0.22) {
                gs.power = 0.22;
                gs.chargeDir = 1;
            }
            this.updatePowerMeterLive();
            this.updateAimArcPreview();
        }

        if (gs.phase === 'ready') {
            ctx.ballGroup.position.set(
                BALL_START.x + gs.aim * 0.25,
                BALL_START.y + Math.sin(this.elapsedSec * 3.4) * 0.05,
                BALL_START.z
            );
            ctx.ballGroup.rotation.set(0, this.elapsedSec * 0.6, 0);
            return;
        }

        if (gs.phase === 'flying') {
            const prevY = gs.ballPos.y;
            gs.ballVel.y += GRAVITY * dt;
            gs.ballPos.x += gs.ballVel.x * dt;
            gs.ballPos.y += gs.ballVel.y * dt;
            gs.ballPos.z += gs.ballVel.z * dt;

            ctx.ballGroup.position.set(gs.ballPos.x, gs.ballPos.y, gs.ballPos.z);
            ctx.ballGroup.rotation.x -= dt * 9.5;
            ctx.ballGroup.rotation.z -= gs.ballVel.x * dt * 0.9;

            // Backboard collision check
            if (!gs.ballHitBackboard && gs.ballPos.z <= BACKBOARD_Z + BALL_RADIUS
                && gs.ballPos.y >= 2.9 && gs.ballPos.y <= 4.35
                && Math.abs(gs.ballPos.x) <= 1.12) {
                gs.ballHitBackboard = true;
                gs.ballPos.z = BACKBOARD_Z + BALL_RADIUS + 0.01;
                gs.ballVel.z = Math.abs(gs.ballVel.z) * 0.42;
                gs.ballVel.x *= 0.68;
                gs.ballVel.y *= 0.78;
                this.audio.playBackboard();
            }

            // Hoop plane crossing check (descending through rim plane y = HOOP_POS.y)
            if (!gs.ballCheckedHoop && prevY >= HOOP_POS.y && gs.ballPos.y <= HOOP_POS.y && gs.ballVel.y < 0) {
                gs.ballCheckedHoop = true;
                const lateralDist = Math.hypot(gs.ballPos.x - HOOP_POS.x, gs.ballPos.z - HOOP_POS.z);

                if (lateralDist <= 0.24 && !gs.ballHitBackboard) {
                    // Clean Swish!
                    gs.ballMadeThisShot = true;
                    gs.ballSwishThisShot = true;
                    gs.ballPos.x = HOOP_POS.x;
                    gs.ballPos.z = HOOP_POS.z;
                    gs.ballVel.x *= 0.12;
                    gs.ballVel.z *= 0.12;
                    gs.ballVel.y = Math.min(-3.0, gs.ballVel.y * 0.65);
                    this.recordShotOutcome({ made: true, swish: true, bank: false });
                } else if (lateralDist <= 0.46) {
                    // Soft Rim-In / Backboard Bank Bucket!
                    gs.ballMadeThisShot = true;
                    gs.ballSwishThisShot = false;
                    gs.ballPos.x = HOOP_POS.x + (gs.ballPos.x - HOOP_POS.x) * 0.3;
                    gs.ballPos.z = HOOP_POS.z + (gs.ballPos.z - HOOP_POS.z) * 0.3;
                    gs.ballVel.x *= 0.18;
                    gs.ballVel.z *= 0.18;
                    gs.ballVel.y = -2.8;
                    this.recordShotOutcome({ made: true, swish: false, bank: gs.ballHitBackboard });
                } else if (lateralDist <= 0.8) {
                    // Rim Clank bounce!
                    const nx = (gs.ballPos.x - HOOP_POS.x) / Math.max(0.05, lateralDist);
                    const nz = (gs.ballPos.z - HOOP_POS.z) / Math.max(0.05, lateralDist);
                    gs.ballVel.x = nx * 2.8;
                    gs.ballVel.z = nz * 2.8 + 0.9;
                    gs.ballVel.y = 3.2;
                    this.audio.playRimClank();
                    this.recordShotOutcome({ made: false, swish: false, clank: true });
                } else {
                    this.recordShotOutcome({ made: false, swish: false, clank: false });
                }
            }

            // Floor bounce
            if (gs.ballPos.y <= 0.12 + BALL_RADIUS) {
                gs.ballPos.y = 0.12 + BALL_RADIUS;
                gs.ballVel.y = Math.abs(gs.ballVel.y) * 0.52;
                gs.ballVel.x *= 0.78;
                gs.ballVel.z *= 0.78;
                gs.ballBounceCount += 1;
                if (gs.ballBounceCount === 1) {
                    this.audio.playBounce();
                }
                if (!gs.ballCheckedHoop) {
                    gs.ballCheckedHoop = true;
                    this.recordShotOutcome({ made: false, swish: false, clank: false });
                }
                if (gs.ballBounceCount >= 2 || Math.abs(gs.ballVel.y) < 1.1) {
                    gs.phase = 'resolving';
                    gs.resolveTimer = 0.42;
                }
            }

            // Out-of-bounds safety cap
            if (gs.ballPos.z < -7.5 || gs.ballPos.z > 10 || Math.abs(gs.ballPos.x) > 9) {
                if (!gs.ballCheckedHoop) {
                    gs.ballCheckedHoop = true;
                    this.recordShotOutcome({ made: false, swish: false, clank: false });
                }
                gs.phase = 'resolving';
                gs.resolveTimer = 0.35;
            }
            return;
        }

        if (gs.phase === 'resolving') {
            gs.resolveTimer -= dt;
            if (gs.resolveTimer <= 0) {
                if (!this.mpState.showdown.active && gs.shotsTaken >= SHOTS_PER_ROUND) {
                    this.finishRound();
                } else {
                    gs.remoteFlight = false;
                    this.resetBallToLine();
                    this.updateAimArcPreview();
                    this.updateHudCountersLive();
                }
            }
        }
        if (this.sidelinePeers && this.sidelinePeers.size > 0) {
            for (const peer of this.sidelinePeers.values()) {
                if (!peer || !peer.group) continue;
                if (peer.cheerTimer > 0) {
                    peer.cheerTimer = Math.max(0, peer.cheerTimer - dt);
                    peer.group.position.y = 0.02 + Math.abs(Math.sin(peer.cheerTimer * 14)) * 0.35;
                } else {
                    peer.group.position.y = 0.02;
                }
            }
        }
        if (this.mpState.showdown.active) {
            this.updateShowdownHudLive();
        }
    },

    recordShotOutcome({ made, swish, bank = false, clank = false }) {
        const gs = this.gameState;
        const sd = this.mpState.showdown;
        if (gs.remoteFlight) {
            if (made) {
                gs.netFlare = 1.0;
                this.spawnMakeParticles(swish);
                this.triggerSidelineCheer();
            }
            return;
        }
        let earnedPts = 0;
        if (made) {
            gs.shotsMade += 1;
            gs.streak += 1;
            if (gs.streak > gs.maxStreak) gs.maxStreak = gs.streak;
            const streakBonus = gs.streak >= 2 ? STREAK_BONUS_STEP : 0;
            const swishBonus = swish ? SWISH_BONUS_POINTS : 0;
            if (swish) gs.swishes += 1;
            const pts = BASE_POINTS_PER_MAKE + swishBonus + streakBonus;
            earnedPts = Math.min(20, pts);
            gs.score += pts;
            if (gs.score > gs.personalBest) gs.personalBest = gs.score;
            gs.netFlare = 1.0;
            this.spawnMakeParticles(swish);
            this.triggerSidelineCheer(this.mpState.selfTeam);
            if (swish) {
                this.audio.playSwish(gs.streak);
                this.setShotBanner(
                    gs.streak >= 2 ? `🔥 CLEAN SWISH! +${pts} (×${gs.streak} Streak!)` : `✨ CLEAN SWISH! +${pts}`,
                    'swish'
                );
            } else {
                this.audio.playBucket(gs.streak);
                const label = bank ? '🏀 BANK SHOT!' : '🏀 BUCKET!';
                this.setShotBanner(
                    gs.streak >= 2 ? `${label} +${pts} (×${gs.streak} Streak!)` : `${label} +${pts}`,
                    'make'
                );
            }
        } else {
            gs.streak = 0;
            this.setShotBanner(clank ? '💥 Rim Clank — Next Shot!' : '💨 Off Target — Adjust Aim!', 'miss');
        }
        if (sd.active && sd.isMyTurn && this.mpState.connected && this.mpState.room) {
            sd.awaitingServerTurn = true;
            this.sendWs({
                type: 'turn_shot',
                scored: Boolean(made),
                points: made ? earnedPts : 0,
                quality: swish ? 'swish' : (made ? (bank ? 'bank' : 'bucket') : (clank ? 'clank' : 'miss')),
                aimX: gs.aim,
                power: gs.power
            });
        }
        this.updateHudCountersLive();
    },

    finishRound() {
        const gs = this.gameState;
        gs.phase = 'finished';
        gs.charging = false;
        this.audio.playRoundEnd();
        this.renderSummarySheet();
        void this.submitCompletedRound();
    },

    async refreshOverviewSilent() {
        const isPublic = Boolean(this.options && (this.options.publicMode || this.options.actorMode === 'guest'));
        try {
            if (isPublic) {
                const res = await fetch('/api/koinonia/public/sports/leaderboard', { credentials: 'same-origin', cache: 'no-store' });
                const data = await res.json().catch(() => null);
                if (res.ok && data && data.ok) {
                    this.gameState.overviewData = {
                        publicMode: true,
                        leaderboard: Array.isArray(data.entries) ? data.entries : [],
                        personalBest: { bestScore: this.gameState.personalBest }
                    };
                    if (this.gameState.phase === 'finished') this.renderSummarySheet();
                }
                return;
            }
            const res = await fetch('/api/koinonia/sports/overview', { credentials: 'same-origin' });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
                this.gameState.overviewData = data;
                if (data.personalBest && data.personalBest.bestScore > this.gameState.personalBest) {
                    this.gameState.personalBest = data.personalBest.bestScore;
                }
                if (Array.isArray(data.opponents) && data.opponents.length > 0 && !this.gameState.selectedOpponentId) {
                    this.gameState.selectedOpponentId = data.opponents[0].youthId;
                }
                this.updateHudCountersLive();
                if (this.gameState.phase === 'finished') {
                    this.renderSummarySheet();
                }
            }
        } catch (_err) {}
    },

    async submitCompletedRound() {
        const gs = this.gameState;
        if (gs.submitting) return;
        gs.submitting = true;
        gs.submitError = '';
        this.renderSummarySheet();

        const isPublic = Boolean(this.options && (this.options.publicMode || this.options.actorMode === 'guest'));
        const isChallenge = !isPublic && Boolean(gs.challengeContext && gs.challengeContext.id);
        const url = isPublic
            ? '/api/koinonia/public/sports/score'
            : (isChallenge
                ? `/api/koinonia/sports/challenges/${Number(gs.challengeContext.id)}/submit`
                : '/api/koinonia/sports/scores');

        const payload = {
            gameSlug: 'free-throw-hoops',
            mode: isChallenge ? 'challenge' : 'solo',
            score: gs.score,
            shotsMade: gs.shotsMade,
            shotsTotal: SHOTS_PER_ROUND,
            maxStreak: gs.maxStreak
        };

        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Idempotency-Key': generateIdempotencyKey(isChallenge ? 'hoops-ch' : 'hoops-score')
                },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.ok) {
                gs.submitResult = data;
                const reportedBest = typeof data.personalBest === 'number'
                    ? data.personalBest
                    : Number(data.personalBest && data.personalBest.bestScore) || 0;
                if (reportedBest > gs.personalBest) {
                    gs.personalBest = reportedBest;
                }
                if (isPublic && this.options && typeof this.options.onPublicRoundComplete === 'function') {
                    this.options.onPublicRoundComplete(data);
                }
                await this.refreshOverviewSilent();
            } else {
                gs.submitError = (data && data.error) || 'Could not sync round score right now.';
            }
        } catch (_err) {
            gs.submitError = 'Offline — your round finished locally, connect to sync scores & challenges.';
        } finally {
            gs.submitting = false;
            if (this.isOpenFlag && gs.phase === 'finished') {
                this.renderSummarySheet();
            }
        }
    },

    async sendFriendChallenge() {
        const gs = this.gameState;
        if (gs.sendingChallenge) return;
        const oppId = Number(gs.selectedOpponentId);
        if (!Number.isInteger(oppId) || oppId <= 0) {
            gs.challengeError = 'Please choose a friend first.';
            this.renderSummarySheet();
            return;
        }
        gs.sendingChallenge = true;
        gs.challengeError = '';
        gs.challengeSentMsg = '';
        this.renderSummarySheet();

        try {
            const res = await fetch('/api/koinonia/sports/challenges', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Idempotency-Key': generateIdempotencyKey('hoops-invite')
                },
                credentials: 'same-origin',
                body: JSON.stringify({
                    gameSlug: 'free-throw-hoops',
                    opponentId: oppId,
                    presetPhrase: gs.selectedPhrase || PRESET_CHALLENGE_PHRASES[0],
                    score: gs.score,
                    shotsMade: gs.shotsMade,
                    shotsTotal: SHOTS_PER_ROUND,
                    maxStreak: gs.maxStreak
                })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.ok) {
                const oppName = (data.challenge && data.challenge.opponentName) || 'your friend';
                gs.challengeSentMsg = `🤝 Sent "${gs.selectedPhrase}" to ${oppName}!`;
                await this.refreshOverviewSilent();
            } else {
                gs.challengeError = (data && data.error) || 'Unable to send friendly challenge right now.';
            }
        } catch (_err) {
            gs.challengeError = 'Sending friend challenges requires an internet connection.';
        } finally {
            gs.sendingChallenge = false;
            if (this.isOpenFlag && gs.phase === 'finished') {
                this.renderSummarySheet();
            }
        }
    },

    applyCourtCameraFraming() {
        if (!this.camera) return;
        const w = (this.canvasHostEl && this.canvasHostEl.clientWidth) || (typeof window !== 'undefined' && window.innerWidth) || 640;
        const h = (this.canvasHostEl && this.canvasHostEl.clientHeight) || (typeof window !== 'undefined' && window.innerHeight) || 480;
        const aspect = Math.max(0.38, w / Math.max(1, h));
        const isPortrait = aspect < 0.85;
        const zScale = Math.max(0.60, Math.min(1.85, Number(this.cameraZoomScale) || 1.0));
        this.cameraZoomScale = Math.round(zScale * 100) / 100;
        const vFov = isPortrait ? Math.min(64, 52 + (0.85 - aspect) * 26) : 48;
        this.camera.fov = vFov;
        this.camera.aspect = aspect;
        const tanHalfV = Math.tan((vFov * Math.PI / 180) * 0.5);
        const lookY = isPortrait ? 2.45 : 2.65;
        const lookZ = -0.4;
        const baseY = isPortrait ? 2.95 : 2.72;
        const reqDist = isPortrait ? (2.6 / Math.max(0.22, tanHalfV * aspect)) : 9.05;
        const baseZ = isPortrait ? Math.max(9.2, Math.min(11.4, -0.4 + reqDist)) : 8.65;
        this.camera.position.set(
            0,
            lookY + (baseY - lookY) * (0.72 + 0.28 * zScale),
            lookZ + (baseZ - lookZ) * zScale
        );
        this.camera.lookAt(0, lookY, lookZ);
        this.camera.updateProjectionMatrix();
    },

    showZoomFeedback(scale) {
        const badge = this.hudEl && this.hudEl.querySelector('[data-ks-zoom-badge]');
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
        this.cameraZoomScale = Math.max(0.60, Math.min(1.85, (Number(this.cameraZoomScale) || 1.0) + (Number(delta) || 0)));
        if (this.cameraRig) {
            this.cameraRig.zoomBy((Number(delta) || 0) * 8.0);
        }
        this.applyCourtCameraFraming();
        this.showZoomFeedback(this.cameraZoomScale);
        return this.cameraZoomScale;
    },

    resetCamera() {
        this.cameraZoomScale = 1.0;
        if (this.cameraRig) {
            this.cameraRig.recenter(null, { immediate: true });
        }
        this.applyCourtCameraFraming();
        this.showZoomFeedback(this.cameraZoomScale);
        return this.cameraZoomScale;
    },

    getCameraState() {
        return {
            zoomScale: this.cameraZoomScale,
            fov: this.camera ? this.camera.fov : 48,
            aspect: this.camera ? this.camera.aspect : 1.33,
            position: this.camera && this.camera.position
                ? { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z }
                : null
        };
    },

    getPlayerAvatarConfig() {
        return this.playerAvatarConfig ? { ...this.playerAvatarConfig } : null;
    },

    setGuideOpen(flag) {
        this.pausedByGuide = Boolean(flag);
        const modal = this.hudEl && this.hudEl.querySelector('[data-ks-guide-modal]');
        if (modal) modal.hidden = !this.pausedByGuide;
        if (!this.pausedByGuide && !this.pausedByLobby) {
            this.lastFrameMs = performance.now();
        }
    },

    resetShowdownState() {
        this.mpState.showdown = {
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
        };
    },

    setLobbyOpen(flag) {
        this.mpState.lobbyOpen = Boolean(flag);
        this.pausedByLobby = this.mpState.lobbyOpen;
        if (!this.mpState.lobbyOpen) {
            this.mpState.preGameWaiting = false;
            this.lastFrameMs = performance.now();
        }
        const panel = this.hudEl && this.hudEl.querySelector('[data-ks-mp-panel]');
        if (panel) {
            panel.hidden = !this.mpState.lobbyOpen;
            if (this.mpState.lobbyOpen) this.updateLobbyDom();
        }
    },

    setCheerTrayOpen(flag) {
        this.mpState.cheerTrayOpen = Boolean(flag);
        const tray = this.hudEl && this.hudEl.querySelector('[data-ks-cheer-tray]');
        if (tray) tray.hidden = !this.mpState.cheerTrayOpen;
    },

    updatePingMs(rttMs) {
        const safeMs = Number.isFinite(Number(rttMs)) ? Math.max(1, Math.round(Number(rttMs))) : null;
        this.mpState.pingMs = safeMs;
        if (!this.options || !this.options.showPingBadge || !this.hudEl) return;
        const chip = this.hudEl.querySelector('[data-ks-ping-chip]');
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
        const el = this.hudEl && this.hudEl.querySelector('[data-ks-reconnect-pill]');
        if (!el) return;
        el.hidden = !visible;
        el.textContent = text;
    },

    getSportsWsUrl() {
        if (this.options && typeof this.options.wsUrl === 'string' && this.options.wsUrl) return this.options.wsUrl;
        if (typeof window === 'undefined' || !window.location || !window.location.host) return null;
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${proto}//${window.location.host}/ws/koinonia/sports`;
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
            this.resetShowdownState();
            this.syncSidelinePeers([]);
            this.updatePingMs(null);
            this.updateReconnectPill(false);
            this.updateShowdownHudLive();
            this.renderSquadChatDrawer();
        }
    },

    ensureSportsWsConnected(onReadyAction = null) {
        if (this.ws && this.ws.readyState === 1) {
            if (typeof onReadyAction === 'function') onReadyAction();
            return true;
        }
        const WsCtor = (this.options && this.options.WebSocket)
            || (typeof window !== 'undefined' && window.WebSocket)
            || (typeof globalThis !== 'undefined' && globalThis.WebSocket);
        const wsUrl = this.getSportsWsUrl();
        if (typeof WsCtor !== 'function' || !wsUrl) {
            this.mpState.statusNote = 'Live 3v3 Showdown unavailable offline — Solo 10-Shot Hoops is always ready!';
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
                this.mpState.statusNote = 'Connection hiccup — Solo 10-Shot Hoops stays ready!';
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
                    this.mpState.statusNote = 'Offline — continuing cleanly in Solo Hoops.';
                    this.updateLobbyDom();
                }
            };
            return true;
        } catch (_err) {
            this.mpState.statusNote = 'Could not open live sports connection — Solo Hoops is ready!';
            this.updateLobbyDom();
            return false;
        }
    },

    syncSidelinePeers(playersList = []) {
        if (!this.scene || !Array.isArray(playersList)) return;
        const activeKeys = new Set();
        let sunIdx = 0;
        let waveIdx = 0;
        const _createAvatar = typeof createActivePlayerAvatar === 'function'
            ? createActivePlayerAvatar
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createActivePlayerAvatar);
        for (let i = 0; i < playersList.length; i += 1) {
            const p = playersList[i];
            if (!p || !p.actorKey || p.actorKey === this.mpState.selfActorKey) continue;
            activeKeys.add(p.actorKey);
            const isWave = p.team === 'wave';
            const idx = isWave ? waveIdx++ : sunIdx++;
            const sx = isWave ? 4.4 : -4.4;
            const sz = 1.6 + idx * 1.65;
            let peer = this.sidelinePeers.get(p.actorKey);
            if (!peer) {
                let grp = null;
                let handle = null;
                if (typeof _createAvatar === 'function') {
                    const built = _createAvatar(THREE, {
                        avatarConfig: this.resolveAvatarConfig(p.avatar || null),
                        displayName: p.displayName || 'Friend',
                        scale: 0.96,
                        showNameTag: true
                    });
                    if (built && built.group) {
                        grp = built.group;
                        handle = built;
                    }
                }
                if (!grp) {
                    grp = new THREE.Group();
                    const body = new THREE.Mesh(
                        new THREE.CylinderGeometry(0.28, 0.34, 0.95, 8),
                        new THREE.MeshStandardMaterial({ color: isWave ? 0x0284c7 : 0xea580c, roughness: 0.65 })
                    );
                    body.position.y = 0.52;
                    const head = new THREE.Mesh(
                        new THREE.SphereGeometry(0.24, 10, 8),
                        new THREE.MeshStandardMaterial({ color: 0xd99b6c, roughness: 0.6 })
                    );
                    head.position.y = 1.2;
                    grp.add(body, head);
                }
                grp.position.set(sx, 0.02, sz);
                grp.rotation.y = isWave ? -Math.PI * 0.58 : Math.PI * 0.58;
                this.scene.add(grp);
                peer = { group: grp, handle, team: isWave ? 'wave' : 'sun', cheerTimer: 0 };
                this.sidelinePeers.set(p.actorKey, peer);
            }
        }
        for (const [k, peer] of this.sidelinePeers.entries()) {
            if (!activeKeys.has(k)) {
                if (this.scene && peer.group) this.scene.remove(peer.group);
                if (peer.handle && typeof peer.handle.dispose === 'function') {
                    try { peer.handle.dispose(); } catch (_err) {}
                }
                this.sidelinePeers.delete(k);
            }
        }
    },

    triggerSidelineCheer(team = null) {
        if (!this.sidelinePeers) return;
        for (const peer of this.sidelinePeers.values()) {
            if (!team || peer.team === team) {
                peer.cheerTimer = 0.65;
            }
        }
    },

    applyShowdownState(sd) {
        if (!sd) {
            this.resetShowdownState();
            this.updateShowdownHudLive();
            return;
        }
        const cur = this.mpState.showdown;
        cur.active = true;
        cur.status = sd.winnerTeam ? 'finished' : 'playing';
        cur.activeActorKey = sd.activeActorKey || null;
        cur.activeTeam = sd.activeTeam || null;
        cur.activeDisplayName = sd.activeDisplayName || '';
        cur.turnIndex = Number(sd.turnIndex) || 0;
        cur.totalTurns = Number(sd.totalTurns) || 12;
        cur.turnDeadlineAt = sd.turnDeadlineAt || null;
        if (sd.teamScores) {
            cur.teamScores = {
                sun: Number(sd.teamScores.sun) || 0,
                wave: Number(sd.teamScores.wave) || 0
            };
        }
        cur.winnerTeam = sd.winnerTeam || null;
        cur.isMyTurn = Boolean(this.mpState.selfActorKey && sd.activeActorKey && sd.activeActorKey === this.mpState.selfActorKey && !sd.winnerTeam);
        cur.awaitingServerTurn = false;
        this.updateShowdownHudLive();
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
                this.mpState.statusNote = type === 'match_started' ? '3v3 Showdown Live!' : `Room ${msg.room.code} ready`;
                this.syncSidelinePeers(msg.room.players || []);
                if (msg.room.showdown) this.applyShowdownState(msg.room.showdown);
                if (type === 'match_started') {
                    this.resetRoundState({ challengeContext: null });
                    this.setLobbyOpen(false);
                }
                this.updateLobbyDom();
                if (this.mpState.squadChatOpen) this.renderSquadChatDrawer();
            }
            return;
        }
        if (type === 'turn_result') {
            if (msg.actorKey && msg.actorKey !== this.mpState.selfActorKey) {
                const aim = Math.max(-1, Math.min(1, Number(msg.aimX) || 0));
                const pwr = Math.max(0.28, Math.min(1, Number(msg.power) || 0.76));
                this.gameState.phase = 'ready';
                this.launchShot(aim, pwr, { remote: true });
                const label = msg.timedOut
                    ? `⏱️ ${String(msg.displayName || 'Teammate')} timed out`
                    : (msg.scored ? `🏀 ${String(msg.displayName || 'Teammate')} +${Number(msg.points) || 0}!` : `💨 ${String(msg.displayName || 'Teammate')} missed!`);
                this.setShotBanner(label, msg.scored ? 'make' : 'miss');
            }
            return;
        }
        if (type === 'showdown_state') {
            if (msg.room) {
                this.mpState.room = msg.room;
                this.syncSidelinePeers(msg.room.players || []);
            }
            this.applyShowdownState(msg.showdown || (msg.room && msg.room.showdown) || null);
            this.updateLobbyDom();
            return;
        }
        if (type === 'preset_cheer') {
            this.triggerSidelineCheer(msg.team || null);
            this.setShotBanner(`📣 ${String(msg.displayName || 'Friend')}: ${String(msg.cheer || '')}`, 'warm');
            return;
        }
        if (type === 'tactical_callout') {
            this.setShotBanner(`⚡ ${String(msg.displayName || 'Friend')}: ${String(msg.callout || '')}`, 'warm');
            if (this.audio && typeof this.audio.playSoftClick === 'function') this.audio.playSoftClick();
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
                    this.setShotBanner(`💬 ${String(msg.displayName || 'Friend')}: ${String(msg.text || '')}`, 'warm');
                }
            }
        }
    },

    sendPresetCheer(cheer) {
        if (!HOOPS_PRESET_CHEERS.includes(cheer)) return;
        this.setCheerTrayOpen(false);
        if (this.mpState.connected && this.mpState.room) {
            this.sendWs({ type: 'preset_cheer', cheer });
        } else {
            this.setShotBanner(`📣 ${cheer}`, 'warm');
        }
    },

    sendTacticalCallout(callout) {
        if (!HOOPS_TACTICAL_CALLOUTS.includes(callout)) return;
        this.setCheerTrayOpen(false);
        if (this.mpState.connected && this.mpState.room) {
            this.sendWs({ type: 'tactical_callout', callout });
        } else {
            this.setShotBanner(`⚡ ${callout}`, 'warm');
        }
    },

    sendSquadChat(rawText) {
        if (!this.mpState.room || !this.mpState.squadChatEligibility || !this.mpState.squadChatEligibility.eligible) return false;
        const clean = String(rawText == null ? '' : rawText).replace(/[\x00-\x1F\x7F]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!clean || clean.length > 100) return false;
        return this.sendWs({ type: 'squad_chat', text: clean });
    },

    renderSquadChatDrawer() {
        if (!this.hudEl) return;
        const drawer = this.hudEl.querySelector('[data-ks-squad-chat-drawer="1"]');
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
                <div class="k-squad-chat-log" data-ks-squad-chat-log="1">${listHtml}</div>
                <div class="k-squad-chat-compose">
                    <input type="text" class="k-squad-chat-input" data-ks-squad-chat-input="1" maxlength="100" placeholder="Message squad (max 100 chars)..." autocomplete="off" aria-label="Squad Chat Message">
                    <button type="button" class="k-squad-chat-send" data-ks-squad-chat-send="1">Send</button>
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
                    ${elig.eligible ? `<button type="button" class="k-squad-chat-mute-btn${this.mpState.squadChatMuted ? ' is-muted' : ''}" data-ks-squad-chat-mute="1">${this.mpState.squadChatMuted ? '🔊 Unmute' : '🔇 Mute Room Chat'}</button>` : ''}
                    <button type="button" class="k-squad-chat-close-btn" data-ks-squad-chat-close="1" aria-label="Close Squad Chat">✕</button>
                </div>
            </div>
            ${bodyHtml}
        `;
        drawer.hidden = false;
        const logEl = drawer.querySelector('[data-ks-squad-chat-log="1"]');
        if (logEl) logEl.scrollTop = logEl.scrollHeight;
    },

    updateShowdownHudLive() {
        if (!this.hudEl) return;
        const bar = this.hudEl.querySelector('[data-ks-showdown-bar]');
        if (!bar) return;
        const sd = this.mpState.showdown;
        if (!sd || !sd.active) {
            bar.hidden = true;
            return;
        }
        bar.hidden = false;
        const secLeft = sd.turnDeadlineAt ? Math.max(0, Math.ceil((sd.turnDeadlineAt - Date.now()) / 1000)) : 12;
        const turnTag = sd.status === 'finished'
            ? (sd.winnerTeam === 'tie' ? '🤝 Draw!' : (sd.winnerTeam === 'sun' ? '🏆 Team Sun Wins!' : '🏆 Team Wave Wins!'))
            : (sd.isMyTurn
                ? `🎯 Your Turn — ${secLeft}s`
                : `📣 Watching ${sd.activeDisplayName || 'Teammate'} (${sd.activeTeam === 'wave' ? 'Team Wave' : 'Team Sun'})`);
        bar.textContent = `☀️ Sun ${sd.teamScores.sun}  VS  ${sd.teamScores.wave} Wave 🌊 · ${turnTag}`;
    },

    updateLobbyDom() {
        if (!this.hudEl) return;
        const body = this.hudEl.querySelector('[data-ks-mp-body]');
        if (!body) return;
        const room = this.mpState.room;
        if (room) {
            const isHost = room.hostActorKey === this.mpState.selfActorKey;
            const playersHtml = (room.players || []).map((p) => `
                <div class="ksf-mp-player">
                    <strong>${escapeHtml(p.displayName)} ${p.isHost ? '👑' : ''}</strong>
                    <span>${p.team === 'sun' ? '☀️ Team Sun' : '🌊 Team Wave'} · ${p.ready ? '✅ Ready' : 'Waiting'}</span>
                </div>
            `).join('');
            body.innerHTML = `
                <div class="ksf-mp-room-code">
                    <div>
                        <small style="display:block;color:#0F766E;font-weight:700;">LIVE PARTY SQUAD (3v3 HOOPS)</small>
                        <strong style="font-size:1.05rem;">🤝 Match Room Connected</strong>
                    </div>
                    <span class="eh-sports-live-badge">${Number(room.playerCount)}/${Number(room.maxPlayers)} Players</span>
                </div>
                <div class="ksf-mp-roster">${playersHtml}</div>
                ${this.mpState.statusNote ? `<div class="kst-note">${escapeHtml(this.mpState.statusNote)}</div>` : ''}
                <div class="kst-actions">
                    <button type="button" class="kst-btn kst-btn--secondary" data-ks-mp-ready="1">✅ Toggle Ready</button>
                    <button type="button" class="kst-btn kst-btn--secondary" data-ks-action="toggle-squad-chat">💬 Squad</button>
                    ${isHost ? `<button type="button" class="kst-btn kst-btn--primary" data-ks-mp-start="1">▶ Start 3v3 Showdown</button>` : ''}
                    <button type="button" class="kst-btn kst-btn--ghost" data-ks-mp-leave="1">Leave Room</button>
                </div>
            `;
            return;
        }
        const soloLabel = this.mpState.preGameWaiting ? '▶ Play Solo (10 Shots)' : '▶ Resume Solo (10 Shots)';
        body.innerHTML = `
            <div class="ksf-mp-section">
                <button type="button" class="kst-btn kst-btn--primary" data-ks-action="close-mp" style="width:100%;">${soloLabel}</button>
            </div>
            <div class="ksf-mp-divider"><span>OR ⚔️ 3v3 HOOPS SHOWDOWN</span></div>
            <button type="button" class="kst-btn kst-btn--primary" data-ks-open-party-room="1" style="width:100%;margin-top:4px;">🤝 Play with Friends (Party Room)</button>
            <div class="kst-actions" style="margin-top:6px;">
                <button type="button" class="kst-btn kst-btn--secondary" data-ks-mp-quick="1" style="width:100%;">⚡ Quick Match</button>
            </div>
            ${this.mpState.statusNote ? `<div class="kst-note">${escapeHtml(this.mpState.statusNote)}</div>` : ''}
            <button type="button" class="kst-btn kst-btn--ghost" data-ks-action="close">← Back to Play Sports</button>
        `;
    },

    renderHUD() {
        if (!this.hudEl) return;
        const gs = this.gameState;
        const ch = gs.challengeContext;
        const showPingBadge = Boolean(this.options && this.options.showPingBadge);
        const challengeBannerHtml = ch
            ? `<div class="ks-challenge-pill">🤝 Friendly Match vs. <strong>${escapeHtml(ch.challengerName || 'Friend')}</strong> · Target: <strong>${Number(ch.challengerScore) || 0} pts</strong> · “${escapeHtml(ch.presetPhrase || 'Friendly match!')}”</div>`
            : '';
        const cheerTrayHtml = `<div class="ksf-cheer-tray ks-cheer-tray" data-ks-cheer-tray="1" ${this.mpState.cheerTrayOpen ? '' : 'hidden'}>
            <div class="k-callout-section">
                <div class="k-callout-label">⚡ Tactical Callouts</div>
                <div class="k-callout-row">${HOOPS_TACTICAL_CALLOUTS.map((co) => `<button type="button" class="ksf-cheer-chip k-callout-chip" data-ks-callout="${escapeHtml(co)}">${escapeHtml(co)}</button>`).join('')}</div>
            </div>
            <div class="k-callout-section">
                <div class="k-callout-label">📣 Preset Cheers</div>
                <div class="k-callout-row">${HOOPS_PRESET_CHEERS.map((c) => `<button type="button" class="ksf-cheer-chip" data-ks-cheer="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('')}</div>
            </div>
        </div>
        <div class="k-squad-chat-drawer" data-ks-squad-chat-drawer="1" hidden></div>`;

        const playerIgn = String((this.options && this.options.displayName) || 'Friend').slice(0, 24);
        this.hudEl.innerHTML = `
            <div class="ks-topbar">
                <div class="ks-stats-row">
                    <span class="ks-ign-pill" data-ks-ign-pill="1">👤 ${escapeHtml(playerIgn)}</span>
                    <span class="ks-pill ks-pill--shots" data-ks-shots="1">🏀 ${gs.shotsMade} / ${SHOTS_PER_ROUND} Made</span>
                    <span class="ks-pill" data-ks-score="1">Score: ${gs.score}</span>
                    <span class="ks-pill ks-pill--best" data-ks-best="1">Best: ${gs.personalBest}</span>
                </div>
                <div class="ks-topbar-actions">
                    ${showPingBadge ? `<span class="ksf-ping-chip ksf-ping-chip--good" data-ks-ping-chip="1" hidden>-- ms</span>` : ''}
                    <button type="button" class="eh-icon-btn eh-icon-btn--square" data-ks-action="open-mp" aria-label="3v3 Hoops Showdown Lobby" title="3v3 Hoops Showdown">🌐</button>
                    <button type="button" class="eh-icon-btn eh-icon-btn--square" data-ks-action="toggle-cheers" aria-label="Tactical Callouts and Preset Cheers" title="Callouts &amp; Cheers">📣</button>
                    <button type="button" class="eh-icon-btn eh-icon-btn--square" data-ks-action="toggle-squad-chat" aria-label="Squad Chat" title="Squad Chat">💬</button>
                    <button type="button" class="eh-icon-btn eh-icon-btn--square" data-ks-action="open-guide" aria-label="Goal &amp; How to Play" title="Goal &amp; How to Play">❓</button>
                    <button type="button" class="eh-icon-btn eh-icon-btn--square eh-icon-btn--audio ${this.audio.muted ? 'eh-icon-btn--muted' : ''}" data-ks-action="toggle-audio" aria-label="${this.audio.muted ? 'Unmute audio' : 'Mute audio'}" title="${this.audio.muted ? 'Sound OFF' : 'Sound ON'}">
                        <span class="eh-audio-icon" aria-hidden="true">${this.audio.muted ? '🔇' : '🔊'}</span>
                    </button>
                    <button type="button" class="eh-icon-btn eh-icon-btn--square eh-icon-btn--close" data-ks-action="close" aria-label="Close Free-Throw Hoops" title="Back to Play Sports">✕</button>
                </div>
            </div>

            <div class="kbb-zoom-dock ks-zoom-dock ks-zoom-controls" aria-label="Camera Zoom Controls">
                <button type="button" class="kbb-zoom-btn" data-ks-action="zoom-out" aria-label="Zoom Out" title="Zoom Out">−</button>
                <button type="button" class="kbb-zoom-btn" data-ks-action="zoom-in" aria-label="Zoom In" title="Zoom In">+</button>
                <button type="button" class="kbb-zoom-btn" data-ks-action="zoom-reset" aria-label="Reset Camera" title="Reset Camera">🔭</button>
                <span class="k-zoom-badge" data-ks-zoom-badge="1" hidden>100%</span>
            </div>

            <div class="ks-mid-banners">
                <div class="ksf-showdown-bar ks-showdown-bar" data-ks-showdown-bar="1" hidden>☀️ Sun 0  VS  0 Wave 🌊</div>
                <div class="ksf-reconnect-pill" data-ks-reconnect-pill="1" hidden>Reconnecting...</div>
                ${challengeBannerHtml}
                <div class="ks-shot-banner" data-ks-banner="1" hidden></div>
            </div>
            ${cheerTrayHtml}

            <div class="ks-controls-dock">
                <div class="ks-controls-hint" data-ks-hint="1">Swipe up on court OR hold Shoot &amp; release in the green sweet spot · ←/→ + Space</div>
                <div class="ks-controls-card">
                    <div class="ks-aim-row">
                        <label for="ksAimSlider" class="ks-aim-label">Aim</label>
                        <input id="ksAimSlider" type="range" min="-100" max="100" value="${Math.round(gs.aim * 100)}" class="ks-aim-slider" data-ks-aim-slider="1" aria-label="Left and right aim slider">
                    </div>
                    <div class="ks-power-row">
                        <div class="ks-power-track" aria-label="Shot power meter">
                            <div class="ks-power-sweetspot" aria-hidden="true"></div>
                            <div class="ks-power-fill" data-ks-power-fill="1" style="width:${Math.round(gs.power * 100)}%"></div>
                        </div>
                        <button type="button" class="ks-shoot-btn" data-ks-shoot-hold="1">
                            🏀 Hold to Shoot
                        </button>
                    </div>
                </div>
            </div>

            <div class="ksf-mp-panel" data-ks-mp-panel="1" ${this.mpState.lobbyOpen ? '' : 'hidden'}>
                <div class="ksf-mp-card" role="dialog" aria-modal="true" aria-label="3v3 Hoops Showdown Lobby">
                    <div class="ksf-mp-head">
                        <div>
                            <span class="kst-eyebrow">🎮 Choose Mode &amp; Live Lobby</span>
                            <h3 class="k-guide-title">🏀 Free-Throw Hoops</h3>
                        </div>
                        <button type="button" class="kst-close" data-ks-action="close-mp" aria-label="Close Lobby">✕</button>
                    </div>
                    <div data-ks-mp-body="1"></div>
                </div>
            </div>

            <div class="k-guide-backdrop" data-ks-guide-modal="1" ${this.pausedByGuide ? '' : 'hidden'}>
                <div class="k-guide-card" role="dialog" aria-modal="true" aria-label="Goal and How to Play">
                    <div class="k-guide-head">
                        <div>
                            <span class="kst-eyebrow">🎯 Goal &amp; How to Play</span>
                            <h3 class="k-guide-title">🏀 Free-Throw Hoops</h3>
                        </div>
                        <button type="button" class="kst-close" data-ks-action="resume-guide" aria-label="Close Guide">✕</button>
                    </div>
                    <div class="k-guide-body" data-scrollable="1">
                        <div class="k-guide-goal"><strong>Game Goal:</strong> Sink as many baskets as you can in 10 solo free throws OR battle live in a ⚔️ 3v3 Hoops Showdown (Team Sun vs. Team Wave)!</div>
                        <ul class="k-guide-list">
                            <li>Swipe upward on the court (or adjust the Aim slider and hold <strong>Hold to Shoot</strong> / Space).</li>
                            <li>Release right inside the green sweet-spot zone for a clean Swish (+5 bonus)!</li>
                            <li>Tap 🌐 anytime to Host, Quick Match, or Join a 4-letter 3v3 Hoops Showdown room &amp; cheer teammates with 📣!</li>
                        </ul>
                        <p class="k-guide-tip">💡 Use 2-finger pinch or − / + / 🔭 to zoom your court view — 1-finger swipe stays dedicated to shooting.</p>
                    </div>
                    <div class="k-guide-foot">
                        <button type="button" class="kst-btn kst-btn--primary" data-ks-action="resume-guide">Got It — Resume Game</button>
                    </div>
                </div>
            </div>
        `;
        this.updateLobbyDom();
        this.updateShowdownHudLive();
    },

    updateHudCountersLive() {
        if (!this.hudEl) return;
        const gs = this.gameState;
        const shotsEl = this.hudEl.querySelector('[data-ks-shots]');
        if (shotsEl) {
            const shotLabel = gs.shotsTaken < SHOTS_PER_ROUND
                ? `🏀 ${gs.shotsMade}/${SHOTS_PER_ROUND} · Shot ${Math.min(SHOTS_PER_ROUND, gs.shotsTaken + (gs.phase === 'ready' ? 1 : 0))}`
                : `🏀 ${gs.shotsMade}/${SHOTS_PER_ROUND} Made`;
            shotsEl.textContent = shotLabel;
        }
        const scoreEl = this.hudEl.querySelector('[data-ks-score]');
        if (scoreEl) {
            scoreEl.textContent = gs.streak >= 2
                ? `Score: ${gs.score} · 🔥×${gs.streak}`
                : `Score: ${gs.score}`;
        }
        const bestEl = this.hudEl.querySelector('[data-ks-best]');
        if (bestEl) {
            bestEl.textContent = `Best: ${gs.personalBest}`;
        }
    },

    updatePowerMeterLive() {
        const fill = this.hudEl && this.hudEl.querySelector('[data-ks-power-fill]');
        if (fill) {
            fill.style.width = `${Math.round(this.gameState.power * 100)}%`;
        }
    },

    renderSummarySheet() {
        if (!this.summaryEl) return;
        const gs = this.gameState;
        this.summaryEl.hidden = false;

        const isChallenge = Boolean(gs.challengeContext && gs.challengeContext.id);
        const res = gs.submitResult;
        const rewards = res && res.rewards ? res.rewards : null;
        const overview = gs.overviewData || null;
        const opponents = overview && Array.isArray(overview.opponents) ? overview.opponents : [];
        const isIncognito = Boolean(overview && overview.incognitoMode);

        let challengeOutcomeHtml = '';
        if (isChallenge && res && res.friendlyResult) {
            challengeOutcomeHtml = `
                <div class="eh-mirror-card eh-mirror-card--highlight">
                    <div class="eh-mirror-card__head">
                        <h4>🤝 Friendly Match Result</h4>
                        <span class="eh-mirror-pill eh-mirror-pill--verified">Completed</span>
                    </div>
                    <p class="eh-place-desc"><strong>${escapeHtml(res.friendlyResult)}</strong></p>
                    <p class="eh-mirror-muted">You: ${gs.score} pts (${gs.shotsMade}/10) vs. ${escapeHtml(gs.challengeContext.challengerName || 'Friend')}: ${Number(gs.challengeContext.challengerScore) || 0} pts</p>
                </div>
            `;
        }

        let rewardsHtml = '';
        if (gs.submitting) {
            rewardsHtml = `<div class="eh-blessings-note">⏳ Recording your verified 10-shot round…</div>`;
        } else if (gs.submitError) {
            rewardsHtml = `<div class="eh-blessings-note">ℹ️ ${escapeHtml(gs.submitError)}</div>`;
        } else if (rewards) {
            rewardsHtml = rewards.sparksAwarded > 0
                ? `<div class="eh-blessings-note">✨ +${rewards.sparksAwarded} Fun Sparks earned! (${rewards.remainingToday}/${rewards.dailyCap} rewarded rounds left today · fun &amp; fellowship only)</div>`
                : `<div class="eh-blessings-note">🏀 Awesome round! Daily fun spark bonus cap (${rewards.dailyCap}/${rewards.dailyCap}) reached — keep shooting for fun &amp; personal bests!</div>`;
        }

        let inviteFriendHtml = '';
        if (!isChallenge) {
            if (isIncognito) {
                inviteFriendHtml = `<div class="eh-mirror-card eh-mirror-card--soft"><p class="eh-mirror-muted">🔒 Incognito Mode is active — your Personal Best (${gs.personalBest} pts) is saved privately while keeping you hidden from public leaderboards.</p></div>`;
            } else if (opponents.length > 0) {
                const oppOptions = opponents.map((o) => `
                    <option value="${Number(o.youthId)}"${Number(gs.selectedOpponentId) === Number(o.youthId) ? ' selected' : ''}>
                        ${escapeHtml(o.firstName)}${o.bestScore > 0 ? ` (Best: ${o.bestScore})` : ''}
                    </option>
                `).join('');
                const phraseChips = PRESET_CHALLENGE_PHRASES.map((phrase) => `
                    <button type="button" class="ks-phrase-chip ${gs.selectedPhrase === phrase ? 'ks-phrase-chip--active' : ''}" data-ks-phrase="${escapeHtml(phrase)}">${escapeHtml(phrase)}</button>
                `).join('');
                inviteFriendHtml = `
                    <div class="eh-mirror-card">
                        <div class="eh-mirror-card__head">
                            <h4>🤝 Challenge a Friend</h4>
                            <span class="eh-mirror-pill">Safe Preset Phrases</span>
                        </div>
                        <div class="ks-challenge-form">
                            <label class="ks-field-label" for="ksOpponentSelect">Choose Teammate</label>
                            <select id="ksOpponentSelect" class="ks-select" data-ks-opponent-select="1">${oppOptions}</select>
                            <div class="ks-phrase-row">${phraseChips}</div>
                            ${gs.challengeSentMsg ? `<div class="ks-msg ks-msg--ok">${escapeHtml(gs.challengeSentMsg)}</div>` : ''}
                            ${gs.challengeError ? `<div class="ks-msg ks-msg--err">${escapeHtml(gs.challengeError)}</div>` : ''}
                            <button type="button" class="eh-btn-secondary" data-ks-action="send-challenge"${gs.sendingChallenge ? ' disabled' : ''}>
                                ${gs.sendingChallenge ? 'Sending…' : '🏀 Send Friendly Challenge'}
                            </button>
                        </div>
                    </div>
                `;
            }
        }

        this.summaryEl.innerHTML = `
            <div class="eh-sheet eh-sheet--wide ks-summary-sheet" role="dialog" aria-modal="true" aria-label="Free-Throw Hoops Summary">
                <div class="eh-sheet__head">
                    <div class="eh-sheet__title-wrap">
                        <div>
                            <div class="eh-brand-pill__micro">SPORTS FEST GROUNDS · FREE-THROW HOOPS</div>
                            <h3>🏀 Round Complete!</h3>
                            <p>${gs.shotsMade} / ${SHOTS_PER_ROUND} Made · ${gs.score} Points</p>
                        </div>
                    </div>
                    <button type="button" class="eh-sheet__close" data-ks-action="close" aria-label="Close">✕</button>
                </div>
                <div class="eh-sheet__body">
                    <div class="ks-summary-grid">
                        <div class="ks-stat-box"><span>Shots Made</span><strong>${gs.shotsMade} / ${SHOTS_PER_ROUND}</strong></div>
                        <div class="ks-stat-box"><span>Score</span><strong>${gs.score}</strong></div>
                        <div class="ks-stat-box"><span>Best Streak</span><strong>${gs.maxStreak}</strong></div>
                        <div class="ks-stat-box"><span>Personal Best</span><strong>${gs.personalBest}</strong></div>
                    </div>
                    ${challengeOutcomeHtml}
                    ${rewardsHtml}
                    ${inviteFriendHtml}
                    <div class="eh-blessings-note">💛 Sports points celebrate fun, fellowship &amp; participation — separate from Faith Quest &amp; Growth Journey. Attend a real-life FOG Sports Fest for a richer Real-Life Activity Bonus!</div>
                </div>
                <div class="eh-sheet__footer">
                    <div class="eh-summary-actions">
                        <button type="button" class="eh-btn-primary" data-ks-action="play-again">🏀 Play Another 10 Shots</button>
                        <button type="button" class="eh-btn-secondary" data-ks-action="close">🏝️ Back to Island</button>
                    </div>
                </div>
            </div>
        `;
    },

    startLoop() {
        this.stopLoop();
        this.lastFrameMs = performance.now();
        const tick = (nowMs) => {
            if (!this.isOpenFlag) return;
            this.rafId = requestAnimationFrame(tick);
            if (this.pausedByVisibility || this.pausedByGuide || this.pausedByLobby) return;
            const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
            this.lastFrameMs = nowMs;
            this.elapsedSec += dt;

            this.stepPhysics(dt);
            if (this.renderer && this.scene && this.camera) {
                this.renderer.render(this.scene, this.camera);
            }
        };
        this.rafId = requestAnimationFrame(tick);
    },

    stopLoop() {
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    },

    bindListeners() {
        this.unbindListeners();

        const handleResize = () => {
            if (!this.renderer || !this.camera) return;
            this.applyCourtCameraFraming();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        };

        const handleVisibility = () => {
            this.pausedByVisibility = Boolean(document.hidden);
            if (!this.pausedByVisibility) {
                this.lastFrameMs = performance.now();
            }
        };

        const handleKeyDown = (e) => {
            if (!this.isOpenFlag) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                if (this.pausedByGuide) {
                    this.setGuideOpen(false);
                    return;
                }
                if (this.pausedByLobby) {
                    this.setLobbyOpen(false);
                    return;
                }
                this.close();
                return;
            }
            if (this.pausedByGuide || this.pausedByLobby) return;
            const gs = this.gameState;
            if (gs.phase !== 'ready') return;
            if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
                e.preventDefault();
                gs.aim = Math.max(-1, gs.aim - 0.08);
                const sl = this.hudEl && this.hudEl.querySelector('[data-ks-aim-slider]');
                if (sl) sl.value = String(Math.round(gs.aim * 100));
                this.updateAimArcPreview();
            } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
                e.preventDefault();
                gs.aim = Math.min(1, gs.aim + 0.08);
                const sl = this.hudEl && this.hudEl.querySelector('[data-ks-aim-slider]');
                if (sl) sl.value = String(Math.round(gs.aim * 100));
                this.updateAimArcPreview();
            } else if (e.code === 'Space' && !e.repeat) {
                e.preventDefault();
                gs.charging = true;
                gs.power = 0.28;
                gs.chargeDir = 1;
            }
        };

        const handleKeyUp = (e) => {
            if (!this.isOpenFlag) return;
            if (e.code === 'Space' && this.gameState.charging) {
                e.preventDefault();
                this.launchShot(this.gameState.aim, this.gameState.power);
            }
        };

        const handleOverlayClick = (e) => {
            const target = e.target;
            if (!target || typeof target.closest !== 'function') return;

            const actionEl = target.closest('[data-ks-action]');
            if (actionEl) {
                const act = actionEl.getAttribute('data-ks-action');
                if (act === 'stay-match') {
                    const box = this.overlayEl && this.overlayEl.querySelector('[data-ks-exit-confirm="1"]');
                    if (box) box.remove();
                    return;
                }
                if (act === 'confirm-leave-match') {
                    this.close();
                    return;
                }
                if (act === 'close') {
                    if (this.mpState && this.mpState.room && this.mpState.room.status === 'playing') {
                        if (this.overlayEl && typeof document !== 'undefined') {
                            let box = this.overlayEl.querySelector('[data-ks-exit-confirm="1"]');
                            if (!box) {
                                box = document.createElement('div');
                                box.className = 'k-match-exit-confirm';
                                box.setAttribute('data-ks-exit-confirm', '1');
                                box.innerHTML = `
                                    <div class="k-match-exit-confirm__card" role="dialog" aria-modal="true" aria-label="Leave active co-op match">
                                        <h4>Leave active co-op match?</h4>
                                        <p>You are in a live 3v3 Hoops Showdown right now. Leave and disconnect from this room?</p>
                                        <div class="k-match-exit-confirm__actions">
                                            <button type="button" class="kst-btn kst-btn--primary" data-ks-action="stay-match">Stay in Match</button>
                                            <button type="button" class="kst-btn kst-btn--ghost" data-ks-action="confirm-leave-match">Leave Match</button>
                                        </div>
                                    </div>
                                `;
                                this.overlayEl.appendChild(box);
                            } else {
                                box.hidden = false;
                            }
                            return;
                        }
                    }
                    this.close();
                } else if (act === 'open-guide') {
                    this.setGuideOpen(true);
                } else if (act === 'resume-guide') {
                    this.setGuideOpen(false);
                } else if (act === 'open-mp') {
                    this.setLobbyOpen(!this.mpState.lobbyOpen);
                } else if (act === 'close-mp') {
                    this.setLobbyOpen(false);
                } else if (act === 'toggle-cheers') {
                    this.setCheerTrayOpen(!this.mpState.cheerTrayOpen);
                    if (this.mpState.cheerTrayOpen && this.mpState.squadChatOpen) {
                        this.mpState.squadChatOpen = false;
                        this.renderSquadChatDrawer();
                    }
                } else if (act === 'toggle-squad-chat') {
                    this.mpState.squadChatOpen = !this.mpState.squadChatOpen;
                    if (this.mpState.squadChatOpen && this.mpState.cheerTrayOpen) {
                        this.setCheerTrayOpen(false);
                    }
                    this.renderSquadChatDrawer();
                } else if (act === 'zoom-out') {
                    this.adjustZoom(0.16);
                } else if (act === 'zoom-in') {
                    this.adjustZoom(-0.16);
                } else if (act === 'zoom-reset') {
                    this.resetCamera();
                } else if (act === 'toggle-audio') {
                    this.audio.setMuted(!this.audio.muted);
                    if (typeof this.options.onAudioToggle === 'function') {
                        this.options.onAudioToggle(this.audio.muted);
                    }
                    this.renderHUD();
                    this.updateHudCountersLive();
                } else if (act === 'play-again') {
                    this.resetRoundState({ challengeContext: null });
                    if (this.summaryEl) {
                        this.summaryEl.hidden = true;
                        this.summaryEl.innerHTML = '';
                    }
                    this.renderHUD();
                    this.updateAimArcPreview();
                } else if (act === 'send-challenge') {
                    void this.sendFriendChallenge();
                }
                return;
            }

            const phraseBtn = target.closest('[data-ks-phrase]');
            if (phraseBtn) {
                const phrase = phraseBtn.getAttribute('data-ks-phrase');
                if (phrase && PRESET_CHALLENGE_PHRASES.includes(phrase)) {
                    this.gameState.selectedPhrase = phrase;
                    this.renderSummarySheet();
                }
                return;
            }
            const calloutBtn = target.closest('[data-ks-callout]');
            if (calloutBtn) {
                this.sendTacticalCallout(calloutBtn.getAttribute('data-ks-callout') || '');
                return;
            }
            const cheerBtn = target.closest('[data-ks-cheer]');
            if (cheerBtn) {
                this.sendPresetCheer(cheerBtn.getAttribute('data-ks-cheer') || '');
                return;
            }
            if (target.closest('[data-ks-squad-chat-close]')) {
                this.mpState.squadChatOpen = false;
                this.renderSquadChatDrawer();
                return;
            }
            if (target.closest('[data-ks-squad-chat-mute]')) {
                this.mpState.squadChatMuted = !this.mpState.squadChatMuted;
                this.renderSquadChatDrawer();
                return;
            }
            if (target.closest('[data-ks-squad-chat-send]')) {
                const inp = this.hudEl && this.hudEl.querySelector('[data-ks-squad-chat-input="1"]');
                if (inp) {
                    const sent = this.sendSquadChat(inp.value);
                    if (sent) inp.value = '';
                }
                return;
            }
            if (target.closest('[data-ks-open-party-room]')) {
                if (typeof window !== 'undefined' && window.EmberHaven3D && typeof window.EmberHaven3D.openGamePartyRoom === 'function') {
                    this.close();
                    void window.EmberHaven3D.openGamePartyRoom({ gameMode: 'hoops_showdown', subMode: 'showdown_3v3' });
                }
                return;
            }
            if (target.closest('[data-ks-mp-host]')) {
                this.ensureSportsWsConnected(() => {
                    this.sendWs({
                        type: 'create_room',
                        sportSlug: 'hoops-showdown',
                        mode: 'showdown_3v3',
                        variant: 'showdown',
                        quickMatch: false
                    });
                });
                return;
            }
            if (target.closest('[data-ks-mp-quick]')) {
                this.ensureSportsWsConnected(() => {
                    this.sendWs({
                        type: 'create_room',
                        sportSlug: 'hoops-showdown',
                        mode: 'showdown_3v3',
                        variant: 'showdown',
                        quickMatch: true
                    });
                });
                return;
            }
            if (target.closest('[data-ks-mp-join]')) {
                const inp = this.hudEl && this.hudEl.querySelector('[data-ks-mp-code-input]');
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
            if (target.closest('[data-ks-mp-ready]')) {
                const cur = this.mpState.room && Array.isArray(this.mpState.room.players)
                    ? this.mpState.room.players.find((p) => p.actorKey === this.mpState.selfActorKey)
                    : null;
                this.sendWs({ type: 'set_ready', ready: !(cur && cur.ready) });
                return;
            }
            if (target.closest('[data-ks-mp-start]')) {
                this.sendWs({ type: 'start_match' });
                return;
            }
            if (target.closest('[data-ks-mp-leave]')) {
                this.disconnectSportsWs({ preserveState: false });
                this.mpState.statusNote = 'Left live room — back in Solo 10-Shot Hoops.';
                this.updateLobbyDom();
            }
        };

        const handleOverlayInput = (e) => {
            const target = e.target;
            if (!target || typeof target.getAttribute !== 'function') return;
            if (target.hasAttribute('data-ks-aim-slider')) {
                const val = Number(target.value);
                if (Number.isFinite(val)) {
                    this.gameState.aim = Math.max(-1, Math.min(1, val / 100));
                    this.updateAimArcPreview();
                }
            }
        };

        const handleOverlayChange = (e) => {
            const target = e.target;
            if (!target || typeof target.getAttribute !== 'function') return;
            if (target.hasAttribute('data-ks-opponent-select')) {
                this.gameState.selectedOpponentId = Number(target.value) || null;
            }
        };

        const handleHoldShootDown = (e) => {
            const target = e.target;
            if (!target || typeof target.closest !== 'function') return;
            if (!target.closest('[data-ks-shoot-hold]')) return;
            if (this.pausedByGuide || this.pausedByLobby || this.gameState.phase !== 'ready') return;
            if (this.mpState.showdown.active && (!this.mpState.showdown.isMyTurn || this.mpState.showdown.awaitingServerTurn || this.mpState.showdown.status !== 'playing')) return;
            e.preventDefault();
            this.gameState.charging = true;
            this.gameState.power = 0.28;
            this.gameState.chargeDir = 1;
        };

        const pinchPointers = new Map();
        let lastPinchDist = null;
        let lastTouchPinchDist = null;
        let isPinching = false;

        const handleWheel = (e) => {
            if (!this.isOpenFlag || this.pausedByGuide) return;
            if (typeof e.preventDefault === 'function') e.preventDefault();
            this.adjustZoom(e.deltaY > 0 ? 0.12 : -0.12);
        };

        // Dedicated non-passive 2-finger Touch pinch for iOS Safari / Android Chrome / PWA
        const handleTouchStart = (e) => {
            if (!e.touches || e.touches.length !== 2) return;
            if (typeof e.preventDefault === 'function') e.preventDefault();
            isPinching = true;
            this.gameState.swipePointerId = null;
            const t0 = e.touches[0];
            const t1 = e.touches[1];
            lastTouchPinchDist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        };
        const handleTouchMove = (e) => {
            if (!e.touches || e.touches.length !== 2 || !this.isOpenFlag || this.pausedByGuide) return;
            if (typeof e.preventDefault === 'function') e.preventDefault();
            const t0 = e.touches[0];
            const t1 = e.touches[1];
            const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
            if (lastTouchPinchDist && Math.abs(dist - lastTouchPinchDist) > 1.5) {
                this.adjustZoom((lastTouchPinchDist - dist) * 0.0055);
            }
            lastTouchPinchDist = dist;
        };
        const handleTouchEnd = (e) => {
            if (!e.touches || e.touches.length < 2) {
                lastTouchPinchDist = null;
                if (!e.touches || e.touches.length === 0) isPinching = false;
            }
        };

        const handleCanvasPointerDown = (e) => {
            pinchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pinchPointers.size === 2) {
                isPinching = true;
                this.gameState.swipePointerId = null;
                const pts = Array.from(pinchPointers.values());
                lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
                return;
            }
            if (this.pausedByGuide || this.pausedByLobby || this.gameState.phase !== 'ready') return;
            if (this.mpState.showdown.active && (!this.mpState.showdown.isMyTurn || this.mpState.showdown.awaitingServerTurn || this.mpState.showdown.status !== 'playing')) return;
            isPinching = false;
            this.gameState.swipePointerId = e.pointerId;
            this.gameState.swipeStartX = e.clientX;
            this.gameState.swipeStartY = e.clientY;
            this.gameState.swipeCurX = e.clientX;
            this.gameState.swipeCurY = e.clientY;
        };

        const handlePointerMove = (e) => {
            if (pinchPointers.has(e.pointerId)) {
                pinchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
                if (pinchPointers.size === 2 && !this.pausedByGuide && lastTouchPinchDist === null) {
                    const pts = Array.from(pinchPointers.values());
                    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
                    if (lastPinchDist && Math.abs(dist - lastPinchDist) > 1.5) {
                        this.adjustZoom((lastPinchDist - dist) * 0.0055);
                    }
                    lastPinchDist = dist;
                    return;
                }
            }
            const gs = this.gameState;
            if (!isPinching && !this.pausedByGuide && gs.swipePointerId === e.pointerId && gs.phase === 'ready') {
                gs.swipeCurX = e.clientX;
                gs.swipeCurY = e.clientY;
                const dx = gs.swipeCurX - gs.swipeStartX;
                const dy = gs.swipeStartY - gs.swipeCurY;
                if (dy > 14) {
                    const nextAim = Math.max(-1, Math.min(1, dx / 135));
                    const nextPow = Math.max(0.32, Math.min(1, 0.35 + (dy / 260) * 0.65));
                    gs.aim = nextAim;
                    gs.power = nextPow;
                    const sl = this.hudEl && this.hudEl.querySelector('[data-ks-aim-slider]');
                    if (sl) sl.value = String(Math.round(gs.aim * 100));
                    this.updatePowerMeterLive();
                    this.updateAimArcPreview();
                }
            }
        };

        const handlePointerUp = (e) => {
            pinchPointers.delete(e.pointerId);
            if (pinchPointers.size < 2) lastPinchDist = null;
            if (isPinching) {
                if (pinchPointers.size === 0) isPinching = false;
                return;
            }
            const gs = this.gameState;
            if (gs.charging && !this.pausedByGuide) {
                this.launchShot(gs.aim, gs.power);
            }
            if (gs.swipePointerId === e.pointerId) {
                const dy = gs.swipeStartY - e.clientY;
                const dx = e.clientX - gs.swipeStartX;
                gs.swipePointerId = null;
                if (dy >= 34 && gs.phase === 'ready' && !this.pausedByGuide) {
                    const swipeAim = Math.max(-1, Math.min(1, dx / 135));
                    const swipePow = Math.max(0.35, Math.min(1, 0.35 + (dy / 260) * 0.65));
                    this.launchShot(swipeAim, swipePow);
                }
            }
        };

        if (this.canvasHostEl) {
            this.canvasHostEl.addEventListener('wheel', handleWheel, { passive: false });
            this.canvasHostEl.addEventListener('touchstart', handleTouchStart, { passive: false });
            this.canvasHostEl.addEventListener('touchmove', handleTouchMove, { passive: false });
            this.canvasHostEl.addEventListener('touchend', handleTouchEnd, { passive: true });
            this.canvasHostEl.addEventListener('touchcancel', handleTouchEnd, { passive: true });
        }

        window.addEventListener('resize', handleResize);
        window.addEventListener('orientationchange', handleResize);
        document.addEventListener('visibilitychange', handleVisibility);
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        this.overlayEl.addEventListener('click', handleOverlayClick);
        this.overlayEl.addEventListener('input', handleOverlayInput);
        this.overlayEl.addEventListener('change', handleOverlayChange);
        this.hudEl.addEventListener('pointerdown', handleHoldShootDown);
        this.canvasHostEl.addEventListener('pointerdown', handleCanvasPointerDown);
        window.addEventListener('pointermove', handlePointerMove);
        window.addEventListener('pointerup', handlePointerUp);
        window.addEventListener('pointercancel', handlePointerUp);

        this.boundHandlers = {
            handleResize,
            handleVisibility,
            handleKeyDown,
            handleKeyUp,
            handleOverlayClick,
            handleOverlayInput,
            handleOverlayChange,
            handleHoldShootDown,
            handleWheel,
            handleTouchStart,
            handleTouchMove,
            handleTouchEnd,
            handleCanvasPointerDown,
            handlePointerMove,
            handlePointerUp
        };
    },

    unbindListeners() {
        if (!this.boundHandlers) return;
        const h = this.boundHandlers;
        window.removeEventListener('resize', h.handleResize);
        window.removeEventListener('orientationchange', h.handleResize);
        document.removeEventListener('visibilitychange', h.handleVisibility);
        window.removeEventListener('keydown', h.handleKeyDown);
        window.removeEventListener('keyup', h.handleKeyUp);
        if (this.overlayEl) {
            this.overlayEl.removeEventListener('click', h.handleOverlayClick);
            this.overlayEl.removeEventListener('input', h.handleOverlayInput);
            this.overlayEl.removeEventListener('change', h.handleOverlayChange);
        }
        if (this.hudEl) this.hudEl.removeEventListener('pointerdown', h.handleHoldShootDown);
        if (this.canvasHostEl) {
            this.canvasHostEl.removeEventListener('wheel', h.handleWheel);
            this.canvasHostEl.removeEventListener('touchstart', h.handleTouchStart);
            this.canvasHostEl.removeEventListener('touchmove', h.handleTouchMove);
            this.canvasHostEl.removeEventListener('touchend', h.handleTouchEnd);
            this.canvasHostEl.removeEventListener('touchcancel', h.handleTouchEnd);
            this.canvasHostEl.removeEventListener('pointerdown', h.handleCanvasPointerDown);
        }
        window.removeEventListener('pointermove', h.handlePointerMove);
        window.removeEventListener('pointerup', h.handlePointerUp);
        window.removeEventListener('pointercancel', h.handlePointerUp);
        this.boundHandlers = null;
    }
};

export const KoinoniaSports = {
    open: (opts) => KoinoniaSportsEngine.open(opts),
    close: () => KoinoniaSportsEngine.close(),
    dispose: () => KoinoniaSportsEngine.dispose(),
    getCameraState: () => KoinoniaSportsEngine.getCameraState(),
    getPlayerAvatarConfig: () => KoinoniaSportsEngine.getPlayerAvatarConfig(),
    adjustZoom: (delta) => KoinoniaSportsEngine.adjustZoom(delta),
    resetCamera: () => KoinoniaSportsEngine.resetCamera(),
    updatePingMs: (ms) => KoinoniaSportsEngine.updatePingMs(ms),
    setLobbyOpen: (flag) => KoinoniaSportsEngine.setLobbyOpen(flag),
    isOpen: () => KoinoniaSportsEngine.isOpen(),
    PRESET_CHALLENGE_PHRASES,
    HOOPS_PRESET_CHEERS
};

if (typeof window !== 'undefined') {
    window.KoinoniaSports = KoinoniaSports;
}

export default KoinoniaSports;
