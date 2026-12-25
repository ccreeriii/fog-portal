/* ==========================================================================
   FOG Portal v178 — Koinonia Story Rescue Modular Wave 1B Diorama Builder Pack
   public/js/koinonia-story-dioramas-w1b.js

   Zero-dependency ES module (with window.KoinoniaStoryDioramasW1B attachment)
   providing 10 genuinely distinct 3D diorama worlds for:
   - The Lost Sheep (Luke 15:1–7):
     1. buildSheepfoldYardDiorama      (sheepfold_yard)
     2. buildHillsideTerracesDiorama   (hillside_terraces)
     3. buildMistyThicketSearchDiorama (misty_thicket_search)
     4. buildCliffCaveAlcovesDiorama   (cliff_cave_alcoves)
     5. buildVillageFeastReturnDiorama (village_feast_return)
   - Loaves & Fishes (John 6:1–14):
     6. buildLakesideShoreDiorama          (lakeside_shore_gathering)
     7. buildHillsideMarketSuppliesDiorama (hillside_market_supplies)
     8. buildAmphitheaterSeatingDiorama    (amphitheater_seating)
     9. buildSharingLanesCourtyardDiorama  (sharing_lanes_courtyard)
    10. buildTwelveBasketsFinaleDiorama    (twelve_baskets_finale)

   Technical & Mobile GPU Guardrails:
   - Vendored local Three.js (/vendor/three/three.module.min.js) — zero external CDNs.
   - InstancedMesh for repetitive props, grazing flock, seating rings, rafters & baskets.
   - Low cut-away front walls (<= 1.05m) for clean portrait & landscape sightlines.
   - Zero per-frame heap allocations; every object added to scene for full dispose().
   ========================================================================== */

import * as ImportedTHREE from '/vendor/three/three.module.min.js';

function resolveThree(ctx) {
    if (ctx && ctx.THREE) return ctx.THREE;
    if (typeof ImportedTHREE !== 'undefined' && ImportedTHREE) return ImportedTHREE;
    if (typeof globalThis !== 'undefined' && globalThis.THREE) return globalThis.THREE;
    throw new Error('Three.js runtime is required for Wave 1B Story Dioramas');
}

function getDummy(T, ctx) {
    if (ctx && ctx.tmpDummy) return ctx.tmpDummy;
    return new T.Object3D();
}

function defaultTrailCenterX(z, trailLen, curveSeed = 0) {
    if (!curveSeed) return 0;
    const frac = Math.max(0, Math.min(1, (6 - z) / Math.max(40, trailLen)));
    return Math.sin(frac * Math.PI * 3.0 + curveSeed) * 3.6;
}

function populateSuppliesList(T, scene, world, lv, fallbackCoords, colorHex = 0x38bdf8, emissiveHex = 0x0284c7) {
    const specs = Array.isArray(lv && lv.supplies) && lv.supplies.length > 0
        ? lv.supplies
        : fallbackCoords;
    const itemMat = new T.MeshStandardMaterial({
        color: colorHex,
        emissive: emissiveHex,
        emissiveIntensity: 0.62,
        roughness: 0.3
    });
    for (let i = 0; i < specs.length; i += 1) {
        const sp = specs[i];
        const mesh = new T.Mesh(new T.OctahedronGeometry(0.42, 0), itemMat);
        mesh.position.set(sp.x, 0.94, sp.z);
        scene.add(mesh);
        world.collectibles.push({
            key: sp.key || `supply-${i}`,
            label: sp.label || 'Story Clue',
            mesh,
            collected: false,
            x: sp.x,
            z: sp.z
        });
    }
}

function populateInteractiveLevers(T, scene, world, lv, fallbackSpecs, trenchColorHex = 0x475569, plankColorHex = 0x854d0e) {
    const specs = Array.isArray(lv && lv.bridgeLevers) && lv.bridgeLevers.length > 0
        ? lv.bridgeLevers
        : fallbackSpecs;
    const trenchMat = new T.MeshStandardMaterial({
        color: trenchColorHex,
        emissive: trenchColorHex,
        emissiveIntensity: 0.18,
        roughness: 0.6
    });
    const plankMat = new T.MeshStandardMaterial({ color: plankColorHex, roughness: 0.85 });
    const stoneBaseMat = new T.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 });
    const rodMat = new T.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.5 });

    for (let i = 0; i < specs.length; i += 1) {
        const spec = specs[i];
        const trench = new T.Mesh(new T.BoxGeometry(32, 0.14, 5.2), trenchMat);
        trench.position.set(0, 0.05, spec.bridgeZ);
        scene.add(trench);

        const bridgePivot = new T.Group();
        bridgePivot.position.set(spec.bridgeX, 0.16, spec.bridgeZ + 2.7);
        const planks = new T.Mesh(new T.BoxGeometry(5.6, 0.24, 5.8), plankMat);
        planks.position.set(0, 0, -2.9);
        bridgePivot.add(planks);
        bridgePivot.rotation.x = Math.PI * 0.42;
        scene.add(bridgePivot);

        const leverGroup = new T.Group();
        leverGroup.position.set(spec.leverX, 0, spec.leverZ);
        const base = new T.Mesh(new T.BoxGeometry(0.9, 0.8, 0.9), stoneBaseMat);
        base.position.y = 0.4;
        const handlePivot = new T.Group();
        handlePivot.position.set(0, 0.78, 0);
        const handleRod = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 1.3, 6), rodMat);
        handleRod.position.y = 0.65;
        handlePivot.add(handleRod);
        handlePivot.rotation.z = -0.45;
        const leverRing = new T.Mesh(
            new T.RingGeometry(0.85, 1.25, 20),
            new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.78, side: T.DoubleSide })
        );
        leverRing.rotation.x = -Math.PI / 2;
        leverRing.position.y = 0.09;
        leverGroup.add(base, handlePivot, leverRing);
        scene.add(leverGroup);

        world.bridgeLevers.push({
            index: i,
            id: spec.id,
            label: spec.label,
            leverX: spec.leverX,
            leverZ: spec.leverZ,
            bridgeX: spec.bridgeX,
            bridgeZ: spec.bridgeZ,
            handlePivot,
            leverRing,
            bridgePivot,
            pulled: false,
            openProgress: 0,
            blockerActive: true
        });
    }
}

function populateSequentialStations(T, scene, world, lv, fallbackSpecs, extraBuilderFn = null) {
    const specs = Array.isArray(lv && lv.careStations) && lv.careStations.length > 0
        ? lv.careStations
        : fallbackSpecs;
    for (let i = 0; i < specs.length; i += 1) {
        const st = specs[i];
        const ringMat = new T.MeshBasicMaterial({
            color: i === 0 ? 0xfde047 : 0x94a3b8,
            transparent: true,
            opacity: i === 0 ? 0.86 : 0.42,
            side: T.DoubleSide
        });
        const ring = new T.Mesh(new T.RingGeometry(1.15, 1.68, 24), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(st.x, 0.22, st.z);

        const orb = new T.Mesh(
            new T.OctahedronGeometry(0.38, 0),
            new T.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.72 })
        );
        orb.position.set(st.x, 1.32, st.z);
        scene.add(ring, orb);

        const extra = typeof extraBuilderFn === 'function' ? extraBuilderFn(st, i) : null;
        world.careStations.push({
            index: i,
            id: st.id,
            label: st.label,
            x: st.x,
            z: st.z,
            ring,
            ringMat,
            orb,
            extra,
            completed: false
        });
    }
}

function attachBleatBeacon(T, scene, world, x, z) {
    const ringMat = new T.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.74,
        side: T.DoubleSide,
        depthWrite: false
    });
    const ring = new T.Mesh(new T.RingGeometry(0.75, 1.25, 28), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.16, z);
    scene.add(ring);
    world.bleatBeaconRing = ring;
    world.bleatBeaconOrigin = new T.Vector3(x, 0.16, z);
    world.bleatBeaconAge = 0;
}

function buildLowPolyLambGroup(T, glowing = true) {
    const lamb = new T.Group();
    lamb.name = 'story-lamb';
    const woolMat = new T.MeshStandardMaterial({
        color: 0xfffbeb,
        emissive: glowing ? 0xfde047 : 0x78350f,
        emissiveIntensity: glowing ? 0.28 : 0.06,
        roughness: 0.75,
        flatShading: true
    });
    const faceMat = new T.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 });
    const body = new T.Mesh(new T.DodecahedronGeometry(0.42, 0), woolMat);
    body.position.y = 0.46;
    body.scale.set(1.05, 0.88, 1.22);
    const head = new T.Mesh(new T.SphereGeometry(0.21, 8, 6), faceMat);
    head.position.set(0, 0.62, 0.44);
    const fleeceCrown = new T.Mesh(new T.SphereGeometry(0.14, 7, 6), woolMat);
    fleeceCrown.position.set(0, 0.76, 0.38);
    const halo = new T.Mesh(
        new T.RingGeometry(0.52, 0.72, 20),
        new T.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.56, side: T.DoubleSide })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.07;
    lamb.add(body, head, fleeceCrown, halo);
    return lamb;
}

function attachBasketCarryIndicator(T, world) {
    if (!world || !world.playerGroup) return null;
    const carry = new T.Group();
    carry.name = 'story-basket-carry';
    const wickerMat = new T.MeshStandardMaterial({
        color: 0xb45309,
        emissive: 0xd97706,
        emissiveIntensity: 0.28,
        roughness: 0.72
    });
    const loafMat = new T.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.35,
        roughness: 0.55
    });
    const fishMat = new T.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.35,
        roughness: 0.4
    });

    const basket = new T.Mesh(new T.CylinderGeometry(0.28, 0.2, 0.28, 8), wickerMat);
    basket.position.set(-0.62, 0.98, 0.26);
    carry.add(basket);

    for (let i = 0; i < 3; i += 1) {
        const loaf = new T.Mesh(new T.SphereGeometry(0.1, 7, 6), loafMat);
        const ang = (i / 3) * Math.PI * 2;
        loaf.position.set(-0.62 + Math.cos(ang) * 0.1, 1.14, 0.26 + Math.sin(ang) * 0.1);
        loaf.scale.set(1.25, 0.75, 0.9);
        carry.add(loaf);
    }
    const fish = new T.Mesh(new T.OctahedronGeometry(0.1, 0), fishMat);
    fish.position.set(-0.62, 1.2, 0.26);
    carry.add(fish);

    world.playerGroup.add(carry);
    world.basketCarryGroup = carry;
    return carry;
}

function wireStandardDioramaTail(ctx, scene, world, lv, archHex, centerFn) {
    const eng = ctx && ctx.engine;
    if (!eng) return;
    eng.buildDioramaSpriteAlcove(scene, world, lv, archHex);
    eng.buildDioramaCheckpoints(scene, world, lv, archHex);
    eng.buildPhysicalEchoGates(scene, world, lv, centerFn || (() => 0));
    eng.buildDioramaHazards(scene, world, lv);
    eng.buildDioramaBonusRelics(scene, world, lv);
}

// ============================================================================
// 1. LOST SHEEP Lv 1 — Morning Sheepfold & Gatehouse (sheepfold_yard)
// ============================================================================
export function buildSheepfoldYardDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildSheepfoldYardDiorama';
    const goalZ = -96;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -16, maxX: 16, minZ: goalZ - 8, maxZ: 11 };

    // Meadow pasture walkway slabs (InstancedMesh)
    const slabCount = 40;
    const slabMesh = new T.InstancedMesh(
        new T.BoxGeometry(6.8, 0.11, 2.5),
        new T.MeshStandardMaterial({ color: 0xa38f71, roughness: 0.93 }),
        slabCount
    );
    for (let i = 0; i < slabCount; i += 1) {
        dummy.position.set(0, 0.05, 8 - i * 2.65);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        slabMesh.setMatrixAt(i, dummy.matrix);
    }
    slabMesh.instanceMatrix.needsUpdate = true;
    scene.add(slabMesh);

    // Dry-stone sheepfold perimeter walls + low cut-away front pasture wall (y <= 0.95m)
    const stoneWallMat = new T.MeshStandardMaterial({ color: 0x8b7e6a, roughness: 0.92 });
    const westWall = new T.Mesh(new T.BoxGeometry(0.85, 1.55, 92), stoneWallMat);
    westWall.position.set(-14.6, 0.78, -38);
    const eastWall = new T.Mesh(new T.BoxGeometry(0.85, 1.55, 92), stoneWallMat);
    eastWall.position.set(14.6, 0.78, -38);
    const lowFrontLeft = new T.Mesh(new T.BoxGeometry(9.2, 0.88, 0.75), stoneWallMat);
    lowFrontLeft.position.set(-9.6, 0.44, 7.5);
    const lowFrontRight = new T.Mesh(new T.BoxGeometry(9.2, 0.88, 0.75), stoneWallMat);
    lowFrontRight.position.set(9.6, 0.44, 7.5);
    scene.add(westWall, eastWall, lowFrontLeft, lowFrontRight);

    // Grazing flock in east & west fenced pens (InstancedMesh, animated via world.sheepInstanced!)
    const sheepCount = isEco ? 28 : 44;
    const flock = new T.InstancedMesh(
        new T.DodecahedronGeometry(0.38, 0),
        new T.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.88, flatShading: true }),
        sheepCount
    );
    const baseData = [];
    for (let i = 0; i < sheepCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * (6.2 + (i % 5) * 1.45);
        const z = -6 - Math.floor(i / 2) * (isEco ? 4.2 : 2.7);
        const phase = (i % 13) * 0.48;
        baseData.push({ x, z, phase });
        dummy.position.set(x, 0.36, z);
        dummy.rotation.set(0, phase, 0);
        dummy.scale.set(1.15, 0.85, 0.95);
        dummy.updateMatrix();
        flock.setMatrixAt(i, dummy.matrix);
    }
    flock.instanceMatrix.needsUpdate = true;
    scene.add(flock);
    world.sheepInstanced = flock;
    world.sheepBaseData = baseData;

    // Carved water troughs & golden hay bales (InstancedMesh)
    const troughMat = new T.MeshStandardMaterial({ color: 0x6b5b4b, roughness: 0.88 });
    const waterMat = new T.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.25, roughness: 0.2 });
    for (let i = 0; i < 2; i += 1) {
        const side = i === 0 ? -1 : 1;
        const z = i === 0 ? -18 : -40;
        const trough = new T.Mesh(new T.BoxGeometry(1.4, 0.65, 3.8), troughMat);
        trough.position.set(side * 5.2, 0.33, z);
        const water = new T.Mesh(new T.BoxGeometry(1.1, 0.12, 3.4), waterMat);
        water.position.set(side * 5.2, 0.62, z);
        scene.add(trough, water);
    }

    const baleCount = 12;
    const bales = new T.InstancedMesh(
        new T.CylinderGeometry(0.55, 0.55, 1.1, 8),
        new T.MeshStandardMaterial({ color: 0xeab308, roughness: 0.86 }),
        baleCount
    );
    for (let i = 0; i < baleCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        dummy.position.set(side * (8.4 + (i % 3) * 1.1), 0.55, -14 - i * 5.6);
        dummy.rotation.set(0, i * 0.4, Math.PI / 2);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bales.setMatrixAt(i, dummy.matrix);
    }
    bales.instanceMatrix.needsUpdate = true;
    scene.add(bales);

    // Hanging bronze counting-bell rack + Stone-and-Timber Gatehouse at north exit
    const timberMat = new T.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.86 });
    const bellRack = new T.Group();
    bellRack.position.set(5.8, 0, -36.5);
    const rackBar = new T.Mesh(new T.BoxGeometry(0.24, 2.3, 2.6), timberMat);
    rackBar.position.y = 1.15;
    const bellMat = new T.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.4, roughness: 0.35 });
    for (let b = 0; b < 3; b += 1) {
        const bell = new T.Mesh(new T.ConeGeometry(0.22, 0.42, 7), bellMat);
        bell.position.set(0, 1.72, -0.8 + b * 0.8);
        bellRack.add(bell);
    }
    bellRack.add(rackBar);
    scene.add(bellRack);

    const gatehouse = new T.Group();
    gatehouse.name = 'sheepfold-gatehouse';
    gatehouse.position.set(0, 0, goalZ);
    const towerL = new T.Mesh(new T.BoxGeometry(3.4, 4.8, 3.4), stoneWallMat);
    towerL.position.set(-5.2, 2.4, 0);
    const towerR = new T.Mesh(new T.BoxGeometry(3.4, 4.8, 3.4), stoneWallMat);
    towerR.position.set(5.2, 2.4, 0);
    const lintel = new T.Mesh(new T.BoxGeometry(14.0, 1.1, 2.6), timberMat);
    lintel.position.set(0, 4.6, 0);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.5, 3.3, 28),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.82, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(0, 0.09, 1.5);
    gatehouse.add(towerL, towerR, lintel, goalRing);
    scene.add(gatehouse);
    world.goalMarker = gatehouse;

    populateSuppliesList(T, scene, world, lv, [
        { key: 'shepherd_staff', label: 'Oak Shepherd Staff', x: -5.0, z: -18.0 },
        { key: 'counting_bell', label: 'Bronze Counting Bell', x: 5.4, z: -38.0 },
        { key: 'lantern_oil', label: 'Gatehouse Lantern Oil', x: -4.2, z: -54.0 }
    ]);
    wireStandardDioramaTail(ctx, scene, world, lv, 0xd97706, () => 0);
}

// ============================================================================
// 2. LOST SHEEP Lv 2 — Windy Ridge & Stone Trails (hillside_terraces)
// ============================================================================
export function buildHillsideTerracesDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    const getCenterX = (ctx && ctx.getTrailCenterX) || defaultTrailCenterX;
    world.dioramaBuilderName = 'buildHillsideTerracesDiorama';
    const trailLen = world.trailLen;
    const curveSeed = world.curveSeed || 1.1;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = getCenterX(goalZ, trailLen, curveSeed);
    world.bounds = { minX: -21, maxX: 21, minZ: goalZ - 8, maxZ: 12 };

    // Winding limestone trail slabs (InstancedMesh)
    const step = 2.7;
    const slabCount = Math.ceil(trailLen / step) + 3;
    const trailSlabs = new T.InstancedMesh(
        new T.BoxGeometry(5.6, 0.12, 3.1),
        new T.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.92 }),
        slabCount
    );
    for (let i = 0; i < slabCount; i += 1) {
        const z = 7 - i * step;
        const cx = getCenterX(z, trailLen, curveSeed);
        const nextCx = getCenterX(z - step, trailLen, curveSeed);
        dummy.position.set(cx, 0.05, z);
        dummy.rotation.set(0, Math.atan2(nextCx - cx, -step), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        trailSlabs.setMatrixAt(i, dummy.matrix);
    }
    trailSlabs.instanceMatrix.needsUpdate = true;
    scene.add(trailSlabs);

    // Stepped grassy hillside terraces & retaining ledges (InstancedMesh)
    const terraceCount = isEco ? 28 : 48;
    const terraces = new T.InstancedMesh(
        new T.BoxGeometry(5.2, 1.8, 6.0),
        new T.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.92, flatShading: true }),
        terraceCount
    );
    for (let i = 0; i < terraceCount; i += 1) {
        const frac = (i + 0.5) / terraceCount;
        const z = 5 - frac * trailLen;
        const side = i % 2 === 0 ? -1 : 1;
        const tier = (i % 3) + 1;
        const cx = getCenterX(z, trailLen, curveSeed);
        dummy.position.set(cx + side * (7.2 + tier * 2.4), tier * 0.72, z);
        dummy.rotation.set(0, (i % 3) * 0.12, 0);
        dummy.scale.set(1.1, 0.7 + tier * 0.3, 1.15);
        dummy.updateMatrix();
        terraces.setMatrixAt(i, dummy.matrix);
    }
    terraces.instanceMatrix.needsUpdate = true;
    scene.add(terraces);

    // Stacked shepherd stone cairns along ridge bends (InstancedMesh)
    const cairnCount = 14;
    const cairns = new T.InstancedMesh(
        new T.DodecahedronGeometry(0.85, 0),
        new T.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9, flatShading: true }),
        cairnCount
    );
    for (let i = 0; i < cairnCount; i += 1) {
        const z = 2 - (i / cairnCount) * trailLen;
        const side = i % 2 === 0 ? -1 : 1;
        const cx = getCenterX(z, trailLen, curveSeed);
        dummy.position.set(cx + side * 4.4, 0.75, z);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.scale.set(0.95, 1.45, 0.95);
        dummy.updateMatrix();
        cairns.setMatrixAt(i, dummy.matrix);
    }
    cairns.instanceMatrix.needsUpdate = true;
    scene.add(cairns);

    // 1 Interactive Pasture Terrace Lever lowering wooden stile bridge across gully
    populateInteractiveLevers(T, scene, world, lv, [
        { id: 'pasture-stile', label: 'Pasture Terrace Lever', leverX: -4.8, leverZ: -54.0, bridgeX: 0, bridgeZ: -60.5 }
    ], 0x3f6212, 0x92400e);

    // Hoofprint clues vs decoy shiny bells
    populateSuppliesList(T, scene, world, lv, [
        { key: 'hoofprint_1', label: 'Fresh Hoofprint Clue', x: -2.6, z: -18.0 },
        { key: 'cairn_wool', label: 'Cairn Wool Strand', x: 2.8, z: -42.0 },
        { key: 'trail_marker', label: 'Terrace Trail Marker', x: -2.4, z: -76.0 },
        { key: 'ridge_flask', label: 'Ridge Dew Flask', x: 2.6, z: -102.0 }
    ], 0xfef08a, 0xd97706);

    const decoyBellMat = new T.MeshBasicMaterial({ color: 0xc084fc });
    for (let i = 0; i < 3; i += 1) {
        const z = -26 - i * 32;
        const x = getCenterX(z, trailLen, curveSeed) + (i % 2 === 0 ? 6.4 : -6.4);
        const bell = new T.Mesh(new T.ConeGeometry(0.34, 0.58, 7), decoyBellMat);
        bell.position.set(x, 0.96, z);
        scene.add(bell);
        world.detourGems.push({ mesh: bell, collected: false, x, z });
    }

    const goal = new T.Group();
    goal.position.set(world.goalX, 0, goalZ);
    const beaconCairn = new T.Mesh(
        new T.DodecahedronGeometry(1.5, 0),
        new T.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.86, flatShading: true })
    );
    beaconCairn.position.set(2.2, 1.1, -1.0);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.6, 3.4, 28),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.82, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(0, 0.09, 1.2);
    goal.add(beaconCairn, goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0x65a30d, (z) => getCenterX(z, trailLen, curveSeed));
}

// ============================================================================
// 3. LOST SHEEP Lv 3 — Misty Thicket & Bramble Maze (misty_thicket_search)
// ============================================================================
export function buildMistyThicketSearchDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildMistyThicketSearchDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -18, maxX: 18, minZ: goalZ - 8, maxZ: 12 };

    // Mossy forest floor corridor
    const mossPath = new T.Mesh(
        new T.BoxGeometry(7.2, 0.1, trailLen + 14),
        new T.MeshStandardMaterial({ color: 0x2f4f42, roughness: 0.96 })
    );
    mossPath.position.set(0, 0.04, 6 - trailLen * 0.5);
    scene.add(mossPath);

    // Bramble hedges forming maze alcoves + tall misty cedars (InstancedMesh)
    const hedgeCount = 16;
    const hedges = new T.InstancedMesh(
        new T.BoxGeometry(4.6, 1.45, 1.3),
        new T.MeshStandardMaterial({ color: 0x1e3a2f, roughness: 0.94, flatShading: true }),
        hedgeCount
    );
    for (let i = 0; i < hedgeCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -12 - i * 7.6;
        const x = side * (4.8 + (i % 2) * 2.2);
        dummy.position.set(x, 0.72, z);
        dummy.rotation.set(0, side * 0.18, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        hedges.setMatrixAt(i, dummy.matrix);
    }
    hedges.instanceMatrix.needsUpdate = true;
    scene.add(hedges);

    const treeCount = isEco ? 34 : 58;
    const crowns = new T.InstancedMesh(
        new T.ConeGeometry(1.6, 3.6, 7),
        new T.MeshStandardMaterial({ color: 0x14532d, roughness: 0.9, flatShading: true }),
        treeCount
    );
    for (let i = 0; i < treeCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = 4 - (i / treeCount) * trailLen;
        const x = side * (8.4 + ((i * 3) % 8));
        const sc = 0.85 + (i % 3) * 0.22;
        dummy.position.set(x, 1.8 * sc, z);
        dummy.rotation.set(0, i * 0.5, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        crowns.setMatrixAt(i, dummy.matrix);
    }
    crowns.instanceMatrix.needsUpdate = true;
    scene.add(crowns);

    // Glowing Shepherd Lantern Posts guiding maze bends (InstancedMesh posts + glowing bulbs)
    const postCount = 10;
    const posts = new T.InstancedMesh(
        new T.CylinderGeometry(0.12, 0.16, 2.5, 6),
        new T.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.88 }),
        postCount
    );
    const bulbs = new T.InstancedMesh(
        new T.OctahedronGeometry(0.24, 0),
        new T.MeshBasicMaterial({ color: 0xfef08a }),
        postCount
    );
    for (let i = 0; i < postCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * 3.8;
        const z = -10 - i * 12.2;
        dummy.position.set(x, 1.25, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        posts.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, 2.6, z);
        dummy.updateMatrix();
        bulbs.setMatrixAt(i, dummy.matrix);
    }
    posts.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    scene.add(posts, bulbs);

    // White wool-tuft clues tucked into side alcoves
    populateSuppliesList(T, scene, world, lv, [
        { key: 'wool_west', label: 'West Bramble Wool Tuft', x: -5.4, z: -22.0 },
        { key: 'wool_post', label: 'Lantern Post Wool Tuft', x: 5.4, z: -48.0 },
        { key: 'wool_hollow', label: 'Cedar Hollow Wool Tuft', x: -5.2, z: -84.0 },
        { key: 'wool_arch', label: 'Mossy Arch Wool Tuft', x: 4.8, z: -112.0 }
    ], 0xf8fafc, 0xfde047);

    // Signature pulsing golden bleat sound-ring beacon calling from Echo Cavern mouth
    attachBleatBeacon(T, scene, world, 0, goalZ + 3.0);

    const caveMouth = new T.Group();
    caveMouth.position.set(0, 0, goalZ);
    const stoneMat = new T.MeshStandardMaterial({ color: 0x475569, roughness: 0.9, flatShading: true });
    const archL = new T.Mesh(new T.DodecahedronGeometry(2.1, 0), stoneMat);
    archL.position.set(-3.2, 1.7, 0);
    const archR = new T.Mesh(new T.DodecahedronGeometry(2.1, 0), stoneMat);
    archR.position.set(3.2, 1.7, 0);
    const cap = new T.Mesh(new T.BoxGeometry(7.6, 1.2, 2.2), stoneMat);
    cap.position.set(0, 3.6, 0);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.5, 3.3, 28),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.84, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(0, 0.09, 1.5);
    caveMouth.add(archL, archR, cap, goalRing);
    scene.add(caveMouth);
    world.goalMarker = caveMouth;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xa855f7, () => 0);
}

// ============================================================================
// 4. LOST SHEEP Lv 4 — Echo Caves & Ledge Bridges (cliff_cave_alcoves)
// ============================================================================
export function buildCliffCaveAlcovesDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildCliffCaveAlcovesDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -17, maxX: 17, minZ: goalZ - 8, maxZ: 12 };

    // Terraced stone cavern ledge bridges (InstancedMesh slabs)
    const ledgeCount = 46;
    const ledges = new T.InstancedMesh(
        new T.BoxGeometry(8.2, 0.24, 3.0),
        new T.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 }),
        ledgeCount
    );
    for (let i = 0; i < ledgeCount; i += 1) {
        dummy.position.set(0, 0.08, 8 - i * 3.25);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ledges.setMatrixAt(i, dummy.matrix);
    }
    ledges.instanceMatrix.needsUpdate = true;
    scene.add(ledges);

    // Ribbed cavern side pillars & stalagmites (open skylight overhead for crisp camera!)
    const pillarCount = isEco ? 24 : 40;
    const pillars = new T.InstancedMesh(
        new T.ConeGeometry(1.45, 5.2, 6),
        new T.MeshStandardMaterial({ color: 0x334155, roughness: 0.92, flatShading: true }),
        pillarCount
    );
    for (let i = 0; i < pillarCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = 5 - (i / pillarCount) * trailLen;
        dummy.position.set(side * (9.5 + (i % 3) * 2.2), 2.5, z);
        dummy.rotation.set(0, i * 0.4, 0);
        dummy.scale.set(1, 0.85 + (i % 3) * 0.25, 1);
        dummy.updateMatrix();
        pillars.setMatrixAt(i, dummy.matrix);
    }
    pillars.instanceMatrix.needsUpdate = true;
    scene.add(pillars);

    // Drifting cavern mist rings + 3 recessed cave alcoves aligned with the 3 Echo Gates
    const alcoveMat = new T.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 });
    const crystalMat = new T.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 });
    const alcoveSpecs = [
        { x: -9.8, z: -38 },
        { x: 9.8, z: -80 },
        { x: 0.0, z: -125 }
    ];
    for (let i = 0; i < alcoveSpecs.length; i += 1) {
        const sp = alcoveSpecs[i];
        const grotto = new T.Group();
        grotto.name = `cavern-alcove-${i + 1}`;
        grotto.position.set(sp.x, 0, sp.z);
        const backRock = new T.Mesh(new T.BoxGeometry(5.6, 2.8, 1.2), alcoveMat);
        backRock.position.set(0, 1.4, -2.2);
        const crystal = new T.Mesh(new T.OctahedronGeometry(0.45, 0), crystalMat);
        crystal.position.set(1.6, 1.1, -1.2);
        const mist = new T.Mesh(
            new T.RingGeometry(1.6, 2.8, 22),
            new T.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.25, side: T.DoubleSide })
        );
        mist.rotation.x = -Math.PI / 2;
        mist.position.y = 0.08;
        grotto.add(backRock, crystal, mist);
        scene.add(grotto);
    }

    // The 100th Lost Lamb resting inside the 3rd sheltered grotto + pulsing golden bleat beacon!
    const lamb = buildLowPolyLambGroup(T, true);
    lamb.position.set(0.9, 0, -125.0);
    scene.add(lamb);
    world.lostSheepGroup = lamb;
    attachBleatBeacon(T, scene, world, 0.9, -125.0);

    // Comfort & Lift Lamb station inside the 3rd cave alcove
    populateSequentialStations(T, scene, world, lv, [
        { id: 'comfort_lamb', label: 'Comfort & Lift the Lost Lamb', x: 0.0, z: -125.0 }
    ]);

    populateSuppliesList(T, scene, world, lv, [
        { key: 'cavern_oil_1', label: 'Cavern Lantern Spark', x: -3.2, z: -20.0 },
        { key: 'cavern_oil_2', label: 'Ledge Echo Bell', x: 3.4, z: -52.0 },
        { key: 'cavern_oil_3', label: 'Grotto Warmth Flask', x: -3.0, z: -92.0 },
        { key: 'cavern_oil_4', label: 'Shepherd Comfort Blanket', x: 2.8, z: -112.0 }
    ]);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const archL = new T.Mesh(new T.BoxGeometry(1.2, 4.4, 1.2), alcoveMat);
    archL.position.set(-3.4, 2.2, 0);
    const archR = new T.Mesh(new T.BoxGeometry(1.2, 4.4, 1.2), alcoveMat);
    archR.position.set(3.4, 2.2, 0);
    const top = new T.Mesh(new T.BoxGeometry(8.0, 0.95, 1.3), alcoveMat);
    top.position.set(0, 4.4, 0);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.6, 3.4, 28),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.84, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(0, 0.09, 1.4);
    goal.add(archL, archR, top, goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0x38bdf8, () => 0);
}

// ============================================================================
// 5. LOST SHEEP Lv 5 — Village Celebration Hall (village_feast_return)
// ============================================================================
export function buildVillageFeastReturnDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildVillageFeastReturnDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -15, maxX: 15, minZ: goalZ - 8, maxZ: 12 };

    // Garlanded cobblestone village lane (z = 8..-96)
    const lane = new T.Mesh(
        new T.BoxGeometry(10.0, 0.1, 106),
        new T.MeshStandardMaterial({ color: 0x9c8265, roughness: 0.92 })
    );
    lane.position.set(0, 0.04, -44);
    scene.add(lane);

    // Festive village lantern posts & oil lamps along approach (InstancedMesh)
    const lampPosts = new T.InstancedMesh(
        new T.CylinderGeometry(0.16, 0.22, 2.8, 7),
        new T.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 }),
        14
    );
    for (let i = 0; i < 14; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -2 - Math.floor(i / 2) * 14;
        dummy.position.set(side * 6.2, 1.4, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampPosts.setMatrixAt(i, dummy.matrix);
    }
    lampPosts.instanceMatrix.needsUpdate = true;
    scene.add(lampPosts);

    // Timber-Framed Village Celebration Hall Interior (x = -12.8..12.8, z = -98..-140)
    const hall = new T.Group();
    hall.name = 'village-celebration-hall';
    const floorMat = new T.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.84 });
    const plasterMat = new T.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.88 });
    const beamMat = new T.MeshStandardMaterial({ color: 0x451a03, roughness: 0.86 });

    const hallFloor = new T.Mesh(new T.BoxGeometry(25.0, 0.18, 43), floorMat);
    hallFloor.position.set(0, 0.09, -119.5);
    const westWall = new T.Mesh(new T.BoxGeometry(0.55, 4.1, 43), plasterMat);
    westWall.position.set(-12.4, 2.05, -119.5);
    const eastWall = new T.Mesh(new T.BoxGeometry(0.55, 4.1, 43), plasterMat);
    eastWall.position.set(12.4, 2.05, -119.5);
    // Low cut-away front parapet (<= 0.95m) so mobile camera never clips!
    const frontParapetL = new T.Mesh(new T.BoxGeometry(7.8, 0.92, 0.55), plasterMat);
    frontParapetL.position.set(-8.6, 0.46, -98);
    const frontParapetR = new T.Mesh(new T.BoxGeometry(7.8, 0.92, 0.55), plasterMat);
    frontParapetR.position.set(8.6, 0.46, -98);
    hall.add(hallFloor, westWall, eastWall, frontParapetL, frontParapetR);

    // Open timber rafters & golden celebration garlands
    const garlandMat = new T.MeshBasicMaterial({ color: 0xf59e0b });
    for (let r = 0; r < 4; r += 1) {
        const z = -104 - r * 10;
        const rafter = new T.Mesh(new T.BoxGeometry(25.0, 0.3, 0.4), beamMat);
        rafter.position.set(0, 4.3, z);
        const garland = new T.Mesh(new T.TorusGeometry(2.4, 0.09, 6, 16), garlandMat);
        garland.position.set(0, 4.0, z);
        hall.add(rafter, garland);
    }

    // Long Village Banquet Table + Welcoming Neighbor Silhouettes (InstancedMesh)
    const banquetTable = new T.Mesh(new T.BoxGeometry(2.6, 0.88, 16.0), beamMat);
    banquetTable.position.set(7.4, 0.44, -118);
    hall.add(banquetTable);

    const guestCount = 10;
    const guests = new T.InstancedMesh(
        new T.ConeGeometry(0.36, 1.08, 7),
        new T.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8, flatShading: true }),
        guestCount
    );
    const guestColor = new T.Color();
    const guestPalette = [0xea580c, 0x0284c7, 0x15803d, 0x7c3aed, 0xd97706];
    for (let g = 0; g < guestCount; g += 1) {
        const sideX = g % 2 === 0 ? 9.6 : -8.8;
        const z = -104 - Math.floor(g / 2) * 7.2;
        dummy.position.set(sideX, 0.54, z);
        dummy.rotation.set(0, sideX > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        guests.setMatrixAt(g, dummy.matrix);
        guestColor.setHex(guestPalette[g % guestPalette.length]);
        guests.setColorAt(g, guestColor);
    }
    guests.instanceMatrix.needsUpdate = true;
    if (guests.instanceColor) guests.instanceColor.needsUpdate = true;
    hall.add(guests);

    if (!isEco) {
        const hallLight = new T.PointLight(0xffb85c, 3.0, 26);
        hallLight.position.set(0, 3.8, -118);
        hall.add(hallLight);
    }
    scene.add(hall);

    // Gentle Companion Lamb trotting happily alongside the player from the start!
    const companionLamb = buildLowPolyLambGroup(T, true);
    companionLamb.position.set(-1.15, 0, 4.4);
    scene.add(companionLamb);
    world.companionLambGroup = companionLamb;

    // 3 Celebration Braziers inside the Village Hall (ignite bright flame cones on completion!)
    const brazierBowlMat = new T.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
    populateSequentialStations(T, scene, world, lv, [
        { id: 'brazier_porch', label: 'Light Porch Welcome Brazier', x: -4.2, z: -104.0 },
        { id: 'brazier_hearth', label: 'Light Hearthside Neighbors Brazier', x: 4.2, z: -116.0 },
        { id: 'brazier_feast', label: 'Light Banquet Feast Brazier', x: -3.8, z: -127.0 }
    ], (st) => {
        const stand = new T.Mesh(new T.CylinderGeometry(0.55, 0.36, 0.92, 8), brazierBowlMat);
        stand.position.set(st.x, 0.46, st.z);
        const flame = new T.Mesh(new T.ConeGeometry(0.42, 0.95, 7), new T.MeshBasicMaterial({ color: 0xf97316 }));
        flame.position.set(st.x, 1.32, st.z);
        flame.visible = false;
        scene.add(stand, flame);
        return { flame };
    });

    populateSuppliesList(T, scene, world, lv, [
        { key: 'fest_oil_1', label: 'Garland Oil Flask', x: -2.0, z: -16.0 },
        { key: 'fest_oil_2', label: 'Village Chime Bell', x: 2.0, z: -38.0 },
        { key: 'fest_oil_3', label: 'Feast Honey Jar', x: -2.0, z: -60.0 },
        { key: 'fest_oil_4', label: 'Homecoming Torch', x: 2.0, z: -82.0 }
    ]);

    // Homecoming Dawn Terrace & Flare
    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.6, 3.5, 28),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(0, 0.14, 1.4);
    const dawnBeam = new T.Mesh(
        new T.CylinderGeometry(0.7, 3.0, 22, 12, 1, true),
        new T.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.26, side: T.DoubleSide, depthWrite: false })
    );
    dawnBeam.position.set(0, 11, 0);
    goal.add(goalRing, dawnBeam);
    scene.add(goal);
    world.goalMarker = goal;
    world.dawnFlareMesh = dawnBeam;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xf59e0b, () => 0);
}

// ============================================================================
// 6. LOAVES & FISHES Lv 1 — Galilean Shore & Fishing Pier (lakeside_shore_gathering)
// ============================================================================
export function buildLakesideShoreDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildLakesideShoreDiorama';
    const goalZ = -96;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -16, maxX: 16, minZ: goalZ - 8, maxZ: 11 };

    // Sparkling Sea of Galilee water basin flanking the wooden pier (z = 10..-48)
    const lakeWater = new T.Mesh(
        new T.BoxGeometry(46, 0.14, 62),
        new T.MeshStandardMaterial({
            color: 0x0284c7,
            emissive: 0x0369a1,
            emissiveIntensity: 0.28,
            roughness: 0.18
        })
    );
    lakeWater.position.set(0, 0.02, -18);
    scene.add(lakeWater);

    // Timber Fishing Pier planks & wooden pilings (z = 9..-44, InstancedMesh)
    const plankCount = 22;
    const pierPlanks = new T.InstancedMesh(
        new T.BoxGeometry(8.4, 0.16, 2.2),
        new T.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.86 }),
        plankCount
    );
    const pierPosts = new T.InstancedMesh(
        new T.CylinderGeometry(0.18, 0.22, 1.8, 6),
        new T.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 }),
        plankCount
    );
    for (let i = 0; i < plankCount; i += 1) {
        const z = 8 - i * 2.45;
        dummy.position.set(0, 0.18, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pierPlanks.setMatrixAt(i, dummy.matrix);

        const side = i % 2 === 0 ? -1 : 1;
        dummy.position.set(side * 4.2, 0.8, z);
        dummy.updateMatrix();
        pierPosts.setMatrixAt(i, dummy.matrix);
    }
    pierPlanks.instanceMatrix.needsUpdate = true;
    pierPosts.instanceMatrix.needsUpdate = true;
    scene.add(pierPlanks, pierPosts);

    // Moored wooden fishing boats & drying net racks beside the pier
    const boatHullMat = new T.MeshStandardMaterial({ color: 0x7c4a22, roughness: 0.84 });
    const sailMat = new T.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.78 });
    const boatSpots = [
        { x: -7.8, z: -12, ry: 0.18 },
        { x: 8.0, z: -26, ry: -0.22 }
    ];
    for (let i = 0; i < boatSpots.length; i += 1) {
        const bs = boatSpots[i];
        const boat = new T.Group();
        boat.name = `galilee-boat-${i + 1}`;
        boat.position.set(bs.x, 0.14, bs.z);
        boat.rotation.y = bs.ry;
        const hull = new T.Mesh(new T.BoxGeometry(2.4, 0.75, 5.6), boatHullMat);
        hull.position.y = 0.35;
        const mast = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 3.2, 6), boatHullMat);
        mast.position.y = 1.8;
        const furledSail = new T.Mesh(new T.BoxGeometry(1.9, 0.32, 0.32), sailMat);
        furledSail.position.set(0, 2.5, 0);
        boat.add(hull, mast, furledSail);
        scene.add(boat);
    }

    // Woven fishnet drying racks & pebble-to-grass uphill trail (z = -46..-98)
    const uphillPath = new T.Mesh(
        new T.BoxGeometry(7.6, 0.12, 56),
        new T.MeshStandardMaterial({ color: 0xb99d7c, roughness: 0.92 })
    );
    uphillPath.position.set(0, 0.06, -72);
    scene.add(uphillPath);

    const netRackMat = new T.MeshStandardMaterial({ color: 0x92400e, roughness: 0.88 });
    const netMeshMat = new T.MeshBasicMaterial({ color: 0xd6d3d1, transparent: true, opacity: 0.55, side: T.DoubleSide });
    for (let n = 0; n < 2; n += 1) {
        const side = n === 0 ? -1 : 1;
        const rack = new T.Group();
        rack.position.set(side * 6.8, 0, -54 - n * 12);
        const frame = new T.Mesh(new T.BoxGeometry(0.2, 2.1, 4.2), netRackMat);
        frame.position.y = 1.05;
        const net = new T.Mesh(new T.BoxGeometry(0.06, 1.5, 3.8), netMeshMat);
        net.position.y = 1.05;
        rack.add(frame, net);
        scene.add(rack);
    }

    // Shoreline reed baskets & water jugs (InstancedMesh decorative props)
    const basketProps = new T.InstancedMesh(
        new T.CylinderGeometry(0.38, 0.28, 0.45, 8),
        new T.MeshStandardMaterial({ color: 0xb45309, roughness: 0.82 }),
        isEco ? 8 : 14
    );
    for (let i = 0; i < (isEco ? 8 : 14); i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        dummy.position.set(side * (3.4 + (i % 2) * 1.6), 0.34, -8 - i * 6.0);
        dummy.rotation.set(0, i * 0.5, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        basketProps.setMatrixAt(i, dummy.matrix);
    }
    basketProps.instanceMatrix.needsUpdate = true;
    scene.add(basketProps);

    populateSuppliesList(T, scene, world, lv, [
        { key: 'reed_basket', label: 'Woven Reed Basket', x: -4.8, z: -16.0 },
        { key: 'water_jug', label: 'Shoreline Water Jug', x: 5.2, z: -38.0 },
        { key: 'pier_lantern', label: 'Pier Mooring Lantern', x: -3.8, z: -54.0 }
    ]);

    const trailheadArch = new T.Group();
    trailheadArch.position.set(0, 0, goalZ);
    const postL = new T.Mesh(new T.CylinderGeometry(0.32, 0.38, 4.2, 7), boatHullMat);
    postL.position.set(-3.4, 2.1, 0);
    const postR = new T.Mesh(new T.CylinderGeometry(0.32, 0.38, 4.2, 7), boatHullMat);
    postR.position.set(3.4, 2.1, 0);
    const crossBeam = new T.Mesh(new T.BoxGeometry(8.0, 0.65, 0.8), boatHullMat);
    crossBeam.position.set(0, 4.2, 0);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.5, 3.3, 28),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.82, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(0, 0.09, 1.4);
    trailheadArch.add(postL, postR, crossBeam, goalRing);
    scene.add(trailheadArch);
    world.goalMarker = trailheadArch;

    wireStandardDioramaTail(ctx, scene, world, lv, 0x0284c7, () => 0);
}

// ============================================================================
// 7. LOAVES & FISHES Lv 2 — Terrace Supply Camp (hillside_market_supplies)
// ============================================================================
export function buildHillsideMarketSuppliesDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildHillsideMarketSuppliesDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -17, maxX: 17, minZ: goalZ - 8, maxZ: 12 };

    // Packed earth camp avenue
    const campGround = new T.Mesh(
        new T.BoxGeometry(11.0, 0.1, trailLen + 12),
        new T.MeshStandardMaterial({ color: 0xb08d63, roughness: 0.94 })
    );
    campGround.position.set(0, 0.04, 6 - trailLen * 0.5);
    scene.add(campGround);

    // Walled camp perimeter (low cut-away front entrance walls <= 0.95m)
    const wallMat = new T.MeshStandardMaterial({ color: 0xc2a378, roughness: 0.9 });
    const leftWall = new T.Mesh(new T.BoxGeometry(0.75, 1.7, trailLen + 6), wallMat);
    leftWall.position.set(-15.5, 0.85, 6 - trailLen * 0.5);
    const rightWall = new T.Mesh(new T.BoxGeometry(0.75, 1.7, trailLen + 6), wallMat);
    rightWall.position.set(15.5, 0.85, 6 - trailLen * 0.5);
    const frontL = new T.Mesh(new T.BoxGeometry(8.4, 0.9, 0.7), wallMat);
    frontL.position.set(-10.8, 0.45, 7.2);
    const frontR = new T.Mesh(new T.BoxGeometry(8.4, 0.9, 0.7), wallMat);
    frontR.position.set(10.8, 0.45, 7.2);
    scene.add(leftWall, rightWall, frontL, frontR);

    // Outdoor canvas tents & market stalls (InstancedMesh canopies + crates)
    const tentCount = isEco ? 8 : 12;
    const tentCanopies = new T.InstancedMesh(
        new T.ConeGeometry(2.6, 1.8, 4),
        new T.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 }),
        tentCount
    );
    const crates = new T.InstancedMesh(
        new T.BoxGeometry(1.3, 0.95, 1.3),
        new T.MeshStandardMaterial({ color: 0x7c4a22, roughness: 0.88 }),
        tentCount
    );
    const tentColor = new T.Color();
    const canopyHex = [0xd97706, 0x0284c7, 0x15803d, 0xb45309];
    for (let i = 0; i < tentCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -12 - i * (trailLen / tentCount) * 0.9;
        dummy.position.set(side * 9.2, 2.2, z);
        dummy.rotation.set(0, Math.PI / 4, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tentCanopies.setMatrixAt(i, dummy.matrix);
        tentColor.setHex(canopyHex[i % canopyHex.length]);
        tentCanopies.setColorAt(i, tentColor);

        dummy.position.set(side * 6.8, 0.48, z + 1.2);
        dummy.rotation.set(0, i * 0.3, 0);
        dummy.updateMatrix();
        crates.setMatrixAt(i, dummy.matrix);
    }
    tentCanopies.instanceMatrix.needsUpdate = true;
    if (tentCanopies.instanceColor) tentCanopies.instanceColor.needsUpdate = true;
    crates.instanceMatrix.needsUpdate = true;
    scene.add(tentCanopies, crates);

    // Wooden vendor handcarts with spoked wheels
    const cartMat = new T.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.86 });
    for (let c = 0; c < 3; c += 1) {
        const side = c % 2 === 0 ? 1 : -1;
        const cart = new T.Group();
        cart.position.set(side * 6.4, 0, -24 - c * 34);
        const bed = new T.Mesh(new T.BoxGeometry(2.0, 0.45, 3.2), cartMat);
        bed.position.y = 0.72;
        const wheelL = new T.Mesh(new T.CylinderGeometry(0.52, 0.52, 0.16, 10), cartMat);
        wheelL.rotation.z = Math.PI / 2;
        wheelL.position.set(-1.08, 0.52, 0);
        const wheelR = new T.Mesh(new T.CylinderGeometry(0.52, 0.52, 0.16, 10), cartMat);
        wheelR.rotation.z = Math.PI / 2;
        wheelR.position.set(1.08, 0.52, 0);
        cart.add(bed, wheelL, wheelR);
        scene.add(cart);
    }

    // 5 barley loaves & 2 fish tokens vs decoy gold coins
    populateSuppliesList(T, scene, world, lv, [
        { key: 'barley_loaves_a', label: 'Three Warm Barley Loaves', x: -4.2, z: -20.0 },
        { key: 'barley_loaves_b', label: 'Two Barley Loaves', x: 4.4, z: -48.0 },
        { key: 'small_fish_a', label: 'First Small Dried Fish', x: -4.0, z: -72.0 },
        { key: 'small_fish_b', label: 'Second Small Dried Fish', x: 4.2, z: -96.0 }
    ], 0xfbbf24, 0xd97706);

    const goldCoinMat = new T.MeshBasicMaterial({ color: 0xa855f7 });
    for (let i = 0; i < 3; i += 1) {
        const z = -28 - i * 30;
        const x = i % 2 === 0 ? 7.2 : -7.2;
        const coin = new T.Mesh(new T.CylinderGeometry(0.36, 0.36, 0.12, 10), goldCoinMat);
        coin.rotation.x = Math.PI / 2;
        coin.position.set(x, 0.95, z);
        scene.add(coin);
        world.detourGems.push({ mesh: coin, collected: false, x, z });
    }

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const bannerArch = new T.Mesh(new T.BoxGeometry(7.8, 0.85, 1.0), cartMat);
    bannerArch.position.set(0, 4.1, 0);
    const pL = new T.Mesh(new T.CylinderGeometry(0.28, 0.32, 4.1, 7), cartMat);
    pL.position.set(-3.4, 2.05, 0);
    const pR = new T.Mesh(new T.CylinderGeometry(0.28, 0.32, 4.1, 7), cartMat);
    pR.position.set(3.4, 2.05, 0);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.5, 3.3, 28),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.82, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(0, 0.09, 1.4);
    goal.add(pL, pR, bannerArch, goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xf59e0b, () => 0);
}

// ============================================================================
// 8. LOAVES & FISHES Lv 3 — Grassy Amphitheater & Seating Rings (amphitheater_seating)
// ============================================================================
export function buildAmphitheaterSeatingDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildAmphitheaterSeatingDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -19, maxX: 19, minZ: goalZ - 8, maxZ: 12 };

    // Central grassy amphitheater aisle
    const grassAisle = new T.Mesh(
        new T.BoxGeometry(7.0, 0.1, trailLen + 14),
        new T.MeshStandardMaterial({ color: 0x3f7d40, roughness: 0.94 })
    );
    grassAisle.position.set(0, 0.04, 6 - trailLen * 0.5);
    scene.add(grassAisle);

    // Tiered semi-circular hillside turf benches (InstancedMesh)
    const benchCount = isEco ? 24 : 36;
    const turfBenches = new T.InstancedMesh(
        new T.BoxGeometry(4.2, 0.55, 1.4),
        new T.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.9 }),
        benchCount
    );
    for (let i = 0; i < benchCount; i += 1) {
        const tier = i % 3;
        const side = i % 2 === 0 ? -1 : 1;
        const z = -10 - Math.floor(i / 2) * (isEco ? 9.5 : 6.4);
        const radiusX = 6.8 + tier * 2.6;
        dummy.position.set(side * radiusX, 0.28 + tier * 0.36, z);
        dummy.rotation.set(0, side * -0.34, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        turfBenches.setMatrixAt(i, dummy.matrix);
    }
    turfBenches.instanceMatrix.needsUpdate = true;
    scene.add(turfBenches);

    // 4 Campfire Seating Circles populated with seated family silhouettes (InstancedMesh)
    const circleCenters = [
        { x: -8.2, z: -18 },
        { x: 8.2, z: -46 },
        { x: -8.2, z: -72 },
        { x: 8.2, z: -102 }
    ];
    const perCircle = 6;
    const seatedPeople = new T.InstancedMesh(
        new T.ConeGeometry(0.32, 0.92, 6),
        new T.MeshStandardMaterial({ color: 0xd97706, roughness: 0.82, flatShading: true }),
        circleCenters.length * perCircle
    );
    const pColor = new T.Color();
    const robeColors = [0xd97706, 0x0284c7, 0x15803d, 0x7c3aed, 0xe11d48, 0x0d9488];
    let pIdx = 0;
    for (let c = 0; c < circleCenters.length; c += 1) {
        const cc = circleCenters[c];
        const fire = new T.Mesh(new T.ConeGeometry(0.38, 0.85, 6), new T.MeshBasicMaterial({ color: 0xf97316 }));
        fire.position.set(cc.x, 0.44, cc.z);
        const fireRing = new T.Mesh(
            new T.RingGeometry(1.7, 2.2, 22),
            new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.52, side: T.DoubleSide })
        );
        fireRing.rotation.x = -Math.PI / 2;
        fireRing.position.set(cc.x, 0.08, cc.z);
        scene.add(fire, fireRing);

        for (let k = 0; k < perCircle; k += 1) {
            const ang = (k / perCircle) * Math.PI * 2;
            dummy.position.set(cc.x + Math.cos(ang) * 1.95, 0.46, cc.z + Math.sin(ang) * 1.95);
            dummy.rotation.set(0, -ang, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            seatedPeople.setMatrixAt(pIdx, dummy.matrix);
            pColor.setHex(robeColors[(c + k) % robeColors.length]);
            seatedPeople.setColorAt(pIdx, pColor);
            pIdx += 1;
        }
    }
    seatedPeople.instanceMatrix.needsUpdate = true;
    if (seatedPeople.instanceColor) seatedPeople.instanceColor.needsUpdate = true;
    scene.add(seatedPeople);

    // 2 Interactive Aisle Divider Levers opening seating walkways
    populateInteractiveLevers(T, scene, world, lv, [
        { id: 'aisle-lower', label: 'Lower Seating Divider Lever', leverX: -5.2, leverZ: -24.5, bridgeX: 0, bridgeZ: -30.5 },
        { id: 'aisle-upper', label: 'Upper Terrace Divider Lever', leverX: 5.2, leverZ: -78.5, bridgeX: 0, bridgeZ: -84.5 }
    ], 0x365314, 0x92400e);

    populateSuppliesList(T, scene, world, lv, [
        { key: 'mat_1', label: 'Woven Grass Mat', x: -2.2, z: -16.0 },
        { key: 'mat_2', label: 'Campfire Water Pitcher', x: 2.2, z: -48.0 },
        { key: 'mat_3', label: 'Olive Shade Branch', x: -2.2, z: -68.0 },
        { key: 'mat_4', label: 'Hillside Lantern', x: 2.2, z: -112.0 }
    ]);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const podium = new T.Mesh(
        new T.CylinderGeometry(2.4, 2.8, 0.45, 12),
        new T.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.86 })
    );
    podium.position.set(0, 0.22, -1.2);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.6, 3.4, 28),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.84, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(0, 0.09, 1.4);
    goal.add(podium, goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0x16a34a, () => 0);
}

// ============================================================================
// 9. LOAVES & FISHES Lv 4 — Stewardship Lanes & Serving Plaza (sharing_lanes_courtyard)
// ============================================================================
export function buildSharingLanesCourtyardDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildSharingLanesCourtyardDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -18, maxX: 18, minZ: goalZ - 8, maxZ: 12 };

    // Stone-and-turf Serving Plaza tiles (InstancedMesh)
    const tileCount = 46;
    const plazaTiles = new T.InstancedMesh(
        new T.BoxGeometry(14.2, 0.12, 3.1),
        new T.MeshStandardMaterial({ color: 0xd6c7b2, roughness: 0.88 }),
        tileCount
    );
    for (let i = 0; i < tileCount; i += 1) {
        dummy.position.set(0, 0.05, 8 - i * 3.25);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        plazaTiles.setMatrixAt(i, dummy.matrix);
    }
    plazaTiles.instanceMatrix.needsUpdate = true;
    scene.add(plazaTiles);

    // Central Blessing Table near plaza entry (draped linen cloth + stacked bread baskets)
    const woodMat = new T.MeshStandardMaterial({ color: 0x7c4a22, roughness: 0.84 });
    const linenMat = new T.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.78 });
    const blessingTable = new T.Group();
    blessingTable.name = 'central-blessing-table';
    blessingTable.position.set(-4.6, 0, -10.5);
    const tableBase = new T.Mesh(new T.BoxGeometry(3.4, 0.92, 2.0), woodMat);
    tableBase.position.y = 0.46;
    const cloth = new T.Mesh(new T.BoxGeometry(3.55, 0.16, 2.15), linenMat);
    cloth.position.y = 0.96;
    const breadPile = new T.Mesh(
        new T.DodecahedronGeometry(0.45, 0),
        new T.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35 })
    );
    breadPile.position.y = 1.28;
    blessingTable.add(tableBase, cloth, breadPile);
    scene.add(blessingTable);

    // 3 Radiating Serving Aisles: East Terrace, South Shade, North Ridge
    const stoneMat = new T.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88 });
    const canopyMat = new T.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85, flatShading: true });

    // East Terrace Aisle (x = +10, z = -42)
    const eastAisle = new T.Group();
    eastAisle.name = 'aisle-east-terrace';
    eastAisle.position.set(10.2, 0, -42);
    const eastPlatform = new T.Mesh(new T.BoxGeometry(6.2, 0.32, 9.0), stoneMat);
    eastPlatform.position.y = 0.16;
    const eastTable = new T.Mesh(new T.BoxGeometry(1.8, 0.85, 5.2), woodMat);
    eastTable.position.set(0.8, 0.7, 0);
    eastAisle.add(eastPlatform, eastTable);
    scene.add(eastAisle);

    // South Shade Arbor Aisle (x = -10, z = -80)
    const southAisle = new T.Group();
    southAisle.name = 'aisle-south-shade';
    southAisle.position.set(-10.2, 0, -80);
    const arborRoof = new T.Mesh(new T.ConeGeometry(3.8, 1.8, 6), canopyMat);
    arborRoof.position.y = 3.1;
    const arborPost = new T.Mesh(new T.CylinderGeometry(0.28, 0.34, 2.5, 7), woodMat);
    arborPost.position.y = 1.25;
    southAisle.add(arborRoof, arborPost);
    scene.add(southAisle);

    // North Ridge Overlook Aisle (x = 0, z = -122)
    const northAisle = new T.Group();
    northAisle.name = 'aisle-north-ridge';
    northAisle.position.set(0, 0, -122);
    const benchL = new T.Mesh(new T.BoxGeometry(3.8, 0.55, 1.1), woodMat);
    benchL.position.set(-5.6, 0.28, 0);
    const benchR = new T.Mesh(new T.BoxGeometry(3.8, 0.55, 1.1), woodMat);
    benchR.position.set(5.6, 0.28, 0);
    northAisle.add(benchL, benchR);
    scene.add(northAisle);

    // Crisp 3D basket carry indicator beside player avatar!
    attachBasketCarryIndicator(T, world);

    // 3 Sequential Serving Stations across the 3 aisles
    populateSequentialStations(T, scene, world, lv, [
        { id: 'aisle_east', label: 'Serve East Terrace Families', x: 5.6, z: -42.0 },
        { id: 'aisle_south', label: 'Serve South Shade Circle', x: -5.6, z: -80.0 },
        { id: 'aisle_north', label: 'Serve North Ridge Overlook', x: 0.0, z: -122.0 }
    ]);

    populateSuppliesList(T, scene, world, lv, [
        { key: 'tray_1', label: 'Blessed Barley Basket', x: -3.2, z: -18.0 },
        { key: 'tray_2', label: 'East Terrace Pitcher', x: 3.6, z: -56.0 },
        { key: 'tray_3', label: 'Shade Arbor Loaves', x: -3.4, z: -94.0 },
        { key: 'tray_4', label: 'North Ridge Sharing Bowl', x: 3.2, z: -116.0 }
    ], 0xfbbf24, 0xd97706);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const pL = new T.Mesh(new T.BoxGeometry(1.1, 4.4, 1.1), stoneMat);
    pL.position.set(-3.4, 2.2, 0);
    const pR = new T.Mesh(new T.BoxGeometry(1.1, 4.4, 1.1), stoneMat);
    pR.position.set(3.4, 2.2, 0);
    const lintel = new T.Mesh(new T.BoxGeometry(8.0, 0.9, 1.3), woodMat);
    lintel.position.set(0, 4.4, 0);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.6, 3.4, 28),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.84, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(0, 0.09, 1.4);
    goal.add(pL, pR, lintel, goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    if (!isEco) {
        const plazaSun = new T.PointLight(0xfef08a, 2.0, 28);
        plazaSun.position.set(0, 6.2, -72);
        scene.add(plazaSun);
    }

    wireStandardDioramaTail(ctx, scene, world, lv, 0xf59e0b, () => 0);
}

// ============================================================================
// 10. LOAVES & FISHES Lv 5 — Sunset Meadow & Storehouse (twelve_baskets_finale)
// ============================================================================
export function buildTwelveBasketsFinaleDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildTwelveBasketsFinaleDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -15, maxX: 15, minZ: goalZ - 8, maxZ: 12 };

    // Golden-hour meadow stepping path (z = 8..-94)
    const meadowWalk = new T.Mesh(
        new T.BoxGeometry(9.6, 0.1, 104),
        new T.MeshStandardMaterial({ color: 0x7c8c42, roughness: 0.94 })
    );
    meadowWalk.position.set(0, 0.04, -44);
    scene.add(meadowWalk);

    // Golden wheat sheaves lining sunset meadow (InstancedMesh)
    const sheafCount = isEco ? 14 : 22;
    const sheaves = new T.InstancedMesh(
        new T.ConeGeometry(0.48, 1.35, 6),
        new T.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.84 }),
        sheafCount
    );
    for (let i = 0; i < sheafCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -4 - (i / sheafCount) * 88;
        dummy.position.set(side * (5.8 + (i % 2) * 1.4), 0.68, z);
        dummy.rotation.set(0, i * 0.4, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        sheaves.setMatrixAt(i, dummy.matrix);
    }
    sheaves.instanceMatrix.needsUpdate = true;
    scene.add(sheaves);

    // Timber-and-Stone Storehouse Pavilion (x = -12.6..12.6, z = -96..-140)
    const storehouse = new T.Group();
    storehouse.name = 'twelve-baskets-storehouse';
    const stoneFloorMat = new T.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.88 });
    const stoneWallMat = new T.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.9 });
    const cedarMat = new T.MeshStandardMaterial({ color: 0x7c4a22, roughness: 0.84 });

    const floor = new T.Mesh(new T.BoxGeometry(24.8, 0.18, 44), stoneFloorMat);
    floor.position.set(0, 0.09, -118);
    const westWall = new T.Mesh(new T.BoxGeometry(0.6, 4.1, 44), stoneWallMat);
    westWall.position.set(-12.3, 2.05, -118);
    const eastWall = new T.Mesh(new T.BoxGeometry(0.6, 4.1, 44), stoneWallMat);
    eastWall.position.set(12.3, 2.05, -118);
    // Low cut-away front stone walls (<= 0.95m) for unobstructed sightlines
    const frontL = new T.Mesh(new T.BoxGeometry(7.6, 0.92, 0.6), stoneWallMat);
    frontL.position.set(-8.5, 0.46, -96);
    const frontR = new T.Mesh(new T.BoxGeometry(7.6, 0.92, 0.6), stoneWallMat);
    frontR.position.set(8.5, 0.46, -96);
    storehouse.add(floor, westWall, eastWall, frontL, frontR);

    // Cedar storage shelves, crates & warm lantern rafters
    for (let r = 0; r < 4; r += 1) {
        const rafter = new T.Mesh(new T.BoxGeometry(24.8, 0.32, 0.42), cedarMat);
        rafter.position.set(0, 4.3, -102 - r * 10.5);
        storehouse.add(rafter);
    }
    const westShelf = new T.Mesh(new T.BoxGeometry(1.8, 2.4, 24), cedarMat);
    westShelf.position.set(-10.4, 1.2, -116);
    const eastShelf = new T.Mesh(new T.BoxGeometry(1.8, 2.4, 24), cedarMat);
    eastShelf.position.set(10.4, 1.2, -116);
    storehouse.add(westShelf, eastShelf);

    if (!isEco) {
        const warmPavilionLight = new T.PointLight(0xfde047, 3.1, 28);
        warmPavilionLight.position.set(0, 3.9, -116);
        storehouse.add(warmPavilionLight);
    }
    scene.add(storehouse);

    // Basket carry indicator + 3 brisk 4-basket clusters (0/12 -> 4/12 -> 8/12 -> 12/12)
    attachBasketCarryIndicator(T, world);
    world.storehouseBasketClusters = [];

    const wickerMat = new T.MeshStandardMaterial({
        color: 0xd97706,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.45,
        roughness: 0.72
    });
    populateSequentialStations(T, scene, world, lv, [
        { id: 'baskets_meadow', label: 'Gather Meadow Baskets 1–4 (4/12)', x: -4.2, z: -102.0 },
        { id: 'baskets_porch', label: 'Gather Porch Baskets 5–8 (8/12)', x: 4.2, z: -115.0 },
        { id: 'baskets_shelves', label: 'Store Pavilion Baskets 9–12 (12/12)', x: -3.8, z: -127.0 }
    ], (st, clusterIdx) => {
        const clusterGroup = new T.Group();
        clusterGroup.name = `twelve-baskets-cluster-${clusterIdx + 1}`;
        clusterGroup.position.set(st.x, 0, st.z);
        for (let b = 0; b < 4; b += 1) {
            const ang = (b / 4) * Math.PI * 2 + 0.4;
            const bMesh = new T.Mesh(new T.CylinderGeometry(0.32, 0.24, 0.36, 8), wickerMat);
            bMesh.position.set(Math.cos(ang) * 0.75, 0.22, Math.sin(ang) * 0.75);
            clusterGroup.add(bMesh);
        }
        scene.add(clusterGroup);
        world.storehouseBasketClusters.push(clusterGroup);
        return { basketCluster: clusterGroup, basketsAdded: 4 };
    });

    populateSuppliesList(T, scene, world, lv, [
        { key: 'meadow_loaf_1', label: 'Meadow Leftover Loaf', x: -2.2, z: -16.0 },
        { key: 'meadow_loaf_2', label: 'Woven Basket Lid', x: 2.2, z: -38.0 },
        { key: 'meadow_loaf_3', label: 'Golden Barley Bundle', x: -2.2, z: -60.0 },
        { key: 'meadow_loaf_4', label: 'Storehouse Tally Scroll', x: 2.2, z: -82.0 }
    ], 0xfbbf24, 0xd97706);

    // Sunset Abundance Terrace & Flare
    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.6, 3.5, 28),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(0, 0.14, 1.4);
    const sunsetBeam = new T.Mesh(
        new T.CylinderGeometry(0.7, 3.0, 22, 12, 1, true),
        new T.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false })
    );
    sunsetBeam.position.set(0, 11, 0);
    goal.add(goalRing, sunsetBeam);
    scene.add(goal);
    world.goalMarker = goal;
    world.dawnFlareMesh = sunsetBeam;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xd97706, () => 0);
}

export const WAVE1B_DIORAMA_BUILDERS = Object.freeze({
    sheepfold_yard: buildSheepfoldYardDiorama,
    hillside_terraces: buildHillsideTerracesDiorama,
    misty_thicket_search: buildMistyThicketSearchDiorama,
    cliff_cave_alcoves: buildCliffCaveAlcovesDiorama,
    village_feast_return: buildVillageFeastReturnDiorama,
    lakeside_shore_gathering: buildLakesideShoreDiorama,
    hillside_market_supplies: buildHillsideMarketSuppliesDiorama,
    amphitheater_seating: buildAmphitheaterSeatingDiorama,
    sharing_lanes_courtyard: buildSharingLanesCourtyardDiorama,
    twelve_baskets_finale: buildTwelveBasketsFinaleDiorama
});

export function buildWave1BDiorama(dioramaType, ctx) {
    const key = String(dioramaType || '').trim();
    const builder = WAVE1B_DIORAMA_BUILDERS[key];
    if (typeof builder !== 'function') {
        return false;
    }
    builder(ctx);
    return true;
}

export const KoinoniaStoryDioramasW1B = Object.freeze({
    WAVE1B_DIORAMA_BUILDERS,
    buildWave1BDiorama,
    buildSheepfoldYardDiorama,
    buildHillsideTerracesDiorama,
    buildMistyThicketSearchDiorama,
    buildCliffCaveAlcovesDiorama,
    buildVillageFeastReturnDiorama,
    buildLakesideShoreDiorama,
    buildHillsideMarketSuppliesDiorama,
    buildAmphitheaterSeatingDiorama,
    buildSharingLanesCourtyardDiorama,
    buildTwelveBasketsFinaleDiorama
});

if (typeof window !== 'undefined') {
    window.KoinoniaStoryDioramasW1B = KoinoniaStoryDioramasW1B;
}

export default KoinoniaStoryDioramasW1B;
