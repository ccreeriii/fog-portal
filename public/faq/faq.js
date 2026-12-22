(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v168 Help Center (Koinonia 3D Phases 1–3: Open-Map 3D Archipelago,
    // Real-Life Community Mirror, Shareable 3D Postcards, Matthew 6 Incognito Privacy, Youth-Safe Preset
    // Fellowship, Starry Rest Mode, External Activity Log & Alpha Youth 10-Session Companion) is served
    // by /js/fog-faq.js?v=168. If an outdated cached shell ever executes this legacy script, reload for v168.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
