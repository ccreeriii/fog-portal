'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const path = require('node:path');
const vm = require('node:vm');

const repositoryRoot = path.resolve(__dirname, '..');

function createClassList(onMutate) {
    const set = new Set();
    return {
        add(...classes) {
            let changed = false;
            for (const c of classes) {
                if (c && !set.has(c)) {
                    set.add(c);
                    changed = true;
                }
            }
            if (changed && onMutate) onMutate('class');
        },
        remove(...classes) {
            let changed = false;
            for (const c of classes) {
                if (set.has(c)) {
                    set.delete(c);
                    changed = true;
                }
            }
            if (changed && onMutate) onMutate('class');
        },
        contains(c) {
            return set.has(c);
        },
        toggle(c, force) {
            const want = force === undefined ? !set.has(c) : Boolean(force);
            if (want) this.add(c);
            else this.remove(c);
            return want;
        },
        toArray() {
            return Array.from(set);
        }
    };
}

function createObservableElement(id, onAttributeChange) {
    const attrs = new Map();
    let _hidden = false;
    let _display = '';
    let _top = '';

    const el = {
        id: id || '',
        innerHTML: '',
        textContent: '',
        value: '',
        scrollTop: 0,
        scrollLeft: 0,
        focusCalls: 0,
        classList: null,
        style: null,
        get hidden() {
            return _hidden;
        },
        set hidden(v) {
            const next = Boolean(v);
            if (_hidden !== next) {
                _hidden = next;
                if (onAttributeChange) onAttributeChange(el, 'hidden');
            }
        },
        setAttribute(k, v) {
            attrs.set(k, String(v));
            if (onAttributeChange) onAttributeChange(el, k);
        },
        getAttribute(k) {
            return attrs.has(k) ? attrs.get(k) : null;
        },
        removeAttribute(k) {
            attrs.delete(k);
            if (onAttributeChange) onAttributeChange(el, k);
        },
        focus() {
            this.focusCalls += 1;
        },
        contains(node) {
            return node === this;
        },
        closest() {
            return null;
        },
        querySelector() {
            return null;
        },
        appendChild() {}
    };

    el.classList = createClassList(() => {
        if (onAttributeChange) onAttributeChange(el, 'class');
    });

    el.style = {
        get display() {
            return _display;
        },
        set display(v) {
            _display = String(v == null ? '' : v);
            if (onAttributeChange) onAttributeChange(el, 'style');
        },
        get top() {
            return _top;
        },
        set top(v) {
            _top = String(v == null ? '' : v);
            if (onAttributeChange) onAttributeChange(el, 'style');
        }
    };

    return el;
}

test('v150 (1): iOS Scrollable Container CSS Contract & Cascade Defeat for Event Details Modal', async () => {
    const detailsCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-event-details.css'), 'utf8');
    const mediaJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-event-media.js'), 'utf8');
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');

    // 1. Backdrop overlay locks outer scroll & prevents scroll chaining
    assert.match(
        detailsCss,
        /#eventAnalyticsModal\.modal\s*\{[\s\S]*?position:\s*fixed;[\s\S]*?inset:\s*0;[\s\S]*?overflow:\s*hidden\s*!important;[\s\S]*?overscroll-behavior:\s*contain;/i,
        '#eventAnalyticsModal.modal must enforce fixed inset:0, overflow:hidden !important, and overscroll-behavior:contain'
    );

    // 2. Modal dialog container uses bounded viewport height, flex column, overflow:hidden, and kills transform bugs
    assert.match(
        detailsCss,
        /#eventAnalyticsModal\s+\.modal-content\.fed-modal-dialog[\s\S]*?\{[\s\S]*?max-height:\s*calc\(100vh\s*-\s*24px\);[\s\S]*?max-height:\s*calc\(100dvh\s*-\s*24px\);[\s\S]*?max-height:\s*92dvh;[\s\S]*?overflow:\s*hidden\s*!important;[\s\S]*?display:\s*flex\s*!important;[\s\S]*?flex-direction:\s*column\s*!important;[\s\S]*?min-height:\s*0\s*!important;[\s\S]*?transform:\s*none\s*!important;/i,
        '.modal-content.fed-modal-dialog must enforce bounded dvh max-height, flex column, overflow:hidden !important, min-height:0 !important, and transform:none !important'
    );

    // 3. Dedicated pinned header stays flex: 0 0 auto & comes BEFORE .fed-modal-scroll-body in DOM
    assert.match(
        detailsCss,
        /#eventAnalyticsModal\s+\.fed-modal-header\s*\{[\s\S]*?flex:\s*0\s+0\s+auto;/i,
        '.fed-modal-header must remain flex: 0 0 auto'
    );
    const modalIdx = html.indexOf('<div id="eventAnalyticsModal" class="modal">');
    const headerIdx = html.indexOf('<div class="fed-modal-header">', modalIdx);
    const scrollBodyIdx = html.indexOf('<div class="fed-modal-scroll-body">', modalIdx);
    assert.ok(modalIdx > 0 && headerIdx > modalIdx && scrollBodyIdx > headerIdx,
        'public/index.html must place .fed-modal-header before .fed-modal-scroll-body so legacy .modal-content > div:first-child never hits the scroll container');

    // 4. Dedicated scroll body overrides legacy min-height:min-content with full iOS WebKit momentum properties
    assert.match(
        detailsCss,
        /#eventAnalyticsModal\s+\.modal-content\.fed-modal-dialog\s*>\s*\.fed-modal-scroll-body[\s\S]*?\{[\s\S]*?flex:\s*1\s+1\s+auto\s*!important;[\s\S]*?min-height:\s*0\s*!important;[\s\S]*?overflow-y:\s*auto\s*!important;[\s\S]*?overflow-x:\s*hidden\s*!important;[\s\S]*?-webkit-overflow-scrolling:\s*touch\s*!important;[\s\S]*?overscroll-behavior-y:\s*contain\s*!important;[\s\S]*?touch-action:\s*pan-y\s*!important;[\s\S]*?padding-bottom:\s*max\(24px,\s*env\(safe-area-inset-bottom\)\);/i,
        '.fed-modal-scroll-body must enforce flex:1 1 auto !important, min-height:0 !important, overflow-y:auto !important, -webkit-overflow-scrolling:touch !important, overscroll-behavior-y:contain !important, touch-action:pan-y !important, and safe-area bottom padding'
    );

    // 5. Direct children of scroll body never shrink/collapse inside column flex scroller
    assert.match(
        detailsCss,
        /#eventAnalyticsModal\s+\.fed-modal-scroll-body\s*>\s*\*\s*\{[\s\S]*?flex-shrink:\s*0;/i,
        'Direct children of .fed-modal-scroll-body must set flex-shrink: 0'
    );

    // 6. Horizontal photo highlights strip allows BOTH pan-x and pan-y (NEVER pan-x alone!)
    const stripMatch = /\.fed-photo-strip\s*\{([^}]*)\}/.exec(detailsCss);
    assert.ok(stripMatch, '.fed-photo-strip rule must exist');
    assert.match(stripMatch[1], /touch-action:\s*pan-x\s+pan-y;/i, '.fed-photo-strip must set touch-action: pan-x pan-y');
    assert.match(stripMatch[1], /overflow-y:\s*hidden;/i, '.fed-photo-strip must set overflow-y: hidden to prevent vertical micro-scroll trap');
    assert.equal(/touch-action:\s*pan-x\s*;/i.test(detailsCss), false, 'fog-event-details.css must NEVER set touch-action: pan-x alone');
    assert.equal(/touch-action:\s*none/i.test(detailsCss), false, 'fog-event-details.css must NEVER set touch-action: none');

    // 7. Mobile single-surface scrolling across BOTH List and Roles tabs (no nested vertical trap <= 768px)
    assert.match(
        detailsCss,
        /@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*?#eventAnalyticsModal\s+#analyticsRosterContainer,\s*#eventAnalyticsModal\s+#eventRolesContainer\s*\{[\s\S]*?max-height:\s*none\s*!important;[\s\S]*?overflow-y:\s*visible\s*!important;/i,
        'Mobile <=768px must let List & Roles containers expand naturally inside single .fed-modal-scroll-body surface'
    );

    // 8. Gold-standard iOS background scroll-lock CSS classes
    assert.match(
        detailsCss,
        /html\.fog-modal-scroll-lock\s*\{[\s\S]*?overflow:\s*hidden\s*!important;[\s\S]*?overscroll-behavior:\s*none\s*!important;/i,
        'html.fog-modal-scroll-lock must lock overflow and overscroll-behavior'
    );
    assert.match(
        detailsCss,
        /body\.fog-modal-scroll-lock\s*\{[\s\S]*?position:\s*fixed\s*!important;[\s\S]*?left:\s*0\s*!important;[\s\S]*?right:\s*0\s*!important;[\s\S]*?width:\s*100%\s*!important;[\s\S]*?overflow:\s*hidden\s*!important;[\s\S]*?overscroll-behavior:\s*none\s*!important;/i,
        'body.fog-modal-scroll-lock must pin body fixed with full width and hidden overflow'
    );

    // 9. Zero touchmove preventDefault() traps attached to modal body
    assert.equal(/addEventListener\s*\(\s*['"]touchmove['"]/i.test(mediaJs), false,
        'fog-event-media.js must NOT attach touchmove preventDefault() traps that block native iOS modal scrolling');
});

test('v150 (2): iOS Background Scroll Lock & Clean Restore Lifecycle (Event Details + Stacked Lightbox + MutationObserver)', async () => {
    const mediaJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-event-media.js'), 'utf8');

    const observers = [];
    function notifyObservers(target, attrName) {
        for (const obs of observers) {
            const cfg = obs.targets.get(target);
            if (!cfg) continue;
            if (!cfg.attributeFilter || cfg.attributeFilter.includes(attrName)) {
                obs.callback([{ type: 'attributes', target, attributeName: attrName }]);
            }
        }
    }

    const htmlEl = createObservableElement('html');
    const bodyEl = createObservableElement('body');
    const fakeEls = {};
    for (const id of [
        'eventAnalyticsModal',
        'fogEventLightbox',
        'fogLightboxImage',
        'fogLightboxCounter',
        'fogLightboxCaption',
        'fogLightboxPrevBtn',
        'fogLightboxNextBtn',
        'fogLightboxZoomBtn',
        'fogLightboxCloseBtn',
        'fogLightboxViewport',
        'eventHighlightsSection',
        'eventTemplatesChipList',
        'eventDuplicateBanner',
        'evtName',
        'evtDate',
        'evtTime',
        'evtVenueMode',
        'evtVenue',
        'evtPoints',
        'evtPhotosUrl',
        'evtMaterialsUrl',
        'evtDescription',
        'evtPoster',
        'evtPrefillPosterUrl',
        'evtPrefillPosterNotice',
        'subTabEventCreate'
    ]) {
        fakeEls[id] = createObservableElement(id, notifyObservers);
    }

    const docListeners = {};
    let currentScrollY = 480;
    const scrollToCalls = [];

    class FakeMutationObserver {
        constructor(callback) {
            this.callback = callback;
            this.targets = new Map();
            observers.push(this);
        }
        observe(node, opts = {}) {
            this.targets.set(node, opts);
        }
        disconnect() {
            this.targets.clear();
        }
    }

    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        Promise,
        MutationObserver: FakeMutationObserver,
        get scrollY() {
            return currentScrollY;
        },
        set scrollY(v) {
            currentScrollY = v;
        },
        scrollTo(x, y) {
            scrollToCalls.push([x, y]);
            currentScrollY = y;
        },
        getComputedStyle(el) {
            if (el.hidden || el.style.display === 'none') return { display: 'none' };
            if (el.classList.contains('active') || el.classList.contains('show') || el.style.display) {
                return { display: 'flex' };
            }
            return { display: 'none' };
        },
        document: {
            readyState: 'complete',
            activeElement: null,
            documentElement: htmlEl,
            body: bodyEl,
            getElementById: (id) => fakeEls[id] || null,
            createElement: (tag) => createObservableElement(tag, notifyObservers),
            addEventListener(type, fn) {
                if (!docListeners[type]) docListeners[type] = [];
                docListeners[type].push(fn);
            }
        },
        fetch: async () => ({ ok: true, json: async () => ({ templates: [], photos: [] }) })
    };
    sandbox.window = sandbox;
    sandbox.window.closeAnalyticsModal = () => {
        fakeEls.eventAnalyticsModal.classList.remove('active');
    };
    sandbox.window.switchTab = () => {};
    sandbox.window.switchEventSubTab = () => {};

    vm.createContext(sandbox);
    vm.runInContext(mediaJs, sandbox);

    const api = sandbox.window.FogEventMedia;
    assert.ok(api && typeof api.syncModalScrollLock === 'function', 'FogEventMedia.syncModalScrollLock must be exposed');

    // Initial state: unlocked, zero spurious scrollTo
    assert.equal(htmlEl.classList.contains('fog-modal-scroll-lock'), false);
    assert.equal(bodyEl.classList.contains('fog-modal-scroll-lock'), false);
    assert.equal(scrollToCalls.length, 0);

    // Step 1: Open Event Details at scrollY = 480 (MutationObserver auto-locks!)
    fakeEls.eventAnalyticsModal.classList.add('active');
    assert.equal(htmlEl.classList.contains('fog-modal-scroll-lock'), true, 'html must receive fog-modal-scroll-lock when Event Details opens');
    assert.equal(bodyEl.classList.contains('fog-modal-scroll-lock'), true, 'body must receive fog-modal-scroll-lock when Event Details opens');
    assert.equal(bodyEl.style.top, '-480px', 'body.style.top must pin page at -480px');
    assert.equal(api._getState().scrollLock.savedScrollY, 480);

    // Simulate iOS WebKit resetting window.scrollY to 0 once body becomes position:fixed
    currentScrollY = 0;

    // Step 2: Open Lightbox ON TOP of Event Details — MUST preserve original savedScrollY (480, NOT 0!)
    api.openLightbox([{ url: '/uploads/event-photos/test.webp', caption: 'Highlight 1' }], 0);
    assert.equal(fakeEls.fogEventLightbox.classList.contains('active'), true);
    assert.equal(api._getState().scrollLock.savedScrollY, 480, 'Opening Lightbox on top must NOT overwrite original savedScrollY');
    assert.equal(bodyEl.style.top, '-480px');

    // Step 3: Pressing Escape closes ONLY Lightbox (stopPropagation prevents closing Event Details underneath)
    let propagationStopped = false;
    let defaultPrevented = false;
    for (const fn of (docListeners.keydown || [])) {
        fn({
            key: 'Escape',
            preventDefault() { defaultPrevented = true; },
            stopPropagation() { propagationStopped = true; }
        });
    }
    assert.equal(defaultPrevented, true);
    assert.equal(propagationStopped, true, 'Escape on Lightbox must stopPropagation so Event Details stays open underneath');
    assert.equal(fakeEls.fogEventLightbox.classList.contains('active'), false);
    assert.equal(bodyEl.classList.contains('fog-modal-scroll-lock'), true, 'Lock MUST remain active while Event Details is still open');
    assert.equal(bodyEl.style.top, '-480px');
    assert.equal(scrollToCalls.length, 0, 'Must NOT restore scrollY while Event Details is still open');

    // Step 4: Closing Event Details unlocks html/body, clears inline top, and restores exact scrollY = 480
    fakeEls.eventAnalyticsModal.classList.remove('active');
    assert.equal(htmlEl.classList.contains('fog-modal-scroll-lock'), false, 'html lock class must be removed on close');
    assert.equal(bodyEl.classList.contains('fog-modal-scroll-lock'), false, 'body lock class must be removed on close');
    assert.equal(bodyEl.style.top, '', 'body.style.top must be cleared on close');
    assert.deepEqual(scrollToCalls, [[0, 480]], 'window.scrollTo must restore exact savedScrollY = 480');

    // Step 5: Idempotent when already unlocked (no extra scrollTo)
    assert.equal(api.syncModalScrollLock(), false);
    assert.equal(scrollToCalls.length, 1);

    // Step 6: Hiding modal via style.display = 'none' (even with .active still present) immediately unlocks
    currentScrollY = 310;
    fakeEls.eventAnalyticsModal.classList.add('active');
    assert.equal(bodyEl.classList.contains('fog-modal-scroll-lock'), true);
    assert.equal(bodyEl.style.top, '-310px');
    currentScrollY = 0;
    fakeEls.eventAnalyticsModal.style.display = 'none';
    assert.equal(bodyEl.classList.contains('fog-modal-scroll-lock'), false, 'style.display=none must immediately release scroll lock');
    assert.equal(bodyEl.style.top, '');
    assert.deepEqual(scrollToCalls[1], [0, 310]);
    fakeEls.eventAnalyticsModal.classList.remove('active');
    fakeEls.eventAnalyticsModal.style.display = '';

    // Step 7: Standalone Lightbox open/close (e.g., from Spotlight Highlight slide) locks & restores cleanly
    currentScrollY = 215;
    api.openLightbox([{ url: '/uploads/event-photos/spotlight.webp', caption: 'Spotlight' }], 0);
    assert.equal(bodyEl.classList.contains('fog-modal-scroll-lock'), true);
    assert.equal(bodyEl.style.top, '-215px');
    currentScrollY = 0;
    api.closeLightbox();
    assert.equal(bodyEl.classList.contains('fog-modal-scroll-lock'), false);
    assert.equal(bodyEl.style.top, '');
    assert.deepEqual(scrollToCalls[2], [0, 215]);

    // Step 8: Duplicate Event handoff unlocks cleanly before switching to Create tab
    currentScrollY = 175;
    fakeEls.eventAnalyticsModal.classList.add('active');
    assert.equal(bodyEl.classList.contains('fog-modal-scroll-lock'), true);
    currentScrollY = 0;
    api.duplicateEvent({ id: 7, name: 'Worship Night', venue: 'FOG Ministry Center', time_start: '18:30' });
    assert.equal(bodyEl.classList.contains('fog-modal-scroll-lock'), false, 'Duplicate Event handoff must release scroll lock');
    assert.deepEqual(scrollToCalls[3], [0, 175]);
});

test('v150 (3): Spotlight-to-Event-Details Continuity & Zero Regressions across Sprint 1A / Sprint 2 / v129 / v147 / v149', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const appJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const mediaJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-event-media.js'), 'utf8');
    const spotlightJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-home-spotlight.js'), 'utf8');
    const embercareCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'embercare-roles.css'), 'utf8');
    const detailsCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-event-details.css'), 'utf8');

    // app.js hooks: openAnalyticsModal resets scrollTop & syncs scroll lock; closeAnalyticsModal & backdrop click sync scroll lock
    assert.match(appJs, /openAnalyticsModal\s*=\s*async function[\s\S]*?fed-modal-scroll-body[\s\S]*?scrollTop\s*=\s*0[\s\S]*?FogEventMedia\.syncModalScrollLock\(\)/);
    assert.match(appJs, /closeAnalyticsModal\s*=\s*function[\s\S]*?FogEventMedia\.syncModalScrollLock\(\)/);
    assert.match(appJs, /event\.target\.id === 'eventAnalyticsModal'[\s\S]*?FogEventMedia\.syncModalScrollLock\(\)/);

    // Sprint 1A stat cards + Sprint 2 Roles tab + v147 Lightbox/Gallery/Templates hooks remain 100% intact
    for (const id of [
        'id="eventAnalyticsModal"',
        'id="analyticsDuplicateEventBtn"',
        'id="analyticsEditEventBtn"',
        'id="cardTurnout"',
        'id="cardPreReg"',
        'id="cardWalkin"',
        'id="cardFirstTimer"',
        'id="eventHighlightsSection"',
        'id="analyticsRosterContainer"',
        'id="analyticsTabRoles"',
        'id="eventRolesRestrictedSection"',
        'id="eventRoleAssignControls"',
        'id="eventRolesContainer"',
        'id="fogEventLightbox"'
    ]) {
        assert.ok(html.includes(id), `public/index.html must preserve ${id}`);
    }

    // Export CSV stays inside List tab inside .fed-modal-scroll-body
    assert.ok(html.includes('exportAnalyticsCSV()'), 'Export CSV button must remain intact inside Event Details');

    // Sprint 2 z-index stacking & v129 scroll-safe assertions stay intact
    assert.ok(embercareCss.includes('#eventAnalyticsModal'), 'embercare-roles.css must preserve Sprint 2 z-index anchor');
    assert.ok(detailsCss.includes('92dvh'), 'fog-event-details.css must preserve v129 92dvh');
    assert.ok(detailsCss.includes('min-height: 0;'), 'fog-event-details.css must preserve v129 min-height: 0');
    assert.ok(detailsCss.includes('-webkit-overflow-scrolling: touch;'), 'fog-event-details.css must preserve touch momentum');

    // v147 XSS hygiene & v149 spotlight -> event details continuity
    assert.equal(/\bon(click|input|submit)\s*=/i.test(mediaJs), false, 'fog-event-media.js must keep zero inline handlers');
    assert.ok(spotlightJs.includes('window.openAnalyticsModal(eventId)'), 'fog-home-spotlight.js must continue opening Event Details via openAnalyticsModal');
    assert.ok(spotlightJs.includes('window.FogEventMedia.openLightbox'), 'fog-home-spotlight.js must continue supporting highlight lightbox fallback');
});

test('v150 (4): fog-portal-v151 Cache-Busting Contract across public/sw.js and public/index.html', async () => {
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v151'"), 'public/sw.js must bump CACHE_NAME to fog-portal-v151');
    assert.ok(sw.includes("'/css/fog-event-details.css?v=150'"), 'public/sw.js must precache /css/fog-event-details.css?v=150');
    assert.ok(sw.includes("'/js/fog-event-media.js?v=150'"), 'public/sw.js must precache /js/fog-event-media.js?v=150');
    assert.ok(sw.includes("'/js/app.js?v=13.31'"), 'public/sw.js must precache /js/app.js?v=13.31');

    assert.ok(html.includes('fog_sw_reloaded_v151'), 'public/index.html must bump reload guard to fog_sw_reloaded_v151');
    assert.ok(html.includes('/css/fog-event-details.css?v=150'), 'public/index.html must link /css/fog-event-details.css?v=150');
    assert.ok(html.includes('/js/fog-event-media.js?v=150'), 'public/index.html must load /js/fog-event-media.js?v=150');
    assert.ok(html.includes('/js/app.js?v=13.31'), 'public/index.html must load /js/app.js?v=13.31');
});
