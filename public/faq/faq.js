(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v188 Help Center (Koinonia Public Open-World General Game &
    // Community-Stewarded Campfires — Strict Public-Mode Isolation, 6 General Open-World Districts,
    // Playable 3D Summit Trials across 3 Rotating Courses x Bronze/Silver/Gold, Public Hoops &
    // Builders Bay 2-4P Co-Op, 7-Day Values Theme + Live Shared Community Goal Bar, and
    // Community-Stewarded Campfires transferable to official FOG Fire Circles; plus /play front
    // door & koinonia.fogmin.site OG/302 vanity routing, Zero-Login Guest Mode & Privacy Firewall,
    // Atomic Guest-to-Portal Merge with Scoped Explorer View, Full Portrait/Landscape Responsive
    // Controls; Unique Story-Driven Alpha Youth Worlds for Session 1 "Sunset Festival Plaza" and
    // Session 2 "Sea of Galilee Crescent Harbor"; Alpha Youth 10-Session Companion, Story Rescue
    // 35 Unique 3D Dioramas, 3D Avatar Customization, Burning Bush 12-Seat Circle, Real-Life
    // Mirror & Starry Rest Mode) is served by /js/fog-faq.js?v=188.
    // If an outdated cached shell ever executes this legacy script, reload for v188.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
