(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v187 Help Center (Koinonia Public Open-World Phase 1 —
    // Decoupled /play front door & koinonia.fogmin.site OG/302 vanity routing, Zero-Login Guest
    // Mode & Privacy Firewall, Unlimited-Time Beta toggle, Atomic Guest-to-Portal Merge with
    // Scoped Explorer View, Deep-Link Invite Postcards, Full Portrait/Landscape Responsive
    // Controls; Unique Story-Driven Alpha Youth Worlds for Session 1 "Sunset Festival Plaza" and
    // Session 2 "Sea of Galilee Crescent Harbor"; Pro-Grade Mobile Controls & Living Animated
    // Ocean; Hard-Mode Story Rescue Pilot across 35 Unique 3D Diorama Worlds; Live-Camera 3D
    // Avatar Customization, Burning Bush 12-Seat Apostles Circle, Sports Fest Grounds & Free-Throw
    // Hoops, Settings Gear Hub, Free-Roam & Seat Picking, Proximity Safe Greetings, 40+ Smart
    // Crowd, Real-Life Community Mirror, Shareable Island Postcards, Matthew 6 Incognito Privacy,
    // Starry Rest Mode & Alpha Youth 10-Session Companion) is served by /js/fog-faq.js?v=187.
    // If an outdated cached shell ever executes this legacy script, reload for v187.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
