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
import { buildScenicHorizonBackdrop } from './koinonia-scenic-horizon.js?v=248';
import { triggerControlFeedback, updateJoystickVisuals } from './koinonia-mobile-controls.js?v=248';
import { createMainMapCameraRig, createActivePlayerAvatar, applyMainMapLightingAndAtmosphere } from './koinonia-main-map-rig.js?v=248';
import { configureCrispRendererAndShadows, createStorybookSurfaceMaps, getSunlitAtmospherePalette } from './koinonia-visual-pbr.js?v=248';

const OVERLAY_ID = 'koinoniaSportsFestOverlay';

export const SPORTS_SKILL_LOADOUTS = Object.freeze({
    'beach-tennis': Object.freeze({
        s1: Object.freeze({ slot: 's1', icon: '🎾', label: 'Drive', shortLabel: 'Drive', cooldownSec: 0, keyHint: '1' }),
        s2: Object.freeze({ slot: 's2', icon: '🎯', label: 'Drop / Lob', shortLabel: 'Drop/Lob', cooldownSec: 4.5, keyHint: '2' }),
        ulti: Object.freeze({ slot: 'ulti', icon: '⚡', label: 'Spin Ace / Smash', shortLabel: 'Spin Ace', cooldownSec: 13.0, chargePerHitSec: 2.5, telegraphSec: 0.35, keyHint: '3' })
    }),
    pickleball: Object.freeze({
        s1: Object.freeze({ slot: 's1', icon: '🏓', label: 'Dink / Drive', shortLabel: 'Dink/Drive', cooldownSec: 0, keyHint: '1' }),
        s2: Object.freeze({ slot: 's2', icon: '↗️', label: 'Cross Dink', shortLabel: 'Cross Dink', cooldownSec: 4.5, keyHint: '2' }),
        ulti: Object.freeze({ slot: 'ulti', icon: '🔥', label: 'Spin Putaway', shortLabel: 'Putaway', cooldownSec: 13.0, chargePerHitSec: 2.5, telegraphSec: 0.35, keyHint: '3' })
    }),
    'volley-rally': Object.freeze({
        s1: Object.freeze({ slot: 's1', icon: '🏐', label: 'Bump / Receive', shortLabel: 'Bump', cooldownSec: 0, keyHint: '1' }),
        s2: Object.freeze({ slot: 's2', icon: '🙌', label: 'High Set / Dive', shortLabel: 'Set / Dive', cooldownSec: 4.5, keyHint: '2' }),
        ulti: Object.freeze({ slot: 'ulti', icon: '💥', label: 'Jump Spike', shortLabel: 'Jump Spike', cooldownSec: 13.0, chargePerHitSec: 2.5, telegraphSec: 0.35, keyHint: '3' })
    }),
    'penalty-kick': Object.freeze({
        s1: Object.freeze({ slot: 's1', icon: '⚽', label: 'Driven Shot', shortLabel: 'Driven', cooldownSec: 0, keyHint: '1' }),
        s2: Object.freeze({ slot: 's2', icon: '🌀', label: 'Finesse Curve', shortLabel: 'Finesse', cooldownSec: 4.0, keyHint: '2' }),
        ulti: Object.freeze({ slot: 'ulti', icon: '🚀', label: 'Top-Bins Rocket', shortLabel: 'Rocket', cooldownSec: 12.0, chargePerHitSec: 3.0, telegraphSec: 0.2, keyHint: '3' })
    }),
    'sprint-relay': Object.freeze({
        s1: Object.freeze({ slot: 's1', icon: '🏃', label: 'Stride Rhythm', shortLabel: 'Stride', cooldownSec: 0, keyHint: '1' }),
        s2: Object.freeze({ slot: 's2', icon: '⬆️', label: 'Jump / Hurdle', shortLabel: 'Hurdle', cooldownSec: 0.85, keyHint: '2' }),
        ulti: Object.freeze({ slot: 'ulti', icon: '⚡', label: 'Turbo Surge', shortLabel: 'Turbo', cooldownSec: 9.0, chargePerHitSec: 2.0, telegraphSec: 0, keyHint: '3' })
    })
});

const TENNIS_POINT_LABELS = Object.freeze(['0', '15', '30', '40']);

export function createBeachTennisRuleState() {
    return {
        gamesPlayer: 0,
        gamesOpponent: 0,
        ptsPlayer: 0,
        ptsOpponent: 0,
        targetGames: 2,
        tiebreak: false,
        tiebreakTarget: 5,
        tiebreakCap: 7,
        servingSide: 'player',
        serviceCourt: 'deuce', // 'deuce' | 'ad'
        serveFaults: 0,
        doubleFaults: 0,
        matchWinner: null
    };
}

export function formatBeachTennisScoreboard(rules) {
    if (!rules) return '0-0 · 0-0';
    const gamesStr = `${rules.gamesPlayer}-${rules.gamesOpponent}`;
    if (rules.tiebreak) {
        return `${gamesStr} · TB ${rules.ptsPlayer}-${rules.ptsOpponent}`;
    }
    const p = rules.ptsPlayer;
    const o = rules.ptsOpponent;
    if (p >= 3 && o >= 3) {
        if (p === o) return `${gamesStr} · DEUCE`;
        return p > o ? `${gamesStr} · AD-40` : `${gamesStr} · 40-AD`;
    }
    const pLbl = TENNIS_POINT_LABELS[Math.min(3, Math.max(0, p))];
    const oLbl = TENNIS_POINT_LABELS[Math.min(3, Math.max(0, o))];
    return `${gamesStr} · ${pLbl}-${oLbl}`;
}

export function awardBeachTennisPoint(rules, winnerSide) {
    if (!rules || rules.matchWinner) return { gameWonBy: null, matchWinner: rules ? rules.matchWinner : null, scoreboard: formatBeachTennisScoreboard(rules) };
    const winPlayer = winnerSide === 'player';
    rules.serveFaults = 0;
    if (winPlayer) rules.ptsPlayer += 1;
    else rules.ptsOpponent += 1;

    let gameWonBy = null;
    if (rules.tiebreak) {
        const p = rules.ptsPlayer;
        const o = rules.ptsOpponent;
        const maxP = Math.max(p, o);
        const lead = Math.abs(p - o);
        if ((maxP >= rules.tiebreakTarget && lead >= 2) || maxP >= rules.tiebreakCap) {
            gameWonBy = p > o ? 'player' : 'opponent';
            if (gameWonBy === 'player') rules.gamesPlayer += 1;
            else rules.gamesOpponent += 1;
            rules.matchWinner = gameWonBy;
        } else {
            // Tiebreak serve switches after 1st point, then every 2 points
            const totalTb = p + o;
            if (totalTb % 2 === 1) {
                rules.servingSide = rules.servingSide === 'player' ? 'opponent' : 'player';
            }
            rules.serviceCourt = (totalTb % 2 === 0) ? 'deuce' : 'ad';
        }
    } else {
        const p = rules.ptsPlayer;
        const o = rules.ptsOpponent;
        if (p >= 4 && (p - o) >= 2) {
            gameWonBy = 'player';
        } else if (o >= 4 && (o - p) >= 2) {
            gameWonBy = 'opponent';
        }
        if (gameWonBy) {
            if (gameWonBy === 'player') rules.gamesPlayer += 1;
            else rules.gamesOpponent += 1;
            rules.ptsPlayer = 0;
            rules.ptsOpponent = 0;
            rules.servingSide = rules.servingSide === 'player' ? 'opponent' : 'player';
            rules.serviceCourt = 'deuce';
            if (rules.gamesPlayer === 1 && rules.gamesOpponent === 1) {
                rules.tiebreak = true;
            } else if (rules.gamesPlayer >= rules.targetGames || rules.gamesOpponent >= rules.targetGames) {
                rules.matchWinner = rules.gamesPlayer >= rules.targetGames ? 'player' : 'opponent';
            }
        } else {
            rules.serviceCourt = ((p + o) % 2 === 0) ? 'deuce' : 'ad';
        }
    }
    return {
        gameWonBy,
        matchWinner: rules.matchWinner,
        scoreboard: formatBeachTennisScoreboard(rules)
    };
}

export function recordBeachTennisServeFault(rules) {
    if (!rules || rules.matchWinner) return { doubleFault: false, callout: '', result: null };
    if (rules.serveFaults === 0) {
        rules.serveFaults = 1;
        return { doubleFault: false, callout: 'FAULT — 2nd Serve', result: null };
    }
    rules.serveFaults = 0;
    rules.doubleFaults += 1;
    const receiver = rules.servingSide === 'player' ? 'opponent' : 'player';
    const res = awardBeachTennisPoint(rules, receiver);
    return { doubleFault: true, callout: 'DOUBLE FAULT!', result: res };
}

export function isPickleballMatchWon(playerScore, opponentScore, winPoints = 7, winCap = 9) {
    const p = Math.max(0, Number(playerScore) || 0);
    const o = Math.max(0, Number(opponentScore) || 0);
    const maxS = Math.max(p, o);
    const lead = Math.abs(p - o);
    if ((maxS >= winPoints && lead >= 2) || maxS >= winCap) {
        return p >= o ? 'player' : 'opponent';
    }
    return null;
}

export function isVolleyMatchWon(playerScore, opponentScore, winPoints = 11, winCap = 13) {
    const p = Math.max(0, Number(playerScore) || 0);
    const o = Math.max(0, Number(opponentScore) || 0);
    const maxS = Math.max(p, o);
    const lead = Math.abs(p - o);
    if ((maxS >= winPoints && lead >= 2) || maxS >= winCap) {
        return p >= o ? 'player' : 'opponent';
    }
    return null;
}

export function gradeSprintBatonHandoff(cursor) {
    const c = Math.max(0, Math.min(1, Number(cursor) || 0));
    if (c >= 0.38 && c <= 0.62) return 'perfect';
    if (c >= 0.22 && c <= 0.78) return 'good';
    return 'late';
}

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
        tagline: '5-Kick Shootout + Sudden Death or 3v3 Crew Showdown — hit the green sweet-spot & bend past an adaptive keeper!',
        controlsHint: 'Aim ◀ ▶ · Time the Green Sweet-Spot · Driven / Finesse / Rocket',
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
        tagline: 'Authentic 3-touch Receive → Set → Jump Spike rally scoring to 11 — solo or live 2v2 / 3v3!',
        controlsHint: 'Move into ring · Bump (1) · Set / Dive (2) · Jump Spike (3)',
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
        tagline: '3-Leg 270m Coastal Stadium Relay — pace your stamina, leap hurdles, nail timed baton handoffs & beat 3 rivals!',
        controlsHint: '◀ ▶ Lanes · Rhythm Stride (1) · Hurdle Jump (2) · Turbo Surge (3)',
        maxScore: 300,
        silverScore: 110,
        goldScore: 170,
        timed: true,
        goldMs: 31000,
        silverMs: 40000,
        accentHex: '#D97706',
        supportsMultiplayer: false
    }),
    Object.freeze({
        slug: 'pickleball',
        title: 'Coastal Pickleball',
        shortTitle: 'Pickleball',
        icon: '🏓',
        tagline: 'Double-Bounce & Kitchen rules to 7 (win by 2) — Dink/Drive, Cross Dink & Spin Putaway!',
        controlsHint: 'Move with Joystick / WASD · Dink/Drive (1) · Cross Dink (2) · Putaway (3)',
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
        tagline: 'Authentic 0/15/30/40/DEUCE short-set sand tennis — Drive, Drop/Lob & Spin Ace Smash!',
        controlsHint: 'Move with Joystick / WASD · Drive (1) · Drop/Lob (2) · Spin Ace (3)',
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
    let surfaceMaps = null;
    const moveScratch = { x: 0, z: 0, dx: 0, dz: 0 };
    const playerHex = resolveAvatarHex(playerAvatarConfig, 0xEA580C);
    const trackedAvatarNodes = [];
    const skillLoadout = SPORTS_SKILL_LOADOUTS[sportSlug] || SPORTS_SKILL_LOADOUTS['beach-tennis'];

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
    let telegraphRingMesh = null;
    let ballTrailMeshes = [];
    let ballTrailRingIdx = 0;
    let ballTrailTimer = 0;
    let sparkleMeshes = [];
    let hurdleMeshes = [];
    let turboPadMeshes = [];
    let handoffMeshes = [];
    let rivalRunnerMeshes = [];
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
        skills: {
            s1: { cooldown: 0, maxCooldown: Number(skillLoadout.s1.cooldownSec) || 0, ready: true },
            s2: { cooldown: 0, maxCooldown: Number(skillLoadout.s2.cooldownSec) || 4.5, ready: true },
            ulti: {
                cooldown: 0,
                maxCooldown: Number(skillLoadout.ulti.cooldownSec) || 13.0,
                chargePerHitSec: Number(skillLoadout.ulti.chargePerHitSec) || 2.5,
                telegraphSec: Number(skillLoadout.ulti.telegraphSec) || 0.35,
                telegraphTimer: 0,
                ready: true
            },
            activeTrailSlot: 's1',
            activeTrailTimer: 0
        },
        input: {
            left: false,
            right: false,
            up: false,
            down: false,
            joyX: 0,
            joyY: 0,
            actionQueued: false,
            shotKind: 'drive',
            skillSlot: 's1'
        },
        // Penalty Kick state (5-Kick Shootout + Sudden Death, or classic 10 kicks)
        pk: {
            kicksTaken: 0,
            kicksTotal: options.classicTenKicks ? 10 : 5,
            shootoutMode: !options.classicTenKicks,
            suddenDeath: false,
            goalsScored: 0,
            opponentGoals: 0,
            kickHistory: [], // 'goal' | 'saved' | 'missed'
            selectedSkill: 's1', // 's1' Driven | 's2' Finesse Curve | 'ulti' Top-Bins Rocket
            aimX: 0, // -2.8 .. 2.8
            aimDriftPhase: 0,
            powerPhase: 0,
            power: 0.72, // 0.28..1.14 (Green sweet-spot: 0.60..0.86, Red overcharge: > 0.94)
            sweetSpotHit: false,
            overcharged: false,
            phase: 'aiming', // 'aiming' | 'flight' | 'reset'
            phaseTimer: 0,
            ballX: 0,
            ballY: 0.24,
            ballZ: 6.2,
            ballVx: 0,
            ballVy: 0,
            ballVz: 0,
            ballCurveX: 0,
            lateralCurve: 0,
            keeperX: 0,
            keeperDir: 1,
            keeperTargetX: 0,
            keeperDiveTilt: 0,
            keeperBiasHistory: [], // 'left' | 'center' | 'right'
            keeperParried: false,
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
        // Volley Rally state (3-touch Receive -> Set -> Spike + rally scoring to 11 win by 2, cap 13)
        vr: {
            lives: 3,
            rallies: 0,
            playerScore: 0,
            opponentScore: 0,
            winPoints: 11,
            winCap: 13,
            servingSide: 'player',
            sideTouches: 0,
            fourHitFaults: 0,
            doubleContactFaults: 0,
            lastTouchActor: null,
            setSynergyActive: false,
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
            spin: 0,
            speedScale: 1.0,
            canHit: false,
            touchCount: 1,
            touchLabel: 'Receive',
            teamScores: { sun: 0, wave: 0 },
            variant: options.variant === 'vs' ? 'vs' : 'coop',
            modeLabel: options.mode || 'solo',
            activeShotId: ''
        },
        // Coastal Pickleball state (Double-Bounce + Kitchen + win-by-2 to 7 cap 9)
        pb: {
            playerScore: 0,
            opponentScore: 0,
            winPoints: 7,
            winCap: 9,
            servingSide: 'player',
            serveBounceDone: false,
            returnBounceDone: false,
            doubleBounceFaults: 0,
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
            spin: 0,
            speedScale: 1.0,
            canHit: false,
            swingAnimTimer: 0,
            activeShotId: '',
            modeLabel: options.mode || 'solo'
        },
        // Beach Tennis state (authentic 0/15/30/40/DEUCE/AD/Game short-set + zero-bounce sand)
        bt: {
            rules: createBeachTennisRuleState(),
            playerScore: 0,
            opponentScore: 0,
            winPoints: 7,
            rallies: 0,
            sandAces: 0,
            lastLineCall: '',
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
            spin: 0,
            speedScale: 1.0,
            canHit: false,
            swingAnimTimer: 0,
            activeShotId: '',
            modeLabel: options.mode || 'solo'
        },
        // Sprint Relay state (3-Leg 270m Coastal Stadium Relay + stamina/cadence + timed baton handoffs + 3 rivals)
        sr: {
            distance: 0,
            totalDistance: 270,
            leg: 1,
            lane: 0, // -1, 0, 1
            laneX: 0,
            playerY: 0,
            playerVy: 0,
            speed: 9.4,
            stamina: 100,
            cadence: 0.55,
            lastStrideTapMs: -1000,
            coastalGustTimer: 0,
            coastalGustActive: false,
            boostTimer: 0,
            stumbleTimer: 0,
            hurdlesCleared: 0,
            handoffsDone: 0,
            handoffActive: false,
            handoffIndex: -1,
            handoffCursor: 0.5,
            handoffDir: 1,
            lastHandoffGrade: null,
            rank: 1,
            splits: [],
            photoFinishBanner: '',
            hurdles: [],
            turboPads: [],
            handoffs: [
                { z: 90, leg: 1, done: false, grade: null },
                { z: 180, leg: 2, done: false, grade: null }
            ],
            rivals: [
                { name: 'Maya', lane: -1, x: -3.2, dist: 0, baseSpeed: 9.15, style: 'fast_start' },
                { name: 'Mateo', lane: 0, x: 3.2, dist: 0, baseSpeed: 9.45, style: 'steady' },
                { name: 'Kai', lane: 1, x: 4.35, dist: 0, baseSpeed: 9.25, style: 'strong_finish' }
            ]
        }
    };

    // Build deterministic 270m 3-Leg Sprint Relay course obstacles & boost strips
    if (sportSlug === 'sprint-relay') {
        const hurdlePattern = [-1, 0, 1, 0, -1, 1, 0, -1, 1, 0, -1, 1, 0, -1, 1];
        for (let i = 0; i < hurdlePattern.length; i += 1) {
            const dist = 20 + i * 16;
            // Keep baton handoff zones (90m, 180m) clear of hurdles
            if (Math.abs(dist - 90) < 7 || Math.abs(dist - 180) < 7 || dist > 258) continue;
            state.sr.hurdles.push({
                id: i,
                dist,
                lane: hurdlePattern[i],
                cleared: false,
                hit: false
            });
        }
        const turboPattern = [1, -1, 0, 1, -1, 0, 1, -1];
        for (let i = 0; i < turboPattern.length; i += 1) {
            state.sr.turboPads.push({
                id: i,
                dist: 28 + i * 30,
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

        // v238 Coastal Spectator Bleachers & Fiesta Buntings (InstancedMesh, zero per-frame allocations)
        if (sportSlug !== 'sprint-relay') {
            const benchGeo = trackGeo(new T.BoxGeometry(0.7, 0.32, 12.5));
            const benchMat = trackMat(new T.MeshStandardMaterial({ color: 0xB45309, roughness: 0.76 }));
            const benchInst = new T.InstancedMesh(benchGeo, benchMat, 4);
            const benchCoords = [[-10.2, 0.4, -1], [-11.1, 0.9, -1], [10.2, 0.4, -1], [11.1, 0.9, -1]];
            for (let i = 0; i < benchCoords.length; i += 1) {
                const [bx, by, bz] = benchCoords[i];
                setupDummy.position.set(bx, by, bz);
                setupDummy.rotation.set(0, 0, 0);
                setupDummy.scale.set(1, 1, 1);
                setupDummy.updateMatrix();
                benchInst.setMatrixAt(i, setupDummy.matrix);
            }
            if (benchInst.instanceMatrix) benchInst.instanceMatrix.needsUpdate = true;
            sc.add(benchInst);

            // Overhead Fiesta Buntings across stadium floodlights
            const flagGeo = trackGeo(new T.ConeGeometry(0.24, 0.52, 3));
            const flagMat = trackMat(new T.MeshStandardMaterial({ color: 0xFACC15, emissive: 0xF97316, emissiveIntensity: 0.28, roughness: 0.48 }));
            const flagInst = new T.InstancedMesh(flagGeo, flagMat, 14);
            for (let i = 0; i < 14; i += 1) {
                const f = (i + 0.5) / 14;
                const fx = -10.2 + f * 20.4;
                const sag = Math.sin(f * Math.PI) * 0.75;
                setupDummy.position.set(fx, 8.2 - sag, -11.6);
                setupDummy.rotation.set(0, 0, Math.PI);
                setupDummy.scale.set(1, 1, 0.35);
                setupDummy.updateMatrix();
                flagInst.setMatrixAt(i, setupDummy.matrix);
            }
            if (flagInst.instanceMatrix) flagInst.instanceMatrix.needsUpdate = true;
            sc.add(flagInst);
        }
    }

    function initScene(canvasHost) {
        if (!canvasHost || !T || typeof T.Scene !== 'function' || typeof T.WebGLRenderer !== 'function') {
            return false;
        }
        const isRestMode = Boolean(options.isRestMode);
        const timePhase = isRestMode ? 'night' : String(options.timePhase || 'day').toLowerCase();
        const _getPalette = typeof getSunlitAtmospherePalette === 'function'
            ? getSunlitAtmospherePalette
            : (typeof window !== 'undefined' && window.KoinoniaVisualPBR && window.KoinoniaVisualPBR.getSunlitAtmospherePalette);
        const crispPalette = typeof _getPalette === 'function' ? _getPalette(timePhase, isRestMode) : null;

        scene = new T.Scene();
        if (typeof T.Color === 'function') {
            scene.background = new T.Color(isRestMode ? 0x0F172A : (sportSlug === 'penalty-kick' ? 0x0C4A6E : 0x0284C7));
        }
        if (typeof T.FogExp2 === 'function') {
            scene.fog = new T.FogExp2(crispPalette ? crispPalette.fogHex : 0x38BDF8, crispPalette ? crispPalette.fogDensity : 0.0068);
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

        // v238 Procedural Surface Maps (256px mobile / 128px Eco cap, cached & cleanly disposed on exit)
        const _createMaps = typeof createStorybookSurfaceMaps === 'function'
            ? createStorybookSurfaceMaps
            : (typeof window !== 'undefined' && window.KoinoniaVisualPBR && window.KoinoniaVisualPBR.createStorybookSurfaceMaps);
        surfaceMaps = typeof _createMaps === 'function'
            ? _createMaps(T, { graphicsMode, seed: 248011 + sportSlug.length * 13 })
            : null;

        // Main-Map Crisp Renderer & Coastal Lighting Rig + v238 Tight-Frustum Directional Shadows
        const _applyLight = typeof applyMainMapLightingAndAtmosphere === 'function'
            ? applyMainMapLightingAndAtmosphere
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.applyMainMapLightingAndAtmosphere);
        let crispSunLight = null;
        if (typeof _applyLight === 'function') {
            lightingHandle = _applyLight(T, scene, renderer, {
                preset: isRestMode ? 'twilight' : 'coastal',
                ecoGraphics: graphicsMode === 'eco',
                isRestMode,
                hemiSky: crispPalette ? crispPalette.hemiSky : 0xFFFBEB,
                hemiGround: crispPalette ? crispPalette.hemiGround : 0x0F172A,
                hemiIntensity: crispPalette ? crispPalette.hemiIntensity : 1.12,
                sunHex: crispPalette ? crispPalette.sunHex : 0xFEF3C7,
                sunIntensity: crispPalette ? crispPalette.sunIntensity : 1.55,
                fogHex: crispPalette ? crispPalette.fogHex : 0x38BDF8,
                fogDensity: crispPalette ? crispPalette.fogDensity : 0.0052,
                exposure: 1.08
            });
            crispSunLight = lightingHandle && lightingHandle.sunLight ? lightingHandle.sunLight : null;
        } else {
            if (typeof T.HemisphereLight === 'function') {
                scene.add(new T.HemisphereLight(
                    crispPalette ? crispPalette.hemiSky : 0xFFFBEB,
                    crispPalette ? crispPalette.hemiGround : 0x0F172A,
                    crispPalette ? crispPalette.hemiIntensity : 1.12
                ));
            }
            if (typeof T.DirectionalLight === 'function') {
                const sun = new T.DirectionalLight(
                    crispPalette ? crispPalette.sunHex : 0xFEF3C7,
                    crispPalette ? crispPalette.sunIntensity : 1.45
                );
                sun.position.set(16, 28, 18);
                scene.add(sun);
                crispSunLight = sun;
            }
        }
        const _configCrisp = typeof configureCrispRendererAndShadows === 'function'
            ? configureCrispRendererAndShadows
            : (typeof window !== 'undefined' && window.KoinoniaVisualPBR && window.KoinoniaVisualPBR.configureCrispRendererAndShadows);
        if (typeof _configCrisp === 'function') {
            _configCrisp(T, renderer, crispSunLight, { graphicsMode, isRestMode, timePhase });
        } else if (renderer && typeof renderer === 'object') {
            if (T.ACESFilmicToneMapping !== undefined) renderer.toneMapping = T.ACESFilmicToneMapping;
            renderer.toneMappingExposure = isRestMode ? 0.96 : 1.08;
            if (T.SRGBColorSpace !== undefined) renderer.outputColorSpace = T.SRGBColorSpace;
            if (renderer.shadowMap) renderer.shadowMap.enabled = graphicsMode !== 'eco';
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

        // Pre-allocate 6 glowing ball spin / Ulti trail nodes + Ulti telegraph glow ring (zero per-frame allocations)
        ballTrailMeshes = [];
        const trailGeo = trackGeo(new T.SphereGeometry(0.17, 8, 6));
        for (let i = 0; i < 6; i += 1) {
            const tMat = trackMat(new T.MeshBasicMaterial({ color: 0xFDE047, transparent: true, opacity: 0.72 - i * 0.1 }));
            const tm = new T.Mesh(trailGeo, tMat);
            tm.visible = false;
            scene.add(tm);
            ballTrailMeshes.push({ mesh: tm, life: 0 });
        }
        telegraphRingMesh = new T.Mesh(
            trackGeo(new T.RingGeometry(0.45, 0.72, 20)),
            trackMat(new T.MeshBasicMaterial({ color: 0xFACC15, transparent: true, opacity: 0.88, side: T.DoubleSide || 2 }))
        );
        telegraphRingMesh.rotation.x = -Math.PI / 2;
        telegraphRingMesh.visible = false;
        scene.add(telegraphRingMesh);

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

        // Coastal Futsal Turf Pitch (v238 painterly turf surface map + shadow receiving)
        const pitchMatOpts = { color: (surfaceMaps && surfaceMaps.sunlitGrassMap) ? 0xD9F99D : 0x15803D, roughness: 0.85 };
        if (surfaceMaps && surfaceMaps.sunlitGrassMap) pitchMatOpts.map = surfaceMaps.sunlitGrassMap;
        const pitch = new T.Mesh(
            trackGeo(new T.BoxGeometry(16, 0.4, 24)),
            trackMat(new T.MeshStandardMaterial(pitchMatOpts))
        );
        pitch.position.set(0, -0.2, 0);
        pitch.receiveShadow = true;
        scene.add(pitch);

        // Penalty box chalk line (polygonOffset anti-flicker separation)
        const chalkMat = trackMat(new T.MeshBasicMaterial({ color: 0xF8FAFC, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
        const boxLine = new T.Mesh(trackGeo(new T.BoxGeometry(9.6, 0.03, 0.14)), chalkMat);
        boxLine.position.set(0, 0.02, 2.2);
        const spotDisk = new T.Mesh(trackGeo(new T.RingGeometry(0.18, 0.28, 14)), chalkMat);
        spotDisk.rotation.x = -Math.PI / 2;
        spotDisk.position.set(0, 0.025, 6.2);
        scene.add(boxLine, spotDisk);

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

        // Golden Sand Beach Court (v238 warm sand texture + crisp polygonOffset boundary tape)
        const sandMatOpts = { color: (surfaceMaps && surfaceMaps.warmSandMap) ? 0xFFF7E0 : 0xFCD34D, roughness: 0.92 };
        if (surfaceMaps && surfaceMaps.warmSandMap) sandMatOpts.map = surfaceMaps.warmSandMap;
        const sand = new T.Mesh(
            trackGeo(new T.BoxGeometry(14, 0.45, 20)),
            trackMat(new T.MeshStandardMaterial(sandMatOpts))
        );
        sand.position.set(0, -0.22, 0);
        sand.receiveShadow = true;
        scene.add(sand);

        const vrLineMat = trackMat(new T.MeshBasicMaterial({ color: 0x0284C7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
        const vrSideGeo = trackGeo(new T.BoxGeometry(0.12, 0.03, 16.0));
        const vrBaseGeo = trackGeo(new T.BoxGeometry(10.0, 0.03, 0.12));
        const vrSL = new T.Mesh(vrSideGeo, vrLineMat); vrSL.position.set(-5.0, 0.035, 0);
        const vrSR = new T.Mesh(vrSideGeo, vrLineMat); vrSR.position.set(5.0, 0.035, 0);
        const vrBN = new T.Mesh(vrBaseGeo, vrLineMat); vrBN.position.set(0, 0.035, 8.0);
        const vrBF = new T.Mesh(vrBaseGeo, vrLineMat); vrBF.position.set(0, 0.035, -8.0);
        scene.add(vrSL, vrSR, vrBN, vrBF);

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

        // Warm Coastal Sand Apron (v238 textured sand + crisp polygonOffset court lines)
        const pbApronOpts = { color: (surfaceMaps && surfaceMaps.warmSandMap) ? 0xFFF7E0 : 0xFDE68A, roughness: 0.92 };
        if (surfaceMaps && surfaceMaps.warmSandMap) pbApronOpts.map = surfaceMaps.warmSandMap;
        const apron = new T.Mesh(
            trackGeo(new T.BoxGeometry(16.5, 0.44, 22.5)),
            trackMat(new T.MeshStandardMaterial(pbApronOpts))
        );
        apron.position.set(0, -0.24, 0);
        apron.receiveShadow = true;
        scene.add(apron);

        // Sunlit Teal Pickleball Playing Surface (9.2m x 14.8m)
        const court = new T.Mesh(
            trackGeo(new T.BoxGeometry(9.2, 0.08, 14.8)),
            trackMat(new T.MeshStandardMaterial({ color: 0x0F766E, roughness: 0.72 }))
        );
        court.position.set(0, -0.01, 0);
        court.receiveShadow = true;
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
            trackMat(new T.MeshBasicMaterial({ color: 0xF59E0B, transparent: true, opacity: 0.45, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }))
        );
        kitchenRimMesh.position.set(0, 0.055, 2.15);
        scene.add(kitchenRimMesh);

        // Crisp White Court Boundary & Service Lines (polygonOffset anti-flicker)
        const lineMat = trackMat(new T.MeshBasicMaterial({ color: 0xFFFFFF, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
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

        // Warm Sunlit Shoreline Sand Apron (v238 textured sand + crisp polygonOffset tape)
        const btApronOpts = { color: (surfaceMaps && surfaceMaps.warmSandMap) ? 0xFFF9E6 : 0xFEF3C7, roughness: 0.94 };
        if (surfaceMaps && surfaceMaps.warmSandMap) btApronOpts.map = surfaceMaps.warmSandMap;
        const apron = new T.Mesh(
            trackGeo(new T.BoxGeometry(19.0, 0.46, 25.0)),
            trackMat(new T.MeshStandardMaterial(btApronOpts))
        );
        apron.position.set(0, -0.25, 0);
        apron.receiveShadow = true;
        scene.add(apron);

        // Larger Groomed Warm Coastal Sand Court (10.2m x 16.4m)
        const btSandOpts = { color: (surfaceMaps && surfaceMaps.warmSandMap) ? 0xFDE68A : 0xFCD34D, roughness: 0.9 };
        if (surfaceMaps && surfaceMaps.warmSandMap) btSandOpts.map = surfaceMaps.warmSandMap;
        const sandCourt = new T.Mesh(
            trackGeo(new T.BoxGeometry(10.2, 0.08, 16.4)),
            trackMat(new T.MeshStandardMaterial(btSandOpts))
        );
        sandCourt.position.set(0, -0.01, 0);
        sandCourt.receiveShadow = true;
        scene.add(sandCourt);

        // Vivid Coral Outer Boundary Tape & Bright Cyan Inner Service / Attack Lines (polygonOffset anti-flicker)
        const coralTapeMat = trackMat(new T.MeshBasicMaterial({ color: 0xFB7185, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
        const cyanTapeMat = trackMat(new T.MeshBasicMaterial({ color: 0x06B6D4, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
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

        const totalLen = state.sr.totalDistance + 38;
        const midZ = -(state.sr.totalDistance * 0.5) - 6;

        // Multi-Lane Coastal Terracotta Running Track (270m 3-Leg Relay)
        const track = new T.Mesh(
            trackGeo(new T.BoxGeometry(11.6, 0.4, totalLen)),
            trackMat(new T.MeshStandardMaterial({ color: 0xC2410C, roughness: 0.8 }))
        );
        track.position.set(0, -0.2, midZ);
        track.receiveShadow = true;
        scene.add(track);

        // Shimmering Turquoise Bay Water flanking the coastal stadium
        const bayMatOpts = { color: (surfaceMaps && surfaceMaps.turquoiseBayWaterMap) ? 0xFFFFFF : 0x0EA5E9, roughness: 0.28, metalness: 0.08 };
        if (surfaceMaps && surfaceMaps.turquoiseBayWaterMap) bayMatOpts.map = surfaceMaps.turquoiseBayWaterMap;
        const bayWater = new T.Mesh(
            trackGeo(new T.PlaneGeometry(110, totalLen + 60)),
            trackMat(new T.MeshStandardMaterial(bayMatOpts))
        );
        bayWater.rotation.x = -Math.PI / 2;
        bayWater.position.set(0, -0.75, midZ);
        scene.add(bayWater);

        // Crisp Painted Lane Dividers & Chalk Distance Markers (50m, 100m, 150m, 200m, 250m, FINISH) with polygonOffset
        const divMat = trackMat(new T.MeshBasicMaterial({ color: 0xFFF7ED, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
        const divGeo = trackGeo(new T.BoxGeometry(0.11, 0.04, totalLen - 8));
        const laneLineXs = [-4.2, -1.4, 1.4, 4.2];
        for (let i = 0; i < laneLineXs.length; i += 1) {
            const dl = new T.Mesh(divGeo, divMat);
            dl.position.set(laneLineXs[i], 0.025, midZ);
            scene.add(dl);
        }

        const markerGeo = trackGeo(new T.BoxGeometry(11.0, 0.03, 0.34));
        const distanceMarks = [50, 100, 150, 200, 250, state.sr.totalDistance];
        for (let i = 0; i < distanceMarks.length; i += 1) {
            const dm = new T.Mesh(markerGeo, divMat);
            dm.position.set(0, 0.032, -distanceMarks[i]);
            scene.add(dm);
        }

        // Coastal Stadium Spectator Stands, Fiesta Buntings & Palm Silhouettes along the 270m straight
        if (setupDummy && typeof T.InstancedMesh === 'function') {
            const standGeo = trackGeo(new T.BoxGeometry(1.4, 1.15, 22));
            const standMat = trackMat(new T.MeshStandardMaterial({ color: 0xB45309, roughness: 0.78 }));
            const standCount = 14;
            const stands = new T.InstancedMesh(standGeo, standMat, standCount);
            for (let i = 0; i < standCount; i += 1) {
                const side = i % 2 === 0 ? -8.4 : 8.4;
                const sz = -18 - Math.floor(i / 2) * 38;
                setupDummy.position.set(side, 0.52, sz);
                setupDummy.rotation.set(0, 0, 0);
                setupDummy.scale.set(1, 1, 1);
                setupDummy.updateMatrix();
                stands.setMatrixAt(i, setupDummy.matrix);
            }
            if (stands.instanceMatrix) stands.instanceMatrix.needsUpdate = true;
            sc_addSafe(scene, stands);

            // Palm silhouettes & festive buntings down the coastal track
            const trunkGeo = trackGeo(new T.CylinderGeometry(0.15, 0.24, 5.2, 6));
            const trunkMat = trackMat(new T.MeshStandardMaterial({ color: 0x78350F, roughness: 0.85 }));
            const crownGeo = trackGeo(new T.ConeGeometry(1.75, 1.55, 7));
            const crownMat = trackMat(new T.MeshStandardMaterial({ color: 0x15803D, roughness: 0.72 }));
            const palmCount = 16;
            const trunks = new T.InstancedMesh(trunkGeo, trunkMat, palmCount);
            const crowns = new T.InstancedMesh(crownGeo, crownMat, palmCount);
            for (let i = 0; i < palmCount; i += 1) {
                const side = i % 2 === 0 ? -10.8 : 10.8;
                const pz = -10 - Math.floor(i / 2) * 34;
                setupDummy.position.set(side, 2.5, pz);
                setupDummy.rotation.set(0, 0, side < 0 ? 0.1 : -0.1);
                setupDummy.scale.set(1, 1, 1);
                setupDummy.updateMatrix();
                trunks.setMatrixAt(i, setupDummy.matrix);
                setupDummy.position.set(side + (side < 0 ? -0.2 : 0.2), 5.2, pz);
                setupDummy.rotation.set(0, i * 0.7, 0);
                setupDummy.updateMatrix();
                crowns.setMatrixAt(i, setupDummy.matrix);
            }
            if (trunks.instanceMatrix) trunks.instanceMatrix.needsUpdate = true;
            if (crowns.instanceMatrix) crowns.instanceMatrix.needsUpdate = true;
            scene.add(trunks, crowns);

            const buntGeo = trackGeo(new T.ConeGeometry(0.28, 0.62, 3));
            const buntMat = trackMat(new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xEA580C, emissiveIntensity: 0.35 }));
            const buntInst = new T.InstancedMesh(buntGeo, buntMat, 18);
            for (let i = 0; i < 18; i += 1) {
                const archIdx = Math.floor(i / 6);
                const posInArch = (i % 6) / 5;
                const bz = -60 - archIdx * 90;
                const bx = -5.4 + posInArch * 10.8;
                setupDummy.position.set(bx, 4.9 - Math.sin(posInArch * Math.PI) * 0.55, bz);
                setupDummy.rotation.set(0, 0, Math.PI);
                setupDummy.scale.set(1, 1, 0.35);
                setupDummy.updateMatrix();
                buntInst.setMatrixAt(i, setupDummy.matrix);
            }
            if (buntInst.instanceMatrix) buntInst.instanceMatrix.needsUpdate = true;
            scene.add(buntInst);
        }

        // Low Track Hurdles
        hurdleMeshes = [];
        const hurdleGeo = trackGeo(new T.BoxGeometry(2.1, 0.95, 0.24));
        const hurdleMat = trackMat(new T.MeshStandardMaterial({ color: 0xF8FAFC, emissive: 0xEA580C, emissiveIntensity: 0.25 }));
        for (let i = 0; i < state.sr.hurdles.length; i += 1) {
            const h = state.sr.hurdles[i];
            const m = new T.Mesh(hurdleGeo, hurdleMat);
            m.position.set(h.lane * 2.8, 0.48, -h.dist);
            scene.add(m);
            hurdleMeshes.push(m);
        }

        // Glowing Speed-Boost Strips
        turboPadMeshes = [];
        const padGeo = trackGeo(new T.BoxGeometry(2.0, 0.08, 2.6));
        const padMat = trackMat(new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 0.8 }));
        for (let i = 0; i < state.sr.turboPads.length; i += 1) {
            const p = state.sr.turboPads[i];
            const m = new T.Mesh(padGeo, padMat);
            m.position.set(p.lane * 2.8, 0.05, -p.dist);
            scene.add(m);
            turboPadMeshes.push(m);
        }

        // 2 Timed Baton Handoff Zones (90m & 180m) with Waiting Relay Teammates
        handoffMeshes = [];
        for (let i = 0; i < state.sr.handoffs.length; i += 1) {
            const hz = state.sr.handoffs[i].z;
            const zoneStrip = new T.Mesh(
                trackGeo(new T.BoxGeometry(10.8, 0.06, 5.5)),
                trackMat(new T.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0284C7, emissiveIntensity: 0.7 }))
            );
            zoneStrip.position.set(0, 0.04, -hz + 1.5);
            const teammate = buildStylizedAthlete(T, 0x0284C7, 0xF1C29B, trackGeo, trackMat);
            teammate.position.set(3.5, 0, -hz);
            scene.add(zoneStrip, teammate);
            handoffMeshes.push({ zoneStrip, teammate });
        }

        // 3 Competitive Rival Lane Runners
        rivalRunnerMeshes = [];
        const rivalColors = [0x0EA5E9, 0x10B981, 0xEC4899];
        for (let i = 0; i < state.sr.rivals.length; i += 1) {
            const rv = state.sr.rivals[i];
            const rm = buildStylizedAthlete(T, rivalColors[i % rivalColors.length], 0xE5B489, trackGeo, trackMat);
            rm.position.set(rv.x, 0, 0);
            rm.rotation.y = Math.PI;
            scene.add(rm);
            rivalRunnerMeshes.push(rm);
        }

        // Finish Gate Arch at 270m
        finishGateMesh = new T.Mesh(
            trackGeo(new T.BoxGeometry(11.4, 0.78, 0.52)),
            trackMat(new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xEA580C, emissiveIntensity: 0.65 }))
        );
        finishGateMesh.position.set(0, 3.8, -state.sr.totalDistance);
        scene.add(finishGateMesh);

        // Sprinter Avatar (carries custom avatar look!)
        playerMesh = buildCustomPlayerAthlete(T, playerAvatarConfig, trackGeo, trackMat, trackedAvatarNodes, playerDisplayName);
        playerMesh.position.set(0, 0, 0);
        playerMesh.rotation.y = Math.PI;
        scene.add(playerMesh);
    }

    function sc_addSafe(sc, obj) {
        if (sc && obj && typeof sc.add === 'function') sc.add(obj);
    }

    function stepSkillCooldowns(dt) {
        const sk = state.skills;
        if (!sk) return;
        for (const key of ['s1', 's2', 'ulti']) {
            const slot = sk[key];
            if (!slot) continue;
            if (slot.cooldown > 0) {
                slot.cooldown = Math.max(0, slot.cooldown - dt);
            }
            slot.ready = slot.cooldown <= 0.001;
        }
        if (sk.ulti && sk.ulti.telegraphTimer > 0) {
            sk.ulti.telegraphTimer = Math.max(0, sk.ulti.telegraphTimer - dt);
        }
        if (sk.activeTrailTimer > 0) {
            sk.activeTrailTimer = Math.max(0, sk.activeTrailTimer - dt);
        }
    }

    function accelerateUltiCharge(bonusSec = null) {
        const u = state.skills && state.skills.ulti;
        if (!u || u.cooldown <= 0) return;
        const delta = Number.isFinite(Number(bonusSec)) ? Number(bonusSec) : (u.chargePerHitSec || 2.5);
        u.cooldown = Math.max(0, u.cooldown - delta);
        u.ready = u.cooldown <= 0.001;
    }

    function consumeSkillSlot(slotName) {
        const clean = (slotName === 's2' || slotName === 'ulti') ? slotName : 's1';
        const slot = state.skills && state.skills[clean];
        if (!slot) return { ok: true, slot: 's1', cooldownRemaining: 0 };
        if (slot.cooldown > 0.001) {
            return { ok: false, slot: clean, cooldownRemaining: Math.round(slot.cooldown * 10) / 10 };
        }
        slot.cooldown = slot.maxCooldown || 0;
        slot.ready = slot.cooldown <= 0.001;
        if (clean === 'ulti') {
            slot.telegraphTimer = slot.telegraphSec || 0.35;
            state.skills.activeTrailSlot = 'ulti';
            state.skills.activeTrailTimer = 1.45;
        } else if (clean === 's2') {
            state.skills.activeTrailSlot = 's2';
            state.skills.activeTrailTimer = 0.95;
        } else {
            state.skills.activeTrailSlot = 's1';
        }
        return { ok: true, slot: clean, cooldownRemaining: slot.cooldown };
    }

    function updateBallTrailAndTelegraph(dt) {
        const sk = state.skills;
        // Telegraph glow ring around active player or ball during Ulti window
        if (telegraphRingMesh) {
            const teleOn = Boolean(sk && sk.ulti && sk.ulti.telegraphTimer > 0);
            telegraphRingMesh.visible = teleOn;
            if (teleOn && ballMesh) {
                telegraphRingMesh.position.set(ballMesh.position.x, Math.max(0.12, ballMesh.position.y * 0.25), ballMesh.position.z);
                const pulse = 1.0 + Math.sin(state.elapsedMs * 0.04) * 0.28;
                telegraphRingMesh.scale.set(pulse, pulse, 1);
            }
        }
        // Pre-allocated 6-node glowing trail ribbon (zero per-frame allocations)
        if (!ballTrailMeshes || ballTrailMeshes.length === 0) return;
        const trailActive = Boolean(sk && sk.activeTrailTimer > 0 && (ballMesh || playerMesh));
        if (trailActive) {
            ballTrailTimer += dt;
            if (ballTrailTimer >= 0.045) {
                ballTrailTimer = 0;
                const src = ballMesh || playerMesh;
                const node = ballTrailMeshes[ballTrailRingIdx % ballTrailMeshes.length];
                ballTrailRingIdx = (ballTrailRingIdx + 1) % ballTrailMeshes.length;
                if (node && node.mesh && src) {
                    node.mesh.visible = true;
                    node.mesh.position.set(src.position.x, Math.max(0.2, src.position.y), src.position.z);
                    node.life = 0.34;
                    if (node.mesh.material && node.mesh.material.color && typeof node.mesh.material.color.setHex === 'function') {
                        node.mesh.material.color.setHex(sk.activeTrailSlot === 'ulti' ? 0xFACC15 : 0x38BDF8);
                    }
                }
            }
        }
        for (let i = 0; i < ballTrailMeshes.length; i += 1) {
            const node = ballTrailMeshes[i];
            if (!node || node.life <= 0) continue;
            node.life -= dt;
            if (node.life <= 0) {
                node.mesh.visible = false;
            } else {
                const sc = Math.max(0.25, node.life / 0.34);
                node.mesh.scale.set(sc, sc, sc);
            }
        }
    }

    function launchPenaltyKick(aimOverride = null, powerOverride = null, opts = {}) {
        const pk = state.pk;
        const isRemote = Boolean(opts && opts.remote);
        if (!isRemote && state.showdown.active && (!state.showdown.isMyTurn || state.showdown.awaitingServerTurn || state.showdown.status !== 'playing')) {
            return;
        }
        if (pk.phase !== 'aiming' || state.completed) return;
        const reqSkill = (opts && opts.skillSlot) || pk.selectedSkill || 's1';
        let usedSkill = 's1';
        if (!isRemote && reqSkill !== 's1') {
            const res = consumeSkillSlot(reqSkill);
            usedSkill = res.ok ? res.slot : 's1';
        } else {
            usedSkill = reqSkill;
        }
        pk.selectedSkill = usedSkill;
        if (Number.isFinite(aimOverride)) pk.aimX = Math.max(-2.85, Math.min(2.85, aimOverride));
        if (Number.isFinite(powerOverride)) pk.power = Math.max(0.28, Math.min(1.14, powerOverride));

        // Green sweet-spot: 0.60..0.86 | Red overcharge: > 0.94 | Weak: < 0.45
        pk.sweetSpotHit = pk.power >= 0.60 && pk.power <= 0.86;
        pk.overcharged = pk.power > 0.94 && usedSkill !== 'ulti';
        pk.keeperParried = false;

        // Track aim bias for Adaptive Goalkeeper AI
        if (!isRemote) {
            const zone = pk.aimX < -0.75 ? 'left' : (pk.aimX > 0.75 ? 'right' : 'center');
            pk.keeperBiasHistory.push(zone);
            if (pk.keeperBiasHistory.length > 6) pk.keeperBiasHistory.shift();
        }

        pk.phase = 'flight';
        pk.phaseTimer = 0;
        pk.remoteFlight = isRemote;
        if (!state.showdown.active) {
            pk.kicksTaken += 1;
        }
        const skillSpeedMult = usedSkill === 'ulti' ? 1.24 : (usedSkill === 's2' ? 0.96 : 1.0);
        const speedZ = -(14.8 + Math.min(1.12, pk.power) * 8.2) * skillSpeedMult;
        const flightTime = 12.2 / Math.abs(speedZ);

        // Finesse Curve (s2) applies genuine smooth lateralCurve bending around keeper
        const lateralCurve = usedSkill === 's2'
            ? (pk.aimX >= 0 ? -3.4 : 3.4)
            : (usedSkill === 'ulti' ? -pk.aimX * 0.45 : -pk.aimX * 0.16);
        pk.lateralCurve = lateralCurve;
        pk.ballCurveX = lateralCurve;

        // Red overcharge risks sailing over crossbar or clipping post/wide
        const overchargeLoft = pk.overcharged ? ((pk.power - 0.94) * 11.5) : 0;
        const overchargeSpray = pk.overcharged ? ((pk.kicksTaken % 2 === 0 ? 1 : -1) * (pk.power - 0.92) * 3.8) : 0;
        const targetAimX = pk.aimX + overchargeSpray;
        // Compensate initial vx partially for curve so Finesse bends INTO the corner
        pk.ballVx = (targetAimX - 0.5 * lateralCurve * flightTime * flightTime) / flightTime;
        pk.ballVy = (usedSkill === 'ulti' ? 3.55 : 2.35) + Math.min(1.1, pk.power) * 2.55 + overchargeLoft;
        pk.ballVz = speedZ;

        // Adaptive Goalkeeper AI: tracks player's repeated corner habits & dives realistically
        const kickIdx = state.showdown.active ? (state.showdown.turnIndex + 1) : pk.kicksTaken;
        let habitShift = 0;
        if (!isRemote && pk.keeperBiasHistory.length >= 2) {
            let leftCnt = 0;
            let rightCnt = 0;
            for (let i = 0; i < pk.keeperBiasHistory.length; i += 1) {
                if (pk.keeperBiasHistory[i] === 'left') leftCnt += 1;
                else if (pk.keeperBiasHistory[i] === 'right') rightCnt += 1;
            }
            if (leftCnt >= 2 && leftCnt > rightCnt) habitShift = -1.15;
            else if (rightCnt >= 2 && rightCnt > leftCnt) habitShift = 1.15;
        }
        const keeperSkill = 0.62 + Math.min(0.28, (kickIdx % 10) * 0.04);
        const readWeight = pk.power < 0.48 ? 0.92 : (usedSkill === 'ulti' ? 0.52 : (usedSkill === 's2' ? 0.58 : 0.72));
        const missOffset = (kickIdx % 2 === 0 ? 1 : -1) * (1.05 - keeperSkill * 0.45);
        pk.keeperTargetX = Math.max(-2.7, Math.min(2.7, pk.aimX * readWeight + habitShift * 0.55 + missOffset));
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
                if (state.input.left) pk.aimX = Math.max(-2.8, pk.aimX - dt * 4.5);
                if (state.input.right) pk.aimX = Math.min(2.8, pk.aimX + dt * 4.5);
                // Subtle dynamic reticle drift keeps penalty aiming tense & skill-based
                pk.aimDriftPhase += dt * 1.95;
                if (!state.input.left && !state.input.right) {
                    pk.aimX = Math.max(-2.75, Math.min(2.75, pk.aimX + Math.cos(pk.aimDriftPhase) * dt * 0.85));
                }
            }
            pk.powerPhase += dt * 3.45;
            // Oscillates 0.28..1.14 (Green Sweet-Spot 0.60..0.86, Red Overcharge > 0.94)
            pk.power = 0.28 + (Math.sin(pk.powerPhase) * 0.5 + 0.5) * 0.86;
            pk.keeperX += pk.keeperDir * dt * 2.85;
            if (pk.keeperX > 2.25) { pk.keeperX = 2.25; pk.keeperDir = -1; }
            if (pk.keeperX < -2.25) { pk.keeperX = -2.25; pk.keeperDir = 1; }
            pk.keeperDiveTilt += (0 - pk.keeperDiveTilt) * Math.min(1, dt * 8);

            if (state.input.actionQueued && (!sd.active || (sd.isMyTurn && !sd.awaitingServerTurn && sd.status === 'playing'))) {
                launchPenaltyKick(null, null, { skillSlot: state.input.skillSlot || pk.selectedSkill || 's1' });
            }
            if (sd.active) {
                if (sd.status === 'finished') {
                    const winText = sd.winnerTeam === 'tie' ? '🤝 Draw!' : (sd.winnerTeam === 'sun' ? '☀️ Team Sun Wins!' : '🌊 Team Wave Wins!');
                    state.statusPrompt = `⚔️ 3v3 Final: Sun ${sd.teamScores.sun} – ${sd.teamScores.wave} Wave · ${winText}`;
                } else if (sd.isMyTurn) {
                    const secLeft = sd.turnDeadlineAt ? Math.max(0, Math.ceil((sd.turnDeadlineAt - Date.now()) / 1000)) : 12;
                    state.statusPrompt = `🎯 Your Turn — ${secLeft}s · Time the Green Sweet-Spot!`;
                } else {
                    const teamTag = sd.activeTeam === 'wave' ? 'Team Wave' : 'Team Sun';
                    state.statusPrompt = `📣 Watching ${sd.activeDisplayName || 'Teammate'} (${teamTag}) · Tap 📣 to cheer!`;
                }
            } else {
                const sdTag = pk.suddenDeath ? '⚡ SUDDEN DEATH' : `Kick ${pk.kicksTaken + 1}/${pk.kicksTotal}`;
                const zoneHint = pk.power > 0.94 ? '🔴 Overcharge!' : (pk.power >= 0.60 && pk.power <= 0.86 ? '🟢 SWEET-SPOT!' : '🟡 Building...');
                state.statusPrompt = `${sdTag} · ${zoneHint} · Aim & Strike!`;
            }
        } else if (pk.phase === 'flight') {
            pk.phaseTimer += dt;
            pk.ballVx += pk.ballCurveX * dt;
            pk.ballVy -= 6.8 * dt;
            pk.ballX += pk.ballVx * dt;
            pk.ballY = Math.max(0.24, pk.ballY + pk.ballVy * dt);
            pk.ballZ += pk.ballVz * dt;

            // Keeper dives realistically toward anticipated corner
            pk.keeperX += (pk.keeperTargetX - pk.keeperX) * Math.min(1, dt * 6.4);
            pk.keeperDiveTilt = Math.max(-0.92, Math.min(0.92, (pk.keeperX - pk.keeperTargetX) * 0.48));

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
                    const overCrossbar = pk.ballY > 2.68;
                    const clippedPost = !inWidth && Math.abs(pk.ballX) <= 3.35 && pk.ballY <= 2.85;
                    const distToKeeper = Math.abs(pk.ballX - pk.keeperX);
                    const weakCaught = pk.power < 0.45 && distToKeeper <= 1.35 && pk.ballY <= 2.05;
                    const directSave = distToKeeper <= 0.85 && pk.ballY <= 1.92;
                    const gloveParry = !directSave && distToKeeper <= 1.08 && pk.ballY <= 2.1 && pk.power < 0.88 && pk.selectedSkill !== 'ulti';
                    const saved = Boolean(weakCaught || directSave || gloveParry);
                    const scored = Boolean(inWidth && !overCrossbar && !saved);
                    let pts = 0;
                    let quality = saved ? (gloveParry ? 'parry' : 'save') : (overCrossbar ? 'crossbar' : (clippedPost ? 'post' : 'miss'));
                    if (scored) {
                        pk.goalsScored += 1;
                        pk.kickHistory.push('goal');
                        state.streak += 1;
                        state.maxStreak = Math.max(state.maxStreak, state.streak);
                        accelerateUltiCharge(3.0);
                        const isTopBin = Math.abs(pk.ballX) >= 1.75 && pk.ballY >= 1.4;
                        const isCorner = Math.abs(pk.ballX) >= 1.6;
                        const basePts = pk.selectedSkill === 'ulti' ? 24 : (isTopBin ? 22 : (pk.selectedSkill === 's2' ? 19 : (isCorner ? 16 : 12)));
                        const sweetBonus = pk.sweetSpotHit ? 4 : 0;
                        const streakBonus = state.streak >= 2 ? 3 : 0;
                        pts = Math.min(25, basePts + sweetBonus + streakBonus);
                        quality = pk.selectedSkill === 'ulti' ? 'rocket' : (pk.selectedSkill === 's2' ? 'finesse' : (isTopBin ? 'top_bin' : (isCorner ? 'corner' : 'goal')));
                        state.score = Math.min(sportMeta.maxScore, state.score + pts);
                        const tag = pk.selectedSkill === 'ulti'
                            ? `🚀 TOP-BINS ROCKET! +${pts}`
                            : (pk.selectedSkill === 's2' ? `🌀 FINESSE CURVE GOAL! +${pts}` : (isTopBin ? `🔥 TOP BIN! +${pts}` : `⚽ GOAL! +${pts}`));
                        setFeedback(tag, 1.3);
                        triggerSparkleBurst(pk.ballX, pk.ballY, -6.0);
                        triggerSidelineCheer(selfTeam);
                        triggerControlFeedback('interact', audioEnabled);
                    } else {
                        state.streak = 0;
                        pk.kickHistory.push(saved ? 'saved' : 'missed');
                        if (gloveParry) {
                            pk.keeperParried = true;
                            pk.ballVx = (pk.ballX >= pk.keeperX ? 1 : -1) * 4.5;
                            pk.ballVz = 4.2;
                            setFeedback('🧤 Parried off the Keeper’s gloves!', 1.3);
                        } else if (saved) {
                            setFeedback(weakCaught ? '🧤 Weak strike — easily caught!' : '🧤 Diving Save by the Keeper!', 1.3);
                        } else if (overCrossbar) {
                            setFeedback('💥 Overcharged — sailed over the crossbar!', 1.3);
                        } else if (clippedPost) {
                            setFeedback('💥 Off the post and out!', 1.3);
                        } else {
                            setFeedback('💨 Pulled wide of the post!', 1.2);
                        }
                    }
                    // Simulate rival team's shootout kick in 5-Kick Shootout mode
                    if (!sd.active && pk.shootoutMode) {
                        const oppScores = ((pk.kicksTaken + pk.goalsScored) % 4) !== 0;
                        if (oppScores) pk.opponentGoals += 1;
                    }
                    if (sd.active && sd.isMyTurn && typeof options.onShowdownTurnShot === 'function') {
                        sd.awaitingServerTurn = true;
                        options.onShowdownTurnShot({
                            scored,
                            points: pts,
                            quality,
                            aimX: pk.aimX,
                            power: Math.min(1.0, pk.power)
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
                    if (pk.shootoutMode && pk.goalsScored === pk.opponentGoals && pk.kicksTotal < 10) {
                        // Tied after 5 kicks -> Sudden Death!
                        pk.suddenDeath = true;
                        pk.kicksTotal += 1;
                        setFeedback('⚡ TIED! SUDDEN DEATH KICK!', 1.5);
                    } else {
                        finishMatch();
                        return;
                    }
                }
                pk.phase = 'aiming';
                pk.ballX = 0;
                pk.ballY = 0.26;
                pk.ballZ = 6.2;
                pk.ballVx = 0;
                pk.ballVy = 0;
                pk.ballVz = 0;
                pk.aimX = 0;
                pk.selectedSkill = 's1';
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
            aimArrowMesh.position.set(pk.aimX, 0.7 + Math.min(1.1, pk.power) * 1.65, -6.05);
            if (aimArrowMesh.material && aimArrowMesh.material.color && typeof aimArrowMesh.material.color.setHex === 'function') {
                aimArrowMesh.material.color.setHex(pk.power > 0.94 ? 0xEF4444 : (pk.power >= 0.60 && pk.power <= 0.86 ? 0x22C55E : 0xF97316));
            }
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
        const speedScale = Math.max(0.6, Math.min(1.6, Number(msg.speedScale) || 1.0));
        const spin = Math.max(-2.5, Math.min(2.5, Number(msg.spin) || 0));
        const skillSlot = (msg.skillSlot === 's2' || msg.skillSlot === 'ulti') ? msg.skillSlot : 's1';
        const durSec = Math.max(0.32, Math.min(3.0, ((Number(msg.durationMs) || 1050) / 1000) / Math.max(0.75, Math.min(1.35, speedScale))));
        if (skillSlot === 'ulti') {
            state.skills.activeTrailSlot = 'ulti';
            state.skills.activeTrailTimer = Math.max(durSec, 1.1);
            if (state.skills.ulti) state.skills.ulti.telegraphTimer = 0.35;
        } else if (skillSlot === 's2') {
            state.skills.activeTrailSlot = 's2';
            state.skills.activeTrailTimer = 0.85;
        }
        if (sportSlug === 'pickleball') {
            const pb = state.pb;
            if (msg.shotId && pb.activeShotId === msg.shotId) return;
            pb.activeShotId = String(msg.shotId || '');
            pb.startX = Number.isFinite(Number(msg.fromX)) ? Number(msg.fromX) : pb.ballX;
            pb.startZ = Number.isFinite(Number(msg.fromZ)) ? Number(msg.fromZ) : pb.ballZ;
            pb.targetX = Number.isFinite(Number(msg.targetX)) ? Number(msg.targetX) : 0;
            pb.targetZ = Number.isFinite(Number(msg.targetZ)) ? Number(msg.targetZ) : (selfTeam === 'sun' ? 4.2 : -4.2);
            pb.peakY = Math.max(1.2, Math.min(6.5, Number(msg.arcHeight) || 2.8));
            pb.spin = spin;
            pb.speedScale = speedScale;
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
            bt.spin = spin;
            bt.speedScale = speedScale;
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
            vr.spin = spin;
            vr.speedScale = speedScale;
            vr.flightDur = durSec;
            vr.flightT = 0;
            const headedToMySide = selfTeam === 'sun' ? vr.targetZ > 0 : vr.targetZ < 0;
            vr.direction = headedToMySide ? 'to_player' : 'to_partner';
            if (headedToMySide) {
                vr.sideTouches = 0;
                vr.lastTouchActor = null;
                vr.setSynergyActive = false;
            }
            const tc = Math.max(1, Math.min(3, Number(msg.touchCount) || 1));
            vr.touchCount = tc;
            vr.touchLabel = tc === 1 ? 'Receive' : (tc === 2 ? 'Set' : 'Spike');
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

    function resetPickleballServe(toPlayer = true, nextServer = null) {
        const pb = state.pb;
        const mySign = (liveMultiMode && selfTeam === 'wave') ? -1 : 1;
        pb.flightT = 0;
        pb.ballBounced = false;
        pb.serveBounceDone = false;
        pb.returnBounceDone = false;
        pb.spin = 0;
        pb.speedScale = 1.0;
        pb.flightDur = 1.32;
        pb.peakY = 2.8;
        pb.activeShotId = '';
        if (nextServer === 'player' || nextServer === 'opponent') {
            pb.servingSide = nextServer;
        }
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
        const spinArcX = Math.sin(clampedT * Math.PI) * (pb.spin || 0) * 0.45;
        pb.ballX = pb.startX + (pb.targetX - pb.startX) * clampedT + spinArcX;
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
                    if (!pb.serveBounceDone) pb.serveBounceDone = true;
                    else if (!pb.returnBounceDone) pb.returnBounceDone = true;
                    const botDist = Math.hypot(pb.opponentX - pb.targetX, pb.opponentZ - pb.targetZ);
                    const ultiBonusMiss = pb.speedScale >= 1.35 && botDist > 1.15;
                    const botMisses = ultiBonusMiss || (pb.rallies >= 3 && (botDist > 1.75 || (pb.rallies % 5 === 4)));
                    if (botMisses) {
                        pb.playerScore += 1;
                        pb.servingSide = 'player';
                        state.score = Math.min(sportMeta.maxScore, state.score + 20);
                        setFeedback(`🏓 POINT! You ${pb.playerScore} – ${pb.opponentScore} Bot (+20)`, 1.3);
                        triggerSparkleBurst(pb.ballX, 1.0, pb.ballZ);
                        triggerControlFeedback('interact', audioEnabled);
                        if (isPickleballMatchWon(pb.playerScore, pb.opponentScore, pb.winPoints, pb.winCap) === 'player') {
                            state.score = Math.min(sportMeta.maxScore, state.score + 35);
                            finishMatch();
                            return;
                        }
                        resetPickleballServe(true, 'player');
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
                        pb.spin = 0;
                        pb.speedScale = 1.0;
                        pb.flightDur = Math.max(0.92, 1.35 - pb.rallies * 0.02);
                        pb.peakY = pb.targetZ <= 2.15 ? 2.15 : 2.95;
                    }
                }
            } else if (pb.flightT >= 1.08) {
                pb.flightT = 1.08;
            }
            pb.canHit = false;
            const srvTag = pb.servingSide === 'player' ? 'SRV: You' : 'SRV: Opp';
            const dbTag = (!pb.serveBounceDone || !pb.returnBounceDone) ? ' · 2-Bounce Active' : ' · Volley Open';
            state.statusPrompt = pb.inKitchen
                ? `⚠️ Kitchen Zone · ${pb.playerScore}–${pb.opponentScore} (${srvTag})`
                : `🏓 ${pb.playerScore}–${pb.opponentScore} · ${srvTag}${dbTag}`;
        } else {
            const distToTarget = Math.hypot(pb.playerX - pb.targetX, pb.playerZ - pb.targetZ);
            pb.canHit = t >= 0.45 && t <= 1.06 && distToTarget <= 2.45;

            if (state.input.actionQueued) {
                pb.swingAnimTimer = 0.24;
                maybeEmitLocalPos(pb.playerX, pb.playerZ, true);
                if (pb.canHit) {
                    const reqSlot = state.input.skillSlot || 's1';
                    // 1. Kitchen Fault Enforcement FIRST: volleying BEFORE bounce while standing in Kitchen!
                    if (pb.inKitchen && !pb.ballBounced) {
                        pb.kitchenFaults += 1;
                        pb.opponentScore += 1;
                        pb.servingSide = 'opponent';
                        state.streak = 0;
                        setFeedback('🚫 Kitchen Fault! Let it bounce inside the Kitchen!', 1.6);
                        if (liveMultiMode && typeof options.onLocalRallyPoint === 'function') {
                            options.onLocalRallyPoint({ scoringTeam: selfTeam === 'sun' ? 'wave' : 'sun', reason: 'kitchen_fault' });
                        }
                        if (!liveMultiMode && isPickleballMatchWon(pb.playerScore, pb.opponentScore, pb.winPoints, pb.winCap)) {
                            finishMatch();
                            return;
                        }
                        resetPickleballServe(true, 'opponent');
                    } else if ((!pb.serveBounceDone || !pb.returnBounceDone) && !pb.ballBounced) {
                        // 2. Official Double-Bounce Rule: serve & return MUST bounce once before any volley!
                        pb.doubleBounceFaults += 1;
                        pb.opponentScore += 1;
                        pb.servingSide = 'opponent';
                        state.streak = 0;
                        setFeedback('🚫 Double-Bounce Fault! Let it bounce first', 1.65);
                        if (liveMultiMode && typeof options.onLocalRallyPoint === 'function') {
                            options.onLocalRallyPoint({ scoringTeam: selfTeam === 'sun' ? 'wave' : 'sun', reason: 'double_bounce_fault' });
                        }
                        if (!liveMultiMode && isPickleballMatchWon(pb.playerScore, pb.opponentScore, pb.winPoints, pb.winCap)) {
                            finishMatch();
                            return;
                        }
                        resetPickleballServe(true, 'opponent');
                    } else {
                        let usedSlot = 's1';
                        if (reqSlot !== 's1') {
                            const useRes = consumeSkillSlot(reqSlot);
                            usedSlot = useRes.ok ? useRes.slot : 's1';
                        }
                        if (pb.ballBounced) {
                            if (!pb.serveBounceDone) pb.serveBounceDone = true;
                            else if (!pb.returnBounceDone) pb.returnBounceDone = true;
                        }
                        const isUlti = usedSlot === 'ulti';
                        const isCrossDink = usedSlot === 's2';
                        const isLob = !isUlti && !isCrossDink && state.input.shotKind === 'lob';
                        const isDink = isCrossDink || (pb.inKitchen && pb.ballBounced);
                        const isPerfect = distToTarget <= 1.25;
                        const pts = isUlti ? 22 : (isCrossDink ? 18 : (isDink ? 16 : (isPerfect ? 15 : 10)));
                        pb.rallies += 1;
                        state.streak += 1;
                        state.maxStreak = Math.max(state.maxStreak, state.streak);
                        state.score = Math.min(sportMeta.maxScore, state.score + pts);
                        if (!isUlti) accelerateUltiCharge(2.5);

                        const label = isUlti
                            ? `🔥 SPIN PUTAWAY! +${pts}`
                            : (isCrossDink
                                ? `↗️ Cross Dink into Kitchen! +${pts}`
                                : (isDink
                                    ? `🎯 Clean Kitchen Dink! +${pts}`
                                    : (isLob ? `🌈 High Coastal Lob! +${pts}` : (isPerfect ? `🔥 Crisp Drive! +${pts}` : `🏓 Nice Return! +${pts}`))));
                        setFeedback(label, 1.25);
                        triggerSparkleBurst(pb.ballX, Math.max(1.0, pb.ballY), pb.ballZ);
                        triggerControlFeedback(isUlti ? 'dash' : 'jump', audioEnabled);

                        const crossSign = pb.playerX >= 0 ? -1 : 1;
                        const targetX = isCrossDink
                            ? Math.max(-4.1, Math.min(4.1, crossSign * 3.35))
                            : Math.max(-4.1, Math.min(4.1, -pb.playerX * 0.72 + (isLob ? 0.6 : -0.6)));
                        const targetZ = (isDink ? -1.65 : (isLob ? -6.2 : (isUlti ? -5.8 : -4.8))) * mySign;
                        const arcHeight = isLob ? 4.6 : (isDink ? 1.85 : (isUlti ? 2.15 : 2.65));
                        const speedScale = isUlti ? 1.45 : (isCrossDink ? 0.9 : 1.0);
                        const spinVal = isUlti ? (crossSign * 1.85) : (isCrossDink ? (crossSign * 0.75) : 0.12);
                        const flightDur = (isLob ? 1.45 : (isDink ? 1.02 : (isUlti ? 0.88 : 1.08))) + (isUlti ? 0.12 : 0);
                        const shotId = `pb-${Date.now().toString(36)}-${pb.rallies}`;

                        pb.direction = 'to_opponent';
                        pb.startX = pb.ballX;
                        pb.startZ = pb.ballZ;
                        pb.targetX = targetX;
                        pb.targetZ = targetZ;
                        pb.peakY = arcHeight;
                        pb.spin = spinVal;
                        pb.speedScale = speedScale;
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
                                power: isUlti ? 1.25 : (isLob ? 0.75 : 0.95),
                                hitQuality: isUlti ? 'spin_putaway' : (isCrossDink ? 'cross_dink' : (isDink ? 'dink' : (isLob ? 'lob' : (isPerfect ? 'perfect' : 'drive')))),
                                touchCount: 1,
                                skillSlot: usedSlot,
                                spin: spinVal,
                                speedScale
                            });
                        }
                    }
                }
            } else if (pb.flightT >= 1.08) {
                pb.opponentScore += 1;
                pb.servingSide = 'opponent';
                state.streak = 0;
                setFeedback(`Missed return! Score ${pb.playerScore}–${pb.opponentScore}`, 1.2);
                if (liveMultiMode && typeof options.onLocalRallyPoint === 'function') {
                    options.onLocalRallyPoint({ scoringTeam: selfTeam === 'sun' ? 'wave' : 'sun', reason: 'miss' });
                }
                if (!liveMultiMode && isPickleballMatchWon(pb.playerScore, pb.opponentScore, pb.winPoints, pb.winCap)) {
                    finishMatch();
                    return;
                }
                resetPickleballServe(true, 'opponent');
            }

            const bounceHint = (!pb.serveBounceDone || !pb.returnBounceDone)
                ? (pb.ballBounced ? '✅ Bounced! Strike now!' : '⏳ Double-Bounce: let it bounce first!')
                : (pb.canHit ? `🔥 STRIKE! (${pb.playerScore}–${pb.opponentScore})` : `Move to ring · ${pb.playerScore}–${pb.opponentScore}`);
            state.statusPrompt = pb.inKitchen
                ? (pb.ballBounced
                    ? `🎯 Bounced! Tap Dink / Cross Dink!`
                    : `⚠️ IN KITCHEN — Let the ball bounce before swinging!`)
                : bounceHint;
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

    function triggerBeachTennisServeFault() {
        if (sportSlug !== 'beach-tennis' || state.completed) return null;
        const bt = state.bt;
        const faultRes = recordBeachTennisServeFault(bt.rules);
        if (faultRes.doubleFault) {
            if (bt.rules.servingSide === 'player') bt.opponentScore += 1;
            else bt.playerScore += 1;
            state.streak = 0;
            setFeedback(`🚫 ${faultRes.callout} (${faultRes.result.scoreboard})`, 1.5);
            if (liveMultiMode && typeof options.onLocalRallyPoint === 'function') {
                options.onLocalRallyPoint({ scoringTeam: selfTeam === 'sun' ? 'wave' : 'sun', reason: 'double_fault' });
            }
            if (!liveMultiMode && bt.rules.matchWinner) {
                finishMatch();
                return faultRes;
            }
            resetBeachTennisServe(true);
        } else if (faultRes.callout) {
            setFeedback(`⚠️ ${faultRes.callout}`, 1.35);
        }
        return faultRes;
    }

    function resetBeachTennisServe(toPlayer = true) {
        const bt = state.bt;
        const mySign = (liveMultiMode && selfTeam === 'wave') ? -1 : 1;
        bt.flightT = 0;
        bt.flightDur = 1.38;
        bt.peakY = 4.35;
        bt.spin = 0;
        bt.speedScale = 1.0;
        bt.activeShotId = '';
        const courtSideX = bt.rules && bt.rules.serviceCourt === 'ad' ? -2.2 : 2.2;
        if (toPlayer) {
            bt.direction = 'to_player';
            bt.startX = -courtSideX;
            bt.startZ = -5.2 * mySign;
            bt.targetX = Math.max(-4.3, Math.min(4.3, courtSideX * 0.85 + Math.sin(bt.rallies * 1.85) * 1.4));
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

        // Zero-bounce high-arc beach tennis trajectory over tall 1.8m net (+ topspin curve)
        bt.flightT += dt / bt.flightDur;
        const t = Math.max(0, Math.min(1.06, bt.flightT));
        const clampedT = Math.min(1, t);
        const spinShiftX = Math.sin(clampedT * Math.PI) * (bt.spin || 0) * 0.42;
        bt.ballX = bt.startX + (bt.targetX - bt.startX) * clampedT + spinShiftX;
        bt.ballZ = bt.startZ + (bt.targetZ - bt.startZ) * clampedT;
        bt.ballY = 0.24 + Math.sin(clampedT * Math.PI) * bt.peakY;

        const sbStr = formatBeachTennisScoreboard(bt.rules);
        const courtSideTag = bt.rules.serviceCourt === 'ad' ? 'Ad' : 'Deuce';

        if (bt.direction === 'to_opponent') {
            if (!liveMultiMode) {
                bt.opponentX += (bt.targetX - bt.opponentX) * Math.min(1, dt * 5.0);
                bt.opponentZ += (Math.max(-7.6, Math.min(-2.2, bt.targetZ)) - bt.opponentZ) * Math.min(1, dt * 5.0);
                if (bt.flightT >= 0.96) {
                    const outOfBounds = Math.abs(bt.targetX) > 5.1 || Math.abs(bt.targetZ) > 8.2;
                    bt.lastLineCall = outOfBounds ? 'OUT' : 'IN';
                    if (outOfBounds) {
                        bt.opponentScore += 1;
                        const ptRes = awardBeachTennisPoint(bt.rules, 'opponent');
                        state.streak = 0;
                        setFeedback(`🚩 OUT! ${ptRes.scoreboard}`, 1.35);
                        if (ptRes.matchWinner) {
                            finishMatch();
                            return;
                        }
                        resetBeachTennisServe(true);
                    } else {
                        const botDist = Math.hypot(bt.opponentX - bt.targetX, bt.opponentZ - bt.targetZ);
                        const ultiAce = bt.speedScale >= 1.35 && botDist > 1.15;
                        const botMisses = ultiAce || (bt.rallies >= 2 && (botDist > 1.75 || (bt.rallies % 4 === 3)));
                        if (botMisses) {
                            bt.playerScore += 1;
                            const ptRes = awardBeachTennisPoint(bt.rules, 'player');
                            state.score = Math.min(sportMeta.maxScore, state.score + (ptRes.gameWonBy === 'player' ? 35 : 20));
                            setFeedback(ptRes.gameWonBy === 'player'
                                ? `🏆 GAME YOU! ${ptRes.scoreboard} (+35)`
                                : `🎾 IN! Sand Point · ${ptRes.scoreboard} (+20)`, 1.4);
                            triggerSparkleBurst(bt.ballX, 1.4, bt.ballZ);
                            triggerControlFeedback('interact', audioEnabled);
                            if (ptRes.matchWinner === 'player') {
                                state.score = Math.min(sportMeta.maxScore, state.score + 40);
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
                            bt.spin = 0;
                            bt.speedScale = 1.0;
                            bt.flightDur = Math.max(0.95, 1.38 - bt.rallies * 0.02);
                            bt.peakY = 4.2 + (bt.rallies % 2) * 0.55;
                        }
                    }
                }
            } else if (bt.flightT >= 1.04) {
                bt.flightT = 1.04;
            }
            bt.canHit = false;
            state.statusPrompt = `🎾 ${sbStr} · ${courtSideTag} Court · Zero-Bounce Sand`;
        } else {
            const distToTarget = Math.hypot(bt.playerX - bt.targetX, bt.playerZ - bt.targetZ);
            bt.canHit = t >= 0.48 && t <= 1.0 && distToTarget <= 2.55;

            if (state.input.actionQueued) {
                bt.swingAnimTimer = 0.28;
                maybeEmitLocalPos(bt.playerX, bt.playerZ, true);
                if (bt.canHit) {
                    const reqSlot = state.input.skillSlot || 's1';
                    let usedSlot = 's1';
                    if (reqSlot !== 's1') {
                        const useRes = consumeSkillSlot(reqSlot);
                        usedSlot = useRes.ok ? useRes.slot : 's1';
                    }
                    const isUlti = usedSlot === 'ulti';
                    const isDropLob = usedSlot === 's2';
                    const isLob = !isUlti && (state.input.shotKind === 'lob' || (isDropLob && Math.abs(bt.playerZ) > 5.0));
                    const isDrop = isDropLob && !isLob;
                    const isSandAce = isUlti || (!isLob && !isDrop && t >= 0.56 && t <= 0.88 && distToTarget <= 1.4);
                    const pts = isUlti ? 24 : (isSandAce ? 20 : (isDropLob ? 16 : 15));
                    bt.rallies += 1;
                    if (isSandAce) bt.sandAces += 1;
                    state.streak += 1;
                    state.maxStreak = Math.max(state.maxStreak, state.streak);
                    state.score = Math.min(sportMeta.maxScore, state.score + pts);
                    if (!isUlti) accelerateUltiCharge(2.5);

                    const label = isUlti
                        ? `⚡ SPIN ACE SMASH! +${pts}`
                        : (isDrop
                            ? `🎯 Angled Drop Shot! +${pts}`
                            : (isLob
                                ? `🌈 Topspin Lob! +${pts}`
                                : (isSandAce ? `⚡ Sand Ace! +${pts}` : `🎾 Crisp Drive! +${pts}`)));
                    setFeedback(label, 1.25);
                    triggerSparkleBurst(bt.ballX, Math.max(1.5, bt.ballY), bt.ballZ);
                    triggerControlFeedback(isUlti ? 'dash' : 'jump', audioEnabled);

                    const crossSign = bt.playerX >= 0 ? -1 : 1;
                    const targetX = isDrop
                        ? Math.max(-4.6, Math.min(4.6, crossSign * 3.85))
                        : Math.max(-4.6, Math.min(4.6, -bt.playerX * 0.78 + (isLob ? 0.85 : -0.85)));
                    const targetZ = (isDrop ? -2.45 : (isLob ? -7.2 : (isUlti ? -6.2 : (isSandAce ? -5.8 : -4.9)))) * mySign;
                    const arcHeight = isLob ? 6.2 : (isDrop ? 2.85 : (isUlti ? 3.2 : (isSandAce ? 3.55 : 4.25)));
                    const speedScale = isUlti ? 1.48 : (isDrop ? 0.88 : (isLob ? 0.92 : 1.04));
                    const spinVal = isUlti ? (crossSign * 1.9) : (isDropLob ? (crossSign * 0.85) : 0.15);
                    const flightDur = isLob ? 1.52 : (isDrop ? 1.06 : (isUlti ? 0.86 : (isSandAce ? 0.94 : 1.12)));
                    const shotId = `bt-${Date.now().toString(36)}-${bt.rallies}`;
                    bt.lastLineCall = (Math.abs(targetX) <= 5.1 && Math.abs(targetZ) <= 8.2) ? 'IN' : 'OUT';

                    bt.direction = 'to_opponent';
                    bt.startX = bt.ballX;
                    bt.startZ = bt.ballZ;
                    bt.targetX = targetX;
                    bt.targetZ = targetZ;
                    bt.peakY = arcHeight;
                    bt.spin = spinVal;
                    bt.speedScale = speedScale;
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
                            power: isUlti ? 1.3 : (isSandAce ? 1.15 : (isLob ? 0.78 : 0.95)),
                            hitQuality: isUlti ? 'spin_ace' : (isDrop ? 'drop' : (isLob ? 'lob' : (isSandAce ? 'sand_ace' : 'drive'))),
                            touchCount: 1,
                            skillSlot: usedSlot,
                            spin: spinVal,
                            speedScale
                        });
                    }
                }
            } else if (bt.flightT >= 1.02) {
                // Authentic Beach Tennis zero-bounce sand rule -> ball hitting sand inside court scores immediately for hitter!
                const landedIn = Math.abs(bt.targetX) <= 5.1 && Math.abs(bt.targetZ) <= 8.2;
                bt.lastLineCall = landedIn ? 'IN' : 'OUT';
                if (landedIn) {
                    bt.opponentScore += 1;
                    const ptRes = awardBeachTennisPoint(bt.rules, 'opponent');
                    state.streak = 0;
                    setFeedback(`Sand hit IN! ${ptRes.scoreboard}`, 1.25);
                    if (liveMultiMode && typeof options.onLocalRallyPoint === 'function') {
                        options.onLocalRallyPoint({ scoringTeam: selfTeam === 'sun' ? 'wave' : 'sun', reason: 'miss' });
                    }
                    if (!liveMultiMode && ptRes.matchWinner) {
                        finishMatch();
                        return;
                    }
                } else {
                    bt.playerScore += 1;
                    const ptRes = awardBeachTennisPoint(bt.rules, 'player');
                    setFeedback(`🚩 Opponent OUT! ${ptRes.scoreboard}`, 1.25);
                    if (!liveMultiMode && ptRes.matchWinner) {
                        finishMatch();
                        return;
                    }
                }
                resetBeachTennisServe(true);
            }

            state.statusPrompt = bt.canHit
                ? `⚡ STRIKE BEFORE SAND! ${sbStr} (${courtSideTag})`
                : `Move to cyan ring · ${sbStr} (${courtSideTag})`;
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

    function resetVolleyServe(nextServer = null) {
        const vr = state.vr;
        const mySign = (liveMultiMode && selfTeam === 'wave') ? -1 : 1;
        if (nextServer === 'player' || nextServer === 'opponent') vr.servingSide = nextServer;
        vr.sideTouches = 0;
        vr.lastTouchActor = null;
        vr.setSynergyActive = false;
        vr.touchCount = 1;
        vr.touchLabel = 'Receive';
        vr.spin = 0;
        vr.speedScale = 1.0;
        vr.direction = 'to_partner';
        vr.startX = 0;
        vr.startZ = 3.5 * mySign;
        vr.targetX = 0;
        vr.targetZ = -4.5 * mySign;
        vr.flightT = 0;
        vr.flightDur = 1.25;
        vr.peakY = 4.4;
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
        const spinShiftX = Math.sin(t * Math.PI) * (vr.spin || 0) * 0.35;
        vr.ballX = vr.startX + (vr.targetX - vr.startX) * t + spinShiftX;
        vr.ballZ = vr.startZ + (vr.targetZ - vr.startZ) * t;
        vr.ballY = 0.36 + Math.sin(t * Math.PI) * vr.peakY;

        if (vr.direction === 'to_partner') {
            if (!liveMultiMode) {
                vr.partnerX += (vr.targetX - vr.partnerX) * Math.min(1, dt * 5.8);
                vr.partnerZ += (vr.targetZ - vr.partnerZ) * Math.min(1, dt * 5.8);
                if (vr.flightT >= 1) {
                    const outOfBounds = Math.abs(vr.targetX) > 5.0 || Math.abs(vr.targetZ) > 8.5;
                    const botDist = Math.hypot(vr.partnerX - vr.targetX, vr.partnerZ - vr.targetZ);
                    const spikeKill = !outOfBounds && (vr.speedScale >= 1.38 && botDist > 1.05);
                    const botMisses = spikeKill || (!outOfBounds && vr.rallies >= 3 && (botDist > 1.85 || (vr.rallies % 5 === 4)));
                    if (outOfBounds) {
                        vr.opponentScore += 1;
                        vr.servingSide = 'opponent';
                        state.streak = 0;
                        setFeedback(`🚩 OUT! Rally Score ${vr.playerScore}–${vr.opponentScore}`, 1.3);
                        if (isVolleyMatchWon(vr.playerScore, vr.opponentScore, vr.winPoints, vr.winCap)) {
                            finishMatch();
                            return;
                        }
                        resetVolleyServe('opponent');
                    } else if (botMisses) {
                        vr.playerScore += 1;
                        vr.servingSide = 'player';
                        state.score = Math.min(sportMeta.maxScore, state.score + (spikeKill ? 25 : 18));
                        setFeedback(spikeKill
                            ? `💥 SPIKE KILL! ${vr.playerScore}–${vr.opponentScore} (+25)`
                            : `🏐 RALLY POINT! ${vr.playerScore}–${vr.opponentScore} (+18)`, 1.3);
                        triggerSparkleBurst(vr.ballX, 1.4, vr.ballZ);
                        triggerControlFeedback('interact', audioEnabled);
                        if (isVolleyMatchWon(vr.playerScore, vr.opponentScore, vr.winPoints, vr.winCap) === 'player') {
                            state.score = Math.min(sportMeta.maxScore, state.score + 35);
                            finishMatch();
                            return;
                        }
                        resetVolleyServe('player');
                    } else {
                        // Opponent returns across net -> resets our side touches to 0!
                        vr.direction = 'to_player';
                        vr.sideTouches = 0;
                        vr.lastTouchActor = null;
                        vr.setSynergyActive = false;
                        vr.touchCount = 1;
                        vr.touchLabel = 'Receive';
                        vr.startX = vr.ballX;
                        vr.startZ = vr.ballZ;
                        const seed = (vr.rallies * 1.618 + state.elapsedMs * 0.001) % 1;
                        vr.targetX = (seed - 0.5) * 7.2;
                        vr.targetZ = 2.6 + ((vr.rallies % 3) * 1.45);
                        vr.flightT = 0;
                        vr.spin = 0;
                        vr.speedScale = 1.0;
                        vr.flightDur = Math.max(0.95, 1.55 - vr.rallies * 0.025);
                        vr.peakY = 4.2 + (vr.rallies % 2) * 0.5;
                    }
                }
            }
            vr.canHit = false;
            const srvTag = vr.servingSide === 'player' ? 'SRV: You' : 'SRV: Opp';
            state.statusPrompt = liveMultiMode
                ? `Live ${vr.modeLabel} · ${vr.touchLabel} (${vr.touchCount}/3) · Rally ${vr.rallies}`
                : `🏐 ${vr.playerScore}–${vr.opponentScore} (${srvTag}) · Rally ${vr.rallies}`;
        } else {
            const distToTarget = Math.hypot(vr.playerX - vr.targetX, vr.playerZ - vr.targetZ);
            const diveReach = (state.input.skillSlot === 's2' && state.skills.s2.ready) ? 3.35 : 2.35;
            vr.canHit = t >= 0.55 && t <= 1.0 && distToTarget <= diveReach;

            if (state.input.actionQueued && vr.canHit) {
                const reqSlot = state.input.skillSlot || 's1';
                // Enforce 4-Hit Fault (max 3 touches per side: 1 Receive -> 2 Set -> 3 Spike)
                const nextSideTouch = vr.sideTouches + 1;
                if (nextSideTouch > 3) {
                    vr.fourHitFaults += 1;
                    vr.opponentScore += 1;
                    vr.servingSide = 'opponent';
                    state.streak = 0;
                    setFeedback('🚫 4-Hit Fault! Max 3 touches per side!', 1.55);
                    if (liveMultiMode && typeof options.onLocalRallyPoint === 'function') {
                        options.onLocalRallyPoint({ scoringTeam: selfTeam === 'sun' ? 'wave' : 'sun', reason: 'four_hit_fault' });
                    }
                    if (!liveMultiMode && isVolleyMatchWon(vr.playerScore, vr.opponentScore, vr.winPoints, vr.winCap)) {
                        finishMatch();
                        return;
                    }
                    resetVolleyServe('opponent');
                    return;
                }
                // Live multiplayer double-contact guard (same player cannot hit twice consecutively in same possession)
                if (liveMultiMode && vr.lastTouchActor === 'local' && vr.sideTouches >= 1 && remotePeers.size > 0) {
                    vr.doubleContactFaults += 1;
                    vr.opponentScore += 1;
                    state.streak = 0;
                    setFeedback('🚫 Double-Contact Fault! Let a teammate set!', 1.5);
                    if (typeof options.onLocalRallyPoint === 'function') {
                        options.onLocalRallyPoint({ scoringTeam: selfTeam === 'sun' ? 'wave' : 'sun', reason: 'double_contact' });
                    }
                    resetVolleyServe('opponent');
                    return;
                }

                let usedSlot = 's1';
                if (reqSlot !== 's1') {
                    const useRes = consumeSkillSlot(reqSlot);
                    usedSlot = useRes.ok ? useRes.slot : 's1';
                }

                vr.sideTouches = nextSideTouch;
                vr.lastTouchActor = 'local';
                vr.touchCount = nextSideTouch;
                vr.touchLabel = nextSideTouch === 1 ? 'Receive' : (nextSideTouch === 2 ? 'Set' : 'Spike');

                const isPerfect = t >= 0.78 && distToTarget <= 1.35;
                const isUlti = usedSlot === 'ulti';
                const isSetSkill = usedSlot === 's2';
                const isDiveSave = isSetSkill && distToTarget > 2.35;

                // High Set (Skill 2 on touch 1 or 2) lofts a precision self/team set on our side boosting next Jump Spike!
                if (isSetSkill && !isDiveSave && nextSideTouch <= 2) {
                    vr.setSynergyActive = true;
                    vr.rallies += 1;
                    const pts = 14;
                    state.score = Math.min(sportMeta.maxScore, state.score + pts);
                    accelerateUltiCharge(2.5);
                    setFeedback(`🙌 HIGH SET (${nextSideTouch}/3)! Chain Jump Spike for synergy! +${pts}`, 1.3);
                    triggerSparkleBurst(vr.ballX, Math.max(1.4, vr.ballY), vr.ballZ);
                    triggerControlFeedback('jump', audioEnabled);

                    vr.direction = 'to_player';
                    vr.startX = vr.ballX;
                    vr.startZ = vr.ballZ;
                    vr.targetX = Math.max(-3.6, Math.min(3.6, vr.playerX * 0.6));
                    vr.targetZ = (2.35) * mySign;
                    vr.peakY = 5.4;
                    vr.flightT = 0;
                    vr.flightDur = 1.15;
                    vr.spin = 0;
                    vr.speedScale = 0.9;
                } else {
                    // Send ball across the net!
                    const synergyBonus = isUlti && vr.setSynergyActive;
                    const pts = synergyBonus ? 26 : (isUlti ? 22 : (isDiveSave ? 18 : (isPerfect ? 15 : 10)));
                    vr.rallies += 1;
                    state.streak += 1;
                    state.maxStreak = Math.max(state.maxStreak, state.streak);
                    state.score = Math.min(sportMeta.maxScore, state.score + pts);
                    if (!isUlti) accelerateUltiCharge(2.5);

                    const hitLabel = synergyBonus
                        ? `💥 SET→SPIKE SYNERGY! +${pts}`
                        : (isUlti
                            ? `💥 JUMP SPIKE! +${pts}`
                            : (isDiveSave
                                ? `🤿 DIVE SAVE! +${pts}`
                                : (isPerfect ? `✨ PERFECT ${vr.touchLabel.toUpperCase()}! +${pts}` : `🏐 CLEAN ${vr.touchLabel.toUpperCase()}! +${pts}`)));
                    setFeedback(hitLabel, 1.2);
                    triggerSparkleBurst(vr.ballX, Math.max(1.4, vr.ballY), vr.ballZ);
                    triggerControlFeedback(isUlti ? 'dash' : 'jump', audioEnabled);

                    if (!liveMultiMode && state.score >= sportMeta.maxScore) {
                        finishMatch();
                        return;
                    }

                    const targetX = Math.max(-4.5, Math.min(4.5, -vr.ballX * 0.65));
                    const targetZ = (-4.4 - (vr.rallies % 3) * 0.85) * mySign;
                    const speedScale = synergyBonus ? 1.55 : (isUlti ? 1.42 : 1.0);
                    const spinVal = isUlti ? 1.6 : (isSetSkill ? 0.5 : 0.1);
                    const flightDur = Math.max(0.72, (isUlti ? 0.82 : 1.32 - vr.rallies * 0.02) / (synergyBonus ? 1.12 : 1.0));
                    const shotId = `vr-${Date.now().toString(36)}-${vr.rallies}`;

                    vr.direction = 'to_partner';
                    vr.startX = vr.ballX;
                    vr.startZ = vr.ballZ;
                    vr.targetX = targetX;
                    vr.targetZ = targetZ;
                    vr.peakY = isUlti ? 3.45 : 4.4;
                    vr.spin = spinVal;
                    vr.speedScale = speedScale;
                    vr.flightT = 0;
                    vr.flightDur = flightDur;
                    vr.activeShotId = shotId;
                    vr.setSynergyActive = false;

                    if (liveMultiMode && typeof options.onLocalShotArc === 'function') {
                        options.onLocalShotArc({
                            shotId,
                            fromX: vr.startX,
                            fromZ: vr.startZ,
                            targetX,
                            targetZ,
                            arcHeight: vr.peakY,
                            durationMs: Math.round(flightDur * 1000),
                            power: isUlti ? 1.35 : (nextSideTouch === 3 ? 1.1 : 0.85),
                            hitQuality: isUlti ? 'jump_spike' : (isDiveSave ? 'dive' : (nextSideTouch === 3 ? 'spike' : (nextSideTouch === 2 ? 'set' : 'bump'))),
                            touchCount: nextSideTouch,
                            skillSlot: usedSlot,
                            spin: spinVal,
                            speedScale
                        });
                    }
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
                    resetVolleyServe('opponent');
                } else {
                    vr.opponentScore += 1;
                    vr.lives = Math.max(0, vr.lives - 1);
                    vr.servingSide = 'opponent';
                    state.streak = 0;
                    setFeedback(`Sand drop! Rally Score ${vr.playerScore}–${vr.opponentScore}`, 1.25);
                    if (isVolleyMatchWon(vr.playerScore, vr.opponentScore, vr.winPoints, vr.winCap) || vr.lives <= 0) {
                        finishMatch();
                        return;
                    }
                    resetVolleyServe('opponent');
                }
            }
            const nextLabel = vr.sideTouches === 0 ? '1: Receive' : (vr.sideTouches === 1 ? '2: Set' : '3: Spike');
            state.statusPrompt = liveMultiMode
                ? (vr.canHit ? `🔥 STRIKE (${nextLabel})!` : `Live ${vr.modeLabel} · Move to ring · ${nextLabel}`)
                : (vr.canHit
                    ? `🔥 ${nextLabel} NOW! (${vr.playerScore}–${vr.opponentScore}${vr.setSynergyActive ? ' · ⚡ Set Boost!' : ''})`
                    : `Move into ring · ${vr.playerScore}–${vr.opponentScore} · ${nextLabel}`);
        }

        maybeEmitLocalPos(vr.playerX, vr.playerZ, false);
        updateRemotePeers(dt);

        const jumpLift = (state.skills.ulti.telegraphTimer > 0 && vr.direction === 'to_partner') ? 0.55 : 0;
        if (playerMesh) playerMesh.position.set(vr.playerX, jumpLift, vr.playerZ);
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

    function tapStrideRhythm() {
        if (sportSlug !== 'sprint-relay' || state.completed) return null;
        const sr = state.sr;
        // If inside a timed Baton Handoff zone, tapping grades the handoff!
        if (sr.handoffActive) {
            return attemptBatonHandoff();
        }
        const now = state.elapsedMs;
        const gap = now - sr.lastStrideTapMs;
        sr.lastStrideTapMs = now;
        if (gap < 160) {
            // Wild spamming drains stamina and hurts cadence!
            sr.stamina = Math.max(0, sr.stamina - 10);
            sr.cadence = Math.max(0.25, sr.cadence - 0.14);
            setFeedback('😓 Pacing too frantic — find a smooth rhythm!', 0.9);
            return { quality: 'spam', stamina: Math.round(sr.stamina), cadence: sr.cadence };
        }
        if (gap >= 220 && gap <= 620) {
            sr.cadence = Math.min(1.0, sr.cadence + 0.14);
            sr.stamina = Math.max(5, sr.stamina - 1.5);
            accelerateUltiCharge(0.8);
            return { quality: 'rhythm', stamina: Math.round(sr.stamina), cadence: sr.cadence };
        }
        sr.cadence = Math.min(0.85, sr.cadence + 0.06);
        return { quality: 'steady', stamina: Math.round(sr.stamina), cadence: sr.cadence };
    }

    function attemptBatonHandoff(cursorOverride = null) {
        if (sportSlug !== 'sprint-relay' || state.completed) return null;
        const sr = state.sr;
        const idx = sr.handoffIndex >= 0
            ? sr.handoffIndex
            : sr.handoffs.findIndex((h) => !h.done);
        if (idx < 0 || !sr.handoffs[idx] || sr.handoffs[idx].done) return null;
        const ho = sr.handoffs[idx];
        const cursor = Number.isFinite(Number(cursorOverride)) ? Number(cursorOverride) : sr.handoffCursor;
        const grade = gradeSprintBatonHandoff(cursor);
        ho.done = true;
        ho.grade = grade;
        sr.handoffsDone += 1;
        sr.handoffActive = false;
        sr.handoffIndex = -1;
        sr.lastHandoffGrade = grade;
        sr.leg = Math.min(3, sr.handoffsDone + 1);
        sr.splits.push(Math.round(state.elapsedMs));
        sr.stamina = Math.min(100, sr.stamina + (grade === 'perfect' ? 32 : (grade === 'good' ? 18 : 8)));

        if (grade === 'perfect') {
            sr.boostTimer = 2.6;
            state.score = Math.min(sportMeta.maxScore, state.score + 30);
            setFeedback(`🤝 PERFECT BATON PASS! +18% Surge! (+30)`, 1.5);
            triggerSparkleBurst(sr.laneX, 1.4, -sr.distance);
            triggerControlFeedback('interact', audioEnabled);
        } else if (grade === 'good') {
            sr.boostTimer = 1.25;
            state.score = Math.min(sportMeta.maxScore, state.score + 20);
            setFeedback(`🤝 Clean Baton Pass! Leg ${sr.leg}/3 (+20)`, 1.35);
            triggerControlFeedback('interact', audioEnabled);
        } else {
            sr.stumbleTimer = 0.85;
            state.score = Math.min(sportMeta.maxScore, state.score + 8);
            setFeedback(`⚠️ Late Baton Pass — recover stride!`, 1.35);
        }
        return { grade, handoffsDone: sr.handoffsDone, leg: sr.leg };
    }

    function stepSprintRelay(dt) {
        const sr = state.sr;
        if (sr.boostTimer > 0) sr.boostTimer = Math.max(0, sr.boostTimer - dt);
        if (sr.stumbleTimer > 0) sr.stumbleTimer = Math.max(0, sr.stumbleTimer - dt);

        // Periodic Coastal Gusts along the bay straight (Skill 3 Turbo Surge cuts cleanly through!)
        sr.coastalGustTimer += dt;
        sr.coastalGustActive = (sr.coastalGustTimer % 11.0) >= 8.2;

        // Recover stamina gradually when cruising smoothly; decay high cadence gently
        sr.stamina = Math.min(100, sr.stamina + dt * (sr.cadence > 0.82 ? 2.2 : 5.5));
        sr.cadence = Math.max(0.45, sr.cadence - dt * 0.08);

        if (state.input.actionQueued) {
            const reqSlot = state.input.skillSlot || 's2';
            if (sr.handoffActive && (reqSlot === 's1' || reqSlot === 's2')) {
                attemptBatonHandoff();
            } else if (reqSlot === 's1') {
                tapStrideRhythm();
            } else if (reqSlot === 'ulti') {
                const uRes = consumeSkillSlot('ulti');
                if (uRes.ok) {
                    sr.boostTimer = Math.max(sr.boostTimer, 2.8);
                    sr.stamina = Math.min(100, sr.stamina + 25);
                    setFeedback('⚡ TURBO SURGE! Cutting through coastal gusts!', 1.3);
                    triggerSparkleBurst(sr.laneX, 1.3, -sr.distance);
                    triggerControlFeedback('dash', audioEnabled);
                }
            } else if (sr.playerY <= 0.04) {
                consumeSkillSlot('s2');
                sr.playerVy = 11.6;
                triggerControlFeedback('jump', audioEnabled);
            }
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

        const baseSpeed = 8.6 + sr.cadence * 2.1;
        const staminaFactor = sr.stamina < 20 ? 0.78 : 1.0;
        const gustFactor = (sr.coastalGustActive && sr.boostTimer <= 0) ? 0.86 : 1.0;
        const boostMult = sr.boostTimer > 0 ? 1.24 : (sr.stumbleTimer > 0 ? 0.65 : 1.0);
        sr.speed = baseSpeed * staminaFactor * gustFactor * boostMult;
        sr.distance += sr.speed * dt;
        sr.leg = sr.distance >= 180 ? 3 : (sr.distance >= 90 ? 2 : 1);

        // Advance 3 competitive rival lane runners with varied pacing profiles
        let aheadCount = 0;
        for (let i = 0; i < sr.rivals.length; i += 1) {
            const rv = sr.rivals[i];
            const progress = Math.min(1, rv.dist / sr.totalDistance);
            let paceMult = 1.0;
            if (rv.style === 'fast_start') paceMult = progress < 0.45 ? 1.08 : 0.94;
            else if (rv.style === 'strong_finish') paceMult = progress > 0.6 ? 1.09 : 0.95;
            rv.dist = Math.min(sr.totalDistance, rv.dist + rv.baseSpeed * paceMult * dt);
            if (rv.dist > sr.distance) aheadCount += 1;
            if (rivalRunnerMeshes[i]) {
                rivalRunnerMeshes[i].position.set(rv.x, Math.abs(Math.sin(state.elapsedMs * 0.014 + i)) * 0.14, -rv.dist);
            }
        }
        sr.rank = aheadCount + 1;

        // Check hurdles
        for (let i = 0; i < sr.hurdles.length; i += 1) {
            const h = sr.hurdles[i];
            if (h.cleared || h.hit) continue;
            if (Math.abs(sr.distance - h.dist) <= 0.85) {
                if (sr.lane === h.lane) {
                    if (sr.playerY >= 0.72) {
                        h.cleared = true;
                        sr.hurdlesCleared += 1;
                        accelerateUltiCharge(2.0);
                        state.score = Math.min(sportMeta.maxScore, state.score + 12);
                        setFeedback('🏃 Clean Hurdle! +12', 0.9);
                    } else {
                        h.hit = true;
                        sr.stumbleTimer = 0.75;
                        sr.stamina = Math.max(0, sr.stamina - 8);
                        setFeedback('⚡ Clipped a hurdle — keep pushing!', 0.95);
                    }
                } else if (sr.distance > h.dist + 0.6) {
                    h.cleared = true;
                }
            }
        }

        // Check glowing speed-boost strips (restores stamina + speed surge)
        for (let i = 0; i < sr.turboPads.length; i += 1) {
            const pad = sr.turboPads[i];
            if (pad.used) continue;
            if (Math.abs(sr.distance - pad.dist) <= 1.25 && sr.lane === pad.lane) {
                pad.used = true;
                sr.boostTimer = 2.0;
                sr.stamina = Math.min(100, sr.stamina + 20);
                accelerateUltiCharge(1.5);
                state.score = Math.min(sportMeta.maxScore, state.score + 15);
                setFeedback('⚡ SPEED STRIP! +20 Stamina & Boost! (+15)', 1.1);
                triggerSparkleBurst(sr.laneX, 1.2, -sr.distance);
                triggerControlFeedback('dash', audioEnabled);
            }
        }

        // Timed Baton Handoff Zones at 90m (Leg 1->2) and 180m (Leg 2->3)
        let activeZoneIdx = -1;
        for (let i = 0; i < sr.handoffs.length; i += 1) {
            const ho = sr.handoffs[i];
            if (ho.done) continue;
            if (sr.distance >= ho.z - 8 && sr.distance <= ho.z + 2.5) {
                activeZoneIdx = i;
                break;
            }
            if (sr.distance > ho.z + 2.5) {
                sr.handoffIndex = i;
                attemptBatonHandoff(0.95); // Missed zone -> late handoff fallback (never softlocks!)
            }
        }
        if (activeZoneIdx >= 0) {
            sr.handoffActive = true;
            sr.handoffIndex = activeZoneIdx;
            sr.handoffCursor += sr.handoffDir * dt * 1.65;
            if (sr.handoffCursor >= 1) { sr.handoffCursor = 1; sr.handoffDir = -1; }
            if (sr.handoffCursor <= 0) { sr.handoffCursor = 0; sr.handoffDir = 1; }
        } else {
            sr.handoffActive = false;
            sr.handoffIndex = -1;
        }

        const rankOrdinal = sr.rank === 1 ? '1st' : (sr.rank === 2 ? '2nd' : (sr.rank === 3 ? '3rd' : '4th'));
        const gustStr = sr.coastalGustActive ? ' · 🌬️ Gust!' : '';
        state.statusPrompt = sr.handoffActive
            ? `🤝 BATON ZONE! Tap PASS in the Green Window! (Leg ${sr.leg}/3)`
            : `Leg ${sr.leg}/3 · ${Math.round(sr.distance)}m/${sr.totalDistance}m · ${rankOrdinal}/4${gustStr}`;

        if (playerMesh) {
            playerMesh.position.set(sr.laneX, sr.playerY, -sr.distance);
        }
        if (camera) {
            applyCameraFraming();
        }

        if (sr.distance >= sr.totalDistance) {
            sr.splits.push(Math.round(state.elapsedMs));
            const rankBonus = sr.rank === 1 ? 65 : (sr.rank === 2 ? 45 : (sr.rank === 3 ? 30 : 20));
            state.score = Math.min(sportMeta.maxScore, state.score + rankBonus);
            sr.photoFinishBanner = `📸 PHOTO FINISH — ${rankOrdinal} / 4 · ${formatSportTimeMs(state.elapsedMs)}`;
            setFeedback(sr.photoFinishBanner, 2.2);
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
                rallies: sportSlug === 'pickleball' ? state.pb.rallies : (sportSlug === 'beach-tennis' ? state.bt.rallies : state.vr.rallies),
                hurdlesCleared: state.sr.hurdlesCleared,
                handoffsDone: state.sr.handoffsDone,
                rank: state.sr.rank,
                photoFinishBanner: state.sr.photoFinishBanner || ''
            });
        }
    }

    function step(dtRaw = 0.016) {
        if (state.disposed || state.completed || paused) return;
        const dt = Math.min(0.05, Math.max(0.001, Number(dtRaw) || 0.016));
        state.elapsedMs += dt * 1000;

        stepSkillCooldowns(dt);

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
        state.input.skillSlot = 's1';

        updateBallTrailAndTelegraph(dt);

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
            skills: {
                s1: { cooldown: Math.round(state.skills.s1.cooldown * 10) / 10, maxCooldown: state.skills.s1.maxCooldown, ready: state.skills.s1.ready },
                s2: { cooldown: Math.round(state.skills.s2.cooldown * 10) / 10, maxCooldown: state.skills.s2.maxCooldown, ready: state.skills.s2.ready },
                ulti: {
                    cooldown: Math.round(state.skills.ulti.cooldown * 10) / 10,
                    maxCooldown: state.skills.ulti.maxCooldown,
                    ready: state.skills.ulti.ready,
                    telegraphing: state.skills.ulti.telegraphTimer > 0
                }
            },
            kicksTaken: state.pk.kicksTaken,
            kicksTotal: state.pk.kicksTotal,
            goalsScored: state.pk.goalsScored,
            opponentGoals: state.pk.opponentGoals,
            suddenDeath: state.pk.suddenDeath,
            kickHistory: state.pk.kickHistory.slice(),
            powerPct: Math.round(state.pk.power * 100),
            pkPower: state.pk.power,
            pkSelectedSkill: state.pk.selectedSkill,
            rallies: sportSlug === 'pickleball' ? state.pb.rallies : (sportSlug === 'beach-tennis' ? state.bt.rallies : state.vr.rallies),
            lives: state.vr.lives,
            vrPlayerScore: state.vr.playerScore,
            vrOpponentScore: state.vr.opponentScore,
            vrServingSide: state.vr.servingSide,
            vrSideTouches: state.vr.sideTouches,
            vrSetSynergy: state.vr.setSynergyActive,
            touchCount: state.vr.touchCount,
            touchLabel: state.vr.touchLabel,
            pbPlayerScore: state.pb.playerScore,
            pbOpponentScore: state.pb.opponentScore,
            pbServingSide: state.pb.servingSide,
            pbServeBounceDone: state.pb.serveBounceDone,
            pbReturnBounceDone: state.pb.returnBounceDone,
            doubleBounceFaults: state.pb.doubleBounceFaults,
            btPlayerScore: state.bt.playerScore,
            btOpponentScore: state.bt.opponentScore,
            btScoreboard: formatBeachTennisScoreboard(state.bt.rules),
            btServiceCourt: state.bt.rules.serviceCourt,
            btServeFaults: state.bt.rules.serveFaults,
            btTiebreak: state.bt.rules.tiebreak,
            sandAces: state.bt.sandAces,
            inKitchen: state.pb.inKitchen,
            kitchenFaults: state.pb.kitchenFaults,
            showdown: { ...state.showdown, teamScores: { ...state.showdown.teamScores } },
            liveMultiplayer: liveMultiMode,
            remotePeerCount: remotePeers.size,
            distance: Math.round(state.sr.distance),
            totalDistance: state.sr.totalDistance,
            srLeg: state.sr.leg,
            srStamina: Math.round(state.sr.stamina),
            srRank: state.sr.rank,
            srHandoffActive: state.sr.handoffActive,
            srHandoffCursor: state.sr.handoffCursor,
            srSplits: state.sr.splits.slice(),
            srPhotoFinish: state.sr.photoFinishBanner,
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
        if (surfaceMaps && typeof surfaceMaps.dispose === 'function') {
            try { surfaceMaps.dispose(); } catch (_err) {}
            surfaceMaps = null;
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
        tapStrideRhythm,
        attemptBatonHandoff,
        triggerBeachTennisServeFault,
        accelerateUltiCharge,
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
        queueSkill(slot = 's1') {
            const clean = (slot === 's2' || slot === 'ulti') ? slot : 's1';
            const sk = state.skills && state.skills[clean];
            if (sk && sk.cooldown > 0.001) {
                setFeedback(`⏳ ${skillLoadout[clean] ? skillLoadout[clean].shortLabel : clean} ready in ${sk.cooldown.toFixed(1)}s`, 0.9);
                return { ok: false, slot: clean, cooldownRemaining: Math.round(sk.cooldown * 10) / 10 };
            }
            if (sportSlug === 'penalty-kick') {
                state.pk.selectedSkill = clean;
            }
            state.input.actionQueued = true;
            state.input.skillSlot = clean;
            state.input.shotKind = clean === 's2' ? 'lob' : 'drive';
            return { ok: true, slot: clean, cooldownRemaining: 0 };
        },
        queueAction(shotKind = 'drive') {
            state.input.actionQueued = true;
            state.input.shotKind = shotKind === 'lob' ? 'lob' : 'drive';
            state.input.skillSlot = (shotKind === 'lob' && state.skills.s2.ready) ? 's2' : (sportSlug === 'sprint-relay' ? 's2' : 's1');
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
                goal: 'Play authentic short-set sand tennis (0/15/30/40/DEUCE/AD, first to 2 Games with a 5-point Tiebreak at 1–1) Solo or Live 1v1 / 2v2!',
                steps: [
                    'Move into the glowing cyan ring with the left joystick (or WASD / Arrows) before the ball hits the sand.',
                    'Skill 1 (Drive): reliable zero-bounce return; Skill 2 (Drop / Lob): angled drop or deep topspin lob (~4.5s cooldown).',
                    'Ulti (Spin Ace / Smash): high-velocity topspin smash with golden trail (~13s cooldown, accelerates 2.5s per clean hit!).',
                    'Tap 🌐 Live anytime to play 1v1 or 2v2 Doubles with friends.'
                ],
                tip: 'Never let the ball bounce on the sand! Watch IN/OUT line calls and alternating Deuce/Ad service courts.'
            };
        }
        if (slug === 'pickleball') {
            return {
                title: '🏓 Coastal Pickleball',
                goal: 'Win by 2 to 7 points (cap 9) under official Double-Bounce & Kitchen rules — Solo or Live 1v1 / 2v2 Doubles!',
                steps: [
                    'Double-Bounce Rule: let both the serve and the return bounce once before volleying out of the air!',
                    'Kitchen Rule: standing inside the shaded Non-Volley Zone lights the amber rim — let the ball bounce for a clean Kitchen Dink.',
                    'Skill 1 (Dink / Drive), Skill 2 (Cross Dink into opponent Kitchen), and Ulti (Spin Putaway with golden trail).'
                ],
                tip: 'Clean rally hits speed up your Spin Putaway charge by 2.5s!'
            };
        }
        if (slug === 'volley-rally') {
            return {
                title: '🏐 Beach Volley Rally',
                goal: 'Rally score to 11 points (win by 2, cap 13) using authentic 3-touch Receive → Set → Jump Spike flow!',
                steps: [
                    'Move into the orange landing ring and chain up to 3 touches per side (hitting a 4th touch triggers a 4-Hit Fault!).',
                    'Skill 1 (Bump / Receive), Skill 2 (High Set / Dive — sets up a synergy boost or wide dive save), and Ulti (Jump Spike).',
                    'Chain High Set into Jump Spike for a blazing Set→Spike Synergy Kill!'
                ],
                tip: 'Use 🌐 Live for 2v2 or 3v3 Co-Op / Vs with full 3-touch crew synergy.'
            };
        }
        if (slug === 'sprint-relay') {
            return {
                title: '🏃 Sprint Relay Dash',
                goal: 'Race a 3-Leg 270m Coastal Stadium Relay (3 x 90m) against 3 rival lanes — pace stamina, clear hurdles & nail 2 timed Baton Handoffs!',
                steps: [
                    'Tap ◀ Lane / Lane ▶ (or A/D) to switch lanes, and tap Stride (1) in smooth rhythm to build top speed without draining stamina.',
                    'Use Jump / Hurdle (2 / Space) over hurdles, hit golden Speed Strips to restore stamina, and unleash Turbo Surge (3) through coastal gusts.',
                    'At 90m & 180m, hit the Green Perfect Pass window on the Baton Handoff bar for a +18% speed surge!'
                ],
                tip: 'Beat all 3 rival lanes to claim 1st place in the Photo Finish!'
            };
        }
        return {
            title: '⚽ Futsal Penalty Kick',
            goal: 'Win a tense 5-Kick Shootout (+ Sudden Death if tied) or battle in ⚔️ 3v3 Crew Showdown against an adaptive goalkeeper!',
            steps: [
                'Use ◀ Aim / Aim ▶ and time the oscillating Power Meter inside the Green Sweet-Spot (avoid Red Overcharge!).',
                'Choose your technique: Driven Shot (1), Finesse Curve (2) to bend around the keeper, or Top-Bins Rocket (3).',
                'Mix up your corners — the goalkeeper learns repeated aim habits and can parry mid-power shots off the gloves!'
            ],
            tip: 'You can also launch Classic 10-Kick solo or ⚔️ 3v3 Crew Showdown from the mode lobby.'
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
            ? (this.mpState.preGameWaiting ? '▶ Play 5-Kick Shootout' : '▶ Resume 5-Kick Shootout')
            : (this.mpState.preGameWaiting ? '▶ Play Solo Game' : '▶ Resume Solo Game');
        const classicTenBtnHtml = isShowdown
            ? `<button type="button" class="kst-btn kst-btn--secondary" data-ksf-pk-classic10="1" style="width:100%;margin-top:6px;">⚽ Play Solo (10 Kicks)</button>`
            : '';
        const dividerLabel = isShowdown ? 'OR ⚔️ 3v3 CREW SHOWDOWN' : 'OR LIVE CO-OP / BATTLE';
        body.innerHTML = `
            <div class="ksf-mp-section">
                <button type="button" class="kst-btn kst-btn--primary" data-ksf-mp-close="1" style="width:100%;">${soloBtnLabel}</button>
                ${classicTenBtnHtml}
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
            if (target.closest('[data-ksf-pk-classic10]')) {
                if (this.engine && this.engine.state && this.engine.state.pk) {
                    this.engine.state.pk.kicksTotal = 10;
                    this.engine.state.pk.shootoutMode = false;
                }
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
            const skillBtn = target.closest('[data-ksf-skill]');
            if (skillBtn) {
                if ((Date.now() - (this._lastActionPtrAt || 0)) < 450) return;
                const slot = skillBtn.getAttribute('data-ksf-skill') || 's1';
                if (this.engine && typeof this.engine.queueSkill === 'function') {
                    this.engine.queueSkill(slot);
                }
                return;
            }
            if (target.closest('[data-ksf-sr-handoff-btn]')) {
                if (this.engine && typeof this.engine.attemptBatonHandoff === 'function') {
                    this.engine.attemptBatonHandoff();
                }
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
            const skillBtn = target.closest('[data-ksf-skill]');
            if (skillBtn) {
                if (typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof e.stopPropagation === 'function') e.stopPropagation();
                this._lastActionPtrAt = Date.now();
                const slot = skillBtn.getAttribute('data-ksf-skill') || 's1';
                if (slot === 's1' && (this.uiState.sportSlug === 'pickleball' || this.uiState.sportSlug === 'beach-tennis')) {
                    this.swingHoldStartMs = Date.now();
                } else if (this.engine && typeof this.engine.queueSkill === 'function') {
                    this.engine.queueSkill(slot);
                }
                return;
            }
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
            if (e.code === 'Digit1') {
                this.engine.queueSkill('s1');
                return;
            }
            if (e.code === 'Digit2') {
                this.engine.queueSkill('s2');
                return;
            }
            if (e.code === 'Digit3' || e.code === 'KeyQ') {
                this.engine.queueSkill('ulti');
                return;
            }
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
                const sdLbl = snap.suddenDeath ? 'SD' : `${Math.min(snap.kicksTotal, snap.kicksTaken + 1)}/${snap.kicksTotal}`;
                metaText = `${sdLbl} · You ${snap.goalsScored}–${snap.opponentGoals} Opp · ${snap.powerPct}%`;
            }
        } else if (snap.sportSlug === 'pickleball') {
            const srv = snap.pbServingSide === 'player' ? 'SRV' : 'RCV';
            metaText = `${snap.pbPlayerScore}–${snap.pbOpponentScore} (${srv}) · Rally ${snap.rallies}`;
        } else if (snap.sportSlug === 'beach-tennis') {
            metaText = `${snap.btScoreboard || '0-0 · 0-0'} · Rally ${snap.rallies}`;
        } else if (snap.sportSlug === 'volley-rally') {
            metaText = snap.liveMultiplayer
                ? `Live · ${snap.touchLabel} (${snap.touchCount}/3) · Rally ${snap.rallies}`
                : `${snap.vrPlayerScore}–${snap.vrOpponentScore} · ${snap.touchLabel} (${snap.touchCount}/3)`;
        } else {
            const rk = snap.srRank === 1 ? '1st' : (snap.srRank === 2 ? '2nd' : (snap.srRank === 3 ? '3rd' : '4th'));
            metaText = `${formatSportTimeMs(snap.elapsedMs)} · Leg ${snap.srLeg || 1}/3 · ${snap.distance}/${snap.totalDistance}m · ${rk}/4`;
        }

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

        const touchText = snap.sportSlug === 'volley-rally'
            ? `🏐 ${snap.touchLabel} (${snap.vrSideTouches || snap.touchCount}/3) · Receive → Set → Spike${snap.vrSetSynergy ? ' · ⚡ Synergy Ready!' : ''}`
            : '';

        const pkPipsStr = snap.sportSlug === 'penalty-kick' && !sdActive
            ? Array.from({ length: Math.max(5, snap.kicksTotal || 5) }, (_, idx) => {
                const h = snap.kickHistory && snap.kickHistory[idx];
                return h === 'goal' ? '●' : (h ? '✕' : '○');
            }).join(' ')
            : '';

        const sk = snap.skills || {};
        const s2Cd = sk.s2 ? sk.s2.cooldown : 0;
        const uCd = sk.ulti ? sk.ulti.cooldown : 0;
        const srExtra = snap.sportSlug === 'sprint-relay'
            ? `${snap.srStamina}|${snap.srHandoffActive ? Math.round((snap.srHandoffCursor || 0) * 100) : -1}`
            : '';
        const pkPowSig = snap.sportSlug === 'penalty-kick' ? Math.round((snap.pkPower || 0.7) * 100) : 0;
        const hudSig = `${snap.score}|${metaText}|${sdActive ? sdBarText : pkPipsStr}|${touchText}|${snap.statusPrompt || ''}|${snap.feedbackBanner || ''}|${s2Cd}|${uCd}|${srExtra}|${pkPowSig}`;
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
        const pkPipsEl = this.overlayEl.querySelector('[data-ksf-pk-pips]');
        if (pkPipsEl && snap.sportSlug === 'penalty-kick') {
            pkPipsEl.hidden = sdActive;
            if (!sdActive) pkPipsEl.textContent = `${snap.suddenDeath ? '⚡ SD ' : ''}${pkPipsStr}`;
        }
        const pkMeterFill = this.overlayEl.querySelector('[data-ksf-pk-meter-cursor]');
        if (pkMeterFill && snap.sportSlug === 'penalty-kick') {
            const pct = Math.max(0, Math.min(100, Math.round(((Number(snap.pkPower) || 0.28) - 0.28) / 0.86 * 100)));
            if (pkMeterFill.style) pkMeterFill.style.left = `${pct}%`;
        }
        const touchEl = this.overlayEl.querySelector('[data-ksf-touch-indicator]');
        if (touchEl && snap.sportSlug === 'volley-rally') {
            touchEl.hidden = false;
            if (touchText) touchEl.textContent = touchText;
        }
        if (snap.sportSlug === 'sprint-relay') {
            const stamFill = this.overlayEl.querySelector('[data-ksf-sr-stamina-fill]');
            if (stamFill && stamFill.style) stamFill.style.width = `${Math.max(0, Math.min(100, Number(snap.srStamina) || 0))}%`;
            const hoBar = this.overlayEl.querySelector('[data-ksf-sr-handoff]');
            if (hoBar) {
                hoBar.hidden = !snap.srHandoffActive;
                const hoCur = this.overlayEl.querySelector('[data-ksf-sr-handoff-cursor]');
                if (hoCur && hoCur.style) hoCur.style.left = `${Math.round((Number(snap.srHandoffCursor) || 0.5) * 100)}%`;
            }
        }
        // Update 3-Skill Bar cooldown fills, remaining seconds & Sunrise Gold READY glow
        for (const slotKey of ['s2', 'ulti']) {
            const slotObj = sk[slotKey];
            if (!slotObj) continue;
            const btn = this.overlayEl.querySelector(`[data-ksf-skill="${slotKey}"]`);
            const cdEl = this.overlayEl.querySelector(`[data-ksf-skill-cd="${slotKey}"]`);
            const fillEl = this.overlayEl.querySelector(`[data-ksf-skill-fill="${slotKey}"]`);
            const maxCd = Math.max(0.1, Number(slotObj.maxCooldown) || 1);
            const rem = Math.max(0, Number(slotObj.cooldown) || 0);
            const pctReady = Math.round(Math.max(0, Math.min(1, 1 - rem / maxCd)) * 100);
            if (cdEl) cdEl.textContent = rem > 0.05 ? `${rem.toFixed(1)}s` : 'READY';
            if (fillEl && fillEl.style) fillEl.style.height = `${pctReady}%`;
            if (btn && btn.classList) {
                btn.classList.toggle('is-ready', rem <= 0.05);
                btn.classList.toggle('is-cooling', rem > 0.05);
            }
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
        const loadout = SPORTS_SKILL_LOADOUTS[meta.slug] || SPORTS_SKILL_LOADOUTS['beach-tennis'];
        const renderSkillBarHtml = (primaryActionOnSlot = 's1') => `
            <div class="ksf-skill-bar" data-ksf-skill-bar="1" role="group" aria-label="Sports Skill Actions">
                <button type="button" class="ksf-skill-btn ksf-skill-btn--s1 is-ready" data-ksf-skill="s1" ${primaryActionOnSlot === 's1' ? 'data-ksf-action="1"' : ''} aria-label="${escapeHtml(loadout.s1.label)}">
                    <span class="ksf-skill-btn__fill" style="height:100%;"></span>
                    <span class="ksf-skill-btn__icon">${escapeHtml(loadout.s1.icon)}</span>
                    <span class="ksf-skill-btn__label">${escapeHtml(loadout.s1.shortLabel)}</span>
                    <span class="ksf-skill-btn__cd">S1</span>
                </button>
                <button type="button" class="ksf-skill-btn ksf-skill-btn--s2 is-ready" data-ksf-skill="s2" ${primaryActionOnSlot === 's2' ? 'data-ksf-action="1"' : ''} aria-label="${escapeHtml(loadout.s2.label)}">
                    <span class="ksf-skill-btn__fill" data-ksf-skill-fill="s2" style="height:100%;"></span>
                    <span class="ksf-skill-btn__icon">${escapeHtml(loadout.s2.icon)}</span>
                    <span class="ksf-skill-btn__label">${escapeHtml(loadout.s2.shortLabel)}</span>
                    <span class="ksf-skill-btn__cd" data-ksf-skill-cd="s2">READY</span>
                </button>
                <button type="button" class="ksf-skill-btn ksf-skill-btn--ulti is-ready" data-ksf-skill="ulti" aria-label="${escapeHtml(loadout.ulti.label)}">
                    <span class="ksf-skill-btn__fill" data-ksf-skill-fill="ulti" style="height:100%;"></span>
                    <span class="ksf-skill-btn__icon">${escapeHtml(loadout.ulti.icon)}</span>
                    <span class="ksf-skill-btn__label">${escapeHtml(loadout.ulti.shortLabel)}</span>
                    <span class="ksf-skill-btn__cd" data-ksf-skill-cd="ulti">READY</span>
                </button>
            </div>
        `;

        let controlsHtml = '';
        if (meta.slug === 'penalty-kick') {
            controlsHtml = `
                <div class="ksf-pk-hud-wrap">
                    <div class="ksf-pk-meter" data-ksf-pk-meter="1" aria-label="Power and Sweet-Spot Meter">
                        <div class="ksf-pk-meter__track">
                            <span class="ksf-pk-meter__zone ksf-pk-meter__zone--weak"></span>
                            <span class="ksf-pk-meter__zone ksf-pk-meter__zone--sweet"></span>
                            <span class="ksf-pk-meter__zone ksf-pk-meter__zone--over"></span>
                            <span class="ksf-pk-meter__cursor" data-ksf-pk-meter-cursor="1" style="left:52%;"></span>
                        </div>
                        <span class="ksf-pk-meter__legend">Weak · <strong>Sweet-Spot</strong> · Overcharge</span>
                    </div>
                    <div class="ksf-controls-row">
                        <div class="ksf-lane-btns">
                            <button type="button" class="ksf-ctrl-btn" data-ksf-aim-left="1" aria-label="Aim Left">◀ Aim</button>
                            <button type="button" class="ksf-ctrl-btn" data-ksf-aim-right="1" aria-label="Aim Right">Aim ▶</button>
                        </div>
                        ${renderSkillBarHtml('s1')}
                    </div>
                </div>
            `;
        } else if (meta.slug === 'volley-rally' || meta.slug === 'pickleball' || meta.slug === 'beach-tennis') {
            controlsHtml = `
                <div class="kbb-controls">
                    <div class="kbb-joystick kmc-joy-pad" data-ksf-joystick="1" role="application" aria-label="Move Joystick">
                        <div class="kmc-joy-knob" data-ksf-joystick-knob="1"></div>
                    </div>
                    <div class="kbb-action-pad ksf-skill-pad">
                        ${renderSkillBarHtml('s1')}
                    </div>
                </div>
            `;
        } else {
            controlsHtml = `
                <div class="ksf-sr-hud-wrap">
                    <div class="ksf-sr-handoff" data-ksf-sr-handoff="1" hidden>
                        <div class="ksf-sr-handoff__bar">
                            <span class="ksf-sr-handoff__good"></span>
                            <span class="ksf-sr-handoff__perfect"></span>
                            <span class="ksf-sr-handoff__cursor" data-ksf-sr-handoff-cursor="1" style="left:50%;"></span>
                        </div>
                        <button type="button" class="ksf-ctrl-btn ksf-sr-handoff__btn" data-ksf-sr-handoff-btn="1">🤝 PASS BATON</button>
                    </div>
                    <div class="ksf-sr-stamina" data-ksf-sr-stamina="1">
                        <span>Stamina</span>
                        <div class="ksf-sr-stamina__track"><div class="ksf-sr-stamina__fill" data-ksf-sr-stamina-fill="1" style="width:100%;"></div></div>
                    </div>
                    <div class="ksf-controls-row">
                        <div class="ksf-lane-btns">
                            <button type="button" class="ksf-ctrl-btn" data-ksf-lane-left="1" aria-label="Left Lane">◀ Lane</button>
                            <button type="button" class="ksf-ctrl-btn" data-ksf-lane-right="1" aria-label="Right Lane">Lane ▶</button>
                        </div>
                        ${renderSkillBarHtml('s2')}
                    </div>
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
                            <span data-ksf-meta="1">${escapeHtml(meta.timed ? '00:00.0 · Leg 1/3 · 0/270m · 1st/4' : (meta.slug === 'beach-tennis' ? '0-0 · 0-0 · Rally 0' : (meta.slug === 'pickleball' ? '0–0 (SRV) · Rally 0' : (meta.slug === 'penalty-kick' ? '1/5 · You 0–0 Opp' : '0–0 · Receive (1/3)'))))}</span>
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
                    ${meta.slug === 'penalty-kick' ? `<div class="ksf-showdown-bar" data-ksf-showdown-bar="1" hidden>☀️ Sun 0  VS  0 Wave 🌊</div><div class="ksf-pk-pips" data-ksf-pk-pips="1">○ ○ ○ ○ ○</div>` : ''}
                    <div class="kbb-prompt-bar" data-ksf-prompt="1">${escapeHtml(meta.controlsHint)}</div>
                    ${meta.slug === 'volley-rally' ? `<div style="display:flex;justify-content:center;pointer-events:none;"><span class="ksf-touch-pill" data-ksf-touch-indicator="1">🏐 Receive (1/3) · Receive → Set → Spike</span></div>` : ''}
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
    SPORTS_SKILL_LOADOUTS,
    SPORTS_PRESET_CHEERS,
    SPORTS_TACTICAL_CALLOUTS,
    createSportsFestEngine,
    createBeachTennisRuleState,
    awardBeachTennisPoint,
    recordBeachTennisServeFault,
    formatBeachTennisScoreboard,
    isPickleballMatchWon,
    isVolleyMatchWon,
    gradeSprintBatonHandoff,
    formatSportTimeMs
};

if (typeof window !== 'undefined') {
    window.KoinoniaSportsFest = exportedApi;
}

export { KoinoniaSportsFest };
export default exportedApi;
