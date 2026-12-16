(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v135 Help Center is served by /js/fog-faq.js?v=4c1.
    // If an outdated cached shell ever executes this legacy script, reload to pick up v135.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
