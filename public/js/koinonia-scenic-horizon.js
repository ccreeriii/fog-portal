/* ==========================================================================
   FOG Portal v183 — Koinonia Reusable Scenic Horizon Template
   public/js/koinonia-scenic-horizon.js

   Lightweight zero-dependency ES module (also attaching
   window.KoinoniaScenicHorizon) built on vendored Three.js
   (/vendor/three/three.module.min.js).

   Shared by BOTH the Main Koinonia Island AND Alpha Youth Session
   Mini-Islands so every 3D world feels framed by a finished horizon:
   - Wide encircling ocean disc (default radius 340, y = -1.35) with an
     animated shoreline foam ring hugging opts.islandRadius and subtle shimmer
   - Static distant low-poly mountain silhouette ring (InstancedMesh, strictly
     outside walkable bounds at radius ~135..210)
   - Drifting multi-puff low-poly cloud ring (InstancedMesh, y = 26..52,
     radius = 85..185)
   - Layered golden-hour sunset sky dome that smoothly transitions to a calm
     starry twilight sky & cloud palette in Starry Rest Mode
   - Eco Graphics friendly (lighter counts/segments), zero per-frame
     allocations, and full GPU dispose() cleanup.
   ========================================================================== */

import * as DEFAULT_THREE from '/vendor/three/three.module.min.js';

function createSeededRng(seed = 183001) {
    let s = (Number(seed) || 183001) >>> 0;
    return function nextRand() {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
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
            const y = (typeof pos.getY === 'function' ? pos.getY(i) : 0) / Math.max(1, radius);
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
 * Build a reusable scenic ocean + distant mountains + drifting clouds +
 * layered sky backdrop for both the Main Koinonia Island and Alpha Session
 * Mini-Islands.
 *
 * @param {object} threeRef - Three.js namespace (defaults to vendored module)
 * @param {object} scene - THREE.Scene to attach the backdrop group to (optional)
 * @param {object} opts - Configuration options
 * @returns {{ group, oceanMesh, foamRing, mountainInst, cloudInst, update(elapsed, isRestMode), dispose(), meta }}
 */
export function buildScenicHorizonBackdrop(threeRef, scene, opts = {}) {
    const T = (threeRef && typeof threeRef.Group === 'function') ? threeRef : DEFAULT_THREE;
    const cfg = opts && typeof opts === 'object' ? opts : {};

    const ecoGraphics = Boolean(cfg.ecoGraphics);
    const initialRestMode = Boolean(cfg.isRestMode);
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
    const rand = createSeededRng(cfg.seed || 183001);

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
        goldenSkyDome = buildLayeredSkyDome(T, skyRadius, {
            zenith: 0x1b2b59,
            upper: 0x4b3d75,
            mid: 0xd9734a,
            horizon: 0xfad28e,
            below: 0x193757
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

        // Warm golden-hour horizon sun disc + cool twilight moon disc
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

        // Starry Rest Mode twinkling starfield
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
    // 2. Wide Encircling Ocean Plane + Shoreline Foam & Wave Shimmer Rings
    // ---------------------------------------------------------------------
    const oceanGeo = new T.CircleGeometry(oceanRadius, ecoGraphics ? 32 : 52);
    const oceanMat = new T.MeshStandardMaterial({
        color: initialRestMode ? 0x10203a : 0x1d4e78,
        emissive: initialRestMode ? 0x0b1730 : 0x153456,
        emissiveIntensity: initialRestMode ? 0.38 : 0.48,
        roughness: 0.24,
        metalness: 0.32
    });
    const oceanMesh = new T.Mesh(oceanGeo, oceanMat);
    oceanMesh.name = 'ScenicOceanDisc';
    oceanMesh.rotation.x = -Math.PI / 2;
    oceanMesh.position.y = oceanY;
    oceanMesh.receiveShadow = true;
    oceanMesh.userData.isScenicOcean = true;
    group.add(oceanMesh);

    // Shoreline foam ring hugging opts.islandRadius
    const foamGeo = new T.RingGeometry(
        Math.max(1.5, islandRadius - 0.55),
        islandRadius + 2.15,
        ecoGraphics ? 36 : 56
    );
    const foamMat = new T.MeshBasicMaterial({
        color: initialRestMode ? 0x93c5fd : 0xfef3c7,
        transparent: true,
        opacity: initialRestMode ? 0.22 : 0.34,
        side: T.DoubleSide,
        depthWrite: false
    });
    const foamRing = new T.Mesh(foamGeo, foamMat);
    foamRing.name = 'ScenicShorelineFoam';
    foamRing.rotation.x = -Math.PI / 2;
    foamRing.position.y = oceanY + 0.05;
    group.add(foamRing);

    // Subtle concentric ocean shimmer ripples
    const shimmerCount = ecoGraphics ? 2 : 4;
    const shimmerRings = [];
    for (let i = 0; i < shimmerCount; i += 1) {
        const innerR = islandRadius + 6.5 + i * 11.5;
        const ringGeo = new T.RingGeometry(innerR, innerR + 0.45, ecoGraphics ? 36 : 56);
        const ringMat = new T.MeshBasicMaterial({
            color: i % 2 === 0 ? 0xfdba74 : 0x7dd3fc,
            transparent: true,
            opacity: Math.max(0.06, 0.22 - i * 0.038),
            side: T.DoubleSide,
            depthWrite: false
        });
        const ringMesh = new T.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = -Math.PI / 2;
        ringMesh.position.y = oceanY + 0.04 + i * 0.01;
        group.add(ringMesh);
        shimmerRings.push({
            mesh: ringMesh,
            mat: ringMat,
            baseOpacity: ringMat.opacity,
            phase: i * 1.4
        });
    }

    // ---------------------------------------------------------------------
    // 3. Static Distant Low-Poly Mountain Ring (InstancedMesh, Non-Walkable)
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
    // 4. Drifting Low-Poly Cloud Ring (InstancedMesh Multi-Puff Clusters)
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

    function applyAtmosphereMode(isRest) {
        const rest = Boolean(isRest);
        lastRestMode = rest;
        if (goldenSkyDome) goldenSkyDome.visible = !rest;
        if (starrySkyDome) starrySkyDome.visible = rest;
        if (starField) starField.visible = rest;
        if (sunHalo) sunHalo.visible = !rest;
        if (moonHalo) moonHalo.visible = rest;

        if (oceanMat && oceanMat.color && typeof oceanMat.color.setHex === 'function') {
            oceanMat.color.setHex(rest ? 0x10203a : 0x1d4e78);
            if (oceanMat.emissive && typeof oceanMat.emissive.setHex === 'function') {
                oceanMat.emissive.setHex(rest ? 0x0b1730 : 0x153456);
            }
            oceanMat.emissiveIntensity = rest ? 0.38 : 0.48;
        }
        if (foamMat && foamMat.color && typeof foamMat.color.setHex === 'function') {
            foamMat.color.setHex(rest ? 0x93c5fd : 0xfef3c7);
            foamMat.opacity = rest ? 0.22 : 0.34;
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
            cloudMat.opacity = rest ? 0.58 : 0.88;
        }
    }

    /**
     * Zero-allocation per-frame scenic horizon update.
     * @param {number} elapsed - Elapsed time in seconds
     * @param {boolean} isRestMode - Whether Starry Rest Mode is active
     */
    function update(elapsed = 0, isRestMode = false) {
        if (disposed) return;
        const t = Number.isFinite(Number(elapsed)) ? Number(elapsed) : 0;
        const rest = Boolean(isRestMode);
        if (rest !== lastRestMode) {
            applyAtmosphereMode(rest);
        }

        // Gentle shoreline foam breathing & subtle ocean shimmer
        const foamWave = 1 + Math.sin(t * 1.1) * 0.018;
        foamRing.scale.set(foamWave, foamWave, 1);
        foamMat.opacity = (rest ? 0.20 : 0.32) + Math.sin(t * 1.4) * 0.04;

        for (let i = 0; i < shimmerRings.length; i += 1) {
            const item = shimmerRings[i];
            const wave = 1 + Math.sin(t * 0.95 + item.phase) * 0.025;
            item.mesh.scale.set(wave, wave, 1);
            item.mat.opacity = Math.max(0.03, item.baseOpacity + Math.sin(t * 1.3 + item.phase) * 0.03);
        }

        // Slow majestic cloud drift around the sky ring (O(1) group transform)
        cloudRingGroup.rotation.y = t * 0.014;
        cloudRingGroup.position.y = Math.sin(t * 0.28) * 0.45;

        if (starField && starField.visible) {
            starField.rotation.y = t * 0.012;
        }
    }

    function dispose() {
        if (disposed) return;
        disposed = true;
        if (group.parent && typeof group.parent.remove === 'function') {
            group.parent.remove(group);
        }
        disposeTree(group);
        shimmerRings.length = 0;
    }

    return {
        group,
        oceanMesh,
        foamRing,
        shimmerRings,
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
        update,
        dispose
    };
}

export const KoinoniaScenicHorizon = Object.freeze({
    buildScenicHorizonBackdrop
});

if (typeof window !== 'undefined') {
    window.KoinoniaScenicHorizon = KoinoniaScenicHorizon;
}
