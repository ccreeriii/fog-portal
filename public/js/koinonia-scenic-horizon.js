/* ==========================================================================
   FOG Portal v185 — Koinonia Reusable Scenic Horizon & Living Ocean Template
   public/js/koinonia-scenic-horizon.js

   Lightweight zero-dependency ES module (also attaching
   window.KoinoniaScenicHorizon) built on vendored Three.js
   (/vendor/three/three.module.min.js).

   Shared by BOTH the Main Koinonia Island AND Alpha Youth Session
   Mini-Islands so every 3D world feels framed by a living, vibrant horizon:
   - Real Animated Rolling-Wave Ocean Surface (subdivided low-poly PlaneGeometry
     with deterministic sampleOceanWaveHeight(x, z, elapsed, opts), turquoise-to-
     cerulean coastal vertex color gradient shifting to moonlit indigo in Starry
     Rest Mode — ZERO concentric circle RingGeometry lines!)
   - Organic Scattered Shoreline Foam Clusters (single InstancedMesh of soft
     irregular low-poly surf puffs bobbing & breathing naturally along the coast)
   - Swimming & Leaping Coastal Fish Schools (single InstancedMesh of stylized
     low-poly fish cruising curved coastal arcs with banking, tail wiggle,
     parabolic leaps above the waves, and pooled sunlit splash droplet bursts)
   - Rocking Wooden Sailboats (curved timber hull, mast, billowing warm cream/
     terracotta sails & bow lantern glowing softly in twilight / Starry Rest
     Mode, riding authentic wave-synced bob, pitch & roll)
   - Static distant low-poly mountain silhouette ring (InstancedMesh, strictly
     outside walkable bounds) & drifting multi-puff cloud ring (InstancedMesh)
   - Layered golden-hour sunset sky dome & Starry Rest Mode twilight sky + stars
   - Eco Graphics friendly (lighter subdivisions/fish/boat counts), zero per-frame
     object allocations, and full GPU dispose() cleanup.
   ========================================================================== */

import * as DEFAULT_THREE from '/vendor/three/three.module.min.js';

function createSeededRng(seed = 185001) {
    let s = (Number(seed) || 185001) >>> 0;
    return function nextRand() {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Deterministic, continuous, zero-allocation wave-height sampler combining
 * 3 layered directional sine/cosine swells. Shared across the rolling ocean
 * surface, organic shore foam, leaping fish splashes, rocking sailboats, and
 * future wave-riding water experiences.
 *
 * @param {number} x - World X coordinate
 * @param {number} z - World Z coordinate
 * @param {number} elapsed - Elapsed time in seconds
 * @param {object} [opts] - Optional amplitude/frequency/speed overrides
 * @returns {number} Vertical wave displacement around oceanY
 */
export function sampleOceanWaveHeight(x = 0, z = 0, elapsed = 0, opts = null) {
    const px = Number(x) || 0;
    const pz = Number(z) || 0;
    const t = Number(elapsed) || 0;
    const amp = (opts && Number.isFinite(Number(opts.amplitude))) ? Number(opts.amplitude) : 0.36;
    const freq = (opts && Number.isFinite(Number(opts.frequency))) ? Number(opts.frequency) : 0.056;
    const speed = (opts && Number.isFinite(Number(opts.speed))) ? Number(opts.speed) : 1.08;
    const waveScale = (opts && Number.isFinite(Number(opts.waveScale))) ? Number(opts.waveScale) : 1.0;

    const w1 = Math.sin(px * freq + pz * (freq * 0.64) + t * speed);
    const w2 = Math.cos(px * (-freq * 0.72) + pz * (freq * 1.15) - t * (speed * 0.84)) * 0.56;
    const w3 = Math.sin((px - pz) * (freq * 1.62) + t * (speed * 1.38)) * 0.26;
    return (w1 + w2 + w3) * (amp / 1.82) * waveScale;
}

function buildLayeredSkyDome(T, radius, palette, segW, segH) {
    const geom = new T.SphereGeometry(radius, segW, segH);
    const pos = geom.attributes && geom.attributes.position;
    if (pos && typeof pos.count === 'number' && typeof T.BufferAttribute === 'function') {
        const count = pos.count;
        const colors = new Float32Array(count * 3);
        const cZenith = new T.Color(palette.zenith);
        const cUpper = new T.Color(palette.upper);
        const cMid = new T.Color(palette.mid);
        const cHorizon = new T.Color(palette.horizon);
        const cBelow = new T.Color(palette.below);
        const tmp = new T.Color();

        for (let i = 0; i < count; i += 1) {
            const y = (typeof pos.getY === 'function' ? pos.getY(i) : (pos.array ? pos.array[i * 3 + 1] : 0)) / Math.max(1, radius);
            if (y >= 0.42) {
                const u = Math.min(1, (y - 0.42) / 0.58);
                tmp.copy(cUpper).lerp(cZenith, u);
            } else if (y >= 0.14) {
                const u = (y - 0.14) / 0.28;
                tmp.copy(cMid).lerp(cUpper, u);
            } else if (y >= -0.04) {
                const u = (y + 0.04) / 0.18;
                tmp.copy(cHorizon).lerp(cMid, u);
            } else {
                const u = Math.min(1, (-0.04 - y) / 0.4);
                tmp.copy(cHorizon).lerp(cBelow, u);
            }
            colors[i * 3] = tmp.r;
            colors[i * 3 + 1] = tmp.g;
            colors[i * 3 + 2] = tmp.b;
        }
        geom.setAttribute('color', new T.BufferAttribute(colors, 3));
    }

    const mat = new T.MeshBasicMaterial({
        vertexColors: true,
        side: T.BackSide,
        depthWrite: false,
        fog: false
    });
    const mesh = new T.Mesh(geom, mat);
    mesh.renderOrder = -20;
    return mesh;
}

/**
 * Build a subdivided horizontal XZ ocean plane geometry with vertex colors
 * (turquoise coastal shallows -> cerulean -> deep sea blue, plus precomputed
 * Starry Rest Mode moonlit indigo palette). Works in real Three.js and minimal
 * Node VM test mocks.
 */
function buildSubdividedOceanGeometry(T, oceanRadius, segs, islandRadius, initialRestMode) {
    const size = oceanRadius * 2;
    let geo = null;

    if (typeof T.PlaneGeometry === 'function') {
        geo = new T.PlaneGeometry(size, size, segs, segs);
        if (typeof geo.rotateX === 'function') {
            geo.rotateX(-Math.PI / 2);
        } else if (geo.attributes && geo.attributes.position && geo.attributes.position.array) {
            const arr = geo.attributes.position.array;
            const cnt = geo.attributes.position.count || Math.floor(arr.length / 3);
            for (let i = 0; i < cnt; i += 1) {
                const oldY = arr[i * 3 + 1];
                const oldZ = arr[i * 3 + 2];
                arr[i * 3 + 1] = oldZ;
                arr[i * 3 + 2] = -oldY;
            }
        }
    } else {
        // Fallback subdivided grid on BufferGeometry for legacy mock harnesses
        geo = new T.BufferGeometry();
        const rowLen = segs + 1;
        const vertCount = rowLen * rowLen;
        const positions = new Float32Array(vertCount * 3);
        const half = size * 0.5;
        let ptr = 0;
        for (let iz = 0; iz <= segs; iz += 1) {
            const wz = -half + (iz / segs) * size;
            for (let ix = 0; ix <= segs; ix += 1) {
                const wx = -half + (ix / segs) * size;
                positions[ptr] = wx;
                positions[ptr + 1] = 0;
                positions[ptr + 2] = wz;
                ptr += 3;
            }
        }
        if (typeof geo.setAttribute === 'function' && typeof T.BufferAttribute === 'function') {
            geo.setAttribute('position', new T.BufferAttribute(positions, 3));
        }
        if (typeof geo.setIndex === 'function') {
            const indices = [];
            for (let iz = 0; iz < segs; iz += 1) {
                for (let ix = 0; ix < segs; ix += 1) {
                    const a = iz * rowLen + ix;
                    const b = a + 1;
                    const c = a + rowLen;
                    const d = c + 1;
                    indices.push(a, c, b, b, c, d);
                }
            }
            geo.setIndex(indices);
        }
    }

    const posAttr = geo.attributes && geo.attributes.position;
    const posArr = posAttr && posAttr.array ? posAttr.array : new Float32Array(0);
    const vCount = posAttr ? (posAttr.count || Math.floor(posArr.length / 3)) : 0;
    const baseXZ = new Float32Array(vCount * 2);
    const dayColors = new Float32Array(vCount * 3);
    const restColors = new Float32Array(vCount * 3);
    const activeColors = new Float32Array(vCount * 3);

    // v238 Crisp Shallow-to-Deep Coastal Bay Gradient:
    // luminous shallow turquoise (#6CE5DC -> #48D6D2) hugging beach ->
    // rich mid-lagoon teal (#169AB8) -> deep coastal azure (#0C5F87) farther out
    const dayShore = [0.424, 0.898, 0.863];
    const dayShallow = [0.282, 0.839, 0.824];
    const dayMid = [0.086, 0.604, 0.722];
    const dayDeep = [0.047, 0.373, 0.529];

    // Starry Rest Mode gradient: moonlit silver-teal -> indigo -> midnight ocean
    const restShallow = [0.16, 0.33, 0.52];
    const restMid = [0.08, 0.16, 0.32];
    const restDeep = [0.04, 0.07, 0.16];

    const shoreBand = islandRadius + 10;
    const shallowBand = islandRadius + 30;
    const deepBand = islandRadius + 115;

    for (let i = 0; i < vCount; i += 1) {
        const vx = posArr[i * 3] || 0;
        const vz = posArr[i * 3 + 2] || 0;
        baseXZ[i * 2] = vx;
        baseXZ[i * 2 + 1] = vz;

        const dist = Math.hypot(vx, vz);
        let rD, gD, bD, rR, gR, bR;
        if (dist <= shoreBand) {
            const u = Math.max(0, Math.min(1, (dist - islandRadius * 0.75) / Math.max(6, shoreBand - islandRadius * 0.75)));
            rD = dayShore[0] + (dayShallow[0] - dayShore[0]) * u;
            gD = dayShore[1] + (dayShallow[1] - dayShore[1]) * u;
            bD = dayShore[2] + (dayShallow[2] - dayShore[2]) * u;

            rR = restShallow[0];
            gR = restShallow[1];
            bR = restShallow[2];
        } else if (dist <= shallowBand) {
            const u = Math.max(0, Math.min(1, (dist - shoreBand) / Math.max(8, shallowBand - shoreBand)));
            rD = dayShallow[0] + (dayMid[0] - dayShallow[0]) * u;
            gD = dayShallow[1] + (dayMid[1] - dayShallow[1]) * u;
            bD = dayShallow[2] + (dayMid[2] - dayShallow[2]) * u;

            rR = restShallow[0] + (restMid[0] - restShallow[0]) * u * 0.7;
            gR = restShallow[1] + (restMid[1] - restShallow[1]) * u * 0.7;
            bR = restShallow[2] + (restMid[2] - restShallow[2]) * u * 0.7;
        } else {
            const u = Math.max(0, Math.min(1, (dist - shallowBand) / Math.max(20, deepBand - shallowBand)));
            rD = dayMid[0] + (dayDeep[0] - dayMid[0]) * u;
            gD = dayMid[1] + (dayDeep[1] - dayMid[1]) * u;
            bD = dayMid[2] + (dayDeep[2] - dayMid[2]) * u;

            rR = restMid[0] + (restDeep[0] - restMid[0]) * u;
            gR = restMid[1] + (restDeep[1] - restMid[1]) * u;
            bR = restMid[2] + (restDeep[2] - restMid[2]) * u;
        }

        dayColors[i * 3] = rD;
        dayColors[i * 3 + 1] = gD;
        dayColors[i * 3 + 2] = bD;
        restColors[i * 3] = rR;
        restColors[i * 3 + 1] = gR;
        restColors[i * 3 + 2] = bR;

        if (initialRestMode) {
            activeColors[i * 3] = rR;
            activeColors[i * 3 + 1] = gR;
            activeColors[i * 3 + 2] = bR;
        } else {
            activeColors[i * 3] = rD;
            activeColors[i * 3 + 1] = gD;
            activeColors[i * 3 + 2] = bD;
        }
    }

    let colorAttr = null;
    if (typeof geo.setAttribute === 'function' && typeof T.BufferAttribute === 'function' && vCount > 0) {
        colorAttr = new T.BufferAttribute(activeColors, 3);
        geo.setAttribute('color', colorAttr);
    }

    if (typeof geo.computeVertexNormals === 'function') {
        geo.computeVertexNormals();
    }

    return { geo, posAttr, posArr, vCount, baseXZ, dayColors, restColors, colorAttr };
}

/**
 * Build a stylized low-poly fish geometry (tapered diamond body + flared tail fin)
 * pointing forward along +Z so heading rotation aligns naturally.
 */
function buildLowPolyFishGeometry(T) {
    const geo = new T.BufferGeometry();
    // Nose (0, 0, 0.56), Mid top/bottom/sides, Tail pinch (0, 0, -0.34), Tail fin flare (-0.64)
    const verts = new Float32Array([
        // Front-upper-right & front-upper-left
        0, 0, 0.56,   0.18, 0, 0.08,    0, 0.22, 0.05,
        0, 0, 0.56,   0, 0.22, 0.05,   -0.18, 0, 0.08,
        // Front-lower-right & front-lower-left
        0, 0, 0.56,   0, -0.17, 0.05,   0.18, 0, 0.08,
        0, 0, 0.56,  -0.18, 0, 0.08,    0, -0.17, 0.05,
        // Rear-upper-right & rear-upper-left
        0, 0, -0.36,  0, 0.22, 0.05,    0.18, 0, 0.08,
        0, 0, -0.36, -0.18, 0, 0.08,    0, 0.22, 0.05,
        // Rear-lower-right & rear-lower-left
        0, 0, -0.36,  0.18, 0, 0.08,    0, -0.17, 0.05,
        0, 0, -0.36,  0, -0.17, 0.05,  -0.18, 0, 0.08,
        // Flared double-sided tail fin
        0, 0, -0.32,  0.04, 0.26, -0.66,  0.04, -0.24, -0.66,
        0, 0, -0.32, -0.04, -0.24, -0.66, -0.04, 0.26, -0.66,
        // Small dorsal fin ridge
        0, 0.20, 0.12,  0, 0.35, -0.06,  0, 0.12, -0.20
    ]);
    if (typeof geo.setAttribute === 'function' && typeof T.BufferAttribute === 'function') {
        geo.setAttribute('position', new T.BufferAttribute(verts, 3));
    }
    if (typeof geo.computeVertexNormals === 'function') {
        geo.computeVertexNormals();
    }
    return geo;
}

/**
 * Build a stylized low-poly triangular billowing sail geometry (non-indexed)
 */
function buildBillowingSailGeometry(T, width, height, belly = 0.22) {
    const geo = new T.BufferGeometry();
    // Split into upper & lower triangles with gentle mid-belly curve for billowing look
    const midY = height * 0.44;
    const midZ = width * 0.42;
    const verts = new Float32Array([
        0, 0, 0,          0, height, 0,       belly, midY, midZ,
        0, 0, 0,          belly, midY, midZ,  0, 0.08, width,
        0, height, 0,     0, 0.08, width,     belly, midY, midZ
    ]);
    if (typeof geo.setAttribute === 'function' && typeof T.BufferAttribute === 'function') {
        geo.setAttribute('position', new T.BufferAttribute(verts, 3));
    }
    if (typeof geo.computeVertexNormals === 'function') {
        geo.computeVertexNormals();
    }
    return geo;
}

function buildWoodenSailboat(T, sharedMats, sailMat, lanternMat, scale = 1.0) {
    const boat = new T.Group();
    boat.name = 'ScenicWoodenSailboat';
    boat.userData.isScenicSailboat = true;

    // Curved low-poly timber hull (main body + pointed bow + keel trim)
    const hullMain = new T.Mesh(new T.BoxGeometry(1.38, 0.56, 2.75), sharedMats.hullWood);
    hullMain.position.set(0, 0.08, 0);
    boat.add(hullMain);

    const bowCone = new T.Mesh(new T.ConeGeometry(0.76, 1.32, 4), sharedMats.hullWood);
    bowCone.rotation.x = Math.PI / 2;
    bowCone.rotation.y = Math.PI / 4;
    bowCone.scale.set(0.95, 1.0, 0.52);
    bowCone.position.set(0, 0.10, 1.92);
    boat.add(bowCone);

    const gunwale = new T.Mesh(new T.BoxGeometry(1.48, 0.14, 2.84), sharedMats.hullTrim);
    gunwale.position.set(0, 0.36, 0);
    boat.add(gunwale);

    const deck = new T.Mesh(new T.BoxGeometry(1.22, 0.08, 2.52), sharedMats.deckWood);
    deck.position.set(0, 0.32, 0);
    boat.add(deck);

    // Timber mast & boom
    const mast = new T.Mesh(new T.CylinderGeometry(0.06, 0.085, 3.65, 6), sharedMats.hullTrim);
    mast.position.set(0, 2.08, 0.18);
    boat.add(mast);

    const boom = new T.Mesh(new T.CylinderGeometry(0.04, 0.045, 2.05, 6), sharedMats.hullTrim);
    boom.rotation.x = Math.PI / 2;
    boom.position.set(0, 0.92, -0.82);
    boat.add(boom);

    // Billowing main sail & front jib sail
    const mainSail = new T.Mesh(buildBillowingSailGeometry(T, -1.98, 2.85, 0.28), sailMat);
    mainSail.position.set(0, 0.92, 0.14);
    boat.add(mainSail);

    const jibSail = new T.Mesh(buildBillowingSailGeometry(T, 1.52, 2.35, 0.18), sharedMats.jibSail);
    jibSail.position.set(0, 0.78, 0.24);
    boat.add(jibSail);

    // Warm bow lantern (glows gently in twilight / Starry Rest Mode)
    const lanternPost = new T.Mesh(new T.CylinderGeometry(0.03, 0.035, 0.56, 5), sharedMats.hullTrim);
    lanternPost.position.set(0, 0.56, 1.72);
    boat.add(lanternPost);

    const bowLantern = new T.Mesh(new T.OctahedronGeometry(0.16, 0), lanternMat);
    bowLantern.name = 'SailboatBowLantern';
    bowLantern.position.set(0, 0.86, 1.72);
    boat.add(bowLantern);

    boat.scale.set(scale, scale, scale);
    return { group: boat, bowLantern };
}

function disposeTree(root) {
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
        const texKeys = ['map', 'alphaMap', 'emissiveMap', 'normalMap', 'roughnessMap'];
        for (let i = 0; i < texKeys.length; i += 1) {
            const tx = m[texKeys[i]];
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

/**
 * Build a reusable scenic living ocean + organic shore foam + swimming/leaping
 * fish schools + rocking wooden sailboats + distant mountains + drifting clouds +
 * layered sky backdrop for BOTH the Main Koinonia Island and Alpha Session
 * Mini-Islands.
 *
 * @param {object} threeRef - Three.js namespace (defaults to vendored module)
 * @param {object} scene - THREE.Scene to attach the backdrop group to (optional)
 * @param {object} opts - Configuration options
 * @returns {object} Horizon handle with update(elapsed, isRestMode), dispose(), meta
 */
export function buildScenicHorizonBackdrop(threeRef, scene, opts = {}) {
    const T = (threeRef && typeof threeRef.Group === 'function') ? threeRef : DEFAULT_THREE;
    const cfg = opts && typeof opts === 'object' ? opts : {};

    const ecoGraphics = Boolean(cfg.ecoGraphics);
    const isLiveBrowser = typeof window !== 'undefined' && window.location && /^https?:/.test(String(window.location.protocol || ''));
    function resolveHorizonTimePhase() {
        if (typeof cfg.timePhase === 'string' && cfg.timePhase) return cfg.timePhase;
        if (!isLiveBrowser || cfg.useRealTimeSky === false) return null;
        try {
            const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', hour: '2-digit', hour12: false }).formatToParts(new Date());
            const hPart = parts.find((p) => p.type === 'hour');
            const hr = hPart ? (Number(hPart.value) % 24) : 12;
            if (hr >= 5 && hr < 10) return 'morning';
            if (hr >= 10 && hr < 16) return 'day';
            if (hr >= 16 && hr < 19) return 'sunset';
            return 'night';
        } catch (_err) { return null; }
    }
    const activeTimePhase = resolveHorizonTimePhase();
    const initialRestMode = Boolean(cfg.isRestMode || activeTimePhase === 'night');
    const islandRadius = Math.max(4, Number(cfg.islandRadius) || 24.5);
    const oceanRadius = Math.max(islandRadius + 80, Number(cfg.oceanRadius) || 340);
    const oceanY = Number.isFinite(Number(cfg.oceanY)) ? Number(cfg.oceanY) : -1.35;
    const mountainMinRadius = Math.max(islandRadius + 40, Number(cfg.mountainMinRadius) || 135);
    const mountainMaxRadius = Math.max(mountainMinRadius + 25, Number(cfg.mountainMaxRadius) || 210);
    const cloudMinRadius = Math.max(islandRadius + 30, Number(cfg.cloudMinRadius) || 85);
    const cloudMaxRadius = Math.max(cloudMinRadius + 35, Number(cfg.cloudMaxRadius) || 185);
    const cloudMinY = Number.isFinite(Number(cfg.cloudMinY)) ? Number(cfg.cloudMinY) : 26;
    const cloudMaxY = Number.isFinite(Number(cfg.cloudMaxY)) ? Number(cfg.cloudMaxY) : 52;
    const includeSkyDome = cfg.includeSkyDome !== false;
    const skyRadius = Math.max(mountainMaxRadius + 55, Number(cfg.skyRadius) || 285);
    const rand = createSeededRng(cfg.seed || 185001);

    const group = new T.Group();
    group.name = 'KoinoniaScenicHorizon';
    group.userData.isScenicHorizon = true;

    const dummy = new T.Object3D();
    const tmpColor = new T.Color();

    // ---------------------------------------------------------------------
    // 1. Layered Golden-Hour Sky Dome & Starry Rest Mode Dome + Stars
    // ---------------------------------------------------------------------
    let goldenSkyDome = null;
    let starrySkyDome = null;
    let starField = null;
    let sunHalo = null;
    let moonHalo = null;

    if (includeSkyDome) {
        const skySegW = ecoGraphics ? 18 : 28;
        const skySegH = ecoGraphics ? 12 : 18;
        const customGolden = cfg.skyPalette && typeof cfg.skyPalette === 'object' ? cfg.skyPalette : null;
        goldenSkyDome = buildLayeredSkyDome(T, skyRadius, {
            zenith: (customGolden && Number.isFinite(customGolden.zenith)) ? customGolden.zenith : 0x1b2b59,
            upper: (customGolden && Number.isFinite(customGolden.upper)) ? customGolden.upper : 0x4b3d75,
            mid: (customGolden && Number.isFinite(customGolden.mid)) ? customGolden.mid : 0xd9734a,
            horizon: (customGolden && Number.isFinite(customGolden.horizon)) ? customGolden.horizon : 0xfad28e,
            below: (customGolden && Number.isFinite(customGolden.below)) ? customGolden.below : 0x193757
        }, skySegW, skySegH);
        goldenSkyDome.name = 'ScenicGoldenSkyDome';
        group.add(goldenSkyDome);

        starrySkyDome = buildLayeredSkyDome(T, skyRadius - 2, {
            zenith: 0x05091a,
            upper: 0x0f1c3f,
            mid: 0x1c2b59,
            horizon: 0x26396b,
            below: 0x081326
        }, skySegW, skySegH);
        starrySkyDome.name = 'ScenicStarrySkyDome';
        starrySkyDome.visible = initialRestMode;
        group.add(starrySkyDome);

        const sunGeo = new T.CircleGeometry(14, ecoGraphics ? 16 : 24);
        const sunMat = new T.MeshBasicMaterial({
            color: 0xfef08a,
            transparent: true,
            opacity: 0.72,
            fog: false,
            depthWrite: false
        });
        sunHalo = new T.Mesh(sunGeo, sunMat);
        sunHalo.position.set(skyRadius * 0.42, 42, -skyRadius * 0.62);
        sunHalo.lookAt(0, 8, 0);
        sunHalo.visible = !initialRestMode;
        group.add(sunHalo);

        const moonGeo = new T.CircleGeometry(9.5, ecoGraphics ? 16 : 24);
        const moonMat = new T.MeshBasicMaterial({
            color: 0xe0f2fe,
            transparent: true,
            opacity: 0.85,
            fog: false,
            depthWrite: false
        });
        moonHalo = new T.Mesh(moonGeo, moonMat);
        moonHalo.position.set(-skyRadius * 0.36, 62, -skyRadius * 0.64);
        moonHalo.lookAt(0, 8, 0);
        moonHalo.visible = initialRestMode;
        group.add(moonHalo);

        const starCount = ecoGraphics ? 110 : 220;
        const starPos = new Float32Array(starCount * 3);
        for (let i = 0; i < starCount; i += 1) {
            const theta = rand() * Math.PI * 2;
            const phi = rand() * Math.PI * 0.44;
            const r = skyRadius * (0.72 + rand() * 0.16);
            starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
            starPos[i * 3 + 1] = Math.cos(phi) * r + 10;
            starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
        }
        const starGeo = new T.BufferGeometry();
        if (typeof starGeo.setAttribute === 'function' && typeof T.BufferAttribute === 'function') {
            starGeo.setAttribute('position', new T.BufferAttribute(starPos, 3));
        }
        const starMat = new T.PointsMaterial({
            color: 0xfef3c7,
            size: 1.05,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
            fog: false
        });
        starField = new T.Points(starGeo, starMat);
        starField.name = 'ScenicStarField';
        starField.visible = initialRestMode;
        group.add(starField);
    }

    // ---------------------------------------------------------------------
    // 2. Living Subdivided Rolling-Wave Ocean Surface (ZERO Circle Lines!)
    // ---------------------------------------------------------------------
    const oceanSegments = ecoGraphics ? 22 : 40;
    const initialWaveScale = Number.isFinite(Number(cfg.waveScale))
        ? Math.max(0.02, Math.min(2.5, Number(cfg.waveScale)))
        : 1.0;
    let currentWaveScale = initialWaveScale;
    let targetWaveScale = initialWaveScale;
    let lastUpdateElapsed = 0;
    let hasUpdatedOnce = false;
    const oceanWaveOpts = {
        amplitude: 0.36,
        frequency: 0.056,
        speed: 1.08,
        waveScale: currentWaveScale
    };
    const oceanData = buildSubdividedOceanGeometry(T, oceanRadius, oceanSegments, islandRadius, initialRestMode);
    let bayWaterTex = null;
    if (typeof document !== 'undefined' && typeof document.createElement === 'function' && typeof T.CanvasTexture === 'function') {
        try {
            const sz = ecoGraphics ? 128 : 256;
            const c = document.createElement('canvas');
            if (c && typeof c.getContext === 'function') {
                c.width = sz;
                c.height = sz;
                const ctx2d = c.getContext('2d');
                if (ctx2d && typeof ctx2d.fillRect === 'function') {
                    const half = sz * 0.5;
                    if (typeof ctx2d.createRadialGradient === 'function') {
                        const rg = ctx2d.createRadialGradient(half, half, sz * 0.04, half, half, half);
                        rg.addColorStop(0.0, '#FFFFFF');
                        rg.addColorStop(0.18, '#F2FFFE');
                        rg.addColorStop(0.55, '#E4F8FC');
                        rg.addColorStop(1.0, '#D4EEF7');
                        ctx2d.fillStyle = rg;
                    } else {
                        ctx2d.fillStyle = '#F2FFFE';
                    }
                    ctx2d.fillRect(0, 0, sz, sz);
                    const strokeCount = ecoGraphics ? 24 : 52;
                    for (let si = 0; si < strokeCount; si += 1) {
                        const sx = rand() * sz;
                        const sy = rand() * sz;
                        const sw = 4 + rand() * (sz * 0.06);
                        ctx2d.fillStyle = si % 2 === 0 ? 'rgba(255, 255, 255, 0.22)' : 'rgba(180, 248, 244, 0.16)';
                        ctx2d.fillRect(sx, sy, sw, 2);
                    }
                    bayWaterTex = new T.CanvasTexture(c);
                    if (T.SRGBColorSpace !== undefined) bayWaterTex.colorSpace = T.SRGBColorSpace;
                    bayWaterTex.needsUpdate = true;
                }
            }
        } catch (_texErr) {
            bayWaterTex = null;
        }
    }
    const oceanMatOpts = {
        vertexColors: true,
        color: initialRestMode ? 0x93b4dc : 0xffffff,
        emissive: initialRestMode ? 0x09162e : 0x0e4f68,
        emissiveIntensity: initialRestMode ? 0.36 : 0.26,
        roughness: 0.22,
        metalness: 0.18,
        flatShading: true
    };
    if (bayWaterTex) oceanMatOpts.map = bayWaterTex;
    const oceanMat = new T.MeshStandardMaterial(oceanMatOpts);
    const oceanMesh = new T.Mesh(oceanData.geo, oceanMat);
    oceanMesh.name = 'ScenicLivingOcean';
    oceanMesh.position.y = oceanY;
    oceanMesh.receiveShadow = true;
    oceanMesh.userData.isScenicOcean = true;
    oceanMesh.userData.isAnimatedWaveOcean = true;
    oceanMesh.userData.hasCrispTurquoiseBay = true;
    oceanMesh.userData.oceanSegments = oceanSegments;
    group.add(oceanMesh);

    // ---------------------------------------------------------------------
    // 3. Organic Scattered Shoreline Foam Clusters (Single InstancedMesh)
    // ---------------------------------------------------------------------
    const foamCount = ecoGraphics ? 30 : 62;
    const foamGeo = new T.DodecahedronGeometry(1, 0);
    const foamMat = new T.MeshStandardMaterial({
        color: initialRestMode ? 0x93c5fd : 0xffffff,
        emissive: initialRestMode ? 0x1e3a5f : 0xdffcf9,
        emissiveIntensity: initialRestMode ? 0.22 : 0.36,
        roughness: 0.78,
        metalness: 0.0,
        flatShading: true,
        transparent: true,
        opacity: initialRestMode ? 0.40 : 0.78,
        depthWrite: false
    });
    const shoreFoamInst = new T.InstancedMesh(foamGeo, foamMat, foamCount);
    shoreFoamInst.name = 'ScenicOrganicShoreFoam';
    shoreFoamInst.userData.isOrganicShoreFoam = true;

    const foamSpecs = new Array(foamCount);
    const clusterAnchors = ecoGraphics ? 10 : 18;
    for (let i = 0; i < foamCount; i += 1) {
        const anchorIdx = i % clusterAnchors;
        const anchorAngle = (anchorIdx / clusterAnchors) * Math.PI * 2 + (rand() - 0.5) * 0.24;
        const ang = anchorAngle + (rand() - 0.5) * 0.18;
        const rad = islandRadius + 0.34 + rand() * 2.15;
        const fx = Math.cos(ang) * rad;
        const fz = Math.sin(ang) * rad;
        const sx = 0.74 + rand() * 1.15;
        const sz = 0.56 + rand() * 0.92;
        const sy = 0.09 + rand() * 0.06;
        const phase = rand() * Math.PI * 2;
        const yaw = rand() * Math.PI * 2;
        foamSpecs[i] = { fx, fz, sx, sy, sz, phase, yaw };

        dummy.position.set(fx, oceanY + 0.07, fz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        shoreFoamInst.setMatrixAt(i, dummy.matrix);
    }
    if (shoreFoamInst.instanceMatrix) shoreFoamInst.instanceMatrix.needsUpdate = true;
    group.add(shoreFoamInst);

    // ---------------------------------------------------------------------
    // 4. Swimming & Leaping Coastal Fish Schools (InstancedMesh + Splashes)
    // ---------------------------------------------------------------------
    const fishCount = ecoGraphics ? 12 : 28;
    const schoolCount = ecoGraphics ? 2 : 4;
    const leaperCount = ecoGraphics ? 2 : 3;

    const fishGeo = buildLowPolyFishGeometry(T);
    const fishMat = new T.MeshStandardMaterial({
        color: initialRestMode ? 0x93c5fd : 0xffffff,
        emissive: initialRestMode ? 0x0e2a4d : 0x0c4a6e,
        emissiveIntensity: initialRestMode ? 0.34 : 0.22,
        roughness: 0.32,
        metalness: 0.25,
        flatShading: true
    });
    const fishInst = new T.InstancedMesh(fishGeo, fishMat, fishCount);
    fishInst.name = 'ScenicCoastalFishSchools';
    fishInst.userData.isFishSchools = true;

    const fishPalette = [0x38bdf8, 0x2dd4bf, 0xf59e0b, 0x7dd3fc, 0xfb923c];
    const fishSpecs = new Array(fishCount);
    const schoolAngles = [];
    const schoolRadii = [];
    const schoolSpeeds = [];
    for (let s = 0; s < schoolCount; s += 1) {
        schoolAngles.push((s / schoolCount) * Math.PI * 2 + 0.45);
        schoolRadii.push(islandRadius + 4.8 + s * 2.4);
        schoolSpeeds.push((s % 2 === 0 ? 1 : -1) * (0.095 + s * 0.015));
    }

    let leapersAssigned = 0;
    for (let i = 0; i < fishCount; i += 1) {
        const sIdx = i % schoolCount;
        const rankInSchool = Math.floor(i / schoolCount);
        const isLeaper = (rankInSchool === 0 && leapersAssigned < leaperCount);
        const leaperSlot = isLeaper ? leapersAssigned : -1;
        if (isLeaper) leapersAssigned += 1;

        const baseAngle = schoolAngles[sIdx] + (rand() - 0.5) * 0.36;
        const radius = schoolRadii[sIdx] + (rand() - 0.5) * 2.8;
        const speed = schoolSpeeds[sIdx] * (0.92 + rand() * 0.16);
        const depthOffset = -0.22 - rand() * 0.28;
        const scale = isLeaper ? (0.82 + rand() * 0.18) : (0.58 + rand() * 0.32);
        const phase = rand() * Math.PI * 2;
        const leapPeriod = 5.8 + leaperSlot * 1.45;
        const leapOffset = leaperSlot * 2.1 + 1.0;
        const leapArcDur = 1.25;
        const leapHeight = 1.65 + (leaperSlot % 2) * 0.45;

        fishSpecs[i] = {
            baseAngle,
            radius,
            speed,
            depthOffset,
            scale,
            phase,
            isLeaper,
            leaperSlot,
            leapPeriod,
            leapOffset,
            leapArcDur,
            leapHeight,
            lastY: oceanY + depthOffset
        };

        if (typeof fishInst.setColorAt === 'function') {
            tmpColor.setHex(fishPalette[i % fishPalette.length]);
            fishInst.setColorAt(i, tmpColor);
        }
    }
    if (fishInst.instanceColor) fishInst.instanceColor.needsUpdate = true;
    group.add(fishInst);

    // Pooled sunlit splash droplets triggered when leaping fish break the water
    const dropletsPerLeaper = 6;
    const splashCount = leaperCount * dropletsPerLeaper;
    const splashGeo = new T.OctahedronGeometry(0.14, 0);
    const splashMat = new T.MeshBasicMaterial({
        color: initialRestMode ? 0xbae6fd : 0xfef9c3,
        transparent: true,
        opacity: 0.78,
        depthWrite: false
    });
    const splashInst = new T.InstancedMesh(splashGeo, splashMat, splashCount);
    splashInst.name = 'ScenicFishSplashBursts';
    splashInst.userData.isFishSplash = true;
    for (let i = 0; i < splashCount; i += 1) {
        dummy.position.set(0, oceanY - 5, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
        dummy.updateMatrix();
        splashInst.setMatrixAt(i, dummy.matrix);
    }
    if (splashInst.instanceMatrix) splashInst.instanceMatrix.needsUpdate = true;
    group.add(splashInst);

    // ---------------------------------------------------------------------
    // 5. Rocking Wooden Sailboats (Wave-Synced Bob, Pitch, Roll & Bow Glow)
    // ---------------------------------------------------------------------
    const boatCount = ecoGraphics ? 2 : 4;
    const sailboatsGroup = new T.Group();
    sailboatsGroup.name = 'ScenicWoodenSailboats';
    sailboatsGroup.userData.isSailboatsGroup = true;

    const sharedBoatMats = {
        hullWood: new T.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.86, flatShading: true }),
        hullTrim: new T.MeshStandardMaterial({ color: 0x5c3718, roughness: 0.88, flatShading: true }),
        deckWood: new T.MeshStandardMaterial({ color: 0xc89d6c, roughness: 0.85, flatShading: true }),
        jibSail: new T.MeshStandardMaterial({
            color: 0xfff7ed,
            roughness: 0.78,
            side: T.DoubleSide,
            flatShading: true
        })
    };
    const sailColors = [0xfff3db, 0xe07a5f, 0xfef3c7, 0xd97746];
    const bowLanternMat = new T.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: initialRestMode ? 2.25 : 0.75,
        roughness: 0.22
    });

    const boats = [];
    for (let b = 0; b < boatCount; b += 1) {
        const sailMat = new T.MeshStandardMaterial({
            color: sailColors[b % sailColors.length],
            roughness: 0.76,
            side: T.DoubleSide,
            flatShading: true
        });
        const scale = 0.92 + (b % 2) * 0.24;
        const built = buildWoodenSailboat(T, sharedBoatMats, sailMat, bowLanternMat, scale);
        const angle = (b / boatCount) * Math.PI * 2 + 0.62;
        const orbitRadius = islandRadius + 18 + b * 6.8;
        const orbitSpeed = (b % 2 === 0 ? 1 : -1) * (0.018 + (b % 3) * 0.005);
        const bx = Math.cos(angle) * orbitRadius;
        const bz = Math.sin(angle) * orbitRadius;
        const heading = angle + (orbitSpeed >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
        built.group.position.set(bx, oceanY + 0.18, bz);
        built.group.rotation.y = heading;
        sailboatsGroup.add(built.group);
        boats.push({
            group: built.group,
            bowLantern: built.bowLantern,
            baseAngle: angle,
            orbitRadius,
            orbitSpeed,
            scale
        });
    }
    group.add(sailboatsGroup);

    // ---------------------------------------------------------------------
    // 5b. v212 Living Moving Wave-Crest Whitecaps (InstancedMesh, ZERO RingGeometry)
    // ---------------------------------------------------------------------
    const waveCrestCount = ecoGraphics ? 22 : 44;
    const waveCrestGeo = new T.BoxGeometry(1.85, 0.08, 0.34);
    const waveCrestMat = new T.MeshBasicMaterial({ color: 0xF0F9FF, transparent: true, opacity: 0.56 });
    const waveCrestInst = new T.InstancedMesh(waveCrestGeo, waveCrestMat, waveCrestCount);
    waveCrestInst.name = 'ScenicMovingWaveCrests';
    const waveCrestSpecs = [];
    const crestDummy = new T.Object3D();
    for (let ci = 0; ci < waveCrestCount; ci += 1) {
        const ang = (ci / waveCrestCount) * Math.PI * 2 + (ci % 3) * 0.21;
        const rad = islandRadius + 6.5 + ((ci * 13) % 100) / 100 * Math.max(18, oceanRadius * 0.42);
        waveCrestSpecs.push({
            baseX: Math.cos(ang) * rad,
            baseZ: Math.sin(ang) * rad,
            driftSpeed: 0.85 + (ci % 4) * 0.25,
            phase: ci * 0.91,
            len: 0.78 + (ci % 5) * 0.22
        });
    }
    group.add(waveCrestInst);

    // ---------------------------------------------------------------------
    // 5c. v212 Soaring Coastal Birds Flock (All Maps & Games, Zero Per-Frame Alloc)
    // ---------------------------------------------------------------------
    const soaringBirdsGroup = new T.Group();
    soaringBirdsGroup.name = 'ScenicSoaringBirds';
    const birdCount = ecoGraphics ? 5 : 10;
    const birdBodyGeo = new T.ConeGeometry(0.14, 0.62, 5);
    const birdWingGeo = new T.BoxGeometry(0.72, 0.04, 0.24);
    const birdBodyMat = new T.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.55 });
    const birdWingMat = new T.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.62 });
    const birdSpecs = [];
    for (let bi = 0; bi < birdCount; bi += 1) {
        const bGroup = new T.Group();
        const bBody = new T.Mesh(birdBodyGeo, birdBodyMat);
        bBody.rotation.x = Math.PI * 0.5;
        const lwPiv = new T.Group();
        lwPiv.position.set(-0.08, 0.03, 0);
        const lwMesh = new T.Mesh(birdWingGeo, birdWingMat);
        lwMesh.position.set(-0.36, 0, 0);
        lwPiv.add(lwMesh);
        const rwPiv = new T.Group();
        rwPiv.position.set(0.08, 0.03, 0);
        const rwMesh = new T.Mesh(birdWingGeo, birdWingMat);
        rwMesh.position.set(0.36, 0, 0);
        rwPiv.add(rwMesh);
        bGroup.add(bBody); bGroup.add(lwPiv); bGroup.add(rwPiv);
        const bSc = 0.85 + (bi % 3) * 0.18;
        bGroup.scale.set(bSc, bSc, bSc);
        soaringBirdsGroup.add(bGroup);
        const bRad = Math.max(12, islandRadius * 0.72) + (bi % 5) * 4.6;
        birdSpecs.push({
            group: bGroup, lwPiv, rwPiv,
            radiusX: bRad, radiusZ: bRad * (0.82 + (bi % 3) * 0.1),
            baseAngle: (bi / birdCount) * Math.PI * 2,
            speed: (bi % 2 === 0 ? 1 : -1) * (0.18 + (bi % 4) * 0.04),
            altY: Math.max(10.5, oceanY + 12.5) + (bi % 4) * 2.2,
            phase: bi * 1.13,
            flapRate: 5.2 + (bi % 3) * 0.85
        });
    }
    group.add(soaringBirdsGroup);

    // ---------------------------------------------------------------------
    // 6. Static Distant Low-Poly Mountain Ring (InstancedMesh, Non-Walkable)
    // ---------------------------------------------------------------------
    const mountainGroup = new T.Group();
    mountainGroup.name = 'ScenicDistantMountains';
    mountainGroup.userData.isDistantMountains = true;
    mountainGroup.userData.minRadius = mountainMinRadius;
    mountainGroup.userData.maxRadius = mountainMaxRadius;

    const peakCount = ecoGraphics ? 24 : 42;
    const ridgeCount = ecoGraphics ? 18 : 30;
    const totalMountains = peakCount + ridgeCount;

    const mountainGeo = new T.ConeGeometry(1, 1, 6);
    const mountainMat = new T.MeshStandardMaterial({
        color: initialRestMode ? 0x1e2c4a : 0x3b5875,
        emissive: initialRestMode ? 0x0e1830 : 0x2a2948,
        emissiveIntensity: initialRestMode ? 0.34 : 0.28,
        roughness: 0.94,
        metalness: 0.04,
        flatShading: true
    });
    const mountainInst = new T.InstancedMesh(mountainGeo, mountainMat, totalMountains);
    mountainInst.name = 'ScenicMountainRingInstanced';
    mountainInst.userData.isDistantMountains = true;

    const peakPalette = [0x3d5c7a, 0x4a6382, 0x5c5b7d, 0x34526e, 0x6b5c7b];
    const ridgePalette = [0x2e4a66, 0x3b526e, 0x4b4e6d];

    for (let i = 0; i < peakCount; i += 1) {
        const baseAngle = (i / peakCount) * Math.PI * 2 + (rand() - 0.5) * 0.14;
        const radius = mountainMinRadius + rand() * (mountainMaxRadius - mountainMinRadius);
        const height = 22 + rand() * 34;
        const width = 16 + rand() * 20;
        dummy.position.set(
            Math.cos(baseAngle) * radius,
            oceanY + height * 0.44 - 1.2,
            Math.sin(baseAngle) * radius
        );
        dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.05);
        dummy.scale.set(width, height, width * (0.78 + rand() * 0.45));
        dummy.updateMatrix();
        mountainInst.setMatrixAt(i, dummy.matrix);
        if (typeof mountainInst.setColorAt === 'function') {
            tmpColor.setHex(peakPalette[i % peakPalette.length]);
            mountainInst.setColorAt(i, tmpColor);
        }
    }

    for (let j = 0; j < ridgeCount; j += 1) {
        const idx = peakCount + j;
        const baseAngle = ((j + 0.5) / ridgeCount) * Math.PI * 2 + (rand() - 0.5) * 0.16;
        const radius = mountainMinRadius + 8 + rand() * (mountainMaxRadius - mountainMinRadius - 6);
        const height = 11 + rand() * 16;
        const width = 18 + rand() * 22;
        dummy.position.set(
            Math.cos(baseAngle) * radius,
            oceanY + height * 0.42 - 1.0,
            Math.sin(baseAngle) * radius
        );
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.set(width, height, width * (0.7 + rand() * 0.5));
        dummy.updateMatrix();
        mountainInst.setMatrixAt(idx, dummy.matrix);
        if (typeof mountainInst.setColorAt === 'function') {
            tmpColor.setHex(ridgePalette[j % ridgePalette.length]);
            mountainInst.setColorAt(idx, tmpColor);
        }
    }
    if (mountainInst.instanceMatrix) mountainInst.instanceMatrix.needsUpdate = true;
    if (mountainInst.instanceColor) mountainInst.instanceColor.needsUpdate = true;
    mountainGroup.add(mountainInst);
    group.add(mountainGroup);

    // ---------------------------------------------------------------------
    // 7. Drifting Low-Poly Cloud Ring (InstancedMesh Multi-Puff Clusters)
    // ---------------------------------------------------------------------
    const cloudRingGroup = new T.Group();
    cloudRingGroup.name = 'ScenicDriftingClouds';
    cloudRingGroup.userData.isDriftingClouds = true;

    const clusterCount = ecoGraphics ? 14 : 26;
    const puffsPerCluster = ecoGraphics ? 3 : 4;
    const totalPuffs = clusterCount * puffsPerCluster;

    const cloudGeo = new T.DodecahedronGeometry(1, 0);
    const cloudMat = new T.MeshStandardMaterial({
        color: initialRestMode ? 0x64748b : 0xfff3e0,
        emissive: initialRestMode ? 0x1e293b : 0xfdba74,
        emissiveIntensity: initialRestMode ? 0.25 : 0.22,
        roughness: 0.92,
        metalness: 0.0,
        flatShading: true,
        transparent: true,
        opacity: initialRestMode ? 0.58 : 0.88
    });
    const cloudInst = new T.InstancedMesh(cloudGeo, cloudMat, totalPuffs);
    cloudInst.name = 'ScenicCloudRingInstanced';
    cloudInst.userData.isDriftingClouds = true;

    const puffOffsets = [
        [0, 0, 0, 1.0, 0.58, 0.82],
        [-0.92, -0.14, 0.18, 0.72, 0.46, 0.68],
        [0.95, -0.12, -0.12, 0.76, 0.48, 0.7],
        [0.18, 0.28, -0.25, 0.62, 0.42, 0.6]
    ];

    let puffIdx = 0;
    for (let c = 0; c < clusterCount; c += 1) {
        const ang = (c / clusterCount) * Math.PI * 2 + (rand() - 0.5) * 0.22;
        const rad = cloudMinRadius + rand() * (cloudMaxRadius - cloudMinRadius);
        const cy = cloudMinY + rand() * (cloudMaxY - cloudMinY);
        const cx = Math.cos(ang) * rad;
        const cz = Math.sin(ang) * rad;
        const baseScale = 4.2 + rand() * 4.4;
        const yaw = ang + Math.PI * 0.5;
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);

        for (let p = 0; p < puffsPerCluster; p += 1) {
            const spec = puffOffsets[p];
            const ox = spec[0] * baseScale;
            const oy = spec[1] * baseScale;
            const oz = spec[2] * baseScale;
            const rx = cx + ox * cosY - oz * sinY;
            const rz = cz + ox * sinY + oz * cosY;

            dummy.position.set(rx, cy + oy, rz);
            dummy.rotation.set(0.08 * p, yaw + p * 0.4, 0);
            dummy.scale.set(
                baseScale * spec[3],
                baseScale * spec[4],
                baseScale * spec[5]
            );
            dummy.updateMatrix();
            cloudInst.setMatrixAt(puffIdx, dummy.matrix);
            puffIdx += 1;
        }
    }
    if (cloudInst.instanceMatrix) cloudInst.instanceMatrix.needsUpdate = true;
    cloudRingGroup.add(cloudInst);
    group.add(cloudRingGroup);

    if (scene && typeof scene.add === 'function') {
        scene.add(group);
    }

    let lastRestMode = initialRestMode;
    let disposed = false;
    let frameTick = 0;

    function applyAtmosphereMode(isRest) {
        const rest = Boolean(isRest || activeTimePhase === 'night');
        lastRestMode = rest;
        if (goldenSkyDome) goldenSkyDome.visible = !rest;
        if (starrySkyDome) starrySkyDome.visible = rest;
        if (starField) starField.visible = rest;
        if (sunHalo) sunHalo.visible = !rest;
        if (moonHalo) moonHalo.visible = rest;

        // Smoothly swap ocean vertex color buffer in-place (zero allocations)
        if (oceanData.colorAttr && oceanData.colorAttr.array) {
            const src = rest ? oceanData.restColors : oceanData.dayColors;
            oceanData.colorAttr.array.set(src);
            oceanData.colorAttr.needsUpdate = true;
        }
        if (oceanMat && oceanMat.color && typeof oceanMat.color.setHex === 'function') {
            oceanMat.color.setHex(rest ? 0x93b4dc : 0xffffff);
            if (oceanMat.emissive && typeof oceanMat.emissive.setHex === 'function') {
                oceanMat.emissive.setHex(rest ? 0x09162e : 0x0e4f68);
            }
            oceanMat.emissiveIntensity = rest ? 0.36 : 0.26;
        }
        if (foamMat && foamMat.color && typeof foamMat.color.setHex === 'function') {
            foamMat.color.setHex(rest ? 0x93c5fd : 0xffffff);
            if (foamMat.emissive && typeof foamMat.emissive.setHex === 'function') {
                foamMat.emissive.setHex(rest ? 0x1e3a5f : 0xdffcf9);
            }
            foamMat.opacity = rest ? 0.40 : 0.78;
        }
        if (fishMat && fishMat.color && typeof fishMat.color.setHex === 'function') {
            fishMat.color.setHex(rest ? 0x93c5fd : 0xffffff);
            if (fishMat.emissive && typeof fishMat.emissive.setHex === 'function') {
                fishMat.emissive.setHex(rest ? 0x0e2a4d : 0x0c4a6e);
            }
            fishMat.emissiveIntensity = rest ? 0.34 : 0.22;
        }
        if (splashMat && splashMat.color && typeof splashMat.color.setHex === 'function') {
            splashMat.color.setHex(rest ? 0xbae6fd : 0xfef9c3);
        }
        if (bowLanternMat) {
            bowLanternMat.emissiveIntensity = rest ? 2.25 : 0.75;
        }
        if (mountainMat && mountainMat.color && typeof mountainMat.color.setHex === 'function') {
            mountainMat.color.setHex(rest ? 0x1e2c4a : 0x3b5875);
            if (mountainMat.emissive && typeof mountainMat.emissive.setHex === 'function') {
                mountainMat.emissive.setHex(rest ? 0x0e1830 : 0x2a2948);
            }
            mountainMat.emissiveIntensity = rest ? 0.34 : 0.28;
        }
        if (cloudMat && cloudMat.color && typeof cloudMat.color.setHex === 'function') {
            cloudMat.color.setHex(rest ? 0x64748b : 0xfff3e0);
            if (cloudMat.emissive && typeof cloudMat.emissive.setHex === 'function') {
                cloudMat.emissive.setHex(rest ? 0x1e293b : 0xfdba74);
            }
            cloudMat.emissiveIntensity = rest ? 0.25 : 0.22;
            if (!rest && (activeTimePhase === 'day' || activeTimePhase === 'morning')) {
                const isDay = activeTimePhase === 'day';
                cloudMat.color.setHex(isDay ? 0xffffff : 0xfffbeb);
                if (cloudMat.emissive && typeof cloudMat.emissive.setHex === 'function') {
                    cloudMat.emissive.setHex(isDay ? 0xdbeafe : 0xfde68a);
                }
                cloudMat.emissiveIntensity = isDay ? 0.28 : 0.24;
                if (mountainMat && mountainMat.color && typeof mountainMat.color.setHex === 'function') {
                    mountainMat.color.setHex(isDay ? 0x4b7494 : 0x456b88);
                    if (mountainMat.emissive && typeof mountainMat.emissive.setHex === 'function') {
                        mountainMat.emissive.setHex(isDay ? 0x1e4066 : 0x283e5e);
                    }
                }
                if (oceanMat && oceanMat.emissive && typeof oceanMat.emissive.setHex === 'function') {
                    oceanMat.emissive.setHex(isDay ? 0x0c4a6e : 0x0f3d5e);
                }
            }
            cloudMat.opacity = rest ? 0.58 : 0.88;
        }
    }

    function setWaveScale(scale, immediate = false) {
        const clamped = Number.isFinite(Number(scale))
            ? Math.max(0.02, Math.min(2.5, Number(scale)))
            : 1.0;
        targetWaveScale = clamped;
        if (immediate) {
            currentWaveScale = clamped;
            oceanWaveOpts.waveScale = currentWaveScale;
        }
        return targetWaveScale;
    }

    function getWaveScale() {
        return currentWaveScale;
    }

    function getTargetWaveScale() {
        return targetWaveScale;
    }

    function sampleWaveHeight(x = 0, z = 0, elapsed = lastUpdateElapsed, extraOpts = null) {
        return sampleOceanWaveHeight(x, z, elapsed, extraOpts || oceanWaveOpts);
    }

    /**
     * Zero-allocation per-frame scenic horizon & living ocean update.
     * @param {number} elapsed - Elapsed time in seconds
     * @param {boolean} isRestMode - Whether Starry Rest Mode is active
     */
    function update(elapsed = 0, isRestMode = false) {
        if (disposed) return;
        const t = Number.isFinite(Number(elapsed)) ? Number(elapsed) : 0;
        const rest = Boolean(isRestMode || activeTimePhase === 'night');
        if (rest !== lastRestMode) {
            applyAtmosphereMode(rest);
        }

        // Smoothly lerp dynamic wave amplitude scale toward targetWaveScale (zero allocations)
        const dt = hasUpdatedOnce
            ? Math.max(0.008, Math.min(0.1, Math.abs(t - lastUpdateElapsed) || 0.016))
            : 0.016;
        lastUpdateElapsed = t;
        hasUpdatedOnce = true;
        if (Math.abs(targetWaveScale - currentWaveScale) > 0.0005) {
            const alpha = 1 - Math.exp(-dt * 3.4);
            currentWaveScale += (targetWaveScale - currentWaveScale) * alpha;
            if (Math.abs(targetWaveScale - currentWaveScale) <= 0.001) {
                currentWaveScale = targetWaveScale;
            }
        }
        oceanWaveOpts.waveScale = currentWaveScale;

        // Reflect storminess vs glassy calm softly in cloud tint & roughness (zero allocations)
        if (cloudMat && cloudMat.color && typeof cloudMat.color.setHex === 'function' && !rest) {
            if (currentWaveScale >= 1.2) {
                cloudMat.color.setHex(0x64748b);
                cloudMat.opacity = 0.92;
            } else if (currentWaveScale <= 0.35) {
                cloudMat.color.setHex(0xfffbeb);
                cloudMat.opacity = 0.72;
            } else {
                cloudMat.color.setHex(0xfff3e0);
                cloudMat.opacity = 0.88;
            }
        }
        if (oceanMat) {
            oceanMat.roughness = currentWaveScale <= 0.35 ? 0.12 : (currentWaveScale >= 1.2 ? 0.38 : 0.26);
        }

        frameTick += 1;

        // 1. Animate subdivided ocean mesh vertex Y heights in-place (zero allocations)
        const posArr = oceanData.posArr;
        const baseXZ = oceanData.baseXZ;
        const vCount = oceanData.vCount;
        for (let i = 0; i < vCount; i += 1) {
            const wx = baseXZ[i * 2];
            const wz = baseXZ[i * 2 + 1];
            posArr[i * 3 + 1] = sampleOceanWaveHeight(wx, wz, t, oceanWaveOpts);
        }
        if (oceanData.posAttr) {
            oceanData.posAttr.needsUpdate = true;
        }
        // Recompute faceted normals every 2nd frame for crisp sun glints at 60 FPS
        if ((frameTick & 1) === 0 && typeof oceanData.geo.computeVertexNormals === 'function') {
            oceanData.geo.computeVertexNormals();
        }

        // 2. Bob & softly breathe organic shoreline foam clusters on wave swells
        for (let i = 0; i < foamCount; i += 1) {
            const f = foamSpecs[i];
            const wh = sampleOceanWaveHeight(f.fx, f.fz, t, oceanWaveOpts);
            const pulse = 0.88 + Math.sin(t * 1.45 + f.phase) * 0.16;
            dummy.position.set(f.fx, oceanY + wh + 0.06, f.fz);
            dummy.rotation.set(0, f.yaw + Math.sin(t * 0.4 + f.phase) * 0.08, 0);
            dummy.scale.set(f.sx * pulse, f.sy, f.sz * pulse);
            dummy.updateMatrix();
            shoreFoamInst.setMatrixAt(i, dummy.matrix);
        }
        if (shoreFoamInst.instanceMatrix) shoreFoamInst.instanceMatrix.needsUpdate = true;

        // 3. Cruise & leap coastal fish schools + sunlit splash bursts
        for (let i = 0; i < fishCount; i += 1) {
            const f = fishSpecs[i];
            const ang = f.baseAngle + t * f.speed;
            const rWobble = f.radius + Math.sin(t * 0.85 + f.phase) * 0.65;
            const fx = Math.cos(ang) * rWobble;
            const fz = Math.sin(ang) * rWobble;
            const wh = sampleOceanWaveHeight(fx, fz, t, oceanWaveOpts);
            const dirSign = f.speed >= 0 ? 1 : -1;
            const heading = Math.atan2(Math.cos(ang) * dirSign, -Math.sin(ang) * dirSign);

            let fy = oceanY + wh + f.depthOffset + Math.sin(t * 2.1 + f.phase) * 0.08;
            let pitch = 0;
            const bank = dirSign * 0.18 + Math.sin(t * 8.5 + f.phase) * 0.14;

            if (f.isLeaper) {
                const cycleT = ((t + f.leapOffset) % f.leapPeriod + f.leapPeriod) % f.leapPeriod;
                if (cycleT < f.leapArcDur) {
                    const u = cycleT / f.leapArcDur;
                    const arcY = 4 * u * (1 - u) * f.leapHeight;
                    fy = oceanY + wh - 0.1 + arcY;
                    // Nose-up on launch, nose-down cleanly on splashdown
                    pitch = -(1 - 2 * u) * 0.78;
                }

                // Trigger sunlit splash spray droplets right at takeoff (0..0.45s) & reentry (arcDur..arcDur+0.5s)
                let splashAge = -1;
                if (cycleT < 0.48) {
                    splashAge = cycleT / 0.48;
                } else if (cycleT >= f.leapArcDur && cycleT < f.leapArcDur + 0.55) {
                    splashAge = (cycleT - f.leapArcDur) / 0.55;
                }

                const baseIdx = f.leaperSlot * dropletsPerLeaper;
                for (let d = 0; d < dropletsPerLeaper; d += 1) {
                    const idx = baseIdx + d;
                    if (splashAge >= 0 && splashAge < 1) {
                        const dAng = (d / dropletsPerLeaper) * Math.PI * 2 + f.leaperSlot;
                        const spread = 0.25 + splashAge * 1.15;
                        const dropY = 4 * splashAge * (1 - splashAge) * 0.62;
                        const dropScale = Math.max(0.01, (1 - splashAge) * 0.95);
                        dummy.position.set(
                            fx + Math.cos(dAng) * spread,
                            oceanY + wh + 0.08 + dropY,
                            fz + Math.sin(dAng) * spread
                        );
                        dummy.rotation.set(splashAge * 2, dAng, 0);
                        dummy.scale.set(dropScale, dropScale, dropScale);
                    } else {
                        dummy.position.set(0, oceanY - 6, 0);
                        dummy.rotation.set(0, 0, 0);
                        dummy.scale.set(0.001, 0.001, 0.001);
                    }
                    dummy.updateMatrix();
                    splashInst.setMatrixAt(idx, dummy.matrix);
                }
            }

            f.lastY = fy;
            dummy.position.set(fx, fy, fz);
            dummy.rotation.set(pitch, heading, bank);
            dummy.scale.set(f.scale, f.scale, f.scale);
            dummy.updateMatrix();
            fishInst.setMatrixAt(i, dummy.matrix);
        }
        if (fishInst.instanceMatrix) fishInst.instanceMatrix.needsUpdate = true;
        if (splashInst.instanceMatrix) splashInst.instanceMatrix.needsUpdate = true;

        // 4. Rocking wooden sailboats synced to live wave bob, pitch & roll
        for (let b = 0; b < boats.length; b += 1) {
            const boat = boats[b];
            const ang = boat.baseAngle + t * boat.orbitSpeed;
            const bx = Math.cos(ang) * boat.orbitRadius;
            const bz = Math.sin(ang) * boat.orbitRadius;
            const dirSign = boat.orbitSpeed >= 0 ? 1 : -1;
            const heading = Math.atan2(Math.cos(ang) * dirSign, -Math.sin(ang) * dirSign);
            const fwdX = Math.sin(heading);
            const fwdZ = Math.cos(heading);
            const rightX = fwdZ;
            const rightZ = -fwdX;

            const hCenter = sampleOceanWaveHeight(bx, bz, t, oceanWaveOpts);
            const hBow = sampleOceanWaveHeight(bx + fwdX * 1.65, bz + fwdZ * 1.65, t, oceanWaveOpts);
            const hStern = sampleOceanWaveHeight(bx - fwdX * 1.65, bz - fwdZ * 1.65, t, oceanWaveOpts);
            const hPort = sampleOceanWaveHeight(bx - rightX * 0.85, bz - rightZ * 0.85, t, oceanWaveOpts);
            const hStbd = sampleOceanWaveHeight(bx + rightX * 0.85, bz + rightZ * 0.85, t, oceanWaveOpts);

            boat.group.position.set(bx, oceanY + hCenter + 0.18, bz);
            boat.group.rotation.y = heading;
            boat.group.rotation.x = Math.atan2(hStern - hBow, 3.3) * 0.9;
            boat.group.rotation.z = Math.atan2(hPort - hStbd, 1.7) * 0.78;
        }
        if (bowLanternMat) {
            const baseGlow = rest ? 2.25 : 0.75;
            bowLanternMat.emissiveIntensity = baseGlow + Math.sin(t * 2.8) * 0.14;
        }

        // 4b. v212 Moving ocean wave-crest whitecaps synced to live wave surface
        for (let ci = 0; ci < waveCrestSpecs.length; ci += 1) {
            const cs = waveCrestSpecs[ci];
            const travel = ((t * cs.driftSpeed + cs.phase) % 8.0) - 4.0;
            const wx = cs.baseX + travel * 0.85;
            const wz = cs.baseZ + travel * 0.45;
            const wy = oceanY + sampleOceanWaveHeight(wx, wz, t, oceanWaveOpts) + 0.09;
            const pulse = 0.45 + 0.55 * Math.sin(t * 2.1 + cs.phase);
            crestDummy.position.set(wx, wy, wz);
            crestDummy.rotation.x = 0;
            crestDummy.rotation.y = 0.48 + Math.sin(t * 0.5 + cs.phase) * 0.12;
            crestDummy.rotation.z = 0;
            crestDummy.scale.set(cs.len * (0.65 + pulse * 0.5), 1, 0.7 + pulse * 0.45);
            crestDummy.updateMatrix();
            waveCrestInst.setMatrixAt(ci, crestDummy.matrix);
        }
        if (waveCrestInst.instanceMatrix) waveCrestInst.instanceMatrix.needsUpdate = true;

        // 4c. v212 Soaring coastal birds gliding & flapping overhead
        for (let bi = 0; bi < birdSpecs.length; bi += 1) {
            const bs = birdSpecs[bi];
            const ang = bs.baseAngle + t * bs.speed;
            const bx = Math.cos(ang) * bs.radiusX;
            const bz = Math.sin(ang) * bs.radiusZ;
            const by = bs.altY + Math.sin(t * 0.85 + bs.phase) * 0.72;
            const vx = -Math.sin(ang) * bs.radiusX * bs.speed;
            const vz = Math.cos(ang) * bs.radiusZ * bs.speed;
            bs.group.position.set(bx, by, bz);
            bs.group.rotation.y = Math.atan2(vx, vz);
            bs.group.rotation.z = (bs.speed >= 0 ? -0.14 : 0.14);
            const flap = Math.sin(t * bs.flapRate + bs.phase) * 0.5;
            bs.lwPiv.rotation.z = flap;
            bs.rwPiv.rotation.z = -flap;
        }

        // 5. Slow majestic cloud drift around the sky ring (O(1) group transform)
        cloudRingGroup.rotation.y = t * 0.014;
        cloudRingGroup.position.y = Math.sin(t * 0.28) * 0.45;

        if (starField && starField.visible) {
            starField.rotation.y = t * 0.012;
        }
    }

    // Run initial t=0 layout so fish & boats sit cleanly on the wave surface immediately
    update(0, initialRestMode);

    function dispose() {
        if (disposed) return;
        disposed = true;
        if (group.parent && typeof group.parent.remove === 'function') {
            group.parent.remove(group);
        }
        disposeTree(group);
        boats.length = 0;
        foamSpecs.length = 0;
        fishSpecs.length = 0;
        waveCrestSpecs.length = 0;
        birdSpecs.length = 0;
    }

    return {
        group,
        oceanMesh,
        shoreFoamInst,
        // Backward-compat alias (organic InstancedMesh foam puffs — ZERO RingGeometry!)
        foamRing: shoreFoamInst,
        shimmerRings: [],
        fishInst,
        fishSpecs,
        splashInst,
        sailboatsGroup,
        boats,
        waveCrestInst,
        soaringBirdsGroup,
        birdCount,
        bowLanternMat,
        mountainGroup,
        mountainInst,
        cloudRingGroup,
        cloudInst,
        goldenSkyDome,
        starrySkyDome,
        starField,
        meta: Object.freeze({
            islandRadius,
            oceanRadius,
            oceanY,
            oceanSegments,
            foamCount,
            fishCount,
            schoolCount,
            leaperCount,
            boatCount,
            mountainMinRadius,
            mountainMaxRadius,
            cloudMinRadius,
            cloudMaxRadius,
            cloudMinY,
            cloudMaxY,
            peakCount,
            ridgeCount,
            clusterCount,
            totalPuffs,
            ecoGraphics
        }),
        setWaveScale,
        getWaveScale,
        getTargetWaveScale,
        sampleWaveHeight,
        update,
        dispose
    };
}

export function createScenicHorizon(opts = {}) {
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const handle = buildScenicHorizonBackdrop(cfg.THREE, cfg.scene, {
        ...cfg,
        ecoGraphics: Boolean(cfg.ecoGraphics || cfg.ecoMode)
    });
    const origUpdate = handle && typeof handle.update === 'function' ? handle.update : null;
    if (origUpdate) {
        handle.update = (arg1, arg2, arg3) => {
            // Support both (elapsed, isRestMode) and legacy (dt, elapsed, isRestMode)
            if (typeof arg2 === 'number') {
                return origUpdate(arg2, Boolean(arg3));
            }
            return origUpdate(Number(arg1) || 0, Boolean(arg2));
        };
    }
    return handle;
}

export const KoinoniaScenicHorizon = Object.freeze({
    sampleOceanWaveHeight,
    buildScenicHorizonBackdrop,
    createScenicHorizon
});

if (typeof window !== 'undefined') {
    window.KoinoniaScenicHorizon = KoinoniaScenicHorizon;
}
