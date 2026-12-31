/* ==========================================================================
   FOG Portal v171 — Koinonia Open-Map Archipelago World Engine
   public/js/koinonia-world-map.js

   Expanded Open-Map 3D Archipelago (~2.4x wider island, bridges & islets),
   Stylized 3D Burning Bush Centerpiece (Exodus 3 / Fire of God Emblem),
   12-Seat Apostles Campfire Circle (0–11, 30° apart) & Seat Picking,
   Free-Roam Character Movement & Bridge-Aware Walk-to-Landmark Navigation,
   Outer Meadow InstancedMesh Crowd Ring (Members 13–48) for 40+ Online Scaling,
   9 Core Interactive Districts (incl. Sports Fest Grounds Outdoor Hoops Court) + Custom Landmarks,
   Real-Life Props & 3D Role/Committee Visual Accessories,
   THREE.Raycaster Landmark/Seat/Avatar Picking & Smooth Camera Fly-To Controller.

   Strict Architecture & Performance Contract:
   - Imports Three.js strictly from local /vendor/three/three.module.min.js.
   - 60 FPS Mobile WebGL Hygiene: THREE.InstancedMesh batching for pines,
     meadow grass, wildflowers, stepping stones, pier planks, lanterns,
     hearthstones, campfire benches & Memory Ember Stones; complete recursive
     GPU dispose() on scene exit.
   - ZERO PII in 3D labels (first name max 8 chars); warm pastoral encouragement
     only (never a holiness score).
   ========================================================================== */

import * as THREE from '/vendor/three/three.module.min.js';

export const WORLD_LAYOUT_SPREAD = 1.48;

export function scalePlaceWorldCoords(place) {
    if (!place) return { x: 0, z: 0 };
    const dtype = String(place.districtType || place.district_type || '').toLowerCase();
    const slug = String(place.slug || '').toLowerCase();
    const rawX = Number.isFinite(Number(place.mapX !== undefined ? place.mapX : place.map_x))
        ? Number(place.mapX !== undefined ? place.mapX : place.map_x)
        : 0;
    const rawZ = Number.isFinite(Number(place.mapZ !== undefined ? place.mapZ : place.map_z))
        ? Number(place.mapZ !== undefined ? place.mapZ : place.map_z)
        : 0;
    if (dtype === 'home' || slug === 'home_sanctuary') {
        return { x: rawX, z: rawZ };
    }
    return {
        x: Number((rawX * WORLD_LAYOUT_SPREAD).toFixed(3)),
        z: Number((rawZ * WORLD_LAYOUT_SPREAD).toFixed(3))
    };
}

export const DEFAULT_ARCHIPELAGO_PLACES = Object.freeze([
    {
        id: 1,
        slug: 'home_sanctuary',
        name: 'Burning Bush · Home',
        districtType: 'home',
        icon: '🔥',
        description: 'The sacred heart of your Living Community Island — centered on the Burning Bush and circular online campfire seating, reflecting your 7-Phase Growth Milestone, daily tending streak, and 10 Alpha Youth Relics ring.',
        unlockHint: 'Tend the Burning Bush daily, gather around the online campfire circle, explore Alpha Youth sessions, and walk with your community to watch your home sanctuary shine.',
        portalTarget: 'sanctuary',
        mapX: 0,
        mapZ: 0,
        accentColor: '#EA580C',
        status: 'active',
        statusLabel: 'Active',
        progressLabel: 'Phase 1 · Encounter',
        unlockedVisuals: ['Phase 1 · Encounter Crown'],
        nextUnlockTip: 'Tend your Burning Bush daily and gather with online teammates around the campfire circle.',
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
    },
    {
        id: 9,
        slug: 'sports-fest-grounds',
        name: 'Sports Fest Grounds',
        districtType: 'custom',
        icon: '🏀',
        description: 'An outdoor community basketball court and Sports Fest pavilion celebrating fun, fellowship, friendly 10-shot Free-Throw Hoops matches, and real-life FOG Sports Fest gatherings.',
        unlockHint: 'Play a 10-shot round of Free-Throw Hoops, invite a friend to a safe friendly match, or attend a real-life FOG Sports Fest to earn a richer Real-Life Activity Bonus.',
        portalTarget: 'events',
        mapX: -2.0,
        mapZ: 13.2,
        accentColor: '#F97316',
        status: 'invited',
        statusLabel: 'Open Invitation',
        progressLabel: 'Outdoor Hoops Court Open',
        unlockedVisuals: ['Outdoor Basketball Court & Hoops'],
        nextUnlockTip: 'Shoot a 10-shot round of Free-Throw Hoops, send a safe friendly match challenge, and attend real-life FOG Sports Fest gatherings for a richer Real-Life Activity Bonus.',
        upcomingEvent: null,
        sportsEventSynced: false,
        realLifeBonusNote: 'Attending a real-life FOG Sports Fest earns a richer Real-Life Activity Bonus via Portal Check-In or the External Activity Log!',
        ctaLabel: '📅 View Events & Pre-Register',
        pastoralNote: 'Sports points celebrate fun, fellowship & participation — separate from Faith Quest & Growth Journey, and never a holiness score.'
    },
    {
        id: 10,
        slug: 'torchbearer-town',
        name: "Torchbearer Town — Torchbearer's Time",
        districtType: 'custom',
        icon: '🔥',
        description: "A sunlit coastal extension island across the eastern timber-and-stone footbridge celebrating Torchbearer's Time — joyful youth rallies, worship nights, real friendships, and welcoming gatherings for first-timers.",
        unlockHint: "Cross the eastern footbridge to explore Torchbearer's Time, watch the gathering explainer, browse real memories, and pre-register for upcoming youth rallies!",
        portalTarget: 'events',
        mapX: 24.0,
        mapZ: 4.0,
        accentColor: '#F59E0B',
        status: 'invited',
        statusLabel: 'Open Invitation',
        progressLabel: "Torchbearer's Time Welcome Hub",
        unlockedVisuals: ["Torchbearer's Time Pavilion & Footbridge"],
        nextUnlockTip: "Pre-register and join our next real-life Torchbearer's Time gathering with friends — newcomers are always warmly welcomed!",
        upcomingEvent: null,
        ctaLabel: '📅 View Events & Pre-Register',
        pastoralNote: "Every real-life FOG gathering is a warm open door for curiosity, friendship, and joy — never a holiness score."
    }
]);

export const PUBLIC_GENERAL_DISTRICTS = Object.freeze([
    {
        id: 101,
        slug: 'campfire-commons',
        name: 'Campfire Commons',
        districtType: 'home',
        icon: '🔥',
        description: 'The sunlit central plaza of Koinonia Island — gather around the 12-seat campfire circle, customize your island avatar, and team up on the squad board.',
        unlockHint: 'Customize your look, send safe preset cheers around the campfire, or start a Campfire with friends.',
        portalTarget: 'sanctuary',
        mapX: 0,
        mapZ: 0,
        accentColor: '#EA580C',
        status: 'active',
        statusLabel: 'Central Plaza'
    },
    {
        id: 102,
        slug: 'sports-fest-grounds',
        name: 'Sports Fest Stadium',
        chipLabel: 'Stadium',
        signLabel: 'Sports Stadium',
        districtType: 'custom',
        icon: '🏀',
        description: 'Play 10-shot 3D Free-Throw Hoops solo or alongside friends, climb the public Hoops leaderboard, and preview upcoming Stadium events (Penalty Kick, Volley Rally, Sprint Relay).',
        unlockHint: 'Play a round of Free-Throw Hoops to earn Bronze, Silver, or Gold medals and boost today’s Shared Community Goal.',
        portalTarget: 'events',
        mapX: -2.0,
        mapZ: 13.2,
        accentColor: '#F97316',
        status: 'active',
        statusLabel: 'Playable 3D'
    },
    {
        id: 103,
        slug: 'summit-trials',
        name: 'Summit Trials',
        districtType: 'fire_circle',
        icon: '⛰️',
        description: 'Race across 3 rotating 3D obstacle courses — Sky Ridge Run, Harbor Crane Gauntlet, and Starlight Spire Climb — across Bronze, Silver, and Gold Master tiers!',
        unlockHint: 'Clear Gold Master with zero falls to earn the Gold Master Crown and climb the Top-15 speedrun board.',
        portalTarget: 'sanctuary',
        mapX: 11.5,
        mapZ: 10.5,
        accentColor: '#D97706',
        status: 'active',
        statusLabel: '3 Courses × 3 Tiers'
    },
    {
        id: 104,
        slug: 'builders-bay',
        name: 'Builders Bay',
        districtType: 'ministry_harbor',
        icon: '⚓',
        description: 'Team up in 2–4P Co-Op Harbor Teamwork Squads! Share a 4-letter invite code so friends can jump straight into your squad and light harbor beacons together.',
        unlockHint: 'Complete a Builders Bay Co-Op run with your squad to unlock the Harbor Builder title and add +15 lanterns to today’s Community Goal.',
        portalTarget: 'sanctuary',
        mapX: -14.5,
        mapZ: 0.5,
        accentColor: '#0284C7',
        status: 'active',
        statusLabel: '2–4P Co-Op'
    },
    {
        id: 105,
        slug: 'adventure-values-cove',
        name: 'Adventure & Values Cove',
        districtType: 'hangout_cove',
        icon: '🧭',
        description: 'A cozy coastal cove celebrating today’s everyday values theme — courage, kindness, teamwork, gratitude, and perseverance — with wholesome daily quests.',
        unlockHint: 'Complete today’s quick cove check-in and cross-district quests to brighten the whole island together.',
        portalTarget: 'sanctuary',
        mapX: -12.5,
        mapZ: 12.5,
        accentColor: '#0D9488',
        status: 'active',
        statusLabel: 'Daily Quests'
    },
    {
        id: 106,
        slug: 'torchbearers-live-stage',
        name: 'Torchbearers Live Stage',
        districtType: 'gig_plaza',
        icon: '🎤',
        description: 'See upcoming public Torchbearers & Cebu youth gatherings, acoustic nights, and real-life sports fests — tap once to grab a free VIP Pass and join us in real life!',
        unlockHint: 'Check out the next live gathering and invite your Campfire friends to hang out in person.',
        portalTarget: 'events',
        mapX: 13.5,
        mapZ: -4.5,
        accentColor: '#EA580C',
        status: 'active',
        statusLabel: 'Real-Life Events'
    },
    {
        id: 107,
        slug: 'torchbearer-town',
        name: "Torchbearer Town — Torchbearer's Time",
        chipLabel: 'Torchbearer',
        signLabel: 'Torchbearer Town',
        districtType: 'custom',
        icon: '🔥',
        description: "Cross the eastern footbridge to Torchbearer Town — our sunlit welcome hub for Torchbearer's Time youth rallies, live worship nights, explainer videos, and real-life community highlights!",
        unlockHint: "Walk across the bridge to watch what Torchbearer's Time is like, browse event highlights, and pre-register for the next gathering.",
        portalTarget: 'events',
        mapX: 24.0,
        mapZ: 4.0,
        accentColor: '#F59E0B',
        status: 'active',
        statusLabel: 'Welcome Hub'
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
    outreach_lighthouse: 'Outreach',
    'sports-fest-grounds': 'Sports Fest',
    'torchbearer-town': 'Torchbearer',
    'campfire-commons': 'Commons',
    'summit-trials': 'Summit',
    'builders-bay': 'Builders',
    'adventure-values-cove': 'Cove',
    'torchbearers-live-stage': 'Live Stage'
});

const SHORT_SIGN_LABELS = Object.freeze({
    home_sanctuary: 'Burning Bush',
    alpha_youth_pier: 'Alpha Pier',
    alpha_youth_day: 'Amphitheater',
    saturday_gig_plaza: 'GiG Plaza',
    fire_circle_ridge: 'Fire Circle',
    youth_hangout_cove: 'Youth Cove',
    ministry_harbor: 'Service Harbor',
    outreach_lighthouse: 'Lighthouse',
    'sports-fest-grounds': 'Sports Fest',
    'torchbearer-town': 'Torchbearer Town',
    'campfire-commons': 'Campfire Commons',
    'summit-trials': 'Summit Trials',
    'builders-bay': 'Builders Bay',
    'adventure-values-cove': 'Values Cove',
    'torchbearers-live-stage': 'Live Stage'
});

export function getDistrictChipLabel(place) {
    if (!place) return 'District';
    if (place.chipLabel) return String(place.chipLabel);
    const slug = String(place.slug || '').trim();
    if (SHORT_CHIP_LABELS[slug]) return SHORT_CHIP_LABELS[slug];
    const rawName = String(place.name || 'Landmark').trim();
    if (rawName.length <= 14) return rawName;
    return `${rawName.slice(0, 13).trim()}…`;
}

export function getLandmarkSignLabel(place) {
    if (!place) return 'Landmark';
    if (place.signLabel) return String(place.signLabel);
    const slug = String(place.slug || '').trim();
    if (SHORT_SIGN_LABELS[slug]) return SHORT_SIGN_LABELS[slug];
    const rawName = String(place.name || 'Landmark').trim();
    if (rawName.length <= 15) return rawName;
    const slice = rawName.slice(0, 14).trim();
    const lastSpace = slice.lastIndexOf(' ');
    const clean = lastSpace >= 5 ? slice.slice(0, lastSpace).trim() : slice;
    return `${clean}…`;
}

// ============================================================================
// GPU Disposal & Deterministic RNG Helpers
// ============================================================================
function disposeMaterial(mat, seenMat = null, seenTex = null) {
    if (!mat) return;
    if (Array.isArray(mat)) {
        for (let i = 0; i < mat.length; i += 1) disposeMaterial(mat[i], seenMat, seenTex);
        return;
    }
    if (seenMat) {
        if (seenMat.has(mat)) return;
        seenMat.add(mat);
    }
    const texProps = ['map', 'alphaMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'normalMap', 'bumpMap'];
    for (let i = 0; i < texProps.length; i += 1) {
        const tex = mat[texProps[i]];
        if (tex && !tex.__fogDisposed && typeof tex.dispose === 'function') {
            if (!seenTex || !seenTex.has(tex)) {
                if (seenTex) seenTex.add(tex);
                tex.__fogDisposed = true;
                tex.dispose();
            }
        }
    }
    if (typeof mat.dispose === 'function' && !mat.__fogDisposed) {
        mat.__fogDisposed = true;
        mat.dispose();
    }
}

export function disposeObjectTree(root) {
    if (!root) return;
    const seenGeo = new Set();
    const seenMat = new Set();
    const seenTex = new Set();
    root.traverse((obj) => {
        if (obj.geometry && !obj.geometry.__fogDisposed && typeof obj.geometry.dispose === 'function' && !seenGeo.has(obj.geometry)) {
            seenGeo.add(obj.geometry);
            obj.geometry.__fogDisposed = true;
            obj.geometry.dispose();
        }
        if (obj.material) {
            disposeMaterial(obj.material, seenMat, seenTex);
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
// Landmark Floating Signpost CanvasTexture Sprite (Zero PII, High Contrast)
// ============================================================================
function createSoftEmberTexture(T = THREE) {
    if (typeof document === 'undefined' || !T || typeof T.CanvasTexture !== 'function') {
        return null;
    }
    const canvas = document.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    canvas.width = 32;
    canvas.height = 32;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d || typeof ctx2d.createRadialGradient !== 'function') return null;
    const grad = ctx2d.createRadialGradient(16, 16, 1, 16, 16, 15);
    grad.addColorStop(0, 'rgba(255, 252, 235, 1)');
    grad.addColorStop(0.42, 'rgba(253, 186, 116, 0.85)');
    grad.addColorStop(1, 'rgba(253, 186, 116, 0)');
    ctx2d.fillStyle = grad;
    ctx2d.fillRect(0, 0, 32, 32);
    const tex = new T.CanvasTexture(canvas);
    if (T.SRGBColorSpace) {
        tex.colorSpace = T.SRGBColorSpace;
    }
    return tex;
}

function createLandmarkSignSprite(icon, labelText, _accentHex = '#EA580C', status = 'invited') {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 96;
    const ctx2d = canvas.getContext('2d');
    if (ctx2d) {
        const cleanIcon = String(icon || '🏝️').trim().slice(0, 4);
        const cleanTitle = String(labelText || 'Landmark').trim().slice(0, 18);
        const displayText = `${cleanIcon} ${cleanTitle}`;
        const isThriving = status === 'thriving';

        ctx2d.clearRect(0, 0, canvas.width, canvas.height);
        ctx2d.font = '700 26px system-ui, -apple-system, Segoe UI, sans-serif';
        const measuredW = typeof ctx2d.measureText === 'function'
            ? ctx2d.measureText(displayText).width
            : displayText.length * 15;
        const w = Math.max(180, Math.min(canvas.width - 20, Math.ceil(measuredW) + 54));
        const h = 66;
        const x = Math.round((canvas.width - w) / 2);
        const y = Math.round((canvas.height - h) / 2);
        const r = Math.floor(h / 2);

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

        if (typeof ctx2d.save === 'function') ctx2d.save();
        ctx2d.shadowColor = 'rgba(44, 24, 16, 0.24)';
        ctx2d.shadowBlur = 10;
        ctx2d.shadowOffsetY = 2;
        ctx2d.fillStyle = 'rgba(255, 250, 244, 0.94)';
        ctx2d.fill();
        if (typeof ctx2d.restore === 'function') {
            ctx2d.restore();
        } else {
            ctx2d.shadowColor = 'transparent';
            ctx2d.shadowBlur = 0;
            ctx2d.shadowOffsetY = 0;
        }

        ctx2d.strokeStyle = '#D6C7B5';
        ctx2d.lineWidth = isThriving ? 4 : 3.5;
        ctx2d.stroke();

        ctx2d.fillStyle = '#2C1810';
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'middle';
        ctx2d.fillText(displayText, canvas.width / 2, canvas.height / 2 + 1, w - 26);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        fog: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 25;
    sprite.scale.set(3.12, 0.78, 1);
    return sprite;
}

// ============================================================================
// Footbridge Builder (Instanced Planks + Side Rail Posts)
// ============================================================================
function buildWoodenFootbridge(startVec, endVec, width = 1.65, timberMap = null) {
    const group = new THREE.Group();
    const dx = endVec.x - startVec.x;
    const dz = endVec.z - startVec.z;
    const length = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const plankCount = Math.max(4, Math.floor(length / 0.62));

    const plankGeo = new THREE.BoxGeometry(width, 0.14, 0.48);
    const plankMatOpts = {
        color: timberMap ? 0xd9c2a3 : 0x9a6b44,
        roughness: 0.86,
        flatShading: !timberMap
    };
    if (timberMap) plankMatOpts.map = timberMap;
    const plankMat = new THREE.MeshStandardMaterial(plankMatOpts);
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
    postInst.castShadow = true;

    // v238 Clean beveled stone abutment plinths at both bridge entrances
    const abutmentMat = new THREE.MeshStandardMaterial({
        color: 0xd9c8ae,
        roughness: 0.84,
        flatShading: true
    });
    const abutmentGeo = new THREE.BoxGeometry(width + 0.46, 0.38, 0.62);
    const startAbutment = new THREE.Mesh(abutmentGeo, abutmentMat);
    startAbutment.position.set(startVec.x, startVec.y - 0.08, startVec.z);
    startAbutment.rotation.y = angle;
    startAbutment.receiveShadow = true;
    const endAbutment = new THREE.Mesh(abutmentGeo, abutmentMat);
    endAbutment.position.set(endVec.x, endVec.y - 0.08, endVec.z);
    endAbutment.rotation.y = angle;
    endAbutment.receiveShadow = true;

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

    group.add(plankInst, postInst, startAbutment, endAbutment);
    return group;
}

// ============================================================================
// Expanded Open-Map 3D Archipelago Base World Builder (v183 — ~1.48x Spacious Layout)
// ============================================================================
export function createArchipelagoWorld({ scene, islandGroup, rng, hasScenicHorizon = false, ecoGraphics = false, isRestMode = false, timePhase = null }) {
    const rand = typeof rng === 'function' ? rng : seededRng(167001);
    const dummy = new THREE.Object3D();
    const S = WORLD_LAYOUT_SPREAD;

    // v213: Crisp procedural PBR surface maps (meadow terrain, cobblestone courtyard/pathways, wooden pier planks)
    // Attached directly to persistent islandGroup materials so disposeObjectTree() frees 100% of VRAM on exit.
    const _visualPbr = (typeof window !== 'undefined' && window.KoinoniaVisualPBR) ? window.KoinoniaVisualPBR : null;
    const surfacePbr = (_visualPbr && typeof _visualPbr.createWorldSurfacePBRMaps === 'function')
        ? _visualPbr.createWorldSurfacePBRMaps(THREE, { seed: 213001, ecoGraphics: Boolean(ecoGraphics) })
        : null;
    // v225: Storybook 3D sunlit surface maps (warm golden sand, sunlit grass plateau, flowing turquoise stream)
    const storybookMaps = (_visualPbr && typeof _visualPbr.createStorybookSurfaceMaps === 'function')
        ? _visualPbr.createStorybookSurfaceMaps(THREE, { graphicsMode: ecoGraphics ? 'eco' : 'standard', seed: 225001 })
        : null;
    const terrainMap = (storybookMaps && storybookMaps.sunlitGrassMap)
        ? storybookMaps.sunlitGrassMap
        : (surfacePbr && surfacePbr.terrainMap ? surfacePbr.terrainMap : null);
    const sandMap = storybookMaps && storybookMaps.warmSandMap ? storybookMaps.warmSandMap : null;
    const streamFoamMap = storybookMaps && storybookMaps.streamWaterMap ? storybookMaps.streamWaterMap : null;
    const cliffMap = storybookMaps && storybookMaps.painterlyCliffMap ? storybookMaps.painterlyCliffMap : null;
    const cobblestoneMap = (storybookMaps && storybookMaps.cobblestonePlazaMap)
        ? storybookMaps.cobblestonePlazaMap
        : (surfacePbr && surfacePbr.cobblestoneMap ? surfacePbr.cobblestoneMap : null);
    const timberMap = surfacePbr && surfacePbr.timberMap ? surfacePbr.timberMap : null;

    // 1. Fallback ocean disc (hidden when v185 Living Ocean Scenic Horizon is mounted; ZERO concentric circle lines!)
    const waterGeo = new THREE.CircleGeometry(180, 48);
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
    if (hasScenicHorizon) {
        waterPlane.visible = false;
    }
    scene.add(waterPlane);

    // v185: Concentric water ring lines removed — living ocean waves & organic shore foam live in koinonia-scenic-horizon.js
    const waterRings = [];

    // 2. Sculpted Expanded Main Floating Island (~24.3 radius — ~1.48x more spacious!)
    const rockGeo = new THREE.ConeGeometry(24.3, 9.4, 22, 3);
    const rockPos = rockGeo.attributes.position;
    for (let i = 0; i < rockPos.count; i += 1) {
        const vx = rockPos.getX(i);
        const vy = rockPos.getY(i);
        const vz = rockPos.getZ(i);
        const ang = Math.atan2(vz, vx);
        const organic = 1 + Math.sin(ang * 3 + 0.4) * 0.05 + Math.cos(ang * 5) * 0.03;
        if (vy < 3.8) {
            rockPos.setX(i, vx * organic);
            rockPos.setZ(i, vz * organic);
        }
    }
    rockGeo.computeVertexNormals();
    const rockMatOpts = {
        color: cliffMap ? 0xFFF7EE : 0xB87A4B,
        roughness: 0.88,
        flatShading: !cliffMap
    };
    if (cliffMap) rockMatOpts.map = cliffMap;
    const rockMat = new THREE.MeshStandardMaterial(rockMatOpts);
    const rockBase = new THREE.Mesh(rockGeo, rockMat);
    rockBase.rotation.x = Math.PI;
    rockBase.position.y = -4.75;
    rockBase.receiveShadow = true;
    islandGroup.add(rockBase);

    // Coastal sandy shoreline rim (v225 Storybook sunlit golden sand)
    const shoreGeo = new THREE.CylinderGeometry(25.2, 24.4, 0.72, 40);
    const shoreMatOpts = {
        color: sandMap ? 0xFFF7E6 : 0xEAD2A2,
        roughness: 0.88,
        flatShading: !sandMap
    };
    if (sandMap) shoreMatOpts.map = sandMap;
    const shoreMat = new THREE.MeshStandardMaterial(shoreMatOpts);
    const shoreRim = new THREE.Mesh(shoreGeo, shoreMat);
    shoreRim.position.y = -0.14;
    shoreRim.receiveShadow = true;
    islandGroup.add(shoreRim);

    // Warm emerald-meadow main island cap (v225 sunlit Storybook grass)
    const capGeo = new THREE.CylinderGeometry(24.35, 23.8, 0.96, 40);
    const capMatOpts = {
        color: terrainMap ? 0xF2FDEE : 0x52B862,
        roughness: 0.84,
        flatShading: !terrainMap
    };
    if (terrainMap) capMatOpts.map = terrainMap;
    const capMat = new THREE.MeshStandardMaterial(capMatOpts);
    const islandCap = new THREE.Mesh(capGeo, capMat);
    islandCap.position.y = 0.02;
    islandCap.receiveShadow = true;
    islandGroup.add(islandCap);

    // Inner raised warm sanctuary terrace around the Burning Bush & 12-seat Apostles Campfire Circle at (0, 0)
    // Kept comfortable & intimate at r = 4.45 so teammates still feel close around the fire
    const moundGeo = new THREE.CylinderGeometry(5.35, 6.25, 0.56, 32);
    const moundMatOpts = {
        color: terrainMap ? 0xebfae8 : 0x5ea363,
        roughness: 0.85,
        flatShading: !terrainMap
    };
    if (terrainMap) moundMatOpts.map = terrainMap;
    const moundMat = new THREE.MeshStandardMaterial(moundMatOpts);
    const mound = new THREE.Mesh(moundGeo, moundMat);
    mound.position.y = 0.50;
    mound.receiveShadow = true;
    islandGroup.add(mound);

    // v238 + v239 Crisp procedural cobblestone circular central plaza bordered by a beveled warm-sandstone curb
    // Clear vertical separation (>= 0.045 above mound/apron top 0.78) + polygonOffset prevents mobile z-fighting
    // while staying beneath the 12 Apostles benches (r = 4.45, y = 0.85).
    const plazaCurbGroup = new THREE.Group();
    plazaCurbGroup.name = 'CobblestonePlazaCurb';
    plazaCurbGroup.userData.isCobblestonePlaza = true;

    const plazaDiscMatOpts = {
        color: cobblestoneMap ? 0xFFFBF5 : 0xEAE0D2,
        roughness: 0.80,
        flatShading: !cobblestoneMap,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
    };
    if (cobblestoneMap) plazaDiscMatOpts.map = cobblestoneMap;
    const plazaDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(5.52, 5.62, 0.05, ecoGraphics ? 28 : 40),
        new THREE.MeshStandardMaterial(plazaDiscMatOpts)
    );
    plazaDisc.name = 'CentralCobblestonePlazaDisc';
    plazaDisc.position.y = 0.825;
    plazaDisc.receiveShadow = true;
    plazaCurbGroup.add(plazaDisc);

    const sandstoneCurbMat = new THREE.MeshStandardMaterial({
        color: 0xE6D3B3,
        roughness: 0.78,
        metalness: 0.04,
        flatShading: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
    });
    const sandstoneApronMat = new THREE.MeshStandardMaterial({
        color: 0xD4BC96,
        roughness: 0.84,
        metalness: 0.03,
        flatShading: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
    });
    const plazaCurbRing = new THREE.Mesh(
        new THREE.TorusGeometry(5.60, 0.155, 8, ecoGraphics ? 28 : 44),
        sandstoneCurbMat
    );
    plazaCurbRing.name = 'PlazaBeveledSandstoneCurb';
    plazaCurbRing.rotation.x = Math.PI * 0.5;
    plazaCurbRing.scale.set(1, 1, 0.58);
    plazaCurbRing.position.y = 0.855;
    plazaCurbRing.castShadow = !ecoGraphics;
    plazaCurbRing.receiveShadow = true;
    plazaCurbGroup.add(plazaCurbRing);

    const plazaCurbApron = new THREE.Mesh(
        new THREE.CylinderGeometry(5.76, 5.92, 0.12, ecoGraphics ? 24 : 36),
        sandstoneApronMat
    );
    plazaCurbApron.name = 'PlazaCurbApron';
    plazaCurbApron.position.y = 0.72;
    plazaCurbApron.receiveShadow = true;
    plazaCurbGroup.add(plazaCurbApron);

    islandGroup.add(plazaCurbGroup);

    // Gently sculpted ridge terraces for Alpha Youth Day (North) & Fire Circle Ridge (SE)
    const ridgeMatOpts = {
        color: terrainMap ? 0xe4f7e2 : 0x58975d,
        roughness: 0.88,
        flatShading: !terrainMap
    };
    if (terrainMap) ridgeMatOpts.map = terrainMap;
    const ridgeMat = new THREE.MeshStandardMaterial(ridgeMatOpts);
    const northTerrace = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.0, 0.32, 16), ridgeMat);
    northTerrace.position.set(0, 0.56, -15.5 * S);
    northTerrace.receiveShadow = true;
    islandGroup.add(northTerrace);

    const fireTerrace = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.9, 0.3, 14), ridgeMat);
    fireTerrace.position.set(11.5 * S, 0.54, 10.5 * S);
    fireTerrace.receiveShadow = true;
    islandGroup.add(fireTerrace);

    // 3. Coastal Islets & Wooden Footbridges (Scaled by WORLD_LAYOUT_SPREAD = 1.48)
    // 3a. Outreach Lighthouse Islet (Far NE) + Bridge
    const lighthouseIsletGroup = new THREE.Group();
    lighthouseIsletGroup.position.set(18.5 * S, 0, -15.5 * S);
    const lhRock = new THREE.Mesh(new THREE.ConeGeometry(4.6, 5.0, 10), rockMat);
    lhRock.rotation.x = Math.PI;
    lhRock.position.y = -2.55;
    const lhCap = new THREE.Mesh(new THREE.CylinderGeometry(4.65, 4.3, 0.82, 14), capMat);
    lhCap.position.y = 0.04;
    lhCap.receiveShadow = true;
    lighthouseIsletGroup.add(lhRock, lhCap);
    islandGroup.add(lighthouseIsletGroup);

    const lighthouseBridge = buildWoodenFootbridge(
        new THREE.Vector3(11.8 * S, 0.56, -10.8 * S),
        new THREE.Vector3(16.0 * S, 0.56, -13.7 * S),
        1.75,
        timberMap
    );
    islandGroup.add(lighthouseBridge);

    // 3b. Alpha Youth Pier Deck (NW) + Bridge
    const alphaBridge = buildWoodenFootbridge(
        new THREE.Vector3(-10.6 * S, 0.55, -8.5 * S),
        new THREE.Vector3(-13.8 * S, 0.55, -10.9 * S),
        1.9,
        timberMap
    );
    islandGroup.add(alphaBridge);

    // 3c. Youth Hangout Cove Pier (SW) + Bridge
    const coveBridge = buildWoodenFootbridge(
        new THREE.Vector3(-9.4 * S, 0.55, 9.4 * S),
        new THREE.Vector3(-12.0 * S, 0.55, 12.0 * S),
        1.9,
        timberMap
    );
    islandGroup.add(coveBridge);

    // 3d. v241 Bridge-Connected "Torchbearer Town" Extension Island (Open East-Southeast Coastal Cove)
    const tbCenterX = 24.0 * S;
    const tbCenterZ = 4.0 * S;
    const tbIslandRadius = 7.8;
    const torchbearerTownGroup = new THREE.Group();
    torchbearerTownGroup.name = 'TorchbearerTownExtensionIsland';
    torchbearerTownGroup.userData.isTorchbearerTownIsland = true;
    torchbearerTownGroup.position.set(tbCenterX, 0, tbCenterZ);

    const tbRock = new THREE.Mesh(new THREE.ConeGeometry(tbIslandRadius * 1.02, 6.2, 16), rockMat);
    tbRock.rotation.x = Math.PI;
    tbRock.position.y = -3.15;
    tbRock.receiveShadow = true;

    const tbShore = new THREE.Mesh(new THREE.CylinderGeometry(tbIslandRadius + 0.55, tbIslandRadius + 0.05, 0.68, 28), shoreMat);
    tbShore.position.y = -0.14;
    tbShore.receiveShadow = true;

    const tbCap = new THREE.Mesh(new THREE.CylinderGeometry(tbIslandRadius, tbIslandRadius - 0.35, 0.92, 28), capMat);
    tbCap.position.y = 0.04;
    tbCap.receiveShadow = true;

    // Sunlit circular cobblestone gathering square inside Torchbearer Town (polygonOffset anti-flicker)
    const tbSquareDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(3.45, 3.62, 0.08, ecoGraphics ? 20 : 32),
        new THREE.MeshStandardMaterial({
            color: cobblestoneMap ? 0xFFFBF5 : 0xEFE5D6,
            map: cobblestoneMap || undefined,
            roughness: 0.80,
            flatShading: !cobblestoneMap,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1
        })
    );
    tbSquareDisc.position.y = 0.54;
    tbSquareDisc.receiveShadow = true;

    const tbSquareCurb = new THREE.Mesh(
        new THREE.TorusGeometry(3.56, 0.12, 7, ecoGraphics ? 20 : 32),
        sandstoneCurbMat
    );
    tbSquareCurb.rotation.x = Math.PI * 0.5;
    tbSquareCurb.scale.set(1, 1, 0.55);
    tbSquareCurb.position.y = 0.57;
    tbSquareCurb.receiveShadow = true;

    // Cozy Filipino-coastal town cottages/stalls tucked neatly on the eastern arc (strictly clear of bridge & pavilion)
    const tbCottageSpecs = [
        { id: 'torchbearer_cottage_north', name: 'Torchbearer Welcome Cottage', ox: 3.6, oz: -3.7, yaw: -2.25, roofHex: 0xD97706, accentHex: 0x0D9488 },
        { id: 'torchbearer_stall_south', name: 'Torchbearer Fellowship Stall', ox: 3.8, oz: 3.5, yaw: -0.92, roofHex: 0xEA580C, accentHex: 0xF59E0B }
    ];
    const tbPlasterMat = new THREE.MeshStandardMaterial({ color: 0xFFF8EE, roughness: 0.78, flatShading: true });
    const tbTimberMat = new THREE.MeshStandardMaterial({ color: 0x7C4A2D, roughness: 0.86, flatShading: true });
    const tbWindowMat = new THREE.MeshStandardMaterial({
        color: 0xFEF3C7,
        emissive: 0xF59E0B,
        emissiveIntensity: isRestMode ? 1.85 : 0.95,
        roughness: 0.24
    });

    for (let ci = 0; ci < tbCottageSpecs.length; ci += 1) {
        const spec = tbCottageSpecs[ci];
        const cg = new THREE.Group();
        cg.name = spec.id;
        cg.position.set(spec.ox, 0.5, spec.oz);
        cg.rotation.y = spec.yaw;

        const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 1.85), sandstoneApronMat);
        basePlinth.position.y = 0.11;
        basePlinth.receiveShadow = true;

        const wallBox = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.45, 1.55), tbPlasterMat);
        wallBox.position.y = 0.92;
        wallBox.castShadow = !ecoGraphics;
        wallBox.receiveShadow = true;

        const roofMesh = new THREE.Mesh(
            new THREE.ConeGeometry(1.68, 1.08, 4),
            new THREE.MeshStandardMaterial({ color: spec.roofHex, roughness: 0.72, flatShading: true })
        );
        roofMesh.rotation.y = Math.PI / 4;
        roofMesh.position.y = 2.15;
        roofMesh.castShadow = !ecoGraphics;

        const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.86, 0.08), tbTimberMat);
        doorMesh.position.set(0, 0.65, 0.78);

        const winL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.08), tbWindowMat);
        winL.position.set(-0.56, 1.02, 0.78);
        const winR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.08), tbWindowMat);
        winR.position.set(0.56, 1.02, 0.78);

        const awningBar = new THREE.Mesh(
            new THREE.BoxGeometry(1.96, 0.14, 0.48),
            new THREE.MeshStandardMaterial({ color: spec.accentHex, roughness: 0.62, flatShading: true })
        );
        awningBar.position.set(0, 1.48, 0.92);
        awningBar.rotation.x = 0.22;

        cg.add(basePlinth, wallBox, roofMesh, doorMesh, winL, winR, awningBar);
        torchbearerTownGroup.add(cg);
    }

    torchbearerTownGroup.add(tbRock, tbShore, tbCap, tbSquareDisc, tbSquareCurb);
    islandGroup.add(torchbearerTownGroup);

    // Walkable timber-and-stone footbridge connecting Main Island East-Southeast cove -> Torchbearer Town
    const tbBridgeStart = new THREE.Vector3(21.8, 0.56, 3.6);
    const tbBridgeEnd = new THREE.Vector3(28.8, 0.56, 4.8);
    const torchbearerBridge = buildWoodenFootbridge(tbBridgeStart, tbBridgeEnd, 2.05, timberMap);
    torchbearerBridge.name = 'TorchbearerTownFootbridge';
    torchbearerBridge.userData.isTorchbearerTownBridge = true;

    // Warm rope side railings + welcoming entrance lantern posts on Torchbearer Town Footbridge
    const tbDx = tbBridgeEnd.x - tbBridgeStart.x;
    const tbDz = tbBridgeEnd.z - tbBridgeStart.z;
    const tbLen = Math.hypot(tbDx, tbDz);
    const tbAng = Math.atan2(tbDx, tbDz);
    const tbPerpX = Math.cos(tbAng);
    const tbPerpZ = -Math.sin(tbAng);
    const tbRopeMat = new THREE.MeshStandardMaterial({ color: 0xD4B07A, roughness: 0.85 });
    const tbRailGeo = new THREE.CylinderGeometry(0.036, 0.036, tbLen, 6);
    for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(tbRailGeo, tbRopeMat);
        rail.position.set(
            (tbBridgeStart.x + tbBridgeEnd.x) * 0.5 + tbPerpX * (1.0 * side),
            1.16,
            (tbBridgeStart.z + tbBridgeEnd.z) * 0.5 + tbPerpZ * (1.0 * side)
        );
        rail.rotation.order = 'YXZ';
        rail.rotation.y = tbAng;
        rail.rotation.x = Math.PI / 2;
        torchbearerBridge.add(rail);
    }
    const tbLanternGlobeMat = new THREE.MeshStandardMaterial({
        color: 0xFEF9C3,
        emissive: 0xF59E0B,
        emissiveIntensity: 1.55,
        roughness: 0.2
    });
    const tbBridgeLanternEnds = [tbBridgeStart, tbBridgeEnd];
    for (let ei = 0; ei < tbBridgeLanternEnds.length; ei += 1) {
        const pt = tbBridgeLanternEnds[ei];
        for (const side of [-1, 1]) {
            const lx = pt.x + tbPerpX * (1.06 * side);
            const lz = pt.z + tbPerpZ * (1.06 * side);
            const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.95, 6), tbTimberMat);
            lPost.position.set(lx, pt.y + 0.96, lz);
            const lOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), tbLanternGlobeMat);
            lOrb.position.set(lx, pt.y + 2.04, lz);
            torchbearerBridge.add(lPost, lOrb);
        }
    }
    islandGroup.add(torchbearerBridge);

    // 4. Glowing Living Water Stream winding from Sanctuary Perimeter toward South-East shore + waterfall
    const streamPoints = [
        new THREE.Vector3(4.2, 0.54, 6.0),
        new THREE.Vector3(5.6, 0.53, 8.8),
        new THREE.Vector3(7.1, 0.52, 12.6),
        new THREE.Vector3(8.5, 0.51, 17.2),
        new THREE.Vector3(9.9, 0.5, 22.0)
    ];
    const streamCurve = new THREE.CatmullRomCurve3(streamPoints);
    const streamGeo = new THREE.TubeGeometry(streamCurve, 32, 0.56, 6, false);
    streamGeo.scale(1, 0.2, 1);
    const streamMatOpts = {
        color: streamFoamMap ? 0xFFFFFF : 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.56,
        roughness: 0.16,
        metalness: 0.22,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
    };
    if (streamFoamMap) streamMatOpts.map = streamFoamMap;
    const streamMat = new THREE.MeshStandardMaterial(streamMatOpts);
    const streamMesh = new THREE.Mesh(streamGeo, streamMat);
    streamMesh.position.y = 0.48;
    streamMesh.receiveShadow = false;
    islandGroup.add(streamMesh);

    const fallGeo = new THREE.CylinderGeometry(0.4, 0.72, 4.9, 7, 1, true);
    const fallMatOpts = {
        color: streamFoamMap ? 0xE0F7FF : 0x7dd3fc,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide
    };
    if (streamFoamMap) fallMatOpts.map = streamFoamMap;
    const fallMat = new THREE.MeshBasicMaterial(fallMatOpts);
    const waterfall = new THREE.Mesh(fallGeo, fallMat);
    waterfall.position.set(10.3, -1.9, 22.4);
    islandGroup.add(waterfall);

    // 5. v241 Unified Spatial Exclusion Registry (ZERO Nipa Hut / Pavilion / Bridge / Walkway Tree Overlaps!)
    //    Collects exact (x, z, structureRadius, clearanceRadius) for EVERY structure, Nipa hut, plaza,
    //    bridge abutment, and arrival waypoint BEFORE spawning any trees, palms, boulders, or props.
    const structureExclusionZones = [
        { id: 'central_plaza', name: 'Burning Bush Plaza & 12-Seat Circle', kind: 'plaza', x: 0, z: 0, structureRadius: 6.8, clearanceRadius: 11.4 },
        { id: 'campfire_gate', name: 'Campfire Gate', kind: 'structure', x: 0, z: -7.2, structureRadius: 1.5, clearanceRadius: 3.6 },
        { id: 'alpha_youth_day', name: 'Alpha Youth Day Amphitheater', kind: 'landmark', x: 0, z: -15.5 * S, structureRadius: 3.5, clearanceRadius: 5.8 },
        { id: 'alpha_youth_pier', name: 'Alpha Youth Pier', kind: 'landmark', x: -14.5 * S, z: -11.5 * S, structureRadius: 3.4, clearanceRadius: 5.6 },
        { id: 'saturday_gig_plaza', name: 'Saturday GiG Plaza', kind: 'landmark', x: 13.5 * S, z: -4.5 * S, structureRadius: 3.6, clearanceRadius: 5.8 },
        { id: 'fire_circle_ridge', name: 'Fire Circle Ridge', kind: 'landmark', x: 11.5 * S, z: 10.5 * S, structureRadius: 3.5, clearanceRadius: 5.7 },
        { id: 'youth_hangout_cove', name: 'Youth Hangout Cove', kind: 'landmark', x: -12.5 * S, z: 12.5 * S, structureRadius: 3.2, clearanceRadius: 5.5 },
        { id: 'ministry_harbor', name: 'Ministry & Service Harbor', kind: 'landmark', x: -14.5 * S, z: 0.5 * S, structureRadius: 3.6, clearanceRadius: 5.8 },
        { id: 'outreach_lighthouse', name: 'Outreach Lighthouse Tower', kind: 'landmark', x: 18.5 * S, z: -15.5 * S, structureRadius: 1.5, clearanceRadius: 3.65 },
        { id: 'sports-fest-grounds', name: 'Sports Fest Grounds', kind: 'landmark', x: -2.0 * S, z: 13.2 * S, structureRadius: 3.4, clearanceRadius: 5.8 },
        { id: 'nipa_pavilion_east', name: 'East Bamboo Nipa Pavilion', kind: 'nipa_hut', x: 7.8 * S, z: 4.2 * S, structureRadius: 2.5, clearanceRadius: 4.8 },
        { id: 'nipa_pavilion_west', name: 'West Bamboo Nipa Pavilion', kind: 'nipa_hut', x: -7.8 * S, z: -4.6 * S, structureRadius: 2.5, clearanceRadius: 4.8 },
        { id: 'fiesta_bunting_north', name: 'North Fiesta Bunting Arch', kind: 'bunting', x: 0, z: -9.4, structureRadius: 2.2, clearanceRadius: 4.3 },
        { id: 'fiesta_bunting_east', name: 'East Fiesta Bunting Arch', kind: 'bunting', x: 8.6, z: -2.8, structureRadius: 2.2, clearanceRadius: 4.3 },
        { id: 'fiesta_bunting_west', name: 'West Fiesta Bunting Arch', kind: 'bunting', x: -8.6, z: 2.2, structureRadius: 2.2, clearanceRadius: 4.3 },
        { id: 'torchbearer-town', name: "Torchbearer's Time Pavilion", kind: 'landmark', x: tbCenterX, z: tbCenterZ, structureRadius: 3.0, clearanceRadius: 5.2 },
        { id: 'torchbearer_cottage_north', name: 'Torchbearer Welcome Cottage', kind: 'cottage', x: tbCenterX + 3.6, z: tbCenterZ - 3.7, structureRadius: 1.4, clearanceRadius: 3.6 },
        { id: 'torchbearer_stall_south', name: 'Torchbearer Fellowship Stall', kind: 'cottage', x: tbCenterX + 3.8, z: tbCenterZ + 3.5, structureRadius: 1.4, clearanceRadius: 3.6 },
        { id: 'torchbearer_bridge_west_abutment', name: 'Torchbearer Bridge West Entrance', kind: 'bridge_abutment', x: tbBridgeStart.x, z: tbBridgeStart.z, structureRadius: 1.3, clearanceRadius: 3.5 },
        { id: 'torchbearer_bridge_east_abutment', name: 'Torchbearer Bridge East Entrance', kind: 'bridge_abutment', x: tbBridgeEnd.x, z: tbBridgeEnd.z, structureRadius: 1.3, clearanceRadius: 3.5 }
    ];

    const spokeTargets = [
        [0, -12.8 * S],       // North -> Gate & Alpha Youth Day
        [11.0 * S, -3.6 * S], // East -> GiG Plaza
        [9.2 * S, 8.4 * S],   // SE -> Fire Circle Ridge
        [-9.4 * S, 9.0 * S],  // SW -> Hangout Cove
        [-11.5 * S, 0.4 * S], // West -> Ministry Harbor
        [-10.4 * S, -8.2 * S],// NW -> Alpha Youth Pier
        [-1.8 * S, 10.8 * S], // South -> Sports Fest Grounds
        [21.2, 3.5]           // ESE -> Torchbearer Town Footbridge
    ];

    const corridorExclusionSegments = [
        { id: 'lighthouse_bridge', kind: 'bridge', ax: 11.8 * S, az: -10.8 * S, bx: 16.0 * S, bz: -13.7 * S, clearanceHalfWidth: 2.9 },
        { id: 'alpha_bridge', kind: 'bridge', ax: -10.6 * S, az: -8.5 * S, bx: -13.8 * S, bz: -10.9 * S, clearanceHalfWidth: 3.0 },
        { id: 'cove_bridge', kind: 'bridge', ax: -9.4 * S, az: 9.4 * S, bx: -12.0 * S, bz: 12.0 * S, clearanceHalfWidth: 3.0 },
        { id: 'torchbearer_bridge', kind: 'bridge', ax: tbBridgeStart.x, az: tbBridgeStart.z, bx: tbBridgeEnd.x, bz: tbBridgeEnd.z, clearanceHalfWidth: 3.15 }
    ];
    for (let si = 0; si < spokeTargets.length; si += 1) {
        const [tx, tz] = spokeTargets[si];
        const sLen = Math.hypot(tx, tz) || 1;
        corridorExclusionSegments.push({
            id: `walkway_spoke_${si}`,
            kind: 'walkway',
            ax: (tx / sLen) * 5.8,
            az: (tz / sLen) * 5.8,
            bx: tx,
            bz: tz,
            clearanceHalfWidth: 1.85
        });
    }

    const pointToSegDist2D = (px, pz, ax, az, bx, bz) => {
        const dx = bx - ax;
        const dz = bz - az;
        const lenSq = dx * dx + dz * dz;
        const u = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq)) : 0;
        return Math.hypot(px - (ax + dx * u), pz - (az + dz * u));
    };

    const isBlockedByExclusions = (x, z, extraMargin = 0) => {
        for (let i = 0; i < structureExclusionZones.length; i += 1) {
            const zInfo = structureExclusionZones[i];
            if (Math.hypot(x - zInfo.x, z - zInfo.z) < (zInfo.clearanceRadius + extraMargin)) {
                return true;
            }
        }
        for (let i = 0; i < corridorExclusionSegments.length; i += 1) {
            const seg = corridorExclusionSegments[i];
            if (pointToSegDist2D(x, z, seg.ax, seg.az, seg.bx, seg.bz) < (seg.clearanceHalfWidth + extraMargin)) {
                return true;
            }
        }
        return false;
    };

    const pineCoords = [];
    for (let attempt = 0; attempt < 520 && pineCoords.length < 44; attempt += 1) {
        const ang = rand() * Math.PI * 2;
        const dist = 11.6 + rand() * 11.4;
        const px = Math.cos(ang) * dist;
        const pz = Math.sin(ang) * dist;
        if (isBlockedByExclusions(px, pz, 0)) continue;
        // Keep away from the stream path
        if (px > 2.2 && px < 11.8 && pz > 3.5 && pz < 23.0 && Math.abs(px - pz * 0.46) < 2.2) continue;
        let tooClose = false;
        for (let k = 0; k < pineCoords.length; k += 1) {
            if (Math.hypot(px - pineCoords[k][0], pz - pineCoords[k][1]) < 2.45) {
                tooClose = true;
                break;
            }
        }
        if (tooClose) continue;
        pineCoords.push([px, pz, 0.85 + rand() * 0.48]);
    }
    const mainIslandTreeCount = pineCoords.length;

    // Coastal coconut palms on Outreach Lighthouse Islet & Torchbearer Town shoreline (strictly collision-checked!)
    const isletPalmCandidates = [
        // Outreach Lighthouse Islet outer shoreline (dist >= 3.85 from tower > clearanceRadius 3.65)
        [18.5 * S - 2.9, -15.5 * S - 2.75, 0.90],
        [18.5 * S + 2.85, -15.5 * S - 2.7, 0.95],
        [18.5 * S + 2.95, -15.5 * S + 2.65, 0.88],
        // Torchbearer Town outer shoreline palms (strictly clear of Pavilion, Cottages & Bridge!)
        [tbCenterX - 1.2, tbCenterZ - 6.6, 0.94],
        [tbCenterX - 0.8, tbCenterZ + 6.7, 0.92],
        [tbCenterX + 6.7, tbCenterZ - 0.1, 0.96],
        [tbCenterX - 4.4, tbCenterZ - 5.2, 0.88],
        [tbCenterX - 4.2, tbCenterZ + 5.4, 0.90]
    ];
    for (let ip = 0; ip < isletPalmCandidates.length; ip += 1) {
        const [ix, iz, isc] = isletPalmCandidates[ip];
        if (isBlockedByExclusions(ix, iz, 0)) continue;
        let tooClose = false;
        for (let k = 0; k < pineCoords.length; k += 1) {
            if (Math.hypot(ix - pineCoords[k][0], iz - pineCoords[k][1]) < 2.2) {
                tooClose = true;
                break;
            }
        }
        if (!tooClose) {
            pineCoords.push([ix, iz, isc]);
        }
    }

    // Mathematical Placement Audit — proves ZERO overlaps across every structure, hut, bridge & tree!
    const placementOverlaps = [];
    const auditTrees = [];
    for (let ti = 0; ti < pineCoords.length; ti += 1) {
        const [tx, tz, tsc] = pineCoords[ti];
        const isPalm = Math.hypot(tx, tz) >= 15.6 || ti >= mainIslandTreeCount;
        auditTrees.push({
            index: ti,
            x: Number(tx.toFixed(3)),
            z: Number(tz.toFixed(3)),
            scale: Number(tsc.toFixed(3)),
            kind: isPalm ? 'coconut_palm' : 'broadleaf_tree'
        });
        for (let si = 0; si < structureExclusionZones.length; si += 1) {
            const st = structureExclusionZones[si];
            const dist = Math.hypot(tx - st.x, tz - st.z);
            if (dist < st.clearanceRadius) {
                placementOverlaps.push({
                    treeIndex: ti,
                    targetId: st.id,
                    targetKind: st.kind,
                    distance: Number(dist.toFixed(3)),
                    requiredClearance: st.clearanceRadius
                });
            }
        }
        for (let ci = 0; ci < corridorExclusionSegments.length; ci += 1) {
            const seg = corridorExclusionSegments[ci];
            const dist = pointToSegDist2D(tx, tz, seg.ax, seg.az, seg.bx, seg.bz);
            if (dist < seg.clearanceHalfWidth) {
                placementOverlaps.push({
                    treeIndex: ti,
                    targetId: seg.id,
                    targetKind: seg.kind,
                    distance: Number(dist.toFixed(3)),
                    requiredClearance: seg.clearanceHalfWidth
                });
            }
        }
    }
    const placementAudit = {
        structures: structureExclusionZones.map((s) => ({
            id: s.id,
            name: s.name,
            kind: s.kind,
            x: Number(s.x.toFixed(3)),
            z: Number(s.z.toFixed(3)),
            structureRadius: s.structureRadius,
            clearanceRadius: s.clearanceRadius
        })),
        corridors: corridorExclusionSegments.map((c) => ({
            id: c.id,
            kind: c.kind,
            ax: Number(c.ax.toFixed(3)),
            az: Number(c.az.toFixed(3)),
            bx: Number(c.bx.toFixed(3)),
            bz: Number(c.bz.toFixed(3)),
            clearanceHalfWidth: c.clearanceHalfWidth
        })),
        trees: auditTrees,
        overlaps: placementOverlaps,
        overlapCount: placementOverlaps.length
    };

    const _wmPbr = (typeof window !== 'undefined' && window.KoinoniaVisualPBR) ? window.KoinoniaVisualPBR : null;
    const _wmFoliage = (_wmPbr && typeof _wmPbr.createFoliagePBRMaps === 'function')
        ? _wmPbr.createFoliagePBRMaps(THREE, { seed: 212001, ecoGraphics: Boolean(ecoGraphics) }) : null;

    // Inline fallback sculpted palm frond & curved ringed trunk builders (used only when window.KoinoniaVisualPBR is absent in isolated VM tests)
    const _fallbackSculptedFrondGeo = (length = 2.45, maxW = 0.78, archRise = 0.54, tipDroop = 0.76) => {
        const segs = 7;
        const rings = [];
        for (let i = 0; i <= segs; i += 1) {
            const t = i / segs;
            const z = t * length;
            const yMid = Math.sin(t * Math.PI * 0.78) * archRise - Math.pow(t, 2.05) * tipDroop;
            const prof = (i === 0 || i === segs) ? 0 : Math.pow(Math.sin(t * Math.PI), 0.76) * (1 - 0.16 * t);
            const hw = maxW * 0.5 * prof;
            rings.push({ t, l: [-hw, yMid - 0.14 * prof, z], m: [0, yMid + 0.05 * prof, z], r: [hw, yMid - 0.14 * prof, z] });
        }
        const pos = new Float32Array(segs * 4 * 9);
        const uv = new Float32Array(segs * 4 * 6);
        let po = 0; let uo = 0;
        const tri = (a, ua, va, b, ub, vb, c, uc, vc) => {
            pos[po++] = a[0]; pos[po++] = a[1]; pos[po++] = a[2];
            pos[po++] = b[0]; pos[po++] = b[1]; pos[po++] = b[2];
            pos[po++] = c[0]; pos[po++] = c[1]; pos[po++] = c[2];
            uv[uo++] = ua; uv[uo++] = va; uv[uo++] = ub; uv[uo++] = vb; uv[uo++] = uc; uv[uo++] = vc;
        };
        for (let i = 0; i < segs; i += 1) {
            const r0 = rings[i]; const r1 = rings[i + 1];
            tri(r0.l, 0, r0.t, r0.m, 0.5, r0.t, r1.m, 0.5, r1.t);
            tri(r0.l, 0, r0.t, r1.m, 0.5, r1.t, r1.l, 0, r1.t);
            tri(r0.m, 0.5, r0.t, r0.r, 1, r0.t, r1.r, 1, r1.t);
            tri(r0.m, 0.5, r0.t, r1.r, 1, r1.t, r1.m, 0.5, r1.t);
        }
        if (typeof THREE.BufferGeometry !== 'function') {
            const fb = new THREE.ConeGeometry(maxW * 0.45, length, 5);
            fb.userData = { sculptedPalmFrond: true, segments: segs };
            return fb;
        }
        const geo = new THREE.BufferGeometry();
        const AttrCtor = THREE.Float32BufferAttribute || THREE.BufferAttribute;
        if (typeof geo.setAttribute === 'function' && typeof AttrCtor === 'function') {
            geo.setAttribute('position', new AttrCtor(pos, 3));
            geo.setAttribute('uv', new AttrCtor(uv, 2));
        }
        if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
        geo.userData = { sculptedPalmFrond: true, segments: segs };
        return geo;
    };
    const _fallbackCurvedTrunkGeo = (height = 3.25, lean = 0.72) => {
        const segs = 6; const rSegs = 6;
        const pos = new Float32Array(segs * rSegs * 2 * 9);
        let po = 0;
        const pt = (f) => ({ x: Math.pow(f, 1.55) * lean, y: f * height, z: Math.sin(f * Math.PI) * lean * 0.1 });
        if (typeof THREE.BufferGeometry !== 'function') {
            const fb = new THREE.CylinderGeometry(0.14, 0.26, height, 6);
            fb.userData = { curvedRingedPalmTrunk: true, segments: segs, tipOffset: pt(1) };
            return fb;
        }
        for (let s = 0; s < segs; s += 1) {
            const f0 = s / segs; const f1 = (s + 1) / segs;
            const p0 = pt(f0); const p1 = pt(f1);
            const r0 = (0.26 - f0 * 0.13) * 1.08; const r1 = (0.26 - f1 * 0.13) * 0.96;
            for (let k = 0; k < rSegs; k += 1) {
                const a0 = (k / rSegs) * Math.PI * 2; const a1 = ((k + 1) / rSegs) * Math.PI * 2;
                const bx0 = p0.x + Math.cos(a0) * r0; const bz0 = p0.z + Math.sin(a0) * r0;
                const bx1 = p0.x + Math.cos(a1) * r0; const bz1 = p0.z + Math.sin(a1) * r0;
                const tx0 = p1.x + Math.cos(a0) * r1; const tz0 = p1.z + Math.sin(a0) * r1;
                const tx1 = p1.x + Math.cos(a1) * r1; const tz1 = p1.z + Math.sin(a1) * r1;
                pos[po++] = bx0; pos[po++] = p0.y; pos[po++] = bz0;
                pos[po++] = bx1; pos[po++] = p0.y; pos[po++] = bz1;
                pos[po++] = tx1; pos[po++] = p1.y; pos[po++] = tz1;
                pos[po++] = bx0; pos[po++] = p0.y; pos[po++] = bz0;
                pos[po++] = tx1; pos[po++] = p1.y; pos[po++] = tz1;
                pos[po++] = tx0; pos[po++] = p1.y; pos[po++] = tz0;
            }
        }
        const geo = new THREE.BufferGeometry();
        const AttrCtor = THREE.Float32BufferAttribute || THREE.BufferAttribute;
        if (typeof geo.setAttribute === 'function' && typeof AttrCtor === 'function') {
            geo.setAttribute('position', new AttrCtor(pos, 3));
        }
        if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
        geo.userData = { curvedRingedPalmTrunk: true, segments: segs, tipOffset: pt(1) };
        return geo;
    };

    const pineTrunkGeo = new THREE.CylinderGeometry(0.15, 0.27, 1.55, 6);
    const pineTrunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5335, roughness: 0.9, flatShading: true });
    if (_wmFoliage && _wmFoliage.barkMap) { pineTrunkMat.map = _wmFoliage.barkMap; pineTrunkMat.needsUpdate = true; }
    const pineTrunks = new THREE.InstancedMesh(pineTrunkGeo, pineTrunkMat, pineCoords.length);
    pineTrunks.castShadow = true;

    // Tropical Acacia / Mango spreading broadleaf umbrella crowns (inland) & sculpted coconut palms (shoreline)
    const pineCrownGeo = new THREE.DodecahedronGeometry(1.18, 0);
    const pineCrownMat = new THREE.MeshStandardMaterial({ color: 0x267c44, roughness: 0.8, flatShading: true });
    if (_wmFoliage && _wmFoliage.leafMap) { pineCrownMat.map = _wmFoliage.leafMap; pineCrownMat.needsUpdate = true; }
    const pineCrowns = new THREE.InstancedMesh(pineCrownGeo, pineCrownMat, pineCoords.length);
    pineCrowns.castShadow = true;

    const branchGeo = new THREE.CylinderGeometry(0.055, 0.11, 1.15, 5);
    const pineBranches = new THREE.InstancedMesh(branchGeo, pineTrunkMat, pineCoords.length * 3);
    const upperCrownGeo = new THREE.DodecahedronGeometry(0.86, 0);
    const pineUpperCrowns = new THREE.InstancedMesh(upperCrownGeo, pineCrownMat, pineCoords.length);

    // v216 Sculpted Arching Coconut Palms (ZERO rectangular BoxGeometry fronds!):
    // 2-tier 7-frond sculpted arching blades, curved ringed trunks, plump bright-green coconuts & root grass tufts
    const palmIndices = [];
    pineCoords.forEach(([px, pz], idx) => {
        if (Math.hypot(px, pz) >= 15.6 || idx >= mainIslandTreeCount) palmIndices.push(idx);
    });
    const palmFrondGeo = (_wmPbr && typeof _wmPbr.createSculptedPalmFrondGeometry === 'function')
        ? _wmPbr.createSculptedPalmFrondGeometry(THREE, { segments: 7, length: 2.55, width: 0.84, archRise: 0.56, tipDroop: 0.82, vFold: 0.15 })
        : _fallbackSculptedFrondGeo(2.55, 0.84, 0.56, 0.82);
    const palmFrondTex = (_wmPbr && typeof _wmPbr.createPalmFrondTextureMap === 'function')
        ? _wmPbr.createPalmFrondTextureMap(THREE, { ecoGraphics: Boolean(ecoGraphics) })
        : null;
    const palmFrondMat = new THREE.MeshStandardMaterial({
        color: palmFrondTex ? 0xFFFFFF : 0x34D399,
        map: palmFrondTex || undefined,
        alphaTest: palmFrondTex ? 0.42 : 0,
        roughness: 0.68,
        metalness: 0.02,
        side: THREE.DoubleSide
    });
    const palmFrondsInst = new THREE.InstancedMesh(palmFrondGeo, palmFrondMat, Math.max(1, palmIndices.length * 7));
    palmFrondsInst.userData.hasSculptedPalmFronds = true;

    const coconutGeo = new THREE.SphereGeometry(0.16, 7, 5);
    const coconutMat = new THREE.MeshStandardMaterial({ color: 0x65A30D, roughness: 0.6, metalness: 0.04 });
    const palmCoconutsInst = new THREE.InstancedMesh(coconutGeo, coconutMat, Math.max(1, palmIndices.length * 4));

    const palmTrunkRingedGeo = (_wmPbr && typeof _wmPbr.createCurvedRingedPalmTrunkGeometry === 'function')
        ? _wmPbr.createCurvedRingedPalmTrunkGeometry(THREE, { segments: 6, radialSegments: ecoGraphics ? 6 : 7, height: 3.35, lean: 0.74, baseRadius: 0.26, topRadius: 0.12 })
        : _fallbackCurvedTrunkGeo(3.35, 0.74);
    const palmTrunkRingedMat = new THREE.MeshStandardMaterial({
        color: palmTrunkRingedGeo.attributes && palmTrunkRingedGeo.attributes.color ? 0xFFFFFF : 0x9C6B3E,
        vertexColors: Boolean(palmTrunkRingedGeo.attributes && palmTrunkRingedGeo.attributes.color),
        roughness: 0.88,
        metalness: 0.02
    });
    const palmUpperTrunksInst = new THREE.InstancedMesh(palmTrunkRingedGeo, palmTrunkRingedMat, Math.max(1, palmIndices.length));
    palmUpperTrunksInst.castShadow = true;

    const palmGrassGeo = new THREE.ConeGeometry(0.11, 0.56, 4);
    const palmGrassMat = new THREE.MeshStandardMaterial({ color: 0x65A30D, roughness: 0.82, flatShading: true });
    const palmRootGrassInst = new THREE.InstancedMesh(palmGrassGeo, palmGrassMat, Math.max(1, palmIndices.length * 4));

    const trunkTipOffset = (palmTrunkRingedGeo.userData && palmTrunkRingedGeo.userData.tipOffset) || { x: 0.74, y: 3.35, z: 0 };

    let bIdx = 0;
    let fIdx = 0;
    let cIdx = 0;
    let pSlot = 0;
    let gSlot = 0;
    pineCoords.forEach(([px, pz, sc], idx) => {
        const distFromCenter = Math.hypot(px, pz);
        const isCoconutPalm = distFromCenter >= 15.6 || idx >= mainIslandTreeCount;

        if (isCoconutPalm) {
            const leanAng = Math.atan2(pz, px) + Math.sin(idx * 1.7) * 0.42;
            const cosL = Math.cos(leanAng);
            const sinL = Math.sin(leanAng);

            // Tuck legacy pineTrunks slot down as a root collar beneath the curved ringed palm trunk
            dummy.position.set(px, 0.46, pz);
            dummy.rotation.set(0, leanAng, 0);
            dummy.scale.set(sc * 0.45, sc * 0.14, sc * 0.45);
            dummy.updateMatrix();
            pineTrunks.setMatrixAt(idx, dummy.matrix);

            // Curved, gently leaning banded/ringed palm trunk
            dummy.position.set(px, 0.46, pz);
            dummy.rotation.set(0, -leanAng, 0);
            dummy.scale.set(sc, sc, sc);
            dummy.updateMatrix();
            palmUpperTrunksInst.setMatrixAt(pSlot, dummy.matrix);
            pSlot += 1;

            // Compute exact crown apex from curved ringed trunk tipOffset
            const topX = px + (trunkTipOffset.x * cosL - trunkTipOffset.z * sinL) * sc;
            const topY = 0.46 + trunkTipOffset.y * sc;
            const topZ = pz + (trunkTipOffset.x * sinL + trunkTipOffset.z * cosL) * sc;

            // Hide broadleaf spheres on palm slots by scaling to tiny crown core bud
            dummy.position.set(topX, topY + 0.04 * sc, topZ);
            dummy.rotation.set(0, idx * 0.77, 0);
            dummy.scale.set(0.18 * sc, 0.14 * sc, 0.18 * sc);
            dummy.updateMatrix();
            pineCrowns.setMatrixAt(idx, dummy.matrix);
            pineUpperCrowns.setMatrixAt(idx, dummy.matrix);

            // Use branch slots for tucked palm crown ribs
            for (let bi = 0; bi < 3; bi += 1) {
                const ang = (bi / 3) * Math.PI * 2 + leanAng;
                dummy.position.set(topX + Math.cos(ang) * 0.16 * sc, topY + 0.02 * sc, topZ + Math.sin(ang) * 0.16 * sc);
                dummy.rotation.set(Math.sin(ang) * 0.85, ang, -Math.cos(ang) * 0.85);
                dummy.scale.set(sc * 0.35, sc * 0.3, sc * 0.35);
                dummy.updateMatrix();
                pineBranches.setMatrixAt(bIdx, dummy.matrix);
                bIdx += 1;
            }

            // Lush 2-tier 7-frond sculpted arching crown radiating smoothly from crown apex
            for (let fi = 0; fi < 7; fi += 1) {
                const isUpper = fi < 3;
                const fang = isUpper
                    ? ((fi / 3) * Math.PI * 2 + idx * 0.41)
                    : (((fi - 3) / 4) * Math.PI * 2 + idx * 0.41 + 0.39);
                dummy.position.set(topX, topY + (isUpper ? 0.12 : 0.0) * sc, topZ);
                dummy.rotation.set(isUpper ? -0.18 : 0.06, fang, 0);
                const fScale = isUpper ? sc * 0.92 : sc * 1.06;
                dummy.scale.set(fScale, fScale, fScale);
                dummy.updateMatrix();
                palmFrondsInst.setMatrixAt(fIdx, dummy.matrix);
                fIdx += 1;
            }

            // 4 plump bright-green elongated coconuts tucked snugly under the fronds
            for (let ci = 0; ci < 4; ci += 1) {
                const cang = (ci / 4) * Math.PI * 2 + idx * 0.9;
                dummy.position.set(topX + Math.cos(cang) * 0.2 * sc, topY - (0.16 + (ci % 2) * 0.05) * sc, topZ + Math.sin(cang) * 0.2 * sc);
                dummy.rotation.set(0, cang, 0);
                dummy.scale.set(sc * 0.9, sc * 1.24, sc * 0.9);
                dummy.updateMatrix();
                palmCoconutsInst.setMatrixAt(cIdx, dummy.matrix);
                cIdx += 1;
            }

            // 4 pointed green grass-blade tufts ringing the trunk base
            for (let gi = 0; gi < 4; gi += 1) {
                const gang = (gi / 4) * Math.PI * 2 + idx * 0.53;
                dummy.position.set(px + Math.cos(gang) * 0.34 * sc, 0.66, pz + Math.sin(gang) * 0.34 * sc);
                dummy.rotation.set(Math.sin(gang) * 0.42, gang, -Math.cos(gang) * 0.42);
                dummy.scale.set(sc, sc * (0.85 + (gi % 2) * 0.28), sc * 0.55);
                dummy.updateMatrix();
                palmRootGrassInst.setMatrixAt(gSlot, dummy.matrix);
                gSlot += 1;
            }
        } else {
            // Tropical Acacia / Mango broadleaf canopy shade tree
            dummy.position.set(px, 0.48 + 0.72 * sc, pz);
            dummy.rotation.set(0, idx * 0.77, 0);
            dummy.scale.set(sc * 1.05, sc * 1.05, sc * 1.05);
            dummy.updateMatrix();
            pineTrunks.setMatrixAt(idx, dummy.matrix);

            for (let bi = 0; bi < 3; bi += 1) {
                const ang = (bi / 3) * Math.PI * 2 + idx * 0.61;
                dummy.position.set(px + Math.cos(ang) * 0.42 * sc, 0.48 + (1.28 + bi * 0.16) * sc, pz + Math.sin(ang) * 0.42 * sc);
                dummy.rotation.set(Math.sin(ang) * 0.78, ang, -Math.cos(ang) * 0.78);
                dummy.scale.set(sc, sc, sc);
                dummy.updateMatrix();
                pineBranches.setMatrixAt(bIdx, dummy.matrix);
                bIdx += 1;
            }

            dummy.position.set(px, 0.48 + 2.08 * sc, pz);
            dummy.rotation.set(0, idx * 0.77, 0);
            dummy.scale.set(sc * 1.26, sc * 0.66, sc * 1.26);
            dummy.updateMatrix();
            pineCrowns.setMatrixAt(idx, dummy.matrix);

            dummy.position.set(px + 0.18 * sc, 0.48 + 2.66 * sc, pz - 0.14 * sc);
            dummy.rotation.set(0, idx * 0.77 + 0.5, 0);
            dummy.scale.set(sc * 1.18, sc * 0.62, sc * 1.18);
            dummy.updateMatrix();
            pineUpperCrowns.setMatrixAt(idx, dummy.matrix);
        }
    });
    pineTrunks.instanceMatrix.needsUpdate = true;
    pineCrowns.instanceMatrix.needsUpdate = true;
    pineBranches.instanceMatrix.needsUpdate = true;
    pineUpperCrowns.instanceMatrix.needsUpdate = true;
    palmUpperTrunksInst.instanceMatrix.needsUpdate = true;
    palmFrondsInst.instanceMatrix.needsUpdate = true;
    palmCoconutsInst.instanceMatrix.needsUpdate = true;
    palmRootGrassInst.instanceMatrix.needsUpdate = true;
    islandGroup.add(pineTrunks, pineBranches, pineCrowns, pineUpperCrowns, palmUpperTrunksInst, palmFrondsInst, palmCoconutsInst, palmRootGrassInst);

    // v215: Filipino Coastal Archipelago Landmarks & Festive Decor (Bamboo Nipa Pavilions, Fiesta Bunting & Capiz Star-Lanterns)
    const filipinoStarLanterns = [];
    const _wmPbrApi = (typeof window !== 'undefined' && window.KoinoniaVisualPBR) ? window.KoinoniaVisualPBR : null;
    if (_wmPbrApi) {
        if (typeof _wmPbrApi.buildBambooNipaPavilion === 'function') {
            try {
                const nipaEast = _wmPbrApi.buildBambooNipaPavilion(THREE, null, {
                    x: 7.8 * S, y: 0.48, z: 4.2 * S, rotationY: -0.75, scale: 0.92
                });
                islandGroup.add(nipaEast);
                if (!ecoGraphics) {
                    const nipaWest = _wmPbrApi.buildBambooNipaPavilion(THREE, null, {
                        x: -7.8 * S, y: 0.48, z: -4.6 * S, rotationY: 0.85, scale: 0.9
                    });
                    islandGroup.add(nipaWest);
                }
            } catch (_e) {}
        }
        if (typeof _wmPbrApi.buildFiestaBuntingLine === 'function') {
            try {
                const buntingSpecs = [
                    { x: 0, y: 0.48, z: -9.4, span: 7.4, postHeight: 3.3, rotationY: 0 },
                    { x: 8.6, y: 0.48, z: -2.8, span: 6.8, postHeight: 3.2, rotationY: 1.25 },
                    { x: -8.6, y: 0.48, z: 2.2, span: 6.8, postHeight: 3.2, rotationY: 1.48 }
                ];
                const bCount = ecoGraphics ? 2 : buntingSpecs.length;
                for (let bi = 0; bi < bCount; bi += 1) {
                    islandGroup.add(_wmPbrApi.buildFiestaBuntingLine(THREE, null, {
                        ...buntingSpecs[bi],
                        graphicsMode: ecoGraphics ? 'eco' : 'standard'
                    }));
                }
            } catch (_e) {}
        }
        if (typeof _wmPbrApi.buildCapizStarLantern === 'function') {
            try {
                const starSpots = [
                    { x: -3.5, y: 0.52, z: -6.2, accentHex: 0x38BDF8 },
                    { x: 3.5, y: 0.52, z: -6.2, accentHex: 0xF43F5E },
                    { x: 5.8, y: 0.52, z: 4.2, accentHex: 0x14B8A6 },
                    { x: -5.8, y: 0.52, z: 4.2, accentHex: 0xF59E0B }
                ];
                const sCount = ecoGraphics ? 2 : starSpots.length;
                for (let si = 0; si < sCount; si += 1) {
                    const star = _wmPbrApi.buildCapizStarLantern(THREE, null, {
                        ...starSpots[si],
                        postHeight: 2.85,
                        starScale: 0.88
                    });
                    islandGroup.add(star.group);
                    filipinoStarLanterns.push(star);
                }
            } catch (_e) {}
        }
    }
    // v212: Friendly Island Dogs near the Campfire Meadow & South Pier
    if (typeof window !== 'undefined' && window.KoinoniaVisualPBR && typeof window.KoinoniaVisualPBR.createFriendlyIslandDogs === 'function') {
        try {
            window.KoinoniaVisualPBR.createFriendlyIslandDogs(THREE, islandGroup, [
                { x: 4.2, y: 0.62, z: 3.4, yaw: -0.9, coatHex: 0xC68642, scale: 0.88 },
                { x: -4.8, y: 0.62, z: 7.2, yaw: 0.7, coatHex: 0xE7C697, scale: 0.86 }
            ]);
        } catch (_e) {}
    }

    // 6. Instanced Grass Tufts (128 tufts across open meadow — strictly outside structures & walkways)
    const grassCount = 128;
    const grassGeo = new THREE.ConeGeometry(0.16, 0.48, 4);
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x6fb35b, roughness: 0.88, flatShading: true });
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    for (let i = 0; i < grassCount; i += 1) {
        let gx = 0;
        let gz = 0;
        let found = false;
        for (let tries = 0; tries < 16; tries += 1) {
            const ang = rand() * Math.PI * 2;
            const dist = 6.4 + rand() * 16.4;
            const cx = Math.cos(ang) * dist;
            const cz = Math.sin(ang) * dist;
            if (!isBlockedByExclusions(cx, cz, -1.6)) {
                gx = cx;
                gz = cz;
                found = true;
                break;
            }
        }
        dummy.position.set(gx, found ? 0.64 : -5.0, gz);
        dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI, (rand() - 0.5) * 0.25);
        const gs = found ? (0.72 + rand() * 0.68) : 0.001;
        dummy.scale.set(gs, gs, gs);
        dummy.updateMatrix();
        grassInst.setMatrixAt(i, dummy.matrix);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    islandGroup.add(grassInst);

    // 7. Instanced Radial Stepping Stones connecting Home to every District (including Torchbearer Town Bridge)
    const stoneEntries = [];
    for (let s = 0; s < spokeTargets.length; s += 1) {
        const [tx, tz] = spokeTargets[s];
        const steps = 7;
        for (let k = 1; k <= steps; k += 1) {
            const frac = 0.28 + (k / (steps + 1)) * 0.70;
            const jitter = (k % 2 === 0 ? 0.28 : -0.28);
            stoneEntries.push({
                x: tx * frac + (tz === 0 ? 0 : jitter * 0.6),
                z: tz * frac + (tx === 0 ? 0 : jitter * 0.6),
                flat: true,
                sc: 0.54 + (k % 3) * 0.06
            });
        }
    }
    // Decorative perimeter boulders (checked against all structure & bridge exclusions)
    const boulderCoords = [
        [-6.5 * S, 4.2 * S], [7.2 * S, -9.8 * S], [14.2 * S, 5.4 * S], [-5.4 * S, -12.8 * S],
        [4.2 * S, 13.6 * S], [-13.5 * S, -5.8 * S], [15.0 * S, -10.2 * S], [-7.5 * S, 13.4 * S]
    ];
    for (let b = 0; b < boulderCoords.length; b += 1) {
        const [bx, bz] = boulderCoords[b];
        if (isBlockedByExclusions(bx, bz, -1.1)) continue;
        stoneEntries.push({
            x: bx,
            z: bz,
            flat: false,
            sc: 0.8 + (b % 3) * 0.14
        });
    }
    const stoneGeo = new THREE.DodecahedronGeometry(0.55, 0);
    const stoneMatOpts = {
        color: cobblestoneMap ? 0xebe4da : 0xc2b8ab,
        roughness: 0.88,
        flatShading: !cobblestoneMap,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
    };
    if (cobblestoneMap) stoneMatOpts.map = cobblestoneMap;
    const stoneMat = new THREE.MeshStandardMaterial(stoneMatOpts);
    const stoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneEntries.length);
    stoneEntries.forEach((st, idx) => {
        dummy.position.set(st.x, st.flat ? 0.545 : 0.68, st.z);
        dummy.rotation.set(0.08 * idx, idx * 1.1, 0);
        dummy.scale.set(st.sc, st.flat ? st.sc * 0.24 : st.sc * 0.62, st.sc);
        dummy.updateMatrix();
        stoneInst.setMatrixAt(idx, dummy.matrix);
    });
    stoneInst.instanceMatrix.needsUpdate = true;
    stoneInst.receiveShadow = true;
    islandGroup.add(stoneInst);

    // 7b. v238 Curbed Stone-Flagged Radial Walkway Edging (InstancedMesh flanking each spoke path)
    const curbEdgeEntries = [];
    for (let s = 0; s < spokeTargets.length; s += 1) {
        const [tx, tz] = spokeTargets[s];
        const spokeLen = Math.hypot(tx, tz) || 1;
        const dirX = tx / spokeLen;
        const dirZ = tz / spokeLen;
        const perpX = -dirZ;
        const perpZ = dirX;
        const yaw = Math.atan2(dirX, dirZ);
        const segs = ecoGraphics ? 5 : 7;
        for (let k = 1; k <= segs; k += 1) {
            const dist = 6.2 + ((k - 0.5) / segs) * Math.max(2.5, spokeLen - 7.8);
            const cx = dirX * dist;
            const cz = dirZ * dist;
            curbEdgeEntries.push(
                { x: cx + perpX * 0.96, z: cz + perpZ * 0.96, yaw },
                { x: cx - perpX * 0.96, z: cz - perpZ * 0.96, yaw }
            );
        }
    }
    const curbEdgeGeo = new THREE.BoxGeometry(0.24, 0.14, 0.86);
    const curbEdgeMat = new THREE.MeshStandardMaterial({
        color: 0xDFCFAF,
        roughness: 0.82,
        flatShading: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
    });
    const curbedWalkwaysInst = new THREE.InstancedMesh(curbEdgeGeo, curbEdgeMat, Math.max(1, curbEdgeEntries.length));
    curbedWalkwaysInst.name = 'CurbedWalkwayEdging';
    curbedWalkwaysInst.receiveShadow = true;
    curbedWalkwaysInst.castShadow = !ecoGraphics;
    for (let ci = 0; ci < curbEdgeEntries.length; ci += 1) {
        const ce = curbEdgeEntries[ci];
        dummy.position.set(ce.x, 0.565, ce.z);
        dummy.rotation.set(0, ce.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        curbedWalkwaysInst.setMatrixAt(ci, dummy.matrix);
    }
    curbedWalkwaysInst.instanceMatrix.needsUpdate = true;
    islandGroup.add(curbedWalkwaysInst);

    // 7c. v238 InstancedMesh Miniature Coastal Plaza Street Lamps & Potted Colorful Flower Planters
    const plazaLampsGroup = new THREE.Group();
    plazaLampsGroup.name = 'CoastalPlazaStreetLamps';
    const lampAngles = [-1.18, -0.35, 0.52, 1.38, 2.25, -2.18];
    const lampCount = lampAngles.length;
    const lampPostGeo = new THREE.CylinderGeometry(0.055, 0.092, 2.32, 6);
    const lampPostMat = new THREE.MeshStandardMaterial({
        color: 0x2F3B4C,
        roughness: 0.55,
        metalness: 0.42
    });
    const plazaLampPostsInst = new THREE.InstancedMesh(lampPostGeo, lampPostMat, lampCount);
    plazaLampPostsInst.name = 'PlazaStreetLampPosts';
    plazaLampPostsInst.castShadow = !ecoGraphics;
    plazaLampPostsInst.receiveShadow = true;

    const lampCapGeo = new THREE.ConeGeometry(0.24, 0.22, 6);
    const plazaLampCapsInst = new THREE.InstancedMesh(lampCapGeo, lampPostMat, lampCount);
    plazaLampCapsInst.name = 'PlazaStreetLampCaps';

    const lampGlobeGeo = new THREE.OctahedronGeometry(0.165, 0);
    const initialWarmLamp = Boolean(isRestMode || timePhase === 'night' || timePhase === 'sunset');
    const plazaLampMat = new THREE.MeshStandardMaterial({
        color: 0xFFF7D6,
        emissive: 0xFBBF24,
        emissiveIntensity: isRestMode ? 2.35 : (timePhase === 'sunset' ? 1.95 : 1.05),
        roughness: 0.2
    });
    const plazaLampGlobesInst = new THREE.InstancedMesh(lampGlobeGeo, plazaLampMat, lampCount);
    plazaLampGlobesInst.name = 'PlazaStreetLampGlobes';

    for (let li = 0; li < lampCount; li += 1) {
        const ang = lampAngles[li];
        const lx = Math.cos(ang) * 5.96;
        const lz = Math.sin(ang) * 5.96;

        dummy.position.set(lx, 1.88, lz);
        dummy.rotation.set(0, ang, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        plazaLampPostsInst.setMatrixAt(li, dummy.matrix);

        dummy.position.set(lx, 3.24, lz);
        dummy.rotation.set(0, ang, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        plazaLampCapsInst.setMatrixAt(li, dummy.matrix);

        dummy.position.set(lx, 3.02, lz);
        dummy.rotation.set(0, ang + 0.4, 0);
        dummy.scale.set(1, 1.18, 1);
        dummy.updateMatrix();
        plazaLampGlobesInst.setMatrixAt(li, dummy.matrix);
    }
    plazaLampPostsInst.instanceMatrix.needsUpdate = true;
    plazaLampCapsInst.instanceMatrix.needsUpdate = true;
    plazaLampGlobesInst.instanceMatrix.needsUpdate = true;
    plazaLampsGroup.add(plazaLampPostsInst, plazaLampCapsInst, plazaLampGlobesInst);
    islandGroup.add(plazaLampsGroup);

    // Potted colorful flower planters tucked beside the plaza curb & main walkway approaches
    const flowerPlantersGroup = new THREE.Group();
    flowerPlantersGroup.name = 'PlazaFlowerPlanters';
    const planterCoords = [
        [Math.cos(-1.02) * 5.95, 0.80, Math.sin(-1.02) * 5.95],
        [Math.cos(-0.20) * 5.95, 0.80, Math.sin(-0.20) * 5.95],
        [Math.cos(0.68) * 5.95, 0.80, Math.sin(0.68) * 5.95],
        [Math.cos(1.55) * 5.95, 0.80, Math.sin(1.55) * 5.95],
        [Math.cos(2.42) * 5.95, 0.80, Math.sin(2.42) * 5.95],
        [Math.cos(-2.02) * 5.95, 0.80, Math.sin(-2.02) * 5.95],
        [-2.05, 0.56, -6.45],
        [2.05, 0.56, -6.45],
        [10.9 * S, 0.56, -9.8 * S],
        [-9.8 * S, 0.56, -7.8 * S]
    ];
    const planterCount = ecoGraphics ? 6 : planterCoords.length;
    const potGeo = new THREE.CylinderGeometry(0.24, 0.17, 0.36, 8);
    const potMat = new THREE.MeshStandardMaterial({ color: 0xC86A42, roughness: 0.82, flatShading: true });
    const planterPotsInst = new THREE.InstancedMesh(potGeo, potMat, planterCount);
    planterPotsInst.name = 'FlowerPlanterPots';
    planterPotsInst.castShadow = !ecoGraphics;
    planterPotsInst.receiveShadow = true;

    const bushGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x2F9E54, roughness: 0.78, flatShading: true });
    const planterFoliageInst = new THREE.InstancedMesh(bushGeo, bushMat, planterCount);
    planterFoliageInst.name = 'FlowerPlanterFoliage';

    const bloomGeo = new THREE.DodecahedronGeometry(0.16, 0);
    const bloomMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.65, flatShading: true });
    const planterBloomsInst = new THREE.InstancedMesh(bloomGeo, bloomMat, planterCount);
    planterBloomsInst.name = 'FlowerPlanterBlooms';

    const bloomColors = [0xFB7185, 0xFBBF24, 0xC084FC, 0x38BDF8, 0xF43F5E, 0xFDE047];
    const planterColorTmp = new THREE.Color();
    for (let pi = 0; pi < planterCount; pi += 1) {
        const [px, py, pz] = planterCoords[pi];
        dummy.position.set(px, py + 0.18, pz);
        dummy.rotation.set(0, pi * 0.7, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        planterPotsInst.setMatrixAt(pi, dummy.matrix);

        dummy.position.set(px, py + 0.44, pz);
        dummy.rotation.set(0, pi * 1.1, 0);
        dummy.scale.set(1.15, 0.78, 1.15);
        dummy.updateMatrix();
        planterFoliageInst.setMatrixAt(pi, dummy.matrix);

        dummy.position.set(px, py + 0.58, pz);
        dummy.rotation.set(0.2, pi * 1.4, 0);
        dummy.scale.set(1.05, 0.72, 1.05);
        dummy.updateMatrix();
        planterBloomsInst.setMatrixAt(pi, dummy.matrix);
        if (typeof planterBloomsInst.setColorAt === 'function') {
            planterColorTmp.setHex(bloomColors[pi % bloomColors.length]);
            planterBloomsInst.setColorAt(pi, planterColorTmp);
        }
    }
    planterPotsInst.instanceMatrix.needsUpdate = true;
    planterFoliageInst.instanceMatrix.needsUpdate = true;
    planterBloomsInst.instanceMatrix.needsUpdate = true;
    if (planterBloomsInst.instanceColor) planterBloomsInst.instanceColor.needsUpdate = true;
    flowerPlantersGroup.add(planterPotsInst, planterFoliageInst, planterBloomsInst);
    islandGroup.add(flowerPlantersGroup);

    // 8. Instanced Pathway Lanterns linking Home & Districts (20 lanterns)
    const lanternSlots = [
        [-1.45, 1.4, -4.6], [1.45, 1.4, -4.6],
        [-1.8, 1.5, -8.8], [1.8, 1.5, -8.8],
        [-2.0, 1.45, -16.8], [2.0, 1.45, -16.8],
        [6.2 * S, 1.45, -2.5 * S], [9.8 * S, 1.5, -3.8 * S],
        [5.8 * S, 1.45, 5.2 * S], [8.6 * S, 1.5, 7.6 * S],
        [-6.2 * S, 1.45, 5.8 * S], [-8.8 * S, 1.5, 8.6 * S],
        [-6.4 * S, 1.45, 0.3 * S], [-10.4 * S, 1.5, 0.4 * S],
        [-6.4 * S, 1.45, -5.2 * S], [-9.4 * S, 1.5, -7.6 * S],
        [10.2 * S, 1.5, -9.6 * S], [14.0 * S, 1.55, -12.2 * S],
        [0.0, 1.6, 5.2], [4.4 * S, 1.45, -6.2 * S]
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

    // 9. Warm Hearth-Clustered Embers Particle System (keeps camera foreground clean)
    const emberCount = 46;
    const emberPositions = new Float32Array(emberCount * 3);
    const emberMeta = [];
    for (let i = 0; i < emberCount; i += 1) {
        const ang = rand() * Math.PI * 2;
        const rad = 0.8 + rand() * 4.4;
        const y = 0.72 + rand() * 3.2;
        emberPositions[i * 3] = Math.cos(ang) * rad;
        emberPositions[i * 3 + 1] = y;
        emberPositions[i * 3 + 2] = Math.sin(ang) * rad;
        emberMeta.push({
            angle: ang,
            radius: rad,
            baseY: y,
            speed: 0.08 + rand() * 0.16,
            bobPhase: rand() * Math.PI * 2
        });
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
    const emberTex = createSoftEmberTexture(THREE);
    const emberMatOptions = {
        color: 0xfdba74,
        size: emberTex ? 0.18 : 0.13,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    };
    if (emberTex) emberMatOptions.map = emberTex;
    const emberMat = new THREE.PointsMaterial(emberMatOptions);
    const emberPoints = new THREE.Points(emberGeo, emberMat);
    islandGroup.add(emberPoints);

    // 10. Dynamic Mount Groups (Landmarks, Lushness Meadow & v227 TorchLabs Sandboxed .glb Overrides)
    const lushnessMountGroup = new THREE.Group();
    const landmarkMountGroup = new THREE.Group();
    const torchLabsMountGroup = new THREE.Group();
    torchLabsMountGroup.name = 'TorchLabsGlbMountGroup';
    islandGroup.add(lushnessMountGroup, landmarkMountGroup, torchLabsMountGroup);

    // 11. v225/v236 Storybook Atmosphere & Trim (coastal cliff skirt, beach rim, plaza catenary string lights,
    //     soft radial contact shadow discs, animated waterfall cascade, bobbing harbor sailboat, outer palm islets
    //     & Eco/Rest-aware sunlit additive sunbeam cones over the Burning Bush & Avatar Showcase pedestal)
    let storybookTrim = null;
    if (_visualPbr && typeof _visualPbr.applyStorybookIslandAtmosphereAndTrim === 'function') {
        try {
            storybookTrim = _visualPbr.applyStorybookIslandAtmosphereAndTrim(THREE, islandGroup, {
                preset: 'main_island',
                graphicsMode: ecoGraphics ? 'eco' : 'standard',
                isRestMode: Boolean(isRestMode),
                timePhase: timePhase || (isRestMode ? 'night' : 'day'),
                includeSunbeams: true,
                islandRadius: 24.35,
                baseY: -0.14,
                centerY: 0.85,
                stringLightRadius: 6.15,
                waterfallPos: { x: 10.3, y: 0.44, z: 22.4, yaw: 0.42, height: 4.9, width: 1.85 },
                sailboatPos: { x: -24.8, y: -0.35, z: 20.5, rotY: 0.65, scale: 1.05 },
                seed: 225001
            });
        } catch (_err) {
            storybookTrim = null;
        }
    }

    const torchLabsAssets = {
        mountGroup: torchLabsMountGroup,
        activeSlots: new Map(),
        disposed: false,
        dispose() {
            this.disposed = true;
            for (const entry of this.activeSlots.values()) {
                if (entry && Array.isArray(entry.hiddenChildren)) {
                    for (let i = 0; i < entry.hiddenChildren.length; i += 1) {
                        entry.hiddenChildren[i].visible = true;
                    }
                }
                if (entry && entry.handle && typeof entry.handle.dispose === 'function') {
                    try { entry.handle.dispose(); } catch (_e) {}
                }
            }
            this.activeSlots.clear();
            disposeObjectTree(this.mountGroup);
        }
    };

    let plazaLampBaseGlow = initialWarmLamp ? (isRestMode ? 2.35 : 1.95) : 1.05;
    let studioCameraActive = false;

    const worldCtx = {
        scene,
        islandGroup,
        waterPlane,
        waterRings,
        waterfall,
        storybookMaps,
        storybookTrim,
        plazaCurbGroup,
        plazaDisc,
        plazaCurbRing,
        curbedWalkwaysInst,
        plazaLampsGroup,
        plazaLampPostsInst,
        plazaLampGlobesInst,
        plazaLampMat,
        flowerPlantersGroup,
        planterPotsInst,
        planterBloomsInst,
        getPlazaLampBaseGlow() { return plazaLampBaseGlow; },
        isStudioCameraActive() { return studioCameraActive; },
        setStudioCameraActive(active) {
            studioCameraActive = Boolean(active);
            if (plazaLampsGroup) {
                plazaLampsGroup.visible = !studioCameraActive;
            }
            return studioCameraActive;
        },
        setTimeOfDay({ isRestMode: nextRest, timePhase: nextPhase } = {}) {
            const rest = Boolean(nextRest);
            const phase = String(nextPhase || (rest ? 'night' : 'day')).toLowerCase();
            plazaLampBaseGlow = rest ? 2.35 : (phase === 'sunset' ? 1.95 : 1.05);
            if (plazaLampMat) {
                plazaLampMat.emissiveIntensity = plazaLampBaseGlow;
            }
        },
        torchLabsAssets,
        torchbearerTownGroup,
        torchbearerBridge,
        placementAudit,
        pineCrowns,
        pineCoords,
        palmFrondsInst,
        palmCoconutsInst,
        palmUpperTrunksInst,
        palmRootGrassInst,
        filipinoStarLanterns,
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
            if (this.torchLabsAssets && typeof this.torchLabsAssets.dispose === 'function') {
                try { this.torchLabsAssets.dispose(); } catch (_e) {}
            }
            if (this.storybookTrim && typeof this.storybookTrim.dispose === 'function') {
                try { this.storybookTrim.dispose(); } catch (_e) {}
                this.storybookTrim = null;
            }
            if (this.storybookMaps && typeof this.storybookMaps.dispose === 'function') {
                try { this.storybookMaps.dispose(); } catch (_e) {}
                this.storybookMaps = null;
            }
            if (surfacePbr && typeof surfacePbr.dispose === 'function') {
                try { surfacePbr.dispose(); } catch (_e) {}
            }
            for (let si = 0; si < filipinoStarLanterns.length; si += 1) {
                if (filipinoStarLanterns[si] && typeof filipinoStarLanterns[si].dispose === 'function') {
                    try { filipinoStarLanterns[si].dispose(); } catch (_e) {}
                }
            }
            filipinoStarLanterns.length = 0;
            disposeObjectTree(this.lushnessMountGroup);
            disposeObjectTree(this.landmarkMountGroup);
            disposeObjectTree(this.torchbearerTownGroup);
            disposeObjectTree(this.torchbearerBridge);
            this.interactables = [];
            this.landmarkGroupsBySlug.clear();
            this.selectionRingsBySlug.clear();
        }
    };

    return worldCtx;
}

const TORCHLABS_SLOT_DISTRICT_FALLBACK = Object.freeze({
    harbor_chapel: 'ministry_harbor',
    coastal_lighthouse: 'outreach_lighthouse',
    nipa_cottage: 'youth_hangout_cove',
    sports_pavilion: 'sports-fest-grounds',
    campfire_hearth: 'home_sanctuary',
    harbor_sailboat: 'alpha_youth_pier',
    welcome_arch: 'saturday_gig_plaza'
});

/**
 * v227 — Optional, non-blocking TorchLabs .glb Landmark Override Hook for Main Island.
 * Checks /models/torchlabs/manifest.json ONLY when online & non-eco (or explicit opts),
 * swaps any enabled validated .glb slot cleanly while preserving v225 Storybook procedural
 * landmarks for all disabled/missing/invalid slots, and tracks GPU disposal inside worldCtx.
 */
export function mountTorchLabsGlbOverrides(worldCtx, {
    manifestUrl = '/models/torchlabs/manifest.json',
    manifest = null,
    graphicsMode = 'standard',
    allowInEco = false,
    fetchFn = null,
    loadLandmarkFn = null,
    onFallback = null
} = {}) {
    return (async () => {
        const summary = { ok: true, mounted: [], fallbacks: [] };
        if (!worldCtx || !worldCtx.torchLabsAssets || worldCtx.torchLabsAssets.disposed) {
            return summary;
        }
        const loaderFn = typeof loadLandmarkFn === 'function'
            ? loadLandmarkFn
            : ((typeof window !== 'undefined' && window.KoinoniaGlbLoader && typeof window.KoinoniaGlbLoader.loadTorchLabsLandmark === 'function')
                ? window.KoinoniaGlbLoader.loadTorchLabsLandmark
                : null);
        if (typeof loaderFn !== 'function') {
            return summary;
        }

        const mode = String(graphicsMode || 'standard').toLowerCase();
        if (mode === 'eco' && !allowInEco) {
            return summary;
        }

        const activeFetch = typeof fetchFn === 'function'
            ? fetchFn
            : (typeof globalThis !== 'undefined' && typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);

        if (!manifest) {
            if (!activeFetch) return summary;
            if (typeof navigator !== 'undefined' && navigator && navigator.onLine === false) {
                return summary;
            }
            try {
                const res = await activeFetch(manifestUrl, { credentials: 'same-origin', cache: 'no-cache' });
                if (!res || !res.ok) return summary;
                manifest = await res.json();
            } catch (_err) {
                return summary;
            }
        }

        if (!manifest || !Array.isArray(manifest.slots) || worldCtx.torchLabsAssets.disposed) {
            return summary;
        }

        const enabledSlots = manifest.slots.filter((s) => s && s.enabled === true && typeof s.file === 'string' && s.file.trim().length > 0);
        if (enabledSlots.length === 0) {
            return summary;
        }

        for (let i = 0; i < enabledSlots.length; i += 1) {
            if (worldCtx.torchLabsAssets.disposed) break;
            const slot = enabledSlots[i];
            const districtSlug = String(slot.districtSlug || TORCHLABS_SLOT_DISTRICT_FALLBACK[slot.slug] || '').trim();
            const existingGroup = districtSlug && worldCtx.landmarkGroupsBySlug
                ? worldCtx.landmarkGroupsBySlug.get(districtSlug) || null
                : null;

            const loaded = await loaderFn(THREE, {
                slotSlug: slot.slug,
                manifestUrl,
                manifest,
                graphicsMode: mode,
                allowInEco,
                fetchFn: activeFetch,
                fallbackBuilder: () => existingGroup,
                onFallback
            });

            if (worldCtx.torchLabsAssets.disposed) {
                if (loaded && loaded.source === 'glb' && typeof loaded.dispose === 'function') {
                    try { loaded.dispose(); } catch (_e) {}
                }
                break;
            }

            if (loaded && loaded.source === 'glb' && loaded.group) {
                const prev = worldCtx.torchLabsAssets.activeSlots.get(slot.slug);
                if (prev && prev.handle && typeof prev.handle.dispose === 'function') {
                    try { prev.handle.dispose(); } catch (_e) {}
                }

                const hiddenChildren = [];
                if (existingGroup && Array.isArray(existingGroup.children)) {
                    for (let c = 0; c < existingGroup.children.length; c += 1) {
                        const child = existingGroup.children[c];
                        const keepVisible = Boolean(
                            (child && child.isSprite) ||
                            (child && child.userData && (child.userData.isSelectionRing || child.userData.isSignSprite))
                        );
                        if (!keepVisible && child && child.visible !== false) {
                            child.visible = false;
                            hiddenChildren.push(child);
                        }
                    }
                    existingGroup.add(loaded.group);
                } else {
                    worldCtx.torchLabsAssets.mountGroup.add(loaded.group);
                }

                worldCtx.torchLabsAssets.activeSlots.set(slot.slug, {
                    slotSlug: slot.slug,
                    districtSlug,
                    file: loaded.file,
                    handle: loaded,
                    hiddenChildren
                });
                summary.mounted.push(slot.slug);
            } else {
                summary.fallbacks.push({
                    slotSlug: slot.slug,
                    reason: loaded ? loaded.fallbackReason : 'fallback'
                });
            }
        }

        return summary;
    })();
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
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1
        })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    ring.receiveShadow = false;
    parentGroup.add(ring);
    return ring;
}

function buildHomeMilestoneLandmark(place, mirrorData, treeStage, animBag) {
    const group = new THREE.Group();
    const gj = (mirrorData && mirrorData.growthJourney) || {};
    const phaseNum = Math.max(1, Math.min(7, Number(gj.phaseNumber) || 1));

    // Floating 7-Phase Growth Milestone Crown orbiting high above the Burning Bush canopy
    const crownGroup = new THREE.Group();
    const crownY = 4.65 + Math.min(7, Number(treeStage) || 1) * 0.34;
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

    // Subtle tappable Burning Bush hearth collider (kept inside the 12-seat ring so benches pick cleanly!)
    const tapRing = addInvisibleHitCollider(group, 2.25, 4.4);
    tapRing.position.y = 2.4;

    const sign = createLandmarkSignSprite(place.icon, getLandmarkSignLabel(place), place.accentColor, place.status);
    sign.position.set(0, crownY + 2.25, 0);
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
    const sign = createLandmarkSignSprite(place.icon, getLandmarkSignLabel(place), place.accentColor, place.status);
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

    // Soft Golden Skybeams framing the Amphitheater without washing out the sky or label
    const skybeamGroup = new THREE.Group();
    const beamOpacity = isUnlocked ? 0.13 : 0.05;
    const beamHeight = isUnlocked ? 7.6 : 3.6;
    const mainBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 1.12, beamHeight, 14, 1, true),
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
    mainBeam.renderOrder = 1;
    skybeamGroup.add(mainBeam);

    if (isUnlocked) {
        const outerBeam = new THREE.Mesh(
            new THREE.CylinderGeometry(0.75, 1.65, 6.2, 14, 1, true),
            new THREE.MeshBasicMaterial({
                color: 0xf59e0b,
                transparent: true,
                opacity: 0.065,
                side: THREE.DoubleSide,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            })
        );
        outerBeam.position.y = 3.45;
        outerBeam.renderOrder = 1;
        skybeamGroup.add(outerBeam);

        const skyLight = new THREE.PointLight(0xfde68a, 1.15, 9);
        skyLight.position.y = 3.0;
        skybeamGroup.add(skyLight);
    }

    const halo = new THREE.Mesh(
        new THREE.TorusGeometry(1.35, 0.055, 8, 28),
        new THREE.MeshBasicMaterial({
            color: 0xfef08a,
            transparent: true,
            opacity: isUnlocked ? 0.56 : 0.26,
            depthWrite: false
        })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 2.4;
    skybeamGroup.add(halo);

    group.add(skybeamGroup);
    animBag.alphaDayBeams = skybeamGroup;
    animBag.alphaDayHalo = halo;

    addInvisibleHitCollider(group, 3.3, 4.8);
    const sign = createLandmarkSignSprite(place.icon, getLandmarkSignLabel(place), place.accentColor, place.status);
    sign.position.set(0, 4.65, 0);
    group.add(sign);
    return group;
}

function buildSaturdayGigPlazaLandmark(place, mirrorData, animBag, hasUpcomingLiveEvent = false) {
    const group = new THREE.Group();
    const att = (mirrorData && mirrorData.attendance) || {};
    const lushTier = Math.max(1, Math.min(5, Number(att.lushnessTier) || 1));
    const earlyBird = Boolean(att.earlyBirdSeal);
    const isLiveStage = String(place && place.slug || '') === 'torchbearers-live-stage';
    const liveEventGlow = Boolean(hasUpcomingLiveEvent) || Boolean(place.upcomingEvent);
    const preRegGlow = Boolean(place.upcomingEvent && place.upcomingEvent.isPreRegistered) || earlyBird || (isLiveStage && liveEventGlow);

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

    // v191 — Pulsing warm golden festival stage beams on Torchbearers Live Stage when upcoming event exists
    if (isLiveStage && liveEventGlow && animBag) {
        const beamMat = new THREE.MeshBasicMaterial({
            color: 0xfde047,
            transparent: true,
            opacity: 0.22,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const beamGeo = new THREE.CylinderGeometry(0.24, 0.92, 6.4, 10, 1, true);
        const beamL = new THREE.Mesh(beamGeo, beamMat);
        beamL.position.set(-1.35, 3.6, -1.35);
        beamL.rotation.z = -0.18;
        const beamR = new THREE.Mesh(beamGeo, beamMat);
        beamR.position.set(1.35, 3.6, -1.35);
        beamR.rotation.z = 0.18;
        group.add(beamL, beamR);
        animBag.liveStageBeamMat = beamMat;
        animBag.liveStageLampMat = lampMat;
    }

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
    const sign = createLandmarkSignSprite(place.icon, getLandmarkSignLabel(place), place.accentColor, place.status);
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
    const sign = createLandmarkSignSprite(place.icon, getLandmarkSignLabel(place), place.accentColor, place.status);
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
    const sign = createLandmarkSignSprite(place.icon, getLandmarkSignLabel(place), place.accentColor, place.status);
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
    const sign = createLandmarkSignSprite(place.icon, getLandmarkSignLabel(place), place.accentColor, place.status);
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
    const sign = createLandmarkSignSprite(place.icon, getLandmarkSignLabel(place), place.accentColor, place.status);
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
    const sign = createLandmarkSignSprite(place.icon, getLandmarkSignLabel(place), place.accentColor, place.status);
    sign.position.set(0, 5.05, 0);
    group.add(sign);
    return group;
}

// ============================================================================
// v171 — Sports Fest Grounds (Low-Poly Outdoor Basketball Court & Pavilion)
// ============================================================================
export function buildSportsFestGroundsLandmark(place, _mirrorData, animBag) {
    const group = new THREE.Group();
    const hasSyncedEvent = Boolean(place && (place.sportsEventSynced || place.upcomingEvent));

    // 1. Raised Outdoor Painted Half-Court Slab (crisp terracotta + sandstone border)
    const borderSlab = new THREE.Mesh(
        new THREE.BoxGeometry(4.45, 0.2, 3.55),
        new THREE.MeshStandardMaterial({ color: 0xe7ddd1, roughness: 0.88, flatShading: true })
    );
    borderSlab.position.y = 0.1;
    borderSlab.receiveShadow = true;
    group.add(borderSlab);

    const courtFloor = new THREE.Mesh(
        new THREE.BoxGeometry(3.96, 0.05, 3.08),
        new THREE.MeshStandardMaterial({ color: 0xc2592c, roughness: 0.78, flatShading: true })
    );
    courtFloor.position.y = 0.21;
    courtFloor.receiveShadow = true;
    group.add(courtFloor);

    // Painted Key / Free-Throw Lane
    const keyPaint = new THREE.Mesh(
        new THREE.BoxGeometry(1.32, 0.02, 1.48),
        new THREE.MeshStandardMaterial({
            color: hasSyncedEvent ? 0xea580c : 0x0f766e,
            emissive: hasSyncedEvent ? 0x9a3412 : 0x000000,
            emissiveIntensity: hasSyncedEvent ? 0.22 : 0,
            roughness: 0.72
        })
    );
    keyPaint.position.set(0, 0.245, 0.68);
    group.add(keyPaint);

    // Crisp White Court Boundary Lines & Free-Throw Arc
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xfff7ed });
    const topLine = new THREE.Mesh(new THREE.BoxGeometry(3.72, 0.015, 0.06), lineMat);
    topLine.position.set(0, 0.252, -1.36);
    const botLine = new THREE.Mesh(new THREE.BoxGeometry(3.72, 0.015, 0.06), lineMat);
    botLine.position.set(0, 0.252, 1.36);
    const leftLine = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.015, 2.78), lineMat);
    leftLine.position.set(-1.83, 0.252, 0);
    const rightLine = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.015, 2.78), lineMat);
    rightLine.position.set(1.83, 0.252, 0);
    const ftLine = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.015, 0.055), lineMat);
    ftLine.position.set(0, 0.256, -0.04);
    const arcRing = new THREE.Mesh(
        new THREE.RingGeometry(1.18, 1.24, 24, 1, 0, Math.PI),
        new THREE.MeshBasicMaterial({ color: 0xfff7ed, side: THREE.DoubleSide })
    );
    arcRing.rotation.x = -Math.PI / 2;
    arcRing.position.set(0, 0.255, 0.92);
    group.add(topLine, botLine, leftLine, rightLine, ftLine, arcRing);

    // 2. Basketball Hoop Stanchion, Backboard, Rim & Net (positioned at far south baseline facing plaza)
    const stanchionMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.58, metalness: 0.35, flatShading: true });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.12, 2.7, 7), stanchionMat);
    post.position.set(0, 1.48, 1.56);
    post.castShadow = true;
    group.add(post);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.56), stanchionMat);
    arm.position.set(0, 2.58, 1.32);
    group.add(arm);

    const backboard = new THREE.Mesh(
        new THREE.BoxGeometry(1.26, 0.84, 0.07),
        new THREE.MeshStandardMaterial({ color: 0xfafaf9, roughness: 0.35 })
    );
    backboard.position.set(0, 2.66, 1.04);
    backboard.castShadow = true;
    group.add(backboard);

    const shooterSquare = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.32, 0.085),
        new THREE.MeshBasicMaterial({ color: 0xea580c })
    );
    shooterSquare.position.set(0, 2.54, 1.03);
    group.add(shooterSquare);

    const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.032, 7, 16),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xc2410c, emissiveIntensity: 0.3, roughness: 0.35 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 2.38, 0.78);
    group.add(rim);

    const net = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.14, 0.36, 10, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85, side: THREE.DoubleSide })
    );
    net.position.set(0, 2.19, 0.78);
    group.add(net);

    // Low-poly basketball resting cleanly on the free-throw line
    const ball = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.17, 1),
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.62, flatShading: true })
    );
    ball.position.set(0.55, 0.4, -0.35);
    ball.castShadow = true;
    group.add(ball);

    // 3. Pavilion Corner Posts & Pennant Strings (InstancedMesh — warmly lit when Portal Sports Fest synced!)
    const cornerPostMat = new THREE.MeshStandardMaterial({ color: 0x785038, roughness: 0.86, flatShading: true });
    const lanternMat = new THREE.MeshStandardMaterial({
        color: hasSyncedEvent ? 0xfef3c7 : 0xe7e5e4,
        emissive: hasSyncedEvent ? 0xf97316 : 0x78716c,
        emissiveIntensity: hasSyncedEvent ? 1.55 : 0.18,
        roughness: 0.25
    });
    const postCorners = [
        [-2.05, -1.58],
        [2.05, -1.58],
        [-2.05, 1.58],
        [2.05, 1.58]
    ];
    for (let i = 0; i < postCorners.length; i += 1) {
        const [cx, cz] = postCorners[i];
        const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 2.65, 6), cornerPostMat);
        cp.position.set(cx, 1.42, cz);
        cp.castShadow = true;
        group.add(cp);

        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), lanternMat);
        cap.position.set(cx, 2.84, cz);
        group.add(cap);
    }

    // Subtle overhead pennant banner string (InstancedMesh)
    const pennantCount = 12;
    const pennantGeo = new THREE.ConeGeometry(0.15, 0.34, 3);
    pennantGeo.rotateZ(Math.PI);
    const pennantMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: hasSyncedEvent ? 0xf97316 : 0x44403c,
        emissiveIntensity: hasSyncedEvent ? 0.92 : 0.08,
        roughness: 0.5,
        flatShading: true
    });
    const pennantInst = new THREE.InstancedMesh(pennantGeo, pennantMat, pennantCount);
    const pDummy = new THREE.Object3D();
    const pColor = new THREE.Color();
    const pennantColors = hasSyncedEvent
        ? [0xf97316, 0xfacc15, 0x38bdf8, 0xfb7185]
        : [0xd97706, 0x0d9488, 0xea580c, 0x64748b];
    for (let i = 0; i < pennantCount; i += 1) {
        const isFrontString = i < 6;
        const idx = isFrontString ? i : i - 6;
        const frac = (idx + 0.5) / 6;
        const px = -1.9 + frac * 3.8;
        const sag = Math.sin(frac * Math.PI) * 0.24;
        const pz = isFrontString ? -1.58 : 1.58;
        pDummy.position.set(px, 2.62 - sag, pz);
        pDummy.rotation.set(0, isFrontString ? 0 : Math.PI, 0);
        pDummy.scale.set(1, 1, 0.35);
        pDummy.updateMatrix();
        pennantInst.setMatrixAt(i, pDummy.matrix);
        pColor.setHex(pennantColors[i % pennantColors.length]);
        pennantInst.setColorAt(i, pColor);
    }
    pennantInst.instanceMatrix.needsUpdate = true;
    if (pennantInst.instanceColor) pennantInst.instanceColor.needsUpdate = true;
    group.add(pennantInst);

    // Side pennant flag that sways softly in animBag.banners
    const bannerFlag = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.38, 0.04),
        new THREE.MeshStandardMaterial({
            color: hasSyncedEvent ? 0xf97316 : 0x0d9488,
            emissive: hasSyncedEvent ? 0xf59e0b : 0x000000,
            emissiveIntensity: hasSyncedEvent ? 0.85 : 0.1,
            roughness: 0.45
        })
    );
    bannerFlag.position.set(2.38, 2.38, -1.58);
    group.add(bannerFlag);
    if (animBag && Array.isArray(animBag.banners)) {
        animBag.banners.push({ mesh: bannerFlag, phase: 2.1 });
    }

    // Warm golden glow light when a real-life Portal Sports Fest event is synced
    if (hasSyncedEvent) {
        const festGlow = new THREE.PointLight(0xffa94d, 1.6, 8.5);
        festGlow.position.set(0, 3.1, 0);
        group.add(festGlow);
    }

    addInvisibleHitCollider(group, 2.95, 4.4);
    const sign = createLandmarkSignSprite(place.icon || '🏀', getLandmarkSignLabel(place), place.accentColor || '#F97316', place.status);
    sign.position.set(0, 4.35, 0);
    group.add(sign);
    return group;
}

// ============================================================================
// v241 — Torchbearer Town — Torchbearer's Time Pavilion Landmark
// ============================================================================
export function buildTorchbearerTownLandmark(place, _mirrorData, animBag) {
    const group = new THREE.Group();
    group.name = 'TorchbearerTownPavilion';
    group.userData.isTorchbearerTownPavilion = true;

    const stoneMat = new THREE.MeshStandardMaterial({
        color: 0xEDE2CF,
        roughness: 0.84,
        flatShading: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
    });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x7C4A2D, roughness: 0.84, flatShading: true });
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0xC8A96A, roughness: 0.78, flatShading: true });
    const thatchMat = new THREE.MeshStandardMaterial({ color: 0xB88246, roughness: 0.9, flatShading: true });
    const tealTrimMat = new THREE.MeshStandardMaterial({ color: 0x0D9488, roughness: 0.58, flatShading: true });
    const goldMat = new THREE.MeshStandardMaterial({
        color: 0xFEF3C7,
        emissive: 0xF59E0B,
        emissiveIntensity: 1.45,
        roughness: 0.22
    });

    // Raised warm octagonal gathering stage floor
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.88, 0.34, 8), stoneMat);
    dais.position.y = 0.17;
    dais.receiveShadow = true;
    group.add(dais);

    // 6 timber-and-bamboo perimeter columns supporting the Nipa gathering hall roof
    for (let i = 0; i < 6; i += 1) {
        const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const px = Math.cos(ang) * 2.18;
        const pz = Math.sin(ang) * 2.18;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.12, 2.65, 6), timberMat);
        col.position.set(px, 1.62, pz);
        col.castShadow = true;
        group.add(col);

        // Glowing hanging Capiz lantern beneath each column eave
        const capiz = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), goldMat);
        capiz.position.set(px * 0.88, 2.48, pz * 0.88);
        group.add(capiz);
    }

    // Two-tier coastal Nipa & Sunrise-Gold thatched pavilion roof
    const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(3.05, 1.25, 8), thatchMat);
    lowerRoof.position.y = 3.46;
    lowerRoof.castShadow = true;
    const roofCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.38, 0.28, 8), tealTrimMat);
    roofCollar.position.y = 4.02;
    const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.85, 8), thatchMat);
    upperRoof.position.y = 4.52;
    upperRoof.castShadow = true;

    // Radiant Torchbearer Flame Finial atop the roof
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), goldMat);
    finial.position.y = 5.28;
    group.add(lowerRoof, roofCollar, upperRoof, finial);
    if (animBag && Array.isArray(animBag.customFinials)) {
        animBag.customFinials.push({ mesh: finial, baseY: 5.28, phase: 1.4 });
    }

    // Welcoming coastal timber benches arranged around the central lantern hearth
    const benchGeo = new THREE.BoxGeometry(1.22, 0.24, 0.42);
    for (let b = 0; b < 3; b += 1) {
        const ang = (b - 1) * 0.95 + Math.PI * 0.15;
        const bench = new THREE.Mesh(benchGeo, bambooMat);
        bench.position.set(Math.cos(ang) * 1.48, 0.46, Math.sin(ang) * 1.48);
        bench.rotation.y = -ang + Math.PI / 2;
        bench.receiveShadow = true;
        group.add(bench);
    }

    // Warm Fiesta Bunting Banner Ribbon welcoming newcomers along the front eave
    const bannerFlag = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.36, 0.06),
        new THREE.MeshStandardMaterial({
            color: 0xF59E0B,
            emissive: 0xEA580C,
            emissiveIntensity: 0.42,
            roughness: 0.48
        })
    );
    bannerFlag.position.set(-1.95, 2.68, 0);
    bannerFlag.rotation.y = Math.PI / 2;
    group.add(bannerFlag);
    if (animBag && Array.isArray(animBag.banners)) {
        animBag.banners.push({ mesh: bannerFlag, phase: 0.85 });
    }

    // Central warm fellowship lantern table
    const centerPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.65, 8), timberMat);
    centerPedestal.position.y = 0.64;
    const centerTorch = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), goldMat);
    centerTorch.position.y = 1.18;
    group.add(centerPedestal, centerTorch);

    addInvisibleHitCollider(group, 3.35, 5.4);
    const sign = createLandmarkSignSprite(place.icon || '🔥', getLandmarkSignLabel(place), place.accentColor || '#F59E0B', place.status);
    sign.position.set(0, 6.05, 0);
    group.add(sign);
    return group;
}

// ============================================================================
// Sync Dynamic Landmarks & Meadow Lushness to World
// ============================================================================
const CELEBRATION_DUMMY = new THREE.Object3D();

export function syncArchipelagoLandmarks(worldCtx, {
    places = [],
    mirrorData = null,
    unlockedRelics = [],
    treeStage = 1,
    worldMode = 'member',
    communityGoalUnlocked = false,
    hasUpcomingLiveEvent = false
} = {}) {
    if (!worldCtx || !worldCtx.landmarkMountGroup) return;

    if (worldCtx.torchLabsAssets && worldCtx.torchLabsAssets.activeSlots) {
        for (const entry of worldCtx.torchLabsAssets.activeSlots.values()) {
            if (entry && entry.handle && typeof entry.handle.dispose === 'function') {
                try { entry.handle.dispose(); } catch (_e) {}
            }
        }
        worldCtx.torchLabsAssets.activeSlots.clear();
    }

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
        celebrationLanterns: null,
        celebrationSeeds: [],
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
        const dist = 5.4 + fRng() * 17.2;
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

    // 2. Build Each Active Place Landmark (Strict Public-Mode Isolation vs Member Mode)
    const activePlaces = worldMode === 'public'
        ? PUBLIC_GENERAL_DISTRICTS
        : (Array.isArray(places) && places.length > 0
            ? places.filter((p) => p && p.isActive !== false && p.is_active !== 0)
            : DEFAULT_ARCHIPELAGO_PLACES);

    // Optional Golden Sunset Celebration Lanterns (single InstancedMesh when Shared Community Goal >= 100%)
    if (communityGoalUnlocked) {
        const celCount = 18;
        const celGeo = new THREE.OctahedronGeometry(0.32, 0);
        const celMat = new THREE.MeshBasicMaterial({ color: 0xFDE047, transparent: true, opacity: 0.9 });
        const celInst = new THREE.InstancedMesh(celGeo, celMat, celCount);
        const celSeeds = [];
        const celRng = seededRng(18801);
        for (let i = 0; i < celCount; i += 1) {
            const ang = (i / celCount) * Math.PI * 2 + celRng() * 0.25;
            const rad = 5.5 + celRng() * 14.5;
            celSeeds.push({
                angle: ang,
                radius: rad,
                baseY: 2.5 + celRng() * 8.5,
                speed: 0.45 + celRng() * 0.45,
                phase: celRng() * Math.PI * 2
            });
            CELEBRATION_DUMMY.position.set(Math.cos(ang) * rad, 4 + (i % 5), Math.sin(ang) * rad);
            CELEBRATION_DUMMY.scale.setScalar(1);
            CELEBRATION_DUMMY.updateMatrix();
            celInst.setMatrixAt(i, CELEBRATION_DUMMY.matrix);
        }
        celInst.instanceMatrix.needsUpdate = true;
        worldCtx.lushnessMountGroup.add(celInst);
        worldCtx.anim.celebrationLanterns = celInst;
        worldCtx.anim.celebrationSeeds = celSeeds;
    }

    const relicList = Array.isArray(unlockedRelics) ? unlockedRelics : [];
    const relicKeys = new Set(relicList.map((r) => String(typeof r === 'string' ? r : (r && r.relicKey) || '')));
    const alphaDayUnlocked = relicKeys.has('wind_sail_spire')
        || relicKeys.has('overflowing_spring')
        || activePlaces.some((p) => p.districtType === 'alpha_day' && (p.status === 'active' || p.status === 'thriving'));

    for (let i = 0; i < activePlaces.length; i += 1) {
        const place = activePlaces[i];
        const dtype = String(place.districtType || place.district_type || 'custom').toLowerCase();
        const worldPos = scalePlaceWorldCoords(place);
        const mapX = worldPos.x;
        const mapZ = worldPos.z;

        let landmarkGroup;
        const placeSlug = String(place.slug || '').trim().toLowerCase();
        if (placeSlug === 'torchbearer-town') {
            landmarkGroup = buildTorchbearerTownLandmark(place, mirrorData, worldCtx.anim);
        } else if (placeSlug === 'sports-fest-grounds' || dtype === 'sports_fest') {
            landmarkGroup = buildSportsFestGroundsLandmark(place, mirrorData, worldCtx.anim);
        } else if (dtype === 'home') {
            landmarkGroup = buildHomeMilestoneLandmark(place, mirrorData, treeStage, worldCtx.anim);
        } else if (dtype === 'alpha_pier') {
            landmarkGroup = buildAlphaPierLandmark(place, relicList.length);
        } else if (dtype === 'alpha_day') {
            landmarkGroup = buildAlphaDayAmphitheaterLandmark(place, alphaDayUnlocked, worldCtx.anim);
        } else if (dtype === 'gig_plaza') {
            landmarkGroup = buildSaturdayGigPlazaLandmark(place, mirrorData, worldCtx.anim, hasUpcomingLiveEvent);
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

        const haloRadius = dtype === 'home' ? 5.55 : 3.25;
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

    // Warm hearth-clustered embers
    const posAttr = worldCtx.emberPoints.geometry.attributes.position;
    for (let i = 0; i < worldCtx.emberMeta.length; i += 1) {
        const m = worldCtx.emberMeta[i];
        m.angle += m.speed * dt;
        const y = ((m.baseY + t * 0.32) % 3.6) + 0.65;
        posAttr.setXYZ(
            i,
            Math.cos(m.angle) * m.radius,
            y + Math.sin(t * 2 + m.bobPhase) * 0.11,
            Math.sin(m.angle) * m.radius
        );
    }
    posAttr.needsUpdate = true;

    // Golden Sunset Celebration Lanterns (when Shared Community Goal reaches 100%, zero per-frame allocations)
    if (worldCtx.anim && worldCtx.anim.celebrationLanterns && Array.isArray(worldCtx.anim.celebrationSeeds)) {
        const inst = worldCtx.anim.celebrationLanterns;
        const seeds = worldCtx.anim.celebrationSeeds;
        for (let i = 0; i < seeds.length; i += 1) {
            const s = seeds[i];
            const ang = s.angle + t * 0.12;
            const y = 2.2 + ((s.baseY + t * s.speed) % 12.0);
            CELEBRATION_DUMMY.position.set(Math.cos(ang) * s.radius, y, Math.sin(ang) * s.radius);
            CELEBRATION_DUMMY.rotation.set(0, t * 0.9 + s.phase, 0);
            const pulse = 0.85 + Math.sin(t * 2.4 + s.phase) * 0.2;
            CELEBRATION_DUMMY.scale.setScalar(pulse);
            CELEBRATION_DUMMY.updateMatrix();
            inst.setMatrixAt(i, CELEBRATION_DUMMY.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
    }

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
    if (anim.liveStageBeamMat) {
        anim.liveStageBeamMat.opacity = 0.16 + Math.sin(t * 2.6) * 0.08;
    }
    if (anim.liveStageLampMat) {
        anim.liveStageLampMat.emissiveIntensity = 1.45 + Math.sin(t * 3.2) * 0.35;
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

    // v225: Animate Storybook 3D island trim (waterfall cascade, sailboat bob, string-light glow, shoreline foam)
    if (worldCtx.storybookTrim && typeof worldCtx.storybookTrim.update === 'function') {
        worldCtx.storybookTrim.update(dt, t);
    }
    if (worldCtx.storybookMaps && worldCtx.storybookMaps.streamWaterMap && worldCtx.storybookMaps.streamWaterMap.offset) {
        worldCtx.storybookMaps.streamWaterMap.offset.y = (t * 0.65) % 1;
    }
    if (Array.isArray(worldCtx.filipinoStarLanterns)) {
        for (let si = 0; si < worldCtx.filipinoStarLanterns.length; si += 1) {
            if (worldCtx.filipinoStarLanterns[si] && typeof worldCtx.filipinoStarLanterns[si].update === 'function') {
                worldCtx.filipinoStarLanterns[si].update(t);
            }
        }
    }

    // v238 Gentle warm glow breathing on miniature coastal plaza street lamps
    if (worldCtx.plazaLampMat && typeof worldCtx.getPlazaLampBaseGlow === 'function') {
        const baseGlow = worldCtx.getPlazaLampBaseGlow();
        worldCtx.plazaLampMat.emissiveIntensity = baseGlow + Math.sin(t * 2.6) * 0.14;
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
export const CAMERA_MIN_RADIUS = 11.5;
export const CAMERA_MAX_RADIUS = 68.0;

export function flyCameraToPlace(orbitState, place = null, { isOverview = false, viewportWidth = 1024 } = {}) {
    if (!orbitState) return;
    const isNarrow = Number(viewportWidth) < 620;

    if (isOverview || !place) {
        orbitState.targetLookX = 0;
        orbitState.targetLookY = 1.6;
        orbitState.targetLookZ = 0;
        orbitState.targetRadius = isNarrow ? 54.0 : 44.5;
        orbitState.targetElevation = isNarrow ? 0.56 : 0.46;
        orbitState.focusSlug = null;
        return;
    }

    const scaled = scalePlaceWorldCoords(place);
    const px = scaled.x;
    const pz = scaled.z;

    orbitState.targetLookX = px;
    orbitState.targetLookY = 1.75;
    orbitState.targetLookZ = pz;
    orbitState.targetRadius = isNarrow ? 19.0 : 15.8;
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

export function setStudioCameraActive(worldCtx, active = false) {
    if (!worldCtx) return false;
    if (typeof worldCtx.setStudioCameraActive === 'function') {
        return worldCtx.setStudioCameraActive(Boolean(active));
    }
    if (worldCtx.plazaLampsGroup) {
        worldCtx.plazaLampsGroup.visible = !Boolean(active);
    }
    return Boolean(active);
}

export function updateArchipelagoCamera(camera, orbitState, dt) {
    if (!camera || !orbitState) return;

    const isAvatarPreview = Boolean(orbitState.avatarPreviewActive);
    const minRadius = isAvatarPreview && Number.isFinite(Number(orbitState.minRadiusOverride))
        ? Math.max(2.0, Number(orbitState.minRadiusOverride))
        : CAMERA_MIN_RADIUS;
    const minElevation = isAvatarPreview ? 0.04 : 0.18;
    const camHeightOffset = isAvatarPreview ? 0.42 : 1.2;

    if (!orbitState.dragging && !orbitState.focusSlug && !isAvatarPreview) {
        orbitState.targetAzimuth += dt * 0.055; // serene idle archipelago drift in overview
    }

    orbitState.targetRadius = Math.max(
        minRadius,
        Math.min(CAMERA_MAX_RADIUS, Number(orbitState.targetRadius) || 32.5)
    );
    orbitState.targetElevation = Math.max(
        minElevation,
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
        orbitState.lookY + Math.sin(el) * r + camHeightOffset,
        orbitState.lookZ + Math.cos(az) * Math.cos(el) * r
    );
    camera.lookAt(orbitState.lookX, orbitState.lookY, orbitState.lookZ);
}

// ============================================================================
// v169 — Safe Avatar First-Name Formatter (Zero PII, Max 8 Chars)
// ============================================================================
export function formatAvatarFirstName(rawName) {
    const _rawLoved = String(rawName == null ? '' : rawName).trim();
    if (/^I Am Loved(?: \d+)?$/.test(_rawLoved)) return _rawLoved;
    const cleaned = String(rawName == null ? '' : rawName)
        .replace(/[<>]/g, '')
        .replace(/\S+@\S+\.\S+/g, '')
        .replace(/https?:\/\/\S+/gi, '')
        .replace(/\b\d{4,}\b/g, '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!cleaned) return 'Friend';
    const rawFirst = cleaned.split(/\s+/)[0] || 'Friend';
    const firstWord = rawFirst
        .replace(/^[^A-Za-z0-9\u00C0-\u024F]+|[^A-Za-z0-9\u00C0-\u024F'\-]+$/g, '')
        || 'Friend';
    if (firstWord.length <= 8) return firstWord;
    return `${firstWord.slice(0, 7)}…`;
}

// ============================================================================
// v169 — Stylized 3D Burning Bush Centerpiece (Exodus 3 / Fire of God Emblem)
// ============================================================================
export function buildBurningBushCenterpiece(threeOrStage, maybeStage) {
    const T = (threeOrStage && typeof threeOrStage.Group === 'function') ? threeOrStage : THREE;
    const rawStage = (threeOrStage && typeof threeOrStage.Group === 'function') ? maybeStage : threeOrStage;
    const stage = Math.max(1, Math.min(7, Number(rawStage) || 1));
    const growth = 0.74 + (stage - 1) * 0.095; // graceful scale from Stage 1 -> Stage 7
    const rand = seededRng(16900 + stage * 47);

    const group = new T.Group();
    group.userData.isBurningBush = true;
    group.userData.stage = stage;

    // 1. Raised Warm Stone Hearth & Sacred Ring at Island Center
    const hearthBase = new T.Mesh(
        new T.CylinderGeometry(1.48, 1.72, 0.34, 16),
        new T.MeshStandardMaterial({ color: 0xb9aa9b, roughness: 0.88, flatShading: true })
    );
    hearthBase.position.y = 0.17;
    hearthBase.receiveShadow = true;
    hearthBase.castShadow = true;
    group.add(hearthBase);

    const hearthStoneCount = 12;
    const hearthStoneGeo = new T.DodecahedronGeometry(0.26, 0);
    const hearthStoneMat = new T.MeshStandardMaterial({ color: 0x9c8b7b, roughness: 0.9, flatShading: true });
    const hearthStoneInst = new T.InstancedMesh(hearthStoneGeo, hearthStoneMat, hearthStoneCount);
    const dummy = new T.Object3D();
    for (let i = 0; i < hearthStoneCount; i += 1) {
        const ang = (i / hearthStoneCount) * Math.PI * 2;
        dummy.position.set(Math.cos(ang) * 1.44, 0.36, Math.sin(ang) * 1.44);
        dummy.rotation.set(0.2 * i, ang, 0.15);
        dummy.scale.set(1.15, 0.72, 0.95);
        dummy.updateMatrix();
        hearthStoneInst.setMatrixAt(i, dummy.matrix);
    }
    hearthStoneInst.instanceMatrix.needsUpdate = true;
    group.add(hearthStoneInst);

    const emberBed = new T.Mesh(
        new T.CylinderGeometry(1.16, 1.24, 0.14, 16),
        new T.MeshStandardMaterial({
            color: 0x9a3412,
            emissive: 0xea580c,
            emissiveIntensity: 1.05 + stage * 0.14,
            roughness: 0.52
        })
    );
    emberBed.position.y = 0.36;
    group.add(emberBed);

    const sacredRing = new T.Mesh(
        new T.TorusGeometry(1.92, 0.055, 8, 36),
        new T.MeshStandardMaterial({
            color: 0xfef3c7,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.75 + stage * 0.12,
            roughness: 0.28
        })
    );
    sacredRing.rotation.x = Math.PI / 2;
    sacredRing.position.y = 0.08;
    group.add(sacredRing);

    // 2. Sculpted Gnarled Wooden Trunk & Radiating Acacia/Olive Branches
    const barkMat = new T.MeshStandardMaterial({
        color: 0x5c3a21,
        emissive: 0x3b1806,
        emissiveIntensity: 0.22,
        roughness: 0.9,
        flatShading: true
    });
    const trunkH = 1.65 * growth;
    const trunk = new T.Mesh(
        new T.CylinderGeometry(0.18 * growth, 0.42 * growth, trunkH, 7),
        barkMat
    );
    trunk.position.y = 0.38 + trunkH * 0.48;
    trunk.rotation.z = 0.06;
    trunk.castShadow = true;
    group.add(trunk);

    // Spreading roots gripping the hearth
    for (let r = 0; r < 5; r += 1) {
        const ang = (r / 5) * Math.PI * 2 + 0.3;
        const root = new T.Mesh(
            new T.CylinderGeometry(0.06 * growth, 0.15 * growth, 0.95 * growth, 5),
            barkMat
        );
        root.position.set(Math.cos(ang) * 0.44 * growth, 0.48, Math.sin(ang) * 0.44 * growth);
        root.rotation.z = -Math.cos(ang) * 0.92;
        root.rotation.x = Math.sin(ang) * 0.92;
        group.add(root);
    }

    // Radiating stylized acacia/olive branches
    const branchCount = 4 + Math.min(3, Math.floor(stage / 2));
    const branchTips = [];
    for (let b = 0; b < branchCount; b += 1) {
        const ang = (b / branchCount) * Math.PI * 2 + stage * 0.25;
        const len = (1.15 + (b % 2) * 0.28) * growth;
        const tilt = 0.56 + (b % 3) * 0.1;
        const branch = new T.Mesh(
            new T.CylinderGeometry(0.065 * growth, 0.14 * growth, len, 6),
            barkMat
        );
        const startY = 0.38 + trunkH * 0.68;
        const bx = Math.cos(ang) * len * 0.38;
        const bz = Math.sin(ang) * len * 0.38;
        const by = startY + len * 0.36;
        branch.position.set(bx, by, bz);
        branch.rotation.z = -Math.cos(ang) * tilt;
        branch.rotation.x = Math.sin(ang) * tilt;
        branch.castShadow = true;
        group.add(branch);
        branchTips.push({
            x: Math.cos(ang) * len * 0.78,
            y: startY + len * 0.72,
            z: Math.sin(ang) * len * 0.78,
            ang
        });
    }

    // 3. Lush Deep-Emerald & Warm-Gold Foliage Clusters (Never Consumed!)
    const emeraldPalette = [0x14532d, 0x166534, 0x15803d, 0x2e8b57];
    const canopyCenterY = 0.38 + trunkH * 0.95;

    // Central crown foliage
    const centerCrown = new T.Mesh(
        new T.IcosahedronGeometry(0.92 * growth, 1),
        new T.MeshStandardMaterial({
            color: 0x166534,
            emissive: 0x9a3412,
            emissiveIntensity: 0.28,
            roughness: 0.74,
            flatShading: true
        })
    );
    centerCrown.position.set(0, canopyCenterY + 0.35 * growth, 0);
    centerCrown.scale.set(1.16, 0.88, 1.16);
    centerCrown.castShadow = true;
    group.add(centerCrown);

    for (let i = 0; i < branchTips.length; i += 1) {
        const tip = branchTips[i];
        const isWarmGoldAccent = (i % 3 === 2) || (stage >= 5 && i % 2 === 1);
        const leafMat = new T.MeshStandardMaterial({
            color: isWarmGoldAccent ? 0xd97706 : emeraldPalette[i % emeraldPalette.length],
            emissive: isWarmGoldAccent ? 0xea580c : 0x7c2d12,
            emissiveIntensity: isWarmGoldAccent ? 0.45 : 0.22,
            roughness: 0.72,
            flatShading: true
        });
        const clusterRad = (0.58 + (i % 2) * 0.16) * growth;
        const cluster = new T.Mesh(new T.IcosahedronGeometry(clusterRad, 1), leafMat);
        cluster.position.set(tip.x, tip.y, tip.z);
        cluster.scale.set(1.14, 0.82, 1.14);
        cluster.castShadow = true;
        group.add(cluster);
    }

    // 4. Multi-Layered Animated 3D Flame Tongues (Gold Core, Orange Mid, Crimson-Amber Tips)
    const flameTongues = [];
    const flameLayers = [
        { count: 4 + Math.floor(stage / 2), color: 0xfef08a, opacity: 0.92, rad: 0.24, h: 1.18, yOff: 0.55, spread: 0.42, speed: 9.2 },
        { count: 5 + Math.floor(stage / 2), color: 0xf97316, opacity: 0.82, rad: 0.32, h: 1.42, yOff: 0.42, spread: 0.82, speed: 7.4 },
        { count: 4 + stage, color: 0xdc2626, opacity: 0.66, rad: 0.22, h: 1.05, yOff: 0.68, spread: 1.05, speed: 6.1 }
    ];

    for (let l = 0; l < flameLayers.length; l += 1) {
        const layer = flameLayers[l];
        const flameMat = new T.MeshBasicMaterial({
            color: layer.color,
            transparent: true,
            opacity: layer.opacity,
            blending: T.AdditiveBlending,
            depthWrite: false
        });
        for (let f = 0; f < layer.count; f += 1) {
            const isCoreCenter = l === 0 && f === 0;
            const ang = (f / Math.max(1, layer.count)) * Math.PI * 2 + l * 0.75;
            const dist = isCoreCenter ? 0 : (0.35 + rand() * 0.65) * layer.spread * growth;
            const fRad = (isCoreCenter ? layer.rad * 1.45 : layer.rad * (0.78 + rand() * 0.42)) * growth;
            const fHeight = (isCoreCenter ? layer.h * 1.38 : layer.h * (0.76 + rand() * 0.48)) * growth;
            const geo = (f % 2 === 0)
                ? new T.ConeGeometry(fRad, fHeight, 5)
                : new T.OctahedronGeometry(fRad * 1.1, 0);
            const mesh = new T.Mesh(geo, flameMat);
            const baseX = Math.cos(ang) * dist;
            const baseZ = Math.sin(ang) * dist;
            const baseY = canopyCenterY + (layer.yOff + (rand() - 0.3) * 0.48) * growth;
            mesh.position.set(baseX, baseY, baseZ);
            if (f % 2 === 1) {
                mesh.scale.set(0.85, 1.85, 0.85);
            }
            group.add(mesh);
            flameTongues.push({
                mesh,
                baseX,
                baseY,
                baseZ,
                baseScaleY: f % 2 === 1 ? 1.85 : 1.0,
                speed: layer.speed + rand() * 3.0,
                phase: rand() * Math.PI * 2,
                swayAmt: 0.08 + rand() * 0.1
            });
        }
    }

    // 5. Stage Progression Details (Lantern Ring Stage 2+, Blossoms Stage 3+, Flame Halo Stage 4+)
    if (stage >= 2) {
        const hangCount = Math.min(8, stage + 1);
        const hangInst = new T.InstancedMesh(
            new T.OctahedronGeometry(0.14, 0),
            new T.MeshStandardMaterial({
                color: 0xffedd5,
                emissive: 0xea580c,
                emissiveIntensity: 1.7,
                roughness: 0.2
            }),
            hangCount
        );
        for (let h = 0; h < hangCount; h += 1) {
            const ang = (h / hangCount) * Math.PI * 2 + 0.3;
            const rad = 1.62 * Math.min(1.15, growth);
            dummy.position.set(Math.cos(ang) * rad, 1.15 + (h % 2) * 0.25, Math.sin(ang) * rad);
            dummy.rotation.set(0, ang, 0);
            dummy.scale.set(0.95, 1.35, 0.95);
            dummy.updateMatrix();
            hangInst.setMatrixAt(h, dummy.matrix);
        }
        hangInst.instanceMatrix.needsUpdate = true;
        group.add(hangInst);
    }

    if (stage >= 3) {
        const blossomCount = (stage - 2) * 4;
        const blossomInst = new T.InstancedMesh(
            new T.OctahedronGeometry(0.13, 0),
            new T.MeshStandardMaterial({
                color: 0xfff7ed,
                emissive: 0xfdba74,
                emissiveIntensity: 1.35,
                roughness: 0.25
            }),
            blossomCount
        );
        for (let bl = 0; bl < blossomCount; bl += 1) {
            const ang = rand() * Math.PI * 2;
            const dist = (0.65 + rand() * 0.9) * growth;
            dummy.position.set(Math.cos(ang) * dist, canopyCenterY + (rand() * 0.8 - 0.15) * growth, Math.sin(ang) * dist);
            dummy.rotation.set(rand(), rand(), rand());
            dummy.scale.setScalar(0.8 + rand() * 0.5);
            dummy.updateMatrix();
            blossomInst.setMatrixAt(bl, dummy.matrix);
        }
        blossomInst.instanceMatrix.needsUpdate = true;
        group.add(blossomInst);
    }

    let haloGroup = null;
    if (stage >= 4) {
        haloGroup = new T.Group();
        haloGroup.position.y = canopyCenterY + 1.45 * growth;
        const haloRing = new T.Mesh(
            new T.TorusGeometry(1.15 * growth, 0.045, 8, 28),
            new T.MeshBasicMaterial({
                color: 0xfef08a,
                transparent: true,
                opacity: 0.65,
                blending: T.AdditiveBlending,
                depthWrite: false
            })
        );
        haloRing.rotation.x = Math.PI / 2;
        haloGroup.add(haloRing);
        group.add(haloGroup);
    }

    // 6. Rising Golden Ember Particles (clustered warmly around Bush & Stone Hearth)
    const emberCount = 18 + stage * 3;
    const emberPositions = new Float32Array(emberCount * 3);
    const emberMeta = [];
    for (let e = 0; e < emberCount; e += 1) {
        const ang = rand() * Math.PI * 2;
        const rad = 0.18 + rand() * 0.92 * growth;
        const y = 0.45 + rand() * 2.55 * growth;
        emberPositions[e * 3] = Math.cos(ang) * rad;
        emberPositions[e * 3 + 1] = y;
        emberPositions[e * 3 + 2] = Math.sin(ang) * rad;
        emberMeta.push({
            angle: ang,
            radius: rad,
            y,
            riseSpeed: 0.45 + rand() * 0.72,
            swirlSpeed: (rand() > 0.5 ? 1 : -1) * (0.35 + rand() * 0.6),
            maxH: (2.6 + rand() * 1.0) * growth
        });
    }
    const emberGeo = new T.BufferGeometry();
    emberGeo.setAttribute('position', new T.BufferAttribute(emberPositions, 3));
    const emberTex = createSoftEmberTexture(T);
    const emberMatOpts = {
        color: 0xfde047,
        size: emberTex ? 0.16 : 0.12,
        transparent: true,
        opacity: 0.8,
        blending: T.AdditiveBlending,
        depthWrite: false
    };
    if (emberTex) emberMatOpts.map = emberTex;
    const emberMat = new T.PointsMaterial(emberMatOpts);
    const emberPoints = new T.Points(emberGeo, emberMat);
    group.add(emberPoints);

    // 7. Dynamic Warm PointLight Illuminating the Plaza & Campfire Circle
    const baseLightIntensity = 2.1 + stage * 0.32;
    const glowLight = new T.PointLight(0xff9c38, baseLightIntensity, 18);
    glowLight.position.set(0, canopyCenterY + 0.65 * growth, 0);
    group.add(glowLight);

    return {
        group,
        stage,
        flameTongues,
        emberPoints,
        emberMeta,
        glowLight,
        sacredRing,
        haloGroup,
        update(dt, elapsed) {
            const t = Number(elapsed) || 0;
            const stepDt = Math.max(0, Math.min(0.1, Number(dt) || 0));

            for (let i = 0; i < flameTongues.length; i += 1) {
                const ft = flameTongues[i];
                const pulse = 0.84 + Math.sin(t * ft.speed + ft.phase) * 0.22 + Math.cos(t * (ft.speed * 1.37) + ft.phase) * 0.1;
                const widthPulse = 0.92 + Math.cos(t * (ft.speed * 0.9) + ft.phase) * 0.12;
                ft.mesh.scale.set(widthPulse, ft.baseScaleY * pulse, widthPulse);
                ft.mesh.rotation.z = Math.sin(t * (ft.speed * 0.6) + ft.phase) * ft.swayAmt;
                ft.mesh.rotation.x = Math.cos(t * (ft.speed * 0.55) + ft.phase) * (ft.swayAmt * 0.8);
                ft.mesh.position.y = ft.baseY + (pulse - 0.9) * 0.14;
            }

            const posAttr = emberPoints.geometry.attributes.position;
            for (let i = 0; i < emberMeta.length; i += 1) {
                const m = emberMeta[i];
                m.y += m.riseSpeed * stepDt;
                m.angle += m.swirlSpeed * stepDt;
                if (m.y > m.maxH) {
                    m.y = 0.45;
                }
                const taper = 1 - Math.min(0.6, (m.y / m.maxH) * 0.45);
                posAttr.setXYZ(
                    i,
                    Math.cos(m.angle) * m.radius * taper,
                    m.y,
                    Math.sin(m.angle) * m.radius * taper
                );
            }
            posAttr.needsUpdate = true;

            glowLight.intensity = baseLightIntensity + Math.sin(t * 7.8) * 0.35 + Math.cos(t * 13.1) * 0.16;
            if (haloGroup) {
                haloGroup.rotation.y += stepDt * 0.45;
                haloGroup.position.y = canopyCenterY + 1.45 * growth + Math.sin(t * 2.1) * 0.1;
            }
        },
        dispose() {
            disposeObjectTree(group);
        }
    };
}

// ============================================================================
// v170 — 12-Seat Apostles Campfire Circle (0–11, 30° apart) & Pilgrim Avatars
// ============================================================================
export const CAMPFIRE_SEAT_COUNT = 12;
export const CAMPFIRE_SEAT_RADIUS = 4.45;
export const CAMPFIRE_SEAT_SURFACE_Y = 0.85;
export const OUTER_CROWD_MAX = 36;
export const ISLAND_WALK_RADIUS = 23.2;

export const AVATAR_CLOAK_PALETTE = Object.freeze([
    { name: 'Flame Gold', cloak: 0xea580c, hood: 0x9a3412, scarf: 0xfde68a, lantern: 0xfef3c7, hex: '#EA580C' },
    { name: 'Amber Sun', cloak: 0xd97706, hood: 0x92400e, scarf: 0xfef08a, lantern: 0xfffbeb, hex: '#D97706' },
    { name: 'Coastal Teal', cloak: 0x0d9488, hood: 0x115e59, scarf: 0x99f6e4, lantern: 0xccfbf1, hex: '#0D9488' },
    { name: 'Sunset Rose', cloak: 0xe11d48, hood: 0x9f1239, scarf: 0xfecdd3, lantern: 0xfff1f2, hex: '#E11D48' },
    { name: 'Sky Cobalt', cloak: 0x0284c7, hood: 0x075985, scarf: 0xbae6fd, lantern: 0xe0f2fe, hex: '#0284C7' },
    { name: 'Royal Plum', cloak: 0x7c3aed, hood: 0x5b21b6, scarf: 0xddd6fe, lantern: 0xf5f3ff, hex: '#7C3AED' },
    { name: 'Olive Sage', cloak: 0x16a34a, hood: 0x166534, scarf: 0xbbf7d0, lantern: 0xf0fdf4, hex: '#16A34A' },
    { name: 'Warm Terracotta', cloak: 0xc2410c, hood: 0x7c2d12, scarf: 0xfdba74, lantern: 0xffedd5, hex: '#C2410C' },
    { name: 'Indigo Dusk', cloak: 0x4f46e5, hood: 0x3730a3, scarf: 0xc7d2fe, lantern: 0xeef2ff, hex: '#4F46E5' },
    { name: 'Honey Ochre', cloak: 0xca8a04, hood: 0x854d0e, scarf: 0xfef08a, lantern: 0xfefce8, hex: '#CA8A04' },
    { name: 'Pine Emerald', cloak: 0x059669, hood: 0x065f46, scarf: 0xa7f3d0, lantern: 0xecfdf5, hex: '#059669' },
    { name: 'Coral Ember', cloak: 0xf97316, hood: 0x9a3412, scarf: 0xffedd5, lantern: 0xfff7ed, hex: '#F97316' }
]);

export function buildCampfireSeatingCircle(threeRef = THREE) {
    const T = (threeRef && typeof threeRef.Group === 'function') ? threeRef : THREE;
    const group = new T.Group();
    group.userData.isCampfireSeatingCircle = true;

    const seats = [];
    const seatHitMeshes = [];
    const baseAngle = Math.PI / 2 - Math.PI / CAMPFIRE_SEAT_COUNT; // Seat 0 warmly faces camera; cardinal paths pass cleanly between benches

    // 12 benches at radius 4.45 (chord ~2.30, length 1.22 -> ~1.08 walking gap between benches, zero clipping)
    const logGeo = new T.CylinderGeometry(0.21, 0.23, 1.22, 7);
    const logMat = new T.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.88, flatShading: true });
    const logInst = new T.InstancedMesh(logGeo, logMat, CAMPFIRE_SEAT_COUNT);
    logInst.castShadow = true;
    logInst.receiveShadow = true;

    const legGeo = new T.CylinderGeometry(0.095, 0.125, 0.28, 6);
    const legMat = new T.MeshStandardMaterial({ color: 0x5c361f, roughness: 0.92, flatShading: true });
    const legInst = new T.InstancedMesh(legGeo, legMat, CAMPFIRE_SEAT_COUNT * 2);

    const cushionGeo = new T.BoxGeometry(0.74, 0.08, 0.34);
    const cushionMat = new T.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.78, flatShading: true });
    const cushionInst = new T.InstancedMesh(cushionGeo, cushionMat, CAMPFIRE_SEAT_COUNT);

    // Invisible tappable seat hitbox meshes (indices 0–11)
    const hitGeo = new T.BoxGeometry(1.26, 0.95, 0.86);
    const hitMat = new T.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false
    });

    const dummy = new T.Object3D();
    for (let i = 0; i < CAMPFIRE_SEAT_COUNT; i += 1) {
        const angle = baseAngle + (i / CAMPFIRE_SEAT_COUNT) * Math.PI * 2;
        const sx = Math.cos(angle) * CAMPFIRE_SEAT_RADIUS;
        const sz = Math.sin(angle) * CAMPFIRE_SEAT_RADIUS;
        const facingY = Math.atan2(-sx, -sz); // faces inward toward Burning Bush (0, 0)

        // Carved horizontal log bench tangent to circle
        dummy.position.set(sx, CAMPFIRE_SEAT_SURFACE_Y + 0.24, sz);
        dummy.rotation.set(0, facingY, Math.PI / 2);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        logInst.setMatrixAt(i, dummy.matrix);

        // Two notched support stumps under each bench
        const tangentX = Math.cos(facingY);
        const tangentZ = -Math.sin(facingY);
        dummy.position.set(sx + tangentX * 0.4, CAMPFIRE_SEAT_SURFACE_Y + 0.13, sz + tangentZ * 0.4);
        dummy.rotation.set(0, facingY, 0);
        dummy.updateMatrix();
        legInst.setMatrixAt(i * 2, dummy.matrix);

        dummy.position.set(sx - tangentX * 0.4, CAMPFIRE_SEAT_SURFACE_Y + 0.13, sz - tangentZ * 0.4);
        dummy.updateMatrix();
        legInst.setMatrixAt(i * 2 + 1, dummy.matrix);

        // Cozy warm woven seat mat centered on the bench
        dummy.position.set(sx, CAMPFIRE_SEAT_SURFACE_Y + 0.46, sz);
        dummy.rotation.set(0, facingY, 0);
        dummy.updateMatrix();
        cushionInst.setMatrixAt(i, dummy.matrix);

        // Seat picking hitbox
        const hitMesh = new T.Mesh(hitGeo, hitMat);
        hitMesh.position.set(sx, CAMPFIRE_SEAT_SURFACE_Y + 0.48, sz);
        hitMesh.rotation.set(0, facingY, 0);
        hitMesh.userData.isCampfireSeat = true;
        hitMesh.userData.seatIndex = i;
        group.add(hitMesh);
        seatHitMeshes.push(hitMesh);

        seats.push({
            index: i,
            x: Number(sx.toFixed(3)),
            y: CAMPFIRE_SEAT_SURFACE_Y,
            z: Number(sz.toFixed(3)),
            angle,
            facingY
        });
    }

    logInst.instanceMatrix.needsUpdate = true;
    legInst.instanceMatrix.needsUpdate = true;
    cushionInst.instanceMatrix.needsUpdate = true;
    group.add(logInst, legInst, cushionInst);

    // Subtle warm ring highlight for the player's currently selected bench
    const selectedRing = new T.Mesh(
        new T.RingGeometry(0.58, 0.72, 20),
        new T.MeshBasicMaterial({
            color: 0xfdba74,
            transparent: true,
            opacity: 0.52,
            side: T.DoubleSide,
            depthWrite: false
        })
    );
    selectedRing.rotation.x = -Math.PI / 2;
    selectedRing.position.set(seats[0].x, CAMPFIRE_SEAT_SURFACE_Y + 0.04, seats[0].z);
    group.add(selectedRing);

    return {
        group,
        seats,
        seatHitMeshes,
        selectedRing,
        setHighlightedSeat(seatIndex) {
            if (!selectedRing) return;
            if (Number.isInteger(seatIndex) && seatIndex >= 0 && seatIndex < seats.length) {
                const s = seats[seatIndex];
                selectedRing.position.set(s.x, CAMPFIRE_SEAT_SURFACE_Y + 0.04, s.z);
                selectedRing.visible = true;
            } else {
                selectedRing.visible = false;
            }
        },
        dispose() {
            disposeObjectTree(group);
        }
    };
}

export function pickCampfireSeat(raycaster, ndc, camera, seatingCircle) {
    if (!raycaster || !camera || !seatingCircle || !Array.isArray(seatingCircle.seatHitMeshes) || seatingCircle.seatHitMeshes.length === 0) {
        return null;
    }
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(seatingCircle.seatHitMeshes, false);
    if (!hits || hits.length === 0) return null;
    const hitObj = hits[0].object;
    const seatIdx = hitObj && hitObj.userData ? Number(hitObj.userData.seatIndex) : -1;
    if (!Number.isInteger(seatIdx) || seatIdx < 0 || seatIdx >= seatingCircle.seats.length) {
        return null;
    }
    return seatingCircle.seats[seatIdx];
}

function normalizePinnedBadgesForSprite(pinnedBadges) {
    if (!Array.isArray(pinnedBadges) || pinnedBadges.length === 0) return [];
    const tierColors = {
        legend: '#EA580C',
        steward: '#D97706',
        gatherer: '#0284C7',
        digital_keepsake: '#0F766E',
        spark_shop: '#0D9488',
        starter: '#78716C'
    };
    const out = [];
    for (let i = 0; i < pinnedBadges.length && out.length < 3; i += 1) {
        const b = pinnedBadges[i];
        if (!b) continue;
        if (typeof b === 'string') {
            const slug = b.trim().toLowerCase();
            if (slug) out.push({ slug, icon: '🏅', tier: 'gatherer', frameColor: '#0284C7' });
        } else if (typeof b === 'object') {
            const slug = String(b.slug || b.id || i).trim().toLowerCase();
            const tier = String(b.tier || 'starter');
            out.push({
                slug,
                icon: String(b.icon || '🏅').slice(0, 4),
                tier,
                frameColor: String(b.frameColor || tierColors[tier] || '#0D9488')
            });
        }
    }
    return out;
}

function getPinnedBadgesSpriteKey(pinnedBadges) {
    return normalizePinnedBadgesForSprite(pinnedBadges)
        .map((b) => `${b.slug}:${b.icon}:${b.frameColor}`)
        .join('|');
}

export function createAvatarNameSprite(rawName, accentHex = '#EA580C', isSelf = false, pinnedBadges = []) {
    const labelText = formatAvatarFirstName(rawName);
    const pins = normalizePinnedBadgesForSprite(pinnedBadges);
    const hasPins = pins.length > 0;
    const canvas = document.createElement('canvas');
    canvas.width = 224;
    canvas.height = hasPins ? 96 : 52;
    const ctx2d = canvas.getContext('2d');
    if (ctx2d) {
        ctx2d.clearRect(0, 0, canvas.width, canvas.height);

        const pillY = hasPins ? 48 : 6;
        const pillH = 40;
        const x = 12;
        const w = canvas.width - 24;
        const r = 18;

        // Draw crisp tier-colored floating badge pips directly above the IGN pill
        if (hasPins) {
            const pipSpacing = 38;
            const startX = canvas.width / 2 - ((pins.length - 1) * pipSpacing) / 2;
            const pipY = 23;
            for (let i = 0; i < pins.length; i += 1) {
                const pin = pins[i];
                const cx = startX + i * pipSpacing;
                ctx2d.beginPath();
                if (typeof ctx2d.arc === 'function') {
                    ctx2d.arc(cx, pipY, 16, 0, Math.PI * 2);
                } else {
                    ctx2d.moveTo(cx - 14, pipY - 14);
                    ctx2d.lineTo(cx + 14, pipY - 14);
                    ctx2d.lineTo(cx + 14, pipY + 14);
                    ctx2d.lineTo(cx - 14, pipY + 14);
                }
                ctx2d.closePath();
                ctx2d.fillStyle = 'rgba(250, 248, 245, 0.96)';
                ctx2d.fill();
                ctx2d.strokeStyle = pin.frameColor || '#0D9488';
                ctx2d.lineWidth = 3.5;
                ctx2d.stroke();

                ctx2d.font = '700 18px system-ui, Apple Color Emoji, Segoe UI Emoji, sans-serif';
                ctx2d.fillStyle = '#134E4A';
                ctx2d.textAlign = 'center';
                ctx2d.textBaseline = 'middle';
                ctx2d.fillText(pin.icon || '🏅', cx, pipY + 1);
            }
        }

        ctx2d.fillStyle = isSelf ? 'rgba(247, 251, 249, 0.96)' : 'rgba(250, 248, 245, 0.92)';
        ctx2d.strokeStyle = accentHex || '#0D9488';
        ctx2d.lineWidth = isSelf ? 4 : 3;

        ctx2d.beginPath();
        ctx2d.moveTo(x + r, pillY);
        ctx2d.lineTo(x + w - r, pillY);
        ctx2d.quadraticCurveTo(x + w, pillY, x + w, pillY + r);
        ctx2d.lineTo(x + w, pillY + pillH - r);
        ctx2d.quadraticCurveTo(x + w, pillY + pillH, x + w - r, pillY + pillH);
        ctx2d.lineTo(x + r, pillY + pillH);
        ctx2d.quadraticCurveTo(x, pillY + pillH, x, pillY + pillH - r);
        ctx2d.lineTo(x, pillY + r);
        ctx2d.quadraticCurveTo(x, pillY, x + r, pillY);
        ctx2d.closePath();
        ctx2d.fill();
        ctx2d.stroke();

        ctx2d.font = '800 23px system-ui, -apple-system, Segoe UI, sans-serif';
        ctx2d.fillStyle = isSelf ? '#134E4A' : '#1C1917';
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'middle';
        ctx2d.fillText(labelText, canvas.width / 2, pillY + pillH / 2 + 1);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    // Compact pill scale so all 12 inner seats stay legible on portrait phones without overlapping Burning Bush halo
    sprite.scale.set(1.52, hasPins ? 0.66 : 0.36, 1);
    sprite.userData.formattedName = labelText;
    sprite.userData.pinnedBadgesCount = pins.length;
    sprite.userData.pinnedBadgesKey = getPinnedBadgesSpriteKey(pins);
    return sprite;
}

export function createReactionFloatSprite(emoji = '🙏') {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx2d = canvas.getContext('2d');
    if (ctx2d) {
        ctx2d.clearRect(0, 0, 96, 96);
        ctx2d.beginPath();
        ctx2d.arc(48, 48, 38, 0, Math.PI * 2);
        ctx2d.fillStyle = 'rgba(255, 250, 244, 0.94)';
        ctx2d.fill();
        ctx2d.strokeStyle = '#EA580C';
        ctx2d.lineWidth = 4;
        ctx2d.stroke();
        ctx2d.font = '44px system-ui, Apple Color Emoji, Segoe UI Emoji, sans-serif';
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'middle';
        ctx2d.fillText(String(emoji || '🙏').slice(0, 4), 48, 51);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        depthTest: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 30;
    sprite.scale.set(0.95, 0.95, 1);
    return sprite;
}

function getKoinoniaAvatarApi() {
    const root = typeof globalThis !== 'undefined'
        ? globalThis
        : (typeof window !== 'undefined' ? window : null);
    if (!root || !root.KoinoniaAvatar || typeof root.KoinoniaAvatar !== 'object') {
        return null;
    }
    return root.KoinoniaAvatar;
}

function canUseKoinoniaAvatarBuilder(avatarApi, threeRef = THREE) {
    return Boolean(
        avatarApi
        && typeof avatarApi.buildAvatarParts === 'function'
        && typeof avatarApi.applyAvatarAppearance === 'function'
        && threeRef
        && typeof threeRef.Group === 'function'
        && typeof threeRef.BoxGeometry === 'function'
        && typeof threeRef.DodecahedronGeometry === 'function'
    );
}

function isSameAvatarConfig(a, b) {
    if (!a || !b) return false;
    const aPins = Array.isArray(a.pinnedBadges) ? a.pinnedBadges.map((p) => (typeof p === 'string' ? p : (p && p.slug) || '')).join('|') : '';
    const bPins = Array.isArray(b.pinnedBadges) ? b.pinnedBadges.map((p) => (typeof p === 'string' ? p : (p && p.slug) || '')).join('|') : '';
    const aReg = Array.isArray(a.regaliaIds) ? a.regaliaIds.join('|') : '';
    const bReg = Array.isArray(b.regaliaIds) ? b.regaliaIds.join('|') : '';
    return a.robeColor === b.robeColor
        && a.hairStyle === b.hairStyle
        && a.hairColor === b.hairColor
        && a.skinTone === b.skinTone
        && a.accessory === b.accessory
        && (a.headwear || 'none') === (b.headwear || 'none')
        && (a.backGear || 'none') === (b.backGear || 'none')
        && (a.aura || 'none') === (b.aura || 'none')
        && aPins === bPins
        && aReg === bReg;
}

export function createPilgrimAvatar({
    name = 'Friend',
    colorIndex = 0,
    isSelf = false,
    seated = true,
    youthId = null,
    actorKey = null,
    showNameTag = true,
    avatar = null,
    pinnedBadges = []
} = {}) {
    const palette = AVATAR_CLOAK_PALETTE[Math.abs(Number(colorIndex) || 0) % AVATAR_CLOAK_PALETTE.length];
    const group = new THREE.Group();
    group.userData.isPilgrimAvatar = true;
    group.userData.isSelf = Boolean(isSelf);
    if (youthId !== null && youthId !== undefined) {
        group.userData.avatarYouthId = Number(youthId);
    }
    group.userData.peerActorKey = actorKey ? String(actorKey) : null;
    group.userData.peerName = formatAvatarFirstName(name);
    group.userData.peerAvatar = avatar && typeof avatar === 'object' ? { ...avatar } : null;

    const bodyPivot = new THREE.Group();
    group.add(bodyPivot);

    // Legs / Boots (articulated for seated vs walking animation)
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.88, flatShading: true });
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.15, 0.44, 0);
    const leftBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.44, 6), bootMat);
    leftBoot.position.y = -0.22;
    leftLeg.add(leftBoot);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.15, 0.44, 0);
    const rightBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.44, 6), bootMat);
    rightBoot.position.y = -0.22;
    rightLeg.add(rightBoot);

    bodyPivot.add(leftLeg, rightLeg);

    // v172 — Reuse window.KoinoniaAvatar when loaded (safe deterministic legacy fallback otherwise)
    const avatarApi = getKoinoniaAvatarApi();
    let avatarParts = null;
    let avatarConfig = null;
    let activeAccentHex = palette.hex;
    let head = null;
    let staffGroup = null;
    let lanternBulb = null;

    if (canUseKoinoniaAvatarBuilder(avatarApi, THREE)) {
        const robeList = Array.isArray(avatarApi.AVATAR_ROBE_COLORS) && avatarApi.AVATAR_ROBE_COLORS.length > 0
            ? avatarApi.AVATAR_ROBE_COLORS
            : null;
        const seedConfig = (avatar && typeof avatar === 'object')
            ? avatar
            : (!isSelf && robeList
                ? { robeColor: robeList[Math.abs(Number(colorIndex) || 0) % robeList.length] }
                : null);
        avatarConfig = typeof avatarApi.sanitize === 'function' ? avatarApi.sanitize(seedConfig) : seedConfig;
        if (avatarConfig && typeof avatarApi.getRobeHex === 'function') {
            activeAccentHex = avatarApi.getRobeHex(avatarConfig.robeColor);
        }
        avatarParts = avatarApi.buildAvatarParts(THREE, avatarConfig, {
            castShadow: true,
            receiveShadow: false,
            scale: 1.52
        });
        avatarParts.position.set(0, 0.36, 0);
        bodyPivot.add(avatarParts);

        const refs = avatarParts.userData && avatarParts.userData.koinoniaAvatar && avatarParts.userData.koinoniaAvatar.refs;
        head = (refs && refs.headGroup) || bodyPivot;
        staffGroup = (refs && refs.accessoryGroup) || null;
    } else {
        // Deterministic fallback stylized pilgrim cloak body
        const cloak = new THREE.Mesh(
            new THREE.ConeGeometry(0.42, 0.98, 7),
            new THREE.MeshStandardMaterial({
                color: palette.cloak,
                emissive: isSelf ? palette.cloak : 0x000000,
                emissiveIntensity: isSelf ? 0.16 : 0,
                roughness: 0.76,
                flatShading: true
            })
        );
        cloak.position.y = 0.82;
        cloak.castShadow = true;
        bodyPivot.add(cloak);

        // Warm Scarf Collar
        const scarf = new THREE.Mesh(
            new THREE.TorusGeometry(0.24, 0.072, 6, 12),
            new THREE.MeshStandardMaterial({ color: palette.scarf, roughness: 0.62 })
        );
        scarf.rotation.x = Math.PI / 2;
        scarf.position.y = 1.24;
        bodyPivot.add(scarf);

        // Head + Hood
        head = new THREE.Mesh(
            new THREE.SphereGeometry(0.24, 10, 8),
            new THREE.MeshStandardMaterial({ color: 0xfde6c4, roughness: 0.68 })
        );
        head.position.y = 1.5;
        head.castShadow = true;
        bodyPivot.add(head);

        const hood = new THREE.Mesh(
            new THREE.ConeGeometry(0.31, 0.38, 7),
            new THREE.MeshStandardMaterial({ color: palette.hood, roughness: 0.8, flatShading: true })
        );
        hood.position.set(0, 1.69, -0.04);
        hood.rotation.x = -0.22;
        bodyPivot.add(hood);

        // Pilgrim Lantern Staff
        staffGroup = new THREE.Group();
        staffGroup.position.set(0.36, 0.88, 0.14);
        const stick = new THREE.Mesh(
            new THREE.CylinderGeometry(0.032, 0.04, 1.48, 5),
            new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.9 })
        );
        lanternBulb = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.14, 0),
            new THREE.MeshStandardMaterial({
                color: palette.lantern,
                emissive: palette.cloak,
                emissiveIntensity: isSelf ? 1.55 : 1.05,
                roughness: 0.2
            })
        );
        lanternBulb.position.set(0, 0.62, 0.12);
        staffGroup.add(stick, lanternBulb);
        bodyPivot.add(staffGroup);
    }

    // Subtle ground highlight ring for signed-in player
    let selfHalo = null;
    if (isSelf) {
        selfHalo = new THREE.Mesh(
            new THREE.RingGeometry(0.46, 0.62, 22),
            new THREE.MeshBasicMaterial({
                color: 0xfdba74,
                transparent: true,
                opacity: 0.62,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        selfHalo.rotation.x = -Math.PI / 2;
        selfHalo.position.y = 0.05;
        group.add(selfHalo);
    }

    let formattedName = formatAvatarFirstName(name);
    let currentPinnedBadges = normalizePinnedBadgesForSprite(pinnedBadges);
    let currentPinnedKey = getPinnedBadgesSpriteKey(currentPinnedBadges);
    let nameSprite = createAvatarNameSprite(formattedName, activeAccentHex, isSelf, currentPinnedBadges);
    nameSprite.position.set(0, currentPinnedBadges.length > 0 ? 2.40 : 2.24, 0);
    nameSprite.visible = Boolean(showNameTag);
    group.add(nameSprite);

    // Invisible tap collider for reliable tap-to-inspect picking on BOTH teammates AND local player
    const tapCollider = new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.58, 2.15, 8),
        new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0,
            depthWrite: false
        })
    );
    tapCollider.position.y = 1.05;
    tapCollider.userData.isAvatarHitbox = true;
    tapCollider.userData.isLocalSelf = Boolean(isSelf);
    if (youthId !== null && youthId !== undefined) {
        tapCollider.userData.avatarYouthId = Number(youthId);
    }
    group.add(tapCollider);

    const rebuildNameSprite = () => {
        const prevVisible = nameSprite ? Boolean(nameSprite.visible) : true;
        if (nameSprite) {
            group.remove(nameSprite);
            disposeObjectTree(nameSprite);
        }
        nameSprite = createAvatarNameSprite(avatarHandle.formattedName, activeAccentHex, isSelf, currentPinnedBadges);
        nameSprite.position.set(0, currentPinnedBadges.length > 0 ? 2.40 : 2.24, 0);
        nameSprite.visible = prevVisible;
        group.add(nameSprite);
        avatarHandle.nameSprite = nameSprite;
    };

    const avatarHandle = {
        group,
        bodyPivot,
        leftLeg,
        rightLeg,
        head,
        staffGroup,
        lanternBulb,
        selfHalo,
        tapCollider,
        localAvatarHitMesh: isSelf ? tapCollider : null,
        nameSprite,
        palette,
        formattedName,
        pinnedBadges: currentPinnedBadges,
        avatarParts,
        avatarConfig,
        previewYawOffset: 0,
        setPose(poseMode, t = 0, phase = 0) {
            const pinLift = currentPinnedBadges.length > 0 ? 0.16 : 0;
            if (poseMode === 'seated') {
                bodyPivot.position.y = 0.18 + Math.sin(t * 2.1 + phase) * 0.025;
                bodyPivot.rotation.z = Math.sin(t * 1.4 + phase) * 0.035;
                leftLeg.rotation.x = -Math.PI * 0.42;
                rightLeg.rotation.x = -Math.PI * 0.42;
                if (!avatarParts && staffGroup) staffGroup.rotation.x = -0.18;
                if (head && head !== bodyPivot) head.rotation.x = Math.sin(t * 1.7 + phase) * 0.04;
                nameSprite.position.y = 2.22 + pinLift + Math.sin(t * 2.1 + phase) * 0.025;
            } else if (poseMode === 'walking') {
                const stride = Math.sin(t * 14.5 + phase);
                const bob = Math.abs(stride) * 0.17;
                bodyPivot.position.y = bob;
                bodyPivot.rotation.z = stride * 0.08;
                leftLeg.rotation.x = stride * 0.72;
                rightLeg.rotation.x = -stride * 0.72;
                if (!avatarParts && staffGroup) staffGroup.rotation.x = -stride * 0.42;
                if (head && head !== bodyPivot) head.rotation.x = 0.05;
                nameSprite.position.y = 2.32 + pinLift + bob;
            } else {
                // standing idle
                bodyPivot.position.y = Math.sin(t * 2.4 + phase) * 0.03;
                bodyPivot.rotation.z = 0;
                leftLeg.rotation.x = 0;
                rightLeg.rotation.x = 0;
                if (!avatarParts && staffGroup) staffGroup.rotation.x = Math.sin(t * 1.8 + phase) * 0.05;
                if (head && head !== bodyPivot) head.rotation.x = 0;
                nameSprite.position.y = 2.28 + pinLift + Math.sin(t * 2.4 + phase) * 0.03;
            }
            const api = getKoinoniaAvatarApi();
            if (avatarParts && api && typeof api.animateAvatarFlair === 'function') {
                api.animateAvatarFlair(avatarParts, t, false);
            }
        },
        setPreviewYawOffset(rad = 0) {
            const safeRad = Number.isFinite(Number(rad)) ? Number(rad) : 0;
            avatarHandle.previewYawOffset = safeRad;
            bodyPivot.rotation.y = safeRad;
            return safeRad;
        },
        setAvatarAppearance(nextConfig) {
            const api = getKoinoniaAvatarApi();
            if (!api || !avatarParts || typeof api.applyAvatarAppearance !== 'function') {
                return avatarConfig;
            }
            const nextSanitized = typeof api.sanitize === 'function' ? api.sanitize(nextConfig) : nextConfig;
            if (isSameAvatarConfig(avatarConfig, nextSanitized)) {
                return avatarConfig;
            }
            avatarConfig = api.applyAvatarAppearance(avatarParts, THREE, nextSanitized);
            avatarHandle.avatarConfig = avatarConfig;
            if (avatarConfig && typeof api.getRobeHex === 'function') {
                activeAccentHex = api.getRobeHex(avatarConfig.robeColor);
            }
            return avatarConfig;
        },
        setPinnedBadges(nextPinnedBadges = []) {
            const nextNorm = normalizePinnedBadgesForSprite(nextPinnedBadges);
            const nextKey = getPinnedBadgesSpriteKey(nextNorm);
            if (nextKey === currentPinnedKey) return false;
            currentPinnedBadges = nextNorm;
            currentPinnedKey = nextKey;
            avatarHandle.pinnedBadges = currentPinnedBadges;
            rebuildNameSprite();
            const api = getKoinoniaAvatarApi();
            if (avatarParts && api && typeof api.applyAvatarAppearance === 'function') {
                const merged = { ...(avatarConfig || {}), pinnedBadges: currentPinnedBadges.map((b) => b.slug) };
                avatarConfig = api.applyAvatarAppearance(avatarParts, THREE, merged);
                avatarHandle.avatarConfig = avatarConfig;
            }
            return true;
        },
        setNameVisible(visible) {
            if (nameSprite) nameSprite.visible = Boolean(visible);
        },
        setName(nextRawName) {
            const nextFormatted = formatAvatarFirstName(nextRawName);
            if (nextFormatted === avatarHandle.formattedName) return false;
            avatarHandle.formattedName = nextFormatted;
            rebuildNameSprite();
            return true;
        },
        dispose() {
            const api = getKoinoniaAvatarApi();
            if (avatarParts) {
                if (avatarParts.parent) {
                    avatarParts.parent.remove(avatarParts);
                }
                if (api && typeof api.disposeAvatarParts === 'function') {
                    api.disposeAvatarParts(avatarParts);
                } else {
                    disposeObjectTree(avatarParts);
                }
                avatarParts = null;
                avatarHandle.avatarParts = null;
            }
            disposeObjectTree(group);
        }
    };

    avatarHandle.setPose(seated ? 'seated' : 'standing', 0, 0);
    return avatarHandle;
}

// ============================================================================
// v169–v183 — Bridge-Aware Animated Character Walk-to-Landmark Controller
// ============================================================================
const S_MAP = WORLD_LAYOUT_SPREAD;
const ISLET_BRIDGE_ROUTES = Object.freeze({
    alpha_youth_pier: Object.freeze({
        entry: Object.freeze([-10.6 * S_MAP, 0.56, -8.5 * S_MAP]),
        mid: Object.freeze([-12.2 * S_MAP, 0.84, -9.7 * S_MAP]),
        exit: Object.freeze([-13.8 * S_MAP, 0.62, -10.9 * S_MAP]),
        arrival: Object.freeze([-14.05 * S_MAP, 0.62, -11.1 * S_MAP]),
        lookAt: Object.freeze([-14.5 * S_MAP, -11.5 * S_MAP])
    }),
    youth_hangout_cove: Object.freeze({
        entry: Object.freeze([-9.4 * S_MAP, 0.56, 9.4 * S_MAP]),
        mid: Object.freeze([-10.7 * S_MAP, 0.84, 10.7 * S_MAP]),
        exit: Object.freeze([-12.0 * S_MAP, 0.62, 12.0 * S_MAP]),
        arrival: Object.freeze([-12.25 * S_MAP, 0.62, 12.25 * S_MAP]),
        lookAt: Object.freeze([-12.5 * S_MAP, 12.5 * S_MAP])
    }),
    outreach_lighthouse: Object.freeze({
        entry: Object.freeze([11.8 * S_MAP, 0.56, -10.8 * S_MAP]),
        mid: Object.freeze([13.9 * S_MAP, 0.86, -12.25 * S_MAP]),
        exit: Object.freeze([16.0 * S_MAP, 0.62, -13.7 * S_MAP]),
        arrival: Object.freeze([16.9 * S_MAP, 0.56, -14.35 * S_MAP]),
        lookAt: Object.freeze([18.5 * S_MAP, -15.5 * S_MAP])
    }),
    'torchbearer-town': Object.freeze({
        entry: Object.freeze([21.6, 0.56, 3.55]),
        mid: Object.freeze([25.3, 0.90, 4.2]),
        exit: Object.freeze([28.9, 0.58, 4.82]),
        arrival: Object.freeze([31.8, 0.58, 5.3]),
        lookAt: Object.freeze([24.0 * S_MAP, 4.0 * S_MAP])
    })
});

const MAIN_LANDMARK_ARRIVALS = Object.freeze({
    alpha_youth_day: Object.freeze({ arrival: [0, 0.72, -12.9 * S_MAP], lookAt: [0, -15.5 * S_MAP] }),
    saturday_gig_plaza: Object.freeze({ arrival: [10.8 * S_MAP, 0.56, -3.5 * S_MAP], lookAt: [13.5 * S_MAP, -4.5 * S_MAP] }),
    fire_circle_ridge: Object.freeze({ arrival: [9.3 * S_MAP, 0.70, 8.5 * S_MAP], lookAt: [11.5 * S_MAP, 10.5 * S_MAP] }),
    ministry_harbor: Object.freeze({ arrival: [-11.8 * S_MAP, 0.56, 0.4 * S_MAP], lookAt: [-14.5 * S_MAP, 0.5 * S_MAP] }),
    'sports-fest-grounds': Object.freeze({ arrival: [-1.7 * S_MAP, 0.56, 10.6 * S_MAP], lookAt: [-2.0 * S_MAP, 13.2 * S_MAP] })
});

function segmentMinDistToOrigin2D(ax, az, bx, bz) {
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 1e-6) return Math.hypot(ax, az);
    const t = Math.max(0, Math.min(1, -(ax * dx + az * dz) / lenSq));
    const px = ax + dx * t;
    const pz = az + dz * t;
    return Math.hypot(px, pz);
}

export function buildIslandWalkPath(fromPos, fromSlug, targetPlace, seat0) {
    const homeSeat = seat0 || { x: 1.49, y: CAMPFIRE_SEAT_SURFACE_Y, z: 3.6, facingY: Math.atan2(-1.49, -3.6) };
    const startPt = [
        Number(fromPos && fromPos.x) || homeSeat.x,
        Number(fromPos && fromPos.y) || homeSeat.y,
        Number(fromPos && fromPos.z) || homeSeat.z
    ];
    const slug = targetPlace ? String(targetPlace.slug || '') : 'home_sanctuary';
    const isReturnHome = !targetPlace || slug === 'home_sanctuary' || targetPlace.districtType === 'home';

    const waypoints = [startPt];

    // Step A: If currently on an islet, walk back across its bridge onto the main island first
    const originBridge = fromSlug && fromSlug !== slug ? ISLET_BRIDGE_ROUTES[fromSlug] : null;
    if (originBridge) {
        waypoints.push([...originBridge.exit], [...originBridge.mid], [...originBridge.entry]);
    }

    // Determine main-island entry point & final destination
    let mainDest = [homeSeat.x, homeSeat.y, homeSeat.z];
    let arrivalFacingY = homeSeat.facingY;
    const targetBridge = !isReturnHome ? ISLET_BRIDGE_ROUTES[slug] : null;

    if (!isReturnHome) {
        if (targetBridge) {
            mainDest = [...targetBridge.entry];
            arrivalFacingY = Math.atan2(
                targetBridge.lookAt[0] - targetBridge.arrival[0],
                targetBridge.lookAt[1] - targetBridge.arrival[2]
            );
        } else if (MAIN_LANDMARK_ARRIVALS[slug]) {
            const spec = MAIN_LANDMARK_ARRIVALS[slug];
            mainDest = [...spec.arrival];
            arrivalFacingY = Math.atan2(spec.lookAt[0] - spec.arrival[0], spec.lookAt[1] - spec.arrival[2]);
        } else {
            const scaled = scalePlaceWorldCoords(targetPlace);
            const px = scaled.x;
            const pz = scaled.z;
            const dist = Math.hypot(px, pz);
            const standDist = Math.max(0, dist - 2.65);
            const ax = dist > 0.1 ? (px / dist) * standDist : 0;
            const az = dist > 0.1 ? (pz / dist) * standDist : 4.8;
            mainDest = [ax, 0.56, az];
            arrivalFacingY = Math.atan2(px - ax, pz - az);
        }
    }

    // Step B: Keep main-island transit clear of the Burning Bush hearth & campfire circle
    const lastPt = waypoints[waypoints.length - 1];
    const minDistOrigin = segmentMinDistToOrigin2D(lastPt[0], lastPt[2], mainDest[0], mainDest[2]);
    const transitDist = Math.hypot(mainDest[0] - lastPt[0], mainDest[2] - lastPt[2]);
    if (transitDist > 1.8 && minDistOrigin < 4.95) {
        const a1 = Math.atan2(lastPt[2], lastPt[0]);
        const a2 = Math.atan2(mainDest[2], mainDest[0]);
        let delta = a2 - a1;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        const midAng = a1 + delta * 0.5;
        const clearRadius = 5.65;
        waypoints.push([Math.cos(midAng) * clearRadius, 0.56, Math.sin(midAng) * clearRadius]);
    }

    waypoints.push(mainDest);

    // Step C: If destination is on an islet, cross its wooden footbridge (never walk through water!)
    if (targetBridge) {
        waypoints.push([...targetBridge.mid], [...targetBridge.exit], [...targetBridge.arrival]);
    }

    return {
        waypoints,
        arrivalFacingY,
        isReturnHome,
        usesBridge: Boolean(originBridge || targetBridge)
    };
}

export function previewLocalAvatar(walkerCtx, config) {
    if (!walkerCtx || !walkerCtx.avatar || typeof walkerCtx.avatar.setAvatarAppearance !== 'function') {
        return null;
    }
    return walkerCtx.avatar.setAvatarAppearance(config);
}

export function setAvatarPreviewYawOffset(walkerCtx, rad = 0, { immediate = false } = {}) {
    const safeRad = Number.isFinite(Number(rad)) ? Number(rad) : 0;
    if (!walkerCtx) return safeRad;
    walkerCtx.previewYawOffset = safeRad;
    if (immediate) {
        walkerCtx.currentPreviewYaw = safeRad;
        if (walkerCtx.avatar && typeof walkerCtx.avatar.setPreviewYawOffset === 'function') {
            walkerCtx.avatar.setPreviewYawOffset(safeRad);
        }
    }
    return safeRad;
}

export const DUST_PUFF_POOL_SIZE = 14;

/**
 * v238 — Lightweight Pooled Cartoon Running Dust Puff System.
 * Reuses a fixed pool of 14 low-poly icosahedron/sphere puff meshes with zero
 * per-frame allocations, automatically disabled in Eco Mode, and 100% GPU-disposed
 * on teardown.
 */
export function createRunningDustPuffPool(threeRef = THREE, parentGroup = null, opts = {}) {
    const T = (threeRef && typeof threeRef.Group === 'function') ? threeRef : THREE;
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const poolSize = DUST_PUFF_POOL_SIZE;
    let ecoMode = Boolean(cfg.ecoGraphics || cfg.ecoMode || String(cfg.graphicsMode || '') === 'eco');
    let disposed = false;
    let cursor = 0;
    let totalEmitted = 0;

    const group = new T.Group();
    group.name = 'RunningDustPuffPool';
    group.userData.isRunningDustPuffPool = true;
    if (parentGroup && typeof parentGroup.add === 'function') {
        parentGroup.add(group);
    }

    const puffGeo = typeof T.IcosahedronGeometry === 'function'
        ? new T.IcosahedronGeometry(0.145, 0)
        : (typeof T.DodecahedronGeometry === 'function'
            ? new T.DodecahedronGeometry(0.145, 0)
            : new T.SphereGeometry(0.145, 6, 5));

    const slots = new Array(poolSize);
    const meshes = new Array(poolSize);
    const mats = new Array(poolSize);

    const MatCtor = typeof T.MeshStandardMaterial === 'function' ? T.MeshStandardMaterial : T.MeshBasicMaterial;
    for (let i = 0; i < poolSize; i += 1) {
        const mat = new MatCtor({
            color: 0xFFFDF8,
            emissive: 0xFFF7ED,
            emissiveIntensity: 0.14,
            roughness: 0.92,
            metalness: 0.0,
            flatShading: true,
            transparent: true,
            opacity: 0,
            depthWrite: false
        });
        const mesh = new T.Mesh(puffGeo, mat);
        mesh.name = `RunningDustPuff_${i}`;
        mesh.visible = false;
        mesh.scale.set(0.01, 0.01, 0.01);
        group.add(mesh);
        mats[i] = mat;
        meshes[i] = mesh;
        slots[i] = {
            active: false,
            age: 0,
            duration: 0.5,
            vx: 0,
            vy: 0,
            vz: 0,
            spinY: 0,
            baseScale: 0.45
        };
    }

    function emit(x, y, z, dirX = 0, dirZ = 0) {
        if (disposed || ecoMode) return false;
        const idx = cursor;
        cursor = (cursor + 1) % poolSize;
        totalEmitted += 1;

        const slot = slots[idx];
        const mesh = meshes[idx];
        const mat = mats[idx];

        const sideSign = (totalEmitted & 1) === 0 ? 1 : -1;
        const perpX = -dirZ * sideSign * 0.12;
        const perpZ = dirX * sideSign * 0.12;

        mesh.position.set(
            (Number(x) || 0) - dirX * 0.24 + perpX,
            (Number(y) || 0) + 0.12,
            (Number(z) || 0) - dirZ * 0.24 + perpZ
        );
        mesh.rotation.set(0.2 * (idx % 3), idx * 0.85, 0.15 * sideSign);
        slot.baseScale = 0.42 + (idx % 3) * 0.08;
        mesh.scale.set(slot.baseScale, slot.baseScale * 0.86, slot.baseScale);
        mesh.visible = true;
        mat.opacity = 0.84;

        slot.active = true;
        slot.age = 0;
        slot.duration = 0.46 + (idx % 4) * 0.04;
        slot.vx = -dirX * 0.45 + perpX * 1.4;
        slot.vy = 0.48 + (idx % 3) * 0.09;
        slot.vz = -dirZ * 0.45 + perpZ * 1.4;
        slot.spinY = sideSign * (1.8 + (idx % 3) * 0.5);
        return true;
    }

    function update(dt = 0.016) {
        if (disposed) return 0;
        const stepDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
        let activeCount = 0;
        for (let i = 0; i < poolSize; i += 1) {
            const slot = slots[i];
            if (!slot.active) continue;
            slot.age += stepDt;
            const u = slot.age / slot.duration;
            const mesh = meshes[i];
            const mat = mats[i];
            if (u >= 1 || ecoMode) {
                slot.active = false;
                mesh.visible = false;
                mat.opacity = 0;
                continue;
            }
            activeCount += 1;
            const damp = Math.max(0.2, 1 - u * 0.65);
            mesh.position.x += slot.vx * damp * stepDt;
            mesh.position.y += slot.vy * damp * stepDt;
            mesh.position.z += slot.vz * damp * stepDt;
            mesh.rotation.y += slot.spinY * stepDt;

            const grow = slot.baseScale + u * 0.96;
            mesh.scale.set(grow, grow * (0.86 + u * 0.14), grow);
            mat.opacity = Math.max(0, (1 - u) * (1 - u * 0.28) * 0.84);
        }
        return activeCount;
    }

    function setEcoMode(nextEco) {
        ecoMode = Boolean(nextEco);
        if (ecoMode) {
            for (let i = 0; i < poolSize; i += 1) {
                slots[i].active = false;
                meshes[i].visible = false;
                mats[i].opacity = 0;
            }
        }
        return ecoMode;
    }

    function getActiveCount() {
        let count = 0;
        for (let i = 0; i < poolSize; i += 1) {
            if (slots[i].active) count += 1;
        }
        return count;
    }

    function dispose() {
        if (disposed) return;
        disposed = true;
        if (group.parent && typeof group.parent.remove === 'function') {
            group.parent.remove(group);
        }
        if (puffGeo && typeof puffGeo.dispose === 'function') {
            puffGeo.dispose();
        }
        for (let i = 0; i < mats.length; i += 1) {
            if (mats[i] && typeof mats[i].dispose === 'function') {
                mats[i].dispose();
            }
        }
        if (Array.isArray(group.children)) {
            group.children.length = 0;
        }
    }

    return {
        poolSize,
        group,
        meshes,
        slots,
        isEcoMode: () => ecoMode,
        getTotalEmitted: () => totalEmitted,
        getActiveCount,
        setEcoMode,
        emit,
        update,
        dispose
    };
}

export function createPlayerWalkerController({ avatar, seat0, parentGroup, ecoGraphics = false }) {
    const sparkleGroup = new THREE.Group();
    if (parentGroup) {
        parentGroup.add(sparkleGroup);
    }
    const dustPuffs = createRunningDustPuffPool(THREE, parentGroup, { ecoGraphics: Boolean(ecoGraphics) });

    if (avatar && seat0) {
        avatar.group.position.set(seat0.x, seat0.y, seat0.z);
        avatar.group.rotation.y = seat0.facingY;
        avatar.setPose('seated', 0, 0);
    }

    return {
        avatar,
        seat0,
        sparkleGroup,
        dustPuffs,
        sparkles: [],
        state: 'seated', // 'seated' | 'walking' | 'standing'
        currentSeatIndex: seat0 ? Number(seat0.index) || 0 : 0,
        currentSlug: 'home_sanctuary',
        activeWalk: null,
        footstepCooldown: 0,
        dustPuffCooldown: 0,
        previewYawOffset: 0,
        currentPreviewYaw: 0,
        avatarPreviewActive: false,
        setEcoMode(isEco) {
            if (dustPuffs && typeof dustPuffs.setEcoMode === 'function') {
                dustPuffs.setEcoMode(Boolean(isEco));
            }
        },
        previewLocalAvatar(config) {
            return previewLocalAvatar(this, config);
        },
        setAvatarPreviewYawOffset(rad = 0, opts = {}) {
            return setAvatarPreviewYawOffset(this, rad, opts);
        },
        dispose() {
            if (dustPuffs && typeof dustPuffs.dispose === 'function') {
                dustPuffs.dispose();
            }
            while (sparkleGroup.children.length > 0) {
                const c = sparkleGroup.children[0];
                sparkleGroup.remove(c);
                disposeObjectTree(c);
            }
            this.sparkles = [];
            this.activeWalk = null;
            if (avatar && typeof avatar.dispose === 'function') {
                avatar.dispose();
            }
        }
    };
}

function spawnWalkerSparkle(walkerCtx, x, y, z, { isArrival = false, isFootstepRing = false } = {}) {
    if (!walkerCtx || !walkerCtx.sparkleGroup) return;
    if (isFootstepRing && !isArrival) {
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.14, 0.28, 16),
            new THREE.MeshBasicMaterial({
                color: 0xfde68a,
                transparent: true,
                opacity: 0.78,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x, y + 0.06, z);
        walkerCtx.sparkleGroup.add(ring);
        walkerCtx.sparkles.push({
            mesh: ring,
            isRing: true,
            vx: 0,
            vy: 0,
            vz: 0,
            age: 0,
            duration: 0.62
        });
    }
    const count = isArrival ? 8 : 1;
    for (let i = 0; i < count; i += 1) {
        const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const mesh = new THREE.Mesh(
            new THREE.OctahedronGeometry(isArrival ? 0.095 : 0.062, 0),
            new THREE.MeshBasicMaterial({
                color: i % 2 === 0 ? 0xfef08a : 0xfdba74,
                transparent: true,
                opacity: 0.85,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            })
        );
        mesh.position.set(x, y + 0.16, z);
        walkerCtx.sparkleGroup.add(mesh);
        walkerCtx.sparkles.push({
            mesh,
            isRing: false,
            vx: isArrival ? Math.cos(ang) * 1.45 : (Math.random() - 0.5) * 0.35,
            vy: isArrival ? 1.55 + (i % 3) * 0.25 : 0.65,
            vz: isArrival ? Math.sin(ang) * 1.45 : (Math.random() - 0.5) * 0.35,
            age: 0,
            duration: isArrival ? 0.68 : 0.45
        });
    }
}

export function completeActiveWalk(walkerCtx) {
    if (!walkerCtx || !walkerCtx.activeWalk) return null;
    const walk = walkerCtx.activeWalk;
    const finalPt = walk.waypoints[walk.waypoints.length - 1];
    const shouldSit = Boolean(walk.isReturnHome || walk.targetSeatIndex !== null && walk.targetSeatIndex !== undefined);
    if (walkerCtx.avatar && finalPt) {
        walkerCtx.avatar.group.position.set(finalPt[0], finalPt[1], finalPt[2]);
        walkerCtx.avatar.group.rotation.y = walk.arrivalFacingY;
        walkerCtx.avatar.setPose(shouldSit ? 'seated' : 'standing', 0, 0);
    }
    walkerCtx.state = shouldSit ? 'seated' : 'standing';
    walkerCtx.currentSeatIndex = shouldSit
        ? (Number.isInteger(walk.targetSeatIndex) ? walk.targetSeatIndex : (walkerCtx.seat0 ? Number(walkerCtx.seat0.index) || 0 : 0))
        : null;
    walkerCtx.currentSlug = walk.targetSlug || 'home_sanctuary';
    walkerCtx.activeWalk = null;
    if (finalPt) {
        spawnWalkerSparkle(walkerCtx, finalPt[0], finalPt[1], finalPt[2], { isArrival: true });
    }
    const cb = walk.onArrive;
    const place = walk.place;
    if (typeof cb === 'function') {
        cb(place);
    }
    return place;
}

export function startWalkToPlace(walkerCtx, place, { onArrive = null, snapIfSameTarget = true } = {}) {
    if (!walkerCtx || !walkerCtx.avatar) {
        if (typeof onArrive === 'function') onArrive(place);
        return { mode: 'immediate', duration: 0, waypoints: [] };
    }

    const targetSlug = place ? String(place.slug || 'home_sanctuary') : 'home_sanctuary';

    // Repeat tap on the same destination mid-walk immediately snaps to arrival!
    if (snapIfSameTarget && walkerCtx.activeWalk && walkerCtx.activeWalk.targetSlug === targetSlug) {
        if (typeof onArrive === 'function') {
            walkerCtx.activeWalk.onArrive = onArrive;
        }
        completeActiveWalk(walkerCtx);
        return { mode: 'snapped', duration: 0, waypoints: [] };
    }

    const curPos = walkerCtx.avatar.group.position;
    const path = buildIslandWalkPath(curPos, walkerCtx.currentSlug, place, walkerCtx.seat0);

    const segLengths = [];
    let totalLength = 0;
    for (let i = 1; i < path.waypoints.length; i += 1) {
        const a = path.waypoints[i - 1];
        const b = path.waypoints[i];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        segLengths.push(len);
        totalLength += len;
    }

    const targetSeatIdx = path.isReturnHome ? (walkerCtx.seat0 ? Number(walkerCtx.seat0.index) || 0 : 0) : null;

    // Already standing/seated right at destination
    if (totalLength < 0.35) {
        walkerCtx.state = path.isReturnHome ? 'seated' : 'standing';
        walkerCtx.currentSeatIndex = targetSeatIdx;
        walkerCtx.currentSlug = targetSlug;
        walkerCtx.activeWalk = null;
        walkerCtx.avatar.group.rotation.y = path.arrivalFacingY;
        walkerCtx.avatar.setPose(walkerCtx.state, 0, 0);
        spawnWalkerSparkle(walkerCtx, curPos.x, curPos.y, curPos.z, { isArrival: true });
        if (typeof onArrive === 'function') onArrive(place);
        return { mode: 'arrived', duration: 0, waypoints: path.waypoints, usesBridge: path.usesBridge };
    }

    // v183 — Dramatic, readable distance-based walking speed (~5.2 world units/sec, clamped 1.5s..3.8s)
    const duration = Math.max(1.5, Math.min(3.8, totalLength / 5.2));
    const settleDuration = path.isReturnHome ? 0 : 0.18;

    walkerCtx.state = 'walking';
    walkerCtx.currentSeatIndex = null;
    walkerCtx.footstepCooldown = 0;
    walkerCtx.activeWalk = {
        targetSlug,
        targetSeatIndex: targetSeatIdx,
        place,
        waypoints: path.waypoints,
        segLengths,
        totalLength,
        elapsed: 0,
        duration,
        settleElapsed: 0,
        settleDuration,
        arrivalFacingY: path.arrivalFacingY,
        isReturnHome: path.isReturnHome,
        usesBridge: path.usesBridge,
        onArrive
    };
    return {
        mode: 'walking',
        duration,
        settleDuration,
        waypoints: path.waypoints,
        usesBridge: path.usesBridge
    };
}

// ============================================================================
// v170–v183 — Walkable Island & Bridge Bounds, Free-Roam, Seat Picking & Outer Crowd
// ============================================================================
const WALKABLE_BRIDGES = Object.freeze([
    Object.freeze({ slug: 'alpha_youth_pier', ax: -10.6 * S_MAP, az: -8.5 * S_MAP, bx: -13.8 * S_MAP, bz: -10.9 * S_MAP, halfW: 1.35, deckX: -14.5 * S_MAP, deckZ: -11.5 * S_MAP, deckR: 2.85 }),
    Object.freeze({ slug: 'youth_hangout_cove', ax: -9.4 * S_MAP, az: 9.4 * S_MAP, bx: -12.0 * S_MAP, bz: 12.0 * S_MAP, halfW: 1.35, deckX: -12.5 * S_MAP, deckZ: 12.5 * S_MAP, deckR: 2.75 }),
    Object.freeze({ slug: 'outreach_lighthouse', ax: 11.8 * S_MAP, az: -10.8 * S_MAP, bx: 16.0 * S_MAP, bz: -13.7 * S_MAP, halfW: 1.25, deckX: 18.5 * S_MAP, deckZ: -15.5 * S_MAP, deckR: 4.1 }),
    Object.freeze({ slug: 'torchbearer-town', ax: 21.8, az: 3.6, bx: 28.8, bz: 4.8, halfW: 1.45, deckX: 24.0 * S_MAP, deckZ: 4.0 * S_MAP, deckR: 7.1 })
]);

function distanceToSegment2D(px, pz, ax, az, bx, bz) {
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq)) : 0;
    const cx = ax + dx * t;
    const cz = az + dz * t;
    return { dist: Math.hypot(px - cx, pz - cz), frac: t };
}

export function isWalkableIslandPoint(x, z) {
    const r = Math.hypot(x, z);
    if (r >= 2.1 && r <= ISLAND_WALK_RADIUS) return true;
    for (let i = 0; i < WALKABLE_BRIDGES.length; i += 1) {
        const b = WALKABLE_BRIDGES[i];
        const seg = distanceToSegment2D(x, z, b.ax, b.az, b.bx, b.bz);
        if (seg.dist <= b.halfW) return true;
        const deckDist = Math.hypot(x - b.deckX, z - b.deckZ);
        if (deckDist <= b.deckR) {
            // Keep clear of Lighthouse tower base
            if (b.slug === 'outreach_lighthouse' && deckDist < 1.35) return false;
            return true;
        }
    }
    return false;
}

export function getIslandGroundY(x, z) {
    const r = Math.hypot(x, z);
    if (r <= 5.25) return CAMPFIRE_SEAT_SURFACE_Y;
    if (r <= 6.25) {
        const u = (r - 5.25) / 1.0;
        return CAMPFIRE_SEAT_SURFACE_Y * (1 - u) + 0.52 * u;
    }
    for (let i = 0; i < WALKABLE_BRIDGES.length; i += 1) {
        const b = WALKABLE_BRIDGES[i];
        const seg = distanceToSegment2D(x, z, b.ax, b.az, b.bx, b.bz);
        if (seg.dist <= b.halfW + 0.15) {
            return 0.56 + Math.sin(seg.frac * Math.PI) * 0.34;
        }
        if (Math.hypot(x - b.deckX, z - b.deckZ) <= b.deckR + 0.2) {
            return 0.56;
        }
    }
    if (Math.hypot(x, z + 15.5 * S_MAP) < 4.2 || Math.hypot(x - 11.5 * S_MAP, z - 10.5 * S_MAP) < 4.1) {
        return 0.7;
    }
    return 0.52;
}

export function clampWalkableIslandPosition(x, z, prevX = 0, prevZ = 4.5) {
    let nx = Number.isFinite(Number(x)) ? Number(x) : prevX;
    let nz = Number.isFinite(Number(z)) ? Number(z) : prevZ;

    // Prevent stepping inside the Burning Bush stone hearth
    const rCenter = Math.hypot(nx, nz);
    if (rCenter < 2.12) {
        const ang = rCenter > 0.001 ? Math.atan2(nz, nx) : Math.atan2(prevZ, prevX);
        nx = Math.cos(ang) * 2.12;
        nz = Math.sin(ang) * 2.12;
    }

    if (isWalkableIslandPoint(nx, nz)) {
        return { x: nx, y: getIslandGroundY(nx, nz), z: nz };
    }

    // Try sliding along X or Z independently for smooth local shoreline/bridge collision
    // (never allow a large multi-unit jump across open water to slide-teleport onto a detached island)
    if (Math.hypot(nx - prevX, nz - prevZ) <= 4.0) {
        if (isWalkableIslandPoint(nx, prevZ)) {
            return { x: nx, y: getIslandGroundY(nx, prevZ), z: prevZ };
        }
        if (isWalkableIslandPoint(prevX, nz)) {
            return { x: prevX, y: getIslandGroundY(prevX, nz), z: nz };
        }
    }

    // Fallback clamp onto main island rim if previously on main island
    const prevR = Math.hypot(prevX, prevZ);
    if (prevR <= ISLAND_WALK_RADIUS + 0.3) {
        const ang = Math.atan2(nz, nx);
        const cx = Math.cos(ang) * ISLAND_WALK_RADIUS;
        const cz = Math.sin(ang) * ISLAND_WALK_RADIUS;
        return { x: cx, y: getIslandGroundY(cx, cz), z: cz };
    }

    return { x: prevX, y: getIslandGroundY(prevX, prevZ), z: prevZ };
}

export function startWalkToSeat(walkerCtx, seat, { onArrive = null } = {}) {
    if (!walkerCtx || !walkerCtx.avatar || !seat) return null;
    const curPos = walkerCtx.avatar.group.position;
    const startPt = [curPos.x, curPos.y, curPos.z];
    const destPt = [seat.x, seat.y, seat.z];
    const waypoints = [startPt];

    // If on an islet, cross back across its bridge onto main island first
    const originBridge = walkerCtx.currentSlug ? ISLET_BRIDGE_ROUTES[walkerCtx.currentSlug] : null;
    if (originBridge && Math.hypot(curPos.x, curPos.z) > ISLAND_WALK_RADIUS - 0.5) {
        waypoints.push([...originBridge.exit], [...originBridge.mid], [...originBridge.entry]);
    }

    const lastPt = waypoints[waypoints.length - 1];
    const minDist = segmentMinDistToOrigin2D(lastPt[0], lastPt[2], destPt[0], destPt[2]);
    const dist = Math.hypot(destPt[0] - lastPt[0], destPt[2] - lastPt[2]);
    if (dist > 1.2 && minDist < 2.35) {
        const a1 = Math.atan2(lastPt[2], lastPt[0]);
        const a2 = Math.atan2(destPt[2], destPt[0]);
        let delta = a2 - a1;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        const midAng = a1 + delta * 0.5;
        waypoints.push([Math.cos(midAng) * 3.4, CAMPFIRE_SEAT_SURFACE_Y, Math.sin(midAng) * 3.4]);
    }
    waypoints.push(destPt);

    const segLengths = [];
    let totalLength = 0;
    for (let i = 1; i < waypoints.length; i += 1) {
        const a = waypoints[i - 1];
        const b = waypoints[i];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        segLengths.push(len);
        totalLength += len;
    }

    if (totalLength < 0.35) {
        walkerCtx.avatar.group.position.set(seat.x, seat.y, seat.z);
        walkerCtx.avatar.group.rotation.y = seat.facingY;
        walkerCtx.state = 'seated';
        walkerCtx.currentSeatIndex = seat.index;
        walkerCtx.currentSlug = 'home_sanctuary';
        walkerCtx.activeWalk = null;
        walkerCtx.avatar.setPose('seated', 0, 0);
        spawnWalkerSparkle(walkerCtx, seat.x, seat.y, seat.z, { isArrival: true });
        if (typeof onArrive === 'function') onArrive(seat);
        return { mode: 'arrived', seatIndex: seat.index, duration: 0 };
    }

    const duration = Math.max(0.45, Math.min(1.25, 0.35 + totalLength * 0.08));
    walkerCtx.state = 'walking';
    walkerCtx.currentSeatIndex = null;
    walkerCtx.footstepCooldown = 0;
    walkerCtx.activeWalk = {
        targetSlug: 'home_sanctuary',
        targetSeatIndex: seat.index,
        place: seat,
        waypoints,
        segLengths,
        totalLength,
        elapsed: 0,
        duration,
        arrivalFacingY: seat.facingY,
        isReturnHome: true,
        usesBridge: Boolean(originBridge),
        onArrive
    };
    return { mode: 'walking', seatIndex: seat.index, duration };
}

export function startWalkToPoint(walkerCtx, targetX, targetZ, { onArrive = null } = {}) {
    if (!walkerCtx || !walkerCtx.avatar) return null;
    const curPos = walkerCtx.avatar.group.position;
    const clamped = clampWalkableIslandPosition(targetX, targetZ, curPos.x, curPos.z);
    const startPt = [curPos.x, curPos.y, curPos.z];
    const destPt = [clamped.x, clamped.y, clamped.z];
    const waypoints = [startPt];

    const minDist = segmentMinDistToOrigin2D(startPt[0], startPt[2], destPt[0], destPt[2]);
    const dist = Math.hypot(destPt[0] - startPt[0], destPt[2] - startPt[2]);
    if (dist > 1.2 && minDist < 2.25) {
        const a1 = Math.atan2(startPt[2], startPt[0]);
        const a2 = Math.atan2(destPt[2], destPt[0]);
        let delta = a2 - a1;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        const midAng = a1 + delta * 0.5;
        waypoints.push([Math.cos(midAng) * 3.1, CAMPFIRE_SEAT_SURFACE_Y, Math.sin(midAng) * 3.1]);
    }
    waypoints.push(destPt);

    const segLengths = [];
    let totalLength = 0;
    for (let i = 1; i < waypoints.length; i += 1) {
        const a = waypoints[i - 1];
        const b = waypoints[i];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        segLengths.push(len);
        totalLength += len;
    }

    if (totalLength < 0.25) {
        walkerCtx.state = 'standing';
        walkerCtx.currentSeatIndex = null;
        walkerCtx.activeWalk = null;
        if (typeof onArrive === 'function') onArrive(clamped);
        return { mode: 'arrived', target: clamped, duration: 0 };
    }

    const duration = Math.max(0.35, Math.min(1.6, totalLength / 5.4));
    const arrivalFacingY = Math.atan2(destPt[0] - startPt[0], destPt[2] - startPt[2]);
    walkerCtx.state = 'walking';
    walkerCtx.currentSeatIndex = null;
    walkerCtx.currentSlug = null;
    walkerCtx.footstepCooldown = 0;
    walkerCtx.activeWalk = {
        targetSlug: null,
        targetSeatIndex: null,
        place: clamped,
        waypoints,
        segLengths,
        totalLength,
        elapsed: 0,
        duration,
        arrivalFacingY,
        isReturnHome: false,
        usesBridge: false,
        onArrive
    };
    return { mode: 'walking', target: clamped, duration };
}

export function stepFreeRoamWalker(walkerCtx, moveX, moveZ, dt, t, speed = 5.4) {
    if (!walkerCtx || !walkerCtx.avatar) return false;
    const mag = Math.hypot(moveX, moveZ);
    if (mag < 0.04) return false;

    const stepDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    const nx = moveX / Math.max(1, mag);
    const nz = moveZ / Math.max(1, mag);
    const pos = walkerCtx.avatar.group.position;
    const next = clampWalkableIslandPosition(
        pos.x + nx * speed * stepDt,
        pos.z + nz * speed * stepDt,
        pos.x,
        pos.z
    );

    walkerCtx.activeWalk = null;
    walkerCtx.state = 'walking';
    walkerCtx.currentSeatIndex = null;
    walkerCtx.currentSlug = null;
    pos.set(next.x, next.y, next.z);

    const desiredY = Math.atan2(nx, nz);
    let deltaY = desiredY - walkerCtx.avatar.group.rotation.y;
    while (deltaY > Math.PI) deltaY -= Math.PI * 2;
    while (deltaY < -Math.PI) deltaY += Math.PI * 2;
    walkerCtx.avatar.group.rotation.y += deltaY * Math.min(1, stepDt * 14);
    walkerCtx.avatar.setPose('walking', t, 0);

    walkerCtx.footstepCooldown -= stepDt;
    if (walkerCtx.footstepCooldown <= 0) {
        walkerCtx.footstepCooldown = 0.22;
        spawnWalkerSparkle(walkerCtx, next.x, next.y, next.z, { isArrival: false });
    }
    if (walkerCtx.dustPuffs) {
        walkerCtx.dustPuffCooldown = (walkerCtx.dustPuffCooldown || 0) - stepDt;
        if (walkerCtx.dustPuffCooldown <= 0) {
            walkerCtx.dustPuffCooldown = 0.14;
            walkerCtx.dustPuffs.emit(next.x, next.y, next.z, nx, nz);
        }
        walkerCtx.dustPuffs.update(stepDt);
    }
    return true;
}

// ============================================================================
// v170 — Outer Meadow Crowd Ring (Members 13–48 via THREE.InstancedMesh)
// ============================================================================
export function computeOuterCrowdSlots(count = OUTER_CROWD_MAX) {
    const slots = [];
    const rings = [
        { radius: 8.4, target: Math.min(18, count), offset: 0.14 },
        { radius: 10.2, target: Math.max(0, count - 18), offset: 0.31 }
    ];
    for (let rIdx = 0; rIdx < rings.length; rIdx += 1) {
        const ring = rings[rIdx];
        const attempts = ring.target + 6;
        let placed = 0;
        for (let i = 0; i < attempts && placed < ring.target; i += 1) {
            const ang = ring.offset + (i / attempts) * Math.PI * 2;
            const sx = Math.cos(ang) * ring.radius;
            const sz = Math.sin(ang) * ring.radius;
            // Keep North Campfire Gate entrance clear
            if (sz < -5.2 && Math.abs(sx) < 2.35) continue;
            // Keep SE Living Water Stream corridor clear
            if (sx > 2.4 && sz > 3.6 && Math.abs(sx - sz * 0.56) < 1.35) continue;
            const facingY = Math.atan2(-sx, -sz);
            slots.push({
                index: slots.length,
                x: Number(sx.toFixed(3)),
                y: 0.52,
                z: Number(sz.toFixed(3)),
                facingY,
                phase: slots.length * 0.71
            });
            placed += 1;
        }
    }
    return slots;
}

export function createOuterCrowdManager(parentGroup, threeRef = THREE) {
    const T = (threeRef && typeof threeRef.Group === 'function') ? threeRef : THREE;
    const group = new T.Group();
    group.userData.isOuterCrowdRing = true;
    if (parentGroup) parentGroup.add(group);

    const slots = computeOuterCrowdSlots(OUTER_CROWD_MAX);
    const dummy = new T.Object3D();
    const colorTmp = new T.Color();

    const cloakGeo = new T.ConeGeometry(0.39, 0.94, 7);
    const cloakMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, flatShading: true });
    const cloakInst = new T.InstancedMesh(cloakGeo, cloakMat, OUTER_CROWD_MAX);
    cloakInst.count = 0;
    cloakInst.userData.isOuterCrowdInstanced = true;

    const headGeo = new T.SphereGeometry(0.22, 8, 6);
    const headMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const headInst = new T.InstancedMesh(headGeo, headMat, OUTER_CROWD_MAX);
    headInst.count = 0;

    const hoodGeo = new T.ConeGeometry(0.28, 0.34, 7);
    const hoodMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, flatShading: true });
    const hoodInst = new T.InstancedMesh(hoodGeo, hoodMat, OUTER_CROWD_MAX);
    hoodInst.count = 0;

    group.add(cloakInst, headInst, hoodInst);

    // Single reusable floating name pill shown ONLY when an outer crowd avatar is tapped or nearby
    let focusNameSprite = null;
    let focusYouthId = null;

    const manager = {
        group,
        slots,
        cloakInst,
        headInst,
        hoodInst,
        activeMembers: [],
        sync(outerMembers = []) {
            const avatarApi = getKoinoniaAvatarApi();
            const list = Array.isArray(outerMembers) ? outerMembers.slice(0, slots.length) : [];
            manager.activeMembers = [];
            const n = list.length;
            cloakInst.count = n;
            headInst.count = n;
            hoodInst.count = n;

            for (let i = 0; i < n; i += 1) {
                const m = list[i];
                const slot = slots[i];
                const pal = AVATAR_CLOAK_PALETTE[Math.abs(Number(m.colorIndex) || i) % AVATAR_CLOAK_PALETTE.length];
                const safeName = formatAvatarFirstName(m.firstName || m.displayName || 'Friend');
                const memberAvatar = m && m.avatar && typeof m.avatar === 'object' ? m.avatar : null;
                const robeHex = (avatarApi && typeof avatarApi.getRobeHex === 'function' && memberAvatar && memberAvatar.robeColor)
                    ? avatarApi.getRobeHex(memberAvatar && memberAvatar.robeColor)
                    : pal.hex;
                const robeInt = parseHexToInt(robeHex, pal.cloak);
                const skinHex = (avatarApi && typeof avatarApi.getSkinHex === 'function' && memberAvatar && memberAvatar.skinTone)
                    ? avatarApi.getSkinHex(memberAvatar.skinTone)
                    : '#FDE6C4';
                const skinInt = parseHexToInt(skinHex, 0xfde6c4);
                const hairHex = (avatarApi && typeof avatarApi.getHairHex === 'function' && memberAvatar && memberAvatar.hairColor)
                    ? avatarApi.getHairHex(memberAvatar.hairColor)
                    : null;
                const hoodInt = hairHex
                    ? parseHexToInt(hairHex, pal.hood)
                    : (memberAvatar && memberAvatar.robeColor ? robeInt : pal.hood);

                dummy.position.set(slot.x, slot.y + 0.72, slot.z);
                dummy.rotation.set(0, slot.facingY, 0);
                dummy.scale.set(1, 1, 1);
                dummy.updateMatrix();
                cloakInst.setMatrixAt(i, dummy.matrix);
                colorTmp.setHex(robeInt);
                cloakInst.setColorAt(i, colorTmp);

                dummy.position.set(slot.x, slot.y + 1.36, slot.z);
                dummy.rotation.set(0, slot.facingY, 0);
                dummy.updateMatrix();
                headInst.setMatrixAt(i, dummy.matrix);
                colorTmp.setHex(skinInt);
                headInst.setColorAt(i, colorTmp);

                dummy.position.set(slot.x, slot.y + 1.54, slot.z);
                dummy.rotation.set(-0.18, slot.facingY, 0);
                dummy.updateMatrix();
                hoodInst.setMatrixAt(i, dummy.matrix);
                colorTmp.setHex(hoodInt);
                hoodInst.setColorAt(i, colorTmp);

                const peerKey = String(m.actorKey || m.id || (Number(m.youthId) > 0 ? m.youthId : `outer_${i}`));
                manager.activeMembers.push({
                    actorKey: peerKey,
                    peerActorKey: peerKey,
                    peerName: safeName,
                    peerAvatar: memberAvatar,
                    youthId: Number(m.youthId) > 0 ? Number(m.youthId) : null,
                    firstName: safeName,
                    x: slot.x,
                    y: slot.y,
                    z: slot.z,
                    facingY: slot.facingY,
                    colorIndex: Number(m.colorIndex) || i,
                    hex: robeHex,
                    avatar: memberAvatar,
                    badgeKind: m.badgeKind || (Number(m.youthId) > 0 ? 'member' : 'guest'),
                    ring: 'outer',
                    instanceId: i
                });
            }

            cloakInst.instanceMatrix.needsUpdate = true;
            if (cloakInst.instanceColor) cloakInst.instanceColor.needsUpdate = true;
            headInst.instanceMatrix.needsUpdate = true;
            if (headInst.instanceColor) headInst.instanceColor.needsUpdate = true;
            hoodInst.instanceMatrix.needsUpdate = true;
            if (hoodInst.instanceColor) hoodInst.instanceColor.needsUpdate = true;

            if (focusYouthId !== null && !manager.activeMembers.some((item) => item.actorKey === focusYouthId || item.youthId === focusYouthId)) {
                manager.setFocusMember(null);
            }
        },
        setFocusMember(memberObj) {
            if (!memberObj) {
                focusYouthId = null;
                if (focusNameSprite) focusNameSprite.visible = false;
                return;
            }
            const nextKey = memberObj.actorKey || memberObj.youthId;
            if (focusYouthId === nextKey && focusNameSprite) {
                focusNameSprite.position.set(memberObj.x, memberObj.y + 2.18, memberObj.z);
                focusNameSprite.visible = true;
                return;
            }
            focusYouthId = nextKey;
            if (focusNameSprite) {
                group.remove(focusNameSprite);
                disposeObjectTree(focusNameSprite);
                focusNameSprite = null;
            }
            focusNameSprite = createAvatarNameSprite(memberObj.firstName, memberObj.hex || '#EA580C', false);
            focusNameSprite.position.set(memberObj.x, memberObj.y + 2.18, memberObj.z);
            group.add(focusNameSprite);
        },
        update(t) {
            // Subtle breathing bob for outer crowd (zero per-frame allocations)
            if (cloakInst.count > 0) {
                group.position.y = Math.sin(t * 1.8) * 0.025;
            }
        },
        dispose() {
            if (focusNameSprite) {
                group.remove(focusNameSprite);
                disposeObjectTree(focusNameSprite);
                focusNameSprite = null;
            }
            disposeObjectTree(group);
            manager.activeMembers = [];
        }
    };
    return manager;
}

export function updatePlayerWalk(walkerCtx, dt, t) {
    if (!walkerCtx || !walkerCtx.avatar) return;
    const stepDt = Math.max(0, Math.min(0.1, Number(dt) || 0));

    if (walkerCtx.dustPuffs && typeof walkerCtx.dustPuffs.update === 'function') {
        walkerCtx.dustPuffs.update(stepDt);
    }

    // Update & dispose footstep / arrival sparkles
    for (let i = walkerCtx.sparkles.length - 1; i >= 0; i -= 1) {
        const sp = walkerCtx.sparkles[i];
        sp.age += stepDt;
        const p = sp.age / sp.duration;
        if (p >= 1) {
            walkerCtx.sparkleGroup.remove(sp.mesh);
            disposeObjectTree(sp.mesh);
            walkerCtx.sparkles.splice(i, 1);
            continue;
        }
        if (sp.isRing) {
            const sc = 1 + p * 2.1;
            sp.mesh.scale.set(sc, sc, 1);
            sp.mesh.material.opacity = (1 - p) * 0.72;
        } else {
            sp.mesh.position.x += sp.vx * stepDt;
            sp.mesh.position.y += sp.vy * stepDt;
            sp.mesh.position.z += sp.vz * stepDt;
            sp.vy -= 1.8 * stepDt;
            sp.mesh.rotation.y += stepDt * 6;
            sp.mesh.material.opacity = (1 - p) * 0.95;
            const sc = Math.max(0.1, 1 - p * 0.7);
            sp.mesh.scale.setScalar(sc);
        }
    }

    if (walkerCtx.state === 'walking' && walkerCtx.activeWalk) {
        const walk = walkerCtx.activeWalk;
        walk.elapsed += stepDt;
        const u = Math.min(1, walk.elapsed / Math.max(0.05, walk.duration));
        if (u >= 1) {
            const finalPt = walk.waypoints[walk.waypoints.length - 1];
            if (finalPt) {
                walkerCtx.avatar.group.position.set(finalPt[0], finalPt[1], finalPt[2]);
            }
            walkerCtx.avatar.group.rotation.y = walk.arrivalFacingY;
            walkerCtx.avatar.setPose(walk.isReturnHome ? 'seated' : 'standing', t, 0);
            const settleDur = Number(walk.settleDuration) || 0;
            if (settleDur > 0 && (walk.settleElapsed || 0) < settleDur) {
                walk.settleElapsed = (walk.settleElapsed || 0) + stepDt;
                if (walk.settleElapsed < settleDur) {
                    return;
                }
            }
            completeActiveWalk(walkerCtx);
            return;
        }
        // Smooth ease-in-out cubic
        const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        const targetDist = eased * walk.totalLength;

        let accum = 0;
        let segIdx = 0;
        for (let i = 0; i < walk.segLengths.length; i += 1) {
            if (accum + walk.segLengths[i] >= targetDist || i === walk.segLengths.length - 1) {
                segIdx = i;
                break;
            }
            accum += walk.segLengths[i];
        }
        const segLen = Math.max(0.0001, walk.segLengths[segIdx] || 0.0001);
        const localT = Math.max(0, Math.min(1, (targetDist - accum) / segLen));
        const a = walk.waypoints[segIdx];
        const b = walk.waypoints[segIdx + 1] || a;

        const nx = a[0] + (b[0] - a[0]) * localT;
        const ny = a[1] + (b[1] - a[1]) * localT;
        const nz = a[2] + (b[2] - a[2]) * localT;
        walkerCtx.avatar.group.position.set(nx, ny, nz);

        const dirX = b[0] - a[0];
        const dirZ = b[2] - a[2];
        if (Math.hypot(dirX, dirZ) > 0.02) {
            const desiredY = Math.atan2(dirX, dirZ);
            let deltaY = desiredY - walkerCtx.avatar.group.rotation.y;
            while (deltaY > Math.PI) deltaY -= Math.PI * 2;
            while (deltaY < -Math.PI) deltaY += Math.PI * 2;
            walkerCtx.avatar.group.rotation.y += deltaY * Math.min(1, stepDt * 14);
        }

        walkerCtx.avatar.setPose('walking', t, 0);

        walkerCtx.footstepCooldown -= stepDt;
        if (walkerCtx.footstepCooldown <= 0) {
            walkerCtx.footstepCooldown = 0.22;
            spawnWalkerSparkle(walkerCtx, nx, ny, nz, { isArrival: false, isFootstepRing: true });
        }
        if (walkerCtx.dustPuffs) {
            walkerCtx.dustPuffCooldown = (walkerCtx.dustPuffCooldown || 0) - stepDt;
            if (walkerCtx.dustPuffCooldown <= 0) {
                walkerCtx.dustPuffCooldown = 0.15;
                const dLen = Math.hypot(dirX, dirZ) || 1;
                walkerCtx.dustPuffs.emit(nx, ny, nz, dirX / dLen, dirZ / dLen);
            }
        }
        return;
    }

    // Smoothly ease avatar preview turntable yaw offset (zero per-frame allocations)
    const targetYaw = Number.isFinite(Number(walkerCtx.previewYawOffset)) ? Number(walkerCtx.previewYawOffset) : 0;
    const curYaw = Number.isFinite(Number(walkerCtx.currentPreviewYaw)) ? Number(walkerCtx.currentPreviewYaw) : 0;
    if (Math.abs(targetYaw - curYaw) > 0.0005) {
        const yawLerp = stepDt > 0 ? Math.min(1, 1 - Math.exp(-stepDt * 12)) : 1;
        walkerCtx.currentPreviewYaw = curYaw + (targetYaw - curYaw) * yawLerp;
        if (typeof walkerCtx.avatar.setPreviewYawOffset === 'function') {
            walkerCtx.avatar.setPreviewYawOffset(walkerCtx.currentPreviewYaw);
        }
    } else if (curYaw !== targetYaw) {
        walkerCtx.currentPreviewYaw = targetYaw;
        if (typeof walkerCtx.avatar.setPreviewYawOffset === 'function') {
            walkerCtx.avatar.setPreviewYawOffset(targetYaw);
        }
    }

    const idlePose = walkerCtx.avatarPreviewActive
        ? 'standing'
        : (walkerCtx.state === 'seated' ? 'seated' : 'standing');
    walkerCtx.avatar.setPose(idlePose, t, 0);
}
