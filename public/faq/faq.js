(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v166 Help Center (Koinonia 3D, Real-Life Community Mirror,
    // Starry Rest Mode, External Activity Log & Alpha Youth 10-Session Companion) is served by /js/fog-faq.js?v=166.
    // If an outdated cached shell ever executes this legacy script, reload to pick up v166.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
