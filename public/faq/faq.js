(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v193 Help Center (Koinonia Live Guest+Member 3D Presence,
    // Direct Builders Bay 3D Co-Op Launch, Phase 4A Sports Fest Stadium 4 Playable 3D Games —
    // Free-Throw Hoops, Futsal Penalty Kick, Beach Volley Rally & Sprint Relay Dash — and
    // Phase 4B Torchbearers Live Stage Real-Life VIP Pass Bridge, plus v162–v190 Summit Trials,
    // Builders Bay, /play/join Google Onboarding, Community-Stewarded Campfires, Alpha Youth
    // 10-Session Companion including Session 1 "Sunset Festival Plaza" & Session 2 "Sea of Galilee
    // Crescent Harbor" & Story Rescue) is served by /js/fog-faq.js?v=193.
    // If an outdated cached shell ever executes this legacy script, reload for v193.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
