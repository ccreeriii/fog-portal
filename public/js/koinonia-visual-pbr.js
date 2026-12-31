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
export const LIVING_WORLD_VERSION = 212;
export const WEEK2_PBR_VERSION = 213;
export const WEEK3_PBR_VERSION = 214;
export const WEEK4_PBR_VERSION = 215;
export const BUILD_PROJECTS_PBR_VERSION = 216;
export const BUILD_SHOWCASE_PBR_VERSION = 217;
export const STORYBOOK_PROTOTYPE_VERSION = 219;
export const STORYBOOK_ROLLOUT_VERSION = 225;
export const SUNLIT_ATMOSPHERE_VERSION = 236;
export const CRISP_WORLD_VERSION = 238;

export const CRISP_RENDERER_EXPOSURE = Object.freeze({
    day: 1.08,
    morning: 1.07,
    sunset: 1.05,
    night: 0.96
});

export const CRISP_SHADOW_CONFIG = Object.freeze({
    frustumBound: 24,
    near: 2,
    far: 72,
    bias: -0.0012,
    normalBias: 0.05,
    mapSize: 1024
});

// v239 — Procedural Canvas & Reference-Counted CanvasTexture Cache + Mobile Viewport Texture Cap
const STORYBOOK_CANVAS_CACHE = new Map();
const STORYBOOK_TEXTURE_CACHE = typeof WeakMap === 'function' ? new WeakMap() : null;
const MAX_PROCEDURAL_CANVAS_CACHE_ENTRIES = 24;

export function isMobileOrTouchViewport(opts = {}) {
    if (opts && typeof opts.isMobile === 'boolean') return opts.isMobile;
    if (opts && typeof opts.mobile === 'boolean') return opts.mobile;
    if (typeof window === 'undefined') return false;
    try {
        if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) return true;
        if (Number(window.innerWidth) > 0 && Number(window.innerWidth) <= 900) return true;
        if (typeof navigator !== 'undefined' && Number(navigator.maxTouchPoints) > 0) return true;
    } catch (_e) {}
    return false;
}

export function resolveProceduralTexSize(opts = {}, { ecoSize = 128, standardSize = 256, mobileCap = 256 } = {}) {
    const isEco = String(opts.graphicsMode || (opts.ecoGraphics ? 'eco' : 'standard')) === 'eco';
    const requested = Number.isFinite(Number(opts.texSize)) && Number(opts.texSize) > 0
        ? Math.floor(Number(opts.texSize))
        : (isEco ? ecoSize : standardSize);
    const mobile = isMobileOrTouchViewport(opts);
    const cap = isEco ? Math.min(ecoSize, mobileCap) : (mobile ? mobileCap : Math.min(standardSize, 512));
    return Math.max(64, Math.min(requested, cap));
}

export function clearProceduralTextureCache() {
    STORYBOOK_CANVAS_CACHE.clear();
}

export function getProceduralTextureCacheStats() {
    return {
        canvasEntries: STORYBOOK_CANVAS_CACHE.size,
        maxCanvasEntries: MAX_PROCEDURAL_CANVAS_CACHE_ENTRIES
    };
}

export function getCrispRendererExposure(timePhase = 'day', isRestMode = false) {
    if (isRestMode) return CRISP_RENDERER_EXPOSURE.night;
    const key = String(timePhase || 'day').toLowerCase();
    return CRISP_RENDERER_EXPOSURE[key] !== undefined ? CRISP_RENDERER_EXPOSURE[key] : CRISP_RENDERER_EXPOSURE.day;
}

/**
 * v238 — Studio-Crisp Renderer & Tight-Frustum Directional Shadow Configurator.
 * Calibrates ACESFilmicToneMapping + SRGBColorSpace + time-of-day exposure
 * (daylight ~1.08, sunset ~1.05, Starry Rest Mode ~0.96) and tightens the sun
 * shadow frustum around the active Main Island (±24 bounds, near 2, far 72,
 * bias -0.0005, normalBias 0.035, 1024x1024 PCFSoftShadowMap in Standard Mode;
 * shadows disabled cleanly in Eco Mode). Guarded cleanly for Node VM mocks.
 */
export function configureCrispRendererAndShadows(THREE, renderer, sunLight, opts = {}) {
    const T = THREE || {};
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const isEco = String(cfg.graphicsMode || (cfg.ecoGraphics ? 'eco' : 'standard')) === 'eco';
    const isRestMode = Boolean(cfg.isRestMode);
    const timePhase = String(cfg.timePhase || (isRestMode ? 'night' : 'day')).toLowerCase();
    const exposure = getCrispRendererExposure(timePhase, isRestMode);

    if (renderer && typeof renderer === 'object') {
        if (T.ACESFilmicToneMapping !== undefined) {
            renderer.toneMapping = T.ACESFilmicToneMapping;
        }
        renderer.toneMappingExposure = exposure;
        if (T.SRGBColorSpace !== undefined) {
            renderer.outputColorSpace = T.SRGBColorSpace;
        }
        if (renderer.shadowMap && typeof renderer.shadowMap === 'object') {
            renderer.shadowMap.enabled = !isEco;
            if (T.PCFSoftShadowMap !== undefined) {
                renderer.shadowMap.type = T.PCFSoftShadowMap;
            } else if (T.PCFShadowMap !== undefined) {
                renderer.shadowMap.type = T.PCFShadowMap;
            }
        }
    }

    if (sunLight && typeof sunLight === 'object') {
        sunLight.castShadow = !isEco;
        if (sunLight.shadow && typeof sunLight.shadow === 'object') {
            if (sunLight.shadow.mapSize && typeof sunLight.shadow.mapSize === 'object') {
                sunLight.shadow.mapSize.width = CRISP_SHADOW_CONFIG.mapSize;
                sunLight.shadow.mapSize.height = CRISP_SHADOW_CONFIG.mapSize;
            }
            if (sunLight.shadow.camera && typeof sunLight.shadow.camera === 'object') {
                const b = CRISP_SHADOW_CONFIG.frustumBound;
                sunLight.shadow.camera.left = -b;
                sunLight.shadow.camera.right = b;
                sunLight.shadow.camera.top = b;
                sunLight.shadow.camera.bottom = -b;
                sunLight.shadow.camera.near = CRISP_SHADOW_CONFIG.near;
                sunLight.shadow.camera.far = CRISP_SHADOW_CONFIG.far;
                if (typeof sunLight.shadow.camera.updateProjectionMatrix === 'function') {
                    sunLight.shadow.camera.updateProjectionMatrix();
                }
            }
            sunLight.shadow.bias = CRISP_SHADOW_CONFIG.bias;
            sunLight.shadow.normalBias = CRISP_SHADOW_CONFIG.normalBias;
        }
    }

    return {
        version: CRISP_WORLD_VERSION,
        exposure,
        isEco,
        isRestMode,
        timePhase,
        shadowConfig: CRISP_SHADOW_CONFIG
    };
}

export const SUNLIT_ATMOSPHERE_PALETTES = Object.freeze({
    day: Object.freeze({
        phase: 'day',
        hemiSky: 0xFFF8EB,
        hemiGround: 0x7DD3C8,
        hemiIntensity: 1.12,
        sunHex: 0xFFF3D4,
        sunIntensity: 1.88,
        fillHex: 0x8FD6F8,
        fillIntensity: 0.44,
        rimHex: 0xFFE3A8,
        rimIntensity: 0.42,
        fogHex: 0xBCEEEB,
        fogDensity: 0.0032,
        sunbeamsEnabled: true,
        sunbeamHex: 0xFFF6D6,
        sunbeamOpacity: 0.105
    }),
    morning: Object.freeze({
        phase: 'morning',
        hemiSky: 0xFFF6E6,
        hemiGround: 0x82D4C9,
        hemiIntensity: 1.08,
        sunHex: 0xFFE3B3,
        sunIntensity: 1.84,
        fillHex: 0x99D8FA,
        fillIntensity: 0.44,
        rimHex: 0xFFDCA6,
        rimIntensity: 0.44,
        fogHex: 0xCFECEB,
        fogDensity: 0.0034,
        sunbeamsEnabled: true,
        sunbeamHex: 0xFFECC2,
        sunbeamOpacity: 0.11
    }),
    sunset: Object.freeze({
        phase: 'sunset',
        hemiSky: 0xFFE2C2,
        hemiGround: 0xE59B72,
        hemiIntensity: 1.0,
        sunHex: 0xFFC58A,
        sunIntensity: 1.86,
        fillHex: 0x93B8F2,
        fillIntensity: 0.42,
        rimHex: 0xFFB870,
        rimIntensity: 0.5,
        fogHex: 0xF2B88B,
        fogDensity: 0.0038,
        sunbeamsEnabled: true,
        sunbeamHex: 0xFFD599,
        sunbeamOpacity: 0.115
    }),
    night: Object.freeze({
        phase: 'night',
        hemiSky: 0x93C5FD,
        hemiGround: 0x1E2A4A,
        hemiIntensity: 0.68,
        sunHex: 0xC7DCFF,
        sunIntensity: 0.78,
        fillHex: 0x5B7BB2,
        fillIntensity: 0.34,
        rimHex: 0xFDBA74,
        rimIntensity: 0.24,
        fogHex: 0x121B36,
        fogDensity: 0.0056,
        sunbeamsEnabled: false,
        sunbeamHex: 0xC7DCFF,
        sunbeamOpacity: 0.0
    })
});

export function getSunlitAtmospherePalette(timePhase = 'day', isRestMode = false) {
    if (isRestMode) return SUNLIT_ATMOSPHERE_PALETTES.night;
    const key = String(timePhase || 'day').toLowerCase();
    return SUNLIT_ATMOSPHERE_PALETTES[key] || SUNLIT_ATMOSPHERE_PALETTES.day;
}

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
    if (typeof tex.anisotropy === 'number' || tex.anisotropy === undefined) {
        tex.anisotropy = Math.max(1, Number(opts.anisotropy) || 4);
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
    const texSize = resolveProceduralTexSize(opts, { ecoSize: 128, standardSize: 256, mobileCap: 256 });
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
    // 8. Crisp Cobblestone Road & Courtyard Pavers (v212)
    const cobbleMaps = makePairedMaps((c, b, sz, r) => {
        c.fillStyle = '#334155';
        c.fillRect(0, 0, sz, sz);
        if (b) { b.fillStyle = '#303030'; b.fillRect(0, 0, sz, sz); }
        const rows = 8, cols = 6, rh = sz / rows, cw = sz / cols;
        const tones = ['#94A3B8', '#CBD5E1', '#A8B5C4', '#8D9BAE', '#B7C4D3'];
        for (let row = 0; row < rows; row += 1) {
            const shift = (row % 2) * (cw * 0.5);
            for (let col = -1; col <= cols; col += 1) {
                const x = col * cw + shift + 2;
                const y = row * rh + 2;
                const w = cw - 4;
                const h = rh - 4;
                c.fillStyle = tones[Math.floor(r() * tones.length)];
                c.fillRect(x, y, w, h);
                c.fillStyle = 'rgba(255,255,255,0.16)';
                c.fillRect(x, y, w, 2);
                c.fillStyle = 'rgba(15,23,42,0.22)';
                c.fillRect(x, y + h - 2, w, 2);
                if (b) {
                    const g = Math.floor(170 + r() * 65);
                    b.fillStyle = `rgb(${g},${g},${g})`;
                    b.fillRect(x, y, w, h);
                }
            }
        }
    }, 4, 4);
    materials.cobblestoneRoad = makeMat({
        color: cobbleMaps.map ? 0xFFFFFF : 0x94A3B8,
        map: cobbleMaps.map,
        bumpMap: cobbleMaps.bumpMap,
        bumpScale: 0.11,
        roughness: 0.78,
        metalness: 0.06
    });

    // 9. Sculpted Coastal Earth & Grass Terrain (v212)
    const terrainMaps = makePairedMaps((c, b, sz, r) => {
        c.fillStyle = '#4B7A39';
        c.fillRect(0, 0, sz, sz);
        if (b) { b.fillStyle = '#808080'; b.fillRect(0, 0, sz, sz); }
        for (let i = 0; i < 240; i += 1) {
            const x = r() * sz, y = r() * sz, rad = 2 + r() * 7;
            c.fillStyle = i % 3 === 0 ? 'rgba(101,163,13,0.28)' : (i % 3 === 1 ? 'rgba(120,92,58,0.2)' : 'rgba(22,101,52,0.24)');
            c.fillRect(x, y, rad, rad * 0.65);
            if (b) {
                const g = Math.floor(110 + r() * 90);
                b.fillStyle = `rgb(${g},${g},${g})`;
                b.fillRect(x, y, rad, rad * 0.65);
            }
        }
    }, 4, 4);
    materials.coastalTerrain = makeMat({
        color: terrainMaps.map ? 0xFFFFFF : 0x4B7A39,
        map: terrainMaps.map,
        bumpMap: terrainMaps.bumpMap,
        bumpScale: 0.09,
        roughness: 0.9,
        metalness: 0.02
    });

    // 10. Grooved Organic Tree Bark (v212)
    const barkMaps = makePairedMaps((c, b, sz, r) => {
        c.fillStyle = '#5C3A21';
        c.fillRect(0, 0, sz, sz);
        if (b) { b.fillStyle = '#686868'; b.fillRect(0, 0, sz, sz); }
        for (let i = 0; i < 42; i += 1) {
            const x = r() * sz, w = 2 + r() * 4;
            c.fillStyle = i % 2 === 0 ? '#3E2513' : '#7A4E2D';
            c.fillRect(x, 0, w, sz);
            if (b) {
                b.fillStyle = i % 2 === 0 ? '#383838' : '#C8C8C8';
                b.fillRect(x, 0, w, sz);
            }
        }
    }, 2, 2);
    materials.barkWood = makeMat({
        color: barkMaps.map ? 0xFFFFFF : 0x6B4423,
        map: barkMaps.map,
        bumpMap: barkMaps.bumpMap,
        bumpScale: 0.12,
        roughness: 0.92,
        metalness: 0.02
    });

    // 11. Dappled Sunlit Leaf Canopy (v212)
    const leafMaps = makePairedMaps((c, b, sz, r) => {
        c.fillStyle = '#1E6B3A';
        c.fillRect(0, 0, sz, sz);
        if (b) { b.fillStyle = '#787878'; b.fillRect(0, 0, sz, sz); }
        const leafTones = ['#166534', '#15803D', '#228B4E', '#3F9E54', '#14532D'];
        for (let i = 0; i < 280; i += 1) {
            const x = r() * sz, y = r() * sz, w = 3 + r() * 6, h = 2 + r() * 4;
            c.fillStyle = leafTones[Math.floor(r() * leafTones.length)];
            c.fillRect(x, y, w, h);
            if (b) {
                const g = Math.floor(125 + r() * 115);
                b.fillStyle = `rgb(${g},${g},${g})`;
                b.fillRect(x, y, w, h);
            }
        }
    }, 2, 2);
    materials.leafFoliage = makeMat({
        color: leafMaps.map ? 0xFFFFFF : 0x1E6B3A,
        map: leafMaps.map,
        bumpMap: leafMaps.bumpMap,
        bumpScale: 0.08,
        roughness: 0.82,
        metalness: 0.02
    });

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


/**
 * v212 — Lightweight 2-texture bark & leaf CanvasTexture generator for Main Island
 * (attached directly to instanced materials so disposeObjectTree frees 100% of VRAM).
 */
export function createFoliagePBRMaps(THREE, opts = {}) {
    const isEco = String(opts.graphicsMode || (opts.ecoGraphics ? 'eco' : 'standard')) === 'eco';
    const sz = isEco ? 128 : 256;
    const r = createSeededPrng(opts.seed || 212001);
    const barkPair = createSafeCanvas2D(sz);
    const leafPair = createSafeCanvas2D(sz);
    let barkMap = null;
    let leafMap = null;
    if (barkPair) {
        const c = barkPair.ctx;
        c.fillStyle = '#5C3A21';
        c.fillRect(0, 0, sz, sz);
        for (let i = 0; i < 40; i += 1) {
            c.fillStyle = i % 2 === 0 ? '#3E2513' : '#7A4E2D';
            c.fillRect(r() * sz, 0, 2 + r() * 4, sz);
        }
        barkMap = wrapCanvasTexture(THREE, barkPair.canvas, { repeatX: 2, repeatY: 2, srgb: true });
    }
    if (leafPair) {
        const c = leafPair.ctx;
        c.fillStyle = '#1E6B3A';
        c.fillRect(0, 0, sz, sz);
        const tones = ['#166534', '#15803D', '#228B4E', '#3F9E54', '#14532D'];
        for (let i = 0; i < 240; i += 1) {
            c.fillStyle = tones[Math.floor(r() * tones.length)];
            c.fillRect(r() * sz, r() * sz, 3 + r() * 6, 2 + r() * 4);
        }
        leafMap = wrapCanvasTexture(THREE, leafPair.canvas, { repeatX: 2, repeatY: 2, srgb: true });
    }
    return { barkMap, leafMap };
}

/**
 * v216 — Procedural Canvas2D serrated/notched tropical palm-frond texture.
 * Renders bright sunlit lime-emerald upper feather leaflets transitioning to
 * rich jungle-green drooping tips with clean alpha notches (alphaTest: 0.42).
 * Safely returns null in headless Node VM when Canvas 2D is unavailable.
 */
export function createPalmFrondTextureMap(THREE, opts = {}) {
    const isEco = String(opts.graphicsMode || (opts.ecoGraphics ? 'eco' : 'standard')) === 'eco';
    const size = Number(opts.size) || (isEco ? 128 : 256);
    const pair = createSafeCanvas2D(size);
    if (!pair) return null;
    const { canvas, ctx } = pair;
    if (typeof ctx.clearRect === 'function') {
        ctx.clearRect(0, 0, size, size);
    }

    const midX = size * 0.5;
    const leafletPairs = isEco ? 12 : 17;
    const canPath = typeof ctx.beginPath === 'function'
        && typeof ctx.moveTo === 'function'
        && typeof ctx.lineTo === 'function'
        && typeof ctx.fill === 'function';

    // Central sunlit lime-gold midrib / rachis
    const ribGrad = typeof ctx.createLinearGradient === 'function'
        ? ctx.createLinearGradient(0, size, 0, 0)
        : null;
    if (ribGrad) {
        ribGrad.addColorStop(0, '#A3E635');
        ribGrad.addColorStop(0.55, '#65A30D');
        ribGrad.addColorStop(1, '#15803D');
        ctx.fillStyle = ribGrad;
    } else {
        ctx.fillStyle = '#65A30D';
    }
    ctx.fillRect(midX - size * 0.022, size * 0.04, size * 0.044, size * 0.94);

    // Individual serrated feather leaflets radiating from the midrib with crisp alpha notches
    for (let i = 0; i < leafletPairs; i += 1) {
        const frac = (i + 0.5) / leafletPairs; // 0 = base (bottom), 1 = tip (top)
        const yBase = size * (0.94 - frac * 0.86);
        const envelope = Math.pow(Math.sin(Math.min(0.98, Math.max(0.06, frac)) * Math.PI), 0.72) * (1.0 - frac * 0.14);
        const bladeLen = size * 0.45 * envelope;
        const bladeThick = Math.max(2.4, (size / leafletPairs) * 0.54);
        const sweepUp = size * (0.045 + frac * 0.055);

        // Bright sunlit lime-emerald near crown -> deep jungle-green toward drooping tip
        const col = frac < 0.35
            ? (i % 2 === 0 ? '#84CC16' : '#65A30D')
            : (frac < 0.72
                ? (i % 2 === 0 ? '#22C55E' : '#16A34A')
                : (i % 2 === 0 ? '#15803D' : '#166534'));

        for (const side of [-1, 1]) {
            ctx.fillStyle = col;
            if (canPath) {
                ctx.beginPath();
                ctx.moveTo(midX, yBase + bladeThick * 0.45);
                ctx.lineTo(midX + side * bladeLen * 0.58, yBase - sweepUp * 0.48 - bladeThick * 0.25);
                ctx.lineTo(midX + side * bladeLen, yBase - sweepUp);
                ctx.lineTo(midX + side * bladeLen * 0.52, yBase - sweepUp * 0.28 + bladeThick * 0.58);
                ctx.lineTo(midX, yBase - bladeThick * 0.42);
                if (typeof ctx.closePath === 'function') ctx.closePath();
                ctx.fill();
            } else {
                const rx = side < 0 ? midX - bladeLen : midX;
                ctx.fillRect(rx, yBase - bladeThick * 0.5, bladeLen, bladeThick * 0.82);
            }
        }
    }

    // Pointed terminal apex leaflet
    ctx.fillStyle = '#15803D';
    if (canPath) {
        ctx.beginPath();
        ctx.moveTo(midX - size * 0.05, size * 0.14);
        ctx.lineTo(midX, size * 0.01);
        ctx.lineTo(midX + size * 0.05, size * 0.14);
        if (typeof ctx.closePath === 'function') ctx.closePath();
        ctx.fill();
    } else {
        ctx.fillRect(midX - size * 0.03, size * 0.02, size * 0.06, size * 0.12);
    }

    const tex = wrapCanvasTexture(THREE, canvas, {
        repeatX: 1,
        repeatY: 1,
        srgb: true,
        anisotropy: isEco ? 4 : 8
    });
    if (tex && THREE.ClampToEdgeWrapping !== undefined) {
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
    }
    return tex;
}

/**
 * v216 — Sculpted arched, tapering, V-folded Coconut Palm frond BufferGeometry.
 * 7 longitudinal arch segments rise gently out of the crown and droop smoothly
 * into a crisp pointed tip with a subtle V-crease midrib (ZERO BoxGeometry planks).
 */
export function createSculptedPalmFrondGeometry(THREE, opts = {}) {
    const T = THREE;
    const segments = Math.max(5, Math.min(12, Math.floor(Number(opts.segments) || 7)));
    const length = Number(opts.length) || 2.55;
    const maxWidth = Number(opts.width) || 0.82;
    const archRise = Number(opts.archRise) || 0.56;
    const tipDroop = Number(opts.tipDroop) || 0.78;
    const vFold = Number(opts.vFold) || 0.15;

    // Precompute ring cross-sections: [left, midrib, right] per ring
    const rings = [];
    for (let i = 0; i <= segments; i += 1) {
        const t = i / segments;
        const z = t * length;
        const yMid = Math.sin(t * Math.PI * 0.78) * archRise - Math.pow(t, 2.05) * tipDroop;
        const profile = (i === 0 || i === segments)
            ? 0
            : Math.pow(Math.sin(t * Math.PI), 0.76) * (1.0 - 0.16 * t);
        const halfW = maxWidth * 0.5 * profile;
        const dropEdge = vFold * profile;
        const liftMid = vFold * 0.34 * profile;
        rings.push({
            t,
            left: [-halfW, yMid - dropEdge, z],
            mid: [0, yMid + liftMid, z],
            right: [halfW, yMid - dropEdge, z]
        });
    }

    // Non-indexed triangle soup (4 triangles per longitudinal segment) for universal Three + VM mock safety
    const triCount = segments * 4;
    const positions = new Float32Array(triCount * 9);
    const uvs = new Float32Array(triCount * 6);
    let pOff = 0;
    let uOff = 0;

    const pushTri = (a, ua, va, b, ub, vb, c, uc, vc) => {
        positions[pOff] = a[0]; positions[pOff + 1] = a[1]; positions[pOff + 2] = a[2];
        positions[pOff + 3] = b[0]; positions[pOff + 4] = b[1]; positions[pOff + 5] = b[2];
        positions[pOff + 6] = c[0]; positions[pOff + 7] = c[1]; positions[pOff + 8] = c[2];
        pOff += 9;
        uvs[uOff] = ua; uvs[uOff + 1] = va;
        uvs[uOff + 2] = ub; uvs[uOff + 3] = vb;
        uvs[uOff + 4] = uc; uvs[uOff + 5] = vc;
        uOff += 6;
    };

    for (let i = 0; i < segments; i += 1) {
        const r0 = rings[i];
        const r1 = rings[i + 1];
        // Left blade quad (2 triangles)
        pushTri(r0.left, 0, r0.t, r0.mid, 0.5, r0.t, r1.mid, 0.5, r1.t);
        pushTri(r0.left, 0, r0.t, r1.mid, 0.5, r1.t, r1.left, 0, r1.t);
        // Right blade quad (2 triangles)
        pushTri(r0.mid, 0.5, r0.t, r0.right, 1, r0.t, r1.right, 1, r1.t);
        pushTri(r0.mid, 0.5, r0.t, r1.right, 1, r1.t, r1.mid, 0.5, r1.t);
    }

    const geo = new T.BufferGeometry();
    const AttrCtor = T.Float32BufferAttribute || T.BufferAttribute;
    if (typeof geo.setAttribute === 'function' && typeof AttrCtor === 'function') {
        geo.setAttribute('position', new AttrCtor(positions, 3));
        geo.setAttribute('uv', new AttrCtor(uvs, 2));
    }
    if (typeof geo.computeVertexNormals === 'function') {
        geo.computeVertexNormals();
    }
    geo.userData = geo.userData || {};
    geo.userData.sculptedPalmFrond = true;
    geo.userData.segments = segments;
    geo.userData.length = length;
    geo.userData.maxWidth = maxWidth;
    return geo;
}

/**
 * v216 — Curved, gently leaning, banded/ringed Coconut Palm trunk BufferGeometry.
 * 6 stacked tapered ring-segments curve organically upward with visible coconut-bark
 * ring ridges and warm caramel-brown banding.
 */
export function createCurvedRingedPalmTrunkGeometry(THREE, opts = {}) {
    const T = THREE;
    const segments = Math.max(4, Math.min(10, Math.floor(Number(opts.segments) || 6)));
    const radialSegs = Math.max(5, Math.min(12, Math.floor(Number(opts.radialSegments) || 7)));
    const height = Number(opts.height) || 4.1;
    const lean = Number.isFinite(Number(opts.lean)) ? Number(opts.lean) : 0.78;
    const baseRadius = Number(opts.baseRadius) || 0.28;
    const topRadius = Number(opts.topRadius) || 0.13;

    // 2 triangles per radial facet per stacked ring-segment (each ring has flared lower ridge collar -> tapered upper collar)
    const triCount = segments * radialSegs * 2;
    const positions = new Float32Array(triCount * 9);
    const uvs = new Float32Array(triCount * 6);
    const colors = new Float32Array(triCount * 9);
    let pOff = 0;
    let uOff = 0;
    let cOff = 0;

    const spinePoint = (frac) => ({
        x: Math.pow(frac, 1.55) * lean,
        y: frac * height,
        z: Math.sin(frac * Math.PI) * lean * 0.12
    });

    const pushVert = (vx, vy, vz, u, v, r, g, b) => {
        positions[pOff] = vx; positions[pOff + 1] = vy; positions[pOff + 2] = vz;
        pOff += 3;
        uvs[uOff] = u; uvs[uOff + 1] = v;
        uOff += 2;
        colors[cOff] = r; colors[cOff + 1] = g; colors[cOff + 2] = b;
        cOff += 3;
    };

    for (let s = 0; s < segments; s += 1) {
        const f0 = s / segments;
        const f1 = (s + 1) / segments;
        const p0 = spinePoint(f0);
        const p1 = spinePoint(f1);
        // Subtle outward ring flare at each coconut-bark ring seam
        const r0 = (baseRadius + (topRadius - baseRadius) * f0) * 1.09;
        const r1 = (baseRadius + (topRadius - baseRadius) * f1) * 0.96;
        // Warm caramel-brown banding alternating darker ring groove and sunlit caramel bark
        const isDark = s % 2 === 0;
        const cBot = isDark ? [0.46, 0.30, 0.18] : [0.56, 0.37, 0.22];
        const cTop = isDark ? [0.68, 0.46, 0.27] : [0.74, 0.51, 0.31];

        for (let k = 0; k < radialSegs; k += 1) {
            const a0 = (k / radialSegs) * Math.PI * 2;
            const a1 = ((k + 1) / radialSegs) * Math.PI * 2;
            const u0 = k / radialSegs;
            const u1 = (k + 1) / radialSegs;

            const bx0 = p0.x + Math.cos(a0) * r0;
            const bz0 = p0.z + Math.sin(a0) * r0;
            const bx1 = p0.x + Math.cos(a1) * r0;
            const bz1 = p0.z + Math.sin(a1) * r0;

            const tx0 = p1.x + Math.cos(a0) * r1;
            const tz0 = p1.z + Math.sin(a0) * r1;
            const tx1 = p1.x + Math.cos(a1) * r1;
            const tz1 = p1.z + Math.sin(a1) * r1;

            // Triangle 1
            pushVert(bx0, p0.y, bz0, u0, f0, cBot[0], cBot[1], cBot[2]);
            pushVert(bx1, p0.y, bz1, u1, f0, cBot[0], cBot[1], cBot[2]);
            pushVert(tx1, p1.y, tz1, u1, f1, cTop[0], cTop[1], cTop[2]);
            // Triangle 2
            pushVert(bx0, p0.y, bz0, u0, f0, cBot[0], cBot[1], cBot[2]);
            pushVert(tx1, p1.y, tz1, u1, f1, cTop[0], cTop[1], cTop[2]);
            pushVert(tx0, p1.y, tz0, u0, f1, cTop[0], cTop[1], cTop[2]);
        }
    }

    const geo = new T.BufferGeometry();
    const AttrCtor = T.Float32BufferAttribute || T.BufferAttribute;
    if (typeof geo.setAttribute === 'function' && typeof AttrCtor === 'function') {
        geo.setAttribute('position', new AttrCtor(positions, 3));
        geo.setAttribute('uv', new AttrCtor(uvs, 2));
        geo.setAttribute('color', new AttrCtor(colors, 3));
    }
    if (typeof geo.computeVertexNormals === 'function') {
        geo.computeVertexNormals();
    }
    const tip = spinePoint(1.0);
    geo.userData = geo.userData || {};
    geo.userData.curvedRingedPalmTrunk = true;
    geo.userData.segments = segments;
    geo.userData.height = height;
    geo.userData.lean = lean;
    geo.userData.tipOffset = tip;
    return geo;
}

/**
 * v212 / v215 / v216 — Builds a detailed multi-limb branching tree:
 * - 'palm': Sculpted Filipino Curved Coconut Palm (curved ringed trunk BufferGeometry,
 *   2-tier 8-frond arched V-folded serrated palm crown, plump bright-green coconuts,
 *   pointed root grass tufts, and subtle hanging vine accent in standard mode).
 * - 'broadleaf': Spreading Tropical Acacia / Mango shade tree with angled limbs and
 *   wide layered umbrella foliage canopy.
 * - 'pine': Alpine highland pine (reserved for mountain-ridge peaks).
 */
export function buildBranchingTree(THREE, pbrSet, opts = {}) {
    const T = THREE;
    const g = new T.Group();
    const style = String(opts.style || 'broadleaf');
    const sc = Number.isFinite(Number(opts.scale)) ? Number(opts.scale) : 1.0;
    const isEco = String(opts.graphicsMode || (pbrSet && pbrSet.graphicsMode) || 'standard') === 'eco';
    const barkMat = style === 'palm' ? null : ((pbrSet && pbrSet.materials && pbrSet.materials.barkWood)
        || new T.MeshStandardMaterial({ color: 0x6B4423, roughness: 0.9 }));
    const leafMat = style === 'palm' ? null : ((pbrSet && pbrSet.materials && pbrSet.materials.leafFoliage)
        || new T.MeshStandardMaterial({ color: style === 'pine' ? 0x166534 : 0x1E7A40, roughness: 0.8 }));

    if (style === 'palm') {
        const leanYaw = Number.isFinite(Number(opts.leanYaw)) ? Number(opts.leanYaw) : ((Number(opts.x) || 0) * 0.45 + (Number(opts.z) || 0) * 0.35);
        const leanStrength = Number.isFinite(Number(opts.lean)) ? Number(opts.lean) : 0.76;

        // 1. Curved, gently leaning, banded/ringed coconut palm trunk (6 stacked tapered ring-segments)
        const trunkGeo = createCurvedRingedPalmTrunkGeometry(T, {
            segments: 6,
            radialSegments: isEco ? 6 : 7,
            height: 4.15,
            lean: leanStrength,
            baseRadius: 0.28,
            topRadius: 0.13
        });
        const palmBarkMat = new T.MeshStandardMaterial({
            color: 0xFFFFFF,
            vertexColors: true,
            roughness: 0.88,
            metalness: 0.02
        });
        const trunkMesh = new T.Mesh(trunkGeo, palmBarkMat);
        trunkMesh.rotation.y = leanYaw;
        trunkMesh.castShadow = true;
        g.add(trunkMesh);

        const tipLocal = (trunkGeo.userData && trunkGeo.userData.tipOffset) || { x: leanStrength, y: 4.15, z: 0 };
        const cosY = Math.cos(leanYaw);
        const sinY = Math.sin(leanYaw);
        const curX = tipLocal.x * cosY + tipLocal.z * sinY;
        const curY = tipLocal.y;
        const curZ = -tipLocal.x * sinY + tipLocal.z * cosY;

        // 2. Plump bright-green coconut clusters tucked snugly beneath the crown
        const nutMatA = new T.MeshStandardMaterial({ color: 0x65A30D, roughness: 0.62, metalness: 0.04 });
        const nutMatB = new T.MeshStandardMaterial({ color: 0x84CC16, roughness: 0.58, metalness: 0.04 });
        const nutGeo = new T.SphereGeometry(0.18, 7, 6);
        for (let c = 0; c < 4; c += 1) {
            const ang = (c / 4) * Math.PI * 2 + 0.35;
            const nut = new T.Mesh(nutGeo, c % 2 === 0 ? nutMatA : nutMatB);
            nut.position.set(curX + Math.cos(ang) * 0.22, curY - 0.18 - (c % 2) * 0.05, curZ + Math.sin(ang) * 0.22);
            nut.scale.set(0.9, 1.24, 0.9);
            g.add(nut);
        }

        // 3. Two-tier lush 8-frond sculpted arching crown (ZERO BoxGeometry planks!)
        const frondTex = createPalmFrondTextureMap(T, { graphicsMode: isEco ? 'eco' : 'standard' });
        const upperFrondGeo = createSculptedPalmFrondGeometry(T, { segments: 7, length: 2.35, width: 0.78, archRise: 0.68, tipDroop: 0.54, vFold: 0.14 });
        const lowerFrondGeo = createSculptedPalmFrondGeometry(T, { segments: 7, length: 2.65, width: 0.86, archRise: 0.44, tipDroop: 0.96, vFold: 0.16 });
        const upperFrondMat = new T.MeshStandardMaterial({
            color: frondTex ? 0xFFFFFF : 0x4ADE80,
            map: frondTex || undefined,
            alphaTest: frondTex ? 0.42 : 0,
            roughness: 0.66,
            metalness: 0.02,
            side: T.DoubleSide
        });
        const lowerFrondMat = new T.MeshStandardMaterial({
            color: frondTex ? 0xDCFCE7 : 0x16A34A,
            map: frondTex || undefined,
            alphaTest: frondTex ? 0.42 : 0,
            roughness: 0.72,
            metalness: 0.02,
            side: T.DoubleSide
        });

        for (let i = 0; i < 8; i += 1) {
            const isUpper = i % 2 === 0;
            const ang = (i / 8) * Math.PI * 2 + (isUpper ? 0.12 : 0.0);
            const frondMesh = new T.Mesh(isUpper ? upperFrondGeo : lowerFrondGeo, isUpper ? upperFrondMat : lowerFrondMat);
            frondMesh.position.set(curX, curY + (isUpper ? 0.1 : -0.02), curZ);
            frondMesh.rotation.y = ang;
            frondMesh.rotation.x = isUpper ? -0.14 : 0.08;
            frondMesh.userData.isSculptedPalmFrond = true;
            g.add(frondMesh);
        }

        // 4. Pointed green grass-blade tufts at the trunk base
        const grassMat = new T.MeshStandardMaterial({ color: 0x4D7C0F, roughness: 0.84, flatShading: true });
        const grassBladeGeo = new T.ConeGeometry(0.11, 0.58, 4);
        for (let gi = 0; gi < 5; gi += 1) {
            const gang = (gi / 5) * Math.PI * 2 + 0.25;
            const blade = new T.Mesh(grassBladeGeo, grassMat);
            blade.position.set(Math.cos(gang) * 0.34, 0.22, Math.sin(gang) * 0.34);
            blade.rotation.z = -Math.cos(gang) * 0.42;
            blade.rotation.x = Math.sin(gang) * 0.42;
            blade.scale.set(1.0, 0.85 + (gi % 2) * 0.3, 0.55);
            g.add(blade);
        }

        // 5. Optional subtle hanging tropical vine accents in standard mode
        if (!isEco) {
            const vineMat = new T.MeshStandardMaterial({ color: 0x22C55E, roughness: 0.78 });
            const vineGeo = new T.CylinderGeometry(0.018, 0.028, 0.92, 5);
            for (let vi = 0; vi < 2; vi += 1) {
                const vang = leanYaw + (vi === 0 ? 1.1 : -1.2);
                const vine = new T.Mesh(vineGeo, vineMat);
                vine.position.set(curX + Math.cos(vang) * 0.45, curY - 0.55, curZ + Math.sin(vang) * 0.45);
                vine.rotation.z = Math.cos(vang) * 0.14;
                g.add(vine);
            }
        }

        g.userData.isCoconutPalm = true;
        g.userData.hasSculptedFronds = true;
    } else if (style === 'pine') {
        const trunkH = 2.6;
        const trunk = new T.Mesh(new T.CylinderGeometry(0.15, 0.30, trunkH, 7), barkMat);
        trunk.position.set(0, trunkH * 0.5, 0);
        trunk.castShadow = true;
        g.add(trunk);
        const limbGeo = new T.CylinderGeometry(0.05, 0.11, 1.35, 5);
        for (let i = 0; i < 4; i += 1) {
            const ang = (i / 4) * Math.PI * 2 + 0.35;
            const limb = new T.Mesh(limbGeo, barkMat);
            limb.position.set(Math.cos(ang) * 0.45, 1.65 + (i % 2) * 0.45, Math.sin(ang) * 0.45);
            limb.rotation.z = Math.cos(ang) * 0.82;
            limb.rotation.x = Math.sin(ang) * 0.82;
            g.add(limb);
        }
        const c1 = new T.Mesh(new T.ConeGeometry(1.55, 2.2, 7), leafMat);
        c1.position.set(0, 2.35, 0);
        const c2 = new T.Mesh(new T.ConeGeometry(1.18, 1.95, 7), leafMat);
        c2.position.set(0, 3.55, 0);
        const c3 = new T.Mesh(new T.ConeGeometry(0.72, 1.45, 7), leafMat);
        c3.position.set(0, 4.55, 0);
        g.add(c1); g.add(c2); g.add(c3);
    } else {
        // Tropical Acacia / Mango spreading shade canopy tree
        const trunkH = 2.85;
        const trunk = new T.Mesh(new T.CylinderGeometry(0.20, 0.36, trunkH, 7), barkMat);
        trunk.position.set(0, trunkH * 0.5, 0);
        trunk.castShadow = true;
        g.add(trunk);
        const limbGeo = new T.CylinderGeometry(0.08, 0.15, 1.85, 5);
        const puffGeo = typeof T.DodecahedronGeometry === 'function'
            ? new T.DodecahedronGeometry(1.15, 0)
            : new T.SphereGeometry(1.15, 8, 6);
        for (let i = 0; i < 4; i += 1) {
            const ang = (i / 4) * Math.PI * 2 + 0.35;
            const limb = new T.Mesh(limbGeo, barkMat);
            limb.position.set(Math.cos(ang) * 0.62, trunkH - 0.22, Math.sin(ang) * 0.62);
            limb.rotation.z = -Math.cos(ang) * 0.78;
            limb.rotation.x = Math.sin(ang) * 0.78;
            g.add(limb);

            const puff = new T.Mesh(puffGeo, leafMat);
            puff.position.set(Math.cos(ang) * 1.28, trunkH + 0.42 + (i % 2) * 0.2, Math.sin(ang) * 1.28);
            puff.scale.set(1.24, 0.64, 1.24);
            g.add(puff);
        }
        const topCrown = new T.Mesh(
            typeof T.DodecahedronGeometry === 'function' ? new T.DodecahedronGeometry(1.42, 0) : new T.SphereGeometry(1.42, 8, 6),
            leafMat
        );
        topCrown.position.set(0, trunkH + 1.05, 0);
        topCrown.scale.set(1.32, 0.68, 1.32);
        g.add(topCrown);
    }

    g.scale.set(sc, sc, sc);
    if (Number.isFinite(Number(opts.x))) g.position.x = Number(opts.x);
    if (Number.isFinite(Number(opts.y))) g.position.y = Number(opts.y);
    if (Number.isFinite(Number(opts.z))) g.position.z = Number(opts.z);
    g.userData.architecturalType = 'branching_tree_' + style;
    return g;
}

/**
 * v215 — Convenience builder for a sculpted Filipino Curved Coconut Palm Tree.
 */
export function buildCurvedCoconutPalm(THREE, pbrSet, opts = {}) {
    const palm = buildBranchingTree(THREE, pbrSet, { ...opts, style: 'palm' });
    palm.userData.architecturalType = 'curved_coconut_palm';
    return palm;
}

/**
 * v212 — Reusable soaring coastal bird flock (zero per-frame allocations).
 */
export function createSoaringBirdFlock(THREE, scene, opts = {}) {
    const T = THREE;
    const isEco = String(opts.graphicsMode || (opts.ecoGraphics ? 'eco' : 'standard')) === 'eco';
    const count = Number.isFinite(Number(opts.count)) ? Number(opts.count) : (isEco ? 5 : 9);
    const minRadius = Number.isFinite(Number(opts.minRadius)) ? Number(opts.minRadius) : 14;
    const maxRadius = Number.isFinite(Number(opts.maxRadius)) ? Number(opts.maxRadius) : 34;
    const baseY = Number.isFinite(Number(opts.baseY)) ? Number(opts.baseY) : 11.5;

    const group = new T.Group();
    group.name = 'KoinoniaSoaringBirds';
    const bodyMat = new T.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.55 });
    const wingMat = new T.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.6 });
    const beakMat = new T.MeshStandardMaterial({ color: 0xF59E0B, roughness: 0.45 });
    const bodyGeo = new T.ConeGeometry(0.14, 0.62, 5);
    const wingGeo = new T.BoxGeometry(0.68, 0.04, 0.24);
    const beakGeo = new T.ConeGeometry(0.05, 0.18, 4);

    const birds = [];
    for (let i = 0; i < count; i += 1) {
        const bird = new T.Group();
        const body = new T.Mesh(bodyGeo, bodyMat);
        body.rotation.x = Math.PI * 0.5;
        const beak = new T.Mesh(beakGeo, beakMat);
        beak.rotation.x = Math.PI * 0.5;
        beak.position.set(0, 0, 0.36);

        const leftWingPivot = new T.Group();
        leftWingPivot.position.set(-0.08, 0.03, 0.02);
        const lw = new T.Mesh(wingGeo, wingMat);
        lw.position.set(-0.34, 0, 0);
        leftWingPivot.add(lw);

        const rightWingPivot = new T.Group();
        rightWingPivot.position.set(0.08, 0.03, 0.02);
        const rw = new T.Mesh(wingGeo, wingMat);
        rw.position.set(0.34, 0, 0);
        rightWingPivot.add(rw);

        bird.add(body); bird.add(beak); bird.add(leftWingPivot); bird.add(rightWingPivot);
        const sc = 0.85 + (i % 3) * 0.16;
        bird.scale.set(sc, sc, sc);
        group.add(bird);

        const radius = minRadius + ((i * 7) % 10) / 10 * (maxRadius - minRadius);
        const speed = (i % 2 === 0 ? 1 : -1) * (0.20 + (i % 4) * 0.045);
        birds.push({
            bird, leftWingPivot, rightWingPivot,
            radius, radiusZ: radius * (0.78 + (i % 3) * 0.12),
            baseAngle: (i / count) * Math.PI * 2,
            speed, altY: baseY + (i % 4) * 2.1,
            flapPhase: i * 1.17, flapRate: 5.4 + (i % 3) * 0.9
        });
    }

    if (scene && typeof scene.add === 'function') scene.add(group);
    let disposed = false;

    function update(elapsed = 0) {
        if (disposed) return;
        const t = Number.isFinite(Number(elapsed)) ? Number(elapsed) : 0;
        for (let i = 0; i < birds.length; i += 1) {
            const b = birds[i];
            const ang = b.baseAngle + t * b.speed;
            const bx = Math.cos(ang) * b.radius;
            const bz = Math.sin(ang) * b.radiusZ;
            const by = b.altY + Math.sin(t * 0.9 + b.flapPhase) * 0.75;
            const vx = -Math.sin(ang) * b.radius * b.speed;
            const vz = Math.cos(ang) * b.radiusZ * b.speed;
            b.bird.position.set(bx, by, bz);
            b.bird.rotation.y = Math.atan2(vx, vz);
            b.bird.rotation.z = (b.speed >= 0 ? -0.14 : 0.14) + Math.sin(t * 0.8 + b.flapPhase) * 0.06;
            const flap = Math.sin(t * b.flapRate + b.flapPhase) * 0.52;
            b.leftWingPivot.rotation.z = flap;
            b.rightWingPivot.rotation.z = -flap;
        }
    }

    update(0);

    function dispose() {
        if (disposed) return;
        disposed = true;
        if (scene && typeof scene.remove === 'function') { try { scene.remove(group); } catch (_e) {} }
        for (const gObj of [bodyGeo, wingGeo, beakGeo]) { if (gObj && typeof gObj.dispose === 'function') gObj.dispose(); }
        for (const mObj of [bodyMat, wingMat, beakMat]) { if (mObj && typeof mObj.dispose === 'function') mObj.dispose(); }
        birds.length = 0;
    }

    return { group, birds, count: birds.length, update, dispose };
}

/**
 * v212 — Friendly low-poly harbor/island dogs with wagging tails, floppy ears,
 * and gold collar tags (strictly ambient — zero solid collider blocking).
 */
export function createFriendlyIslandDogs(THREE, scene, spots = [], opts = {}) {
    const T = THREE;
    const group = new T.Group();
    group.name = 'KoinoniaIslandDogs';
    const coatHexes = [0xC68642, 0xE7C697, 0x8D5524, 0xD9A066];
    const collarMat = new T.MeshStandardMaterial({ color: 0xDC2626, roughness: 0.55 });
    const tagMat = new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 0.5, roughness: 0.3 });
    const noseMat = new T.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.4 });
    const bodyGeo = new T.BoxGeometry(0.46, 0.34, 0.78);
    const headGeo = new T.BoxGeometry(0.36, 0.32, 0.38);
    const snoutGeo = new T.BoxGeometry(0.20, 0.16, 0.20);
    const noseGeo = new T.SphereGeometry(0.045, 5, 5);
    const earGeo = new T.BoxGeometry(0.08, 0.20, 0.14);
    const legGeo = new T.CylinderGeometry(0.06, 0.055, 0.34, 5);
    const tailGeo = new T.CylinderGeometry(0.035, 0.05, 0.36, 5);
    const collarGeo = new T.BoxGeometry(0.38, 0.08, 0.14);
    const tagGeo = new T.SphereGeometry(0.045, 6, 6);

    const coatMats = [];
    const dogs = [];
    const safeSpots = Array.isArray(spots) ? spots : [];

    for (let i = 0; i < safeSpots.length; i += 1) {
        const sp = safeSpots[i];
        if (!sp || !Number.isFinite(Number(sp.x)) || !Number.isFinite(Number(sp.z))) continue;
        const coatMat = new T.MeshStandardMaterial({ color: sp.coatHex || coatHexes[i % coatHexes.length], roughness: 0.78 });
        coatMats.push(coatMat);

        const dog = new T.Group();
        const body = new T.Mesh(bodyGeo, coatMat);
        body.position.set(0, 0.42, 0);
        dog.add(body);

        const headGroup = new T.Group();
        headGroup.position.set(0, 0.62, 0.38);
        const head = new T.Mesh(headGeo, coatMat);
        const snout = new T.Mesh(snoutGeo, coatMat);
        snout.position.set(0, -0.05, 0.22);
        const nose = new T.Mesh(noseGeo, noseMat);
        nose.position.set(0, -0.01, 0.33);
        const earL = new T.Mesh(earGeo, coatMat);
        earL.position.set(-0.20, -0.02, -0.02);
        earL.rotation.z = 0.22;
        const earR = new T.Mesh(earGeo, coatMat);
        earR.position.set(0.20, -0.02, -0.02);
        earR.rotation.z = -0.22;
        headGroup.add(head); headGroup.add(snout); headGroup.add(nose); headGroup.add(earL); headGroup.add(earR);
        dog.add(headGroup);

        const collar = new T.Mesh(collarGeo, collarMat);
        collar.position.set(0, 0.50, 0.27);
        const tag = new T.Mesh(tagGeo, tagMat);
        tag.position.set(0, 0.44, 0.36);
        dog.add(collar); dog.add(tag);

        const legCoords = [[-0.14, 0.17, 0.25], [0.14, 0.17, 0.25], [-0.14, 0.17, -0.25], [0.14, 0.17, -0.25]];
        const legs = [];
        for (let li = 0; li < legCoords.length; li += 1) {
            const leg = new T.Mesh(legGeo, coatMat);
            leg.position.set(legCoords[li][0], legCoords[li][1], legCoords[li][2]);
            dog.add(leg);
            legs.push(leg);
        }

        const tailPivot = new T.Group();
        tailPivot.position.set(0, 0.52, -0.38);
        const tail = new T.Mesh(tailGeo, coatMat);
        tail.position.set(0, 0.14, -0.08);
        tail.rotation.x = -0.68;
        tailPivot.add(tail);
        dog.add(tailPivot);

        const baseX = Number(sp.x);
        const baseY = Number.isFinite(Number(sp.y)) ? Number(sp.y) : 0.65;
        const baseZ = Number(sp.z);
        const sc = Number.isFinite(Number(sp.scale)) ? Number(sp.scale) : 0.92;
        dog.scale.set(sc, sc, sc);
        dog.position.set(baseX, baseY, baseZ);
        group.add(dog);

        dogs.push({
            dog, headGroup, tailPivot, legs,
            baseX, baseY, baseZ,
            patrolRadius: Number.isFinite(Number(sp.patrolRadius)) ? Number(sp.patrolRadius) : 0,
            patrolSpeed: Number.isFinite(Number(sp.patrolSpeed)) ? Number(sp.patrolSpeed) : 0.55,
            baseYaw: Number.isFinite(Number(sp.yaw)) ? Number(sp.yaw) : (i * 1.4),
            phase: i * 1.9
        });
    }

    if (scene && typeof scene.add === 'function') scene.add(group);
    let disposed = false;

    function update(elapsed = 0) {
        if (disposed) return;
        const t = Number.isFinite(Number(elapsed)) ? Number(elapsed) : 0;
        for (let i = 0; i < dogs.length; i += 1) {
            const d = dogs[i];
            d.tailPivot.rotation.z = Math.sin(t * 9.5 + d.phase) * 0.55;
            d.headGroup.rotation.y = Math.sin(t * 1.4 + d.phase) * 0.28;
            if (d.patrolRadius > 0.05) {
                const ang = t * d.patrolSpeed + d.phase;
                const nx = d.baseX + Math.cos(ang) * d.patrolRadius;
                const nz = d.baseZ + Math.sin(ang) * d.patrolRadius;
                const vx = -Math.sin(ang) * d.patrolRadius * d.patrolSpeed;
                const vz = Math.cos(ang) * d.patrolRadius * d.patrolSpeed;
                d.dog.position.set(nx, d.baseY + Math.abs(Math.sin(t * 6.0 + d.phase)) * 0.04, nz);
                d.dog.rotation.y = Math.atan2(vx, vz);
                const stride = Math.sin(t * 6.0 + d.phase) * 0.34;
                d.legs[0].rotation.x = stride;
                d.legs[3].rotation.x = stride;
                d.legs[1].rotation.x = -stride;
                d.legs[2].rotation.x = -stride;
            } else {
                d.dog.position.set(d.baseX, d.baseY, d.baseZ);
                d.dog.rotation.y = d.baseYaw + Math.sin(t * 0.7 + d.phase) * 0.14;
            }
        }
    }

    update(0);

    function dispose() {
        if (disposed) return;
        disposed = true;
        if (scene && typeof scene.remove === 'function') { try { scene.remove(group); } catch (_e) {} }
        for (const gObj of [bodyGeo, headGeo, snoutGeo, noseGeo, earGeo, legGeo, tailGeo, collarGeo, tagGeo]) {
            if (gObj && typeof gObj.dispose === 'function') gObj.dispose();
        }
        for (const mObj of [collarMat, tagMat, noseMat, ...coatMats]) {
            if (mObj && typeof mObj.dispose === 'function') mObj.dispose();
        }
        dogs.length = 0;
    }

    return { group, dogs, count: dogs.length, update, dispose };
}

/**
 * v213 — Lightweight, leak-free Main Island surface PBR texture generator
 * (cobblestone courtyard pavers, lush meadow terrain & weathered pier timber).
 * Supports eco (128px) vs standard (256px), anisotropic sharpening, and
 * graceful headless Node VM fallback when Canvas 2D is unavailable.
 */
export function createWorldSurfacePBRMaps(THREE, opts = {}) {
    const isEco = String(opts.graphicsMode || (opts.ecoGraphics ? 'eco' : 'standard')) === 'eco';
    const texSize = resolveProceduralTexSize(opts, { ecoSize: 128, standardSize: 256, mobileCap: 256 });
    const aniso = isEco ? 4 : 8;
    const rand = createSeededPrng(opts.seed || 213001);
    let cobblestoneMap = null;
    let terrainMap = null;
    let timberMap = null;
    let proceduralCanvasActive = false;

    const cobblePair = createSafeCanvas2D(texSize);
    if (cobblePair) {
        proceduralCanvasActive = true;
        paintStoneMasonry(cobblePair.ctx, null, texSize, rand, {
            base: '#D6CFC4',
            mortar: '#78716C',
            rows: 8,
            cols: 6,
            tones: ['#E7DFD3', '#D6CEC2', '#EFE8DC', '#C9BFB2', '#DDD5C9']
        });
        cobblestoneMap = wrapCanvasTexture(THREE, cobblePair.canvas, {
            repeatX: Number(opts.cobbleRepeat) || 4,
            repeatY: Number(opts.cobbleRepeat) || 4,
            srgb: true,
            anisotropy: aniso
        });
    }

    const terrainPair = createSafeCanvas2D(texSize);
    if (terrainPair) {
        proceduralCanvasActive = true;
        const c = terrainPair.ctx;
        c.fillStyle = '#4C8D56';
        c.fillRect(0, 0, texSize, texSize);
        const grassTones = ['rgba(94,163,99,0.34)', 'rgba(63,122,40,0.28)', 'rgba(134,197,114,0.22)', 'rgba(116,96,64,0.16)'];
        const flecks = isEco ? 140 : 280;
        for (let i = 0; i < flecks; i += 1) {
            c.fillStyle = grassTones[i % grassTones.length];
            const rx = rand() * texSize;
            const ry = rand() * texSize;
            const rw = 2 + rand() * (texSize * 0.045);
            const rh = 2 + rand() * (texSize * 0.032);
            c.fillRect(rx, ry, rw, rh);
        }
        terrainMap = wrapCanvasTexture(THREE, terrainPair.canvas, {
            repeatX: Number(opts.terrainRepeat) || 6,
            repeatY: Number(opts.terrainRepeat) || 6,
            srgb: true,
            anisotropy: aniso
        });
    }

    const timberPair = createSafeCanvas2D(texSize);
    if (timberPair) {
        proceduralCanvasActive = true;
        paintWeatheredTimber(timberPair.ctx, null, texSize, rand);
        timberMap = wrapCanvasTexture(THREE, timberPair.canvas, {
            repeatX: Number(opts.timberRepeat) || 2,
            repeatY: Number(opts.timberRepeat) || 2,
            srgb: true,
            anisotropy: aniso
        });
    }

    let disposed = false;
    return {
        version: WEEK2_PBR_VERSION,
        graphicsMode: isEco ? 'eco' : 'standard',
        texSize,
        proceduralCanvasActive,
        cobblestoneMap,
        terrainMap,
        timberMap,
        dispose() {
            if (disposed) return;
            disposed = true;
            for (const tex of [cobblestoneMap, terrainMap, timberMap]) {
                if (tex && !tex.__fogDisposed && typeof tex.dispose === 'function') {
                    tex.__fogDisposed = true;
                    try { tex.dispose(); } catch (_e) {}
                }
            }
        }
    };
}

/**
 * v213 — Towering Illuminated PBR Coastal Lighthouse Landmark (Day 14 Co-Op Op 2)
 * Features carved stone plinth, banded masonry tower, railed lantern gallery,
 * glowing warm lantern room, and rotating dual volumetric golden beacon beams.
 */
export function buildCoastalLighthouseLandmark(THREE, pbrSet, opts = {}) {
    const T = THREE;
    const g = new T.Group();
    const m = (pbrSet && pbrSet.materials) || {};
    const stone = m.stoneMasonry || new T.MeshStandardMaterial({ color: 0xF1F5F9, roughness: 0.78 });
    const fortress = m.fortressStone || new T.MeshStandardMaterial({ color: 0x475569, roughness: 0.86 });
    const iron = m.ironTrim || new T.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.48, metalness: 0.55 });
    const stripeMat = new T.MeshStandardMaterial({ color: 0xDC2626, roughness: 0.68, metalness: 0.06 });
    const roofCapMat = new T.MeshStandardMaterial({ color: 0x0F766E, roughness: 0.45, metalness: 0.35 });
    const lanternMat = new T.MeshStandardMaterial({
        color: 0xFEF9C3,
        map: m.warmWindow ? m.warmWindow.map : undefined,
        emissive: 0xF59E0B,
        emissiveIntensity: 2.1,
        roughness: 0.18
    });
    const beamMat = new T.MeshStandardMaterial({
        color: 0xFEF08A,
        emissive: 0xF59E0B,
        emissiveIntensity: 1.85,
        transparent: true,
        opacity: 0.24,
        side: T.DoubleSide,
        depthWrite: false
    });

    const towerH = Number(opts.height) || 11.4;
    const baseRad = Number(opts.radius) || 2.35;

    // 1. Carved octagonal stone plinth & stepped doorway base
    const plinth = new T.Mesh(new T.CylinderGeometry(baseRad * 1.18, baseRad * 1.34, 1.45, 8), fortress);
    plinth.position.set(0, 0.72, 0);
    g.add(plinth);

    // 2. Banded lighthouse masonry shaft (whitewashed stone + crimson coastal bands)
    const segCount = 5;
    const segH = towerH / segCount;
    for (let i = 0; i < segCount; i += 1) {
        const rBot = baseRad * (1.06 - i * 0.075);
        const rTop = baseRad * (1.06 - (i + 1) * 0.075);
        const seg = new T.Mesh(
            new T.CylinderGeometry(rTop, rBot, segH + 0.04, 12),
            i % 2 === 1 ? stripeMat : stone
        );
        seg.position.set(0, 1.4 + (i + 0.5) * segH, 0);
        g.add(seg);
    }

    // 3. Recessed timber harbor door & vertical stairwell windows
    const door = new T.Mesh(new T.BoxGeometry(1.15, 2.0, 0.32), iron);
    door.position.set(0, 2.1, baseRad * 1.02);
    g.add(door);
    for (let w = 0; w < 3; w += 1) {
        const wy = 4.2 + w * 2.55;
        const win = new T.Mesh(new T.BoxGeometry(0.54, 0.85, 0.22), lanternMat);
        win.position.set(0, wy, baseRad * (0.94 - w * 0.09));
        g.add(win);
    }

    // 4. Railed Lantern Gallery Deck
    const galleryY = 1.4 + towerH;
    const galleryDeck = new T.Mesh(new T.CylinderGeometry(baseRad * 0.92, baseRad * 0.82, 0.45, 12), fortress);
    galleryDeck.position.set(0, galleryY, 0);
    const galleryRail = new T.Mesh(new T.TorusGeometry(baseRad * 0.88, 0.08, 6, 18), iron);
    galleryRail.rotation.x = Math.PI / 2;
    galleryRail.position.set(0, galleryY + 0.65, 0);
    g.add(galleryDeck, galleryRail);

    // 5. Glowing Glass Lantern Room, Iron Mullions & Copper Cupola Dome
    const lanternCore = new T.Mesh(new T.CylinderGeometry(baseRad * 0.62, baseRad * 0.64, 1.75, 10), lanternMat);
    lanternCore.position.set(0, galleryY + 1.05, 0);
    const cupolaRoof = new T.Mesh(new T.ConeGeometry(baseRad * 0.84, 1.65, 10), roofCapMat);
    cupolaRoof.position.set(0, galleryY + 2.65, 0);
    const finial = new T.Mesh(new T.CylinderGeometry(0.05, 0.1, 1.3, 6), iron);
    finial.position.set(0, galleryY + 3.9, 0);
    g.add(lanternCore, cupolaRoof, finial);

    // 6. Rotating Dual Volumetric Golden Beacon Beams
    const beamPivot = new T.Group();
    beamPivot.position.set(0, galleryY + 1.05, 0);
    const beamLen = Number(opts.beamLength) || 22.0;
    const beamGeo = new T.ConeGeometry(3.4, beamLen, 10, 1, true);
    const beamA = new T.Mesh(beamGeo, beamMat);
    beamA.rotation.z = Math.PI / 2;
    beamA.position.set(beamLen * 0.5 + 0.5, 0, 0);
    const beamB = new T.Mesh(beamGeo, beamMat);
    beamB.rotation.z = -Math.PI / 2;
    beamB.position.set(-(beamLen * 0.5 + 0.5), 0, 0);
    beamPivot.add(beamA, beamB);
    g.add(beamPivot);

    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    g.userData.architecturalType = 'coastal_lighthouse';

    let disposed = false;
    return {
        group: g,
        beamPivot,
        lanternCore,
        update(elapsedSec = 0) {
            if (disposed) return;
            const t = Number.isFinite(Number(elapsedSec)) ? Number(elapsedSec) : 0;
            beamPivot.rotation.y = t * 0.92;
            lanternMat.emissiveIntensity = 1.85 + Math.sin(t * 3.6) * 0.35;
        },
        dispose() {
            if (disposed) return;
            disposed = true;
            for (const mat of [stripeMat, roofCapMat, lanternMat, beamMat]) {
                if (mat && typeof mat.dispose === 'function') {
                    try { mat.dispose(); } catch (_e) {}
                }
            }
            if (beamGeo && typeof beamGeo.dispose === 'function') {
                try { beamGeo.dispose(); } catch (_e) {}
            }
        }
    };
}

/**
 * v214 — Sculpted PBR Coral-Stone Reef Archway (Week 3 Day 20 Tidepool Arches)
 * Multi-part carved stone piers, coral-accented keystone arch, and lantern sconces.
 */
export function buildCoralStoneArchway(THREE, pbrSet, opts = {}) {
    const T = THREE;
    const g = new T.Group();
    const m = (pbrSet && pbrSet.materials) || {};
    const stone = m.stoneMasonry || new T.MeshStandardMaterial({ color: 0xCBD5E1, roughness: 0.82 });
    const mossy = m.mossyStone || new T.MeshStandardMaterial({ color: 0x5EEAD4, roughness: 0.8 });
    const coralMat = new T.MeshStandardMaterial({
        color: Number(opts.coralHex) || 0xFB7185,
        emissive: Number(opts.coralEmissive) || 0xBE123C,
        emissiveIntensity: 0.28,
        roughness: 0.62
    });
    const glowMat = new T.MeshStandardMaterial({
        color: 0xFEF08A,
        emissive: 0xF59E0B,
        emissiveIntensity: 1.45,
        roughness: 0.22
    });

    const span = Number(opts.span) || 6.4;
    const height = Number(opts.height) || 4.8;
    const halfSpan = span * 0.5;

    for (const side of [-1, 1]) {
        const plinth = new T.Mesh(new T.BoxGeometry(1.55, 0.85, 1.55), mossy);
        plinth.position.set(side * halfSpan, 0.42, 0);
        const pier = new T.Mesh(new T.BoxGeometry(1.15, height * 0.68, 1.15), stone);
        pier.position.set(side * halfSpan, height * 0.34 + 0.6, 0);
        const cap = new T.Mesh(new T.BoxGeometry(1.42, 0.38, 1.42), coralMat);
        cap.position.set(side * halfSpan, height * 0.68 + 0.72, 0);
        const sconce = new T.Mesh(new T.SphereGeometry(0.24, 8, 6), glowMat);
        sconce.position.set(side * (halfSpan - 0.65), height * 0.52, 0.55);
        g.add(plinth, pier, cap, sconce);
    }

    const archRing = new T.Mesh(new T.TorusGeometry(halfSpan, 0.46, 8, 20, Math.PI), coralMat);
    archRing.position.set(0, height * 0.68 + 0.7, 0);
    const keystone = new T.Mesh(new T.OctahedronGeometry(0.62, 0), glowMat);
    keystone.position.set(0, height * 0.68 + halfSpan + 0.75, 0);
    g.add(archRing, keystone);

    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    if (opts.rotationY) g.rotation.y = Number(opts.rotationY) || 0;
    g.userData.architecturalType = 'coral_stone_arch';
    return g;
}

/**
 * v214 — Illuminated Lagoon Bell-Sanctuary & Reef Citadel Landmark (Day 21 Co-Op Op 3)
 * Reusable procedural PBR architectural centerpiece with stepped reef-masonry plinth,
 * arched colonnade gallery, swaying golden sanctuary bell, turquoise copper cupola,
 * and pulsing beacon halo. Supports 'standard' & 'eco' modes + headless Node VM fallback.
 */
export function buildLagoonBellSanctuaryLandmark(THREE, pbrSet, opts = {}) {
    const T = THREE;
    const g = new T.Group();
    const isEco = String(opts.graphicsMode || 'standard') === 'eco';
    const m = (pbrSet && pbrSet.materials) || {};
    const stone = m.stoneMasonry || new T.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.78 });
    const fortress = m.fortressStone || new T.MeshStandardMaterial({ color: 0x334155, roughness: 0.86 });
    const mossy = m.mossyStone || new T.MeshStandardMaterial({ color: 0x5EEAD4, roughness: 0.8 });
    const reefTrimMat = new T.MeshStandardMaterial({ color: 0x0D9488, roughness: 0.54, metalness: 0.24 });
    const bellGoldMat = new T.MeshStandardMaterial({
        color: 0xFDE047,
        emissive: 0xD97706,
        emissiveIntensity: 0.72,
        roughness: 0.3,
        metalness: 0.72
    });
    const lanternMat = new T.MeshStandardMaterial({
        color: 0xFEF9C3,
        map: m.warmWindow ? m.warmWindow.map : undefined,
        emissive: 0xF59E0B,
        emissiveIntensity: 1.9,
        roughness: 0.2
    });
    const haloMat = new T.MeshStandardMaterial({
        color: 0xFEF08A,
        emissive: 0xF59E0B,
        emissiveIntensity: 1.75,
        transparent: true,
        opacity: 0.78,
        side: T.DoubleSide
    });

    const baseRad = Number(opts.radius) || 3.2;
    const towerH = Number(opts.height) || 8.4;

    // 1. Stepped octagonal reef-masonry citadel plinth
    const plinthLow = new T.Mesh(new T.CylinderGeometry(baseRad * 1.24, baseRad * 1.38, 1.0, 8), fortress);
    plinthLow.position.set(0, 0.5, 0);
    const plinthTop = new T.Mesh(new T.CylinderGeometry(baseRad * 1.05, baseRad * 1.18, 0.85, 8), mossy);
    plinthTop.position.set(0, 1.4, 0);
    g.add(plinthLow, plinthTop);

    // 2. Arched Sanctuary Colonnade & Warm-Lit Nave Core
    const nave = new T.Mesh(new T.CylinderGeometry(baseRad * 0.66, baseRad * 0.74, towerH * 0.48, 8), stone);
    nave.position.set(0, 1.82 + towerH * 0.24, 0);
    g.add(nave);

    const pillarCount = isEco ? 4 : 6;
    for (let i = 0; i < pillarCount; i += 1) {
        const ang = (i / pillarCount) * Math.PI * 2;
        const px = Math.cos(ang) * (baseRad * 0.92);
        const pz = Math.sin(ang) * (baseRad * 0.92);
        const col = new T.Mesh(new T.CylinderGeometry(0.24, 0.28, towerH * 0.48, 6), stone);
        col.position.set(px, 1.82 + towerH * 0.24, pz);
        g.add(col);
        const win = new T.Mesh(new T.BoxGeometry(0.55, 1.15, 0.22), lanternMat);
        win.position.set(Math.cos(ang + Math.PI / pillarCount) * (baseRad * 0.72), 1.82 + towerH * 0.24, Math.sin(ang + Math.PI / pillarCount) * (baseRad * 0.72));
        win.rotation.y = -(ang + Math.PI / pillarCount) + Math.PI * 0.5;
        g.add(win);
    }

    // 3. Open Belfry Deck & Swaying Golden Sanctuary Bell
    const belfryY = 1.82 + towerH * 0.48;
    const belfryDeck = new T.Mesh(new T.CylinderGeometry(baseRad * 0.98, baseRad * 0.92, 0.46, 8), reefTrimMat);
    belfryDeck.position.set(0, belfryY + 0.2, 0);
    g.add(belfryDeck);

    const belfryH = towerH * 0.36;
    for (let i = 0; i < 4; i += 1) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        const post = new T.Mesh(new T.CylinderGeometry(0.18, 0.22, belfryH, 6), stone);
        post.position.set(Math.cos(ang) * (baseRad * 0.68), belfryY + 0.42 + belfryH * 0.5, Math.sin(ang) * (baseRad * 0.68));
        g.add(post);
    }

    const bellPivot = new T.Group();
    bellPivot.position.set(0, belfryY + 0.42 + belfryH * 0.85, 0);
    const bellGeo = new T.ConeGeometry(0.86, 1.42, 10);
    const bellBody = new T.Mesh(bellGeo, bellGoldMat);
    bellBody.position.set(0, -0.78, 0);
    const bellClapper = new T.Mesh(new T.SphereGeometry(0.24, 8, 6), lanternMat);
    bellClapper.position.set(0, -1.52, 0);
    bellPivot.add(bellBody, bellClapper);
    g.add(bellPivot);

    // 4. Turquoise-Copper Cupola Dome, Finial & Pulsing Sanctuary Beacon Halo
    const roofY = belfryY + 0.42 + belfryH;
    const cupola = new T.Mesh(new T.ConeGeometry(baseRad * 0.94, 2.35, 8), reefTrimMat);
    cupola.position.set(0, roofY + 1.15, 0);
    const spire = new T.Mesh(new T.CylinderGeometry(0.06, 0.14, 1.85, 6), bellGoldMat);
    spire.position.set(0, roofY + 2.95, 0);
    const haloGeo = new T.TorusGeometry(baseRad * 0.72, 0.14, 8, isEco ? 14 : 24);
    const beaconHalo = new T.Mesh(haloGeo, haloMat);
    beaconHalo.rotation.x = Math.PI * 0.5;
    beaconHalo.position.set(0, roofY + 2.55, 0);
    g.add(cupola, spire, beaconHalo);

    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    g.userData.architecturalType = 'lagoon_bell_sanctuary';

    let disposed = false;
    return {
        version: WEEK3_PBR_VERSION,
        graphicsMode: isEco ? 'eco' : 'standard',
        group: g,
        bellPivot,
        beaconHalo,
        update(elapsedSec = 0) {
            if (disposed) return;
            const t = Number.isFinite(Number(elapsedSec)) ? Number(elapsedSec) : 0;
            bellPivot.rotation.z = Math.sin(t * 1.85) * 0.18;
            beaconHalo.rotation.z = t * 0.75;
            lanternMat.emissiveIntensity = 1.7 + Math.sin(t * 3.2) * 0.35;
            haloMat.emissiveIntensity = 1.55 + Math.cos(t * 2.8) * 0.35;
        },
        dispose() {
            if (disposed) return;
            disposed = true;
            for (const mat of [reefTrimMat, bellGoldMat, lanternMat, haloMat]) {
                if (mat && typeof mat.dispose === 'function') {
                    try { mat.dispose(); } catch (_e) {}
                }
            }
            for (const geo of [bellGeo, haloGeo]) {
                if (geo && typeof geo.dispose === 'function') {
                    try { geo.dispose(); } catch (_e) {}
                }
            }
        }
    };
}

/**
 * v215 — Elevated Stilt Bamboo & Nipa-Thatch Coastal Pavilion.
 * Features bamboo stilts, woven timber floor deck, woven bamboo railings,
 * pitched nipa-thatch roof with ridge beam, and a warm hanging coastal lantern.
 */
export function buildBambooNipaPavilion(THREE, pbrSet, opts = {}) {
    const T = THREE;
    const g = new T.Group();
    const m = (pbrSet && pbrSet.materials) || {};
    const timber = m.weatheredTimber || new T.MeshStandardMaterial({ color: 0x8B5A2B, roughness: 0.84 });
    const bambooMat = new T.MeshStandardMaterial({ color: 0xC8A96A, roughness: 0.76, metalness: 0.04 });
    const thatchMat = new T.MeshStandardMaterial({ color: 0xA67C46, roughness: 0.94, flatShading: true });
    const thatchDarkMat = new T.MeshStandardMaterial({ color: 0x7A562C, roughness: 0.95, flatShading: true });
    const lanternMat = new T.MeshStandardMaterial({
        color: 0xFEF9C3,
        emissive: 0xF59E0B,
        emissiveIntensity: 1.75,
        roughness: 0.22
    });

    const w = Number(opts.width) || 3.8;
    const d = Number(opts.depth) || 3.4;
    const stiltH = Number(opts.stiltHeight) || 0.85;
    const postH = Number(opts.postHeight) || 2.35;
    const scale = Number.isFinite(Number(opts.scale)) ? Number(opts.scale) : 1.0;

    // 1. Four bamboo stilts & elevated woven floor deck
    const stiltGeo = new T.CylinderGeometry(0.11, 0.13, stiltH + 0.4, 6);
    const postGeo = new T.CylinderGeometry(0.09, 0.11, postH, 6);
    for (const sx of [-w * 0.42, w * 0.42]) {
        for (const sz of [-d * 0.42, d * 0.42]) {
            const stilt = new T.Mesh(stiltGeo, bambooMat);
            stilt.position.set(sx, stiltH * 0.5 - 0.1, sz);
            const post = new T.Mesh(postGeo, bambooMat);
            post.position.set(sx, stiltH + postH * 0.5, sz);
            g.add(stilt, post);
        }
    }
    const deck = new T.Mesh(new T.BoxGeometry(w, 0.22, d), timber);
    deck.position.set(0, stiltH, 0);
    g.add(deck);

    // 2. Woven bamboo railings on three sides (open front entry) + wooden entry step
    const railBack = new T.Mesh(new T.BoxGeometry(w * 0.86, 0.55, 0.12), bambooMat);
    railBack.position.set(0, stiltH + 0.42, -d * 0.42);
    const railL = new T.Mesh(new T.BoxGeometry(0.12, 0.55, d * 0.86), bambooMat);
    railL.position.set(-w * 0.42, stiltH + 0.42, 0);
    const railR = new T.Mesh(new T.BoxGeometry(0.12, 0.55, d * 0.86), bambooMat);
    railR.position.set(w * 0.42, stiltH + 0.42, 0);
    const entryStep = new T.Mesh(new T.BoxGeometry(1.35, 0.18, 0.52), timber);
    entryStep.position.set(0, stiltH * 0.48, d * 0.58);
    g.add(railBack, railL, railR, entryStep);

    // 3. Steep pitched woven nipa-thatch roof with wide overhanging eaves & bamboo ridge beam
    const roofBaseY = stiltH + postH;
    const roofCone = new T.Mesh(new T.ConeGeometry(Math.max(w, d) * 0.82, 2.05, 4), thatchMat);
    roofCone.rotation.y = Math.PI / 4;
    roofCone.scale.set(1.06, 1.0, d / Math.max(1, w) * 1.06);
    roofCone.position.set(0, roofBaseY + 0.92, 0);
    const eaveTrim = new T.Mesh(new T.BoxGeometry(w * 1.18, 0.16, d * 1.18), thatchDarkMat);
    eaveTrim.position.set(0, roofBaseY - 0.04, 0);
    const ridgeCap = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, w * 0.62, 6), bambooMat);
    ridgeCap.rotation.z = Math.PI / 2;
    ridgeCap.position.set(0, roofBaseY + 1.92, 0);
    g.add(roofCone, eaveTrim, ridgeCap);

    // 4. Warm hanging coastal lantern centered under the nipa eaves
    const cord = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 0.48, 5), thatchDarkMat);
    cord.position.set(0, roofBaseY - 0.28, d * 0.16);
    const lanternGlobe = new T.Mesh(new T.OctahedronGeometry(0.24, 0), lanternMat);
    lanternGlobe.position.set(0, roofBaseY - 0.58, d * 0.16);
    g.add(cord, lanternGlobe);

    g.scale.set(scale, scale, scale);
    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    if (opts.rotationY) g.rotation.y = Number(opts.rotationY) || 0;
    g.userData.architecturalType = 'bamboo_nipa_pavilion';
    return g;
}

/**
 * v215 — Festive Filipino Coastal Fiesta Bunting Line (pennant banners strung in a gentle catenary arc).
 * Supports explicit start/end points or centered span/height options.
 */
export function buildFiestaBuntingLine(THREE, pbrSet, opts = {}) {
    const T = THREE;
    const g = new T.Group();
    const isEco = String(opts.graphicsMode || 'standard') === 'eco';
    const bambooMat = new T.MeshStandardMaterial({ color: 0xB89352, roughness: 0.78 });
    const cordMat = new T.MeshStandardMaterial({ color: 0xFEF3C7, roughness: 0.7 });
    const palette = [0xF59E0B, 0x0EA5E9, 0xF43F5E, 0x14B8A6, 0xFACC15];
    const flagMats = palette.map((hex) => new T.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.24,
        roughness: 0.55,
        side: T.DoubleSide
    }));

    const span = Number(opts.span) || 9.0;
    const postH = Number(opts.postHeight) || 3.6;
    const sag = Number(opts.sag) || 0.85;
    const flagCount = isEco ? Math.min(8, Number(opts.flagCount) || 8) : (Number(opts.flagCount) || 12);

    // Flanking bamboo poles
    const postGeo = new T.CylinderGeometry(0.08, 0.11, postH, 6);
    const postL = new T.Mesh(postGeo, bambooMat);
    postL.position.set(-span * 0.5, postH * 0.5, 0);
    const postR = new T.Mesh(postGeo, bambooMat);
    postR.position.set(span * 0.5, postH * 0.5, 0);
    g.add(postL, postR);

    // Pennant triangles & segmented catenary line
    const flagGeo = new T.ConeGeometry(0.28, 0.54, 3);
    const segLen = span / Math.max(2, flagCount);
    const cordGeo = new T.BoxGeometry(segLen * 1.04, 0.04, 0.04);
    for (let i = 0; i < flagCount; i += 1) {
        const frac = (i + 0.5) / flagCount;
        const fx = -span * 0.5 + frac * span;
        const drop = Math.sin(frac * Math.PI) * sag;
        const fy = postH - 0.15 - drop;

        const cordSeg = new T.Mesh(cordGeo, cordMat);
        cordSeg.position.set(fx, fy + 0.04, 0);
        const slope = -Math.cos(frac * Math.PI) * sag * (Math.PI / Math.max(1, span));
        cordSeg.rotation.z = slope;
        g.add(cordSeg);

        const pennant = new T.Mesh(flagGeo, flagMats[i % flagMats.length]);
        pennant.rotation.x = Math.PI;
        pennant.scale.set(1.0, 1.0, 0.22);
        pennant.position.set(fx, fy - 0.24, 0);
        g.add(pennant);
    }

    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    if (opts.rotationY) g.rotation.y = Number(opts.rotationY) || 0;
    g.userData.architecturalType = 'fiesta_bunting_line';
    return g;
}

/**
 * v215 — Glowing Multi-Point Capiz Star-Lantern mounted on a bamboo/stone post.
 * Returns a leak-free handle `{ group, starCore, haloRing, update(elapsedSec), dispose() }`.
 */
export function buildCapizStarLantern(THREE, pbrSet, opts = {}) {
    const T = THREE;
    const g = new T.Group();
    const m = (pbrSet && pbrSet.materials) || {};
    const postMat = (opts.stonePost && m.stoneMasonry)
        || new T.MeshStandardMaterial({ color: 0xB89352, roughness: 0.8 });
    const goldFrameMat = new T.MeshStandardMaterial({ color: 0xF59E0B, emissive: 0xB45309, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.4 });
    const starMat = new T.MeshStandardMaterial({
        color: 0xFEF9C3,
        emissive: Number(opts.glowHex) || 0xF59E0B,
        emissiveIntensity: 1.85,
        roughness: 0.18
    });
    const accentMat = new T.MeshStandardMaterial({
        color: Number(opts.accentHex) || 0x38BDF8,
        emissive: Number(opts.accentHex) || 0x0284C7,
        emissiveIntensity: 0.95,
        roughness: 0.25
    });

    const postH = Number(opts.postHeight) || 3.1;
    const starScale = Number(opts.starScale) || 1.0;

    if (opts.withPost !== false) {
        const plinth = new T.Mesh(new T.CylinderGeometry(0.24, 0.32, 0.42, 6), postMat);
        plinth.position.set(0, 0.21, 0);
        const pole = new T.Mesh(new T.CylinderGeometry(0.08, 0.11, postH, 6), postMat);
        pole.position.set(0, postH * 0.5, 0);
        g.add(plinth, pole);
    }

    const starGroup = new T.Group();
    starGroup.position.set(0, opts.withPost === false ? 0 : postH + 0.55 * starScale, 0);

    // Outer circular capiz halo frame
    const haloGeo = new T.TorusGeometry(0.68 * starScale, 0.06 * starScale, 6, 20);
    const haloRing = new T.Mesh(haloGeo, goldFrameMat);
    starGroup.add(haloRing);

    // Warm translucent glowing capiz core
    const coreGeo = new T.OctahedronGeometry(0.32 * starScale, 0);
    const starCore = new T.Mesh(coreGeo, starMat);
    starCore.scale.set(1.0, 1.0, 0.45);
    starGroup.add(starCore);

    // 5 Radiating star points
    const rayGeo = new T.ConeGeometry(0.16 * starScale, 0.52 * starScale, 4);
    for (let i = 0; i < 5; i += 1) {
        const ang = (i / 5) * Math.PI * 2 + Math.PI * 0.5;
        const ray = new T.Mesh(rayGeo, i % 2 === 0 ? starMat : accentMat);
        ray.position.set(Math.cos(ang) * 0.42 * starScale, Math.sin(ang) * 0.42 * starScale, 0);
        ray.rotation.z = ang - Math.PI * 0.5;
        starGroup.add(ray);
    }

    // Twin festive hanging tail streamers beneath the star rim
    const tailGeo = new T.BoxGeometry(0.11 * starScale, 0.56 * starScale, 0.04 * starScale);
    const tailL = new T.Mesh(tailGeo, accentMat);
    tailL.position.set(-0.22 * starScale, -0.82 * starScale, 0);
    tailL.rotation.z = 0.16;
    const tailR = new T.Mesh(tailGeo, accentMat);
    tailR.position.set(0.22 * starScale, -0.82 * starScale, 0);
    tailR.rotation.z = -0.16;
    starGroup.add(tailL, tailR);

    g.add(starGroup);
    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    if (opts.rotationY) g.rotation.y = Number(opts.rotationY) || 0;
    g.userData.architecturalType = 'capiz_star_lantern';

    let disposed = false;
    return {
        version: WEEK4_PBR_VERSION,
        group: g,
        starGroup,
        starCore,
        haloRing,
        update(elapsedSec = 0) {
            if (disposed) return;
            const t = Number.isFinite(Number(elapsedSec)) ? Number(elapsedSec) : 0;
            starGroup.rotation.y = Math.sin(t * 0.9 + (opts.x || 0) * 0.3) * 0.22;
            starMat.emissiveIntensity = 1.65 + Math.sin(t * 3.1 + (opts.z || 0) * 0.25) * 0.32;
        },
        dispose() {
            if (disposed) return;
            disposed = true;
            for (const mat of [goldFrameMat, starMat, accentMat]) {
                if (mat && !mat.__fogDisposed && typeof mat.dispose === 'function') {
                    mat.__fogDisposed = true;
                    try { mat.dispose(); } catch (_e) {}
                }
            }
            for (const geo of [haloGeo, coreGeo, rayGeo, tailGeo]) {
                if (geo && !geo.__fogDisposed && typeof geo.dispose === 'function') {
                    geo.__fogDisposed = true;
                    try { geo.dispose(); } catch (_e) {}
                }
            }
        }
    };
}

/**
 * v215 — Monumental Day 30 Grand Finale Filipino Coastal Heritage Coral-Stone Sanctuary
 * & Bell-Tower Terrace framed by twin Capiz Star-Lantern arches, fiesta pennants,
 * swaying golden belfry bell, glowing sunrise halo, and warm courtyard braziers.
 */
export function buildSunspireGrandSanctuary(THREE, pbrSet, opts = {}) {
    const T = THREE;
    const g = new T.Group();
    const isEco = String(opts.graphicsMode || 'standard') === 'eco';
    const m = (pbrSet && pbrSet.materials) || {};
    const stone = m.stoneMasonry || new T.MeshStandardMaterial({ color: 0xE7DFD3, roughness: 0.78 });
    const coralStoneMat = new T.MeshStandardMaterial({ color: 0xDFCBB2, roughness: 0.84 });
    const terraRoofMat = new T.MeshStandardMaterial({ color: 0xC2410C, roughness: 0.72, metalness: 0.08 });
    const tealTrimMat = new T.MeshStandardMaterial({ color: 0x0D9488, roughness: 0.52, metalness: 0.22 });
    const goldMat = new T.MeshStandardMaterial({
        color: 0xFDE047,
        emissive: 0xD97706,
        emissiveIntensity: 0.85,
        roughness: 0.28,
        metalness: 0.65
    });
    const capizWinMat = new T.MeshStandardMaterial({
        color: 0xFEF9C3,
        map: m.warmWindow ? m.warmWindow.map : undefined,
        emissive: 0xF59E0B,
        emissiveIntensity: 1.95,
        roughness: 0.18
    });
    const sunriseHaloMat = new T.MeshStandardMaterial({
        color: 0xFEF08A,
        emissive: 0xF59E0B,
        emissiveIntensity: 1.85,
        transparent: true,
        opacity: 0.84,
        side: T.DoubleSide
    });

    // 1. Wide stepped heritage coral-stone courtyard plinth
    const stepBase = new T.Mesh(new T.BoxGeometry(13.6, 0.75, 9.4), coralStoneMat);
    stepBase.position.set(0, 0.37, 0);
    const stepUpper = new T.Mesh(new T.BoxGeometry(11.4, 0.65, 7.6), stone);
    stepUpper.position.set(0, 1.05, -0.2);
    g.add(stepBase, stepUpper);

    // 2. Coral-stone sanctuary nave with carved buttresses & arched warm capiz windows
    const nave = new T.Mesh(new T.BoxGeometry(8.6, 4.4, 5.6), coralStoneMat);
    nave.position.set(0, 3.55, -0.6);
    const pediment = new T.Mesh(new T.ConeGeometry(5.6, 2.35, 4), terraRoofMat);
    pediment.rotation.y = Math.PI / 4;
    pediment.scale.set(1.12, 1.0, 0.78);
    pediment.position.set(0, 6.85, -0.6);
    g.add(nave, pediment);

    for (const bx of [-4.45, -1.7, 1.7, 4.45]) {
        const buttress = new T.Mesh(new T.BoxGeometry(0.68, 4.75, 0.95), stone);
        buttress.position.set(bx, 3.65, 2.25);
        g.add(buttress);
    }

    // Grand arched heritage doorway + glowing capiz rose window & flanking tall windows
    const archDoor = new T.Mesh(new T.BoxGeometry(2.1, 2.65, 0.25), capizWinMat);
    archDoor.position.set(0, 2.68, 2.24);
    const roseWin = new T.Mesh(new T.CircleGeometry(0.95, 16), capizWinMat);
    roseWin.position.set(0, 4.82, 2.26);
    const winL = new T.Mesh(new T.BoxGeometry(0.95, 1.85, 0.22), capizWinMat);
    winL.position.set(-3.05, 3.55, 2.25);
    const winR = new T.Mesh(new T.BoxGeometry(0.95, 1.85, 0.22), capizWinMat);
    winR.position.set(3.05, 3.55, 2.25);
    g.add(archDoor, roseWin, winL, winR);

    // 3. Central Heritage Octagonal Bell-Tower, Swaying Golden Bell & Sunrise Spire Halo
    const towerShaft = new T.Mesh(new T.CylinderGeometry(1.72, 2.05, 4.8, 8), coralStoneMat);
    towerShaft.position.set(0, 8.8, -0.6);
    const belfryDeck = new T.Mesh(new T.CylinderGeometry(2.15, 1.92, 0.48, 8), tealTrimMat);
    belfryDeck.position.set(0, 11.35, -0.6);
    g.add(towerShaft, belfryDeck);

    for (let i = 0; i < 4; i += 1) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        const post = new T.Mesh(new T.CylinderGeometry(0.18, 0.22, 2.6, 6), stone);
        post.position.set(Math.cos(ang) * 1.45, 12.85, -0.6 + Math.sin(ang) * 1.45);
        g.add(post);
    }

    const bellPivot = new T.Group();
    bellPivot.position.set(0, 13.85, -0.6);
    const bellGeo = new T.ConeGeometry(0.76, 1.32, 10);
    const bellMesh = new T.Mesh(bellGeo, goldMat);
    bellMesh.position.set(0, -0.72, 0);
    const clapper = new T.Mesh(new T.SphereGeometry(0.22, 8, 6), capizWinMat);
    clapper.position.set(0, -1.42, 0);
    bellPivot.add(bellMesh, clapper);
    g.add(bellPivot);

    const belfryRoof = new T.Mesh(new T.ConeGeometry(2.35, 2.4, 8), terraRoofMat);
    belfryRoof.position.set(0, 15.25, -0.6);
    const finialSpire = new T.Mesh(new T.CylinderGeometry(0.08, 0.18, 2.2, 6), goldMat);
    finialSpire.position.set(0, 17.2, -0.6);
    const haloGeo = new T.TorusGeometry(2.15, 0.16, 8, isEco ? 14 : 24);
    const beaconHalo = new T.Mesh(haloGeo, sunriseHaloMat);
    beaconHalo.position.set(0, 16.9, -0.6);
    g.add(belfryRoof, finialSpire, beaconHalo);

    // 4. Twin Flanking Capiz Star-Lantern Welcome Arches
    const starHandles = [];
    for (const side of [-1, 1]) {
        const star = buildCapizStarLantern(T, pbrSet, {
            x: side * 5.6,
            y: 0.72,
            z: 3.6,
            postHeight: 3.6,
            starScale: 1.15,
            stonePost: true,
            accentHex: side < 0 ? 0x38BDF8 : 0xF43F5E
        });
        g.add(star.group);
        starHandles.push(star);
    }

    // 5. Overhead Fiesta Bunting Span framing the Sanctuary Courtyard
    const bunting = buildFiestaBuntingLine(T, pbrSet, {
        x: 0,
        y: 0.72,
        z: 4.1,
        span: 11.2,
        postHeight: 3.85,
        sag: 0.95,
        graphicsMode: isEco ? 'eco' : 'standard'
    });
    g.add(bunting);

    // 6. Warm Courtyard Braziers flanking the sanctuary steps
    const brazierSpots = [[-3.8, 0.75, 4.0], [3.8, 0.75, 4.0]];
    const braziers = [];
    for (let i = 0; i < brazierSpots.length; i += 1) {
        const [bx, by, bz] = brazierSpots[i];
        const br = createTorchBrazier(T, pbrSet, { x: bx, y: by, z: bz, withLight: false, phase: i * 1.5 });
        g.add(br.group);
        braziers.push(br);
    }

    g.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    if (opts.rotationY) g.rotation.y = Number(opts.rotationY) || 0;
    g.userData.architecturalType = 'sunspire_grand_sanctuary';

    let disposed = false;
    return {
        version: WEEK4_PBR_VERSION,
        graphicsMode: isEco ? 'eco' : 'standard',
        group: g,
        bellPivot,
        beaconHalo,
        starHandles,
        braziers,
        update(elapsedSec = 0) {
            if (disposed) return;
            const t = Number.isFinite(Number(elapsedSec)) ? Number(elapsedSec) : 0;
            bellPivot.rotation.z = Math.sin(t * 1.75) * 0.2;
            beaconHalo.rotation.z = t * 0.85;
            capizWinMat.emissiveIntensity = 1.75 + Math.sin(t * 2.9) * 0.35;
            sunriseHaloMat.emissiveIntensity = 1.65 + Math.cos(t * 2.5) * 0.35;
            for (let i = 0; i < starHandles.length; i += 1) {
                starHandles[i].update(t);
            }
            for (let i = 0; i < braziers.length; i += 1) {
                const br = braziers[i];
                const fl = Math.sin(t * 7.6 + br.phase) * 0.14;
                br.flameOuter.scale.set(1 + fl * 0.4, 1 + fl, 1 + fl * 0.4);
                br.flameCore.scale.set(1 - fl * 0.2, 1 + fl * 0.8, 1 - fl * 0.2);
            }
        },
        dispose() {
            if (disposed) return;
            disposed = true;
            for (let i = 0; i < starHandles.length; i += 1) {
                starHandles[i].dispose();
            }
            starHandles.length = 0;
            braziers.length = 0;
            for (const mat of [coralStoneMat, terraRoofMat, tealTrimMat, goldMat, capizWinMat, sunriseHaloMat]) {
                if (mat && typeof mat.dispose === 'function') {
                    try { mat.dispose(); } catch (_e) {}
                }
            }
            for (const geo of [bellGeo, haloGeo]) {
                if (geo && typeof geo.dispose === 'function') {
                    try { geo.dispose(); } catch (_e) {}
                }
            }
        }
    };
}

/**
 * v216 — 30 Unique Interactive Filipino/Coastal Archipelago Build Projects (Days 1–30).
 * 100% International English (zero Taglish), zero duplicate projectKeys or titles.
 */
export const DAWNBREAK_BUILD_PROJECTS = Object.freeze([
    // Week 1 — Harbor Port & Sea Channel
    Object.freeze({ day: 1, week: 1, projectKey: 'nipa_welcome_hut', projectTitle: 'Nipa Welcome Hut', archetype: 'stilt_hut', baseHex: 0xC8A96A, wallHex: 0xB89352, roofHex: 0xA67C46, accentHex: 0xF59E0B, glowHex: 0xFEF08A }),
    Object.freeze({ day: 2, week: 1, projectKey: 'bamboo_footbridge', projectTitle: 'Bamboo Harbor Footbridge', archetype: 'arch_bridge', baseHex: 0x8B5A2B, wallHex: 0xD4B475, roofHex: 0xA67C46, accentHex: 0x0EA5E9, glowHex: 0x7DD3FC }),
    Object.freeze({ day: 3, week: 1, projectKey: 'cargo_derrick_tower', projectTitle: 'Cargo Derrick Timber Tower', archetype: 'derrick_tower', baseHex: 0x475569, wallHex: 0x7C431C, roofHex: 0x9A3412, accentHex: 0xF59E0B, glowHex: 0xFDE047 }),
    Object.freeze({ day: 4, week: 1, projectKey: 'star_lantern_watchpost', projectTitle: 'Capiz Star-Lantern Watchpost', archetype: 'watchpost', baseHex: 0x64748B, wallHex: 0xCBD5E1, roofHex: 0x0F766E, accentHex: 0x38BDF8, glowHex: 0xFEF9C3 }),
    Object.freeze({ day: 5, week: 1, projectKey: 'coral_stepped_monument', projectTitle: 'Coral-Stone Stepped Monument', archetype: 'stepped_monument', baseHex: 0xDFCBB2, wallHex: 0xB8C5D6, roofHex: 0x5EEAD4, accentHex: 0xF59E0B, glowHex: 0xFEF08A }),
    Object.freeze({ day: 6, week: 1, projectKey: 'outrigger_boat_shed', projectTitle: 'Outrigger Boat-Builder Shed', archetype: 'boat_shed', baseHex: 0x92400E, wallHex: 0xC8A96A, roofHex: 0xB08448, accentHex: 0x0284C7, glowHex: 0xBAE6FD }),
    Object.freeze({ day: 7, week: 1, projectKey: 'channel_beacon_tower', projectTitle: 'Channel Reef Beacon Tower', archetype: 'beacon_tower', baseHex: 0x475569, wallHex: 0xE2E8F0, roofHex: 0xDC2626, accentHex: 0xFACC15, glowHex: 0xFEF9C3 }),
    // Week 2 — Highland Ridge & Open Sea
    Object.freeze({ day: 8, week: 2, projectKey: 'quarry_stone_arch', projectTitle: 'Highland Quarry Stone Arch', archetype: 'triumph_arch', baseHex: 0x64748B, wallHex: 0xCBD5E1, roofHex: 0x475569, accentHex: 0xF59E0B, glowHex: 0xFDE047 }),
    Object.freeze({ day: 9, week: 2, projectKey: 'windbreak_bell_shelter', projectTitle: 'Ridge Windbreak Bell-Shelter', archetype: 'bell_shelter', baseHex: 0x475569, wallHex: 0x78350F, roofHex: 0x9A3412, accentHex: 0xF59E0B, glowHex: 0xFEF08A }),
    Object.freeze({ day: 10, week: 2, projectKey: 'waterfall_viewing_deck', projectTitle: 'Waterfall Bamboo Viewing Deck', archetype: 'viewing_deck', baseHex: 0x94A3B8, wallHex: 0xC8A96A, roofHex: 0x0D9488, accentHex: 0x38BDF8, glowHex: 0xA5F3FC }),
    Object.freeze({ day: 11, week: 2, projectKey: 'floating_waystation', projectTitle: 'Floating Outrigger Waystation', archetype: 'floating_station', baseHex: 0x0369A1, wallHex: 0xD4B475, roofHex: 0xB08448, accentHex: 0xFACC15, glowHex: 0xFEF9C3 }),
    Object.freeze({ day: 12, week: 2, projectKey: 'sea_arch_buoy_tower', projectTitle: 'Sea-Arch Lantern Buoy Tower', archetype: 'buoy_tower', baseHex: 0x334155, wallHex: 0x64748B, roofHex: 0xD97706, accentHex: 0x38BDF8, glowHex: 0xE0F2FE }),
    Object.freeze({ day: 13, week: 2, projectKey: 'supply_barge_pier', projectTitle: 'Supply Barge Crane Pier', archetype: 'crane_pier', baseHex: 0x854D27, wallHex: 0x1E293B, roofHex: 0xEA580C, accentHex: 0xF59E0B, glowHex: 0xFDE047 }),
    Object.freeze({ day: 14, week: 2, projectKey: 'twin_lantern_lighthouse', projectTitle: 'Twin-Lantern Lighthouse Gallery', archetype: 'twin_lighthouse', baseHex: 0x475569, wallHex: 0xF1F5F9, roofHex: 0x0F766E, accentHex: 0xFDE047, glowHex: 0xFEF9C3 }),
    // Week 3 — Misty Ruins & Coral Lagoon
    Object.freeze({ day: 15, week: 3, projectKey: 'heritage_watchtower', projectTitle: 'Heritage Courtyard Watchtower', archetype: 'courtyard_tower', baseHex: 0x64748B, wallHex: 0x94A3B8, roofHex: 0xC2410C, accentHex: 0xF59E0B, glowHex: 0xFEF08A }),
    Object.freeze({ day: 16, week: 3, projectKey: 'chasm_suspension_gate', projectTitle: 'Timber Chasm Suspension Gate', archetype: 'suspension_gate', baseHex: 0x5C3317, wallHex: 0x8B5A2B, roofHex: 0xD97706, accentHex: 0x38BDF8, glowHex: 0xBAE6FD }),
    Object.freeze({ day: 17, week: 3, projectKey: 'aqueduct_stone_gate', projectTitle: 'Terraced Aqueduct Stone Gate', archetype: 'aqueduct_gate', baseHex: 0x94A3B8, wallHex: 0xB8C5D6, roofHex: 0x0D9488, accentHex: 0x38BDF8, glowHex: 0xA5F3FC }),
    Object.freeze({ day: 18, week: 3, projectKey: 'tidal_nipa_gazebo', projectTitle: 'Tidal Atoll Nipa Gazebo', archetype: 'octa_gazebo', baseHex: 0xC8A96A, wallHex: 0xD4B475, roofHex: 0xA67C46, accentHex: 0x14B8A6, glowHex: 0xFEF9C3 }),
    Object.freeze({ day: 19, week: 3, projectKey: 'pearl_lantern_pier', projectTitle: 'Lagoon Pearl-Lantern Pier', archetype: 'lantern_pier', baseHex: 0xE7DFD3, wallHex: 0x0D9488, roofHex: 0x0284C7, accentHex: 0xA5F3FC, glowHex: 0xE0F2FE }),
    Object.freeze({ day: 20, week: 3, projectKey: 'coral_reef_chapel', projectTitle: 'Coral-Stone Reef Chapel', archetype: 'reef_chapel', baseHex: 0xDFCBB2, wallHex: 0xE7DFD3, roofHex: 0xFB7185, accentHex: 0xFEF08A, glowHex: 0xFEF9C3 }),
    Object.freeze({ day: 21, week: 3, projectKey: 'summit_bell_pavilion', projectTitle: 'Summit Bell-Tower Pavilion', archetype: 'bell_pavilion', baseHex: 0xCBD5E1, wallHex: 0xE2E8F0, roofHex: 0x0D9488, accentHex: 0xFDE047, glowHex: 0xFEF08A }),
    // Week 4 — Coral Sandbars & Sunspire Finale
    Object.freeze({ day: 22, week: 4, projectKey: 'sandbar_fiesta_arch', projectTitle: 'Sandbar Fiesta Welcome Arch', archetype: 'fiesta_arch', baseHex: 0xD4B475, wallHex: 0xF43F5E, roofHex: 0xF59E0B, accentHex: 0xFACC15, glowHex: 0xFEF9C3 }),
    Object.freeze({ day: 23, week: 4, projectKey: 'star_lantern_boathouse', projectTitle: 'Star-Lantern Outrigger Boathouse', archetype: 'boathouse', baseHex: 0x8B5A2B, wallHex: 0x0284C7, roofHex: 0xA67C46, accentHex: 0xFEF08A, glowHex: 0xFEF9C3 }),
    Object.freeze({ day: 24, week: 4, projectKey: 'tidepool_amphitheater', projectTitle: 'Tidepool Coral Amphitheater', archetype: 'amphitheater', baseHex: 0xDFCBB2, wallHex: 0xFB7185, roofHex: 0x0D9488, accentHex: 0x38BDF8, glowHex: 0xE0F2FE }),
    Object.freeze({ day: 25, week: 4, projectKey: 'heritage_stepped_pyramid', projectTitle: 'Heritage Stepped Pyramid Shrine', archetype: 'pyramid_shrine', baseHex: 0xD6C2A5, wallHex: 0xDFCBB2, roofHex: 0xD97706, accentHex: 0xFDE047, glowHex: 0xFEF9C3 }),
    Object.freeze({ day: 26, week: 4, projectKey: 'windward_belfry_spire', projectTitle: 'Windward Belfry Spire', archetype: 'belfry_spire', baseHex: 0xE2D4C0, wallHex: 0xCBD5E1, roofHex: 0x0F766E, accentHex: 0xF59E0B, glowHex: 0xFEF08A }),
    Object.freeze({ day: 27, week: 4, projectKey: 'twin_falls_bridge_gate', projectTitle: 'Twin-Falls Stone Bridge Gate', archetype: 'bridge_gate', baseHex: 0x94A3B8, wallHex: 0xCBD5E1, roofHex: 0x0EA5E9, accentHex: 0xFDE047, glowHex: 0xFEF9C3 }),
    Object.freeze({ day: 28, week: 4, projectKey: 'fiesta_market_bandstand', projectTitle: 'Fiesta Market Bandstand', archetype: 'bandstand', baseHex: 0xC8A96A, wallHex: 0xEA580C, roofHex: 0xC2410C, accentHex: 0xFACC15, glowHex: 0xFEF08A }),
    Object.freeze({ day: 29, week: 4, projectKey: 'ridge_star_obelisk', projectTitle: 'High Ridge Star-Lantern Obelisk', archetype: 'star_obelisk', baseHex: 0xCBD5E1, wallHex: 0xE2E8F0, roofHex: 0xF59E0B, accentHex: 0xFEF08A, glowHex: 0xFEF9C3 }),
    Object.freeze({ day: 30, week: 4, projectKey: 'grand_fiesta_pavilion', projectTitle: 'Dawnbreak Grand Fiesta Pavilion', archetype: 'grand_pavilion', baseHex: 0xDFCBB2, wallHex: 0xE7DFD3, roofHex: 0xC2410C, accentHex: 0xFDE047, glowHex: 0xFEF9C3 })
]);

export function getDawnbreakBuildProject(dayNum = 1) {
    const d = Math.max(1, Math.min(30, Math.floor(Number(dayNum) || 1)));
    return DAWNBREAK_BUILD_PROJECTS[d - 1] || DAWNBREAK_BUILD_PROJECTS[0];
}

/**
 * v216 — Interactive Multi-Stage 3D Community Build Project Engine (Stages 0..3).
 * - Stage 0: Translucent glowing blueprint outline + corner survey stakes
 * - Stage 1: Solid PBR foundation plinth, steps & upright corner posts
 * - Stage 2: Main architectural walls, arches, cross-beams, railings or tiers
 * - Stage 3: Pitched nipa/coral-stone roof, fiesta pennants, glowing Capiz star-lantern & sparks
 * Tracks all local geometries & materials for 100% leak-free .dispose().
 */
export function buildInteractiveCommunityProject(THREE, pbrSet, projectDef, opts = {}) {
    const T = THREE;
    const def = (projectDef && typeof projectDef === 'object')
        ? projectDef
        : getDawnbreakBuildProject(opts.day || 1);
    const isEco = String(opts.graphicsMode || (pbrSet && pbrSet.graphicsMode) || 'standard') === 'eco';
    const scale = Number.isFinite(Number(opts.scale)) ? Number(opts.scale) : 1.0;

    const ownedGeos = [];
    const ownedMats = [];
    const trackGeo = (geo) => { if (geo) ownedGeos.push(geo); return geo; };
    const trackMat = (mat) => { if (mat) ownedMats.push(mat); return mat; };

    const m = (pbrSet && pbrSet.materials) || {};
    const blueprintMat = trackMat(new T.MeshStandardMaterial({
        color: 0x38BDF8,
        emissive: 0x0EA5E9,
        emissiveIntensity: 1.35,
        transparent: true,
        opacity: 0.48,
        roughness: 0.25
    }));
    const stakeMat = trackMat(new T.MeshStandardMaterial({ color: 0xC8A96A, roughness: 0.82 }));
    const baseMat = trackMat(new T.MeshStandardMaterial({
        color: def.baseHex || 0xCBD5E1,
        map: m.stoneMasonry && m.stoneMasonry.map ? m.stoneMasonry.map : undefined,
        roughness: 0.82,
        metalness: 0.05
    }));
    const wallMat = trackMat(new T.MeshStandardMaterial({
        color: def.wallHex || 0xD4B475,
        map: m.weatheredTimber && m.weatheredTimber.map && (def.archetype.includes('hut') || def.archetype.includes('bridge') || def.archetype.includes('boat') || def.archetype.includes('deck') || def.archetype.includes('gazebo'))
            ? m.weatheredTimber.map
            : (m.stoneMasonry && m.stoneMasonry.map ? m.stoneMasonry.map : undefined),
        roughness: 0.78,
        metalness: 0.06
    }));
    const roofMat = trackMat(new T.MeshStandardMaterial({
        color: def.roofHex || 0xA67C46,
        roughness: 0.76,
        metalness: 0.08,
        flatShading: true
    }));
    const accentMat = trackMat(new T.MeshStandardMaterial({
        color: def.accentHex || 0xF59E0B,
        emissive: def.accentHex || 0xD97706,
        emissiveIntensity: 0.55,
        roughness: 0.35,
        metalness: 0.35,
        side: T.DoubleSide
    }));
    const glowMat = trackMat(new T.MeshStandardMaterial({
        color: def.glowHex || 0xFEF9C3,
        emissive: def.accentHex || 0xF59E0B,
        emissiveIntensity: 1.85,
        roughness: 0.18
    }));
    const sparkMat = trackMat(new T.MeshStandardMaterial({
        color: 0xFEF08A,
        emissive: 0xF59E0B,
        emissiveIntensity: 2.1,
        transparent: true,
        opacity: 0.92
    }));

    const root = new T.Group();
    root.userData.architecturalType = 'interactive_community_project';
    root.userData.projectKey = def.projectKey;
    root.userData.projectTitle = def.projectTitle;
    root.userData.day = def.day;

    const stage0Group = new T.Group();
    const stage1Group = new T.Group();
    const stage2Group = new T.Group();
    const stage3Group = new T.Group();
    const sparkBurstGroup = new T.Group();
    sparkBurstGroup.visible = false;

    const arch = String(def.archetype || 'stilt_hut');
    const isRound = arch === 'octa_gazebo' || arch === 'bandstand' || arch === 'beacon_tower' || arch === 'twin_lighthouse' || arch === 'amphitheater' || arch === 'bell_pavilion' || arch === 'belfry_spire' || arch === 'buoy_tower';
    const isArch = arch === 'arch_bridge' || arch === 'triumph_arch' || arch === 'suspension_gate' || arch === 'aqueduct_gate' || arch === 'fiesta_arch' || arch === 'bridge_gate';
    const isTall = arch === 'derrick_tower' || arch === 'watchpost' || arch === 'beacon_tower' || arch === 'twin_lighthouse' || arch === 'courtyard_tower' || arch === 'belfry_spire' || arch === 'star_obelisk' || arch === 'buoy_tower';
    const isMonument = arch === 'stepped_monument' || arch === 'pyramid_shrine' || arch === 'star_obelisk';
    const isWide = arch === 'boat_shed' || arch === 'viewing_deck' || arch === 'floating_station' || arch === 'crane_pier' || arch === 'lantern_pier' || arch === 'boathouse' || arch === 'grand_pavilion';

    const spanW = isWide ? 4.4 : (isArch ? 4.2 : 3.4);
    const spanD = isWide ? 3.4 : (isArch ? 2.4 : 3.2);
    const postH = isTall ? 3.8 : (isArch ? 3.1 : 2.35);

    // ---- STAGE 0: Translucent Blueprint Outline + Corner Foundation Stakes ----
    const bpPadGeo = trackGeo(isRound ? new T.CylinderGeometry(spanW * 0.56, spanW * 0.58, 0.08, 12) : new T.BoxGeometry(spanW, 0.08, spanD));
    const bpPad = new T.Mesh(bpPadGeo, blueprintMat);
    bpPad.position.set(0, 0.06, 0);
    stage0Group.add(bpPad);

    const bpFrameGeo = trackGeo(new T.BoxGeometry(spanW * 0.96, 0.14, 0.14));
    const bpSideGeo = trackGeo(new T.BoxGeometry(0.14, 0.14, spanD * 0.96));
    const bpFront = new T.Mesh(bpFrameGeo, blueprintMat);
    bpFront.position.set(0, 0.14, spanD * 0.46);
    const bpBack = new T.Mesh(bpFrameGeo, blueprintMat);
    bpBack.position.set(0, 0.14, -spanD * 0.46);
    const bpL = new T.Mesh(bpSideGeo, blueprintMat);
    bpL.position.set(-spanW * 0.46, 0.14, 0);
    const bpR = new T.Mesh(bpSideGeo, blueprintMat);
    bpR.position.set(spanW * 0.46, 0.14, 0);
    stage0Group.add(bpFront, bpBack, bpL, bpR);

    const stakeGeo = trackGeo(new T.CylinderGeometry(0.06, 0.08, 1.05, 6));
    const capGeo = trackGeo(new T.OctahedronGeometry(0.14, 0));
    for (const sx of [-spanW * 0.45, spanW * 0.45]) {
        for (const sz of [-spanD * 0.45, spanD * 0.45]) {
            const stake = new T.Mesh(stakeGeo, stakeMat);
            stake.position.set(sx, 0.52, sz);
            const cap = new T.Mesh(capGeo, glowMat);
            cap.position.set(sx, 1.12, sz);
            stage0Group.add(stake, cap);
        }
    }

    // ---- STAGE 1: Solid PBR Foundation Plinth, Entry Step & Corner Posts ----
    const plinthGeo = trackGeo(isRound
        ? new T.CylinderGeometry(spanW * 0.54, spanW * 0.60, 0.65, 8)
        : new T.BoxGeometry(spanW, 0.62, spanD));
    const plinth = new T.Mesh(plinthGeo, baseMat);
    plinth.position.set(0, 0.31, 0);
    stage1Group.add(plinth);

    const stepGeo = trackGeo(new T.BoxGeometry(1.45, 0.24, 0.65));
    const step = new T.Mesh(stepGeo, baseMat);
    step.position.set(0, 0.12, spanD * 0.56);
    stage1Group.add(step);

    const postGeo = trackGeo(new T.CylinderGeometry(0.12, 0.15, postH, 6));
    const postSpots = isRound
        ? [0, 1, 2, 3, 4, 5].map((i) => [Math.cos((i / 6) * Math.PI * 2) * (spanW * 0.44), Math.sin((i / 6) * Math.PI * 2) * (spanW * 0.44)])
        : [[-spanW * 0.42, -spanD * 0.4], [spanW * 0.42, -spanD * 0.4], [-spanW * 0.42, spanD * 0.4], [spanW * 0.42, spanD * 0.4]];
    for (let i = 0; i < postSpots.length; i += 1) {
        const post = new T.Mesh(postGeo, wallMat);
        post.position.set(postSpots[i][0], 0.62 + postH * 0.5, postSpots[i][1]);
        stage1Group.add(post);
    }

    // ---- STAGE 2: Main Architectural Walls, Arches, Beams, Stairs or Tiers ----
    if (isArch) {
        const pierGeo = trackGeo(new T.BoxGeometry(0.88, postH, 1.15));
        const pierL = new T.Mesh(pierGeo, baseMat);
        pierL.position.set(-spanW * 0.38, 0.62 + postH * 0.5, 0);
        const pierR = new T.Mesh(pierGeo, baseMat);
        pierR.position.set(spanW * 0.38, 0.62 + postH * 0.5, 0);
        const spanGeo = trackGeo(new T.TorusGeometry(spanW * 0.38, 0.28, 7, 16, Math.PI));
        const archRing = new T.Mesh(spanGeo, wallMat);
        archRing.position.set(0, 0.62 + postH * 0.72, 0);
        const lintelGeo = trackGeo(new T.BoxGeometry(spanW * 0.98, 0.32, 0.85));
        const lintel = new T.Mesh(lintelGeo, roofMat);
        lintel.position.set(0, 0.62 + postH + 0.16, 0);
        stage2Group.add(pierL, pierR, archRing, lintel);
    } else if (isMonument) {
        const tier1Geo = trackGeo(new T.BoxGeometry(spanW * 0.78, 0.85, spanD * 0.78));
        const tier1 = new T.Mesh(tier1Geo, wallMat);
        tier1.position.set(0, 1.04, 0);
        const tier2Geo = trackGeo(new T.BoxGeometry(spanW * 0.56, 0.95, spanD * 0.56));
        const tier2 = new T.Mesh(tier2Geo, baseMat);
        tier2.position.set(0, 1.94, 0);
        const shaftGeo = trackGeo(arch === 'star_obelisk'
            ? new T.CylinderGeometry(0.42, 0.72, 2.4, 4)
            : new T.BoxGeometry(spanW * 0.36, 1.15, spanD * 0.36));
        const shaft = new T.Mesh(shaftGeo, wallMat);
        shaft.position.set(0, 2.95, 0);
        stage2Group.add(tier1, tier2, shaft);
    } else if (isTall) {
        const coreGeo = trackGeo(isRound
            ? new T.CylinderGeometry(spanW * 0.32, spanW * 0.42, postH * 0.86, 8)
            : new T.BoxGeometry(spanW * 0.68, postH * 0.84, spanD * 0.68));
        const core = new T.Mesh(coreGeo, wallMat);
        core.position.set(0, 0.62 + postH * 0.43, 0);
        const deckGeo = trackGeo(isRound
            ? new T.CylinderGeometry(spanW * 0.48, spanW * 0.44, 0.28, 8)
            : new T.BoxGeometry(spanW * 0.94, 0.28, spanD * 0.94));
        const deck = new T.Mesh(deckGeo, baseMat);
        deck.position.set(0, 0.62 + postH * 0.88, 0);
        const winGeo = trackGeo(new T.BoxGeometry(0.55, 0.92, 0.18));
        const winF = new T.Mesh(winGeo, glowMat);
        winF.position.set(0, 0.62 + postH * 0.48, spanD * 0.36);
        stage2Group.add(core, deck, winF);
        if (arch === 'derrick_tower' || arch === 'crane_pier') {
            const boomGeo = trackGeo(new T.BoxGeometry(2.6, 0.22, 0.22));
            const boom = new T.Mesh(boomGeo, accentMat);
            boom.position.set(1.15, 0.62 + postH * 0.96, 0);
            boom.rotation.z = 0.28;
            stage2Group.add(boom);
        }
    } else {
        // Pavilions, Nipa Huts, Chapels, Boathouses, Decks, Amphitheater, Bandstand
        const railBackGeo = trackGeo(new T.BoxGeometry(spanW * 0.86, 0.95, 0.18));
        const railBack = new T.Mesh(railBackGeo, wallMat);
        railBack.position.set(0, 0.62 + 0.52, -spanD * 0.4);
        const railSideGeo = trackGeo(new T.BoxGeometry(0.18, 0.85, spanD * 0.8));
        const railL = new T.Mesh(railSideGeo, wallMat);
        railL.position.set(-spanW * 0.42, 0.62 + 0.46, 0);
        const railR = new T.Mesh(railSideGeo, wallMat);
        railR.position.set(spanW * 0.42, 0.62 + 0.46, 0);
        const beamGeo = trackGeo(new T.BoxGeometry(spanW * 0.98, 0.22, spanD * 0.98));
        const beam = new T.Mesh(beamGeo, baseMat);
        beam.position.set(0, 0.62 + postH - 0.12, 0);
        stage2Group.add(railBack, railL, railR, beam);
        if (arch === 'reef_chapel' || arch === 'grand_pavilion' || arch === 'amphitheater') {
            const altarGeo = trackGeo(new T.BoxGeometry(1.15, 0.72, 0.68));
            const altar = new T.Mesh(altarGeo, baseMat);
            altar.position.set(0, 0.98, -0.35);
            stage2Group.add(altar);
        }
    }

    // ---- STAGE 3: Completed Roof, Fiesta Pennants & Glowing Capiz Star-Lantern / Beacon ----
    const roofBaseY = isMonument ? 3.55 : (0.62 + postH);
    const roofGeo = trackGeo(isRound
        ? new T.ConeGeometry(spanW * 0.66, 1.95, 8)
        : new T.ConeGeometry(Math.max(spanW, spanD) * 0.76, isArch ? 1.35 : 1.85, 4));
    const roofMesh = new T.Mesh(roofGeo, roofMat);
    if (!isRound) roofMesh.rotation.y = Math.PI * 0.25;
    roofMesh.position.set(0, roofBaseY + (isArch ? 0.85 : 0.92), 0);
    stage3Group.add(roofMesh);

    // Festive Fiesta Pennant Trim wrapping the eaves
    const pennantCount = isEco ? 4 : 6;
    const penGeo = trackGeo(new T.ConeGeometry(0.2, 0.44, 3));
    for (let i = 0; i < pennantCount; i += 1) {
        const ang = (i / pennantCount) * Math.PI * 2;
        const pen = new T.Mesh(penGeo, i % 2 === 0 ? accentMat : glowMat);
        pen.rotation.x = Math.PI;
        pen.position.set(Math.cos(ang) * (spanW * 0.46), roofBaseY - 0.15, Math.sin(ang) * (spanD * 0.46));
        stage3Group.add(pen);
    }

    // Crowning Glowing Capiz Star-Lantern / Rotating Halo Beacon
    const crownPivot = new T.Group();
    crownPivot.position.set(0, roofBaseY + (isArch ? 1.85 : 2.15), 0);
    const haloGeo = trackGeo(new T.TorusGeometry(0.62, 0.075, 6, isEco ? 12 : 20));
    const haloMesh = new T.Mesh(haloGeo, accentMat);
    const starCoreGeo = trackGeo(new T.OctahedronGeometry(0.36, 0));
    const starCoreMesh = new T.Mesh(starCoreGeo, glowMat);
    crownPivot.add(haloMesh, starCoreMesh);
    stage3Group.add(crownPivot);

    // Celebratory floating golden sparks (Stage 3 continuous orbit)
    const celebSparks = [];
    const celebGeo = trackGeo(new T.OctahedronGeometry(0.11, 0));
    const celebCount = isEco ? 4 : 6;
    for (let i = 0; i < celebCount; i += 1) {
        const sp = new T.Mesh(celebGeo, sparkMat);
        const ang = (i / celebCount) * Math.PI * 2;
        sp.position.set(Math.cos(ang) * (spanW * 0.5), roofBaseY + 0.5 + (i % 3) * 0.45, Math.sin(ang) * (spanD * 0.5));
        stage3Group.add(sp);
        celebSparks.push({ mesh: sp, angle: ang, baseY: roofBaseY + 0.4 + (i % 3) * 0.35 });
    }

    // Stage-advance golden spark burst pool
    const burstSparks = [];
    const burstCount = isEco ? 6 : 12;
    for (let i = 0; i < burstCount; i += 1) {
        const bsp = new T.Mesh(celebGeo, sparkMat);
        const ang = (i / burstCount) * Math.PI * 2;
        sparkBurstGroup.add(bsp);
        burstSparks.push({ mesh: bsp, dx: Math.cos(ang), dz: Math.sin(ang), speedY: 1.55 + (i % 4) * 0.45, phase: i * 0.55 });
    }

    // v217 — Bright pulsing golden construction rings rising with each newly unlocked stage
    const constructionRingMat = trackMat(new T.MeshStandardMaterial({
        color: 0xFEF08A,
        emissive: def.accentHex || 0xF59E0B,
        emissiveIntensity: 2.2,
        transparent: true,
        opacity: 0.9,
        roughness: 0.2,
        side: T.DoubleSide
    }));
    const constructionRingGeo = trackGeo(new T.TorusGeometry(Math.max(spanW, spanD) * 0.62, 0.11, 8, isEco ? 14 : 24));
    const constructionRingMesh = new T.Mesh(constructionRingGeo, constructionRingMat);
    constructionRingMesh.rotation.x = Math.PI * 0.5;
    constructionRingMesh.position.set(0, 0.25, 0);
    constructionRingMesh.visible = false;

    const constructionInnerRingGeo = trackGeo(new T.TorusGeometry(Math.max(spanW, spanD) * 0.44, 0.08, 6, isEco ? 12 : 20));
    const constructionInnerRingMesh = new T.Mesh(constructionInnerRingGeo, constructionRingMat);
    constructionInnerRingMesh.rotation.x = Math.PI * 0.5;
    constructionInnerRingMesh.position.set(0, 0.55, 0);
    constructionInnerRingMesh.visible = false;

    root.add(stage0Group, stage1Group, stage2Group, stage3Group, sparkBurstGroup, constructionRingMesh, constructionInnerRingMesh);
    root.scale.set(scale, scale, scale);
    root.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    if (opts.rotationY) root.rotation.y = Number(opts.rotationY) || 0;

    let currentStage = 0;
    let burstTimer = 0;
    let burstDuration = 1.4;
    let lastElapsed = 0;
    let disposed = false;

    // v217 — Smooth rising construction animation (stageAnimProgress: 0 -> 1 over ~1.4s)
    const STAGE_ANIM_DURATION = 1.4;
    let stageAnimActive = false;
    let stageAnimStage = 0;
    let stageAnimProgress = 1.0;
    let stageAnimElapsed = 0;

    const stageGroups = [stage0Group, stage1Group, stage2Group, stage3Group];

    function resetStageGroupPose(grp) {
        if (!grp) return;
        grp.position.y = 0;
        grp.scale.set(1, 1, 1);
    }

    function applyStageAnimPose(stageNum, progress) {
        const p = Math.max(0, Math.min(1, Number(progress) || 0));
        for (let s = 1; s <= 3; s += 1) {
            if (s !== stageNum) resetStageGroupPose(stageGroups[s]);
        }
        const targetGrp = stageGroups[stageNum];
        if (targetGrp && stageNum >= 1 && stageNum <= 3) {
            if (p >= 1) {
                resetStageGroupPose(targetGrp);
            } else {
                const easeOut = 1 - Math.pow(1 - p, 3);
                const elasticScale = 0.32 + 0.68 * easeOut + Math.sin(p * Math.PI) * 0.085;
                const riseY = (1 - easeOut) * -2.25;
                targetGrp.position.y = riseY;
                targetGrp.scale.set(elasticScale, elasticScale, elasticScale);
            }
        }
        if (stageNum >= 1 && stageNum <= 3 && p < 1) {
            const easeOut = 1 - Math.pow(1 - p, 3);
            const ringMaxY = stageNum === 1 ? 1.85 : (stageNum === 2 ? 3.2 : (roofBaseY + 2.1));
            constructionRingMesh.visible = true;
            constructionRingMesh.position.y = 0.18 + easeOut * ringMaxY;
            const ringScale = 0.72 + easeOut * 0.44 + Math.sin(p * Math.PI * 3) * 0.06;
            constructionRingMesh.scale.set(ringScale, ringScale, 1);
            constructionInnerRingMesh.visible = true;
            constructionInnerRingMesh.position.y = 0.42 + easeOut * (ringMaxY * 0.72);
            const innerScale = 1.12 - easeOut * 0.24;
            constructionInnerRingMesh.scale.set(innerScale, innerScale, 1);
            constructionRingMat.emissiveIntensity = 1.9 + Math.sin(p * Math.PI * 5) * 0.65;
            constructionRingMat.opacity = Math.max(0.18, 0.95 * (1 - p * 0.72));
        } else if (currentStage >= 3) {
            // Subtle celebratory golden glow ring resting at the base of the completed monument
            constructionRingMesh.visible = true;
            constructionRingMesh.position.y = 0.14;
            constructionRingMesh.scale.set(1.06, 1.06, 1);
            constructionRingMat.opacity = 0.42;
            constructionInnerRingMesh.visible = false;
        } else {
            constructionRingMesh.visible = false;
            constructionInnerRingMesh.visible = false;
        }
    }

    function applyStageVisibility() {
        stage0Group.visible = currentStage === 0;
        stage1Group.visible = currentStage >= 1;
        stage2Group.visible = currentStage >= 2;
        stage3Group.visible = currentStage >= 3;
        root.userData.buildStage = currentStage;
    }

    function triggerStageRise(stageNum) {
        const s = Math.max(1, Math.min(3, Math.floor(Number(stageNum) || 1)));
        stageAnimActive = true;
        stageAnimStage = s;
        stageAnimProgress = 0;
        stageAnimElapsed = 0;
        burstDuration = s >= 3 ? 2.8 : 1.55;
        burstTimer = burstDuration;
        sparkBurstGroup.visible = true;
        applyStageAnimPose(s, 0.01);
    }

    function setStage(nextStage, animOpts = {}) {
        if (disposed) return currentStage;
        const clamped = Math.max(0, Math.min(3, Math.floor(Number(nextStage) || 0)));
        const advanced = clamped > currentStage;
        currentStage = clamped;
        applyStageVisibility();
        if (clamped >= 1 && (advanced || (animOpts && animOpts.replay))) {
            triggerStageRise(clamped);
        } else if (clamped === 0) {
            stageAnimActive = false;
            stageAnimStage = 0;
            stageAnimProgress = 1.0;
            stageAnimElapsed = 0;
            constructionRingMesh.visible = false;
            constructionInnerRingMesh.visible = false;
            sparkBurstGroup.visible = false;
            for (let s = 1; s <= 3; s += 1) resetStageGroupPose(stageGroups[s]);
        }
        return currentStage;
    }

    function replayStageRise(stageNum) {
        if (disposed) return 0;
        const targetStage = Math.max(1, Math.min(3, Math.floor(Number(stageNum) || currentStage || 1)));
        if (targetStage > currentStage) {
            currentStage = targetStage;
            applyStageVisibility();
        }
        triggerStageRise(targetStage);
        return targetStage;
    }

    function getFocusPosition() {
        const focusHeight = currentStage >= 3 ? (roofBaseY * 0.62 + 1.0) : (currentStage >= 2 ? 2.1 : 1.45);
        return {
            x: Number(root.position.x) || 0,
            y: (Number(root.position.y) || 0) + focusHeight * scale,
            z: Number(root.position.z) || 0
        };
    }

    function getVisibleMeshCount() {
        let count = 0;
        const walk = (node, parentVisible) => {
            if (!node) return;
            const vis = parentVisible && node.visible !== false;
            if (!vis) return;
            if (node.geometry && node.material) count += 1;
            const kids = node.children || [];
            for (let i = 0; i < kids.length; i += 1) walk(kids[i], vis);
        };
        walk(root, true);
        return count;
    }

    setStage(opts.initialStage || 0);

    return {
        version: BUILD_PROJECTS_PBR_VERSION,
        showcaseVersion: BUILD_SHOWCASE_PBR_VERSION,
        day: def.day,
        projectKey: def.projectKey,
        projectTitle: def.projectTitle,
        archetype: arch,
        graphicsMode: isEco ? 'eco' : 'standard',
        group: root,
        stage0Group,
        stage1Group,
        stage2Group,
        stage3Group,
        crownPivot,
        constructionRingMesh,
        getStage() { return currentStage; },
        getStageAnimProgress() { return stageAnimProgress; },
        isStageAnimating() { return stageAnimActive; },
        getFocusPosition,
        getVisibleMeshCount,
        setStage,
        replayStageRise,
        update(elapsedSec = 0, dtOverride = null) {
            if (disposed) return;
            const t = Number.isFinite(Number(elapsedSec)) ? Number(elapsedSec) : 0;
            const dt = (dtOverride !== null && dtOverride !== undefined && Number.isFinite(Number(dtOverride)))
                ? Math.max(0.001, Math.min(0.1, Number(dtOverride)))
                : Math.max(0, Math.min(0.1, t - lastElapsed));
            const stepDt = dt > 0 ? dt : 0.016;
            lastElapsed = t;

            if (stageAnimActive) {
                stageAnimElapsed += stepDt;
                stageAnimProgress = Math.min(1, stageAnimElapsed / STAGE_ANIM_DURATION);
                applyStageAnimPose(stageAnimStage, stageAnimProgress);
                if (stageAnimProgress >= 1) {
                    stageAnimActive = false;
                }
            }

            if (currentStage === 0) {
                blueprintMat.opacity = 0.36 + Math.sin(t * 2.8) * 0.14;
            }
            if (currentStage >= 3) {
                crownPivot.rotation.y = t * 1.1;
                glowMat.emissiveIntensity = 1.65 + Math.sin(t * 3.2) * 0.35;
                if (!stageAnimActive && constructionRingMesh.visible) {
                    const pulse = 1.04 + Math.sin(t * 2.6) * 0.06;
                    constructionRingMesh.scale.set(pulse, pulse, 1);
                    constructionRingMat.emissiveIntensity = 1.45 + Math.sin(t * 3.0) * 0.45;
                }
                for (let i = 0; i < celebSparks.length; i += 1) {
                    const cs = celebSparks[i];
                    const a = cs.angle + t * 0.85;
                    cs.mesh.position.set(
                        Math.cos(a) * (spanW * 0.54),
                        cs.baseY + Math.sin(t * 2.4 + i) * 0.38,
                        Math.sin(a) * (spanD * 0.54)
                    );
                }
            }
            if (burstTimer > 0) {
                burstTimer = Math.max(0, burstTimer - stepDt);
                const dur = Math.max(0.1, burstDuration);
                const prog = 1.0 - (burstTimer / dur);
                const isFountain = currentStage >= 3;
                const rad = 0.45 + prog * (spanW * (isFountain ? 0.88 : 0.72));
                for (let i = 0; i < burstSparks.length; i += 1) {
                    const bs = burstSparks[i];
                    const fountainCycle = isFountain ? ((prog * 1.6 + bs.phase * 0.15) % 1) : prog;
                    const spiralAng = isFountain ? (t * 1.4 + bs.phase) : 0;
                    const sx = isFountain ? Math.cos(spiralAng) * rad * 0.85 : bs.dx * rad;
                    const sz = isFountain ? Math.sin(spiralAng) * rad * 0.85 : bs.dz * rad;
                    const sy = 0.65 + fountainCycle * bs.speedY * (isFountain ? 2.75 : 2.15);
                    bs.mesh.position.set(sx, sy, sz);
                }
                if (burstTimer <= 0) {
                    sparkBurstGroup.visible = false;
                }
            }
        },
        dispose() {
            if (disposed) return;
            disposed = true;
            if (root.parent && typeof root.parent.remove === 'function') {
                try { root.parent.remove(root); } catch (_e) {}
            }
            for (let i = 0; i < ownedGeos.length; i += 1) {
                if (ownedGeos[i] && typeof ownedGeos[i].dispose === 'function') {
                    try { ownedGeos[i].dispose(); } catch (_e) {}
                }
            }
            ownedGeos.length = 0;
            for (let i = 0; i < ownedMats.length; i += 1) {
                if (ownedMats[i] && typeof ownedMats[i].dispose === 'function') {
                    try { ownedMats[i].dispose(); } catch (_e) {}
                }
            }
            ownedMats.length = 0;
            celebSparks.length = 0;
            burstSparks.length = 0;
        }
    };
}

/**
 * v219 — Painterly Stylized Surface Maps for the "Storybook Archipelago" 3D Art Direction.
 * Generates 6 procedural Canvas2D textures (standard: 256px, eco: 128px) with anisotropic
 * sharpening, zero-crash headless Node VM fallback (returns null textures safely), and
 * idempotent .dispose() cleanup:
 *   - sunlitGrassMap      : warm emerald-to-meadow-lime painterly grass
 *   - warmSandMap         : soft golden-cream beach sand
 *   - storybookPlasterMap : warm cream stone/stucco with subtle timber accents
 *   - terracottaRoofMap   : crisp warm timber-shingle / terracotta roof
 *   - streamWaterMap      : translucent cyan-turquoise stream with flowing white foam ribbons
 *   - contactShadowMap    : soft radial dark-alpha grounding shadow disc (zero shadow-map bloat)
 */
export function createStorybookSurfaceMaps(THREE, opts = {}) {
    const isEco = String(opts.graphicsMode || (opts.ecoGraphics ? 'eco' : 'standard')) === 'eco';
    const texSize = resolveProceduralTexSize(opts, { ecoSize: 128, standardSize: 256, mobileCap: 256 });
    const aniso = isEco ? 2 : 4;
    const seed = Number(opts.seed) || 219001;
    const useCache = opts.cache !== false;
    const grassRepeat = Number(opts.grassRepeat) || 5;
    const sandRepeat = Number(opts.sandRepeat) || 4;
    const plasterRepeat = Number(opts.plasterRepeat) || 2;
    const roofRepeat = Number(opts.roofRepeat) || 3;
    const streamRepeatY = Number(opts.streamRepeatY) || 3;
    const cliffRepeatX = Number(opts.cliffRepeatX) || 3;
    const cliffRepeatY = Number(opts.cliffRepeatY) || 2;
    const plazaRepeat = Number(opts.plazaRepeat) || 4;

    const canvasCacheKey = `${texSize}:${isEco ? 'eco' : 'standard'}:${seed}`;
    const texCacheKey = `${canvasCacheKey}:${grassRepeat}:${sandRepeat}:${plasterRepeat}:${roofRepeat}:${streamRepeatY}:${cliffRepeatX}:${cliffRepeatY}:${plazaRepeat}`;

    // Fast path 1: Reference-counted live CanvasTexture reuse for same Three.js namespace + key
    let threeTexMap = null;
    if (useCache && STORYBOOK_TEXTURE_CACHE && THREE && (typeof THREE === 'object' || typeof THREE === 'function')) {
        threeTexMap = STORYBOOK_TEXTURE_CACHE.get(THREE);
        if (!threeTexMap) {
            threeTexMap = new Map();
            STORYBOOK_TEXTURE_CACHE.set(THREE, threeTexMap);
        }
        const existingEntry = threeTexMap.get(texCacheKey);
        if (existingEntry && existingEntry.refCount > 0) {
            const allAlive = existingEntry.textures.every((t) => t && !t.__fogDisposed && !t.disposed);
            if (allAlive) {
                existingEntry.refCount += 1;
                let handleDisposed = false;
                return {
                    version: STORYBOOK_PROTOTYPE_VERSION,
                    crispWorldVersion: CRISP_WORLD_VERSION,
                    graphicsMode: isEco ? 'eco' : 'standard',
                    texSize,
                    proceduralCanvasActive: existingEntry.proceduralCanvasActive,
                    fromCache: true,
                    canvasCacheHit: true,
                    ...existingEntry.maps,
                    textures: existingEntry.textures,
                    dispose() {
                        if (handleDisposed) return;
                        handleDisposed = true;
                        existingEntry.refCount -= 1;
                        if (existingEntry.refCount <= 0) {
                            threeTexMap.delete(texCacheKey);
                            for (let i = 0; i < existingEntry.textures.length; i += 1) {
                                const t = existingEntry.textures[i];
                                if (t && !t.__fogDisposed && !t.disposed && typeof t.dispose === 'function') {
                                    t.__fogDisposed = true;
                                    try { t.dispose(); } catch (_e) {}
                                }
                            }
                            existingEntry.textures.length = 0;
                        }
                    }
                };
            }
            threeTexMap.delete(texCacheKey);
        }
    }

    const rand = createSeededPrng(seed);
    const textures = [];
    let proceduralCanvasActive = false;

    const registerTex = (canvas, texOpts) => {
        const tex = wrapCanvasTexture(THREE, canvas, { anisotropy: aniso, ...texOpts });
        if (tex) textures.push(tex);
        return tex;
    };

    // Fast path 2: Reuse cached offscreen 2D canvases across scene re-mounts (zero 2D repaint lag!)
    const cachedCanvases = useCache ? STORYBOOK_CANVAS_CACHE.get(canvasCacheKey) : null;
    const probeCanvas = cachedCanvases ? createSafeCanvas2D(4) : null;
    const canReuseCanvases = Boolean(cachedCanvases && probeCanvas);
    if (canReuseCanvases) {
        proceduralCanvasActive = true;
        const mapsFromCanvas = {
            sunlitGrassMap: cachedCanvases.grass ? registerTex(cachedCanvases.grass, { repeatX: grassRepeat, repeatY: grassRepeat, srgb: true }) : null,
            warmSandMap: cachedCanvases.sand ? registerTex(cachedCanvases.sand, { repeatX: sandRepeat, repeatY: sandRepeat, srgb: true }) : null,
            storybookPlasterMap: cachedCanvases.plaster ? registerTex(cachedCanvases.plaster, { repeatX: plasterRepeat, repeatY: plasterRepeat, srgb: true }) : null,
            terracottaRoofMap: cachedCanvases.roof ? registerTex(cachedCanvases.roof, { repeatX: roofRepeat, repeatY: roofRepeat, srgb: true }) : null,
            streamWaterMap: cachedCanvases.stream ? registerTex(cachedCanvases.stream, { repeatX: 1, repeatY: streamRepeatY, srgb: true }) : null,
            contactShadowMap: cachedCanvases.shadow ? registerTex(cachedCanvases.shadow, { repeatX: 1, repeatY: 1, srgb: false }) : null,
            painterlyCliffMap: cachedCanvases.cliff ? registerTex(cachedCanvases.cliff, { repeatX: cliffRepeatX, repeatY: cliffRepeatY, srgb: true }) : null,
            cobblestonePlazaMap: cachedCanvases.plaza ? registerTex(cachedCanvases.plaza, { repeatX: plazaRepeat, repeatY: plazaRepeat, srgb: true }) : null,
            turquoiseBayWaterMap: cachedCanvases.bay ? registerTex(cachedCanvases.bay, { repeatX: 1, repeatY: 1, srgb: true }) : null
        };
        const cacheEntry = {
            refCount: 1,
            proceduralCanvasActive,
            maps: mapsFromCanvas,
            textures
        };
        if (threeTexMap) threeTexMap.set(texCacheKey, cacheEntry);
        let disposed = false;
        return {
            version: STORYBOOK_PROTOTYPE_VERSION,
            crispWorldVersion: CRISP_WORLD_VERSION,
            graphicsMode: isEco ? 'eco' : 'standard',
            texSize,
            proceduralCanvasActive,
            fromCache: false,
            canvasCacheHit: true,
            ...mapsFromCanvas,
            textures,
            dispose() {
                if (disposed) return;
                disposed = true;
                cacheEntry.refCount -= 1;
                if (cacheEntry.refCount <= 0) {
                    if (threeTexMap) threeTexMap.delete(texCacheKey);
                    for (let i = 0; i < textures.length; i += 1) {
                        const t = textures[i];
                        if (t && !t.__fogDisposed && !t.disposed && typeof t.dispose === 'function') {
                            t.__fogDisposed = true;
                            try { t.dispose(); } catch (_e) {}
                        }
                    }
                    textures.length = 0;
                }
            }
        };
    }

    // 1. Sunlit Emerald-to-Meadow-Lime Painterly Grass (v238 sharpened with dappled wildflowers)
    let sunlitGrassMap = null;
    const grassPair = createSafeCanvas2D(texSize);
    if (grassPair) {
        proceduralCanvasActive = true;
        const c = grassPair.ctx;
        if (typeof c.createLinearGradient === 'function') {
            const g = c.createLinearGradient(0, 0, texSize, texSize);
            g.addColorStop(0, '#3AA858');
            g.addColorStop(0.5, '#55C467');
            g.addColorStop(1, '#7FDA5C');
            c.fillStyle = g;
        } else {
            c.fillStyle = '#52B963';
        }
        c.fillRect(0, 0, texSize, texSize);
        const brushPalette = [
            'rgba(154, 232, 102, 0.42)',
            'rgba(58, 168, 84, 0.36)',
            'rgba(28, 128, 64, 0.26)',
            'rgba(226, 248, 146, 0.28)'
        ];
        const strokes = isEco ? 130 : 280;
        for (let i = 0; i < strokes; i += 1) {
            c.fillStyle = brushPalette[i % brushPalette.length];
            const bx = rand() * texSize;
            const by = rand() * texSize;
            const bw = 2.5 + rand() * (texSize * 0.05);
            const bh = 1.8 + rand() * (texSize * 0.028);
            c.fillRect(bx, by, bw, bh);
        }
        // Crisp sunlit wildflower specks (cream, buttercup yellow & soft coral)
        const flowers = isEco ? 14 : 32;
        const flowerColors = [
            'rgba(255, 251, 235, 0.88)',
            'rgba(253, 224, 71, 0.82)',
            'rgba(251, 146, 162, 0.72)'
        ];
        for (let i = 0; i < flowers; i += 1) {
            c.fillStyle = flowerColors[i % flowerColors.length];
            c.fillRect(rand() * texSize, rand() * texSize, 2.5, 2.5);
        }
        sunlitGrassMap = registerTex(grassPair.canvas, {
            repeatX: Number(opts.grassRepeat) || 5,
            repeatY: Number(opts.grassRepeat) || 5,
            srgb: true
        });
    }

    // 2. Warm Golden-Cream Beach Sand (v238 sharpened with coastal grain & wind ripples)
    let warmSandMap = null;
    const sandPair = createSafeCanvas2D(texSize);
    if (sandPair) {
        proceduralCanvasActive = true;
        const c = sandPair.ctx;
        if (typeof c.createLinearGradient === 'function') {
            const g = c.createLinearGradient(0, 0, 0, texSize);
            g.addColorStop(0, '#FAEBCA');
            g.addColorStop(0.55, '#F0D7A2');
            g.addColorStop(1, '#F6E2B7');
            c.fillStyle = g;
        } else {
            c.fillStyle = '#EED6A5';
        }
        c.fillRect(0, 0, texSize, texSize);
        // Soft sunlit coastal wind ripples
        const bands = isEco ? 10 : 16;
        for (let b = 0; b < bands; b += 1) {
            const by = (b / bands) * texSize;
            c.fillStyle = b % 2 === 0 ? 'rgba(255, 252, 240, 0.36)' : 'rgba(196, 152, 92, 0.22)';
            for (let x = 0; x < texSize; x += 8) {
                c.fillRect(x, by + Math.sin(x * 0.065 + b) * 2.2, 8, 2.0);
            }
        }
        const specks = isEco ? 110 : 220;
        for (let i = 0; i < specks; i += 1) {
            c.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.45)' : 'rgba(176, 130, 74, 0.26)';
            c.fillRect(rand() * texSize, rand() * texSize, 2, 2);
        }
        warmSandMap = registerTex(sandPair.canvas, {
            repeatX: Number(opts.sandRepeat) || 4,
            repeatY: Number(opts.sandRepeat) || 4,
            srgb: true
        });
    }

    // 3. Storybook Cream Plaster / Stone Stucco with Subtle Timber Accents
    let storybookPlasterMap = null;
    const plasterPair = createSafeCanvas2D(texSize);
    if (plasterPair) {
        proceduralCanvasActive = true;
        const c = plasterPair.ctx;
        c.fillStyle = '#F7EFE0';
        c.fillRect(0, 0, texSize, texSize);
        // Gentle warm stucco masonry patches
        const rows = 5;
        const cols = 4;
        const rh = texSize / rows;
        const cw = texSize / cols;
        const tones = ['#FAF4E8', '#F4E8D4', '#F1E3CB', '#F8EFE0'];
        for (let r = 0; r < rows; r += 1) {
            const shift = (r % 2) * (cw * 0.45);
            for (let col = -1; col <= cols; col += 1) {
                c.fillStyle = tones[Math.floor(rand() * tones.length)];
                c.fillRect(col * cw + shift + 1.5, r * rh + 1.5, cw - 3, rh - 3);
            }
        }
        // Subtle warm timber trim bands (sill, header, corner framing)
        const beamW = Math.max(4, Math.floor(texSize * 0.045));
        c.fillStyle = '#A66B3C';
        c.fillRect(0, 0, texSize, beamW);
        c.fillRect(0, texSize - beamW, texSize, beamW);
        c.fillRect(0, 0, beamW, texSize);
        c.fillRect(texSize - beamW, 0, beamW, texSize);
        c.fillStyle = 'rgba(255, 245, 224, 0.25)';
        c.fillRect(beamW, beamW, texSize - beamW * 2, 2);
        storybookPlasterMap = registerTex(plasterPair.canvas, {
            repeatX: Number(opts.plasterRepeat) || 2,
            repeatY: Number(opts.plasterRepeat) || 2,
            srgb: true
        });
    }

    // 4. Crisp Warm Terracotta / Timber-Shingle Roof
    let terracottaRoofMap = null;
    const roofPair = createSafeCanvas2D(texSize);
    if (roofPair) {
        proceduralCanvasActive = true;
        const c = roofPair.ctx;
        c.fillStyle = '#8F391D';
        c.fillRect(0, 0, texSize, texSize);
        const rows = 8;
        const cols = 6;
        const rh = texSize / rows;
        const cw = texSize / cols;
        const shingleTones = ['#C95B34', '#D96B3E', '#BC512C', '#E07B4B', '#CF6237'];
        for (let r = 0; r < rows; r += 1) {
            const shift = (r % 2) * (cw * 0.5);
            for (let col = -1; col <= cols; col += 1) {
                const sx = col * cw + shift + 1.5;
                const sy = r * rh + 1.5;
                const sw = cw - 3;
                const sh = rh - 2.5;
                c.fillStyle = shingleTones[Math.floor(rand() * shingleTones.length)];
                c.fillRect(sx, sy, sw, sh);
                c.fillStyle = 'rgba(255, 232, 200, 0.22)';
                c.fillRect(sx, sy, sw, Math.max(1.5, sh * 0.2));
                c.fillStyle = 'rgba(67, 20, 7, 0.26)';
                c.fillRect(sx, sy + sh - 2, sw, 2);
            }
        }
        terracottaRoofMap = registerTex(roofPair.canvas, {
            repeatX: Number(opts.roofRepeat) || 3,
            repeatY: Number(opts.roofRepeat) || 3,
            srgb: true
        });
    }

    // 5. Translucent Cyan-Turquoise Stream with Flowing White Foam Ribbons
    let streamWaterMap = null;
    const streamPair = createSafeCanvas2D(texSize);
    if (streamPair) {
        proceduralCanvasActive = true;
        const c = streamPair.ctx;
        if (typeof c.createLinearGradient === 'function') {
            const g = c.createLinearGradient(0, 0, texSize, 0);
            g.addColorStop(0, '#0D9488');
            g.addColorStop(0.25, '#22D3EE');
            g.addColorStop(0.5, '#67E8F9');
            g.addColorStop(0.75, '#22D3EE');
            g.addColorStop(1, '#0D9488');
            c.fillStyle = g;
        } else {
            c.fillStyle = '#22D3EE';
        }
        c.fillRect(0, 0, texSize, texSize);
        const ribbons = isEco ? 18 : 34;
        for (let i = 0; i < ribbons; i += 1) {
            const rx = rand() * texSize;
            const ry = rand() * texSize;
            const rw = 2 + rand() * (texSize * 0.045);
            const rh = texSize * (0.2 + rand() * 0.45);
            c.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.82)' : 'rgba(224, 249, 255, 0.52)';
            c.fillRect(rx, ry, rw, rh);
            if (ry + rh > texSize) {
                c.fillRect(rx, 0, rw, (ry + rh) - texSize);
            }
        }
        streamWaterMap = registerTex(streamPair.canvas, {
            repeatX: 1,
            repeatY: Number(opts.streamRepeatY) || 3,
            srgb: true
        });
    }

    // 6. Soft Radial Dark-Alpha Contact Shadow Disc (Zero Expensive Shadow-Map Bloat)
    let contactShadowMap = null;
    const shadowPair = createSafeCanvas2D(texSize);
    if (shadowPair) {
        proceduralCanvasActive = true;
        const c = shadowPair.ctx;
        if (typeof c.clearRect === 'function') c.clearRect(0, 0, texSize, texSize);
        const half = texSize * 0.5;
        if (typeof c.createRadialGradient === 'function') {
            const rg = c.createRadialGradient(half, half, texSize * 0.04, half, half, half);
            rg.addColorStop(0, 'rgba(15, 23, 42, 0.52)');
            rg.addColorStop(0.52, 'rgba(15, 23, 42, 0.24)');
            rg.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
            c.fillStyle = rg;
            c.fillRect(0, 0, texSize, texSize);
        } else {
            // Headless minimal 2D mock fallback
            c.fillStyle = 'rgba(15, 23, 42, 0.34)';
            c.fillRect(texSize * 0.18, texSize * 0.18, texSize * 0.64, texSize * 0.64);
        }
        contactShadowMap = registerTex(shadowPair.canvas, {
            repeatX: 1,
            repeatY: 1,
            srgb: false
        });
    }

    // 7. v238 Painterly Layered Ochre-Terracotta Cliff Strata with Chisel Facets & Mossy Rim Highlights
    let painterlyCliffMap = null;
    const cliffPair = createSafeCanvas2D(texSize);
    if (cliffPair) {
        proceduralCanvasActive = true;
        const c = cliffPair.ctx;
        if (typeof c.createLinearGradient === 'function') {
            const g = c.createLinearGradient(0, 0, 0, texSize);
            g.addColorStop(0, '#D49E62');
            g.addColorStop(0.45, '#BA7A45');
            g.addColorStop(0.85, '#965A31');
            g.addColorStop(1, '#7D4726');
            c.fillStyle = g;
        } else {
            c.fillStyle = '#BA7A45';
        }
        c.fillRect(0, 0, texSize, texSize);
        const strataBands = isEco ? 7 : 11;
        const bandH = texSize / strataBands;
        const strataColors = ['#D9A468', '#C6854B', '#B06C3A', '#DFB47A', '#9E5D33'];
        for (let b = 0; b < strataBands; b += 1) {
            const by = b * bandH;
            c.fillStyle = strataColors[b % strataColors.length];
            c.fillRect(0, by, texSize, bandH + 1);
            // Hand-painted chisel facets & sunlit top ledge highlight + umber shadow crease
            const facets = isEco ? 5 : 8;
            const fw = texSize / facets;
            for (let f = 0; f < facets; f += 1) {
                const fx = f * fw + (b % 2) * (fw * 0.35) - fw * 0.2;
                const jag = Math.sin(f * 1.9 + b * 2.3) * 3.2;
                c.fillStyle = 'rgba(255, 236, 198, 0.26)';
                c.fillRect(fx, by + jag, fw * 0.88, Math.max(2, bandH * 0.22));
                c.fillStyle = 'rgba(72, 34, 14, 0.32)';
                c.fillRect(fx, by + bandH - Math.max(2.5, bandH * 0.18) + jag * 0.6, fw * 0.92, Math.max(2.5, bandH * 0.18));
            }
        }
        // Sunlit emerald moss-capped rim highlights near top of cliff ledges
        const mossPads = isEco ? 10 : 20;
        for (let m = 0; m < mossPads; m += 1) {
            const mx = rand() * texSize;
            const my = (m < mossPads * 0.65 ? rand() * (texSize * 0.24) : rand() * (texSize * 0.65));
            const mw = 8 + rand() * (texSize * 0.14);
            const mh = 3 + rand() * 5;
            c.fillStyle = m % 2 === 0 ? 'rgba(74, 178, 92, 0.54)' : 'rgba(134, 212, 104, 0.42)';
            c.fillRect(mx, my, mw, mh);
        }
        painterlyCliffMap = registerTex(cliffPair.canvas, {
            repeatX: Number(opts.cliffRepeatX) || 3,
            repeatY: Number(opts.cliffRepeatY) || 2,
            srgb: true
        });
    }

    // 8. v238 Crisp Sunlit Sandstone Cobblestone Plaza Paver Texture
    let cobblestonePlazaMap = null;
    const plazaPair = createSafeCanvas2D(texSize);
    if (plazaPair) {
        proceduralCanvasActive = true;
        const c = plazaPair.ctx;
        c.fillStyle = '#8F7F6D';
        c.fillRect(0, 0, texSize, texSize);
        const rows = isEco ? 7 : 10;
        const cols = isEco ? 6 : 8;
        const rh = texSize / rows;
        const cw = texSize / cols;
        const paverTones = ['#F4ECDD', '#E8DBC6', '#DFCFAF', '#F8F2E6', '#D7C5A8', '#EDE2CF'];
        for (let r = 0; r < rows; r += 1) {
            const shift = (r % 2) * (cw * 0.5);
            for (let col = -1; col <= cols; col += 1) {
                const pad = Math.max(1.5, texSize * 0.01);
                const px = col * cw + shift + pad;
                const py = r * rh + pad;
                const pw = cw - pad * 2;
                const ph = rh - pad * 2;
                c.fillStyle = paverTones[Math.floor(rand() * paverTones.length)];
                c.fillRect(px, py, pw, ph);
                // Crisp beveled sunlit top edge & soft mortar bottom shadow
                c.fillStyle = 'rgba(255, 255, 255, 0.34)';
                c.fillRect(px, py, pw, Math.max(1.5, ph * 0.16));
                c.fillStyle = 'rgba(92, 72, 50, 0.24)';
                c.fillRect(px, py + ph - Math.max(1.5, ph * 0.16), pw, Math.max(1.5, ph * 0.16));
            }
        }
        // Subtle warm stone grain
        const grains = isEco ? 60 : 120;
        for (let i = 0; i < grains; i += 1) {
            c.fillStyle = i % 2 === 0 ? 'rgba(255, 252, 244, 0.22)' : 'rgba(110, 92, 70, 0.16)';
            c.fillRect(rand() * texSize, rand() * texSize, 2, 2);
        }
        cobblestonePlazaMap = registerTex(plazaPair.canvas, {
            repeatX: Number(opts.plazaRepeat) || 4,
            repeatY: Number(opts.plazaRepeat) || 4,
            srgb: true
        });
    }

    // 9. v238 Shallow-to-Deep Turquoise Coastal Bay Water Radial Depth-Gradient Texture
    let turquoiseBayWaterMap = null;
    const bayPair = createSafeCanvas2D(texSize);
    if (bayPair) {
        proceduralCanvasActive = true;
        const c = bayPair.ctx;
        const half = texSize * 0.5;
        if (typeof c.createRadialGradient === 'function') {
            const rg = c.createRadialGradient(half, half, texSize * 0.06, half, half, half);
            rg.addColorStop(0.0, '#6CE5DC');
            rg.addColorStop(0.24, '#48D6D2');
            rg.addColorStop(0.56, '#169AB8');
            rg.addColorStop(1.0, '#0C5F87');
            c.fillStyle = rg;
        } else {
            c.fillStyle = '#48D6D2';
        }
        c.fillRect(0, 0, texSize, texSize);
        // Subtle painterly sunlit water caustic shimmer strokes
        const ripples = isEco ? 26 : 54;
        for (let i = 0; i < ripples; i += 1) {
            const rx = rand() * texSize;
            const ry = rand() * texSize;
            const rw = 4 + rand() * (texSize * 0.08);
            const rh = 1.5 + rand() * 2.2;
            c.fillStyle = i % 3 === 0 ? 'rgba(224, 255, 252, 0.24)' : 'rgba(125, 240, 236, 0.16)';
            c.fillRect(rx, ry, rw, rh);
        }
        turquoiseBayWaterMap = registerTex(bayPair.canvas, {
            repeatX: 1,
            repeatY: 1,
            srgb: true
        });
    }

    if (useCache && proceduralCanvasActive) {
        if (STORYBOOK_CANVAS_CACHE.size >= MAX_PROCEDURAL_CANVAS_CACHE_ENTRIES) {
            const oldestKey = STORYBOOK_CANVAS_CACHE.keys().next().value;
            if (oldestKey !== undefined) STORYBOOK_CANVAS_CACHE.delete(oldestKey);
        }
        STORYBOOK_CANVAS_CACHE.set(canvasCacheKey, {
            grass: grassPair ? grassPair.canvas : null,
            sand: sandPair ? sandPair.canvas : null,
            plaster: plasterPair ? plasterPair.canvas : null,
            roof: roofPair ? roofPair.canvas : null,
            stream: streamPair ? streamPair.canvas : null,
            shadow: shadowPair ? shadowPair.canvas : null,
            cliff: cliffPair ? cliffPair.canvas : null,
            plaza: plazaPair ? plazaPair.canvas : null,
            bay: bayPair ? bayPair.canvas : null
        });
    }

    const builtMaps = {
        sunlitGrassMap,
        warmSandMap,
        storybookPlasterMap,
        terracottaRoofMap,
        streamWaterMap,
        contactShadowMap,
        painterlyCliffMap,
        cobblestonePlazaMap,
        turquoiseBayWaterMap
    };
    const cacheEntry = {
        refCount: 1,
        proceduralCanvasActive,
        maps: builtMaps,
        textures
    };
    if (threeTexMap && proceduralCanvasActive) {
        threeTexMap.set(texCacheKey, cacheEntry);
    }

    let disposed = false;
    return {
        version: STORYBOOK_PROTOTYPE_VERSION,
        crispWorldVersion: CRISP_WORLD_VERSION,
        graphicsMode: isEco ? 'eco' : 'standard',
        texSize,
        proceduralCanvasActive,
        fromCache: false,
        canvasCacheHit: false,
        ...builtMaps,
        textures,
        dispose() {
            if (disposed) return;
            disposed = true;
            cacheEntry.refCount -= 1;
            if (cacheEntry.refCount <= 0) {
                if (threeTexMap) threeTexMap.delete(texCacheKey);
                for (let i = 0; i < textures.length; i += 1) {
                    const t = textures[i];
                    if (t && !t.__fogDisposed && !t.disposed && typeof t.dispose === 'function') {
                        t.__fogDisposed = true;
                        try { t.dispose(); } catch (_e) {}
                    }
                }
                textures.length = 0;
            }
        }
    };
}

/**
 * v219 — Reusable "Storybook Archipelago" Hero Set-Piece & Island Diorama Builder.
 * Builds a crisp sunlit TorchLabs-inspired island vista cleanly around & beneath a
 * playable Summit Trials course (zero collision with platforms or spawn camera LOS):
 *   1. Layered Tropical Island Base (golden-sand beach rim, animated shoreline foam,
 *      dual warm sunlit emerald grass plateaus & towering emerald mountain peak behind).
 *   2. Cliffside Coastal Lighthouse + Animated Foaming Waterfall + Winding Turquoise Stream.
 *   3. Cozy Sunlit Village Landmarks grounded with soft contact-shadow discs:
 *      Stone-and-Timber Chapel (bell-tower + cross), 2 Cozy Nipa/Timber Cottages with fences,
 *      Central Glowing Campfire with sitting logs & InstancedMesh catenary string lights,
 *      plus Foreground Wooden Pier with a bobbing moored sailboat.
 *   4. 4-5 Turquoise-Ringed Satellite Palm Islets crowned with sculpted Coconut Palms &
 *      mossy coastal boulders, drifting sunlit clouds, warm cream-to-cerulean sky dome,
 *      and soaring coastal birds.
 * Zero per-frame allocations inside update(); 100% GPU cleanup inside dispose().
 */
export function buildStorybookIslandPrototype(THREE, opts = {}) {
    const T = THREE;
    const isEco = String(opts.graphicsMode || (opts.ecoGraphics ? 'eco' : 'standard')) === 'eco';
    const isRestMode = Boolean(opts.isRestMode);
    const baseY = Number.isFinite(Number(opts.baseY)) ? Number(opts.baseY) : -8.6;
    const rand = createSeededPrng(opts.seed || 219101);

    const ownedGeos = [];
    const ownedMats = [];
    const ownedTextures = [];
    const trackGeo = (g) => { if (g) ownedGeos.push(g); return g; };
    const trackMat = (m) => { if (m) ownedMats.push(m); return m; };
    const trackTex = (t) => { if (t) ownedTextures.push(t); return t; };

    const surfaceMaps = createStorybookSurfaceMaps(T, {
        graphicsMode: isEco ? 'eco' : 'standard',
        seed: (Number(opts.seed) || 219001) + 17
    });

    const root = new T.Group();
    root.name = 'StorybookIslandPrototype';
    root.userData.storybookPrototypeVersion = STORYBOOK_PROTOTYPE_VERSION;
    root.userData.graphicsMode = isEco ? 'eco' : 'standard';

    // Shared painterly PBR materials
    const makeStdMat = (cfg) => {
        const clean = { ...cfg };
        if (!clean.map) delete clean.map;
        return trackMat(new T.MeshStandardMaterial(clean));
    };

    const grassMat = makeStdMat({
        color: surfaceMaps.sunlitGrassMap ? 0xFFFFFF : 0x52C066,
        map: surfaceMaps.sunlitGrassMap,
        roughness: 0.84,
        metalness: 0.02
    });
    const meadowBrightMat = makeStdMat({
        color: surfaceMaps.sunlitGrassMap ? 0xECFDF5 : 0x6FD66B,
        map: surfaceMaps.sunlitGrassMap,
        roughness: 0.82,
        metalness: 0.02
    });
    const peakEmeraldMat = makeStdMat({
        color: 0x2F9E5B,
        roughness: 0.86,
        metalness: 0.02,
        flatShading: true
    });
    const sandMat = makeStdMat({
        color: surfaceMaps.warmSandMap ? 0xFFFFFF : 0xF1D9A9,
        map: surfaceMaps.warmSandMap,
        roughness: 0.88,
        metalness: 0.02
    });
    const plasterMat = makeStdMat({
        color: surfaceMaps.storybookPlasterMap ? 0xFFFFFF : 0xFAF2E4,
        map: surfaceMaps.storybookPlasterMap,
        roughness: 0.78,
        metalness: 0.03
    });
    const roofMat = makeStdMat({
        color: surfaceMaps.terracottaRoofMap ? 0xFFFFFF : 0xD16036,
        map: surfaceMaps.terracottaRoofMap,
        roughness: 0.74,
        metalness: 0.05
    });
    const timberMat = makeStdMat({ color: 0x9C6235, roughness: 0.82, metalness: 0.04 });
    const darkTimberMat = makeStdMat({ color: 0x5B361A, roughness: 0.86, metalness: 0.04 });
    const stoneCliffMat = makeStdMat({ color: 0x8F8A7E, roughness: 0.9, metalness: 0.03, flatShading: true });
    const mossyBoulderMat = makeStdMat({ color: 0x6D8C6E, roughness: 0.88, metalness: 0.03, flatShading: true });
    const lagoonMat = makeStdMat({
        color: 0x22D3EE,
        emissive: 0x06B6D4,
        emissiveIntensity: isRestMode ? 0.16 : 0.28,
        transparent: true,
        opacity: 0.76,
        roughness: 0.24,
        metalness: 0.12
    });
    const foamMat = makeStdMat({
        color: 0xFFFFFF,
        emissive: 0xE0F2FE,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.82,
        roughness: 0.45
    });
    const streamMat = makeStdMat({
        color: surfaceMaps.streamWaterMap ? 0xFFFFFF : 0x22D3EE,
        map: surfaceMaps.streamWaterMap,
        emissive: 0x0EA5E9,
        emissiveIntensity: 0.42,
        transparent: true,
        opacity: 0.9,
        roughness: 0.2,
        side: T.DoubleSide
    });
    const warmWindowMat = makeStdMat({
        color: 0xFEF3C7,
        emissive: 0xF59E0B,
        emissiveIntensity: isRestMode ? 2.05 : 1.45,
        roughness: 0.22
    });
    const goldAccentMat = makeStdMat({
        color: 0xFDE047,
        emissive: 0xD97706,
        emissiveIntensity: 0.55,
        roughness: 0.3,
        metalness: 0.62
    });
    const amberBandMat = makeStdMat({ color: 0xEA580C, roughness: 0.66, metalness: 0.05 });
    const whiteTrimMat = makeStdMat({ color: 0xFFFDF7, roughness: 0.72, metalness: 0.03 });
    const sailCreamMat = makeStdMat({ color: 0xFFFBEB, roughness: 0.58, side: T.DoubleSide });
    const contactShadowMat = trackMat(new T.MeshBasicMaterial({
        color: surfaceMaps.contactShadowMap ? 0xFFFFFF : 0x0F172A,
        map: surfaceMaps.contactShadowMap || undefined,
        transparent: true,
        opacity: surfaceMaps.contactShadowMap ? 0.86 : 0.26,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
    }));
    const shadowDiscGeo = trackGeo(new T.CircleGeometry(1.0, isEco ? 10 : 16));

    const addContactShadow = (parent, x, y, z, rx = 1.6, rz = 1.6) => {
        const sh = new T.Mesh(shadowDiscGeo, contactShadowMat);
        sh.rotation.x = -Math.PI * 0.5;
        sh.position.set(x, y + 0.045, z);
        sh.scale.set(rx, rz, 1);
        sh.receiveShadow = false;
        sh.userData.isContactShadow = true;
        parent.add(sh);
        return sh;
    };

    const makeRockGeo = (r) => (typeof T.DodecahedronGeometry === 'function'
        ? trackGeo(new T.DodecahedronGeometry(r, 0))
        : trackGeo(new T.SphereGeometry(r, 7, 5)));

    // =========================================================================
    // 1. WARM GOLDEN-CREAM-TO-CERULEAN SKY DOME
    // =========================================================================
    let skyTex = null;
    const skyCanvasPair = createSafeCanvas2D(isEco ? 128 : 256);
    if (skyCanvasPair) {
        const sc = skyCanvasPair.ctx;
        const sz = isEco ? 128 : 256;
        if (typeof sc.createLinearGradient === 'function') {
            const sg = sc.createLinearGradient(0, 0, 0, sz);
            if (isRestMode) {
                sg.addColorStop(0.0, '#132043');
                sg.addColorStop(0.45, '#253D6E');
                sg.addColorStop(0.72, '#4C5C87');
                sg.addColorStop(1.0, '#D9A773');
            } else {
                sg.addColorStop(0.0, '#1A85D8');
                sg.addColorStop(0.38, '#55B9F0');
                sg.addColorStop(0.68, '#B8E8FA');
                sg.addColorStop(0.86, '#FDEFD4');
                sg.addColorStop(1.0, '#FBE2B4');
            }
            sc.fillStyle = sg;
        } else {
            sc.fillStyle = isRestMode ? '#253D6E' : '#55B9F0';
        }
        sc.fillRect(0, 0, sz, sz);
        skyTex = trackTex(wrapCanvasTexture(T, skyCanvasPair.canvas, { repeatX: 1, repeatY: 1, srgb: true }));
    }
    const skyDomeMat = trackMat(new T.MeshBasicMaterial({
        color: skyTex ? 0xFFFFFF : (isRestMode ? 0x253D6E : 0x67C8F5),
        map: skyTex || undefined,
        side: T.BackSide !== undefined ? T.BackSide : T.DoubleSide,
        depthWrite: false
    }));
    const skyDomeMesh = new T.Mesh(
        trackGeo(new T.SphereGeometry(175, isEco ? 14 : 22, isEco ? 10 : 14)),
        skyDomeMat
    );
    skyDomeMesh.name = 'StorybookSkyDome';
    skyDomeMesh.position.set(0, 6, -34);
    root.add(skyDomeMesh);

    // =========================================================================
    // 2. LAYERED TROPICAL ISLAND BASE & SUNLIT EMERALD MOUNTAIN PEAK
    //    Positioned cleanly beneath the course (Y <= -4.2 under platforms)
    // =========================================================================
    const islandBaseGroup = new T.Group();
    islandBaseGroup.name = 'StorybookIslandBase';
    islandBaseGroup.position.set(0, baseY, -36);

    // Shallow turquoise lagoon halo
    const lagoonDisc = new T.Mesh(
        trackGeo(new T.CylinderGeometry(54, 56, 0.25, isEco ? 18 : 28)),
        lagoonMat
    );
    lagoonDisc.position.set(0, 0.1, 0);
    islandBaseGroup.add(lagoonDisc);

    // Animated crisp white shoreline foam ring
    const foamRingMesh = new T.Mesh(
        trackGeo(new T.TorusGeometry(43.2, 0.85, 6, isEco ? 22 : 36)),
        foamMat
    );
    foamRingMesh.rotation.x = Math.PI * 0.5;
    foamRingMesh.position.set(0, 0.28, 0);
    islandBaseGroup.add(foamRingMesh);

    // Sculpted golden-sand beach rim
    const beachRim = new T.Mesh(
        trackGeo(new T.CylinderGeometry(39.5, 43.0, 1.8, isEco ? 18 : 28)),
        sandMat
    );
    beachRim.position.set(0, 0.9, 0);
    islandBaseGroup.add(beachRim);

    // Warm sunlit emerald grass lower plateau (topY = baseY + 3.4 = -5.2)
    const lowerPlateau = new T.Mesh(
        trackGeo(new T.CylinderGeometry(32.5, 36.2, 1.65, isEco ? 16 : 26)),
        grassMat
    );
    lowerPlateau.position.set(0, 2.58, -1.5);
    islandBaseGroup.add(lowerPlateau);

    // Second warm meadow upper terrace (offset clear beneath platforms, topY = baseY + 4.35 = -4.25)
    const upperPlateau = new T.Mesh(
        trackGeo(new T.CylinderGeometry(19.0, 22.8, 1.15, isEco ? 14 : 22)),
        meadowBrightMat
    );
    upperPlateau.position.set(-10.5, 3.82, -14.0);
    islandBaseGroup.add(upperPlateau);

    // Tall sunlit emerald mountain peak behind the course (world Z ≈ -96, clear of Goal at -66.5)
    const mountainGroup = new T.Group();
    mountainGroup.name = 'StorybookEmeraldPeak';
    mountainGroup.position.set(2, 1.5, -60);
    const mainPeak = new T.Mesh(trackGeo(new T.ConeGeometry(24, 34, isEco ? 7 : 10)), peakEmeraldMat);
    mainPeak.position.set(0, 16.5, 0);
    const shoulderW = new T.Mesh(trackGeo(new T.ConeGeometry(16, 23, isEco ? 7 : 9)), grassMat);
    shoulderW.position.set(-17, 11.0, 8);
    const shoulderE = new T.Mesh(trackGeo(new T.ConeGeometry(15, 21, isEco ? 7 : 9)), meadowBrightMat);
    shoulderE.position.set(18, 10.0, 9);
    const cragShelf = new T.Mesh(makeRockGeo(6.4), stoneCliffMat);
    cragShelf.position.set(-7, 6.2, 14);
    cragShelf.scale.set(1.5, 0.85, 1.1);
    mountainGroup.add(mainPeak, shoulderW, shoulderE, cragShelf);
    islandBaseGroup.add(mountainGroup);

    root.add(islandBaseGroup);

    // =========================================================================
    // 3. CLIFFSIDE COASTAL LIGHTHOUSE + CASCADING WATERFALL + WINDING STREAM
    //    Perched on East-North headland (world x ≈ 34, z ≈ -24) — clear of Leg 1-2
    // =========================================================================
    const lighthouseWaterfallGroup = new T.Group();
    lighthouseWaterfallGroup.name = 'StorybookLighthouseWaterfall';
    lighthouseWaterfallGroup.position.set(34, baseY, -24);

    // Sculpted coastal rocky headland cliff
    const cliffBase = new T.Mesh(trackGeo(new T.CylinderGeometry(7.2, 10.4, 5.4, 8)), stoneCliffMat);
    cliffBase.position.set(0, 2.7, 0);
    const cliffCap = new T.Mesh(trackGeo(new T.CylinderGeometry(6.8, 7.6, 1.2, 8)), grassMat);
    cliffCap.position.set(0, 5.7, 0);
    const cliffButtress = new T.Mesh(makeRockGeo(4.2), stoneCliffMat);
    cliffButtress.position.set(-4.2, 2.6, 2.4);
    cliffButtress.scale.set(1.15, 1.35, 0.95);
    lighthouseWaterfallGroup.add(cliffBase, cliffCap, cliffButtress);

    // Painted White-and-Amber Coastal Lighthouse atop the headland
    const lhGroup = new T.Group();
    lhGroup.name = 'StorybookCoastalLighthouse';
    lhGroup.position.set(0.6, 6.25, -0.4);
    addContactShadow(lhGroup, 0, 0, 0, 2.8, 2.8);

    const lhPlinth = new T.Mesh(trackGeo(new T.CylinderGeometry(2.1, 2.45, 0.95, 10)), stoneCliffMat);
    lhPlinth.position.set(0, 0.48, 0);
    lhGroup.add(lhPlinth);
    const bandCount = 5;
    const bandH = 1.65;
    for (let b = 0; b < bandCount; b += 1) {
        const rBot = 1.92 - b * 0.14;
        const rTop = 1.92 - (b + 1) * 0.14;
        const band = new T.Mesh(
            trackGeo(new T.CylinderGeometry(rTop, rBot, bandH + 0.03, 12)),
            b % 2 === 1 ? amberBandMat : whiteTrimMat
        );
        band.position.set(0, 0.95 + (b + 0.5) * bandH, 0);
        lhGroup.add(band);
    }
    const galleryY = 0.95 + bandCount * bandH;
    const lhGallery = new T.Mesh(trackGeo(new T.CylinderGeometry(1.68, 1.48, 0.36, 12)), darkTimberMat);
    lhGallery.position.set(0, galleryY + 0.18, 0);
    const lhLantern = new T.Mesh(trackGeo(new T.CylinderGeometry(1.08, 1.12, 1.5, 10)), warmWindowMat);
    lhLantern.position.set(0, galleryY + 1.05, 0);
    const lhRoof = new T.Mesh(trackGeo(new T.ConeGeometry(1.52, 1.55, 10)), roofMat);
    lhRoof.position.set(0, galleryY + 2.5, 0);
    const lhFinial = new T.Mesh(trackGeo(new T.SphereGeometry(0.24, 7, 6)), goldAccentMat);
    lhFinial.position.set(0, galleryY + 3.35, 0);
    lhGroup.add(lhGallery, lhLantern, lhRoof, lhFinial);

    // Rotating Volumetric Golden Lighthouse Beam
    const lighthouseBeamPivot = new T.Group();
    lighthouseBeamPivot.position.set(0, galleryY + 1.05, 0);
    const beamMat = trackMat(new T.MeshBasicMaterial({
        color: 0xFEF08A,
        transparent: true,
        opacity: isRestMode ? 0.34 : 0.22,
        side: T.DoubleSide,
        depthWrite: false
    }));
    const beamGeo = trackGeo(new T.ConeGeometry(2.6, 18.0, 10, 1, true));
    const beamA = new T.Mesh(beamGeo, beamMat);
    beamA.rotation.z = Math.PI * 0.5;
    beamA.position.set(9.5, 0, 0);
    const beamB = new T.Mesh(beamGeo, beamMat);
    beamB.rotation.z = -Math.PI * 0.5;
    beamB.position.set(-9.5, 0, 0);
    lighthouseBeamPivot.add(beamA, beamB);
    lhGroup.add(lighthouseBeamPivot);
    lighthouseWaterfallGroup.add(lhGroup);

    // Animated Cascading Waterfall spilling down the inner headland cliff
    const wfSheet = new T.Mesh(trackGeo(new T.PlaneGeometry(3.2, 5.6)), streamMat);
    wfSheet.position.set(-6.1, 3.3, 0.8);
    wfSheet.rotation.y = -Math.PI * 0.48;
    wfSheet.rotation.x = 0.16;
    lighthouseWaterfallGroup.add(wfSheet);

    // Plunge pool & foaming spray mist puffs
    const plungePool = new T.Mesh(trackGeo(new T.CylinderGeometry(3.4, 3.6, 0.22, 14)), streamMat);
    plungePool.position.set(-7.6, 1.85, 1.4);
    const plungeFoam = new T.Mesh(trackGeo(new T.TorusGeometry(2.15, 0.35, 6, 16)), foamMat);
    plungeFoam.rotation.x = Math.PI * 0.5;
    plungeFoam.position.set(-7.6, 1.98, 1.4);
    lighthouseWaterfallGroup.add(plungePool, plungeFoam);

    const waterfallMistPuffs = [];
    const mistGeo = trackGeo(new T.SphereGeometry(0.62, 7, 5));
    const mistCount = isEco ? 3 : 6;
    for (let mi = 0; mi < mistCount; mi += 1) {
        const puff = new T.Mesh(mistGeo, foamMat);
        const mx = -7.0 + (mi % 3 - 1) * 0.95;
        const mz = 0.6 + Math.floor(mi / 3) * 1.1;
        puff.position.set(mx, 2.25 + (mi % 2) * 0.4, mz);
        lighthouseWaterfallGroup.add(puff);
        waterfallMistPuffs.push({ mesh: puff, baseY: 2.2, phase: mi * 1.05 });
    }

    // Winding Turquoise Stream cutting across the meadow & beach into the sea
    const streamWaypoints = [
        [-7.6, 1.9, 2.8, 2.7, 6.2, 0.24],
        [-9.2, 1.88, 9.0, 2.9, 7.0, 0.32],
        [-11.6, 1.84, 15.8, 3.2, 7.4, 0.22],
        [-13.4, 1.52, 23.0, 3.8, 7.6, 0.14],
        [-14.6, 0.85, 30.2, 4.8, 7.8, 0.08]
    ];
    for (let si = 0; si < streamWaypoints.length; si += 1) {
        const [sx, sy, sz, sw, sl, yaw] = streamWaypoints[si];
        const seg = new T.Mesh(trackGeo(new T.PlaneGeometry(sw, sl)), streamMat);
        seg.rotation.x = -Math.PI * 0.5;
        seg.rotation.z = yaw;
        seg.position.set(sx, sy, sz);
        lighthouseWaterfallGroup.add(seg);
    }

    root.add(lighthouseWaterfallGroup);

    // =========================================================================
    // 4. COZY SUNLIT VILLAGE LANDMARKS (GROUNDED WITH SOFT CONTACT SHADOWS)
    //    Positioned on West-South sunlit village terrace (world x ∈ [-31, -15], z ∈ [-24, 0])
    // =========================================================================
    const villageGroup = new T.Group();
    villageGroup.name = 'StorybookVillage';
    const villageY = baseY + 3.4;

    // --- 4A. Stone-and-Timber Chapel (with bell-tower, cross & glowing windows) ---
    const chapelGroup = new T.Group();
    chapelGroup.name = 'StorybookChapel';
    chapelGroup.position.set(-24, villageY, -14);
    chapelGroup.rotation.y = 0.52;
    addContactShadow(chapelGroup, 0, 0, 0, 4.2, 5.2);

    const chapelPlinth = new T.Mesh(trackGeo(new T.BoxGeometry(5.6, 0.55, 7.4)), stoneCliffMat);
    chapelPlinth.position.set(0, 0.28, 0);
    const chapelNave = new T.Mesh(trackGeo(new T.BoxGeometry(5.0, 3.2, 6.8)), plasterMat);
    chapelNave.position.set(0, 2.1, 0);
    const chapelRoofL = new T.Mesh(trackGeo(new T.BoxGeometry(3.45, 0.24, 7.6)), roofMat);
    chapelRoofL.position.set(-1.42, 4.55, 0);
    chapelRoofL.rotation.z = 0.62;
    const chapelRoofR = new T.Mesh(trackGeo(new T.BoxGeometry(3.45, 0.24, 7.6)), roofMat);
    chapelRoofR.position.set(1.42, 4.55, 0);
    chapelRoofR.rotation.z = -0.62;
    const chapelRidge = new T.Mesh(trackGeo(new T.BoxGeometry(0.28, 0.28, 7.8)), darkTimberMat);
    chapelRidge.position.set(0, 5.55, 0);

    // Arched timber doorway + glowing amber stained windows
    const doorRect = new T.Mesh(trackGeo(new T.BoxGeometry(1.45, 1.85, 0.2)), darkTimberMat);
    doorRect.position.set(0, 1.48, 3.44);
    const doorArch = new T.Mesh(trackGeo(new T.CylinderGeometry(0.72, 0.72, 0.22, 12)), darkTimberMat);
    doorArch.rotation.x = Math.PI * 0.5;
    doorArch.position.set(0, 2.38, 3.44);
    const roseWindow = new T.Mesh(trackGeo(new T.CircleGeometry(0.55, 12)), warmWindowMat);
    roseWindow.position.set(0, 3.55, 3.46);
    chapelGroup.add(chapelPlinth, chapelNave, chapelRoofL, chapelRoofR, chapelRidge, doorRect, doorArch, roseWindow);

    const winGeo = trackGeo(new T.BoxGeometry(0.18, 1.25, 0.72));
    for (const wx of [-2.54, 2.54]) {
        for (const wz of [-1.7, 0.0, 1.7]) {
            const wMesh = new T.Mesh(winGeo, warmWindowMat);
            wMesh.position.set(wx, 2.2, wz);
            chapelGroup.add(wMesh);
        }
    }

    // Bell-Tower with warm belfry & golden cross
    const bellTower = new T.Mesh(trackGeo(new T.BoxGeometry(2.15, 3.4, 2.15)), plasterMat);
    bellTower.position.set(0, 6.2, 2.0);
    const belfryGlow = new T.Mesh(trackGeo(new T.BoxGeometry(1.42, 1.25, 2.24)), warmWindowMat);
    belfryGlow.position.set(0, 6.9, 2.0);
    const bellSpire = new T.Mesh(trackGeo(new T.ConeGeometry(1.75, 2.45, 4)), roofMat);
    bellSpire.rotation.y = Math.PI * 0.25;
    bellSpire.position.set(0, 9.1, 2.0);
    const crossVert = new T.Mesh(trackGeo(new T.BoxGeometry(0.16, 1.35, 0.16)), goldAccentMat);
    crossVert.position.set(0, 10.9, 2.0);
    const crossHoriz = new T.Mesh(trackGeo(new T.BoxGeometry(0.85, 0.16, 0.16)), goldAccentMat);
    crossHoriz.position.set(0, 11.18, 2.0);
    chapelGroup.add(bellTower, belfryGlow, bellSpire, crossVert, crossHoriz);
    villageGroup.add(chapelGroup);

    // --- 4B. Two Cozy Nipa/Timber Cottages with Low Wooden Fences ---
    const cottagesGroup = new T.Group();
    cottagesGroup.name = 'StorybookCottages';
    const cottageSpecs = [
        { x: -29.5, z: -4.2, rotY: 0.78, scale: 1.0 },
        { x: -17.5, z: -22.0, rotY: 0.18, scale: 0.94 }
    ];
    const fencePostGeo = trackGeo(new T.CylinderGeometry(0.06, 0.07, 0.72, 5));
    const fenceRailGeo = trackGeo(new T.BoxGeometry(1.25, 0.08, 0.08));

    for (let ci = 0; ci < cottageSpecs.length; ci += 1) {
        const sp = cottageSpecs[ci];
        const cot = new T.Group();
        cot.position.set(sp.x, villageY, sp.z);
        cot.rotation.y = sp.rotY;
        cot.scale.set(sp.scale, sp.scale, sp.scale);
        addContactShadow(cot, 0, 0, 0, 3.1, 2.8);

        const baseDeck = new T.Mesh(trackGeo(new T.BoxGeometry(4.2, 0.42, 3.6)), timberMat);
        baseDeck.position.set(0, 0.21, 0);
        const walls = new T.Mesh(trackGeo(new T.BoxGeometry(3.8, 2.2, 3.2)), plasterMat);
        walls.position.set(0, 1.5, 0);
        const roof = new T.Mesh(trackGeo(new T.ConeGeometry(3.15, 2.15, 4)), roofMat);
        roof.rotation.y = Math.PI * 0.25;
        roof.scale.set(1.12, 1.0, 0.96);
        roof.position.set(0, 3.6, 0);
        const door = new T.Mesh(trackGeo(new T.BoxGeometry(0.95, 1.52, 0.14)), darkTimberMat);
        door.position.set(0, 1.15, 1.62);
        const winL = new T.Mesh(trackGeo(new T.BoxGeometry(0.75, 0.75, 0.14)), warmWindowMat);
        winL.position.set(-1.15, 1.58, 1.62);
        const winR = new T.Mesh(trackGeo(new T.BoxGeometry(0.75, 0.75, 0.14)), warmWindowMat);
        winR.position.set(1.15, 1.58, 1.62);
        const stoop = new T.Mesh(trackGeo(new T.BoxGeometry(1.4, 0.2, 0.72)), timberMat);
        stoop.position.set(0, 0.18, 2.1);
        cot.add(baseDeck, walls, roof, door, winL, winR, stoop);

        // Low rustic wooden fence flanking front yard
        for (const side of [-1, 1]) {
            const p1 = new T.Mesh(fencePostGeo, timberMat);
            p1.position.set(side * 1.45, 0.36, 2.45);
            const p2 = new T.Mesh(fencePostGeo, timberMat);
            p2.position.set(side * 2.55, 0.36, 2.45);
            const rTop = new T.Mesh(fenceRailGeo, timberMat);
            rTop.position.set(side * 2.0, 0.56, 2.45);
            const rBot = new T.Mesh(fenceRailGeo, timberMat);
            rBot.position.set(side * 2.0, 0.28, 2.45);
            cot.add(p1, p2, rTop, rBot);
        }
        cottagesGroup.add(cot);
    }
    villageGroup.add(cottagesGroup);

    // --- 4C. Central Glowing Campfire, Sitting Logs & InstancedMesh Festival String Lights ---
    const campfireGroup = new T.Group();
    campfireGroup.name = 'StorybookCampfirePlaza';
    campfireGroup.position.set(-21, villageY, -6);
    addContactShadow(campfireGroup, 0, 0, 0, 3.6, 3.6);

    // Stone hearth ring
    const hearthStoneGeo = makeRockGeo(0.32);
    for (let hi = 0; hi < 8; hi += 1) {
        const ha = (hi / 8) * Math.PI * 2;
        const st = new T.Mesh(hearthStoneGeo, stoneCliffMat);
        st.position.set(Math.cos(ha) * 1.05, 0.2, Math.sin(ha) * 1.05);
        st.scale.set(1.1, 0.72, 1.0);
        campfireGroup.add(st);
    }
    // Crossed firewood logs + glowing embers + layered flames
    const fireLogGeo = trackGeo(new T.CylinderGeometry(0.11, 0.13, 1.5, 6));
    for (let li = 0; li < 3; li += 1) {
        const fl = new T.Mesh(fireLogGeo, darkTimberMat);
        fl.rotation.z = Math.PI * 0.42;
        fl.rotation.y = (li / 3) * Math.PI;
        fl.position.set(0, 0.24, 0);
        campfireGroup.add(fl);
    }
    const flameOuterMat = makeStdMat({
        color: 0xF97316,
        emissive: 0xEA580C,
        emissiveIntensity: 2.05,
        transparent: true,
        opacity: 0.92,
        roughness: 0.3
    });
    const flameCoreMat = makeStdMat({
        color: 0xFEF9C3,
        emissive: 0xFDE047,
        emissiveIntensity: 2.5,
        roughness: 0.2
    });
    const campfireOuterFlame = new T.Mesh(trackGeo(new T.ConeGeometry(0.48, 1.38, 7)), flameOuterMat);
    campfireOuterFlame.position.set(0, 0.85, 0);
    const campfireCoreFlame = new T.Mesh(trackGeo(new T.ConeGeometry(0.24, 0.92, 6)), flameCoreMat);
    campfireCoreFlame.position.set(0, 0.72, 0);
    campfireGroup.add(campfireOuterFlame, campfireCoreFlame);

    // 4 Rustic Sitting Logs around campfire
    const seatLogGeo = trackGeo(new T.CylinderGeometry(0.28, 0.3, 2.05, 8));
    for (let si = 0; si < 4; si += 1) {
        const sa = (si / 4) * Math.PI * 2 + Math.PI * 0.25;
        const seat = new T.Mesh(seatLogGeo, timberMat);
        seat.position.set(Math.cos(sa) * 2.85, 0.28, Math.sin(sa) * 2.85);
        seat.rotation.z = Math.PI * 0.5;
        seat.rotation.y = -sa + Math.PI * 0.5;
        campfireGroup.add(seat);
    }

    // Tall wooden festival posts draped with catenary string lights (InstancedMesh bulbs)
    const lightPosts = [
        [-4.8, 3.6], [4.6, 3.4], [5.2, -3.2], [-2.2, -5.2], [-5.8, -1.6]
    ];
    const postH = 3.65;
    const stringPostGeo = trackGeo(new T.CylinderGeometry(0.1, 0.14, postH, 6));
    const cordGeo = trackGeo(new T.BoxGeometry(1.0, 0.035, 0.035));
    for (let pi = 0; pi < lightPosts.length; pi += 1) {
        const [px, pz] = lightPosts[pi];
        const post = new T.Mesh(stringPostGeo, darkTimberMat);
        post.position.set(px, postH * 0.5, pz);
        campfireGroup.add(post);
    }

    const bulbsPerSpan = isEco ? 4 : 7;
    const totalBulbs = lightPosts.length * bulbsPerSpan;
    const bulbGeo = trackGeo(new T.SphereGeometry(0.14, 6, 5));
    const stringBulbMat = makeStdMat({
        color: 0xFEF9C3,
        emissive: 0xFBBF24,
        emissiveIntensity: isRestMode ? 2.4 : 1.75,
        roughness: 0.2
    });
    const stringLightsMesh = new T.InstancedMesh(bulbGeo, stringBulbMat, totalBulbs);
    stringLightsMesh.name = 'StorybookStringLights';
    const scratchDummy = new T.Object3D();
    let bulbIdx = 0;
    for (let pi = 0; pi < lightPosts.length; pi += 1) {
        const [ax, az] = lightPosts[pi];
        const [bx, bz] = lightPosts[(pi + 1) % lightPosts.length];
        const spanLen = Math.hypot(bx - ax, bz - az);
        const midX = (ax + bx) * 0.5;
        const midZ = (az + bz) * 0.5;
        const cord = new T.Mesh(cordGeo, darkTimberMat);
        cord.position.set(midX, postH - 0.36, midZ);
        cord.scale.set(spanLen, 1, 1);
        cord.rotation.y = -Math.atan2(bz - az, bx - ax);
        campfireGroup.add(cord);

        for (let bi = 0; bi < bulbsPerSpan; bi += 1) {
            const u = (bi + 1) / (bulbsPerSpan + 1);
            const lx = ax + (bx - ax) * u;
            const lz = az + (bz - az) * u;
            const sag = Math.sin(u * Math.PI) * 0.72;
            const ly = postH - 0.14 - sag;
            scratchDummy.position.set(lx, ly, lz);
            scratchDummy.rotation.set(0, 0, 0);
            scratchDummy.scale.set(1, 1, 1);
            scratchDummy.updateMatrix();
            stringLightsMesh.setMatrixAt(bulbIdx, scratchDummy.matrix);
            bulbIdx += 1;
        }
    }
    if (stringLightsMesh.instanceMatrix) stringLightsMesh.instanceMatrix.needsUpdate = true;
    campfireGroup.add(stringLightsMesh);
    villageGroup.add(campfireGroup);
    root.add(villageGroup);

    // =========================================================================
    // 5. FOREGROUND WOODEN PIER & BOBBING MOORED SAILBOAT
    //    Right foreground beach (world x ≈ 14..22, z ≈ 10..20) — zero spawn LOS block
    // =========================================================================
    const pierSailboatGroup = new T.Group();
    pierSailboatGroup.name = 'StorybookPierSailboat';
    pierSailboatGroup.position.set(15.5, baseY, 12.5);

    const pierGroup = new T.Group();
    pierGroup.rotation.y = 0.42;
    const pierDeck = new T.Mesh(trackGeo(new T.BoxGeometry(3.2, 0.28, 11.5)), timberMat);
    pierDeck.position.set(0, 1.95, 2.5);
    pierGroup.add(pierDeck);

    const pilingGeo = trackGeo(new T.CylinderGeometry(0.18, 0.2, 3.2, 6));
    const bollardGeo = trackGeo(new T.CylinderGeometry(0.14, 0.16, 0.65, 6));
    for (let pz = -2.2; pz <= 7.8; pz += 3.2) {
        for (const px of [-1.35, 1.35]) {
            const pile = new T.Mesh(pilingGeo, darkTimberMat);
            pile.position.set(px, 0.8, pz);
            const bol = new T.Mesh(bollardGeo, darkTimberMat);
            bol.position.set(px, 2.35, pz);
            pierGroup.add(pile, bol);
        }
    }
    // Warm pier end lantern post
    const pierPost = new T.Mesh(trackGeo(new T.CylinderGeometry(0.08, 0.1, 2.2, 6)), darkTimberMat);
    pierPost.position.set(-1.35, 3.15, 7.6);
    const pierLantern = new T.Mesh(trackGeo(new T.OctahedronGeometry(0.28, 0)), warmWindowMat);
    pierLantern.position.set(-1.35, 4.35, 7.6);
    pierGroup.add(pierPost, pierLantern);
    pierSailboatGroup.add(pierGroup);

    // Charming Bobbing Moored Sailboat beside the pier
    const mooredSailboatGroup = new T.Group();
    mooredSailboatGroup.name = 'StorybookMooredSailboat';
    mooredSailboatGroup.position.set(5.4, 0.42, 6.2);
    mooredSailboatGroup.rotation.y = -0.58;
    const boatHull = new T.Mesh(trackGeo(new T.BoxGeometry(1.7, 0.65, 3.8)), timberMat);
    boatHull.position.set(0, 0.22, 0);
    const boatBow = new T.Mesh(trackGeo(new T.ConeGeometry(0.92, 1.55, 4)), timberMat);
    boatBow.rotation.x = Math.PI * 0.5;
    boatBow.rotation.y = Math.PI * 0.25;
    boatBow.position.set(0, 0.25, 2.55);
    const boatTrim = new T.Mesh(trackGeo(new T.BoxGeometry(1.78, 0.14, 3.85)), whiteTrimMat);
    boatTrim.position.set(0, 0.52, 0);
    const boatMast = new T.Mesh(trackGeo(new T.CylinderGeometry(0.07, 0.1, 4.4, 6)), darkTimberMat);
    boatMast.position.set(0, 2.45, 0.25);
    const boatMainSail = new T.Mesh(trackGeo(new T.PlaneGeometry(2.1, 3.1)), sailCreamMat);
    boatMainSail.position.set(0.18, 2.65, -0.78);
    boatMainSail.rotation.y = Math.PI * 0.44;
    const boatJibSail = new T.Mesh(trackGeo(new T.PlaneGeometry(1.25, 2.2)), amberBandMat);
    boatJibSail.position.set(-0.1, 2.25, 1.12);
    boatJibSail.rotation.y = Math.PI * 0.48;
    mooredSailboatGroup.add(boatHull, boatBow, boatTrim, boatMast, boatMainSail, boatJibSail);
    pierSailboatGroup.add(mooredSailboatGroup);
    root.add(pierSailboatGroup);

    // =========================================================================
    // 6. SATELLITE PALM ISLETS, SCULPTED COCONUT PALMS & INSTANCED FLORA
    // =========================================================================
    const satelliteIsletsGroup = new T.Group();
    satelliteIsletsGroup.name = 'StorybookSatelliteIslets';
    const isletSpecs = isEco
        ? [
            { x: -44, z: 14, rad: 6.4, palms: 2 },
            { x: 44, z: 12, rad: 6.8, palms: 2 },
            { x: -48, z: -42, rad: 7.4, palms: 2 },
            { x: 46, z: -54, rad: 7.0, palms: 2 }
        ]
        : [
            { x: -44, z: 14, rad: 6.8, palms: 2 },
            { x: 44, z: 12, rad: 7.2, palms: 2 },
            { x: -48, z: -42, rad: 7.8, palms: 3 },
            { x: 46, z: -54, rad: 7.4, palms: 2 },
            { x: -36, z: -84, rad: 8.2, palms: 2 }
        ];

    let palmCount = 0;
    const boulderGeo = makeRockGeo(1.0);

    for (let ii = 0; ii < isletSpecs.length; ii += 1) {
        const sp = isletSpecs[ii];
        const islet = new T.Group();
        islet.position.set(sp.x, baseY, sp.z);

        const isoLagoon = new T.Mesh(trackGeo(new T.CylinderGeometry(sp.rad * 1.48, sp.rad * 1.56, 0.2, 14)), lagoonMat);
        isoLagoon.position.set(0, 0.08, 0);
        const isoSand = new T.Mesh(trackGeo(new T.CylinderGeometry(sp.rad * 0.92, sp.rad * 1.12, 1.35, 12)), sandMat);
        isoSand.position.set(0, 0.68, 0);
        const isoGrass = new T.Mesh(trackGeo(new T.CylinderGeometry(sp.rad * 0.66, sp.rad * 0.82, 0.85, 10)), grassMat);
        isoGrass.position.set(0, 1.58, 0);
        islet.add(isoLagoon, isoSand, isoGrass);

        // Mossy coastal boulders on islet shore
        for (let bi = 0; bi < 2; bi += 1) {
            const ba = bi * 2.4 + ii;
            const rock = new T.Mesh(boulderGeo, mossyBoulderMat);
            rock.position.set(Math.cos(ba) * sp.rad * 0.72, 1.15, Math.sin(ba) * sp.rad * 0.72);
            rock.scale.set(1.15, 0.78, 0.95);
            islet.add(rock);
        }

        // Sculpted arched Coconut Palms (curved ringed trunk + arched V-folded fronds + coconuts)
        for (let pi = 0; pi < sp.palms; pi += 1) {
            const pa = (pi / sp.palms) * Math.PI * 2 + ii * 0.8;
            const palm = buildCurvedCoconutPalm(T, null, {
                x: Math.cos(pa) * sp.rad * 0.34,
                y: 1.95,
                z: Math.sin(pa) * sp.rad * 0.34,
                leanYaw: pa,
                lean: 0.78,
                scale: 1.05 + (pi % 2) * 0.16,
                graphicsMode: isEco ? 'eco' : 'standard'
            });
            islet.add(palm);
            palmCount += 1;
        }
        satelliteIsletsGroup.add(islet);
    }
    root.add(satelliteIsletsGroup);

    // Main Island Perimeter Palms, Mossy Boulders & Instanced Meadow Flora
    const floraGroup = new T.Group();
    floraGroup.name = 'StorybookFlora';
    const mainPalmCoords = isEco
        ? [[-33, 2], [-15, 4], [26, 4], [-34, -22], [29, -44]]
        : [[-33, 2], [-22, 4], [-13, 3], [26, 4], [-34, -22], [-31, -34], [29, -44], [26, -8]];
    for (let i = 0; i < mainPalmCoords.length; i += 1) {
        const [px, pz] = mainPalmCoords[i];
        const palm = buildCurvedCoconutPalm(T, null, {
            x: px,
            y: baseY + 3.25,
            z: pz,
            leanYaw: Math.atan2(px, pz + 36),
            lean: 0.72,
            scale: 1.08 + (i % 3) * 0.12,
            graphicsMode: isEco ? 'eco' : 'standard'
        });
        floraGroup.add(palm);
        palmCount += 1;
    }

    // Instanced sunlit meadow shrubs / leafy tufts across main island & village gardens
    const shrubCount = isEco ? 14 : 32;
    const shrubGeo = makeRockGeo(0.75);
    const shrubMesh = new T.InstancedMesh(shrubGeo, meadowBrightMat, shrubCount);
    shrubMesh.name = 'StorybookInstancedFlora';
    for (let i = 0; i < shrubCount; i += 1) {
        const ang = (i / shrubCount) * Math.PI * 2 + rand() * 0.28;
        const rad = 16 + (i % 5) * 3.4;
        const sx = Math.cos(ang) * rad;
        const sz = -36 + Math.sin(ang) * rad;
        const sc = 0.72 + (i % 4) * 0.24;
        scratchDummy.position.set(sx, baseY + 3.55, sz);
        scratchDummy.rotation.set(0, ang, 0);
        scratchDummy.scale.set(sc * 1.25, sc * 0.78, sc * 1.15);
        scratchDummy.updateMatrix();
        shrubMesh.setMatrixAt(i, scratchDummy.matrix);
    }
    if (shrubMesh.instanceMatrix) shrubMesh.instanceMatrix.needsUpdate = true;
    floraGroup.add(shrubMesh);
    root.add(floraGroup);

    // =========================================================================
    // 7. DRIFTING SUNLIT FLUFFY CLOUDS & SOARING COASTAL BIRDS
    // =========================================================================
    const cloudsGroup = new T.Group();
    cloudsGroup.name = 'StorybookClouds';
    const cloudMat = makeStdMat({
        color: isRestMode ? 0xCBD5E1 : 0xFFFDF8,
        emissive: isRestMode ? 0x334155 : 0xFEF3C7,
        emissiveIntensity: isRestMode ? 0.14 : 0.26,
        roughness: 0.92
    });
    const puffGeo = trackGeo(new T.SphereGeometry(2.6, isEco ? 7 : 10, isEco ? 5 : 8));
    const cloudCount = isEco ? 5 : 9;
    const clouds = [];
    for (let ci = 0; ci < cloudCount; ci += 1) {
        const cg = new T.Group();
        const pCenter = new T.Mesh(puffGeo, cloudMat);
        pCenter.scale.set(1.5, 0.85, 1.05);
        const pLeft = new T.Mesh(puffGeo, cloudMat);
        pLeft.position.set(-2.5, -0.35, 0.2);
        pLeft.scale.set(1.05, 0.68, 0.88);
        const pRight = new T.Mesh(puffGeo, cloudMat);
        pRight.position.set(2.4, -0.4, -0.2);
        pRight.scale.set(1.12, 0.66, 0.85);
        cg.add(pCenter, pLeft, pRight);
        const cx = -90 + (ci / cloudCount) * 180;
        const cy = 20 + (ci % 4) * 3.4;
        const cz = -15 - (ci * 13) % 95;
        const cScale = 1.0 + (ci % 3) * 0.35;
        cg.position.set(cx, cy, cz);
        cg.scale.set(cScale, cScale, cScale);
        cloudsGroup.add(cg);
        clouds.push({ group: cg, baseY: cy, speed: 0.95 + (ci % 3) * 0.38, phase: ci * 1.1 });
    }
    root.add(cloudsGroup);

    const birdsHandle = createSoaringBirdFlock(T, null, {
        graphicsMode: isEco ? 'eco' : 'standard',
        count: isEco ? 5 : 9,
        minRadius: 22,
        maxRadius: 48,
        baseY: 16.5
    });
    if (birdsHandle && birdsHandle.group) {
        birdsHandle.group.position.set(0, 0, -34);
        root.add(birdsHandle.group);
    }

    let disposed = false;

    // Zero per-frame allocations inside update()
    function update(elapsedSec = 0, dt = 0.016) {
        if (disposed) return;
        const t = Number.isFinite(Number(elapsedSec)) ? Number(elapsedSec) : 0;
        const stepDt = Math.max(0.001, Math.min(0.1, Number(dt) || 0.016));

        // 1. Waterfall & winding stream foam flow
        if (surfaceMaps.streamWaterMap && surfaceMaps.streamWaterMap.offset) {
            surfaceMaps.streamWaterMap.offset.y = (t * 0.72) % 1;
        }
        for (let i = 0; i < waterfallMistPuffs.length; i += 1) {
            const mp = waterfallMistPuffs[i];
            const cyc = (t * 0.85 + mp.phase) % 1;
            mp.mesh.position.y = mp.baseY + cyc * 1.25;
            const sc = 0.65 + Math.sin(cyc * Math.PI) * 0.65;
            mp.mesh.scale.set(sc, sc * 0.8, sc);
        }

        // 2. Lighthouse rotating golden beam & warm glow
        lighthouseBeamPivot.rotation.y = t * 0.72;
        warmWindowMat.emissiveIntensity = (isRestMode ? 1.95 : 1.38) + Math.sin(t * 2.4) * 0.16;

        // 3. Campfire flicker & festival string-light warm shimmer
        const flick = Math.sin(t * 8.4) * 0.14 + Math.cos(t * 14.2) * 0.07;
        campfireOuterFlame.scale.set(1 + flick * 0.42, 1 + flick, 1 + flick * 0.42);
        campfireCoreFlame.scale.set(1 - flick * 0.2, 1 + flick * 0.82, 1 - flick * 0.2);
        stringBulbMat.emissiveIntensity = (isRestMode ? 2.3 : 1.68) + Math.sin(t * 3.1) * 0.24;

        // 4. Moored sailboat bobbing & sail breath
        mooredSailboatGroup.position.y = 0.42 + Math.sin(t * 1.85) * 0.18;
        mooredSailboatGroup.rotation.x = Math.sin(t * 1.4) * 0.06;
        mooredSailboatGroup.rotation.z = Math.cos(t * 1.65) * 0.075;
        boatMainSail.rotation.y = Math.PI * 0.44 + Math.sin(t * 2.4) * 0.07;

        // 5. Shoreline foam gentle tide breathing
        const foamPulse = 1 + Math.sin(t * 1.35) * 0.016;
        foamRingMesh.scale.set(foamPulse, foamPulse, 1);

        // 6. Drifting sunlit fluffy clouds
        for (let i = 0; i < clouds.length; i += 1) {
            const cl = clouds[i];
            cl.group.position.x += cl.speed * stepDt;
            if (cl.group.position.x > 110) cl.group.position.x = -110;
            cl.group.position.y = cl.baseY + Math.sin(t * 0.45 + cl.phase) * 0.45;
        }

        // 7. Soaring coastal birds
        if (birdsHandle && typeof birdsHandle.update === 'function') {
            birdsHandle.update(t);
        }
    }

    function dispose() {
        if (disposed) return;
        disposed = true;
        if (root.parent && typeof root.parent.remove === 'function') {
            try { root.parent.remove(root); } catch (_e) {}
        }
        if (birdsHandle && typeof birdsHandle.dispose === 'function') {
            try { birdsHandle.dispose(); } catch (_e) {}
        }
        if (surfaceMaps && typeof surfaceMaps.dispose === 'function') {
            try { surfaceMaps.dispose(); } catch (_e) {}
        }
        const seenGeo = new Set();
        const seenMat = new Set();
        const seenTex = new Set();
        const disposeTex = (tx) => {
            if (tx && !tx.__fogDisposed && typeof tx.dispose === 'function' && !seenTex.has(tx)) {
                seenTex.add(tx);
                tx.__fogDisposed = true;
                try { tx.dispose(); } catch (_e) {}
            }
        };
        const disposeGeo = (g) => {
            if (g && !g.__fogDisposed && typeof g.dispose === 'function' && !seenGeo.has(g)) {
                seenGeo.add(g);
                g.__fogDisposed = true;
                try { g.dispose(); } catch (_e) {}
            }
        };
        const disposeMat = (m) => {
            if (m && !m.__fogDisposed && typeof m.dispose === 'function' && !seenMat.has(m)) {
                seenMat.add(m);
                m.__fogDisposed = true;
                if (m.map) disposeTex(m.map);
                if (m.bumpMap) disposeTex(m.bumpMap);
                try { m.dispose(); } catch (_e) {}
            }
        };
        if (typeof root.traverse === 'function') {
            root.traverse((obj) => {
                if (obj.geometry) disposeGeo(obj.geometry);
                if (obj.material) {
                    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                    for (let i = 0; i < mats.length; i += 1) disposeMat(mats[i]);
                }
            });
        }
        for (let i = 0; i < ownedGeos.length; i += 1) disposeGeo(ownedGeos[i]);
        for (let i = 0; i < ownedMats.length; i += 1) disposeMat(ownedMats[i]);
        for (let i = 0; i < ownedTextures.length; i += 1) disposeTex(ownedTextures[i]);
        ownedGeos.length = 0;
        ownedMats.length = 0;
        ownedTextures.length = 0;
        waterfallMistPuffs.length = 0;
        clouds.length = 0;
    }

    update(0, 0.016);

    return {
        version: STORYBOOK_PROTOTYPE_VERSION,
        graphicsMode: isEco ? 'eco' : 'standard',
        group: root,
        handles: {
            surfaceMaps,
            skyDomeMesh,
            islandBaseGroup,
            mountainGroup,
            lighthouseWaterfallGroup,
            lighthouseBeamPivot,
            villageGroup,
            chapelGroup,
            cottagesGroup,
            campfireGroup,
            stringLightsMesh,
            pierSailboatGroup,
            mooredSailboatGroup,
            satelliteIsletsGroup,
            floraGroup,
            shrubMesh,
            cloudsGroup,
            birdsHandle
        },
        stats: {
            satelliteIsletCount: isletSpecs.length,
            palmCount,
            stringLightBulbCount: totalBulbs,
            cloudCount,
            birdCount: birdsHandle ? birdsHandle.count : 0,
            shrubCount
        },
        update,
        dispose
    };
}

/**
 * v225 — Reusable Storybook 3D Island Atmosphere & World Accent Helper.
 * Mounts cohesive sunlit TorchLabs Storybook 3D accents cleanly onto any existing
 * Koinonia 3D world (Main Island, Summit Trials Courses #2–#3, Dawnbreak 5 Biomes):
 *   1. Crisp sunlit golden-sand beach rim, layered grass terrace trim & sculpted
 *      warm coastal cliff skirt using createStorybookSurfaceMaps() (zero flat blurry discs).
 *   2. Warm catenary string lights (InstancedMesh bulbs + slender timber poles & drape
 *      cords) arching around plazas without obstructing seats or camera sightlines
 *      (non-essential bulbs skipped in eco mode for lean mobile draw calls).
 *   3. Crisp soft radial contact shadow discs (1 shared InstancedMesh draw call using
 *      procedural radial contactShadowMap — zero expensive realtime shadow-map bloat!).
 *   4. Animated cliffside waterfall cascade & foaming plunge pool + gentle bobbing pier
 *      sailboat + outer-shoreline turquoise-ringed satellite palm islets (cleanly outside
 *      roaming/gameplay bounds; non-essential islets skipped in eco mode).
 *   5. Full Manila time-of-day & Starry Rest Mode responsiveness (warmer evening/night
 *      string lights & lantern glow), zero per-frame allocations inside update(dt, elapsed),
 *      graceful headless Node VM fallback, and 100% deterministic .dispose().
 */
export function applyStorybookIslandAtmosphereAndTrim(THREE, scene, opts = {}) {
    const T = THREE;
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const isEco = String(cfg.graphicsMode || (cfg.ecoGraphics ? 'eco' : 'standard')) === 'eco';
    const preset = String(cfg.preset || 'main_island');
    let isRestMode = Boolean(cfg.isRestMode);
    let timePhase = String(cfg.timePhase || (isRestMode ? 'night' : 'day'));
    const rand = createSeededPrng(cfg.seed || 225101);

    const ownedGeos = [];
    const ownedMats = [];
    const ownedTextures = [];
    const trackGeo = (g) => { if (g) ownedGeos.push(g); return g; };
    const trackMat = (m) => { if (m) ownedMats.push(m); return m; };
    const trackTex = (t) => { if (t) ownedTextures.push(t); return t; };

    const surfaceMaps = createStorybookSurfaceMaps(T, {
        graphicsMode: isEco ? 'eco' : 'standard',
        seed: preset === 'main_island' && !cfg.seed ? 225001 : ((Number(cfg.seed) || 225001) + 23)
    });

    const root = new T.Group();
    root.name = `StorybookAtmosphereTrim_${preset}`;
    root.userData.storybookRolloutVersion = STORYBOOK_ROLLOUT_VERSION;
    root.userData.storybookPreset = preset;
    root.userData.graphicsMode = isEco ? 'eco' : 'standard';

    const makeStdMat = (matCfg) => {
        const clean = { ...matCfg };
        if (!clean.map) delete clean.map;
        return trackMat(new T.MeshStandardMaterial(clean));
    };
    const makeBasicMat = (matCfg) => {
        const clean = { ...matCfg };
        if (!clean.map) delete clean.map;
        const Ctor = typeof T.MeshBasicMaterial === 'function' ? T.MeshBasicMaterial : T.MeshStandardMaterial;
        return trackMat(new Ctor(clean));
    };
    const makeCircleGeo = (r, segs) => (typeof T.CircleGeometry === 'function'
        ? trackGeo(new T.CircleGeometry(r, segs))
        : trackGeo(new T.CylinderGeometry(r, r, 0.04, segs)));
    const makeTorusGeo = (r, tube, rSegs, tSegs) => (typeof T.TorusGeometry === 'function'
        ? trackGeo(new T.TorusGeometry(r, tube, rSegs, tSegs))
        : trackGeo(new T.CylinderGeometry(r, r, tube * 2, tSegs)));
    const makePlaneGeo = (w, h) => (typeof T.PlaneGeometry === 'function'
        ? trackGeo(new T.PlaneGeometry(w, h))
        : trackGeo(new T.BoxGeometry(w, h, 0.08)));
    const makeRockGeo = (r) => (typeof T.DodecahedronGeometry === 'function'
        ? trackGeo(new T.DodecahedronGeometry(r, 0))
        : trackGeo(new T.SphereGeometry(r, 7, 5)));

    const grassMat = makeStdMat({
        color: surfaceMaps.sunlitGrassMap ? 0xFFFFFF : 0x52C066,
        map: surfaceMaps.sunlitGrassMap,
        roughness: 0.84,
        metalness: 0.02
    });
    const sandMat = makeStdMat({
        color: surfaceMaps.warmSandMap ? 0xFFFFFF : 0xF1D9A9,
        map: surfaceMaps.warmSandMap,
        roughness: 0.88,
        metalness: 0.02
    });
    const plasterMat = makeStdMat({
        color: surfaceMaps.storybookPlasterMap ? 0xFFFFFF : 0xFAF2E4,
        map: surfaceMaps.storybookPlasterMap,
        roughness: 0.78,
        metalness: 0.03
    });
    const roofMat = makeStdMat({
        color: surfaceMaps.terracottaRoofMap ? 0xFFFFFF : 0xD16036,
        map: surfaceMaps.terracottaRoofMap,
        roughness: 0.74,
        metalness: 0.05
    });
    const cliffWarmMat = makeStdMat({
        color: surfaceMaps.painterlyCliffMap ? 0xFFFFFF : 0xBA804B,
        map: surfaceMaps.painterlyCliffMap,
        roughness: 0.88,
        metalness: 0.03,
        flatShading: !surfaceMaps.painterlyCliffMap
    });
    const mossyBoulderMat = makeStdMat({ color: 0x6B8E6E, roughness: 0.88, metalness: 0.03, flatShading: true });
    const timberMat = makeStdMat({ color: 0x9C6235, roughness: 0.82, metalness: 0.04 });
    const darkTimberMat = makeStdMat({ color: 0x5B361A, roughness: 0.86, metalness: 0.04 });
    const whiteTrimMat = makeStdMat({ color: 0xFFFDF7, roughness: 0.72, metalness: 0.03 });
    const amberBandMat = makeStdMat({ color: 0xEA580C, roughness: 0.66, metalness: 0.05 });
    const sailCreamMat = makeStdMat({ color: 0xFFFBEB, roughness: 0.58, side: T.DoubleSide });
    const goldAccentMat = makeStdMat({
        color: 0xFDE047,
        emissive: 0xD97706,
        emissiveIntensity: 0.55,
        roughness: 0.3,
        metalness: 0.6
    });
    const lagoonMat = makeStdMat({
        color: 0x22D3EE,
        emissive: 0x06B6D4,
        emissiveIntensity: isRestMode ? 0.16 : 0.28,
        transparent: true,
        opacity: 0.72,
        roughness: 0.24,
        metalness: 0.1
    });
    const foamMat = makeStdMat({
        color: 0xFFFFFF,
        emissive: 0xE0F2FE,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.8,
        roughness: 0.45
    });
    const streamMat = makeStdMat({
        color: surfaceMaps.streamWaterMap ? 0xFFFFFF : 0x22D3EE,
        map: surfaceMaps.streamWaterMap,
        emissive: 0x0EA5E9,
        emissiveIntensity: 0.44,
        transparent: true,
        opacity: 0.9,
        roughness: 0.2,
        side: T.DoubleSide
    });
    const warmWindowMat = makeStdMat({
        color: 0xFEF3C7,
        emissive: 0xF59E0B,
        emissiveIntensity: isRestMode ? 2.15 : 1.35,
        roughness: 0.22
    });
    const stringBulbMat = makeStdMat({
        color: 0xFEF9C3,
        emissive: 0xFBBF24,
        emissiveIntensity: isRestMode ? 2.45 : 1.65,
        roughness: 0.2
    });
    const contactShadowMat = makeBasicMat({
        color: surfaceMaps.contactShadowMap ? 0xFFFFFF : 0x0F172A,
        map: surfaceMaps.contactShadowMap || undefined,
        transparent: true,
        opacity: surfaceMaps.contactShadowMap ? 0.76 : 0.22,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
    });

    const scratchDummy = new T.Object3D();
    const islandRadius = Number.isFinite(Number(cfg.islandRadius)) ? Number(cfg.islandRadius) : 24.35;
    const baseY = Number.isFinite(Number(cfg.baseY)) ? Number(cfg.baseY) : -0.14;
    const centerY = Number.isFinite(Number(cfg.centerY)) ? Number(cfg.centerY) : 0.85;

    let drawCallHint = 0;

    // =========================================================================
    // 1. SUNLIT GOLDEN-SAND BEACH RIM, GRASS PLATEAU TRIM & COASTAL CLIFF SKIRT
    // =========================================================================
    const includeTerrainTrim = cfg.includeTerrainTrim !== undefined
        ? Boolean(cfg.includeTerrainTrim)
        : (preset === 'main_island' || preset === 'summit_courtyard');
    const terrainTrimGroup = new T.Group();
    terrainTrimGroup.name = 'StorybookTerrainTrim';
    let shorelineFoamMesh = null;

    if (includeTerrainTrim) {
        const trimY = Number.isFinite(Number(cfg.terrainTrimY)) ? Number(cfg.terrainTrimY) : baseY;
        const trimZ = Number.isFinite(Number(cfg.terrainTrimZ)) ? Number(cfg.terrainTrimZ) : 0;
        const trimX = Number.isFinite(Number(cfg.terrainTrimX)) ? Number(cfg.terrainTrimX) : 0;
        terrainTrimGroup.position.set(trimX, trimY, trimZ);

        // Sculpted warm coastal cliff skirt ring beneath the golden sand rim
        const cliffSkirt = new T.Mesh(
            trackGeo(new T.CylinderGeometry(islandRadius * 1.03, islandRadius * 0.91, 2.35, isEco ? 16 : 26)),
            cliffWarmMat
        );
        cliffSkirt.position.set(0, -1.52, 0);
        terrainTrimGroup.add(cliffSkirt);
        drawCallHint += 1;

        // Crisp golden-sand outer beach collar
        const beachCollar = new T.Mesh(
            trackGeo(new T.CylinderGeometry(islandRadius * 1.055, islandRadius * 1.085, 0.56, isEco ? 18 : 30)),
            sandMat
        );
        beachCollar.position.set(0, -0.22, 0);
        terrainTrimGroup.add(beachCollar);
        drawCallHint += 1;

        // Layered sunlit emerald grass plateau rim accent
        const grassLip = new T.Mesh(
            trackGeo(new T.CylinderGeometry(islandRadius * 0.995, islandRadius * 1.015, 0.34, isEco ? 18 : 28)),
            grassMat
        );
        grassLip.position.set(0, 0.24, 0);
        terrainTrimGroup.add(grassLip);
        drawCallHint += 1;

        // Animated shoreline white foam ring
        shorelineFoamMesh = new T.Mesh(
            makeTorusGeo(islandRadius * 1.115, 0.34, 6, isEco ? 20 : 32),
            foamMat
        );
        shorelineFoamMesh.rotation.x = Math.PI * 0.5;
        shorelineFoamMesh.position.set(0, -0.42, 0);
        terrainTrimGroup.add(shorelineFoamMesh);
        drawCallHint += 1;

        root.add(terrainTrimGroup);
    }

    // =========================================================================
    // 2. WARM CATENARY STRING LIGHTS (InstancedMesh bulbs — skipped in Eco mode)
    // =========================================================================
    const includeStringLights = cfg.includeStringLights !== undefined
        ? Boolean(cfg.includeStringLights)
        : (preset === 'main_island' || preset === 'summit_courtyard' || preset === 'dawnbreak_harbor_port' || preset === 'dawnbreak_spire_terraces');
    const stringLightsGroup = new T.Group();
    stringLightsGroup.name = 'StorybookCatenaryStringLights';
    let stringLightsMesh = null;
    let stringLightBulbCount = 0;

    if (includeStringLights && !isEco) {
        const slOrigin = cfg.stringLightOrigin || { x: 0, y: centerY, z: 0 };
        const slRadius = Number.isFinite(Number(cfg.stringLightRadius)) ? Number(cfg.stringLightRadius) : 6.15;
        const postCount = Math.max(4, Math.min(8, Number(cfg.stringLightPosts) || 6));
        const postH = Number.isFinite(Number(cfg.stringLightHeight)) ? Number(cfg.stringLightHeight) : 3.55;
        const bulbsPerSpan = Math.max(3, Math.min(7, Number(cfg.stringLightBulbsPerSpan) || 5));

        stringLightsGroup.position.set(Number(slOrigin.x) || 0, Number(slOrigin.y) || 0, Number(slOrigin.z) || 0);

        const postCoords = [];
        for (let pi = 0; pi < postCount; pi += 1) {
            // Offset angle so North/South sightlines stay completely open
            const ang = (pi / postCount) * Math.PI * 2 + Math.PI / postCount;
            postCoords.push([Math.cos(ang) * slRadius, Math.sin(ang) * slRadius]);
        }

        const postGeo = trackGeo(new T.CylinderGeometry(0.065, 0.09, postH, 6));
        const cordGeo = trackGeo(new T.BoxGeometry(1.0, 0.028, 0.028));
        if (typeof T.InstancedMesh === 'function') {
            const postsInst = new T.InstancedMesh(postGeo, darkTimberMat, postCount);
            const cordsInst = new T.InstancedMesh(cordGeo, darkTimberMat, postCount);
            for (let pi = 0; pi < postCount; pi += 1) {
                const [px, pz] = postCoords[pi];
                scratchDummy.position.set(px, postH * 0.5, pz);
                scratchDummy.rotation.set(0, 0, 0);
                scratchDummy.scale.set(1, 1, 1);
                scratchDummy.updateMatrix();
                postsInst.setMatrixAt(pi, scratchDummy.matrix);

                const [nx, nz] = postCoords[(pi + 1) % postCount];
                const spanLen = Math.hypot(nx - px, nz - pz);
                scratchDummy.position.set((px + nx) * 0.5, postH - 0.34, (pz + nz) * 0.5);
                scratchDummy.rotation.set(0, -Math.atan2(nz - pz, nx - px), 0);
                scratchDummy.scale.set(spanLen, 1, 1);
                scratchDummy.updateMatrix();
                cordsInst.setMatrixAt(pi, scratchDummy.matrix);
            }
            if (postsInst.instanceMatrix) postsInst.instanceMatrix.needsUpdate = true;
            if (cordsInst.instanceMatrix) cordsInst.instanceMatrix.needsUpdate = true;
            stringLightsGroup.add(postsInst, cordsInst);
            drawCallHint += 2;

            stringLightBulbCount = postCount * bulbsPerSpan;
            const bulbGeo = trackGeo(new T.SphereGeometry(0.105, 6, 5));
            stringLightsMesh = new T.InstancedMesh(bulbGeo, stringBulbMat, stringLightBulbCount);
            stringLightsMesh.name = 'StorybookStringLightBulbs';
            let bIdx = 0;
            for (let pi = 0; pi < postCount; pi += 1) {
                const [ax, az] = postCoords[pi];
                const [bx, bz] = postCoords[(pi + 1) % postCount];
                for (let bi = 0; bi < bulbsPerSpan; bi += 1) {
                    const u = (bi + 1) / (bulbsPerSpan + 1);
                    const sag = Math.sin(u * Math.PI) * 0.58;
                    scratchDummy.position.set(
                        ax + (bx - ax) * u,
                        postH - 0.14 - sag,
                        az + (bz - az) * u
                    );
                    scratchDummy.rotation.set(0, 0, 0);
                    scratchDummy.scale.set(1, 1, 1);
                    scratchDummy.updateMatrix();
                    stringLightsMesh.setMatrixAt(bIdx, scratchDummy.matrix);
                    bIdx += 1;
                }
            }
            if (stringLightsMesh.instanceMatrix) stringLightsMesh.instanceMatrix.needsUpdate = true;
            stringLightsGroup.add(stringLightsMesh);
            drawCallHint += 1;
        }
        root.add(stringLightsGroup);
    }

    // =========================================================================
    // 3. SOFT RADIAL CONTACT SHADOW DISCS (1 Shared InstancedMesh Draw Call!)
    // =========================================================================
    const defaultShadows = preset === 'main_island'
        ? [
            { x: 0, y: 0.87, z: 0, rx: 4.8, rz: 4.8 },
            { x: 0, y: 0.74, z: -22.94, rx: 4.2, rz: 4.2 },
            { x: -21.46, y: 0.54, z: -17.02, rx: 4.0, rz: 4.0 },
            { x: 19.98, y: 0.54, z: -6.66, rx: 4.4, rz: 4.4 },
            { x: 17.02, y: 0.71, z: 15.54, rx: 4.1, rz: 4.1 },
            { x: -18.5, y: 0.54, z: 18.5, rx: 4.0, rz: 4.0 },
            { x: -21.46, y: 0.54, z: 0.74, rx: 4.2, rz: 4.2 },
            { x: 27.38, y: 0.48, z: -22.94, rx: 3.4, rz: 3.4 },
            { x: -2.96, y: 0.54, z: 19.54, rx: 4.8, rz: 4.8 },
            { x: 11.54, y: 0.52, z: 6.22, rx: 2.8, rz: 2.8 },
            { x: -11.54, y: 0.52, z: -6.81, rx: 2.8, rz: 2.8 }
        ]
        : [];
    const shadowList = Array.isArray(cfg.shadowPositions) ? cfg.shadowPositions : defaultShadows;
    const effectiveShadows = isEco ? shadowList.slice(0, Math.min(6, shadowList.length)) : shadowList;
    let contactShadowsMesh = null;
    const contactShadowCount = effectiveShadows.length;

    if (contactShadowCount > 0 && typeof T.InstancedMesh === 'function') {
        const shGeo = makeCircleGeo(1.0, isEco ? 10 : 14);
        contactShadowsMesh = new T.InstancedMesh(shGeo, contactShadowMat, contactShadowCount);
        contactShadowsMesh.name = 'StorybookContactShadows';
        contactShadowsMesh.userData.isContactShadowBatch = true;
        for (let si = 0; si < contactShadowCount; si += 1) {
            const sp = effectiveShadows[si];
            const rx = Number(sp.rx || sp.r || 2.4);
            const rz = Number(sp.rz || sp.r || rx);
            scratchDummy.position.set(Number(sp.x) || 0, (Number(sp.y) || 0.52) + 0.02, Number(sp.z) || 0);
            scratchDummy.rotation.set(-Math.PI * 0.5, 0, 0);
            scratchDummy.scale.set(rx, rz, 1);
            scratchDummy.updateMatrix();
            contactShadowsMesh.setMatrixAt(si, scratchDummy.matrix);
        }
        if (contactShadowsMesh.instanceMatrix) contactShadowsMesh.instanceMatrix.needsUpdate = true;
        root.add(contactShadowsMesh);
        drawCallHint += 1;
    }

    // =========================================================================
    // 4. ANIMATED CLIFFSIDE WATERFALL CASCADE + PLUNGE POOL MIST
    // =========================================================================
    const includeWaterfall = cfg.includeWaterfall !== undefined
        ? Boolean(cfg.includeWaterfall)
        : (preset === 'main_island' || preset === 'summit_courtyard');
    const waterfallGroup = new T.Group();
    waterfallGroup.name = 'StorybookWaterfallCascade';
    const waterfallMistPuffs = [];

    if (includeWaterfall) {
        const wfPos = cfg.waterfallPos || (preset === 'summit_courtyard'
            ? { x: -34, y: 1.5, z: -32, yaw: 0.72, height: 10.5, width: 3.4 }
            : { x: 10.3, y: 0.44, z: 22.4, yaw: 0.42, height: 4.9, width: 1.85 });
        const wfH = Number(wfPos.height) || 4.9;
        const wfW = Number(wfPos.width) || 1.85;
        waterfallGroup.position.set(Number(wfPos.x) || 0, Number(wfPos.y) || 0, Number(wfPos.z) || 0);
        waterfallGroup.rotation.y = Number(wfPos.yaw) || 0;

        // Flanking warm mossy cliff rocks at the lip
        const lipL = new T.Mesh(makeRockGeo(0.78), cliffWarmMat);
        lipL.position.set(-wfW * 0.58, 0.05, -0.2);
        lipL.scale.set(1.2, 0.8, 1.0);
        const lipR = new T.Mesh(makeRockGeo(0.74), mossyBoulderMat);
        lipR.position.set(wfW * 0.58, 0.05, -0.2);
        lipR.scale.set(1.15, 0.75, 1.0);
        waterfallGroup.add(lipL, lipR);
        drawCallHint += 2;

        // Scrolling turquoise foam cascade sheet
        const wfSheet = new T.Mesh(makePlaneGeo(wfW, wfH), streamMat);
        wfSheet.position.set(0, -wfH * 0.48, 0.35);
        wfSheet.rotation.x = -0.08;
        waterfallGroup.add(wfSheet);
        drawCallHint += 1;

        // Foaming plunge pool collar at bottom
        const plungeFoam = new T.Mesh(makeTorusGeo(wfW * 0.72, 0.24, 6, isEco ? 10 : 16), foamMat);
        plungeFoam.rotation.x = Math.PI * 0.5;
        plungeFoam.position.set(0, -wfH * 0.94, 0.65);
        waterfallGroup.add(plungeFoam);
        drawCallHint += 1;

        const mistCount = isEco ? 2 : 5;
        const mistGeo = trackGeo(new T.SphereGeometry(0.42, 6, 5));
        for (let mi = 0; mi < mistCount; mi += 1) {
            const puff = new T.Mesh(mistGeo, foamMat);
            const mx = ((mi % 3) - 1) * (wfW * 0.32);
            const mz = 0.7 + Math.floor(mi / 3) * 0.42;
            const my = -wfH * 0.9;
            puff.position.set(mx, my, mz);
            waterfallGroup.add(puff);
            waterfallMistPuffs.push({ mesh: puff, baseY: my, phase: mi * 1.13 });
        }
        drawCallHint += mistCount;
        root.add(waterfallGroup);
    }

    // =========================================================================
    // 5. GENTLE BOBBING HARBOR PIER SAILBOAT
    // =========================================================================
    const includeSailboat = cfg.includeSailboat !== undefined
        ? Boolean(cfg.includeSailboat)
        : (preset === 'main_island' || preset === 'summit_regatta');
    const sailboatGroup = new T.Group();
    sailboatGroup.name = 'StorybookHarborSailboat';
    let sailboatMainSail = null;
    let sailboatBaseY = -0.35;

    if (includeSailboat) {
        const sbPos = cfg.sailboatPos || (preset === 'summit_regatta'
            ? { x: -24, y: 0.38, z: -18, rotY: 0.52, scale: 1.35 }
            : { x: -24.8, y: -0.35, z: 20.5, rotY: 0.65, scale: 1.05 });
        sailboatBaseY = Number.isFinite(Number(sbPos.y)) ? Number(sbPos.y) : -0.35;
        const sc = Number(sbPos.scale) || 1.0;
        sailboatGroup.position.set(Number(sbPos.x) || 0, sailboatBaseY, Number(sbPos.z) || 0);
        sailboatGroup.rotation.y = Number(sbPos.rotY) || 0.4;
        sailboatGroup.scale.set(sc, sc, sc);

        const hull = new T.Mesh(trackGeo(new T.BoxGeometry(1.55, 0.56, 3.45)), timberMat);
        hull.position.set(0, 0.22, 0);
        const bow = new T.Mesh(trackGeo(new T.ConeGeometry(0.84, 1.4, 4)), timberMat);
        bow.rotation.x = Math.PI * 0.5;
        bow.rotation.y = Math.PI * 0.25;
        bow.position.set(0, 0.24, 2.35);
        const trim = new T.Mesh(trackGeo(new T.BoxGeometry(1.62, 0.12, 3.5)), whiteTrimMat);
        trim.position.set(0, 0.48, 0);
        const mast = new T.Mesh(trackGeo(new T.CylinderGeometry(0.06, 0.085, 3.9, 6)), darkTimberMat);
        mast.position.set(0, 2.2, 0.2);
        sailboatMainSail = new T.Mesh(makePlaneGeo(1.88, 2.75), sailCreamMat);
        sailboatMainSail.position.set(0.16, 2.35, -0.68);
        sailboatMainSail.rotation.y = Math.PI * 0.44;
        const jibSail = new T.Mesh(makePlaneGeo(1.12, 1.95), amberBandMat);
        jibSail.position.set(-0.08, 2.0, 1.0);
        jibSail.rotation.y = Math.PI * 0.48;
        const lantern = new T.Mesh(trackGeo(new T.SphereGeometry(0.16, 6, 5)), warmWindowMat);
        lantern.position.set(0, 0.85, 2.1);

        sailboatGroup.add(hull, bow, trim, mast, sailboatMainSail, jibSail, lantern);
        drawCallHint += 7;
        root.add(sailboatGroup);
    }

    // =========================================================================
    // 6. OUTER-SHORELINE SATELLITE PALM ISLETS & PRESET COASTAL TRIM
    //    Positioned cleanly outside roaming/gameplay bounds; skipped in Eco mode!
    // =========================================================================
    const includeIslets = cfg.includeIslets !== undefined ? Boolean(cfg.includeIslets) : true;
    const satelliteIsletsGroup = new T.Group();
    satelliteIsletsGroup.name = 'StorybookSatellitePalmIslets';
    let satelliteIsletCount = 0;

    const defaultIsletSpecsByPreset = {
        main_island: [
            { x: -39, y: -0.55, z: -26, rad: 4.8, palms: 2 },
            { x: 40, y: -0.55, z: 22, rad: 5.2, palms: 2 },
            { x: -38, y: -0.55, z: 32, rad: 4.6, palms: 2 },
            { x: 4, y: -0.55, z: -43, rad: 5.4, palms: 2 }
        ],
        summit_regatta: [
            { x: -46, y: -0.45, z: -16, rad: 7.2, palms: 2, cottage: true },
            { x: 48, y: -0.45, z: -28, rad: 7.8, palms: 2, cottage: true },
            { x: -50, y: -0.45, z: -74, rad: 7.4, palms: 2 },
            { x: 42, y: -0.45, z: -92, rad: 7.6, palms: 2, lighthouse: true }
        ],
        summit_courtyard: [
            { x: -42, y: -2.2, z: -24, rad: 7.5, palms: 2, chapel: true },
            { x: 44, y: -2.2, z: -22, rad: 7.2, palms: 2, cottage: true },
            { x: -38, y: -2.2, z: -56, rad: 7.0, palms: 2 },
            { x: 40, y: -2.2, z: -58, rad: 6.8, palms: 2 }
        ],
        dawnbreak_harbor_port: [
            { x: -64, y: -0.55, z: -42, rad: 6.8, palms: 2 },
            { x: 66, y: -0.55, z: -48, rad: 7.2, palms: 2 },
            { x: 62, y: -0.55, z: 46, rad: 6.4, palms: 1 }
        ],
        dawnbreak_open_sea_voyage: [
            { x: -72, y: -0.55, z: -38, rad: 7.6, palms: 2 },
            { x: 74, y: -0.55, z: -52, rad: 7.8, palms: 2 },
            { x: -66, y: -0.55, z: -96, rad: 7.2, palms: 2 }
        ],
        dawnbreak_mountain_ridge: [
            { x: -68, y: -0.65, z: -44, rad: 7.4, palms: 2 },
            { x: 70, y: -0.65, z: -58, rad: 7.2, palms: 2 }
        ],
        dawnbreak_coral_lagoon: [
            { x: -66, y: -0.95, z: -36, rad: 7.4, palms: 2 },
            { x: 68, y: -0.95, z: -44, rad: 7.6, palms: 2 },
            { x: 58, y: -0.95, z: 48, rad: 6.8, palms: 2 }
        ],
        dawnbreak_spire_terraces: [
            { x: -68, y: -0.55, z: -48, rad: 7.2, palms: 2 },
            { x: 68, y: -0.55, z: -44, rad: 7.4, palms: 2 },
            { x: -62, y: -0.55, z: 44, rad: 6.6, palms: 1 }
        ]
    };

    const rawIslets = Array.isArray(cfg.isletSpecs)
        ? cfg.isletSpecs
        : (defaultIsletSpecsByPreset[preset] || defaultIsletSpecsByPreset.main_island);
    // Keep eco draw calls ultra-lean: skip non-essential islets in eco mode (keep at most 1 hero landmark islet for regatta/courtyard)
    const activeIslets = !includeIslets
        ? []
        : (isEco
            ? rawIslets.filter((sp) => sp.lighthouse || sp.chapel).slice(0, 1)
            : rawIslets);

    const coastalTrimGroup = new T.Group();
    coastalTrimGroup.name = 'StorybookPresetCoastalTrim';
    let lighthouseBeamPivot = null;

    const boulderGeo = makeRockGeo(0.95);
    for (let ii = 0; ii < activeIslets.length; ii += 1) {
        const sp = activeIslets[ii];
        const islet = new T.Group();
        islet.position.set(sp.x, sp.y !== undefined ? sp.y : baseY, sp.z);
        const rad = Number(sp.rad) || 5.2;

        const isoLagoon = new T.Mesh(trackGeo(new T.CylinderGeometry(rad * 1.46, rad * 1.54, 0.2, 12)), lagoonMat);
        isoLagoon.position.set(0, 0.08, 0);
        const isoSand = new T.Mesh(trackGeo(new T.CylinderGeometry(rad * 0.92, rad * 1.12, 1.25, 12)), sandMat);
        isoSand.position.set(0, 0.62, 0);
        const isoGrass = new T.Mesh(trackGeo(new T.CylinderGeometry(rad * 0.68, rad * 0.84, 0.8, 10)), grassMat);
        isoGrass.position.set(0, 1.45, 0);
        islet.add(isoLagoon, isoSand, isoGrass);
        drawCallHint += 3;

        const rock = new T.Mesh(boulderGeo, mossyBoulderMat);
        rock.position.set(Math.cos(ii * 1.9) * rad * 0.68, 1.05, Math.sin(ii * 1.9) * rad * 0.68);
        rock.scale.set(1.1, 0.72, 0.92);
        islet.add(rock);
        drawCallHint += 1;

        const palmN = Math.max(0, Number(sp.palms) || 0);
        for (let pi = 0; pi < palmN; pi += 1) {
            const pa = (pi / Math.max(1, palmN)) * Math.PI * 2 + ii * 0.75 + rand() * 0.2;
            const palm = buildCurvedCoconutPalm(T, null, {
                x: Math.cos(pa) * rad * 0.34,
                y: 1.82,
                z: Math.sin(pa) * rad * 0.34,
                leanYaw: pa,
                lean: 0.74,
                scale: 0.95 + (pi % 2) * 0.14,
                graphicsMode: isEco ? 'eco' : 'standard'
            });
            islet.add(palm);
            drawCallHint += 3;
        }

        // Preset coastal nipa cottage / storybook lighthouse / chapel spire accents
        if (sp.cottage) {
            const cot = new T.Group();
            cot.position.set(0, 1.85, 0);
            cot.rotation.y = ii % 2 === 0 ? 0.6 : -0.6;
            const walls = new T.Mesh(trackGeo(new T.BoxGeometry(3.2, 1.9, 2.8)), plasterMat);
            walls.position.set(0, 0.95, 0);
            const roof = new T.Mesh(trackGeo(new T.ConeGeometry(2.7, 1.85, 4)), roofMat);
            roof.rotation.y = Math.PI * 0.25;
            roof.position.set(0, 2.8, 0);
            const win = new T.Mesh(trackGeo(new T.BoxGeometry(0.85, 0.75, 0.14)), warmWindowMat);
            win.position.set(0, 1.15, 1.44);
            cot.add(walls, roof, win);
            islet.add(cot);
            drawCallHint += 3;
        }

        if (sp.lighthouse) {
            const lh = new T.Group();
            lh.position.set(0, 1.85, 0);
            const plinth = new T.Mesh(trackGeo(new T.CylinderGeometry(1.9, 2.25, 0.9, 10)), cliffWarmMat);
            plinth.position.set(0, 0.45, 0);
            lh.add(plinth);
            for (let b = 0; b < 4; b += 1) {
                const band = new T.Mesh(
                    trackGeo(new T.CylinderGeometry(1.75 - (b + 1) * 0.15, 1.75 - b * 0.15, 1.6, 10)),
                    b % 2 === 1 ? amberBandMat : whiteTrimMat
                );
                band.position.set(0, 0.9 + (b + 0.5) * 1.6, 0);
                lh.add(band);
            }
            const galY = 0.9 + 4 * 1.6;
            const lantern = new T.Mesh(trackGeo(new T.CylinderGeometry(0.95, 1.0, 1.35, 10)), warmWindowMat);
            lantern.position.set(0, galY + 0.75, 0);
            const roof = new T.Mesh(trackGeo(new T.ConeGeometry(1.38, 1.35, 10)), roofMat);
            roof.position.set(0, galY + 2.0, 0);
            lighthouseBeamPivot = new T.Group();
            lighthouseBeamPivot.position.set(0, galY + 0.75, 0);
            const beamMat = makeBasicMat({
                color: 0xFEF08A,
                transparent: true,
                opacity: isRestMode ? 0.34 : 0.22,
                side: T.DoubleSide,
                depthWrite: false
            });
            const beamGeo = trackGeo(new T.ConeGeometry(2.4, 16.0, 8, 1, true));
            const bA = new T.Mesh(beamGeo, beamMat);
            bA.rotation.z = Math.PI * 0.5;
            bA.position.set(8.4, 0, 0);
            const bB = new T.Mesh(beamGeo, beamMat);
            bB.rotation.z = -Math.PI * 0.5;
            bB.position.set(-8.4, 0, 0);
            lighthouseBeamPivot.add(bA, bB);
            lh.add(lantern, roof, lighthouseBeamPivot);
            islet.add(lh);
            drawCallHint += 9;
        }

        if (sp.chapel) {
            const ch = new T.Group();
            ch.position.set(0, 1.85, 0);
            ch.rotation.y = 0.55;
            const nave = new T.Mesh(trackGeo(new T.BoxGeometry(4.2, 2.8, 5.4)), plasterMat);
            nave.position.set(0, 1.4, 0);
            const spire = new T.Mesh(trackGeo(new T.ConeGeometry(1.6, 3.2, 4)), roofMat);
            spire.rotation.y = Math.PI * 0.25;
            spire.position.set(0, 4.4, 1.2);
            const belfry = new T.Mesh(trackGeo(new T.BoxGeometry(1.4, 1.4, 1.4)), warmWindowMat);
            belfry.position.set(0, 3.2, 1.2);
            const crossV = new T.Mesh(trackGeo(new T.BoxGeometry(0.16, 1.2, 0.16)), goldAccentMat);
            crossV.position.set(0, 6.45, 1.2);
            const crossH = new T.Mesh(trackGeo(new T.BoxGeometry(0.75, 0.16, 0.16)), goldAccentMat);
            crossH.position.set(0, 6.72, 1.2);
            ch.add(nave, belfry, spire, crossV, crossH);
            islet.add(ch);
            drawCallHint += 5;
        }

        satelliteIsletsGroup.add(islet);
        satelliteIsletCount += 1;
    }

    if (satelliteIsletCount > 0) root.add(satelliteIsletsGroup);
    if (coastalTrimGroup.children.length > 0) root.add(coastalTrimGroup);

    // =========================================================================
    // 7. v236 ULTRA-LIGHTWEIGHT ADDITIVE SUNBEAM CONES (Main Island Only)
    //    Filtering warmly over the Burning Bush sanctuary & Avatar Showcase
    //    stone pedestal; disabled automatically in Eco Mode & Starry Rest Mode.
    // =========================================================================
    const includeSunbeams = cfg.includeSunbeams !== undefined
        ? Boolean(cfg.includeSunbeams)
        : (preset === 'main_island');
    const sunbeamsGroup = new T.Group();
    sunbeamsGroup.name = 'StorybookSunlitSunbeams';
    const sunbeamEntries = [];

    if (includeSunbeams && !isEco) {
        const initPal = getSunlitAtmospherePalette(timePhase, isRestMode);
        const beamSpecs = [
            { id: 'burning-bush-primary', x: -0.6, y: 7.4, z: -0.5, rx: 0.14, rz: -0.22, rad: 3.1, h: 14.2, opacityScale: 1.0, phase: 0.0 },
            { id: 'burning-bush-accent', x: 1.35, y: 6.9, z: 0.85, rx: -0.1, rz: -0.18, rad: 2.35, h: 13.0, opacityScale: 0.82, phase: 1.7 },
            { id: 'showcase-pedestal', x: 2.2, y: 6.4, z: 3.8, rx: 0.11, rz: -0.16, rad: 2.1, h: 12.2, opacityScale: 0.9, phase: 3.1 }
        ];
        for (let bi = 0; bi < beamSpecs.length; bi += 1) {
            const sp = beamSpecs[bi];
            const bGeo = trackGeo(new T.ConeGeometry(sp.rad, sp.h, 8, 1, true));
            const bMatCfg = {
                color: initPal.sunbeamHex,
                transparent: true,
                opacity: initPal.sunbeamsEnabled ? (initPal.sunbeamOpacity * sp.opacityScale) : 0,
                depthWrite: false,
                side: T.DoubleSide
            };
            if (T.AdditiveBlending !== undefined) bMatCfg.blending = T.AdditiveBlending;
            const bMat = makeBasicMat(bMatCfg);
            const bMesh = new T.Mesh(bGeo, bMat);
            bMesh.name = `StorybookSunbeam_${sp.id}`;
            bMesh.position.set(sp.x, sp.y, sp.z);
            bMesh.rotation.set(sp.rx, 0, sp.rz);
            bMesh.userData.isSunlitSunbeam = true;
            bMesh.userData.sunbeamId = sp.id;
            sunbeamsGroup.add(bMesh);
            sunbeamEntries.push({
                id: sp.id,
                mesh: bMesh,
                mat: bMat,
                baseRz: sp.rz,
                opacityScale: sp.opacityScale,
                phase: sp.phase
            });
            drawCallHint += 1;
        }
        sunbeamsGroup.visible = Boolean(initPal.sunbeamsEnabled && !isEco);
        root.add(sunbeamsGroup);
    }

    if (scene && typeof scene.add === 'function') {
        scene.add(root);
    }

    let disposed = false;
    let internalElapsed = 0;
    let currentEcoMode = isEco;

    function getGlowProfile() {
        const eveningWarm = isRestMode || timePhase === 'night' || timePhase === 'sunset';
        return {
            bulbBase: isRestMode || timePhase === 'night' ? 2.55 : (timePhase === 'sunset' ? 2.15 : 1.52),
            windowBase: isRestMode || timePhase === 'night' ? 2.25 : (timePhase === 'sunset' ? 1.85 : 1.25),
            eveningWarm
        };
    }

    function syncSunbeamsStyle() {
        const pal = getSunlitAtmospherePalette(timePhase, isRestMode);
        const visible = Boolean(!currentEcoMode && pal.sunbeamsEnabled && sunbeamEntries.length > 0);
        sunbeamsGroup.visible = visible;
        for (let i = 0; i < sunbeamEntries.length; i += 1) {
            const ent = sunbeamEntries[i];
            if (ent.mat && ent.mat.color && typeof ent.mat.color.setHex === 'function') {
                ent.mat.color.setHex(pal.sunbeamHex);
            }
            if (ent.mat) {
                ent.mat.opacity = visible ? (pal.sunbeamOpacity * ent.opacityScale) : 0;
            }
        }
    }

    function setTimeOfDay(next = {}) {
        if (!next || typeof next !== 'object') return;
        if (next.isRestMode !== undefined) isRestMode = Boolean(next.isRestMode);
        if (next.timePhase !== undefined && next.timePhase !== null) timePhase = String(next.timePhase);
        if (next.isEco !== undefined) currentEcoMode = Boolean(next.isEco);
        const prof = getGlowProfile();
        stringBulbMat.emissiveIntensity = prof.bulbBase;
        warmWindowMat.emissiveIntensity = prof.windowBase;
        lagoonMat.emissiveIntensity = (isRestMode || timePhase === 'night') ? 0.16 : 0.28;
        syncSunbeamsStyle();
    }

    function setShowcasePedestalPosition(pos) {
        if (!pos || sunbeamEntries.length === 0) return;
        for (let i = 0; i < sunbeamEntries.length; i += 1) {
            if (sunbeamEntries[i].id === 'showcase-pedestal') {
                const px = Number(pos.x);
                const py = Number(pos.y);
                const pz = Number(pos.z);
                if (Number.isFinite(px) && Number.isFinite(pz)) {
                    sunbeamEntries[i].mesh.position.set(px + 0.35, (Number.isFinite(py) ? py : 0.85) + 5.6, pz - 0.15);
                }
                break;
            }
        }
    }

    // Zero per-frame allocations inside update(dt, elapsed)
    function update(dt = 0.016, elapsed = null, stateOpts = null) {
        if (disposed) return;
        const stepDt = Number.isFinite(Number(dt)) ? Math.max(0.0, Math.min(0.1, Number(dt))) : 0.016;
        if (stateOpts && typeof stateOpts === 'object') {
            setTimeOfDay(stateOpts);
        }
        internalElapsed += stepDt;
        const t = (elapsed !== null && elapsed !== undefined && Number.isFinite(Number(elapsed)))
            ? Number(elapsed)
            : internalElapsed;

        // 1. Waterfall cascade & stream foam flow
        if (surfaceMaps.streamWaterMap && surfaceMaps.streamWaterMap.offset) {
            surfaceMaps.streamWaterMap.offset.y = (t * 0.78) % 1;
        }
        for (let i = 0; i < waterfallMistPuffs.length; i += 1) {
            const mp = waterfallMistPuffs[i];
            const cyc = (t * 0.9 + mp.phase) % 1;
            mp.mesh.position.y = mp.baseY + cyc * 1.15;
            const sc = 0.58 + Math.sin(cyc * Math.PI) * 0.62;
            mp.mesh.scale.set(sc, sc * 0.78, sc);
        }

        // 2. Gentle pier sailboat harbor bobbing & sail breath
        if (includeSailboat) {
            sailboatGroup.position.y = sailboatBaseY + Math.sin(t * 1.75) * 0.16;
            sailboatGroup.rotation.x = Math.sin(t * 1.32) * 0.055;
            sailboatGroup.rotation.z = Math.cos(t * 1.55) * 0.07;
            if (sailboatMainSail) {
                sailboatMainSail.rotation.y = Math.PI * 0.44 + Math.sin(t * 2.3) * 0.065;
            }
        }

        // 3. Shoreline foam gentle tide pulse
        if (shorelineFoamMesh) {
            const fp = 1 + Math.sin(t * 1.3) * 0.014;
            shorelineFoamMesh.scale.set(fp, fp, 1);
        }

        // 4. String light & warm window breathing (warmer at sunset/night & Starry Rest Mode)
        const prof = getGlowProfile();
        stringBulbMat.emissiveIntensity = prof.bulbBase + Math.sin(t * 3.1) * 0.22;
        warmWindowMat.emissiveIntensity = prof.windowBase + Math.sin(t * 2.3) * 0.15;

        // 5. Optional preset lighthouse beam rotation
        if (lighthouseBeamPivot) {
            lighthouseBeamPivot.rotation.y = t * 0.7;
        }

        // 6. v236 Ultra-lightweight sunlit sunbeam breathing (zero allocations, auto-paused in Eco/Rest)
        if (sunbeamsGroup.visible && sunbeamEntries.length > 0) {
            const pal = getSunlitAtmospherePalette(timePhase, isRestMode);
            for (let i = 0; i < sunbeamEntries.length; i += 1) {
                const ent = sunbeamEntries[i];
                const pulse = 0.86 + Math.sin(t * 0.65 + ent.phase) * 0.14;
                if (ent.mat) ent.mat.opacity = pal.sunbeamOpacity * ent.opacityScale * pulse;
                if (ent.mesh && ent.mesh.rotation) {
                    ent.mesh.rotation.z = ent.baseRz + Math.sin(t * 0.35 + ent.phase) * 0.018;
                }
            }
        }
    }

    function dispose() {
        if (disposed) return;
        disposed = true;
        if (root.parent && typeof root.parent.remove === 'function') {
            try { root.parent.remove(root); } catch (_e) {}
        } else if (scene && typeof scene.remove === 'function') {
            try { scene.remove(root); } catch (_e) {}
        }
        if (surfaceMaps && typeof surfaceMaps.dispose === 'function') {
            try { surfaceMaps.dispose(); } catch (_e) {}
        }
        const seenGeo = new Set();
        const seenMat = new Set();
        const seenTex = new Set();
        const disposeTex = (tx) => {
            if (tx && !tx.__fogDisposed && typeof tx.dispose === 'function' && !seenTex.has(tx)) {
                seenTex.add(tx);
                tx.__fogDisposed = true;
                try { tx.dispose(); } catch (_e) {}
            }
        };
        const disposeGeo = (g) => {
            if (g && !g.__fogDisposed && typeof g.dispose === 'function' && !seenGeo.has(g)) {
                seenGeo.add(g);
                g.__fogDisposed = true;
                try { g.dispose(); } catch (_e) {}
            }
        };
        const disposeMat = (m) => {
            if (m && !m.__fogDisposed && typeof m.dispose === 'function' && !seenMat.has(m)) {
                seenMat.add(m);
                m.__fogDisposed = true;
                if (m.map) disposeTex(m.map);
                if (m.bumpMap) disposeTex(m.bumpMap);
                try { m.dispose(); } catch (_e) {}
            }
        };
        if (typeof root.traverse === 'function') {
            root.traverse((obj) => {
                if (obj.geometry) disposeGeo(obj.geometry);
                if (obj.material) {
                    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                    for (let i = 0; i < mats.length; i += 1) disposeMat(mats[i]);
                }
            });
        }
        for (let i = 0; i < ownedGeos.length; i += 1) disposeGeo(ownedGeos[i]);
        for (let i = 0; i < ownedMats.length; i += 1) disposeMat(ownedMats[i]);
        for (let i = 0; i < ownedTextures.length; i += 1) disposeTex(ownedTextures[i]);
        ownedGeos.length = 0;
        ownedMats.length = 0;
        ownedTextures.length = 0;
        waterfallMistPuffs.length = 0;
        sunbeamEntries.length = 0;
    }

    update(0, 0);

    return {
        version: STORYBOOK_ROLLOUT_VERSION,
        sunlitVersion: SUNLIT_ATMOSPHERE_VERSION,
        preset,
        graphicsMode: isEco ? 'eco' : 'standard',
        group: root,
        handles: {
            surfaceMaps,
            terrainTrimGroup,
            stringLightsGroup,
            stringLightsMesh,
            contactShadowsMesh,
            waterfallGroup,
            sailboatGroup,
            satelliteIsletsGroup,
            coastalTrimGroup,
            lighthouseBeamPivot,
            sunbeamsGroup,
            sunbeamMeshes: sunbeamEntries.map((e) => e.mesh)
        },
        stats: {
            stringLightBulbCount,
            contactShadowCount,
            satelliteIsletCount,
            waterfallMistCount: waterfallMistPuffs.length,
            sunbeamCount: sunbeamEntries.length,
            drawCallHint
        },
        setTimeOfDay,
        setShowcasePedestalPosition,
        update,
        dispose
    };
}

/**
 * v236 — Main Island Sunlit Storybook Atmosphere Controller.
 * Unifies:
 *   1. True 3-Point Storybook Lighting:
 *      - Sky-to-lagoon HemisphereLight (#FFF8EB warm ivory sky + #7DD3C8 coastal seafoam bounce in daylight;
 *        warm peach/amber at sunset; calm twilight indigo in Starry Rest Mode)
 *      - Warm sunlit key DirectionalLight (sun)
 *      - Subtle warm rim/fill directional accent light popping avatars, outfits & foliage off the background
 *        without overexposing terrain (+ cool sky counter-fill)
 *   2. Manila Time-of-Day Exponential Coastal Mist (FogExp2):
 *      - Sunlit turquoise-mist daylight, golden-apricot sunset, starry twilight indigo night
 *   3. Ultra-Lightweight Additive Sunbeam Cones (2–3 cones, depthWrite: false, low opacity):
 *      - Filtering warmly over the Burning Bush sanctuary & Avatar Showcase stone pedestal
 *      - Disabled automatically in Eco Mode and Starry Rest Mode
 *   4. Zero per-frame allocations inside update(), graceful headless fallback, and 100% GPU .dispose().
 */
export function applyMainIslandSunlitAtmosphere(THREE, scene, opts = {}) {
    const T = THREE;
    const cfg = opts && typeof opts === 'object' ? opts : {};
    let isEco = String(cfg.graphicsMode || (cfg.ecoGraphics ? 'eco' : 'standard')) === 'eco';
    let isRestMode = Boolean(cfg.isRestMode);
    let timePhase = String(cfg.timePhase || (isRestMode ? 'night' : 'day'));
    const includeSunbeams = cfg.includeSunbeams !== false;

    const pal = getSunlitAtmospherePalette(timePhase, isRestMode);
    const ownedNodes = [];
    const ownedGeos = [];
    const ownedMats = [];

    const existing = cfg.existingLights && typeof cfg.existingLights === 'object' ? cfg.existingLights : {};
    const targetRenderer = cfg.renderer && typeof cfg.renderer === 'object' ? cfg.renderer : null;

    // 1. Sky-to-Lagoon HemisphereLight
    let hemiLight = existing.hemiLight || null;
    if (!hemiLight && typeof T.HemisphereLight === 'function') {
        hemiLight = new T.HemisphereLight(pal.hemiSky, pal.hemiGround, pal.hemiIntensity);
        hemiLight.name = 'SunlitHemisphereLight';
        if (scene && typeof scene.add === 'function') scene.add(hemiLight);
        ownedNodes.push(hemiLight);
    }

    // 2. Warm Key Sun DirectionalLight
    let sunLight = existing.sunLight || null;
    if (!sunLight && typeof T.DirectionalLight === 'function') {
        sunLight = new T.DirectionalLight(pal.sunHex, pal.sunIntensity);
        sunLight.name = 'SunlitKeyLight';
        if (sunLight.position && typeof sunLight.position.set === 'function') {
            sunLight.position.set(28, 36, 22);
        }
        if (cfg.castShadow !== false && !isEco) {
            sunLight.castShadow = true;
        }
        if (scene && typeof scene.add === 'function') scene.add(sunLight);
        ownedNodes.push(sunLight);
    }

    // 3. Cool Coastal Sky Counter-Fill DirectionalLight
    let fillLight = existing.fillLight || null;
    if (!fillLight && typeof T.DirectionalLight === 'function') {
        fillLight = new T.DirectionalLight(pal.fillHex, pal.fillIntensity);
        fillLight.name = 'SunlitSkyFillLight';
        if (fillLight.position && typeof fillLight.position.set === 'function') {
            fillLight.position.set(-28, 16, -24);
        }
        if (scene && typeof scene.add === 'function') scene.add(fillLight);
        ownedNodes.push(fillLight);
    }

    // 4. Subtle Warm Rim/Accent DirectionalLight (pops avatars & coastal foliage cleanly off background)
    let rimLight = existing.rimLight || null;
    if (!rimLight && typeof T.DirectionalLight === 'function') {
        rimLight = new T.DirectionalLight(pal.rimHex, pal.rimIntensity);
        rimLight.name = 'SunlitWarmRimAccentLight';
        if (rimLight.position && typeof rimLight.position.set === 'function') {
            rimLight.position.set(16, 13, -28);
        }
        if (scene && typeof scene.add === 'function') scene.add(rimLight);
        ownedNodes.push(rimLight);
    }

    // 5. Manila Time-of-Day Exponential Coastal Mist (FogExp2)
    if (scene && typeof T.FogExp2 === 'function') {
        scene.fog = new T.FogExp2(pal.fogHex, pal.fogDensity);
    }

    // 6. Lightweight Additive Sunbeam Cones (disabled automatically in Eco Mode & Starry Rest Mode)
    const rootGroup = new T.Group();
    rootGroup.name = 'MainIslandSunlitAtmosphere';
    rootGroup.userData.sunlitAtmosphereVersion = SUNLIT_ATMOSPHERE_VERSION;
    const sunbeamsGroup = new T.Group();
    sunbeamsGroup.name = 'MainIslandSunbeams';
    const beamEntries = [];

    const mountPoint = (cfg.sunbeamParent && typeof cfg.sunbeamParent.add === 'function') ? cfg.sunbeamParent : scene;
    if (includeSunbeams && !isEco && typeof T.ConeGeometry === 'function') {
        const MatCtor = typeof T.MeshBasicMaterial === 'function' ? T.MeshBasicMaterial : T.MeshStandardMaterial;
        const specs = [
            { id: 'burning-bush-primary', x: -0.6, y: 7.4, z: -0.5, rx: 0.14, rz: -0.22, rad: 3.1, h: 14.2, opacityScale: 1.0, phase: 0.0 },
            { id: 'burning-bush-accent', x: 1.35, y: 6.9, z: 0.85, rx: -0.1, rz: -0.18, rad: 2.35, h: 13.0, opacityScale: 0.82, phase: 1.7 },
            { id: 'showcase-pedestal', x: 2.2, y: 6.4, z: 3.8, rx: 0.11, rz: -0.16, rad: 2.1, h: 12.2, opacityScale: 0.9, phase: 3.1 }
        ];
        for (let i = 0; i < specs.length; i += 1) {
            const sp = specs[i];
            const geo = new T.ConeGeometry(sp.rad, sp.h, 8, 1, true);
            const matOpts = {
                color: pal.sunbeamHex,
                transparent: true,
                opacity: pal.sunbeamsEnabled ? (pal.sunbeamOpacity * sp.opacityScale) : 0,
                depthWrite: false,
                side: T.DoubleSide
            };
            if (T.AdditiveBlending !== undefined) matOpts.blending = T.AdditiveBlending;
            const mat = new MatCtor(matOpts);
            const mesh = new T.Mesh(geo, mat);
            mesh.name = `MainIslandSunbeam_${sp.id}`;
            mesh.position.set(sp.x, sp.y, sp.z);
            mesh.rotation.set(sp.rx, 0, sp.rz);
            mesh.userData.isSunlitSunbeam = true;
            mesh.userData.sunbeamId = sp.id;
            sunbeamsGroup.add(mesh);
            ownedGeos.push(geo);
            ownedMats.push(mat);
            beamEntries.push({
                id: sp.id,
                mesh,
                mat,
                baseRz: sp.rz,
                opacityScale: sp.opacityScale,
                phase: sp.phase
            });
        }
        sunbeamsGroup.visible = Boolean(pal.sunbeamsEnabled && !isEco);
        rootGroup.add(sunbeamsGroup);
    }

    if (mountPoint && typeof mountPoint.add === 'function') {
        mountPoint.add(rootGroup);
    }

    function applyColorHex(targetObj, prop, hex) {
        if (!targetObj || !targetObj[prop]) return;
        if (typeof targetObj[prop].setHex === 'function') {
            targetObj[prop].setHex(hex);
        } else {
            targetObj[prop] = hex;
        }
    }

    let activePalette = pal;
    function syncAll() {
        activePalette = getSunlitAtmospherePalette(timePhase, isRestMode);
        if (hemiLight) {
            applyColorHex(hemiLight, 'color', activePalette.hemiSky);
            applyColorHex(hemiLight, 'groundColor', activePalette.hemiGround);
            hemiLight.intensity = activePalette.hemiIntensity;
        }
        if (sunLight) {
            applyColorHex(sunLight, 'color', activePalette.sunHex);
            sunLight.intensity = activePalette.sunIntensity;
        }
        if (fillLight) {
            applyColorHex(fillLight, 'color', activePalette.fillHex);
            fillLight.intensity = activePalette.fillIntensity;
        }
        if (rimLight) {
            applyColorHex(rimLight, 'color', activePalette.rimHex);
            rimLight.intensity = activePalette.rimIntensity;
        }
        if (scene && scene.fog) {
            applyColorHex(scene.fog, 'color', activePalette.fogHex);
            if ('density' in scene.fog) scene.fog.density = activePalette.fogDensity;
        }
        configureCrispRendererAndShadows(T, targetRenderer, sunLight, {
            graphicsMode: isEco ? 'eco' : 'standard',
            isRestMode,
            timePhase
        });
        const beamsOn = Boolean(!isEco && activePalette.sunbeamsEnabled && beamEntries.length > 0);
        sunbeamsGroup.visible = beamsOn;
        for (let i = 0; i < beamEntries.length; i += 1) {
            const ent = beamEntries[i];
            applyColorHex(ent.mat, 'color', activePalette.sunbeamHex);
            if (ent.mat) ent.mat.opacity = beamsOn ? (activePalette.sunbeamOpacity * ent.opacityScale) : 0;
        }
    }

    syncAll();

    let disposed = false;
    let internalElapsed = 0;

    function setTimeOfDay(next = {}) {
        if (disposed || !next || typeof next !== 'object') return;
        if (next.isRestMode !== undefined) isRestMode = Boolean(next.isRestMode);
        if (next.timePhase !== undefined && next.timePhase !== null) timePhase = String(next.timePhase);
        if (next.isEco !== undefined) isEco = Boolean(next.isEco);
        syncAll();
    }

    function setEcoMode(nextEco) {
        if (disposed) return;
        isEco = Boolean(nextEco);
        syncAll();
    }

    function setShowcasePedestalPosition(pos) {
        if (disposed || !pos || beamEntries.length === 0) return;
        const px = Number(pos.x);
        const py = Number(pos.y);
        const pz = Number(pos.z);
        if (!Number.isFinite(px) || !Number.isFinite(pz)) return;
        for (let i = 0; i < beamEntries.length; i += 1) {
            if (beamEntries[i].id === 'showcase-pedestal') {
                beamEntries[i].mesh.position.set(px + 0.35, (Number.isFinite(py) ? py : 0.85) + 5.6, pz - 0.15);
                break;
            }
        }
    }

    function update(dt = 0.016, elapsed = null) {
        if (disposed) return;
        const stepDt = Number.isFinite(Number(dt)) ? Math.max(0.0, Math.min(0.1, Number(dt))) : 0.016;
        internalElapsed += stepDt;
        const t = (elapsed !== null && elapsed !== undefined && Number.isFinite(Number(elapsed)))
            ? Number(elapsed)
            : internalElapsed;
        if (!sunbeamsGroup.visible || beamEntries.length === 0) return;
        for (let i = 0; i < beamEntries.length; i += 1) {
            const ent = beamEntries[i];
            const pulse = 0.86 + Math.sin(t * 0.65 + ent.phase) * 0.14;
            if (ent.mat) ent.mat.opacity = activePalette.sunbeamOpacity * ent.opacityScale * pulse;
            if (ent.mesh && ent.mesh.rotation) {
                ent.mesh.rotation.z = ent.baseRz + Math.sin(t * 0.35 + ent.phase) * 0.018;
            }
        }
    }

    function dispose() {
        if (disposed) return;
        disposed = true;
        if (rootGroup.parent && typeof rootGroup.parent.remove === 'function') {
            try { rootGroup.parent.remove(rootGroup); } catch (_e) {}
        } else if (mountPoint && typeof mountPoint.remove === 'function') {
            try { mountPoint.remove(rootGroup); } catch (_e) {}
        }
        for (let i = 0; i < ownedNodes.length; i += 1) {
            const node = ownedNodes[i];
            if (node && node.parent && typeof node.parent.remove === 'function') {
                try { node.parent.remove(node); } catch (_e) {}
            } else if (scene && typeof scene.remove === 'function') {
                try { scene.remove(node); } catch (_e) {}
            }
        }
        for (let i = 0; i < ownedGeos.length; i += 1) {
            if (ownedGeos[i] && typeof ownedGeos[i].dispose === 'function') {
                try { ownedGeos[i].dispose(); } catch (_e) {}
            }
        }
        for (let i = 0; i < ownedMats.length; i += 1) {
            if (ownedMats[i] && typeof ownedMats[i].dispose === 'function') {
                try { ownedMats[i].dispose(); } catch (_e) {}
            }
        }
        ownedNodes.length = 0;
        ownedGeos.length = 0;
        ownedMats.length = 0;
        beamEntries.length = 0;
    }

    return {
        version: SUNLIT_ATMOSPHERE_VERSION,
        crispWorldVersion: CRISP_WORLD_VERSION,
        graphicsMode: isEco ? 'eco' : 'standard',
        group: rootGroup,
        sunbeamsGroup,
        sunbeamMeshes: beamEntries.map((e) => e.mesh),
        lights: { hemiLight, sunLight, fillLight, rimLight },
        getPalette: () => activePalette,
        stats: {
            sunbeamCount: beamEntries.length,
            hasThreePointLighting: Boolean(hemiLight && sunLight && rimLight),
            hasCoastalMist: Boolean(scene && scene.fog),
            isEco,
            isRestMode,
            drawCallHint: beamEntries.length
        },
        setTimeOfDay,
        setEcoMode,
        setShowcasePedestalPosition,
        update,
        dispose
    };
}

export const KoinoniaVisualPBR = {
    LIVING_WORLD_VERSION,
    WEEK2_PBR_VERSION,
    WEEK3_PBR_VERSION,
    WEEK4_PBR_VERSION,
    BUILD_PROJECTS_PBR_VERSION,
    BUILD_SHOWCASE_PBR_VERSION,
    STORYBOOK_PROTOTYPE_VERSION,
    STORYBOOK_ROLLOUT_VERSION,
    SUNLIT_ATMOSPHERE_VERSION,
    CRISP_WORLD_VERSION,
    CRISP_RENDERER_EXPOSURE,
    CRISP_SHADOW_CONFIG,
    isMobileOrTouchViewport,
    resolveProceduralTexSize,
    clearProceduralTextureCache,
    getProceduralTextureCacheStats,
    getCrispRendererExposure,
    configureCrispRendererAndShadows,
    SUNLIT_ATMOSPHERE_PALETTES,
    getSunlitAtmospherePalette,
    applyMainIslandSunlitAtmosphere,
    createStorybookSurfaceMaps,
    buildStorybookIslandPrototype,
    applyStorybookIslandAtmosphereAndTrim,
    DAWNBREAK_BUILD_PROJECTS,
    getDawnbreakBuildProject,
    buildInteractiveCommunityProject,
    createSculptedPalmFrondGeometry,
    createCurvedRingedPalmTrunkGeometry,
    createPalmFrondTextureMap,
    createFoliagePBRMaps,
    createWorldSurfacePBRMaps,
    buildBranchingTree,
    buildCurvedCoconutPalm,
    buildBambooNipaPavilion,
    buildFiestaBuntingLine,
    buildCapizStarLantern,
    buildSunspireGrandSanctuary,
    buildCoastalLighthouseLandmark,
    buildCoralStoneArchway,
    buildLagoonBellSanctuaryLandmark,
    createSoaringBirdFlock,
    createFriendlyIslandDogs,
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
