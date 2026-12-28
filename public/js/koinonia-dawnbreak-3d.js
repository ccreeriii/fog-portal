/* ==========================================================================
   FOG Portal v201 — Season 1: "Dawnbreak: Harbor Crew" 3D Mission Engine
   public/js/koinonia-dawnbreak-3d.js

   Flagship 30-Day Solo + Weekend Co-Op Archipelago Adventure powered by
   vendored Three.js v0.185.1, KoinoniaMainMapRig, KoinoniaScenicHorizon,
   KoinoniaAvatar & KoinoniaMobileControls:
   - 5 Genuinely Distinct, Non-Circular 3D Biomes:
     1. harbor_port     — L-Shaped Coastal Port, Stone Quay, Timber Docks,
                          Warehouse, Crane, Moored Sailboats & Lakeside Pavilion
     2. open_sea_voyage — Playable Steerable Sailboat/Skiff Mode with Custom
                          Avatar at the Helm, Sea-Stacks, Channel Buoys & Islets
     3. mountain_ridge  — Zigzag 3-Tier Highland Switchbacks, Stone Ramps,
                          Suspension Bridge, Cascading Waterfall & Pines
     4. coral_lagoon    — Translucent Turquoise Reef, Stepped Causeways,
                          Coral Arches, Instanced Anemones, Kelp, Bubbles & Fish
     5. spire_terraces  — Multi-Level Mediterranean Hillside Town, Stone Stairs,
                          Market Awnings, Amphitheater & Grand Sunspire
   - Warm, Non-Blocking Optional "✨ Pause & Center" Peace Lantern:
     * Never blocks or nags players; offers a gentle optional moment of
       gratitude/peace for a 2.5s golden ripple, calm breeze, warm glow &
       lantern link with Pip the Bot (never an auto-win).
   - Bulletproof Mobile Joystick & Portrait HUD:
     * Flex-centered knob at (0, 0) idle; full pointer capture + window
       pointerup/pointercancel/lostpointercapture/blur/visibilitychange reset
     * Compact mobile-safe top-left HUD card with zero overflow on 390px screens
   - 60 FPS Mobile Hygiene: DPR <= 2 (<= 1.25 Eco), InstancedMesh, zero
     per-frame allocations, preserveDrawingBuffer: false, full .dispose().
   ========================================================================== */

import * as DEFAULT_THREE from '/vendor/three/three.module.min.js';
import { buildScenicHorizonBackdrop, sampleOceanWaveHeight } from './koinonia-scenic-horizon.js?v=210';
import { triggerControlFeedback, updateJoystickVisuals } from './koinonia-mobile-controls.js?v=210';
import { createMainMapCameraRig, createActivePlayerAvatar, applyMainMapLightingAndAtmosphere, buildMainMapScenicBase, stepAvatarHeading, getManilaTimeOfDayPalette, createLiveRoomSync } from './koinonia-main-map-rig.js?v=210';

const OVERLAY_ID = 'koinoniaDawnbreakOverlay';
const SEASON_SLUG = 'jan-2027-dawnbreak';

export const BIOME_META = Object.freeze({
    harbor_port: Object.freeze({
        key: 'harbor_port',
        label: 'Harbor Port & Docks',
        icon: '⚓',
        isBoatMode: false,
        bounds: { minX: -16.5, maxX: 18.5, minZ: -16.5, maxZ: 17.5 }
    }),
    open_sea_voyage: Object.freeze({
        key: 'open_sea_voyage',
        label: 'Open Sea & Lighthouse Channel',
        icon: '⛵',
        isBoatMode: true,
        bounds: { minX: -28.0, maxX: 28.0, minZ: -28.0, maxZ: 24.0 }
    }),
    mountain_ridge: Object.freeze({
        key: 'mountain_ridge',
        label: 'Highland Switchback Ridge',
        icon: '⛰️',
        isBoatMode: false,
        bounds: { minX: -15.5, maxX: 15.5, minZ: -22.5, maxZ: 16.5 }
    }),
    coral_lagoon: Object.freeze({
        key: 'coral_lagoon',
        label: 'Crystal Coral Reef Lagoon',
        icon: '🪸',
        isBoatMode: false,
        bounds: { minX: -17.5, maxX: 17.5, minZ: -18.5, maxZ: 16.5 }
    }),
    spire_terraces: Object.freeze({
        key: 'spire_terraces',
        label: 'Sunspire Terraced Town',
        icon: '🌅',
        isBoatMode: false,
        bounds: { minX: -16.5, maxX: 16.5, minZ: -20.5, maxZ: 15.5 }
    })
});

const DAY_TO_BIOME = Object.freeze({
    1: 'harbor_port', 2: 'harbor_port', 3: 'harbor_port', 4: 'harbor_port', 5: 'harbor_port', 6: 'harbor_port',
    7: 'open_sea_voyage', 11: 'open_sea_voyage', 12: 'open_sea_voyage', 13: 'open_sea_voyage', 14: 'open_sea_voyage',
    8: 'mountain_ridge', 9: 'mountain_ridge', 10: 'mountain_ridge', 15: 'mountain_ridge', 16: 'mountain_ridge',
    17: 'mountain_ridge', 18: 'mountain_ridge', 21: 'mountain_ridge',
    19: 'coral_lagoon', 20: 'coral_lagoon', 22: 'coral_lagoon', 23: 'coral_lagoon', 24: 'coral_lagoon', 25: 'coral_lagoon',
    26: 'spire_terraces', 27: 'spire_terraces', 28: 'spire_terraces', 29: 'spire_terraces', 30: 'spire_terraces'
});

export function resolveBiomeForDay(dayDef = {}) {
    const raw = String((dayDef && dayDef.region) || '').trim();
    if (BIOME_META[raw]) return raw;
    const dayNum = Math.max(1, Math.min(30, Math.floor(Number(dayDef && dayDef.day) || 1)));
    return DAY_TO_BIOME[dayNum] || 'harbor_port';
}

export const SKY_PHASE_PALETTES = Object.freeze({
    stormy_indigo: Object.freeze({
        key: 'stormy_indigo',
        label: 'Breezy Indigo',
        skyTop: 0x1E2952,
        fogHex: 0x312E81,
        fogDensity: 0.011,
        sunHex: 0xBAE6FD,
        sunIntensity: 0.92,
        hemiSky: 0x818CF8,
        hemiGround: 0x1E293B,
        hemiIntensity: 0.74,
        chapelGlow: 0xF59E0B,
        chapelGlowIntensity: 1.55,
        windStrength: 2.2,
        starryMode: true
    }),
    rose_dawn: Object.freeze({
        key: 'rose_dawn',
        label: 'Soft Rose Dawn',
        skyTop: 0x4C1D95,
        fogHex: 0xFBCFE8,
        fogDensity: 0.0085,
        sunHex: 0xFDBA74,
        sunIntensity: 1.05,
        hemiSky: 0xF9A8D4,
        hemiGround: 0x78350F,
        hemiIntensity: 0.82,
        chapelGlow: 0xFBBF24,
        chapelGlowIntensity: 1.25,
        windStrength: 1.6,
        starryMode: false
    }),
    clear_morning: Object.freeze({
        key: 'clear_morning',
        label: 'Clear Morning',
        skyTop: 0x0284C7,
        fogHex: 0xBAE6FD,
        fogDensity: 0.006,
        sunHex: 0xFEF08A,
        sunIntensity: 1.18,
        hemiSky: 0x7DD3FC,
        hemiGround: 0x365314,
        hemiIntensity: 0.92,
        chapelGlow: 0xFDE047,
        chapelGlowIntensity: 1.0,
        windStrength: 1.4,
        starryMode: false
    }),
    golden_sunrise: Object.freeze({
        key: 'golden_sunrise',
        label: 'Golden Sunrise',
        skyTop: 0x0369A1,
        fogHex: 0xFDE68A,
        fogDensity: 0.0055,
        sunHex: 0xFDE047,
        sunIntensity: 1.3,
        hemiSky: 0xFDE68A,
        hemiGround: 0x78350F,
        hemiIntensity: 0.98,
        chapelGlow: 0xFEF08A,
        chapelGlowIntensity: 1.4,
        windStrength: 1.0,
        starryMode: false
    })
});

export const SERVANT_ROLE_META = Object.freeze({
    navigator: Object.freeze({ key: 'navigator', label: 'Navigator', icon: '🧭', accent: '#0284C7', abilityLabel: 'Wayfinder Trail', unlockWeek: 1, boost: 'Lights a 6s golden breadcrumb trail to your next goal' }),
    builder: Object.freeze({ key: 'builder', label: 'Builder', icon: '🔨', accent: '#D97706', abilityLabel: 'Crew Lift', unlockWeek: 2, boost: '+25% carry speed & wider reach for 8s' }),
    light_bearer: Object.freeze({ key: 'light_bearer', label: 'Light-Bearer', icon: '🏮', accent: '#EA580C', abilityLabel: 'Clarity Glow', unlockWeek: 3, boost: 'Clears mist & highlights all targets for 8s' }),
    peacemaker: Object.freeze({ key: 'peacemaker', label: 'Peacemaker', icon: '🕊️', accent: '#0D9488', abilityLabel: 'Team Rally', unlockWeek: 4, boost: 'Rallies Pip + sprint boost for 8s' })
});

const DEFAULT_PEACE_PROMPTS = Object.freeze([
    'Grateful for good friends and a fresh start.',
    'Peace & focus for today’s goal.',
    'Lord, bless our teamwork today.'
]);

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function resolveMoodPalette(moodKey) {
    return SKY_PHASE_PALETTES[String(moodKey || 'stormy_indigo')] || SKY_PHASE_PALETTES.stormy_indigo;
}

/**
 * Sample deterministic walkable ground elevation for any biome at (x, z).
 */
export function sampleBiomeGroundY(region, x, z) {
    if (region === 'open_sea_voyage') return 0.12;
    if (region === 'mountain_ridge') {
        // 3 ascending switchback terraces from south (z > 4, y=0.65) -> mid (z -6..4, y=3.0) -> summit (z < -6, y=5.4)
        if (z >= 5.5) return 0.65;
        if (z > 1.5) {
            const t = (5.5 - z) / 4.0;
            return 0.65 + t * 2.35;
        }
        if (z >= -7.5) return 3.0;
        if (z > -11.5) {
            const t = (-7.5 - z) / 4.0;
            return 3.0 + t * 2.4;
        }
        return 5.4;
    }
    if (region === 'spire_terraces') {
        // 3 Mediterranean hillside terraces connected by stone staircases
        if (z >= 4.5) return 0.65;
        if (z > 1.5) {
            const t = (4.5 - z) / 3.0;
            return 0.65 + t * 1.75;
        }
        if (z >= -6.5) return 2.4;
        if (z > -9.5) {
            const t = (-6.5 - z) / 3.0;
            return 2.4 + t * 1.8;
        }
        return 4.2;
    }
    if (region === 'coral_lagoon') {
        return 0.45;
    }
    // harbor_port
    return 0.65;
}

/**
 * Pure deterministic layout builder for any Dawnbreak day (1–30) across all 5 biomes.
 */
export function buildDawnbreakMissionLayout(dayDef = {}) {
    const dayNum = Math.max(1, Math.min(30, Math.floor(Number(dayDef.day) || 1)));
    const objectiveType = String(dayDef.objectiveType || 'mist_trails');
    const isCoop = String(dayDef.mode || '') === 'coop' || objectiveType === 'coop_beacon';
    const region = resolveBiomeForDay(dayDef);
    const biomeInfo = BIOME_META[region] || BIOME_META.harbor_port;

    const layout = {
        day: dayNum,
        region,
        biomeLabel: biomeInfo.label,
        biomeIcon: biomeInfo.icon,
        isBoatMode: Boolean(biomeInfo.isBoatMode),
        bounds: { ...biomeInfo.bounds },
        objectiveType,
        isCoop,
        islandRadius: region === 'open_sea_voyage' ? 30.0 : 21.5,
        spawn: { x: 0, y: 0.65, z: 11.2 },
        botSpawn: { x: -2.8, y: 0.65, z: 10.6 },
        chapelPos: { x: -8.5, y: 0.65, z: -8.0 },
        anchorPos: { x: -2.0, y: 0.65, z: 5.5 },
        dockSupplyPos: { x: -9.0, y: 0.65, z: 6.5 },
        spirePos: { x: 0, y: 0.65, z: -15.5 },
        targets: [],
        steppingStones: [],
        palmCoords: [],
        lanternPosts: [],
        banners: []
    };

    if (region === 'harbor_port') {
        layout.spawn = { x: -4.0, y: 0.65, z: 10.2 };
        layout.botSpawn = { x: -6.5, y: 0.65, z: 9.8 };
        layout.chapelPos = { x: -9.2, y: 0.65, z: -8.4 };
        layout.anchorPos = { x: -3.2, y: 0.65, z: 2.5 };
        layout.dockSupplyPos = { x: -10.5, y: 0.65, z: 5.5 };
        layout.spirePos = { x: 11.5, y: 0.65, z: -10.5 };
        layout.palmCoords = [
            [-14.5, -12.0, 1.05], [-14.2, -3.0, 0.94], [-14.0, 9.5, 0.96],
            [-3.5, -13.5, 1.08], [3.2, -13.2, 1.0], [10.5, -13.4, 0.92]
        ];
        layout.lanternPosts = [
            [-7.5, 8.5], [1.5, 8.5], [9.5, 8.5], [13.5, 1.0],
            [13.5, -7.5], [-2.5, -6.5]
        ];
        layout.banners = [[-6.0, -3.5], [4.5, -3.5], [12.0, 6.0], [12.0, -5.0]];
        layout.steppingStones = [[-2.0, 7.5], [3.5, 7.5], [9.5, 7.5], [11.5, 2.0], [11.5, -4.5]];
        layout.targets = objectiveType === 'calm_squall'
            ? [
                { id: 't1', label: 'Crane Yard Neighbor', x: -10.5, z: 2.0, completed: false },
                { id: 't2', label: 'East Timber Pier', x: 12.2, z: 6.5, completed: false },
                { id: 't3', label: 'Pavilion Lookout', x: 10.5, z: -8.5, completed: false }
            ]
            : [
                { id: 't1', label: 'West Quay Bollard', x: -10.0, z: 1.5, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't2', label: 'South Pier Head', x: 4.5, z: 9.2, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't3', label: 'East Dock Corner', x: 13.0, z: 3.5, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't4', label: 'North Harbor Beacon', x: 11.2, z: -9.5, completed: false, requiresCarry: objectiveType === 'repair_supplies' }
            ];
    } else if (region === 'open_sea_voyage') {
        layout.spawn = { x: 0, y: 0.12, z: 16.0 };
        layout.botSpawn = { x: -4.2, y: 0.12, z: 15.2 };
        layout.chapelPos = { x: 0, y: 0.5, z: -21.5 };
        layout.anchorPos = { x: 0, y: 0.2, z: 8.5 };
        layout.dockSupplyPos = { x: -7.5, y: 0.2, z: 12.0 };
        layout.spirePos = { x: 0, y: 0.6, z: -21.5 };
        layout.palmCoords = [
            [-18.0, 5.5, 1.05], [-16.5, 7.2, 0.9], [17.5, -4.5, 1.1],
            [19.2, -6.2, 0.92], [-14.0, -14.5, 1.0], [15.5, 11.0, 0.95]
        ];
        layout.lanternPosts = [[-4.5, 18.0], [4.5, 18.0], [-4.5, -18.5], [4.5, -18.5]];
        layout.banners = [[-3.8, -19.5], [3.8, -19.5]];
        layout.steppingStones = [[-3.5, 6.0], [4.0, 1.0], [-4.5, -5.0], [3.5, -11.5]];
        if (isCoop) {
            layout.targets = [
                { id: 'op1', label: 'West Channel Buoy', x: -11.0, z: -2.0, completed: false, coopPlate: true },
                { id: 'op2', label: 'East Channel Buoy', x: 11.0, z: -2.0, completed: false, coopPlate: true },
                { id: 'op3', label: 'Lighthouse Channel Dock', x: 0.0, z: -17.5, completed: false, isFinalSpire: true }
            ];
        } else if (objectiveType === 'calm_squall') {
            layout.targets = [
                { id: 'c1', label: 'West Sea-Stack Post', x: -13.5, z: 2.5, completed: false },
                { id: 'c2', label: 'East Sandbar Islet', x: 13.5, z: -4.5, completed: false },
                { id: 'c3', label: 'Lighthouse Pier', x: 0.0, z: -17.2, completed: false }
            ];
        } else {
            layout.targets = [
                { id: 't1', label: 'South Channel Buoy', x: -8.5, z: 4.5, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't2', label: 'West Sea-Stack Marker', x: -12.0, z: -6.5, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't3', label: 'East Sandbar Buoy', x: 11.5, z: -5.0, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't4', label: 'North Lighthouse Buoy', x: 0.0, z: -17.2, completed: false, requiresCarry: objectiveType === 'repair_supplies' }
            ];
        }
    } else if (region === 'mountain_ridge') {
        layout.spawn = { x: -4.0, y: 0.65, z: 11.5 };
        layout.botSpawn = { x: -6.2, y: 0.65, z: 10.8 };
        layout.chapelPos = { x: 0, y: 5.4, z: -17.5 };
        layout.anchorPos = { x: 2.5, y: 0.65, z: 8.5 };
        layout.dockSupplyPos = { x: -8.5, y: 0.65, z: 9.5 };
        layout.spirePos = { x: 0, y: 5.4, z: -17.5 };
        layout.palmCoords = [
            [-11.5, 11.0, 1.15], [11.5, 10.2, 1.1], [-12.0, -1.5, 1.2],
            [11.8, -2.2, 1.15], [-10.5, -14.5, 1.25], [10.8, -14.0, 1.2],
            [-6.8, -18.5, 1.1], [7.2, -18.2, 1.08]
        ];
        layout.lanternPosts = [[-5.0, 8.0], [5.5, 8.0], [-6.5, -2.5], [6.5, -2.5], [-4.5, -13.5], [4.5, -13.5]];
        layout.banners = [[-3.5, -14.8], [3.5, -14.8]];
        layout.steppingStones = [[3.0, 5.0], [4.5, 2.0], [0.0, -2.5], [-4.5, -8.0], [-2.0, -11.5]];
        if (isCoop) {
            layout.targets = [
                { id: 'op1', label: 'West Ridge Pad', x: -6.5, z: -3.0, completed: false, coopPlate: true },
                { id: 'op2', label: 'East Bridge Pad', x: 6.5, z: -3.0, completed: false, coopPlate: true },
                { id: 'op3', label: 'Summit Lookout Beacon', x: 0.0, z: -15.5, completed: false, isFinalSpire: true }
            ];
        } else if (objectiveType === 'calm_squall') {
            layout.targets = [
                { id: 'c1', label: 'Lower Trail Camp', x: 7.0, z: 8.0, completed: false },
                { id: 'c2', label: 'Suspension Bridge Overlook', x: -5.5, z: -3.0, completed: false },
                { id: 'c3', label: 'Highland Summit Lookout', x: 0.0, z: -15.5, completed: false }
            ];
        } else {
            layout.targets = [
                { id: 't1', label: 'First Switchback Turn', x: 7.5, z: 7.5, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't2', label: 'Waterfall Canyon Bridge', x: -6.5, z: -2.8, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't3', label: 'Mid-Ridge Pine Post', x: 6.5, z: -4.2, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't4', label: 'Summit Flag Lookout', x: 0.0, z: -15.5, completed: false, requiresCarry: objectiveType === 'repair_supplies' }
            ];
        }
    } else if (region === 'coral_lagoon') {
        layout.spawn = { x: 0, y: 0.45, z: 11.5 };
        layout.botSpawn = { x: -2.8, y: 0.45, z: 10.8 };
        layout.chapelPos = { x: 0, y: 0.45, z: -14.5 };
        layout.anchorPos = { x: 0, y: 0.45, z: 5.0 };
        layout.dockSupplyPos = { x: -8.0, y: 0.45, z: 7.0 };
        layout.spirePos = { x: 0, y: 0.45, z: -14.5 };
        layout.palmCoords = [
            [-12.5, 7.5, 1.05], [12.5, 7.2, 1.0], [-13.5, -3.5, 1.15],
            [13.2, -3.8, 1.1], [-10.0, -12.5, 1.08], [10.2, -12.2, 1.12]
        ];
        layout.lanternPosts = [[-5.0, 6.5], [5.0, 6.5], [-7.5, -2.5], [7.5, -2.5], [-4.5, -11.0], [4.5, -11.0]];
        layout.banners = [[-4.0, -9.5], [4.0, -9.5]];
        layout.steppingStones = [[-5.5, 3.0], [-7.5, -3.0], [5.5, 3.0], [7.5, -3.0], [0.0, -8.5]];
        layout.targets = objectiveType === 'calm_squall'
            ? [
                { id: 'c1', label: 'West Coral Arch', x: -9.5, z: -1.5, completed: false },
                { id: 'c2', label: 'East Kelp Garden', x: 9.5, z: -1.5, completed: false },
                { id: 'c3', label: 'Crystal Reef Heart', x: 0.0, z: -12.5, completed: false }
            ]
            : [
                { id: 't1', label: 'West Anemone Step', x: -9.2, z: 2.5, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't2', label: 'North-West Coral Arch', x: -7.5, z: -8.5, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't3', label: 'East Kelp Causeway', x: 9.2, z: -2.0, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't4', label: 'Lagoon Sanctuary Arch', x: 0.0, z: -12.8, completed: false, requiresCarry: objectiveType === 'repair_supplies' }
            ];
    } else {
        // spire_terraces (Multi-Level Mediterranean Hillside Town)
        layout.spawn = { x: 0, y: 0.65, z: 11.2 };
        layout.botSpawn = { x: -2.8, y: 0.65, z: 10.6 };
        layout.chapelPos = { x: 0, y: 4.2, z: -15.5 };
        layout.anchorPos = { x: 0, y: 0.65, z: 6.2 };
        layout.dockSupplyPos = { x: -8.5, y: 0.65, z: 8.5 };
        layout.spirePos = { x: 0, y: 4.2, z: -15.5 };
        layout.palmCoords = [
            [-12.5, 9.0, 1.0], [12.5, 9.0, 1.0], [-12.0, -2.0, 1.08],
            [12.0, -2.0, 1.08], [-10.5, -13.0, 1.12], [10.5, -13.0, 1.12]
        ];
        layout.lanternPosts = [[-5.5, 8.5], [5.5, 8.5], [-7.5, -2.0], [7.5, -2.0], [-5.0, -12.5], [5.0, -12.5]];
        layout.banners = [[-6.2, 4.5], [6.2, 4.5], [-5.2, -9.5], [5.2, -9.5]];
        layout.steppingStones = [[-3.5, 2.5], [3.5, 2.5], [0.0, -2.0], [0.0, -8.0]];
        if (isCoop) {
            layout.targets = [
                { id: 'op1', label: 'West Market Terrace Pad', x: -7.2, z: -2.5, completed: false, coopPlate: true },
                { id: 'op2', label: 'East Amphitheater Pad', x: 7.2, z: -2.5, completed: false, coopPlate: true },
                { id: 'op3', label: 'Grand Sunspire Beacon', x: 0.0, z: -13.8, completed: false, isFinalSpire: true }
            ];
        } else if (objectiveType === 'calm_squall') {
            layout.targets = [
                { id: 'c1', label: 'Lower Market Bell', x: -8.5, z: 7.0, completed: false },
                { id: 'c2', label: 'Amphitheater Bell', x: 8.5, z: -2.5, completed: false },
                { id: 'c3', label: 'Sunspire Summit Bell', x: 0.0, z: -13.5, completed: false }
            ];
        } else {
            layout.targets = [
                { id: 't1', label: 'West Awning Stall', x: -8.5, z: 6.8, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't2', label: 'East Plaza Terrace', x: 8.5, z: -2.2, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't3', label: 'Amphitheater Steps', x: -8.0, z: -3.2, completed: false, requiresCarry: objectiveType === 'repair_supplies' },
                { id: 't4', label: 'Sunspire Plaza Crest', x: 0.0, z: -13.5, completed: false, requiresCarry: objectiveType === 'repair_supplies' }
            ];
        }
    }

    // Stamp ground Y onto targets & anchor
    layout.anchorPos.y = sampleBiomeGroundY(region, layout.anchorPos.x, layout.anchorPos.z);
    layout.dockSupplyPos.y = sampleBiomeGroundY(region, layout.dockSupplyPos.x, layout.dockSupplyPos.z);
    for (let i = 0; i < layout.targets.length; i += 1) {
        layout.targets[i].y = sampleBiomeGroundY(region, layout.targets[i].x, layout.targets[i].z);
    }

    return layout;
}

export class DawnbreakMissionEngine {
    constructor(opts = {}) {
        this.THREE = opts.THREE || DEFAULT_THREE;
        this.dayDef = opts.dayDef || {
            day: 1,
            title: 'First Shift at the Quay',
            week: 1,
            act: 'Good Start, Good Crew',
            region: 'harbor_port',
            characterTrait: 'Friendship',
            mode: 'solo',
            activeRole: 'navigator',
            scriptureRef: 'Proverbs 27:17',
            scriptureLine: 'As iron sharpens iron, so one friend sharpens another.',
            anchorPrayers: Array.from(DEFAULT_PEACE_PROMPTS),
            objectiveType: 'mist_trails',
            objectiveLabel: 'Explore the L-shaped harbor docks and check all 4 mooring markers.',
            environmentMood: 'stormy_indigo',
            reflectionLine: 'Great teams start with showing up warmly and taking the first step together.',
            hangoutPrompt: 'What makes someone a great friend or teammate to start a new project with?'
        };
        this.unlockedRoles = Array.isArray(opts.unlockedRoles) && opts.unlockedRoles.length > 0
            ? opts.unlockedRoles.slice()
            : ['navigator'];
        this.activeRole = this.unlockedRoles.includes(this.dayDef.activeRole)
            ? this.dayDef.activeRole
            : this.unlockedRoles[0];
        this.graphicsMode = String(opts.graphicsMode || 'standard');
        this.avatarConfig = opts.avatarConfig || opts.avatar || null;
        this.displayName = String(opts.displayName || 'Friend').slice(0, 24);
        this.onComplete = typeof opts.onComplete === 'function' ? opts.onComplete : null;
        this.onClose = typeof opts.onClose === 'function' ? opts.onClose : null;

        this.palette = resolveMoodPalette(this.dayDef.environmentMood);
        this.layout = buildDawnbreakMissionLayout(this.dayDef);
        this.region = this.layout.region;
        this.isBoatMode = Boolean(this.layout.isBoatMode);

        // Runtime state
        this.disposed = false;
        this.running = false;
        this.rafId = null;
        this.elapsedSec = 0;
        this.startedAtMs = Date.now();
        this.resolveLevel = 100;
        this.anchorPrayerUsed = false;
        this.prayerRippleTimer = 0;
        this.selectedPrayerText = '';
        this.carryingSupply = false;
        this.completed = false;
        this.submitting = false;

        // Player & Pip the Bot kinematics
        this.playerPos = { x: this.layout.spawn.x, y: this.layout.spawn.y, z: this.layout.spawn.z };
        this.playerVelX = 0;
        this.playerVelY = 0;
        this.playerVelZ = 0;
        this.playerHeading = Math.PI;
        this.respawnPos = { x: this.layout.spawn.x, y: this.layout.spawn.y, z: this.layout.spawn.z };
        this.lastSafePos = { x: this.layout.spawn.x, y: this.layout.spawn.y, z: this.layout.spawn.z };
        this.fallsCount = 0;
        this.pausedByPrompt = false;
        this.pendingCompleteAfterPrompt = false;
        this.privateStepNotes = [];
        this._activeStepPrompt = null;
        this._respawnPadMesh = null;
        this.waterLevel = this.region === 'coral_lagoon' ? -0.35 : -0.25;
        this.splashTimer = 0;
        this.splashToastText = '';
        this.splashToastTimer = 0;
        this.dashTimer = 0;
        this.dashCooldown = 0;
        this.dashDirX = 0;
        this.dashDirZ = 1;
        this.botPos = { x: this.layout.botSpawn.x, y: this.layout.botSpawn.y, z: this.layout.botSpawn.z };
        this.input = { moveX: 0, moveZ: 0, jump: false, action: false };
        this.zoomScale = 1.0;

        // Solid obstacle AABB colliders & explicit walkable surface zones
        this.solidColliders = [];
        this.walkableZones = [];

        // Active Crew Role ability state & Mini-Map state
        this.roleAbilityActive = null;
        this.roleAbilityTimer = 0;
        this.roleAbilityCooldown = 0;
        this.roleDrawerOpen = false;
        this.miniMapOpen = false;
        this._miniMapCanvas = null;
        this._lastJumpPtrAt = 0;
        this._lastDashPtrAt = 0;

        // Joystick lifecycle state
        this.joyActivePointerId = null;
        this._joyEl = null;
        this._joyKnobEl = null;
        this._joyCleanupFns = [];

        // Three.js & Main-Map Rig handles
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.cameraRig = null;
        this.lightingHandle = null;
        this.scenicBase = null;
        this.horizonHandle = null;
        this.playerAvatar = null;
        this.playerGroup = null;
        this.boatGroup = null;
        this.boatSailMesh = null;
        this.boatWakeMesh = null;
        this.botGroup = null;
        this.anchorRingMesh = null;
        this.rippleMesh = null;
        this.splashRingMesh = null;
        this.roleAuraMesh = null;
        this.wayfinderArrowGroup = null;
        this.wayfinderTrailMeshes = [];
        this.linkBeamMesh = null;
        this.targetMeshes = [];
        this.targetBeacons = [];
        this.targetRings = [];
        this.supplyBeaconMesh = null;
        this.supplyRingMesh = null;
        this.stoneMeshes = [];
        this.bannerMeshes = [];
        this.palmTrunksMesh = null;
        this.palmCrownsMesh = null;
        this.coralInstancedMesh = null;
        this.fishMeshes = [];
        this.waterfallMesh = null;
        this.emberPoints = null;
        this.emberBasePos = null;
        this.chapelWindowMat = null;
        this.crossBeaconMesh = null;
        this.carryCrateMesh = null;

        // Pre-allocated scratch objects (zero per-frame allocations)
        this._dummy = null;
        this._vecA = null;
        this._vecB = null;
        this._quatA = null;
        this._moveScratch = { x: 0, z: 0, dx: 0, dz: 0 };

        // DOM references
        this.overlayEl = null;
        this.canvasWrapEl = null;
        this.boundKeyDown = null;
        this.boundKeyUp = null;
        this.boundResize = null;
        this.boundClick = null;
        this.boundActionPtrDown = null;
        this.keysDown = new Set();
    }

    _registerSolidCollider(minX, maxX, minZ, maxZ, maxY = 10, label = '') {
        this.solidColliders.push({
            minX: Math.min(minX, maxX),
            maxX: Math.max(minX, maxX),
            minZ: Math.min(minZ, maxZ),
            maxZ: Math.max(minZ, maxZ),
            maxY: Number.isFinite(Number(maxY)) ? Number(maxY) : 10,
            label: String(label || '')
        });
    }

    _registerBoxCollider(cx, cz, w, d, maxY = 10, label = '') {
        this._registerSolidCollider(cx - w * 0.5, cx + w * 0.5, cz - d * 0.5, cz + d * 0.5, maxY, label);
    }

    _registerWalkableZone(minX, maxX, minZ, maxZ, y = 0.65, label = '') {
        this.walkableZones.push({
            minX: Math.min(minX, maxX),
            maxX: Math.max(minX, maxX),
            minZ: Math.min(minZ, maxZ),
            maxZ: Math.max(minZ, maxZ),
            y: Number.isFinite(Number(y)) ? Number(y) : 0.65,
            label: String(label || '')
        });
    }

    isOnWalkableSurface(x, z, margin = 0.12) {
        if (this.isBoatMode) return true;
        for (let i = 0; i < this.walkableZones.length; i += 1) {
            const zBox = this.walkableZones[i];
            if (x >= zBox.minX - margin && x <= zBox.maxX + margin && z >= zBox.minZ - margin && z <= zBox.maxZ + margin) {
                return true;
            }
        }
        return false;
    }

    _resolveSolidCollision(curX, curZ, nextX, nextZ, playerY = 0) {
        const radius = this.isBoatMode ? 1.15 : 0.48;
        let rx = nextX;
        let rz = nextZ;
        // Resolve X axis first against solid AABBs (smooth wall sliding)
        for (let i = 0; i < this.solidColliders.length; i += 1) {
            const c = this.solidColliders[i];
            if (playerY >= c.maxY) continue;
            if (curZ + radius > c.minZ && curZ - radius < c.maxZ) {
                if (rx + radius > c.minX && rx - radius < c.maxX) {
                    if (curX <= c.minX) {
                        rx = Math.min(rx, c.minX - radius);
                    } else if (curX >= c.maxX) {
                        rx = Math.max(rx, c.maxX + radius);
                    } else {
                        const distLeft = Math.abs(rx - (c.minX - radius));
                        const distRight = Math.abs(rx - (c.maxX + radius));
                        rx = distLeft <= distRight ? (c.minX - radius) : (c.maxX + radius);
                    }
                }
            }
        }
        // Resolve Z axis second using resolved rx
        for (let i = 0; i < this.solidColliders.length; i += 1) {
            const c = this.solidColliders[i];
            if (playerY >= c.maxY) continue;
            if (rx + radius > c.minX && rx - radius < c.maxX) {
                if (rz + radius > c.minZ && rz - radius < c.maxZ) {
                    if (curZ <= c.minZ) {
                        rz = Math.min(rz, c.minZ - radius);
                    } else if (curZ >= c.maxZ) {
                        rz = Math.max(rz, c.maxZ + radius);
                    } else {
                        const distTop = Math.abs(rz - (c.minZ - radius));
                        const distBot = Math.abs(rz - (c.maxZ + radius));
                        rz = distTop <= distBot ? (c.minZ - radius) : (c.maxZ + radius);
                    }
                }
            }
        }
        return { x: rx, z: rz };
    }

    getNearestObjectivePoint() {
        if (this.completed) return null;
        if (this.layout.objectiveType === 'repair_supplies' && !this.carryingSupply) {
            return {
                x: this.layout.dockSupplyPos.x,
                y: this.layout.dockSupplyPos.y || 0.65,
                z: this.layout.dockSupplyPos.z,
                kind: 'supply'
            };
        }
        let best = null;
        let bestDist = Infinity;
        for (let i = 0; i < this.layout.targets.length; i += 1) {
            const t = this.layout.targets[i];
            if (t.completed) continue;
            const d = Math.hypot(t.x - this.playerPos.x, t.z - this.playerPos.z);
            if (d < bestDist) {
                bestDist = d;
                best = { x: t.x, y: t.y || 0.65, z: t.z, kind: this.carryingSupply ? 'dropoff' : 'target' };
            }
        }
        return best;
    }

    getLiveStepPrompt() {
        const doneCount = this.layout.targets.filter((t) => t.completed).length;
        const total = this.layout.targets.length;
        if (this.completed || doneCount >= total) {
            return '🎉 All Goals Complete! Great teamwork!';
        }
        if (this.layout.objectiveType === 'repair_supplies') {
            if (!this.carryingSupply) {
                return `Step 1: Walk to the glowing Crate at the Crane Yard (${doneCount}/${total})`;
            }
            return `Step 2: Carry Crate to a glowing Green Dock Drop-Off! (${doneCount}/${total})`;
        }
        if (this.isBoatMode) {
            return `Step 1: Sail to the glowing Channel Buoy (${doneCount}/${total})`;
        }
        return `Step 1: Follow the Golden Arrow to the glowing Goal (${doneCount}/${total})`;
    }

    showToast(msg, durationSec = 2.4) {
        this.splashToastText = String(msg || '');
        this.splashToastTimer = Math.max(0.5, Number(durationSec) || 2.4);
        if (this.overlayEl) {
            const toastEl = this.overlayEl.querySelector('[data-kdb-toast="1"]');
            if (toastEl) {
                toastEl.textContent = this.splashToastText;
                toastEl.hidden = !this.splashToastText;
            }
        }
    }

    triggerJump() {
        if (this.isBoatMode || this.splashTimer > 0 || this.pausedByPrompt) return false;
        this.input.jump = true;
        const onWalkable = this.isOnWalkableSurface(this.playerPos.x, this.playerPos.z);
        const groundY = sampleBiomeGroundY(this.region, this.playerPos.x, this.playerPos.z);
        if (onWalkable && this.playerPos.y <= groundY + 0.14) {
            this.playerVelY = 8.8;
            this.input.jump = false;
            if (typeof triggerControlFeedback === 'function') triggerControlFeedback('jump');
            return true;
        }
        return false;
    }

    triggerDash() {
        if (this.splashTimer > 0 || this.dashCooldown > 0 || this.pausedByPrompt) return false;
        const relMove = this.cameraRig
            ? this.cameraRig.getCameraRelativeMove(this.input.moveX, this.input.moveZ, this._moveScratch)
            : { x: this.input.moveX, z: this.input.moveZ };
        const mag = Math.hypot(relMove.x, relMove.z);
        let dx = Math.sin(this.playerHeading);
        let dz = Math.cos(this.playerHeading);
        if (mag > 0.08) {
            dx = relMove.x / mag;
            dz = relMove.z / mag;
            this.playerHeading = Math.atan2(dx, dz);
            if (this.boatGroup) this.boatGroup.rotation.y = this.playerHeading;
            else if (this.playerGroup) this.playerGroup.rotation.y = this.playerHeading;
        }
        this.dashDirX = dx;
        this.dashDirZ = dz;
        this.dashTimer = 0.24;
        this.dashCooldown = 1.15;
        const dashSpeed = this.isBoatMode ? 18.0 : 15.8;
        this.playerVelX = dx * dashSpeed;
        this.playerVelZ = dz * dashSpeed;
        if (typeof triggerControlFeedback === 'function') triggerControlFeedback('dash');
        return true;
    }

    activateRoleAbility() {
        if (this.roleAbilityCooldown > 0) return { ok: false, reason: 'cooldown' };
        const role = this.activeRole;
        const meta = SERVANT_ROLE_META[role] || SERVANT_ROLE_META.navigator;
        this.roleAbilityActive = role;
        if (role === 'navigator') {
            this.roleAbilityTimer = 6.0;
            this.roleAbilityCooldown = 7.5;
            this._updateWayfinderTrail();
            this.showToast('🧭 Golden Wayfinder Trail lit toward your next goal!', 2.6);
        } else if (role === 'builder') {
            this.roleAbilityTimer = 8.0;
            this.roleAbilityCooldown = 10.0;
            if (this.roleAuraMesh) this.roleAuraMesh.visible = true;
            this.showToast('🔨 Crew Lift active! +25% carry speed & wider reach!', 2.6);
        } else if (role === 'light_bearer') {
            this.roleAbilityTimer = 8.0;
            this.roleAbilityCooldown = 10.0;
            if (this.scene && this.scene.fog) this.scene.fog.density = 0.0018;
            for (let i = 0; i < this.targetMeshes.length; i += 1) {
                const m = this.targetMeshes[i];
                if (m && m.material && !this.layout.targets[i].completed) {
                    m.material.emissiveIntensity = 2.2;
                }
            }
            this.showToast('🏮 Clarity Glow! Mist cleared & targets highlighted!', 2.6);
        } else {
            this.roleAbilityTimer = 8.0;
            this.roleAbilityCooldown = 10.0;
            if (this.roleAuraMesh) this.roleAuraMesh.visible = true;
            this.showToast('🕊️ Team Rally! Pip hustles & crew sprint boosted!', 2.6);
        }
        if (typeof triggerControlFeedback === 'function') triggerControlFeedback('interact');
        this._refreshHudDom();
        return { ok: true, role, ability: meta.abilityLabel, durationSec: this.roleAbilityTimer };
    }

    toggleMiniMap(forceState) {
        this.miniMapOpen = typeof forceState === 'boolean' ? forceState : !this.miniMapOpen;
        if (this.overlayEl) {
            const wrap = this.overlayEl.querySelector('[data-kdb-minimap-wrap="1"]');
            if (wrap) wrap.hidden = !this.miniMapOpen;
            const btn = this.overlayEl.querySelector('[data-kdb-minimap-toggle="1"]');
            if (btn && btn.classList) btn.classList.toggle('is-active', this.miniMapOpen);
        }
        if (this.miniMapOpen) this._renderMiniMap();
        return this.miniMapOpen;
    }

    _updateWayfinderTrail() {
        const goal = this.getNearestObjectivePoint();
        const active = this.roleAbilityActive === 'navigator' && this.roleAbilityTimer > 0 && Boolean(goal);
        for (let i = 0; i < this.wayfinderTrailMeshes.length; i += 1) {
            const dot = this.wayfinderTrailMeshes[i];
            if (!dot) continue;
            if (!active) {
                dot.visible = false;
                continue;
            }
            const frac = (i + 1) / (this.wayfinderTrailMeshes.length + 1);
            const tx = this.playerPos.x + (goal.x - this.playerPos.x) * frac;
            const tz = this.playerPos.z + (goal.z - this.playerPos.z) * frac;
            const ty = sampleBiomeGroundY(this.region, tx, tz) + 0.18 + Math.sin(this.elapsedSec * 5.0 - i * 0.6) * 0.08;
            dot.position.set(tx, ty, tz);
            dot.visible = true;
        }
    }

    _renderMiniMap() {
        if (!this.miniMapOpen || !this._miniMapCanvas || typeof this._miniMapCanvas.getContext !== 'function') return;
        const ctx = this._miniMapCanvas.getContext('2d');
        if (!ctx) return;
        const w = this._miniMapCanvas.width || 144;
        const h = this._miniMapCanvas.height || 144;
        const b = this.layout.bounds;
        const spanX = Math.max(1, b.maxX - b.minX);
        const spanZ = Math.max(1, b.maxZ - b.minZ);
        const pad = 10;
        const toX = (wx) => pad + ((wx - b.minX) / spanX) * (w - pad * 2);
        const toY = (wz) => pad + ((wz - b.minZ) / spanZ) * (h - pad * 2);

        // Turquoise sea background
        ctx.fillStyle = '#0369A1';
        ctx.fillRect(0, 0, w, h);

        // Walkable terrain / piers
        ctx.fillStyle = this.region === 'coral_lagoon' ? '#2DD4BF' : '#65A30D';
        for (let i = 0; i < this.walkableZones.length; i += 1) {
            const z = this.walkableZones[i];
            const x0 = toX(z.minX);
            const y0 = toY(z.minZ);
            const x1 = toX(z.maxX);
            const y1 = toY(z.maxZ);
            ctx.fillRect(x0, y0, Math.max(2, x1 - x0), Math.max(2, y1 - y0));
        }

        // Solid buildings / obstacles
        ctx.fillStyle = '#334155';
        for (let i = 0; i < this.solidColliders.length; i += 1) {
            const c = this.solidColliders[i];
            const x0 = toX(c.minX);
            const y0 = toY(c.minZ);
            const x1 = toX(c.maxX);
            const y1 = toY(c.maxZ);
            ctx.fillRect(x0, y0, Math.max(3, x1 - x0), Math.max(3, y1 - y0));
        }

        // Supply crate dot (if repair_supplies and not carrying)
        if (this.layout.objectiveType === 'repair_supplies' && !this.carryingSupply) {
            ctx.fillStyle = '#F59E0B';
            ctx.beginPath();
            ctx.arc(toX(this.layout.dockSupplyPos.x), toY(this.layout.dockSupplyPos.z), 4.5, 0, Math.PI * 2);
            ctx.fill();
        }

        // Objective dots
        const pulse = 3.6 + Math.sin(this.elapsedSec * 5.0) * 1.1;
        for (let i = 0; i < this.layout.targets.length; i += 1) {
            const t = this.layout.targets[i];
            ctx.fillStyle = t.completed ? '#10B981' : (this.carryingSupply ? '#22C55E' : '#38BDF8');
            ctx.beginPath();
            ctx.arc(toX(t.x), toY(t.z), t.completed ? 3 : pulse, 0, Math.PI * 2);
            ctx.fill();
        }

        // Live online friends in this Dawnbreak day
        if (this.liveRoomSync && typeof this.liveRoomSync.drawPeersOnMiniMap === 'function') {
            this.liveRoomSync.drawPeersOnMiniMap(ctx, toX, toY);
        }
        // Player facing arrow
        const px = toX(this.playerPos.x);
        const py = toY(this.playerPos.z);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.atan2(Math.sin(this.playerHeading), -Math.cos(this.playerHeading)));
        ctx.fillStyle = '#FEF08A';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4.5, 5);
        ctx.lineTo(0, 2.5);
        ctx.lineTo(-4.5, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    initScene({ canvas = null, width = 960, height = 540 } = {}) {
        const T = this.THREE;
        this._dummy = new T.Object3D();
        this._vecA = new T.Vector3();
        this._vecB = new T.Vector3();
        this._quatA = new T.Quaternion();

        this.scene = new T.Scene();
        if (typeof T.Color === 'function') {
            const bgHex = this.region === 'coral_lagoon' ? 0x0E7490 : this.palette.skyTop;
            this.scene.background = new T.Color(bgHex);
        }

        const safeW = Math.max(320, Number(width) || 960);
        const safeH = Math.max(240, Number(height) || 540);
        this.camera = new T.PerspectiveCamera(safeH > safeW ? 56 : 46, safeW / safeH, 0.2, 480);

        const isEco = this.graphicsMode === 'eco';
        if (canvas && typeof T.WebGLRenderer === 'function') {
            const dpr = Math.min(isEco ? 1.25 : 2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
            this.renderer = new T.WebGLRenderer({
                canvas,
                antialias: !isEco,
                alpha: false,
                powerPreference: 'high-performance',
                preserveDrawingBuffer: false
            });
            if (typeof this.renderer.setPixelRatio === 'function') this.renderer.setPixelRatio(dpr);
            if (typeof this.renderer.setSize === 'function') this.renderer.setSize(safeW, safeH, false);
        }

        const _applyLight = typeof applyMainMapLightingAndAtmosphere === 'function'
            ? applyMainMapLightingAndAtmosphere
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.applyMainMapLightingAndAtmosphere);
        const isLiveBrowser = typeof window !== 'undefined' && window.location && /^https?:/.test(String(window.location.protocol || ''));
        const _getRtSky = typeof getManilaTimeOfDayPalette === 'function'
            ? getManilaTimeOfDayPalette
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.getManilaTimeOfDayPalette);
        this._rtSkyPalette = (isLiveBrowser && typeof _getRtSky === 'function') ? _getRtSky() : null;
        const rtSky = this._rtSkyPalette;
        const effectiveNight = rtSky ? rtSky.isNight : Boolean(this.palette.starryMode);
        if (rtSky && this.scene && typeof T.Color === 'function') {
            this.scene.background = new T.Color(this.region === 'coral_lagoon' && !rtSky.isNight ? 0x0EA5E9 : rtSky.skyTop);
        }
        if (typeof _applyLight === 'function') {
            this.lightingHandle = _applyLight(T, this.scene, this.renderer, {
                preset: rtSky ? rtSky.preset : (this.region === 'coral_lagoon' ? 'coastal' : (effectiveNight ? 'twilight' : 'dawn')),
                ecoGraphics: isEco,
                isRestMode: effectiveNight,
                hemiSky: rtSky ? rtSky.hemiSky : (this.region === 'coral_lagoon' ? 0x67E8F9 : this.palette.hemiSky),
                hemiGround: rtSky ? rtSky.hemiGround : this.palette.hemiGround,
                hemiIntensity: rtSky ? rtSky.hemiIntensity : Math.max(0.95, this.palette.hemiIntensity),
                sunHex: rtSky ? rtSky.sunHex : this.palette.sunHex,
                sunIntensity: rtSky ? rtSky.sunIntensity : Math.max(1.5, this.palette.sunIntensity),
                fogHex: rtSky ? rtSky.fogHex : (this.region === 'coral_lagoon' ? 0x0891B2 : this.palette.fogHex),
                fogDensity: rtSky ? rtSky.fogDensity : this.palette.fogDensity,
                exposure: rtSky ? rtSky.exposure : (effectiveNight ? 1.04 : 1.15)
            });
        } else {
            if (typeof T.FogExp2 === 'function') this.scene.fog = new T.FogExp2(this.palette.fogHex, this.palette.fogDensity);
            if (typeof T.HemisphereLight === 'function') this.scene.add(new T.HemisphereLight(this.palette.hemiSky, this.palette.hemiGround, this.palette.hemiIntensity));
            if (typeof T.DirectionalLight === 'function') {
                const sun = new T.DirectionalLight(this.palette.sunHex, this.palette.sunIntensity);
                if (sun.position && typeof sun.position.set === 'function') sun.position.set(24, 34, 18);
                this.scene.add(sun);
            }
        }

        const _createRig = typeof createMainMapCameraRig === 'function'
            ? createMainMapCameraRig
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createMainMapCameraRig);
        if (typeof _createRig === 'function') {
            this.cameraRig = _createRig({
                canvas,
                azimuth: 0.0,
                elevation: this.isBoatMode ? 0.44 : 0.52,
                radius: this.isBoatMode ? 20.5 : 17.5,
                minRadius: 8.5,
                maxRadius: 42.0,
                lookX: this.playerPos.x,
                lookY: this.playerPos.y + 1.2,
                lookZ: this.playerPos.z,
                followYOffset: 1.2,
                ignoreSelector: 'button, a, input, [data-kdb-joy], [data-kdb-modal-slot], .kdb-joy-pad, .kdb-controls-bottom, .kdb-action-cluster, .kdb-card, .kdb-hud-top, .kdb-hud-actions, .kdb-role-wheel'
            });
            this.cameraRig.applyViewport(this.camera, safeW, safeH);
        }

        // 1. Scenic Ocean & Horizon Backdrop (no circular island disc!)
        const _buildScenic = typeof buildMainMapScenicBase === 'function'
            ? buildMainMapScenicBase
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.buildMainMapScenicBase);
        if (typeof _buildScenic === 'function') {
            this.scenicBase = _buildScenic(T, this.scene, {
                islandRadius: this.layout.islandRadius,
                oceanY: this.region === 'coral_lagoon' ? -0.95 : -0.45,
                ecoGraphics: isEco,
                isRestMode: effectiveNight,
                timePhase: rtSky ? rtSky.phase : null,
                seed: 20100 + this.layout.day,
                includeHorizon: true,
                includeIslandBase: false,
                includeNature: false
            });
            this.horizonHandle = this.scenicBase ? this.scenicBase.horizonHandle : null;
        } else if (typeof buildScenicHorizonBackdrop === 'function') {
            try {
                this.horizonHandle = buildScenicHorizonBackdrop(T, this.scene, {
                    islandRadius: this.layout.islandRadius,
                    oceanY: this.region === 'coral_lagoon' ? -0.95 : -0.45,
                    ecoGraphics: isEco,
                    isRestMode: this.palette.starryMode,
                    seed: 20100 + this.layout.day
                });
            } catch (_err) { this.horizonHandle = null; }
        }

        // 2. Build one of the 5 genuinely distinct, non-circular 3D biomes
        if (this.region === 'open_sea_voyage') {
            this._buildOpenSeaVoyageBiome();
        } else if (this.region === 'mountain_ridge') {
            this._buildMountainRidgeBiome();
        } else if (this.region === 'coral_lagoon') {
            this._buildCoralLagoonBiome();
        } else if (this.region === 'spire_terraces') {
            this._buildSpireTerracesBiome();
        } else {
            this._buildHarborPortBiome();
        }

        // 3. Instanced Biome Flora (palms/pines/kelp/olives)
        this._buildInstancedFlora();

        // 4. Warm Lantern Posts, Banners & Floating Sparkles/Bubbles
        this._buildLanternsBannersAndParticles();

        // 5. Optional Peace Lantern + Golden Ripple + Objective Targets
        this._buildPeaceLanternAndObjectives();

        // 6. Universal Custom Player Avatar (+ Sailboat in open_sea_voyage) & Pip the Bot
        this._buildActors();
        this._buildRespawnPad();

        // 7. v209 Live In-World Peers, Mini-Map Dots & Multi-Color Layered Community Beacons
        const _mkSync = typeof createLiveRoomSync === 'function'
            ? createLiveRoomSync
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createLiveRoomSync);
        if (typeof _mkSync === 'function') {
            this.liveRoomSync = _mkSync({
                THREE: T,
                scene: this.scene,
                hubKey: 'dawnbreak',
                roomKey: 'dawnbreak:day-' + (Number(this.layout && this.layout.day) || 1),
                getPlayerPose: () => ({ x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z, heading: this.playerHeading }),
                onBeaconsUpdated: (bMap) => {
                    if (!this.liveRoomSync || !this.layout || !Array.isArray(this.layout.targets) || !bMap) return;
                    for (let i = 0; i < this.layout.targets.length; i += 1) {
                        const t = this.layout.targets[i];
                        const gid = 'target-' + i;
                        if (bMap[gid]) this.liveRoomSync.applyLayeredBeacon(gid, t.x, t.y, t.z, bMap[gid]);
                    }
                }
            });
            this.liveRoomSync.start();
        }

        this._updateCamera(safeW, safeH);
        return this.scene;
    }

    // -------------------------------------------------------------------------
    // BIOME 1: harbor_port — L-Shaped Coastal Port, Stone Quay & Timber Docks
    // -------------------------------------------------------------------------
    _buildHarborPortBiome() {
        const T = this.THREE;
        // Main-Map lush coastal sand rim, garden lawn patches & wildflower clusters
        try {
            const sandRim = this._addMesh(new T.BoxGeometry(24.5, 0.45, 22.5), new T.MeshStandardMaterial({ color: 0xE6C68E, roughness: 0.92 }), 0, 0.06, 0.2, false, true);
            if (sandRim) sandRim.receiveShadow = true;
            const lawnMat = new T.MeshStandardMaterial({ color: 0x3F7A28, roughness: 0.88 });
            this._addMesh(new T.BoxGeometry(10.8, 0.14, 7.6), lawnMat, -5.2, 0.58, -5.8, false, true);
            this._addMesh(new T.BoxGeometry(8.4, 0.14, 5.4), lawnMat, 6.4, 0.58, -6.4, false, true);
            const flowerPalette = [0xFEF08A, 0xFDA4AF, 0xFFFBEB, 0xFDBA74];
            const flGeo = new T.DodecahedronGeometry(0.18, 0);
            const flowerSpots = [[-8.6, -8.2], [-6.4, -7.8], [-3.2, -8.4], [-7.8, -3.6], [4.2, -7.8], [7.8, -8.2], [9.2, -5.2], [-9.4, -5.4]];
            for (let fi = 0; fi < flowerSpots.length; fi += 1) {
                const fMat = new T.MeshStandardMaterial({ color: flowerPalette[fi % flowerPalette.length], roughness: 0.6 });
                this._addMesh(flGeo, fMat, flowerSpots[fi][0], 0.72, flowerSpots[fi][1], false, false);
            }
        } catch (_e) {}
        const quayStone = new T.MeshStandardMaterial({ color: 0xCBD5E1, roughness: 0.84, flatShading: true });
        const quayWall = new T.MeshStandardMaterial({ color: 0x64748B, roughness: 0.88, flatShading: true });
        const pierWood = new T.MeshStandardMaterial({ color: 0x92400E, roughness: 0.84, flatShading: true });
        const timberDark = new T.MeshStandardMaterial({ color: 0x78350F, roughness: 0.82, flatShading: true });
        const roofRed = new T.MeshStandardMaterial({ color: 0xB45309, roughness: 0.76, flatShading: true });

        // Rectangular main stone quay (West + North L-base)
        const westQuay = new T.Mesh(new T.BoxGeometry(16.0, 1.35, 26.0), quayStone);
        westQuay.position.set(-8.0, -0.04, -1.0);
        westQuay.receiveShadow = true;
        this.scene.add(westQuay);
        this._registerWalkableZone(-16.0, 0.0, -14.0, 12.0, 0.65, 'west_quay');

        const northQuay = new T.Mesh(new T.BoxGeometry(18.0, 1.35, 11.0), quayStone);
        northQuay.position.set(7.5, -0.04, -8.5);
        northQuay.receiveShadow = true;
        this.scene.add(northQuay);
        this._registerWalkableZone(-1.5, 16.5, -14.0, -3.0, 0.65, 'north_quay');

        // Stone seawall trim
        const seaTrim = new T.Mesh(new T.BoxGeometry(16.4, 0.45, 26.4), quayWall);
        seaTrim.position.set(-8.0, -0.5, -1.0);
        this.scene.add(seaTrim);

        // L-Shaped Wooden Timber Pier jutting over animated waves
        const pierSouthArm = new T.Mesh(new T.BoxGeometry(16.5, 0.44, 5.2), pierWood);
        pierSouthArm.position.set(7.2, 0.44, 8.2);
        pierSouthArm.receiveShadow = true;
        this.scene.add(pierSouthArm);
        this._registerWalkableZone(-1.05, 15.45, 5.6, 10.8, 0.66, 'pier_south');

        const pierEastArm = new T.Mesh(new T.BoxGeometry(5.2, 0.44, 15.0), pierWood);
        pierEastArm.position.set(12.8, 0.44, 1.0);
        pierEastArm.receiveShadow = true;
        this.scene.add(pierEastArm);
        this._registerWalkableZone(10.2, 15.4, -6.5, 8.5, 0.66, 'pier_east');

        // Pilings & mooring bollards along the L-pier
        const bollardMat = new T.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 });
        const pilings = [[2.0, 10.4], [7.0, 10.4], [12.0, 10.4], [15.0, 6.0], [15.0, 0.5], [15.0, -5.0]];
        for (let i = 0; i < pilings.length; i += 1) {
            const [px, pz] = pilings[i];
            const pile = new T.Mesh(new T.CylinderGeometry(0.18, 0.22, 2.2, 6), timberDark);
            pile.position.set(px, -0.35, pz);
            this.scene.add(pile);
            const bol = new T.Mesh(new T.CylinderGeometry(0.16, 0.2, 0.56, 6), bollardMat);
            bol.position.set(px, 0.92, pz);
            this.scene.add(bol);
        }

        // Cargo Warehouse with sloped timber roof
        const wh = new T.Group();
        wh.position.set(-11.5, 0.65, 3.0);
        const whWalls = new T.Mesh(new T.BoxGeometry(5.8, 3.2, 7.6), new T.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.82 }));
        whWalls.position.set(0, 1.6, 0);
        const whRoof = new T.Mesh(new T.ConeGeometry(5.2, 2.2, 4), roofRed);
        whRoof.position.set(0, 4.2, 0);
        whRoof.rotation.y = Math.PI / 4;
        wh.add(whWalls, whRoof);
        this.scene.add(wh);
        this._registerBoxCollider(-11.5, 3.0, 5.8, 7.6, 5.5, 'warehouse');

        // Dock Cargo Crane
        const cranePost = new T.Mesh(new T.BoxGeometry(0.55, 5.2, 0.55), new T.MeshStandardMaterial({ color: 0xD97706, roughness: 0.6 }));
        cranePost.position.set(-3.2, 3.2, 8.8);
        const craneJib = new T.Mesh(new T.BoxGeometry(4.6, 0.4, 0.4), new T.MeshStandardMaterial({ color: 0xF59E0B, roughness: 0.6 }));
        craneJib.position.set(-1.2, 5.5, 8.8);
        this.scene.add(cranePost, craneJib);
        this._registerBoxCollider(-3.2, 8.8, 0.9, 0.9, 6.0, 'crane');

        // Stacked Wooden Crates
        const crateMat = new T.MeshStandardMaterial({ color: 0xB45309, roughness: 0.82 });
        const crateSpots = [[-6.5, 6.2, 0.55], [-5.2, 6.2, 0.55], [-5.8, 6.2, 1.55], [5.8, 6.6, 0.55]];
        for (let i = 0; i < crateSpots.length; i += 1) {
            const [cx, cz, cy] = crateSpots[i];
            const cr = new T.Mesh(new T.BoxGeometry(1.1, 1.0, 1.1), crateMat);
            cr.position.set(cx, 0.65 + cy, cz);
            this.scene.add(cr);
            if (cy < 1.0) this._registerBoxCollider(cx, cz, 1.15, 1.15, 2.6, 'crate_stack');
        }

        // Moored Sailboat bobbing beside the L-pier
        const mooredBoat = new T.Group();
        mooredBoat.position.set(5.5, 0.05, 0.5);
        const hull = new T.Mesh(new T.BoxGeometry(2.2, 0.75, 4.4), new T.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.65 }));
        const mast = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 4.2, 6), timberDark);
        mast.position.set(0, 2.2, 0);
        const sail = new T.Mesh(new T.ConeGeometry(1.2, 2.8, 3), new T.MeshStandardMaterial({ color: 0xFEF3C7, roughness: 0.7 }));
        sail.position.set(0, 2.4, 0.35);
        mooredBoat.add(hull, mast, sail);
        this.scene.add(mooredBoat);
        this._registerBoxCollider(5.5, 0.5, 2.4, 4.5, 4.0, 'moored_boat');

        // Cozy Lakeside Pavilion / Lighthouse Chapel at NW corner
        this._buildBeaconPavilion(this.layout.chapelPos.x, 0.65, this.layout.chapelPos.z);
    }

    // -------------------------------------------------------------------------
    // BIOME 2: open_sea_voyage — Playable Boat Ride, Sea-Stacks & Channel Buoys
    // -------------------------------------------------------------------------
    _buildOpenSeaVoyageBiome() {
        const T = this.THREE;
        const rockMat = new T.MeshStandardMaterial({ color: 0x64748B, roughness: 0.9, flatShading: true });
        const sandMat = new T.MeshStandardMaterial({ color: 0xFDE68A, roughness: 0.92, flatShading: true });
        const pierMat = new T.MeshStandardMaterial({ color: 0x92400E, roughness: 0.84, flatShading: true });

        // Starter wooden launch dock (South)
        const startDock = new T.Mesh(new T.BoxGeometry(9.0, 0.55, 4.5), pierMat);
        startDock.position.set(0, 0.25, 20.5);
        this.scene.add(startDock);
        this._registerBoxCollider(0, 20.5, 9.0, 4.5, 4.0, 'start_dock');

        // North Lighthouse Islet & Dock
        const lhIsland = new T.Mesh(new T.BoxGeometry(11.5, 1.4, 8.0), sandMat);
        lhIsland.position.set(0, 0.0, -21.5);
        this.scene.add(lhIsland);
        this._registerBoxCollider(0, -21.5, 11.5, 8.0, 8.0, 'lighthouse_islet');
        const lhDock = new T.Mesh(new T.BoxGeometry(5.5, 0.5, 4.2), pierMat);
        lhDock.position.set(0, 0.22, -16.8);
        this.scene.add(lhDock);
        this._registerBoxCollider(0, -16.8, 5.5, 4.2, 4.0, 'lighthouse_dock');
        this._buildBeaconPavilion(0, 0.7, -21.8);

        // Elongated rocky sea-stacks framing the navigable sea channel
        const stacks = [
            [-17.5, 6.0, 6.2, 7.5], [-15.5, -13.0, 5.4, 8.2],
            [18.0, -4.5, 6.8, 9.0], [16.0, 10.5, 5.0, 6.0],
            [-21.0, -3.5, 4.5, 6.8], [20.5, -14.5, 5.2, 7.2]
        ];
        for (let i = 0; i < stacks.length; i += 1) {
            const [sx, sz, rad, h] = stacks[i];
            const stack = new T.Mesh(new T.ConeGeometry(rad * 0.72, h, 7), rockMat);
            stack.position.set(sx, h * 0.4 - 0.5, sz);
            this.scene.add(stack);
            const sandBar = new T.Mesh(new T.BoxGeometry(rad * 1.4, 0.65, rad * 1.1), sandMat);
            sandBar.position.set(sx, -0.15, sz);
            this.scene.add(sandBar);
            this._registerBoxCollider(sx, sz, rad * 1.3, rad * 1.05, h + 1, `sea_stack_${i}`);
        }

        // Floating Channel Buoys lining the sea route
        const buoyRed = new T.MeshStandardMaterial({ color: 0xEF4444, roughness: 0.5 });
        const buoyWhite = new T.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.5 });
        const buoys = [[-7.0, 10.0], [7.0, 10.0], [-9.0, 0.0], [9.0, 0.0], [-7.5, -11.0], [7.5, -11.0]];
        for (let i = 0; i < buoys.length; i += 1) {
            const [bx, bz] = buoys[i];
            const bBase = new T.Mesh(new T.CylinderGeometry(0.55, 0.75, 0.9, 8), i % 2 === 0 ? buoyRed : buoyWhite);
            bBase.position.set(bx, 0.15, bz);
            const bTop = new T.Mesh(new T.ConeGeometry(0.45, 0.9, 6), i % 2 === 0 ? buoyWhite : buoyRed);
            bTop.position.set(bx, 1.0, bz);
            this.scene.add(bBase, bTop);
        }
    }

    // -------------------------------------------------------------------------
    // BIOME 3: mountain_ridge — Zigzag 3-Tier Switchbacks, Bridge & Waterfall
    // -------------------------------------------------------------------------
    _buildMountainRidgeBiome() {
        const T = this.THREE;
        const cliffMat = new T.MeshStandardMaterial({ color: 0x6B7280, roughness: 0.9, flatShading: true });
        const grassMat = new T.MeshStandardMaterial({ color: 0x3F8E47, roughness: 0.86, flatShading: true });
        const pathMat = new T.MeshStandardMaterial({ color: 0xD6D3D1, roughness: 0.88, flatShading: true });
        const bridgeWood = new T.MeshStandardMaterial({ color: 0x92400E, roughness: 0.82 });

        // Tier 1 (South Trailhead Plateau, y = 0.65)
        const tier1 = new T.Mesh(new T.BoxGeometry(24.0, 1.4, 11.5), grassMat);
        tier1.position.set(0, -0.05, 10.2);
        this.scene.add(tier1);
        this._registerWalkableZone(-12.0, 12.0, 4.45, 16.0, 0.65, 'ridge_t1');

        // Stone Ramp 1 -> 2 (East side switchback)
        const ramp1 = new T.Mesh(new T.BoxGeometry(5.8, 0.6, 5.2), pathMat);
        ramp1.position.set(4.5, 1.75, 3.5);
        ramp1.rotation.x = 0.48;
        this.scene.add(ramp1);
        this._registerWalkableZone(1.6, 7.4, 0.9, 6.1, 1.8, 'ridge_ramp1');

        // Tier 2 (Mid Canyon Split Ledges + Wooden Suspension Bridge, y = 3.0)
        const tier2West = new T.Mesh(new T.BoxGeometry(10.0, 3.6, 9.5), cliffMat);
        tier2West.position.set(-7.5, 1.2, -3.0);
        const tier2East = new T.Mesh(new T.BoxGeometry(10.0, 3.6, 9.5), cliffMat);
        tier2East.position.set(7.5, 1.2, -3.0);
        const tier2TopW = new T.Mesh(new T.BoxGeometry(10.2, 0.45, 9.6), grassMat);
        tier2TopW.position.set(-7.5, 2.85, -3.0);
        const tier2TopE = new T.Mesh(new T.BoxGeometry(10.2, 0.45, 9.6), grassMat);
        tier2TopE.position.set(7.5, 2.85, -3.0);
        this.scene.add(tier2West, tier2East, tier2TopW, tier2TopE);
        this._registerWalkableZone(-12.6, -2.4, -7.8, 1.8, 3.0, 'ridge_t2_west');
        this._registerWalkableZone(2.4, 12.6, -7.8, 1.8, 3.0, 'ridge_t2_east');

        // Wooden Suspension Bridge spanning the mid canyon gap
        const bridgeDeck = new T.Mesh(new T.BoxGeometry(6.8, 0.35, 3.8), bridgeWood);
        bridgeDeck.position.set(0, 2.86, -3.0);
        this.scene.add(bridgeDeck);
        this._registerWalkableZone(-3.4, 3.4, -4.9, -1.1, 3.0, 'ridge_bridge');
        for (const bx of [-2.8, 2.8]) {
            for (const bz of [-4.7, -1.3]) {
                const post = new T.Mesh(new T.CylinderGeometry(0.12, 0.14, 1.8, 6), bridgeWood);
                post.position.set(bx, 3.7, bz);
                this.scene.add(post);
            }
        }

        // Stone Ramp 2 -> 3 (West side switchback)
        const ramp2 = new T.Mesh(new T.BoxGeometry(5.8, 0.6, 5.2), pathMat);
        ramp2.position.set(-4.5, 4.1, -9.5);
        ramp2.rotation.x = 0.48;
        this.scene.add(ramp2);
        this._registerWalkableZone(-7.4, -1.6, -12.1, -6.9, 4.2, 'ridge_ramp2');

        // Tier 3 (Highland Summit Lookout, y = 5.4)
        const tier3 = new T.Mesh(new T.BoxGeometry(22.0, 6.0, 10.5), cliffMat);
        tier3.position.set(0, 2.4, -16.2);
        const tier3Top = new T.Mesh(new T.BoxGeometry(22.2, 0.5, 10.6), grassMat);
        tier3Top.position.set(0, 5.22, -16.2);
        this.scene.add(tier3, tier3Top);
        this._registerWalkableZone(-11.1, 11.1, -21.5, -10.9, 5.4, 'ridge_t3');

        // Cascading Animated Blue Waterfall pouring down the canyon face
        const wfMat = new T.MeshStandardMaterial({
            color: 0x38BDF8,
            emissive: 0x0284C7,
            emissiveIntensity: 0.55,
            transparent: true,
            opacity: 0.82
        });
        this.waterfallMesh = new T.Mesh(new T.BoxGeometry(3.2, 6.4, 0.45), wfMat);
        this.waterfallMesh.position.set(0, 2.6, -10.8);
        this.scene.add(this.waterfallMesh);
        this._registerBoxCollider(0, -10.8, 3.4, 1.0, 5.0, 'waterfall_cliff');

        // Summit Lookout Pavilion
        this._buildBeaconPavilion(0, 5.4, -18.0);
    }

    // -------------------------------------------------------------------------
    // BIOME 4: coral_lagoon — Turquoise Reef, Coral Arches, Kelp & Gliding Fish
    // -------------------------------------------------------------------------
    _buildCoralLagoonBiome() {
        const T = this.THREE;
        const sandFloorMat = new T.MeshStandardMaterial({ color: 0x99F6E4, roughness: 0.88, flatShading: true });
        const stoneStepMat = new T.MeshStandardMaterial({ color: 0xCBD5E1, roughness: 0.78, flatShading: true });
        const waterSurfaceMat = new T.MeshStandardMaterial({
            color: 0x22D3EE,
            emissive: 0x0891B2,
            emissiveIntensity: 0.25,
            transparent: true,
            opacity: 0.36
        });

        // Submerged sandy lagoon floor & translucent shallow water plane
        const floor = new T.Mesh(new T.BoxGeometry(34.0, 0.8, 34.0), sandFloorMat);
        floor.position.set(0, -0.35, -1.0);
        this.scene.add(floor);
        const waterFilm = new T.Mesh(new T.PlaneGeometry(36.0, 36.0), waterSurfaceMat);
        waterFilm.rotation.x = -Math.PI / 2;
        waterFilm.position.set(0, 0.22, -1.0);
        this.scene.add(waterFilm);

        // Stepped submerged stone causeways (non-circular branching reef paths)
        const causeways = [
            [0, 5.0, 4.4, 15.0],
            [-6.5, -2.0, 12.0, 3.8],
            [6.5, -2.0, 12.0, 3.8],
            [0, -9.0, 4.8, 12.0]
        ];
        for (let i = 0; i < causeways.length; i += 1) {
            const [cx, cz, cw, cd] = causeways[i];
            const seg = new T.Mesh(new T.BoxGeometry(cw, 0.55, cd), stoneStepMat);
            seg.position.set(cx, 0.18, cz);
            this.scene.add(seg);
            this._registerWalkableZone(cx - cw * 0.5, cx + cw * 0.5, cz - cd * 0.5, cz + cd * 0.5, 0.45, `reef_causeway_${i}`);
        }
        this._registerWalkableZone(-4.0, 4.0, -17.5, -12.0, 0.45, 'reef_pavilion_pad');

        // Curved Coral Arches spanning the lagoon walkways
        const archColors = [0xFB7185, 0xF59E0B, 0xA78BFA];
        const archPos = [[-6.5, -2.0, 0], [6.5, -2.0, 0], [0, -7.5, Math.PI / 2]];
        for (let i = 0; i < archPos.length; i += 1) {
            const [ax, az, rotY] = archPos[i];
            const arch = new T.Mesh(
                new T.TorusGeometry(3.4, 0.48, 8, 18, Math.PI),
                new T.MeshStandardMaterial({ color: archColors[i % archColors.length], roughness: 0.65, flatShading: true })
            );
            arch.position.set(ax, 0.45, az);
            arch.rotation.y = rotY;
            this.scene.add(arch);
        }

        // Instanced Glowing Coral & Sea-Anemone Formations
        if (typeof T.InstancedMesh === 'function') {
            const coralCount = this.graphicsMode === 'eco' ? 14 : 24;
            const cGeom = new T.OctahedronGeometry(0.65, 0);
            const cMat = new T.MeshStandardMaterial({
                color: 0xF472B6,
                emissive: 0xEC4899,
                emissiveIntensity: 0.5,
                roughness: 0.6
            });
            this.coralInstancedMesh = new T.InstancedMesh(cGeom, cMat, coralCount);
            for (let i = 0; i < coralCount; i += 1) {
                const side = i % 2 === 0 ? -1 : 1;
                const cx = side * (4.5 + (i % 6) * 2.1);
                const cz = -13.0 + i * 1.15;
                this._dummy.position.set(cx, 0.65, cz);
                this._dummy.rotation.set(0, i * 0.6, 0);
                const sc = 0.75 + (i % 3) * 0.35;
                this._dummy.scale.set(sc, sc * 1.3, sc);
                this._dummy.updateMatrix();
                this.coralInstancedMesh.setMatrixAt(i, this._dummy.matrix);
            }
            this.scene.add(this.coralInstancedMesh);
        }

        // Schooling Fish gliding overhead
        this.fishMeshes = [];
        const fishMat = new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 0.4 });
        const fishCount = this.graphicsMode === 'eco' ? 6 : 10;
        for (let i = 0; i < fishCount; i += 1) {
            const fish = new T.Mesh(new T.ConeGeometry(0.24, 0.9, 5), fishMat);
            fish.rotation.z = Math.PI / 2;
            fish.position.set(Math.cos(i) * 7, 3.6 + (i % 3) * 0.7, Math.sin(i) * 7);
            this.scene.add(fish);
            this.fishMeshes.push(fish);
        }

        this._buildBeaconPavilion(0, 0.45, -14.8);
    }

    // -------------------------------------------------------------------------
    // BIOME 5: spire_terraces — Multi-Level Mediterranean Hillside Town & Spire
    // -------------------------------------------------------------------------
    _buildSpireTerracesBiome() {
        const T = this.THREE;
        const plasterMat = new T.MeshStandardMaterial({ color: 0xFEF3C7, roughness: 0.82, flatShading: true });
        const stoneMat = new T.MeshStandardMaterial({ color: 0xCBD5E1, roughness: 0.85, flatShading: true });
        const terraMat = new T.MeshStandardMaterial({ color: 0xC2410C, roughness: 0.78, flatShading: true });

        // 3 Stepped Rectangular Terraces
        const t1 = new T.Mesh(new T.BoxGeometry(28.0, 1.3, 11.0), stoneMat);
        t1.position.set(0, 0.0, 9.0);
        const t2 = new T.Mesh(new T.BoxGeometry(26.0, 3.0, 10.5), stoneMat);
        t2.position.set(0, 0.9, -1.5);
        const t3 = new T.Mesh(new T.BoxGeometry(22.0, 4.8, 10.5), stoneMat);
        t3.position.set(0, 1.8, -13.0);
        this.scene.add(t1, t2, t3);
        this._registerWalkableZone(-14.0, 14.0, 3.5, 14.5, 0.65, 'terrace_1');
        this._registerWalkableZone(-13.0, 13.0, -6.75, 3.75, 2.4, 'terrace_2');
        this._registerWalkableZone(-11.0, 11.0, -18.25, -7.75, 4.2, 'terrace_3');

        // Stone Staircase Ramps between terraces
        const stair1 = new T.Mesh(new T.BoxGeometry(5.6, 0.55, 4.2), plasterMat);
        stair1.position.set(0, 1.5, 3.2);
        stair1.rotation.x = 0.42;
        const stair2 = new T.Mesh(new T.BoxGeometry(5.6, 0.55, 4.2), plasterMat);
        stair2.position.set(0, 3.25, -7.8);
        stair2.rotation.x = 0.42;
        this.scene.add(stair1, stair2);
        this._registerWalkableZone(-2.8, 2.8, 1.1, 5.3, 1.5, 'stair_1');
        this._registerWalkableZone(-2.8, 2.8, -9.9, -5.7, 3.3, 'stair_2');

        // Colorful Market Awnings on Terrace 1 & 2
        const awningColors = [0xEA580C, 0x0284C7, 0x10B981, 0xF59E0B];
        const stalls = [[-9.2, 7.8, 0.65], [9.2, 7.8, 0.65], [-9.2, -2.5, 2.4], [9.2, -2.5, 2.4]];
        for (let i = 0; i < stalls.length; i += 1) {
            const [sx, sz, sy] = stalls[i];
            const counter = new T.Mesh(new T.BoxGeometry(3.6, 1.2, 2.2), plasterMat);
            counter.position.set(sx, sy + 0.6, sz);
            const canopy = new T.Mesh(new T.BoxGeometry(4.0, 0.35, 2.8), new T.MeshStandardMaterial({ color: awningColors[i % awningColors.length], roughness: 0.65 }));
            canopy.position.set(sx, sy + 2.4, sz);
            this.scene.add(counter, canopy);
            this._registerBoxCollider(sx, sz, 3.6, 2.2, sy + 3.0, `market_stall_${i}`);
        }

        // Amphitheater curved seating steps on Terrace 2
        for (let s = 0; s < 3; s += 1) {
            const bench = new T.Mesh(new T.BoxGeometry(8.0 + s * 1.4, 0.42, 0.75), terraMat);
            bench.position.set(0, 2.55 + s * 0.38, -4.4 - s * 0.85);
            this.scene.add(bench);
        }

        // Grand Sunspire Plaza Pavilion at the summit
        this._buildBeaconPavilion(0, 4.2, -16.2);
    }

    _buildBeaconPavilion(x, baseY, z) {
        const T = this.THREE;
        const pav = new T.Group();
        pav.position.set(x, baseY, z);

        const stoneMat = new T.MeshStandardMaterial({ color: 0xF1F5F9, roughness: 0.78, flatShading: true });
        const roofMat = new T.MeshStandardMaterial({ color: 0xB45309, roughness: 0.74, flatShading: true });
        this.chapelWindowMat = new T.MeshStandardMaterial({
            color: 0xFEF08A,
            emissive: this.palette.chapelGlow,
            emissiveIntensity: Math.max(1.15, this.palette.chapelGlowIntensity),
            roughness: 0.3
        });

        const walls = new T.Mesh(new T.BoxGeometry(5.4, 3.4, 4.6), stoneMat);
        walls.position.set(0, 1.7, 0);
        const roof = new T.Mesh(new T.ConeGeometry(4.4, 2.4, 4), roofMat);
        roof.position.set(0, 4.5, 0);
        roof.rotation.y = Math.PI / 4;
        const win = new T.Mesh(new T.CircleGeometry(0.65, 14), this.chapelWindowMat);
        win.position.set(0, 2.2, 2.34);
        pav.add(walls, roof, win);

        // Warm Golden Spire Beacon atop pavilion
        const beaconGroup = new T.Group();
        beaconGroup.position.set(0, 6.2, 0);
        const beaconMat = new T.MeshStandardMaterial({
            color: 0xFEF08A,
            emissive: 0xF59E0B,
            emissiveIntensity: 1.55,
            roughness: 0.25
        });
        const vBar = new T.Mesh(new T.BoxGeometry(0.24, 1.45, 0.24), beaconMat);
        const hBar = new T.Mesh(new T.BoxGeometry(0.92, 0.22, 0.24), beaconMat);
        hBar.position.set(0, 0.25, 0);
        beaconGroup.add(vBar, hBar);
        pav.add(beaconGroup);
        this.crossBeaconMesh = beaconGroup;

        this.scene.add(pav);
        this._registerBoxCollider(x, z, 5.4, 4.6, baseY + 6.5, 'beacon_pavilion');
    }

    _buildInstancedFlora() {
        const T = this.THREE;
        const coords = this.layout.palmCoords;
        if (!Array.isArray(coords) || coords.length === 0) return;

        const isKelp = this.region === 'coral_lagoon';
        const isPine = this.region === 'mountain_ridge';
        const trunkGeom = new T.CylinderGeometry(isKelp ? 0.14 : 0.18, isKelp ? 0.18 : 0.32, isKelp ? 3.2 : 3.6, 6);
        const trunkMat = new T.MeshStandardMaterial({ color: isKelp ? 0x0F766E : 0x78350F, roughness: 0.88 });
        const crownGeom = new T.ConeGeometry(isKelp ? 0.85 : (isPine ? 1.45 : 1.65), isPine ? 3.1 : 2.2, 7);
        const crownMat = new T.MeshStandardMaterial({ color: isKelp ? 0x14B8A6 : (isPine ? 0x166534 : 0x15803D), roughness: 0.8 });

        if (typeof T.InstancedMesh === 'function') {
            this.palmTrunksMesh = new T.InstancedMesh(trunkGeom, trunkMat, coords.length);
            this.palmCrownsMesh = new T.InstancedMesh(crownGeom, crownMat, coords.length);
            for (let i = 0; i < coords.length; i += 1) {
                const [px, pz, sc] = coords[i];
                const gy = sampleBiomeGroundY(this.region, px, pz);
                this._dummy.position.set(px, gy + 1.7 * sc, pz);
                this._dummy.rotation.set(0, i * 0.7, 0);
                this._dummy.scale.set(sc, sc, sc);
                this._dummy.updateMatrix();
                this.palmTrunksMesh.setMatrixAt(i, this._dummy.matrix);

                this._dummy.position.set(px, gy + 3.6 * sc, pz);
                this._dummy.updateMatrix();
                this.palmCrownsMesh.setMatrixAt(i, this._dummy.matrix);
            }
            this.scene.add(this.palmTrunksMesh);
            this.scene.add(this.palmCrownsMesh);
        }
    }

    _buildLanternsBannersAndParticles() {
        const T = this.THREE;
        const postMat = new T.MeshStandardMaterial({ color: 0x78350F, roughness: 0.85 });
        const bulbMat = new T.MeshStandardMaterial({
            color: 0xFEF08A,
            emissive: 0xF59E0B,
            emissiveIntensity: 1.4
        });

        for (let i = 0; i < this.layout.lanternPosts.length; i += 1) {
            const [lx, lz] = this.layout.lanternPosts[i];
            const gy = sampleBiomeGroundY(this.region, lx, lz);
            const post = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 2.4, 6), postMat);
            post.position.set(lx, gy + 1.2, lz);
            this.scene.add(post);
            const bulb = new T.Mesh(new T.SphereGeometry(0.24, 8, 8), bulbMat);
            bulb.position.set(lx, gy + 2.5, lz);
            this.scene.add(bulb);
        }

        const bannerMat = new T.MeshStandardMaterial({
            color: this.layout.day >= 24 ? 0xF59E0B : 0x0284C7,
            roughness: 0.65,
            side: T.DoubleSide
        });
        for (let i = 0; i < this.layout.banners.length; i += 1) {
            const [bx, bz] = this.layout.banners[i];
            const gy = sampleBiomeGroundY(this.region, bx, bz);
            const pole = new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 3.2, 6), postMat);
            pole.position.set(bx, gy + 1.6, bz);
            this.scene.add(pole);
            const flag = new T.Mesh(new T.PlaneGeometry(1.1, 0.62), bannerMat);
            flag.position.set(bx + 0.56, gy + 2.85, bz);
            this.scene.add(flag);
            this.bannerMeshes.push(flag);
        }

        // Rising warm sparkles or coral lagoon bubbles (zero per-frame allocations)
        const count = this.graphicsMode === 'eco' ? 24 : 44;
        const positions = new Float32Array(count * 3);
        this.emberBasePos = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
            const angle = (i / count) * Math.PI * 2 * 3;
            const r = 3.5 + (i % 9) * 1.65;
            const x = Math.cos(angle) * r;
            const y = 1.2 + (i % 5) * 0.9;
            const z = Math.sin(angle) * r;
            positions[i * 3] = x;
            positions[i * 3 + 1] = y;
            positions[i * 3 + 2] = z;
            this.emberBasePos[i * 3] = x;
            this.emberBasePos[i * 3 + 1] = y;
            this.emberBasePos[i * 3 + 2] = z;
        }
        const pGeom = new T.BufferGeometry();
        if (typeof pGeom.setAttribute === 'function' && typeof T.BufferAttribute === 'function') {
            pGeom.setAttribute('position', new T.BufferAttribute(positions, 3));
        }
        const pMat = new T.PointsMaterial({
            color: this.region === 'coral_lagoon' ? 0xA5F3FC : 0xFDE047,
            size: this.region === 'coral_lagoon' ? 0.28 : 0.24,
            transparent: true,
            opacity: 0.82
        });
        this.emberPoints = new T.Points(pGeom, pMat);
        this.scene.add(this.emberPoints);
    }

    _buildPeaceLanternAndObjectives() {
        const T = this.THREE;
        const ax = this.layout.anchorPos.x;
        const ay = this.layout.anchorPos.y;
        const az = this.layout.anchorPos.z;

        // Warm Optional Peace Lantern pedestal
        const pedestal = new T.Mesh(
            new T.CylinderGeometry(0.75, 0.95, 0.85, 8),
            new T.MeshStandardMaterial({ color: 0xE7E5E4, roughness: 0.7 })
        );
        pedestal.position.set(ax, ay + 0.42, az);
        this.scene.add(pedestal);

        this.anchorRingMesh = new T.Mesh(
            new T.TorusGeometry(1.55, 0.09, 8, 24),
            new T.MeshStandardMaterial({
                color: 0xFDE047,
                emissive: 0xF59E0B,
                emissiveIntensity: 1.5
            })
        );
        this.anchorRingMesh.rotation.x = Math.PI / 2;
        this.anchorRingMesh.position.set(ax, ay + 0.16, az);
        this.scene.add(this.anchorRingMesh);

        // Expanding 2.5s golden peace ripple ring (shown on optional Pause & Center)
        this.rippleMesh = new T.Mesh(
            new T.TorusGeometry(1.0, 0.12, 8, 32),
            new T.MeshStandardMaterial({
                color: 0xFEF08A,
                emissive: 0xF59E0B,
                emissiveIntensity: 2.0,
                transparent: true,
                opacity: 0
            })
        );
        this.rippleMesh.rotation.x = Math.PI / 2;
        this.rippleMesh.position.set(ax, ay + 0.28, az);
        this.rippleMesh.visible = false;
        this.scene.add(this.rippleMesh);

        // Trail guide stones (always gently visible, brighten further with Peace Lantern boost)
        for (let i = 0; i < this.layout.steppingStones.length; i += 1) {
            const [sx, sz] = this.layout.steppingStones[i];
            const sy = sampleBiomeGroundY(this.region, sx, sz);
            const stone = new T.Mesh(
                new T.CylinderGeometry(0.85, 0.95, 0.2, 8),
                new T.MeshStandardMaterial({
                    color: 0xFDE68A,
                    emissive: 0xF59E0B,
                    emissiveIntensity: 0.35,
                    transparent: true,
                    opacity: 0.65
                })
            );
            stone.position.set(sx, sy + 0.05, sz);
            this.scene.add(stone);
            this.stoneMeshes.push(stone);
        }

        if (this.layout.objectiveType === 'repair_supplies') {
            const crate = new T.Mesh(
                new T.BoxGeometry(1.4, 1.0, 1.4),
                new T.MeshStandardMaterial({ color: 0xD97706, emissive: 0xB45309, emissiveIntensity: 0.45 })
            );
            crate.position.set(this.layout.dockSupplyPos.x, this.layout.dockSupplyPos.y + 0.5, this.layout.dockSupplyPos.z);
            this.scene.add(crate);

            this.supplyBeaconMesh = new T.Mesh(
                new T.CylinderGeometry(0.28, 0.55, 10.5, 10, 1, true),
                new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 1.4, transparent: true, opacity: 0.34, side: T.DoubleSide })
            );
            this.supplyBeaconMesh.position.set(this.layout.dockSupplyPos.x, this.layout.dockSupplyPos.y + 5.2, this.layout.dockSupplyPos.z);
            this.scene.add(this.supplyBeaconMesh);

            this.supplyRingMesh = new T.Mesh(
                new T.TorusGeometry(1.45, 0.1, 8, 24),
                new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 1.6, transparent: true, opacity: 0.85 })
            );
            this.supplyRingMesh.rotation.x = Math.PI / 2;
            this.supplyRingMesh.position.set(this.layout.dockSupplyPos.x, this.layout.dockSupplyPos.y + 0.14, this.layout.dockSupplyPos.z);
            this.scene.add(this.supplyRingMesh);
        }

        // Objective target markers + Tall Glowing Vertical Beacon Beams & Pulsing Ground Rings
        this.targetMeshes = [];
        this.targetBeacons = [];
        this.targetRings = [];
        for (let i = 0; i < this.layout.targets.length; i += 1) {
            const t = this.layout.targets[i];
            const ty = t.y || 0.65;
            const isDrop = Boolean(t.requiresCarry);
            const mesh = new T.Mesh(
                new T.CylinderGeometry(0.82, 0.92, 1.25, 10),
                new T.MeshStandardMaterial({
                    color: isDrop ? 0x22C55E : 0x38BDF8,
                    emissive: isDrop ? 0x16A34A : 0x0284C7,
                    emissiveIntensity: 0.95,
                    transparent: true,
                    opacity: 0.95
                })
            );
            mesh.position.set(t.x, ty + 0.65, t.z);
            this.scene.add(mesh);
            this.targetMeshes.push(mesh);

            const beacon = new T.Mesh(
                new T.CylinderGeometry(0.24, 0.52, 11.0, 10, 1, true),
                new T.MeshStandardMaterial({
                    color: isDrop ? 0x4ADE80 : 0x38BDF8,
                    emissive: isDrop ? 0x22C55E : 0x0284C7,
                    emissiveIntensity: 1.35,
                    transparent: true,
                    opacity: 0.3,
                    side: T.DoubleSide
                })
            );
            beacon.position.set(t.x, ty + 5.5, t.z);
            this.scene.add(beacon);
            this.targetBeacons.push(beacon);

            const ring = new T.Mesh(
                new T.TorusGeometry(1.4, 0.09, 8, 24),
                new T.MeshStandardMaterial({
                    color: isDrop ? 0x86EFAC : 0x7DD3FC,
                    emissive: isDrop ? 0x22C55E : 0x0284C7,
                    emissiveIntensity: 1.4,
                    transparent: true,
                    opacity: 0.8
                })
            );
            ring.rotation.x = Math.PI / 2;
            ring.position.set(t.x, ty + 0.14, t.z);
            this.scene.add(ring);
            this.targetRings.push(ring);
        }

        // White water splash ring (shown on water fall respawn)
        this.splashRingMesh = new T.Mesh(
            new T.TorusGeometry(0.75, 0.14, 8, 24),
            new T.MeshStandardMaterial({ color: 0xFFFFFF, emissive: 0xE0F2FE, emissiveIntensity: 1.2, transparent: true, opacity: 0 })
        );
        this.splashRingMesh.rotation.x = Math.PI / 2;
        this.splashRingMesh.visible = false;
        this.scene.add(this.splashRingMesh);

        // 3D Golden Wayfinder Compass Arrow floating near the avatar
        const wfGroup = new T.Group();
        const wfMat = new T.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xF59E0B, emissiveIntensity: 1.6, roughness: 0.25 });
        const wfHead = new T.Mesh(new T.ConeGeometry(0.28, 0.72, 6), wfMat);
        wfHead.rotation.x = Math.PI / 2;
        wfHead.position.set(0, 0, 0.42);
        const wfShaft = new T.Mesh(new T.BoxGeometry(0.14, 0.1, 0.56), wfMat);
        wfShaft.position.set(0, 0, -0.14);
        wfGroup.add(wfHead, wfShaft);
        wfGroup.position.set(this.playerPos.x, this.playerPos.y + 2.4, this.playerPos.z);
        this.wayfinderArrowGroup = wfGroup;
        this.scene.add(wfGroup);

        // Golden Wayfinder Trail breadcrumbs (Navigator role ability)
        this.wayfinderTrailMeshes = [];
        const crumbGeom = new T.SphereGeometry(0.26, 8, 8);
        const crumbMat = new T.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xF59E0B, emissiveIntensity: 1.9, transparent: true, opacity: 0.92 });
        for (let i = 0; i < 8; i += 1) {
            const dot = new T.Mesh(crumbGeom, crumbMat);
            dot.visible = false;
            this.scene.add(dot);
            this.wayfinderTrailMeshes.push(dot);
        }

        // Golden Aura Ring (Builder Crew Lift / Peacemaker Team Rally)
        this.roleAuraMesh = new T.Mesh(
            new T.TorusGeometry(1.15, 0.08, 8, 24),
            new T.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 1.8, transparent: true, opacity: 0.85 })
        );
        this.roleAuraMesh.rotation.x = Math.PI / 2;
        this.roleAuraMesh.visible = false;
        this.scene.add(this.roleAuraMesh);
    }

    _buildActors() {
        const T = this.THREE;
        const _createAvatar = typeof createActivePlayerAvatar === 'function'
            ? createActivePlayerAvatar
            : (typeof window !== 'undefined' && window.KoinoniaMainMapRig && window.KoinoniaMainMapRig.createActivePlayerAvatar);
        if (typeof _createAvatar === 'function') {
            this.playerAvatar = _createAvatar(T, {
                avatarConfig: this.avatarConfig,
                displayName: this.displayName,
                scale: 1.15,
                castShadow: this.graphicsMode !== 'eco',
                showNameTag: true
            });
            this.avatarConfig = { ...this.playerAvatar.avatarConfig };
            this.displayName = this.playerAvatar.displayName;
            this.playerGroup = this.playerAvatar.group;
        } else {
            const g = new T.Group();
            const body = new T.Mesh(new T.CylinderGeometry(0.38, 0.48, 1.2, 8), new T.MeshStandardMaterial({ color: 0xEA580C, roughness: 0.65 }));
            body.position.set(0, 0.6, 0);
            g.add(body);
            this.playerGroup = g;
        }

        if (this.isBoatMode) {
            // Steerable coastal sailboat/skiff carrying the player's custom avatar at the helm
            const boat = new T.Group();
            const hull = new T.Mesh(
                new T.BoxGeometry(2.1, 0.68, 4.2),
                new T.MeshStandardMaterial({ color: 0x92400E, roughness: 0.78, flatShading: true })
            );
            hull.position.set(0, 0.15, 0);
            const bow = new T.Mesh(
                new T.ConeGeometry(1.08, 1.4, 4),
                new T.MeshStandardMaterial({ color: 0x78350F, roughness: 0.78, flatShading: true })
            );
            bow.rotation.x = Math.PI / 2;
            bow.rotation.y = Math.PI / 4;
            bow.position.set(0, 0.18, 2.7);
            const deck = new T.Mesh(
                new T.BoxGeometry(1.75, 0.14, 3.6),
                new T.MeshStandardMaterial({ color: 0xD97706, roughness: 0.85 })
            );
            deck.position.set(0, 0.46, -0.1);
            const mast = new T.Mesh(
                new T.CylinderGeometry(0.08, 0.1, 3.8, 6),
                new T.MeshStandardMaterial({ color: 0x78350F, roughness: 0.85 })
            );
            mast.position.set(0, 2.2, 0.65);
            this.boatSailMesh = new T.Mesh(
                new T.ConeGeometry(1.35, 2.7, 3),
                new T.MeshStandardMaterial({ color: 0xFFFBEB, roughness: 0.65, side: T.DoubleSide })
            );
            this.boatSailMesh.position.set(0, 2.45, 0.95);
            this.boatWakeMesh = new T.Mesh(
                new T.PlaneGeometry(1.6, 2.4),
                new T.MeshStandardMaterial({ color: 0xE0F2FE, transparent: true, opacity: 0.55 })
            );
            this.boatWakeMesh.rotation.x = -Math.PI / 2;
            this.boatWakeMesh.position.set(0, -0.05, -2.9);

            boat.add(hull, bow, deck, mast, this.boatSailMesh, this.boatWakeMesh);
            this.playerGroup.position.set(0, 0.52, -0.65);
            boat.add(this.playerGroup);
            boat.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
            this.boatGroup = boat;
            this.scene.add(boat);
        } else {
            this.playerGroup.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
            this.scene.add(this.playerGroup);
        }

        // Carried supply crate indicator
        this.carryCrateMesh = new T.Mesh(
            new T.BoxGeometry(0.65, 0.55, 0.65),
            new T.MeshStandardMaterial({ color: 0xF59E0B, roughness: 0.6 })
        );
        this.carryCrateMesh.position.set(0, 1.95, 0);
        this.carryCrateMesh.visible = false;
        this.playerGroup.add(this.carryCrateMesh);

        // Pip the Bot (active companion on Co-Op days 7, 14, 21, 30)
        if (this.layout.isCoop) {
            const bot = new T.Group();
            const bBody = new T.Mesh(
                new T.CylinderGeometry(0.34, 0.44, 1.08, 8),
                new T.MeshStandardMaterial({ color: 0x0284C7, roughness: 0.6 })
            );
            bBody.position.set(0, 0.54, 0);
            const bHead = new T.Mesh(
                new T.SphereGeometry(0.28, 10, 10),
                new T.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xF59E0B, emissiveIntensity: 0.4 })
            );
            bHead.position.set(0, 1.28, 0);
            bot.add(bBody, bHead);
            if (this.isBoatMode) {
                const botSkiff = new T.Mesh(
                    new T.BoxGeometry(1.5, 0.48, 2.8),
                    new T.MeshStandardMaterial({ color: 0x0369A1, roughness: 0.7 })
                );
                botSkiff.position.set(0, 0.1, 0);
                bot.add(botSkiff);
            }
            bot.position.set(this.botPos.x, this.botPos.y, this.botPos.z);
            this.botGroup = bot;
            this.scene.add(bot);

            this.linkBeamMesh = new T.Mesh(
                new T.CylinderGeometry(0.06, 0.06, 1.0, 6),
                new T.MeshStandardMaterial({
                    color: 0xFEF08A,
                    emissive: 0xF59E0B,
                    emissiveIntensity: 1.8,
                    transparent: true,
                    opacity: 0.75
                })
            );
            this.linkBeamMesh.visible = false;
            this.scene.add(this.linkBeamMesh);
        }
    }

    /**
     * Trigger the optional "✨ Pause & Center" Peace Lantern boost.
     * Warm, light, non-blocking, and NEVER auto-wins: triggers a 2.5s golden ripple,
     * clarity glow, gentle speed/energy boost, and links Pip's lantern beam.
     */
    prayAtAnchor(prayerIndex = 0) {
        const prompts = Array.isArray(this.dayDef.anchorPrayers) && this.dayDef.anchorPrayers.length > 0
            ? this.dayDef.anchorPrayers
            : DEFAULT_PEACE_PROMPTS;
        const idx = Math.max(0, Math.min(prompts.length - 1, Math.floor(Number(prayerIndex) || 0)));
        this.anchorPrayerUsed = true;
        this.prayerRippleTimer = 2.5;
        this.resolveLevel = 100;
        this.selectedPrayerText = prompts[idx];

        if (this.rippleMesh) {
            this.rippleMesh.visible = true;
            this.rippleMesh.scale.set(1, 1, 1);
            if (this.rippleMesh.material) this.rippleMesh.material.opacity = 0.92;
        }
        for (let i = 0; i < this.stoneMeshes.length; i += 1) {
            const m = this.stoneMeshes[i];
            if (m && m.material) {
                m.material.opacity = 0.98;
                m.material.emissiveIntensity = 1.15;
            }
        }
        if (this.linkBeamMesh) {
            this.linkBeamMesh.visible = true;
        }
        if (this.scene && this.scene.fog) {
            this.scene.fog.density = Math.max(0.0035, this.palette.fogDensity * 0.55);
        }
        this._refreshHudDom();
        return {
            ok: true,
            prayerText: this.selectedPrayerText,
            resolveLevel: this.resolveLevel,
            rippleSeconds: this.prayerRippleTimer
        };
    }

    switchRole(roleKey) {
        if (!this.unlockedRoles.includes(roleKey)) return false;
        this.activeRole = roleKey;
        this._refreshHudDom();
        return true;
    }

    isNearAnchor() {
        const dx = this.playerPos.x - this.layout.anchorPos.x;
        const dz = this.playerPos.z - this.layout.anchorPos.z;
        return (dx * dx + dz * dz) <= 20.0;
    }

    /**
     * Unconditionally zero joystick input & snap knob dead-center (0, 0).
     */
    resetJoystick() {
        this.joyActivePointerId = null;
        this.input.moveX = 0;
        this.input.moveZ = 0;
        if (this._joyEl && this._joyKnobEl && typeof updateJoystickVisuals === 'function') {
            updateJoystickVisuals(this._joyEl, this._joyKnobEl, 0, 0, false, { maxTravel: 36 });
        } else if (this._joyKnobEl && this._joyKnobEl.style) {
            this._joyKnobEl.style.transform = 'translate3d(0.0px, 0.0px, 0)';
        }
    }

    step(dtSec = 0.016) {
        if (this.disposed || this.pausedByPrompt) return;
        const dt = Math.min(0.05, Math.max(0.001, Number(dtSec) || 0.016));
        this.elapsedSec += dt;

        // 1. Timers: toast, dash cooldown, role ability duration
        if (this.splashToastTimer > 0) {
            this.splashToastTimer = Math.max(0, this.splashToastTimer - dt);
            if (this.splashToastTimer <= 0 && this.overlayEl) {
                const toastEl = this.overlayEl.querySelector('[data-kdb-toast="1"]');
                if (toastEl) toastEl.hidden = true;
            }
        }
        if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
        if (this.roleAbilityCooldown > 0) this.roleAbilityCooldown = Math.max(0, this.roleAbilityCooldown - dt);
        if (this.roleAbilityTimer > 0) {
            this.roleAbilityTimer = Math.max(0, this.roleAbilityTimer - dt);
            if (this.roleAbilityTimer <= 0) {
                const prevRole = this.roleAbilityActive;
                this.roleAbilityActive = null;
                if (this.roleAuraMesh) this.roleAuraMesh.visible = false;
                if (prevRole === 'navigator') this._updateWayfinderTrail();
                if (prevRole === 'light_bearer' && this.scene && this.scene.fog) {
                    this.scene.fog.density = this.anchorPrayerUsed
                        ? Math.max(0.0035, this.palette.fogDensity * 0.55)
                        : this.palette.fogDensity;
                }
                this._refreshHudDom();
            }
        }

        // Handle active water splash respawn countdown
        if (this.splashTimer > 0) {
            this.splashTimer = Math.max(0, this.splashTimer - dt);
            if (this.splashRingMesh) {
                const p = 1 - (this.splashTimer / 0.55);
                const s = 1 + p * 3.4;
                this.splashRingMesh.scale.set(s, s, 1);
                if (this.splashRingMesh.material) this.splashRingMesh.material.opacity = Math.max(0, 0.92 * (1 - p));
            }
            if (this.splashTimer <= 0) {
                const sp = this.respawnPos || this.layout.spawn;
                this.lastSafePos.x = sp.x;
                this.lastSafePos.y = sp.y;
                this.lastSafePos.z = sp.z;
                this.playerPos.x = sp.x;
                this.playerPos.y = sp.y;
                this.playerPos.z = sp.z;
                this.playerVelX = 0;
                this.playerVelY = 0;
                this.playerVelZ = 0;
                this.playerHeading = Math.PI;
                if (this.splashRingMesh) this.splashRingMesh.visible = false;
                if (this.playerGroup) {
                    this.playerGroup.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
                    this.playerGroup.rotation.y = this.playerHeading;
                }
            }
            if (this.cameraRig && this.camera) this.cameraRig.update(this.camera, dt, this.playerPos);
            if (this.renderer && this.scene && this.camera && typeof this.renderer.render === 'function') {
                this.renderer.render(this.scene, this.camera);
            }
            return;
        }

        // 2. Zero-drift camera-relative movement + Directional Jump & Directional Dash
        const peaceSpeedBoost = this.anchorPrayerUsed ? 1.12 : 1.0;
        const builderCarryBoost = (this.roleAbilityActive === 'builder' && this.carryingSupply) ? 1.25 : 1.0;
        const peacemakerSprint = this.roleAbilityActive === 'peacemaker' ? 1.18 : 1.0;
        const baseSpeed = (this.isBoatMode ? 9.4 : (this.activeRole === 'builder' && this.carryingSupply ? 8.2 : 7.6)) * peaceSpeedBoost * builderCarryBoost * peacemakerSprint;
        const relMove = this.cameraRig
            ? this.cameraRig.getCameraRelativeMove(this.input.moveX, this.input.moveZ, this._moveScratch)
            : { x: this.input.moveX, z: this.input.moveZ };
        const moveMag = Math.hypot(relMove.x, relMove.z);
        const normDiv = moveMag > 1 ? moveMag : 1;

        let vx = 0;
        let vz = 0;
        if (this.dashTimer > 0) {
            this.dashTimer = Math.max(0, this.dashTimer - dt);
            const dashSpd = this.isBoatMode ? 18.0 : 15.8;
            vx = this.dashDirX * dashSpd;
            vz = this.dashDirZ * dashSpd;
            this.playerVelX = vx;
            this.playerVelZ = vz;
        } else if (moveMag > 0.01) {
            vx = (relMove.x / normDiv) * baseSpeed;
            vz = (relMove.z / normDiv) * baseSpeed;
            this.playerVelX = vx;
            this.playerVelZ = vz;
        } else {
            // Preserve momentum briefly in mid-air if jumping, crisp stop on ground
            const onGroundNow = this.isBoatMode || (this.isOnWalkableSurface(this.playerPos.x, this.playerPos.z) && this.playerPos.y <= sampleBiomeGroundY(this.region, this.playerPos.x, this.playerPos.z) + 0.12);
            const drag = onGroundNow ? 1.0 : Math.min(1, dt * 2.2);
            this.playerVelX *= (1 - drag);
            this.playerVelZ *= (1 - drag);
            vx = this.playerVelX;
            vz = this.playerVelZ;
        }

        if (this.anchorPrayerUsed) {
            this.resolveLevel = Math.min(100, this.resolveLevel + dt * 6.0);
        }

        const b = this.layout.bounds;
        const rawNextX = Math.max(b.minX, Math.min(b.maxX, this.playerPos.x + vx * dt));
        const rawNextZ = Math.max(b.minZ, Math.min(b.maxZ, this.playerPos.z + vz * dt));
        const resolved = this._resolveSolidCollision(this.playerPos.x, this.playerPos.z, rawNextX, rawNextZ, this.playerPos.y);
        this.playerPos.x = resolved.x;
        this.playerPos.z = resolved.z;

        if (moveMag > 0.08 && this.dashTimer <= 0) {
            this.playerHeading = typeof stepAvatarHeading === 'function'
                ? stepAvatarHeading(this.playerHeading, relMove.x, relMove.z, dt, this.isBoatMode ? 7.5 : 14)
                : Math.atan2(relMove.x, relMove.z);
        }

        const groundY = sampleBiomeGroundY(this.region, this.playerPos.x, this.playerPos.z);
        if (this.isBoatMode) {
            const waveY = typeof sampleOceanWaveHeight === 'function'
                ? sampleOceanWaveHeight(this.playerPos.x, this.playerPos.z, this.elapsedSec) * 0.28
                : Math.sin(this.elapsedSec * 2.1 + this.playerPos.x * 0.2) * 0.12;
            this.playerPos.y = groundY + waveY;
            this.playerVelY = 0;
            this.input.jump = false;
            if (this.boatGroup) {
                this.boatGroup.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
                this.boatGroup.rotation.y = this.playerHeading;
                this.boatGroup.rotation.z = Math.sin(this.elapsedSec * 1.9) * 0.045;
                this.boatGroup.rotation.x = Math.cos(this.elapsedSec * 1.5) * 0.035;
            }
            if (this.boatSailMesh) {
                this.boatSailMesh.rotation.y = Math.sin(this.elapsedSec * 2.8) * 0.16;
            }
            if (this.boatWakeMesh && this.boatWakeMesh.material) {
                this.boatWakeMesh.material.opacity = (moveMag > 0.08 || this.dashTimer > 0) ? 0.68 : 0.22;
            }
            if (this.playerAvatar && typeof this.playerAvatar.setPose === 'function') {
                this.playerAvatar.setPose('idle', this.elapsedSec);
            }
        } else {
            const onWalkable = this.isOnWalkableSurface(this.playerPos.x, this.playerPos.z);
            if (this.input.jump && onWalkable && this.playerPos.y <= groundY + 0.14) {
                this.playerVelY = 8.8;
                this.input.jump = false;
            } else {
                this.input.jump = false;
            }
            this.playerVelY -= 22.0 * dt;
            this.playerPos.y += this.playerVelY * dt;

            if (onWalkable && this.playerPos.y <= groundY && this.playerVelY <= 0) {
                this.playerPos.y = groundY;
                this.playerVelY = 0;
                // v210: Keep respawn anchored at the mission starting spawn point (never where the player fell)
                if (this.respawnPos) {
                    this.lastSafePos.x = this.respawnPos.x;
                    this.lastSafePos.y = this.respawnPos.y;
                    this.lastSafePos.z = this.respawnPos.z;
                }
            } else if (!onWalkable && this.playerPos.y < this.waterLevel) {
                // True water fall & splash respawn!
                this.splashTimer = 0.55;
                this.fallsCount = (Number(this.fallsCount) || 0) + 1;
                this.playerVelY = 0;
                if (this.splashRingMesh) {
                    this.splashRingMesh.position.set(this.playerPos.x, this.waterLevel + 0.18, this.playerPos.z);
                    this.splashRingMesh.scale.set(1, 1, 1);
                    if (this.splashRingMesh.material) this.splashRingMesh.material.opacity = 0.92;
                    this.splashRingMesh.visible = true;
                }
                if (typeof triggerControlFeedback === 'function') triggerControlFeedback('interact');
                this.showToast('💦 Splashed into the harbor! Back at the starting point.', 2.2);
            }

            if (this.playerGroup) {
                this.playerGroup.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
                this.playerGroup.rotation.y = this.playerHeading;
            }
            if (this.playerAvatar && typeof this.playerAvatar.setPose === 'function') {
                const pose = (!onWalkable || this.playerPos.y > groundY + 0.12) ? 'jumping' : (moveMag > 0.08 ? 'walking' : 'idle');
                this.playerAvatar.setPose(pose, this.elapsedSec);
            }
        }

        // Update 3D Golden Wayfinder Arrow & Role Aura & Breadcrumb Trail
        if (this.wayfinderArrowGroup) {
            const goal = this.getNearestObjectivePoint();
            if (goal) {
                this.wayfinderArrowGroup.visible = true;
                const bobY = this.playerPos.y + (this.isBoatMode ? 3.2 : 2.35) + Math.sin(this.elapsedSec * 3.8) * 0.12;
                this.wayfinderArrowGroup.position.set(this.playerPos.x, bobY, this.playerPos.z);
                this.wayfinderArrowGroup.rotation.y = Math.atan2(goal.x - this.playerPos.x, goal.z - this.playerPos.z);
            } else {
                this.wayfinderArrowGroup.visible = false;
            }
        }
        if (this.roleAuraMesh && this.roleAuraMesh.visible) {
            this.roleAuraMesh.position.set(this.playerPos.x, this.playerPos.y + 0.16, this.playerPos.z);
            this.roleAuraMesh.rotation.z = this.elapsedSec * 2.4;
        }
        if (this.roleAbilityActive === 'navigator' && this.roleAbilityTimer > 0) {
            this._updateWayfinderTrail();
        }
        // Pulse target beacons & ground rings
        const ringPulse = 1.0 + Math.sin(this.elapsedSec * 4.2) * 0.14;
        if (this.supplyBeaconMesh) this.supplyBeaconMesh.visible = !this.carryingSupply && !this.completed;
        if (this.supplyRingMesh) {
            this.supplyRingMesh.visible = !this.carryingSupply && !this.completed;
            this.supplyRingMesh.scale.set(ringPulse, ringPulse, 1);
        }
        for (let i = 0; i < this.targetRings.length; i += 1) {
            const done = Boolean(this.layout.targets[i] && this.layout.targets[i].completed);
            if (this.targetBeacons[i]) this.targetBeacons[i].visible = !done;
            if (this.targetRings[i]) {
                this.targetRings[i].visible = !done;
                this.targetRings[i].scale.set(ringPulse, ringPulse, 1);
            }
        }
        if (this.miniMapOpen) this._renderMiniMap();

        // 2. Pip the Bot AI on Co-Op days
        if (this.layout.isCoop && this.botGroup) {
            const uncompleted = this.layout.targets.find((t) => !t.completed && t.coopPlate)
                || this.layout.targets.find((t) => !t.completed);
            const destX = uncompleted ? uncompleted.x : this.layout.anchorPos.x;
            const destZ = uncompleted ? uncompleted.z : this.layout.anchorPos.z;
            const bdx = destX - this.botPos.x;
            const bdz = destZ - this.botPos.z;
            const bDist = Math.hypot(bdx, bdz);
            if (bDist > 0.5) {
                const botSpeed = this.roleAbilityActive === 'peacemaker' ? 9.2 : (this.anchorPrayerUsed ? 6.2 : 4.6);
                const stepDist = Math.min(bDist, botSpeed * dt);
                this.botPos.x += (bdx / bDist) * stepDist;
                this.botPos.z += (bdz / bDist) * stepDist;
            }
            this.botPos.y = sampleBiomeGroundY(this.region, this.botPos.x, this.botPos.z);
            this.botGroup.position.set(this.botPos.x, this.botPos.y, this.botPos.z);

            if (this.linkBeamMesh && this.linkBeamMesh.visible) {
                const mx = (this.playerPos.x + this.botPos.x) * 0.5;
                const my = (this.playerPos.y + this.botPos.y) * 0.5 + 1.1;
                const mz = (this.playerPos.z + this.botPos.z) * 0.5;
                const span = Math.max(0.1, Math.hypot(this.playerPos.x - this.botPos.x, this.playerPos.z - this.botPos.z));
                this.linkBeamMesh.position.set(mx, my, mz);
                this.linkBeamMesh.scale.set(1, span, 1);
                this.linkBeamMesh.rotation.set(0, 0, Math.PI / 2);
                this.linkBeamMesh.rotation.y = -Math.atan2(this.botPos.z - this.playerPos.z, this.botPos.x - this.playerPos.x);
            }
        }

        // 3. Peace Lantern Golden Ripple animation (2.5s)
        if (this.prayerRippleTimer > 0) {
            this.prayerRippleTimer = Math.max(0, this.prayerRippleTimer - dt);
            if (this.rippleMesh) {
                const progress = 1 - (this.prayerRippleTimer / 2.5);
                const s = 1 + progress * 15.0;
                this.rippleMesh.scale.set(s, s, 1);
                if (this.rippleMesh.material) this.rippleMesh.material.opacity = Math.max(0, 0.9 * (1 - progress));
                if (this.prayerRippleTimer <= 0) this.rippleMesh.visible = false;
            }
        }

        // 4. Objective Interactions & Live Peers / Layered Beacons
        this._checkObjectives();
        if (this.liveRoomSync) {
            this.liveRoomSync.syncPeerMeshes(dt);
            this.liveRoomSync.updateBeacons(this.elapsedSec);
        }

        // 5. Living World Animations
        if (this.scenicBase && typeof this.scenicBase.update === 'function') {
            this.scenicBase.update(dt, this.elapsedSec);
        } else if (this.horizonHandle && typeof this.horizonHandle.update === 'function') {
            this.horizonHandle.update(dt, this.elapsedSec);
        }
        if (this.anchorRingMesh) this.anchorRingMesh.rotation.z = this.elapsedSec * 0.8;
        if (this.crossBeaconMesh) this.crossBeaconMesh.rotation.y = Math.sin(this.elapsedSec * 0.6) * 0.14;
        if (this.waterfallMesh && this.waterfallMesh.material) {
            this.waterfallMesh.material.emissiveIntensity = 0.45 + Math.sin(this.elapsedSec * 5.0) * 0.14;
        }
        for (let i = 0; i < this.bannerMeshes.length; i += 1) {
            this.bannerMeshes[i].rotation.y = Math.sin(this.elapsedSec * 2.8 + i) * 0.25;
        }
        for (let i = 0; i < this.fishMeshes.length; i += 1) {
            const angle = this.elapsedSec * 0.55 + i * 0.72;
            const rad = 6.5 + (i % 3) * 2.2;
            const fm = this.fishMeshes[i];
            fm.position.x = Math.cos(angle) * rad;
            fm.position.z = Math.sin(angle) * rad - 2.0;
            fm.rotation.y = -angle;
        }
        if (this.emberPoints && this.emberPoints.geometry && this.emberPoints.geometry.attributes && this.emberPoints.geometry.attributes.position && this.emberBasePos) {
            const arr = this.emberPoints.geometry.attributes.position.array;
            const n = Math.floor(arr.length / 3);
            for (let i = 0; i < n; i += 1) {
                arr[i * 3] = this.emberBasePos[i * 3] + Math.sin(this.elapsedSec * 0.9 + i) * 0.35;
                arr[i * 3 + 1] = 1.0 + ((this.emberBasePos[i * 3 + 1] + this.elapsedSec * 0.55) % 4.6);
            }
            this.emberPoints.geometry.attributes.position.needsUpdate = true;
        }
        if (this.palmCrownsMesh && this._dummy) {
            const coords = this.layout.palmCoords;
            const swayAmp = this.region === 'coral_lagoon' ? 0.14 : 0.06;
            for (let i = 0; i < coords.length; i += 1) {
                const [px, pz, sc] = coords[i];
                const gy = sampleBiomeGroundY(this.region, px, pz);
                this._dummy.position.set(px, gy + 3.6 * sc, pz);
                this._dummy.rotation.set(Math.sin(this.elapsedSec * 1.5 + i) * swayAmp, i * 0.7, Math.cos(this.elapsedSec * 1.2 + i) * swayAmp);
                this._dummy.scale.set(sc, sc, sc);
                this._dummy.updateMatrix();
                this.palmCrownsMesh.setMatrixAt(i, this._dummy.matrix);
            }
            if (this.palmCrownsMesh.instanceMatrix) this.palmCrownsMesh.instanceMatrix.needsUpdate = true;
        }

        // Camera follow via Main-Map Camera Rig
        if (this.cameraRig && this.camera) {
            this.cameraRig.update(this.camera, dt, this.playerPos);
        } else if (this.camera && this.canvasWrapEl) {
            this._updateCamera(this.canvasWrapEl.clientWidth || 960, this.canvasWrapEl.clientHeight || 540);
        } else if (this.camera) {
            this._updateCamera(960, 540);
        }

        if (this.renderer && this.scene && this.camera && typeof this.renderer.render === 'function') {
            this.renderer.render(this.scene, this.camera);
        }
    }

    _checkObjectives() {
        if (this.completed) return;

        const builderReachBonus = this.roleAbilityActive === 'builder' ? 1.4 : 0;
        if (this.layout.objectiveType === 'repair_supplies' && !this.carryingSupply) {
            const dDock = Math.hypot(this.playerPos.x - this.layout.dockSupplyPos.x, this.playerPos.z - this.layout.dockSupplyPos.z);
            if (dDock <= (this.isBoatMode ? 3.8 : 2.8) + builderReachBonus) {
                this.carryingSupply = true;
                if (this.carryCrateMesh) this.carryCrateMesh.visible = true;
                this._refreshHudDom();
            }
        }

        const interactRadius = (this.isBoatMode ? 3.6 : 2.35) + (this.activeRole === 'peacemaker' ? 0.65 : 0) + builderReachBonus;
        let doneCount = 0;
        let openedPrompt = false;
        for (let i = 0; i < this.layout.targets.length; i += 1) {
            const t = this.layout.targets[i];
            if (t.completed) {
                doneCount += 1;
                continue;
            }
            if (t.requiresCarry && !this.carryingSupply) continue;

            const dPlayer = Math.hypot(this.playerPos.x - t.x, this.playerPos.z - t.z);
            const dBot = this.layout.isCoop ? Math.hypot(this.botPos.x - t.x, this.botPos.z - t.z) : 999;
            if (dPlayer <= interactRadius || (t.coopPlate && dBot <= 2.4)) {
                t.completed = true;
                doneCount += 1;
                if (this.liveRoomSync) this.liveRoomSync.reportGoalCompleted('target-' + i, t.x, t.y, t.z);
                if (t.requiresCarry) {
                    this.carryingSupply = false;
                    if (this.carryCrateMesh) this.carryCrateMesh.visible = false;
                }
                const mesh = this.targetMeshes[i];
                if (mesh && mesh.material) {
                    mesh.material.color.setHex(0xFDE047);
                    mesh.material.emissive.setHex(0xF59E0B);
                    mesh.material.emissiveIntensity = 1.65;
                    mesh.material.opacity = 1.0;
                }
                this._refreshHudDom();
                if (this.overlayEl && !this.disposed && !this.pausedByPrompt) {
                    openedPrompt = this._openStepPrompt(i, t, doneCount, this.layout.targets.length);
                }
            }
        }

        if (doneCount >= this.layout.targets.length) {
            this.completed = true;
            if (openedPrompt || this.pausedByPrompt) {
                this.pendingCompleteAfterPrompt = true;
            } else {
                this._handleMissionComplete();
            }
        }
    }

    _buildRespawnPad() {
        const T = this.THREE;
        if (!this.scene || !T || typeof T.Mesh !== 'function' || typeof T.TorusGeometry !== 'function') return;
        const sp = this.respawnPos || this.layout.spawn;
        try {
            const padGeo = new T.TorusGeometry(0.95, 0.08, 8, 24);
            const padMat = new T.MeshStandardMaterial({
                color: 0x38BDF8,
                emissive: 0x0284C7,
                emissiveIntensity: 0.9,
                roughness: 0.35,
                transparent: true,
                opacity: 0.85
            });
            const pad = new T.Mesh(padGeo, padMat);
            pad.rotation.x = Math.PI * 0.5;
            pad.position.set(sp.x, sp.y + 0.06, sp.z);
            this.scene.add(pad);
            this._respawnPadMesh = pad;
        } catch (_e) {}
    }

    _buildThemedStepPrompt(idx, target, stepNum, totalSteps) {
        const dayDef = this.dayDef || {};
        const trait = String(dayDef.characterTrait || 'Friendship');
        const dayTitle = String(dayDef.title || 'Dawnbreak Step');
        const regionLabel = String(this.region || 'harbor_port').replace(/_/g, ' ');
        const objLabel = (target && target.label) ? String(target.label) : `Step ${stepNum}`;
        const bank = [
            { q: `You reached ${objLabel}! How can you live out ${trait.toLowerCase()} with your crew today?`, c: ['Encourage someone first', 'Listen before speaking', 'Offer practical help'] },
            { q: `Checkpoint lit across the ${regionLabel}. What gives you steady courage for the next step?`, c: ['Taking one calm step', 'Trusting my teammates', 'Staying grateful today'] },
            { q: `Quick pause for "${dayTitle}": which attitude helps your team finish strong together?`, c: ['Patience under pressure', 'Joy even when it is tough', 'Putting others ahead'] }
        ];
        const pick = bank[idx % bank.length];
        return {
            id: `db-day${Number(dayDef.day) || 1}-step${stepNum}`,
            stepNum,
            totalSteps,
            themeTag: `Day ${Number(dayDef.day) || 1} · ${trait}`,
            title: objLabel,
            question: pick.q,
            choices: pick.c
        };
    }

    _openStepPrompt(idx, target, stepNum, totalSteps) {
        if (!this.overlayEl || this.disposed) return false;
        const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
        if (!slot) return false;
        const prompt = this._buildThemedStepPrompt(idx, target, stepNum, totalSteps);
        this._activeStepPrompt = prompt;
        this.pausedByPrompt = true;
        this.input.moveX = 0;
        this.input.moveZ = 0;
        this.resetJoystick();
        const choicesHtml = prompt.choices.map((label, ci) =>
            `<button type="button" class="k-step-choice" data-kdb-prompt-choice="${ci}">${escapeHtml(label)}</button>`
        ).join('');
        slot.innerHTML = `
            <div class="k-step-backdrop" data-kdb-step-modal="1" data-no-orbit="1">
                <div class="k-step-card" role="dialog" aria-modal="true" aria-label="Checkpoint Reflection">
                    <div class="k-step-head">
                        <span class="k-step-eyebrow">💡 ${escapeHtml(prompt.themeTag)} · ${prompt.stepNum}/${prompt.totalSteps}</span>
                        <h4>${escapeHtml(prompt.title)}</h4>
                    </div>
                    <p class="k-step-question">${escapeHtml(prompt.question)}</p>
                    <div class="k-step-choices">${choicesHtml}</div>
                    <div class="k-step-custom">
                        <input type="text" class="k-step-note-input" data-kdb-step-note="1" maxlength="140" placeholder="Or write a quick private thought..." aria-label="Private thought" />
                        <button type="button" class="k-step-save-btn" data-kdb-prompt-save="1">Save &amp; Go</button>
                    </div>
                    <div class="k-step-foot">
                        <small>🔒 Private to your device — never posted publicly.</small>
                        <button type="button" class="k-step-skip-btn" data-kdb-prompt-skip="1">Skip →</button>
                    </div>
                </div>
            </div>
        `;
        slot.hidden = false;
        return true;
    }

    _closeStepPrompt(noteText = '', choiceLabel = '') {
        if (this._activeStepPrompt && (noteText || choiceLabel)) {
            this.privateStepNotes.push({
                stepId: this._activeStepPrompt.id,
                choice: String(choiceLabel || '').slice(0, 80),
                note: String(noteText || '').slice(0, 140),
                savedAt: Date.now()
            });
        }
        if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function') {
            try { document.activeElement.blur(); } catch (_e) {}
        }
        this._activeStepPrompt = null;
        this.pausedByPrompt = false;
        if (this.overlayEl) {
            const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
            if (slot) { slot.hidden = true; slot.innerHTML = ''; }
        }
        if (choiceLabel || noteText) {
            this.showToast('✨ Thought saved privately! Keep going!', 1.8);
        }
        if (typeof triggerControlFeedback === 'function') triggerControlFeedback('interact');
        if (this.pendingCompleteAfterPrompt) {
            this.pendingCompleteAfterPrompt = false;
            this._handleMissionComplete();
        }
    }

    _updateCamera(width, height) {
        if (!this.camera) return;
        if (this.cameraRig) {
            this.cameraRig.applyViewport(this.camera, width, height);
            this.cameraRig.update(this.camera, 0.016, this.playerPos);
            return;
        }
        const isPortrait = height > width;
        const baseDist = (isPortrait ? 18.5 : 14.5) * this.zoomScale;
        const baseHeight = (isPortrait ? 12.8 : 9.4) * this.zoomScale;
        this.camera.aspect = Math.max(0.4, width / Math.max(1, height));
        if (typeof this.camera.updateProjectionMatrix === 'function') this.camera.updateProjectionMatrix();
        this.camera.position.set(
            this.playerPos.x * 0.72,
            this.playerPos.y + baseHeight,
            this.playerPos.z + baseDist
        );
        if (typeof this.camera.lookAt === 'function') {
            this.camera.lookAt(this.playerPos.x, this.playerPos.y + 1.1, this.playerPos.z - 2.2);
        }
    }

    adjustZoom(delta) {
        this.zoomScale = Math.max(0.65, Math.min(1.65, this.zoomScale + delta));
        if (this.cameraRig) {
            this.cameraRig.zoomBy((Number(delta) || 0) * 18);
        }
    }

    resetZoom() {
        this.zoomScale = 1.0;
        if (this.cameraRig) {
            this.cameraRig.recenter(this.playerPos);
        }
    }

    async _handleMissionComplete() {
        if (this.submitting) return;
        this.submitting = true;
        const elapsedMs = Math.max(4500, Date.now() - this.startedAtMs);
        let serverResult = null;
        if (typeof fetch === 'function') {
            try {
                const res = await fetch(`/api/koinonia/public/season/${SEASON_SLUG}/days/${this.layout.day}/complete`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    cache: 'no-store',
                    body: JSON.stringify({
                        anchorPrayerUsed: Boolean(this.anchorPrayerUsed),
                        elapsedMs,
                        roleUsed: this.activeRole
                    })
                });
                const data = await res.json().catch(() => null);
                if (res.ok && data && data.ok) serverResult = data;
            } catch (_err) {}
        }
        if (this.onComplete) {
            try { this.onComplete(serverResult || { ok: true, day: this.layout.day, elapsedMs }); } catch (_err) {}
        }
        this._renderCompletionModal(serverResult);
    }

    mountDom() {
        if (typeof document === 'undefined') return null;
        const existing = document.getElementById(OVERLAY_ID);
        if (existing) existing.remove();

        const overlay = document.createElement('div');
        overlay.id = OVERLAY_ID;
        overlay.className = 'kdb-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', `Dawnbreak Day ${this.layout.day}: ${this.dayDef.title}`);

        const activeRoleMeta = SERVANT_ROLE_META[this.activeRole] || SERVANT_ROLE_META.navigator;
        const roleDrawerItemsHtml = Object.keys(SERVANT_ROLE_META).map((rk) => {
            const rm = SERVANT_ROLE_META[rk];
            const unlocked = this.unlockedRoles.includes(rk);
            const active = this.activeRole === rk;
            return `<button type="button" class="kdb-role-drawer-btn${active ? ' is-active' : ''}${unlocked ? '' : ' is-locked'}" data-kdb-role="${rk}" ${unlocked ? '' : 'disabled'}>
                <span>${rm.icon} <strong>${escapeHtml(rm.label)}</strong></span>
                <small>${unlocked ? escapeHtml(rm.abilityLabel) : `🔒 Unlocks Wk ${rm.unlockWeek}`}</small>
            </button>`;
        }).join('');

        overlay.innerHTML = `
            <div class="kdb-canvas-wrap" data-kdb-canvas-wrap="1">
                <canvas class="kdb-canvas" data-kdb-canvas="1"></canvas>
            </div>
            <div class="kdb-hud-top">
                <div class="kdb-hud-title" data-no-orbit="1">
                    <div class="kdb-hud-head-row">
                        <span class="kdb-pill">Day ${this.layout.day} · ${escapeHtml(this.layout.biomeIcon)} <span data-kdb-progress-val="1">0/${this.layout.targets.length} Goals</span></span>
                        <button type="button" class="kdb-hud-more-btn" data-kdb-hud-expand="1" aria-expanded="false" aria-label="Mission details">▾</button>
                    </div>
                    <div class="kdb-step-banner" data-kdb-step-banner="1">${escapeHtml(this.getLiveStepPrompt())}</div>
                    <div class="kdb-hud-extra" data-kdb-hud-extra="1" hidden>
                        <strong>${escapeHtml(this.dayDef.title)}</strong>
                        <div class="kdb-hud-stats kdb-resolve-bar">
                            <span class="kdb-stat-chip">🏮 <strong data-kdb-resolve-val="1">100%</strong></span>
                            <span class="kdb-stat-chip kdb-stat-chip--peace" data-kdb-anchor-badge="1">✨ Peace Boost Ready</span>
                        </div>
                    </div>
                </div>
                <div class="kdb-hud-actions" data-no-orbit="1">
                    <button type="button" class="kdb-icon-btn" data-kdb-zoom="-0.15" aria-label="Zoom In">＋</button>
                    <button type="button" class="kdb-icon-btn" data-kdb-zoom="0.15" aria-label="Zoom Out">−</button>
                    <button type="button" class="kdb-icon-btn" data-kdb-zoom-reset="1" aria-label="Reset Camera">🔭</button>
                    <button type="button" class="kdb-icon-btn" data-kdb-minimap-toggle="1" aria-label="Toggle Mini-Map Radar">🗺️</button>
                    <button type="button" class="kdb-icon-btn" data-kdb-guide="1" aria-label="How to Play">❓</button>
                    <button type="button" class="kdb-icon-btn kdb-icon-btn--close" data-kdb-exit="1" aria-label="Exit Mission">✕</button>
                </div>
            </div>
            <div class="kdb-minimap-wrap" data-kdb-minimap-wrap="1" data-no-orbit="1" hidden>
                <canvas class="kdb-minimap-canvas" data-kdb-minimap-canvas="1" width="144" height="144" aria-label="Mini-Map Radar"></canvas>
            </div>
            <div class="kdb-toast" data-kdb-toast="1" role="status" aria-live="polite" hidden></div>
            <div class="kdb-role-pill-wrap" data-no-orbit="1" aria-label="Active Crew Role">
                <div class="kdb-role-pill">
                    <button type="button" class="kdb-role-trigger" data-kdb-role-trigger="1" style="touch-action:manipulation;">
                        <span class="kdb-role-trigger__icon" data-kdb-role-icon="1">${activeRoleMeta.icon}</span>
                        <span class="kdb-role-trigger__copy">
                            <strong data-kdb-role-name="1">${escapeHtml(activeRoleMeta.label)}</strong>
                            <small data-kdb-role-ability="1">${escapeHtml(activeRoleMeta.abilityLabel)}</small>
                        </span>
                    </button>
                    <button type="button" class="kdb-role-switch-btn" data-kdb-role-toggle="1" aria-expanded="false" aria-label="Expand Crew Roles" title="Switch Crew Role">▾</button>
                </div>
                <div class="kdb-role-drawer" data-kdb-role-drawer="1" hidden>${roleDrawerItemsHtml}</div>
            </div>
            <div class="kdb-controls-bottom">
                <div class="kdb-joy-pad" data-kdb-joy="1" data-no-orbit="1" style="touch-action:none;" role="application" aria-label="Movement joystick"><div class="kdb-joy-knob" data-kdb-joy-knob="1"></div></div>
                <div class="kdb-action-cluster" data-no-orbit="1" style="touch-action:none;">
                    <button type="button" class="kdb-pray-btn" data-kdb-open-prayer="1" title="Pause & Center (Moment of Peace)"><span>✨</span><small>Peace</small></button>
                    <div class="kdb-action-row">
                        <button type="button" class="kdb-dash-btn" data-kdb-dash="1" style="touch-action:none;"><span>⚡</span><small>${this.isBoatMode ? 'BOOST' : 'DASH'}</small></button>
                        ${this.isBoatMode ? '' : '<button type="button" class="kdb-jump-btn" data-kdb-jump="1" style="touch-action:none;"><span>⬆</span><small>JUMP</small></button>'}
                    </div>
                </div>
            </div>
            <div class="kdb-modal-slot" data-kdb-modal-slot="1" hidden></div>
        `;

        document.body.appendChild(overlay);
        this.overlayEl = overlay;
        this.canvasWrapEl = overlay.querySelector('[data-kdb-canvas-wrap="1"]');
        this._miniMapCanvas = overlay.querySelector('[data-kdb-minimap-canvas="1"]');
        const canvas = overlay.querySelector('[data-kdb-canvas="1"]');
        this.initScene({
            canvas,
            width: this.canvasWrapEl.clientWidth || window.innerWidth || 960,
            height: this.canvasWrapEl.clientHeight || window.innerHeight || 540
        });

        this._bindEvents();
        this._startLoop();
        return overlay;
    }

    _refreshHudDom() {
        if (!this.overlayEl) return;
        const resEl = this.overlayEl.querySelector('[data-kdb-resolve-val="1"]');
        if (resEl) resEl.textContent = `${Math.round(this.resolveLevel)}%`;
        const progEl = this.overlayEl.querySelector('[data-kdb-progress-val="1"]');
        const doneCount = this.layout.targets.filter((t) => t.completed).length;
        if (progEl) progEl.textContent = `${doneCount}/${this.layout.targets.length} Goals`;
        const anchorEl = this.overlayEl.querySelector('[data-kdb-anchor-badge="1"]');
        if (anchorEl) {
            anchorEl.textContent = this.anchorPrayerUsed ? '💛 Peace Glow On' : '✨ Peace Boost Ready';
            if (anchorEl.classList) anchorEl.classList.toggle('is-active', Boolean(this.anchorPrayerUsed));
        }
        const stepEl = this.overlayEl.querySelector('[data-kdb-step-banner="1"]');
        if (stepEl) stepEl.textContent = this.getLiveStepPrompt();
        const activeMeta = SERVANT_ROLE_META[this.activeRole] || SERVANT_ROLE_META.navigator;
        const iconEl = this.overlayEl.querySelector('[data-kdb-role-icon="1"]');
        const nameEl = this.overlayEl.querySelector('[data-kdb-role-name="1"]');
        const abEl = this.overlayEl.querySelector('[data-kdb-role-ability="1"]');
        if (iconEl) iconEl.textContent = activeMeta.icon;
        if (nameEl) nameEl.textContent = activeMeta.label;
        if (abEl) abEl.textContent = this.roleAbilityActive === this.activeRole ? '✨ Active!' : activeMeta.abilityLabel;
        const trigEl = this.overlayEl.querySelector('[data-kdb-role-trigger="1"]');
        if (trigEl && trigEl.classList) trigEl.classList.toggle('is-active', this.roleAbilityActive === this.activeRole);
        const rDraw = this.overlayEl.querySelector('[data-kdb-role-drawer="1"]');
        if (rDraw) rDraw.hidden = !this.roleDrawerOpen;
        const rTog = this.overlayEl.querySelector('[data-kdb-role-toggle="1"]');
        if (rTog) { rTog.textContent = this.roleDrawerOpen ? '▴' : '▾'; rTog.setAttribute('aria-expanded', this.roleDrawerOpen ? 'true' : 'false'); }
        this.overlayEl.querySelectorAll('[data-kdb-role]').forEach((btn) => {
            btn.classList.toggle('is-active', btn.getAttribute('data-kdb-role') === this.activeRole);
        });
    }

    _openPrayerPicker() {
        if (!this.overlayEl) return;
        const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
        if (!slot) return;
        const prompts = Array.isArray(this.dayDef.anchorPrayers) && this.dayDef.anchorPrayers.length > 0
            ? this.dayDef.anchorPrayers
            : DEFAULT_PEACE_PROMPTS;
        slot.hidden = false;
        slot.innerHTML = `
            <div class="kdb-card" role="dialog" aria-label="Moment of Peace">
                <span class="kdb-eyebrow">💛 Moment of Peace · Optional Boost</span>
                <h3>Pause &amp; Center</h3>
                <p class="kdb-scripture">“${escapeHtml(this.dayDef.scriptureLine || 'Good friends lift each other up.')}”</p>
                <p class="kdb-sub">Pick a quick thought of gratitude or peace for a warm lantern glow, gentle speed boost, and clearer skies — completely optional!</p>
                <div class="kdb-prayer-list">
                    ${prompts.map((p, idx) => `<button type="button" class="kdb-prayer-opt" data-kdb-pick-prayer="${idx}">✨ ${escapeHtml(p)}</button>`).join('')}
                </div>
                <button type="button" class="kdb-btn-ghost" data-kdb-close-modal="1">Back to Adventure</button>
            </div>
        `;
    }

    _openGuideModal() {
        if (!this.overlayEl) return;
        const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
        if (!slot) return;
        slot.hidden = false;
        slot.innerHTML = `
            <div class="kdb-card" role="dialog" aria-label="How to Play Dawnbreak">
                <span class="kdb-eyebrow">❓ How to Play · ${escapeHtml(this.layout.biomeIcon)} ${escapeHtml(this.layout.biomeLabel)}</span>
                <h3>Explore, Team Up &amp; Have Fun</h3>
                <ul class="kdb-guide-list">
                    <li><strong>1. Move &amp; Look Around:</strong> ${this.isBoatMode ? 'Steer your sailboat with the thumbstick (or WASD/Arrows) and drag the sky/sea to orbit the camera!' : 'Walk with the thumbstick (or WASD/Arrows), tap JUMP, and drag the screen to orbit the camera.'}</li>
                    <li><strong>2. Complete the Goals:</strong> Visit the glowing blue markers across the island (on supply days, grab a crate at the yellow dock pile first).</li>
                    <li><strong>3. Optional Peace Lantern:</strong> Tap <strong>✨ Pause &amp; Center</strong> anytime for a warm lantern glow, speed boost, and golden ripple — never required!</li>
                </ul>
                <button type="button" class="kdb-btn-primary" data-kdb-close-modal="1">Got It — Let’s Go!</button>
            </div>
        `;
    }

    _renderCompletionModal(serverResult) {
        if (!this.overlayEl) return;
        const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
        if (!slot) return;
        const keepsakeUnlocked = Boolean(serverResult && serverResult.keepsake && serverResult.keepsake.unlocked);
        slot.hidden = false;
        slot.innerHTML = `
            <div class="kdb-card" role="dialog" aria-label="Day Completed">
                <span class="kdb-eyebrow">🌅 Day ${this.layout.day} Complete · 💛 ${escapeHtml(this.dayDef.characterTrait || 'Teamwork')}</span>
                <h3>${escapeHtml(this.dayDef.title)}</h3>
                <p class="kdb-scripture">“${escapeHtml(this.dayDef.reflectionLine || '')}”</p>
                <div class="kdb-hangout-box">
                    <strong>🔥 Youth Hangout Question</strong>
                    <p>${escapeHtml(this.dayDef.hangoutPrompt || '')}</p>
                </div>
                ${keepsakeUnlocked ? '<div class="kdb-keepsake-banner">🏆 Day 30 Complete! Your January 2027 Dawnbreak Keepsake Card is now unlocked!</div>' : ''}
                <p class="kdb-pastoral">💛 Celebrates friendship, teamwork &amp; showing up for each other — never a holiness score.</p>
                <button type="button" class="kdb-btn-primary" data-kdb-exit="1">Back to Archipelago Map</button>
            </div>
        `;
    }

    _bindEvents() {
        if (!this.overlayEl) return;
        this.boundClick = (ev) => {
            const target = ev.target;
            if (!target || !target.closest) return;
            const hudExpBtn = target && target.closest ? target.closest('[data-kdb-hud-expand]') : null;
            if (hudExpBtn) {
                const extra = this.overlayEl && this.overlayEl.querySelector('[data-kdb-hud-extra="1"]');
                if (extra) {
                    extra.hidden = !extra.hidden;
                    hudExpBtn.textContent = extra.hidden ? '\u25BE' : '\u25B4';
                    hudExpBtn.setAttribute('aria-expanded', extra.hidden ? 'false' : 'true');
                }
                return;
            }
            if (target.closest('[data-kdb-exit]')) {
                this.close();
                return;
            }
            if (target.closest('[data-kdb-guide]')) {
                this._openGuideModal();
                return;
            }
            if (target.closest('[data-kdb-close-modal]')) {
                const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
                if (slot) { slot.hidden = true; slot.innerHTML = ''; }
                return;
            }
            if (target.closest('[data-kdb-open-prayer]')) {
                this._openPrayerPicker();
                return;
            }
            const prayerBtn = target.closest('[data-kdb-pick-prayer]');
            if (prayerBtn) {
                const idx = Number(prayerBtn.getAttribute('data-kdb-pick-prayer')) || 0;
                this.prayAtAnchor(idx);
                const slot = this.overlayEl.querySelector('[data-kdb-modal-slot="1"]');
                if (slot) { slot.hidden = true; slot.innerHTML = ''; }
                if (typeof triggerControlFeedback === 'function') triggerControlFeedback('interact');
                return;
            }
            const stepChoiceBtn = target.closest('[data-kdb-prompt-choice]');
            if (stepChoiceBtn) {
                const idx = Number(stepChoiceBtn.getAttribute('data-kdb-prompt-choice'));
                const label = (this._activeStepPrompt && this._activeStepPrompt.choices && this._activeStepPrompt.choices[idx]) || '';
                this._closeStepPrompt('', label);
                return;
            }
            if (target.closest('[data-kdb-prompt-save]')) {
                const inputEl = this.overlayEl.querySelector('[data-kdb-step-note="1"]');
                const txt = inputEl ? String(inputEl.value || '').trim() : '';
                this._closeStepPrompt(txt, '');
                return;
            }
            if (target.closest('[data-kdb-prompt-skip]')) {
                this._closeStepPrompt('', '');
                return;
            }
            const roleBtn = target.closest('[data-kdb-role]');
            if (roleBtn) {
                this.switchRole(roleBtn.getAttribute('data-kdb-role'));
                this.roleDrawerOpen = false;
                const dr = this.overlayEl.querySelector('[data-kdb-role-drawer="1"]');
                if (dr) dr.hidden = true;
                return;
            }
            if (target.closest('[data-kdb-role-trigger]')) {
                this.activateRoleAbility();
                return;
            }
            if (target.closest('[data-kdb-role-toggle]')) {
                this.roleDrawerOpen = !this.roleDrawerOpen;
                    const _rt = this.overlayEl && this.overlayEl.querySelector('[data-kdb-role-toggle="1"]');
                    if (_rt) { _rt.textContent = this.roleDrawerOpen ? '▴' : '▾'; _rt.setAttribute('aria-expanded', this.roleDrawerOpen ? 'true' : 'false'); }
                const dr = this.overlayEl.querySelector('[data-kdb-role-drawer="1"]');
                if (dr) dr.hidden = !this.roleDrawerOpen;
                return;
            }
            if (target.closest('[data-kdb-minimap-toggle]')) {
                this.toggleMiniMap();
                return;
            }
            const zoomBtn = target.closest('[data-kdb-zoom]');
            if (zoomBtn) {
                this.adjustZoom(Number(zoomBtn.getAttribute('data-kdb-zoom')) || 0);
                return;
            }
            if (target.closest('[data-kdb-zoom-reset]')) {
                this.resetZoom();
                return;
            }
            if (target.closest('[data-kdb-jump]')) {
                if ((Date.now() - this._lastJumpPtrAt) < 450) return;
                this.triggerJump();
                return;
            }
            if (target.closest('[data-kdb-dash]')) {
                if ((Date.now() - this._lastDashPtrAt) < 450) return;
                this.triggerDash();
            }
        };
        this.overlayEl.addEventListener('click', this.boundClick);

        // Immediate multi-touch pointerdown for JUMP & DASH (never blocked by held joystick)
        this.boundActionPtrDown = (e) => {
            const target = e && e.target && typeof e.target.closest === 'function' ? e.target : null;
            if (!target) return;
            if (target.closest('[data-kdb-jump]')) {
                if (typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof e.stopPropagation === 'function') e.stopPropagation();
                this._lastJumpPtrAt = Date.now();
                this.triggerJump();
                return;
            }
            if (target.closest('[data-kdb-dash]')) {
                if (typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof e.stopPropagation === 'function') e.stopPropagation();
                this._lastDashPtrAt = Date.now();
                this.triggerDash();
            }
        };
        this.overlayEl.addEventListener('pointerdown', this.boundActionPtrDown);

        // Bulletproof Virtual Joystick pointer lifecycle (matches Main Island smooth idle-center)
        const joyEl = this.overlayEl.querySelector('[data-kdb-joy="1"]');
        const knobEl = this.overlayEl.querySelector('[data-kdb-joy-knob="1"]');
        this._joyEl = joyEl;
        this._joyKnobEl = knobEl;
        if (joyEl) {
            const updateJoy = (clientX, clientY) => {
                const rect = typeof joyEl.getBoundingClientRect === 'function'
                    ? joyEl.getBoundingClientRect()
                    : { left: 0, top: 0, width: 112, height: 112 };
                const cx = rect.left + rect.width * 0.5;
                const cy = rect.top + rect.height * 0.5;
                const maxR = Math.max(24, rect.width * 0.36);
                let dx = clientX - cx;
                let dy = clientY - cy;
                const mag = Math.hypot(dx, dy);
                if (mag > maxR) { dx = (dx / mag) * maxR; dy = (dy / mag) * maxR; }
                this.input.moveX = dx / maxR;
                this.input.moveZ = dy / maxR;
                if (knobEl && typeof updateJoystickVisuals === 'function') {
                    updateJoystickVisuals(joyEl, knobEl, this.input.moveX, this.input.moveZ, true, { maxTravel: maxR });
                }
            };
            const onJoyDown = (e) => {
                if (!e) return;
                if (this.joyActivePointerId !== null && e.pointerId !== this.joyActivePointerId) return;
                if (typeof e.preventDefault === 'function') e.preventDefault();
                if (typeof e.stopPropagation === 'function') e.stopPropagation();
                this.joyActivePointerId = e.pointerId !== undefined ? e.pointerId : 1;
                updateJoy(Number(e.clientX) || 0, Number(e.clientY) || 0);
            };
            const onJoyMove = (e) => {
                if (!e || this.joyActivePointerId === null) return;
                const pid = e.pointerId !== undefined ? e.pointerId : 1;
                if (pid !== this.joyActivePointerId) return;
                updateJoy(Number(e.clientX) || 0, Number(e.clientY) || 0);
            };
            const onJoyEnd = (e) => {
                if (this.joyActivePointerId === null) return;
                if (e && e.pointerId !== undefined && e.pointerId !== this.joyActivePointerId) return;
                this.resetJoystick();
            };
            const onForceReset = () => this.resetJoystick();
            const onVisChange = () => {
                if (typeof document !== 'undefined' && document.hidden) this.resetJoystick();
            };

            joyEl.addEventListener('pointerdown', onJoyDown);
            joyEl.addEventListener('pointermove', onJoyMove);
            joyEl.addEventListener('pointerup', onJoyEnd);
            joyEl.addEventListener('pointercancel', onJoyEnd);
            joyEl.addEventListener('lostpointercapture', onForceReset);
            if (typeof window !== 'undefined') {
                window.addEventListener('pointermove', onJoyMove);
                window.addEventListener('pointerup', onJoyEnd);
                window.addEventListener('pointercancel', onJoyEnd);
                window.addEventListener('blur', onForceReset);
                window.addEventListener('orientationchange', onForceReset);
                this._joyCleanupFns.push(() => {
                    window.removeEventListener('pointermove', onJoyMove);
                    window.removeEventListener('pointerup', onJoyEnd);
                    window.removeEventListener('pointercancel', onJoyEnd);
                    window.removeEventListener('blur', onForceReset);
                    window.removeEventListener('orientationchange', onForceReset);
                });
            }
            if (typeof document !== 'undefined') {
                document.addEventListener('visibilitychange', onVisChange);
                this._joyCleanupFns.push(() => {
                    document.removeEventListener('visibilitychange', onVisChange);
                });
            }
            // Guarantee dead-center (0, 0) at initial idle mount
            this.resetJoystick();
        }

        const syncKeys = () => {
            const left = this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft') ? 1 : 0;
            const right = this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight') ? 1 : 0;
            const up = this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp') ? 1 : 0;
            const down = this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown') ? 1 : 0;
            this.input.moveX = right - left;
            this.input.moveZ = down - up;
        };

        this.boundKeyDown = (e) => {
            this.keysDown.add(e.code);
            syncKeys();
            if (e.code === 'Space') this.triggerJump();
            if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.triggerDash();
            if (e.code === 'KeyE') this._openPrayerPicker();
            if (e.code === 'KeyM') this.toggleMiniMap();
            if (e.code === 'KeyR') this.activateRoleAbility();
        };
        this.boundKeyUp = (e) => {
            this.keysDown.delete(e.code);
            syncKeys();
        };
        this.boundResize = () => {
            if (!this.renderer || !this.canvasWrapEl) return;
            const w = this.canvasWrapEl.clientWidth || window.innerWidth || 960;
            const h = this.canvasWrapEl.clientHeight || window.innerHeight || 540;
            if (typeof this.renderer.setSize === 'function') this.renderer.setSize(w, h, false);
            this._updateCamera(w, h);
        };
        if (typeof window !== 'undefined') {
            window.addEventListener('keydown', this.boundKeyDown);
            window.addEventListener('keyup', this.boundKeyUp);
            window.addEventListener('resize', this.boundResize);
        }
    }

    _startLoop() {
        this.running = true;
        let prev = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const tick = (now) => {
            if (!this.running || this.disposed) return;
            const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
            prev = now;
            this.step(dt);
            this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
    }

    close() {
        const cb = this.onClose;
        this.dispose();
        if (cb) {
            try { cb(); } catch (_err) {}
        }
    }

    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        this.running = false;
        this.pausedByPrompt = false;
        this.pendingCompleteAfterPrompt = false;
        if (this._respawnPadMesh) {
            if (this.scene && typeof this.scene.remove === 'function') { try { this.scene.remove(this._respawnPadMesh); } catch (_e) {} }
            if (this._respawnPadMesh.geometry && typeof this._respawnPadMesh.geometry.dispose === 'function') { try { this._respawnPadMesh.geometry.dispose(); } catch (_e) {} }
            if (this._respawnPadMesh.material && typeof this._respawnPadMesh.material.dispose === 'function') { try { this._respawnPadMesh.material.dispose(); } catch (_e) {} }
            this._respawnPadMesh = null;
        }
        this.resetJoystick();
        if (this.rafId && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        for (let i = 0; i < this._joyCleanupFns.length; i += 1) {
            try { this._joyCleanupFns[i](); } catch (_err) {}
        }
        this._joyCleanupFns = [];
        this._joyEl = null;
        this._joyKnobEl = null;
        if (typeof window !== 'undefined') {
            if (this.boundKeyDown) window.removeEventListener('keydown', this.boundKeyDown);
            if (this.boundKeyUp) window.removeEventListener('keyup', this.boundKeyUp);
            if (this.boundResize) window.removeEventListener('resize', this.boundResize);
        }
        if (this.liveRoomSync && typeof this.liveRoomSync.dispose === 'function') {
            try { this.liveRoomSync.dispose(); } catch (_err) {}
            this.liveRoomSync = null;
        }
        if (this.cameraRig && typeof this.cameraRig.dispose === 'function') {
            try { this.cameraRig.dispose(); } catch (_err) {}
            this.cameraRig = null;
        }
        if (this.playerAvatar && typeof this.playerAvatar.dispose === 'function') {
            try { this.playerAvatar.dispose(); } catch (_err) {}
            this.playerAvatar = null;
        }
        if (this.lightingHandle && typeof this.lightingHandle.dispose === 'function') {
            try { this.lightingHandle.dispose(); } catch (_err) {}
            this.lightingHandle = null;
        }
        if (this.scenicBase && typeof this.scenicBase.dispose === 'function') {
            try { this.scenicBase.dispose(); } catch (_err) {}
            this.scenicBase = null;
            this.horizonHandle = null;
        } else if (this.horizonHandle && typeof this.horizonHandle.dispose === 'function') {
            try { this.horizonHandle.dispose(); } catch (_err) {}
            this.horizonHandle = null;
        }
        if (this.overlayEl) {
            if (this.boundClick) this.overlayEl.removeEventListener('click', this.boundClick);
            if (this.boundActionPtrDown) this.overlayEl.removeEventListener('pointerdown', this.boundActionPtrDown);
            this.overlayEl.remove();
            this.overlayEl = null;
        }
        this._miniMapCanvas = null;
        if (this.scene && typeof this.scene.traverse === 'function') {
            this.scene.traverse((obj) => {
                if (obj && obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
                if (obj && obj.material) {
                    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                    for (let i = 0; i < mats.length; i += 1) {
                        if (mats[i] && typeof mats[i].dispose === 'function') mats[i].dispose();
                    }
                }
            });
        }
        if (this.renderer) {
            if (typeof this.renderer.dispose === 'function') this.renderer.dispose();
            if (typeof this.renderer.forceContextLoss === 'function') {
                try { this.renderer.forceContextLoss(); } catch (_err) {}
            }
            this.renderer = null;
        }
        this.scene = null;
        this.camera = null;
    }
}

let activeEngine = null;

export const KoinoniaDawnbreak3D = {
    open(opts = {}) {
        if (activeEngine) {
            activeEngine.dispose();
            activeEngine = null;
        }
        activeEngine = new DawnbreakMissionEngine({
            ...opts,
            onClose: () => {
                activeEngine = null;
                if (typeof opts.onClose === 'function') opts.onClose();
            }
        });
        activeEngine.mountDom();
        return activeEngine;
    },
    close() {
        if (activeEngine) {
            activeEngine.close();
            activeEngine = null;
        }
    },
    DawnbreakMissionEngine,
    BIOME_META,
    SKY_PHASE_PALETTES,
    SERVANT_ROLE_META,
    resolveBiomeForDay,
    resolveMoodPalette,
    sampleBiomeGroundY,
    buildDawnbreakMissionLayout
};

if (typeof window !== 'undefined') {
    window.KoinoniaDawnbreak3D = KoinoniaDawnbreak3D;
}

export default KoinoniaDawnbreak3D;
