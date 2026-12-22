(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v169 Help Center (Koinonia: Burning Bush Centerpiece, Live Online
    // Circle Seating, Animated Walk-to-Landmark Exploration, Minimal vs. Full HUD View Toggle & Collapsible
    // Dock, Real-Life Community Mirror, Shareable Island Postcards, Matthew 6 Incognito Privacy, Youth-Safe
    // Preset Fellowship, Starry Rest Mode, External Activity Log & Alpha Youth 10-Session Companion) is served
    // by /js/fog-faq.js?v=169. If an outdated cached shell ever executes this legacy script, reload for v169.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
