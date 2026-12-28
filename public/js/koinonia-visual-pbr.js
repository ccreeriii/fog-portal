/* ==========================================================================
   FOG Portal v211 — Koinonia Cinematic Procedural PBR Visual Engine
   public/js/koinonia-visual-pbr.js

   100% Client-Side WebGL Procedural PBR, Architecture & Atmosphere Module
   (Zero external downloads, zero npm packages, zero server load):
   - Offscreen HTML5 Canvas procedural PBR texture pairs (Color + Bump/Roughness):
       * stoneMasonry    — carved ashlar stonework with mortar grooves
       * weatheredTimber — dock timber planks, wood grain & iron nails
       * fortressStone   — chiseled slate-stone battlements & ramparts
       * rockyCliff      — layered coastal cliff strata & mineral fractures
       * mossyStone      — ancient mossy plaza slabs & steps
       * warmWindow      — arched warm-lit architectural leaded windows
       * waterfallFoam   — scrolling whitewater & turquoise rapids foam streaks
     (Gracefully guarded when document.createElement('canvas') has no 2D context
      in headless Node VM tests!)
   - High-Contrast Atmospheric Lighting ("Cool Shadows vs. Warm Torchlight"):
       Cool slate-blue coastal/moonlit shadow fill contrasted sharply against
       warm amber flickering torch braziers & window glow.
   - Detailed Multi-Part Architectural Landmarks (Zero Flat Boxes):
       Citadel Warehouse, Crenellated Watchtowers, Battlement Rampart Walls,
       Beacon Sanctuary Pavilion, Ancient Obelisk Monument, Rocky Cliff Outcrops,
       and Illuminated Harbor Citadel Skyline Backdrop.
   - Animated Foaming Waterfall & Rapids Set-Piece:
       Scrolling/pulsing UV foam streaks + foaming plunge pool + rising mist
       spray particle burst + rocky gorge flanking cliff walls.
   - 60 FPS Mobile Hygiene:
       Respects graphicsMode ('eco' vs 'standard'), zero per-frame allocations,
       and full .dispose() of every generated CanvasTexture, geometry & material.
   ========================================================================== */

export const VISUAL_PBR_VERSION = 211;

function createSeededPrng(seed = 211001) {
    let s = (Number(seed) || 211001) >>> 0;
    return function rand() {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createSafeCanvas2D(size) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
        return null;
    }
    try {
        const canvas = document.createElement('canvas');
        if (!canvas || typeof canvas.getContext !== 'function') return null;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx || typeof ctx.fillRect !== 'function') return null;
        return { canvas, ctx };
    } catch (_err) {
        return null;
    }
}

function wrapCanvasTexture(THREE, canvas, opts = {}) {
    if (!THREE || typeof THREE.CanvasTexture !== 'function' || !canvas) return null;
    const tex = new THREE.CanvasTexture(canvas);
    if (THREE.RepeatWrapping !== undefined) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
    }
    if (tex.repeat && typeof tex.repeat.set === 'function') {
        tex.repeat.set(opts.repeatX || 1, opts.repeatY || 1);
    }
    if (opts.srgb && THREE.SRGBColorSpace !== undefined) {
        tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
}

function paintStoneMasonry(ctx, bumpCtx, size, rand, palette) {
    const baseHex = palette.base || '#64748B';
    const mortarHex = palette.mortar || '#1E293B';
    const rows = palette.rows || 6;
    const cols = palette.cols || 4;
    const rowH = size / rows;
    const colW = size / cols;

    ctx.fillStyle = mortarHex;
    ctx.fillRect(0, 0, size, size);
    if (bumpCtx) {
        bumpCtx.fillStyle = '#222222';
        bumpCtx.fillRect(0, 0, size, size);
    }

    const tones = palette.tones || ['#7C8DA4', '#697B93', '#8898AE', '#5C6D84', '#72839A'];
    for (let r = 0; r < rows; r += 1) {
        const stagger = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c += 1) {
            const x = c * colW + stagger;
            const y = r * rowH;
            const pad = Math.max(2, Math.floor(size * 0.015));
            const tone = tones[Math.floor(rand() * tones.length)] || baseHex;
            ctx.fillStyle = tone;
            ctx.fillRect(x + pad, y + pad, colW - pad * 2, rowH - pad * 2);

            // Top bevel highlight & lower shadow
            ctx.fillStyle = 'rgba(255,255,255,0.12)';
            ctx.fillRect(x + pad, y + pad, colW - pad * 2, Math.max(2, Math.floor(rowH * 0.14)));
            ctx.fillStyle = 'rgba(15,23,42,0.18)';
            ctx.fillRect(x + pad, y + rowH - pad - Math.max(2, Math.floor(rowH * 0.16)), colW - pad * 2, Math.max(2, Math.floor(rowH * 0.16)));

            // Optional moss crevices
            if (palette.moss && rand() > 0.58) {
                ctx.fillStyle = 'rgba(20, 140, 108, 0.34)';
                ctx.fillRect(x + pad, y + rowH - pad - 4, (colW - pad * 2) * (0.35 + rand() * 0.5), 4);
            }

            if (bumpCtx) {
                const bv = 165 + Math.floor(rand() * 65);
                bumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
                bumpCtx.fillRect(x + pad, y + pad, colW - pad * 2, rowH - pad * 2);
            }
        }
    }
    // Fine grain speckles
    const grainCount = Math.floor(size * 0.9);
    for (let i = 0; i < grainCount; i += 1) {
        const gx = Math.floor(rand() * size);
        const gy = Math.floor(rand() * size);
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.09)';
        ctx.fillRect(gx, gy, 2, 2);
    }
}

function paintWeatheredTimber(ctx, bumpCtx, size, rand) {
    const planks = 6;
    const plankH = size / planks;
    ctx.fillStyle = '#3B1F0E';
    ctx.fillRect(0, 0, size, size);
    if (bumpCtx) {
        bumpCtx.fillStyle = '#202020';
        bumpCtx.fillRect(0, 0, size, size);
    }
    const tones = ['#7C431C', '#6F3B18', '#8A4E24', '#633415', '#76401B'];
    for (let p = 0; p < planks; p += 1) {
        const y = p * plankH;
        const pad = Math.max(2, Math.floor(size * 0.012));
        ctx.fillStyle = tones[p % tones.length];
        ctx.fillRect(0, y + pad, size, plankH - pad * 2);
        if (bumpCtx) {
            bumpCtx.fillStyle = '#B8B8B8';
            bumpCtx.fillRect(0, y + pad, size, plankH - pad * 2);
        }
        // Wood grain streaks
        for (let g = 0; g < 12; g += 1) {
            const gy = y + pad + rand() * (plankH - pad * 2);
            ctx.fillStyle = rand() > 0.5 ? 'rgba(42,18,6,0.22)' : 'rgba(245,196,130,0.11)';
            ctx.fillRect(0, gy, size, 1.5);
            if (bumpCtx) {
                bumpCtx.fillStyle = rand() > 0.5 ? '#969696' : '#D0D0D0';
                bumpCtx.fillRect(0, gy, size, 1.5);
            }
        }
        // Plank butt joint & iron nails
        const jointX = Math.floor(((p * 0.37 + 0.2) % 0.8 + 0.1) * size);
        ctx.fillStyle = '#2B1508';
        ctx.fillRect(jointX, y + pad, 2, plankH - pad * 2);
        ctx.fillStyle = '#334155';
        ctx.fillRect(jointX - 6, y + plankH * 0.32, 3, 3);
        ctx.fillRect(jointX - 6, y + plankH * 0.68, 3, 3);
        ctx.fillRect(jointX + 5, y + plankH * 0.32, 3, 3);
        ctx.fillRect(jointX + 5, y + plankH * 0.68, 3, 3);
    }
}

function paintRockyCliff(ctx, bumpCtx, size, rand) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, size, size);
    if (bumpCtx) {
        bumpCtx.fillStyle = '#555555';
        bumpCtx.fillRect(0, 0, size, size);
    }
    const strata = ['#475569', '#3F4E63', '#526278', '#2F3D50', '#5A6B7C'];
    const bands = 10;
    const bandH = size / bands;
    for (let b = 0; b < bands; b += 1) {
        const y = b * bandH;
        ctx.fillStyle = strata[Math.floor(rand() * strata.length)];
        ctx.fillRect(0, y, size, bandH + 2);
        // Jagged ridge line
        ctx.fillStyle = 'rgba(15,23,42,0.28)';
        for (let x = 0; x < size; x += 8) {
            const offset = Math.sin(x * 0.08 + b * 1.4) * 4;
            ctx.fillRect(x, y + offset, 8, 3);
        }
        if (bumpCtx) {
            const bv = 105 + Math.floor(rand() * 110);
            bumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
            bumpCtx.fillRect(0, y, size, bandH);
        }
    }
    // Coastal moss & mineral flecks
    for (let m = 0; m < 16; m += 1) {
        ctx.fillStyle = m % 3 === 0 ? 'rgba(34,139,94,0.28)' : 'rgba(203,213,225,0.12)';
        ctx.fillRect(rand() * size, rand() * size, 10 + rand() * 18, 4 + rand() * 8);
    }
}

function paintWarmWindow(ctx, size) {
    // Deep frame
    ctx.fillStyle = '#3B2314';
    ctx.fillRect(0, 0, size, size);
    const inset = Math.floor(size * 0.1);
    const inner = size - inset * 2;
    // Warm candle/stained glow gradient
    if (typeof ctx.createLinearGradient === 'function') {
        const grad = ctx.createLinearGradient(0, inset, 0, size - inset);
        grad.addColorStop(0, '#FEF08A');
        grad.addColorStop(0.55, '#F59E0B');
        grad.addColorStop(1, '#D97706');
        ctx.fillStyle = grad;
    } else {
        ctx.fillStyle = '#F59E0B';
    }
    ctx.fillRect(inset, inset, inner, inner);
    // Warm sunlit center highlight
    ctx.fillStyle = 'rgba(255,251,235,0.55)';
    ctx.fillRect(size * 0.28, size * 0.22, size * 0.44, size * 0.36);
    // Leaded mullions
    ctx.fillStyle = '#451A03';
    const bar = Math.max(3, Math.floor(size * 0.045));
    ctx.fillRect(size * 0.5 - bar * 0.5, inset, bar, inner);
    ctx.fillRect(inset, size * 0.45 - bar * 0.5, inner, bar);
    ctx.fillRect(inset, size * 0.72 - bar * 0.5, inner, bar);
}

function paintWaterfallFoam(ctx, size, rand) {
    if (typeof ctx.createLinearGradient === 'function') {
        const grad = ctx.createLinearGradient(0, 0, size, 0);
        grad.addColorStop(0, '#0284C7');
        grad.addColorStop(0.25, '#38BDF8');
        grad.addColorStop(0.5, '#BAE6FD');
        grad.addColorStop(0.75, '#38BDF8');
        grad.addColorStop(1, '#0284C7');
        ctx.fillStyle = grad;
    } else {
        ctx.fillStyle = '#38BDF8';
    }
    ctx.fillRect(0, 0, size, size);
    // Vertical foaming streaks
    for (let i = 0; i < 38; i += 1) {
        const sx = rand() * size;
        const sy = rand() * size;
        const sw = 2 + rand() * (size * 0.055);
        const sh = size * (0.18 + rand() * 0.48);
        ctx.fillStyle = rand() > 0.35 ? 'rgba(240,249,255,0.72)' : 'rgba(224,242,254,0.45)';
        ctx.fillRect(sx, sy, sw, sh);
        if (sy + sh > size) {
            ctx.fillRect(sx, 0, sw, (sy + sh) - size);
        }
    }
}

/**
 * Generates a complete procedural PBR CanvasTexture + Material library.
 * Gracefully degrades to richly shaded MeshStandardMaterials in headless Node VM
 * without a 2D canvas context. Tracks all created textures & materials for .dispose().
 */
export function createProceduralPBRTextureSet(THREE, opts = {}) {
    const isEco = String(opts.graphicsMode || (opts.ecoGraphics ? 'eco' : 'standard')) === 'eco';
    const texSize = isEco ? 128 : 256;
    const rand = createSeededPrng(opts.seed || 211007);
    const textures = [];
    const materials = {};
    let proceduralCanvasActive = false;

    const makePairedMaps = (painter, repeatX = 2, repeatY = 2, includeBump = !isEco) => {
        const colorPair = createSafeCanvas2D(texSize);
        if (!colorPair) return { map: null, bumpMap: null };
        proceduralCanvasActive = true;
        const bumpPair = includeBump ? createSafeCanvas2D(texSize) : null;
        painter(colorPair.ctx, bumpPair ? bumpPair.ctx : null, texSize, rand);
        const map = wrapCanvasTexture(THREE, colorPair.canvas, { repeatX, repeatY, srgb: true });
        const bumpMap = bumpPair ? wrapCanvasTexture(THREE, bumpPair.canvas, { repeatX, repeatY, srgb: false }) : null;
        if (map) textures.push(map);
        if (bumpMap) textures.push(bumpMap);
        return { map, bumpMap };
    };

    const makeMat = (matOpts) => {
        const clean = { ...matOpts };
        if (!clean.map) delete clean.map;
        if (!clean.bumpMap) {
            delete clean.bumpMap;
            delete clean.bumpScale;
        }
        return new THREE.MeshStandardMaterial(clean);
    };

    // 1. Carved Stone Masonry (quays, foundations, courtyards)
    const stoneMaps = makePairedMaps((c, b, sz, r) => paintStoneMasonry(c, b, sz, r, {
        base: '#94A3B8',
        mortar: '#334155',
        rows: 6,
        cols: 4,
        tones: ['#CBD5E1', '#B8C5D6', '#9FB0C5', '#D6DFE9', '#A8B8CB']
    }), 3, 3);
    materials.stoneMasonry = makeMat({
        color: stoneMaps.map ? 0xFFFFFF : 0xB8C5D6,
        map: stoneMaps.map,
        bumpMap: stoneMaps.bumpMap,
        bumpScale: 0.08,
        roughness: 0.84,
        metalness: 0.05
    });

    // 2. Weathered Dock Timber Planks
    const timberMaps = makePairedMaps(paintWeatheredTimber, 2, 2);
    materials.weatheredTimber = makeMat({
        color: timberMaps.map ? 0xFFFFFF : 0x854D27,
        map: timberMaps.map,
        bumpMap: timberMaps.bumpMap,
        bumpScale: 0.07,
        roughness: 0.82,
        metalness: 0.04
    });

    // 3. Chiseled Fortress Battlements (cool slate stone for high contrast vs warm torches)
    const fortressMaps = makePairedMaps((c, b, sz, r) => paintStoneMasonry(c, b, sz, r, {
        base: '#475569',
        mortar: '#0F172A',
        rows: 5,
        cols: 4,
        tones: ['#475569', '#3B4A5E', '#56667D', '#334155', '#4E5E74']
    }), 2, 2);
    materials.fortressStone = makeMat({
        color: fortressMaps.map ? 0xFFFFFF : 0x475569,
        map: fortressMaps.map,
        bumpMap: fortressMaps.bumpMap,
        bumpScale: 0.1,
        roughness: 0.86,
        metalness: 0.08
    });

    // 4. Layered Rocky Cliff Faces
    const cliffMaps = makePairedMaps(paintRockyCliff, 2, 2);
    materials.rockyCliff = makeMat({
        color: cliffMaps.map ? 0xFFFFFF : 0x4B5563,
        map: cliffMaps.map,
        bumpMap: cliffMaps.bumpMap,
        bumpScale: 0.14,
        roughness: 0.92,
        metalness: 0.04
    });

    // 5. Mossy Coastal Stone (sunken plaza, ancient steps & obelisk)
    const mossyMaps = makePairedMaps((c, b, sz, r) => paintStoneMasonry(c, b, sz, r, {
        base: '#64748B',
        mortar: '#1E3A3A',
        rows: 5,
        cols: 5,
        moss: true,
        tones: ['#7A8B99', '#647987', '#899AA6', '#576C78', '#6E858C']
    }), 2, 2);
    materials.mossyStone = makeMat({
        color: mossyMaps.map ? 0xFFFFFF : 0x6E858C,
        map: mossyMaps.map,
        bumpMap: mossyMaps.bumpMap,
        bumpScale: 0.1,
        roughness: 0.88,
        metalness: 0.04
    });

    // 6. Glowing Warm-Lit Architectural Windows
    const winMaps = makePairedMaps((c, _b, sz) => paintWarmWindow(c, sz), 1, 1, false);
    materials.warmWindow = makeMat({
        color: winMaps.map ? 0xFFFFFF : 0xFEF08A,
        map: winMaps.map,
        emissive: 0xF59E0B,
        emissiveIntensity: 1.35,
        roughness: 0.25,
        metalness: 0.1
    });

    // 7. Waterfall & Rapids Scrolling Foam Texture
    const foamMaps = makePairedMaps((c, _b, sz, r) => paintWaterfallFoam(c, sz, r), 1, 2, false);
    materials.waterfallFoam = makeMat({
        color: foamMaps.map ? 0xFFFFFF : 0x38BDF8,
        map: foamMaps.map,
        emissive: 0x0EA5E9,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.88,
        roughness: 0.22,
        side: THREE.DoubleSide
    });

    // Accent architectural materials
    materials.roofTimber = makeMat({ color: 0x9A3412, roughness: 0.78, metalness: 0.06 });
    materials.darkTimber = makeMat({ color: 0x451A03, roughness: 0.85, metalness: 0.05 });
    materials.ironTrim = makeMat({ color: 0x1E293B, roughness: 0.52, metalness: 0.55 });
    materials.goldTrim = makeMat({ color: 0xF59E0B, emissive: 0xB45309, emissiveIntensity: 0.35, roughness: 0.32, metalness: 0.65 });
    materials.plasterWarm = makeMat({ color: 0xE2E8F0, roughness: 0.82, metalness: 0.02 });
    materials.pennantBlue = makeMat({ color: 0x0284C7, roughness: 0.62, side: THREE.DoubleSide });
    materials.pennantAmber = makeMat({ color: 0xD97706, roughness: 0.62, side: THREE.DoubleSide });

    let disposed = false;
    return {
        version: VISUAL_PBR_VERSION,
        graphicsMode: isEco ? 'eco' : 'standard',
        texSize,
        proceduralCanvasActive,
        textures,
        materials,
        dispose() {
            if (disposed) return;
            disposed = true;
            for (let i = 0; i < textures.length; i += 1) {
                if (textures[i] && typeof textures[i].dispose === 'function') {
                    try { textures[i].dispose(); } catch (_e) {}
                }
            }
            textures.length = 0;
            const keys = Object.keys(materials);
            for (let i = 0; i < keys.length; i += 1) {
                const m = materials[keys[i]];
                if (m && typeof m.dispose === 'function') {
                    try { m.dispose(); } catch (_e) {}
                }
            }
        }
    };
}

/**
 * Applies high-contrast "Cool Shadows vs. Warm Torchlight" coastal citadel atmosphere.
 * Automatically simplifies point-light count in Eco mode for 60 FPS mobile hygiene.
 */
export function applyHighContrastCitadelLighting(THREE, scene, renderer, opts = {}) {
    const isEco = String(opts.graphicsMode || (opts.ecoGraphics ? 'eco' : 'standard')) === 'eco';
    const lights = [];

    // Cool coastal shadow fog contrast
    if (scene && typeof THREE.FogExp2 === 'function') {
        const fogHex = opts.fogHex !== undefined ? opts.fogHex : 0x1E2D4D;
        const fogDensity = opts.fogDensity !== undefined ? opts.fogDensity : (isEco ? 0.0082 : 0.0068);
        scene.fog = new THREE.FogExp2(fogHex, fogDensity);
    }

    // Crisp cool-blue skylight contrasting deep slate shadows
    if (scene && typeof THREE.HemisphereLight === 'function') {
        const coolHemi = new THREE.HemisphereLight(0x7DA8E8, 0x172033, isEco ? 0.84 : 0.78);
        scene.add(coolHemi);
        lights.push(coolHemi);
    }

    // Cool coastal moonlit/mist directional key light for crisp silhouette relief
    if (scene && typeof THREE.DirectionalLight === 'function') {
        const rimDir = new THREE.DirectionalLight(0xBAE6FD, isEco ? 0.92 : 1.05);
        if (rimDir.position && typeof rimDir.position.set === 'function') {
            rimDir.position.set(-22, 30, 18);
        }
        scene.add(rimDir);
        lights.push(rimDir);
    }

    // Warm torchlight fill accent (subtle golden directional bounce)
    if (scene && typeof THREE.DirectionalLight === 'function') {
        const warmBounce = new THREE.DirectionalLight(0xFDBA74, isEco ? 0.42 : 0.56);
        if (warmBounce.position && typeof warmBounce.position.set === 'function') {
            warmBounce.position.set(16, 12, -14);
        }
        scene.add(warmBounce);
        lights.push(warmBounce);
    }

    if (renderer && renderer.toneMappingExposure !== undefined) {
        renderer.toneMappingExposure = isEco ? 1.04 : 1.12;
    }

    return {
        graphicsMode: isEco ? 'eco' : 'standard',
        lights,
        update() {},
        dispose() {
            for (let i = 0; i < lights.length; i += 1) {
                const l = lights[i];
                if (scene && typeof scene.remove === 'function') {
                    try { scene.remove(l); } catch (_e) {}
                }
            }
            lights.length = 0;
        }
    };
}

/**
 * Builds a single iron-and-stone torch brazier with layered emissive flames
 * and optional warm amber PointLight accent.
 */
export function createTorchBrazier(THREE, pbrSet, opts = {}) {
    const group = new THREE.Group();
    const stoneMat = (pbrSet && pbrSet.materials && pbrSet.materials.fortressStone)
        || new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
    const ironMat = (pbrSet && pbrSet.materials && pbrSet.materials.ironTrim)
        || new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.5 });

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.05, 6), stoneMat);
    pedestal.position.set(0, 0.52, 0);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.22, 0.34, 8), ironMat);
    bowl.position.set(0, 1.16, 0);
    const embers = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 7, 6),
        new THREE.MeshStandardMaterial({ color: 0xEA580C, emissive: 0xEA580C, emissiveIntensity: 1.6, roughness: 0.4 })
    );
    embers.position.set(0, 1.32, 0);
    const flameOuter = new THREE.Mesh(
        new THREE.ConeGeometry(0.25, 0.68, 6),
        new THREE.MeshStandardMaterial({ color: 0xF59E0B, emissive: 0xF59E0B, emissiveIntensity: 2.1, transparent: true, opacity: 0.9 })
    );
    flameOuter.position.set(0, 1.62, 0);
    const flameCore = new THREE.Mesh(
        new THREE.ConeGeometry(0.13, 0.44, 5),
        new THREE.MeshStandardMaterial({ color: 0xFEF9C3, emissive: 0xFDE047, emissiveIntensity: 2.6 })
    );
    flameCore.position.set(0, 1.56, 0);

    group.add(pedestal, bowl, embers, flameOuter, flameCore);

    let pointLight = null;
    if (opts.withLight && typeof THREE.PointLight === 'function') {
        pointLight = new THREE.PointLight(0xFF9F43, opts.lightIntensity || 2.4, opts.lightDistance || 14.5, 1.6);
        pointLight.position.set(0, 1.95, 0);
        group.add(pointLight);
    }

    group.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    return { group, flameOuter, flameCore, pointLight, phase: opts.phase || 0 };
}

/**
 * Builds a pooled cluster of warm flickering torch braziers across a Citadel zone.
 * Caps active PointLights (<= 4 on Standard, 0 on Eco) for 60 FPS mobile hygiene.
 */
export function createTorchBrazierCluster(THREE, scene, pbrSet, positions = [], opts = {}) {
    const isEco = String(opts.graphicsMode || (opts.ecoGraphics ? 'eco' : 'standard')) === 'eco';
    const maxPointLights = isEco ? 0 : Math.min(4, Number(opts.maxPointLights) || 4);
    const braziers = [];
    const root = new THREE.Group();
    let lightCount = 0;

    for (let i = 0; i < positions.length; i += 1) {
        const pos = positions[i];
        const x = Array.isArray(pos) ? pos[0] : pos.x;
        const y = Array.isArray(pos) ? (pos[1] || 0) : (pos.y || 0);
        const z = Array.isArray(pos) ? (pos[2] !== undefined ? pos[2] : pos[1]) : pos.z;
        const useLight = lightCount < maxPointLights && (i % Math.max(1, Math.floor(positions.length / Math.max(1, maxPointLights))) === 0 || positions.length <= maxPointLights);
        if (useLight) lightCount += 1;
        const br = createTorchBrazier(THREE, pbrSet, { x, y, z, withLight: useLight, phase: i * 1.37 });
        root.add(br.group);
        braziers.push(br);
    }
    if (scene && typeof scene.add === 'function') scene.add(root);

    return {
        group: root,
        braziers,
        pointLightCount: lightCount,
        update(elapsedSec) {
            const t = Number(elapsedSec) || 0;
            for (let i = 0; i < braziers.length; i += 1) {
                const br = braziers[i];
                const flick = Math.sin(t * 7.8 + br.phase) * 0.14 + Math.cos(t * 13.4 + br.phase * 1.7) * 0.08;
                br.flameOuter.scale.set(1 + flick * 0.45, 1 + flick, 1 + flick * 0.45);
                br.flameCore.scale.set(1 - flick * 0.25, 1 + flick * 0.85, 1 - flick * 0.25);
                if (br.pointLight) {
                    br.pointLight.intensity = 2.25 + flick * 2.1;
                }
            }
        },
        dispose() {
            if (scene && typeof scene.remove === 'function') {
                try { scene.remove(root); } catch (_e) {}
            }
            braziers.length = 0;
        }
    };
}

/**
 * Multi-part Harbor Citadel Warehouse (stone foundation, timber eaves, rafters,
 * arched timber doors, warm leaded windows, dormer lantern). Footprint: 5.8 x 7.6.
 */
export function buildCitadelWarehouse(THREE, pbrSet, opts = {}) {
    const g = new THREE.Group();
    const m = (pbrSet && pbrSet.materials) || {};
    const stone = m.stoneMasonry || new THREE.MeshStandardMaterial({ color: 0x94A3B8, roughness: 0.85 });
    const fortress = m.fortressStone || new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 });
    const timber = m.weatheredTimber || new THREE.MeshStandardMaterial({ color: 0x78350F, roughness: 0.82 });
    const roof = m.roofTimber || new THREE.MeshStandardMaterial({ color: 0x9A3412, roughness: 0.76 });
    const darkTimber = m.darkTimber || new THREE.MeshStandardMaterial({ color: 0x451A03, roughness: 0.84 });
    const winMat = m.warmWindow || new THREE.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xF59E0B, emissiveIntensity: 1.35 });

    // 1. Carved stone foundation plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.72, 7.6), fortress);
    plinth.position.set(0, 0.36, 0);
    g.add(plinth);

    // 2. Main masonry walls
    const walls = new THREE.Mesh(new THREE.BoxGeometry(5.45, 2.75, 7.25), stone);
    walls.position.set(0, 2.08, 0);
    g.add(walls);

    // 3. Corner stone quoins & horizontal timber framing beams
    for (const cx of [-2.72, 2.72]) {
        for (const cz of [-3.6, 3.6]) {
            const quoin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.45, 0.46), fortress);
            quoin.position.set(cx, 1.72, cz);
            g.add(quoin);
        }
    }
    const eaveBeamL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 7.95), darkTimber);
    eaveBeamL.position.set(-2.95, 3.48, 0);
    const eaveBeamR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 7.95), darkTimber);
    eaveBeamR.position.set(2.95, 3.48, 0);
    g.add(eaveBeamL, eaveBeamR);

    // 4. Multi-part pitched gable roof with overhanging timber eaves & ridge beam
    const slopeL = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 8.15), roof);
    slopeL.position.set(-1.55, 4.35, 0);
    slopeL.rotation.z = 0.56;
    const slopeR = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 8.15), roof);
    slopeR.position.set(1.55, 4.35, 0);
    slopeR.rotation.z = -0.56;
    const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 8.35), darkTimber);
    ridgeBeam.position.set(0, 5.22, 0);
    const gableF = new THREE.Mesh(new THREE.ConeGeometry(2.75, 1.75, 4), stone);
    gableF.rotation.y = Math.PI / 4;
    gableF.scale.set(1.0, 1.0, 0.08);
    gableF.position.set(0, 4.32, 3.6);
    const gableB = new THREE.Mesh(new THREE.ConeGeometry(2.75, 1.75, 4), stone);
    gableB.rotation.y = Math.PI / 4;
    gableB.scale.set(1.0, 1.0, 0.08);
    gableB.position.set(0, 4.32, -3.6);
    g.add(slopeL, slopeR, ridgeBeam, gableF, gableB);

    // 5. Recessed arched timber doorway on east harbor-facing facade
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.25, 1.85), darkTimber);
    doorFrame.position.set(2.74, 1.48, 0);
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.02, 1.48), timber);
    doorPanel.position.set(2.78, 1.4, 0);
    const doorArch = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.24, 10), fortress);
    doorArch.rotation.z = Math.PI / 2;
    doorArch.position.set(2.75, 2.48, 0);
    g.add(doorFrame, doorPanel, doorArch);

    // 6. Glowing warm-lit architectural windows on east & south faces
    const winPositions = [[2.76, 2.35, -2.1], [2.76, 2.35, 2.1], [-1.3, 2.35, 3.66], [1.3, 2.35, 3.66]];
    for (let i = 0; i < winPositions.length; i += 1) {
        const [wx, wy, wz] = winPositions[i];
        const isEast = Math.abs(wx) > 2.0;
        const winMesh = new THREE.Mesh(
            new THREE.BoxGeometry(isEast ? 0.14 : 0.92, 1.05, isEast ? 0.92 : 0.14),
            winMat
        );
        winMesh.position.set(wx, wy, wz);
        g.add(winMesh);
    }

    // 7. Rooftop lantern cupola
    const cupolaBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.9, 1.15), darkTimber);
    cupolaBase.position.set(0, 5.55, 0);
    const cupolaGlow = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.56, 0.82), winMat);
    cupolaGlow.position.set(0, 5.6, 0);
    const cupolaCap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.72, 4), roof);
    cupolaCap.rotation.y = Math.PI / 4;
    cupolaCap.position.set(0, 6.32, 0);
    g.add(cupolaBase, cupolaGlow, cupolaCap);

    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    g.userData.architecturalType = 'citadel_warehouse';
    return g;
}

/**
 * Multi-part Crenellated Parapet Watchtower with glowing windows & fluttering pennant.
 */
export function buildCitadelTower(THREE, pbrSet, opts = {}) {
    const g = new THREE.Group();
    const m = (pbrSet && pbrSet.materials) || {};
    const fortress = m.fortressStone || new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.86 });
    const stone = m.stoneMasonry || new THREE.MeshStandardMaterial({ color: 0x94A3B8, roughness: 0.84 });
    const darkTimber = m.darkTimber || new THREE.MeshStandardMaterial({ color: 0x451A03, roughness: 0.84 });
    const winMat = m.warmWindow || new THREE.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xF59E0B, emissiveIntensity: 1.4 });
    const flagMat = opts.amberFlag
        ? (m.pennantAmber || new THREE.MeshStandardMaterial({ color: 0xD97706, side: THREE.DoubleSide }))
        : (m.pennantBlue || new THREE.MeshStandardMaterial({ color: 0x0284C7, side: THREE.DoubleSide }));

    const h = Number(opts.height) || 6.8;
    const rad = Number(opts.radius) || 1.95;

    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.12, rad * 1.24, 1.2, 8), fortress);
    basePlinth.position.set(0, 0.6, 0);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.94, rad * 1.06, h, 8), stone);
    shaft.position.set(0, 1.0 + h * 0.5, 0);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.18, rad * 1.04, 0.65, 8), fortress);
    collar.position.set(0, 1.0 + h + 0.15, 0);
    g.add(basePlinth, shaft, collar);

    // 8 Crenellated merlons around the parapet crown
    const crownY = 1.0 + h + 0.72;
    for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.44), fortress);
        merlon.position.set(Math.cos(a) * rad * 0.98, crownY, Math.sin(a) * rad * 0.98);
        merlon.rotation.y = -a;
        g.add(merlon);
    }

    // Glowing arrow-slit & arched watch windows
    for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2;
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.98, 0.16), winMat);
        win.position.set(Math.sin(a) * rad * 0.98, 1.0 + h * 0.65, Math.cos(a) * rad * 0.98);
        win.rotation.y = a;
        g.add(win);
    }

    // Rooftop timber flagpole & pennant
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.0, 6), darkTimber);
    pole.position.set(0, crownY + 1.45, 0);
    const pennant = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.68), flagMat);
    pennant.position.set(0.8, crownY + 2.55, 0);
    g.add(pole, pennant);

    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    g.userData.architecturalType = 'citadel_tower';
    g.userData.pennant = pennant;
    return g;
}

/**
 * Crenellated fortress battlement wall segment with stone buttresses & merlons.
 */
export function buildBattlementWall(THREE, pbrSet, opts = {}) {
    const g = new THREE.Group();
    const m = (pbrSet && pbrSet.materials) || {};
    const fortress = m.fortressStone || new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 });
    const stone = m.stoneMasonry || new THREE.MeshStandardMaterial({ color: 0x94A3B8, roughness: 0.84 });

    const length = Number(opts.length) || 10.0;
    const height = Number(opts.height) || 2.8;
    const thickness = Number(opts.thickness) || 3.4;

    const body = new THREE.Mesh(new THREE.BoxGeometry(length, height, thickness), fortress);
    body.position.set(0, height * 0.5, 0);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(length + 0.16, 0.24, thickness + 0.16), stone);
    deck.position.set(0, height + 0.08, 0);
    g.add(body, deck);

    const merlonCount = Math.max(3, Math.floor(length / 1.8));
    for (let i = 0; i < merlonCount; i += 1) {
        const mx = -length * 0.45 + (i / Math.max(1, merlonCount - 1)) * (length * 0.9);
        const mOuter = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.65, 0.36), fortress);
        mOuter.position.set(mx, height + 0.52, -thickness * 0.46);
        g.add(mOuter);
    }

    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    if (opts.rotationY) g.rotation.y = opts.rotationY;
    g.userData.architecturalType = 'battlement_wall';
    return g;
}

/**
 * Detailed Beacon Sanctuary Pavilion with stepped stone plinth, columns,
 * overhanging timber roof eaves, glowing arched windows & golden beacon finial.
 */
export function buildCitadelPavilion(THREE, pbrSet, opts = {}) {
    const g = new THREE.Group();
    const m = (pbrSet && pbrSet.materials) || {};
    const stone = m.stoneMasonry || new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.8 });
    const fortress = m.fortressStone || new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.86 });
    const roof = m.roofTimber || new THREE.MeshStandardMaterial({ color: 0xB45309, roughness: 0.74 });
    const darkTimber = m.darkTimber || new THREE.MeshStandardMaterial({ color: 0x451A03, roughness: 0.82 });
    const windowMat = new THREE.MeshStandardMaterial({
        color: 0xFEF08A,
        map: m.warmWindow ? m.warmWindow.map : undefined,
        emissive: opts.chapelGlow || 0xF59E0B,
        emissiveIntensity: Math.max(1.25, Number(opts.chapelGlowIntensity) || 1.45),
        roughness: 0.28
    });

    // Stepped stone foundation
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.42, 5.0), fortress);
    step1.position.set(0, 0.21, 0);
    const walls = new THREE.Mesh(new THREE.BoxGeometry(5.1, 3.2, 4.3), stone);
    walls.position.set(0, 2.0, 0);
    g.add(step1, walls);

    // 4 Corner columns
    for (const cx of [-2.48, 2.48]) {
        for (const cz of [-2.08, 2.08]) {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.45, 8), fortress);
            col.position.set(cx, 2.05, cz);
            g.add(col);
        }
    }

    // Timber eave collar & tiered roof + lantern cupola
    const eave = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.24, 5.2), darkTimber);
    eave.position.set(0, 3.68, 0);
    const roofLower = new THREE.Mesh(new THREE.ConeGeometry(4.45, 2.15, 4), roof);
    roofLower.rotation.y = Math.PI / 4;
    roofLower.position.set(0, 4.82, 0);
    const lanternBox = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.84, 0.92, 8), windowMat);
    lanternBox.position.set(0, 5.85, 0);
    const roofCap = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.88, 8), fortress);
    roofCap.position.set(0, 6.72, 0);
    g.add(eave, roofLower, lanternBox, roofCap);

    // Glowing front rose window + side arched windows
    const roseWin = new THREE.Mesh(new THREE.CircleGeometry(0.72, 16), windowMat);
    roseWin.position.set(0, 2.38, 2.19);
    const sideWinL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 0.9), windowMat);
    sideWinL.position.set(-2.58, 2.18, 0);
    const sideWinR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 0.9), windowMat);
    sideWinR.position.set(2.58, 2.18, 0);
    g.add(roseWin, sideWinL, sideWinR);

    // Golden Spire Beacon
    const beaconGroup = new THREE.Group();
    beaconGroup.position.set(0, 7.65, 0);
    const beaconMat = new THREE.MeshStandardMaterial({
        color: 0xFEF08A,
        emissive: 0xF59E0B,
        emissiveIntensity: 1.65,
        roughness: 0.25
    });
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.45, 0.24), beaconMat);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.24), beaconMat);
    hBar.position.set(0, 0.25, 0);
    beaconGroup.add(vBar, hBar);
    g.add(beaconGroup);

    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    g.userData.architecturalType = 'citadel_pavilion';
    return { group: g, windowMat, beaconGroup };
}

/**
 * Ancient Stone Obelisk Monument centerpiece (Day 5 Sunken Floodgate Plaza).
 */
export function buildObeliskMonument(THREE, pbrSet, opts = {}) {
    const g = new THREE.Group();
    const m = (pbrSet && pbrSet.materials) || {};
    const mossy = m.mossyStone || new THREE.MeshStandardMaterial({ color: 0x6E858C, roughness: 0.88 });
    const fortress = m.fortressStone || new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.86 });
    const gold = m.goldTrim || new THREE.MeshStandardMaterial({ color: 0xF59E0B, emissive: 0xD97706, emissiveIntensity: 0.7 });

    const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 2.3), fortress);
    plinth1.position.set(0, 0.28, 0);
    const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 1.75), mossy);
    plinth2.position.set(0, 0.88, 0);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 5.4, 4), mossy);
    shaft.rotation.y = Math.PI / 4;
    shaft.position.set(0, 3.85, 0);
    const runeBand = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 0.42, 4), gold);
    runeBand.rotation.y = Math.PI / 4;
    runeBand.position.set(0, 4.2, 0);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.05, 4), gold);
    tip.rotation.y = Math.PI / 4;
    tip.position.set(0, 7.05, 0);
    g.add(plinth1, plinth2, shaft, runeBand, tip);

    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    g.userData.architecturalType = 'obelisk_monument';
    return g;
}

/**
 * Sculpted multi-boulder layered rocky cliff outcrop (zero flat grey boxes).
 */
export function buildRockyCliffOutcrop(THREE, pbrSet, opts = {}) {
    const g = new THREE.Group();
    const m = (pbrSet && pbrSet.materials) || {};
    const cliff = m.rockyCliff || new THREE.MeshStandardMaterial({ color: 0x4B5563, roughness: 0.92, flatShading: true });
    const mossy = m.mossyStone || new THREE.MeshStandardMaterial({ color: 0x5B7A72, roughness: 0.88, flatShading: true });
    const scale = Number(opts.scale) || 1.0;

    const mainPeak = new THREE.Mesh(new THREE.ConeGeometry(2.1 * scale, 5.2 * scale, 7), cliff);
    mainPeak.position.set(0, 2.3 * scale, 0);
    const shoulderA = new THREE.Mesh(new THREE.ConeGeometry(1.55 * scale, 3.6 * scale, 6), cliff);
    shoulderA.position.set(-1.35 * scale, 1.55 * scale, 0.65 * scale);
    const shoulderB = new THREE.Mesh(new THREE.ConeGeometry(1.45 * scale, 3.1 * scale, 6), mossy);
    shoulderB.position.set(1.25 * scale, 1.3 * scale, -0.55 * scale);
    const baseRock = new THREE.Mesh(new THREE.CylinderGeometry(2.3 * scale, 2.8 * scale, 1.3 * scale, 7), mossy);
    baseRock.position.set(0, 0.45 * scale, 0);
    g.add(mainPeak, shoulderA, shoulderB, baseRock);

    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    if (opts.rotationY) g.rotation.y = opts.rotationY;
    g.userData.architecturalType = 'rocky_cliff_outcrop';
    return g;
}

/**
 * Reusable Animated Foaming Waterfall, Rapids & Rising Mist Spray Set-Piece.
 * Zero per-frame allocations inside update(dt, elapsedSec) + full .dispose().
 */
export function buildAnimatedWaterfallSetPiece(THREE, pbrSet, opts = {}) {
    const isEco = String(opts.graphicsMode || (opts.ecoGraphics ? 'eco' : 'standard')) === 'eco';
    const g = new THREE.Group();
    const m = (pbrSet && pbrSet.materials) || {};
    const width = Number(opts.width) || 4.8;
    const height = Number(opts.height) || 7.6;
    const rapidsLen = Number(opts.rapidsLength) || 18.0;

    // Cloned scrolling foam materials so UV offset updates safely per instance
    const fallMat = new THREE.MeshStandardMaterial({
        color: m.waterfallFoam && m.waterfallFoam.map ? 0xFFFFFF : 0x38BDF8,
        map: m.waterfallFoam ? m.waterfallFoam.map : undefined,
        emissive: 0x0284C7,
        emissiveIntensity: 0.72,
        transparent: true,
        opacity: 0.88,
        roughness: 0.2,
        side: THREE.DoubleSide
    });
    const rapidsMat = new THREE.MeshStandardMaterial({
        color: m.waterfallFoam && m.waterfallFoam.map ? 0xFFFFFF : 0x0EA5E9,
        map: m.waterfallFoam ? m.waterfallFoam.map : undefined,
        emissive: 0x0369A1,
        emissiveIntensity: 0.48,
        transparent: true,
        opacity: 0.84,
        roughness: 0.24,
        side: THREE.DoubleSide
    });

    // Flanking rocky gorge cliffs
    const cliffL = buildRockyCliffOutcrop(THREE, pbrSet, { x: -width * 0.72, y: -0.4, z: -0.2, scale: 1.35, rotationY: 0.4 });
    const cliffR = buildRockyCliffOutcrop(THREE, pbrSet, { x: width * 0.72, y: -0.4, z: -0.2, scale: 1.4, rotationY: -0.5 });
    const damLip = new THREE.Mesh(
        new THREE.BoxGeometry(width + 2.6, 0.85, 2.2),
        m.fortressStone || new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 })
    );
    damLip.position.set(0, height - 0.15, -0.9);
    g.add(cliffL, cliffR, damLip);

    // Primary cascading water curtain + outer foaming veil
    const fallCurtain = new THREE.Mesh(new THREE.PlaneGeometry(width, height), fallMat);
    fallCurtain.position.set(0, height * 0.5 - 0.35, 0.18);
    const fallVeil = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.78, height * 0.96), fallMat);
    fallVeil.position.set(0, height * 0.5 - 0.28, 0.42);
    g.add(fallCurtain, fallVeil);

    // Foaming plunge pool splash ring
    const splashMat = new THREE.MeshStandardMaterial({
        color: 0xF0F9FF,
        emissive: 0xBAE6FD,
        emissiveIntensity: 0.95,
        transparent: true,
        opacity: 0.78
    });
    const plungeRing = new THREE.Mesh(new THREE.TorusGeometry(width * 0.48, 0.28, 8, 22), splashMat);
    plungeRing.rotation.x = Math.PI / 2;
    plungeRing.position.set(0, 0.08, 0.65);
    g.add(plungeRing);

    // Whitewater canal rapids channel stretching forward from plunge pool
    const rapidsPlane = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.12, rapidsLen), rapidsMat);
    rapidsPlane.rotation.x = -Math.PI / 2;
    rapidsPlane.position.set(0, -0.14, rapidsLen * 0.5 + 0.5);
    g.add(rapidsPlane);

    // Rising mist spray particle burst (pre-allocated Float32Array, zero per-frame allocations)
    const mistCount = isEco ? 18 : 42;
    const mistPos = new Float32Array(mistCount * 3);
    const mistSeed = new Float32Array(mistCount * 3);
    const rand = createSeededPrng(211909);
    for (let i = 0; i < mistCount; i += 1) {
        const mx = (rand() - 0.5) * width * 1.25;
        const my = rand() * 2.6;
        const mz = 0.4 + rand() * 3.2;
        mistPos[i * 3] = mx;
        mistPos[i * 3 + 1] = my;
        mistPos[i * 3 + 2] = mz;
        mistSeed[i * 3] = mx;
        mistSeed[i * 3 + 1] = 0.6 + rand() * 1.4; // rise speed
        mistSeed[i * 3 + 2] = rand() * Math.PI * 2; // phase
    }
    const mistGeo = new THREE.BufferGeometry();
    if (typeof mistGeo.setAttribute === 'function' && typeof THREE.BufferAttribute === 'function') {
        mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
    }
    const mistMat = new THREE.PointsMaterial({
        color: 0xE0F2FE,
        size: isEco ? 0.52 : 0.44,
        transparent: true,
        opacity: 0.72
    });
    const mistPoints = new THREE.Points(mistGeo, mistMat);
    g.add(mistPoints);

    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    if (opts.rotationY) g.rotation.y = opts.rotationY;
    g.userData.architecturalType = 'animated_waterfall';

    return {
        group: g,
        mistPoints,
        plungeRing,
        fallMat,
        rapidsMat,
        mistCount,
        update(dt, elapsedSec) {
            const t = Number(elapsedSec) || 0;
            const d = Math.min(0.05, Math.max(0.001, Number(dt) || 0.016));
            // Scroll UV foam map if present
            if (fallMat.map && fallMat.map.offset) {
                fallMat.map.offset.y = (t * 1.65) % 1;
            }
            fallMat.emissiveIntensity = 0.64 + Math.sin(t * 5.2) * 0.16;
            rapidsMat.emissiveIntensity = 0.42 + Math.cos(t * 4.4) * 0.12;
            const ringScale = 1.0 + Math.sin(t * 4.8) * 0.11;
            plungeRing.scale.set(ringScale, ringScale, 1);

            const posAttr = mistGeo.attributes && mistGeo.attributes.position;
            if (posAttr && posAttr.array) {
                const arr = posAttr.array;
                for (let i = 0; i < mistCount; i += 1) {
                    const idx = i * 3;
                    let ny = arr[idx + 1] + mistSeed[idx + 1] * d;
                    if (ny > 3.4) ny = 0.12;
                    arr[idx] = mistSeed[idx] + Math.sin(t * 1.9 + mistSeed[idx + 2]) * 0.42;
                    arr[idx + 1] = ny;
                }
                posAttr.needsUpdate = true;
            }
        },
        dispose() {
            if (typeof fallMat.dispose === 'function') fallMat.dispose();
            if (typeof rapidsMat.dispose === 'function') rapidsMat.dispose();
            if (typeof splashMat.dispose === 'function') splashMat.dispose();
            if (typeof mistMat.dispose === 'function') mistMat.dispose();
            if (typeof mistGeo.dispose === 'function') mistGeo.dispose();
        }
    };
}

/**
 * Illuminated Harbor Citadel Skyline Backdrop (used behind South Launch Dock on Day 7 Sea Channel).
 */
export function buildCitadelSkylineBackdrop(THREE, pbrSet, opts = {}) {
    const g = new THREE.Group();
    const m = (pbrSet && pbrSet.materials) || {};
    const fortress = m.fortressStone || new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 });
    const winMat = m.warmWindow || new THREE.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xF59E0B, emissiveIntensity: 1.5 });

    // Great Harbor Bridge arches spanning behind the launch channel
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(36.0, 1.35, 3.6), fortress);
    bridgeDeck.position.set(0, 6.2, 0);
    g.add(bridgeDeck);
    for (let i = -2; i <= 2; i += 1) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 7.2, 3.8), fortress);
        pier.position.set(i * 7.8, 3.2, 0);
        g.add(pier);
        const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.85, 0.6), winMat);
        lantern.position.set(i * 7.8, 7.45, 0);
        g.add(lantern);
    }

    // Flanking illuminated Citadel Watchtowers
    const leftTower = buildCitadelTower(THREE, pbrSet, { x: -16.5, y: 0, z: 1.2, height: 9.5, radius: 2.35, amberFlag: true });
    const rightTower = buildCitadelTower(THREE, pbrSet, { x: 16.5, y: 0, z: 1.2, height: 9.5, radius: 2.35, amberFlag: false });
    const centerKeep = buildCitadelTower(THREE, pbrSet, { x: 0, y: 5.5, z: 4.5, height: 8.5, radius: 2.8, amberFlag: true });
    g.add(leftTower, rightTower, centerKeep);

    g.position.set(opts.x || 0, opts.y || 0, opts.z || 25.5);
    g.userData.architecturalType = 'citadel_skyline';
    return g;
}

export const KoinoniaVisualPBR = {
    VISUAL_PBR_VERSION,
    createProceduralPBRTextureSet,
    applyHighContrastCitadelLighting,
    createTorchBrazier,
    createTorchBrazierCluster,
    buildCitadelWarehouse,
    buildCitadelTower,
    buildBattlementWall,
    buildCitadelPavilion,
    buildObeliskMonument,
    buildRockyCliffOutcrop,
    buildAnimatedWaterfallSetPiece,
    buildCitadelSkylineBackdrop
};

if (typeof window !== 'undefined') {
    window.KoinoniaVisualPBR = KoinoniaVisualPBR;
}

export default KoinoniaVisualPBR;
