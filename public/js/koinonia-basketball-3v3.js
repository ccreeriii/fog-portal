/* ==========================================================================
   FOG Portal v249 — Coastal 3v3 Half-Court Basketball Engine
   public/js/koinonia-basketball-3v3.js

   Standalone low-lag FIBA 3x3 half-court basketball overlay (.kb3-overlay,
   z-index 13390) with sunlit coastal arena, 6 low-poly avatars (Team Sun vs.
   Team Wave), authentic 1pt/2pt/11pt/3:00/OT/14s shot-clock/Clear-the-Arc
   rules, context-aware 3-skill thumb-zone bar, smart AI fill (1P..6P),
   and host-authoritative low-lag WebSocket multiplayer.

   Strict Guardrails:
   - Zero external CDNs, zero new npm dependencies
   - DPR cap: isEco ? 1.15 : 1.5
   - Zero preserveDrawingBuffer: true
   - Zero per-frame allocations in hot simulation loops
   - 100% GPU geometry/material/texture .dispose() + forceContextLoss()
   - Local player showNameTag: false + escaped IGN pill (data-kb3-ign-pill="1")
   - Active multiplayer exit confirm ("Leave active 3v3 match?")
   - Smooth clamped remote lerp: Math.min(1, dt * 14)
   - Strict preset cheers only (FREE_TEXT_FORBIDDEN enforced on server)
   ========================================================================== */

import * as DEFAULT_THREE from '/vendor/three/three.module.min.js';
import { buildScenicHorizonBackdrop } from './koinonia-scenic-horizon.js?v=254';
import { triggerControlFeedback, updateJoystickVisuals } from './koinonia-mobile-controls.js?v=254';
import { createActivePlayerAvatar } from './koinonia-main-map-rig.js?v=254';
import { configureCrispRendererAndShadows, createStorybookSurfaceMaps, getSunlitAtmospherePalette } from './koinonia-visual-pbr.js?v=254';

const OVERLAY_ID = 'koinoniaBasketball3v3Overlay';
const SPORTS_WS_PATH = '/ws/koinonia/sports';

export const BBALL_RULES = Object.freeze({
    WIN_TARGET: 11,
    MATCH_DURATION_SEC: 180,
    OVERTIME_LEAD_REQUIRED: 2,
    SHOT_CLOCK_SEC: 14.0,
    CHECK_BALL_DURATION_SEC: 1.1,
    ARC_RADIUS: 6.75,
    COURT_HALF_W: 7.4,
    COURT_MIN_Z: -5.6,
    COURT_MAX_Z: 7.2,
    HOOP_X: 0,
    HOOP_Y: 3.05,
    HOOP_Z: -4.55,
    RIM_RADIUS: 0.32,
    CHECK_BALL_Z: 3.15,
    PASS_COOLDOWN_SEC: 0,
    CROSSOVER_COOLDOWN_SEC: 4.0,
    SPRINT_CUT_COOLDOWN_SEC: 3.0,
    STEAL_COOLDOWN_SEC: 4.5,
    BLOCK_COOLDOWN_SEC: 3.0,
    ULTI_COOLDOWN_SEC: 14.0,
    ULTI_ACCEL_SEC: 2.5,
    ULTI_CONTEST_WINDOW_SEC: 0.35
});

export const BBALL_PRESET_CHEERS = Object.freeze([
    'Nice shot!',
    'Good rally!',
    'Great save!',
    "Let's go!",
    'Well played!',
    '👏',
    '🔥',
    '🙌'
]);

const AI_ROSTER_PRESETS = Object.freeze([
    Object.freeze({ name: 'Mateo', robeColor: 'sunrise-gold', hairStyle: 'short', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'none' }),
    Object.freeze({ name: 'Kai', robeColor: 'ocean-teal', hairStyle: 'spiky', hairColor: 'midnight', skinTone: 'tone-2', accessory: 'none' }),
    Object.freeze({ name: 'Mika', robeColor: 'ember-orange', hairStyle: 'ponytail', hairColor: 'chestnut', skinTone: 'tone-2', accessory: 'none' }),
    Object.freeze({ name: 'Tala', robeColor: 'sky-blue', hairStyle: 'wavy', hairColor: 'espresso', skinTone: 'tone-4', accessory: 'none' }),
    Object.freeze({ name: 'Jude', robeColor: 'amber-flame', hairStyle: 'curly', hairColor: 'auburn', skinTone: 'tone-5', accessory: 'none' }),
    Object.freeze({ name: 'Nori', robeColor: 'deep-indigo', hairStyle: 'bob', hairColor: 'midnight', skinTone: 'tone-1', accessory: 'none' })
]);

// =========================================================================
// PURE EXPORTED FIBA 3x3 HALF-COURT RULE HELPERS (100% DETERMINISTIC)
// =========================================================================

export function isOutsideThreePointArc(x, z) {
    const px = Number(x) || 0;
    const pz = Number(z) || 0;
    const dist = Math.hypot(px - BBALL_RULES.HOOP_X, pz - BBALL_RULES.HOOP_Z);
    if (dist >= BBALL_RULES.ARC_RADIUS) return true;
    // FIBA 3x3 short corner check near baseline
    if (Math.abs(px) >= 6.6 && pz >= BBALL_RULES.COURT_MIN_Z && pz <= -2.4) return true;
    return false;
}

export function createBasketball3v3State(opts = {}) {
    const cfg = opts && typeof opts === 'object' ? opts : {};
    return {
        scores: { sun: 0, wave: 0 },
        winTarget: Number.isFinite(Number(cfg.winTarget)) ? Math.max(1, Math.floor(Number(cfg.winTarget))) : BBALL_RULES.WIN_TARGET,
        matchClock: Number.isFinite(Number(cfg.matchClock)) ? Math.max(0, Number(cfg.matchClock)) : BBALL_RULES.MATCH_DURATION_SEC,
        shotClock: BBALL_RULES.SHOT_CLOCK_SEC,
        overtime: false,
        overtimeStartScores: null,
        possessionTeam: cfg.possessionTeam === 'wave' ? 'wave' : 'sun',
        ballCleared: cfg.ballCleared !== undefined ? Boolean(cfg.ballCleared) : true,
        phase: cfg.phase || 'live', // 'check_ball' | 'live' | 'shot_flight' | 'scored' | 'violation' | 'finished'
        checkBallTimer: 0,
        winnerTeam: null,
        lastEvent: '',
        stats: {
            points: 0,
            assists: 0,
            steals: 0,
            blocks: 0,
            rebounds: 0,
            shotsMade: 0,
            shotsAttempted: 0,
            twoPointers: 0,
            violations: 0
        }
    };
}

export function evaluateClearArc(matchState, ballX, ballZ) {
    if (!matchState) return { cleared: false, justCleared: false };
    if (matchState.ballCleared) return { cleared: true, justCleared: false };
    if (isOutsideThreePointArc(ballX, ballZ)) {
        matchState.ballCleared = true;
        matchState.lastEvent = 'Arc Cleared — Live!';
        return { cleared: true, justCleared: true };
    }
    return { cleared: false, justCleared: false };
}

export function scoreBasketballBasket(matchState, scoringTeam, opts = {}) {
    if (!matchState || matchState.phase === 'finished' || matchState.winnerTeam) {
        return {
            scored: false,
            points: 0,
            reason: 'match_finished',
            winnerTeam: matchState ? matchState.winnerTeam : null,
            scores: matchState ? { ...matchState.scores } : { sun: 0, wave: 0 }
        };
    }
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const team = scoringTeam === 'wave' ? 'wave' : 'sun';
    const other = team === 'sun' ? 'wave' : 'sun';
    const enforceClearArc = cfg.enforceClearArc !== false;

    if (enforceClearArc && !matchState.ballCleared) {
        return {
            scored: false,
            points: 0,
            reason: 'must_clear_arc',
            winnerTeam: null,
            scores: { ...matchState.scores }
        };
    }

    const outside = cfg.isTwoPointer !== undefined && cfg.isTwoPointer !== null
        ? Boolean(cfg.isTwoPointer)
        : isOutsideThreePointArc(cfg.x, cfg.z);
    const points = outside ? 2 : 1;

    matchState.scores[team] = (Number(matchState.scores[team]) || 0) + points;

    let winnerTeam = null;
    if (matchState.overtime) {
        const lead = matchState.scores[team] - matchState.scores[other];
        if (lead >= BBALL_RULES.OVERTIME_LEAD_REQUIRED) {
            winnerTeam = team;
        }
    } else if (matchState.scores[team] >= matchState.winTarget) {
        winnerTeam = team;
    }

    if (winnerTeam) {
        matchState.winnerTeam = winnerTeam;
        matchState.phase = 'finished';
        matchState.lastEvent = winnerTeam === 'sun' ? 'Team Sun Wins!' : 'Team Wave Wins!';
    } else {
        matchState.possessionTeam = other;
        matchState.shotClock = BBALL_RULES.SHOT_CLOCK_SEC;
        matchState.ballCleared = true;
        matchState.phase = 'check_ball';
        matchState.checkBallTimer = BBALL_RULES.CHECK_BALL_DURATION_SEC;
        matchState.lastEvent = points === 2 ? '2-PT Swish!' : '1-PT Bucket!';
    }

    return {
        scored: true,
        points,
        scoringTeam: team,
        scores: { ...matchState.scores },
        winnerTeam: matchState.winnerTeam,
        nextPossession: matchState.possessionTeam
    };
}

export function stepBasketballShotClock(matchState, dt, opts = {}) {
    if (!matchState || matchState.phase === 'finished' || matchState.winnerTeam) {
        return {
            violation: false,
            overtimeStarted: false,
            shotClock: matchState ? matchState.shotClock : 0,
            matchClock: matchState ? matchState.matchClock : 0,
            winnerTeam: matchState ? matchState.winnerTeam : null
        };
    }

    const cfg = opts && typeof opts === 'object' ? opts : {};
    const step = Math.max(0, Math.min(0.25, Number(dt) || 0));
    let violation = false;
    let overtimeStarted = false;

    if (cfg.rimHit || cfg.possessionChanged) {
        matchState.shotClock = BBALL_RULES.SHOT_CLOCK_SEC;
    }

    const isLivePossession = cfg.isLivePossession !== undefined
        ? Boolean(cfg.isLivePossession)
        : (matchState.phase === 'live');

    if (isLivePossession && !matchState.overtime) {
        matchState.matchClock = Math.max(0, Number((matchState.matchClock - step).toFixed(4)));
        if (matchState.matchClock <= 0) {
            if (matchState.scores.sun !== matchState.scores.wave) {
                matchState.winnerTeam = matchState.scores.sun > matchState.scores.wave ? 'sun' : 'wave';
                matchState.phase = 'finished';
                matchState.lastEvent = 'Final Buzzer!';
                return {
                    violation: false,
                    overtimeStarted: false,
                    shotClock: matchState.shotClock,
                    matchClock: 0,
                    winnerTeam: matchState.winnerTeam
                };
            }
            // Tied at 0:00 -> Overtime: first team to score +2 points ahead wins!
            matchState.overtime = true;
            matchState.overtimeStartScores = { sun: matchState.scores.sun, wave: matchState.scores.wave };
            matchState.shotClock = BBALL_RULES.SHOT_CLOCK_SEC;
            matchState.lastEvent = 'Overtime! First to +2 Ahead Wins!';
            overtimeStarted = true;
        }
    }

    if (isLivePossession && matchState.phase === 'live') {
        matchState.shotClock = Math.max(0, Number((matchState.shotClock - step).toFixed(4)));
        if (matchState.shotClock <= 0) {
            violation = true;
            if (matchState.stats) matchState.stats.violations = (matchState.stats.violations || 0) + 1;
            matchState.possessionTeam = matchState.possessionTeam === 'sun' ? 'wave' : 'sun';
            matchState.shotClock = BBALL_RULES.SHOT_CLOCK_SEC;
            matchState.ballCleared = true;
            matchState.phase = 'check_ball';
            matchState.checkBallTimer = BBALL_RULES.CHECK_BALL_DURATION_SEC;
            matchState.lastEvent = 'Shot Clock Violation!';
        }
    }

    return {
        violation,
        overtimeStarted,
        shotClock: matchState.shotClock,
        matchClock: matchState.matchClock,
        winnerTeam: matchState.winnerTeam
    };
}

export function gradeShotMeter(meterPos, opts = {}) {
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const pos = Math.max(0, Math.min(1, Number(meterPos) || 0));
    const dist = Math.max(0.5, Number(cfg.distance) || 4.8);
    const isContested = Boolean(cfg.isContested);
    const isUlti = Boolean(cfg.isUlti);
    const distFromCenter = Math.abs(pos - 0.5);

    let grade = 'late';
    let baseProb = 0.30;
    let label = 'Off-Timing';

    if (distFromCenter <= 0.09) {
        grade = 'perfect';
        baseProb = isUlti ? 0.98 : 0.93;
        label = isUlti ? 'Clutch Swish!' : 'Green Release!';
    } else if (distFromCenter <= 0.21) {
        grade = 'good';
        baseProb = isUlti ? 0.86 : 0.72;
        label = 'Good Release';
    } else {
        grade = pos < 0.5 ? 'early' : 'late';
        baseProb = isUlti ? 0.54 : 0.30;
        label = pos < 0.5 ? 'Early Release' : 'Late Release';
    }

    const rangePenalty = dist > 7.4 ? Math.min(0.24, (dist - 7.4) * 0.06) : 0;
    const contestPenalty = isContested ? (isUlti ? 0.14 : 0.24) : 0;
    const madeProbability = Math.max(0.08, Math.min(0.99, Number((baseProb - rangePenalty - contestPenalty).toFixed(3))));
    const accuracy = Number((1 - Math.min(1, distFromCenter * 2)).toFixed(3));

    return { grade, accuracy, label, madeProbability };
}

export function computeBasketball3v3FinalScore(matchState, localTeam = 'sun') {
    if (!matchState) return 0;
    const team = localTeam === 'wave' ? 'wave' : 'sun';
    const teamPts = Number(matchState.scores && matchState.scores[team]) || 0;
    const won = matchState.winnerTeam === team;
    const st = matchState.stats || {};
    const raw = (teamPts * 10)
        + ((Number(st.points) || 0) * 8)
        + ((Number(st.assists) || 0) * 10)
        + ((Number(st.steals) || 0) * 12)
        + ((Number(st.blocks) || 0) * 12)
        + ((Number(st.rebounds) || 0) * 6)
        + (won ? 50 : 15);
    return Math.max(0, Math.min(300, Math.round(raw)));
}

function escapeHtml(raw) {
    return String(raw == null ? '' : raw)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatClock(seconds) {
    const s = Math.max(0, Math.ceil(Number(seconds) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
}

function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

function resolveAvatarConfig(raw) {
    const base = { robeColor: 'sunrise-gold', hairStyle: 'short', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'none' };
    if (typeof window !== 'undefined' && window.KoinoniaAvatar && typeof window.KoinoniaAvatar.sanitize === 'function') {
        try {
            return window.KoinoniaAvatar.sanitize(raw || base);
        } catch (_err) {}
    }
    if (raw && typeof raw === 'object') {
        return {
            robeColor: String(raw.robeColor || base.robeColor),
            hairStyle: String(raw.hairStyle || base.hairStyle),
            hairColor: String(raw.hairColor || base.hairColor),
            skinTone: String(raw.skinTone || base.skinTone),
            accessory: String(raw.accessory || base.accessory)
        };
    }
    return base;
}

function safeCreateSurfaceMaps(T, graphicsMode) {
    if (typeof createStorybookSurfaceMaps === 'function') {
        try {
            return createStorybookSurfaceMaps(T, { graphicsMode, texSize: graphicsMode === 'eco' ? 128 : 256 });
        } catch (_err) {}
    }
    return null;
}

function safeGetPalette() {
    if (typeof getSunlitAtmospherePalette === 'function') {
        try {
            return getSunlitAtmospherePalette('day');
        } catch (_err) {}
    }
    return {
        skyTop: 0x38BDF8,
        skyMid: 0x7DD3FC,
        fogHex: 0xBAE6FD,
        sunHex: 0xFFF3D6,
        hemiSky: 0xE0F2FE,
        hemiGround: 0xC29464
    };
}

function safeConfigureCrisp(T, renderer, sunLight, graphicsMode) {
    if (typeof configureCrispRendererAndShadows === 'function') {
        try {
            configureCrispRendererAndShadows(T, renderer, sunLight, { graphicsMode, timePhase: 'day' });
            return;
        } catch (_err) {}
    }
    if (renderer) {
        if (T.ACESFilmicToneMapping !== undefined) renderer.toneMapping = T.ACESFilmicToneMapping;
        if (T.SRGBColorSpace !== undefined) renderer.outputColorSpace = T.SRGBColorSpace;
        renderer.toneMappingExposure = 1.08;
    }
}

// =========================================================================
// STANDALONE LOW-LAG COASTAL 3v3 BASKETBALL SIMULATION & WEBGL ENGINE
// =========================================================================

export function createBasketball3v3Engine(options = {}) {
    const T = options.THREE || (typeof window !== 'undefined' && window.THREE) || DEFAULT_THREE;
    const isEco = String(options.graphicsMode || 'standard') === 'eco';
    const audioEnabled = !options.muted;
    const localAvatarConfig = resolveAvatarConfig(options.avatar || options.avatarConfig || null);
    const localDisplayName = String(options.displayName || 'Friend').slice(0, 24);
    const selfTeam = options.team === 'wave' ? 'wave' : 'sun';
    const localSlot = Number.isInteger(Number(options.localSlot)) && Number(options.localSlot) >= 0 && Number(options.localSlot) < 6
        ? Number(options.localSlot)
        : (selfTeam === 'wave' ? 1 : 0);

    const geometries = [];
    const materials = [];
    const textures = [];
    const avatarHandles = [];
    const trackGeo = (g) => { if (g) geometries.push(g); return g; };
    const trackMat = (m) => { if (m) materials.push(m); return m; };
    const trackTex = (tx) => { if (tx) textures.push(tx); return tx; };

    let scene = null;
    let camera = null;
    let renderer = null;
    let horizon = null;
    let surfaceMaps = null;
    let rafId = null;
    let lastFrameMs = 0;

    // Scene mesh references
    let ballMesh = null;
    let ballShadowMesh = null;
    let ballGlowMesh = null;
    let netMesh = null;
    let arcGlowMesh = null;
    let guardAuraMesh = null;
    const trailMeshes = [];
    const trailPositions = [];
    let trailWriteIdx = 0;
    let trailAccum = 0;

    // Pre-allocated scratch values (zero per-frame allocations)
    const _setupDummy = typeof T.Object3D === 'function' ? new T.Object3D() : null;

    // 6-slot half-court player roster (even slots = Team Sun, odd slots = Team Wave)
    const defaultPositions = [
        { x: 0.0, z: 3.15 },   // slot 0 (Sun PG)
        { x: 0.0, z: 0.85 },   // slot 1 (Wave PG)
        { x: -4.4, z: 1.9 },   // slot 2 (Sun Wing L)
        { x: -3.2, z: -0.9 },  // slot 3 (Wave Wing L)
        { x: 4.4, z: 1.9 },    // slot 4 (Sun Wing R)
        { x: 3.2, z: -0.9 }    // slot 5 (Wave Wing R)
    ];

    const players = [];
    for (let slot = 0; slot < 6; slot += 1) {
        const team = (slot % 2 === 0) ? 'sun' : 'wave';
        const isLocal = slot === localSlot;
        const preset = AI_ROSTER_PRESETS[slot % AI_ROSTER_PRESETS.length];
        const pos = defaultPositions[slot];
        players.push({
            slot,
            team,
            roleIdx: Math.floor(slot / 2), // 0 = guard, 1 = left wing, 2 = right wing
            isLocal,
            isHuman: isLocal,
            actorKey: isLocal ? (options.selfActorKey || 'local') : null,
            displayName: isLocal ? localDisplayName : preset.name,
            avatarConfig: isLocal ? localAvatarConfig : preset,
            x: pos.x,
            y: 0,
            z: pos.z,
            targetX: pos.x,
            targetZ: pos.z,
            vx: 0,
            vz: 0,
            vy: 0,
            facingX: 0,
            facingZ: -1,
            yaw: Math.PI,
            stridePhase: slot * 1.1,
            crossoverTimer: 0,
            sprintCutTimer: 0,
            stunTimer: 0,
            guardActive: false,
            guardTimer: 0,
            stealLungeTimer: 0,
            blockJumpTimer: 0,
            aiDecisionTimer: 0.4 + slot * 0.17,
            group: null,
            avatarHandle: null,
            ringMesh: null
        });
    }

    const match = createBasketball3v3State({ possessionTeam: 'sun', ballCleared: true, phase: 'check_ball' });
    match.checkBallTimer = 0.85;

    const state = {
        sportSlug: 'basketball-3v3',
        running: false,
        disposed: false,
        completed: false,
        elapsedMs: 0,
        liveMultiplayer: Boolean(options.liveMultiplayer),
        isHost: options.isHost !== undefined ? Boolean(options.isHost) : true,
        localSlot,
        selfTeam,
        zoomScale: 1.0,
        viewportW: 390,
        viewportH: 844,
        camX: 0,
        camY: 9.2,
        camZ: 12.6,
        camLookX: 0,
        camLookY: 1.4,
        camLookZ: -1.6,
        match,
        players,
        ball: {
            x: 0,
            y: 1.1,
            z: BBALL_RULES.CHECK_BALL_Z,
            vx: 0,
            vy: 0,
            vz: 0,
            carrierSlot: 0,
            lastPasserSlot: -1,
            lastPassTime: 0,
            inPass: false,
            passFromX: 0,
            passFromZ: 0,
            passToSlot: -1,
            passT: 0,
            passDur: 0.34,
            inShot: false,
            shotShooterSlot: -1,
            shotTeam: 'sun',
            shotFromX: 0,
            shotFromY: 1.75,
            shotFromZ: 0,
            shotT: 0,
            shotDur: 0.86,
            shotPeakY: 4.9,
            shotWillMake: false,
            shotIsTwo: false,
            shotIsUlti: false,
            shotContestWindow: 0,
            shotBlocked: false,
            loose: false,
            netRippleTimer: 0
        },
        shotMeter: {
            active: false,
            pos: 0.12,
            dir: 1,
            speed: 1.55,
            isUlti: false
        },
        skills: {
            s1: { cooldown: 0, maxCooldown: 0, ready: true },
            s2: { cooldown: 0, maxCooldown: BBALL_RULES.CROSSOVER_COOLDOWN_SEC, ready: true },
            ulti: {
                cooldown: 0,
                maxCooldown: BBALL_RULES.ULTI_COOLDOWN_SEC,
                ready: true,
                telegraphTimer: 0
            }
        },
        input: {
            left: false,
            right: false,
            up: false,
            down: false,
            joyX: 0,
            joyY: 0
        },
        feedbackBanner: 'Check Ball — Team Sun!',
        feedbackTimer: 1.4,
        lastPosEmitMs: 0,
        lastStateEmitMs: 0
    };

    const callbacks = {
        onHudUpdate: typeof options.onHudUpdate === 'function' ? options.onHudUpdate : null,
        onMatchComplete: typeof options.onMatchComplete === 'function' ? options.onMatchComplete : null,
        onSendPos: typeof options.onSendPos === 'function' ? options.onSendPos : null,
        onSendAction: typeof options.onSendAction === 'function' ? options.onSendAction : null,
        onSendState: typeof options.onSendState === 'function' ? options.onSendState : null
    };

    function setBanner(text, duration = 1.6) {
        state.feedbackBanner = String(text || '');
        state.feedbackTimer = Math.max(0.2, Number(duration) || 1.6);
    }

    function accelerateUlti(sec = BBALL_RULES.ULTI_ACCEL_SEC) {
        const u = state.skills.ulti;
        u.cooldown = Math.max(0, u.cooldown - Math.max(0, Number(sec) || 0));
        u.ready = u.cooldown <= 0.01;
    }

    function getLocalPlayer() {
        return state.players[state.localSlot] || state.players[0];
    }

    function getBallCarrier() {
        const idx = state.ball.carrierSlot;
        return (idx >= 0 && idx < state.players.length) ? state.players[idx] : null;
    }

    function getContextRole() {
        const me = getLocalPlayer();
        const carrier = getBallCarrier();
        if (carrier && carrier.slot === me.slot) return 'offense_ball';
        if (state.match.possessionTeam === me.team) return 'offense_no_ball';
        return 'defense';
    }

    function getContextSkillMeta() {
        const role = getContextRole();
        if (role === 'offense_ball') {
            return {
                role,
                s1: { icon: '🤝', label: 'Pass', maxCd: 0 },
                s2: { icon: '⚡', label: 'Crossover', maxCd: BBALL_RULES.CROSSOVER_COOLDOWN_SEC },
                ulti: { icon: state.skills.ulti.ready ? '🔥' : '🏀', label: state.skills.ulti.ready ? 'Clutch Dunk' : (state.shotMeter.active ? 'Release!' : 'Shoot'), maxCd: BBALL_RULES.ULTI_COOLDOWN_SEC }
            };
        }
        if (role === 'offense_no_ball') {
            return {
                role,
                s1: { icon: '🙌', label: 'Call Pass', maxCd: 0 },
                s2: { icon: '💨', label: 'Sprint Cut', maxCd: BBALL_RULES.SPRINT_CUT_COOLDOWN_SEC },
                ulti: { icon: '🛡️', label: 'Set Screen', maxCd: 0 }
            };
        }
        return {
            role,
            s1: { icon: '🛡️', label: 'Guard', maxCd: 0 },
            s2: { icon: '✋', label: 'Steal', maxCd: BBALL_RULES.STEAL_COOLDOWN_SEC },
            ulti: { icon: state.skills.ulti.ready ? '💥' : '🖐️', label: state.skills.ulti.ready ? 'Clutch Swat' : 'Block', maxCd: BBALL_RULES.BLOCK_COOLDOWN_SEC }
        };
    }

    function arrangeCheckBall(possessionTeam) {
        const team = possessionTeam === 'wave' ? 'wave' : 'sun';
        state.match.possessionTeam = team;
        state.match.ballCleared = true;
        state.match.shotClock = BBALL_RULES.SHOT_CLOCK_SEC;
        state.shotMeter.active = false;

        let carrierSlot = team === 'sun' ? 0 : 1;
        const localP = getLocalPlayer();
        if (localP && localP.team === team) carrierSlot = localP.slot;

        const offSlots = state.players.filter((p) => p.team === team);
        const defSlots = state.players.filter((p) => p.team !== team);
        const offCoords = [
            { x: 0.0, z: BBALL_RULES.CHECK_BALL_Z },
            { x: -4.5, z: 1.75 },
            { x: 4.5, z: 1.75 }
        ];
        const defCoords = [
            { x: 0.0, z: 1.1 },
            { x: -3.2, z: -0.9 },
            { x: 3.2, z: -0.9 }
        ];

        // Put carrier at top of key
        offSlots.sort((a, b) => (a.slot === carrierSlot ? -1 : (b.slot === carrierSlot ? 1 : a.slot - b.slot)));
        for (let i = 0; i < offSlots.length; i += 1) {
            const p = offSlots[i];
            const c = offCoords[i] || offCoords[0];
            p.x = c.x; p.z = c.z; p.targetX = c.x; p.targetZ = c.z;
            p.vx = 0; p.vz = 0; p.vy = 0; p.y = 0;
            p.facingX = 0; p.facingZ = -1; p.yaw = Math.PI;
        }
        for (let i = 0; i < defSlots.length; i += 1) {
            const p = defSlots[i];
            const c = defCoords[i] || defCoords[0];
            p.x = c.x; p.z = c.z; p.targetX = c.x; p.targetZ = c.z;
            p.vx = 0; p.vz = 0; p.vy = 0; p.y = 0;
            p.facingX = 0; p.facingZ = 1; p.yaw = 0;
        }

        const b = state.ball;
        b.carrierSlot = carrierSlot;
        b.inPass = false;
        b.inShot = false;
        b.loose = false;
        b.shotBlocked = false;
        b.x = offCoords[0].x;
        b.y = 1.05;
        b.z = offCoords[0].z - 0.35;
        b.vx = 0; b.vy = 0; b.vz = 0;
    }

    function buildAvatarForPlayer(player) {
        const group = new T.Group();
        let handle = null;
        if (typeof createActivePlayerAvatar === 'function') {
            try {
                handle = createActivePlayerAvatar(T, {
                    avatarConfig: player.avatarConfig,
                    displayName: player.displayName,
                    scale: 1.08,
                    castShadow: !isEco,
                    showNameTag: false
                });
                if (handle && handle.group) {
                    handle.group.userData = handle.group.userData || {};
                    handle.group.userData.appliedAvatarConfig = { ...player.avatarConfig };
                    handle.group.userData.displayName = player.displayName;
                    handle.group.userData.showNameTag = false;
                    group.add(handle.group);
                    avatarHandles.push(handle);
                }
            } catch (_err) {
                handle = null;
            }
        }
        if (!handle || !handle.group) {
            const bodyColor = player.team === 'sun' ? 0xEA580C : 0x0284C7;
            const body = new T.Mesh(
                trackGeo(new T.CylinderGeometry(0.28, 0.38, 1.05, 8)),
                trackMat(new T.MeshStandardMaterial({ color: bodyColor, roughness: 0.72 }))
            );
            body.position.set(0, 0.56, 0);
            const head = new T.Mesh(
                trackGeo(new T.SphereGeometry(0.24, 10, 10)),
                trackMat(new T.MeshStandardMaterial({ color: 0xD99B6C, roughness: 0.65 }))
            );
            head.position.set(0, 1.32, 0);
            group.add(body, head);
        }

        // Distinct team ground ring (Warm Gold for Team Sun, Coastal Teal for Team Wave)
        const ringColor = player.team === 'sun' ? 0xF59E0B : 0x06B6D4;
        const ring = new T.Mesh(
            trackGeo(new T.RingGeometry(0.42, player.isLocal ? 0.62 : 0.54, 20)),
            trackMat(new T.MeshBasicMaterial({
                color: ringColor,
                side: T.DoubleSide !== undefined ? T.DoubleSide : 2,
                transparent: true,
                opacity: player.isLocal ? 0.92 : 0.65,
                polygonOffset: true,
                polygonOffsetFactor: -2,
                polygonOffsetUnits: -2
            }))
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(0, 0.035, 0);
        group.add(ring);

        group.userData = group.userData || {};
        group.userData.appliedAvatarConfig = { ...player.avatarConfig };
        group.userData.displayName = player.displayName;
        group.userData.showNameTag = false;
        group.position.set(player.x, 0, player.z);
        player.group = group;
        player.avatarHandle = handle;
        player.ringMesh = ring;
        return group;
    }

    function buildHalfCourtScene() {
        scene = new T.Scene();
        const pal = safeGetPalette();
        if (typeof T.Color === 'function') {
            scene.background = new T.Color(pal.skyMid || 0x7DD3FC);
        }
        if (typeof T.FogExp2 === 'function') {
            scene.fog = new T.FogExp2(pal.fogHex || 0xBAE6FD, 0.0048);
        }

        const hemi = new T.HemisphereLight(pal.hemiSky || 0xE0F2FE, pal.hemiGround || 0xC29464, 1.05);
        scene.add(hemi);

        const sun = new T.DirectionalLight(pal.sunHex || 0xFFF3D6, 1.78);
        sun.position.set(14, 22, 16);
        scene.add(sun);

        const fill = new T.DirectionalLight(0x7DD3FC, 0.44);
        fill.position.set(-14, 10, -10);
        scene.add(fill);

        safeConfigureCrisp(T, renderer, sun, isEco ? 'eco' : 'standard');
        surfaceMaps = safeCreateSurfaceMaps(T, isEco ? 'eco' : 'standard');

        // Coastal Scenic Horizon (turquoise bay, ocean, clouds, palms backdrop)
        if (typeof buildScenicHorizonBackdrop === 'function') {
            try {
                horizon = buildScenicHorizonBackdrop(T, scene, {
                    graphicsMode: isEco ? 'eco' : 'standard',
                    waterY: -1.15,
                    islandRadius: 19
                });
            } catch (_err) {
                horizon = null;
            }
        }

        // Coastal timber boardwalk pier deck under the court
        const deckMatOpts = { color: 0xB48358, roughness: 0.84 };
        if (surfaceMaps && surfaceMaps.timber && surfaceMaps.timber.map) {
            deckMatOpts.map = surfaceMaps.timber.map;
        }
        const deck = new T.Mesh(
            trackGeo(new T.BoxGeometry(22.5, 0.8, 19.5)),
            trackMat(new T.MeshStandardMaterial(deckMatOpts))
        );
        deck.position.set(0, -0.45, 0.8);
        deck.receiveShadow = !isEco;
        scene.add(deck);

        // Sunlit coastal painted hardcourt floor
        const floorMatOpts = { color: 0xF3D5B5, roughness: 0.72, metalness: 0.04 };
        if (surfaceMaps && surfaceMaps.stone && surfaceMaps.stone.map) {
            floorMatOpts.map = surfaceMaps.stone.map;
        }
        const floor = new T.Mesh(
            trackGeo(new T.PlaneGeometry(15.2, 13.4)),
            trackMat(new T.MeshStandardMaterial(floorMatOpts))
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(0, 0.0, 0.8);
        floor.receiveShadow = !isEco;
        scene.add(floor);

        // Painted Key / Paint Zone (warm coastal coral-terracotta with polygonOffset to avoid z-fighting)
        const keyMat = trackMat(new T.MeshStandardMaterial({
            color: 0xEA580C,
            roughness: 0.65,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1
        }));
        const keyPlane = new T.Mesh(trackGeo(new T.PlaneGeometry(4.9, 5.2)), keyMat);
        keyPlane.rotation.x = -Math.PI / 2;
        keyPlane.position.set(0, 0.008, -3.0);
        keyPlane.receiveShadow = !isEco;
        scene.add(keyPlane);

        // Crisp white court lines (polygonOffset: true)
        const lineMat = trackMat(new T.MeshBasicMaterial({
            color: 0xFFFFFF,
            side: T.DoubleSide !== undefined ? T.DoubleSide : 2,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2
        }));

        const addLine = (w, d, x, z) => {
            const m = new T.Mesh(trackGeo(new T.PlaneGeometry(w, d)), lineMat);
            m.rotation.x = -Math.PI / 2;
            m.position.set(x, 0.014, z);
            scene.add(m);
        };
        // Outer boundary lines
        addLine(15.0, 0.1, 0, -5.6);
        addLine(15.0, 0.1, 0, 7.2);
        addLine(0.1, 12.8, -7.45, 0.8);
        addLine(0.1, 12.8, 7.45, 0.8);
        // Key outline & free-throw line
        addLine(4.9, 0.09, 0, -0.4);
        addLine(0.09, 5.2, -2.45, -3.0);
        addLine(0.09, 5.2, 2.45, -3.0);

        // Free-throw circle
        const ftCircle = new T.Mesh(trackGeo(new T.RingGeometry(1.75, 1.84, 32)), lineMat);
        ftCircle.rotation.x = -Math.PI / 2;
        ftCircle.position.set(0, 0.015, -0.4);
        scene.add(ftCircle);

        // Check-ball circle at top of the key
        const checkCircle = new T.Mesh(trackGeo(new T.RingGeometry(0.62, 0.72, 24)), lineMat);
        checkCircle.rotation.x = -Math.PI / 2;
        checkCircle.position.set(0, 0.016, BBALL_RULES.CHECK_BALL_Z);
        scene.add(checkCircle);

        // 3-Point Arc (radius 6.75m centered on hoop z = -4.55) — crisp white + dynamic Clear-the-Arc glow
        const arcRing = new T.Mesh(
            trackGeo(new T.RingGeometry(BBALL_RULES.ARC_RADIUS - 0.06, BBALL_RULES.ARC_RADIUS + 0.06, 48, 1, 0, Math.PI)),
            lineMat
        );
        arcRing.rotation.x = -Math.PI / 2;
        arcRing.position.set(0, 0.016, BBALL_RULES.HOOP_Z);
        scene.add(arcRing);

        arcGlowMesh = new T.Mesh(
            trackGeo(new T.RingGeometry(BBALL_RULES.ARC_RADIUS - 0.24, BBALL_RULES.ARC_RADIUS + 0.24, 48, 1, 0, Math.PI)),
            trackMat(new T.MeshBasicMaterial({
                color: 0x38BDF8,
                side: T.DoubleSide !== undefined ? T.DoubleSide : 2,
                transparent: true,
                opacity: 0.0,
                polygonOffset: true,
                polygonOffsetFactor: -3,
                polygonOffsetUnits: -3
            }))
        );
        arcGlowMesh.rotation.x = -Math.PI / 2;
        arcGlowMesh.position.set(0, 0.02, BBALL_RULES.HOOP_Z);
        scene.add(arcGlowMesh);

        // Basketball Stanchion, Backboard, Rim & Net (single hoop at z = -4.55)
        const stanchionMat = trackMat(new T.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.52, metalness: 0.45 }));
        const pole = new T.Mesh(trackGeo(new T.CylinderGeometry(0.14, 0.17, 3.7, 10)), stanchionMat);
        pole.position.set(0, 1.85, -5.85);
        pole.castShadow = !isEco;
        scene.add(pole);

        const pad = new T.Mesh(
            trackGeo(new T.BoxGeometry(0.42, 1.75, 0.42)),
            trackMat(new T.MeshStandardMaterial({ color: 0x0284C7, roughness: 0.72 }))
        );
        pad.position.set(0, 0.9, -5.82);
        scene.add(pad);

        const arm = new T.Mesh(trackGeo(new T.BoxGeometry(0.18, 0.18, 1.1)), stanchionMat);
        arm.position.set(0, 3.42, -5.35);
        scene.add(arm);

        const board = new T.Mesh(
            trackGeo(new T.BoxGeometry(1.88, 1.12, 0.07)),
            trackMat(new T.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.25, transparent: true, opacity: 0.88 }))
        );
        board.position.set(0, 3.48, -4.95);
        scene.add(board);

        const shooterBox = new T.Mesh(
            trackGeo(new T.BoxGeometry(0.62, 0.46, 0.085)),
            trackMat(new T.MeshBasicMaterial({ color: 0xEA580C }))
        );
        shooterBox.position.set(0, 3.26, -4.94);
        scene.add(shooterBox);

        const rim = new T.Mesh(
            trackGeo(new T.TorusGeometry(BBALL_RULES.RIM_RADIUS, 0.036, 10, 24)),
            trackMat(new T.MeshStandardMaterial({ color: 0xF97316, roughness: 0.35, metalness: 0.5 }))
        );
        rim.rotation.x = Math.PI / 2;
        rim.position.set(BBALL_RULES.HOOP_X, BBALL_RULES.HOOP_Y, BBALL_RULES.HOOP_Z);
        scene.add(rim);

        netMesh = new T.Mesh(
            trackGeo(new T.CylinderGeometry(0.30, 0.18, 0.48, 12, 1, true)),
            trackMat(new T.MeshBasicMaterial({
                color: 0xFFFFFF,
                wireframe: true,
                transparent: true,
                opacity: 0.85
            }))
        );
        netMesh.position.set(BBALL_RULES.HOOP_X, BBALL_RULES.HOOP_Y - 0.24, BBALL_RULES.HOOP_Z);
        scene.add(netMesh);

        // Coastal Spectator Bleachers & Low-Poly Fiesta Buntings (InstancedMesh where repeated)
        const bleacherMat = trackMat(new T.MeshStandardMaterial({ color: 0x92400E, roughness: 0.82 }));
        for (const side of [-1, 1]) {
            for (let tier = 0; tier < 3; tier += 1) {
                const bench = new T.Mesh(trackGeo(new T.BoxGeometry(0.85, 0.32, 9.5)), bleacherMat);
                bench.position.set(side * (9.2 + tier * 0.72), 0.24 + tier * 0.38, 0.5);
                scene.add(bench);
            }
        }

        // Bunting posts + colorful pennants
        const postGeo = trackGeo(new T.CylinderGeometry(0.07, 0.08, 4.4, 6));
        const postMat = trackMat(new T.MeshStandardMaterial({ color: 0x78350F, roughness: 0.85 }));
        const buntingCorners = [[-8.6, -5.8], [8.6, -5.8], [-8.6, 6.8], [8.6, 6.8]];
        for (let i = 0; i < buntingCorners.length; i += 1) {
            const p = new T.Mesh(postGeo, postMat);
            p.position.set(buntingCorners[i][0], 2.2, buntingCorners[i][1]);
            scene.add(p);
        }

        const flagCount = isEco ? 12 : 24;
        if (typeof T.InstancedMesh === 'function' && _setupDummy) {
            const flagInst = new T.InstancedMesh(
                trackGeo(new T.ConeGeometry(0.22, 0.42, 3)),
                trackMat(new T.MeshStandardMaterial({ color: 0xF59E0B, roughness: 0.6 })),
                flagCount
            );
            const flagColors = [0xF59E0B, 0x06B6D4, 0xFB7185, 0xFACC15, 0x34D399];
            const tmpCol = typeof T.Color === 'function' ? new T.Color() : null;
            for (let i = 0; i < flagCount; i += 1) {
                const u = i / Math.max(1, flagCount - 1);
                const x = -8.2 + u * 16.4;
                const sag = Math.sin(u * Math.PI) * 0.65;
                _setupDummy.position.set(x, 4.25 - sag, -5.8);
                _setupDummy.rotation.set(Math.PI, 0, 0);
                _setupDummy.scale.set(1, 1, 1);
                _setupDummy.updateMatrix();
                flagInst.setMatrixAt(i, _setupDummy.matrix);
                if (tmpCol && typeof flagInst.setColorAt === 'function') {
                    tmpCol.setHex(flagColors[i % flagColors.length]);
                    flagInst.setColorAt(i, tmpCol);
                }
            }
            if (flagInst.instanceMatrix) flagInst.instanceMatrix.needsUpdate = true;
            if (flagInst.instanceColor) flagInst.instanceColor.needsUpdate = true;
            scene.add(flagInst);
        }

        // Coastal Palms framing the court backdrop
        const trunkMat = trackMat(new T.MeshStandardMaterial({ color: 0x854D0E, roughness: 0.88 }));
        const frondMat = trackMat(new T.MeshStandardMaterial({ color: 0x16A34A, roughness: 0.72 }));
        const palmCoords = [[-10.4, -7.2], [10.4, -7.2], [-11.2, 4.5], [11.2, 4.5]];
        for (let i = 0; i < palmCoords.length; i += 1) {
            const g = new T.Group();
            g.position.set(palmCoords[i][0], 0, palmCoords[i][1]);
            const trunk = new T.Mesh(trackGeo(new T.CylinderGeometry(0.16, 0.28, 4.8, 7)), trunkMat);
            trunk.position.set(0, 2.4, 0);
            g.add(trunk);
            const crown = new T.Mesh(trackGeo(new T.ConeGeometry(1.7, 1.3, 7)), frondMat);
            crown.position.set(0, 5.1, 0);
            g.add(crown);
            scene.add(g);
        }

        // Guard contest aura ring (follows local player when Guarding)
        guardAuraMesh = new T.Mesh(
            trackGeo(new T.RingGeometry(0.9, 1.55, 24)),
            trackMat(new T.MeshBasicMaterial({
                color: 0x38BDF8,
                side: T.DoubleSide !== undefined ? T.DoubleSide : 2,
                transparent: true,
                opacity: 0.48,
                polygonOffset: true,
                polygonOffsetFactor: -3,
                polygonOffsetUnits: -3
            }))
        );
        guardAuraMesh.rotation.x = -Math.PI / 2;
        guardAuraMesh.visible = false;
        scene.add(guardAuraMesh);

        // Basketball mesh + ground shadow + Ulti golden aura + trail pool (zero per-frame allocs!)
        ballMesh = new T.Mesh(
            trackGeo(new T.SphereGeometry(0.24, 14, 12)),
            trackMat(new T.MeshStandardMaterial({ color: 0xEA580C, roughness: 0.52, metalness: 0.08 }))
        );
        ballMesh.castShadow = !isEco;
        scene.add(ballMesh);

        ballGlowMesh = new T.Mesh(
            trackGeo(new T.SphereGeometry(0.36, 12, 10)),
            trackMat(new T.MeshBasicMaterial({ color: 0xFACC15, transparent: true, opacity: 0.42 }))
        );
        ballGlowMesh.visible = false;
        scene.add(ballGlowMesh);

        ballShadowMesh = new T.Mesh(
            trackGeo(new T.CircleGeometry(0.3, 16)),
            trackMat(new T.MeshBasicMaterial({ color: 0x0F172A, transparent: true, opacity: 0.32 }))
        );
        ballShadowMesh.rotation.x = -Math.PI / 2;
        ballShadowMesh.position.set(0, 0.024, 0);
        scene.add(ballShadowMesh);

        const trailCount = isEco ? 4 : 8;
        const trailGeo = trackGeo(new T.SphereGeometry(0.14, 8, 8));
        const trailMat = trackMat(new T.MeshBasicMaterial({ color: 0xFDE047, transparent: true, opacity: 0.55 }));
        for (let i = 0; i < trailCount; i += 1) {
            const tm = new T.Mesh(trailGeo, trailMat);
            tm.visible = false;
            scene.add(tm);
            trailMeshes.push(tm);
            trailPositions.push({ x: 0, y: -10, z: 0, life: 0 });
        }

        // Build all 6 player avatars
        for (let i = 0; i < state.players.length; i += 1) {
            scene.add(buildAvatarForPlayer(state.players[i]));
        }

        arrangeCheckBall('sun');
    }

    function mount(hostEl) {
        if (!hostEl) return;
        const w = Math.max(240, Number(hostEl.clientWidth) || (typeof window !== 'undefined' ? window.innerWidth : 390) || 390);
        const h = Math.max(240, Number(hostEl.clientHeight) || (typeof window !== 'undefined' ? window.innerHeight : 844) || 844);
        state.viewportW = w;
        state.viewportH = h;

        // Zero preserveDrawingBuffer: true; capped DPR for 60 FPS mobile
        renderer = new T.WebGLRenderer({ antialias: !isEco, powerPreference: 'high-performance' });
        const dpr = Math.min((typeof window !== 'undefined' ? Number(window.devicePixelRatio) || 1 : 1), isEco ? 1.15 : 1.5);
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h);
        if (renderer.domElement && renderer.domElement.style) {
            renderer.domElement.style.width = '100%';
            renderer.domElement.style.height = '100%';
            renderer.domElement.style.display = 'block';
        }
        hostEl.appendChild(renderer.domElement);

        const aspect = w / h;
        const isPortrait = aspect < 0.9;
        camera = new T.PerspectiveCamera(isPortrait ? 58 : 48, aspect, 0.2, 220);
        buildHalfCourtScene();
        updateCamera(1.0);
        renderer.render(scene, camera);
    }

    function resize(w, h) {
        const safeW = Math.max(240, Number(w) || 390);
        const safeH = Math.max(240, Number(h) || 844);
        state.viewportW = safeW;
        state.viewportH = safeH;
        if (camera) {
            const aspect = safeW / safeH;
            camera.aspect = aspect;
            camera.fov = aspect < 0.9 ? 58 : 48;
            if (typeof camera.updateProjectionMatrix === 'function') camera.updateProjectionMatrix();
        }
        if (renderer) {
            const dpr = Math.min((typeof window !== 'undefined' ? Number(window.devicePixelRatio) || 1 : 1), isEco ? 1.15 : 1.5);
            renderer.setPixelRatio(dpr);
            renderer.setSize(safeW, safeH);
        }
    }

    function adjustZoom(delta) {
        state.zoomScale = clamp(Number((state.zoomScale + delta).toFixed(2)), 0.72, 1.45);
        return state.zoomScale;
    }

    function resetZoom() {
        state.zoomScale = 1.0;
        return state.zoomScale;
    }

    function updateCamera(dt) {
        if (!camera) return;
        const isPortrait = (state.viewportW / Math.max(1, state.viewportH)) < 0.9;
        const localP = getLocalPlayer();
        const focusX = (state.ball.x * 0.45 + localP.x * 0.55) * 0.48;
        const focusZ = clamp((state.ball.z * 0.45 + localP.z * 0.55) * 0.35 - 1.15, -3.2, 2.2);

        const baseZ = isPortrait ? 13.8 : 11.4;
        const baseY = isPortrait ? 10.6 : 8.4;
        const targetCamX = clamp(focusX * 0.85, -4.4, 4.4);
        const targetCamY = baseY * state.zoomScale;
        const targetCamZ = (baseZ + focusZ * 0.25) * state.zoomScale;

        const alpha = Math.min(1, dt * 6.5);
        state.camX += (targetCamX - state.camX) * alpha;
        state.camY += (targetCamY - state.camY) * alpha;
        state.camZ += (targetCamZ - state.camZ) * alpha;
        state.camLookX += (focusX * 0.55 - state.camLookX) * alpha;
        state.camLookY = 1.35;
        state.camLookZ += (focusZ - state.camLookZ) * alpha;

        camera.position.set(state.camX, state.camY, state.camZ);
        camera.lookAt(state.camLookX, state.camLookY, state.camLookZ);
    }

    // ---------------------------------------------------------------------
    // GAMEPLAY ACTIONS (PASS, CROSSOVER, SHOOT/ULTI, GUARD, STEAL, BLOCK)
    // ---------------------------------------------------------------------
    function findBestPassTarget(passer) {
        let best = null;
        let bestScore = -1e9;
        for (let i = 0; i < state.players.length; i += 1) {
            const p = state.players[i];
            if (p.slot === passer.slot || p.team !== passer.team) continue;
            const dx = p.x - passer.x;
            const dz = p.z - passer.z;
            const dist = Math.hypot(dx, dz) || 1;
            const align = ((dx / dist) * passer.facingX + (dz / dist) * passer.facingZ);
            // Bonus if ball needs to be cleared and teammate is outside the arc!
            const clearBonus = (!state.match.ballCleared && isOutsideThreePointArc(p.x, p.z)) ? 2.5 : 0;
            // Bonus for openness from nearest defender
            let minDef = 10;
            for (let j = 0; j < state.players.length; j += 1) {
                const d = state.players[j];
                if (d.team === passer.team) continue;
                const dd = Math.hypot(d.x - p.x, d.z - p.z);
                if (dd < minDef) minDef = dd;
            }
            const score = align * 2.2 + minDef * 0.8 + clearBonus - dist * 0.08;
            if (score > bestScore) {
                bestScore = score;
                best = p;
            }
        }
        return best;
    }

    function executePass(passer, explicitTarget = null) {
        if (!passer || state.ball.carrierSlot !== passer.slot || state.ball.inShot || state.ball.inPass) return false;
        const target = explicitTarget || findBestPassTarget(passer);
        if (!target) return false;

        const b = state.ball;
        b.carrierSlot = -1;
        b.lastPasserSlot = passer.slot;
        b.lastPassTime = state.elapsedMs;
        b.inPass = true;
        b.passFromX = passer.x;
        b.passFromZ = passer.z;
        b.passToSlot = target.slot;
        b.passT = 0;
        const dist = Math.hypot(target.x - passer.x, target.z - passer.z);
        b.passDur = clamp(dist / 16.5, 0.22, 0.52);

        if (passer.isLocal) {
            accelerateUlti(BBALL_RULES.ULTI_ACCEL_SEC);
            triggerControlFeedback('interact', audioEnabled);
            setBanner(`Pass → ${target.displayName}`, 0.95);
            if (callbacks.onSendAction) {
                callbacks.onSendAction({ action: 'pass', x: passer.x, z: passer.z, targetSlot: target.slot, targetX: target.x, targetZ: target.z });
            }
        }
        return true;
    }

    function launchShot(shooter, meterPos = 0.5, isUlti = false) {
        if (!shooter || state.ball.carrierSlot !== shooter.slot || state.ball.inShot || state.ball.inPass) return false;
        if (!state.match.ballCleared) {
            if (shooter.isLocal) setBanner('Clear the Arc First!', 1.2);
            return false;
        }

        // Check nearest defender contest
        let contested = false;
        for (let i = 0; i < state.players.length; i += 1) {
            const d = state.players[i];
            if (d.team === shooter.team) continue;
            const distDef = Math.hypot(d.x - shooter.x, d.z - shooter.z);
            if (distDef < (d.guardActive ? 2.35 : 1.75)) {
                contested = true;
                break;
            }
        }

        const distToHoop = Math.hypot(shooter.x - BBALL_RULES.HOOP_X, shooter.z - BBALL_RULES.HOOP_Z);
        const graded = gradeShotMeter(meterPos, { isContested: contested, isUlti, distance: distToHoop });
        const roll = Math.random();
        const willMake = roll <= graded.madeProbability;
        const isTwo = isOutsideThreePointArc(shooter.x, shooter.z);

        const b = state.ball;
        b.carrierSlot = -1;
        b.inShot = true;
        b.shotShooterSlot = shooter.slot;
        b.shotTeam = shooter.team;
        b.shotFromX = shooter.x;
        b.shotFromY = 1.9;
        b.shotFromZ = shooter.z;
        b.shotT = 0;
        b.shotDur = clamp(0.62 + distToHoop * 0.042, 0.58, 1.08);
        b.shotPeakY = isUlti && distToHoop < 3.6 ? 4.15 : clamp(4.4 + distToHoop * 0.16, 4.3, 6.2);
        b.shotWillMake = willMake;
        b.shotIsTwo = isTwo;
        b.shotIsUlti = isUlti;
        b.shotContestWindow = BBALL_RULES.ULTI_CONTEST_WINDOW_SEC;
        b.shotBlocked = false;

        shooter.vy = isUlti ? 6.4 : 4.4;
        state.match.phase = 'shot_flight';

        if (shooter.isLocal) {
            state.match.stats.shotsAttempted += 1;
            if (isUlti) {
                state.skills.ulti.cooldown = BBALL_RULES.ULTI_COOLDOWN_SEC;
                state.skills.ulti.ready = false;
                state.skills.ulti.telegraphTimer = BBALL_RULES.ULTI_CONTEST_WINDOW_SEC;
            }
            triggerControlFeedback(isUlti ? 'dash' : 'jump', audioEnabled);
            setBanner(isUlti ? `🔥 ${graded.label}` : `${graded.label}${contested ? ' (Contested)' : ''}`, 1.25);
            if (callbacks.onSendAction) {
                callbacks.onSendAction({
                    action: 'shoot',
                    x: shooter.x,
                    z: shooter.z,
                    targetX: BBALL_RULES.HOOP_X,
                    targetZ: BBALL_RULES.HOOP_Z,
                    power: meterPos,
                    isUlti,
                    quality: graded.grade
                });
            }
        }
        return true;
    }

    function triggerSkill(slotKey) {
        if (state.disposed || state.completed || state.match.phase === 'finished') return { ok: false, reason: 'finished' };
        if (state.match.phase === 'check_ball') return { ok: false, reason: 'check_ball' };

        const me = getLocalPlayer();
        const role = getContextRole();

        if (role === 'offense_ball') {
            if (slotKey === 's1') {
                state.shotMeter.active = false;
                const ok = executePass(me);
                return { ok, action: 'pass' };
            }
            if (slotKey === 's2') {
                if (state.skills.s2.cooldown > 0.05) return { ok: false, reason: 'cooldown' };
                state.skills.s2.cooldown = BBALL_RULES.CROSSOVER_COOLDOWN_SEC;
                state.skills.s2.ready = false;
                me.crossoverTimer = 0.55;
                // Lateral juke burst & ankle-break nearby defender
                const jukeSign = me.x >= 0 ? -1 : 1;
                me.vx = jukeSign * 6.5;
                for (let i = 0; i < state.players.length; i += 1) {
                    const d = state.players[i];
                    if (d.team !== me.team && Math.hypot(d.x - me.x, d.z - me.z) < 2.4) {
                        d.stunTimer = 0.65;
                    }
                }
                triggerControlFeedback('dash', audioEnabled);
                setBanner('⚡ Ankle-Breaker Crossover!', 1.1);
                if (callbacks.onSendAction) callbacks.onSendAction({ action: 'crossover', x: me.x, z: me.z });
                return { ok: true, action: 'crossover' };
            }
            if (slotKey === 'ulti') {
                if (!state.match.ballCleared) {
                    setBanner('Clear the Arc First!', 1.1);
                    return { ok: false, reason: 'must_clear_arc' };
                }
                if (!state.shotMeter.active) {
                    state.shotMeter.active = true;
                    state.shotMeter.pos = 0.14;
                    state.shotMeter.dir = 1;
                    state.shotMeter.isUlti = Boolean(state.skills.ulti.ready);
                    triggerControlFeedback('stick_engage', audioEnabled);
                    return { ok: true, action: 'aim_shot' };
                }
                // Release shot!
                const pos = state.shotMeter.pos;
                const useUlti = state.shotMeter.isUlti && state.skills.ulti.ready;
                state.shotMeter.active = false;
                const ok = launchShot(me, pos, useUlti);
                return { ok, action: 'shoot', meterPos: pos, isUlti: useUlti };
            }
        }

        if (role === 'offense_no_ball') {
            if (slotKey === 's1') {
                // Call Pass: AI teammate with ball passes right away
                const carrier = getBallCarrier();
                if (carrier && carrier.team === me.team && !carrier.isHuman) {
                    const ok = executePass(carrier, me);
                    if (ok) setBanner('🙌 Ball Coming!', 0.9);
                    return { ok, action: 'call_pass' };
                }
                setBanner('🙌 Calling for Ball!', 0.8);
                return { ok: true, action: 'call_pass' };
            }
            if (slotKey === 's2') {
                if (state.skills.s2.cooldown > 0.05) return { ok: false, reason: 'cooldown' };
                state.skills.s2.cooldown = BBALL_RULES.SPRINT_CUT_COOLDOWN_SEC;
                state.skills.s2.ready = false;
                me.sprintCutTimer = 0.75;
                triggerControlFeedback('dash', audioEnabled);
                setBanner('💨 Sprint Cut!', 0.9);
                return { ok: true, action: 'sprint_cut' };
            }
            if (slotKey === 'ulti') {
                me.guardActive = true;
                me.guardTimer = 0.9;
                setBanner('🛡️ Screen Set!', 0.85);
                return { ok: true, action: 'set_screen' };
            }
        }

        // Defense controls
        if (slotKey === 's1') {
            me.guardActive = true;
            me.guardTimer = 1.1;
            triggerControlFeedback('interact', audioEnabled);
            setBanner('🛡️ Tight Defense!', 0.8);
            return { ok: true, action: 'guard' };
        }
        if (slotKey === 's2') {
            if (state.skills.s2.cooldown > 0.05) return { ok: false, reason: 'cooldown' };
            state.skills.s2.cooldown = BBALL_RULES.STEAL_COOLDOWN_SEC;
            state.skills.s2.ready = false;
            me.stealLungeTimer = 0.36;
            const carrier = getBallCarrier();
            if (carrier && carrier.team !== me.team && Math.hypot(carrier.x - me.x, carrier.z - me.z) < 2.05) {
                // Clean steal turnover -> must clear the arc!
                state.ball.carrierSlot = me.slot;
                state.match.possessionTeam = me.team;
                state.match.ballCleared = isOutsideThreePointArc(me.x, me.z);
                state.match.shotClock = BBALL_RULES.SHOT_CLOCK_SEC;
                state.match.stats.steals += 1;
                accelerateUlti(BBALL_RULES.ULTI_ACCEL_SEC);
                triggerControlFeedback('dash', audioEnabled);
                setBanner(state.match.ballCleared ? '✋ Steal! Live!' : '✋ Steal! Clear the Arc!', 1.4);
                if (callbacks.onSendAction) callbacks.onSendAction({ action: 'steal', x: me.x, z: me.z });
                return { ok: true, action: 'steal', turnover: true };
            }
            // Brief recovery penalty on whiff
            me.stunTimer = 0.32;
            triggerControlFeedback('stick_edge', audioEnabled);
            setBanner('Swipe Missed!', 0.75);
            return { ok: true, action: 'steal', turnover: false };
        }
        if (slotKey === 'ulti') {
            const useUlti = state.skills.ulti.ready;
            if (!useUlti && me.blockJumpTimer > 0.05) return { ok: false, reason: 'cooldown' };
            me.vy = useUlti ? 7.2 : 5.6;
            me.blockJumpTimer = BBALL_RULES.BLOCK_COOLDOWN_SEC;
            const b = state.ball;
            if (b.inShot && !b.shotBlocked && b.shotTeam !== me.team && b.shotContestWindow > 0) {
                const distToBall = Math.hypot(b.x - me.x, b.z - me.z);
                const reach = useUlti ? 3.2 : 2.25;
                if (distToBall <= reach) {
                    b.shotBlocked = true;
                    b.inShot = false;
                    b.loose = true;
                    b.vx = (me.x >= 0 ? 1 : -1) * 4.2;
                    b.vy = 3.2;
                    b.vz = 4.6;
                    state.match.phase = 'live';
                    state.match.stats.blocks += 1;
                    if (useUlti) {
                        state.skills.ulti.cooldown = BBALL_RULES.ULTI_COOLDOWN_SEC;
                        state.skills.ulti.ready = false;
                    } else {
                        accelerateUlti(BBALL_RULES.ULTI_ACCEL_SEC);
                    }
                    triggerControlFeedback('dash', audioEnabled);
                    setBanner(useUlti ? '💥 CLUTCH SWAT!' : '🖐️ Blocked Shot!', 1.45);
                    if (callbacks.onSendAction) callbacks.onSendAction({ action: 'block', x: me.x, z: me.z, isUlti: useUlti });
                    return { ok: true, action: 'block', swatted: true };
                }
            }
            triggerControlFeedback('jump', audioEnabled);
            setBanner('🖐️ Jump Contest!', 0.75);
            return { ok: true, action: 'block', swatted: false };
        }
        return { ok: false, reason: 'unknown_slot' };
    }

    function releaseShotIfAiming() {
        if (!state.shotMeter.active) return false;
        const res = triggerSkill('ulti');
        return Boolean(res && res.ok);
    }

    // ---------------------------------------------------------------------
    // SMART LOW-LAG AI FOR ALL OPEN SLOTS (OFFENSE, DEFENSE, CLEAR-THE-ARC)
    // ---------------------------------------------------------------------
    function stepAiPlayer(p, dt) {
        if (p.stunTimer > 0) {
            p.vx *= 0.85;
            p.vz *= 0.85;
            return;
        }
        const b = state.ball;
        const isOffense = state.match.possessionTeam === p.team;
        const isCarrier = b.carrierSlot === p.slot;
        let goalX = p.x;
        let goalZ = p.z;

        if (b.loose) {
            // Chase loose rebound
            goalX = b.x;
            goalZ = b.z;
        } else if (isCarrier) {
            if (!state.match.ballCleared) {
                // Must clear the 3-point arc first!
                const angle = Math.atan2(p.x - BBALL_RULES.HOOP_X, Math.max(0.5, p.z - BBALL_RULES.HOOP_Z));
                goalX = clamp(Math.sin(angle) * (BBALL_RULES.ARC_RADIUS + 0.8), -6.4, 6.4);
                goalZ = clamp(BBALL_RULES.HOOP_Z + Math.cos(angle) * (BBALL_RULES.ARC_RADIUS + 0.8), -2.5, 5.4);
                p.aiDecisionTimer -= dt;
                if (p.aiDecisionTimer <= 0) {
                    p.aiDecisionTimer = 0.7;
                    // Pass to teammate outside arc if available
                    const openOut = state.players.find((m) => m.team === p.team && m.slot !== p.slot && isOutsideThreePointArc(m.x, m.z));
                    if (openOut) {
                        executePass(p, openOut);
                        return;
                    }
                }
            } else {
                // Drive toward hoop or pull up for open jumper
                const targetSpotZ = p.roleIdx === 0 ? -0.6 : -2.1;
                const targetSpotX = p.roleIdx === 1 ? -2.8 : (p.roleIdx === 2 ? 2.8 : (Math.sin(state.elapsedMs * 0.001 + p.slot) * 2.4));
                goalX = targetSpotX;
                goalZ = targetSpotZ;

                p.aiDecisionTimer -= dt;
                if (p.aiDecisionTimer <= 0) {
                    p.aiDecisionTimer = 0.95 + Math.random() * 0.65;
                    const distHoop = Math.hypot(p.x - BBALL_RULES.HOOP_X, p.z - BBALL_RULES.HOOP_Z);
                    // Prefer passing to local human teammate when they are open
                    const localTeammate = state.players.find((m) => m.isLocal && m.team === p.team && m.slot !== p.slot);
                    if (localTeammate && Math.random() < 0.42 && state.match.shotClock > 3.5) {
                        executePass(p, localTeammate);
                        return;
                    }
                    if (distHoop < 7.8 || state.match.shotClock < 3.2) {
                        const aiMeter = 0.42 + Math.random() * 0.18;
                        launchShot(p, aiMeter, false);
                        return;
                    }
                    if (Math.random() < 0.35) {
                        executePass(p);
                        return;
                    }
                }
            }
        } else if (isOffense) {
            // Smart off-ball spacing: spread to wings & top of key
            if (p.roleIdx === 0) {
                goalX = Math.sin(state.elapsedMs * 0.0008) * 1.8;
                goalZ = 3.2;
            } else if (p.roleIdx === 1) {
                goalX = -5.1;
                goalZ = 0.8 + Math.sin(state.elapsedMs * 0.0011) * 1.2;
            } else {
                goalX = 5.1;
                goalZ = 0.8 + Math.cos(state.elapsedMs * 0.0011) * 1.2;
            }
        } else {
            // Matchup defense: stay between assigned opponent and hoop
            const opp = state.players.find((o) => o.team !== p.team && o.roleIdx === p.roleIdx) || state.players[0];
            if (opp) {
                const toHoopX = BBALL_RULES.HOOP_X - opp.x;
                const toHoopZ = BBALL_RULES.HOOP_Z - opp.z;
                const d = Math.hypot(toHoopX, toHoopZ) || 1;
                const cushion = b.carrierSlot === opp.slot ? 1.35 : 1.75;
                goalX = clamp(opp.x + (toHoopX / d) * cushion, -6.8, 6.8);
                goalZ = clamp(opp.z + (toHoopZ / d) * cushion, -4.9, 6.2);
                p.guardActive = b.carrierSlot === opp.slot && Math.hypot(p.x - opp.x, p.z - opp.z) < 2.2;
            }
        }

        const dx = goalX - p.x;
        const dz = goalZ - p.z;
        const dist = Math.hypot(dx, dz);
        const aiSpeed = isCarrier ? 4.35 : (b.loose ? 5.1 : 4.55);
        if (dist > 0.2) {
            const stepSpeed = Math.min(aiSpeed, dist * 5.0);
            p.vx = (dx / dist) * stepSpeed;
            p.vz = (dz / dist) * stepSpeed;
            p.facingX = dx / dist;
            p.facingZ = dz / dist;
        } else {
            p.vx *= 0.8;
            p.vz *= 0.8;
        }
    }

    function finishMatch() {
        if (state.completed) return;
        state.completed = true;
        state.running = false;
        const finalScore = computeBasketball3v3FinalScore(state.match, state.selfTeam);
        const won = state.match.winnerTeam === state.selfTeam;
        setBanner(won ? '🏆 Victory! Team ' + (state.selfTeam === 'sun' ? 'Sun' : 'Wave') + ' Wins!' : 'Final Buzzer — Well Played!', 4.0);
        if (callbacks.onMatchComplete) {
            callbacks.onMatchComplete({
                sportSlug: 'basketball-3v3',
                score: finalScore,
                winnerTeam: state.match.winnerTeam,
                won,
                scores: { ...state.match.scores },
                stats: { ...state.match.stats },
                elapsedMs: Math.round(state.elapsedMs)
            });
        }
    }

    // ---------------------------------------------------------------------
    // MAIN 60 FPS SIMULATION STEP (ZERO PER-FRAME ALLOCATIONS)
    // ---------------------------------------------------------------------
    function step(dtRaw) {
        if (state.disposed) return;
        const dt = Math.max(0.001, Math.min(0.06, Number(dtRaw) || 0.016));
        state.elapsedMs += dt * 1000;

        if (state.feedbackTimer > 0) {
            state.feedbackTimer = Math.max(0, state.feedbackTimer - dt);
        }

        // Update cooldowns
        if (state.skills.s2.cooldown > 0) {
            state.skills.s2.cooldown = Math.max(0, state.skills.s2.cooldown - dt);
            state.skills.s2.ready = state.skills.s2.cooldown <= 0.01;
        }
        if (state.skills.ulti.cooldown > 0) {
            state.skills.ulti.cooldown = Math.max(0, state.skills.ulti.cooldown - dt);
            state.skills.ulti.ready = state.skills.ulti.cooldown <= 0.01;
        }
        if (state.skills.ulti.telegraphTimer > 0) {
            state.skills.ulti.telegraphTimer = Math.max(0, state.skills.ulti.telegraphTimer - dt);
        }

        // Oscillate shot release meter when holding/aiming
        if (state.shotMeter.active) {
            state.shotMeter.pos += state.shotMeter.dir * state.shotMeter.speed * dt;
            if (state.shotMeter.pos >= 0.98) {
                state.shotMeter.pos = 0.98;
                state.shotMeter.dir = -1;
            } else if (state.shotMeter.pos <= 0.02) {
                state.shotMeter.pos = 0.02;
                state.shotMeter.dir = 1;
            }
        }

        const isAuthority = !state.liveMultiplayer || state.isHost;

        // Check-ball timer
        if (state.match.phase === 'check_ball') {
            state.match.checkBallTimer -= dt;
            if (state.match.checkBallTimer <= 0) {
                state.match.checkBallTimer = 0;
                state.match.phase = 'live';
                setBanner('🏀 Live Ball!', 0.85);
            }
        } else if (isAuthority && state.match.phase === 'live') {
            const clockRes = stepBasketballShotClock(state.match, dt, { isLivePossession: true });
            if (clockRes.overtimeStarted) {
                arrangeCheckBall(state.match.possessionTeam);
                state.match.phase = 'check_ball';
                state.match.checkBallTimer = BBALL_RULES.CHECK_BALL_DURATION_SEC;
                setBanner('⏱️ OVERTIME! First to +2 Ahead!', 2.0);
            } else if (clockRes.violation) {
                arrangeCheckBall(state.match.possessionTeam);
                setBanner('🚨 Shot Clock Violation!', 1.6);
            } else if (clockRes.winnerTeam) {
                finishMatch();
            }
        }

        // Move all 6 players
        for (let i = 0; i < state.players.length; i += 1) {
            const p = state.players[i];
            if (p.crossoverTimer > 0) p.crossoverTimer = Math.max(0, p.crossoverTimer - dt);
            if (p.sprintCutTimer > 0) p.sprintCutTimer = Math.max(0, p.sprintCutTimer - dt);
            if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
            if (p.stealLungeTimer > 0) p.stealLungeTimer = Math.max(0, p.stealLungeTimer - dt);
            if (p.blockJumpTimer > 0) p.blockJumpTimer = Math.max(0, p.blockJumpTimer - dt);
            if (p.guardTimer > 0) {
                p.guardTimer = Math.max(0, p.guardTimer - dt);
                if (p.guardTimer <= 0 && p.isLocal) p.guardActive = false;
            }

            if (p.isLocal) {
                let inX = (state.input.right ? 1 : 0) - (state.input.left ? 1 : 0) + state.input.joyX;
                let inZ = (state.input.down ? 1 : 0) - (state.input.up ? 1 : 0) + state.input.joyY;
                const mag = Math.hypot(inX, inZ);
                if (mag > 1) { inX /= mag; inZ /= mag; }
                const baseSpeed = p.crossoverTimer > 0 ? 8.2 : (p.sprintCutTimer > 0 ? 7.4 : (p.guardActive ? 4.2 : 5.6));
                if (state.match.phase === 'check_ball' || p.stunTimer > 0) {
                    p.vx *= 0.7;
                    p.vz *= 0.7;
                } else {
                    p.vx = inX * baseSpeed;
                    p.vz = inZ * baseSpeed;
                    if (mag > 0.12) {
                        p.facingX = inX / Math.max(0.001, mag);
                        p.facingZ = inZ / Math.max(0.001, mag);
                    }
                }
                p.x = clamp(p.x + p.vx * dt, -BBALL_RULES.COURT_HALF_W + 0.45, BBALL_RULES.COURT_HALF_W - 0.45);
                p.z = clamp(p.z + p.vz * dt, BBALL_RULES.COURT_MIN_Z + 0.45, BBALL_RULES.COURT_MAX_Z - 0.45);
            } else if (p.isHuman) {
                // Smooth clamped remote lerp (v246 contract: Math.min(1, dt * 14))
                const alpha = Math.min(1, dt * 14);
                const prevX = p.x;
                const prevZ = p.z;
                p.x += (p.targetX - p.x) * alpha;
                p.z += (p.targetZ - p.z) * alpha;
                p.vx = (p.x - prevX) / dt;
                p.vz = (p.z - prevZ) / dt;
            } else if (isAuthority && state.match.phase !== 'check_ball' && state.match.phase !== 'finished') {
                stepAiPlayer(p, dt);
                p.x = clamp(p.x + p.vx * dt, -BBALL_RULES.COURT_HALF_W + 0.45, BBALL_RULES.COURT_HALF_W - 0.45);
                p.z = clamp(p.z + p.vz * dt, BBALL_RULES.COURT_MIN_Z + 0.45, BBALL_RULES.COURT_MAX_Z - 0.45);
            } else if (!isAuthority) {
                const alpha = Math.min(1, dt * 14);
                p.x += (p.targetX - p.x) * alpha;
                p.z += (p.targetZ - p.z) * alpha;
            }

            // Vertical jump arc
            if (p.y > 0 || p.vy !== 0) {
                p.y += p.vy * dt;
                p.vy -= 18.0 * dt;
                if (p.y <= 0) {
                    p.y = 0;
                    p.vy = 0;
                }
            }

            // Heading & animation pose
            const speed = Math.hypot(p.vx, p.vz);
            if (speed > 0.25) {
                const desiredYaw = Math.atan2(p.vx, p.vz);
                let delta = desiredYaw - p.yaw;
                while (delta > Math.PI) delta -= Math.PI * 2;
                while (delta < -Math.PI) delta += Math.PI * 2;
                p.yaw += delta * Math.min(1, dt * 12);
                p.stridePhase += dt * (7.5 + speed * 0.9);
            }
            if (p.group) {
                p.group.position.set(p.x, p.y, p.z);
                p.group.rotation.y = p.yaw;
            }
            if (p.avatarHandle && typeof p.avatarHandle.setPose === 'function') {
                p.avatarHandle.setPose(p.y > 0.15 ? 'jumping' : (speed > 0.35 ? 'walking' : 'idle'), state.elapsedMs * 0.001, p.stridePhase);
            }
        }

        // Update basketball physics (authority simulates, non-host lerps)
        const b = state.ball;
        if (b.netRippleTimer > 0) b.netRippleTimer = Math.max(0, b.netRippleTimer - dt);

        if (isAuthority) {
            if (b.inPass) {
                b.passT += dt / Math.max(0.15, b.passDur);
                const tgt = state.players[b.passToSlot];
                const tx = tgt ? tgt.x : b.passFromX;
                const tz = tgt ? tgt.z : b.passFromZ;
                const u = clamp(b.passT, 0, 1);
                b.x = b.passFromX + (tx - b.passFromX) * u;
                b.z = b.passFromZ + (tz - b.passFromZ) * u;
                b.y = 1.15 + Math.sin(u * Math.PI) * 0.85;
                if (u >= 1) {
                    b.inPass = false;
                    b.carrierSlot = tgt ? tgt.slot : 0;
                    if (tgt) {
                        const clr = evaluateClearArc(state.match, tgt.x, tgt.z);
                        if (clr.justCleared) setBanner('✅ Arc Cleared — Live!', 1.0);
                    }
                }
            } else if (b.inShot) {
                if (b.shotContestWindow > 0) b.shotContestWindow = Math.max(0, b.shotContestWindow - dt);
                b.shotT += dt / Math.max(0.35, b.shotDur);
                const u = clamp(b.shotT, 0, 1);
                const missOffsetX = b.shotWillMake ? 0 : ((b.shotShooterSlot % 2 === 0 ? 1 : -1) * 0.38);
                const missOffsetZ = b.shotWillMake ? 0 : 0.34;
                const endX = BBALL_RULES.HOOP_X + missOffsetX;
                const endZ = BBALL_RULES.HOOP_Z + missOffsetZ;
                b.x = b.shotFromX + (endX - b.shotFromX) * u;
                b.z = b.shotFromZ + (endZ - b.shotFromZ) * u;
                // Parabolic arc from shotFromY through shotPeakY to HOOP_Y
                const linY = b.shotFromY + (BBALL_RULES.HOOP_Y - b.shotFromY) * u;
                const arch = 4 * u * (1 - u) * Math.max(0.8, b.shotPeakY - Math.max(b.shotFromY, BBALL_RULES.HOOP_Y));
                b.y = linY + arch;

                if (u >= 1) {
                    b.inShot = false;
                    if (b.shotWillMake && !b.shotBlocked) {
                        b.netRippleTimer = 0.55;
                        const res = scoreBasketballBasket(state.match, b.shotTeam, {
                            isTwoPointer: b.shotIsTwo,
                            enforceClearArc: true
                        });
                        if (res.scored) {
                            const shooter = state.players[b.shotShooterSlot];
                            if (shooter && shooter.isLocal) {
                                state.match.stats.shotsMade += 1;
                                state.match.stats.points += res.points;
                                if (res.points === 2) state.match.stats.twoPointers += 1;
                            } else if (b.lastPasserSlot === state.localSlot && (state.elapsedMs - b.lastPassTime) < 4200 && shooter && shooter.team === state.selfTeam) {
                                state.match.stats.assists += 1;
                                accelerateUlti(BBALL_RULES.ULTI_ACCEL_SEC);
                            }
                            if (callbacks.onSendAction) {
                                callbacks.onSendAction({ action: 'basket', team: b.shotTeam, points: res.points, x: b.x, z: b.z });
                            }
                            if (res.winnerTeam) {
                                finishMatch();
                            } else {
                                setBanner(`${res.points === 2 ? '🔥 2-PT SPLASH!' : '🏀 1-PT BUCKET!'} (${res.scores.sun}–${res.scores.wave})`, 1.4);
                                arrangeCheckBall(res.nextPossession);
                            }
                        }
                    } else {
                        // Rim bounce -> reset shot clock to 14s and launch rebound!
                        stepBasketballShotClock(state.match, 0, { isLivePossession: false, rimHit: true });
                        state.match.phase = 'live';
                        b.loose = true;
                        const bounceAngle = (Math.random() - 0.5) * 1.4;
                        b.vx = Math.sin(bounceAngle) * 3.4;
                        b.vz = Math.cos(bounceAngle) * 3.8 + 1.2;
                        b.vy = 3.4;
                        setBanner('🏀 Rim Bounce — Rebound!', 1.0);
                    }
                }
            } else if (b.loose) {
                b.x = clamp(b.x + b.vx * dt, -BBALL_RULES.COURT_HALF_W + 0.3, BBALL_RULES.COURT_HALF_W - 0.3);
                b.z = clamp(b.z + b.vz * dt, BBALL_RULES.COURT_MIN_Z + 0.3, BBALL_RULES.COURT_MAX_Z - 0.3);
                b.y += b.vy * dt;
                b.vy -= 14.5 * dt;
                if (b.y < 0.24) {
                    b.y = 0.24;
                    b.vy = Math.abs(b.vy) * 0.55;
                    b.vx *= 0.82;
                    b.vz *= 0.82;
                }
                // Nearest player within reach secures rebound
                let bestP = null;
                let bestD = 1.35;
                for (let i = 0; i < state.players.length; i += 1) {
                    const p = state.players[i];
                    const d = Math.hypot(p.x - b.x, p.z - b.z);
                    if (d < bestD && b.y < 2.2) {
                        bestD = d;
                        bestP = p;
                    }
                }
                if (bestP) {
                    b.loose = false;
                    b.carrierSlot = bestP.slot;
                    const changed = bestP.team !== state.match.possessionTeam;
                    state.match.possessionTeam = bestP.team;
                    stepBasketballShotClock(state.match, 0, { isLivePossession: false, possessionChanged: true });
                    if (changed) {
                        state.match.ballCleared = isOutsideThreePointArc(bestP.x, bestP.z);
                        if (bestP.isLocal) {
                            state.match.stats.rebounds += 1;
                            accelerateUlti(BBALL_RULES.ULTI_ACCEL_SEC);
                        }
                        setBanner(state.match.ballCleared ? '🏀 Rebound — Live!' : '🏀 Defensive Rebound — Clear the Arc!', 1.4);
                    } else {
                        if (bestP.isLocal) state.match.stats.rebounds += 1;
                        setBanner('🏀 Offensive Board!', 1.0);
                    }
                    if (callbacks.onSendAction) callbacks.onSendAction({ action: 'rebound', team: bestP.team, x: bestP.x, z: bestP.z });
                }
            } else {
                // Dribbling with carrier
                const carrier = getBallCarrier();
                if (carrier) {
                    const dribbleBounce = Math.abs(Math.sin(state.elapsedMs * 0.011)) * 0.72;
                    b.x = carrier.x + Math.sin(carrier.yaw) * 0.42;
                    b.z = carrier.z + Math.cos(carrier.yaw) * 0.42;
                    b.y = 0.25 + dribbleBounce;
                    if (!state.match.ballCleared) {
                        const clr = evaluateClearArc(state.match, carrier.x, carrier.z);
                        if (clr.justCleared) {
                            setBanner('✅ Arc Cleared — Shoot Live!', 1.1);
                            if (callbacks.onSendAction) callbacks.onSendAction({ action: 'clear_arc', x: carrier.x, z: carrier.z });
                        }
                    }
                }
            }
        }

        // Sync basketball visuals & golden Ulti trail
        if (ballMesh) {
            ballMesh.position.set(b.x, b.y, b.z);
            ballMesh.rotation.x += dt * 4.5;
        }
        if (ballShadowMesh) {
            ballShadowMesh.position.set(b.x, 0.024, b.z);
            const shScale = clamp(1.1 - b.y * 0.12, 0.45, 1.1);
            ballShadowMesh.scale.set(shScale, shScale, 1);
        }
        const showGoldenGlow = Boolean((b.inShot && b.shotIsUlti) || state.skills.ulti.telegraphTimer > 0);
        if (ballGlowMesh) {
            ballGlowMesh.visible = showGoldenGlow;
            ballGlowMesh.position.set(b.x, b.y, b.z);
        }
        if (showGoldenGlow && trailMeshes.length > 0) {
            trailAccum += dt;
            if (trailAccum >= 0.032) {
                trailAccum = 0;
                const slot = trailPositions[trailWriteIdx];
                slot.x = b.x; slot.y = b.y; slot.z = b.z; slot.life = 0.35;
                trailWriteIdx = (trailWriteIdx + 1) % trailMeshes.length;
            }
        }
        for (let i = 0; i < trailMeshes.length; i += 1) {
            const tp = trailPositions[i];
            const tm = trailMeshes[i];
            if (tp.life > 0) {
                tp.life = Math.max(0, tp.life - dt);
                tm.visible = tp.life > 0.01;
                tm.position.set(tp.x, tp.y, tp.z);
                const s = clamp(tp.life / 0.35, 0.2, 1.0);
                tm.scale.set(s, s, s);
            } else {
                tm.visible = false;
            }
        }

        // Net swish ripple
        if (netMesh) {
            const rip = b.netRippleTimer > 0 ? 1 + Math.sin(b.netRippleTimer * 28) * 0.18 : 1;
            netMesh.scale.set(rip, 1, rip);
        }

        // Clear-the-Arc glowing indicator on the 6.75m arc
        if (arcGlowMesh && arcGlowMesh.material) {
            if (!state.match.ballCleared) {
                arcGlowMesh.material.opacity = 0.42 + Math.sin(state.elapsedMs * 0.008) * 0.22;
            } else {
                arcGlowMesh.material.opacity = 0.0;
            }
        }

        // Defensive Guard aura under local player
        const localP = getLocalPlayer();
        if (guardAuraMesh) {
            guardAuraMesh.visible = Boolean(localP && localP.guardActive);
            if (localP) guardAuraMesh.position.set(localP.x, 0.03, localP.z);
        }

        // Multiplayer throttling (40ms pos, 65ms host authoritative state)
        if (state.liveMultiplayer) {
            const nowMs = Date.now();
            if (callbacks.onSendPos && (nowMs - state.lastPosEmitMs) >= 42) {
                state.lastPosEmitMs = nowMs;
                callbacks.onSendPos({
                    x: Math.round(localP.x * 100) / 100,
                    z: Math.round(localP.z * 100) / 100
                });
            }
            if (state.isHost && callbacks.onSendState && (nowMs - state.lastStateEmitMs) >= 65) {
                state.lastStateEmitMs = nowMs;
                const aiSlots = [];
                for (let i = 0; i < state.players.length; i += 1) {
                    const pl = state.players[i];
                    if (!pl.isHuman) {
                        aiSlots.push({ slot: pl.slot, x: Math.round(pl.x * 100) / 100, z: Math.round(pl.z * 100) / 100 });
                    }
                }
                callbacks.onSendState({
                    ball: {
                        x: Math.round(b.x * 100) / 100,
                        y: Math.round(b.y * 100) / 100,
                        z: Math.round(b.z * 100) / 100,
                        vx: Math.round(b.vx * 100) / 100,
                        vy: Math.round(b.vy * 100) / 100,
                        vz: Math.round(b.vz * 100) / 100
                    },
                    carrierSlot: b.carrierSlot,
                    possessionTeam: state.match.possessionTeam,
                    ballCleared: state.match.ballCleared,
                    shotClock: Math.round(state.match.shotClock * 10) / 10,
                    matchClock: Math.round(state.match.matchClock * 10) / 10,
                    overtime: state.match.overtime,
                    phase: state.match.phase,
                    scores: { sun: state.match.scores.sun, wave: state.match.scores.wave },
                    winnerTeam: state.match.winnerTeam,
                    aiSlots
                });
            }
        }

        if (horizon && typeof horizon.update === 'function') {
            horizon.update(dt, state.elapsedMs * 0.001);
        }

        updateCamera(dt);
        if (renderer && scene && camera) {
            renderer.render(scene, camera);
        }
        if (callbacks.onHudUpdate) {
            callbacks.onHudUpdate(state);
        }
    }

    // ---------------------------------------------------------------------
    // MULTIPLAYER SYNC HANDLERS (SMOOTH LERP + AI FILL ON DISCONNECT)
    // ---------------------------------------------------------------------
    function syncRoomPlayers(room, selfActorKey) {
        if (!room || !Array.isArray(room.players)) return;
        state.liveMultiplayer = true;
        state.isHost = room.hostActorKey === selfActorKey;

        const occupied = new Map();
        for (let i = 0; i < room.players.length; i += 1) {
            const rp = room.players[i];
            if (!rp || rp.slot < 0 || rp.slot > 5) continue;
            occupied.set(rp.slot, rp);
            if (rp.actorKey === selfActorKey) {
                state.localSlot = rp.slot;
                state.selfTeam = rp.team === 'wave' ? 'wave' : 'sun';
            }
        }

        for (let slot = 0; slot < state.players.length; slot += 1) {
            const p = state.players[slot];
            const rp = occupied.get(slot);
            if (rp) {
                p.isHuman = true;
                p.isLocal = rp.actorKey === selfActorKey;
                p.actorKey = rp.actorKey;
                p.displayName = String(rp.displayName || p.displayName).slice(0, 24);
                p.targetX = Number.isFinite(Number(rp.x)) ? Number(rp.x) : p.x;
                p.targetZ = Number.isFinite(Number(rp.z)) ? Number(rp.z) : p.z;
            } else {
                // Smart AI seamlessly takes over any open/disconnected slot!
                const preset = AI_ROSTER_PRESETS[slot % AI_ROSTER_PRESETS.length];
                p.isHuman = false;
                p.isLocal = false;
                p.actorKey = null;
                p.displayName = preset.name;
            }
        }
    }

    function applyRemotePlayerPos(msg) {
        if (!msg) return;
        const p = state.players.find((pl) => pl.actorKey === msg.actorKey || pl.slot === msg.slot);
        if (!p || p.isLocal) return;
        if (Number.isFinite(Number(msg.x))) p.targetX = Number(msg.x);
        if (Number.isFinite(Number(msg.z))) p.targetZ = Number(msg.z);
    }

    function applyRemoteState(msg) {
        if (!msg || state.isHost) return;
        if (msg.ball) {
            state.ball.x = Number.isFinite(Number(msg.ball.x)) ? Number(msg.ball.x) : state.ball.x;
            state.ball.y = Number.isFinite(Number(msg.ball.y)) ? Number(msg.ball.y) : state.ball.y;
            state.ball.z = Number.isFinite(Number(msg.ball.z)) ? Number(msg.ball.z) : state.ball.z;
        }
        if (Number.isInteger(Number(msg.carrierSlot))) state.ball.carrierSlot = Number(msg.carrierSlot);
        if (msg.possessionTeam) state.match.possessionTeam = msg.possessionTeam === 'wave' ? 'wave' : 'sun';
        if (typeof msg.ballCleared === 'boolean') state.match.ballCleared = msg.ballCleared;
        if (Number.isFinite(Number(msg.shotClock))) state.match.shotClock = Number(msg.shotClock);
        if (Number.isFinite(Number(msg.matchClock))) state.match.matchClock = Number(msg.matchClock);
        if (typeof msg.overtime === 'boolean') state.match.overtime = msg.overtime;
        if (msg.phase) state.match.phase = msg.phase;
        if (msg.scores) {
            state.match.scores.sun = Number(msg.scores.sun) || 0;
            state.match.scores.wave = Number(msg.scores.wave) || 0;
        }
        if (Array.isArray(msg.aiSlots)) {
            for (let i = 0; i < msg.aiSlots.length; i += 1) {
                const a = msg.aiSlots[i];
                const pl = state.players[a.slot];
                if (pl && !pl.isHuman) {
                    pl.targetX = Number(a.x) || pl.targetX;
                    pl.targetZ = Number(a.z) || pl.targetZ;
                }
            }
        }
        if (msg.winnerTeam && !state.completed) {
            state.match.winnerTeam = msg.winnerTeam;
            state.match.phase = 'finished';
            finishMatch();
        }
    }

    function applyRemoteAction(msg) {
        if (!msg) return;
        const p = state.players[msg.slot];
        if (msg.action === 'pass' && state.isHost && p) {
            const tgt = Number.isInteger(msg.targetSlot) ? state.players[msg.targetSlot] : null;
            executePass(p, tgt);
        } else if (msg.action === 'shoot' && state.isHost && p) {
            launchShot(p, Number(msg.power) || 0.5, Boolean(msg.isUlti));
        } else if (msg.action === 'steal') {
            setBanner(`✋ ${msg.displayName || 'Player'} Steal!`, 1.0);
        } else if (msg.action === 'block') {
            setBanner(`🖐️ ${msg.displayName || 'Player'} Block!`, 1.0);
        }
    }

    function start() {
        if (state.disposed || state.running) return;
        state.running = true;
        lastFrameMs = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
        const loop = (now) => {
            if (!state.running || state.disposed) return;
            const cur = Number.isFinite(now) ? now : Date.now();
            const dt = clamp((cur - lastFrameMs) / 1000, 0.001, 0.05);
            lastFrameMs = cur;
            step(dt);
            if (typeof requestAnimationFrame === 'function') {
                rafId = requestAnimationFrame(loop);
            }
        };
        if (typeof requestAnimationFrame === 'function') {
            rafId = requestAnimationFrame(loop);
        }
    }

    function stop() {
        state.running = false;
        if (rafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
    }

    function dispose() {
        if (state.disposed) return;
        stop();
        state.disposed = true;

        if (scene && typeof scene.traverse === 'function') {
            scene.traverse((obj) => {
                if (!obj) return;
                if (obj.geometry && typeof obj.geometry.dispose === 'function') {
                    try { obj.geometry.dispose(); } catch (_err) {}
                }
                if (obj.material) {
                    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                    for (let m = 0; m < mats.length; m += 1) {
                        const mat = mats[m];
                        if (!mat) continue;
                        if (mat.map && typeof mat.map.dispose === 'function') {
                            try { mat.map.dispose(); } catch (_err) {}
                        }
                        if (typeof mat.dispose === 'function') {
                            try { mat.dispose(); } catch (_err) {}
                        }
                    }
                }
            });
        }

        for (let i = 0; i < avatarHandles.length; i += 1) {
            if (avatarHandles[i] && typeof avatarHandles[i].dispose === 'function') {
                try { avatarHandles[i].dispose(); } catch (_err) {}
            }
        }
        avatarHandles.length = 0;

        if (horizon && typeof horizon.dispose === 'function') {
            try { horizon.dispose(); } catch (_err) {}
            horizon = null;
        }
        if (surfaceMaps && typeof surfaceMaps.dispose === 'function') {
            try { surfaceMaps.dispose(); } catch (_err) {}
            surfaceMaps = null;
        }
        for (let i = 0; i < geometries.length; i += 1) {
            try { if (geometries[i] && typeof geometries[i].dispose === 'function') geometries[i].dispose(); } catch (_err) {}
        }
        geometries.length = 0;
        for (let i = 0; i < materials.length; i += 1) {
            try { if (materials[i] && typeof materials[i].dispose === 'function') materials[i].dispose(); } catch (_err) {}
        }
        materials.length = 0;
        for (let i = 0; i < textures.length; i += 1) {
            try { if (textures[i] && typeof textures[i].dispose === 'function') textures[i].dispose(); } catch (_err) {}
        }
        textures.length = 0;

        if (renderer) {
            try { if (typeof renderer.dispose === 'function') renderer.dispose(); } catch (_err) {}
            try { if (typeof renderer.forceContextLoss === 'function') renderer.forceContextLoss(); } catch (_err) {}
            renderer = null;
        }
        scene = null;
        camera = null;
    }

    return {
        state,
        mount,
        resize,
        adjustZoom,
        resetZoom,
        start,
        stop,
        step,
        dispose,
        triggerSkill,
        releaseShotIfAiming,
        getContextSkillMeta,
        syncRoomPlayers,
        applyRemotePlayerPos,
        applyRemoteState,
        applyRemoteAction,
        getRenderer: () => renderer,
        getCamera: () => camera,
        getScene: () => scene
    };
}

// =========================================================================
// OVERLAY CONTROLLER (HUD, THUMBSTICK, 3-SKILL BAR, WS LOBBY & EXIT CONFIRM)
// =========================================================================

const KoinoniaBasketball3v3 = {
    overlayEl: null,
    engine: null,
    opts: null,
    isOpenFlag: false,
    _lastHudSig: '',
    _keydownHandler: null,
    _keyupHandler: null,
    _resizeHandler: null,
    _joyState: { active: false, pointerId: null, centerX: 0, centerY: 0 },
    mpState: {
        ws: null,
        room: null,
        selfActorKey: null,
        connected: false,
        cheerTrayOpen: false,
        exitConfirmOpen: false
    },

    isOpen() {
        return Boolean(this.isOpenFlag && this.overlayEl);
    },

    open(options = {}) {
        this.close();
        this.opts = options && typeof options === 'object' ? { ...options } : {};
        this.isOpenFlag = true;
        this._lastHudSig = '';
        this.mpState = {
            ws: null,
            room: null,
            selfActorKey: null,
            connected: false,
            cheerTrayOpen: false,
            exitConfirmOpen: false
        };

        const overlay = document.createElement('div');
        overlay.id = OVERLAY_ID;
        overlay.className = 'kb3-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', 'Coastal 3v3 Basketball');
        document.body.appendChild(overlay);
        this.overlayEl = overlay;

        this.renderShell();
        this.bindEvents();

        const hostEl = overlay.querySelector('[data-kb3-canvas-host="1"]');
        const autoJoinCode = String(this.opts.autoJoinRoomCode || this.opts.joinRoomCode || '').trim().toUpperCase();

        this.engine = createBasketball3v3Engine({
            THREE: this.opts.THREE,
            graphicsMode: this.opts.graphicsMode || 'standard',
            avatar: this.opts.avatar || this.opts.avatarConfig || null,
            displayName: this.opts.displayName || 'Friend',
            muted: Boolean(this.opts.muted),
            liveMultiplayer: Boolean(autoJoinCode),
            isHost: this.opts.isPartyHost !== undefined ? Boolean(this.opts.isPartyHost) : true,
            onHudUpdate: () => this.patchHud(),
            onMatchComplete: (res) => this.handleMatchComplete(res),
            onSendPos: (pos) => this.sendWs({ type: 'player_pos', x: pos.x, z: pos.z }),
            onSendAction: (act) => this.sendWs({ type: 'bball_action', ...act }),
            onSendState: (st) => this.sendWs({ type: 'bball_state', ...st })
        });

        this.engine.mount(hostEl);
        this.patchHud();
        this.engine.start();

        if (autoJoinCode) {
            this.connectMultiplayer(autoJoinCode);
        }
        return this.engine;
    },

    close() {
        const onClose = this.opts && typeof this.opts.onClose === 'function' ? this.opts.onClose : null;
        this.disconnectMultiplayer();
        this.unbindEvents();
        if (this.engine) {
            try { this.engine.dispose(); } catch (_err) {}
            this.engine = null;
        }
        if (this.overlayEl && this.overlayEl.parentNode) {
            this.overlayEl.parentNode.removeChild(this.overlayEl);
        }
        this.overlayEl = null;
        this.isOpenFlag = false;
        this.opts = null;
        if (onClose) {
            try { onClose(); } catch (_err) {}
        }
    },

    requestClose() {
        if (this.mpState && this.mpState.room && this.engine && !this.engine.state.completed) {
            this.openMatchExitConfirm();
            return;
        }
        this.close();
    },

    openMatchExitConfirm() {
        if (!this.overlayEl) return;
        this.mpState.exitConfirmOpen = true;
        const modal = this.overlayEl.querySelector('[data-kb3-exit-modal="1"]');
        if (modal) modal.hidden = false;
    },

    closeMatchExitConfirm() {
        if (!this.overlayEl) return;
        this.mpState.exitConfirmOpen = false;
        const modal = this.overlayEl.querySelector('[data-kb3-exit-modal="1"]');
        if (modal) modal.hidden = true;
    },

    connectMultiplayer(roomCode) {
        if (typeof WebSocket !== 'function' || typeof window === 'undefined' || !window.location) return;
        this.disconnectMultiplayer();
        try {
            const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            const ws = new WebSocket(`${proto}//${window.location.host}${SPORTS_WS_PATH}`);
            this.mpState.ws = ws;
            ws.addEventListener('open', () => {
                this.mpState.connected = true;
                this.sendWs({
                    type: 'create_room',
                    sportSlug: 'basketball-3v3',
                    mode: '3v3',
                    roomCode
                });
            });
            ws.addEventListener('message', (ev) => {
                try {
                    const msg = JSON.parse(ev.data);
                    this.handleWsMessage(msg);
                } catch (_err) {}
            });
            ws.addEventListener('close', () => {
                this.mpState.connected = false;
            });
        } catch (_err) {}
    },

    disconnectMultiplayer() {
        if (this.mpState && this.mpState.ws) {
            try {
                if (this.mpState.ws.readyState === 1) {
                    this.mpState.ws.send(JSON.stringify({ type: 'leave_room' }));
                }
                this.mpState.ws.close();
            } catch (_err) {}
            this.mpState.ws = null;
        }
        if (this.mpState) {
            this.mpState.room = null;
            this.mpState.connected = false;
        }
    },

    sendWs(payload) {
        const ws = this.mpState && this.mpState.ws;
        if (!ws || ws.readyState !== 1) return false;
        try {
            ws.send(JSON.stringify(payload));
            return true;
        } catch (_err) {
            return false;
        }
    },

    handleWsMessage(msg) {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'welcome') {
            this.mpState.selfActorKey = msg.actorKey || null;
            return;
        }
        if (msg.type === 'room_joined' || msg.type === 'room_state' || msg.type === 'match_started') {
            if (msg.selfActorKey) this.mpState.selfActorKey = msg.selfActorKey;
            if (msg.room) {
                this.mpState.room = msg.room;
                if (this.engine) {
                    this.engine.syncRoomPlayers(msg.room, this.mpState.selfActorKey);
                }
                if (msg.type === 'room_joined' && msg.room.status === 'waiting' && msg.room.hostActorKey === this.mpState.selfActorKey) {
                    this.sendWs({ type: 'start_match' });
                }
                if (msg.aiTakeoverSlot !== undefined && this.engine) {
                    this.engine.state.feedbackBanner = '🤖 AI took over open slot!';
                    this.engine.state.feedbackTimer = 1.6;
                }
            }
            this.patchHud();
            return;
        }
        if (msg.type === 'player_pos' && this.engine) {
            this.engine.applyRemotePlayerPos(msg);
            return;
        }
        if (msg.type === 'bball_state' && this.engine) {
            this.engine.applyRemoteState(msg);
            return;
        }
        if (msg.type === 'bball_action' && this.engine) {
            this.engine.applyRemoteAction(msg);
            return;
        }
        if (msg.type === 'preset_cheer' && this.engine) {
            this.engine.state.feedbackBanner = `📣 ${msg.displayName || 'Friend'}: ${msg.cheer || ''}`;
            this.engine.state.feedbackTimer = 1.6;
        }
    },

    async handleMatchComplete(result) {
        if (!this.overlayEl || !result) return;
        let savedData = null;
        if (typeof fetch === 'function') {
            try {
                const res = await fetch('/api/koinonia/public/sports/score', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    body: JSON.stringify({
                        sportSlug: 'basketball-3v3',
                        score: result.score,
                        elapsedMs: result.elapsedMs
                    })
                });
                if (res && res.ok) savedData = await res.json().catch(() => null);
            } catch (_err) {}
        }

        if (this.opts && typeof this.opts.onSportCompleted === 'function') {
            try {
                this.opts.onSportCompleted({
                    ...result,
                    communityGoal: savedData && savedData.communityGoal ? savedData.communityGoal : null
                });
            } catch (_err) {}
        }

        const summaryEl = this.overlayEl.querySelector('[data-kb3-summary="1"]');
        if (summaryEl) {
            const won = result.won;
            const st = result.stats || {};
            const medal = result.score >= 140 ? '🥇 Gold' : (result.score >= 80 ? '🥈 Silver' : '🥉 Bronze');
            summaryEl.innerHTML = `
                <div class="kb3-summary-card">
                    <span class="kb3-eyebrow">${won ? '🏆 Match Victory' : '🏀 Final Buzzer'}</span>
                    <h3>☀️ Sun ${Number(result.scores.sun) || 0} – ${Number(result.scores.wave) || 0} Wave 🌊</h3>
                    <div class="kb3-summary-score">${Number(result.score) || 0} pts · ${escapeHtml(medal)}</div>
                    <div class="kb3-summary-stats">
                        <span>🏀 ${Number(st.points) || 0} Pts</span>
                        <span>🤝 ${Number(st.assists) || 0} Ast</span>
                        <span>✋ ${Number(st.steals) || 0} Stl</span>
                        <span>🖐️ ${Number(st.blocks) || 0} Blk</span>
                        <span>🔁 ${Number(st.rebounds) || 0} Reb</span>
                    </div>
                    <p class="kb3-summary-note">💛 Every match adds +10 🏮 to today’s Shared Community Goal!</p>
                    <div class="kb3-summary-actions">
                        <button type="button" class="eh-btn-primary" data-kb3-rematch="1">🏀 Play Again</button>
                        <button type="button" class="eh-btn-secondary" data-kb3-close-direct="1">Back to Sports Hub</button>
                    </div>
                </div>
            `;
            summaryEl.hidden = false;
        }
    },

    renderShell() {
        if (!this.overlayEl) return;
        const playerIgn = String((this.opts && this.opts.displayName) || 'Friend').slice(0, 24);
        const cheersHtml = BBALL_PRESET_CHEERS.map((c) => `<button type="button" class="ksf-cheer-chip" data-kb3-cheer="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('');

        this.overlayEl.innerHTML = `
            <div class="kb3-stage">
                <div class="kb3-canvas-host" data-kb3-canvas-host="1"></div>
                <div class="kb3-hud">
                    <div class="kb3-topbar">
                        <div class="kb3-scoreboard">
                            <span class="kb3-team kb3-team--sun">☀️ <strong data-kb3-sun-score="1">0</strong></span>
                            <span class="kb3-clock-wrap">
                                <strong data-kb3-match-clock="1">3:00</strong>
                                <small data-kb3-shot-clock="1">SC 14s</small>
                            </span>
                            <span class="kb3-team kb3-team--wave"><strong data-kb3-wave-score="1">0</strong> 🌊</span>
                        </div>
                        <div class="kb3-topbar-right">
                            <span class="kb3-ign-pill" data-kb3-ign-pill="1">👤 ${escapeHtml(playerIgn)}</span>
                            <span class="kb3-arc-badge is-live" data-kb3-arc-badge="1">Live!</span>
                            <button type="button" class="kbb-hud-btn" data-kb3-toggle-cheers="1" aria-label="Preset Cheers" title="Preset Cheers">📣</button>
                            <button type="button" class="kbb-hud-btn" data-kb3-close="1" aria-label="Exit Match" title="Exit Match">✕</button>
                        </div>
                    </div>

                    <div class="kb3-banner" data-kb3-banner="1" hidden></div>

                    <div class="kbb-zoom-dock kb3-zoom-dock" aria-label="Camera Zoom Controls">
                        <button type="button" class="kbb-zoom-btn" data-kb3-zoom-out="1" aria-label="Zoom Out">−</button>
                        <button type="button" class="kbb-zoom-btn" data-kb3-zoom-in="1" aria-label="Zoom In">+</button>
                        <button type="button" class="kbb-zoom-btn" data-kb3-zoom-reset="1" aria-label="Reset Camera">🔭</button>
                    </div>

                    <div class="kb3-shot-meter" data-kb3-shot-meter="1" hidden>
                        <div class="kb3-shot-meter__track">
                            <span class="kb3-shot-meter__good"></span>
                            <span class="kb3-shot-meter__sweet"></span>
                            <span class="kb3-shot-meter__cursor" data-kb3-shot-cursor="1" style="left:50%;"></span>
                        </div>
                        <span class="kb3-shot-meter__label">Release in Green Sweet-Spot!</span>
                    </div>

                    <div class="kb3-cheer-tray" data-kb3-cheer-tray="1" hidden>
                        <div class="k-callout-row">${cheersHtml}</div>
                    </div>

                    <div class="kb3-controls">
                        <div class="kbb-joystick kmc-joy-pad" data-kb3-joystick="1" role="application" aria-label="Move Joystick">
                            <div class="kmc-joy-knob" data-kb3-joystick-knob="1"></div>
                        </div>
                        <div class="kb3-skill-bar" data-kb3-skill-bar="1">
                            <button type="button" class="ksf-skill-btn ksf-skill-btn--s1" data-kb3-skill="s1">
                                <span class="ksf-skill-btn__fill" data-kb3-fill="s1" style="height:100%;"></span>
                                <span class="ksf-skill-btn__icon" data-kb3-icon="s1">🤝</span>
                                <span class="ksf-skill-btn__label" data-kb3-label="s1">Pass</span>
                                <span class="ksf-skill-btn__cd" data-kb3-cd="s1">1</span>
                            </button>
                            <button type="button" class="ksf-skill-btn ksf-skill-btn--s2" data-kb3-skill="s2">
                                <span class="ksf-skill-btn__fill" data-kb3-fill="s2" style="height:100%;"></span>
                                <span class="ksf-skill-btn__icon" data-kb3-icon="s2">⚡</span>
                                <span class="ksf-skill-btn__label" data-kb3-label="s2">Crossover</span>
                                <span class="ksf-skill-btn__cd" data-kb3-cd="s2">2</span>
                            </button>
                            <button type="button" class="ksf-skill-btn ksf-skill-btn--ulti is-ready" data-kb3-skill="ulti">
                                <span class="ksf-skill-btn__fill" data-kb3-fill="ulti" style="height:100%;"></span>
                                <span class="ksf-skill-btn__icon" data-kb3-icon="ulti">🔥</span>
                                <span class="ksf-skill-btn__label" data-kb3-label="ulti">Clutch Dunk</span>
                                <span class="ksf-skill-btn__cd" data-kb3-cd="ulti">READY</span>
                            </button>
                        </div>
                    </div>
                </div>

                <div class="kb3-modal-backdrop" data-kb3-exit-modal="1" hidden>
                    <div class="kb3-confirm-card" role="dialog" aria-modal="true" aria-label="Leave active 3v3 match">
                        <h3>Leave active 3v3 match?</h3>
                        <p>If you leave now, an AI teammate will take over your spot on the court.</p>
                        <div class="kb3-confirm-actions">
                            <button type="button" class="eh-btn-primary" data-kb3-stay-match="1">Stay in Match</button>
                            <button type="button" class="eh-btn-danger" data-kb3-confirm-leave-match="1">Leave Match</button>
                        </div>
                    </div>
                </div>

                <div class="kb3-modal-backdrop" data-kb3-summary="1" hidden></div>
            </div>
        `;
    },

    patchHud() {
        if (!this.overlayEl || !this.engine) return;
        const st = this.engine.state;
        const m = st.match;
        const meta = this.engine.getContextSkillMeta();
        const s2Cd = Math.ceil(st.skills.s2.cooldown);
        const ultiCd = Math.ceil(st.skills.ulti.cooldown);
        const clockTxt = m.overtime ? 'OT (+2)' : formatClock(m.matchClock);
        const scTxt = `SC ${Math.ceil(m.shotClock)}s`;
        const arcTxt = m.ballCleared ? 'Live!' : 'Clear the Arc!';
        const bannerTxt = st.feedbackTimer > 0 ? st.feedbackBanner : '';
        const meterPct = Math.round(st.shotMeter.pos * 100);

        const sig = `${m.scores.sun}|${m.scores.wave}|${clockTxt}|${scTxt}|${arcTxt}|${bannerTxt}|${meta.role}|${meta.s1.label}|${meta.s2.label}|${meta.ulti.label}|${s2Cd}|${ultiCd}|${st.skills.ulti.ready}|${st.shotMeter.active}|${meterPct}`;
        if (sig === this._lastHudSig) return;
        this._lastHudSig = sig;

        const sunEl = this.overlayEl.querySelector('[data-kb3-sun-score="1"]');
        const waveEl = this.overlayEl.querySelector('[data-kb3-wave-score="1"]');
        const clkEl = this.overlayEl.querySelector('[data-kb3-match-clock="1"]');
        const scEl = this.overlayEl.querySelector('[data-kb3-shot-clock="1"]');
        const arcEl = this.overlayEl.querySelector('[data-kb3-arc-badge="1"]');
        const banEl = this.overlayEl.querySelector('[data-kb3-banner="1"]');
        const meterEl = this.overlayEl.querySelector('[data-kb3-shot-meter="1"]');
        const cursorEl = this.overlayEl.querySelector('[data-kb3-shot-cursor="1"]');

        if (sunEl) sunEl.textContent = String(m.scores.sun);
        if (waveEl) waveEl.textContent = String(m.scores.wave);
        if (clkEl) clkEl.textContent = clockTxt;
        if (scEl) scEl.textContent = scTxt;
        if (arcEl) {
            arcEl.textContent = arcTxt;
            arcEl.classList.toggle('is-clear-needed', !m.ballCleared);
            arcEl.classList.toggle('is-live', m.ballCleared);
        }
        if (banEl) {
            banEl.textContent = bannerTxt;
            banEl.hidden = !bannerTxt;
        }
        if (meterEl) meterEl.hidden = !st.shotMeter.active;
        if (cursorEl && st.shotMeter.active) cursorEl.style.left = `${meterPct}%`;

        // Update 3-skill bar labels, icons & cooldown badges
        const slots = ['s1', 's2', 'ulti'];
        for (let i = 0; i < slots.length; i += 1) {
            const key = slots[i];
            const info = meta[key];
            const btn = this.overlayEl.querySelector(`[data-kb3-skill="${key}"]`);
            const iconEl = this.overlayEl.querySelector(`[data-kb3-icon="${key}"]`);
            const labelEl = this.overlayEl.querySelector(`[data-kb3-label="${key}"]`);
            const cdEl = this.overlayEl.querySelector(`[data-kb3-cd="${key}"]`);
            const fillEl = this.overlayEl.querySelector(`[data-kb3-fill="${key}"]`);
            if (iconEl) iconEl.textContent = info.icon;
            if (labelEl) labelEl.textContent = info.label;

            const cd = key === 's1' ? 0 : (key === 's2' ? st.skills.s2.cooldown : st.skills.ulti.cooldown);
            const maxCd = info.maxCd || 1;
            const ratio = cd > 0.05 ? clamp(1 - cd / maxCd, 0.08, 1) : 1;
            if (fillEl) fillEl.style.height = `${Math.round(ratio * 100)}%`;
            if (cdEl) {
                if (cd > 0.05 && key !== 'ulti') cdEl.textContent = `${Math.ceil(cd)}s`;
                else if (key === 'ulti') cdEl.textContent = st.skills.ulti.ready ? 'READY' : (meta.role === 'offense_ball' ? '3/Q' : `${Math.ceil(cd)}s`);
                else cdEl.textContent = key === 's1' ? '1' : '2';
            }
            if (btn) {
                btn.classList.toggle('is-cooling', key === 's2' && cd > 0.05);
                if (key === 'ulti') btn.classList.toggle('is-ready', Boolean(st.skills.ulti.ready));
            }
        }
    },

    bindEvents() {
        if (!this.overlayEl) return;
        const root = this.overlayEl;

        root.addEventListener('click', (ev) => {
            const t = ev.target;
            if (!t || typeof t.closest !== 'function') return;
            if (t.closest('[data-kb3-close]')) { this.requestClose(); return; }
            if (t.closest('[data-kb3-close-direct]') || t.closest('[data-kb3-confirm-leave-match]')) { this.close(); return; }
            if (t.closest('[data-kb3-stay-match]')) { this.closeMatchExitConfirm(); return; }
            if (t.closest('[data-kb3-rematch]')) {
                const optsCopy = { ...(this.opts || {}) };
                this.open(optsCopy);
                return;
            }
            if (t.closest('[data-kb3-zoom-in]')) { if (this.engine) this.engine.adjustZoom(-0.12); return; }
            if (t.closest('[data-kb3-zoom-out]')) { if (this.engine) this.engine.adjustZoom(0.12); return; }
            if (t.closest('[data-kb3-zoom-reset]')) { if (this.engine) this.engine.resetZoom(); return; }
            if (t.closest('[data-kb3-toggle-cheers]')) {
                this.mpState.cheerTrayOpen = !this.mpState.cheerTrayOpen;
                const tray = root.querySelector('[data-kb3-cheer-tray="1"]');
                if (tray) tray.hidden = !this.mpState.cheerTrayOpen;
                return;
            }
            const cheerBtn = t.closest('[data-kb3-cheer]');
            if (cheerBtn) {
                const cheer = cheerBtn.getAttribute('data-kb3-cheer') || '';
                if (cheer) {
                    this.sendWs({ type: 'preset_cheer', cheer });
                    if (this.engine) {
                        this.engine.state.feedbackBanner = `📣 ${cheer}`;
                        this.engine.state.feedbackTimer = 1.2;
                    }
                }
                this.mpState.cheerTrayOpen = false;
                const tray = root.querySelector('[data-kb3-cheer-tray="1"]');
                if (tray) tray.hidden = true;
                return;
            }
            const skillBtn = t.closest('[data-kb3-skill]');
            if (skillBtn && this.engine) {
                const slot = skillBtn.getAttribute('data-kb3-skill');
                this.engine.triggerSkill(slot);
                this.patchHud();
            }
        });

        // Joystick pointer handling
        const joyPad = root.querySelector('[data-kb3-joystick="1"]');
        const joyKnob = root.querySelector('[data-kb3-joystick-knob="1"]');
        if (joyPad && typeof joyPad.addEventListener === 'function') {
            const updateJoy = (clientX, clientY, active) => {
                const dx = active ? (clientX - this._joyState.centerX) : 0;
                const dy = active ? (clientY - this._joyState.centerY) : 0;
                const res = typeof updateJoystickVisuals === 'function'
                    ? updateJoystickVisuals(joyPad, joyKnob, dx, dy, active, { isPixels: true })
                    : { nx: clamp(dx / 38, -1, 1), ny: clamp(dy / 38, -1, 1) };
                if (this.engine) {
                    this.engine.state.input.joyX = active ? (res.nx || 0) : 0;
                    this.engine.state.input.joyY = active ? (res.ny || 0) : 0;
                }
            };
            joyPad.addEventListener('pointerdown', (e) => {
                const rect = joyPad.getBoundingClientRect();
                this._joyState.active = true;
                this._joyState.pointerId = e.pointerId;
                this._joyState.centerX = rect.left + rect.width / 2;
                this._joyState.centerY = rect.top + rect.height / 2;
                if (typeof joyPad.setPointerCapture === 'function') {
                    try { joyPad.setPointerCapture(e.pointerId); } catch (_err) {}
                }
                updateJoy(e.clientX, e.clientY, true);
            });
            joyPad.addEventListener('pointermove', (e) => {
                if (!this._joyState.active || e.pointerId !== this._joyState.pointerId) return;
                updateJoy(e.clientX, e.clientY, true);
            });
            const endJoy = (e) => {
                if (!this._joyState.active || e.pointerId !== this._joyState.pointerId) return;
                this._joyState.active = false;
                this._joyState.pointerId = null;
                updateJoy(0, 0, false);
            };
            joyPad.addEventListener('pointerup', endJoy);
            joyPad.addEventListener('pointercancel', endJoy);
        }

        // Keyboard controls (WASD / Arrows + 1 / 2 / 3 / Q / Space)
        this._keydownHandler = (e) => {
            if (!this.engine || !this.isOpenFlag) return;
            const inp = this.engine.state.input;
            const k = String(e.key || '').toLowerCase();
            if (k === 'a' || k === 'arrowleft') inp.left = true;
            else if (k === 'd' || k === 'arrowright') inp.right = true;
            else if (k === 'w' || k === 'arrowup') inp.up = true;
            else if (k === 's' || k === 'arrowdown') inp.down = true;
            else if (k === '1') { this.engine.triggerSkill('s1'); this.patchHud(); }
            else if (k === '2') { this.engine.triggerSkill('s2'); this.patchHud(); }
            else if (k === '3' || k === 'q' || k === ' ') {
                if (e.preventDefault) e.preventDefault();
                this.engine.triggerSkill('ulti');
                this.patchHud();
            } else if (k === 'escape') {
                this.requestClose();
            }
        };
        this._keyupHandler = (e) => {
            if (!this.engine) return;
            const inp = this.engine.state.input;
            const k = String(e.key || '').toLowerCase();
            if (k === 'a' || k === 'arrowleft') inp.left = false;
            else if (k === 'd' || k === 'arrowright') inp.right = false;
            else if (k === 'w' || k === 'arrowup') inp.up = false;
            else if (k === 's' || k === 'arrowdown') inp.down = false;
            else if ((k === '3' || k === 'q' || k === ' ') && this.engine.state.shotMeter.active) {
                this.engine.releaseShotIfAiming();
                this.patchHud();
            }
        };
        this._resizeHandler = () => {
            if (!this.engine || !this.overlayEl) return;
            const host = this.overlayEl.querySelector('[data-kb3-canvas-host="1"]');
            if (host) this.engine.resize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight);
        };

        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('keydown', this._keydownHandler);
            window.addEventListener('keyup', this._keyupHandler);
            window.addEventListener('resize', this._resizeHandler);
        }
    },

    unbindEvents() {
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            if (this._keydownHandler) window.removeEventListener('keydown', this._keydownHandler);
            if (this._keyupHandler) window.removeEventListener('keyup', this._keyupHandler);
            if (this._resizeHandler) window.removeEventListener('resize', this._resizeHandler);
        }
        this._keydownHandler = null;
        this._keyupHandler = null;
        this._resizeHandler = null;
    }
};

export function openBasketball3v3(opts = {}) {
    return KoinoniaBasketball3v3.open(opts);
}

export function closeBasketball3v3() {
    return KoinoniaBasketball3v3.close();
}

const exportedApi = {
    open: (opts) => KoinoniaBasketball3v3.open(opts),
    close: () => KoinoniaBasketball3v3.close(),
    isOpen: () => KoinoniaBasketball3v3.isOpen(),
    openBasketball3v3,
    closeBasketball3v3,
    KoinoniaBasketball3v3,
    createBasketball3v3Engine,
    createBasketball3v3State,
    isOutsideThreePointArc,
    evaluateClearArc,
    scoreBasketballBasket,
    stepBasketballShotClock,
    gradeShotMeter,
    computeBasketball3v3FinalScore,
    BBALL_RULES,
    BBALL_PRESET_CHEERS
};

if (typeof window !== 'undefined') {
    window.KoinoniaBasketball3v3 = exportedApi;
}

export { KoinoniaBasketball3v3 };
export default exportedApi;
