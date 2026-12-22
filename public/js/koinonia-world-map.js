/* ==========================================================================
   FOG Portal v167 — Koinonia 3D Open-Map Archipelago World Engine
   public/js/koinonia-world-map.js

   Expanded Open-Map 3D Archipelago (~2.4x wider island, bridges & islets),
   8 Core Interactive Districts + Procedural Custom Landmark Pavilion Renderer,
   Real-Life Props & 3D Role/Committee Visual Accessories,
   THREE.Raycaster Landmark Picking & Smooth Camera Fly-To Controller.

   Strict Architecture & Performance Contract:
   - Imports Three.js strictly from local /vendor/three/three.module.min.js.
   - 60 FPS Mobile WebGL Hygiene: THREE.InstancedMesh batching for pines,
     meadow grass, wildflowers, stepping stones, pier planks, lanterns &
     Memory Ember Stones; complete recursive GPU dispose() on scene exit.
   - ZERO PII in 3D labels; warm pastoral encouragement only (never a holiness score).
   ========================================================================== */

import * as THREE from '/vendor/three/three.module.min.js';

export const DEFAULT_ARCHIPELAGO_PLACES = Object.freeze([
    {
        id: 1,
        slug: 'home_sanctuary',
        name: 'My Home & Living Tree',
        districtType: 'home',
        icon: '🌳',
        description: 'The heart of your Living Community Island — reflecting your 7-Phase Growth Milestone, daily watering streak, and 10 Alpha Youth Relics ring.',
        unlockHint: 'Water the Community Tree daily, explore Alpha Youth sessions, and walk with your community to watch your home grove bloom.',
        portalTarget: 'sanctuary',
        mapX: 0,
        mapZ: 0,
        accentColor: '#EA580C',
        status: 'active',
        statusLabel: 'Active',
        progressLabel: 'Phase 1 · Encounter',
        unlockedVisuals: ['Phase 1 · Encounter Crown'],
        nextUnlockTip: 'Water your Community Tree daily to nurture your Living Tree and grove.',
        upcomingEvent: null,
        ctaLabel: '🌿 Open My Community Journey',
        pastoralNote: 'Participation & growth companion — never a holiness score.'
    },
    {
        id: 2,
        slug: 'alpha_youth_pier',
        name: 'Alpha Youth Pier (10 Sessions)',
        districtType: 'alpha_pier',
        icon: '🧭',
        description: 'A glowing harbor pier gathering all 10 Alpha Youth Companion story chapters and conversation questions along one welcoming boardwalk.',
        unlockHint: 'Play any Before-Session or After-Session 3D chapter to light pier lanterns and unlock all 10 Sanctuary Relics.',
        portalTarget: 'alpha_journey',
        mapX: -14.5,
        mapZ: -11.5,
        accentColor: '#D97706',
        status: 'invited',
        statusLabel: 'Open Invitation',
        progressLabel: '0 / 10 Sessions Unlocked',
        unlockedVisuals: [],
        nextUnlockTip: 'Play any Before-Session or After-Session 3D chapter to light up Alpha Youth Pier.',
        upcomingEvent: null,
        ctaLabel: '🧭 Open 10-Session Alpha Journey',
        pastoralNote: ''
    },
    {
        id: 3,
        slug: 'alpha_youth_day',
        name: 'Alpha Youth Day Amphitheater',
        districtType: 'alpha_day',
        icon: '🕊️',
        description: 'A radiant open-air amphitheater spotlighting Sessions 6 & 7 (Alpha Youth Day) with soaring golden skybeams when unlocked.',
        unlockHint: 'Complete Alpha Youth Session 6 (Winds of Fruits) or Session 7 (Ask, Search, Knock) to awaken the amphitheater skybeams.',
        portalTarget: 'alpha_day',
        mapX: 0,
        mapZ: -15.5,
        accentColor: '#F59E0B',
        status: 'invited',
        statusLabel: 'Open Invitation',
        progressLabel: 'Sessions 6 & 7 Awaiting You',
        unlockedVisuals: [],
        nextUnlockTip: 'Explore Alpha Youth Day Sessions 6 & 7 to awaken the soaring golden amphitheater skybeams.',
        upcomingEvent: null,
        ctaLabel: '🕊️ Open Alpha Youth Day (Ch. 6 & 7)',
        pastoralNote: ''
    },
    {
        id: 4,
        slug: 'saturday_gig_plaza',
        name: 'FOG Center · Saturday GiG Plaza',
        districtType: 'gig_plaza',
        icon: '🔥',
        description: 'Our lively gathering plaza that glows gold when you pre-register for upcoming gatherings and blooms with garlands as you attend.',
        unlockHint: 'Pre-register ahead of time for upcoming Saturday GiG gatherings to raise your golden Early Bird Seal pennant and deepen plaza lushness.',
        portalTarget: 'events',
        mapX: 13.5,
        mapZ: -4.5,
        accentColor: '#EA580C',
        status: 'invited',
        statusLabel: 'Open Invitation',
        progressLabel: 'Lushness Tier 1/5',
        unlockedVisuals: [],
        nextUnlockTip: 'Pre-register for the next Saturday GiG gathering to glow gold and earn your Early Bird Seal pennant.',
        upcomingEvent: null,
        ctaLabel: '📅 View Events & Pre-Register',
        pastoralNote: ''
    },
    {
        id: 5,
        slug: 'fire_circle_ridge',
        name: 'Fire Circle Ridge & Campfire Grove',
        districtType: 'fire_circle',
        icon: '⭕',
        description: 'A warm permanent hearth honoring fixed Fire Circle belonging, bordered by calm shoreline Commemorative Memory Ember Stones for completed Campfires.',
        unlockHint: 'Join a Fire Circle whenever your season allows to ignite your permanent hearth; completed Campfires gently rest as Memory Stones.',
        portalTarget: 'groups',
        mapX: 11.5,
        mapZ: 10.5,
        accentColor: '#C2410C',
        status: 'invited',
        statusLabel: 'Open Invitation',
        progressLabel: 'Warm Belonging Invitation',
        unlockedVisuals: [],
        nextUnlockTip: 'Whenever your season and schedule allow, join a Fire Circle to ignite your permanent ridge hearth.',
        upcomingEvent: null,
        ctaLabel: '⭕ Open Groups & Fire Circles',
        pastoralNote: 'Completed Campfires gently retire into Commemorative Memory Ember Stones along your island shoreline.'
    },
    {
        id: 6,
        slug: 'youth_hangout_cove',
        name: 'Youth Hangout Cove',
        districtType: 'hangout_cove',
        icon: '🎸',
        description: 'A cozy coastal pier draped in warm string lights with acoustic props and lakeside seating reflecting fellowship hangouts and jam-outs.',
        unlockHint: 'Join fellowship hangouts, acoustic jam-outs, sports fests, or community nights to brighten the cove string lights and acoustic pier.',
        portalTarget: 'events',
        mapX: -12.5,
        mapZ: 12.5,
        accentColor: '#0D9488',
        status: 'invited',
        statusLabel: 'Open Invitation',
        progressLabel: 'Coastal Pier Open',
        unlockedVisuals: [],
        nextUnlockTip: 'Join youth hangouts, jam-outs, or fellowship nights to brighten the cove string lights.',
        upcomingEvent: null,
        ctaLabel: '📅 View Events & Pre-Register',
        pastoralNote: ''
    },
    {
        id: 7,
        slug: 'ministry_harbor',
        name: 'Ministry & Service Harbor',
        districtType: 'ministry_harbor',
        icon: '⚓',
        description: 'An optional calling harbor celebrating ministry membership (Seraphs, JOY, Levites, Creative Arts, Lighthouse, Watchtower, Genesis, Shepherds) and event crew committees.',
        unlockHint: 'Serving in a ministry or event crew committee (Host, Facilitator, Welcoming & Hospitality, Food, Worship, Tech) is always an optional calling that adds 3D harbor booths and props.',
        portalTarget: 'ministries',
        mapX: -14.5,
        mapZ: 0.5,
        accentColor: '#0284C7',
        status: 'invited',
        statusLabel: 'Open Invitation',
        progressLabel: 'Optional Calling Harbor',
        unlockedVisuals: [],
        nextUnlockTip: 'Serving in a ministry or event committee is always an optional calling — explore anytime with zero pressure.',
        upcomingEvent: null,
        ctaLabel: '⚓ Explore Ministries (Optional)',
        pastoralNote: 'Serving in a ministry is an optional calling — everyone belongs first in a Fire Circle.'
    },
    {
        id: 8,
        slug: 'outreach_lighthouse',
        name: 'Outreach Lighthouse',
        districtType: 'outreach_lighthouse',
        icon: '🌊',
        description: 'A coastal islet lighthouse connected by a wooden bridge that sweeps radiant ocean beams for multi-site outreach and logged external gatherings such as National Youth Congress.',
        unlockHint: 'Join a parish, school, or multi-site outreach or log an external gathering or service activity to ignite the lighthouse ocean beams.',
        portalTarget: 'external_log',
        mapX: 18.5,
        mapZ: -15.5,
        accentColor: '#0EA5E9',
        status: 'invited',
        statusLabel: 'Open Invitation',
        progressLabel: 'Lighthouse Ready to Shine',
        unlockedVisuals: [],
        nextUnlockTip: 'Join an outreach or log an external gathering like National Youth Congress to ignite the ocean beams.',
        upcomingEvent: null,
        ctaLabel: '🌍 Log External Event',
        pastoralNote: ''
    }
]);

const SHORT_CHIP_LABELS = Object.freeze({
    home_sanctuary: 'Home',
    alpha_youth_pier: 'Alpha',
    alpha_youth_day: 'Alpha Day',
    saturday_gig_plaza: 'GiG',
    fire_circle_ridge: 'Fire Circle',
    youth_hangout_cove: 'Hangouts',
    ministry_harbor: 'Service',
    outreach_lighthouse: 'Outreach'
});

export function getDistrictChipLabel(place) {
    if (!place) return 'District';
    const slug = String(place.slug || '').trim();
    if (SHORT_CHIP_LABELS[slug]) return SHORT_CHIP_LABELS[slug];
    const rawName = String(place.name || 'Landmark').trim();
    if (rawName.length <= 14) return rawName;
    return `${rawName.slice(0, 13).trim()}…`;
}

// ============================================================================
// GPU Disposal & Deterministic RNG Helpers
// ============================================================================
function disposeMaterial(mat) {
    if (!mat) return;
    if (Array.isArray(mat)) {
        for (let i = 0; i < mat.length; i += 1) disposeMaterial(mat[i]);
        return;
    }
    const texProps = ['map', 'alphaMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'normalMap', 'bumpMap'];
    for (let i = 0; i < texProps.length; i += 1) {
        const tex = mat[texProps[i]];
        if (tex && typeof tex.dispose === 'function') {
            tex.dispose();
        }
    }
    if (typeof mat.dispose === 'function') {
        mat.dispose();
    }
}

export function disposeObjectTree(root) {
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

function seededRng(seedInt) {
    let a = seedInt >>> 0;
    return function nextRandom() {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function parseHexToInt(hexStr, fallback = 0xea580c) {
    const clean = String(hexStr || '').trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
        return parseInt(clean, 16);
    }
    return fallback;
}

// ============================================================================
// Landmark Floating Signpost CanvasTexture Sprite (Zero PII)
// ============================================================================
function createLandmarkSignSprite(icon, labelText, accentHex = '#EA580C', status = 'invited') {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 92;
    const ctx2d = canvas.getContext('2d');
    if (ctx2d) {
        const cleanIcon = String(icon || '🏝️').trim().slice(0, 4);
        const cleanTitle = String(labelText || 'District').trim().slice(0, 26);
        const isThriving = status === 'thriving';
        const isActive = status === 'active';

        ctx2d.clearRect(0, 0, canvas.width, canvas.height);
        ctx2d.fillStyle = isThriving
            ? 'rgba(255, 247, 237, 0.96)'
            : (isActive ? 'rgba(250, 248, 245, 0.94)' : 'rgba(28, 25, 23, 0.86)');
        ctx2d.strokeStyle = accentHex || '#EA580C';
        ctx2d.lineWidth = isThriving ? 5 : 4;

        const x = 12;
        const y = 12;
        const w = canvas.width - 24;
        const h = canvas.height - 24;
        const r = 24;
        ctx2d.beginPath();
        ctx2d.moveTo(x + r, y);
        ctx2d.lineTo(x + w - r, y);
        ctx2d.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx2d.lineTo(x + w, y + h - r);
        ctx2d.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx2d.lineTo(x + r, y + h);
        ctx2d.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx2d.lineTo(x, y + r);
        ctx2d.quadraticCurveTo(x, y, x + r, y);
        ctx2d.closePath();
        ctx2d.fill();
        ctx2d.stroke();

        ctx2d.font = 'bold 26px system-ui, -apple-system, Segoe UI, sans-serif';
        ctx2d.fillStyle = (isThriving || isActive) ? '#1C1917' : '#FAF8F5';
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'middle';
        ctx2d.fillText(`${cleanIcon} ${cleanTitle}`, canvas.width / 2, canvas.height / 2 + 1);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(4.1, 0.98, 1);
    return sprite;
}

// ============================================================================
// Footbridge Builder (Instanced Planks + Side Rail Posts)
// ============================================================================
function buildWoodenFootbridge(startVec, endVec, width = 1.65) {
    const group = new THREE.Group();
    const dx = endVec.x - startVec.x;
    const dz = endVec.z - startVec.z;
    const length = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const plankCount = Math.max(4, Math.floor(length / 0.62));

    const plankGeo = new THREE.BoxGeometry(width, 0.14, 0.48);
    const plankMat = new THREE.MeshStandardMaterial({
        color: 0x9a6b44,
        roughness: 0.88,
        flatShading: true
    });
    const plankInst = new THREE.InstancedMesh(plankGeo, plankMat, plankCount);
    plankInst.receiveShadow = true;

    const postCount = Math.max(2, Math.floor(plankCount / 3)) * 2;
    const postGeo = new THREE.CylinderGeometry(0.065, 0.08, 1.35, 6);
    const postMat = new THREE.MeshStandardMaterial({
        color: 0x6b4423,
        roughness: 0.9,
        flatShading: true
    });
    const postInst = new THREE.InstancedMesh(postGeo, postMat, postCount);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < plankCount; i += 1) {
        const frac = plankCount === 1 ? 0.5 : i / (plankCount - 1);
        const px = startVec.x + dx * frac;
        const pz = startVec.z + dz * frac;
        const archY = startVec.y + Math.sin(frac * Math.PI) * 0.34;
        dummy.position.set(px, archY, pz);
        dummy.rotation.set(0, angle, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        plankInst.setMatrixAt(i, dummy.matrix);
    }
    plankInst.instanceMatrix.needsUpdate = true;

    const pairs = postCount / 2;
    const perpX = Math.cos(angle);
    const perpZ = -Math.sin(angle);
    for (let p = 0; p < pairs; p += 1) {
        const frac = pairs === 1 ? 0.5 : p / (pairs - 1);
        const cx = startVec.x + dx * frac;
        const cz = startVec.z + dz * frac;
        const cy = startVec.y + Math.sin(frac * Math.PI) * 0.34 + 0.16;

        dummy.position.set(cx + perpX * (width * 0.48), cy, cz + perpZ * (width * 0.48));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postInst.setMatrixAt(p * 2, dummy.matrix);

        dummy.position.set(cx - perpX * (width * 0.48), cy, cz - perpZ * (width * 0.48));
        dummy.updateMatrix();
        postInst.setMatrixAt(p * 2 + 1, dummy.matrix);
    }
    postInst.instanceMatrix.needsUpdate = true;

    group.add(plankInst, postInst);
    return group;
}

// ============================================================================
// Expanded Open-Map 3D Archipelago Base World Builder (~2.4x Wider)
// ============================================================================
export function createArchipelagoWorld({ scene, islandGroup, rng }) {
    const rand = typeof rng === 'function' ? rng : seededRng(167001);
    const dummy = new THREE.Object3D();

    // 1. Expanded shimmering ocean & animated concentric rings
    const waterGeo = new THREE.CircleGeometry(118, 48);
    const waterMat = new THREE.MeshStandardMaterial({
        color: 0x1b3656,
        emissive: 0x132440,
        emissiveIntensity: 0.44,
        roughness: 0.22,
        metalness: 0.34
    });
    const waterPlane = new THREE.Mesh(waterGeo, waterMat);
    waterPlane.rotation.x = -Math.PI / 2;
    waterPlane.position.y = -4.3;
    scene.add(waterPlane);

    const waterRings = [];
    for (let r = 0; r < 5; r += 1) {
        const innerR = 18.2 + r * 4.4;
        const ringGeo = new THREE.RingGeometry(innerR, innerR + 0.34, 56);
        const ringMat = new THREE.MeshBasicMaterial({
            color: r % 2 === 0 ? 0xfdba74 : 0x7dd3fc,
            transparent: true,
            opacity: Math.max(0.06, 0.24 - r * 0.036),
            side: THREE.DoubleSide
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = -Math.PI / 2;
        ringMesh.position.y = -4.22 + r * 0.01;
        scene.add(ringMesh);
        waterRings.push({ mesh: ringMesh, baseScale: 1, phase: r * 1.35 });
    }

    // 2. Sculpted Expanded Main Floating Island (~16.8 radius — ~2.1x-2.4x wider!)
    const rockGeo = new THREE.ConeGeometry(16.4, 8.2, 18, 3);
    const rockPos = rockGeo.attributes.position;
    for (let i = 0; i < rockPos.count; i += 1) {
        const vx = rockPos.getX(i);
        const vy = rockPos.getY(i);
        const vz = rockPos.getZ(i);
        const ang = Math.atan2(vz, vx);
        const organic = 1 + Math.sin(ang * 3 + 0.4) * 0.055 + Math.cos(ang * 5) * 0.035;
        if (vy < 3.4) {
            rockPos.setX(i, vx * organic);
            rockPos.setZ(i, vz * organic);
        }
    }
    rockGeo.computeVertexNormals();
    const rockMat = new THREE.MeshStandardMaterial({
        color: 0x6b5647,
        roughness: 0.92,
        flatShading: true
    });
    const rockBase = new THREE.Mesh(rockGeo, rockMat);
    rockBase.rotation.x = Math.PI;
    rockBase.position.y = -4.15;
    rockBase.receiveShadow = true;
    islandGroup.add(rockBase);

    // Coastal sandy shoreline rim
    const shoreGeo = new THREE.CylinderGeometry(17.15, 16.55, 0.72, 32);
    const shoreMat = new THREE.MeshStandardMaterial({
        color: 0xd9c29c,
        roughness: 0.9,
        flatShading: true
    });
    const shoreRim = new THREE.Mesh(shoreGeo, shoreMat);
    shoreRim.position.y = -0.14;
    shoreRim.receiveShadow = true;
    islandGroup.add(shoreRim);

    // Warm emerald-meadow main island cap
    const capGeo = new THREE.CylinderGeometry(16.45, 16.05, 0.96, 32);
    const capMat = new THREE.MeshStandardMaterial({
        color: 0x4c8d56,
        roughness: 0.86,
        flatShading: true
    });
    const islandCap = new THREE.Mesh(capGeo, capMat);
    islandCap.position.y = 0.02;
    islandCap.receiveShadow = true;
    islandGroup.add(islandCap);

    // Inner raised moss terrace around the Living Tree at (0, 0)
    const moundGeo = new THREE.CylinderGeometry(3.55, 4.65, 0.56, 20);
    const moundMat = new THREE.MeshStandardMaterial({
        color: 0x5ea363,
        roughness: 0.85,
        flatShading: true
    });
    const mound = new THREE.Mesh(moundGeo, moundMat);
    mound.position.y = 0.54;
    mound.receiveShadow = true;
    islandGroup.add(mound);

    // Gently sculpted ridge terraces for Alpha Youth Day (North) & Fire Circle Ridge (SE)
    const ridgeMat = new THREE.MeshStandardMaterial({
        color: 0x58975d,
        roughness: 0.88,
        flatShading: true
    });
    const northTerrace = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.3, 0.32, 16), ridgeMat);
    northTerrace.position.set(0, 0.56, -15.5);
    northTerrace.receiveShadow = true;
    islandGroup.add(northTerrace);

    const fireTerrace = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 4.2, 0.3, 14), ridgeMat);
    fireTerrace.position.set(11.5, 0.54, 10.5);
    fireTerrace.receiveShadow = true;
    islandGroup.add(fireTerrace);

    // 3. Coastal Islets & Wooden Footbridges
    // 3a. Outreach Lighthouse Islet (Far NE at 18.5, -15.5) + Bridge
    const lighthouseIsletGroup = new THREE.Group();
    lighthouseIsletGroup.position.set(18.5, 0, -15.5);
    const lhRock = new THREE.Mesh(new THREE.ConeGeometry(4.1, 4.6, 10), rockMat);
    lhRock.rotation.x = Math.PI;
    lhRock.position.y = -2.35;
    const lhCap = new THREE.Mesh(new THREE.CylinderGeometry(4.15, 3.85, 0.82, 14), capMat);
    lhCap.position.y = 0.04;
    lhCap.receiveShadow = true;
    lighthouseIsletGroup.add(lhRock, lhCap);
    islandGroup.add(lighthouseIsletGroup);

    const lighthouseBridge = buildWoodenFootbridge(
        new THREE.Vector3(11.8, 0.56, -10.8),
        new THREE.Vector3(15.6, 0.56, -13.5),
        1.55
    );
    islandGroup.add(lighthouseBridge);

    // 3b. Alpha Youth Pier Deck (NW at -14.5, -11.5) + Bridge
    const alphaBridge = buildWoodenFootbridge(
        new THREE.Vector3(-10.4, 0.55, -8.3),
        new THREE.Vector3(-13.4, 0.55, -10.6),
        1.75
    );
    islandGroup.add(alphaBridge);

    // 3c. Youth Hangout Cove Pier (SW at -12.5, 12.5) + Bridge
    const coveBridge = buildWoodenFootbridge(
        new THREE.Vector3(-9.2, 0.55, 9.2),
        new THREE.Vector3(-11.7, 0.55, 11.7),
        1.75
    );
    islandGroup.add(coveBridge);

    // 4. Glowing Living Water Stream winding from Home Mound toward South-East shore + waterfall
    const streamPoints = [
        new THREE.Vector3(-0.8, 0.56, 2.3),
        new THREE.Vector3(2.2, 0.53, 3.5),
        new THREE.Vector3(4.9, 0.52, 6.2),
        new THREE.Vector3(5.8, 0.51, 10.6),
        new THREE.Vector3(6.8, 0.5, 14.8)
    ];
    const streamCurve = new THREE.CatmullRomCurve3(streamPoints);
    const streamGeo = new THREE.TubeGeometry(streamCurve, 28, 0.48, 6, false);
    streamGeo.scale(1, 0.2, 1);
    const streamMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.56,
        roughness: 0.16,
        metalness: 0.22
    });
    const streamMesh = new THREE.Mesh(streamGeo, streamMat);
    streamMesh.position.y = 0.44;
    islandGroup.add(streamMesh);

    const fallGeo = new THREE.CylinderGeometry(0.36, 0.62, 4.9, 7, 1, true);
    const fallMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide
    });
    const waterfall = new THREE.Mesh(fallGeo, fallMat);
    waterfall.position.set(7.1, -1.9, 15.1);
    islandGroup.add(waterfall);

    // 5. Instanced Stylized Low-Poly Pines (framed outside every landmark footprint!)
    const landmarkAvoidZones = [
        [0, 0, 5.2],           // Home & Living Tree
        [0, -7.2, 2.8],        // Campfire Gate
        [0, -15.5, 4.4],       // Alpha Youth Day Amphitheater
        [-14.5, -11.5, 4.5],   // Alpha Youth Pier
        [13.5, -4.5, 4.6],     // Saturday GiG Plaza
        [11.5, 10.5, 4.5],     // Fire Circle Ridge
        [-12.5, 12.5, 4.4],    // Youth Hangout Cove
        [-14.5, 0.5, 4.6],     // Ministry & Service Harbor
        [18.5, -15.5, 3.2]     // Outreach Lighthouse
    ];
    const isNearZone = (x, z) => {
        for (let i = 0; i < landmarkAvoidZones.length; i += 1) {
            const [zx, zz, rad] = landmarkAvoidZones[i];
            if (Math.hypot(x - zx, z - zz) < rad) return true;
        }
        return false;
    };

    const pineCoords = [];
    for (let attempt = 0; attempt < 220 && pineCoords.length < 38; attempt += 1) {
        const ang = rand() * Math.PI * 2;
        const dist = 5.8 + rand() * 9.5;
        const px = Math.cos(ang) * dist;
        const pz = Math.sin(ang) * dist;
        if (isNearZone(px, pz)) continue;
        // Keep away from the stream path
        if (px > 1.2 && px < 8.0 && pz > 2.0 && pz < 15.5 && Math.abs(px - pz * 0.48) < 1.8) continue;
        let tooClose = false;
        for (let k = 0; k < pineCoords.length; k += 1) {
            if (Math.hypot(px - pineCoords[k][0], pz - pineCoords[k][1]) < 1.85) {
                tooClose = true;
                break;
            }
        }
        if (tooClose) continue;
        pineCoords.push([px, pz, 0.82 + rand() * 0.45]);
    }
    // Add 3 pines on the Outreach Lighthouse Islet edge
    pineCoords.push([16.3, -17.3, 0.88], [20.4, -17.2, 0.94], [20.6, -13.6, 0.84]);

    const pineTrunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 1.25, 6);
    const pineTrunkMat = new THREE.MeshStandardMaterial({ color: 0x6d4c3d, roughness: 0.9, flatShading: true });
    const pineTrunks = new THREE.InstancedMesh(pineTrunkGeo, pineTrunkMat, pineCoords.length);
    pineTrunks.castShadow = true;

    const pineCrownGeo = new THREE.ConeGeometry(0.98, 2.45, 7);
    const pineCrownMat = new THREE.MeshStandardMaterial({ color: 0x2f6f4e, roughness: 0.82, flatShading: true });
    const pineCrowns = new THREE.InstancedMesh(pineCrownGeo, pineCrownMat, pineCoords.length);
    pineCrowns.castShadow = true;

    pineCoords.forEach(([px, pz, sc], idx) => {
        dummy.position.set(px, 0.48 + 0.56 * sc, pz);
        dummy.rotation.set(0, idx * 0.77, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        pineTrunks.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(px, 0.48 + 1.9 * sc, pz);
        dummy.updateMatrix();
        pineCrowns.setMatrixAt(idx, dummy.matrix);
    });
    pineTrunks.instanceMatrix.needsUpdate = true;
    pineCrowns.instanceMatrix.needsUpdate = true;
    islandGroup.add(pineTrunks, pineCrowns);

    // 6. Instanced Grass Tufts (96 tufts across wider meadow)
    const grassCount = 96;
    const grassGeo = new THREE.ConeGeometry(0.15, 0.46, 4);
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x6fb35b, roughness: 0.88, flatShading: true });
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    for (let i = 0; i < grassCount; i += 1) {
        const ang = rand() * Math.PI * 2;
        const dist = 4.2 + rand() * 11.4;
        dummy.position.set(Math.cos(ang) * dist, 0.64, Math.sin(ang) * dist);
        dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI, (rand() - 0.5) * 0.25);
        const gs = 0.72 + rand() * 0.68;
        dummy.scale.set(gs, gs, gs);
        dummy.updateMatrix();
        grassInst.setMatrixAt(i, dummy.matrix);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    islandGroup.add(grassInst);

    // 7. Instanced Radial Stepping Stones connecting Home to every District
    const spokeTargets = [
        [0, -12.5],      // North -> Gate & Alpha Youth Day
        [10.8, -3.5],    // East -> GiG Plaza
        [9.0, 8.2],      // SE -> Fire Circle Ridge
        [-9.2, 8.8],     // SW -> Hangout Cove
        [-11.2, 0.4],    // West -> Ministry Harbor
        [-10.2, -8.0]    // NW -> Alpha Youth Pier
    ];
    const stoneEntries = [];
    for (let s = 0; s < spokeTargets.length; s += 1) {
        const [tx, tz] = spokeTargets[s];
        const steps = 5;
        for (let k = 1; k <= steps; k += 1) {
            const frac = 0.34 + (k / (steps + 1)) * 0.64;
            const jitter = (k % 2 === 0 ? 0.24 : -0.24);
            stoneEntries.push({
                x: tx * frac + (tz === 0 ? 0 : jitter * 0.6),
                z: tz * frac + (tx === 0 ? 0 : jitter * 0.6),
                flat: true,
                sc: 0.52 + (k % 3) * 0.06
            });
        }
    }
    // Decorative perimeter boulders
    const boulderCoords = [
        [-6.5, 4.2], [7.2, -9.8], [14.8, 3.4], [-5.4, -12.8],
        [4.2, 13.6], [-13.5, -5.8], [15.0, -10.2], [-7.5, 13.4]
    ];
    for (let b = 0; b < boulderCoords.length; b += 1) {
        stoneEntries.push({
            x: boulderCoords[b][0],
            z: boulderCoords[b][1],
            flat: false,
            sc: 0.76 + (b % 3) * 0.14
        });
    }
    const stoneGeo = new THREE.DodecahedronGeometry(0.55, 0);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xc2b8ab, roughness: 0.9, flatShading: true });
    const stoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneEntries.length);
    stoneEntries.forEach((st, idx) => {
        dummy.position.set(st.x, st.flat ? 0.51 : 0.68, st.z);
        dummy.rotation.set(0.08 * idx, idx * 1.1, 0);
        dummy.scale.set(st.sc, st.flat ? st.sc * 0.24 : st.sc * 0.62, st.sc);
        dummy.updateMatrix();
        stoneInst.setMatrixAt(idx, dummy.matrix);
    });
    stoneInst.instanceMatrix.needsUpdate = true;
    islandGroup.add(stoneInst);

    // 8. Instanced Pathway Lanterns linking Home & Districts (20 lanterns)
    const lanternSlots = [
        [-1.45, 1.4, -4.4], [1.45, 1.4, -4.4],
        [-1.65, 1.5, -6.5], [1.65, 1.5, -6.5],
        [-1.9, 1.45, -11.4], [1.9, 1.45, -11.4],
        [6.2, 1.45, -2.5], [9.8, 1.5, -3.8],
        [5.8, 1.45, 5.2], [8.6, 1.5, 7.6],
        [-6.2, 1.45, 5.8], [-8.8, 1.5, 8.6],
        [-6.4, 1.45, 0.3], [-10.4, 1.5, 0.4],
        [-6.4, 1.45, -5.2], [-9.4, 1.5, -7.6],
        [10.2, 1.5, -9.6], [13.8, 1.55, -12.1],
        [0.0, 1.6, 4.4], [4.2, 1.45, -6.2]
    ];
    const lanternGeo = new THREE.OctahedronGeometry(0.24, 0);
    const lanternMat = new THREE.MeshStandardMaterial({
        color: 0xffedd5,
        emissive: 0xf97316,
        emissiveIntensity: 1.55,
        roughness: 0.25
    });
    const lanternInst = new THREE.InstancedMesh(lanternGeo, lanternMat, lanternSlots.length);
    lanternSlots.forEach(([lx, ly, lz], idx) => {
        dummy.position.set(lx, ly, lz);
        dummy.rotation.set(0, idx * 0.6, 0);
        dummy.scale.set(1, 1.35, 1);
        dummy.updateMatrix();
        lanternInst.setMatrixAt(idx, dummy.matrix);
    });
    lanternInst.instanceMatrix.needsUpdate = true;
    islandGroup.add(lanternInst);

    // 9. Expanded Orbiting Fireflies / Embers Particle System
    const emberCount = 110;
    const emberPositions = new Float32Array(emberCount * 3);
    const emberMeta = [];
    for (let i = 0; i < emberCount; i += 1) {
        const ang = rand() * Math.PI * 2;
        const rad = 2.0 + rand() * 19.5;
        const y = 0.9 + rand() * 7.5;
        emberPositions[i * 3] = Math.cos(ang) * rad;
        emberPositions[i * 3 + 1] = y;
        emberPositions[i * 3 + 2] = Math.sin(ang) * rad;
        emberMeta.push({
            angle: ang,
            radius: rad,
            baseY: y,
            speed: 0.08 + rand() * 0.18,
            bobPhase: rand() * Math.PI * 2
        });
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
    const emberMat = new THREE.PointsMaterial({
        color: 0xfdba74,
        size: 0.26,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    const emberPoints = new THREE.Points(emberGeo, emberMat);
    islandGroup.add(emberPoints);

    // 10. Dynamic Mount Groups (Landmarks & Lushness Meadow)
    const lushnessMountGroup = new THREE.Group();
    const landmarkMountGroup = new THREE.Group();
    islandGroup.add(lushnessMountGroup, landmarkMountGroup);

    const worldCtx = {
        scene,
        islandGroup,
        waterPlane,
        waterRings,
        waterfall,
        pineCrowns,
        pineCoords,
        lanternInst,
        lanternMat,
        lanternSlots,
        emberPoints,
        emberMeta,
        lushnessMountGroup,
        landmarkMountGroup,
        interactables: [],
        landmarkGroupsBySlug: new Map(),
        selectionRingsBySlug: new Map(),
        anim: {
            homeCrown: null,
            alphaDayBeams: null,
            alphaDayHalo: null,
            pennantFlag: null,
            hearthFlame: null,
            hearthLight: null,
            coveBoat: null,
            lighthouseBeamPivot: null,
            lighthouseCrystal: null,
            banners: [],
            customFinials: []
        },
        dispose() {
            disposeObjectTree(this.lushnessMountGroup);
            disposeObjectTree(this.landmarkMountGroup);
            this.interactables = [];
            this.landmarkGroupsBySlug.clear();
            this.selectionRingsBySlug.clear();
        }
    };

    return worldCtx;
}

// ============================================================================
// 3D Role & Event Committee Visual Accessories Builder (Ministry Harbor)
// ============================================================================
export function buildCommitteeAccessoriesGroup(serviceRoles = {}, ministries = {}) {
    const group = new THREE.Group();
    const badges = Array.isArray(serviceRoles.badges) ? serviceRoles.badges : [];
    const activeMinistries = Array.isArray(ministries.activeMinistries) ? ministries.activeMinistries : [];
    const roleKeys = new Set(badges.map((b) => String(b && b.key || '').toLowerCase()));
    const animatedBanners = [];

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x85583a, roughness: 0.85, flatShading: true });
    const goldMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.15,
        roughness: 0.25
    });

    // 1. Welcoming & Hospitality -> Hospitality Welcome Arch
    if (roleKeys.has('hospitality')) {
        const archGroup = new THREE.Group();
        archGroup.position.set(1.55, 0, -1.35);
        archGroup.userData.accessoryKey = 'hospitality';
        const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6), woodMat);
        p1.position.set(-0.85, 1.1, 0);
        const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6), woodMat);
        p2.position.set(0.85, 1.1, 0);
        const topBeam = new THREE.Mesh(
            new THREE.TorusGeometry(0.88, 0.09, 6, 16, Math.PI),
            new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.65, flatShading: true })
        );
        topBeam.position.set(0, 2.15, 0);
        const lampL = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), goldMat);
        lampL.position.set(-0.55, 2.02, 0.12);
        const lampR = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), goldMat);
        lampR.position.set(0.55, 2.02, 0.12);
        archGroup.add(p1, p2, topBeam, lampL, lampR);
        group.add(archGroup);
    }

    // 2. Food & Fellowship -> Fellowship Banquet Table
    if (roleKeys.has('food')) {
        const tableGroup = new THREE.Group();
        tableGroup.position.set(1.7, 0, 1.25);
        tableGroup.userData.accessoryKey = 'food';
        const top = new THREE.Mesh(
            new THREE.BoxGeometry(1.75, 0.14, 0.85),
            new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78, flatShading: true })
        );
        top.position.y = 0.72;
        const runner = new THREE.Mesh(
            new THREE.BoxGeometry(1.5, 0.04, 0.34),
            new THREE.MeshStandardMaterial({ color: 0xfff7ed, roughness: 0.6 })
        );
        runner.position.y = 0.81;
        const legOffsets = [[-0.72, -0.32], [0.72, -0.32], [-0.72, 0.32], [0.72, 0.32]];
        for (let i = 0; i < legOffsets.length; i += 1) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.7, 5), woodMat);
            leg.position.set(legOffsets[i][0], 0.35, legOffsets[i][1]);
            tableGroup.add(leg);
        }
        const bowl1 = new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 8, 6, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
            new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.45 })
        );
        bowl1.position.set(-0.42, 0.88, 0);
        const centerpiece = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), goldMat);
        centerpiece.position.set(0, 0.98, 0);
        const bowl2 = bowl1.clone();
        bowl2.position.set(0.42, 0.88, 0);
        tableGroup.add(top, runner, bowl1, centerpiece, bowl2);
        group.add(tableGroup);
    }

    // 3. Worship & Creative -> Acoustic Worship Stage
    if (roleKeys.has('worship')) {
        const stageGroup = new THREE.Group();
        stageGroup.position.set(-1.55, 0, 1.55);
        stageGroup.userData.accessoryKey = 'worship';
        const deck = new THREE.Mesh(
            new THREE.CylinderGeometry(1.15, 1.25, 0.32, 8),
            new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.78, flatShading: true })
        );
        deck.position.y = 0.16;
        const guitarBody = new THREE.Mesh(
            new THREE.SphereGeometry(0.28, 8, 8),
            new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5, flatShading: true })
        );
        guitarBody.scale.set(0.85, 1.15, 0.45);
        guitarBody.position.set(-0.35, 0.72, 0.1);
        const guitarNeck = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.06), woodMat);
        guitarNeck.position.set(-0.35, 1.22, 0.1);
        const noteCrest = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.22, 0),
            new THREE.MeshStandardMaterial({
                color: 0xfef3c7,
                emissive: 0xea580c,
                emissiveIntensity: 1.3
            })
        );
        noteCrest.position.set(0.32, 1.38, -0.1);
        const micStand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.25, 5), woodMat);
        micStand.position.set(0.32, 0.82, -0.1);
        stageGroup.add(deck, guitarBody, guitarNeck, micStand, noteCrest);
        group.add(stageGroup);
    }

    // 4. Tech & Media -> Tech Spotlight Rig
    if (roleKeys.has('tech')) {
        const rigGroup = new THREE.Group();
        rigGroup.position.set(-1.65, 0, -1.55);
        rigGroup.userData.accessoryKey = 'tech';
        const trussMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.55 });
        const postL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.35, 0.11), trussMat);
        postL.position.set(-0.7, 1.18, 0);
        const postR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.35, 0.11), trussMat);
        postR.position.set(0.7, 1.18, 0);
        const crossBar = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.12, 0.12), trussMat);
        crossBar.position.set(0, 2.32, 0);
        const beamMat1 = new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.24,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        const beamMat2 = new THREE.MeshBasicMaterial({
            color: 0xfdba74,
            transparent: true,
            opacity: 0.24,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        const cone1 = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.9, 10, 1, true), beamMat1);
        cone1.position.set(-0.35, 1.35, 0.22);
        cone1.rotation.x = 0.22;
        const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.9, 10, 1, true), beamMat2);
        cone2.position.set(0.35, 1.35, 0.22);
        cone2.rotation.x = 0.22;
        rigGroup.add(postL, postR, crossBar, cone1, cone2);
        group.add(rigGroup);
    }

    // 5. Facilitator -> Facilitator Brazier
    if (roleKeys.has('facilitator')) {
        const brazierGroup = new THREE.Group();
        brazierGroup.position.set(0.0, 0, 2.05);
        brazierGroup.userData.accessoryKey = 'facilitator';
        const base = new THREE.Mesh(
            new THREE.CylinderGeometry(0.38, 0.5, 0.72, 8),
            new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.85, flatShading: true })
        );
        base.position.y = 0.36;
        const ember = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.26, 0),
            new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xea580c, emissiveIntensity: 1.55 })
        );
        ember.position.y = 0.92;
        brazierGroup.add(base, ember);
        group.add(brazierGroup);
    }

    // 6. Host -> Host Lantern
    if (roleKeys.has('host')) {
        const hostGroup = new THREE.Group();
        hostGroup.position.set(0.0, 0, -2.05);
        hostGroup.userData.accessoryKey = 'host';
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.55, 6), woodMat);
        pole.position.y = 1.28;
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldMat);
        orb.position.set(0.28, 2.32, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.06), woodMat);
        arm.position.set(0.16, 2.48, 0);
        hostGroup.add(pole, arm, orb);
        group.add(hostGroup);
    }

    // 7. Ministry Booth Banners (for active ministries like Seraphs, JOY, Levites, Creative Arts, etc.)
    const bannerPalette = [0xea580c, 0x0d9488, 0xd97706, 0x0284c7, 0x7c3aed, 0x16a34a, 0xdc2626, 0xf59e0b];
    const bannerCount = Math.min(8, Math.max(activeMinistries.length, badges.length > 0 ? 1 : 0));
    for (let i = 0; i < bannerCount; i += 1) {
        const ang = (i / Math.max(1, bannerCount)) * Math.PI * 1.4 - Math.PI * 0.7;
        const bx = Math.cos(ang) * 2.55;
        const bz = Math.sin(ang) * 2.55;
        const bGroup = new THREE.Group();
        bGroup.position.set(bx, 0, bz);
        const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.05, 5), woodMat);
        staff.position.y = 1.02;
        const clothCol = bannerPalette[i % bannerPalette.length];
        const cloth = new THREE.Mesh(
            new THREE.BoxGeometry(0.06, 0.76, 0.42),
            new THREE.MeshStandardMaterial({
                color: clothCol,
                emissive: clothCol,
                emissiveIntensity: 0.34,
                roughness: 0.5
            })
        );
        cloth.position.set(0, 1.54, 0.22);
        bGroup.add(staff, cloth);
        bGroup.rotation.y = -ang;
        group.add(bGroup);
        animatedBanners.push({ mesh: cloth, phase: i * 1.15 });
    }

    return { group, animatedBanners };
}

// ============================================================================
// Individual District Landmark Builders
// ============================================================================
function addInvisibleHitCollider(parentGroup, radius = 2.6, height = 3.8) {
    const collider = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, height, 10),
        new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0,
            depthWrite: false
        })
    );
    collider.position.y = height * 0.5;
    collider.userData.isLandmarkCollider = true;
    parentGroup.add(collider);
    return collider;
}

function addSelectionHaloRing(parentGroup, radius = 2.5, accentHex = '#EA580C', status = 'invited') {
    const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius - 0.18, radius + 0.08, 28),
        new THREE.MeshBasicMaterial({
            color: parseHexToInt(accentHex, 0xea580c),
            transparent: true,
            opacity: status === 'thriving' ? 0.55 : (status === 'active' ? 0.36 : 0.22),
            side: THREE.DoubleSide,
            depthWrite: false
        })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.09;
    parentGroup.add(ring);
    return ring;
}

function buildHomeMilestoneLandmark(place, mirrorData, treeStage, animBag) {
    const group = new THREE.Group();
    const gj = (mirrorData && mirrorData.growthJourney) || {};
    const phaseNum = Math.max(1, Math.min(7, Number(gj.phaseNumber) || 1));

    // Floating 7-Phase Growth Milestone Crown orbiting high around the Living Tree canopy
    const crownGroup = new THREE.Group();
    const crownY = 3.9 + Math.min(7, Number(treeStage) || 1) * 0.38;
    crownGroup.position.set(0, crownY, 0);

    const haloRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.35, 0.065, 8, 28),
        new THREE.MeshStandardMaterial({
            color: 0xfef3c7,
            emissive: 0xea580c,
            emissiveIntensity: 0.75 + phaseNum * 0.12,
            roughness: 0.25
        })
    );
    haloRing.rotation.x = Math.PI / 2;
    crownGroup.add(haloRing);

    const gemGeo = new THREE.OctahedronGeometry(0.18, 0);
    for (let i = 0; i < 7; i += 1) {
        const ang = (i / 7) * Math.PI * 2;
        const lit = i < phaseNum;
        const gem = new THREE.Mesh(
            gemGeo,
            new THREE.MeshStandardMaterial({
                color: lit ? 0xfef08a : 0x78716c,
                emissive: lit ? 0xf59e0b : 0x292524,
                emissiveIntensity: lit ? 1.55 : 0.15,
                roughness: 0.25
            })
        );
        gem.position.set(Math.cos(ang) * 2.35, 0.16, Math.sin(ang) * 2.35);
        gem.scale.set(1, 1.35, 1);
        crownGroup.add(gem);
    }
    group.add(crownGroup);
    animBag.homeCrown = crownGroup;

    // Subtle tappable sanctuary ring around mound edge
    const tapRing = addInvisibleHitCollider(group, 3.6, 4.4);
    tapRing.position.y = 2.4;

    const sign = createLandmarkSignSprite(place.icon, place.name, place.accentColor, place.status);
    sign.position.set(0, crownY + 1.35, 0);
    group.add(sign);

    return group;
}

function buildAlphaPierLandmark(place, unlockedRelicsCount) {
    const group = new THREE.Group();
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x9a6b44, roughness: 0.85, flatShading: true });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9, flatShading: true });

    // Wooden pier deck on stilts
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.28, 3.6), deckMat);
    deck.position.y = 0.04;
    deck.receiveShadow = true;
    group.add(deck);

    const stiltOffsets = [[-2.3, -1.5], [2.3, -1.5], [-2.3, 1.5], [2.3, 1.5]];
    for (let i = 0; i < stiltOffsets.length; i += 1) {
        const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.8, 6), postMat);
        stilt.position.set(stiltOffsets[i][0], -2.3, stiltOffsets[i][1]);
        group.add(stilt);
    }

    // Compass Signpost Arch
    const archL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.6, 6), postMat);
    archL.position.set(-1.35, 1.4, -1.1);
    const archR = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.6, 6), postMat);
    archR.position.set(1.35, 1.4, -1.1);
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.34, 0.32), deckMat);
    archTop.position.set(0, 2.68, -1.1);
    const compassGem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({
            color: 0xfef3c7,
            emissive: 0xd97706,
            emissiveIntensity: unlockedRelicsCount > 0 ? 1.55 : 0.7,
            roughness: 0.22
        })
    );
    compassGem.position.set(0, 3.22, -1.1);
    group.add(archL, archR, archTop, compassGem);

    // 10 Miniature Pier Lanterns reflecting the 10 Alpha Youth Sessions
    const litCount = Math.max(0, Math.min(10, Number(unlockedRelicsCount) || 0));
    const lampGeo = new THREE.OctahedronGeometry(0.16, 0);
    for (let i = 0; i < 10; i += 1) {
        const row = i < 5 ? -1.45 : 1.45;
        const col = ((i % 5) - 2) * 0.96;
        const lit = i < litCount;
        const lamp = new THREE.Mesh(
            lampGeo,
            new THREE.MeshStandardMaterial({
                color: lit ? 0xfef08a : 0xa8a29e,
                emissive: lit ? 0xf59e0b : 0x44403c,
                emissiveIntensity: lit ? 1.65 : 0.15,
                roughness: 0.25
            })
        );
        lamp.position.set(col, 0.95, row);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.75, 5), postMat);
        post.position.set(col, 0.46, row);
        group.add(post, lamp);
    }

    // Stylized moored skiff beside the pier
    const hull = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.35, 1.5, 6),
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.7, flatShading: true })
    );
    hull.rotation.z = Math.PI / 2;
    hull.scale.set(0.55, 1, 0.78);
    hull.position.set(-2.95, -0.55, -0.2);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.65, 5), postMat);
    mast.position.set(-2.95, 0.35, -0.2);
    const sail = new THREE.Mesh(
        new THREE.ConeGeometry(0.52, 1.25, 3),
        new THREE.MeshStandardMaterial({ color: 0xfff7ed, roughness: 0.65, flatShading: true })
    );
    sail.position.set(-2.85, 0.55, -0.2);
    group.add(hull, mast, sail);

    addInvisibleHitCollider(group, 3.1, 3.8);
    const sign = createLandmarkSignSprite(place.icon, place.name, place.accentColor, place.status);
    sign.position.set(0, 4.35, 0);
    group.add(sign);
    return group;
}

function buildAlphaDayAmphitheaterLandmark(place, isUnlocked, animBag) {
    const group = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe7dfd5, roughness: 0.85, flatShading: true });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, flatShading: true });

    // Semicircular tiered stone seating
    const tierRadii = [3.15, 2.55, 1.95];
    for (let t = 0; t < tierRadii.length; t += 1) {
        const tier = new THREE.Mesh(
            new THREE.CylinderGeometry(tierRadii[t], tierRadii[t] + 0.16, 0.32, 16, 1, false, Math.PI * 0.9, Math.PI * 1.2),
            stoneMat
        );
        tier.position.y = 0.16 + (tierRadii.length - 1 - t) * 0.28;
        tier.receiveShadow = true;
        group.add(tier);
    }

    // Central luminous podium & dove crest
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.36, 12), stoneMat);
    dais.position.y = 0.18;
    const goldRim = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.06, 8, 24), trimMat);
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = 0.38;
    const crest = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        new THREE.MeshStandardMaterial({
            color: 0xfffbeb,
            emissive: 0xf59e0b,
            emissiveIntensity: isUnlocked ? 1.95 : 0.75,
            roughness: 0.18
        })
    );
    crest.position.y = 1.45;
    group.add(dais, goldRim, crest);

    // Radiant Rising Golden Skybeams (dramatic when Sessions 6 or 7 unlocked, gentle dawn shimmer before)
    const skybeamGroup = new THREE.Group();
    const beamOpacity = isUnlocked ? 0.32 : 0.1;
    const beamHeight = isUnlocked ? 11.5 : 4.2;
    const mainBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 1.35, beamHeight, 14, 1, true),
        new THREE.MeshBasicMaterial({
            color: 0xfde68a,
            transparent: true,
            opacity: beamOpacity,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        })
    );
    mainBeam.position.y = beamHeight * 0.5 + 0.35;
    skybeamGroup.add(mainBeam);

    if (isUnlocked) {
        const outerBeam = new THREE.Mesh(
            new THREE.CylinderGeometry(0.95, 2.05, 9.5, 14, 1, true),
            new THREE.MeshBasicMaterial({
                color: 0xf59e0b,
                transparent: true,
                opacity: 0.18,
                side: THREE.DoubleSide,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            })
        );
        outerBeam.position.y = 5.1;
        skybeamGroup.add(outerBeam);

        const skyLight = new THREE.PointLight(0xfde68a, 2.2, 11);
        skyLight.position.y = 3.2;
        skybeamGroup.add(skyLight);
    }

    const halo = new THREE.Mesh(
        new THREE.TorusGeometry(1.35, 0.055, 8, 28),
        new THREE.MeshBasicMaterial({
            color: 0xfef08a,
            transparent: true,
            opacity: isUnlocked ? 0.82 : 0.38
        })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 2.4;
    skybeamGroup.add(halo);

    group.add(skybeamGroup);
    animBag.alphaDayBeams = skybeamGroup;
    animBag.alphaDayHalo = halo;

    addInvisibleHitCollider(group, 3.3, 4.8);
    const sign = createLandmarkSignSprite(place.icon, place.name, place.accentColor, place.status);
    sign.position.set(0, 4.65, 0);
    group.add(sign);
    return group;
}

function buildSaturdayGigPlazaLandmark(place, mirrorData, animBag) {
    const group = new THREE.Group();
    const att = (mirrorData && mirrorData.attendance) || {};
    const lushTier = Math.max(1, Math.min(5, Number(att.lushnessTier) || 1));
    const earlyBird = Boolean(att.earlyBirdSeal);
    const preRegGlow = Boolean(place.upcomingEvent && place.upcomingEvent.isPreRegistered) || earlyBird;

    // Warm circular cobblestone courtyard
    const plazaFloor = new THREE.Mesh(
        new THREE.CylinderGeometry(3.15, 3.35, 0.22, 20),
        new THREE.MeshStandardMaterial({
            color: preRegGlow ? 0xfef3c7 : 0xe7dfd5,
            emissive: preRegGlow ? 0xf59e0b : 0x000000,
            emissiveIntensity: preRegGlow ? 0.35 : 0,
            roughness: 0.78,
            flatShading: true
        })
    );
    plazaFloor.position.y = 0.11;
    plazaFloor.receiveShadow = true;
    group.add(plazaFloor);

    // Timber Gathering Stage Arch
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.82, flatShading: true });
    const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.32, 1.55), timberMat);
    stageDeck.position.set(0, 0.32, -1.35);
    const colL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.65, 6), timberMat);
    colL.position.set(-1.35, 1.65, -1.35);
    const colR = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.65, 6), timberMat);
    colR.position.set(1.35, 1.65, -1.35);
    const roof = new THREE.Mesh(
        new THREE.ConeGeometry(2.15, 1.05, 4),
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.58, flatShading: true })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0, 3.4, -1.35);
    group.add(stageDeck, colL, colR, roof);

    // Lushness-driven Plaza Garland Lantern Posts (2 + lushTier lanterns)
    const garlandCount = 2 + lushTier;
    const lampGeo = new THREE.OctahedronGeometry(0.17, 0);
    const lampMat = new THREE.MeshStandardMaterial({
        color: 0xfff7ed,
        emissive: 0xf97316,
        emissiveIntensity: 1.2 + lushTier * 0.18,
        roughness: 0.25
    });
    const lampInst = new THREE.InstancedMesh(lampGeo, lampMat, garlandCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < garlandCount; i += 1) {
        const ang = (i / garlandCount) * Math.PI * 1.45 - Math.PI * 0.22;
        const rx = Math.cos(ang) * 2.75;
        const rz = Math.sin(ang) * 2.75;
        dummy.position.set(rx, 1.55, rz);
        dummy.scale.set(1, 1.25, 1);
        dummy.updateMatrix();
        lampInst.setMatrixAt(i, dummy.matrix);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.45, 5), timberMat);
        post.position.set(rx, 0.72, rz);
        group.add(post);
    }
    lampInst.instanceMatrix.needsUpdate = true;
    group.add(lampInst);

    // Early Bird / Ready Seal Golden Pennant & Crest
    if (earlyBird) {
        const pennantGroup = new THREE.Group();
        pennantGroup.position.set(2.35, 0.15, -1.75);
        const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.075, 3.2, 6),
            new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75 })
        );
        pole.position.y = 1.6;
        const sealCrest = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.24, 0),
            new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.6 })
        );
        sealCrest.position.y = 3.35;
        const flagGeo = new THREE.ConeGeometry(0.45, 1.3, 4);
        flagGeo.rotateZ(-Math.PI / 2);
        const flagMesh = new THREE.Mesh(
            flagGeo,
            new THREE.MeshStandardMaterial({
                color: 0xf59e0b,
                emissive: 0xea580c,
                emissiveIntensity: 0.72,
                roughness: 0.35,
                flatShading: true
            })
        );
        flagMesh.position.set(0.62, 2.78, 0);
        pennantGroup.add(pole, sealCrest, flagMesh);
        group.add(pennantGroup);
        animBag.pennantFlag = flagMesh;
    }

    addInvisibleHitCollider(group, 3.3, 4.4);
    const sign = createLandmarkSignSprite(place.icon, place.name, place.accentColor, place.status);
    sign.position.set(0, 4.65, 0);
    group.add(sign);
    return group;
}

function buildFireCircleRidgeLandmark(place, mirrorData, animBag) {
    const group = new THREE.Group();
    const fc = (mirrorData && mirrorData.fireCircle) || {};
    const cf = (mirrorData && mirrorData.campfires) || {};
    const hasFireCircle = Boolean(fc.hasFireCircle);
    const pastMemories = Array.isArray(cf.pastCampfireMemories) ? cf.pastCampfireMemories : [];
    const dummy = new THREE.Object3D();

    // Permanent Stone Fire-Pit Ring (InstancedMesh)
    const ringStones = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(0.26, 0),
        new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.9, flatShading: true }),
        10
    );
    for (let s = 0; s < 10; s += 1) {
        const a = (s / 10) * Math.PI * 2;
        dummy.position.set(Math.cos(a) * 1.05, 0.2, Math.sin(a) * 1.05);
        dummy.scale.set(1.08, 0.75, 1.08);
        dummy.rotation.set(0.2, a, 0);
        dummy.updateMatrix();
        ringStones.setMatrixAt(s, dummy.matrix);
    }
    ringStones.instanceMatrix.needsUpdate = true;
    group.add(ringStones);

    // Log Benches around the Fire Circle (InstancedMesh)
    const benchInst = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.22, 0.24, 1.45, 6),
        new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.9, flatShading: true }),
        4
    );
    for (let b = 0; b < 4; b += 1) {
        const a = (b / 4) * Math.PI * 2 + 0.4;
        dummy.position.set(Math.cos(a) * 2.25, 0.26, Math.sin(a) * 2.25);
        dummy.rotation.set(Math.PI / 2, 0, -a);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        benchInst.setMatrixAt(b, dummy.matrix);
    }
    benchInst.instanceMatrix.needsUpdate = true;
    group.add(benchInst);

    // Hearth Ember Bed + Animated Fire Circle Flame (bright when belonging to Fire Circle, gentle warm glow otherwise)
    const emberBed = new THREE.Mesh(
        new THREE.CylinderGeometry(0.78, 0.84, 0.14, 12),
        new THREE.MeshStandardMaterial({
            color: 0x9a3412,
            emissive: 0xea580c,
            emissiveIntensity: hasFireCircle ? 1.25 : 0.45
        })
    );
    emberBed.position.y = 0.14;
    group.add(emberBed);

    const hearthFlame = new THREE.Mesh(
        new THREE.ConeGeometry(hasFireCircle ? 0.42 : 0.22, hasFireCircle ? 1.25 : 0.55, 6),
        new THREE.MeshBasicMaterial({ color: hasFireCircle ? 0xfde68a : 0xfdba74 })
    );
    hearthFlame.position.y = hasFireCircle ? 0.72 : 0.4;
    group.add(hearthFlame);
    animBag.hearthFlame = hearthFlame;

    if (hasFireCircle) {
        const hearthLight = new THREE.PointLight(0xfb923c, 2.3, 9.5);
        hearthLight.position.y = 1.45;
        group.add(hearthLight);
        animBag.hearthLight = hearthLight;
    }

    // Serene Shoreline Commemorative Memory Ember Stones for completed past Campfires (capped at 16)
    const stoneCount = Math.min(16, pastMemories.length);
    if (stoneCount > 0) {
        const memInst = new THREE.InstancedMesh(
            new THREE.DodecahedronGeometry(0.24, 0),
            new THREE.MeshStandardMaterial({
                color: 0xfdba74,
                emissive: 0xea580c,
                emissiveIntensity: 0.92,
                roughness: 0.36,
                flatShading: true
            }),
            stoneCount
        );
        for (let i = 0; i < stoneCount; i += 1) {
            const frac = stoneCount === 1 ? 0.5 : i / (stoneCount - 1);
            const ang = -0.35 + frac * 1.95;
            const rad = 3.15 + (i % 2) * 0.42;
            dummy.position.set(Math.cos(ang) * rad, 0.24, Math.sin(ang) * rad);
            dummy.scale.set(1.02, 0.74, 1.02);
            dummy.rotation.set(0.2 * i, i * 0.9, 0.1);
            dummy.updateMatrix();
            memInst.setMatrixAt(i, dummy.matrix);
        }
        memInst.instanceMatrix.needsUpdate = true;
        group.add(memInst);
    }

    addInvisibleHitCollider(group, 3.2, 3.6);
    const sign = createLandmarkSignSprite(place.icon, place.name, place.accentColor, place.status);
    sign.position.set(0, 3.65, 0);
    group.add(sign);
    return group;
}

function buildHangoutCoveLandmark(place, animBag) {
    const group = new THREE.Group();
    const deckMat = new THREE.MeshStandardMaterial({ color: 0xa47148, roughness: 0.84, flatShading: true });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9, flatShading: true });

    // Cozy timber coastal pier deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.26, 3.5), deckMat);
    deck.position.y = 0.04;
    deck.receiveShadow = true;
    group.add(deck);

    const stilts = [[-2.1, -1.4], [2.1, -1.4], [-2.1, 1.4], [2.1, 1.4]];
    for (let i = 0; i < stilts.length; i += 1) {
        const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 4.6, 6), postMat);
        stilt.position.set(stilts[i][0], -2.2, stilts[i][1]);
        group.add(stilt);
        // String light corner poles
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.25, 5), postMat);
        pole.position.set(stilts[i][0], 1.22, stilts[i][1]);
        group.add(pole);
    }

    // Draped warm string-light bulbs (InstancedMesh)
    const bulbPositions = [
        [-1.4, 2.15, -1.4], [-0.45, 2.02, -1.4], [0.45, 2.02, -1.4], [1.4, 2.15, -1.4],
        [-1.4, 2.15, 1.4], [-0.45, 2.02, 1.4], [0.45, 2.02, 1.4], [1.4, 2.15, 1.4],
        [-2.1, 2.08, 0], [2.1, 2.08, 0]
    ];
    const bulbInst = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.11, 7, 7),
        new THREE.MeshBasicMaterial({ color: 0xfef08a }),
        bulbPositions.length
    );
    const dummy = new THREE.Object3D();
    bulbPositions.forEach(([bx, by, bz], idx) => {
        dummy.position.set(bx, by, bz);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bulbInst.setMatrixAt(idx, dummy.matrix);
    });
    bulbInst.instanceMatrix.needsUpdate = true;
    group.add(bulbInst);

    // Acoustic guitar & lounge stools
    const guitarBody = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55, flatShading: true })
    );
    guitarBody.scale.set(0.85, 1.15, 0.42);
    guitarBody.position.set(-0.75, 0.55, -0.35);
    const guitarNeck = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.06), postMat);
    guitarNeck.position.set(-0.75, 1.08, -0.35);
    const stoolMat = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.7, flatShading: true });
    const stool1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.45, 8), stoolMat);
    stool1.position.set(0.45, 0.38, -0.2);
    const stool2 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.45, 8), stoolMat);
    stool2.position.set(1.15, 0.38, 0.45);
    group.add(guitarBody, guitarNeck, stool1, stool2);

    // Gently bobbing cove rowboat
    const boat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.35, 1.65, 6),
        new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.72, flatShading: true })
    );
    boat.rotation.z = Math.PI / 2;
    boat.scale.set(0.5, 1, 0.78);
    boat.position.set(-0.4, -0.68, 2.55);
    group.add(boat);
    animBag.coveBoat = boat;

    addInvisibleHitCollider(group, 3.0, 3.6);
    const sign = createLandmarkSignSprite(place.icon, place.name, place.accentColor, place.status);
    sign.position.set(0, 3.75, 0);
    group.add(sign);
    return group;
}

function buildMinistryHarborLandmark(place, mirrorData, animBag) {
    const group = new THREE.Group();
    const mins = (mirrorData && mirrorData.ministries) || {};
    const svc = (mirrorData && mirrorData.serviceRoles) || {};

    // Harbor Stone & Timber Wharf Deck
    const wharf = new THREE.Mesh(
        new THREE.CylinderGeometry(3.25, 3.45, 0.26, 16),
        new THREE.MeshStandardMaterial({ color: 0x9c826b, roughness: 0.86, flatShading: true })
    );
    wharf.position.y = 0.12;
    wharf.receiveShadow = true;
    group.add(wharf);

    // Central Harbor Pavilion Booth (always welcoming even when member has no ministry yet)
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.88, flatShading: true });
    const boothCols = [[-0.85, -0.65], [0.85, -0.65], [-0.85, 0.65], [0.85, 0.65]];
    for (let i = 0; i < boothCols.length; i += 1) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.05, 6), postMat);
        col.position.set(boothCols[i][0], 1.15, boothCols[i][1]);
        group.add(col);
    }
    const awning = new THREE.Mesh(
        new THREE.ConeGeometry(1.45, 0.82, 4),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.6, flatShading: true })
    );
    awning.rotation.y = Math.PI / 4;
    awning.position.set(0, 2.52, 0);
    const anchorCrest = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x0284c7, emissiveIntensity: 1.25 })
    );
    anchorCrest.position.set(0, 3.12, 0);
    group.add(awning, anchorCrest);

    // 3D Role/Committee Visual Accessories (Hospitality Arch, Food Table, Worship Stage, Tech Rig, etc.)
    const { group: accGroup, animatedBanners } = buildCommitteeAccessoriesGroup(svc, mins);
    accGroup.position.y = 0.22;
    group.add(accGroup);
    for (let i = 0; i < animatedBanners.length; i += 1) {
        animBag.banners.push(animatedBanners[i]);
    }

    addInvisibleHitCollider(group, 3.4, 4.2);
    const sign = createLandmarkSignSprite(place.icon, place.name, place.accentColor, place.status);
    sign.position.set(0, 4.45, 0);
    group.add(sign);
    return group;
}

function buildOutreachLighthouseLandmark(place, mirrorData, animBag) {
    const group = new THREE.Group();
    const att = (mirrorData && mirrorData.attendance) || {};
    const ext = (mirrorData && mirrorData.externalActivities) || {};
    const isLit = (Number(att.outreachCount) || 0) > 0 || (Number(ext.totalCount) || 0) > 0;

    // Striped Red & Cream Low-Poly Coastal Lighthouse Tower
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfaf8f5, roughness: 0.72, flatShading: true });
    const coralMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.6, flatShading: true });

    const baseTier = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.28, 1.65, 10), creamMat);
    baseTier.position.y = 0.85;
    baseTier.castShadow = true;
    const midStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.95, 1.35, 10), coralMat);
    midStripe.position.y = 2.35;
    midStripe.castShadow = true;
    const topTier = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.78, 1.2, 10), creamMat);
    topTier.position.y = 3.62;
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.82, 0.24, 10), coralMat);
    gallery.position.y = 4.3;
    const roofCap = new THREE.Mesh(new THREE.ConeGeometry(0.84, 0.92, 10), coralMat);
    roofCap.position.y = 5.65;

    const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        new THREE.MeshStandardMaterial({
            color: 0xfef3c7,
            emissive: isLit ? 0x38bdf8 : 0xf59e0b,
            emissiveIntensity: isLit ? 2.1 : 0.75,
            roughness: 0.15
        })
    );
    crystal.position.y = 4.86;
    group.add(baseTier, midStripe, topTier, gallery, roofCap, crystal);
    animBag.lighthouseCrystal = crystal;

    // Twin Sweeping Ocean Light Beams
    const beamPivot = new THREE.Group();
    beamPivot.position.y = 4.86;
    const beamLen = isLit ? 12.5 : 5.2;
    const beamRad = isLit ? 2.1 : 0.95;
    const beamMat = new THREE.MeshBasicMaterial({
        color: isLit ? 0x7dd3fc : 0xfef3c7,
        transparent: true,
        opacity: isLit ? 0.26 : 0.09,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    const beam1 = new THREE.Mesh(new THREE.ConeGeometry(beamRad, beamLen, 12, 1, true), beamMat);
    beam1.rotation.z = Math.PI / 2;
    beam1.position.x = beamLen * 0.5;
    const beam2 = new THREE.Mesh(new THREE.ConeGeometry(beamRad, beamLen, 12, 1, true), beamMat);
    beam2.rotation.z = -Math.PI / 2;
    beam2.position.x = -beamLen * 0.5;
    beamPivot.add(beam1, beam2);
    if (isLit) {
        const lhLight = new THREE.PointLight(0x7dd3fc, 2.2, 12);
        beamPivot.add(lhLight);
    }
    group.add(beamPivot);
    animBag.lighthouseBeamPivot = beamPivot;

    addInvisibleHitCollider(group, 2.8, 6.2);
    const sign = createLandmarkSignSprite(place.icon, place.name, place.accentColor, place.status);
    sign.position.set(0, 6.75, 0);
    group.add(sign);
    return group;
}

function buildCustomPavilionLandmark(place, animBag) {
    const group = new THREE.Group();
    const accentInt = parseHexToInt(place.accentColor, 0xea580c);

    // Octagonal stone plinth
    const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(2.15, 2.4, 0.34, 8),
        new THREE.MeshStandardMaterial({ color: 0xe7dfd5, roughness: 0.85, flatShading: true })
    );
    plinth.position.y = 0.17;
    plinth.receiveShadow = true;
    group.add(plinth);

    // 4 Timber Corner Pillars
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.86, flatShading: true });
    const offsets = [[-1.15, -1.15], [1.15, -1.15], [-1.15, 1.15], [1.15, 1.15]];
    for (let i = 0; i < offsets.length; i += 1) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.2, 6), pillarMat);
        p.position.set(offsets[i][0], 1.38, offsets[i][1]);
        p.castShadow = true;
        group.add(p);
    }

    // Accented Peaked Pavilion Canopy
    const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(2.25, 1.25, 8),
        new THREE.MeshStandardMaterial({
            color: accentInt,
            emissive: accentInt,
            emissiveIntensity: 0.24,
            roughness: 0.52,
            flatShading: true
        })
    );
    canopy.position.y = 3.05;
    canopy.castShadow = true;
    group.add(canopy);

    // Floating Radiant Finial Crystal
    const finial = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({
            color: 0xfff7ed,
            emissive: accentInt,
            emissiveIntensity: 1.45,
            roughness: 0.2
        })
    );
    finial.position.y = 4.05;
    group.add(finial);
    animBag.customFinials.push({ mesh: finial, baseY: 4.05, phase: (Number(place.id) || 1) * 0.9 });

    // Warm Center Brazier
    const brazier = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xea580c, emissiveIntensity: 1.4 })
    );
    brazier.position.y = 0.72;
    group.add(brazier);

    addInvisibleHitCollider(group, 2.75, 4.4);
    const sign = createLandmarkSignSprite(place.icon, place.name, place.accentColor, place.status);
    sign.position.set(0, 5.05, 0);
    group.add(sign);
    return group;
}

// ============================================================================
// Sync Dynamic Landmarks & Meadow Lushness to World
// ============================================================================
export function syncArchipelagoLandmarks(worldCtx, {
    places = [],
    mirrorData = null,
    unlockedRelics = [],
    treeStage = 1
} = {}) {
    if (!worldCtx || !worldCtx.landmarkMountGroup) return;

    // Cleanly dispose previous landmark & lushness meshes
    while (worldCtx.landmarkMountGroup.children.length > 0) {
        const child = worldCtx.landmarkMountGroup.children[0];
        worldCtx.landmarkMountGroup.remove(child);
        disposeObjectTree(child);
    }
    while (worldCtx.lushnessMountGroup.children.length > 0) {
        const child = worldCtx.lushnessMountGroup.children[0];
        worldCtx.lushnessMountGroup.remove(child);
        disposeObjectTree(child);
    }

    worldCtx.interactables = [];
    worldCtx.landmarkGroupsBySlug.clear();
    worldCtx.selectionRingsBySlug.clear();
    worldCtx.anim = {
        homeCrown: null,
        alphaDayBeams: null,
        alphaDayHalo: null,
        pennantFlag: null,
        hearthFlame: null,
        hearthLight: null,
        coveBoat: null,
        lighthouseBeamPivot: null,
        lighthouseCrystal: null,
        banners: [],
        customFinials: []
    };

    const att = (mirrorData && mirrorData.attendance) || {};
    const lushTier = Math.max(1, Math.min(5, Number(att.lushnessTier) || 1));

    // 1. Attendance Lushness Wildflowers across Expanded Island (InstancedMesh)
    const flowerCounts = [16, 32, 52, 72, 92];
    const flowerCount = flowerCounts[lushTier - 1] || 16;
    const flowerGeo = new THREE.DodecahedronGeometry(0.16, 0);
    const flowerMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfdba74,
        emissiveIntensity: 0.26 + lushTier * 0.08,
        roughness: 0.5,
        flatShading: true
    });
    const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
    const fPalette = [0xfef08a, 0xfdba74, 0xf9a8d4, 0x93c5fd, 0xfed7aa];
    const fDummy = new THREE.Object3D();
    const fColor = new THREE.Color();
    const fRng = seededRng(16722);
    for (let i = 0; i < flowerCount; i += 1) {
        const ang = fRng() * Math.PI * 2;
        const dist = 3.8 + fRng() * 11.4;
        fDummy.position.set(Math.cos(ang) * dist, 0.62, Math.sin(ang) * dist);
        const sc = 0.72 + fRng() * 0.65;
        fDummy.scale.set(sc, sc * 0.85, sc);
        fDummy.rotation.set(fRng(), fRng() * Math.PI, fRng());
        fDummy.updateMatrix();
        flowerInst.setMatrixAt(i, fDummy.matrix);
        fColor.setHex(fPalette[i % fPalette.length]);
        flowerInst.setColorAt(i, fColor);
    }
    flowerInst.instanceMatrix.needsUpdate = true;
    if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
    worldCtx.lushnessMountGroup.add(flowerInst);

    if (worldCtx.lanternMat) {
        worldCtx.lanternMat.emissiveIntensity = 1.35 + lushTier * 0.2;
    }

    // 2. Build Each Active Place Landmark
    const activePlaces = Array.isArray(places) && places.length > 0
        ? places.filter((p) => p && p.isActive !== false && p.is_active !== 0)
        : DEFAULT_ARCHIPELAGO_PLACES;

    const relicList = Array.isArray(unlockedRelics) ? unlockedRelics : [];
    const relicKeys = new Set(relicList.map((r) => String(typeof r === 'string' ? r : (r && r.relicKey) || '')));
    const alphaDayUnlocked = relicKeys.has('wind_sail_spire')
        || relicKeys.has('overflowing_spring')
        || activePlaces.some((p) => p.districtType === 'alpha_day' && (p.status === 'active' || p.status === 'thriving'));

    for (let i = 0; i < activePlaces.length; i += 1) {
        const place = activePlaces[i];
        const dtype = String(place.districtType || place.district_type || 'custom').toLowerCase();
        const mapX = Number.isFinite(Number(place.mapX !== undefined ? place.mapX : place.map_x))
            ? Number(place.mapX !== undefined ? place.mapX : place.map_x)
            : 0;
        const mapZ = Number.isFinite(Number(place.mapZ !== undefined ? place.mapZ : place.map_z))
            ? Number(place.mapZ !== undefined ? place.mapZ : place.map_z)
            : 0;

        let landmarkGroup;
        if (dtype === 'home') {
            landmarkGroup = buildHomeMilestoneLandmark(place, mirrorData, treeStage, worldCtx.anim);
        } else if (dtype === 'alpha_pier') {
            landmarkGroup = buildAlphaPierLandmark(place, relicList.length);
        } else if (dtype === 'alpha_day') {
            landmarkGroup = buildAlphaDayAmphitheaterLandmark(place, alphaDayUnlocked, worldCtx.anim);
        } else if (dtype === 'gig_plaza') {
            landmarkGroup = buildSaturdayGigPlazaLandmark(place, mirrorData, worldCtx.anim);
        } else if (dtype === 'fire_circle') {
            landmarkGroup = buildFireCircleRidgeLandmark(place, mirrorData, worldCtx.anim);
        } else if (dtype === 'hangout_cove') {
            landmarkGroup = buildHangoutCoveLandmark(place, worldCtx.anim);
        } else if (dtype === 'ministry_harbor') {
            landmarkGroup = buildMinistryHarborLandmark(place, mirrorData, worldCtx.anim);
        } else if (dtype === 'outreach_lighthouse') {
            landmarkGroup = buildOutreachLighthouseLandmark(place, mirrorData, worldCtx.anim);
        } else {
            landmarkGroup = buildCustomPavilionLandmark(place, worldCtx.anim);
        }

        const baseY = dtype === 'home' ? 0.55 : (dtype === 'alpha_day' || dtype === 'fire_circle' ? 0.68 : 0.48);
        landmarkGroup.position.set(mapX, baseY, mapZ);
        landmarkGroup.userData.placeSlug = String(place.slug || `place_${i}`);
        landmarkGroup.userData.placeData = place;

        const haloRadius = dtype === 'home' ? 4.35 : 3.25;
        const selRing = addSelectionHaloRing(landmarkGroup, haloRadius, place.accentColor, place.status);
        worldCtx.selectionRingsBySlug.set(landmarkGroup.userData.placeSlug, selRing);

        worldCtx.landmarkMountGroup.add(landmarkGroup);
        worldCtx.interactables.push(landmarkGroup);
        worldCtx.landmarkGroupsBySlug.set(landmarkGroup.userData.placeSlug, landmarkGroup);
    }
}

// ============================================================================
// Per-Frame 60 FPS Animation Update
// ============================================================================
export function updateArchipelagoWorld(worldCtx, dt, t, activePlaceSlug = null) {
    if (!worldCtx) return;

    // Animated water ripple rings
    for (let i = 0; i < worldCtx.waterRings.length; i += 1) {
        const item = worldCtx.waterRings[i];
        const wave = 1 + Math.sin(t * 1.15 + item.phase) * 0.035;
        item.mesh.scale.set(wave, wave, 1);
    }

    // Orbiting fireflies / embers
    const posAttr = worldCtx.emberPoints.geometry.attributes.position;
    for (let i = 0; i < worldCtx.emberMeta.length; i += 1) {
        const m = worldCtx.emberMeta[i];
        m.angle += m.speed * dt;
        const y = ((m.baseY + t * 0.42) % 7.8) + 0.7;
        posAttr.setXYZ(
            i,
            Math.cos(m.angle) * m.radius,
            y + Math.sin(t * 2 + m.bobPhase) * 0.18,
            Math.sin(m.angle) * m.radius
        );
    }
    posAttr.needsUpdate = true;

    const anim = worldCtx.anim || {};
    if (anim.homeCrown) {
        anim.homeCrown.rotation.y += dt * 0.35;
    }
    if (anim.alphaDayHalo) {
        anim.alphaDayHalo.position.y = 2.35 + Math.sin(t * 1.8) * 0.22;
        anim.alphaDayHalo.rotation.z += dt * 0.5;
    }
    if (anim.pennantFlag) {
        anim.pennantFlag.rotation.y = Math.sin(t * 2.8) * 0.22;
    }
    if (anim.hearthFlame) {
        const hf = 0.92 + Math.sin(t * 8.4) * 0.15;
        anim.hearthFlame.scale.set(1, hf, 1);
    }
    if (anim.hearthLight) {
        anim.hearthLight.intensity = 2.0 + Math.sin(t * 6.5) * 0.38;
    }
    if (anim.coveBoat) {
        anim.coveBoat.position.y = -0.68 + Math.sin(t * 1.9) * 0.09;
        anim.coveBoat.rotation.x = Math.sin(t * 1.3) * 0.06;
    }
    if (anim.lighthouseBeamPivot) {
        anim.lighthouseBeamPivot.rotation.y += dt * 0.52;
    }
    if (anim.lighthouseCrystal) {
        anim.lighthouseCrystal.rotation.y += dt * 1.5;
    }
    if (Array.isArray(anim.banners)) {
        for (let i = 0; i < anim.banners.length; i += 1) {
            const b = anim.banners[i];
            b.mesh.rotation.y = Math.sin(t * 2.3 + b.phase) * 0.18;
        }
    }
    if (Array.isArray(anim.customFinials)) {
        for (let i = 0; i < anim.customFinials.length; i += 1) {
            const f = anim.customFinials[i];
            f.mesh.rotation.y += dt * 1.35;
            f.mesh.position.y = f.baseY + Math.sin(t * 2.2 + f.phase) * 0.18;
        }
    }

    // Subtle selection pulse on the active district halo
    for (const [slug, ring] of worldCtx.selectionRingsBySlug.entries()) {
        if (activePlaceSlug && slug === activePlaceSlug) {
            const pulse = 1.05 + Math.sin(t * 4.2) * 0.08;
            ring.scale.set(pulse, pulse, 1);
            ring.material.opacity = 0.78;
        } else {
            ring.scale.set(1, 1, 1);
        }
    }
}

// ============================================================================
// Raycaster Landmark Picking (Clean Tap Detection)
// ============================================================================
export function pickArchipelagoLandmark(raycaster, ndc, camera, worldCtx) {
    if (!raycaster || !camera || !worldCtx || !Array.isArray(worldCtx.interactables) || worldCtx.interactables.length === 0) {
        return null;
    }
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(worldCtx.interactables, true);
    for (let i = 0; i < hits.length; i += 1) {
        let cur = hits[i].object;
        while (cur) {
            if (cur.userData && cur.userData.placeSlug) {
                return {
                    slug: cur.userData.placeSlug,
                    place: cur.userData.placeData || null,
                    group: cur
                };
            }
            cur = cur.parent;
        }
    }
    return null;
}

// ============================================================================
// Open-Map Camera Fly-To & Clamped Orbit / Zoom Controller
// ============================================================================
export const CAMERA_MIN_RADIUS = 10.5;
export const CAMERA_MAX_RADIUS = 48.0;

export function flyCameraToPlace(orbitState, place = null, { isOverview = false, viewportWidth = 1024 } = {}) {
    if (!orbitState) return;
    const isNarrow = Number(viewportWidth) < 620;

    if (isOverview || !place) {
        orbitState.targetLookX = 0;
        orbitState.targetLookY = 1.6;
        orbitState.targetLookZ = 0;
        orbitState.targetRadius = isNarrow ? 39.5 : 32.5;
        orbitState.targetElevation = isNarrow ? 0.56 : 0.48;
        orbitState.focusSlug = null;
        return;
    }

    const px = Number.isFinite(Number(place.mapX !== undefined ? place.mapX : place.map_x))
        ? Number(place.mapX !== undefined ? place.mapX : place.map_x)
        : 0;
    const pz = Number.isFinite(Number(place.mapZ !== undefined ? place.mapZ : place.map_z))
        ? Number(place.mapZ !== undefined ? place.mapZ : place.map_z)
        : 0;

    orbitState.targetLookX = px;
    orbitState.targetLookY = 1.75;
    orbitState.targetLookZ = pz;
    orbitState.targetRadius = isNarrow ? 16.5 : 13.8;
    orbitState.targetElevation = 0.42;
    orbitState.focusSlug = String(place.slug || '');

    // Face the landmark from outside the island looking gently inward
    if (Math.hypot(px, pz) > 1.0) {
        const outwardAzimuth = Math.atan2(px, pz);
        // Normalize shortest angular delta so camera never spins 300+ deg unnecessarily
        let delta = outwardAzimuth - orbitState.targetAzimuth;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        orbitState.targetAzimuth += delta;
    }
}

export function updateArchipelagoCamera(camera, orbitState, dt) {
    if (!camera || !orbitState) return;

    if (!orbitState.dragging && !orbitState.focusSlug) {
        orbitState.targetAzimuth += dt * 0.055; // serene idle archipelago drift in overview
    }

    orbitState.targetRadius = Math.max(
        CAMERA_MIN_RADIUS,
        Math.min(CAMERA_MAX_RADIUS, Number(orbitState.targetRadius) || 32.5)
    );
    orbitState.targetElevation = Math.max(
        0.18,
        Math.min(1.16, Number(orbitState.targetElevation) || 0.48)
    );

    const lerp = dt > 0 ? 1 - Math.exp(-dt * 6.8) : 1;
    orbitState.azimuth += (orbitState.targetAzimuth - orbitState.azimuth) * lerp;
    orbitState.elevation += (orbitState.targetElevation - orbitState.elevation) * lerp;
    orbitState.radius += (orbitState.targetRadius - orbitState.radius) * lerp;
    orbitState.lookX += (orbitState.targetLookX - orbitState.lookX) * lerp;
    orbitState.lookY += (orbitState.targetLookY - orbitState.lookY) * lerp;
    orbitState.lookZ += (orbitState.targetLookZ - orbitState.lookZ) * lerp;

    const r = orbitState.radius;
    const el = orbitState.elevation;
    const az = orbitState.azimuth;
    camera.position.set(
        orbitState.lookX + Math.sin(az) * Math.cos(el) * r,
        orbitState.lookY + Math.sin(el) * r + 1.2,
        orbitState.lookZ + Math.cos(az) * Math.cos(el) * r
    );
    camera.lookAt(orbitState.lookX, orbitState.lookY, orbitState.lookZ);
}
