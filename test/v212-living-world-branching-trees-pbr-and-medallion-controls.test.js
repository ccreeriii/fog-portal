'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');

function makeMockCanvas2D() {
    const grad = { addColorStop() {} };
    const ctx = new Proxy({
        fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, font: '', textAlign: 'left',
        createLinearGradient: () => grad,
        createRadialGradient: () => grad,
        measureText: (t) => ({ width: String(t || '').length * 8 })
    }, {
        get(t, p) { return p in t ? t[p] : () => {}; }
    });
    return { width: 256, height: 256, getContext: () => ctx };
}

function loadEsmInVm(relPath, extraGlobals = {}) {
    const src = fs.readFileSync(path.join(root, relPath), 'utf8').replace(/\r\n/g, '\n');
    const cleaned = src
        .replace(/^import\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^export\s+default\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^export\s+\{[\s\S]*?\};\s*$/gm, '')
        .replace(/\bexport\s+(?=(?:async\s+)?function|const|let|var|class)/g, '');
    const sb = {
        console, Math, Date, Intl, Number, String, Boolean, Array, Object, Set, Map,
        Float32Array, Uint16Array, Uint8Array, Uint32Array, Int32Array, ArrayBuffer,
        isFinite, parseInt, parseFloat,
        performance: { now: () => Date.now() },
        window: {},
        document: { createElement: () => makeMockCanvas2D() },
        ...extraGlobals
    };
    sb.globalThis = sb;
    vm.runInNewContext(cleaned, sb);
    return sb;
}

test('v212 - Living World (Waves, Birds, Dogs), Branching Trees, Crisp PBR Everywhere & Medallion Controls', async (t) => {
    const THREE = await import(pathToFileURL(path.join(root, 'public/vendor/three/three.module.min.js')).href);

    await t.test('1. Node VM (koinonia-visual-pbr.js): crisp anisotropic PBR textures, foliage maps, branching trees (3 styles), soaring birds & friendly dogs', () => {
        const sb = loadEsmInVm('public/js/koinonia-visual-pbr.js');
        const api = sb.window.KoinoniaVisualPBR;
        assert.equal(api.LIVING_WORLD_VERSION, 212);
        const pbr = api.createProceduralPBRTextureSet(THREE, { graphicsMode: 'standard', seed: 212 });
        assert.ok(pbr.materials.cobblestoneRoad && pbr.materials.coastalTerrain && pbr.materials.barkWood && pbr.materials.leafFoliage);
        assert.ok(pbr.textures.length > 0 && pbr.textures[0].anisotropy >= 4, 'Procedural textures must enable anisotropic sharpening');

        const fMaps = api.createFoliagePBRMaps(THREE, { seed: 212 });
        assert.ok(fMaps.barkMap && fMaps.leafMap && fMaps.barkMap.anisotropy >= 4);
        fMaps.barkMap.dispose();
        fMaps.leafMap.dispose();

        const scene = new THREE.Scene();
        const tBroad = api.buildBranchingTree(THREE, pbr, { style: 'broadleaf', x: 1, z: 2 });
        const tPine = api.buildBranchingTree(THREE, pbr, { style: 'pine', x: 3, z: 4 });
        const tPalm = api.buildBranchingTree(THREE, pbr, { style: 'palm', x: 5, z: 6 });
        assert.ok(tBroad.children.length >= 7, 'Broadleaf tree must include trunk, angled branches & layered foliage');
        assert.ok(tPine.children.length >= 8, 'Pine tree must include trunk, branches & 3-tier canopy');
        assert.ok(tPalm.children.length >= 7, 'Palm tree must include trunk & 6 arched fronds');

        const flock = api.createSoaringBirdFlock(THREE, scene, { graphicsMode: 'standard' });
        assert.equal(flock.count, 9);
        for (let s = 0; s <= 20; s += 1) flock.update(s * 0.1);
        assert.ok(Number.isFinite(flock.birds[0].bird.position.x));
        flock.dispose();
        assert.equal(flock.birds.length, 0);

        const dogs = api.createFriendlyIslandDogs(THREE, scene, [{ x: 2, y: 0.65, z: 2, patrolRadius: 1.0 }, { x: -2, y: 0.65, z: 1 }]);
        assert.equal(dogs.count, 2);
        for (let s = 0; s <= 20; s += 1) dogs.update(s * 0.1);
        assert.ok(Number.isFinite(dogs.dogs[0].tailPivot.rotation.z));
        dogs.dispose();
        assert.equal(dogs.dogs.length, 0);
        pbr.dispose();
    });

    await t.test('2. Node VM (koinonia-scenic-horizon.js): moving wave-crest whitecaps (zero RingGeometry) & soaring birds animate and dispose cleanly', () => {
        const sb = loadEsmInVm('public/js/koinonia-scenic-horizon.js', { DEFAULT_THREE: THREE, THREE });
        const scene = new THREE.Scene();
        const h = sb.window.KoinoniaScenicHorizon.buildScenicHorizonBackdrop(THREE, scene, { islandRadius: 24, oceanY: -0.5, ecoGraphics: false });
        assert.ok(h.waveCrestInst && h.soaringBirdsGroup, 'Horizon must include moving wave crests & soaring birds');
        assert.equal(h.birdCount, 10);
        for (let s = 0; s <= 20; s += 1) h.update(s * 0.1, false);
        assert.ok(Number.isFinite(h.soaringBirdsGroup.children[0].position.x));
        h.dispose();
        const hEco = sb.window.KoinoniaScenicHorizon.buildScenicHorizonBackdrop(THREE, scene, { islandRadius: 24, oceanY: -0.5, ecoGraphics: true });
        assert.equal(hEco.birdCount, 5, 'Eco mode must halve bird count for 60 FPS mobile hygiene');
        hEco.dispose();
    });

    await t.test('3. Rollout parity across Main Island, Dawnbreak, Obby, Gold-Beveled Medallion Controls, CSS v189 guard & fog-portal-v213 SW', () => {
        const wm = fs.readFileSync(path.join(root, 'public/js/koinonia-world-map.js'), 'utf8');
        const db = fs.readFileSync(path.join(root, 'public/js/koinonia-dawnbreak-3d.js'), 'utf8');
        const ob = fs.readFileSync(path.join(root, 'public/js/koinonia-obby-core.js'), 'utf8');
        const mc = fs.readFileSync(path.join(root, 'public/js/koinonia-mobile-controls.js'), 'utf8');
        const css = fs.readFileSync(path.join(root, 'public/css/ember-haven-3d.css'), 'utf8');
        const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');

        assert.ok(wm.includes('pineBranches') && wm.includes('createFriendlyIslandDogs'), 'Main Island must have branching trees & dogs');
        assert.ok(db.includes('palmBranchesMesh') && db.includes('islandDogsHandle') && db.includes('k-crest-svg--dash'));
        assert.ok(ob.includes('v212 branching pine'), 'Summit Trials & Campaigns must upgrade pines to branching trees');
        assert.ok(mc.includes('kmc-crest-core'), 'Shared mobile controls must render winged gold-beveled DASH & JUMP SVGs');
        const tailCss = css.slice(css.indexOf('v212 — Gold-Beveled Medallion Controls'));
        assert.ok(tailCss.includes('#F59E0B') && tailCss.includes('#FDE047'));
        assert.equal(tailCss.includes('margin-left: auto'), false, 'Must respect v189 landscape dock guard');
        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v213'") && sw.includes('/js/koinonia-visual-pbr.js?v=213'));
    });
});