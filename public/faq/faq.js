(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v179 Help Center (Koinonia: All-Season Story Rescue —
    // 25 Unique 3D Diorama Worlds across The Good Samaritan, The Lost Sheep, Loaves & Fishes,
    // Road to Emmaus & Parable of the Sower (modular w1b & w2a packs)
    // with Physical Non-Teleport Echo Gates, 3 Lantern Charges, x1-x4 Combo Multiplier, Bonus Relics,
    // Save/Resume Checkpoints, Post-Run/Save/Stop Top Players Standings Pop-up, ✅/◯ Stamp Checkmarks
    // & Hidden Ember Sprite Goal UX alongside untouched 90s Quick Rescue
    // & 2–4P Co-Op; Live-Camera 3D Avatar Customization, Burning Bush 12-Seat Apostles Circle,
    // Sports Fest Grounds & Playable 3D Free-Throw Hoops with Safe Friend Challenges & Real-Life
    // Event Sync, Settings Gear Hub, Free-Roam & Seat Picking, Proximity Safe Greetings, 40+ Smart Crowd,
    // Live Online Circle Seating, Animated Walk-to-Landmark Exploration, Minimal vs. Full HUD View Toggle
    // & Collapsible Dock, Real-Life Community Mirror, Shareable Island Postcards, Matthew 6 Incognito
    // Privacy, Youth-Safe Preset Fellowship, Starry Rest Mode, External Activity Log & Alpha Youth
    // 10-Session Companion) is served by /js/fog-faq.js?v=179. If an outdated cached shell ever executes
    // this legacy script, reload for v179.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
