(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v157 Help Center is served by /js/fog-faq.js?v=157.
    // If an outdated cached shell ever executes this legacy script, reload to pick up v157.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
