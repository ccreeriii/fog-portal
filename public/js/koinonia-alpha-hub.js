/* ==========================================================================
   FOG Portal v183 — Koinonia Reusable Alpha Youth Hub-and-Spoke Mini-Island
   Survey-Campaign Engine (Stages 1–4, Center Welcome Table Turn-In Loop)
   public/js/koinonia-alpha-hub.js

   Zero-dependency ES module (also attaching window.KoinoniaAlphaHub) built on
   vendored Three.js (/vendor/three/three.module.min.js) + reusable Scenic
   Horizon Template (./koinonia-scenic-horizon.js?v=183).

   - Overlay #koinoniaAlphaHubOverlay (.kah-overlay, z-index: 13360).
   - Spatial Layout:
     * Center Hub (x: 0, z: 0): Glowing timber Welcome Table, 4 seat lanterns
       that physically light up per returned Stage Spark, pulsing return ring,
       and floating signpost.
     * 4 Radial Stage Districts (Stages 1–4, N / E / S / W) each linked by a
       fun ~75% difficulty 3D obstacle bridge (moving platforms, 1.6s crumbling
       tiles, bounce pads, rotating sweeper bars) + optional Hidden Ember Sprite
       on a skill-jump side rock.
     * Return-to-Center Turn-In Loop: Stage Key & Guide -> cross active bridge
       -> answer Stage Conversation / Mastery Gates (timer auto-pauses!) ->
       carry lit Stage Spark back to Center Welcome Table -> deposit to save
       checkpoint & illuminate/unlock the next Stage bridge!
   - Privacy: Private FOG-Forms-style "Other (My Own Answer)" box (max 240 chars)
     with explicit privacy notice; zero peer-to-peer chat, zero exposure to
     other players.
   - Cleanly structured with coopHooks/remotePeers scaffold for future 2–4P Co-Op.
   - Eco Graphics DPR <= 1.25, Standard DPR <= 2, InstancedMesh, zero per-frame
     allocations, default WebGL backbuffer (NO preserveDrawingBuffer: true),
     KoinoniaAvatar reuse, 100% delegated data-kah-* listeners, escapeHtml(),
     and full GPU/rAF/listener dispose() with forceContextLoss().
   ========================================================================== */

import * as THREE from '/vendor/three/three.module.min.js';
import { buildScenicHorizonBackdrop } from './koinonia-scenic-horizon.js?v=183';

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
const STAGE_ISLAND_RADIUS = 6.2;
const WELCOME_TABLE_TURNIN_RADIUS = 3.8;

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

function makeSignTexture(text, accentHex = '#F59E0B') {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const canvas = document.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    canvas.width = 256;
    canvas.height = 84;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, 256, 84);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 76);
    ctx.fillStyle = '#FFFDF9';
    ctx.font = 'bold 23px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text || '').slice(0, 22), 128, 42, 234);
    const tex = new THREE.CanvasTexture(canvas);
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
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

function buildMiniIslandGeometry(scene, campaign, opts) {
    const eco = Boolean(opts && opts.ecoGraphics);
    const isRestMode = Boolean(opts && opts.isRestMode);
    const root = new THREE.Group();
    root.name = 'AlphaMiniIslandRoot';
    scene.add(root);

    // 1. Mount shared Reusable Scenic Horizon Template (Ocean, Mountains, Drifting Clouds & Sky Dome)
    const horizonBuilder = resolveHorizonBuilder();
    const scenicHorizon = horizonBuilder
        ? horizonBuilder(THREE, scene, {
            islandRadius: 42,
            oceanRadius: 340,
            oceanY: -2.2,
            mountainMinRadius: 140,
            mountainMaxRadius: 215,
            cloudMinRadius: 90,
            cloudMaxRadius: 185,
            ecoGraphics: eco,
            isRestMode,
            seed: 183101 + (Number(campaign && campaign.sessionNumber) || 1)
        })
        : null;

    // 2. Center Hub Island (x: 0, z: 0)
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b5647, roughness: 0.92, flatShading: true });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x4c8d56, roughness: 0.85, flatShading: true });
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xd9c29c, roughness: 0.9, flatShading: true });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85, flatShading: true });

    const centerRock = new THREE.Mesh(new THREE.ConeGeometry(CENTER_HUB_RADIUS + 0.5, 5.4, 16), rockMat);
    centerRock.rotation.x = Math.PI;
    centerRock.position.y = -3.1;
    const centerShore = new THREE.Mesh(new THREE.CylinderGeometry(CENTER_HUB_RADIUS + 0.65, CENTER_HUB_RADIUS + 0.25, 0.55, 24), sandMat);
    centerShore.position.y = -0.35;
    const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(CENTER_HUB_RADIUS, CENTER_HUB_RADIUS - 0.3, 0.72, 24), grassMat);
    centerCap.position.y = -0.06;
    centerCap.receiveShadow = true;
    root.add(centerRock, centerShore, centerCap);

    // Center Welcome Table + 4 Stage Seat Lanterns + Pulsing Turn-In Ring
    const tableGroup = new THREE.Group();
    tableGroup.name = 'CenterWelcomeTable';
    tableGroup.position.set(0, 0.3, 0);
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.05, 0.24, 14), woodMat);
    tableTop.position.y = 0.88;
    tableTop.castShadow = true;
    const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.95, 0.86, 10), woodMat);
    tableBase.position.y = 0.43;
    const centerLantern = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36, 0),
        new THREE.MeshStandardMaterial({
            color: 0xfef3c7,
            emissive: 0xf59e0b,
            emissiveIntensity: 1.8,
            roughness: 0.2
        })
    );
    centerLantern.position.y = 1.38;
    const tableLight = new THREE.PointLight(0xfbbf24, 2.2, 16);
    tableLight.position.set(0, 2.2, 0);

    const turnInRingMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false
    });
    const turnInRing = new THREE.Mesh(new THREE.RingGeometry(2.85, 3.35, 32), turnInRingMat);
    turnInRing.rotation.x = -Math.PI / 2;
    turnInRing.position.y = 0.05;

    // 4 seat lanterns around the table (one per Stage 1–4!)
    const seatLanterns = [];
    const seatDirs = [[0, -2.4], [2.4, 0], [0, 2.4], [-2.4, 0]];
    for (let i = 0; i < 4; i += 1) {
        const sMat = new THREE.MeshStandardMaterial({
            color: 0x475569,
            emissive: 0x0f172a,
            emissiveIntensity: 0.15,
            roughness: 0.4
        });
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), sMat);
        orb.position.set(seatDirs[i][0], 1.16, seatDirs[i][1]);
        tableGroup.add(orb);
        seatLanterns.push({ mesh: orb, mat: sMat, lit: false });
    }

    const tableTex = makeSignTexture('Welcome Table', '#F59E0B');
    if (tableTex) {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tableTex, transparent: true }));
        sprite.position.set(0, 2.95, 0);
        sprite.scale.set(3.4, 1.15, 1);
        tableGroup.add(sprite);
    }

    tableGroup.add(tableTop, tableBase, centerLantern, tableLight, turnInRing);
    root.add(tableGroup);

    // 3. Build 4 Radial Stage Districts (N, E, S, W) + Obstacle Bridges + Return Bridges
    const platforms = [];
    const sweepers = [];
    const stageNodes = new Map();
    let hiddenSpriteObj = null;

    // Add solid center hub platform collision entry (circular disc modeled via AABB + radial helper)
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

    const stageDefs = Array.isArray(campaign && campaign.stages) ? campaign.stages : [];
    for (let sIdx = 0; sIdx < stageDefs.length; sIdx += 1) {
        const st = stageDefs[sIdx];
        const stageNum = Number(st.stageNum) || (sIdx + 1);
        const dx = Number(st.dirVec && st.dirVec.x) || 0;
        const dz = Number(st.dirVec && st.dirVec.z) || 0;
        const px = -dz; // perpendicular right vector
        const pz = dx;
        const accentHex = st.accent || '#F59E0B';
        const accentInt = parseInt(String(accentHex).replace('#', ''), 16) || 0xf59e0b;

        const ix = dx * STAGE_ISLAND_DIST;
        const iz = dz * STAGE_ISLAND_DIST;

        // Stage District Island
        const stRock = new THREE.Mesh(new THREE.ConeGeometry(STAGE_ISLAND_RADIUS + 0.4, 4.6, 12), rockMat);
        stRock.rotation.x = Math.PI;
        stRock.position.set(ix, -2.5, iz);
        const stCap = new THREE.Mesh(new THREE.CylinderGeometry(STAGE_ISLAND_RADIUS, STAGE_ISLAND_RADIUS - 0.3, 0.72, 18), grassMat);
        stCap.position.set(ix, -0.06, iz);
        stCap.receiveShadow = true;
        root.add(stRock, stCap);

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

        // Glowing Conversation / Mastery Gate Pedestal on Stage Island
        const pedMat = new THREE.MeshStandardMaterial({
            color: accentInt,
            emissive: accentInt,
            emissiveIntensity: 0.9,
            roughness: 0.25
        });
        const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.5, 12), pedMat);
        pedestal.position.set(ix + dx * 0.8, 0.55, iz + dz * 0.8);
        const pedCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), pedMat);
        pedCrystal.position.set(ix + dx * 0.8, 1.65, iz + dz * 0.8);
        const pedRing = new THREE.Mesh(
            new THREE.RingGeometry(1.5, 1.9, 24),
            new THREE.MeshBasicMaterial({ color: accentInt, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false })
        );
        pedRing.rotation.x = -Math.PI / 2;
        pedRing.position.set(ix + dx * 0.8, 0.35, iz + dz * 0.8);
        root.add(pedestal, pedCrystal, pedRing);

        const stTex = makeSignTexture(`Stage ${stageNum}: ${st.title}`, accentHex);
        if (stTex) {
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: stTex, transparent: true }));
            sp.position.set(ix + dx * 0.8, 3.25, iz + dz * 0.8);
            sp.scale.set(3.8, 1.25, 1);
            root.add(sp);
        }

        // Glowing directional trail chevrons from Center Hub toward active bridge
        const chevronMeshes = [];
        for (let c = 0; c < 3; c += 1) {
            const cDist = 4.6 + c * 1.45;
            const cMat = new THREE.MeshBasicMaterial({
                color: accentInt,
                transparent: true,
                opacity: 0.18,
                side: THREE.DoubleSide,
                depthWrite: false
            });
            const chev = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.62, 3), cMat);
            chev.rotation.x = Math.PI / 2;
            chev.rotation.z = Math.atan2(-dx, -dz);
            chev.position.set(dx * cDist, 0.42, dz * cDist);
            root.add(chev);
            chevronMeshes.push({ mesh: chev, mat: cMat });
        }

        // Obstacle Bridge Platforms between Center Hub (dist ~9) and Stage Island (dist ~28)
        const bridgePlatforms = [];
        const addBoxPlat = (cfg) => {
            const mat = new THREE.MeshStandardMaterial({
                color: cfg.color || accentInt,
                emissive: cfg.emissive || 0x1e293b,
                emissiveIntensity: 0.3,
                roughness: 0.55,
                transparent: true,
                opacity: 0.96
            });
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d), mat);
            mesh.position.set(cfg.x, cfg.y, cfg.z);
            mesh.castShadow = !eco;
            mesh.receiveShadow = true;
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
            let color = accentInt;

            if (stageNum === 1) {
                if (b === 1) { pType = 'moving'; axis = dx === 0 ? 'x' : 'z'; amp = 1.9; speed = 1.15; }
                if (b === 2) { pType = 'bounce'; launchVy = 14.5; color = 0x22c55e; }
            } else if (stageNum === 2) {
                if (b === 1 || b === 2) { pType = 'crumbling'; color = 0xec4899; }
                if (b === 3) { pType = 'moving'; axis = dx === 0 ? 'x' : 'z'; amp = 2.0; speed = 1.25; }
            } else if (stageNum === 3) {
                if (b === 1) { pType = 'moving'; axis = dx === 0 ? 'x' : 'z'; amp = 2.1; speed = 1.3; }
                if (b === 2) { pType = 'solid'; color = 0x334155; }
                if (b === 3) { pType = 'crumbling'; color = 0x8b5cf6; }
            } else {
                if (b === 0) { pType = 'moving'; axis = dx === 0 ? 'x' : 'z'; amp = 2.0; speed = 1.35; }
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
                h: 0.65,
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

        // Optional Hidden Ember Sprite on a side-rock off Stage 2's East Bridge!
        if (st.hasHiddenSprite) {
            const sideX = dx * 16.5 + px * 6.4;
            const sideZ = dz * 16.5 + pz * 6.4;
            addBoxPlat({
                id: 's2-sprite-rock',
                type: 'solid',
                x: sideX,
                y: 0.4,
                z: sideZ,
                w: 3.0,
                h: 0.7,
                d: 3.0,
                color: 0x78350f
            });
            const spriteMat = new THREE.MeshStandardMaterial({
                color: 0xfde047,
                emissive: 0xf59e0b,
                emissiveIntensity: 1.8,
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

        // Golden Express Return Bridge (appears when Stage gates are complete so return-to-center feels awesome!)
        const retMat = new THREE.MeshStandardMaterial({
            color: 0xfde68a,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.65,
            transparent: true,
            opacity: 0.85
        });
        const retLen = STAGE_ISLAND_DIST - CENTER_HUB_RADIUS - STAGE_ISLAND_RADIUS + 2.0;
        const retW = dx === 0 ? 2.6 : retLen;
        const retD = dz === 0 ? 2.6 : retLen;
        const retX = dx * ((CENTER_HUB_RADIUS + STAGE_ISLAND_DIST - STAGE_ISLAND_RADIUS) * 0.5) + px * 3.4;
        const retZ = dz * ((CENTER_HUB_RADIUS + STAGE_ISLAND_DIST - STAGE_ISLAND_RADIUS) * 0.5) + pz * 3.4;
        const retMesh = new THREE.Mesh(new THREE.BoxGeometry(retW, 0.34, retD), retMat);
        retMesh.position.set(retX, 0.14, retZ);
        retMesh.visible = false;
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
            islandX: ix,
            islandZ: iz,
            pedestalX: ix + dx * 0.8,
            pedestalZ: iz + dz * 0.8,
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

    // 4. Instanced Ambient Fireflies around the Center Hub (zero per-frame allocations)
    const fireflyCount = eco ? 18 : 34;
    const ffGeo = new THREE.OctahedronGeometry(0.09, 0);
    const ffMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.82 });
    const fireflyInst = new THREE.InstancedMesh(ffGeo, ffMat, fireflyCount);
    const ffDummy = new THREE.Object3D();
    for (let i = 0; i < fireflyCount; i += 1) {
        const ang = (i / fireflyCount) * Math.PI * 2;
        const rad = 4.2 + (i % 7) * 2.1;
        ffDummy.position.set(Math.cos(ang) * rad, 1.3 + (i % 5) * 0.45, Math.sin(ang) * rad);
        ffDummy.updateMatrix();
        fireflyInst.setMatrixAt(i, ffDummy.matrix);
    }
    if (fireflyInst.instanceMatrix) fireflyInst.instanceMatrix.needsUpdate = true;
    root.add(fireflyInst);

    return {
        root,
        scenicHorizon,
        tableGroup,
        centerLantern,
        turnInRing,
        turnInRingMat,
        seatLanterns,
        platforms,
        sweepers,
        stageNodes,
        hiddenSpriteObj,
        fireflyInst,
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

    // Orbiting carried Stage Spark orb (visible when carrying a completed Stage Spark back to the Center Welcome Table!)
    const sparkOrb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.26, 0),
        new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0xf59e0b,
            emissiveIntensity: 2.0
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
    _boundPointerDown: null,
    _boundPointerMove: null,
    _boundPointerUp: null,
    input: {
        keys: new Set(),
        joyActive: false,
        joyPointerId: null,
        joyOriginX: 0,
        joyOriginY: 0,
        joyX: 0,
        joyY: 0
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
        activeGateStageNum: null,
        activeGateIndex: 0,
        gateOtherOpen: false,
        gateOtherDraft: '',
        gateSparkFeedback: '',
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
        this._camTarget = new THREE.Vector3(0, 12, 16);
        this.input.keys.clear();
        this.input.joyActive = false;
        this.input.joyX = 0;
        this.input.joyY = 0;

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
            activeGateStageNum: null,
            activeGateIndex: 0,
            gateOtherOpen: false,
            gateOtherDraft: '',
            gateSparkFeedback: '',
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
        overlay.innerHTML = `
            <canvas class="kah-canvas" data-kah-canvas="1"></canvas>
            <div class="kah-hud" data-kah-hud="1"></div>
            <div class="kah-controls" data-kah-controls="1">
                <div class="kah-joystick" data-kah-joystick="1" aria-label="Move Joystick">
                    <div class="kah-joystick__knob" data-kah-joystick-knob="1"></div>
                </div>
                <div class="kah-action-btns">
                    <button type="button" class="kah-action-btn kah-action-btn--dash" data-kah-dash="1" aria-label="Air Dash">⚡ DASH</button>
                    <button type="button" class="kah-action-btn kah-action-btn--jump" data-kah-jump="1" aria-label="Jump">⬆ JUMP</button>
                </div>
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
        scene.fog = new THREE.FogExp2(isRestMode ? 0x111833 : 0x26203b, 0.0036);
        this.scene = scene;

        const camera = new THREE.PerspectiveCamera(
            52,
            (window.innerWidth || 1024) / Math.max(1, window.innerHeight || 768),
            0.25,
            460
        );
        camera.position.set(0, 13.5, 16.5);
        camera.lookAt(0, 1.0, 0);
        this.camera = camera;

        const hemi = new THREE.HemisphereLight(isRestMode ? 0x93c5fd : 0xffdfba, 0x2a3248, isRestMode ? 0.65 : 0.95);
        const sun = new THREE.DirectionalLight(isRestMode ? 0xbfdbfe : 0xffd093, isRestMode ? 0.85 : 1.7);
        sun.position.set(24, 34, 18);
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

    getActiveStageDef() {
        if (!this.campaign || !Array.isArray(this.campaign.stages)) return null;
        return this.campaign.stages.find((s) => Number(s.stageNum) === Number(this.runState.activeStageNum))
            || this.campaign.stages[0]
            || null;
    },

    syncStageVisualStates() {
        if (!this.world) return;
        const rs = this.runState;

        // Light up Welcome Table seat lanterns for completed stages
        for (let i = 0; i < this.world.seatLanterns.length; i += 1) {
            const seat = this.world.seatLanterns[i];
            const isLit = rs.completedStages.has(i + 1);
            seat.lit = isLit;
            if (seat.mat && seat.mat.color && typeof seat.mat.color.setHex === 'function') {
                seat.mat.color.setHex(isLit ? 0xfef08a : 0x475569);
                if (seat.mat.emissive && typeof seat.mat.emissive.setHex === 'function') {
                    seat.mat.emissive.setHex(isLit ? 0xf59e0b : 0x0f172a);
                }
                seat.mat.emissiveIntensity = isLit ? 1.85 : 0.15;
            }
        }

        // Illuminate active stage bridge & chevrons; show golden return bridge when carrying spark
        for (const [stageNum, node] of this.world.stageNodes.entries()) {
            const isUnlocked = stageNum <= rs.activeStageNum || rs.completedStages.has(stageNum);
            const isCurrent = stageNum === rs.activeStageNum && !rs.carryingSparkStage;
            const isCarryingThis = rs.carryingSparkStage === stageNum;

            for (let i = 0; i < node.bridgePlatforms.length; i += 1) {
                const bp = node.bridgePlatforms[i];
                bp.unlocked = isUnlocked;
                bp.solid = isUnlocked && bp.crumbleState !== 'dropped';
                if (bp.mat) {
                    bp.mat.opacity = isUnlocked ? 0.96 : 0.28;
                    bp.mat.emissiveIntensity = isCurrent ? 0.52 : (isUnlocked ? 0.25 : 0.05);
                }
            }
            for (let c = 0; c < node.chevronMeshes.length; c += 1) {
                node.chevronMeshes[c].mat.opacity = isCurrent ? 0.88 : 0.12;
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
        if (this.modalEl) {
            this.modalEl.hidden = true;
            this.modalEl.innerHTML = '';
        }
        this.syncStageVisualStates();
        this.renderHud();
    },

    requestJump() {
        if (this.runState.phase !== 'playing') return;
        this.runState.jumpBufferTimer = JUMP_BUFFER_SEC;
    },

    requestDash() {
        if (this.runState.phase !== 'playing') return;
        if (this.runState.dashCooldown > 0) return;
        this.runState.dashTimer = DASH_DURATION_SEC;
        this.runState.dashCooldown = DASH_COOLDOWN_SEC;
        if (this.audio) this.audio.playDash();
    },

    openStageGateModal(stageNum) {
        const node = this.world && this.world.stageNodes.get(stageNum);
        if (!node || !node.def || !Array.isArray(node.def.gates)) return;
        const gates = node.def.gates;
        // Find first unanswered gate (or start at 0 if all answered)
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
        this.runState.gateSparkFeedback = '';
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

    async handleGateChoice(choiceKey, customText = null) {
        const rs = this.runState;
        if (rs.phase !== 'gate') return;
        const gate = this.getCurrentGateObject();
        if (!gate) return;

        // Cooldown lockout check for Mastery Locks
        if (rs.masteryLockoutSec > 0) return;

        // If user clicked "Other (My Own Answer)" button -> reveal private textarea first
        if (choiceKey === 'other' && gate.allowOther && customText === null) {
            rs.gateOtherOpen = true;
            rs.gateWrongFeedback = '';
            this.renderActiveGateModal();
            return;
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
                    if (this.modalEl) {
                        this.modalEl.hidden = true;
                        this.modalEl.innerHTML = '';
                    }
                    this.renderHud();
                    return;
                }

                rs.masteryLockoutSec = MASTERY_COOLDOWN_SEC;
                rs.gateWrongFeedback = `Not quite — -1 Lantern Charge (${rs.lanternCharges}/${MASTERY_MAX_CHARGES} left). Choices reshuffled after 3s cooldown!`;
                this.renderActiveGateModal();
                return;
            }
        }

        // Accepted answer! Sanitize optional custom text for 'other'
        let cleanCustom = null;
        if (choiceKey === 'other' && gate.allowOther) {
            cleanCustom = String(customText || '')
                .replace(/[<>]/g, '')
                .replace(/[\u0000-\u001F\u007F]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 240) || null;
        }

        const answerRecord = {
            questionId: gate.questionId,
            selectedChoiceKey: choiceKey,
            customAnswerText: cleanCustom
        };
        rs.responsesByQuestionId.set(gate.questionId, answerRecord);
        rs.gateOtherOpen = false;
        rs.gateOtherDraft = '';
        rs.gateWrongFeedback = '';
        rs.gateSparkFeedback = gate.spark || 'Response saved privately to your Session 1 Table Card!';
        if (this.audio) this.audio.playCorrect();

        if (typeof this.options.onSaveResponses === 'function') {
            try {
                void this.options.onSaveResponses({
                    mode: this.campaign.mode,
                    responses: [answerRecord]
                });
            } catch (_e) {}
        }

        this.renderActiveGateModal();
    },

    advanceAfterGateSpark() {
        const rs = this.runState;
        const node = this.world && this.world.stageNodes.get(rs.activeGateStageNum);
        if (!node || !node.def) return;
        const gates = node.def.gates || [];

        if (rs.activeGateIndex + 1 < gates.length) {
            rs.activeGateIndex += 1;
            rs.gateSparkFeedback = '';
            rs.gateWrongFeedback = '';
            rs.gateOtherOpen = false;
            rs.gateOtherDraft = '';
            this.renderActiveGateModal();
            return;
        }

        // All gates on this Stage Island are complete -> award lit Stage Spark & guide player back to Center Welcome Table!
        rs.carryingSparkStage = rs.activeGateStageNum;
        rs.activeGateStageNum = null;
        rs.gateSparkFeedback = '';
        rs.phase = 'playing';
        rs.timerPaused = false;
        if (this.modalEl) {
            this.modalEl.hidden = true;
            this.modalEl.innerHTML = '';
        }
        this.syncStageVisualStates();
        this.renderHud();
    },

    async depositStageSparkAtWelcomeTable() {
        const rs = this.runState;
        const turnedInStage = rs.carryingSparkStage;
        if (!turnedInStage) return;

        rs.completedStages.add(turnedInStage);
        rs.carryingSparkStage = null;
        if (this.audio) this.audio.playTurnIn();

        // Check if all 4 Stages are complete!
        if (rs.completedStages.size >= 4) {
            rs.phase = 'finished';
            rs.timerPaused = true;
            this.syncStageVisualStates();
            this.renderHud();

            const finalPayload = {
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
        if (typeof this.options.onSaveExit === 'function') {
            try {
                await this.options.onSaveExit({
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

        // Update scenic horizon clouds/ocean continuously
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

        // Rotate centerpiece & pedestals visually
        if (this.world) {
            this.world.centerLantern.rotation.y += stepDt * 0.9;
            this.world.turnInRing.scale.setScalar(1 + Math.sin(this.elapsedTotal * 3.4) * 0.05);
            this.world.fireflyInst.rotation.y += stepDt * 0.14;
            for (const node of this.world.stageNodes.values()) {
                if (node.pedCrystal) {
                    node.pedCrystal.rotation.y += stepDt * 1.4;
                    node.pedCrystal.position.y = 1.65 + Math.sin(this.elapsedTotal * 2.5 + node.stageNum) * 0.14;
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

        // Cooldowns
        if (rs.dashCooldown > 0) rs.dashCooldown = Math.max(0, rs.dashCooldown - stepDt);
        if (rs.invulnTimer > 0) rs.invulnTimer = Math.max(0, rs.invulnTimer - stepDt);
        if (rs.jumpBufferTimer > 0) rs.jumpBufferTimer = Math.max(0, rs.jumpBufferTimer - stepDt);

        // Compute horizontal input (zero per-frame allocations)
        let ix = this.input.joyX;
        let iz = this.input.joyY;
        if (this.input.keys.has('KeyA') || this.input.keys.has('ArrowLeft')) ix -= 1;
        if (this.input.keys.has('KeyD') || this.input.keys.has('ArrowRight')) ix += 1;
        if (this.input.keys.has('KeyW') || this.input.keys.has('ArrowUp')) iz -= 1;
        if (this.input.keys.has('KeyS') || this.input.keys.has('ArrowDown')) iz += 1;
        const mag = Math.hypot(ix, iz);
        if (mag > 0.05) {
            const norm = mag > 1 ? 1 / mag : 1;
            ix *= norm;
            iz *= norm;
            rs.facingYaw = Math.atan2(ix, iz);
        } else {
            ix = 0;
            iz = 0;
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

        // Fall into sea -> respawn cleanly at Center Hub (or active bridge rim)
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
                if (Math.hypot(pPos.x - activeNode.pedestalX, pPos.z - activeNode.pedestalZ) <= 2.3) {
                    this.openStageGateModal(rs.activeStageNum);
                    return;
                }
            }
        }

        // Check Return-to-Center Welcome Table Turn-In!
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

        // Smooth camera follow (zero per-frame allocations)
        if (this.camera) {
            this._camTarget.set(pPos.x, pPos.y + 11.5, pPos.z + 14.5);
            const lerp = 1 - Math.exp(-stepDt * 6.5);
            this.camera.position.lerp(this._camTarget, lerp);
            this.camera.lookAt(pPos.x, pPos.y + 1.0, pPos.z);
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
        const guideText = rs.carryingSparkStage
            ? (stDef ? stDef.returnText : 'Return your Stage Spark to the Center Welcome Table!')
            : (stDef ? stDef.guideText : 'Cross the lit bridge to begin!');
        const answeredCount = rs.responsesByQuestionId.size;
        const totalGates = Number(this.campaign.totalGates) || 10;
        const muteIcon = this.audio && this.audio.muted ? '🔇' : '🔊';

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
                    <button type="button" class="kah-hud-btn" data-kah-save-exit="1">💾 Save &amp; Exit</button>
                    <button type="button" class="kah-hud-btn" data-kah-audio="1" aria-label="Toggle Audio">${muteIcon}</button>
                    <button type="button" class="kah-hud-btn kah-hud-btn--close" data-kah-close="1" aria-label="Close">✕</button>
                </div>
            </div>
            <div class="kah-guide-pill" data-kah-guide="1">
                ${rs.carryingSparkStage ? '🔥' : '🔑'} ${escapeHtml(guideText)}
            </div>
        `;
    },

    renderBriefingModal() {
        if (!this.modalEl || !this.campaign) return;
        const rs = this.runState;
        const resumeLabel = rs.activeStageNum > 1
            ? `▶ Resume Stage ${rs.activeStageNum}/4`
            : '🚀 Begin Stage 1/4 at Welcome Table';
        this.modalEl.hidden = false;
        this.modalEl.innerHTML = `
            <div class="kah-modal" role="dialog" aria-label="${escapeHtml(this.campaign.title)} Briefing">
                <div class="kah-modal__micro">ALPHA YOUTH SESSION 1 · ${escapeHtml(this.campaign.modeLabel)}</div>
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

        const otherBoxHtml = rs.gateOtherOpen && gate.allowOther
            ? `
                <div class="kah-other-box" data-kah-other-box="1">
                    <div class="kah-privacy-note" data-kah-privacy-note="1">🔒 ${escapeHtml(this.campaign.privacyNote || PRIVACY_NOTE_DEFAULT)}</div>
                    <textarea class="kah-other-textarea" data-kah-other-input="1" maxlength="240" rows="3" placeholder="Write your honest thought in your own words (max 240 chars)...">${escapeHtml(rs.gateOtherDraft)}</textarea>
                    <div class="kah-other-footer">
                        <span class="kah-char-count">${rs.gateOtherDraft.length}/240</span>
                        <button type="button" class="kah-btn-primary" data-kah-other-submit="1">Save Private Answer</button>
                    </div>
                </div>
            `
            : '';

        const bodyHtml = rs.gateSparkFeedback
            ? `
                <div class="kah-spark-box" data-kah-spark="1">
                    <div class="kah-spark-box__icon">✨</div>
                    <p>${escapeHtml(rs.gateSparkFeedback)}</p>
                </div>
                <div class="kah-modal__actions">
                    <button type="button" class="kah-btn-primary" data-kah-gate-continue="1">
                        ${rs.activeGateIndex + 1 < stageGates.length ? 'Next Gate →' : `Take Stage ${rs.activeGateStageNum} Spark to Welcome Table 🔥`}
                    </button>
                </div>
            `
            : `
                ${chargesHtml}
                ${rs.gateWrongFeedback ? `<div class="kah-wrong-banner" data-kah-wrong="1">⚠️ ${escapeHtml(rs.gateWrongFeedback)}${lockoutSec > 0 ? ` (${lockoutSec}s)` : ''}</div>` : ''}
                <div class="${isWordBank ? 'kah-wordbank-grid' : 'kah-choice-list'}" role="group" aria-label="Gate choices">
                    ${displayChoices.map((ch) => (
                        `<button type="button" class="${isWordBank ? 'kah-word-chip' : 'kah-choice-btn'} ${ch.key === 'other' ? 'kah-choice-btn--other' : ''}" data-kah-choice="${escapeHtml(ch.key)}" ${lockoutSec > 0 ? 'disabled' : ''}>
                            ${escapeHtml(ch.label)}
                        </button>`
                    )).join('')}
                </div>
                ${otherBoxHtml}
            `;

        this.modalEl.hidden = false;
        this.modalEl.innerHTML = `
            <div class="kah-modal kah-modal--gate" role="dialog" aria-label="Stage ${rs.activeGateStageNum} Gate">
                <div class="kah-modal__micro">
                    STAGE ${rs.activeGateStageNum}/4 · ${escapeHtml(node.def.title)} · GATE ${rs.activeGateIndex + 1}/${stageGates.length} · ⏸ TIMER PAUSED
                </div>
                <h3 class="kah-modal__title">${escapeHtml(gate.prompt)}</h3>
                ${bodyHtml}
            </div>
        `;
    },

    renderCompletionModal() {
        if (!this.modalEl || !this.campaign) return;
        const rs = this.runState;
        const medal = computeLocalMedal(rs.elapsedMs, this.campaign);
        const mDisp = medalDisplay(medal);
        const zeroFall = rs.fallsCount === 0;
        const serverRes = rs.serverResult || {};
        const lb = Array.isArray(serverRes.leaderboard) ? serverRes.leaderboard : [];
        const callerStanding = serverRes.callerStanding || null;

        // Build private My Session 1 Table Card (player's own 10 answers ONLY!)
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
        const otherLabel = otherMode === 'after' ? '🔥 Play Post-Session: Life to the Full' : '⚡ Play Pre-Session: Welcome to the Conversation';

        this.modalEl.hidden = false;
        this.modalEl.innerHTML = `
            <div class="kah-modal kah-modal--complete" role="dialog" aria-label="Session 1 Complete">
                <div class="kah-modal__micro">SESSION 1 MINI-ISLAND COMPLETE · ALL 4 STAGES LIT</div>
                <h3 class="kah-modal__title">${mDisp.icon} ${escapeHtml(this.campaign.title)} Cleared!</h3>
                <div class="kah-reward-badges">
                    <span class="kah-reward-chip">${mDisp.icon} ${escapeHtml(mDisp.label)} · ${formatHubMs(rs.elapsedMs)}</span>
                    ${zeroFall ? '<span class="kah-reward-chip">👑 Zero-Fall Crown</span>' : `<span class="kah-reward-chip">💧 ${rs.fallsCount} Falls</span>`}
                    ${rs.spriteFound ? '<span class="kah-reward-chip">✨ Hidden Ember Sprite</span>' : ''}
                    ${this.campaign.unlocksRelic ? `<span class="kah-reward-chip">🏆 Relic: ${escapeHtml(this.campaign.relicName)}</span>` : ''}
                </div>
                <div class="kah-tablecard-section">
                    <h4>📋 My Session 1 Table Card (Private — For Your Fire Circle)</h4>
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
            this.input.keys.add(code);
        };
        this._boundKeyUp = (e) => {
            this.input.keys.delete(e.code || '');
        };
        this._boundResize = () => {
            if (!this.renderer || !this.camera) return;
            const w = window.innerWidth || 1024;
            const h = Math.max(1, window.innerHeight || 768);
            this.camera.aspect = w / h;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(w, h, false);
        };
        this._boundVisChange = () => {
            if (document.hidden) {
                this.stopLoop();
            } else if (this.isOpenFlag) {
                this.startLoop();
            }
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
            if (target.closest('[data-kah-other-submit]')) {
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
                const cnt = this.modalEl && this.modalEl.querySelector('.kah-char-count');
                if (cnt) cnt.textContent = `${this.runState.gateOtherDraft.length}/240`;
            }
        };
        this._boundPointerDown = (e) => {
            const joy = e && e.target && e.target.closest ? e.target.closest('[data-kah-joystick]') : null;
            if (!joy) return;
            const rect = joy.getBoundingClientRect ? joy.getBoundingClientRect() : { left: 0, top: 0, width: 100, height: 100 };
            this.input.joyActive = true;
            this.input.joyPointerId = e.pointerId;
            this.input.joyOriginX = rect.left + rect.width * 0.5;
            this.input.joyOriginY = rect.top + rect.height * 0.5;
        };
        this._boundPointerMove = (e) => {
            if (!this.input.joyActive || e.pointerId !== this.input.joyPointerId) return;
            const dx = (e.clientX || 0) - this.input.joyOriginX;
            const dy = (e.clientY || 0) - this.input.joyOriginY;
            const maxR = 44;
            const dist = Math.hypot(dx, dy);
            const cl = Math.min(dist, maxR);
            const nx = dist > 1 ? (dx / dist) * (cl / maxR) : 0;
            const ny = dist > 1 ? (dy / dist) * (cl / maxR) : 0;
            this.input.joyX = nx;
            this.input.joyY = ny;
            const knob = this.overlayEl && this.overlayEl.querySelector('[data-kah-joystick-knob]');
            if (knob && knob.style) {
                knob.style.transform = `translate(${Math.round(nx * maxR)}px, ${Math.round(ny * maxR)}px)`;
            }
        };
        this._boundPointerUp = (e) => {
            if (!this.input.joyActive || e.pointerId !== this.input.joyPointerId) return;
            this.input.joyActive = false;
            this.input.joyPointerId = null;
            this.input.joyX = 0;
            this.input.joyY = 0;
            const knob = this.overlayEl && this.overlayEl.querySelector('[data-kah-joystick-knob]');
            if (knob && knob.style) knob.style.transform = 'translate(0px, 0px)';
        };

        window.addEventListener('keydown', this._boundKeyDown);
        window.addEventListener('keyup', this._boundKeyUp);
        window.addEventListener('resize', this._boundResize);
        document.addEventListener('visibilitychange', this._boundVisChange);
        if (this.overlayEl) {
            this.overlayEl.addEventListener('click', this._boundClick);
            this.overlayEl.addEventListener('input', this._boundInput);
            this.overlayEl.addEventListener('pointerdown', this._boundPointerDown);
        }
        window.addEventListener('pointermove', this._boundPointerMove);
        window.addEventListener('pointerup', this._boundPointerUp);
        window.addEventListener('pointercancel', this._boundPointerUp);
    },

    unbindEvents() {
        if (this._boundKeyDown) window.removeEventListener('keydown', this._boundKeyDown);
        if (this._boundKeyUp) window.removeEventListener('keyup', this._boundKeyUp);
        if (this._boundResize) window.removeEventListener('resize', this._boundResize);
        if (this._boundVisChange) document.removeEventListener('visibilitychange', this._boundVisChange);
        if (this.overlayEl) {
            if (this._boundClick) this.overlayEl.removeEventListener('click', this._boundClick);
            if (this._boundInput) this.overlayEl.removeEventListener('input', this._boundInput);
            if (this._boundPointerDown) this.overlayEl.removeEventListener('pointerdown', this._boundPointerDown);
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
    formatHubMs
});

if (typeof window !== 'undefined') {
    window.KoinoniaAlphaHub = KoinoniaAlphaHub;
}
