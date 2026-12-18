(() => {
    'use strict';

    // Legacy /faq/faq.js shim: the v153 Help Center is served by /js/fog-faq.js?v=153.
    // If an outdated cached shell ever executes this legacy script, reload to pick up v153.
    if (!document.querySelector('[data-faq-section]')) {
        window.location.replace('/faq/');
    }
})();
