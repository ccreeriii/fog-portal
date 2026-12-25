/* ==========================================================================
   FOG Portal v179 — Koinonia Story Rescue Modular Wave 2A Diorama Builder Pack
   public/js/koinonia-story-dioramas-w2a.js

   Zero-dependency ES module (with window.KoinoniaStoryDioramasW2A attachment)
   providing 10 genuinely distinct 3D diorama worlds for:
   - Road to Emmaus (Luke 24:13–35):
     1. buildEmmausGateDepartureDiorama (emmaus_gate_departure)
     2. buildEmmausWaystonePathDiorama  (emmaus_waystone_path)
     3. buildEmmausScrollTerraceDiorama (emmaus_scroll_terrace)
     4. buildEmmausDuskCrossroadDiorama (emmaus_dusk_crossroad)
     5. buildEmmausHearthTableDiorama   (emmaus_hearth_table)
   - Parable of the Sower (Matthew 13:1–23):
     6. buildSowerFieldShedDiorama      (sower_field_shed)
     7. buildSowerFootpathEdgesDiorama  (sower_footpath_edges)
     8. buildSowerRockyTerraceDiorama   (sower_rocky_terrace)
     9. buildSowerThornPatchDiorama     (sower_thorn_patch)
    10. buildSowerHarvestBarnDiorama    (sower_harvest_barn)

   Signature Touches:
   - Road to Emmaus: warm companion traveler silhouette walking beside/behind
     the player & soft golden lantern glow blooming inside emmaus_hearth_table
     as hospitality stations finish.
   - Parable of the Sower: crisp 3D soil/growth stage visual indicators
     (seed -> sprout -> golden wheat) popping up inside sower_rocky_terrace &
     sower_harvest_barn as levers/stations complete.

   Technical & Mobile GPU Guardrails:
   - Vendored local Three.js (/vendor/three/three.module.min.js) — zero external CDNs.
   - InstancedMesh for repetitive architecture, olive trees, lanterns, fences & wheat.
   - Low cut-away front walls (<= 1.05m) for clean portrait & landscape sightlines.
   - Zero per-frame heap allocations; every object added to scene for full dispose().
   ========================================================================== */

import * as ImportedTHREE from '/vendor/three/three.module.min.js';

function resolveThree(ctx) {
    if (ctx && ctx.THREE) return ctx.THREE;
    if (typeof ImportedTHREE !== 'undefined' && ImportedTHREE) return ImportedTHREE;
    if (typeof globalThis !== 'undefined' && globalThis.THREE) return globalThis.THREE;
    throw new Error('Three.js runtime is required for Wave 2A Story Dioramas');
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

function populateSuppliesList(T, scene, world, lv, fallbackCoords, colorHex = 0xf59e0b, emissiveHex = 0xd97706) {
    const specs = Array.isArray(lv && lv.supplies) && lv.supplies.length > 0
        ? lv.supplies
        : fallbackCoords;
    const itemMat = new T.MeshStandardMaterial({
        color: colorHex,
        emissive: emissiveHex,
        emissiveIntensity: 0.6,
        roughness: 0.34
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

function populateDetourTokens(T, scene, world, coords, colorHex = 0xfacc15, emissiveHex = 0xca8a04) {
    const mat = new T.MeshStandardMaterial({
        color: colorHex,
        emissive: emissiveHex,
        emissiveIntensity: 0.52,
        roughness: 0.25
    });
    for (let i = 0; i < coords.length; i += 1) {
        const pt = coords[i];
        const coin = new T.Mesh(new T.TorusGeometry(0.36, 0.11, 8, 14), mat);
        coin.position.set(pt.x, 0.95, pt.z);
        scene.add(coin);
        world.detourGems.push({
            mesh: coin,
            collected: false,
            x: pt.x,
            z: pt.z
        });
    }
}

function populateInteractiveLevers(T, scene, world, lv, fallbackSpecs, trenchColorHex = 0x475569, plankColorHex = 0x854d0e, extraFn = null) {
    const specs = Array.isArray(lv && lv.bridgeLevers) && lv.bridgeLevers.length > 0
        ? lv.bridgeLevers
        : fallbackSpecs;
    const trenchMat = new T.MeshStandardMaterial({
        color: trenchColorHex,
        emissive: trenchColorHex,
        emissiveIntensity: 0.16,
        roughness: 0.62
    });
    const plankMat = new T.MeshStandardMaterial({ color: plankColorHex, roughness: 0.84 });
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

        const extra = typeof extraFn === 'function' ? extraFn(spec, i) : null;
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
            extra,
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

/**
 * Signature Road to Emmaus touch: warm companion traveler silhouette walking
 * beside/behind the player with a soft amber mantle, hood, and gentle halo.
 */
function buildEmmausCompanionTraveler(T, scene, world, x, z) {
    const comp = new T.Group();
    comp.name = 'emmaus-companion-traveler';
    const cloakMat = new T.MeshStandardMaterial({
        color: 0xd97706,
        emissive: 0x92400e,
        emissiveIntensity: 0.28,
        roughness: 0.76
    });
    const tunicMat = new T.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.22,
        roughness: 0.7
    });
    const staffMat = new T.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });

    const robe = new T.Mesh(new T.CylinderGeometry(0.28, 0.46, 1.32, 8), cloakMat);
    robe.position.y = 0.68;
    const mantle = new T.Mesh(new T.ConeGeometry(0.42, 0.56, 8), tunicMat);
    mantle.position.y = 1.08;
    const head = new T.Mesh(new T.SphereGeometry(0.24, 9, 7), tunicMat);
    head.position.y = 1.54;
    const staff = new T.Mesh(new T.CylinderGeometry(0.04, 0.05, 1.72, 6), staffMat);
    staff.position.set(0.38, 0.88, 0.14);
    const lanternOrb = new T.Mesh(
        new T.OctahedronGeometry(0.14, 0),
        new T.MeshBasicMaterial({ color: 0xfef08a })
    );
    lanternOrb.position.set(-0.36, 1.06, 0.22);
    const halo = new T.Mesh(
        new T.RingGeometry(0.56, 0.76, 20),
        new T.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.52, side: T.DoubleSide })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.08;

    comp.add(robe, mantle, head, staff, lanternOrb, halo);
    comp.position.set(x, 0, z);
    scene.add(comp);
    world.companionGroup = comp;
    world.emmausCompanionGroup = comp;
    return comp;
}

/**
 * Signature Parable of the Sower touch: crisp 3D growth plot with discrete
 * visual stages (seed -> sprout -> golden wheat) toggled via visibility/scale
 * with zero per-frame allocations.
 */
function buildSowerGrowthPlot(T, scene, world, x, z, idLabel) {
    const plot = new T.Group();
    plot.name = `sower-growth-plot-${idLabel}`;
    plot.position.set(x, 0, z);

    const bedMat = new T.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.94 });
    const seedMat = new T.MeshStandardMaterial({ color: 0xfde047, emissive: 0xca8a04, emissiveIntensity: 0.45 });
    const sproutMat = new T.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.35 });
    const wheatMat = new T.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.45 });

    const soilBed = new T.Mesh(new T.BoxGeometry(2.8, 0.22, 2.2), bedMat);
    soilBed.position.y = 0.11;
    plot.add(soilBed);

    const seedGroup = new T.Group();
    seedGroup.name = 'growth-stage-seed';
    for (let i = 0; i < 5; i += 1) {
        const s = new T.Mesh(new T.SphereGeometry(0.09, 6, 5), seedMat);
        s.position.set(-0.9 + i * 0.45, 0.26, (i % 2 === 0 ? -0.35 : 0.35));
        seedGroup.add(s);
    }
    seedGroup.visible = true;

    const sproutGroup = new T.Group();
    sproutGroup.name = 'growth-stage-sprout';
    for (let i = 0; i < 5; i += 1) {
        const stem = new T.Mesh(new T.ConeGeometry(0.14, 0.62, 6), sproutMat);
        stem.position.set(-0.9 + i * 0.45, 0.52, (i % 2 === 0 ? -0.32 : 0.32));
        sproutGroup.add(stem);
    }
    sproutGroup.visible = false;

    const wheatGroup = new T.Group();
    wheatGroup.name = 'growth-stage-wheat';
    for (let i = 0; i < 6; i += 1) {
        const stalk = new T.Mesh(new T.ConeGeometry(0.22, 1.38, 6), wheatMat);
        stalk.position.set(-1.0 + i * 0.4, 0.9, (i % 2 === 0 ? -0.34 : 0.34));
        wheatGroup.add(stalk);
    }
    wheatGroup.visible = false;

    plot.add(seedGroup, sproutGroup, wheatGroup);
    scene.add(plot);

    if (!Array.isArray(world.growthStagePlots)) {
        world.growthStagePlots = [];
    }
    const entry = {
        id: idLabel,
        group: plot,
        seedGroup,
        sproutGroup,
        wheatGroup,
        stage: 0 // 0=seed, 1=sprout, 2=golden wheat
    };
    world.growthStagePlots.push(entry);
    return entry;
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
// 1. ROAD TO EMMAUS Lv 1 — Jerusalem Outer Gate (emmaus_gate_departure)
// ============================================================================
export function buildEmmausGateDepartureDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildEmmausGateDepartureDiorama';
    const goalZ = -96;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -15.5, maxX: 15.5, minZ: goalZ - 8, maxZ: 11 };

    // Cobblestone courtyard & outer road slabs (InstancedMesh)
    const slabCount = 40;
    const slabMesh = new T.InstancedMesh(
        new T.BoxGeometry(7.2, 0.12, 2.55),
        new T.MeshStandardMaterial({ color: 0xb8a387, roughness: 0.92 }),
        slabCount
    );
    for (let i = 0; i < slabCount; i += 1) {
        dummy.position.set(0, 0.06, 8 - i * 2.65);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        slabMesh.setMatrixAt(i, dummy.matrix);
    }
    slabMesh.instanceMatrix.needsUpdate = true;
    scene.add(slabMesh);

    // Walled Jerusalem Outer Gate courtyard with low cut-away front walls (<= 0.96m)
    const courtyard = new T.Group();
    courtyard.name = 'emmaus-outer-gate-courtyard';
    const limestoneMat = new T.MeshStandardMaterial({ color: 0xd6c7b2, roughness: 0.9 });
    const trimMat = new T.MeshStandardMaterial({ color: 0xa89275, roughness: 0.88 });
    const woodMat = new T.MeshStandardMaterial({ color: 0x7c4a22, roughness: 0.85 });

    const westWall = new T.Mesh(new T.BoxGeometry(0.9, 3.8, 52), limestoneMat);
    westWall.position.set(-12.2, 1.9, -20);
    const eastWall = new T.Mesh(new T.BoxGeometry(0.9, 3.8, 52), limestoneMat);
    eastWall.position.set(12.2, 1.9, -20);
    const frontCutL = new T.Mesh(new T.BoxGeometry(8.2, 0.94, 0.7), limestoneMat);
    frontCutL.position.set(-8.1, 0.47, 6.2);
    const frontCutR = new T.Mesh(new T.BoxGeometry(8.2, 0.94, 0.7), limestoneMat);
    frontCutR.position.set(8.1, 0.47, 6.2);
    courtyard.add(westWall, eastWall, frontCutL, frontCutR);

    // Monumental Jerusalem Gate Archway straddling the courtyard exit
    const archL = new T.Mesh(new T.BoxGeometry(2.8, 5.4, 2.4), trimMat);
    archL.position.set(-5.8, 2.7, -46);
    const archR = new T.Mesh(new T.BoxGeometry(2.8, 5.4, 2.4), trimMat);
    archR.position.set(5.8, 2.7, -46);
    const archBeam = new T.Mesh(new T.BoxGeometry(14.8, 1.5, 2.5), limestoneMat);
    archBeam.position.set(0, 5.8, -46);
    courtyard.add(archL, archR, archBeam);
    scene.add(courtyard);

    // Traveler wooden benches, satchels & Roman mile markers (InstancedMesh)
    const benchCount = isEco ? 6 : 10;
    const benches = new T.InstancedMesh(new T.BoxGeometry(2.6, 0.56, 0.85), woodMat, benchCount);
    const packs = new T.InstancedMesh(
        new T.DodecahedronGeometry(0.36, 0),
        new T.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.86 }),
        benchCount
    );
    for (let i = 0; i < benchCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -6 - Math.floor(i / 2) * 8.2;
        dummy.position.set(side * 8.8, 0.28, z);
        dummy.rotation.set(0, side * Math.PI * 0.5, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        benches.setMatrixAt(i, dummy.matrix);

        dummy.position.set(side * 7.8, 0.68, z + 0.55);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.scale.set(1.1, 0.85, 0.9);
        dummy.updateMatrix();
        packs.setMatrixAt(i, dummy.matrix);
    }
    benches.instanceMatrix.needsUpdate = true;
    packs.instanceMatrix.needsUpdate = true;
    scene.add(benches, packs);

    const markerCount = 6;
    const mileMarkers = new T.InstancedMesh(new T.CylinderGeometry(0.34, 0.42, 1.75, 8), trimMat, markerCount);
    for (let i = 0; i < markerCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        dummy.position.set(side * 5.6, 0.88, -52 - i * 7.2);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mileMarkers.setMatrixAt(i, dummy.matrix);
    }
    mileMarkers.instanceMatrix.needsUpdate = true;
    scene.add(mileMarkers);

    // Companion traveler waiting near the outer archway to walk alongside
    buildEmmausCompanionTraveler(T, scene, world, -1.6, -2.5);

    populateSuppliesList(T, scene, world, lv, [
        { key: 'traveler_scroll', label: 'Traveler Waybill Scroll', x: -4.6, z: -16.0 },
        { key: 'gate_pack_clue', label: 'Courtyard Pack Clue', x: 5.0, z: -38.0 },
        { key: 'mile_marker_note', label: 'Seven-Mile Marker Note', x: -3.6, z: -56.0 }
    ], 0xfbbf24, 0xd97706);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.4, 3.2, 26),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.82, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.12;
    const valleyPillarL = new T.Mesh(new T.BoxGeometry(1.1, 3.8, 1.1), trimMat);
    valleyPillarL.position.set(-4.2, 1.9, 0);
    const valleyPillarR = new T.Mesh(new T.BoxGeometry(1.1, 3.8, 1.1), trimMat);
    valleyPillarR.position.set(4.2, 1.9, 0);
    goal.add(goalRing, valleyPillarL, valleyPillarR);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xea580c, () => 0);
}

// ============================================================================
// 2. ROAD TO EMMAUS Lv 2 — Dusty Waystone Road (emmaus_waystone_path)
// ============================================================================
export function buildEmmausWaystonePathDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco, getTrailCenterX } = ctx;
    const centerFn = typeof getTrailCenterX === 'function' ? getTrailCenterX : defaultTrailCenterX;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildEmmausWaystonePathDiorama';
    const trailLen = world.trailLen;
    const curveSeed = 2.1;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = centerFn(goalZ, trailLen, curveSeed);
    world.bounds = { minX: -16.5, maxX: 16.5, minZ: goalZ - 8, maxZ: 12 };

    // Winding limestone dust road segments (InstancedMesh)
    const segCount = 46;
    const roadMesh = new T.InstancedMesh(
        new T.BoxGeometry(6.4, 0.11, 3.1),
        new T.MeshStandardMaterial({ color: 0xb08d63, roughness: 0.94 }),
        segCount
    );
    for (let i = 0; i < segCount; i += 1) {
        const z = 7 - (i / segCount) * (trailLen + 10);
        const cx = centerFn(z, trailLen, curveSeed);
        dummy.position.set(cx, 0.05, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        roadMesh.setMatrixAt(i, dummy.matrix);
    }
    roadMesh.instanceMatrix.needsUpdate = true;
    scene.add(roadMesh);

    // Waystone posts & shaded gnarled olive alcoves (InstancedMesh)
    const oliveCount = isEco ? 14 : 22;
    const trunkMesh = new T.InstancedMesh(
        new T.CylinderGeometry(0.24, 0.38, 2.3, 6),
        new T.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.92 }),
        oliveCount
    );
    const canopyMesh = new T.InstancedMesh(
        new T.DodecahedronGeometry(1.55, 0),
        new T.MeshStandardMaterial({ color: 0x6b7c59, roughness: 0.88, flatShading: true }),
        oliveCount
    );
    const postMesh = new T.InstancedMesh(
        new T.BoxGeometry(0.65, 1.55, 0.65),
        new T.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.9 }),
        oliveCount
    );
    for (let i = 0; i < oliveCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -2 - (i / oliveCount) * (trailLen - 4);
        const cx = centerFn(z, trailLen, curveSeed);
        const xTree = cx + side * (6.4 + (i % 3) * 1.1);
        dummy.position.set(xTree, 1.15, z);
        dummy.rotation.set(0, i * 0.5, side * 0.08);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        trunkMesh.setMatrixAt(i, dummy.matrix);

        dummy.position.set(xTree, 2.75, z);
        dummy.scale.set(1.2, 0.78, 1.1);
        dummy.updateMatrix();
        canopyMesh.setMatrixAt(i, dummy.matrix);

        dummy.position.set(cx + side * 4.3, 0.78, z + 1.2);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postMesh.setMatrixAt(i, dummy.matrix);
    }
    trunkMesh.instanceMatrix.needsUpdate = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    postMesh.instanceMatrix.needsUpdate = true;
    scene.add(trunkMesh, canopyMesh, postMesh);

    // Companion traveler walking beside player on the dusty road
    buildEmmausCompanionTraveler(T, scene, world, -1.5, 4.2);

    populateSuppliesList(T, scene, world, lv, [
        { key: 'question_scroll_1', label: 'Cleopas Question Scroll', x: -4.0, z: -20.0 },
        { key: 'question_scroll_2', label: 'Empty Tomb Witness Note', x: 4.4, z: -48.0 },
        { key: 'question_scroll_3', label: 'Olive Alcove Reflection', x: -3.8, z: -72.0 },
        { key: 'question_scroll_4', label: 'Dawn Report Scroll', x: 4.0, z: -96.0 }
    ], 0xfde047, 0xd97706);

    // Decoy rumor tokens tempting travelers off the path
    populateDetourTokens(T, scene, world, [
        { x: 5.4, z: -24.0 },
        { x: -5.6, z: -56.0 },
        { x: 5.2, z: -84.0 }
    ], 0x94a3b8, 0x475569);

    const goal = new T.Group();
    goal.position.set(world.goalX, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.4, 3.2, 26),
        new T.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.85, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.12;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xd97706, (z) => centerFn(z, trailLen, curveSeed));
}

// ============================================================================
// 3. ROAD TO EMMAUS Lv 3 — Prophets' Terrace & Scroll Garden (emmaus_scroll_terrace)
// ============================================================================
export function buildEmmausScrollTerraceDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildEmmausScrollTerraceDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -15.5, maxX: 15.5, minZ: goalZ - 8, maxZ: 12 };

    // Terraced garden courtyard floor + low stone garden walls (<= 0.98m)
    const terraceWalk = new T.Mesh(
        new T.BoxGeometry(10.5, 0.14, trailLen + 14),
        new T.MeshStandardMaterial({ color: 0xc2b299, roughness: 0.9 })
    );
    terraceWalk.position.set(0, 0.07, 4 - (trailLen + 6) / 2);
    scene.add(terraceWalk);

    const wallMat = new T.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.9 });
    const frontLowL = new T.Mesh(new T.BoxGeometry(7.2, 0.92, 0.6), wallMat);
    frontLowL.position.set(-8.4, 0.46, 6.2);
    const frontLowR = new T.Mesh(new T.BoxGeometry(7.2, 0.92, 0.6), wallMat);
    frontLowR.position.set(8.4, 0.46, 6.2);
    scene.add(frontLowL, frontLowR);

    // Cypress & pergola columns framing the Scroll Garden (InstancedMesh)
    const colCount = isEco ? 14 : 20;
    const columns = new T.InstancedMesh(new T.CylinderGeometry(0.28, 0.34, 3.6, 8), wallMat, colCount);
    const cypresses = new T.InstancedMesh(
        new T.ConeGeometry(0.82, 3.8, 7),
        new T.MeshStandardMaterial({ color: 0x365314, roughness: 0.86 }),
        colCount
    );
    for (let i = 0; i < colCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -2 - Math.floor(i / 2) * 12.8;
        dummy.position.set(side * 6.4, 1.8, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        columns.setMatrixAt(i, dummy.matrix);

        dummy.position.set(side * 9.8, 1.9, z - 3.2);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cypresses.setMatrixAt(i, dummy.matrix);
    }
    columns.instanceMatrix.needsUpdate = true;
    cypresses.instanceMatrix.needsUpdate = true;
    scene.add(columns, cypresses);

    // 3 Lectern Shrines (Law, Psalms, Prophets) with glowing scroll markers
    const lecternSpecs = [
        { label: 'Law', x: -4.2, z: -18.0 },
        { label: 'Psalms', x: 4.2, z: -56.0 },
        { label: 'Prophets', x: -4.0, z: -98.0 }
    ];
    const lecternWoodMat = new T.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82 });
    const scrollGlowMat = new T.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.55,
        roughness: 0.45
    });
    world.lecternScrollMarkers = [];
    for (let i = 0; i < lecternSpecs.length; i += 1) {
        const sp = lecternSpecs[i];
        const shrine = new T.Group();
        shrine.name = `emmaus-lectern-${sp.label.toLowerCase()}`;
        shrine.position.set(sp.x, 0, sp.z);
        const pedestal = new T.Mesh(new T.BoxGeometry(1.1, 1.15, 0.9), lecternWoodMat);
        pedestal.position.y = 0.58;
        const desk = new T.Mesh(new T.BoxGeometry(1.3, 0.16, 1.0), lecternWoodMat);
        desk.position.set(0, 1.22, 0);
        desk.rotation.x = 0.28;
        const scrollCyl = new T.Mesh(new T.CylinderGeometry(0.14, 0.14, 0.9, 8), scrollGlowMat);
        scrollCyl.position.set(0, 1.4, 0);
        scrollCyl.rotation.z = Math.PI * 0.5;
        shrine.add(pedestal, desk, scrollCyl);
        scene.add(shrine);
        world.lecternScrollMarkers.push(scrollCyl);
    }

    // 2 Wooden Shutter Levers revealing illuminated scroll markers & lowering garden bridges
    populateInteractiveLevers(T, scene, world, lv, [
        { id: 'shutter-lower', label: 'Lower Shutter Lever (Law & Psalms)', leverX: -5.2, leverZ: -24.5, bridgeX: 0, bridgeZ: -30.5 },
        { id: 'shutter-upper', label: 'Upper Shutter Lever (Prophets)', leverX: 5.2, leverZ: -78.5, bridgeX: 0, bridgeZ: -84.5 }
    ], 0x334155, 0x92400e);

    buildEmmausCompanionTraveler(T, scene, world, -1.5, 4.2);

    populateSuppliesList(T, scene, world, lv, [
        { key: 'scroll_law', label: 'Scroll of the Law (Moses)', x: -4.2, z: -18.0 },
        { key: 'scroll_psalms', label: 'Scroll of the Psalms', x: 4.2, z: -56.0 },
        { key: 'scroll_prophets', label: 'Scroll of the Prophets', x: -4.0, z: -98.0 }
    ], 0xfde047, 0xd97706);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.5, 3.3, 26),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.84, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.12;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xea580c, () => 0);
}

// ============================================================================
// 4. ROAD TO EMMAUS Lv 4 — Evening Crossroad & Forked Lanterns (emmaus_dusk_crossroad)
// ============================================================================
export function buildEmmausDuskCrossroadDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildEmmausDuskCrossroadDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -16, maxX: 16, minZ: goalZ - 8, maxZ: 12 };

    // Main evening road + 3 dusk village lanes (Inn Approach, Ridge Detour, Quiet Orchard)
    const roadMat = new T.MeshStandardMaterial({ color: 0x6b5a4d, roughness: 0.92 });
    const mainLane = new T.Mesh(new T.BoxGeometry(7.2, 0.12, trailLen + 14), roadMat);
    mainLane.position.set(0, 0.06, 4 - (trailLen + 6) / 2);
    const eastLane = new T.Mesh(new T.BoxGeometry(4.4, 0.1, 42), roadMat);
    eastLane.position.set(6.2, 0.05, -38);
    const westLane = new T.Mesh(new T.BoxGeometry(4.4, 0.1, 42), roadMat);
    westLane.position.set(-6.2, 0.05, -78);
    const orchardLane = new T.Mesh(new T.BoxGeometry(4.4, 0.1, 36), roadMat);
    orchardLane.position.set(5.4, 0.05, -112);
    scene.add(mainLane, eastLane, westLane, orchardLane);

    // Forked dusk lantern posts lining all three lanes (InstancedMesh)
    const postCount = isEco ? 16 : 24;
    const postMesh = new T.InstancedMesh(
        new T.CylinderGeometry(0.11, 0.15, 3.2, 6),
        new T.MeshStandardMaterial({ color: 0x44403c, roughness: 0.88 }),
        postCount
    );
    const lampMesh = new T.InstancedMesh(
        new T.OctahedronGeometry(0.32, 0),
        new T.MeshBasicMaterial({ color: 0xfde047 }),
        postCount
    );
    for (let i = 0; i < postCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -4 - (i / postCount) * (trailLen - 6);
        const x = side * (4.6 + (i % 3) * 2.2);
        dummy.position.set(x, 1.6, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postMesh.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, 3.25, z);
        dummy.updateMatrix();
        lampMesh.setMatrixAt(i, dummy.matrix);
    }
    postMesh.instanceMatrix.needsUpdate = true;
    lampMesh.instanceMatrix.needsUpdate = true;
    scene.add(postMesh, lampMesh);

    // Crossroads wooden signpost at the village fork
    const signpost = new T.Group();
    signpost.name = 'emmaus-fork-signpost';
    signpost.position.set(-4.2, 0, -20);
    const spPole = new T.Mesh(new T.CylinderGeometry(0.14, 0.18, 3.2, 7), new T.MeshStandardMaterial({ color: 0x78350f }));
    spPole.position.y = 1.6;
    const arm1 = new T.Mesh(new T.BoxGeometry(1.8, 0.34, 0.14), new T.MeshStandardMaterial({ color: 0x92400e }));
    arm1.position.set(0.85, 2.7, 0);
    const arm2 = new T.Mesh(new T.BoxGeometry(1.8, 0.34, 0.14), new T.MeshStandardMaterial({ color: 0xb45309 }));
    arm2.position.set(-0.85, 2.25, 0);
    signpost.add(spPole, arm1, arm2);
    scene.add(signpost);

    buildEmmausCompanionTraveler(T, scene, world, -1.5, 4.2);

    populateSuppliesList(T, scene, world, lv, [
        { key: 'inn_lantern_oil', label: 'Inn Approach Lantern Oil', x: 5.2, z: -38.0 },
        { key: 'ridge_signpost', label: 'Ridge Hospitality Sign', x: -5.2, z: -76.0 },
        { key: 'orchard_fig_basket', label: 'Quiet Orchard Welcome Figs', x: 4.6, z: -116.0 }
    ], 0xfb923c, 0xc2410c);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.5, 3.3, 26),
        new T.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.85, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.12;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xfb923c, () => 0);
}

// ============================================================================
// 5. ROAD TO EMMAUS Lv 5 — Emmaus Hearth & Table (emmaus_hearth_table)
// ============================================================================
export function buildEmmausHearthTableDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildEmmausHearthTableDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -15, maxX: 15, minZ: goalZ - 8, maxZ: 12 };

    // Courtyard approach (z = 8..-94)
    const courtyardWalk = new T.Mesh(
        new T.BoxGeometry(8.8, 0.12, 104),
        new T.MeshStandardMaterial({ color: 0x8f7a62, roughness: 0.92 })
    );
    courtyardWalk.position.set(0, 0.06, -44);
    scene.add(courtyardWalk);

    // Courtyard stone lantern pillars (InstancedMesh)
    const pillarCount = isEco ? 10 : 16;
    const pillars = new T.InstancedMesh(
        new T.BoxGeometry(0.9, 2.6, 0.9),
        new T.MeshStandardMaterial({ color: 0xb8a387, roughness: 0.9 }),
        pillarCount
    );
    for (let i = 0; i < pillarCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -6 - Math.floor(i / 2) * 11.0;
        dummy.position.set(side * 5.8, 1.3, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pillars.setMatrixAt(i, dummy.matrix);
    }
    pillars.instanceMatrix.needsUpdate = true;
    scene.add(pillars);

    // Warm Timber-Framed Upper Dining Room (x = -12.4..12.4, z = -96..-140)
    const diningRoom = new T.Group();
    diningRoom.name = 'emmaus-upper-dining-room';
    const plankFloorMat = new T.MeshStandardMaterial({ color: 0x7c4a22, roughness: 0.86 });
    const plasterMat = new T.MeshStandardMaterial({ color: 0xe7dcc8, roughness: 0.9 });
    const beamMat = new T.MeshStandardMaterial({ color: 0x5c3416, roughness: 0.84 });

    const floor = new T.Mesh(new T.BoxGeometry(24.4, 0.2, 44), plankFloorMat);
    floor.position.set(0, 0.1, -118);
    const westWall = new T.Mesh(new T.BoxGeometry(0.6, 4.1, 44), plasterMat);
    westWall.position.set(-12.1, 2.05, -118);
    const eastWall = new T.Mesh(new T.BoxGeometry(0.6, 4.1, 44), plasterMat);
    eastWall.position.set(12.1, 2.05, -118);
    // Low cut-away front walls (<= 0.92m) for clean portrait & landscape sightlines
    const frontL = new T.Mesh(new T.BoxGeometry(7.6, 0.9, 0.6), plasterMat);
    frontL.position.set(-8.3, 0.45, -96);
    const frontR = new T.Mesh(new T.BoxGeometry(7.6, 0.9, 0.6), plasterMat);
    frontR.position.set(8.3, 0.45, -96);
    diningRoom.add(floor, westWall, eastWall, frontL, frontR);

    // Overhead timber rafters
    for (let r = 0; r < 4; r += 1) {
        const rafter = new T.Mesh(new T.BoxGeometry(24.4, 0.34, 0.44), beamMat);
        rafter.position.set(0, 4.25, -102 - r * 10.5);
        diningRoom.add(rafter);
    }

    // Central Oak Table + Stone Hearth Fireplace + Wall Sconces
    const oakTable = new T.Mesh(new T.BoxGeometry(3.8, 1.05, 11.5), beamMat);
    oakTable.position.set(0, 0.56, -116);
    const hearthStone = new T.Mesh(
        new T.BoxGeometry(2.2, 3.2, 5.4),
        new T.MeshStandardMaterial({ color: 0x78716c, roughness: 0.92 })
    );
    hearthStone.position.set(10.8, 1.6, -116);
    const hearthFireMat = new T.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.75,
        roughness: 0.4
    });
    const hearthFire = new T.Mesh(new T.ConeGeometry(0.72, 1.35, 7), hearthFireMat);
    hearthFire.position.set(9.5, 0.85, -116);
    diningRoom.add(oakTable, hearthStone, hearthFire);

    // Signature golden hearth lantern bloom orb + point light brightening as hospitality stations complete
    const hearthBloomMat = new T.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.16,
        side: T.DoubleSide,
        depthWrite: false
    });
    const hearthBloomOrb = new T.Mesh(new T.SphereGeometry(2.8, 12, 10), hearthBloomMat);
    hearthBloomOrb.position.set(0, 2.2, -116);
    diningRoom.add(hearthBloomOrb);
    world.hearthBloomOrb = hearthBloomOrb;
    world.hearthBloomLevel = 0;

    if (!isEco) {
        const hearthPointLight = new T.PointLight(0xfde047, 1.6, 26);
        hearthPointLight.position.set(0, 3.8, -116);
        diningRoom.add(hearthPointLight);
        world.hearthBloomLight = hearthPointLight;
    }

    // Wall sconces that light up as stations complete
    world.emmausSconces = [];
    for (let s = 0; s < 4; s += 1) {
        const side = s % 2 === 0 ? -1 : 1;
        const sconceFlame = new T.Mesh(
            new T.OctahedronGeometry(0.28, 0),
            new T.MeshBasicMaterial({ color: 0xfde047 })
        );
        sconceFlame.position.set(side * 11.4, 2.5, -104 - Math.floor(s / 2) * 18);
        sconceFlame.visible = false;
        diningRoom.add(sconceFlame);
        world.emmausSconces.push(sconceFlame);
    }
    scene.add(diningRoom);

    // Warm companion traveler walking alongside into Emmaus Hearth & Table
    buildEmmausCompanionTraveler(T, scene, world, -1.5, 4.2);

    // 4 Sequential Bread & Cup Hospitality Stations
    populateSequentialStations(T, scene, world, lv, [
        { id: 'hearth_kindle', label: '1. Kindle Warm Hearth Sconces', x: -4.2, z: -102.0 },
        { id: 'table_bread', label: '2. Set Warm Loaf on Oak Table', x: 4.2, z: -112.0 },
        { id: 'table_cup', label: '3. Pour Welcome Cup & Give Thanks', x: -4.0, z: -122.0 },
        { id: 'table_break', label: '4. Break Bread in Recognition', x: 0.0, z: -130.0 }
    ], (st, idx) => {
        const sconce = world.emmausSconces[idx] || null;
        return {
            flame: sconce,
            hearthBloomStep: idx + 1
        };
    });

    populateSuppliesList(T, scene, world, lv, [
        { key: 'courtyard_lamp', label: 'Courtyard Welcome Lamp', x: -2.2, z: -16.0 },
        { key: 'warm_bread_cloth', label: 'Linen Bread Cloth', x: 2.2, z: -38.0 },
        { key: 'olive_oil_cruet', label: 'Hearth Oil Cruet', x: -2.2, z: -60.0 },
        { key: 'supper_cup', label: 'Clay Blessing Cup', x: 2.2, z: -82.0 }
    ], 0xfbbf24, 0xd97706);

    // Golden Recognition Flare & Final Arch
    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.6, 3.5, 28),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.88, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(0, 0.14, 1.4);
    const recognitionFlare = new T.Mesh(
        new T.CylinderGeometry(0.75, 3.1, 22, 12, 1, true),
        new T.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false })
    );
    recognitionFlare.position.set(0, 11, 0);
    goal.add(goalRing, recognitionFlare);
    scene.add(goal);
    world.goalMarker = goal;
    world.dawnFlareMesh = recognitionFlare;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xf59e0b, () => 0);
}

// ============================================================================
// 6. PARABLE OF THE SOWER Lv 1 — The Lakeside Field Shed (sower_field_shed)
// ============================================================================
export function buildSowerFieldShedDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildSowerFieldShedDiorama';
    const goalZ = -96;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -15.5, maxX: 15.5, minZ: goalZ - 8, maxZ: 11 };

    // Earth & timber walkway from Tool Shed into Starter Plot (InstancedMesh)
    const slabCount = 40;
    const walkMesh = new T.InstancedMesh(
        new T.BoxGeometry(6.8, 0.11, 2.55),
        new T.MeshStandardMaterial({ color: 0x8c6d46, roughness: 0.94 }),
        slabCount
    );
    for (let i = 0; i < slabCount; i += 1) {
        dummy.position.set(0, 0.05, 8 - i * 2.65);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        walkMesh.setMatrixAt(i, dummy.matrix);
    }
    walkMesh.instanceMatrix.needsUpdate = true;
    scene.add(walkMesh);

    // Walled Timber Tool Shed with low cut-away front walls (<= 0.95m) & shelves
    const shed = new T.Group();
    shed.name = 'sower-lakeside-tool-shed';
    const timberMat = new T.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.86 });
    const shelfMat = new T.MeshStandardMaterial({ color: 0xa16207, roughness: 0.82 });
    const floorMat = new T.MeshStandardMaterial({ color: 0x713f12, roughness: 0.9 });

    const shedFloor = new T.Mesh(new T.BoxGeometry(20, 0.16, 30), floorMat);
    shedFloor.position.set(0, 0.08, -10);
    const westWall = new T.Mesh(new T.BoxGeometry(0.55, 3.6, 30), timberMat);
    westWall.position.set(-9.8, 1.8, -10);
    const eastWall = new T.Mesh(new T.BoxGeometry(0.55, 3.6, 30), timberMat);
    eastWall.position.set(9.8, 1.8, -10);
    const frontL = new T.Mesh(new T.BoxGeometry(6.2, 0.92, 0.55), timberMat);
    frontL.position.set(-6.7, 0.46, 5.0);
    const frontR = new T.Mesh(new T.BoxGeometry(6.2, 0.92, 0.55), timberMat);
    frontR.position.set(6.7, 0.46, 5.0);
    const shelfW = new T.Mesh(new T.BoxGeometry(1.5, 2.2, 16), shelfMat);
    shelfW.position.set(-8.6, 1.1, -10);
    const shelfE = new T.Mesh(new T.BoxGeometry(1.5, 2.2, 16), shelfMat);
    shelfE.position.set(8.6, 1.1, -10);
    shed.add(shedFloor, westWall, eastWall, frontL, frontR, shelfW, shelfE);
    scene.add(shed);

    // Fenced starter plot with wooden posts & tilled furrows (InstancedMesh)
    const postCount = isEco ? 16 : 24;
    const fencePosts = new T.InstancedMesh(new T.BoxGeometry(0.32, 1.35, 0.32), timberMat, postCount);
    const furrows = new T.InstancedMesh(
        new T.BoxGeometry(4.4, 0.22, 1.6),
        new T.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.95 }),
        postCount
    );
    for (let i = 0; i < postCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -28 - Math.floor(i / 2) * 5.6;
        dummy.position.set(side * 10.6, 0.68, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        fencePosts.setMatrixAt(i, dummy.matrix);

        dummy.position.set(side * 7.2, 0.11, z);
        dummy.updateMatrix();
        furrows.setMatrixAt(i, dummy.matrix);
    }
    fencePosts.instanceMatrix.needsUpdate = true;
    furrows.instanceMatrix.needsUpdate = true;
    scene.add(fencePosts, furrows);

    populateSuppliesList(T, scene, world, lv, [
        { key: 'seed_satchel', label: 'Woven Seed Satchel', x: -4.6, z: -16.0 },
        { key: 'garden_trowel', label: 'Iron Soil Trowel', x: 5.0, z: -38.0 },
        { key: 'watering_jug', label: 'Clay Watering Jug', x: -3.6, z: -56.0 }
    ], 0x38bdf8, 0x0284c7);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.4, 3.2, 26),
        new T.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.12;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0x65a30d, () => 0);
}

// ============================================================================
// 7. PARABLE OF THE SOWER Lv 2 — Hard-Packed Footpath (sower_footpath_edges)
// ============================================================================
export function buildSowerFootpathEdgesDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco, getTrailCenterX } = ctx;
    const centerFn = typeof getTrailCenterX === 'function' ? getTrailCenterX : defaultTrailCenterX;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildSowerFootpathEdgesDiorama';
    const trailLen = world.trailLen;
    const curveSeed = 1.65;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = centerFn(goalZ, trailLen, curveSeed);
    world.bounds = { minX: -16.5, maxX: 16.5, minZ: goalZ - 8, maxZ: 12 };

    // Compact hard-packed farm lanes crisscrossing bare plots (InstancedMesh)
    const segCount = 46;
    const mainLane = new T.InstancedMesh(
        new T.BoxGeometry(6.0, 0.11, 3.1),
        new T.MeshStandardMaterial({ color: 0xc2a878, roughness: 0.94 }),
        segCount
    );
    for (let i = 0; i < segCount; i += 1) {
        const z = 7 - (i / segCount) * (trailLen + 10);
        const cx = centerFn(z, trailLen, curveSeed);
        dummy.position.set(cx, 0.05, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mainLane.setMatrixAt(i, dummy.matrix);
    }
    mainLane.instanceMatrix.needsUpdate = true;
    scene.add(mainLane);

    // Crisscrossing transverse farm tracks + boundary stakes (InstancedMesh)
    const crossCount = isEco ? 10 : 16;
    const crossLanes = new T.InstancedMesh(
        new T.BoxGeometry(24, 0.09, 2.2),
        new T.MeshStandardMaterial({ color: 0xb09266, roughness: 0.95 }),
        5
    );
    for (let c = 0; c < 5; c += 1) {
        dummy.position.set(0, 0.04, -18 - c * 22);
        dummy.rotation.set(0, (c % 2 === 0 ? 0.18 : -0.18), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        crossLanes.setMatrixAt(c, dummy.matrix);
    }
    crossLanes.instanceMatrix.needsUpdate = true;

    const stakeMesh = new T.InstancedMesh(
        new T.CylinderGeometry(0.14, 0.18, 1.45, 6),
        new T.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }),
        crossCount
    );
    for (let i = 0; i < crossCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -6 - (i / crossCount) * (trailLen - 8);
        const cx = centerFn(z, trailLen, curveSeed);
        dummy.position.set(cx + side * 6.2, 0.72, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        stakeMesh.setMatrixAt(i, dummy.matrix);
    }
    stakeMesh.instanceMatrix.needsUpdate = true;
    scene.add(crossLanes, stakeMesh);

    populateSuppliesList(T, scene, world, lv, [
        { key: 'seed_marker_1', label: 'East Lane Seed Marker', x: -4.2, z: -20.0 },
        { key: 'seed_marker_2', label: 'Cross-Path Seed Marker', x: 4.4, z: -48.0 },
        { key: 'seed_marker_3', label: 'Furrow Edge Seed Marker', x: -4.0, z: -72.0 },
        { key: 'seed_marker_4', label: 'Field Corner Seed Marker', x: 4.2, z: -96.0 }
    ], 0xfacc15, 0xca8a04);

    // Decoy chaff piles along hard-packed footpath edges
    populateDetourTokens(T, scene, world, [
        { x: 5.5, z: -24.0 },
        { x: -5.4, z: -56.0 },
        { x: 5.3, z: -84.0 }
    ], 0xd6d3d1, 0x78716c);

    const goal = new T.Group();
    goal.position.set(world.goalX, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.4, 3.2, 26),
        new T.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.12;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xca8a04, (z) => centerFn(z, trailLen, curveSeed));
}

// ============================================================================
// 8. PARABLE OF THE SOWER Lv 3 — Rocky Quarry Terrace (sower_rocky_terrace)
// ============================================================================
export function buildSowerRockyTerraceDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildSowerRockyTerraceDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -15.5, maxX: 15.5, minZ: goalZ - 8, maxZ: 12 };

    // Stepped limestone garden terraces (InstancedMesh slabs + quarry boulders)
    const slabMat = new T.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.92 });
    const mainTerrace = new T.Mesh(new T.BoxGeometry(10.2, 0.16, trailLen + 14), slabMat);
    mainTerrace.position.set(0, 0.08, 4 - (trailLen + 6) / 2);
    scene.add(mainTerrace);

    const rockCount = isEco ? 16 : 24;
    const rocks = new T.InstancedMesh(
        new T.DodecahedronGeometry(1.15, 0),
        new T.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.94, flatShading: true }),
        rockCount
    );
    for (let i = 0; i < rockCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -4 - (i / rockCount) * (trailLen - 6);
        dummy.position.set(side * (7.2 + (i % 3) * 1.4), 0.72, z);
        dummy.rotation.set(i * 0.3, i * 0.7, 0);
        dummy.scale.set(1.25, 0.65, 1.05);
        dummy.updateMatrix();
        rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    scene.add(rocks);

    // Signature Growth Stage Plots inside Rocky Quarry Terrace that advance when levers are pulled
    const terracePlot1 = buildSowerGrowthPlot(T, scene, world, -6.2, -38.0, 'rocky-lower');
    const terracePlot2 = buildSowerGrowthPlot(T, scene, world, 6.2, -92.0, 'rocky-upper');

    // 2 Shade-Canopy / Water-Sluice Levers calming heat-glare gusts & nurturing sprouts
    const canopyMat = new T.MeshStandardMaterial({
        color: 0xfef3c7,
        roughness: 0.85,
        side: T.DoubleSide
    });
    populateInteractiveLevers(T, scene, world, lv, [
        { id: 'shade-canopy-lever', label: 'Shade-Canopy Lever', leverX: -5.2, leverZ: -24.5, bridgeX: 0, bridgeZ: -30.5 },
        { id: 'water-sluice-lever', label: 'Water-Sluice Lever', leverX: 5.2, leverZ: -78.5, bridgeX: 0, bridgeZ: -84.5 }
    ], 0x0284c7, 0x78716c, (spec, idx) => {
        const canopy = new T.Mesh(new T.BoxGeometry(8.5, 0.14, 4.4), canopyMat);
        canopy.position.set(0, 3.6, spec.bridgeZ - 4.0);
        canopy.visible = false;
        scene.add(canopy);
        return {
            shadeCanopy: canopy,
            growthPlot: idx === 0 ? terracePlot1 : terracePlot2,
            targetGrowthStage: idx === 0 ? 1 : 2
        };
    });

    populateSuppliesList(T, scene, world, lv, [
        { key: 'deep_loam_1', label: 'Deep Loam Basket', x: -4.0, z: -18.0 },
        { key: 'cool_spring_jar', label: 'Terrace Spring Jar', x: 4.2, z: -56.0 },
        { key: 'root_mulch_pack', label: 'Cool Root Mulch', x: -4.0, z: -98.0 }
    ], 0x38bdf8, 0x0284c7);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.5, 3.3, 26),
        new T.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.85, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.12;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0x16a34a, () => 0);
}

// ============================================================================
// 9. PARABLE OF THE SOWER Lv 4 — Thorn Patch & Overgrown Garden (sower_thorn_patch)
// ============================================================================
export function buildSowerThornPatchDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildSowerThornPatchDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -16, maxX: 16, minZ: goalZ - 8, maxZ: 12 };

    // Walled orchard split into 3 tangled hedge wings with low cut-away front walls (<= 0.96m)
    const orchardFloor = new T.Mesh(
        new T.BoxGeometry(26, 0.1, trailLen + 14),
        new T.MeshStandardMaterial({ color: 0x4b5c34, roughness: 0.95 })
    );
    orchardFloor.position.set(0, 0.05, 4 - (trailLen + 6) / 2);
    const stoneWallMat = new T.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.92 });
    const frontL = new T.Mesh(new T.BoxGeometry(8.2, 0.94, 0.6), stoneWallMat);
    frontL.position.set(-8.6, 0.47, 6.2);
    const frontR = new T.Mesh(new T.BoxGeometry(8.2, 0.94, 0.6), stoneWallMat);
    frontR.position.set(8.6, 0.47, 6.2);
    scene.add(orchardFloor, frontL, frontR);

    // Tangled bramble hedge wings & briar thickets (InstancedMesh)
    const hedgeCount = isEco ? 18 : 28;
    const hedgeMat = new T.MeshStandardMaterial({ color: 0x365314, roughness: 0.92 });
    const brambleMat = new T.MeshStandardMaterial({ color: 0x4d3a2b, roughness: 0.94, flatShading: true });
    const hedges = new T.InstancedMesh(new T.BoxGeometry(4.8, 2.1, 2.6), hedgeMat, hedgeCount);
    const brambles = new T.InstancedMesh(new T.DodecahedronGeometry(0.92, 0), brambleMat, hedgeCount);

    for (let i = 0; i < hedgeCount; i += 1) {
        const wing = i % 3;
        const z = -6 - (i / hedgeCount) * (trailLen - 10);
        const x = wing === 0 ? -9.5 : (wing === 1 ? 9.5 : (i % 2 === 0 ? -5.8 : 5.8));
        dummy.position.set(x, 1.05, z);
        dummy.rotation.set(0, (i % 2 === 0 ? 0.08 : -0.08), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        hedges.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x * 0.78, 0.72, z + 1.4);
        dummy.rotation.set(i * 0.4, i * 0.6, 0);
        dummy.scale.set(1.1, 0.85, 1.1);
        dummy.updateMatrix();
        brambles.setMatrixAt(i, dummy.matrix);
    }
    hedges.instanceMatrix.needsUpdate = true;
    brambles.instanceMatrix.needsUpdate = true;
    scene.add(hedges, brambles);

    populateSuppliesList(T, scene, world, lv, [
        { key: 'pruning_shears', label: 'Orchard Pruning Shears', x: 5.2, z: -38.0 },
        { key: 'clear_trellis', label: 'Sunlit Trellis Stake', x: -5.2, z: -76.0 },
        { key: 'open_soil_bell', label: 'Peaceful Heart Bell', x: 4.6, z: -116.0 }
    ], 0x4ade80, 0x15803d);

    // Shiny distracting worry-coin decoys
    populateDetourTokens(T, scene, world, [
        { x: -5.4, z: -22.0 },
        { x: 5.6, z: -60.0 },
        { x: -5.2, z: -98.0 }
    ], 0xfacc15, 0xd97706);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.5, 3.3, 26),
        new T.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.12;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0x65a30d, () => 0);
}

// ============================================================================
// 10. PARABLE OF THE SOWER Lv 5 — Good Soil Harvest Barn (sower_harvest_barn)
// ============================================================================
export function buildSowerHarvestBarnDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildSowerHarvestBarnDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -15, maxX: 15, minZ: goalZ - 8, maxZ: 12 };

    // Sunlit terraced wheat field approach (z = 8..-94)
    const fieldWalk = new T.Mesh(
        new T.BoxGeometry(9.4, 0.11, 104),
        new T.MeshStandardMaterial({ color: 0x7c8c42, roughness: 0.94 })
    );
    fieldWalk.position.set(0, 0.05, -44);
    scene.add(fieldWalk);

    const wheatCount = isEco ? 16 : 26;
    const wheatRows = new T.InstancedMesh(
        new T.ConeGeometry(0.5, 1.48, 6),
        new T.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.18, roughness: 0.82 }),
        wheatCount
    );
    for (let i = 0; i < wheatCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -4 - (i / wheatCount) * 88;
        dummy.position.set(side * (5.8 + (i % 2) * 1.6), 0.74, z);
        dummy.rotation.set(0, i * 0.4, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        wheatRows.setMatrixAt(i, dummy.matrix);
    }
    wheatRows.instanceMatrix.needsUpdate = true;
    scene.add(wheatRows);

    // Timber-Framed Harvest Barn Interior (x = -12.6..12.6, z = -96..-140)
    const barn = new T.Group();
    barn.name = 'sower-harvest-barn';
    const threshFloorMat = new T.MeshStandardMaterial({ color: 0xa16207, roughness: 0.88 });
    const barnWallMat = new T.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.88 });
    const beamMat = new T.MeshStandardMaterial({ color: 0x5c3416, roughness: 0.85 });
    const grainMat = new T.MeshStandardMaterial({ color: 0xfde047, roughness: 0.78 });

    const floor = new T.Mesh(new T.BoxGeometry(24.8, 0.18, 44), threshFloorMat);
    floor.position.set(0, 0.09, -118);
    const westWall = new T.Mesh(new T.BoxGeometry(0.6, 4.2, 44), barnWallMat);
    westWall.position.set(-12.3, 2.1, -118);
    const eastWall = new T.Mesh(new T.BoxGeometry(0.6, 4.2, 44), barnWallMat);
    eastWall.position.set(12.3, 2.1, -118);
    // Low cut-away front walls (<= 0.94m) for unobstructed mobile sightlines
    const frontL = new T.Mesh(new T.BoxGeometry(7.6, 0.92, 0.6), barnWallMat);
    frontL.position.set(-8.5, 0.46, -96);
    const frontR = new T.Mesh(new T.BoxGeometry(7.6, 0.92, 0.6), barnWallMat);
    frontR.position.set(8.5, 0.46, -96);
    barn.add(floor, westWall, eastWall, frontL, frontR);

    // Lantern rafters, grain bins & golden skylights
    for (let r = 0; r < 4; r += 1) {
        const rafter = new T.Mesh(new T.BoxGeometry(24.8, 0.34, 0.44), beamMat);
        rafter.position.set(0, 4.35, -102 - r * 10.5);
        const lantern = new T.Mesh(
            new T.OctahedronGeometry(0.32, 0),
            new T.MeshBasicMaterial({ color: 0xfef08a })
        );
        lantern.position.set(0, 3.85, -102 - r * 10.5);
        barn.add(rafter, lantern);
    }
    const binW = new T.Mesh(new T.BoxGeometry(2.2, 1.8, 18), beamMat);
    binW.position.set(-10.5, 0.9, -116);
    const binWGrain = new T.Mesh(new T.BoxGeometry(1.8, 0.28, 17.4), grainMat);
    binWGrain.position.set(-10.5, 1.82, -116);
    const binE = new T.Mesh(new T.BoxGeometry(2.2, 1.8, 18), beamMat);
    binE.position.set(10.5, 0.9, -116);
    const binEGrain = new T.Mesh(new T.BoxGeometry(1.8, 0.28, 17.4), grainMat);
    binEGrain.position.set(10.5, 1.82, -116);
    barn.add(binW, binWGrain, binE, binEGrain);

    if (!isEco) {
        const skylight = new T.PointLight(0xfde047, 3.0, 28);
        skylight.position.set(0, 4.0, -116);
        barn.add(skylight);
    }
    scene.add(barn);

    // 4 Sequential Growth Stations inside Harvest Barn (soil -> seed -> water -> harvest bundle)
    populateSequentialStations(T, scene, world, lv, [
        { id: 'stage_soil', label: '1. Prepare Rich Open Soil', x: -4.2, z: -102.0 },
        { id: 'stage_seed', label: '2. Sow Generous Seed Furrow', x: 4.2, z: -112.0 },
        { id: 'stage_water', label: '3. Water Sprouting Rows', x: -4.0, z: -122.0 },
        { id: 'stage_harvest', label: '4. Bind Golden Harvest Bundle', x: 0.0, z: -130.0 }
    ], (st, idx) => {
        const plot = buildSowerGrowthPlot(T, scene, world, st.x, st.z, st.id || `barn-${idx}`);
        const targetStage = idx <= 1 ? 1 : 2; // sprout on soil/seed, golden wheat on water/harvest
        return {
            growthPlot: plot,
            targetGrowthStage: targetStage,
            growthStep: idx + 1
        };
    });

    populateSuppliesList(T, scene, world, lv, [
        { key: 'field_sheaf_1', label: 'Terrace Wheat Sheaf', x: -2.2, z: -16.0 },
        { key: 'field_sheaf_2', label: 'Golden Grain Scoop', x: 2.2, z: -38.0 },
        { key: 'field_sheaf_3', label: 'Barn Threshing Bundle', x: -2.2, z: -60.0 },
        { key: 'field_sheaf_4', label: 'Hundredfold Harvest Ribbon', x: 2.2, z: -82.0 }
    ], 0xfacc15, 0xca8a04);

    // Golden Skylight Harvest Flare & Final Arch
    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.6, 3.5, 28),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.86, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(0, 0.14, 1.4);
    const skylightBeam = new T.Mesh(
        new T.CylinderGeometry(0.72, 3.0, 22, 12, 1, true),
        new T.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false })
    );
    skylightBeam.position.set(0, 11, 0);
    goal.add(goalRing, skylightBeam);
    scene.add(goal);
    world.goalMarker = goal;
    world.dawnFlareMesh = skylightBeam;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xca8a04, () => 0);
}

export const WAVE2A_DIORAMA_BUILDERS = Object.freeze({
    emmaus_gate_departure: buildEmmausGateDepartureDiorama,
    emmaus_waystone_path: buildEmmausWaystonePathDiorama,
    emmaus_scroll_terrace: buildEmmausScrollTerraceDiorama,
    emmaus_dusk_crossroad: buildEmmausDuskCrossroadDiorama,
    emmaus_hearth_table: buildEmmausHearthTableDiorama,
    sower_field_shed: buildSowerFieldShedDiorama,
    sower_footpath_edges: buildSowerFootpathEdgesDiorama,
    sower_rocky_terrace: buildSowerRockyTerraceDiorama,
    sower_thorn_patch: buildSowerThornPatchDiorama,
    sower_harvest_barn: buildSowerHarvestBarnDiorama
});

export function buildWave2ADiorama(dioramaType, ctx) {
    const key = String(dioramaType || '').trim();
    const builder = WAVE2A_DIORAMA_BUILDERS[key];
    if (typeof builder !== 'function') {
        return false;
    }
    builder(ctx);
    return true;
}

export const KoinoniaStoryDioramasW2A = Object.freeze({
    WAVE2A_DIORAMA_BUILDERS,
    buildWave2ADiorama,
    buildEmmausGateDepartureDiorama,
    buildEmmausWaystonePathDiorama,
    buildEmmausScrollTerraceDiorama,
    buildEmmausDuskCrossroadDiorama,
    buildEmmausHearthTableDiorama,
    buildSowerFieldShedDiorama,
    buildSowerFootpathEdgesDiorama,
    buildSowerRockyTerraceDiorama,
    buildSowerThornPatchDiorama,
    buildSowerHarvestBarnDiorama
});

if (typeof window !== 'undefined') {
    window.KoinoniaStoryDioramasW2A = KoinoniaStoryDioramasW2A;
}

export default KoinoniaStoryDioramasW2A;
