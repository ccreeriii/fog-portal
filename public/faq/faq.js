(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v151 Help Center is served by /js/fog-faq.js?v=151.
    // If an outdated cached shell ever executes this legacy script, reload to pick up v151.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
