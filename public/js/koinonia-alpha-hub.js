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
import { buildScenicHorizonBackdrop } from './koinonia-scenic-horizon.js?v=185';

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

function createTerracedIsland(radius, mats, eco) {
    const grp = new THREE.Group();
    const segs = eco ? 14 : 22;

    // Deep tapered sea cliff skirt
    const cliff = new THREE.Mesh(
        new THREE.CylinderGeometry(radius + 0.55, Math.max(1.8, radius * 0.52), 4.6, segs),
        mats.rock
    );
    cliff.position.y = -2.6;
    grp.add(cliff);

    // Organic scattered shoreline foam puffs around cliff edge (InstancedMesh — ZERO concentric circle lines!)
    const puffCount = eco ? 10 : 18;
    const foamGeo = new THREE.DodecahedronGeometry(1, 0);
    const foam = new THREE.InstancedMesh(foamGeo, mats.foam, puffCount);
    foam.name = 'TerraceOrganicShoreFoam';
    const foamDummy = new THREE.Object3D();
    for (let i = 0; i < puffCount; i += 1) {
        const ang = (i / puffCount) * Math.PI * 2 + ((i % 3) - 1) * 0.14;
        const rad = radius + 0.52 + (i % 3) * 0.36;
        foamDummy.position.set(Math.cos(ang) * rad, -2.08, Math.sin(ang) * rad);
        foamDummy.rotation.set(0, ang * 1.7, 0);
        foamDummy.scale.set(0.68 + (i % 4) * 0.18, 0.09, 0.54 + ((i + 1) % 3) * 0.16);
        foamDummy.updateMatrix();
        foam.setMatrixAt(i, foamDummy.matrix);
    }
    if (foam.instanceMatrix) foam.instanceMatrix.needsUpdate = true;
    grp.add(foam);

    // Sandy beach rim terrace
    const shore = new THREE.Mesh(
        new THREE.CylinderGeometry(radius + 0.45, radius + 0.72, 0.58, segs),
        mats.sand
    );
    shore.position.y = -0.36;
    grp.add(shore);

    // Lower rich emerald turf bevel
    const turfBase = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius + 0.25, 0.42, segs),
        mats.grassDark
    );
    turfBase.position.y = -0.02;
    turfBase.receiveShadow = true;
    grp.add(turfBase);

    // Upper sunlit grass meadow cap
    const turfCap = new THREE.Mesh(
        new THREE.CylinderGeometry(radius - 0.32, radius - 0.05, 0.32, segs),
        mats.grass
    );
    turfCap.position.y = 0.15;
    turfCap.receiveShadow = true;
    grp.add(turfCap);

    return { group: grp, foam };
}

function buildCenterHubLandmark(campaign, mats, eco) {
    const tableGroup = new THREE.Group();
    tableGroup.name = 'CenterHubPergolaTable';
    tableGroup.userData.landmarkStyle = 'center_pergola_table';
    tableGroup.position.set(0, 0.3, 0);

    // Cobble stone patio under Center Table
    const patio = new THREE.Mesh(
        new THREE.CylinderGeometry(4.1, 4.3, 0.1, eco ? 14 : 20),
        mats.stone
    );
    patio.position.y = 0.05;
    patio.receiveShadow = true;
    tableGroup.add(patio);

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

    // Center Hub perimeter trees (placed at diagonals NE, SE, SW, NW — away from N/E/S/W bridges!)
    const centerTreeAngles = [0.68, 0.92, 2.25, 2.48, 3.82, 4.08, 5.42, 5.65];
    for (let i = 0; i < centerTreeAngles.length; i += 1) {
        if (eco && i % 2 === 1) continue;
        const ang = centerTreeAngles[i];
        const r = 6.2 + (i % 2) * 0.9;
        treePlacements.push({
            x: Math.cos(ang) * r,
            z: Math.sin(ang) * r,
            scale: 0.92 + (i % 3) * 0.18,
            kind: i % 2 === 0 ? 'pine' : 'olive'
        });
    }

    // Center Hub perimeter bushes, wildflowers & shoreline boulders
    for (let i = 0; i < (eco ? 8 : 16); i += 1) {
        const ang = 0.35 + (i / (eco ? 8 : 16)) * Math.PI * 2;
        if (Math.abs(Math.sin(ang * 2)) < 0.32) continue; // keep bridge approaches wide open
        bushPlacements.push({ x: Math.cos(ang) * 5.6, z: Math.sin(ang) * 5.6, scale: 0.55 + (i % 3) * 0.16 });
        flowerPlacements.push({ x: Math.cos(ang + 0.12) * 5.1, z: Math.sin(ang + 0.12) * 5.1, colorIdx: i % 4 });
        boulderPlacements.push({ x: Math.cos(ang - 0.1) * 7.6, z: Math.sin(ang - 0.1) * 7.6, scale: 0.48 + (i % 3) * 0.22 });
    }

    // Each Stage Island perimeter nature (3–5 trees, bushes, wildflowers, mossy boulders)
    for (let s = 0; s < stageCenters.length; s += 1) {
        const sc = stageCenters[s];
        const backAng = Math.atan2(sc.dz, sc.dx); // away from bridge entrance
        const offsets = eco ? [-0.95, 0.0, 0.95] : [-1.25, -0.62, 0.0, 0.62, 1.25];
        for (let k = 0; k < offsets.length; k += 1) {
            const a = backAng + offsets[k];
            const rad = STAGE_ISLAND_RADIUS - 1.25;
            treePlacements.push({
                x: sc.ix + Math.cos(a) * rad,
                z: sc.iz + Math.sin(a) * rad,
                scale: 0.85 + ((s + k) % 3) * 0.16,
                kind: (s + k) % 2 === 0 ? 'pine' : 'olive'
            });
            bushPlacements.push({
                x: sc.ix + Math.cos(a + 0.22) * (rad - 0.5),
                z: sc.iz + Math.sin(a + 0.22) * (rad - 0.5),
                scale: 0.48 + (k % 2) * 0.18
            });
            flowerPlacements.push({
                x: sc.ix + Math.cos(a - 0.18) * (rad - 0.8),
                z: sc.iz + Math.sin(a - 0.18) * (rad - 0.8),
                colorIdx: (s + k) % 4
            });
            boulderPlacements.push({
                x: sc.ix + Math.cos(a + 0.1) * (STAGE_ISLAND_RADIUS - 0.55),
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
        dummy.position.set(tp.x, 0.3 + 0.62 * tp.scale, tp.z);
        dummy.rotation.set(0, i * 0.85, 0);
        dummy.scale.set(tp.scale, tp.scale, tp.scale);
        dummy.updateMatrix();
        treeTrunksInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tp.x, 0.3 + 1.75 * tp.scale, tp.z);
        dummy.scale.set(tp.scale * (tp.kind === 'olive' ? 1.1 : 1.0), tp.scale * (tp.kind === 'olive' ? 0.82 : 1.05), tp.scale);
        dummy.updateMatrix();
        treeCanopyLowInst.setMatrixAt(i, dummy.matrix);
        if (typeof treeCanopyLowInst.setColorAt === 'function') {
            tmpColor.setHex(canopyTints[i % canopyTints.length]);
            treeCanopyLowInst.setColorAt(i, tmpColor);
        }

        dummy.position.set(tp.x, 0.3 + 2.55 * tp.scale, tp.z);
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
        dummy.position.set(bp.x, 0.3 + 0.32 * bp.scale, bp.z);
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
        dummy.position.set(fp.x, 0.44, fp.z);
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
        dummy.position.set(rp.x, 0.18, rp.z);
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

function buildMiniIslandGeometry(scene, campaign, opts) {
    const eco = Boolean(opts && opts.ecoGraphics);
    const isRestMode = Boolean(opts && opts.isRestMode);
    const root = new THREE.Group();
    root.name = 'AlphaMiniIslandRoot';
    scene.add(root);

    // 1. Mount shared Reusable Scenic Horizon Template (closer visible mountains & clouds!)
    const horizonBuilder = resolveHorizonBuilder();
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
            seed: 184101 + (Number(campaign && campaign.sessionNumber) || 1) * 17
        })
        : null;

    // Shared stylized-realism PBR material palette
    const mats = {
        rock: new THREE.MeshStandardMaterial({ color: 0x6b5849, roughness: 0.93, flatShading: true }),
        grass: new THREE.MeshStandardMaterial({ color: 0x4f9858, roughness: 0.84, flatShading: true }),
        grassDark: new THREE.MeshStandardMaterial({ color: 0x3b7b48, roughness: 0.88, flatShading: true }),
        sand: new THREE.MeshStandardMaterial({ color: 0xdfc79f, roughness: 0.9, flatShading: true }),
        stone: new THREE.MeshStandardMaterial({ color: 0x9b9286, roughness: 0.88, flatShading: true }),
        wood: new THREE.MeshStandardMaterial({ color: 0x9a6432, roughness: 0.82, flatShading: true }),
        woodDark: new THREE.MeshStandardMaterial({ color: 0x6b411e, roughness: 0.88, flatShading: true }),
        goldTrim: new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x92400e, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.35 }),
        lanternGlow: new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 1.75, roughness: 0.2 }),
        foam: new THREE.MeshBasicMaterial({ color: isRestMode ? 0x93c5fd : 0xfef3c7, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
    };

    const islandFoams = [];
    const signboards = [];
    const craftedLandmarks = [];

    // 2. Sculpted Terraced Center Hub Island (x: 0, z: 0)
    const centerTerrace = createTerracedIsland(CENTER_HUB_RADIUS, mats, eco);
    root.add(centerTerrace.group);
    islandFoams.push(centerTerrace.foam);

    // Cobble stepping stones radiating from Center Pergola toward N/E/S/W bridge heads
    const radialDirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (let d = 0; d < radialDirs.length; d += 1) {
        const rdx = radialDirs[d][0];
        const rdz = radialDirs[d][1];
        for (let step = 0; step < 3; step += 1) {
            const sd = 4.6 + step * 1.25;
            const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.08, 8), mats.stone);
            stone.position.set(rdx * sd, 0.31, rdz * sd);
            root.add(stone);
        }
        // Warm bridge-head timber lantern posts framing each spoke entrance
        const px = -rdz;
        const pz = rdx;
        for (let side = -1; side <= 1; side += 2) {
            const lx = rdx * (CENTER_HUB_RADIUS - 0.55) + px * side * 1.95;
            const lz = rdz * (CENTER_HUB_RADIUS - 0.55) + pz * side * 1.95;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.75, 6), mats.woodDark);
            post.position.set(lx, 1.15, lz);
            const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), mats.lanternGlow);
            lamp.position.set(lx, 2.1, lz);
            root.add(post, lamp);
        }
    }

    // Crafted Center Hub Pergola & Table
    const hubBuilt = buildCenterHubLandmark(campaign, mats, eco);
    root.add(hubBuilt.tableGroup);
    if (hubBuilt.hubSign) signboards.push(hubBuilt.hubSign);
    craftedLandmarks.push({ stageNum: 0, style: 'center_pergola_table', group: hubBuilt.tableGroup });

    // 3. Build 4 Radial Stage Districts (N, E, S, W) + Timber Obstacle Bridges + Return Boardwalk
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
        const dx = Number(st.dirVec && st.dirVec.x) || 0;
        const dz = Number(st.dirVec && st.dirVec.z) || 0;
        const px = -dz;
        const pz = dx;
        const accentHex = st.accent || '#F59E0B';
        const accentInt = parseInt(String(accentHex).replace('#', ''), 16) || 0xf59e0b;

        const ix = dx * STAGE_ISLAND_DIST;
        const iz = dz * STAGE_ISLAND_DIST;
        stageCenters.push({ ix, iz, dx, dz });

        // Sculpted Terraced Stage District Island
        const stTerrace = createTerracedIsland(STAGE_ISLAND_RADIUS, mats, eco);
        stTerrace.group.position.set(ix, 0, iz);
        root.add(stTerrace.group);
        islandFoams.push(stTerrace.foam);

        // Stage landing lantern posts
        for (let side = -1; side <= 1; side += 2) {
            const lx = ix - dx * (STAGE_ISLAND_RADIUS - 0.6) + px * side * 1.9;
            const lz = iz - dz * (STAGE_ISLAND_RADIUS - 0.6) + pz * side * 1.9;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.7, 6), mats.woodDark);
            post.position.set(lx, 1.12, lz);
            const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), mats.lanternGlow);
            lamp.position.set(lx, 2.04, lz);
            root.add(post, lamp);
        }

        platforms.push({
            id: `stage-${stageNum}-island`,
            kind: 'cylinder',
            stageNum,
            x: ix,
            y: -0.06,
            z: iz,
            topY: 0.3,
            radius: STAGE_ISLAND_RADIUS,
            solid: true,
            active: true
        });

        // Distinct Crafted 3D Landmark Monument seated behind the Stage Gate Pedestal
        const landmarkStyle = st.landmarkStyle || defaultSession1Styles[(stageNum - 1) % defaultSession1Styles.length];
        const landmarkGrp = buildStageLandmark(landmarkStyle, accentInt, mats, eco);
        landmarkGrp.position.set(ix + dx * 2.1, 0.3, iz + dz * 2.1);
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
        const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.3, 0.48, 12), mats.stone);
        pedestal.position.set(pedX, 0.54, pedZ);
        const pedCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), pedMat);
        pedCrystal.position.set(pedX, 1.68, pedZ);
        const pedRing = new THREE.Mesh(
            new THREE.RingGeometry(1.42, 1.82, 24),
            new THREE.MeshBasicMaterial({ color: accentInt, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
        );
        pedRing.rotation.x = -Math.PI / 2;
        pedRing.position.set(pedX, 0.35, pedZ);
        root.add(pedestal, pedCrystal, pedRing);

        // Unclipped Dynamic 3D Floating Signboard
        const stSign = buildDynamicSignboardSprite(`Stage ${stageNum}: ${st.title}`, accentHex);
        if (stSign) {
            stSign.sprite.position.set(ix + dx * 0.4, 4.55, iz + dz * 0.4);
            root.add(stSign.sprite);
            signboards.push(stSign);
        }

        // Animated Golden Wayfinding Chevrons (pulse outward toward active Stage, reverse inward when carrying Stage Spark!)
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

        // Timber Obstacle Bridge Platforms between Center Hub (dist ~9) and Stage Island (dist ~28)
        const bridgePlatforms = [];
        const addBoxPlat = (cfg) => {
            const mat = new THREE.MeshStandardMaterial({
                color: cfg.color || accentInt,
                emissive: cfg.emissive || 0x1e293b,
                emissiveIntensity: 0.28,
                roughness: 0.62,
                transparent: true,
                opacity: 0.96,
                flatShading: true
            });
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d), mat);
            mesh.position.set(cfg.x, cfg.y, cfg.z);
            mesh.castShadow = !eco;
            mesh.receiveShadow = true;

            // Add subtle timber deck rails on solid/moving platforms so bridges look crafted
            if (cfg.type === 'solid' || cfg.type === 'moving') {
                const railMat = mats.woodDark;
                const railLen = dx === 0 ? cfg.d * 0.85 : cfg.w * 0.85;
                const rGeo = dx === 0
                    ? new THREE.BoxGeometry(0.14, 0.34, railLen)
                    : new THREE.BoxGeometry(railLen, 0.34, 0.14);
                const r1 = new THREE.Mesh(rGeo, railMat);
                const r2 = new THREE.Mesh(rGeo, railMat);
                const off = (dx === 0 ? cfg.w : cfg.d) * 0.46;
                if (dx === 0) {
                    r1.position.set(-off, cfg.h * 0.5 + 0.16, 0);
                    r2.position.set(off, cfg.h * 0.5 + 0.16, 0);
                } else {
                    r1.position.set(0, cfg.h * 0.5 + 0.16, -off);
                    r2.position.set(0, cfg.h * 0.5 + 0.16, off);
                }
                mesh.add(r1, r2);
            }

            root.add(mesh);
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
                axis: cfg.axis || null,
                amp: Number(cfg.amp) || 0,
                speed: Number(cfg.speed) || 0,
                phase: Number(cfg.phase) || 0,
                launchVy: Number(cfg.launchVy) || 0,
                crumbleState: 'idle',
                crumbleTimer: 0,
                solid: true,
                unlocked: false
            };
            platforms.push(pObj);
            bridgePlatforms.push(pObj);
            return pObj;
        };

        const dists = [11.8, 16.5, 21.2, 25.8];
        for (let b = 0; b < dists.length; b += 1) {
            const bd = dists[b];
            const bx = dx * bd;
            const bz = dz * bd;
            let pType = 'solid';
            let axis = null;
            let amp = 0;
            let speed = 0;
            let launchVy = 0;
            let color = 0x9a6432; // warm timber plank base

            if (stageNum === 1) {
                if (b === 1) { pType = 'moving'; axis = dx === 0 ? 'x' : 'z'; amp = 1.9; speed = 1.15; color = accentInt; }
                if (b === 2) { pType = 'bounce'; launchVy = 14.5; color = 0x22c55e; }
            } else if (stageNum === 2) {
                if (b === 1 || b === 2) { pType = 'crumbling'; color = 0xec4899; }
                if (b === 3) { pType = 'moving'; axis = dx === 0 ? 'x' : 'z'; amp = 2.0; speed = 1.25; color = accentInt; }
            } else if (stageNum === 3) {
                if (b === 1) { pType = 'moving'; axis = dx === 0 ? 'x' : 'z'; amp = 2.1; speed = 1.3; color = accentInt; }
                if (b === 2) { pType = 'solid'; color = 0x7c5330; }
                if (b === 3) { pType = 'crumbling'; color = 0x8b5cf6; }
            } else {
                if (b === 0) { pType = 'moving'; axis = dx === 0 ? 'x' : 'z'; amp = 2.0; speed = 1.35; color = accentInt; }
                if (b === 1) { pType = 'bounce'; launchVy = 15.0; color = 0x22c55e; }
                if (b === 2) { pType = 'crumbling'; color = 0xf59e0b; }
            }

            addBoxPlat({
                id: `s${stageNum}-b${b + 1}`,
                type: pType,
                x: bx,
                y: 0.05 + b * 0.14,
                z: bz,
                w: dx === 0 ? 3.8 : 3.6,
                h: 0.62,
                d: dz === 0 ? 3.8 : 3.6,
                axis,
                amp,
                speed,
                phase: b * 0.9,
                launchVy,
                color
            });
        }

        // Rotating Sweeper Bar on Stage 3 & Stage 4 middle deck (~75% gentle speed)
        if (stageNum === 3 || stageNum === 4) {
            const swDist = stageNum === 3 ? 21.2 : 25.8;
            const swX = dx * swDist;
            const swZ = dz * swDist;
            const swY = stageNum === 3 ? 1.15 : 1.3;
            const barMesh = new THREE.Mesh(
                new THREE.CylinderGeometry(0.22, 0.22, 4.4, 8),
                new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xea580c, emissiveIntensity: 0.6 })
            );
            barMesh.rotation.z = Math.PI / 2;
            barMesh.position.set(swX, swY, swZ);
            root.add(barMesh);
            sweepers.push({
                stageNum,
                mesh: barMesh,
                x: swX,
                y: swY,
                z: swZ,
                halfLen: 2.2,
                angle: 0,
                speed: stageNum === 3 ? 1.25 : -1.4
            });
        }

        // Optional Hidden Ember Sprite on a scenic side-rock off Stage 2's East Bridge!
        if (st.hasHiddenSprite) {
            const sideX = dx * 16.5 + px * 6.4;
            const sideZ = dz * 16.5 + pz * 6.4;
            addBoxPlat({
                id: 's2-sprite-rock',
                type: 'solid',
                x: sideX,
                y: 0.4,
                z: sideZ,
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
            spriteMesh.position.set(sideX, 1.55, sideZ);
            root.add(spriteMesh);
            hiddenSpriteObj = {
                mesh: spriteMesh,
                x: sideX,
                y: 1.55,
                z: sideZ,
                collected: false
            };
        }

        // Golden Express Return Timber Boardwalk with glowing lantern posts!
        const retMat = new THREE.MeshStandardMaterial({
            color: 0xfde68a,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.65,
            transparent: true,
            opacity: 0.92
        });
        const retLen = STAGE_ISLAND_DIST - CENTER_HUB_RADIUS - STAGE_ISLAND_RADIUS + 2.2;
        const retW = dx === 0 ? 2.65 : retLen;
        const retD = dz === 0 ? 2.65 : retLen;
        const retX = dx * ((CENTER_HUB_RADIUS + STAGE_ISLAND_DIST - STAGE_ISLAND_RADIUS) * 0.5) + px * 3.45;
        const retZ = dz * ((CENTER_HUB_RADIUS + STAGE_ISLAND_DIST - STAGE_ISLAND_RADIUS) * 0.5) + pz * 3.45;
        const retMesh = new THREE.Mesh(new THREE.BoxGeometry(retW, 0.34, retD), retMat);
        retMesh.position.set(retX, 0.14, retZ);
        retMesh.visible = false;

        // Glowing return beacons along the express boardwalk
        for (let rb = -1; rb <= 1; rb += 1) {
            const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mats.lanternGlow);
            if (dx === 0) beacon.position.set(0, 0.85, rb * (retLen * 0.3));
            else beacon.position.set(rb * (retLen * 0.3), 0.85, 0);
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
            y: 0.14,
            z: retZ,
            baseX: retX,
            baseY: 0.14,
            baseZ: retZ,
            prevX: retX,
            prevY: 0.14,
            prevZ: retZ,
            w: retW,
            h: 0.34,
            d: retD,
            solid: false,
            unlocked: false
        };
        platforms.push(returnBridgePlat);

        stageNodes.set(stageNum, {
            stageNum,
            def: st,
            landmarkStyle,
            landmarkGrp,
            islandX: ix,
            islandZ: iz,
            pedestalX: pedX,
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
        scenicHorizon,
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

function buildPlayerAvatarGroup(avatarConfig) {
    const group = new THREE.Group();
    const api = resolveAvatarApi();
    let avatarParts = null;

    if (api && typeof api.buildAvatarParts === 'function') {
        try {
            const sanitized = typeof api.sanitize === 'function' ? api.sanitize(avatarConfig) : avatarConfig;
            avatarParts = api.buildAvatarParts(THREE, sanitized);
            group.add(avatarParts);
        } catch (_e) {
            avatarParts = null;
        }
    }

    if (!avatarParts) {
        const cloak = new THREE.Mesh(
            new THREE.ConeGeometry(0.38, 1.05, 8),
            new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.72, flatShading: true })
        );
        cloak.position.y = 0.62;
        const head = new THREE.Mesh(
            new THREE.SphereGeometry(0.24, 10, 8),
            new THREE.MeshStandardMaterial({ color: 0xfde6c4, roughness: 0.65 })
        );
        head.position.y = 1.32;
        group.add(cloak, head);
    }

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

    return { group, avatarParts, sparkOrb, shadowBlob };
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
        serverResult: null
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
            serverResult: null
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

        const hemi = new THREE.HemisphereLight(isRestMode ? 0x93c5fd : 0xffe4c4, 0x2c3c4c, isRestMode ? 0.7 : 1.05);
        const sun = new THREE.DirectionalLight(isRestMode ? 0xbfdbfe : 0xffd59e, isRestMode ? 0.9 : 1.75);
        sun.position.set(28, 38, 22);
        if (!eco) {
            sun.castShadow = true;
            if (sun.shadow && sun.shadow.mapSize) {
                sun.shadow.mapSize.width = 1024;
                sun.shadow.mapSize.height = 1024;
            }
        }
        scene.add(hemi, sun);

        this.world = buildMiniIslandGeometry(scene, this.campaign, { ecoGraphics: eco, isRestMode });

        const player = buildPlayerAvatarGroup(this.options.avatarConfig || null);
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

            for (let i = 0; i < node.bridgePlatforms.length; i += 1) {
                const bp = node.bridgePlatforms[i];
                bp.unlocked = isUnlocked;
                bp.solid = isUnlocked && bp.crumbleState !== 'dropped';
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

    requestJump() {
        if (this.runState.phase !== 'playing') return;
        this.runState.jumpBufferTimer = JUMP_BUFFER_SEC;
        const mc = resolveMobileControls();
        if (mc && typeof mc.triggerControlFeedback === 'function') {
            mc.triggerControlFeedback('jump', !(this.audio && this.audio.muted));
        }
    },

    requestDash() {
        if (this.runState.phase !== 'playing') return;
        if (this.runState.dashCooldown > 0) return;
        this.runState.dashTimer = DASH_DURATION_SEC;
        this.runState.dashCooldown = DASH_COOLDOWN_SEC;
        this.runState._dashRingCooling = true;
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
                    node.pedCrystal.position.y = 1.68 + Math.sin(this.elapsedTotal * 2.5 + node.stageNum) * 0.14;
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
                this.world.hiddenSpriteObj.mesh.position.y = 1.55 + Math.sin(this.elapsedTotal * 3.2) * 0.22;
            }
        }

        if (rs.phase !== 'playing' || !this.player || !this.world) {
            return;
        }

        // Advance speedrun clock ONLY when not paused (never ticks inside gates!)
        if (!rs.timerPaused) {
            rs.elapsedMs += stepDt * 1000;
        }

        // Update dynamic platforms (moving + crumbling 1.6s)
        for (let i = 0; i < this.world.platforms.length; i += 1) {
            const p = this.world.platforms[i];
            if (p.kind !== 'box') continue;
            p.prevX = p.x;
            p.prevY = p.y;
            p.prevZ = p.z;

            if (p.type === 'moving' && p.unlocked) {
                const offset = Math.sin(this.elapsedTotal * p.speed + p.phase) * p.amp;
                if (p.axis === 'x') p.x = p.baseX + offset;
                if (p.axis === 'z') p.z = p.baseZ + offset;
                if (p.mesh) p.mesh.position.set(p.x, p.y, p.z);
            } else if (p.type === 'crumbling' && p.unlocked) {
                if (p.crumbleState === 'shaking') {
                    p.crumbleTimer += stepDt;
                    if (p.mesh) {
                        p.mesh.position.x = p.baseX + Math.sin(this.elapsedTotal * 48) * 0.08;
                    }
                    if (p.crumbleTimer >= CRUMBLE_DROP_SEC) {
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

        // Update rotating sweepers
        for (let i = 0; i < this.world.sweepers.length; i += 1) {
            const sw = this.world.sweepers[i];
            sw.angle += sw.speed * stepDt;
            if (sw.mesh) sw.mesh.rotation.y = sw.angle;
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

        // Air-Dash vs standard movement
        if (rs.dashTimer > 0) {
            rs.dashTimer = Math.max(0, rs.dashTimer - stepDt);
            const dx = mag > 0.05 ? ix : Math.sin(rs.facingYaw);
            const dz = mag > 0.05 ? iz : Math.cos(rs.facingYaw);
            this._vel.x = dx * DASH_SPEED;
            this._vel.z = dz * DASH_SPEED;
            this._vel.y = Math.max(0, this._vel.y);
        } else {
            this._vel.x = ix * MOVE_SPEED;
            this._vel.z = iz * MOVE_SPEED;
            this._vel.y += GRAVITY * stepDt;
        }

        // Moving platform carry
        const pPos = this.player.group.position;
        if (rs.grounded && rs.groundPlatform && rs.groundPlatform.kind === 'box') {
            pPos.x += rs.groundPlatform.x - rs.groundPlatform.prevX;
            pPos.z += rs.groundPlatform.z - rs.groundPlatform.prevZ;
        }

        // Coyote time + Jump buffer
        if (rs.grounded) {
            rs.coyoteTimer = COYOTE_TIME_SEC;
        } else {
            rs.coyoteTimer = Math.max(0, rs.coyoteTimer - stepDt);
        }
        if (rs.jumpBufferTimer > 0 && rs.coyoteTimer > 0) {
            this._vel.y = JUMP_VY;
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

        // Platform landing checks
        let landed = null;
        let shadowY = -2.0;
        for (let i = 0; i < this.world.platforms.length; i += 1) {
            const plat = this.world.platforms[i];
            if (!plat.solid) continue;
            let insideXZ = false;
            let topY = 0;
            if (plat.kind === 'cylinder') {
                insideXZ = Math.hypot(pPos.x - plat.x, pPos.z - plat.z) <= plat.radius + PLAYER_RADIUS * 0.4;
                topY = plat.topY;
            } else {
                insideXZ = Math.abs(pPos.x - plat.x) <= plat.w * 0.5 + PLAYER_RADIUS * 0.45
                    && Math.abs(pPos.z - plat.z) <= plat.d * 0.5 + PLAYER_RADIUS * 0.45;
                topY = plat.y + plat.h * 0.5;
            }
            if (!insideXZ) continue;
            if (topY <= pPos.y + 0.15 && topY > shadowY) {
                shadowY = topY;
            }
            if (this._vel.y <= 0 && prevY >= topY - 0.35 && pPos.y <= topY + 0.08) {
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
            this.player.shadowBlob.visible = shadowY > -1.5;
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
            if (Math.hypot(pPos.x - sp.x, pPos.z - sp.z) < 1.35 && Math.abs(pPos.y - (sp.y - 0.8)) < 1.6) {
                sp.collected = true;
                if (sp.mesh) sp.mesh.visible = false;
                rs.spriteFound = true;
                if (this.audio) this.audio.playSprite();
                this.renderHud();
            }
        }

        // Check active Stage Island Gate Pedestal trigger
        if (!rs.carryingSparkStage) {
            const activeNode = this.world.stageNodes.get(rs.activeStageNum);
            if (activeNode && !rs.completedStages.has(rs.activeStageNum)) {
                if (Math.hypot(pPos.x - activeNode.pedestalX, pPos.z - activeNode.pedestalZ) <= 2.4) {
                    this.openStageGateModal(rs.activeStageNum);
                    return;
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

        // Update HUD timer text smoothly without rebuilding DOM
        if (this.hudEl) {
            const clockEl = this.hudEl.querySelector('[data-kah-clock]');
            if (clockEl) clockEl.textContent = formatHubMs(rs.elapsedMs);
        }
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
                this.requestJump();
                return;
            }
            if (target.closest('[data-kah-dash]')) {
                this.requestDash();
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
            const joyZone = target && target.closest ? target.closest('[data-kah-joy-zone], [data-kah-joystick]') : null;
            if (joyZone) {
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
