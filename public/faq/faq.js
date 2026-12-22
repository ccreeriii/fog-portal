(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v163 Help Center is served by /js/fog-faq.js?v=163.
    // If an outdated cached shell ever executes this legacy script, reload to pick up v163.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
