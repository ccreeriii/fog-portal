/* ==========================================================================
   FOG Portal v180 — Koinonia Story Rescue Modular Wave 2B Diorama Builder Pack
   public/js/koinonia-story-dioramas-w2b.js

   Zero-dependency ES module (with window.KoinoniaStoryDioramasW2B attachment)
   providing 10 genuinely distinct, youth-safe non-violent 3D diorama worlds:
   - Daniel's Steady Light (Daniel 6 — Courage & Prayer):
     1. buildDanielScrollCourtroomDiorama  (daniel_scroll_courtroom)
     2. buildDanielWindowChamberDiorama    (daniel_window_chamber)
     3. buildDanielPalaceCourtyardDiorama  (daniel_palace_courtyard)
     4. buildDanielStoneDenDiorama         (daniel_stone_den)
     5. buildDanielDawnAscentDiorama       (daniel_dawn_ascent)
   - David & the Smooth Stones (1 Samuel 17 — Humble Courage):
     6. buildDavidPastureCampDiorama       (david_pasture_camp)
     7. buildDavidArmorTentDiorama         (david_armor_tent)
     8. buildDavidValleyBrookDiorama       (david_valley_brook)
     9. buildDavidEchoRidgeDiorama         (david_echo_ridge)
    10. buildDavidValleyVictoryDiorama     (david_valley_victory)

   Signature Youth-Safe Non-Violent Touches (Zero weapons, combat, or gore):
   - Daniel's Steady Light: Prayer Pulse golden calm floor rings that freeze
     prowling shadow-lion/patrol silhouettes peacefully inside golden rings in
     daniel_palace_courtyard, daniel_stone_den, and daniel_dawn_ascent, plus
     a physical rolling stone seal animation at Lv 5.
   - David & the Smooth Stones: 5 Virtue Stones counter (0/5 -> 5/5 with
     1-word labels: Trust, Calm, Truth, Brave, Humble) and golden Courage Pulse
     light waves that peacefully shatter the towering fear-shadow barrier in
     david_valley_victory.

   Technical & Mobile GPU Guardrails:
   - Vendored local Three.js (/vendor/three/three.module.min.js) — zero CDNs.
   - InstancedMesh for repetitive columns, torches, fences, reeds, cliffs & tents.
   - Low cut-away front walls (<= 1.05m) for crisp mobile sightlines.
   - Zero per-frame heap allocations; every object added to scene for dispose().
   ========================================================================== */

import * as ImportedTHREE from '/vendor/three/three.module.min.js';

function resolveThree(ctx) {
    if (ctx && ctx.THREE) return ctx.THREE;
    if (typeof ImportedTHREE !== 'undefined' && ImportedTHREE) return ImportedTHREE;
    if (typeof globalThis !== 'undefined' && globalThis.THREE) return globalThis.THREE;
    throw new Error('Three.js runtime is required for Wave 2B Story Dioramas');
}

function getDummy(T, ctx) {
    if (ctx && ctx.tmpDummy) return ctx.tmpDummy;
    return new T.Object3D();
}

function populateSuppliesList(T, scene, world, lv, fallbackCoords, colorHex = 0xf59e0b, emissiveHex = 0xd97706, asSmoothStone = false) {
    const specs = Array.isArray(lv && lv.supplies) && lv.supplies.length > 0
        ? lv.supplies
        : fallbackCoords;
    const itemMat = new T.MeshStandardMaterial({
        color: colorHex,
        emissive: emissiveHex,
        emissiveIntensity: 0.58,
        roughness: asSmoothStone ? 0.22 : 0.36
    });
    for (let i = 0; i < specs.length; i += 1) {
        const sp = specs[i];
        const geom = asSmoothStone
            ? new T.SphereGeometry(0.42, 10, 8)
            : new T.OctahedronGeometry(0.42, 0);
        const mesh = new T.Mesh(geom, itemMat);
        if (asSmoothStone) {
            mesh.scale.set(1.18, 0.62, 0.94);
        }
        mesh.position.set(sp.x, 0.94, sp.z);
        scene.add(mesh);
        world.collectibles.push({
            key: sp.key || `supply-${i}`,
            label: sp.label || 'Story Clue',
            virtue: sp.virtue || null,
            isVirtueStone: Boolean(sp.virtue || asSmoothStone),
            mesh,
            collected: false,
            x: sp.x,
            z: sp.z
        });
    }
}

function populateDetourTokens(T, scene, world, coords, colorHex = 0xf43f5e, emissiveHex = 0xbe123c) {
    const mat = new T.MeshStandardMaterial({
        color: colorHex,
        emissive: emissiveHex,
        emissiveIntensity: 0.48,
        roughness: 0.32
    });
    for (let i = 0; i < coords.length; i += 1) {
        const pt = coords[i];
        const banner = new T.Mesh(new T.BoxGeometry(0.68, 0.92, 0.14), mat);
        banner.position.set(pt.x, 1.02, pt.z);
        scene.add(banner);
        world.detourGems.push({
            mesh: banner,
            collected: false,
            x: pt.x,
            z: pt.z
        });
    }
}

function populateInteractiveLevers(T, scene, world, lv, fallbackSpecs, trenchColorHex = 0x334155, plankColorHex = 0x854d0e, extraFn = null) {
    const specs = Array.isArray(lv && lv.bridgeLevers) && lv.bridgeLevers.length > 0
        ? lv.bridgeLevers
        : fallbackSpecs;
    const trenchMat = new T.MeshStandardMaterial({
        color: trenchColorHex,
        emissive: trenchColorHex,
        emissiveIntensity: 0.18,
        roughness: 0.6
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
 * Expanding golden calm floor ring for Daniel's Prayer Pulse (freezes prowling
 * shadow-lion patrols calmly inside peace rings with zero weapons or violence).
 */
function attachPrayerPulseRing(T, scene, world) {
    const ring = new T.Mesh(
        new T.RingGeometry(0.9, 1.45, 32),
        new T.MeshBasicMaterial({
            color: 0xfde047,
            transparent: true,
            opacity: 0,
            side: T.DoubleSide,
            depthWrite: false
        })
    );
    ring.name = 'daniel-prayer-pulse-ring';
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.14, 5.5);
    scene.add(ring);
    world.prayerPulseRing = ring;
    world.prayerPulseAge = 99;
    return ring;
}

/**
 * Expanding golden light wave ring for David's Courage Pulse (channels 5 Virtue
 * Stones to shatter the non-violent fear-shadow barrier in Elah Sunrise Clearing).
 */
function attachCouragePulseRing(T, scene, world) {
    const ring = new T.Mesh(
        new T.RingGeometry(1.0, 1.65, 32),
        new T.MeshBasicMaterial({
            color: 0xfef08a,
            transparent: true,
            opacity: 0,
            side: T.DoubleSide,
            depthWrite: false
        })
    );
    ring.name = 'david-courage-pulse-ring';
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.15, 5.5);
    scene.add(ring);
    world.couragePulseRing = ring;
    world.couragePulseAge = 99;
    return ring;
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
// 1. DANIEL'S STEADY LIGHT Lv 1 — Royal Scroll Courtroom (daniel_scroll_courtroom)
// ============================================================================
export function buildDanielScrollCourtroomDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildDanielScrollCourtroomDiorama';
    const goalZ = -96;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -15, maxX: 15, minZ: goalZ - 8, maxZ: 11 };

    // Polished marble courtroom floor slabs (InstancedMesh)
    const slabCount = 38;
    const slabs = new T.InstancedMesh(
        new T.BoxGeometry(10.4, 0.14, 2.7),
        new T.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.42 }),
        slabCount
    );
    for (let i = 0; i < slabCount; i += 1) {
        dummy.position.set(0, 0.07, 8 - i * 2.8);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        slabs.setMatrixAt(i, dummy.matrix);
    }
    slabs.instanceMatrix.needsUpdate = true;
    scene.add(slabs);

    // Marble administrative hall with low cut-away front balustrade (<= 0.94m)
    const hall = new T.Group();
    hall.name = 'daniel-scroll-courtroom';
    const marbleMat = new T.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 });
    const lapisMat = new T.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.5 });
    const woodMat = new T.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
    const goldMat = new T.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.3, roughness: 0.35 });

    const westWall = new T.Mesh(new T.BoxGeometry(0.8, 4.4, 108), marbleMat);
    westWall.position.set(-13.4, 2.2, -46);
    const eastWall = new T.Mesh(new T.BoxGeometry(0.8, 4.4, 108), marbleMat);
    eastWall.position.set(13.4, 2.2, -46);
    const frontL = new T.Mesh(new T.BoxGeometry(8.6, 0.92, 0.7), marbleMat);
    frontL.position.set(-9.1, 0.46, 7.6);
    const frontR = new T.Mesh(new T.BoxGeometry(8.6, 0.92, 0.7), marbleMat);
    frontR.position.set(9.1, 0.46, 7.6);
    const carpet = new T.Mesh(new T.BoxGeometry(3.8, 0.06, 104), lapisMat);
    carpet.position.set(0, 0.16, -44);
    hall.add(westWall, eastWall, frontL, frontR, carpet);
    scene.add(hall);

    // Instanced marble columns flanking the courtroom
    const colCount = isEco ? 14 : 22;
    const cols = new T.InstancedMesh(
        new T.CylinderGeometry(0.46, 0.52, 4.6, 10),
        marbleMat,
        colCount
    );
    for (let i = 0; i < colCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = 2 - Math.floor(i / 2) * (94 / Math.max(1, colCount / 2));
        dummy.position.set(side * 9.8, 2.3, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cols.setMatrixAt(i, dummy.matrix);
    }
    cols.instanceMatrix.needsUpdate = true;
    scene.add(cols);

    // Scribe desks, ledger shelves & seal chests along side bays
    for (let i = 0; i < 6; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -12 - i * 13.5;
        const desk = new T.Mesh(new T.BoxGeometry(2.4, 1.0, 1.4), woodMat);
        desk.position.set(side * 7.6, 0.5, z);
        const shelf = new T.Mesh(new T.BoxGeometry(1.1, 2.6, 3.2), woodMat);
        shelf.position.set(side * 11.8, 1.3, z);
        const chest = new T.Mesh(new T.BoxGeometry(1.0, 0.72, 0.85), goldMat);
        chest.position.set(side * 7.6, 1.36, z);
        scene.add(desk, shelf, chest);
    }

    populateSuppliesList(T, scene, world, lv, [
        { key: 'stewardship_seal_1', label: 'Ledger Integrity Seal', x: -5.4, z: -18.0 },
        { key: 'stewardship_seal_2', label: 'Fairness Scroll Seal', x: 5.4, z: -40.0 },
        { key: 'stewardship_seal_3', label: 'Royal Trust Seal', x: -4.6, z: -58.0 }
    ], 0xfbbf24, 0xd97706);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.4, 3.2, 26),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.84, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.14;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0x3b82f6, () => 0);
}

// ============================================================================
// 2. DANIEL'S STEADY LIGHT Lv 2 — Upper Window Prayer Chamber (daniel_window_chamber)
// ============================================================================
export function buildDanielWindowChamberDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildDanielWindowChamberDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -14.5, maxX: 14.5, minZ: goalZ - 8, maxZ: 11 };

    // Warm stone upstairs chamber floor & woven prayer rug
    const chamber = new T.Group();
    chamber.name = 'daniel-window-prayer-chamber';
    const stoneFloor = new T.Mesh(
        new T.BoxGeometry(26, 0.16, trailLen + 24),
        new T.MeshStandardMaterial({ color: 0x7c6f64, roughness: 0.88 })
    );
    stoneFloor.position.set(0, 0.08, -trailLen * 0.48);
    const wallMat = new T.MeshStandardMaterial({ color: 0xb49f84, roughness: 0.86 });
    const rugMat = new T.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.92 });
    const rugBorderMat = new T.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.72 });

    const westWall = new T.Mesh(new T.BoxGeometry(0.8, 4.2, trailLen + 22), wallMat);
    westWall.position.set(-12.6, 2.1, -trailLen * 0.48);
    const eastWall = new T.Mesh(new T.BoxGeometry(0.8, 4.2, trailLen + 22), wallMat);
    eastWall.position.set(12.6, 2.1, -trailLen * 0.48);
    // Cut-away low front wall (<= 0.92m)
    const frontL = new T.Mesh(new T.BoxGeometry(8.2, 0.9, 0.65), wallMat);
    frontL.position.set(-8.4, 0.45, 7.6);
    const frontR = new T.Mesh(new T.BoxGeometry(8.2, 0.9, 0.65), wallMat);
    frontR.position.set(8.4, 0.45, 7.6);

    const rug = new T.Mesh(new T.BoxGeometry(5.2, 0.06, 28), rugMat);
    rug.position.set(0, 0.18, -22);
    const rugTrim = new T.Mesh(new T.BoxGeometry(5.8, 0.04, 28.6), rugBorderMat);
    rugTrim.position.set(0, 0.165, -22);
    chamber.add(stoneFloor, westWall, eastWall, frontL, frontR, rugTrim, rug);

    // Open arched skyline window frame at far end overlooking city lanterns
    const archMat = new T.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 });
    const windowPillarL = new T.Mesh(new T.BoxGeometry(1.4, 5.2, 1.0), archMat);
    windowPillarL.position.set(-5.6, 2.6, goalZ - 2.0);
    const windowPillarR = new T.Mesh(new T.BoxGeometry(1.4, 5.2, 1.0), archMat);
    windowPillarR.position.set(5.6, 2.6, goalZ - 2.0);
    const windowLintel = new T.Mesh(new T.BoxGeometry(12.6, 0.9, 1.0), archMat);
    windowLintel.position.set(0, 5.3, goalZ - 2.0);
    chamber.add(windowPillarL, windowPillarR, windowLintel);
    scene.add(chamber);

    // Instanced oil lamp stands along both chamber walls
    const lampCount = isEco ? 12 : 20;
    const lamps = new T.InstancedMesh(
        new T.CylinderGeometry(0.18, 0.28, 1.65, 8),
        new T.MeshStandardMaterial({ color: 0xd97706, emissive: 0x92400e, emissiveIntensity: 0.35 }),
        lampCount
    );
    for (let i = 0; i < lampCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -4 - Math.floor(i / 2) * (trailLen / Math.max(1, lampCount / 2));
        dummy.position.set(side * 10.6, 0.84, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lamps.setMatrixAt(i, dummy.matrix);
    }
    lamps.instanceMatrix.needsUpdate = true;
    scene.add(lamps);

    // 2 Light-Shutter Levers swinging tall chamber shutters wide open
    const shutterMat = new T.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82 });
    populateInteractiveLevers(T, scene, world, lv, [
        { id: 'shutter_lever_1', label: 'West Light-Shutter Lever', leverX: -7.4, leverZ: -38.0, bridgeX: 0, bridgeZ: -42.0 },
        { id: 'shutter_lever_2', label: 'East Light-Shutter Lever', leverX: 7.4, leverZ: -74.0, bridgeX: 0, bridgeZ: -78.0 }
    ], 0x312e81, 0x92400e, (spec, idx) => {
        const shutterPivot = new T.Group();
        shutterPivot.position.set(idx === 0 ? -11.4 : 11.4, 2.2, spec.bridgeZ);
        const leaf = new T.Mesh(new T.BoxGeometry(0.24, 2.8, 3.2), shutterMat);
        shutterPivot.add(leaf);
        scene.add(shutterPivot);
        return { shutterPivot, isLightShutter: true };
    });

    populateSuppliesList(T, scene, world, lv, [
        { key: 'prayer_lamp_oil', label: 'Evening Lamp Oil', x: -4.8, z: -18.0 },
        { key: 'psalm_scroll', label: 'Gratitude Psalm Scroll', x: 4.8, z: -50.0 },
        { key: 'window_lantern', label: 'Open-Window Lantern', x: -4.4, z: -84.0 }
    ], 0xfde047, 0xd97706);

    // Decoy edict banners to avoid
    populateDetourTokens(T, scene, world, [
        { x: 5.4, z: -24.0 },
        { x: -5.4, z: -60.0 },
        { x: 5.2, z: -92.0 }
    ], 0xe11d48, 0x9f1239);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.4, 3.3, 26),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.14;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0x6366f1, () => 0);
}

// ============================================================================
// 3. DANIEL'S STEADY LIGHT Lv 3 — Palace Courtyard & Decoy Traps (daniel_palace_courtyard)
// ============================================================================
export function buildDanielPalaceCourtyardDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildDanielPalaceCourtyardDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -16.5, maxX: 16.5, minZ: goalZ - 8, maxZ: 12 };

    // Grand colonnaded courtyard pavement
    const pave = new T.Mesh(
        new T.BoxGeometry(30, 0.14, trailLen + 24),
        new T.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 })
    );
    pave.position.set(0, 0.07, -trailLen * 0.48);
    scene.add(pave);

    // Cut-away low courtyard front parapet (<= 0.94m)
    const stoneMat = new T.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78 });
    const frontL = new T.Mesh(new T.BoxGeometry(9.6, 0.94, 0.75), stoneMat);
    frontL.position.set(-10.2, 0.47, 8.2);
    const frontR = new T.Mesh(new T.BoxGeometry(9.6, 0.94, 0.75), stoneMat);
    frontR.position.set(10.2, 0.47, 8.2);
    scene.add(frontL, frontR);

    // Instanced colonnade columns & guard alcoves
    const colCount = isEco ? 16 : 26;
    const colonnade = new T.InstancedMesh(
        new T.CylinderGeometry(0.48, 0.56, 4.8, 10),
        stoneMat,
        colCount
    );
    for (let i = 0; i < colCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = 4 - Math.floor(i / 2) * (trailLen / Math.max(1, colCount / 2));
        dummy.position.set(side * 12.6, 2.4, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        colonnade.setMatrixAt(i, dummy.matrix);
    }
    colonnade.instanceMatrix.needsUpdate = true;
    scene.add(colonnade);

    // Central marble courtyard fountain (bypassable left or right)
    const fountain = new T.Group();
    fountain.name = 'daniel-courtyard-fountain';
    fountain.position.set(0, 0, -68);
    const basin = new T.Mesh(new T.CylinderGeometry(3.2, 3.6, 0.75, 16), stoneMat);
    basin.position.y = 0.38;
    const water = new T.Mesh(
        new T.CylinderGeometry(2.85, 2.85, 0.14, 16),
        new T.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.38, roughness: 0.25 })
    );
    water.position.y = 0.76;
    const spire = new T.Mesh(new T.CylinderGeometry(0.45, 0.7, 2.2, 10), stoneMat);
    spire.position.y = 1.45;
    fountain.add(basin, water, spire);
    scene.add(fountain);

    attachPrayerPulseRing(T, scene, world);

    populateSuppliesList(T, scene, world, lv, [
        { key: 'courtyard_lamp', label: 'Colonnade Peace Lamp', x: -5.6, z: -22.0 },
        { key: 'fountain_token', label: 'Still Water Token', x: 5.6, z: -64.0 },
        { key: 'steady_mantle', label: 'Faithful Watch Scroll', x: -5.0, z: -96.0 }
    ], 0xfbbf24, 0xd97706);

    populateDetourTokens(T, scene, world, [
        { x: 5.8, z: -38.0 },
        { x: -5.8, z: -78.0 }
    ], 0xf43f5e, 0x9f1239);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.5, 3.3, 26),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.14;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xf59e0b, () => 0);
}

// ============================================================================
// 4. DANIEL'S STEADY LIGHT Lv 4 — The Stone-Sealed Den (daniel_stone_den)
// ============================================================================
export function buildDanielStoneDenDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildDanielStoneDenDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -16, maxX: 16, minZ: goalZ - 8, maxZ: 12 };

    // Circular terraced stone pit chambers along the den floor
    const pitStoneMat = new T.MeshStandardMaterial({ color: 0x44403c, roughness: 0.94 });
    const terraceRimMat = new T.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 });
    const denFloor = new T.Mesh(new T.BoxGeometry(28, 0.16, trailLen + 24), pitStoneMat);
    denFloor.position.set(0, 0.08, -trailLen * 0.48);
    scene.add(denFloor);

    // Cut-away low stone rim in front (<= 0.95m)
    const rimL = new T.Mesh(new T.BoxGeometry(9.2, 0.95, 0.8), terraceRimMat);
    rimL.position.set(-9.6, 0.48, 8.0);
    const rimR = new T.Mesh(new T.BoxGeometry(9.2, 0.95, 0.8), terraceRimMat);
    rimR.position.set(9.6, 0.48, 8.0);
    scene.add(rimL, rimR);

    // Terraced stone pit walls & torch sconces (InstancedMesh)
    const wallSegCount = isEco ? 18 : 28;
    const wallSegs = new T.InstancedMesh(
        new T.BoxGeometry(2.6, 4.6, 4.2),
        terraceRimMat,
        wallSegCount
    );
    const sconceMesh = new T.InstancedMesh(
        new T.ConeGeometry(0.28, 0.72, 6),
        new T.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.8 }),
        wallSegCount
    );
    for (let i = 0; i < wallSegCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = 2 - Math.floor(i / 2) * (trailLen / Math.max(1, wallSegCount / 2));
        const pitBulge = Math.sin((i / wallSegCount) * Math.PI) * 2.2;
        dummy.position.set(side * (12.8 + pitBulge), 2.3, z);
        dummy.rotation.set(0, side * 0.14, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        wallSegs.setMatrixAt(i, dummy.matrix);

        dummy.position.set(side * (11.2 + pitBulge), 2.65, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        sconceMesh.setMatrixAt(i, dummy.matrix);
    }
    wallSegs.instanceMatrix.needsUpdate = true;
    sconceMesh.instanceMatrix.needsUpdate = true;
    scene.add(wallSegs, sconceMesh);

    attachPrayerPulseRing(T, scene, world);

    // 3 Sequential Stone Alcove Beacons
    const bowlMat = new T.MeshStandardMaterial({ color: 0x78716c, roughness: 0.85 });
    const flameMat = new T.MeshBasicMaterial({ color: 0xfde047 });
    populateSequentialStations(T, scene, world, lv, [
        { id: 'den_beacon_1', label: '1. Light West Alcove Beacon', x: -6.2, z: -42.0 },
        { id: 'den_beacon_2', label: '2. Light East Alcove Beacon', x: 6.2, z: -84.0 },
        { id: 'den_beacon_3', label: '3. Light Center Peace Beacon', x: 0.0, z: -116.0 }
    ], (st) => {
        const bowl = new T.Mesh(new T.CylinderGeometry(0.72, 0.45, 0.95, 8), bowlMat);
        bowl.position.set(st.x, 0.48, st.z);
        const flame = new T.Mesh(new T.ConeGeometry(0.46, 1.05, 7), flameMat);
        flame.position.set(st.x, 1.45, st.z);
        flame.visible = false;
        scene.add(bowl, flame);
        return { bowl, flame };
    });

    populateSuppliesList(T, scene, world, lv, [
        { key: 'alcove_ember_1', label: 'Quiet Trust Ember', x: -5.8, z: -22.0 },
        { key: 'alcove_ember_2', label: 'Peace Ring Torch', x: 5.8, z: -64.0 },
        { key: 'alcove_ember_3', label: 'Steadfast Watch Lamp', x: -5.4, z: -100.0 }
    ], 0xfbbf24, 0xd97706);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.5, 3.4, 26),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.86, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.14;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xf59e0b, () => 0);
}

// ============================================================================
// 5. DANIEL'S STEADY LIGHT Lv 5 — Dawn Watch & Stone Roll-Back (daniel_dawn_ascent)
// ============================================================================
export function buildDanielDawnAscentDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildDanielDawnAscentDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -15.5, maxX: 15.5, minZ: goalZ - 8, maxZ: 12 };

    // Midnight den floor stepping toward sunlit dawn veranda
    const stoneStepMat = new T.MeshStandardMaterial({ color: 0x57534e, roughness: 0.88 });
    const dawnStoneMat = new T.MeshStandardMaterial({ color: 0xd6c7b2, roughness: 0.78 });
    const denWalk = new T.Mesh(new T.BoxGeometry(14.5, 0.14, 102), stoneStepMat);
    denWalk.position.set(0, 0.07, -44);
    const verandaFloor = new T.Mesh(new T.BoxGeometry(24.5, 0.2, 46), dawnStoneMat);
    verandaFloor.position.set(0, 0.1, -118);
    scene.add(denWalk, verandaFloor);

    // Cut-away low front entrance stone walls (<= 0.94m)
    const frontL = new T.Mesh(new T.BoxGeometry(8.2, 0.92, 0.7), stoneStepMat);
    frontL.position.set(-8.6, 0.46, 7.6);
    const frontR = new T.Mesh(new T.BoxGeometry(8.2, 0.92, 0.7), stoneStepMat);
    frontR.position.set(8.6, 0.46, 7.6);
    scene.add(frontL, frontR);

    // Instanced ascending terrace pillars shifting toward golden sunrise veranda
    const pillarCount = isEco ? 14 : 24;
    const pillars = new T.InstancedMesh(
        new T.BoxGeometry(1.1, 3.8, 1.1),
        dawnStoneMat,
        pillarCount
    );
    for (let i = 0; i < pillarCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -6 - Math.floor(i / 2) * (trailLen / Math.max(1, pillarCount / 2));
        dummy.position.set(side * 10.6, 1.9, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pillars.setMatrixAt(i, dummy.matrix);
    }
    pillars.instanceMatrix.needsUpdate = true;
    scene.add(pillars);

    attachPrayerPulseRing(T, scene, world);

    // 3 Sunrise Light Braziers on the ascending dawn terrace
    const brazierMat = new T.MeshStandardMaterial({ color: 0x92400e, roughness: 0.6 });
    const flameMat = new T.MeshBasicMaterial({ color: 0xfef08a });
    populateSequentialStations(T, scene, world, lv, [
        { id: 'sunrise_brazier_1', label: '1. Raise First Sunrise Brazier', x: -4.8, z: -98.0 },
        { id: 'sunrise_brazier_2', label: '2. Raise Second Sunrise Brazier', x: 4.8, z: -110.0 },
        { id: 'sunrise_brazier_3', label: '3. Raise Dawn Veranda Brazier', x: 0.0, z: -120.0 }
    ], (st) => {
        const tripod = new T.Mesh(new T.CylinderGeometry(0.85, 0.5, 1.15, 8), brazierMat);
        tripod.position.set(st.x, 0.58, st.z);
        const flame = new T.Mesh(new T.ConeGeometry(0.55, 1.35, 7), flameMat);
        flame.position.set(st.x, 1.82, st.z);
        flame.visible = false;
        scene.add(tripod, flame);
        return { tripod, flame };
    });

    populateSuppliesList(T, scene, world, lv, [
        { key: 'dawn_flame_1', label: 'First-Light Ember', x: -4.2, z: -18.0 },
        { key: 'dawn_flame_2', label: 'Morning Watch Spark', x: 4.2, z: -48.0 },
        { key: 'dawn_flame_3', label: 'Sunrise Song Torch', x: -4.0, z: -76.0 }
    ], 0xfde047, 0xd97706);

    // Morning Veranda Sunrise Flare
    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.6, 3.6, 28),
        new T.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.88, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.14;
    const dawnBeam = new T.Mesh(
        new T.CylinderGeometry(0.8, 3.4, 24, 12, 1, true),
        new T.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.3, side: T.DoubleSide, depthWrite: false })
    );
    dawnBeam.position.set(0, 12, 0);
    goal.add(goalRing, dawnBeam);
    scene.add(goal);
    world.goalMarker = goal;
    world.dawnFlareMesh = dawnBeam;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xf59e0b, () => 0);
}

// ============================================================================
// 6. DAVID & THE SMOOTH STONES Lv 1 — Shepherd's Pasture & Provision Cart (david_pasture_camp)
// ============================================================================
export function buildDavidPastureCampDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildDavidPastureCampDiorama';
    const goalZ = -96;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -15.5, maxX: 15.5, minZ: goalZ - 8, maxZ: 11 };

    // Sunlit green pasture trail
    const meadow = new T.Mesh(
        new T.BoxGeometry(30, 0.12, 118),
        new T.MeshStandardMaterial({ color: 0x5c7c42, roughness: 0.94 })
    );
    meadow.position.set(0, 0.06, -46);
    const dirtPath = new T.Mesh(
        new T.BoxGeometry(6.8, 0.14, 112),
        new T.MeshStandardMaterial({ color: 0xa68966, roughness: 0.92 })
    );
    dirtPath.position.set(0, 0.075, -45);
    scene.add(meadow, dirtPath);

    // Cut-away low wooden supply fence in front (<= 0.92m)
    const timberMat = new T.MeshStandardMaterial({ color: 0x7c4a22, roughness: 0.88 });
    const frontRailL = new T.Mesh(new T.BoxGeometry(8.8, 0.88, 0.36), timberMat);
    frontRailL.position.set(-9.2, 0.44, 7.6);
    const frontRailR = new T.Mesh(new T.BoxGeometry(8.8, 0.88, 0.36), timberMat);
    frontRailR.position.set(9.2, 0.44, 7.6);
    scene.add(frontRailL, frontRailR);

    // Instanced wooden fence posts flanking the pasture
    const postCount = isEco ? 18 : 30;
    const posts = new T.InstancedMesh(
        new T.BoxGeometry(0.32, 1.35, 0.32),
        timberMat,
        postCount
    );
    for (let i = 0; i < postCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = 4 - Math.floor(i / 2) * (98 / Math.max(1, postCount / 2));
        dummy.position.set(side * 12.0, 0.68, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        posts.setMatrixAt(i, dummy.matrix);
    }
    posts.instanceMatrix.needsUpdate = true;
    scene.add(posts);

    // Wooden sheep shed (east) & loaded provision cart (west)
    const shed = new T.Group();
    shed.name = 'david-sheep-shed';
    const shedBack = new T.Mesh(new T.BoxGeometry(4.4, 2.8, 9.5), timberMat);
    shedBack.position.set(10.6, 1.4, -26);
    const shedRoof = new T.Mesh(
        new T.ConeGeometry(4.2, 1.8, 4),
        new T.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9 })
    );
    shedRoof.rotation.y = Math.PI / 4;
    shedRoof.position.set(10.6, 3.6, -26);
    shed.add(shedBack, shedRoof);
    scene.add(shed);

    const cart = new T.Group();
    cart.name = 'david-provision-cart';
    cart.position.set(-8.6, 0, -48);
    const cartBed = new T.Mesh(new T.BoxGeometry(2.6, 0.8, 4.2), timberMat);
    cartBed.position.y = 1.05;
    const wheelMat = new T.MeshStandardMaterial({ color: 0x5c3416, roughness: 0.85 });
    const wL = new T.Mesh(new T.CylinderGeometry(0.68, 0.68, 0.24, 10), wheelMat);
    wL.rotation.z = Math.PI / 2;
    wL.position.set(-1.45, 0.68, 0);
    const wR = new T.Mesh(new T.CylinderGeometry(0.68, 0.68, 0.24, 10), wheelMat);
    wR.rotation.z = Math.PI / 2;
    wR.position.set(1.45, 0.68, 0);
    const sackMat = new T.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.9 });
    const sack = new T.Mesh(new T.SphereGeometry(0.75, 8, 6), sackMat);
    sack.scale.set(1.2, 0.8, 1.4);
    sack.position.set(0, 1.75, 0);
    cart.add(cartBed, wL, wR, sack);
    scene.add(cart);

    // Grazing pasture sheep (InstancedMesh)
    const sheepCount = isEco ? 8 : 14;
    const sheepMesh = new T.InstancedMesh(
        new T.SphereGeometry(0.55, 8, 6),
        new T.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.92 }),
        sheepCount
    );
    for (let i = 0; i < sheepCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        dummy.position.set(side * (6.8 + (i % 3) * 1.4), 0.58, -10 - i * 5.8);
        dummy.rotation.set(0, i * 0.6, 0);
        dummy.scale.set(1.15, 0.88, 1.35);
        dummy.updateMatrix();
        sheepMesh.setMatrixAt(i, dummy.matrix);
    }
    sheepMesh.instanceMatrix.needsUpdate = true;
    scene.add(sheepMesh);

    populateSuppliesList(T, scene, world, lv, [
        { key: 'pasture_bread', label: 'Warm Loaves Bundle', x: -5.2, z: -18.0 },
        { key: 'roasted_grain', label: 'Roasted Grain Sack', x: 5.2, z: -38.0 },
        { key: 'cheese_pack', label: 'Hillside Cheese Pack', x: -4.4, z: -58.0 }
    ], 0xfbbf24, 0xd97706);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.4, 3.2, 26),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.84, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.14;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0x22c55e, () => 0);
}

// ============================================================================
// 7. DAVID & THE SMOOTH STONES Lv 2 — Ridge Camp & Armor Tent (david_armor_tent)
// ============================================================================
export function buildDavidArmorTentDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildDavidArmorTentDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -15.5, maxX: 15.5, minZ: goalZ - 8, maxZ: 12 };

    // Hillside camp lane
    const ridge = new T.Mesh(
        new T.BoxGeometry(29, 0.14, trailLen + 24),
        new T.MeshStandardMaterial({ color: 0x8a795d, roughness: 0.92 })
    );
    ridge.position.set(0, 0.07, -trailLen * 0.48);
    scene.add(ridge);

    // Cut-away low front camp rail (<= 0.92m)
    const railMat = new T.MeshStandardMaterial({ color: 0x78350f, roughness: 0.86 });
    const frontL = new T.Mesh(new T.BoxGeometry(8.4, 0.9, 0.4), railMat);
    frontL.position.set(-8.8, 0.45, 7.6);
    const frontR = new T.Mesh(new T.BoxGeometry(8.4, 0.9, 0.4), railMat);
    frontR.position.set(8.8, 0.45, 7.6);
    scene.add(frontL, frontR);

    // Instanced hillside canvas tents
    const tentCount = isEco ? 10 : 18;
    const tents = new T.InstancedMesh(
        new T.ConeGeometry(2.3, 3.1, 4),
        new T.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.88 }),
        tentCount
    );
    for (let i = 0; i < tentCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -6 - Math.floor(i / 2) * (trailLen / Math.max(1, tentCount / 2));
        dummy.position.set(side * 11.2, 1.55, z);
        dummy.rotation.set(0, Math.PI / 4, 0);
        dummy.scale.set(1.05, 1, 1.2);
        dummy.updateMatrix();
        tents.setMatrixAt(i, dummy.matrix);
    }
    tents.instanceMatrix.needsUpdate = true;
    scene.add(tents);

    // Oversized Heavy Bronze Armor Mannequins (gentle slow-down if brushed — zero damage!)
    const bronzeMat = new T.MeshStandardMaterial({ color: 0xb45309, metalness: 0.45, roughness: 0.45 });
    const armorSpecs = [
        { x: -3.2, z: -32.0, radius: 2.35 },
        { x: 3.4, z: -56.0, radius: 2.35 },
        { x: -3.0, z: -78.0, radius: 2.35 },
        { x: 3.2, z: -98.0, radius: 2.35 }
    ];
    if (!Array.isArray(world.heavyArmorZones)) world.heavyArmorZones = [];
    for (let i = 0; i < armorSpecs.length; i += 1) {
        const sp = armorSpecs[i];
        const stand = new T.Group();
        stand.name = `heavy-bronze-armor-${i}`;
        stand.position.set(sp.x, 0, sp.z);
        const chest = new T.Mesh(new T.CylinderGeometry(0.76, 0.62, 1.65, 8), bronzeMat);
        chest.position.y = 1.45;
        const helm = new T.Mesh(new T.SphereGeometry(0.54, 8, 6), bronzeMat);
        helm.position.y = 2.55;
        const slowRing = new T.Mesh(
            new T.RingGeometry(1.5, 2.25, 20),
            new T.MeshBasicMaterial({ color: 0xd97706, transparent: true, opacity: 0.36, side: T.DoubleSide })
        );
        slowRing.rotation.x = -Math.PI / 2;
        slowRing.position.y = 0.1;
        stand.add(chest, helm, slowRing);
        scene.add(stand);
        world.heavyArmorZones.push({ x: sp.x, z: sp.z, radius: sp.radius, group: stand });
    }

    populateSuppliesList(T, scene, world, lv, [
        { key: 'shepherd_staff', label: 'Simple Shepherd Staff', x: -4.8, z: -20.0 },
        { key: 'leather_pouch', label: 'Shepherd Pouch', x: 4.8, z: -52.0 },
        { key: 'shepherd_sling', label: 'Woven Shepherd Sling', x: -4.4, z: -84.0 }
    ], 0x38bdf8, 0x0284c7);

    populateDetourTokens(T, scene, world, [
        { x: 5.4, z: -36.0 },
        { x: -5.4, z: -72.0 }
    ], 0xd97706, 0x92400e);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.4, 3.3, 26),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.14;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0x0ea5e9, () => 0);
}

// ============================================================================
// 8. DAVID & THE SMOOTH STONES Lv 3 — Valley Brook & Five Smooth Stones (david_valley_brook)
// ============================================================================
export function buildDavidValleyBrookDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildDavidValleyBrookDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -16, maxX: 16, minZ: goalZ - 8, maxZ: 12 };

    // Green valley banks & sparkling central brook
    const banks = new T.Mesh(
        new T.BoxGeometry(31, 0.12, trailLen + 24),
        new T.MeshStandardMaterial({ color: 0x4d7c4f, roughness: 0.94 })
    );
    banks.position.set(0, 0.06, -trailLen * 0.48);
    const brookWater = new T.Mesh(
        new T.BoxGeometry(6.6, 0.15, trailLen + 20),
        new T.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.34, roughness: 0.25 })
    );
    brookWater.position.set(0, 0.08, -trailLen * 0.48);
    scene.add(banks, brookWater);

    // Cut-away low stone bank walls in front (<= 0.92m)
    const rockMat = new T.MeshStandardMaterial({ color: 0x78716c, roughness: 0.88 });
    const frontL = new T.Mesh(new T.BoxGeometry(8.6, 0.9, 0.7), rockMat);
    frontL.position.set(-9.2, 0.45, 7.6);
    const frontR = new T.Mesh(new T.BoxGeometry(8.6, 0.9, 0.7), rockMat);
    frontR.position.set(9.2, 0.45, 7.6);
    scene.add(frontL, frontR);

    // Instanced natural stepping stones along the brook
    const stepCount = 36;
    const stepMesh = new T.InstancedMesh(
        new T.CylinderGeometry(1.15, 1.3, 0.22, 8),
        rockMat,
        stepCount
    );
    for (let i = 0; i < stepCount; i += 1) {
        const z = 4 - i * 3.8;
        const x = Math.sin(i * 0.7) * 1.45;
        dummy.position.set(x, 0.16, z);
        dummy.rotation.set(0, i * 0.4, 0);
        dummy.scale.set(1.1, 1, 0.95);
        dummy.updateMatrix();
        stepMesh.setMatrixAt(i, dummy.matrix);
    }
    stepMesh.instanceMatrix.needsUpdate = true;
    scene.add(stepMesh);

    // Instanced lakeside reeds flanking both banks
    const reedCount = isEco ? 20 : 36;
    const reeds = new T.InstancedMesh(
        new T.ConeGeometry(0.24, 1.65, 5),
        new T.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 }),
        reedCount
    );
    for (let i = 0; i < reedCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = 2 - Math.floor(i / 2) * (trailLen / Math.max(1, reedCount / 2));
        dummy.position.set(side * (6.2 + (i % 3) * 1.4), 0.84, z);
        dummy.rotation.set(0, i * 0.5, side * 0.08);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        reeds.setMatrixAt(i, dummy.matrix);
    }
    reeds.instanceMatrix.needsUpdate = true;
    scene.add(reeds);

    // 2 Stepping-Stone / Sluice Levers
    populateInteractiveLevers(T, scene, world, lv, [
        { id: 'brook_sluice_1', label: 'Upper Stepping-Stone Lever', leverX: -7.4, leverZ: -44.0, bridgeX: 0, bridgeZ: -48.0 },
        { id: 'brook_sluice_2', label: 'Lower Sluice-Gate Lever', leverX: 7.4, leverZ: -90.0, bridgeX: 0, bridgeZ: -94.0 }
    ], 0x0284c7, 0x92400e);

    // 5 Smooth Virtue Stones (Trust, Calm, Truth, Brave, Humble)
    populateSuppliesList(T, scene, world, lv, [
        { key: 'virtue_stone_trust', label: 'Smooth Stone: Trust', virtue: 'Trust', x: -4.2, z: -16.0 },
        { key: 'virtue_stone_calm', label: 'Smooth Stone: Calm', virtue: 'Calm', x: 4.6, z: -34.0 },
        { key: 'virtue_stone_truth', label: 'Smooth Stone: Truth', virtue: 'Truth', x: -4.6, z: -58.0 },
        { key: 'virtue_stone_brave', label: 'Smooth Stone: Brave', virtue: 'Brave', x: 4.4, z: -84.0 },
        { key: 'virtue_stone_humble', label: 'Smooth Stone: Humble', virtue: 'Humble', x: -3.8, z: -108.0 }
    ], 0x38bdf8, 0x0284c7, true);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.5, 3.3, 26),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.16;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0x0ea5e9, () => 0);
}

// ============================================================================
// 9. DAVID & THE SMOOTH STONES Lv 4 — The Valley Echo Ridge (david_echo_ridge)
// ============================================================================
export function buildDavidEchoRidgeDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildDavidEchoRidgeDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -16, maxX: 16, minZ: goalZ - 8, maxZ: 12 };

    // Ravine amphitheater floor
    const ravine = new T.Mesh(
        new T.BoxGeometry(28, 0.14, trailLen + 26),
        new T.MeshStandardMaterial({ color: 0x7c5e42, roughness: 0.94 })
    );
    ravine.position.set(0, 0.07, -trailLen * 0.48);
    scene.add(ravine);

    // Cut-away low ravine ledge in front (<= 0.94m)
    const cliffMat = new T.MeshStandardMaterial({ color: 0x9a5b3b, roughness: 0.9 });
    const frontL = new T.Mesh(new T.BoxGeometry(8.8, 0.92, 0.8), cliffMat);
    frontL.position.set(-9.2, 0.46, 7.8);
    const frontR = new T.Mesh(new T.BoxGeometry(8.8, 0.92, 0.8), cliffMat);
    frontR.position.set(9.2, 0.46, 7.8);
    scene.add(frontL, frontR);

    // Opposing terraced cliff walls (InstancedMesh)
    const cliffCount = isEco ? 16 : 28;
    const cliffs = new T.InstancedMesh(
        new T.BoxGeometry(3.2, 5.4, 5.2),
        cliffMat,
        cliffCount
    );
    for (let i = 0; i < cliffCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = 0 - Math.floor(i / 2) * (trailLen / Math.max(1, cliffCount / 2));
        dummy.position.set(side * (13.4 + (i % 3) * 0.7), 2.7, z);
        dummy.rotation.set(0, side * 0.12, 0);
        dummy.scale.set(1, 0.85 + (i % 3) * 0.18, 1);
        dummy.updateMatrix();
        cliffs.setMatrixAt(i, dummy.matrix);
    }
    cliffs.instanceMatrix.needsUpdate = true;
    scene.add(cliffs);

    // Shelter boulders along the ravine (standing near one shields from sweeping shadow waves)
    const boulderMat = new T.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 });
    const boulderSpecs = [
        { x: -4.2, z: -26.0, radius: 2.3 },
        { x: 4.2, z: -58.0, radius: 2.3 },
        { x: -4.2, z: -90.0, radius: 2.3 },
        { x: 4.2, z: -116.0, radius: 2.3 }
    ];
    if (!Array.isArray(world.shelterBoulders)) world.shelterBoulders = [];
    for (let i = 0; i < boulderSpecs.length; i += 1) {
        const b = boulderSpecs[i];
        const rock = new T.Mesh(new T.DodecahedronGeometry(1.35, 0), boulderMat);
        rock.position.set(b.x, 1.0, b.z);
        const shelterRing = new T.Mesh(
            new T.RingGeometry(1.5, 2.2, 18),
            new T.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.34, side: T.DoubleSide })
        );
        shelterRing.rotation.x = -Math.PI / 2;
        shelterRing.position.set(b.x, 0.12, b.z);
        scene.add(rock, shelterRing);
        world.shelterBoulders.push({ x: b.x, z: b.z, radius: b.radius, mesh: rock });
    }

    // Distant towering intimidation shadow-silhouette on the far ridge (non-violent visual landmark)
    const shadowMonolith = new T.Group();
    shadowMonolith.name = 'david-distant-shadow-silhouette';
    shadowMonolith.position.set(0, 0, goalZ - 14);
    const monoMat = new T.MeshStandardMaterial({
        color: 0x1e1b4b,
        emissive: 0x4338ca,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.72
    });
    const torso = new T.Mesh(new T.CylinderGeometry(1.4, 2.2, 8.6, 8), monoMat);
    torso.position.y = 4.3;
    const crown = new T.Mesh(new T.SphereGeometry(1.35, 8, 6), monoMat);
    crown.position.y = 9.4;
    shadowMonolith.add(torso, crown);
    scene.add(shadowMonolith);
    world.distantShadowSilhouette = shadowMonolith;

    populateSuppliesList(T, scene, world, lv, [
        { key: 'ridge_banner_1', label: 'Steadfast Heart Banner', x: -5.4, z: -22.0 },
        { key: 'ridge_banner_2', label: 'Boulder Shelter Lantern', x: 5.4, z: -66.0 },
        { key: 'ridge_banner_3', label: 'Humble Hope Standard', x: -5.0, z: -102.0 }
    ], 0xfbbf24, 0xd97706);

    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.5, 3.4, 26),
        new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.86, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.14;
    goal.add(goalRing);
    scene.add(goal);
    world.goalMarker = goal;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xf59e0b, () => 0);
}

// ============================================================================
// 10. DAVID & THE SMOOTH STONES Lv 5 — Elah Sunrise Clearing (david_valley_victory)
// ============================================================================
export function buildDavidValleyVictoryDiorama(ctx) {
    const T = resolveThree(ctx);
    const { scene, world, lv, isEco } = ctx;
    const dummy = getDummy(T, ctx);
    world.dioramaBuilderName = 'buildDavidValleyVictoryDiorama';
    const trailLen = world.trailLen;
    const goalZ = 6 - trailLen;
    world.goalZ = goalZ;
    world.goalX = 0;
    world.bounds = { minX: -16, maxX: 16, minZ: goalZ - 8, maxZ: 12 };

    // Broad Elah Valley arena shifting from dusk to golden sunrise
    const arenaFloor = new T.Mesh(
        new T.BoxGeometry(30, 0.14, trailLen + 26),
        new T.MeshStandardMaterial({ color: 0x6b7c42, roughness: 0.92 })
    );
    arenaFloor.position.set(0, 0.07, -trailLen * 0.48);
    scene.add(arenaFloor);

    // Cut-away low wooden valley rail in front (<= 0.92m)
    const timberMat = new T.MeshStandardMaterial({ color: 0x78350f, roughness: 0.86 });
    const frontL = new T.Mesh(new T.BoxGeometry(8.6, 0.9, 0.45), timberMat);
    frontL.position.set(-9.0, 0.45, 7.6);
    const frontR = new T.Mesh(new T.BoxGeometry(8.6, 0.9, 0.45), timberMat);
    frontR.position.set(9.0, 0.45, 7.6);
    scene.add(frontL, frontR);

    // Instanced ridge tents ringing the Elah Valley clearing
    const tentCount = isEco ? 14 : 24;
    const tents = new T.InstancedMesh(
        new T.ConeGeometry(2.1, 2.9, 4),
        new T.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 }),
        tentCount
    );
    for (let i = 0; i < tentCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -6 - Math.floor(i / 2) * (trailLen / Math.max(1, tentCount / 2));
        dummy.position.set(side * 13.0, 1.45, z);
        dummy.rotation.set(0, Math.PI / 4, 0);
        dummy.scale.set(1, 1, 1.15);
        dummy.updateMatrix();
        tents.setMatrixAt(i, dummy.matrix);
    }
    tents.instanceMatrix.needsUpdate = true;
    scene.add(tents);

    attachCouragePulseRing(T, scene, world);

    // Towering non-violent Fear-Shadow Barrier that shatters in golden light after 3 Courage Pulse rings!
    const barrierGroup = new T.Group();
    barrierGroup.name = 'david-fear-shadow-barrier';
    barrierGroup.position.set(0, 0, -124.5);
    const barrierMat = new T.MeshStandardMaterial({
        color: 0x312e81,
        emissive: 0x6366f1,
        emissiveIntensity: 0.48,
        transparent: true,
        opacity: 0.78
    });
    const wallCore = new T.Mesh(new T.BoxGeometry(10.8, 6.2, 1.2), barrierMat);
    wallCore.position.y = 3.1;
    barrierGroup.add(wallCore);

    const shards = [];
    const shardMat = new T.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0 });
    for (let i = 0; i < 6; i += 1) {
        const shard = new T.Mesh(new T.OctahedronGeometry(0.65, 0), shardMat);
        const sx = -4.0 + i * 1.6;
        shard.position.set(sx, 2.2 + (i % 2) * 1.4, 0);
        barrierGroup.add(shard);
        shards.push({ mesh: shard, baseX: sx, baseY: shard.position.y, dirX: (i - 2.5) * 2.2, dirY: 2.2 + (i % 3) });
    }
    scene.add(barrierGroup);
    world.fearShadowBarrier = barrierGroup;
    world.fearShadowBarrierMat = barrierMat;
    world.fearShadowShards = shards;
    world.fearShadowShattered = false;
    world.fearShadowShatterAge = 99;

    // 3 Calm Courage Pulse Stations channeling the 5 Virtue Stones
    populateSequentialStations(T, scene, world, lv, [
        { id: 'courage_ring_1', label: '1. Channel Courage Pulse Ring I', x: -4.8, z: -98.0 },
        { id: 'courage_ring_2', label: '2. Channel Courage Pulse Ring II', x: 4.8, z: -110.0 },
        { id: 'courage_ring_3', label: '3. Shatter Fear-Shadow Barrier in Golden Light', x: 0.0, z: -120.0 }
    ], (st, idx) => ({
        couragePulseStep: idx + 1,
        shattersFearBarrier: idx === 2
    }));

    // 5 Smooth Virtue Stones (Trust, Calm, Truth, Brave, Humble)
    populateSuppliesList(T, scene, world, lv, [
        { key: 'valley_stone_trust', label: 'Virtue Stone: Trust', virtue: 'Trust', x: -4.4, z: -16.0 },
        { key: 'valley_stone_calm', label: 'Virtue Stone: Calm', virtue: 'Calm', x: 4.4, z: -34.0 },
        { key: 'valley_stone_truth', label: 'Virtue Stone: Truth', virtue: 'Truth', x: -4.4, z: -50.0 },
        { key: 'valley_stone_brave', label: 'Virtue Stone: Brave', virtue: 'Brave', x: 4.4, z: -68.0 },
        { key: 'valley_stone_humble', label: 'Virtue Stone: Humble', virtue: 'Humble', x: 0.0, z: -82.0 }
    ], 0x38bdf8, 0x0284c7, true);

    // Elah Sunrise Celebration Arch & Golden Dawn Beam
    const goal = new T.Group();
    goal.position.set(0, 0, goalZ);
    const goalRing = new T.Mesh(
        new T.RingGeometry(2.6, 3.6, 28),
        new T.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.88, side: T.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.y = 0.14;
    const sunriseBeam = new T.Mesh(
        new T.CylinderGeometry(0.8, 3.4, 24, 12, 1, true),
        new T.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.3, side: T.DoubleSide, depthWrite: false })
    );
    sunriseBeam.position.set(0, 12, 0);
    goal.add(goalRing, sunriseBeam);
    scene.add(goal);
    world.goalMarker = goal;
    world.dawnFlareMesh = sunriseBeam;

    wireStandardDioramaTail(ctx, scene, world, lv, 0xf59e0b, () => 0);
}

export const WAVE2B_DIORAMA_BUILDERS = Object.freeze({
    daniel_scroll_courtroom: buildDanielScrollCourtroomDiorama,
    daniel_window_chamber: buildDanielWindowChamberDiorama,
    daniel_palace_courtyard: buildDanielPalaceCourtyardDiorama,
    daniel_stone_den: buildDanielStoneDenDiorama,
    daniel_dawn_ascent: buildDanielDawnAscentDiorama,
    david_pasture_camp: buildDavidPastureCampDiorama,
    david_armor_tent: buildDavidArmorTentDiorama,
    david_valley_brook: buildDavidValleyBrookDiorama,
    david_echo_ridge: buildDavidEchoRidgeDiorama,
    david_valley_victory: buildDavidValleyVictoryDiorama
});

export function buildWave2BDiorama(dioramaType, ctx) {
    const key = String(dioramaType || '').trim();
    const builder = WAVE2B_DIORAMA_BUILDERS[key];
    if (typeof builder !== 'function') {
        return false;
    }
    builder(ctx);
    return true;
}

export const KoinoniaStoryDioramasW2B = Object.freeze({
    WAVE2B_DIORAMA_BUILDERS,
    buildWave2BDiorama,
    buildDanielScrollCourtroomDiorama,
    buildDanielWindowChamberDiorama,
    buildDanielPalaceCourtyardDiorama,
    buildDanielStoneDenDiorama,
    buildDanielDawnAscentDiorama,
    buildDavidPastureCampDiorama,
    buildDavidArmorTentDiorama,
    buildDavidValleyBrookDiorama,
    buildDavidEchoRidgeDiorama,
    buildDavidValleyVictoryDiorama
});

if (typeof window !== 'undefined') {
    window.KoinoniaStoryDioramasW2B = KoinoniaStoryDioramasW2B;
}

export default KoinoniaStoryDioramasW2B;
