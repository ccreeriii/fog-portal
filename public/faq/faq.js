(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v190 Help Center (Koinonia Phase 3 Builders Bay 2–4P Co-Op
    // Teamwork Games — Dual-Switch Bridge Crossing, Rising-Tide Lantern Relay & Village Supply
    // Rescue with Friendly Harbor Bot Pip & 6 preset callouts; Dedicated /play/join Guest
    // Registration with Terms/Privacy Gate & 1-Tap Google Sign-In; 4 Surgical Mobile UI Fixes —
    // Member 5-Button Dock Fit, Crisp Non-Blurry /play Top Bar, Consistent "Map" Nav Label &
    // Tappable ‹ / › Horizontal Scroll Indicators on the Map Pill Strip; plus v162–v189 Summit
    // Trials, Community-Stewarded Campfires, Living Ocean, Pro Mobile Controls, Alpha Youth
    // 10-Session Companion including Session 1 "Sunset Festival Plaza" & Session 2 "Sea of Galilee
    // Crescent Harbor", and Story Rescue 35 Unique Dioramas) is served by /js/fog-faq.js?v=190.
    // If an outdated cached shell ever executes this legacy script, reload for v190.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
