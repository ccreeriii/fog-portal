(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v200 Help Center (Main-Map Standard 3D Camera Rig,
    // 100% Universal Custom Avatar Carry-Over, Season 1 Dawnbreak Harbor Chapel Overhaul,
    // plus v199 Mobile Portrait Camera & Zoom, v162–v193 Summit Trials, Builders Bay,
    // Sports Fest, Hoops, Campaigns, Alpha Youth 10-Session Companion including Session 1
    // "Sunset Festival Plaza" & Session 2 "Sea of Galilee Crescent Harbor" & Story Rescue)
    // is served by /js/fog-faq.js?v=200.
    // If an outdated cached shell ever executes this legacy script, reload for v200.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
