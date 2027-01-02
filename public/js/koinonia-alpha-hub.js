/* ==========================================================================
   FOG Portal v184 — Koinonia Reusable Alpha Youth Hub-and-Spoke Mini-Island
   Survey-Campaign Engine (Sessions 1–10 Reusable Lush Stylized-Realism Template)
   public/js/koinonia-alpha-hub.js

   Zero-dependency ES module (also attaching window.KoinoniaAlphaHub) built on
   vendored Three.js (/vendor/three/three.module.min.js) + reusable Scenic
   Horizon Template (./koinonia-scenic-horizon.js?v=184).

   v184 Upgrades & Bugfixes:
   - Unified completeGateAnswer(gate, choiceKey, customText) for BOTH preset
     choices AND custom "Other (My Own Answer)" ([data-kah-submit-other]):
     validates >= 2 trimmed chars, saves privately, shows brief 1-line spark
     feedback, and immediately advances to the next gate or ignites the Stage
     Spark & closes the modal cleanly!
   - Eliminates iOS Safari stuck auto-zoom & clipped HUD: blurs activeElement,
     calls window.scrollTo(0, 0) + handleResize() on modal close, and pairs
     with 16px inputs/textareas + 100dvh safe-area HUD layout.
   - Interactive 3D Camera Zoom & Orbit: 2-finger pinch-to-zoom, mouse-wheel
     zoom, 1-finger canvas drag orbit, compact HUD (− / + / 🔭) buttons, and
     wider scenic 3/4 framing (defaultDist 17.5, [9.5..36], overview 30).
   - Unclipped Dynamic 3D Signboards: measures full text width dynamically via
     ctx.measureText with generous padding (>= 64px) and dynamic sprite aspect.
   - Lush Stylized-Realism Template: sculpted terraced islands, shoreline foam,
     cobble stepping stones, timber bridges with railings & lanterns, reversing
     golden wayfinding chevrons, InstancedMesh multi-tier pine/olive trees,
     flowering bushes, wildflower tufts, mossy boulders & drifting fireflies,
     plus distinct crafted 3D landmark builders for Session 1 & Session 2!
   - Eco Graphics DPR <= 1.25, Standard DPR <= 2, zero per-frame allocations,
     default WebGL backbuffer (NO preserveDrawingBuffer: true), KoinoniaAvatar
     reuse, 100% delegated data-kah-* listeners, escapeHtml(), and full
     GPU/rAF/listener dispose() with forceContextLoss().
   ========================================================================== */

import * as THREE from '/vendor/three/three.module.min.js';
import { buildScenicHorizonBackdrop } from './koinonia-scenic-horizon.js?v=255';
import { createMainMapCameraRig, createActivePlayerAvatar, applyMainMapLightingAndAtmosphere } from './koinonia-main-map-rig.js?v=255';

const HUB_OVERLAY_ID = 'koinoniaAlphaHubOverlay';
const MUTE_STORAGE_KEY = 'fog_ember_haven_muted';
const PRIVACY_NOTE_DEFAULT = 'Private — never shown to other players. Shared anonymously with Alpha leaders to help prepare the session.';
const ZERO_PRESSURE_NOTE = 'Nothing is off-limits, and you don’t have to say anything at all.';
const PASTORAL_DISCLAIMER = 'Time-Attack medals and standings celebrate fun, skill, and participation — never a holiness score.';

// Tuned ~75% friendly obby physics constants
const GRAVITY = -26.0;
const MOVE_SPEED = 8.0;
const JUMP_VY = 11.8;
const COYOTE_TIME_SEC = 0.14;
const JUMP_BUFFER_SEC = 0.15;
const DASH_DURATION_SEC = 0.22;
const DASH_SPEED = 16.2;
const DASH_COOLDOWN_SEC = 2.1;
const CRUMBLE_DROP_SEC = 1.6;
const CRUMBLE_RESPAWN_SEC = 3.6;
const PLAYER_RADIUS = 0.42;
const SWEEPER_INVULN_SEC = 0.85;
const MASTERY_MAX_CHARGES = 3;
const MASTERY_COOLDOWN_SEC = 3.0;
const CENTER_HUB_RADIUS = 8.6;
const STAGE_ISLAND_DIST = 34.0;
const STAGE_ISLAND_RADIUS = 6.4;
const WELCOME_TABLE_TURNIN_RADIUS = 3.8;

// Interactive Camera Framing Constants
const CAM_DEFAULT_DIST = 17.5;
const CAM_MIN_DIST = 9.5;
const CAM_MAX_DIST = 36.0;
const CAM_OVERVIEW_DIST = 30.0;
const CAM_DEFAULT_PITCH = 0.46;
const CAM_OVERVIEW_PITCH = 0.56;
const CAM_MIN_PITCH = 0.26;
const CAM_MAX_PITCH = 0.92;
const SIGNBOARD_MIN_PAD_X = 36; // 72px total horizontal padding (>= 48px)

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function formatHubMs(ms) {
    const safeMs = Math.max(0, Math.round(Number(ms) || 0));
    const totalTenths = Math.floor(safeMs / 100);
    const tenths = totalTenths % 10;
    const totalSeconds = Math.floor(totalTenths / 10);
    const seconds = totalSeconds % 60;
    const minutes = Math.floor(totalSeconds / 60);
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

function computeLocalMedal(elapsedMs, campaign) {
    const goldTarget = Number(campaign && campaign.goldTargetMs) || 420000;
    const silverTarget = Number(campaign && campaign.silverTargetMs) || 560000;
    if (elapsedMs <= goldTarget) return 'gold';
    if (elapsedMs <= silverTarget) return 'silver';
    return 'bronze';
}

function medalDisplay(medal) {
    if (medal === 'gold') return { icon: '🥇', label: 'Gold Medal' };
    if (medal === 'silver') return { icon: '🥈', label: 'Silver Medal' };
    return { icon: '🥉', label: 'Bronze Medal' };
}

function shuffleChoices(list, salt = 1) {
    const arr = Array.isArray(list) ? list.slice() : [];
    let s = (Number(salt) || 1) * 1664525 + 1013904223;
    for (let i = arr.length - 1; i > 0; i -= 1) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        const j = s % (i + 1);
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
    }
    return arr;
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    if (typeof ctx.beginPath !== 'function') return;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, w, h, rad);
        return;
    }
    if (typeof ctx.moveTo === 'function' && typeof ctx.quadraticCurveTo === 'function') {
        ctx.moveTo(x + rad, y);
        ctx.lineTo(x + w - rad, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
        ctx.lineTo(x + w, y + h - rad);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
        ctx.lineTo(x + rad, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
        ctx.lineTo(x, y + rad);
        ctx.quadraticCurveTo(x, y, x + rad, y);
        ctx.closePath();
    }
}

export function buildDynamicSignboardSprite(text, accentHex = '#F59E0B') {
    const label = String(text || '').trim();
    if (!label || typeof document === 'undefined' || !document.createElement) return null;
    const canvas = document.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const fontSpec = '700 28px system-ui, -apple-system, sans-serif';
    ctx.font = fontSpec;
    const measuredWidth = typeof ctx.measureText === 'function'
        ? Math.ceil(Number(ctx.measureText(label).width) || (label.length * 16))
        : Math.ceil(label.length * 16);

    const padTotal = SIGNBOARD_MIN_PAD_X * 2;
    const canvasW = Math.max(280, Math.ceil(measuredWidth + padTotal));
    const canvasH = 92;
    canvas.width = canvasW;
    canvas.height = canvasH;

    // Re-apply font & text alignment after canvas resize (canvas spec resets context state)
    ctx.font = fontSpec;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (typeof ctx.clearRect === 'function') ctx.clearRect(0, 0, canvasW, canvasH);

    // Subtle outer glow pill
    drawRoundedRectPath(ctx, 4, 6, canvasW - 8, canvasH - 12, 24);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    if (typeof ctx.fill === 'function') ctx.fill();
    else if (typeof ctx.fillRect === 'function') ctx.fillRect(4, 6, canvasW - 8, canvasH - 12);

    ctx.lineWidth = 5;
    ctx.strokeStyle = accentHex;
    if (typeof ctx.stroke === 'function') ctx.stroke();
    else if (typeof ctx.strokeRect === 'function') ctx.strokeRect(4, 6, canvasW - 8, canvasH - 12);

    // Inner subtle highlight border
    drawRoundedRectPath(ctx, 10, 12, canvasW - 20, canvasH - 24, 18);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 253, 249, 0.22)';
    if (typeof ctx.stroke === 'function') ctx.stroke();

    // Unclipped full label text (NEVER slice/truncate!)
    ctx.fillStyle = '#FFFDF9';
    ctx.fillText(label, canvasW * 0.5, canvasH * 0.5 + 1);

    const tex = new THREE.CanvasTexture(canvas);
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;

    const spriteH = 1.22;
    const spriteW = clamp(spriteH * (canvasW / canvasH), 3.0, 7.6);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthWrite: false
    }));
    sprite.scale.set(spriteW, spriteH, 1);
    sprite.userData.signboardLabel = label;
    sprite.userData.canvasWidth = canvasW;
    sprite.userData.canvasHeight = canvasH;

    return {
        sprite,
        texture: tex,
        label,
        measuredWidth,
        paddingTotal: canvasW - measuredWidth,
        canvasWidth: canvasW,
        canvasHeight: canvasH,
        spriteWidth: spriteW,
        spriteHeight: spriteH
    };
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
                if (typeof localStorage !== 'undefined') localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
            } catch (_e) {}
            return muted;
        },
        playJump() { beep(340, 0.12, 'triangle', 0.07, 540); },
        playDash() { beep(560, 0.14, 'sine', 0.08, 920); },
        playBounce() { beep(290, 0.18, 'triangle', 0.09, 760); },
        playGateOpen() { beep(480, 0.14, 'sine', 0.07, 680); },
        playCorrect() { beep(523, 0.11, 'triangle', 0.08); setTimeout(() => beep(784, 0.16, 'triangle', 0.08), 85); },
        playWrong() { beep(220, 0.2, 'sawtooth', 0.07, 130); },
        playTurnIn() {
            beep(523, 0.12, 'triangle', 0.08);
            setTimeout(() => beep(659, 0.12, 'triangle', 0.08), 90);
            setTimeout(() => beep(880, 0.22, 'triangle', 0.09), 180);
        },
        playSprite() { beep(660, 0.14, 'sine', 0.08, 1180); },
        playFall() { beep(240, 0.18, 'sawtooth', 0.06, 110); },
        dispose() {
            if (ctx && typeof ctx.close === 'function') {
                try { ctx.close(); } catch (_e) {}
            }
            ctx = null;
        }
    };
}

function disposeObjectTree(root) {
    if (!root || typeof root.traverse !== 'function') return;
    const seenGeo = new Set();
    const seenMat = new Set();
    const seenTex = new Set();
    const disposeMat = (m) => {
        if (!m) return;
        if (Array.isArray(m)) {
            for (let i = 0; i < m.length; i += 1) disposeMat(m[i]);
            return;
        }
        if (seenMat.has(m)) return;
        seenMat.add(m);
        const texProps = ['map', 'alphaMap', 'emissiveMap', 'normalMap'];
        for (let i = 0; i < texProps.length; i += 1) {
            const tx = m[texProps[i]];
            if (tx && typeof tx.dispose === 'function' && !seenTex.has(tx)) {
                seenTex.add(tx);
                tx.dispose();
            }
        }
        if (typeof m.dispose === 'function') m.dispose();
    };
    root.traverse((node) => {
        if (!node) return;
        if (node.geometry && typeof node.geometry.dispose === 'function' && !seenGeo.has(node.geometry)) {
            seenGeo.add(node.geometry);
            node.geometry.dispose();
        }
        if (node.material) disposeMat(node.material);
    });
}

function resolveHorizonBuilder() {
    if (typeof buildScenicHorizonBackdrop === 'function') return buildScenicHorizonBackdrop;
    if (typeof window !== 'undefined' && window.KoinoniaScenicHorizon && typeof window.KoinoniaScenicHorizon.buildScenicHorizonBackdrop === 'function') {
        return window.KoinoniaScenicHorizon.buildScenicHorizonBackdrop;
    }
    return null;
}

function resolveWaveHeightSampler(horizon) {
    if (horizon && typeof horizon.sampleWaveHeight === 'function') {
        return (x, z, elapsed, opts) => horizon.sampleWaveHeight(x, z, elapsed, opts);
    }
    if (typeof sampleOceanWaveHeight === 'function') return sampleOceanWaveHeight;
    if (typeof window !== 'undefined' && window.KoinoniaScenicHorizon && typeof window.KoinoniaScenicHorizon.sampleOceanWaveHeight === 'function') {
        return window.KoinoniaScenicHorizon.sampleOceanWaveHeight;
    }
    return (x = 0, z = 0, elapsed = 0, opts = null) => {
        const waveScale = (opts && Number.isFinite(Number(opts.waveScale))) ? Number(opts.waveScale) : 1.0;
        const px = Number(x) || 0;
        const pz = Number(z) || 0;
        const t = Number(elapsed) || 0;
        return Math.sin(px * 0.056 + pz * 0.036 + t * 1.08) * 0.36 * waveScale;
    };
}

function resolveAvatarApi() {
    if (typeof window !== 'undefined' && window.KoinoniaAvatar && typeof window.KoinoniaAvatar.buildAvatarParts === 'function') {
        return window.KoinoniaAvatar;
    }
    return null;
}

function resolveMobileControls() {
    if (typeof window !== 'undefined' && window.KoinoniaMobileControls) {
        return window.KoinoniaMobileControls;
    }
    return null;
}

function fallbackProActionButtonsHtml() {
    return `<div class="kah-action-btns kmc-action-arc" data-kmc-action-arc="1">
        <button type="button" class="kmc-btn kmc-btn--dash is-ready kah-action-btn kah-action-btn--dash" data-kah-dash="1" aria-label="Air Dash">
            <svg class="kmc-cooldown-svg" viewBox="0 0 100 100" aria-hidden="true">
                <circle class="kmc-cooldown-svg__track" cx="50" cy="50" r="45"></circle>
                <circle class="kmc-cooldown-svg__arc" data-kmc-dash-ring="1" cx="50" cy="50" r="45" stroke-dasharray="282.74" stroke-dashoffset="0"></circle>
            </svg>
            <svg class="kmc-icon kmc-icon--dash" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                <path d="M5 12.5H19.5M3 18.5H24.5M7 24.5H17.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" opacity="0.72"></path>
                <path d="M18.5 8.5L31 18.5L18.5 28.5L22.2 18.5L18.5 8.5Z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"></path>
            </svg>
            <span class="kmc-btn__caption">DASH</span>
        </button>
        <button type="button" class="kmc-btn kmc-btn--jump kah-action-btn kah-action-btn--jump" data-kah-jump="1" aria-label="Jump">
            <svg class="kmc-icon kmc-icon--jump" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                <path d="M10.5 17.5L18 9.5L25.5 17.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"></path>
                <path d="M12.5 24.5L18 18.5L23.5 24.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.82"></path>
                <path d="M13 28.5H23" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity="0.55"></path>
            </svg>
            <span class="kmc-btn__caption">JUMP</span>
        </button>
    </div>`;
}

function createTerracedIsland(radius, mats, eco, themeOpts = null) {
    const grp = new THREE.Group();
    const segs = eco ? 14 : 22;
    const baseElev = (themeOpts && Number.isFinite(Number(themeOpts.elevation))) ? Number(themeOpts.elevation) : 0;
    const cliffHeight = Math.max(4.6, 4.6 + Math.max(0, baseElev) * 1.15);
    const isSandyCove = Boolean(themeOpts && themeOpts.sandyCove);
    const isLimestoneQuay = Boolean(themeOpts && themeOpts.limestoneQuay);
    const isFestivalPlaza = Boolean(themeOpts && themeOpts.festivalPlaza);

    // Deep tapered sea cliff skirt extending cleanly down into the ocean
    const cliff = new THREE.Mesh(
        new THREE.CylinderGeometry(radius + 0.55, Math.max(1.8, radius * 0.52), cliffHeight, segs),
        isLimestoneQuay ? mats.stone : mats.rock
    );
    cliff.position.y = -0.3 - cliffHeight * 0.5;
    grp.add(cliff);

    // Organic scattered shoreline foam puffs around cliff edge (InstancedMesh — ZERO concentric circle lines!)
    const puffCount = eco ? 10 : 18;
    const foamGeo = new THREE.DodecahedronGeometry(1, 0);
    const foam = new THREE.InstancedMesh(foamGeo, mats.foam, puffCount);
    foam.name = 'TerraceOrganicShoreFoam';
    const foamDummy = new THREE.Object3D();
    const foamY = -2.08 - baseElev;
    for (let i = 0; i < puffCount; i += 1) {
        const ang = (i / puffCount) * Math.PI * 2 + ((i % 3) - 1) * 0.14;
        const rad = radius + 0.52 + (i % 3) * 0.36;
        foamDummy.position.set(Math.cos(ang) * rad, foamY, Math.sin(ang) * rad);
        foamDummy.rotation.set(0, ang * 1.7, 0);
        foamDummy.scale.set(0.68 + (i % 4) * 0.18, 0.09, 0.54 + ((i + 1) % 3) * 0.16);
        foamDummy.updateMatrix();
        foam.setMatrixAt(i, foamDummy.matrix);
    }
    if (foam.instanceMatrix) foam.instanceMatrix.needsUpdate = true;
    grp.add(foam);

    // Sandy beach rim terrace (wider for Galilee sandy cove)
    const shore = new THREE.Mesh(
        new THREE.CylinderGeometry(radius + (isSandyCove ? 0.95 : 0.45), radius + (isSandyCove ? 1.25 : 0.72), 0.58, segs),
        mats.sand
    );
    shore.position.y = -0.36;
    grp.add(shore);

    // Lower bevel (warm terracotta courtyard rim / limestone quay / rich emerald turf)
    const turfBase = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius + 0.25, 0.42, segs),
        isSandyCove ? mats.sand : (isLimestoneQuay ? mats.stone : mats.grassDark)
    );
    turfBase.position.y = -0.02;
    turfBase.receiveShadow = true;
    grp.add(turfBase);

    // Upper sunlit surface cap
    const turfCap = new THREE.Mesh(
        new THREE.CylinderGeometry(radius - 0.32, radius - 0.05, 0.32, segs),
        isSandyCove ? mats.sand : (isFestivalPlaza ? mats.terracotta : (isLimestoneQuay ? mats.limestone : mats.grass))
    );
    turfCap.position.y = 0.15;
    turfCap.receiveShadow = true;
    grp.add(turfCap);

    return { group: grp, foam };
}

function buildCenterHubLandmark(campaign, mats, eco) {
    const layoutType = (campaign && campaign.layoutType) || 'radial_default';
    const tableGroup = new THREE.Group();
    tableGroup.name = 'CenterHubPergolaTable';
    tableGroup.userData.landmarkStyle = 'center_pergola_table';
    tableGroup.userData.layoutType = layoutType;
    tableGroup.position.set(0, 0.3, 0);

    // Cobble stone patio under Center Table
    const patio = new THREE.Mesh(
        new THREE.CylinderGeometry(4.1, 4.3, 0.1, eco ? 14 : 20),
        layoutType === 'galilee_harbor' ? mats.limestone : mats.stone
    );
    patio.position.y = 0.05;
    patio.receiveShadow = true;
    tableGroup.add(patio);

    // Layout-unique Center Hub architecture flourishes!
    if (layoutType === 'festival_plaza') {
        // Session 1 Sunset Festival Plaza: Festival bunting banners, terracotta planters & warm string-light poles
        const bannerPalette = [0xf97316, 0xfbbf24, 0xf43f5e, 0x38bdf8];
        const planterAngles = [0.55, 2.05, 3.65, 5.15];
        for (let i = 0; i < planterAngles.length; i += 1) {
            const ang = planterAngles[i];
            const px = Math.cos(ang) * 5.25;
            const pz = Math.sin(ang) * 5.25;
            const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.34, 0.56, 8), mats.terracotta);
            pot.position.set(px, 0.28, pz);
            const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), mats.grass);
            shrub.position.set(px, 0.72, pz);
            const festPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.4, 6), mats.woodDark);
            festPole.position.set(px * 1.08, 1.7, pz * 1.08);
            const bannerMat = new THREE.MeshStandardMaterial({
                color: bannerPalette[i % bannerPalette.length],
                emissive: bannerPalette[i % bannerPalette.length],
                emissiveIntensity: 0.32,
                roughness: 0.65
            });
            const banner = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 0.08), bannerMat);
            banner.position.set(px * 0.94, 3.05, pz * 0.94);
            banner.rotation.y = -ang + Math.PI * 0.5;
            tableGroup.add(pot, shrub, festPole, banner);
        }
    } else if (layoutType === 'galilee_harbor') {
        // Session 2 Sea of Galilee Crescent Harbor: Curving limestone seawall quay parapet & timber mooring bollards
        const seawallArc = new THREE.Mesh(
            new THREE.TorusGeometry(7.2, 0.34, 6, eco ? 14 : 22, Math.PI * 0.72),
            mats.limestone
        );
        seawallArc.rotation.x = Math.PI / 2;
        seawallArc.rotation.z = Math.PI * 0.64;
        seawallArc.position.y = 0.24;
        tableGroup.add(seawallArc);

        const bollardAngles = [-2.45, -1.55, -0.45, 0.72, 1.85, 2.85];
        for (let i = 0; i < bollardAngles.length; i += 1) {
            const ang = bollardAngles[i];
            const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.72, 8), mats.woodDark);
            bollard.position.set(Math.cos(ang) * 7.4, 0.36, Math.sin(ang) * 7.4);
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 8), mats.goldTrim);
            cap.position.set(Math.cos(ang) * 7.4, 0.74, Math.sin(ang) * 7.4);
            tableGroup.add(bollard, cap);
        }
    }

    // Timber Pergola (4 corner columns + overhead pergola beams + warm lantern garlands)
    const postOffsets = [[-3.1, -3.1], [3.1, -3.1], [3.1, 3.1], [-3.1, 3.1]];
    const postGeo = new THREE.CylinderGeometry(0.16, 0.2, 3.85, 8);
    for (let i = 0; i < postOffsets.length; i += 1) {
        const post = new THREE.Mesh(postGeo, mats.woodDark);
        post.position.set(postOffsets[i][0], 1.92, postOffsets[i][1]);
        post.castShadow = !eco;
        tableGroup.add(post);

        // Warm hanging lantern at each pergola corner
        const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), mats.lanternGlow);
        lantern.position.set(postOffsets[i][0] * 0.88, 3.35, postOffsets[i][1] * 0.88);
        tableGroup.add(lantern);
    }

    // Perimeter top roof beams + slatted pergola rafters
    const beamH = 3.85;
    const beamSideGeo = new THREE.BoxGeometry(6.6, 0.2, 0.22);
    const beamN = new THREE.Mesh(beamSideGeo, mats.woodDark);
    beamN.position.set(0, beamH, -3.1);
    const beamS = new THREE.Mesh(beamSideGeo, mats.woodDark);
    beamS.position.set(0, beamH, 3.1);
    const beamEWGeo = new THREE.BoxGeometry(0.22, 0.2, 6.6);
    const beamE = new THREE.Mesh(beamEWGeo, mats.woodDark);
    beamE.position.set(3.1, beamH, 0);
    const beamW = new THREE.Mesh(beamEWGeo, mats.woodDark);
    beamW.position.set(-3.1, beamH, 0);
    tableGroup.add(beamN, beamS, beamE, beamW);

    const rafterCount = eco ? 3 : 5;
    for (let r = 0; r < rafterCount; r += 1) {
        const zOff = -2.2 + (r / Math.max(1, rafterCount - 1)) * 4.4;
        const rafter = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.12, 0.14), mats.wood);
        rafter.position.set(0, beamH + 0.15, zOff);
        tableGroup.add(rafter);
    }

    // Lantern garland bulbs strung across pergola edges
    const garlandSpots = [
        [-1.4, 3.55, -3.05], [0, 3.45, -3.05], [1.4, 3.55, -3.05],
        [-1.4, 3.55, 3.05], [0, 3.45, 3.05], [1.4, 3.55, 3.05],
        [-3.05, 3.55, -1.4], [-3.05, 3.45, 0], [-3.05, 3.55, 1.4],
        [3.05, 3.55, -1.4], [3.05, 3.45, 0], [3.05, 3.55, 1.4]
    ];
    const bulbGeo = new THREE.OctahedronGeometry(0.11, 0);
    for (let g = 0; g < garlandSpots.length; g += 1) {
        if (eco && g % 2 === 1) continue;
        const b = new THREE.Mesh(bulbGeo, mats.lanternGlow);
        b.position.set(garlandSpots[g][0], garlandSpots[g][1], garlandSpots[g][2]);
        tableGroup.add(b);
    }

    // Carved Oak Center Table + 4 Wooden Benches
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 1.95, 0.24, 16), mats.wood);
    tableTop.position.y = 0.92;
    tableTop.castShadow = !eco;
    const tableRim = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.07, 6, 18), mats.goldTrim);
    tableRim.rotation.x = Math.PI / 2;
    tableRim.position.y = 0.95;
    const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.98, 0.88, 10), mats.woodDark);
    tableBase.position.y = 0.45;
    tableGroup.add(tableTop, tableRim, tableBase);

    const benchAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (let b = 0; b < benchAngles.length; b += 1) {
        const ang = benchAngles[b];
        const bench = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.48), mats.wood);
        bench.position.set(Math.cos(ang) * 2.7, 0.46, Math.sin(ang) * 2.7);
        bench.rotation.y = -ang + Math.PI / 2;
        tableGroup.add(bench);
    }

    // Center Flame Crystal Lantern
    const centerLantern = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36, 0),
        new THREE.MeshStandardMaterial({
            color: 0xfef3c7,
            emissive: 0xf59e0b,
            emissiveIntensity: 1.9,
            roughness: 0.2
        })
    );
    centerLantern.position.y = 1.45;
    const tableLight = new THREE.PointLight(0xfbbf24, 2.3, 18);
    tableLight.position.set(0, 2.5, 0);

    const turnInRingMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide,
        depthWrite: false
    });
    const turnInRing = new THREE.Mesh(new THREE.RingGeometry(2.95, 3.45, 32), turnInRingMat);
    turnInRing.rotation.x = -Math.PI / 2;
    turnInRing.position.y = 0.12;

    // 4 Stage Lantern Pedestals (N, E, S, W) that ignite with rising golden sparks as Stages 1–4 are returned!
    const seatLanterns = [];
    const seatDirs = [[0, -2.55], [2.55, 0], [0, 2.55], [-2.55, 0]];
    for (let i = 0; i < 4; i += 1) {
        const pedCol = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.88, 8), mats.stone);
        pedCol.position.set(seatDirs[i][0], 0.44, seatDirs[i][1]);
        tableGroup.add(pedCol);

        const sMat = new THREE.MeshStandardMaterial({
            color: 0x475569,
            emissive: 0x0f172a,
            emissiveIntensity: 0.15,
            roughness: 0.35
        });
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.25, 0), sMat);
        orb.position.set(seatDirs[i][0], 1.18, seatDirs[i][1]);
        tableGroup.add(orb);

        const sparkMat = new THREE.MeshBasicMaterial({
            color: 0xfde047,
            transparent: true,
            opacity: 0.0,
            depthWrite: false
        });
        const sparkCone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85, 6), sparkMat);
        sparkCone.position.set(seatDirs[i][0], 1.72, seatDirs[i][1]);
        sparkCone.visible = false;
        tableGroup.add(sparkCone);

        seatLanterns.push({ mesh: orb, mat: sMat, sparkCone, sparkMat, lit: false });
    }

    const hubLabel = (campaign && campaign.hubTitle) || 'Welcome Table';
    const hubSign = buildDynamicSignboardSprite(hubLabel, '#F59E0B');
    if (hubSign) {
        hubSign.sprite.position.set(0, 4.95, 0);
        tableGroup.add(hubSign.sprite);
    }

    tableGroup.add(centerLantern, tableLight, turnInRing);
    return {
        tableGroup,
        centerLantern,
        turnInRing,
        turnInRingMat,
        seatLanterns,
        hubSign
    };
}

function buildStageLandmark(landmarkStyle, accentInt, mats, eco) {
    const grp = new THREE.Group();
    const style = String(landmarkStyle || 'archway_courtyard');
    grp.name = `StageLandmark_${style}`;
    grp.userData.landmarkStyle = style;

    const accentMat = new THREE.MeshStandardMaterial({
        color: accentInt,
        emissive: accentInt,
        emissiveIntensity: 0.42,
        roughness: 0.4,
        flatShading: true
    });
    const waterMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.55,
        roughness: 0.2
    });
    const sailMat = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.15,
        roughness: 0.7,
        side: THREE.DoubleSide
    });
    const creamStoneMat = new THREE.MeshStandardMaterial({
        color: 0xe7e0d2,
        roughness: 0.82,
        flatShading: true
    });

    if (style === 'archway_courtyard') {
        // Session 1 Stage 1: Twin stone-and-timber courtyard pillars with sculpted arch & hanging lantern
        const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.28, 12), mats.stone);
        dais.position.y = 0.14;
        const pL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.2, 0.55), creamStoneMat);
        pL.position.set(-1.55, 1.7, 0);
        const pR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.2, 0.55), creamStoneMat);
        pR.position.set(1.55, 1.7, 0);
        const header = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.46, 0.72), mats.woodDark);
        header.position.set(0, 3.45, 0);
        const archTrim = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.14, 6, 14, Math.PI), accentMat);
        archTrim.position.set(0, 2.35, 0);
        const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mats.lanternGlow);
        lantern.position.set(0, 2.9, 0);
        grp.add(dais, pL, pR, header, archTrim, lantern);
    } else if (style === 'hype_tower_fountain') {
        // Session 1 Stage 2: Multi-tier stone & brass fountain tower with cascading blue-gold tiers
        const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.75, 0.45, 14), mats.stone);
        basin.position.y = 0.22;
        const pool = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.18, 14), waterMat);
        pool.position.y = 0.44;
        const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 1.3, 10), creamStoneMat);
        tier1.position.y = 1.05;
        const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.95, 1.1, 10), accentMat);
        tier2.position.y = 2.15;
        const spireRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 6, 16), mats.goldTrim);
        spireRing.rotation.x = Math.PI / 2;
        spireRing.position.y = 1.65;
        const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mats.lanternGlow);
        crown.position.y = 3.1;
        grp.add(basin, pool, tier1, tier2, spireRing, crown);
    } else if (style === 'clock_rooftop_pergola') {
        // Session 1 Stage 3: Elevated rooftop timber pergola with golden 24-hour clock dial
        const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 3.6), mats.woodDark);
        deck.position.y = 0.15;
        const colCoords = [[-1.7, -1.4], [1.7, -1.4], [1.7, 1.4], [-1.7, 1.4]];
        for (let i = 0; i < colCoords.length; i += 1) {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.9, 8), mats.wood);
            col.position.set(colCoords[i][0], 1.6, colCoords[i][1]);
            grp.add(col);
        }
        const roof = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.2, 3.5), mats.woodDark);
        roof.position.y = 3.1;
        const clockDial = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.18, 16), creamStoneMat);
        clockDial.rotation.x = Math.PI / 2;
        clockDial.position.set(0, 3.75, 0);
        const clockRim = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.1, 6, 18), mats.goldTrim);
        clockRim.position.set(0, 3.75, 0);
        const handA = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 0.12), accentMat);
        handA.position.set(0, 3.95, 0.12);
        const handB = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.12), accentMat);
        handB.position.set(0.22, 3.75, 0.12);
        grp.add(deck, roof, clockDial, clockRim, handA, handB);
    } else if (style === 'starlight_amphitheater') {
        // Session 1 Stage 4: Stepped semi-circular stone amphitheater benches & starlight lantern arch
        const baseStep = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.1, 0.25, 16), mats.stone);
        baseStep.position.y = 0.12;
        const bench1 = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.22, 6, 16, Math.PI * 1.15), creamStoneMat);
        bench1.rotation.x = Math.PI / 2;
        bench1.position.y = 0.45;
        const bench2 = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.24, 6, 16, Math.PI * 1.15), creamStoneMat);
        bench2.rotation.x = Math.PI / 2;
        bench2.position.y = 0.88;
        const starPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.4, 8), accentMat);
        starPillar.position.set(0, 1.3, 0);
        const starOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), mats.lanternGlow);
        starOrb.position.set(0, 2.85, 0);
        grp.add(baseStep, bench1, bench2, starPillar, starOrb);
    } else if (style === 'fame_stage_plaza') {
        // Session 2 Pre Stage 1: Hall of Fame Plaza — raised spotlight stage with golden arch trusses & star emblem
        const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.42, 3.4), mats.stone);
        stageDeck.position.y = 0.21;
        const carpet = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 2.6), accentMat);
        carpet.position.y = 0.44;
        const trussL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.3, 0.28), mats.goldTrim);
        trussL.position.set(-1.9, 1.95, -0.7);
        const trussR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.3, 0.28), mats.goldTrim);
        trussR.position.set(1.9, 1.95, -0.7);
        const trussTop = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 0.34), mats.goldTrim);
        trussTop.position.set(0, 3.55, -0.7);
        const starBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), mats.lanternGlow);
        starBadge.position.set(0, 3.0, -0.7);
        grp.add(stageDeck, carpet, trussL, trussR, trussTop, starBadge);
    } else if (style === 'harbor_compass_pier') {
        // Session 2 Pre Stage 2: Fact-Check Harbor — timber pier with Mariner's Compass dial & lighthouse bollard
        const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.32, 3.8), mats.wood);
        pierDeck.position.y = 0.16;
        const compassBase = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.75, 0.22, 16), mats.goldTrim);
        compassBase.position.y = 0.42;
        const needleN = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 2.3), accentMat);
        needleN.position.y = 0.56;
        const needleE = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 0.22), creamStoneMat);
        needleE.position.y = 0.56;
        const beaconPost = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.8, 10), creamStoneMat);
        beaconPost.position.set(-1.6, 1.55, -1.1);
        const beaconLight = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), mats.lanternGlow);
        beaconLight.position.set(-1.6, 3.15, -1.1);
        grp.add(pierDeck, compassBase, needleN, needleE, beaconPost, beaconLight);
    } else if (style === 'pressure_hoop_court') {
        // Session 2 Pre S3 / Post S2: Stylized mini hardwood basketball court with backboard & orange rim
        const courtFloor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.22, 3.8), mats.wood);
        courtFloor.position.y = 0.11;
        const keyPaint = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 2.0), accentMat);
        keyPaint.position.set(0, 0.24, -0.4);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.4, 8), mats.stone);
        pole.position.set(0, 1.75, -1.45);
        const board = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.15, 0.12), creamStoneMat);
        board.position.set(0, 3.0, -1.2);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 6, 14), mats.lanternGlow);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(0, 2.68, -0.78);
        const bench = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.26, 0.42), mats.woodDark);
        bench.position.set(1.55, 0.35, 1.1);
        grp.add(courtFloor, keyPaint, pole, board, rim, bench);
    } else if (style === 'galilee_storm_boat') {
        // Session 2 Pre S4 / Post S3: Crafted low-poly Galilean fishing boat with mast, sail & wave-crest halo
        const hull = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 4.1), mats.woodDark);
        hull.position.set(0, 0.55, 0);
        const bow = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.4, 4), mats.wood);
        bow.rotation.x = -Math.PI / 2;
        bow.rotation.y = Math.PI / 4;
        bow.position.set(0, 0.62, -2.5);
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 3.5, 8), mats.wood);
        mast.position.set(0, 2.35, -0.2);
        const sail = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.85, 0.1), sailMat);
        sail.position.set(0, 2.75, 0.05);
        sail.rotation.y = 0.22;
        const calmRing = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.1, 6, 20), waterMat);
        calmRing.rotation.x = Math.PI / 2;
        calmRing.position.y = 0.22;
        const mastLantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mats.lanternGlow);
        mastLantern.position.set(0, 4.2, -0.2);
        grp.add(hull, bow, mast, sail, calmRing, mastLantern);
    } else if (style === 'scroll_archives_colonnade') {
        // Session 2 Post Stage 1: Classical limestone colonnade arch & illuminated parchment scroll lectern
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.34, 3.2), creamStoneMat);
        plinth.position.y = 0.17;
        const colX = [-1.85, -0.75, 0.75, 1.85];
        for (let i = 0; i < colX.length; i += 1) {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 2.8, 10), creamStoneMat);
            col.position.set(colX[i], 1.65, -0.85);
            grp.add(col);
        }
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.36, 0.9), creamStoneMat);
        lintel.position.set(0, 3.18, -0.85);
        const lectern = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 1.15, 8), mats.woodDark);
        lectern.position.set(0, 0.85, 0.45);
        const scrollMesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 0.75), sailMat);
        scrollMesh.position.set(0, 1.52, 0.45);
        scrollMesh.rotation.x = 0.25;
        const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), mats.lanternGlow);
        lamp.position.set(0, 2.15, 0.45);
        grp.add(plinth, lintel, lectern, scrollMesh, lamp);
    } else if (style === 'true_friend_beach_cove') {
        // Session 2 Post Stage 4: Warm shoreline driftwood arch & campfire cove with glowing dawn hearth
        const sandPad = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.0, 0.22, 14), mats.sand);
        sandPad.position.y = 0.11;
        const driftL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 3.1, 8), mats.wood);
        driftL.position.set(-1.4, 1.45, -0.6);
        driftL.rotation.z = -0.25;
        const driftR = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 3.1, 8), mats.wood);
        driftR.position.set(1.4, 1.45, -0.6);
        driftR.rotation.z = 0.25;
        const driftTop = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.2, 8), mats.woodDark);
        driftTop.rotation.z = Math.PI / 2;
        driftTop.position.set(0, 2.95, -0.6);
        const hearthRing = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.18, 6, 12), mats.stone);
        hearthRing.rotation.x = Math.PI / 2;
        hearthRing.position.set(0, 0.34, 0.45);
        const campfire = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mats.lanternGlow);
        campfire.position.set(0, 0.78, 0.45);
        const banner = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.65, 0.08), accentMat);
        banner.position.set(0, 2.45, -0.6);
        grp.add(sandPad, driftL, driftR, driftTop, hearthRing, campfire, banner);
    } else {
        // Graceful fallback crafted pavilion (never a bare cone!)
        const base = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.6, 0.3, 12), mats.stone);
        base.position.y = 0.15;
        const arch = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.18, 6, 16, Math.PI), accentMat);
        arch.position.y = 1.4;
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), mats.lanternGlow);
        orb.position.y = 2.1;
        grp.add(base, arch, orb);
    }

    if (!eco) {
        grp.traverse((node) => {
            if (node && node.isMesh) {
                node.castShadow = true;
                node.receiveShadow = true;
            }
        });
    }
    return grp;
}

function populateLushInstancedNature(root, stageCenters, eco) {
    const natureGroup = new THREE.Group();
    natureGroup.name = 'MiniIslandLushNature';
    const natureSwayGroup = new THREE.Group();
    natureSwayGroup.name = 'MiniIslandNatureSway';
    natureGroup.add(natureSwayGroup);
    root.add(natureGroup);

    // Collect tree, bush, flower, and boulder placements safely around island perimeters
    const treePlacements = [];
    const bushPlacements = [];
    const flowerPlacements = [];
    const boulderPlacements = [];

    // Compute exact stage spoke angles so center-hub trees never block bridge entrances!
    const spokeAngles = stageCenters.map((sc) => Math.atan2(sc.dz, sc.dx));
    const isNearSpoke = (ang) => {
        for (let s = 0; s < spokeAngles.length; s += 1) {
            let diff = Math.abs(ang - spokeAngles[s]) % (Math.PI * 2);
            if (diff > Math.PI) diff = Math.PI * 2 - diff;
            if (diff < 0.36) return true;
        }
        return false;
    };

    // Center Hub perimeter trees safely placed between bridge entrances
    const centerCandidates = eco ? 8 : 14;
    for (let i = 0; i < centerCandidates; i += 1) {
        const ang = (i / centerCandidates) * Math.PI * 2 + 0.19;
        if (isNearSpoke(ang)) continue;
        const r = 6.3 + (i % 2) * 0.85;
        treePlacements.push({
            x: Math.cos(ang) * r,
            y: 0,
            z: Math.sin(ang) * r,
            scale: 0.92 + (i % 3) * 0.18,
            kind: i % 2 === 0 ? 'pine' : 'olive'
        });
    }

    // Center Hub perimeter bushes, wildflowers & shoreline boulders
    for (let i = 0; i < (eco ? 8 : 16); i += 1) {
        const ang = 0.35 + (i / (eco ? 8 : 16)) * Math.PI * 2;
        if (isNearSpoke(ang)) continue;
        bushPlacements.push({ x: Math.cos(ang) * 5.6, y: 0, z: Math.sin(ang) * 5.6, scale: 0.55 + (i % 3) * 0.16 });
        flowerPlacements.push({ x: Math.cos(ang + 0.12) * 5.1, y: 0, z: Math.sin(ang + 0.12) * 5.1, colorIdx: i % 4 });
        boulderPlacements.push({ x: Math.cos(ang - 0.1) * 7.6, y: 0, z: Math.sin(ang - 0.1) * 7.6, scale: 0.48 + (i % 3) * 0.22 });
    }

    // Each Stage Island perimeter nature (placed at each stage's actual elevation iy!)
    for (let s = 0; s < stageCenters.length; s += 1) {
        const sc = stageCenters[s];
        const sy = Number(sc.iy) || 0;
        const backAng = Math.atan2(sc.dz, sc.dx); // away from bridge entrance
        const offsets = eco ? [-0.95, 0.0, 0.95] : [-1.25, -0.62, 0.0, 0.62, 1.25];
        for (let k = 0; k < offsets.length; k += 1) {
            const a = backAng + offsets[k];
            const rad = STAGE_ISLAND_RADIUS - 1.25;
            treePlacements.push({
                x: sc.ix + Math.cos(a) * rad,
                y: sy,
                z: sc.iz + Math.sin(a) * rad,
                scale: 0.85 + ((s + k) % 3) * 0.16,
                kind: (s + k) % 2 === 0 ? 'pine' : 'olive'
            });
            bushPlacements.push({
                x: sc.ix + Math.cos(a + 0.22) * (rad - 0.5),
                y: sy,
                z: sc.iz + Math.sin(a + 0.22) * (rad - 0.5),
                scale: 0.48 + (k % 2) * 0.18
            });
            flowerPlacements.push({
                x: sc.ix + Math.cos(a - 0.18) * (rad - 0.8),
                y: sy,
                z: sc.iz + Math.sin(a - 0.18) * (rad - 0.8),
                colorIdx: (s + k) % 4
            });
            boulderPlacements.push({
                x: sc.ix + Math.cos(a + 0.1) * (STAGE_ISLAND_RADIUS - 0.55),
                y: sy,
                z: sc.iz + Math.sin(a + 0.1) * (STAGE_ISLAND_RADIUS - 0.55),
                scale: 0.42 + ((s + k) % 3) * 0.18
            });
        }
    }

    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();

    // 1. Stylized Multi-Tier Trees (InstancedMesh trunks + lower canopy + upper canopy)
    const treeCount = Math.max(1, treePlacements.length);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6d4c2f, roughness: 0.9, flatShading: true });
    const canopyLowMat = new THREE.MeshStandardMaterial({ color: 0x2f7a47, roughness: 0.82, flatShading: true });
    const canopyHighMat = new THREE.MeshStandardMaterial({ color: 0x4ca662, roughness: 0.78, flatShading: true });

    const treeTrunksInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.24, 1.3, 6), trunkMat, treeCount);
    const treeCanopyLowInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.95, 1.65, 7), canopyLowMat, treeCount);
    const treeCanopyHighInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.72, 0), canopyHighMat, treeCount);
    treeTrunksInst.name = 'MiniIslandTreeTrunks';
    treeCanopyLowInst.name = 'MiniIslandTreeCanopyLow';
    treeCanopyHighInst.name = 'MiniIslandTreeCanopyHigh';

    const canopyTints = [0x2e7d4a, 0x3b8c52, 0x568a44, 0x2a6f4c];
    for (let i = 0; i < treePlacements.length; i += 1) {
        const tp = treePlacements[i];
        dummy.position.set(tp.x, tp.y + 0.3 + 0.62 * tp.scale, tp.z);
        dummy.rotation.set(0, i * 0.85, 0);
        dummy.scale.set(tp.scale, tp.scale, tp.scale);
        dummy.updateMatrix();
        treeTrunksInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tp.x, tp.y + 0.3 + 1.75 * tp.scale, tp.z);
        dummy.scale.set(tp.scale * (tp.kind === 'olive' ? 1.1 : 1.0), tp.scale * (tp.kind === 'olive' ? 0.82 : 1.05), tp.scale);
        dummy.updateMatrix();
        treeCanopyLowInst.setMatrixAt(i, dummy.matrix);
        if (typeof treeCanopyLowInst.setColorAt === 'function') {
            tmpColor.setHex(canopyTints[i % canopyTints.length]);
            treeCanopyLowInst.setColorAt(i, tmpColor);
        }

        dummy.position.set(tp.x, tp.y + 0.3 + 2.55 * tp.scale, tp.z);
        dummy.scale.set(tp.scale * 0.9, tp.scale * 0.85, tp.scale * 0.9);
        dummy.updateMatrix();
        treeCanopyHighInst.setMatrixAt(i, dummy.matrix);
    }
    if (treeTrunksInst.instanceMatrix) treeTrunksInst.instanceMatrix.needsUpdate = true;
    if (treeCanopyLowInst.instanceMatrix) treeCanopyLowInst.instanceMatrix.needsUpdate = true;
    if (treeCanopyLowInst.instanceColor) treeCanopyLowInst.instanceColor.needsUpdate = true;
    if (treeCanopyHighInst.instanceMatrix) treeCanopyHighInst.instanceMatrix.needsUpdate = true;
    natureGroup.add(treeTrunksInst);
    natureSwayGroup.add(treeCanopyLowInst, treeCanopyHighInst);

    // 2. Flowering Bushes (InstancedMesh)
    const bushCount = Math.max(1, bushPlacements.length);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x3f8f54, roughness: 0.84, flatShading: true });
    const bushesInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.65, 0), bushMat, bushCount);
    bushesInst.name = 'MiniIslandBushes';
    for (let i = 0; i < bushPlacements.length; i += 1) {
        const bp = bushPlacements[i];
        dummy.position.set(bp.x, bp.y + 0.3 + 0.32 * bp.scale, bp.z);
        dummy.rotation.set(0.1 * i, i * 1.1, 0);
        dummy.scale.set(bp.scale * 1.15, bp.scale * 0.78, bp.scale);
        dummy.updateMatrix();
        bushesInst.setMatrixAt(i, dummy.matrix);
    }
    if (bushesInst.instanceMatrix) bushesInst.instanceMatrix.needsUpdate = true;
    natureSwayGroup.add(bushesInst);

    // 3. Wildflower Tufts (InstancedMesh with colorful blooms)
    const flowerCount = Math.max(1, flowerPlacements.length);
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x451a03, emissiveIntensity: 0.18, roughness: 0.6, flatShading: true });
    const flowersInst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.19, 0), flowerMat, flowerCount);
    flowersInst.name = 'MiniIslandWildflowers';
    const bloomPalette = [0xfbbf24, 0xfb7185, 0xc084fc, 0xfef3c7];
    for (let i = 0; i < flowerPlacements.length; i += 1) {
        const fp = flowerPlacements[i];
        dummy.position.set(fp.x, fp.y + 0.44, fp.z);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.scale.set(1, 0.85, 1);
        dummy.updateMatrix();
        flowersInst.setMatrixAt(i, dummy.matrix);
        if (typeof flowersInst.setColorAt === 'function') {
            tmpColor.setHex(bloomPalette[fp.colorIdx % bloomPalette.length]);
            flowersInst.setColorAt(i, tmpColor);
        }
    }
    if (flowersInst.instanceMatrix) flowersInst.instanceMatrix.needsUpdate = true;
    if (flowersInst.instanceColor) flowersInst.instanceColor.needsUpdate = true;
    natureSwayGroup.add(flowersInst);

    // 4. Mossy Shoreline Boulders (InstancedMesh)
    const boulderCount = Math.max(1, boulderPlacements.length);
    const boulderMat = new THREE.MeshStandardMaterial({ color: 0x7c746b, roughness: 0.94, flatShading: true });
    const bouldersInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.55, 0), boulderMat, boulderCount);
    bouldersInst.name = 'MiniIslandBoulders';
    for (let i = 0; i < boulderPlacements.length; i += 1) {
        const rp = boulderPlacements[i];
        dummy.position.set(rp.x, rp.y + 0.18, rp.z);
        dummy.rotation.set(i * 0.4, i * 0.9, i * 0.2);
        dummy.scale.set(rp.scale * 1.25, rp.scale * 0.72, rp.scale);
        dummy.updateMatrix();
        bouldersInst.setMatrixAt(i, dummy.matrix);
    }
    if (bouldersInst.instanceMatrix) bouldersInst.instanceMatrix.needsUpdate = true;
    natureGroup.add(bouldersInst);

    // 5. Drifting Golden Firefly / Ember Motes (InstancedMesh)
    const fireflyCount = eco ? 18 : 38;
    const ffGeo = new THREE.OctahedronGeometry(0.1, 0);
    const ffMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.86 });
    const fireflyInst = new THREE.InstancedMesh(ffGeo, ffMat, fireflyCount);
    fireflyInst.name = 'MiniIslandFireflies';
    for (let i = 0; i < fireflyCount; i += 1) {
        const ang = (i / fireflyCount) * Math.PI * 2;
        const rad = 4.4 + (i % 8) * 3.2;
        dummy.position.set(Math.cos(ang) * rad, 1.35 + (i % 5) * 0.55, Math.sin(ang) * rad);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        fireflyInst.setMatrixAt(i, dummy.matrix);
    }
    if (fireflyInst.instanceMatrix) fireflyInst.instanceMatrix.needsUpdate = true;
    root.add(fireflyInst);

    return {
        natureGroup,
        natureSwayGroup,
        treeTrunksInst,
        treeCanopyLowInst,
        treeCanopyHighInst,
        bushesInst,
        flowersInst,
        bouldersInst,
        fireflyInst,
        natureStats: {
            treeCount: treePlacements.length,
            bushCount: bushPlacements.length,
            flowerCount: flowerPlacements.length,
            boulderCount: boulderPlacements.length,
            fireflyCount,
            ecoGraphics: eco
        }
    };
}

function buildGalileeLighthouseTower(mats, eco, anchorX, anchorZ) {
    const towerGrp = new THREE.Group();
    towerGrp.name = 'GalileeCoastalLighthouse';
    towerGrp.userData.isGalileeLighthouse = true;
    towerGrp.position.set(anchorX, 0, anchorZ);

    // Rocky harbor outcrop plinth
    const outcrop = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.6, 3.8, eco ? 8 : 12), mats.rock);
    outcrop.position.y = -1.2;
    towerGrp.add(outcrop);

    // Striped Mediterranean limestone lighthouse shaft
    const shaftLower = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.55, 4.4, eco ? 10 : 14), mats.limestone);
    shaftLower.position.y = 2.6;
    const bandMid = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.18, 1.2, eco ? 10 : 14), mats.terracotta);
    bandMid.position.y = 5.3;
    const shaftUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.06, 2.2, eco ? 10 : 14), mats.limestone);
    shaftUpper.position.y = 6.9;
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.02, 0.35, 12), mats.stone);
    gallery.position.y = 8.1;
    const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 1.15, 10), mats.lanternGlow);
    lanternGlass.position.y = 8.85;
    const dome = new THREE.Mesh(new THREE.ConeGeometry(0.98, 1.05, 10), mats.terracotta);
    dome.position.y = 9.95;
    towerGrp.add(shaftLower, bandMid, shaftUpper, gallery, lanternGlass, dome);

    // Rotating translucent volumetric light cone sweeping across the harbor & Stage 2 pier!
    const beamPivot = new THREE.Group();
    beamPivot.name = 'LighthouseVolumetricBeamPivot';
    beamPivot.position.set(0, 8.85, 0);

    const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false
    });
    const beamLen = 28;
    const beamCone = new THREE.Mesh(new THREE.ConeGeometry(4.4, beamLen, eco ? 10 : 16, 1, true), beamMat);
    beamCone.name = 'LighthouseVolumetricLightCone';
    beamCone.userData.isLighthouseBeamCone = true;
    // Tip at lantern (0,0,0), flaring outward along +Z and tilted gently down toward Stage 2 pier
    beamCone.rotation.x = -Math.PI / 2 + 0.26;
    beamCone.position.set(0, -3.5, beamLen * 0.48);
    beamPivot.add(beamCone);
    towerGrp.add(beamPivot);

    return {
        group: towerGrp,
        beamPivot,
        beamCone,
        beamMat,
        anchorX,
        anchorZ
    };
}

function buildPlayableSailboatMesh(mats, accentInt, isAfter) {
    const boat = new THREE.Group();
    boat.name = 'PlayableGalileeSailboat';
    boat.userData.isPlayableStormBoat = true;

    // Wide walkable wooden deck hull so players can hop comfortably boat-to-boat
    const hull = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.68, 4.4), mats.woodDark);
    hull.position.y = 0;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.14, 4.1), mats.wood);
    deck.position.y = 0.36;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.65, 1.5, 4), mats.woodDark);
    bow.rotation.x = -Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.scale.set(1.0, 1.0, 0.42);
    bow.position.set(0, 0.06, -2.75);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.2, 6), mats.wood);
    mast.position.set(-1.15, 1.85, -0.35);
    const sailMat = new THREE.MeshStandardMaterial({
        color: isAfter ? 0xe0f2fe : 0xfef3c7,
        emissive: accentInt,
        emissiveIntensity: 0.22,
        roughness: 0.72,
        side: THREE.DoubleSide
    });
    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.9, 1.65), sailMat);
    sail.position.set(-1.15, 2.25, 0.25);
    sail.rotation.y = 0.22;
    const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mats.lanternGlow);
    lantern.position.set(-1.15, 3.55, -0.35);
    boat.add(hull, deck, bow, mast, sail, lantern);
    return boat;
}

function buildMiniIslandGeometry(scene, campaign, opts) {
    const eco = Boolean(opts && opts.ecoGraphics);
    const isRestMode = Boolean(opts && opts.isRestMode);
    const layoutType = (campaign && campaign.layoutType) || 'radial_default';
    const isAfterMode = Boolean(campaign && campaign.mode === 'after');
    const root = new THREE.Group();
    root.name = 'AlphaMiniIslandRoot';
    root.userData.layoutType = layoutType;
    scene.add(root);

    const skyPaletteByLayout = layoutType === 'festival_plaza'
        ? { zenith: 0x261a4b, upper: 0x6c3264, mid: 0xe66d4a, horizon: 0xffc87e, below: 0x233552 }
        : (layoutType === 'galilee_harbor'
            ? { zenith: 0x0c2448, upper: 0x1d4e7d, mid: 0x3b96b8, horizon: 0x9de3d8, below: 0x0a2540 }
            : null);

    // 1. Mount shared Reusable Scenic Horizon Template (with layout palette + dynamic waveScale hook!)
    const horizonBuilder = resolveHorizonBuilder();
    const initialWaveScale = (layoutType === 'galilee_harbor' && isAfterMode) ? 1.48 : 1.0;
    const scenicHorizon = horizonBuilder
        ? horizonBuilder(THREE, scene, {
            islandRadius: 42,
            oceanRadius: 340,
            oceanY: -2.2,
            mountainMinRadius: 98,
            mountainMaxRadius: 144,
            cloudMinRadius: 74,
            cloudMaxRadius: 142,
            cloudMinY: 18,
            cloudMaxY: 36,
            ecoGraphics: eco,
            isRestMode,
            skyPalette: skyPaletteByLayout,
            waveScale: initialWaveScale,
            seed: 184101 + (Number(campaign && campaign.sessionNumber) || 1) * 17
        })
        : null;

    // Shared stylized-realism PBR material palette
    const mats = {
        rock: new THREE.MeshStandardMaterial({ color: 0x6b5849, roughness: 0.93, flatShading: true }),
        grass: new THREE.MeshStandardMaterial({ color: layoutType === 'galilee_harbor' ? 0x5c9b63 : 0x4f9858, roughness: 0.84, flatShading: true }),
        grassDark: new THREE.MeshStandardMaterial({ color: 0x3b7b48, roughness: 0.88, flatShading: true }),
        sand: new THREE.MeshStandardMaterial({ color: 0xe5cfa5, roughness: 0.9, flatShading: true }),
        stone: new THREE.MeshStandardMaterial({ color: 0x9b9286, roughness: 0.88, flatShading: true }),
        limestone: new THREE.MeshStandardMaterial({ color: 0xe6dfd1, roughness: 0.84, flatShading: true }),
        terracotta: new THREE.MeshStandardMaterial({ color: 0xc96b45, roughness: 0.82, flatShading: true }),
        wood: new THREE.MeshStandardMaterial({ color: 0x9a6432, roughness: 0.82, flatShading: true }),
        woodDark: new THREE.MeshStandardMaterial({ color: 0x6b411e, roughness: 0.88, flatShading: true }),
        goldTrim: new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x92400e, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.35 }),
        lanternGlow: new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 1.75, roughness: 0.2 }),
        foam: new THREE.MeshBasicMaterial({ color: isRestMode ? 0x93c5fd : 0xfef3c7, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
    };

    const islandFoams = [];
    const signboards = [];
    const craftedLandmarks = [];
    const mechanics = {
        orbs: [],
        fountains: [],
        spotlights: [],
        clearArches: [],
        truthStones: [],
        clockHands: [],
        welcomeSeats: [],
        bcAdArches: [],
        scrolls: [],
        villagerLanterns: [],
        factCheckPlanks: [],
        courtPads: [],
        stormBoats: [],
        beStillBeacons: [],
        judgePillars: [],
        tombFlames: [],
        beachCampfires: []
    };

    // 2. Sculpted Terraced Center Hub Island (x: 0, z: 0)
    const centerTerrace = createTerracedIsland(CENTER_HUB_RADIUS, mats, eco, {
        elevation: 0,
        festivalPlaza: layoutType === 'festival_plaza',
        limestoneQuay: layoutType === 'galilee_harbor'
    });
    root.add(centerTerrace.group);
    islandFoams.push(centerTerrace.foam);

    // Crafted Center Hub Pergola & Table
    const hubBuilt = buildCenterHubLandmark(campaign, mats, eco);
    root.add(hubBuilt.tableGroup);
    if (hubBuilt.hubSign) signboards.push(hubBuilt.hubSign);
    craftedLandmarks.push({ stageNum: 0, style: 'center_pergola_table', group: hubBuilt.tableGroup });

    // Coastal Rotating Lighthouse Tower for Sea of Galilee Crescent Harbor
    let lighthouse = null;
    if (layoutType === 'galilee_harbor') {
        lighthouse = buildGalileeLighthouseTower(mats, eco, 10.5, -26.5);
        root.add(lighthouse.group);
    }

    // 3. Build 4 Distinct Story-Driven Stage Districts + Mechanics + Return Boardwalks
    const platforms = [];
    const sweepers = [];
    const stageNodes = new Map();
    const stageCenters = [];
    let hiddenSpriteObj = null;

    platforms.push({
        id: 'center-hub',
        kind: 'cylinder',
        stageNum: 0,
        x: 0,
        y: -0.06,
        z: 0,
        topY: 0.3,
        radius: CENTER_HUB_RADIUS,
        solid: true,
        active: true
    });

    const defaultSession1Styles = ['archway_courtyard', 'hype_tower_fountain', 'clock_rooftop_pergola', 'starlight_amphitheater'];
    const stageDefs = Array.isArray(campaign && campaign.stages) ? campaign.stages : [];
    for (let sIdx = 0; sIdx < stageDefs.length; sIdx += 1) {
        const st = stageDefs[sIdx];
        const stageNum = Number(st.stageNum) || (sIdx + 1);
        const hasCustomPos = Boolean(st.pos && Number.isFinite(Number(st.pos.x)) && Number.isFinite(Number(st.pos.z)));
        const fallbackDx = Number(st.dirVec && st.dirVec.x) || 0;
        const fallbackDz = Number(st.dirVec && st.dirVec.z) || 0;
        const ix = hasCustomPos ? Number(st.pos.x) : (fallbackDx * STAGE_ISLAND_DIST);
        const iz = hasCustomPos ? Number(st.pos.z) : (fallbackDz * STAGE_ISLAND_DIST);
        const iy = (st.pos && Number.isFinite(Number(st.pos.y))) ? Number(st.pos.y) : 0;
        const stageDist = Math.max(18, Math.hypot(ix, iz));
        const dx = ix / stageDist;
        const dz = iz / stageDist;
        const px = -dz;
        const pz = dx;
        const bridgeYaw = Math.atan2(dx, dz);
        const cosYaw = Math.cos(bridgeYaw);
        const sinYaw = Math.sin(bridgeYaw);
        const accentHex = st.accent || '#F59E0B';
        const accentInt = parseInt(String(accentHex).replace('#', ''), 16) || 0xf59e0b;
        const mechanicType = String(st.mechanicType || 'standard_bridge');
        const mechanicCfg = (st.mechanicConfig && typeof st.mechanicConfig === 'object') ? st.mechanicConfig : {};

        stageCenters.push({ ix, iy, iz, dx, dz });

        // Cobble stepping stones & warm lantern posts aligned along each stage's actual vector!
        for (let step = 0; step < 3; step += 1) {
            const sd = 4.6 + step * 1.25;
            const stone = new THREE.Mesh(
                new THREE.CylinderGeometry(0.55, 0.62, 0.08, 8),
                layoutType === 'galilee_harbor' ? mats.limestone : mats.stone
            );
            stone.position.set(dx * sd, 0.31, dz * sd);
            root.add(stone);
        }
        for (let side = -1; side <= 1; side += 2) {
            const lx = dx * (CENTER_HUB_RADIUS - 0.55) + px * side * 1.95;
            const lz = dz * (CENTER_HUB_RADIUS - 0.55) + pz * side * 1.95;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.75, 6), mats.woodDark);
            post.position.set(lx, 1.15, lz);
            const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), mats.lanternGlow);
            lamp.position.set(lx, 2.1, lz);
            root.add(post, lamp);
        }

        // Sculpted Terraced Stage District Island at custom (ix, iy, iz)
        const stTerrace = createTerracedIsland(STAGE_ISLAND_RADIUS, mats, eco, {
            elevation: iy,
            festivalPlaza: layoutType === 'festival_plaza' && (stageNum === 1 || stageNum === 3),
            limestoneQuay: layoutType === 'galilee_harbor' && (stageNum === 1 || stageNum === 2),
            sandyCove: layoutType === 'galilee_harbor' && stageNum === 4
        });
        stTerrace.group.position.set(ix, iy, iz);
        root.add(stTerrace.group);
        islandFoams.push(stTerrace.foam);

        // Stage landing lantern posts
        for (let side = -1; side <= 1; side += 2) {
            const lx = ix - dx * (STAGE_ISLAND_RADIUS - 0.6) + px * side * 1.9;
            const lz = iz - dz * (STAGE_ISLAND_RADIUS - 0.6) + pz * side * 1.9;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.7, 6), mats.woodDark);
            post.position.set(lx, iy + 1.12, lz);
            const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), mats.lanternGlow);
            lamp.position.set(lx, iy + 2.04, lz);
            root.add(post, lamp);
        }

        platforms.push({
            id: `stage-${stageNum}-island`,
            kind: 'cylinder',
            stageNum,
            x: ix,
            y: iy - 0.06,
            z: iz,
            topY: iy + 0.3,
            radius: STAGE_ISLAND_RADIUS,
            solid: true,
            active: true
        });

        // Distinct Crafted 3D Landmark Monument seated behind the Stage Gate Pedestal
        const landmarkStyle = st.landmarkStyle || defaultSession1Styles[(stageNum - 1) % defaultSession1Styles.length];
        const landmarkGrp = buildStageLandmark(landmarkStyle, accentInt, mats, eco);
        landmarkGrp.position.set(ix + dx * 2.1, iy + 0.3, iz + dz * 2.1);
        landmarkGrp.rotation.y = Math.atan2(-dx, -dz);
        root.add(landmarkGrp);
        craftedLandmarks.push({ stageNum, style: landmarkStyle, group: landmarkGrp });

        // Glowing Conversation / Mastery Gate Pedestal in front of the Landmark
        const pedMat = new THREE.MeshStandardMaterial({
            color: accentInt,
            emissive: accentInt,
            emissiveIntensity: 0.9,
            roughness: 0.25
        });
        const pedX = ix - dx * 0.9;
        const pedZ = iz - dz * 0.9;
        const pedBaseY = iy + 0.3;
        const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.3, 0.48, 12), mats.stone);
        pedestal.position.set(pedX, iy + 0.54, pedZ);
        const pedCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), pedMat);
        pedCrystal.position.set(pedX, iy + 1.68, pedZ);
        const pedRing = new THREE.Mesh(
            new THREE.RingGeometry(1.42, 1.82, 24),
            new THREE.MeshBasicMaterial({ color: accentInt, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
        );
        pedRing.rotation.x = -Math.PI / 2;
        pedRing.position.set(pedX, iy + 0.35, pedZ);
        root.add(pedestal, pedCrystal, pedRing);

        // Unclipped Dynamic 3D Floating Signboard
        const stSign = buildDynamicSignboardSprite(`Stage ${stageNum}: ${st.title}`, accentHex);
        if (stSign) {
            stSign.sprite.position.set(ix + dx * 0.4, iy + 4.55, iz + dz * 0.4);
            root.add(stSign.sprite);
            signboards.push(stSign);
        }

        // Animated Golden Wayfinding Chevrons along each stage's exact vector
        const chevronMeshes = [];
        const chevYawOut = Math.atan2(-dx, -dz);
        const chevYawIn = Math.atan2(dx, dz);
        for (let c = 0; c < 4; c += 1) {
            const cDist = 4.4 + c * 1.4;
            const cMat = new THREE.MeshBasicMaterial({
                color: accentInt,
                transparent: true,
                opacity: 0.18,
                side: THREE.DoubleSide,
                depthWrite: false
            });
            const chev = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.66, 3), cMat);
            chev.rotation.x = Math.PI / 2;
            chev.rotation.z = chevYawOut;
            chev.position.set(dx * cDist, 0.44, dz * cDist);
            root.add(chev);
            chevronMeshes.push({ mesh: chev, mat: cMat, phase: c * 0.65, yawOut: chevYawOut, yawIn: chevYawIn, accentInt });
        }

        // Bridge Platform Factory supporting arbitrary bridgeYaw orientation, lateral moving vector & custom crumble duration!
        const bridgePlatforms = [];
        const bridgeStartDist = CENTER_HUB_RADIUS + 2.6;
        const bridgeEndDist = stageDist - STAGE_ISLAND_RADIUS - 2.2;
        const sampleBridgePoint = (tFrac, lateralOffset = 0) => {
            const d = bridgeStartDist + (bridgeEndDist - bridgeStartDist) * tFrac;
            const y = 0.05 + iy * clamp(tFrac, 0, 1);
            return {
                x: dx * d + px * lateralOffset,
                y,
                z: dz * d + pz * lateralOffset
            };
        };

        const addBoxPlat = (cfg) => {
            const mat = new THREE.MeshStandardMaterial({
                color: cfg.color || accentInt,
                emissive: cfg.emissive || 0x1e293b,
                emissiveIntensity: cfg.emissiveIntensity != null ? cfg.emissiveIntensity : 0.28,
                roughness: 0.62,
                transparent: true,
                opacity: cfg.opacity != null ? cfg.opacity : 0.96,
                flatShading: true
            });
            const mesh = cfg.customMesh || new THREE.Mesh(new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d), mat);
            mesh.position.set(cfg.x, cfg.y, cfg.z);
            const platYaw = cfg.yaw !== undefined ? cfg.yaw : bridgeYaw;
            mesh.rotation.y = platYaw;
            if (!cfg.customMesh) {
                mesh.castShadow = !eco;
                mesh.receiveShadow = true;
                if ((cfg.type === 'solid' || cfg.type === 'moving') && !cfg.noRails) {
                    const railMat = mats.woodDark;
                    const rGeo = new THREE.BoxGeometry(0.14, 0.34, cfg.d * 0.84);
                    const r1 = new THREE.Mesh(rGeo, railMat);
                    const r2 = new THREE.Mesh(rGeo, railMat);
                    const off = cfg.w * 0.46;
                    r1.position.set(-off, cfg.h * 0.5 + 0.16, 0);
                    r2.position.set(off, cfg.h * 0.5 + 0.16, 0);
                    mesh.add(r1, r2);
                }
            }
            if (cfg.hiddenInitially) mesh.visible = false;

            root.add(mesh);
            const hasYaw = Math.abs(platYaw) > 0.0001;
            const pObj = {
                id: cfg.id,
                kind: 'box',
                type: cfg.type || 'solid',
                stageNum,
                mesh,
                mat,
                x: cfg.x,
                y: cfg.y,
                z: cfg.z,
                baseX: cfg.x,
                baseY: cfg.y,
                baseZ: cfg.z,
                prevX: cfg.x,
                prevY: cfg.y,
                prevZ: cfg.z,
                w: cfg.w,
                h: cfg.h,
                d: cfg.d,
                yaw: platYaw,
                hasYaw,
                cosYaw: Math.cos(platYaw),
                sinYaw: Math.sin(platYaw),
                axis: cfg.axis || null,
                moveDirX: cfg.moveDirX != null ? cfg.moveDirX : px,
                moveDirZ: cfg.moveDirZ != null ? cfg.moveDirZ : pz,
                amp: Number(cfg.amp) || 0,
                speed: Number(cfg.speed) || 0,
                phase: Number(cfg.phase) || 0,
                launchVy: Number(cfg.launchVy) || 0,
                crumbleDuration: Number(cfg.crumbleDuration) || CRUMBLE_DROP_SEC,
                crumbleState: 'idle',
                crumbleTimer: 0,
                isMirage: Boolean(cfg.isMirage),
                isTruthStone: Boolean(cfg.isTruthStone),
                solid: !cfg.hiddenInitially,
                unlocked: !cfg.hiddenInitially
            };
            platforms.push(pObj);
            bridgePlatforms.push(pObj);
            return pObj;
        };

        // -----------------------------------------------------------------
        // STORY-MATCHED BRIDGE & MECHANIC BUILDERS (9 Distinct Mechanics!)
        // -----------------------------------------------------------------
        if (mechanicType === 'decision_crosswalk') {
            // Session 1 Stage 1: Splitting moving crosswalk platforms labeled Music / Style / Snacks / Sleep
            // + Sunset lookout bench; in Post-Session, flashy center shortcut ledges crumble in 1.1s!
            const labels = Array.isArray(mechanicCfg.choiceLabels) && mechanicCfg.choiceLabels.length >= 4
                ? mechanicCfg.choiceLabels
                : ['Music', 'Style', 'Snacks', 'Sleep'];
            const pairFracs = [0.16, 0.56];
            for (let pIdx = 0; pIdx < 2; pIdx += 1) {
                const frac = pairFracs[pIdx];
                const leftPt = sampleBridgePoint(frac, -2.35);
                const rightPt = sampleBridgePoint(frac, 2.35);
                addBoxPlat({
                    id: `s${stageNum}-cw-L${pIdx}`,
                    type: 'moving',
                    x: leftPt.x,
                    y: leftPt.y,
                    z: leftPt.z,
                    w: 3.1,
                    h: 0.62,
                    d: 3.5,
                    axis: 'lateral',
                    amp: 1.05,
                    speed: 1.05 + pIdx * 0.2,
                    phase: pIdx * 1.1,
                    color: pIdx === 0 ? 0x0ea5e9 : 0xf59e0b
                });
                addBoxPlat({
                    id: `s${stageNum}-cw-R${pIdx}`,
                    type: 'moving',
                    x: rightPt.x,
                    y: rightPt.y,
                    z: rightPt.z,
                    w: 3.1,
                    h: 0.62,
                    d: 3.5,
                    axis: 'lateral',
                    amp: 1.05,
                    speed: 1.05 + pIdx * 0.2,
                    phase: Math.PI + pIdx * 1.1,
                    color: pIdx === 0 ? 0xf43f5e : 0x8b5cf6
                });
                const signL = buildDynamicSignboardSprite(labels[pIdx * 2], '#38BDF8');
                if (signL) {
                    signL.sprite.position.set(leftPt.x, leftPt.y + 1.85, leftPt.z);
                    signL.sprite.scale.set(2.3, 0.72, 1);
                    root.add(signL.sprite);
                    signboards.push(signL);
                }
                const signR = buildDynamicSignboardSprite(labels[pIdx * 2 + 1], '#F472B6');
                if (signR) {
                    signR.sprite.position.set(rightPt.x, rightPt.y + 1.85, rightPt.z);
                    signR.sprite.scale.set(2.3, 0.72, 1);
                    root.add(signR.sprite);
                    signboards.push(signR);
                }
            }
            // Mid connector & final approach (in Post-Session, flashy shortcut center ledges crumble in 1.1s!)
            const midPt = sampleBridgePoint(0.36, 0);
            addBoxPlat({
                id: `s${stageNum}-cw-mid`,
                type: isAfterMode ? 'crumbling' : 'solid',
                crumbleDuration: isAfterMode ? 1.1 : CRUMBLE_DROP_SEC,
                x: midPt.x,
                y: midPt.y,
                z: midPt.z,
                w: 3.2,
                h: 0.6,
                d: 3.2,
                color: isAfterMode ? 0xf43f5e : 0x9a6432,
                emissive: isAfterMode ? 0xbe123c : 0x1e293b,
                emissiveIntensity: isAfterMode ? 0.65 : 0.25
            });
            const endPt = sampleBridgePoint(0.84, 0);
            addBoxPlat({
                id: `s${stageNum}-cw-end`,
                type: 'solid',
                x: endPt.x,
                y: endPt.y,
                z: endPt.z,
                w: 3.8,
                h: 0.62,
                d: 3.6,
                color: 0x9a6432
            });
            // Quiet Sunset Lookout Bench on Stage 1 terrace
            const bench = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 0.62), mats.woodDark);
            bench.position.set(ix + px * 2.5, iy + 0.62, iz + pz * 2.5);
            bench.rotation.y = bridgeYaw;
            root.add(bench);
        } else if (mechanicType === 'leaking_bucket') {
            // Session 1 Stage 2: Rising hype bridge with glowing Hype Orbs (Likes, Clout, Trophy, Likes dup)
            // + Living Flame Fountain midway in Post-Session that permanently seals Steady Light!
            const fracs = [0.06, 0.34, 0.64, 0.9];
            const orbSpecs = [
                { frac: 0.08, lat: 0, category: 'likes', label: 'Likes', color: 0xf43f5e },
                { frac: 0.35, lat: -1.1, category: 'clout', label: 'Clout', color: 0xf59e0b },
                { frac: 0.64, lat: 1.1, category: 'trophy', label: 'Trophy', color: 0xfacc15 },
                { frac: 0.88, lat: -0.9, category: 'likes', label: 'Likes', color: 0xf43f5e }
            ];
            for (let b = 0; b < fracs.length; b += 1) {
                const pt = sampleBridgePoint(fracs[b], b === 1 ? -0.9 : (b === 2 ? 0.9 : 0));
                addBoxPlat({
                    id: `s${stageNum}-lb-${b + 1}`,
                    type: b === 2 ? 'crumbling' : (b === 3 ? 'moving' : 'solid'),
                    x: pt.x,
                    y: pt.y,
                    z: pt.z,
                    w: 3.6,
                    h: 0.62,
                    d: 3.8,
                    axis: b === 3 ? 'lateral' : null,
                    amp: b === 3 ? 1.6 : 0,
                    speed: b === 3 ? 1.15 : 0,
                    color: b === 2 ? 0xec4899 : 0x9a6432
                });
            }
            for (let o = 0; o < orbSpecs.length; o += 1) {
                const spec = orbSpecs[o];
                const opt = sampleBridgePoint(spec.frac, spec.lat);
                const orbMat = new THREE.MeshStandardMaterial({
                    color: spec.color,
                    emissive: spec.color,
                    emissiveIntensity: 1.25,
                    roughness: 0.2
                });
                const orbMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.44, 0), orbMat);
                orbMesh.position.set(opt.x, opt.y + 1.3, opt.z);
                root.add(orbMesh);
                mechanics.orbs.push({
                    stageNum,
                    id: `s${stageNum}-orb-${o + 1}`,
                    category: spec.category,
                    label: spec.label,
                    shatterOnTouch: isAfterMode,
                    x: opt.x,
                    y: opt.y + 1.3,
                    z: opt.z,
                    mesh: orbMesh,
                    mat: orbMat,
                    collected: false
                });
            }
            if (isAfterMode) {
                // Living Flame Fountain perched midway on Stage 2 bridge!
                const fPt = sampleBridgePoint(0.5, 0);
                addBoxPlat({
                    id: `s${stageNum}-fountain-deck`,
                    type: 'solid',
                    x: fPt.x,
                    y: fPt.y,
                    z: fPt.z,
                    w: 4.2,
                    h: 0.62,
                    d: 3.6,
                    color: 0x78350f
                });
                const fBasin = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.36, 12), mats.stone);
                fBasin.position.set(fPt.x, fPt.y + 0.5, fPt.z);
                const fFlameMat = new THREE.MeshStandardMaterial({
                    color: 0xfef08a,
                    emissive: 0xf59e0b,
                    emissiveIntensity: 1.9,
                    roughness: 0.15
                });
                const fFlame = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), fFlameMat);
                fFlame.position.set(fPt.x, fPt.y + 1.35, fPt.z);
                root.add(fBasin, fFlame);
                mechanics.fountains.push({
                    stageNum,
                    x: fPt.x,
                    y: fPt.y + 1.2,
                    z: fPt.z,
                    mesh: fFlame,
                    mat: fFlameMat,
                    sealed: false
                });
            }
        } else if (mechanicType === 'mask_spotlight') {
            // Session 1 Stage 3: Rooftop bridge with sweeping crowd spotlights that apply Fit-In Mask debuff
            // + glowing "Be Yourself" Arch (clear_pad) that shatters mask & reveals golden truth stones in Post!
            const deckFracs = [0.1, 0.36, 0.62];
            for (let b = 0; b < deckFracs.length; b += 1) {
                const pt = sampleBridgePoint(deckFracs[b], 0);
                addBoxPlat({
                    id: `s${stageNum}-ms-${b + 1}`,
                    type: 'solid',
                    x: pt.x,
                    y: pt.y,
                    z: pt.z,
                    w: 4.8,
                    h: 0.62,
                    d: 4.6,
                    color: 0x334155
                });
            }
            // Sweeping crowd spotlights across the rooftop bridge
            const spotFracs = [0.22, 0.46];
            for (let sp = 0; sp < spotFracs.length; sp += 1) {
                const sPt = sampleBridgePoint(spotFracs[sp], 0);
                const spotMat = new THREE.MeshBasicMaterial({
                    color: 0xe879f9,
                    transparent: true,
                    opacity: 0.34,
                    side: THREE.DoubleSide,
                    depthWrite: false
                });
                const cone = new THREE.Mesh(new THREE.ConeGeometry(2.15, 4.4, 12, 1, true), spotMat);
                cone.position.set(sPt.x, sPt.y + 2.5, sPt.z);
                const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.05, 18), spotMat);
                ring.rotation.x = -Math.PI / 2;
                ring.position.set(sPt.x, sPt.y + 0.36, sPt.z);
                root.add(cone, ring);
                mechanics.spotlights.push({
                    stageNum,
                    baseX: sPt.x,
                    baseY: sPt.y + 0.36,
                    baseZ: sPt.z,
                    x: sPt.x,
                    z: sPt.z,
                    dirX: px,
                    dirZ: pz,
                    amp: 1.9,
                    speed: 1.45 + sp * 0.35,
                    phase: sp * 2.1,
                    radius: 2.05,
                    cone,
                    ring
                });
            }
            // Glowing "Be Yourself" Arch (clear_pad)
            const archPt = sampleBridgePoint(0.68, 0);
            const archGrp = new THREE.Group();
            archGrp.position.set(archPt.x, archPt.y + 0.3, archPt.z);
            archGrp.rotation.y = bridgeYaw;
            const archMat = new THREE.MeshStandardMaterial({
                color: 0x34d399,
                emissive: 0x10b981,
                emissiveIntensity: 1.25,
                roughness: 0.25
            });
            const archTorus = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.2, 8, 18, Math.PI), archMat);
            archTorus.position.y = 0.2;
            archGrp.add(archTorus);
            root.add(archGrp);
            const archSign = buildDynamicSignboardSprite('Be Yourself Arch', '#34D399');
            if (archSign) {
                archSign.sprite.position.set(archPt.x, archPt.y + 2.95, archPt.z);
                archSign.sprite.scale.set(3.2, 0.86, 1);
                root.add(archSign.sprite);
                signboards.push(archSign);
            }
            mechanics.clearArches.push({
                stageNum,
                x: archPt.x,
                y: archPt.y + 0.3,
                z: archPt.z,
                radius: 2.2,
                archGrp,
                triggered: false
            });
            // Final jump stepping stone (in Post-Session, golden truth stepping-stones materialize when mask shatters!)
            const gapPt = sampleBridgePoint(0.88, 0);
            const stonePlat = addBoxPlat({
                id: `s${stageNum}-truth-stone`,
                type: 'solid',
                x: gapPt.x,
                y: gapPt.y + 0.35,
                z: gapPt.z,
                w: 3.4,
                h: 0.52,
                d: 3.2,
                color: 0xfbbf24,
                emissive: 0xd97706,
                emissiveIntensity: 0.65,
                isTruthStone: true,
                hiddenInitially: isAfterMode
            });
            mechanics.truthStones.push(stonePlat);
        } else if (mechanicType === 'clock_hand_bridge') {
            // Session 1 Stage 4: Giant stylized glowing 24-Hour Clock Dial with sweeping rotating Clock Hand beam
            // + in Post-Session, 4 golden welcome seats around Stage 4's Open Table!
            const startPt = sampleBridgePoint(0.12, 0);
            addBoxPlat({
                id: `s${stageNum}-clk-start`,
                type: 'solid',
                x: startPt.x,
                y: startPt.y,
                z: startPt.z,
                w: 3.8,
                h: 0.62,
                d: 3.6,
                color: 0x312e81
            });
            const dialPt = sampleBridgePoint(0.5, 0);
            const dialPlat = addBoxPlat({
                id: `s${stageNum}-clk-dial`,
                type: 'solid',
                noRails: true,
                x: dialPt.x,
                y: dialPt.y,
                z: dialPt.z,
                w: 7.4,
                h: 0.56,
                d: 7.4,
                color: 0x1e1b4b,
                emissive: 0x312e81,
                emissiveIntensity: 0.45
            });
            const dialFace = new THREE.Mesh(
                new THREE.CylinderGeometry(3.45, 3.55, 0.16, 20),
                mats.limestone
            );
            dialFace.position.set(dialPt.x, dialPt.y + 0.32, dialPt.z);
            const dialRim = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.14, 6, 24), mats.goldTrim);
            dialRim.rotation.x = Math.PI / 2;
            dialRim.position.set(dialPt.x, dialPt.y + 0.42, dialPt.z);
            const clockHandMat = new THREE.MeshStandardMaterial({
                color: 0xfbbf24,
                emissive: 0xf59e0b,
                emissiveIntensity: 1.15,
                roughness: 0.25
            });
            const clockHandMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8), clockHandMat);
            clockHandMesh.rotation.z = Math.PI / 2;
            clockHandMesh.position.set(dialPt.x, dialPt.y + 1.05, dialPt.z);
            root.add(dialFace, dialRim, clockHandMesh);
            const handObj = {
                stageNum,
                mesh: clockHandMesh,
                x: dialPt.x,
                y: dialPt.y + 1.05,
                z: dialPt.z,
                halfLen: 3.0,
                angle: 0,
                speed: isAfterMode ? -1.42 : 1.18,
                dialPlat
            };
            sweepers.push(handObj);
            mechanics.clockHands.push(handObj);

            const endPt = sampleBridgePoint(0.86, 0);
            addBoxPlat({
                id: `s${stageNum}-clk-end`,
                type: 'bounce',
                launchVy: 13.8,
                x: endPt.x,
                y: endPt.y,
                z: endPt.z,
                w: 3.6,
                h: 0.62,
                d: 3.4,
                color: 0x22c55e
            });
            // Post-Session lights 4 golden welcome seats around Stage 4's Open Table!
            if (isAfterMode) {
                for (let ws = 0; ws < 4; ws += 1) {
                    const ang = (ws / 4) * Math.PI * 2 + 0.4;
                    const seatMat = new THREE.MeshStandardMaterial({
                        color: 0x475569,
                        emissive: 0x0f172a,
                        emissiveIntensity: 0.2
                    });
                    const seatMesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.62), seatMat);
                    seatMesh.position.set(ix + Math.cos(ang) * 3.1, iy + 0.55, iz + Math.sin(ang) * 3.1);
                    seatMesh.rotation.y = -ang + Math.PI * 0.5;
                    root.add(seatMesh);
                    mechanics.welcomeSeats.push({ stageNum, mesh: seatMesh, mat: seatMat, lit: false });
                }
            }
        } else if (mechanicType === 'fame_bc_ad_pier') {
            // Session 2 Stage 1: Marble pier past fading fame pedestals toward a glowing BC | AD Arch (Pre)
            // OR 3 Eyewitness Scrolls + 1 Overlooked Villager Lantern tucked off the path (Post)!
            const fracs = [0.08, 0.34, 0.62, 0.88];
            for (let b = 0; b < fracs.length; b += 1) {
                const pt = sampleBridgePoint(fracs[b], 0);
                addBoxPlat({
                    id: `s${stageNum}-pier-${b + 1}`,
                    type: b === 2 && !isAfterMode ? 'moving' : 'solid',
                    x: pt.x,
                    y: pt.y,
                    z: pt.z,
                    w: 4.0,
                    h: 0.62,
                    d: 4.2,
                    axis: b === 2 && !isAfterMode ? 'lateral' : null,
                    amp: b === 2 && !isAfterMode ? 1.4 : 0,
                    speed: 1.05,
                    color: 0xe6dfd1
                });
                // Fading fame pedestals flanking Pre-Session pier
                if (!isAfterMode && (b === 0 || b === 1)) {
                    const fPed = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 1.15, 8), mats.stone);
                    fPed.position.set(pt.x + px * 1.65, pt.y + 0.88, pt.z + pz * 1.65);
                    root.add(fPed);
                }
            }
            // Towering glowing BC | AD Milestone Arch
            const archPt = sampleBridgePoint(0.76, 0);
            const bcAdGrp = new THREE.Group();
            bcAdGrp.position.set(archPt.x, archPt.y + 0.3, archPt.z);
            bcAdGrp.rotation.y = bridgeYaw;
            const bcAdMat = new THREE.MeshStandardMaterial({
                color: 0x38bdf8,
                emissive: 0x0284c7,
                emissiveIntensity: 1.05,
                roughness: 0.25
            });
            const colL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.6, 8), mats.limestone);
            colL.position.set(-1.95, 1.8, 0);
            const colR = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.6, 8), mats.limestone);
            colR.position.set(1.95, 1.8, 0);
            const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.46, 0.56), bcAdMat);
            lintel.position.set(0, 3.65, 0);
            bcAdGrp.add(colL, colR, lintel);
            root.add(bcAdGrp);
            const bcSign = buildDynamicSignboardSprite('BC  |  AD', '#38BDF8');
            if (bcSign) {
                bcSign.sprite.position.set(archPt.x, archPt.y + 4.7, archPt.z);
                bcSign.sprite.scale.set(2.8, 0.82, 1);
                root.add(bcSign.sprite);
                signboards.push(bcSign);
            }
            mechanics.bcAdArches.push({
                stageNum,
                x: archPt.x,
                y: archPt.y + 0.3,
                z: archPt.z,
                radius: 2.3,
                mat: bcAdMat,
                crossed: false
            });

            // Post-Session: 3 Glowing Eyewitness Scrolls + 1 Overlooked Villager Lantern tucked off the bustling path!
            if (isAfterMode) {
                const scrollFracs = [0.14, 0.44, 0.72];
                for (let sc = 0; sc < scrollFracs.length; sc += 1) {
                    const sPt = sampleBridgePoint(scrollFracs[sc], sc === 1 ? -1.05 : 1.05);
                    const sMat = new THREE.MeshStandardMaterial({
                        color: 0xfef3c7,
                        emissive: 0xf59e0b,
                        emissiveIntensity: 1.35,
                        roughness: 0.3
                    });
                    const sMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.82, 8), sMat);
                    sMesh.rotation.z = Math.PI / 2;
                    sMesh.position.set(sPt.x, sPt.y + 1.25, sPt.z);
                    root.add(sMesh);
                    mechanics.scrolls.push({
                        stageNum,
                        index: sc + 1,
                        x: sPt.x,
                        y: sPt.y + 1.25,
                        z: sPt.z,
                        mesh: sMesh,
                        collected: false
                    });
                }
                // Tucked side alcove for Overlooked Villager Lantern
                const alcPt = sampleBridgePoint(0.54, -4.6);
                addBoxPlat({
                    id: `s${stageNum}-villager-alcove`,
                    type: 'solid',
                    x: alcPt.x,
                    y: alcPt.y,
                    z: alcPt.z,
                    w: 3.4,
                    h: 0.62,
                    d: 3.4,
                    color: 0xd6cfc2
                });
                const vMat = new THREE.MeshStandardMaterial({
                    color: 0x64748b,
                    emissive: 0x1e293b,
                    emissiveIntensity: 0.25
                });
                const vLantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), vMat);
                vLantern.position.set(alcPt.x, alcPt.y + 1.35, alcPt.z);
                root.add(vLantern);
                const vSign = buildDynamicSignboardSprite('Overlooked Lantern', '#FBBF24');
                if (vSign) {
                    vSign.sprite.position.set(alcPt.x, alcPt.y + 2.45, alcPt.z);
                    vSign.sprite.scale.set(3.2, 0.8, 1);
                    root.add(vSign.sprite);
                    signboards.push(vSign);
                }
                mechanics.villagerLanterns.push({
                    stageNum,
                    x: alcPt.x,
                    y: alcPt.y + 1.35,
                    z: alcPt.z,
                    mesh: vLantern,
                    mat: vMat,
                    lit: false
                });
            }
        } else if (mechanicType === 'lighthouse_fact_check') {
            // Session 2 Pre Stage 2: Misty timber pier with alternating Mirage Rumor Planks & Verified Truth Planks
            // exposed live as the coastal Lighthouse volumetric cone sweeps across the pier!
            const rows = [
                { frac: 0.12, mirageSide: -1 },
                { frac: 0.36, mirageSide: 1 },
                { frac: 0.60, mirageSide: -1 },
                { frac: 0.84, mirageSide: 1 }
            ];
            for (let r = 0; r < rows.length; r += 1) {
                const row = rows[r];
                for (let side = -1; side <= 1; side += 2) {
                    const isMirage = side === row.mirageSide;
                    const pt = sampleBridgePoint(row.frac, side * 1.95);
                    const plank = addBoxPlat({
                        id: `s${stageNum}-fc-${r}-${side < 0 ? 'L' : 'R'}`,
                        type: isMirage ? 'crumbling' : 'solid',
                        crumbleDuration: isMirage ? 0.45 : CRUMBLE_DROP_SEC,
                        noRails: true,
                        isMirage,
                        x: pt.x,
                        y: pt.y,
                        z: pt.z,
                        w: 3.15,
                        h: 0.56,
                        d: 3.6,
                        color: 0x8b6b4a
                    });
                    mechanics.factCheckPlanks.push(plank);
                }
            }
        } else if (mechanicType === 'unconditional_court') {
            // Session 2 Post Stage 2: Timber approach + Jeremy Lin's Unconditional Court on Stage 2 platform
            // with Free-Throw Shot Pad + glowing Unconditional Rim Beacon that turns the entire court gold!
            const fracs = [0.1, 0.36, 0.62, 0.88];
            for (let b = 0; b < fracs.length; b += 1) {
                const pt = sampleBridgePoint(fracs[b], 0);
                addBoxPlat({
                    id: `s${stageNum}-uc-${b + 1}`,
                    type: b === 2 ? 'moving' : 'solid',
                    x: pt.x,
                    y: pt.y,
                    z: pt.z,
                    w: 3.8,
                    h: 0.62,
                    d: 3.8,
                    axis: b === 2 ? 'lateral' : null,
                    amp: b === 2 ? 1.5 : 0,
                    speed: 1.1,
                    color: 0x9a6432
                });
            }
            // Free-throw shot pad right on Stage 2's hardwood approach
            const shotX = ix - dx * 3.1;
            const shotZ = iz - dz * 3.1;
            const shotMat = new THREE.MeshBasicMaterial({
                color: 0xf97316,
                transparent: true,
                opacity: 0.78,
                side: THREE.DoubleSide,
                depthWrite: false
            });
            const shotCircle = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.48, 22), shotMat);
            shotCircle.rotation.x = -Math.PI / 2;
            shotCircle.position.set(shotX, iy + 0.36, shotZ);
            root.add(shotCircle);

            // Unconditional Rim Beacon right beside the half-court!
            const beaconX = ix + px * 3.25;
            const beaconZ = iz + pz * 3.25;
            const beaconMat = new THREE.MeshStandardMaterial({
                color: 0xfef08a,
                emissive: 0xf59e0b,
                emissiveIntensity: 1.8,
                roughness: 0.18
            });
            const beaconOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), beaconMat);
            beaconOrb.position.set(beaconX, iy + 1.48, beaconZ);
            root.add(beaconOrb);
            const beaconSign = buildDynamicSignboardSprite('Unconditional Rim Beacon', '#FBBF24');
            if (beaconSign) {
                beaconSign.sprite.position.set(beaconX, iy + 2.65, beaconZ);
                beaconSign.sprite.scale.set(3.6, 0.82, 1);
                root.add(beaconSign.sprite);
                signboards.push(beaconSign);
            }
            mechanics.courtPads.push({
                stageNum,
                shotX,
                shotZ,
                shotRadius: 2.1,
                beaconX,
                beaconZ,
                beaconRadius: 2.0,
                shotCircle,
                shotMat,
                beaconOrb,
                beaconMat,
                landmarkGrp,
                litGold: false
            });
        } else if (mechanicType === 'storm_boats_be_still') {
            // Session 2 Stage 3: 5 playable bobbing wooden sailboats riding sampleOceanWaveHeight live!
            // Post-Session places a mid-sea "Be Still!" Beacon on boat #3 that flattens waves via horizon.setWaveScale(0.18)!
            const boatFracs = [0.06, 0.28, 0.50, 0.72, 0.92];
            for (let b = 0; b < boatFracs.length; b += 1) {
                const lat = (b % 2 === 0 ? -0.9 : 0.9);
                const pt = sampleBridgePoint(boatFracs[b], lat);
                const boatMesh = buildPlayableSailboatMesh(mats, accentInt, isAfterMode);
                const boatPlat = addBoxPlat({
                    id: `s${stageNum}-boat-${b + 1}`,
                    type: 'storm_boat',
                    customMesh: boatMesh,
                    x: pt.x,
                    y: -1.65,
                    z: pt.z,
                    w: 3.4,
                    h: 0.72,
                    d: 4.3,
                    color: 0x6b411e
                });
                boatPlat.baseWaterY = -1.72;
                boatPlat.boatPhase = b * 1.15;
                mechanics.stormBoats.push(boatPlat);

                if (isAfterMode && b === 2) {
                    const beaconMat = new THREE.MeshStandardMaterial({
                        color: 0xfef08a,
                        emissive: 0xf59e0b,
                        emissiveIntensity: 2.0,
                        roughness: 0.15
                    });
                    const beaconMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), beaconMat);
                    beaconMesh.position.set(pt.x, -0.2, pt.z);
                    const rippleMat = new THREE.MeshBasicMaterial({
                        color: 0xfef08a,
                        transparent: true,
                        opacity: 0.0,
                        side: THREE.DoubleSide,
                        depthWrite: false
                    });
                    const rippleRing = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.1, 24), rippleMat);
                    rippleRing.rotation.x = -Math.PI / 2;
                    rippleRing.position.set(pt.x, -1.9, pt.z);
                    rippleRing.visible = false;
                    root.add(beaconMesh, rippleRing);
                    const bsSign = buildDynamicSignboardSprite('Be Still! Beacon', '#FDE047');
                    if (bsSign) {
                        bsSign.sprite.position.set(pt.x, 1.35, pt.z);
                        bsSign.sprite.scale.set(3.2, 0.8, 1);
                        root.add(bsSign.sprite);
                        signboards.push(bsSign);
                    }
                    mechanics.beStillBeacons.push({
                        stageNum,
                        boatPlat,
                        x: pt.x,
                        z: pt.z,
                        radius: 2.3,
                        beaconMesh,
                        rippleRing,
                        rippleMat,
                        rippleProgress: 0,
                        triggered: false
                    });
                }
            }
        } else if (mechanicType === 'judge_to_campfire_cove') {
            // Session 2 Stage 4: Imposing Stone Judge Pillar casting a cool shadow at bridge start,
            // sloping gently down to a warm sunset Beach Campfire Cove with seated silhouettes!
            const fracs = [0.08, 0.34, 0.62, 0.88];
            for (let b = 0; b < fracs.length; b += 1) {
                const pt = sampleBridgePoint(fracs[b], 0);
                // Slope gently downward from elevated Judge Pillar deck (0.55) to sandy beach cove (-0.15)
                const slopeY = 0.55 - b * 0.24;
                addBoxPlat({
                    id: `s${stageNum}-cove-${b + 1}`,
                    type: b === 1 ? 'moving' : 'solid',
                    x: pt.x,
                    y: slopeY,
                    z: pt.z,
                    w: 3.9,
                    h: 0.62,
                    d: 4.1,
                    axis: b === 1 ? 'lateral' : null,
                    amp: b === 1 ? 1.3 : 0,
                    speed: 1.05,
                    color: b < 2 ? 0x64748b : 0xd99b66
                });
            }
            // Imposing Tall Stone Judge Pillar + cool shadow disc at Stage 4 bridge entrance
            const judgePt = sampleBridgePoint(0.06, 0);
            const judgeGrp = new THREE.Group();
            judgeGrp.position.set(judgePt.x, 0.55, judgePt.z);
            const pillarMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92, flatShading: true });
            const pillarL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 6.2, 1.15), pillarMat);
            pillarL.position.set(-2.35, 3.1, 0);
            const pillarR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 6.2, 1.15), pillarMat);
            pillarR.position.set(2.35, 3.1, 0);
            const judgeLintel = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.85, 1.3), pillarMat);
            judgeLintel.position.set(0, 6.4, 0);
            const coolShadow = new THREE.Mesh(
                new THREE.CircleGeometry(3.2, 18),
                new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.42, depthWrite: false })
            );
            coolShadow.rotation.x = -Math.PI / 2;
            coolShadow.position.y = 0.34;
            judgeGrp.rotation.y = bridgeYaw;
            judgeGrp.add(pillarL, pillarR, judgeLintel, coolShadow);
            root.add(judgeGrp);
            mechanics.judgePillars.push({ stageNum, group: judgeGrp, x: judgePt.x, z: judgePt.z });

            // Friendly seated silhouettes around crackling Beach Campfire at Stage 4 Cove
            const seatCount = 4;
            for (let fs = 0; fs < seatCount; fs += 1) {
                const ang = (fs / seatCount) * Math.PI * 2 + 0.35;
                const sx = ix + Math.cos(ang) * 3.1;
                const sz = iz + Math.sin(ang) * 3.1;
                const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.72, 7), mats.terracotta);
                body.position.set(sx, iy + 0.66, sz);
                const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), mats.sand);
                head.position.set(sx, iy + 1.18, sz);
                root.add(body, head);
            }
            const coveFireMat = new THREE.MeshStandardMaterial({
                color: 0xfef08a,
                emissive: 0xf97316,
                emissiveIntensity: isAfterMode ? 0.55 : 1.75,
                roughness: 0.2
            });
            const coveFire = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), coveFireMat);
            coveFire.position.set(ix - dx * 2.6, iy + 0.92, iz - dz * 2.6);
            root.add(coveFire);
            mechanics.beachCampfires.push({
                stageNum,
                x: ix - dx * 2.6,
                z: iz - dz * 2.6,
                mesh: coveFire,
                mat: coveFireMat,
                lit: !isAfterMode
            });
            // Post-Session Empty Tomb Arch Flame carried down to light Kenya's beach campfire!
            if (isAfterMode) {
                const tombPt = sampleBridgePoint(0.28, 0);
                const tombMat = new THREE.MeshStandardMaterial({
                    color: 0xfef08a,
                    emissive: 0xf59e0b,
                    emissiveIntensity: 1.9,
                    roughness: 0.15
                });
                const tombFlame = new THREE.Mesh(new THREE.OctahedronGeometry(0.44, 0), tombMat);
                tombFlame.position.set(tombPt.x, 1.45, tombPt.z);
                root.add(tombFlame);
                mechanics.tombFlames.push({
                    stageNum,
                    x: tombPt.x,
                    y: 1.45,
                    z: tombPt.z,
                    mesh: tombFlame,
                    collected: false
                });
            }
        } else {
            // Backward-compatible default bridge preset for any future sessions without mechanicType
            const fracs = [0.08, 0.35, 0.62, 0.88];
            for (let b = 0; b < fracs.length; b += 1) {
                const pt = sampleBridgePoint(fracs[b], 0);
                addBoxPlat({
                    id: `s${stageNum}-b${b + 1}`,
                    type: b === 1 ? 'moving' : (b === 2 ? 'crumbling' : 'solid'),
                    x: pt.x,
                    y: pt.y,
                    z: pt.z,
                    w: 3.8,
                    h: 0.62,
                    d: 3.6,
                    axis: b === 1 ? 'lateral' : null,
                    amp: b === 1 ? 1.8 : 0,
                    speed: 1.15,
                    color: 0x9a6432
                });
            }
        }

        // Optional Hidden Ember Sprite on a scenic side-rock off Stage 2's bridge!
        if (st.hasHiddenSprite) {
            const sidePt = sampleBridgePoint(0.45, 6.2);
            addBoxPlat({
                id: 's2-sprite-rock',
                type: 'solid',
                x: sidePt.x,
                y: sidePt.y + 0.35,
                z: sidePt.z,
                w: 3.1,
                h: 0.72,
                d: 3.1,
                color: 0x78350f
            });
            const spriteMat = new THREE.MeshStandardMaterial({
                color: 0xfde047,
                emissive: 0xf59e0b,
                emissiveIntensity: 1.85,
                roughness: 0.15
            });
            const spriteMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), spriteMat);
            spriteMesh.position.set(sidePt.x, sidePt.y + 1.5, sidePt.z);
            root.add(spriteMesh);
            hiddenSpriteObj = {
                mesh: spriteMesh,
                x: sidePt.x,
                y: sidePt.y + 1.5,
                z: sidePt.z,
                collected: false
            };
        }

        // Golden Express Return Timber Boardwalk aligned cleanly along bridgeYaw!
        const retMat = new THREE.MeshStandardMaterial({
            color: 0xfde68a,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.65,
            transparent: true,
            opacity: 0.92
        });
        const retLen = Math.max(12, stageDist - CENTER_HUB_RADIUS - STAGE_ISLAND_RADIUS + 2.4);
        const retMidDist = (CENTER_HUB_RADIUS + stageDist - STAGE_ISLAND_RADIUS) * 0.5;
        const retX = dx * retMidDist + px * 3.85;
        const retZ = dz * retMidDist + pz * 3.85;
        const retY = 0.14 + iy * 0.5;
        const retMesh = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.34, retLen), retMat);
        retMesh.position.set(retX, retY, retZ);
        retMesh.rotation.y = bridgeYaw;
        retMesh.visible = false;

        for (let rb = -1; rb <= 1; rb += 1) {
            const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mats.lanternGlow);
            beacon.position.set(0, 0.85, rb * (retLen * 0.3));
            retMesh.add(beacon);
        }

        root.add(retMesh);
        const returnBridgePlat = {
            id: `s${stageNum}-return-bridge`,
            kind: 'box',
            type: 'return_bridge',
            stageNum,
            mesh: retMesh,
            mat: retMat,
            x: retX,
            y: retY,
            z: retZ,
            baseX: retX,
            baseY: retY,
            baseZ: retZ,
            prevX: retX,
            prevY: retY,
            prevZ: retZ,
            w: 2.65,
            h: 0.34,
            d: retLen,
            yaw: bridgeYaw,
            hasYaw: Math.abs(bridgeYaw) > 0.0001,
            cosYaw,
            sinYaw,
            solid: false,
            unlocked: false
        };
        platforms.push(returnBridgePlat);

        stageNodes.set(stageNum, {
            stageNum,
            def: st,
            mechanicType,
            landmarkStyle,
            landmarkGrp,
            islandX: ix,
            islandY: iy,
            islandZ: iz,
            dirX: dx,
            dirZ: dz,
            perpX: px,
            perpZ: pz,
            bridgeYaw,
            pedestalX: pedX,
            pedestalY: pedBaseY,
            pedestalZ: pedZ,
            bridgeStartX: dx * (CENTER_HUB_RADIUS - 0.8),
            bridgeStartZ: dz * (CENTER_HUB_RADIUS - 0.8),
            pedCrystal,
            pedMat,
            pedRing,
            chevronMeshes,
            bridgePlatforms,
            returnBridgePlat
        });
    }

    // 4. Lush InstancedMesh Nature (Trees, Bushes, Wildflowers, Boulders & Fireflies)
    const nature = populateLushInstancedNature(root, stageCenters, eco);

    return {
        root,
        layoutType,
        scenicHorizon,
        lighthouse,
        mechanics,
        tableGroup: hubBuilt.tableGroup,
        centerLantern: hubBuilt.centerLantern,
        turnInRing: hubBuilt.turnInRing,
        turnInRingMat: hubBuilt.turnInRingMat,
        seatLanterns: hubBuilt.seatLanterns,
        platforms,
        sweepers,
        stageNodes,
        hiddenSpriteObj,
        islandFoams,
        signboards,
        craftedLandmarks,
        natureGroup: nature.natureGroup,
        natureSwayGroup: nature.natureSwayGroup,
        treeTrunksInst: nature.treeTrunksInst,
        treeCanopyLowInst: nature.treeCanopyLowInst,
        treeCanopyHighInst: nature.treeCanopyHighInst,
        bushesInst: nature.bushesInst,
        flowersInst: nature.flowersInst,
        bouldersInst: nature.bouldersInst,
        fireflyInst: nature.fireflyInst,
        natureStats: nature.natureStats,
        dispose() {
            if (scenicHorizon && typeof scenicHorizon.dispose === 'function') {
                scenicHorizon.dispose();
            }
            disposeObjectTree(root);
        }
    };
}

function buildPlayerAvatarGroup(avatarConfig, displayName = '') {
    const group = new THREE.Group();
    const _createAvatar = typeof createActivePlayerAvatar === 'function'
        ? createActivePlayerAvatar
        : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createActivePlayerAvatar);
    const builtAvatar = typeof _createAvatar === 'function' ? _createAvatar(THREE, {
        avatarConfig: avatarConfig || null,
        displayName: displayName || 'Friend',
        scale: 1.0,
        showNameTag: true
    }) : null;
    let avatarParts = builtAvatar ? builtAvatar.avatarParts : null;
    if (builtAvatar && builtAvatar.group) {
        group.add(builtAvatar.group);
        group.userData = group.userData || {};
        group.userData.appliedAvatarConfig = { ...builtAvatar.avatarConfig };
        group.userData.displayName = builtAvatar.displayName;
    } else {
        const api = resolveAvatarApi();
        if (api && typeof api.buildAvatarParts === 'function') {
            try {
                const sanitized = typeof api.sanitize === 'function' ? api.sanitize(avatarConfig) : avatarConfig;
                avatarParts = api.buildAvatarParts(THREE, sanitized);
                group.add(avatarParts);
            } catch (_e) { avatarParts = null; }
        }
        if (!avatarParts) {
            const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.05, 8), new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.72, flatShading: true }));
            cloak.position.y = 0.62;
            const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfde6c4, roughness: 0.65 }));
            head.position.y = 1.32;
            group.add(cloak, head);
        }
    }

    // Floating "Fit-In Mask" visor badge (snaps onto avatar when stepping into Stage 3 spotlights!)
    const maskVisor = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.24, 0.14),
        new THREE.MeshStandardMaterial({
            color: 0xe879f9,
            emissive: 0xc026d3,
            emissiveIntensity: 1.25,
            roughness: 0.25
        })
    );
    maskVisor.name = 'AvatarFitInMaskVisor';
    maskVisor.position.set(0, 1.36, 0.26);
    maskVisor.visible = false;
    group.add(maskVisor);

    // Orbiting carried Stage Spark orb (visible when carrying a completed Stage Spark back to the Center Hub!)
    const sparkOrb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.28, 0),
        new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0xf59e0b,
            emissiveIntensity: 2.1
        })
    );
    sparkOrb.position.set(0.65, 1.65, 0);
    sparkOrb.visible = false;
    group.add(sparkOrb);

    // Crisp drop-shadow landing blob directly underneath avatar
    const shadowBlob = new THREE.Mesh(
        new THREE.CircleGeometry(0.55, 16),
        new THREE.MeshBasicMaterial({
            color: 0x020617,
            transparent: true,
            opacity: 0.36,
            depthWrite: false
        })
    );
    shadowBlob.rotation.x = -Math.PI / 2;
    shadowBlob.position.y = 0.04;

    return { group, avatarParts, maskVisor, sparkOrb, shadowBlob };
}

export const KoinoniaAlphaHubEngine = {
    isOpenFlag: false,
    campaign: null,
    options: null,
    overlayEl: null,
    canvasEl: null,
    hudEl: null,
    modalEl: null,
    renderer: null,
    scene: null,
    camera: null,
    world: null,
    player: null,
    audio: null,
    rafId: null,
    lastFrameMs: 0,
    elapsedTotal: 0,
    // Reusable scratch vectors (ZERO per-frame allocations)
    _vel: null,
    _moveVec: null,
    _camTarget: null,
    _boundKeyDown: null,
    _boundKeyUp: null,
    _boundResize: null,
    _boundVisChange: null,
    _boundClick: null,
    _boundInput: null,
    _boundWheel: null,
    _boundPointerDown: null,
    _boundPointerMove: null,
    _boundPointerUp: null,
    cameraState: {
        dist: CAM_DEFAULT_DIST,
        defaultDist: CAM_DEFAULT_DIST,
        minDist: CAM_MIN_DIST,
        maxDist: CAM_MAX_DIST,
        overviewDist: CAM_OVERVIEW_DIST,
        overviewActive: false,
        yaw: 0,
        pitch: CAM_DEFAULT_PITCH,
        minPitch: CAM_MIN_PITCH,
        maxPitch: CAM_MAX_PITCH
    },
    input: {
        keys: new Set(),
        joyActive: false,
        joyPointerId: null,
        joyOriginX: 0,
        joyOriginY: 0,
        joyFloatX: 0,
        joyFloatY: 0,
        joyWasEdge: false,
        joyX: 0,
        joyY: 0,
        camPointers: new Map(),
        lastPinchDist: null
    },
    // Future 2–4P Co-Op scaffold
    coopHooks: {
        roomId: null,
        remotePeers: new Map()
    },
    runState: {
        phase: 'briefing', // 'briefing' | 'playing' | 'gate' | 'finished'
        activeStageNum: 1,
        completedStages: new Set(),
        carryingSparkStage: null,
        stageSparkReady: false,
        activeGateStageNum: null,
        activeGateIndex: 0,
        gateOtherOpen: false,
        gateOtherDraft: '',
        gateOtherError: '',
        gateSparkFeedback: '',
        gateSparkPendingAdvance: false,
        hudSparkToast: '',
        hudSparkToastTimer: 0,
        gateWrongFeedback: '',
        gateShuffleSalt: 1,
        lanternCharges: MASTERY_MAX_CHARGES,
        masteryLockoutSec: 0,
        timerPaused: true,
        elapsedMs: 0,
        fallsCount: 0,
        spriteFound: false,
        coyoteTimer: 0,
        jumpBufferTimer: 0,
        dashTimer: 0,
        dashCooldown: 0,
        invulnTimer: 0,
        grounded: true,
        groundPlatform: null,
        facingYaw: 0,
        responsesByQuestionId: new Map(),
        serverResult: null,
        mechanic: null
    },

    isOpen() {
        return Boolean(this.isOpenFlag);
    },

    open(campaignDef, opts = {}) {
        if (!campaignDef || !Array.isArray(campaignDef.stages) || campaignDef.stages.length === 0) {
            return false;
        }
        if (this.isOpenFlag) {
            this.close();
        }
        if (typeof document === 'undefined' || !document.body) {
            return false;
        }

        this.campaign = campaignDef;
        this.options = opts && typeof opts === 'object' ? opts : {};
        this.isOpenFlag = true;
        this.elapsedTotal = 0;

        this._vel = new THREE.Vector3(0, 0, 0);
        this._moveVec = new THREE.Vector3(0, 0, 0);
        this._camTarget = new THREE.Vector3(0, 10, 17);
        this.cameraState = {
            dist: CAM_DEFAULT_DIST,
            defaultDist: CAM_DEFAULT_DIST,
            minDist: CAM_MIN_DIST,
            maxDist: CAM_MAX_DIST,
            overviewDist: CAM_OVERVIEW_DIST,
            overviewActive: false,
            yaw: 0,
            pitch: CAM_DEFAULT_PITCH,
            minPitch: CAM_MIN_PITCH,
            maxPitch: CAM_MAX_PITCH
        };

        this.input.keys.clear();
        this.input.joyActive = false;
        this.input.joyPointerId = null;
        this.input.joyX = 0;
        this.input.joyY = 0;
        this.input.camPointers.clear();
        this.input.lastPinchDist = null;

        // Hydrate checkpoint & prior private responses
        const cp = this.options.checkpoint || null;
        const startStage = cp && Number.isInteger(Number(cp.stageNum || cp.actNum))
            ? clamp(Number(cp.stageNum || cp.actNum), 1, 4)
            : 1;
        const completedSet = new Set();
        for (let s = 1; s < startStage; s += 1) completedSet.add(s);

        const respMap = new Map();
        const existingList = Array.isArray(this.options.existingResponses) ? this.options.existingResponses : [];
        for (let i = 0; i < existingList.length; i += 1) {
            const r = existingList[i];
            if (r && r.questionId && r.selectedChoiceKey) {
                respMap.set(String(r.questionId), {
                    questionId: String(r.questionId),
                    selectedChoiceKey: String(r.selectedChoiceKey),
                    customAnswerText: r.customAnswerText ? String(r.customAnswerText) : null
                });
            }
        }

        this.runState = {
            phase: 'briefing',
            activeStageNum: startStage,
            completedStages: completedSet,
            carryingSparkStage: null,
            stageSparkReady: false,
            activeGateStageNum: null,
            activeGateIndex: 0,
            gateOtherOpen: false,
            gateOtherDraft: '',
            gateOtherError: '',
            gateSparkFeedback: '',
            gateSparkPendingAdvance: false,
            hudSparkToast: '',
            hudSparkToastTimer: 0,
            gateWrongFeedback: '',
            gateShuffleSalt: 1,
            lanternCharges: MASTERY_MAX_CHARGES,
            masteryLockoutSec: 0,
            timerPaused: true,
            elapsedMs: cp ? Math.max(0, Number(cp.elapsedMs) || 0) : 0,
            fallsCount: cp ? Math.max(0, Number(cp.fallsCount) || 0) : 0,
            spriteFound: Boolean(cp && cp.spriteFound),
            coyoteTimer: 0,
            jumpBufferTimer: 0,
            dashTimer: 0,
            dashCooldown: 0,
            invulnTimer: 0,
            grounded: true,
            groundPlatform: null,
            facingYaw: 0,
            responsesByQuestionId: respMap,
            serverResult: null,
            mechanic: {
                bucketLevel: 24,
                bucketPeak: 24,
                bucketLeakRate: 7.0,
                bucketSealed: false,
                visitedOrbCategories: new Set(),
                maskDebuffActive: false,
                maskShattered: false,
                clock24hMinutes: 24 * 60,
                welcomeSeatsLit: false,
                bcAdCrossed: false,
                scrollsCollected: 0,
                scrollsTotal: 3,
                villagerLanternLit: false,
                courtShotAttempted: false,
                courtPerformanceDim: false,
                courtPerformanceMeter: 75,
                courtUnconditionalLit: false,
                beStillTriggered: false,
                tombFlameCarried: false,
                campfireLit: campaignDef.mode !== 'after',
                lastHintText: ''
            }
        };

        this.audio = createAudioHelper(Boolean(this.options.muted));
        this.mountOverlayDOM();

        if (!this.initThreeScene()) {
            this.dispose();
            return false;
        }

        this.syncStageVisualStates();
        this.bindEvents();
        this.renderHud();
        this.renderBriefingModal();
        this.startLoop();
        return true;
    },

    mountOverlayDOM() {
        const existing = document.getElementById(HUB_OVERLAY_ID);
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

        const overlay = document.createElement('div');
        overlay.id = HUB_OVERLAY_ID;
        overlay.className = 'kah-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', `${this.campaign.title} Mini-Island`);
        const mc = resolveMobileControls();
        const actionBtnsHtml = (mc && typeof mc.renderProActionButtonsHtml === 'function')
            ? mc.renderProActionButtonsHtml({
                wrapperClass: 'kah-action-btns kmc-action-arc',
                jumpAttr: 'data-kah-jump="1"',
                dashAttr: 'data-kah-dash="1"',
                jumpClass: 'kah-action-btn kah-action-btn--jump',
                dashClass: 'kah-action-btn kah-action-btn--dash'
            })
            : fallbackProActionButtonsHtml();

        overlay.innerHTML = `
            <canvas class="kah-canvas" data-kah-canvas="1"></canvas>
            <div class="kah-hud" data-kah-hud="1"></div>
            <div class="kah-controls" data-kah-controls="1">
                <div class="kah-joy-zone kmc-joy-zone" data-kah-joy-zone="1" aria-label="Move Joystick Zone">
                    <div class="kah-joystick kmc-joy-pad" data-kah-joystick="1" aria-label="Move Joystick">
                        <div class="kah-joystick__knob kmc-joy-knob" data-kah-joystick-knob="1"></div>
                    </div>
                </div>
                ${actionBtnsHtml}
            </div>
            <div class="kah-modal-backdrop" data-kah-modal="1" hidden></div>
        `;
        document.body.appendChild(overlay);
        this.overlayEl = overlay;
        this.canvasEl = overlay.querySelector('[data-kah-canvas]');
        this.hudEl = overlay.querySelector('[data-kah-hud]');
        this.modalEl = overlay.querySelector('[data-kah-modal]');
    },

    initThreeScene() {
        const eco = String(this.options.graphicsMode || 'standard').toLowerCase() === 'eco';
        const isRestMode = Boolean(this.options.isRestMode);
        try {
            // Default WebGL backbuffer — NEVER set preserveDrawingBuffer: true
            const renderer = new THREE.WebGLRenderer({
                canvas: this.canvasEl,
                antialias: !eco,
                powerPreference: 'high-performance'
            });
            const dpr = Math.min(eco ? 1.25 : 2, Number(window.devicePixelRatio) || 1);
            renderer.setPixelRatio(dpr);
            renderer.setSize(window.innerWidth || 1024, window.innerHeight || 768, false);
            if ('shadowMap' in renderer && renderer.shadowMap) {
                renderer.shadowMap.enabled = !eco;
                if (THREE.PCFShadowMap) renderer.shadowMap.type = THREE.PCFShadowMap;
            }
            this.renderer = renderer;
        } catch (_err) {
            return false;
        }

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(isRestMode ? 0x111833 : 0x2a2442, 0.0022);
        this.scene = scene;

        const camera = new THREE.PerspectiveCamera(
            54,
            (window.innerWidth || 1024) / Math.max(1, window.innerHeight || 768),
            0.25,
            480
        );
        const horiz = this.cameraState.dist * Math.cos(this.cameraState.pitch);
        const elev = this.cameraState.dist * Math.sin(this.cameraState.pitch);
        camera.position.set(0, 1.4 + elev, 4.6 + horiz);
        camera.lookAt(0, 1.4, 4.6);
        this.camera = camera;

        // Main-Map Crisp Renderer & Lighting Rig (SRGBColorSpace + ACESFilmicToneMapping + warm sun/hemi/fill)
        const _applyLight = typeof applyMainMapLightingAndAtmosphere === 'function'
            ? applyMainMapLightingAndAtmosphere
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.applyMainMapLightingAndAtmosphere);
        if (typeof _applyLight === 'function') {
            this.lightingHandle = _applyLight(THREE, scene, this.renderer, {
                preset: isRestMode ? 'twilight' : 'golden',
                ecoGraphics: eco,
                isRestMode,
                hemiSky: isRestMode ? 0x93c5fd : 0xffe4c4,
                hemiGround: 0x2c3c4c,
                hemiIntensity: isRestMode ? 0.72 : 1.05,
                sunHex: isRestMode ? 0xbfdbfe : 0xffd59e,
                sunIntensity: isRestMode ? 0.95 : 1.75,
                sunPosition: [28, 38, 22],
                addFog: false,
                exposure: isRestMode ? 0.98 : 1.12
            });
        } else {
            const hemi = new THREE.HemisphereLight(isRestMode ? 0x93c5fd : 0xffe4c4, 0x2c3c4c, isRestMode ? 0.7 : 1.05);
            const sun = new THREE.DirectionalLight(isRestMode ? 0xbfdbfe : 0xffd59e, isRestMode ? 0.9 : 1.75);
            sun.position.set(28, 38, 22);
            scene.add(hemi, sun);
        }

        // Main-Map Camera Rig (syncs with cameraState orbit/zoom/follow)
        const _createRig = typeof createMainMapCameraRig === 'function'
            ? createMainMapCameraRig
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createMainMapCameraRig);
        this.cameraRig = typeof _createRig === 'function' ? _createRig({
            azimuth: this.cameraState.yaw,
            elevation: this.cameraState.pitch,
            radius: this.cameraState.dist,
            minRadius: 7.5,
            maxRadius: 42.0,
            lookY: 1.4,
            followYOffset: 1.4
        }) : null;

        this.world = buildMiniIslandGeometry(scene, this.campaign, { ecoGraphics: eco, isRestMode });

        const player = buildPlayerAvatarGroup(this.options.avatarConfig || this.options.avatar || null, this.options.displayName || '');
        player.group.position.set(0, 0.3, 4.6);
        scene.add(player.group);
        scene.add(player.shadowBlob);
        this.player = player;

        return true;
    },

    handleResize() {
        if (!this.renderer || !this.camera) return;
        const vv = typeof window !== 'undefined' ? window.visualViewport : null;
        const w = (vv && Number(vv.width) > 0 ? Math.round(vv.width) : (window.innerWidth || 1024));
        const h = Math.max(1, (vv && Number(vv.height) > 0 ? Math.round(vv.height) : (window.innerHeight || 768)));
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h, false);
    },

    closeModalCleanly() {
        if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function') {
            try { document.activeElement.blur(); } catch (_e) {}
        }
        if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
            try { window.scrollTo(0, 0); } catch (_e) {}
        }
        if (this.modalEl) {
            this.modalEl.hidden = true;
            this.modalEl.innerHTML = '';
        }
        this.handleResize();
    },

    setCameraDistance(nextDist) {
        const cs = this.cameraState;
        cs.dist = clamp(Number(nextDist) || cs.defaultDist, cs.minDist, cs.maxDist);
        if (Math.abs(cs.dist - cs.overviewDist) > 1.0) {
            cs.overviewActive = false;
        }
        return cs.dist;
    },

    adjustCameraZoom(delta) {
        const cs = this.cameraState;
        cs.overviewActive = false;
        cs.dist = clamp(cs.dist + (Number(delta) || 0), cs.minDist, cs.maxDist);
        return cs.dist;
    },

    toggleCameraOverview() {
        const cs = this.cameraState;
        cs.overviewActive = !cs.overviewActive;
        if (cs.overviewActive) {
            cs.dist = cs.overviewDist;
            cs.pitch = CAM_OVERVIEW_PITCH;
        } else {
            cs.dist = cs.defaultDist;
            cs.pitch = CAM_DEFAULT_PITCH;
        }
        this.renderHud();
        return cs.overviewActive;
    },

    orbitCamera(deltaYaw, deltaPitch = 0) {
        const cs = this.cameraState;
        cs.yaw += Number(deltaYaw) || 0;
        cs.pitch = clamp(cs.pitch + (Number(deltaPitch) || 0), cs.minPitch, cs.maxPitch);
    },

    handlePinchZoom(prevDist, nextDist) {
        const p = Number(prevDist) || 0;
        const n = Number(nextDist) || 0;
        if (p <= 0 || n <= 0) return this.cameraState.dist;
        const delta = (p - n) * 0.06;
        return this.adjustCameraZoom(delta);
    },

    getActiveStageDef() {
        if (!this.campaign || !Array.isArray(this.campaign.stages)) return null;
        return this.campaign.stages.find((s) => Number(s.stageNum) === Number(this.runState.activeStageNum))
            || this.campaign.stages[0]
            || null;
    },

    syncStageVisualStates() {
        if (!this.world) return;
        const rs = this.runState;

        // Light up Center Hub Stage Lantern Pedestals + rising golden sparks for completed stages
        for (let i = 0; i < this.world.seatLanterns.length; i += 1) {
            const seat = this.world.seatLanterns[i];
            const isLit = rs.completedStages.has(i + 1);
            seat.lit = isLit;
            if (seat.mat && seat.mat.color && typeof seat.mat.color.setHex === 'function') {
                seat.mat.color.setHex(isLit ? 0xfef08a : 0x475569);
                if (seat.mat.emissive && typeof seat.mat.emissive.setHex === 'function') {
                    seat.mat.emissive.setHex(isLit ? 0xf59e0b : 0x0f172a);
                }
                seat.mat.emissiveIntensity = isLit ? 1.95 : 0.15;
            }
            if (seat.sparkCone) {
                seat.sparkCone.visible = isLit;
                if (seat.sparkMat) seat.sparkMat.opacity = isLit ? 0.65 : 0.0;
            }
        }

        // Illuminate active stage bridge & chevrons; reverse chevrons to gold & show express return boardwalk when carrying spark
        for (const [stageNum, node] of this.world.stageNodes.entries()) {
            const isUnlocked = stageNum <= rs.activeStageNum || rs.completedStages.has(stageNum);
            const isCurrent = stageNum === rs.activeStageNum && !rs.carryingSparkStage;
            const isCarryingThis = rs.carryingSparkStage === stageNum;
            const mech = rs.mechanic || {};

            for (let i = 0; i < node.bridgePlatforms.length; i += 1) {
                const bp = node.bridgePlatforms[i];
                if (bp.isTruthStone && this.campaign && this.campaign.mode === 'after' && !mech.maskShattered) {
                    bp.unlocked = false;
                    bp.solid = false;
                    if (bp.mesh) bp.mesh.visible = false;
                    continue;
                }
                bp.unlocked = isUnlocked;
                bp.solid = isUnlocked && bp.crumbleState !== 'dropped';
                if (bp.mesh && bp.crumbleState !== 'dropped') bp.mesh.visible = true;
                if (bp.mat) {
                    bp.mat.opacity = isUnlocked ? 0.96 : 0.3;
                    bp.mat.emissiveIntensity = isCurrent ? 0.5 : (isUnlocked ? 0.24 : 0.05);
                }
            }
            for (let c = 0; c < node.chevronMeshes.length; c += 1) {
                const ch = node.chevronMeshes[c];
                if (isCarryingThis) {
                    ch.mesh.rotation.z = ch.yawIn;
                    if (ch.mat.color && typeof ch.mat.color.setHex === 'function') ch.mat.color.setHex(0xfde047);
                    ch.mat.opacity = 0.92;
                } else {
                    ch.mesh.rotation.z = ch.yawOut;
                    if (ch.mat.color && typeof ch.mat.color.setHex === 'function') ch.mat.color.setHex(ch.accentInt);
                    ch.mat.opacity = isCurrent ? 0.88 : 0.12;
                }
            }
            if (node.returnBridgePlat) {
                const showRet = isCarryingThis || rs.completedStages.has(stageNum);
                node.returnBridgePlat.unlocked = showRet;
                node.returnBridgePlat.solid = showRet;
                if (node.returnBridgePlat.mesh) node.returnBridgePlat.mesh.visible = showRet;
            }
        }

        if (this.player && this.player.sparkOrb) {
            this.player.sparkOrb.visible = Boolean(rs.carryingSparkStage);
        }
        if (this.world.hiddenSpriteObj && this.world.hiddenSpriteObj.mesh) {
            this.world.hiddenSpriteObj.collected = Boolean(rs.spriteFound);
            this.world.hiddenSpriteObj.mesh.visible = !rs.spriteFound;
        }
    },

    beginPlaying() {
        this.runState.phase = 'playing';
        this.runState.timerPaused = false;
        this.closeModalCleanly();
        this.syncStageVisualStates();
        this.renderHud();
    },

    showStoryToast(msg, durationSec = 3.8) {
        if (!msg) return;
        const rs = this.runState;
        rs.hudSparkToast = String(msg);
        rs.hudSparkToastTimer = durationSec;
        if (rs.mechanic) rs.mechanic.lastHintText = String(msg);
        this.renderHud();
    },

    triggerCourtShot() {
        const rs = this.runState;
        const mech = rs.mechanic;
        if (!mech || !this.world || !this.world.mechanics) return false;
        if (mech.courtUnconditionalLit) {
            this.showStoryToast('Swish! Loved win or lose — already enough!', 3.6);
            if (this.audio) this.audio.playCorrect();
            return true;
        }
        mech.courtShotAttempted = true;
        mech.courtPerformanceDim = true;
        mech.courtPerformanceMeter = 18;
        if (this.audio) this.audio.playWrong();
        this.showStoryToast('Performance Meter flickered dim! Touch the Unconditional Rim Beacon beside the court.', 4.4);
        return true;
    },

    activateUnconditionalBeacon(courtPad) {
        const rs = this.runState;
        const mech = rs.mechanic;
        if (!mech || mech.courtUnconditionalLit) return false;
        mech.courtUnconditionalLit = true;
        mech.courtPerformanceDim = false;
        mech.courtPerformanceMeter = 100;
        if (courtPad) {
            courtPad.litGold = true;
            if (courtPad.shotMat && courtPad.shotMat.color && typeof courtPad.shotMat.color.setHex === 'function') {
                courtPad.shotMat.color.setHex(0xfbbf24);
            }
            if (courtPad.landmarkGrp && typeof courtPad.landmarkGrp.traverse === 'function') {
                courtPad.landmarkGrp.traverse((n) => {
                    if (n && n.material && n.material.emissive && typeof n.material.emissive.setHex === 'function') {
                        n.material.emissive.setHex(0xd97706);
                        n.material.emissiveIntensity = 0.72;
                    }
                });
            }
        }
        if (this.audio) this.audio.playTurnIn();
        this.showStoryToast('Loved win or lose — already enough! Golden Rim locked & Gate unlocked.', 4.6);
        return true;
    },

    triggerBeStillBeacon(beaconObj = null) {
        const rs = this.runState;
        const mech = rs.mechanic;
        if (!mech || mech.beStillTriggered) return false;
        mech.beStillTriggered = true;
        const targetBeacon = beaconObj || (this.world && this.world.mechanics && this.world.mechanics.beStillBeacons[0]) || null;
        if (targetBeacon) {
            targetBeacon.triggered = true;
            targetBeacon.rippleProgress = 0.01;
            if (targetBeacon.rippleRing) targetBeacon.rippleRing.visible = true;
            if (targetBeacon.beaconMesh) targetBeacon.beaconMesh.visible = false;
        }
        if (this.world && this.world.scenicHorizon && typeof this.world.scenicHorizon.setWaveScale === 'function') {
            this.world.scenicHorizon.setWaveScale(0.18);
        }
        if (this.audio) this.audio.playTurnIn();
        this.showStoryToast('Be still! — The stormy waves flattened into starry calm water.', 4.6);
        return true;
    },

    isStagePedestalMechanicReady(stageNum) {
        const rs = this.runState;
        const mech = rs.mechanic;
        if (!mech || !this.world) return { ready: true, hint: '' };
        const node = this.world.stageNodes.get(stageNum);
        if (!node) return { ready: true, hint: '' };
        const isAfter = Boolean(this.campaign && this.campaign.mode === 'after');
        if (isAfter && node.mechanicType === 'leaking_bucket' && !mech.bucketSealed) {
            return { ready: false, hint: 'Seal your Steady Light at the Living Flame Fountain midway on the bridge first!' };
        }
        if (isAfter && node.mechanicType === 'fame_bc_ad_pier' && (mech.scrollsCollected < mech.scrollsTotal || !mech.villagerLanternLit)) {
            return {
                ready: false,
                hint: `Gather all 3 Eyewitness Scrolls (${mech.scrollsCollected}/3) & light the Overlooked Villager Lantern (${mech.villagerLanternLit ? 1 : 0}/1) first!`
            };
        }
        if (isAfter && node.mechanicType === 'unconditional_court' && !mech.courtUnconditionalLit) {
            return { ready: false, hint: 'Touch the golden Unconditional Rim Beacon beside the court to unlock this Gate!' };
        }
        if (isAfter && node.mechanicType === 'storm_boats_be_still' && !mech.beStillTriggered) {
            return { ready: false, hint: 'Reach the mid-sea "Be Still!" Beacon on the middle boat to calm the storm first!' };
        }
        return { ready: true, hint: '' };
    },

    requestJump() {
        if (this.runState.phase !== 'playing') return;
        // On Unconditional Court, pressing JUMP while standing inside the free-throw shot circle also triggers a shot!
        if (this.player && this.world && this.world.mechanics && this.world.mechanics.courtPads.length > 0) {
            const pPos = this.player.group.position;
            for (let i = 0; i < this.world.mechanics.courtPads.length; i += 1) {
                const cp = this.world.mechanics.courtPads[i];
                if (cp.stageNum === this.runState.activeStageNum
                    && Math.hypot(pPos.x - cp.shotX, pPos.z - cp.shotZ) <= cp.shotRadius) {
                    this.triggerCourtShot();
                    break;
                }
            }
        }
        this.runState.jumpBufferTimer = JUMP_BUFFER_SEC;
        const mc = resolveMobileControls();
        if (mc && typeof mc.triggerControlFeedback === 'function') {
            mc.triggerControlFeedback('jump', !(this.audio && this.audio.muted));
        }
    },

    requestDash() {
        if (this.runState.phase !== 'playing') return;
        if (this.runState.dashCooldown > 0) return;
        // Directional dash: orient immediately along camera-relative joystick/key vector
        let rawIx = this.input.joyX || 0;
        let rawIz = this.input.joyY || 0;
        if (this.input.keys.has('KeyA') || this.input.keys.has('ArrowLeft')) rawIx -= 1;
        if (this.input.keys.has('KeyD') || this.input.keys.has('ArrowRight')) rawIx += 1;
        if (this.input.keys.has('KeyW') || this.input.keys.has('ArrowUp')) rawIz -= 1;
        if (this.input.keys.has('KeyS') || this.input.keys.has('ArrowDown')) rawIz += 1;
        const mag = Math.hypot(rawIx, rawIz);
        let dx = Math.sin(this.runState.facingYaw || 0);
        let dz = Math.cos(this.runState.facingYaw || 0);
        if (mag > 0.1) {
            const norm = 1 / mag;
            const lx = rawIx * norm;
            const lz = rawIz * norm;
            const yaw = (this.cameraState && Number(this.cameraState.yaw)) || 0;
            const cosY = Math.cos(yaw);
            const sinY = Math.sin(yaw);
            dx = lx * cosY + lz * sinY;
            dz = -lx * sinY + lz * cosY;
            this.runState.facingYaw = Math.atan2(dx, dz);
            if (this.player && this.player.group) this.player.group.rotation.y = this.runState.facingYaw;
        }
        this.runState.dashDirX = dx;
        this.runState.dashDirZ = dz;
        this.runState.dashTimer = DASH_DURATION_SEC;
        this.runState.dashCooldown = DASH_COOLDOWN_SEC;
        this.runState._dashRingCooling = true;
        if (this._vel) {
            this._vel.x = dx * DASH_SPEED;
            this._vel.z = dz * DASH_SPEED;
        }
        if (this.audio) this.audio.playDash();
        const mc = resolveMobileControls();
        if (mc && typeof mc.triggerControlFeedback === 'function') {
            mc.triggerControlFeedback('dash', !(this.audio && this.audio.muted));
        }
        if (mc && typeof mc.updateDashCooldownRing === 'function' && this.overlayEl) {
            mc.updateDashCooldownRing(this.overlayEl, 0);
        }
    },

    openStageGateModal(stageNum) {
        const node = this.world && this.world.stageNodes.get(stageNum);
        if (!node || !node.def || !Array.isArray(node.def.gates)) return;
        const gates = node.def.gates;
        let firstIdx = 0;
        for (let i = 0; i < gates.length; i += 1) {
            if (!this.runState.responsesByQuestionId.has(gates[i].questionId)) {
                firstIdx = i;
                break;
            }
        }

        // AUTO-PAUSE timer whenever a Conversation / Mastery Gate opens!
        this.runState.phase = 'gate';
        this.runState.timerPaused = true;
        this.runState.activeGateStageNum = stageNum;
        this.runState.activeGateIndex = firstIdx;
        this.runState.gateOtherOpen = false;
        this.runState.gateOtherDraft = '';
        this.runState.gateOtherError = '';
        this.runState.gateSparkFeedback = '';
        this.runState.gateSparkPendingAdvance = false;
        this.runState.gateWrongFeedback = '';
        this.runState.lanternCharges = MASTERY_MAX_CHARGES;
        this.runState.masteryLockoutSec = 0;
        this.input.keys.clear();
        this.input.joyX = 0;
        this.input.joyY = 0;
        if (this.audio) this.audio.playGateOpen();
        this.renderHud();
        this.renderActiveGateModal();
    },

    getCurrentGateObject() {
        const rs = this.runState;
        const node = this.world && this.world.stageNodes.get(rs.activeGateStageNum);
        if (!node || !node.def || !Array.isArray(node.def.gates)) return null;
        return node.def.gates[rs.activeGateIndex] || null;
    },

    // Unified single gate completion path for BOTH preset choices AND custom "Other" answers!
    completeGateAnswer(gate, choiceKey, customText = null) {
        const rs = this.runState;
        if (rs.phase !== 'gate' || !gate) return false;

        let cleanCustom = null;
        if (choiceKey === 'other') {
            if (!gate.allowOther) return false;
            cleanCustom = String(customText == null ? '' : customText)
                .replace(/[<>]/g, '')
                .replace(/[\u0000-\u001F\u007F]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 240);
            if (cleanCustom.length < 2) {
                rs.gateOtherOpen = true;
                rs.gateOtherError = 'Please write at least 2 characters for your own answer.';
                this.renderActiveGateModal();
                return false;
            }
        }

        const answerRecord = {
            questionId: gate.questionId,
            selectedChoiceKey: choiceKey,
            customAnswerText: cleanCustom
        };
        rs.responsesByQuestionId.set(gate.questionId, answerRecord);
        rs.gateOtherOpen = false;
        rs.gateOtherDraft = '';
        rs.gateOtherError = '';
        rs.gateWrongFeedback = '';
        rs.gateSparkPendingAdvance = false;

        const sessNum = Number(this.campaign && this.campaign.sessionNumber) || 1;
        const sparkMsg = gate.spark || `Response saved privately to your Session ${sessNum} Table Card!`;
        rs.gateSparkFeedback = sparkMsg;
        rs.hudSparkToast = sparkMsg;
        rs.hudSparkToastTimer = 4.5;
        if (this.audio) this.audio.playCorrect();

        // Dispatch/queue private response asynchronously (never blocks progression offline/pending!)
        if (typeof this.options.onSaveResponses === 'function') {
            try {
                void this.options.onSaveResponses({
                    sessionNumber: sessNum,
                    mode: this.campaign.mode,
                    responses: [answerRecord]
                });
            } catch (_e) {}
        }

        // Immediately advance to the next gate in this Stage, OR ignite Stage Spark & return to Center!
        const stageNum = rs.activeGateStageNum;
        const node = this.world && this.world.stageNodes.get(stageNum);
        const gates = (node && node.def && Array.isArray(node.def.gates)) ? node.def.gates : [];

        if (rs.activeGateIndex + 1 < gates.length) {
            rs.activeGateIndex += 1;
            this.renderHud();
            this.renderActiveGateModal();
            return true;
        }

        // Final gate in this Stage cleared -> ignite Stage Spark, close modal cleanly & light return beacons!
        rs.carryingSparkStage = stageNum;
        rs.stageSparkReady = true;
        rs.activeGateStageNum = null;
        rs.phase = 'playing';
        rs.timerPaused = false;
        this.closeModalCleanly();
        this.syncStageVisualStates();
        this.renderHud();
        return true;
    },

    async handleGateChoice(choiceKey, customText = null) {
        const rs = this.runState;
        if (rs.phase !== 'gate') return false;
        const gate = this.getCurrentGateObject();
        if (!gate) return false;

        // Cooldown lockout check for Mastery Locks
        if (rs.masteryLockoutSec > 0) return false;

        // If user tapped "Other (My Own Answer)" option -> select "Other" & reveal private textarea
        if (choiceKey === 'other' && gate.allowOther && customText === null) {
            rs.gateOtherOpen = true;
            rs.gateOtherError = '';
            rs.gateWrongFeedback = '';
            this.renderActiveGateModal();
            return true;
        }

        // Mastery Lock check (Post-Session M1–M6)
        if (gate.kind === 'mastery' || gate.kind === 'mastery_wordbank') {
            if (choiceKey !== gate.correctChoiceKey) {
                rs.lanternCharges = Math.max(0, rs.lanternCharges - 1);
                rs.fallsCount += 1;
                rs.gateShuffleSalt += 1;
                if (this.audio) this.audio.playWrong();

                if (rs.lanternCharges <= 0) {
                    // Out of Lantern Charges -> reset to start of this Stage's bridge!
                    const stNode = this.world && this.world.stageNodes.get(rs.activeGateStageNum);
                    rs.phase = 'playing';
                    rs.timerPaused = false;
                    rs.activeGateStageNum = null;
                    rs.lanternCharges = MASTERY_MAX_CHARGES;
                    rs.masteryLockoutSec = 0;
                    rs.gateWrongFeedback = '';
                    if (this.player && stNode) {
                        this.player.group.position.set(stNode.bridgeStartX, 0.45, stNode.bridgeStartZ);
                        this._vel.set(0, 0, 0);
                    }
                    this.closeModalCleanly();
                    this.renderHud();
                    return false;
                }

                rs.masteryLockoutSec = MASTERY_COOLDOWN_SEC;
                rs.gateWrongFeedback = `Not quite — -1 Lantern Charge (${rs.lanternCharges}/${MASTERY_MAX_CHARGES} left). Choices reshuffled after 3s cooldown!`;
                this.renderActiveGateModal();
                return false;
            }
        }

        return this.completeGateAnswer(gate, choiceKey, customText);
    },

    // Kept for backward compatibility with callers that explicitly call advanceAfterGateSpark()
    advanceAfterGateSpark() {
        const rs = this.runState;
        if (!rs.gateSparkPendingAdvance) return;
        const node = this.world && this.world.stageNodes.get(rs.activeGateStageNum);
        if (!node || !node.def) return;
        const gates = node.def.gates || [];
        rs.gateSparkPendingAdvance = false;

        if (rs.activeGateIndex + 1 < gates.length) {
            rs.activeGateIndex += 1;
            rs.gateSparkFeedback = '';
            rs.gateWrongFeedback = '';
            rs.gateOtherOpen = false;
            rs.gateOtherDraft = '';
            rs.gateOtherError = '';
            this.renderActiveGateModal();
            return;
        }

        rs.carryingSparkStage = rs.activeGateStageNum;
        rs.stageSparkReady = true;
        rs.activeGateStageNum = null;
        rs.gateSparkFeedback = '';
        rs.phase = 'playing';
        rs.timerPaused = false;
        this.closeModalCleanly();
        this.syncStageVisualStates();
        this.renderHud();
    },

    async depositStageSparkAtWelcomeTable() {
        const rs = this.runState;
        const turnedInStage = rs.carryingSparkStage;
        if (!turnedInStage) return;

        rs.completedStages.add(turnedInStage);
        rs.carryingSparkStage = null;
        rs.stageSparkReady = false;
        if (this.audio) this.audio.playTurnIn();

        const sessNum = Number(this.campaign && this.campaign.sessionNumber) || 1;

        // Check if all 4 Stages are complete!
        if (rs.completedStages.size >= 4) {
            rs.phase = 'finished';
            rs.timerPaused = true;
            this.syncStageVisualStates();
            this.renderHud();

            const finalPayload = {
                sessionNumber: sessNum,
                mode: this.campaign.mode,
                stagesCleared: 4,
                actsCleared: 4,
                elapsedMs: Math.max(60000, Math.round(rs.elapsedMs)),
                fallsCount: rs.fallsCount,
                spriteFound: rs.spriteFound
            };
            if (typeof this.options.onComplete === 'function') {
                try {
                    rs.serverResult = await this.options.onComplete(finalPayload);
                } catch (_e) {
                    rs.serverResult = null;
                }
            }
            this.renderCompletionModal();
            return;
        }

        // Unlock next Stage & auto-save Stage Checkpoint
        const nextStage = Math.min(4, turnedInStage + 1);
        rs.activeStageNum = nextStage;
        this.syncStageVisualStates();
        this.renderHud();

        if (typeof this.options.onStageCheckpoint === 'function') {
            try {
                void this.options.onStageCheckpoint({
                    sessionNumber: sessNum,
                    mode: this.campaign.mode,
                    stageNum: nextStage,
                    actNum: nextStage,
                    elapsedMs: Math.round(rs.elapsedMs),
                    fallsCount: rs.fallsCount,
                    spriteFound: rs.spriteFound
                });
            } catch (_e) {}
        }
    },

    async handleSaveAndExit() {
        const rs = this.runState;
        const saveStage = rs.activeStageNum || 1;
        const sessNum = Number(this.campaign && this.campaign.sessionNumber) || 1;
        if (typeof this.options.onSaveExit === 'function') {
            try {
                await this.options.onSaveExit({
                    sessionNumber: sessNum,
                    mode: this.campaign.mode,
                    stageNum: saveStage,
                    actNum: saveStage,
                    elapsedMs: Math.round(rs.elapsedMs),
                    fallsCount: rs.fallsCount,
                    spriteFound: rs.spriteFound
                });
            } catch (_e) {}
        }
        this.close();
    },

    stepSimulation(dt) {
        const stepDt = Math.max(0, Math.min(0.05, Number(dt) || 0));
        this.elapsedTotal += stepDt;
        const rs = this.runState;

        // Update scenic horizon clouds/ocean continuously (zero per-frame allocations)
        if (this.world && this.world.scenicHorizon && typeof this.world.scenicHorizon.update === 'function') {
            this.world.scenicHorizon.update(this.elapsedTotal, Boolean(this.options && this.options.isRestMode));
        }

        // Mastery wrong-answer cooldown ticks while gate modal is open
        if (rs.phase === 'gate' && rs.masteryLockoutSec > 0) {
            const prevSec = Math.ceil(rs.masteryLockoutSec);
            rs.masteryLockoutSec = Math.max(0, rs.masteryLockoutSec - stepDt);
            const nextSec = Math.ceil(rs.masteryLockoutSec);
            if (nextSec !== prevSec) {
                this.renderActiveGateModal();
            }
        }

        // Fade out brief HUD spark toast cleanly
        if (rs.hudSparkToastTimer > 0) {
            rs.hudSparkToastTimer = Math.max(0, rs.hudSparkToastTimer - stepDt);
            if (rs.hudSparkToastTimer === 0 && rs.hudSparkToast) {
                rs.hudSparkToast = '';
                const toastEl = this.hudEl && this.hudEl.querySelector('[data-kah-spark-toast]');
                if (toastEl) toastEl.hidden = true;
            }
        }

        // Animate centerpiece, gentle tree wind sway, shoreline foams, pedestals & wayfinding chevrons (O(1) zero alloc)
        if (this.world) {
            this.world.centerLantern.rotation.y += stepDt * 0.9;
            this.world.turnInRing.scale.setScalar(1 + Math.sin(this.elapsedTotal * 3.4) * 0.05);
            this.world.fireflyInst.rotation.y += stepDt * 0.14;
            if (this.world.natureSwayGroup) {
                this.world.natureSwayGroup.rotation.z = Math.sin(this.elapsedTotal * 1.15) * 0.008;
            }
            if (Array.isArray(this.world.islandFoams)) {
                const fScale = 1 + Math.sin(this.elapsedTotal * 1.35) * 0.022;
                const fBob = Math.sin(this.elapsedTotal * 1.15) * 0.06;
                for (let i = 0; i < this.world.islandFoams.length; i += 1) {
                    this.world.islandFoams[i].scale.set(fScale, 1, fScale);
                    this.world.islandFoams[i].position.y = fBob;
                }
            }
            for (let i = 0; i < this.world.seatLanterns.length; i += 1) {
                const seat = this.world.seatLanterns[i];
                if (seat.lit && seat.sparkCone) {
                    seat.sparkCone.position.y = 1.72 + Math.sin(this.elapsedTotal * 4.2 + i) * 0.12;
                }
            }
            for (const node of this.world.stageNodes.values()) {
                if (node.pedCrystal) {
                    node.pedCrystal.rotation.y += stepDt * 1.4;
                    node.pedCrystal.position.y = (node.islandY || 0) + 1.68 + Math.sin(this.elapsedTotal * 2.5 + node.stageNum) * 0.14;
                }
                const activeChev = (node.stageNum === rs.activeStageNum && !rs.carryingSparkStage)
                    || (rs.carryingSparkStage === node.stageNum);
                if (activeChev && node.chevronMeshes) {
                    const pulseDir = rs.carryingSparkStage === node.stageNum ? 1 : -1;
                    for (let c = 0; c < node.chevronMeshes.length; c += 1) {
                        const ch = node.chevronMeshes[c];
                        ch.mat.opacity = 0.48 + 0.45 * (0.5 + 0.5 * Math.sin(this.elapsedTotal * 5.0 + pulseDir * ch.phase));
                    }
                }
            }
            if (this.world.hiddenSpriteObj && !this.world.hiddenSpriteObj.collected && this.world.hiddenSpriteObj.mesh) {
                this.world.hiddenSpriteObj.mesh.rotation.y += stepDt * 2.2;
                this.world.hiddenSpriteObj.mesh.position.y = this.world.hiddenSpriteObj.y + Math.sin(this.elapsedTotal * 3.2) * 0.22;
            }
            // Rotate Sea of Galilee Lighthouse volumetric beam cone smoothly across Stage 2 pier!
            if (this.world.lighthouse && this.world.lighthouse.beamPivot) {
                this.world.lighthouse.beamPivot.rotation.y += stepDt * 0.72;
            }
        }

        if (rs.phase !== 'playing' || !this.player || !this.world) {
            return;
        }

        // Advance speedrun clock ONLY when not paused (never ticks inside gates!)
        if (!rs.timerPaused) {
            rs.elapsedMs += stepDt * 1000;
        }

        const mech = rs.mechanic;
        const wMech = this.world.mechanics;
        const horizonRef = this.world.scenicHorizon;
        const hasHorizonSampler = Boolean(horizonRef && typeof horizonRef.sampleWaveHeight === 'function');
        const fallbackSampler = hasHorizonSampler ? null : resolveWaveHeightSampler(null);

        // Update dynamic platforms (moving arbitrary-axis, crumbling custom duration, & wave-riding storm boats!)
        for (let i = 0; i < this.world.platforms.length; i += 1) {
            const p = this.world.platforms[i];
            if (p.kind !== 'box') continue;
            p.prevX = p.x;
            p.prevY = p.y;
            p.prevZ = p.z;

            if (p.type === 'moving' && p.unlocked) {
                const offset = Math.sin(this.elapsedTotal * p.speed + p.phase) * p.amp;
                if (p.axis === 'lateral') {
                    p.x = p.baseX + offset * p.moveDirX;
                    p.z = p.baseZ + offset * p.moveDirZ;
                } else if (p.axis === 'x') {
                    p.x = p.baseX + offset;
                } else if (p.axis === 'z') {
                    p.z = p.baseZ + offset;
                }
                if (p.mesh) p.mesh.position.set(p.x, p.y, p.z);
            } else if (p.type === 'storm_boat') {
                const wh = hasHorizonSampler
                    ? horizonRef.sampleWaveHeight(p.x, p.z, this.elapsedTotal)
                    : fallbackSampler(p.x, p.z, this.elapsedTotal);
                const whFront = hasHorizonSampler
                    ? horizonRef.sampleWaveHeight(p.x + p.sinYaw * 1.6, p.z + p.cosYaw * 1.6, this.elapsedTotal)
                    : fallbackSampler(p.x + p.sinYaw * 1.6, p.z + p.cosYaw * 1.6, this.elapsedTotal);
                const whSide = hasHorizonSampler
                    ? horizonRef.sampleWaveHeight(p.x + p.cosYaw * 1.1, p.z - p.sinYaw * 1.1, this.elapsedTotal)
                    : fallbackSampler(p.x + p.cosYaw * 1.1, p.z - p.sinYaw * 1.1, this.elapsedTotal);
                p.y = p.baseWaterY + wh + 0.56;
                if (p.mesh) {
                    p.mesh.position.set(p.x, p.y, p.z);
                    p.mesh.rotation.x = clamp((wh - whFront) * 0.45, -0.28, 0.28);
                    p.mesh.rotation.z = clamp((whSide - wh) * 0.52, -0.32, 0.32);
                }
            } else if (p.type === 'crumbling' && p.unlocked) {
                const dropSec = p.crumbleDuration || CRUMBLE_DROP_SEC;
                if (p.crumbleState === 'shaking') {
                    p.crumbleTimer += stepDt;
                    if (p.mesh) {
                        p.mesh.position.x = p.baseX + Math.sin(this.elapsedTotal * 48) * 0.08;
                    }
                    if (p.crumbleTimer >= dropSec) {
                        p.crumbleState = 'dropped';
                        p.crumbleTimer = 0;
                        p.solid = false;
                        if (p.mesh) p.mesh.visible = false;
                    }
                } else if (p.crumbleState === 'dropped') {
                    p.crumbleTimer += stepDt;
                    if (p.crumbleTimer >= CRUMBLE_RESPAWN_SEC) {
                        p.crumbleState = 'idle';
                        p.crumbleTimer = 0;
                        p.solid = true;
                        if (p.mesh) {
                            p.mesh.visible = true;
                            p.mesh.position.set(p.baseX, p.baseY, p.baseZ);
                        }
                    }
                }
            }
        }

        // Update rotating sweepers & 24-Hour Clock Hands
        for (let i = 0; i < this.world.sweepers.length; i += 1) {
            const sw = this.world.sweepers[i];
            sw.angle += sw.speed * stepDt;
            if (sw.mesh) sw.mesh.rotation.y = sw.angle;
        }

        // Update Lighthouse Fact-Check Planks (verified planks glow steady gold under beam; mirage planks flicker purple!)
        if (this.world.lighthouse && wMech && wMech.factCheckPlanks.length > 0) {
            const lYaw = this.world.lighthouse.beamPivot.rotation.y;
            const beamDirX = Math.sin(lYaw);
            const beamDirZ = Math.cos(lYaw);
            const lAx = this.world.lighthouse.anchorX;
            const lAz = this.world.lighthouse.anchorZ;
            for (let i = 0; i < wMech.factCheckPlanks.length; i += 1) {
                const fp = wMech.factCheckPlanks[i];
                if (!fp.mat || fp.crumbleState === 'dropped') continue;
                const vx = fp.x - lAx;
                const vz = fp.z - lAz;
                const vLen = Math.max(0.01, Math.hypot(vx, vz));
                const dot = (vx / vLen) * beamDirX + (vz / vLen) * beamDirZ;
                const litByBeam = dot > 0.72;
                if (litByBeam) {
                    if (fp.isMirage) {
                        if (fp.mat.color && typeof fp.mat.color.setHex === 'function') fp.mat.color.setHex(0xa855f7);
                        if (fp.mat.emissive && typeof fp.mat.emissive.setHex === 'function') fp.mat.emissive.setHex(0x9333ea);
                        fp.mat.emissiveIntensity = 0.7 + Math.sin(this.elapsedTotal * 24 + i) * 0.45;
                        fp.mat.opacity = 0.52 + Math.sin(this.elapsedTotal * 20 + i) * 0.22;
                    } else {
                        if (fp.mat.color && typeof fp.mat.color.setHex === 'function') fp.mat.color.setHex(0xfbbf24);
                        if (fp.mat.emissive && typeof fp.mat.emissive.setHex === 'function') fp.mat.emissive.setHex(0xd97706);
                        fp.mat.emissiveIntensity = 0.92;
                        fp.mat.opacity = 0.98;
                    }
                } else {
                    if (fp.mat.color && typeof fp.mat.color.setHex === 'function') fp.mat.color.setHex(0x8b6b4a);
                    if (fp.mat.emissive && typeof fp.mat.emissive.setHex === 'function') fp.mat.emissive.setHex(0x1e293b);
                    fp.mat.emissiveIntensity = 0.2;
                    fp.mat.opacity = 0.9;
                }
            }
        }

        // Cooldowns + circular SVG dash ring update (zero allocations)
        if (rs.dashCooldown > 0) {
            rs.dashCooldown = Math.max(0, rs.dashCooldown - stepDt);
            const mcDash = resolveMobileControls();
            if (mcDash && typeof mcDash.updateDashCooldownRing === 'function' && this.overlayEl) {
                mcDash.updateDashCooldownRing(this.overlayEl, 1 - (rs.dashCooldown / DASH_COOLDOWN_SEC));
            }
            if (rs.dashCooldown === 0) rs._dashRingCooling = false;
        } else if (rs._dashRingCooling) {
            rs._dashRingCooling = false;
            const mcDash = resolveMobileControls();
            if (mcDash && typeof mcDash.updateDashCooldownRing === 'function' && this.overlayEl) {
                mcDash.updateDashCooldownRing(this.overlayEl, 1);
            }
        }
        if (rs.invulnTimer > 0) rs.invulnTimer = Math.max(0, rs.invulnTimer - stepDt);
        if (rs.jumpBufferTimer > 0) rs.jumpBufferTimer = Math.max(0, rs.jumpBufferTimer - stepDt);

        // Compute horizontal input rotated cleanly by camera orbit yaw (zero per-frame allocations)
        let rawIx = this.input.joyX;
        let rawIz = this.input.joyY;
        if (this.input.keys.has('KeyA') || this.input.keys.has('ArrowLeft')) rawIx -= 1;
        if (this.input.keys.has('KeyD') || this.input.keys.has('ArrowRight')) rawIx += 1;
        if (this.input.keys.has('KeyW') || this.input.keys.has('ArrowUp')) rawIz -= 1;
        if (this.input.keys.has('KeyS') || this.input.keys.has('ArrowDown')) rawIz += 1;
        const mag = Math.hypot(rawIx, rawIz);
        let ix = 0;
        let iz = 0;
        if (mag > 0.05) {
            const norm = mag > 1 ? 1 / mag : 1;
            const lx = rawIx * norm;
            const lz = rawIz * norm;
            const cosY = Math.cos(this.cameraState.yaw);
            const sinY = Math.sin(this.cameraState.yaw);
            ix = lx * cosY + lz * sinY;
            iz = -lx * sinY + lz * cosY;
            rs.facingYaw = Math.atan2(ix, iz);
        }

        // Apply Fit-In Mask debuff drag (x0.75 speed, x0.72 jump) when active!
        const speedMult = (mech && mech.maskDebuffActive) ? 0.75 : 1.0;
        const jumpMult = (mech && mech.maskDebuffActive) ? 0.72 : 1.0;

        // Air-Dash vs standard movement
        if (rs.dashTimer > 0) {
            rs.dashTimer = Math.max(0, rs.dashTimer - stepDt);
            const dx = mag > 0.05 ? ix : (Number.isFinite(rs.dashDirX) ? rs.dashDirX : Math.sin(rs.facingYaw));
            const dz = mag > 0.05 ? iz : (Number.isFinite(rs.dashDirZ) ? rs.dashDirZ : Math.cos(rs.facingYaw));
            this._vel.x = dx * DASH_SPEED;
            this._vel.z = dz * DASH_SPEED;
            this._vel.y = Math.max(0, this._vel.y);
        } else {
            this._vel.x = ix * MOVE_SPEED * speedMult;
            this._vel.z = iz * MOVE_SPEED * speedMult;
            this._vel.y += GRAVITY * stepDt;
        }

        // Gentle sideways crosswind push on Storm Boats prior to "Be Still!" Beacon!
        const pPos = this.player.group.position;
        if (mech && !mech.beStillTriggered && rs.groundPlatform && rs.groundPlatform.type === 'storm_boat') {
            const gust = Math.sin(this.elapsedTotal * 1.8) * 1.15;
            this._vel.x += rs.groundPlatform.cosYaw * gust;
            this._vel.z -= rs.groundPlatform.sinYaw * gust;
        }

        // Moving platform & storm-boat carry (X, Y & Z)
        if (rs.grounded && rs.groundPlatform && rs.groundPlatform.kind === 'box') {
            pPos.x += rs.groundPlatform.x - rs.groundPlatform.prevX;
            pPos.y += rs.groundPlatform.y - rs.groundPlatform.prevY;
            pPos.z += rs.groundPlatform.z - rs.groundPlatform.prevZ;
        }

        // Coyote time + Jump buffer
        if (rs.grounded) {
            rs.coyoteTimer = COYOTE_TIME_SEC;
        } else {
            rs.coyoteTimer = Math.max(0, rs.coyoteTimer - stepDt);
        }
        if (rs.jumpBufferTimer > 0 && rs.coyoteTimer > 0) {
            this._vel.y = JUMP_VY * jumpMult;
            rs.grounded = false;
            rs.groundPlatform = null;
            rs.coyoteTimer = 0;
            rs.jumpBufferTimer = 0;
            if (this.audio) this.audio.playJump();
        }

        const prevY = pPos.y;
        pPos.x += this._vel.x * stepDt;
        pPos.y += this._vel.y * stepDt;
        pPos.z += this._vel.z * stepDt;
        this.player.group.rotation.y = rs.facingYaw;

        // Platform landing checks (supporting oriented box platforms via precomputed cosYaw/sinYaw!)
        let landed = null;
        let shadowY = -4.0;
        for (let i = 0; i < this.world.platforms.length; i += 1) {
            const plat = this.world.platforms[i];
            if (!plat.solid) continue;
            let insideXZ = false;
            let topY = 0;
            if (plat.kind === 'cylinder') {
                insideXZ = Math.hypot(pPos.x - plat.x, pPos.z - plat.z) <= plat.radius + PLAYER_RADIUS * 0.4;
                topY = plat.topY;
            } else {
                const relX = pPos.x - plat.x;
                const relZ = pPos.z - plat.z;
                const lx = plat.hasYaw ? (relX * plat.cosYaw - relZ * plat.sinYaw) : relX;
                const lz = plat.hasYaw ? (relX * plat.sinYaw + relZ * plat.cosYaw) : relZ;
                insideXZ = Math.abs(lx) <= plat.w * 0.5 + PLAYER_RADIUS * 0.45
                    && Math.abs(lz) <= plat.d * 0.5 + PLAYER_RADIUS * 0.45;
                topY = plat.y + plat.h * 0.5;
            }
            if (!insideXZ) continue;
            if (topY <= pPos.y + 0.22 && topY > shadowY) {
                shadowY = topY;
            }
            if (this._vel.y <= 0 && prevY >= topY - 0.42 && pPos.y <= topY + 0.12) {
                pPos.y = topY;
                landed = plat;
                break;
            }
        }

        if (landed) {
            if (landed.type === 'bounce' && landed.launchVy > 0) {
                this._vel.y = landed.launchVy;
                rs.grounded = false;
                rs.groundPlatform = null;
                if (this.audio) this.audio.playBounce();
            } else {
                this._vel.y = 0;
                rs.grounded = true;
                rs.groundPlatform = landed;
                if (landed.type === 'crumbling' && landed.crumbleState === 'idle') {
                    landed.crumbleState = 'shaking';
                    landed.crumbleTimer = 0;
                }
            }
        } else {
            rs.grounded = false;
            rs.groundPlatform = null;
        }

        // Update drop-shadow landing blob directly underneath player
        if (this.player.shadowBlob) {
            this.player.shadowBlob.position.set(pPos.x, shadowY + 0.04, pPos.z);
            this.player.shadowBlob.visible = shadowY > -3.5;
        }

        // -----------------------------------------------------------------
        // STORY-MATCHED MECHANIC RUNTIME UPDATES (Zero Per-Frame Allocations)
        // -----------------------------------------------------------------
        if (mech && wMech) {
            const activeNode = this.world.stageNodes.get(rs.activeStageNum);
            const activeMechType = activeNode ? activeNode.mechanicType : '';

            // 1. Leaking Bucket (S1 Stage 2 Pre & Post)
            if (activeMechType === 'leaking_bucket') {
                if (!mech.bucketSealed && mech.bucketLevel > 0) {
                    mech.bucketLevel = Math.max(0, mech.bucketLevel - mech.bucketLeakRate * stepDt);
                }
                for (let i = 0; i < wMech.orbs.length; i += 1) {
                    const orb = wMech.orbs[i];
                    if (orb.collected) continue;
                    if (orb.mesh) {
                        orb.mesh.rotation.y += stepDt * 2.1;
                        orb.mesh.position.y = orb.y + Math.sin(this.elapsedTotal * 3.4 + i) * 0.16;
                    }
                    if (Math.hypot(pPos.x - orb.x, pPos.z - orb.z) <= 1.55) {
                        orb.collected = true;
                        if (orb.mesh) orb.mesh.visible = false;
                        if (orb.shatterOnTouch && !mech.bucketSealed) {
                            mech.bucketLevel = Math.max(0, mech.bucketLevel - 14);
                            if (this.audio) this.audio.playWrong();
                            this.showStoryToast(`${orb.label} shattered! Find the Living Flame Fountain midway on the bridge.`, 3.8);
                        } else if (!mech.bucketSealed) {
                            if (mech.visitedOrbCategories.has(orb.category)) {
                                if (this.audio) this.audio.playWrong();
                                this.showStoryToast('Already faded — chase the next one!', 3.6);
                            } else {
                                mech.visitedOrbCategories.add(orb.category);
                                mech.bucketLevel = Math.min(100, mech.bucketLevel + 46);
                                mech.bucketPeak = Math.max(mech.bucketPeak, mech.bucketLevel);
                                mech.bucketLeakRate = Math.min(28, mech.bucketLeakRate + 5.5);
                                if (this.audio) this.audio.playSprite();
                                this.showStoryToast(`+${orb.label} rush! Watch your Bucket Meter leak faster...`, 3.4);
                            }
                        }
                    }
                }
                for (let i = 0; i < wMech.fountains.length; i += 1) {
                    const fn = wMech.fountains[i];
                    if (fn.mesh) fn.mesh.rotation.y += stepDt * 2.5;
                    if (!fn.sealed && Math.hypot(pPos.x - fn.x, pPos.z - fn.z) <= 1.95) {
                        fn.sealed = true;
                        mech.bucketSealed = true;
                        mech.bucketLevel = 100;
                        mech.bucketLeakRate = 0;
                        if (this.audio) this.audio.playTurnIn();
                        this.showStoryToast('🔥 Steady Light sealed — zero leak! Head up to the tower summit!', 4.4);
                    }
                }
            }

            // 2. Mask Spotlights & "Be Yourself" Arch (S1 Stage 3 Pre & Post)
            for (let i = 0; i < wMech.spotlights.length; i += 1) {
                const sp = wMech.spotlights[i];
                const off = Math.sin(this.elapsedTotal * sp.speed + sp.phase) * sp.amp;
                sp.x = sp.baseX + sp.dirX * off;
                sp.z = sp.baseZ + sp.dirZ * off;
                if (sp.cone) sp.cone.position.set(sp.x, sp.baseY + 2.14, sp.z);
                if (sp.ring) sp.ring.position.set(sp.x, sp.baseY, sp.z);
                if (sp.stageNum === rs.activeStageNum && !mech.maskShattered && !mech.maskDebuffActive) {
                    if (Math.hypot(pPos.x - sp.x, pPos.z - sp.z) <= sp.radius) {
                        mech.maskDebuffActive = true;
                        if (this.player.maskVisor) this.player.maskVisor.visible = true;
                        if (this.audio) this.audio.playWrong();
                        this.showStoryToast('🎭 Fit-In Mask snapped on (Jump ×0.72)! Dash through the "Be Yourself" Arch!', 4.0);
                    }
                }
            }
            for (let i = 0; i < wMech.clearArches.length; i += 1) {
                const arch = wMech.clearArches[i];
                if (arch.stageNum === rs.activeStageNum && Math.hypot(pPos.x - arch.x, pPos.z - arch.z) <= arch.radius) {
                    if (mech.maskDebuffActive || !mech.maskShattered) {
                        mech.maskDebuffActive = false;
                        mech.maskShattered = true;
                        arch.triggered = true;
                        if (this.player.maskVisor) this.player.maskVisor.visible = false;
                        // Reveal golden truth stepping-stones in Post-Session!
                        for (let t = 0; t < wMech.truthStones.length; t += 1) {
                            const ts = wMech.truthStones[t];
                            ts.unlocked = true;
                            ts.solid = true;
                            if (ts.mesh) ts.mesh.visible = true;
                        }
                        if (this.audio) this.audio.playTurnIn();
                        this.showStoryToast('✨ Mask shattered — full jump restored!', 3.8);
                    }
                }
            }

            // 3. 24-Hour Clock Bridge countdown & Golden Welcome Seats (S1 Stage 4)
            if (activeMechType === 'clock_hand_bridge') {
                mech.clock24hMinutes = Math.max(0, mech.clock24hMinutes - stepDt * 36);
                if (this.campaign && this.campaign.mode === 'after' && !mech.welcomeSeatsLit && activeNode) {
                    if (Math.hypot(pPos.x - activeNode.islandX, pPos.z - activeNode.islandZ) <= STAGE_ISLAND_RADIUS + 1.0) {
                        mech.welcomeSeatsLit = true;
                        for (let ws = 0; ws < wMech.welcomeSeats.length; ws += 1) {
                            const seat = wMech.welcomeSeats[ws];
                            seat.lit = true;
                            if (seat.mat && seat.mat.color && typeof seat.mat.color.setHex === 'function') {
                                seat.mat.color.setHex(0xfbbf24);
                                if (seat.mat.emissive && typeof seat.mat.emissive.setHex === 'function') {
                                    seat.mat.emissive.setHex(0xd97706);
                                }
                                seat.mat.emissiveIntensity = 1.25;
                            }
                        }
                    }
                }
            }

            // 4. BC | AD Arch + 3 Eyewitness Scrolls + Overlooked Villager Lantern (S2 Stage 1)
            for (let i = 0; i < wMech.bcAdArches.length; i += 1) {
                const ar = wMech.bcAdArches[i];
                if (!ar.crossed && ar.stageNum === rs.activeStageNum && Math.hypot(pPos.x - ar.x, pPos.z - ar.z) <= ar.radius) {
                    ar.crossed = true;
                    mech.bcAdCrossed = true;
                    if (ar.mat && ar.mat.emissive && typeof ar.mat.emissive.setHex === 'function') {
                        ar.mat.emissive.setHex(0xf59e0b);
                        ar.mat.emissiveIntensity = 1.85;
                    }
                    if (this.audio) this.audio.playSprite();
                    this.showStoryToast('✨ Crossed the BC | AD Milestone Arch!', 3.6);
                }
            }
            for (let i = 0; i < wMech.scrolls.length; i += 1) {
                const sc = wMech.scrolls[i];
                if (sc.collected) continue;
                if (sc.mesh) sc.mesh.rotation.y += stepDt * 1.8;
                if (Math.hypot(pPos.x - sc.x, pPos.z - sc.z) <= 1.65) {
                    sc.collected = true;
                    if (sc.mesh) sc.mesh.visible = false;
                    mech.scrollsCollected += 1;
                    if (this.audio) this.audio.playSprite();
                    this.showStoryToast(`📜 Eyewitness Scroll ${mech.scrollsCollected}/${mech.scrollsTotal} collected!`, 3.2);
                }
            }
            for (let i = 0; i < wMech.villagerLanterns.length; i += 1) {
                const vl = wMech.villagerLanterns[i];
                if (vl.lit) continue;
                if (Math.hypot(pPos.x - vl.x, pPos.z - vl.z) <= 1.9) {
                    vl.lit = true;
                    mech.villagerLanternLit = true;
                    if (vl.mat && vl.mat.color && typeof vl.mat.color.setHex === 'function') {
                        vl.mat.color.setHex(0xfef08a);
                        if (vl.mat.emissive && typeof vl.mat.emissive.setHex === 'function') {
                            vl.mat.emissive.setHex(0xf59e0b);
                        }
                        vl.mat.emissiveIntensity = 1.9;
                    }
                    if (this.audio) this.audio.playTurnIn();
                    this.showStoryToast('🏮 Overlooked Villager Lantern lit! Head to the Historical Archives Gate.', 4.0);
                }
            }

            // 5. Jeremy Lin's Unconditional Court Beacon (S2 Post Stage 2)
            for (let i = 0; i < wMech.courtPads.length; i += 1) {
                const cp = wMech.courtPads[i];
                if (cp.beaconOrb) cp.beaconOrb.rotation.y += stepDt * 2.0;
                if (cp.stageNum === rs.activeStageNum && !mech.courtUnconditionalLit) {
                    if (Math.hypot(pPos.x - cp.beaconX, pPos.z - cp.beaconZ) <= cp.beaconRadius) {
                        this.activateUnconditionalBeacon(cp);
                    }
                }
            }

            // 6. Storm Boats "Be Still!" Beacon + expanding golden calm-wave ripple (S2 Post Stage 3)
            for (let i = 0; i < wMech.beStillBeacons.length; i += 1) {
                const bb = wMech.beStillBeacons[i];
                if (bb.boatPlat && bb.beaconMesh && !bb.triggered) {
                    bb.beaconMesh.position.set(bb.boatPlat.x, bb.boatPlat.y + 1.45, bb.boatPlat.z);
                    bb.beaconMesh.rotation.y += stepDt * 2.4;
                }
                if (!bb.triggered && bb.stageNum === rs.activeStageNum && Math.hypot(pPos.x - bb.x, pPos.z - bb.z) <= bb.radius) {
                    this.triggerBeStillBeacon(bb);
                }
                if (bb.triggered && bb.rippleProgress > 0 && bb.rippleProgress < 1 && bb.rippleRing) {
                    bb.rippleProgress = Math.min(1, bb.rippleProgress + stepDt * 0.55);
                    const sc = 1 + bb.rippleProgress * 16;
                    bb.rippleRing.scale.set(sc, sc, 1);
                    if (bb.rippleMat) bb.rippleMat.opacity = (1 - bb.rippleProgress) * 0.85;
                    if (bb.rippleProgress >= 1) bb.rippleRing.visible = false;
                }
            }

            // 7. Empty Tomb Arch Flame -> Kenya's Beach Campfire (S2 Post Stage 4)
            for (let i = 0; i < wMech.tombFlames.length; i += 1) {
                const tf = wMech.tombFlames[i];
                if (tf.collected) continue;
                if (tf.mesh) tf.mesh.rotation.y += stepDt * 2.1;
                if (Math.hypot(pPos.x - tf.x, pPos.z - tf.z) <= 1.8) {
                    tf.collected = true;
                    if (tf.mesh) tf.mesh.visible = false;
                    mech.tombFlameCarried = true;
                    if (this.audio) this.audio.playSprite();
                    this.showStoryToast('🔥 Carrying the Empty Tomb Flame down to light the Beach Campfire!', 3.8);
                }
            }
            for (let i = 0; i < wMech.beachCampfires.length; i += 1) {
                const cf = wMech.beachCampfires[i];
                if (cf.mesh) cf.mesh.rotation.y += stepDt * 2.2;
                if (!cf.lit && Math.hypot(pPos.x - cf.x, pPos.z - cf.z) <= 3.6) {
                    cf.lit = true;
                    mech.campfireLit = true;
                    if (cf.mat) cf.mat.emissiveIntensity = 2.0;
                    if (this.audio) this.audio.playTurnIn();
                    this.showStoryToast('🔥 Kenya’s Beach Campfire lit! Welcome to True Friend Cove.', 4.0);
                }
            }
        }

        // Sweeper knockback check
        if (rs.invulnTimer <= 0) {
            for (let i = 0; i < this.world.sweepers.length; i += 1) {
                const sw = this.world.sweepers[i];
                if (Math.abs(pPos.y + 0.5 - sw.y) > 0.72) continue;
                const d = Math.hypot(pPos.x - sw.x, pPos.z - sw.z);
                if (d < sw.halfLen + 0.35) {
                    const ux = Math.cos(sw.angle);
                    const uz = -Math.sin(sw.angle);
                    const cross = Math.abs((pPos.x - sw.x) * uz - (pPos.z - sw.z) * ux);
                    if (cross < 0.52) {
                        rs.invulnTimer = SWEEPER_INVULN_SEC;
                        this._vel.y = 7.5;
                        pPos.x += (pPos.x >= sw.x ? 1 : -1) * 1.1;
                        pPos.z += (pPos.z >= sw.z ? 1 : -1) * 1.1;
                        if (this.audio) this.audio.playWrong();
                    }
                }
            }
        }

        // Fall into sea -> respawn cleanly at Center Hub
        if (pPos.y < -6.0) {
            rs.fallsCount += 1;
            if (this.audio) this.audio.playFall();
            pPos.set(0, 0.55, 4.6);
            this._vel.set(0, 0, 0);
            rs.grounded = true;
            this.renderHud();
        }

        // Hidden Ember Sprite pickup
        if (this.world.hiddenSpriteObj && !this.world.hiddenSpriteObj.collected) {
            const sp = this.world.hiddenSpriteObj;
            if (Math.hypot(pPos.x - sp.x, pPos.z - sp.z) < 1.35 && Math.abs(pPos.y - (sp.y - 0.8)) < 1.8) {
                sp.collected = true;
                if (sp.mesh) sp.mesh.visible = false;
                rs.spriteFound = true;
                if (this.audio) this.audio.playSprite();
                this.renderHud();
            }
        }

        // Check active Stage Island Gate Pedestal trigger (honoring interactive unlock objectives!)
        if (!rs.carryingSparkStage) {
            const activeNode = this.world.stageNodes.get(rs.activeStageNum);
            if (activeNode && !rs.completedStages.has(rs.activeStageNum)) {
                if (Math.hypot(pPos.x - activeNode.pedestalX, pPos.z - activeNode.pedestalZ) <= 2.4) {
                    const gateReady = this.isStagePedestalMechanicReady(rs.activeStageNum);
                    if (!gateReady.ready) {
                        if (rs.hudSparkToast !== gateReady.hint) {
                            this.showStoryToast(gateReady.hint, 4.0);
                        }
                    } else {
                        this.openStageGateModal(rs.activeStageNum);
                        return;
                    }
                }
            }
        }

        // Check Return-to-Center Hub Turn-In!
        if (rs.carryingSparkStage && Math.hypot(pPos.x, pPos.z) <= WELCOME_TABLE_TURNIN_RADIUS) {
            void this.depositStageSparkAtWelcomeTable();
            return;
        }

        // Orbit carried spark nicely around avatar
        if (this.player.sparkOrb && this.player.sparkOrb.visible) {
            this.player.sparkOrb.position.set(
                Math.cos(this.elapsedTotal * 3.5) * 0.72,
                1.65 + Math.sin(this.elapsedTotal * 5) * 0.14,
                Math.sin(this.elapsedTotal * 3.5) * 0.72
            );
        }

        // Smooth interactive orbit & zoom camera follow (zero per-frame allocations)
        if (this.camera) {
            const cs = this.cameraState;
            const horiz = cs.dist * Math.cos(cs.pitch);
            const elev = cs.dist * Math.sin(cs.pitch);
            this._camTarget.set(
                pPos.x + Math.sin(cs.yaw) * horiz,
                pPos.y + 1.4 + elev,
                pPos.z + Math.cos(cs.yaw) * horiz
            );
            const lerp = 1 - Math.exp(-stepDt * 7.2);
            this.camera.position.lerp(this._camTarget, lerp);
            this.camera.lookAt(pPos.x, pPos.y + 1.35, pPos.z);
        }

        // Update HUD timer & live story mechanic meters smoothly in-place without rebuilding DOM
        if (this.hudEl) {
            const clockEl = this.hudEl.querySelector('[data-kah-clock]');
            if (clockEl) clockEl.textContent = formatHubMs(rs.elapsedMs);
            if (mech) {
                const bucketFill = this.hudEl.querySelector('[data-kah-bucket-fill]');
                if (bucketFill && bucketFill.style) {
                    bucketFill.style.width = `${Math.round(clamp(mech.bucketLevel, 0, 100))}%`;
                }
                const bucketVal = this.hudEl.querySelector('[data-kah-bucket-val]');
                if (bucketVal) {
                    bucketVal.textContent = mech.bucketSealed ? '100% SEALED' : `${Math.round(mech.bucketLevel)}%`;
                }
                const clk24 = this.hudEl.querySelector('[data-kah-clock-24h]');
                if (clk24) {
                    const mins = Math.max(0, Math.floor(mech.clock24hMinutes));
                    const hh = Math.floor(mins / 60);
                    const mm = mins % 60;
                    clk24.textContent = `⏳ ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
                }
            }
        }
    },

    renderStoryMechanicHudHtml() {
        const rs = this.runState;
        const mech = rs.mechanic;
        const stDef = this.getActiveStageDef();
        if (!mech || !stDef) return '';
        const mType = stDef.mechanicType || '';
        const isAfter = Boolean(this.campaign && this.campaign.mode === 'after');

        if (mType === 'leaking_bucket') {
            const pct = Math.round(clamp(mech.bucketLevel, 0, 100));
            const label = mech.bucketSealed ? '🔥 Steady Light' : '🪣 Bucket';
            const cls = mech.bucketSealed ? 'kah-story-meter kah-story-meter--gold' : 'kah-story-meter kah-story-meter--neon';
            return `
                <div class="${cls}" data-kah-bucket-meter="1">
                    <span class="kah-story-meter__label">${label}</span>
                    <span class="kah-story-meter__bar"><span class="kah-story-meter__fill" data-kah-bucket-fill="1" style="width:${pct}%"></span></span>
                    <span class="kah-story-meter__val" data-kah-bucket-val="1">${mech.bucketSealed ? '100% SEALED' : `${pct}%`}</span>
                </div>
            `;
        }
        if (mType === 'mask_spotlight' && mech.maskDebuffActive) {
            return `<div class="kah-mask-pill" data-kah-mask-pill="1">🎭 Fit-In Mask Active · Jump ×0.72 · Dash through "Be Yourself" Arch!</div>`;
        }
        if (mType === 'clock_hand_bridge') {
            const mins = Math.max(0, Math.floor(mech.clock24hMinutes));
            const hh = Math.floor(mins / 60);
            const mm = mins % 60;
            return `<div class="kah-story-meter kah-story-meter--clock" data-kah-clock-24h="1">⏳ ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}</div>`;
        }
        if (mType === 'fame_bc_ad_pier' && isAfter) {
            return `<div class="kah-story-meter kah-story-meter--gold" data-kah-story-progress="1">📜 ${mech.scrollsCollected}/${mech.scrollsTotal} Scrolls · 🏮 ${mech.villagerLanternLit ? 1 : 0}/1 Lantern</div>`;
        }
        if (mType === 'unconditional_court') {
            const cls = mech.courtUnconditionalLit
                ? 'kah-story-meter kah-story-meter--gold'
                : (mech.courtPerformanceDim ? 'kah-story-meter kah-story-meter--pressure' : 'kah-story-meter');
            const statusText = mech.courtUnconditionalLit
                ? '🏀 Golden Rim · Loved Win or Lose!'
                : (mech.courtPerformanceDim ? '📉 Performance Meter Dim · Find Unconditional Beacon!' : '🏀 Free-Throw Court Ready');
            return `
                <div class="${cls}" data-kah-court-meter="1">
                    <span class="kah-story-meter__label">${statusText}</span>
                    <button type="button" class="kah-hud-btn kah-hud-btn--shoot" data-kah-shoot-hoop="1">🏀 Shoot</button>
                </div>
            `;
        }
        if (mType === 'storm_boats_be_still' && isAfter) {
            const calmTxt = mech.beStillTriggered ? '✨ Starry Calm Sea · Sprint to Stage 3!' : '🌊 Stormy Swells · Reach Mid-Sea "Be Still!" Beacon';
            return `<div class="kah-story-meter ${mech.beStillTriggered ? 'kah-story-meter--gold' : 'kah-story-meter--pressure'}" data-kah-storm-pill="1">${calmTxt}</div>`;
        }
        return '';
    },

    renderHud() {
        if (!this.hudEl || !this.campaign) return;
        const rs = this.runState;
        const stDef = this.getActiveStageDef();
        const hubName = this.campaign.hubTitle || 'Center Welcome Table';
        const guideText = rs.carryingSparkStage
            ? (stDef && stDef.returnText
                ? stDef.returnText
                : `Carry the Stage ${rs.carryingSparkStage} Spark back to the Center ${hubName}!`)
            : (stDef ? stDef.guideText : 'Cross the lit bridge to begin!');
        const answeredCount = rs.responsesByQuestionId.size;
        const totalGates = Number(this.campaign.totalGates) || 10;
        const muteIcon = this.audio && this.audio.muted ? '🔇' : '🔊';
        const overviewActive = Boolean(this.cameraState && this.cameraState.overviewActive);
        const storyHudHtml = this.renderStoryMechanicHudHtml();

        this.hudEl.innerHTML = `
            <div class="kah-topbar">
                <div class="kah-topbar__left">
                    <span class="kah-badge">Stage ${Number(rs.activeStageNum)}/4</span>
                    <span class="kah-title">${escapeHtml(this.campaign.title)}</span>
                    <span class="kah-stat" data-kah-clock="1">${formatHubMs(rs.elapsedMs)}</span>
                    <span class="kah-stat">💬 ${answeredCount}/${totalGates}</span>
                    <span class="kah-stat">💧 ${Number(rs.fallsCount)}f</span>
                    ${rs.spriteFound ? '<span class="kah-stat kah-stat--sprite">✨ Sprite</span>' : ''}
                </div>
                <div class="kah-topbar__actions">
                    <div class="kah-cam-group" role="group" aria-label="Camera Zoom Controls">
                        <button type="button" class="kah-hud-btn kah-cam-btn" data-kah-cam-zoom-out="1" aria-label="Zoom Out">−</button>
                        <button type="button" class="kah-hud-btn kah-cam-btn" data-kah-cam-zoom-in="1" aria-label="Zoom In">+</button>
                        <button type="button" class="kah-hud-btn kah-cam-btn ${overviewActive ? 'kah-cam-btn--active' : ''}" data-kah-cam-overview="1" aria-label="Island Overview">🔭</button>
                    </div>
                    <button type="button" class="kah-hud-btn" data-kah-save-exit="1">💾 Save</button>
                    <button type="button" class="kah-hud-btn" data-kah-audio="1" aria-label="Toggle Audio">${muteIcon}</button>
                    <button type="button" class="kah-hud-btn kah-hud-btn--close" data-kah-close="1" aria-label="Close">✕</button>
                </div>
            </div>
            <div class="kah-guide-pill ${rs.carryingSparkStage ? 'kah-guide-pill--spark' : ''}" data-kah-guide="1">
                ${rs.carryingSparkStage ? '🔥' : '🔑'} ${escapeHtml(guideText)}
            </div>
            ${storyHudHtml}
            ${rs.hudSparkToast && rs.hudSparkToastTimer > 0
                ? `<div class="kah-spark-toast" data-kah-spark-toast="1">✨ ${escapeHtml(rs.hudSparkToast)}</div>`
                : ''}
        `;
    },

    renderBriefingModal() {
        if (!this.modalEl || !this.campaign) return;
        const rs = this.runState;
        const sessNum = Number(this.campaign.sessionNumber) || 1;
        const hubName = this.campaign.hubTitle || 'Welcome Table';
        const resumeLabel = rs.activeStageNum > 1
            ? `▶ Resume Stage ${rs.activeStageNum}/4`
            : `🚀 Begin Stage 1/4 at ${hubName}`;
        this.modalEl.hidden = false;
        this.modalEl.innerHTML = `
            <div class="kah-modal" role="dialog" aria-label="${escapeHtml(this.campaign.title)} Briefing">
                <div class="kah-modal__micro">ALPHA YOUTH SESSION ${sessNum} · ${escapeHtml(this.campaign.modeLabel)}</div>
                <h3 class="kah-modal__title">${escapeHtml(this.campaign.title)}</h3>
                <p class="kah-modal__desc">${escapeHtml(this.campaign.briefingIntro)}</p>
                <div class="kah-stage-chips">
                    ${this.campaign.stages.map((st) => (
                        `<span class="kah-stage-chip ${rs.completedStages.has(st.stageNum) ? 'kah-stage-chip--done' : ''}">
                            Stage ${st.stageNum} · ${escapeHtml(st.title)} (${escapeHtml(st.direction)})
                        </span>`
                    )).join('')}
                </div>
                <p class="kah-modal__tip">🎮 ${escapeHtml(this.campaign.briefingTip)}</p>
                <div class="kah-privacy-note">🔒 ${escapeHtml(this.campaign.privacyNote || PRIVACY_NOTE_DEFAULT)}</div>
                <div class="kah-modal__actions">
                    <button type="button" class="kah-btn-primary" data-kah-start="1">${escapeHtml(resumeLabel)}</button>
                    <button type="button" class="kah-btn-secondary" data-kah-close="1">Back to Koinonia</button>
                </div>
            </div>
        `;
    },

    renderActiveGateModal() {
        if (!this.modalEl || !this.campaign) return;
        const rs = this.runState;
        const gate = this.getCurrentGateObject();
        const node = this.world && this.world.stageNodes.get(rs.activeGateStageNum);
        if (!gate || !node) return;

        const stageGates = node.def.gates || [];
        const isMastery = gate.kind === 'mastery' || gate.kind === 'mastery_wordbank';
        const isWordBank = gate.kind === 'mastery_wordbank';
        const displayChoices = isMastery && !isWordBank
            ? shuffleChoices(gate.choices, rs.gateShuffleSalt + rs.activeGateStageNum * 7 + rs.activeGateIndex)
            : gate.choices;
        const lockoutSec = Math.ceil(rs.masteryLockoutSec);
        const chargesHtml = isMastery
            ? `<div class="kah-charges" data-kah-charges="1">🏮 Lantern Charges: ${'🔥'.repeat(rs.lanternCharges)}${'⚫'.repeat(Math.max(0, MASTERY_MAX_CHARGES - rs.lanternCharges))} (${rs.lanternCharges}/${MASTERY_MAX_CHARGES})</div>`
            : '';

        const storyLinkBannerHtml = node.def.storyLinkNote
            ? `<div class="kah-story-link-banner" data-kah-story-link="1">🧭 ${escapeHtml(node.def.storyLinkNote)}</div>`
            : '';

        const prevSparkBannerHtml = rs.gateSparkFeedback
            ? `<div class="kah-spark-inline" data-kah-spark="1">✨ ${escapeHtml(rs.gateSparkFeedback)}</div>`
            : '';

        const otherBoxHtml = rs.gateOtherOpen && gate.allowOther
            ? `
                <div class="kah-other-box" data-kah-other-box="1">
                    <div class="kah-privacy-note" data-kah-privacy-note="1">🔒 ${escapeHtml(this.campaign.privacyNote || PRIVACY_NOTE_DEFAULT)}</div>
                    <textarea class="kah-other-textarea" data-kah-other-input="1" maxlength="240" rows="3" placeholder="Write your honest thought in your own words (min 2 chars, max 240)...">${escapeHtml(rs.gateOtherDraft)}</textarea>
                    ${rs.gateOtherError ? `<div class="kah-wrong-banner" data-kah-other-error="1">⚠️ ${escapeHtml(rs.gateOtherError)}</div>` : ''}
                    <div class="kah-other-footer">
                        <span class="kah-char-count">${rs.gateOtherDraft.length}/240</span>
                        <button type="button" class="kah-btn-primary kah-btn-submit-other" data-kah-submit-other="1" data-kah-other-submit="1">Save &amp; Continue →</button>
                    </div>
                </div>
            `
            : '';

        this.modalEl.hidden = false;
        this.modalEl.innerHTML = `
            <div class="kah-modal kah-modal--gate" role="dialog" aria-label="Stage ${rs.activeGateStageNum} Gate">
                <div class="kah-modal__micro">
                    STAGE ${rs.activeGateStageNum}/4 · ${escapeHtml(node.def.title)} · GATE ${rs.activeGateIndex + 1}/${stageGates.length} · ⏸ TIMER PAUSED
                </div>
                ${storyLinkBannerHtml}
                ${prevSparkBannerHtml}
                <h3 class="kah-modal__title">${escapeHtml(gate.prompt)}</h3>
                ${chargesHtml}
                ${rs.gateWrongFeedback ? `<div class="kah-wrong-banner" data-kah-wrong="1">⚠️ ${escapeHtml(rs.gateWrongFeedback)}${lockoutSec > 0 ? ` (${lockoutSec}s)` : ''}</div>` : ''}
                <div class="${isWordBank ? 'kah-wordbank-grid' : 'kah-choice-list'}" role="group" aria-label="Gate choices">
                    ${displayChoices.map((ch) => {
                        const isOtherSelected = ch.key === 'other' && rs.gateOtherOpen;
                        return `<button type="button" class="${isWordBank ? 'kah-word-chip' : 'kah-choice-btn'} ${ch.key === 'other' ? 'kah-choice-btn--other' : ''} ${isOtherSelected ? 'kah-choice-btn--selected' : ''}" data-kah-choice="${escapeHtml(ch.key)}" ${lockoutSec > 0 ? 'disabled' : ''}>
                            ${escapeHtml(ch.label)}
                        </button>`;
                    }).join('')}
                </div>
                ${otherBoxHtml}
            </div>
        `;
    },

    renderCompletionModal() {
        if (!this.modalEl || !this.campaign) return;
        const rs = this.runState;
        const sessNum = Number(this.campaign.sessionNumber) || 1;
        const medal = computeLocalMedal(rs.elapsedMs, this.campaign);
        const mDisp = medalDisplay(medal);
        const zeroFall = rs.fallsCount === 0;
        const serverRes = rs.serverResult || {};
        const lb = Array.isArray(serverRes.leaderboard) ? serverRes.leaderboard : [];
        const callerStanding = serverRes.callerStanding || null;

        // Build private My Session Table Card (player's own 10 answers ONLY!)
        const tableCardRows = (this.campaign.gates || []).map((g, idx) => {
            const ans = rs.responsesByQuestionId.get(g.questionId);
            let answerText = 'Not answered yet';
            if (ans) {
                if (ans.selectedChoiceKey === 'other' && ans.customAnswerText) {
                    answerText = `My Own Answer: "${ans.customAnswerText}"`;
                } else {
                    const matched = (g.choices || []).find((c) => c.key === ans.selectedChoiceKey);
                    answerText = matched ? matched.label : ans.selectedChoiceKey;
                }
            }
            return `
                <li class="kah-tablecard-item">
                    <div class="kah-tablecard-q">Q${idx + 1} · ${escapeHtml(g.prompt)}</div>
                    <div class="kah-tablecard-a">${escapeHtml(answerText)}</div>
                </li>
            `;
        }).join('');

        const otherMode = this.campaign.mode === 'pre' ? 'after' : 'pre';
        const otherLabel = this.campaign.otherModeButtonLabel
            || (otherMode === 'after' ? `🔥 Play Session ${sessNum} Post-Session` : `⚡ Play Session ${sessNum} Pre-Session`);

        this.modalEl.hidden = false;
        this.modalEl.innerHTML = `
            <div class="kah-modal kah-modal--complete" role="dialog" aria-label="Session ${sessNum} Complete">
                <div class="kah-modal__micro">SESSION ${sessNum} MINI-ISLAND COMPLETE · ALL 4 STAGES LIT</div>
                <h3 class="kah-modal__title">${mDisp.icon} ${escapeHtml(this.campaign.title)} Cleared!</h3>
                <div class="kah-reward-badges">
                    <span class="kah-reward-chip">${mDisp.icon} ${escapeHtml(mDisp.label)} · ${formatHubMs(rs.elapsedMs)}</span>
                    ${zeroFall ? '<span class="kah-reward-chip">👑 Zero-Fall Crown</span>' : `<span class="kah-reward-chip">💧 ${rs.fallsCount} Falls</span>`}
                    ${rs.spriteFound ? '<span class="kah-reward-chip">✨ Hidden Ember Sprite</span>' : ''}
                    ${this.campaign.unlocksRelic ? `<span class="kah-reward-chip">🏆 Relic: ${escapeHtml(this.campaign.relicName)}</span>` : ''}
                </div>
                <div class="kah-tablecard-section">
                    <h4>📋 My Session ${sessNum} Table Card (Private — For Your Fire Circle)</h4>
                    <p class="kah-modal__tip">${escapeHtml(ZERO_PRESSURE_NOTE)}</p>
                    <ol class="kah-tablecard-list">${tableCardRows}</ol>
                </div>
                ${lb.length > 0 || (callerStanding && callerStanding.isIncognito) ? `
                    <div class="kah-lb-section">
                        <h4>🏆 Top 15 Time-Attack Standings</h4>
                        ${callerStanding && callerStanding.isIncognito ? `<div class="kah-privacy-note">🔒 ${escapeHtml(callerStanding.note || 'Hidden from public rankings (Incognito ON)')}</div>` : ''}
                        <ol class="kah-lb-list">
                            ${lb.slice(0, 15).map((r) => (
                                `<li><span>#${Number(r.rank)} ${escapeHtml(r.displayName)}</span><span>${r.zeroFallCleared ? '👑 ' : ''}${formatHubMs(r.bestMs)} · ${Number(r.bestFalls)}f</span></li>`
                            )).join('')}
                        </ol>
                        <p class="kah-modal__tip">${escapeHtml(PASTORAL_DISCLAIMER)}</p>
                    </div>
                ` : ''}
                <div class="kah-modal__actions">
                    <button type="button" class="kah-btn-primary" data-kah-switch-mode="${escapeHtml(otherMode)}">${escapeHtml(otherLabel)}</button>
                    <button type="button" class="kah-btn-secondary" data-kah-close="1">Return to Koinonia</button>
                </div>
            </div>
        `;
    },

    bindEvents() {
        this._boundKeyDown = (e) => {
            if (!this.isOpenFlag) return;
            const tag = e.target && e.target.tagName ? String(e.target.tagName).toUpperCase() : '';
            if (tag === 'TEXTAREA' || tag === 'INPUT') return;
            const code = e.code || '';
            if (code === 'Space') {
                e.preventDefault();
                this.requestJump();
                return;
            }
            if (code === 'ShiftLeft' || code === 'ShiftRight') {
                e.preventDefault();
                this.requestDash();
                return;
            }
            if (code === 'Equal' || code === 'NumpadAdd') {
                this.adjustCameraZoom(-2.5);
                return;
            }
            if (code === 'Minus' || code === 'NumpadSubtract') {
                this.adjustCameraZoom(2.5);
                return;
            }
            this.input.keys.add(code);
        };
        this._boundKeyUp = (e) => {
            this.input.keys.delete(e.code || '');
        };
        this._boundResize = () => {
            this.handleResize();
        };
        this._boundVisChange = () => {
            if (document.hidden) {
                this.stopLoop();
            } else if (this.isOpenFlag) {
                this.startLoop();
            }
        };
        this._boundWheel = (e) => {
            if (!this.isOpenFlag || this.runState.phase !== 'playing') return;
            if (e && e.target && typeof e.target.closest === 'function' && e.target.closest('[data-kah-modal]')) return;
            if (e && typeof e.preventDefault === 'function') e.preventDefault();
            const dy = Number(e && e.deltaY) || 0;
            this.adjustCameraZoom(dy > 0 ? 2.2 : (dy < 0 ? -2.2 : 0));
        };
        this._boundClick = (e) => {
            const target = e && e.target;
            if (!target || typeof target.closest !== 'function') return;
            if (target.closest('[data-kah-start]')) {
                this.beginPlaying();
                return;
            }
            if (target.closest('[data-kah-close]')) {
                this.close();
                return;
            }
            if (target.closest('[data-kah-save-exit]')) {
                void this.handleSaveAndExit();
                return;
            }
            if (target.closest('[data-kah-audio]')) {
                if (this.audio) {
                    const muted = this.audio.toggleMute();
                    if (typeof this.options.onAudioToggle === 'function') this.options.onAudioToggle(muted);
                    this.renderHud();
                }
                return;
            }
            if (target.closest('[data-kah-cam-zoom-in]')) {
                this.adjustCameraZoom(-3.2);
                return;
            }
            if (target.closest('[data-kah-cam-zoom-out]')) {
                this.adjustCameraZoom(3.2);
                return;
            }
            if (target.closest('[data-kah-cam-overview]')) {
                this.toggleCameraOverview();
                return;
            }
            if (target.closest('[data-kah-jump]')) {
                if ((Date.now() - (this._lastJumpPtrAt || 0)) < 450) return;
                this.requestJump();
                return;
            }
            if (target.closest('[data-kah-dash]')) {
                if ((Date.now() - (this._lastDashPtrAt || 0)) < 450) return;
                this.requestDash();
                return;
            }
            if (target.closest('[data-kah-shoot-hoop]')) {
                this.triggerCourtShot();
                return;
            }
            const choiceBtn = target.closest('[data-kah-choice]');
            if (choiceBtn && !choiceBtn.disabled) {
                const key = choiceBtn.getAttribute('data-kah-choice');
                void this.handleGateChoice(key, null);
                return;
            }
            if (target.closest('[data-kah-submit-other]') || target.closest('[data-kah-other-submit]')) {
                const ta = this.modalEl && this.modalEl.querySelector('[data-kah-other-input]');
                const val = ta ? ta.value : this.runState.gateOtherDraft;
                void this.handleGateChoice('other', val);
                return;
            }
            if (target.closest('[data-kah-gate-continue]')) {
                this.advanceAfterGateSpark();
                return;
            }
            const swBtn = target.closest('[data-kah-switch-mode]');
            if (swBtn) {
                const nextMode = swBtn.getAttribute('data-kah-switch-mode') === 'after' ? 'after' : 'pre';
                const cb = this.options && this.options.onSwitchMode;
                this.close({ silentCloseCallback: true });
                if (typeof cb === 'function') cb(nextMode);
            }
        };
        this._boundInput = (e) => {
            const target = e && e.target;
            if (target && target.matches && target.matches('[data-kah-other-input]')) {
                this.runState.gateOtherDraft = String(target.value || '').slice(0, 240);
                if (this.runState.gateOtherError && this.runState.gateOtherDraft.trim().length >= 2) {
                    this.runState.gateOtherError = '';
                    const errEl = this.modalEl && this.modalEl.querySelector('[data-kah-other-error]');
                    if (errEl) errEl.hidden = true;
                }
                const cnt = this.modalEl && this.modalEl.querySelector('.kah-char-count');
                if (cnt) cnt.textContent = `${this.runState.gateOtherDraft.length}/240`;
            }
        };
        this._boundPointerDown = (e) => {
            const target = e && e.target;
            if (target && typeof target.closest === 'function') {
                if (target.closest('[data-kah-jump]')) {
                    if (typeof e.preventDefault === 'function') e.preventDefault();
                    if (typeof e.stopPropagation === 'function') e.stopPropagation();
                    this._lastJumpPtrAt = Date.now();
                    this.requestJump();
                    return;
                }
                if (target.closest('[data-kah-dash]')) {
                    if (typeof e.preventDefault === 'function') e.preventDefault();
                    if (typeof e.stopPropagation === 'function') e.stopPropagation();
                    this._lastDashPtrAt = Date.now();
                    this.requestDash();
                    return;
                }
            }
            const joyZone = target && target.closest ? target.closest('[data-kah-joy-zone], [data-kah-joystick]') : null;
            if (joyZone) {
                if (this.input.joyActive && this.input.joyPointerId !== null && e.pointerId !== this.input.joyPointerId) return;
                if (typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof e.stopPropagation === 'function') e.stopPropagation();
                const padEl = (this.overlayEl && this.overlayEl.querySelector('[data-kah-joystick]')) || joyZone;
                const knobEl = this.overlayEl && this.overlayEl.querySelector('[data-kah-joystick-knob]');
                const zoneRect = joyZone.getBoundingClientRect ? joyZone.getBoundingClientRect() : { left: 0, top: 0, width: 176, height: 176 };
                const baseCx = zoneRect.left + zoneRect.width * 0.5;
                const baseCy = zoneRect.top + zoneRect.height * 0.5;
                const ptX = Number.isFinite(Number(e.clientX)) ? Number(e.clientX) : baseCx;
                const ptY = Number.isFinite(Number(e.clientY)) ? Number(e.clientY) : baseCy;
                // Mobile Legends-style gentle floating re-center clamped inside the 176px hit zone
                const floatX = Math.max(-24, Math.min(24, ptX - baseCx));
                const floatY = Math.max(-24, Math.min(24, ptY - baseCy));
                this.input.joyActive = true;
                this.input.joyPointerId = e.pointerId;
                this.input.joyFloatX = floatX;
                this.input.joyFloatY = floatY;
                this.input.joyOriginX = baseCx + floatX;
                this.input.joyOriginY = baseCy + floatY;
                this.input.joyWasEdge = false;
                const mc = resolveMobileControls();
                if (mc && typeof mc.triggerControlFeedback === 'function') {
                    mc.triggerControlFeedback('stick_engage', !(this.audio && this.audio.muted));
                }
                if (mc && typeof mc.updateJoystickVisuals === 'function') {
                    mc.updateJoystickVisuals(padEl, knobEl, 0, 0, true, {
                        maxTravel: 42,
                        floatingOffsetX: floatX,
                        floatingOffsetY: floatY
                    });
                }
                return;
            }
            // Ignore HUD buttons, action buttons & modals for canvas orbit/pinch
            if (target && target.closest && (
                target.closest('[data-kah-modal]')
                || target.closest('[data-kah-hud]')
                || target.closest('[data-kah-controls]')
            )) {
                return;
            }
            if (this.runState.phase !== 'playing') return;
            this.input.camPointers.set(e.pointerId, { x: Number(e.clientX) || 0, y: Number(e.clientY) || 0 });
            if (this.input.camPointers.size === 2) {
                const pts = Array.from(this.input.camPointers.values());
                this.input.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            }
        };
        this._boundPointerMove = (e) => {
            if (this.input.joyActive && e.pointerId === this.input.joyPointerId) {
                const dx = (e.clientX || 0) - this.input.joyOriginX;
                const dy = (e.clientY || 0) - this.input.joyOriginY;
                const maxR = 46;
                const dist = Math.hypot(dx, dy);
                const cl = Math.min(dist, maxR);
                const nx = dist > 1 ? (dx / dist) * (cl / maxR) : 0;
                const ny = dist > 1 ? (dy / dist) * (cl / maxR) : 0;
                this.input.joyX = nx;
                this.input.joyY = ny;
                const padEl = this.overlayEl && this.overlayEl.querySelector('[data-kah-joystick]');
                const knob = this.overlayEl && this.overlayEl.querySelector('[data-kah-joystick-knob]');
                const mc = resolveMobileControls();
                if (mc && typeof mc.updateJoystickVisuals === 'function') {
                    const st = mc.updateJoystickVisuals(padEl, knob, nx, ny, true, {
                        maxTravel: 42,
                        floatingOffsetX: this.input.joyFloatX,
                        floatingOffsetY: this.input.joyFloatY
                    });
                    if (st.isEdge && !this.input.joyWasEdge) {
                        this.input.joyWasEdge = true;
                        if (typeof mc.triggerControlFeedback === 'function') {
                            mc.triggerControlFeedback('stick_edge', !(this.audio && this.audio.muted));
                        }
                    } else if (!st.isEdge) {
                        this.input.joyWasEdge = false;
                    }
                } else if (knob && knob.style) {
                    knob.style.transform = `translate(${Math.round(nx * maxR)}px, ${Math.round(ny * maxR)}px)`;
                }
                return;
            }
            if (!this.input.camPointers.has(e.pointerId)) return;
            const prev = this.input.camPointers.get(e.pointerId);
            const curX = Number(e.clientX) || 0;
            const curY = Number(e.clientY) || 0;
            this.input.camPointers.set(e.pointerId, { x: curX, y: curY });

            if (this.input.camPointers.size === 1) {
                const dx = curX - prev.x;
                const dy = curY - prev.y;
                this.orbitCamera(-dx * 0.0065, dy * 0.0045);
            } else if (this.input.camPointers.size >= 2) {
                const pts = Array.from(this.input.camPointers.values());
                const nextDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
                if (this.input.lastPinchDist !== null) {
                    this.handlePinchZoom(this.input.lastPinchDist, nextDist);
                }
                this.input.lastPinchDist = nextDist;
            }
        };
        this._boundPointerUp = (e) => {
            if (this.input.joyActive && e.pointerId === this.input.joyPointerId) {
                this.input.joyActive = false;
                this.input.joyPointerId = null;
                this.input.joyX = 0;
                this.input.joyY = 0;
                this.input.joyFloatX = 0;
                this.input.joyFloatY = 0;
                this.input.joyWasEdge = false;
                const padEl = this.overlayEl && this.overlayEl.querySelector('[data-kah-joystick]');
                const knob = this.overlayEl && this.overlayEl.querySelector('[data-kah-joystick-knob]');
                const mc = resolveMobileControls();
                if (mc && typeof mc.updateJoystickVisuals === 'function') {
                    mc.updateJoystickVisuals(padEl, knob, 0, 0, false, {
                        maxTravel: 42,
                        floatingOffsetX: 0,
                        floatingOffsetY: 0
                    });
                } else if (knob && knob.style) {
                    knob.style.transform = 'translate(0px, 0px)';
                }
            }
            if (this.input.camPointers.has(e.pointerId)) {
                this.input.camPointers.delete(e.pointerId);
                if (this.input.camPointers.size < 2) {
                    this.input.lastPinchDist = null;
                }
            }
        };

        window.addEventListener('keydown', this._boundKeyDown);
        window.addEventListener('keyup', this._boundKeyUp);
        window.addEventListener('resize', this._boundResize);
        if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
            window.visualViewport.addEventListener('resize', this._boundResize);
        }
        document.addEventListener('visibilitychange', this._boundVisChange);
        if (this.overlayEl) {
            this.overlayEl.addEventListener('click', this._boundClick);
            this.overlayEl.addEventListener('input', this._boundInput);
            this.overlayEl.addEventListener('pointerdown', this._boundPointerDown);
            this.overlayEl.addEventListener('wheel', this._boundWheel, { passive: false });
        }
        window.addEventListener('pointermove', this._boundPointerMove);
        window.addEventListener('pointerup', this._boundPointerUp);
        window.addEventListener('pointercancel', this._boundPointerUp);
    },

    unbindEvents() {
        if (this._boundKeyDown) window.removeEventListener('keydown', this._boundKeyDown);
        if (this._boundKeyUp) window.removeEventListener('keyup', this._boundKeyUp);
        if (this._boundResize) {
            window.removeEventListener('resize', this._boundResize);
            if (window.visualViewport && typeof window.visualViewport.removeEventListener === 'function') {
                window.visualViewport.removeEventListener('resize', this._boundResize);
            }
        }
        if (this._boundVisChange) document.removeEventListener('visibilitychange', this._boundVisChange);
        if (this.overlayEl) {
            if (this._boundClick) this.overlayEl.removeEventListener('click', this._boundClick);
            if (this._boundInput) this.overlayEl.removeEventListener('input', this._boundInput);
            if (this._boundPointerDown) this.overlayEl.removeEventListener('pointerdown', this._boundPointerDown);
            if (this._boundWheel) this.overlayEl.removeEventListener('wheel', this._boundWheel);
        }
        if (this._boundPointerMove) window.removeEventListener('pointermove', this._boundPointerMove);
        if (this._boundPointerUp) {
            window.removeEventListener('pointerup', this._boundPointerUp);
            window.removeEventListener('pointercancel', this._boundPointerUp);
        }
        this._boundKeyDown = null;
        this._boundKeyUp = null;
        this._boundResize = null;
        this._boundVisChange = null;
        this._boundClick = null;
        this._boundInput = null;
        this._boundWheel = null;
        this._boundPointerDown = null;
        this._boundPointerMove = null;
        this._boundPointerUp = null;
    },

    startLoop() {
        if (this.rafId !== null || typeof requestAnimationFrame !== 'function') return;
        this.lastFrameMs = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
        const tick = (nowMs) => {
            if (!this.isOpenFlag) {
                this.rafId = null;
                return;
            }
            const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
            this.lastFrameMs = nowMs;
            this.stepSimulation(dt);
            if (this.renderer && this.scene && this.camera) {
                this.renderer.render(this.scene, this.camera);
            }
            this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
    },

    stopLoop() {
        if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this.rafId);
        }
        this.rafId = null;
    },

    close({ silentCloseCallback = false } = {}) {
        const onCloseCb = !silentCloseCallback && this.options ? this.options.onClose : null;
        this.closeModalCleanly();
        this.dispose();
        if (typeof onCloseCb === 'function') {
            try { onCloseCb(); } catch (_e) {}
        }
    },

    dispose() {
        this.isOpenFlag = false;
        this.stopLoop();
        this.unbindEvents();
        this.input.keys.clear();
        this.input.camPointers.clear();
        this.input.lastPinchDist = null;

        if (this.cameraRig && typeof this.cameraRig.dispose === 'function') {
            try { this.cameraRig.dispose(); } catch (_e) {}
            this.cameraRig = null;
        }
        if (this.lightingHandle && typeof this.lightingHandle.dispose === 'function') {
            try { this.lightingHandle.dispose(); } catch (_e) {}
            this.lightingHandle = null;
        }

        if (this.player) {
            const api = resolveAvatarApi();
            if (this.player.avatarParts && api && typeof api.disposeAvatarParts === 'function') {
                try { api.disposeAvatarParts(this.player.avatarParts); } catch (_e) {}
            }
            disposeObjectTree(this.player.group);
            disposeObjectTree(this.player.shadowBlob);
            this.player = null;
        }
        if (this.world && typeof this.world.dispose === 'function') {
            this.world.dispose();
            this.world = null;
        }
        if (this.scene) {
            disposeObjectTree(this.scene);
            this.scene = null;
        }
        if (this.renderer) {
            try {
                if (typeof this.renderer.dispose === 'function') this.renderer.dispose();
                if (typeof this.renderer.forceContextLoss === 'function') this.renderer.forceContextLoss();
            } catch (_e) {}
            this.renderer = null;
        }
        if (this.audio && typeof this.audio.dispose === 'function') {
            this.audio.dispose();
            this.audio = null;
        }
        if (this.overlayEl && this.overlayEl.parentNode) {
            this.overlayEl.parentNode.removeChild(this.overlayEl);
        }
        this.overlayEl = null;
        this.canvasEl = null;
        this.hudEl = null;
        this.modalEl = null;
        this.camera = null;
        this.campaign = null;
        this.options = null;
    }
};

export const KoinoniaAlphaHub = Object.freeze({
    open: (campaignDef, opts) => KoinoniaAlphaHubEngine.open(campaignDef, opts),
    close: () => KoinoniaAlphaHubEngine.close(),
    isOpen: () => KoinoniaAlphaHubEngine.isOpen(),
    dispose: () => KoinoniaAlphaHubEngine.dispose(),
    formatHubMs,
    buildDynamicSignboardSprite
});

if (typeof window !== 'undefined') {
    window.KoinoniaAlphaHub = KoinoniaAlphaHub;
}
