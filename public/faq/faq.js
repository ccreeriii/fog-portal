(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v201 Help Center (Season 1 Dawnbreak Interactive
    // Archipelago Overworld Map, 5 Diverse 3D Biomes, Mobile Joystick & Portrait HUD Fixes,
    // v200 Main-Map Standard 3D Camera Rig & Universal Custom Avatar Carry-Over,
    // plus v199 Mobile Portrait Camera & Zoom, v162–v193 Summit Trials, Builders Bay,
    // Sports Fest, Hoops, Campaigns, Alpha Youth 10-Session Companion including Session 1
    // "Sunset Festival Plaza" & Session 2 "Sea of Galilee Crescent Harbor" & Story Rescue)
    // is served by /js/fog-faq.js?v=246.
    // If an outdated cached shell ever executes this legacy script, reload for v201.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
