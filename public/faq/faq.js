(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v194 Help Center (Koinonia Mobile Portrait Camera & Zoom,
    // Custom Avatar Carry-Over across Sports Fest, Hoops, Builders Bay, Summit Trials & Campaigns,
    // Symmetrical 2x3 Play Hub Grid, Live Guest+Member 3D Presence, 4-Chapter Campaigns,
    // Phase 4A Sports Fest Stadium 4 Playable 3D Games, Phase 4B Torchbearers Live Stage,
    // plus v162–v193 Summit Trials, Builders Bay, /play/join Google Onboarding, Campfires,
    // Alpha Youth 10-Session Companion including Session 1 "Sunset Festival Plaza" & Session 2
    // "Sea of Galilee Crescent Harbor" & Story Rescue) is served by /js/fog-faq.js?v=194.
    // If an outdated cached shell ever executes this legacy script, reload for v194.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
