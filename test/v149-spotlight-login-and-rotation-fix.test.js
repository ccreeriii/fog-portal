'use strict';

const assert = require('node:assert/strict');
const fsp = require('node:fs').promises;
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const repositoryRoot = path.resolve(__dirname, '..');

function createClassList(initial = []) {
    const set = new Set(initial);
    return {
        add(...classes) {
            classes.forEach(c => set.add(c));
        },
        remove(...classes) {
            classes.forEach(c => set.delete(c));
        },
        contains(cls) {
            return set.has(cls);
        },
        toggle(cls, force) {
            if (force === undefined) {
                if (set.has(cls)) {
                    set.delete(cls);
                    return false;
                }
                set.add(cls);
                return true;
            }
            if (force) {
                set.add(cls);
                return true;
            }
            set.delete(cls);
            return false;
        }
    };
}

function createMockElement(id, initialClasses = []) {
    const listeners = new Map();
    const attrs = new Map();
    let html = '';
    const el = {
        id,
        hidden: false,
        style: {},
        dataset: {},
        classList: createClassList(initialClasses),
        clientWidth: 360,
        scrollLeft: 0,
        scrollCalls: [],
        innerHtmlWrites: 0,
        get innerHTML() {
            return html;
        },
        set innerHTML(val) {
            el.innerHtmlWrites += 1;
            html = String(val);
        },
        setAttribute(name, value) {
            attrs.set(name, String(value));
        },
        getAttribute(name) {
            return attrs.has(name) ? attrs.get(name) : null;
        },
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(fn);
        },
        dispatch(type, event = {}) {
            const list = listeners.get(type) || [];
            const evt = { type, preventDefault() {}, ...event };
            list.forEach(fn => fn(evt));
        },
        contains() {
            return false;
        },
        scrollTo(opts) {
            el.scrollCalls.push(opts);
            el.scrollLeft = opts && typeof opts.left === 'number' ? opts.left : 0;
        },
        getBoundingClientRect() {
            return { width: el.clientWidth, height: 200 };
        }
    };
    return el;
}

async function createSpotlightHarness({ initialAuthStatus = 'unauthenticated', initialMember = null, fetchImpl } = {}) {
    const js = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-home-spotlight.js'), 'utf8');

    const mainApp = createMockElement('mainApp');
    mainApp.style.display = 'none';
    const pulseDashboardTab = createMockElement('pulseDashboardTab', []);
    pulseDashboardTab.style.display = 'none';
    const zone = createMockElement('fogHomeSpotlightZone');
    zone.hidden = true;
    const host = createMockElement('fogHomeSpotlightHost');
    const manageBtn = createMockElement('fogHomeSpotlightManageBtn');
    manageBtn.hidden = true;
    const frame = createMockElement('fogHomeSpotlightFrame');
    const track = createMockElement('fogHomeSpotlightTrack');
    const modal = createMockElement('spotlightManagerModal');

    let dots = [];
    const syncMockDotsFromHtml = () => {
        const matches = [...host.innerHTML.matchAll(/data-spotlight-dot="(\d+)"/g)];
        dots = matches.map((m, idx) => {
            const dot = createMockElement(`dot-${idx}`, idx === 0 ? ['fh-spotlight-dot', 'is-active'] : ['fh-spotlight-dot']);
            dot.setAttribute('aria-current', idx === 0 ? 'true' : 'false');
            return dot;
        });
    };

    const origHostDescriptor = Object.getOwnPropertyDescriptor(host, 'innerHTML');
    Object.defineProperty(host, 'innerHTML', {
        get() {
            return origHostDescriptor.get.call(host);
        },
        set(val) {
            origHostDescriptor.set.call(host, val);
            syncMockDotsFromHtml();
        }
    });

    const docListeners = new Map();
    const winListeners = new Map();
    const observers = [];

    class FakeMutationObserver {
        constructor(callback) {
            this.callback = callback;
            this.targets = [];
            observers.push(this);
        }
        observe(target, config) {
            this.targets.push({ target, config });
        }
        disconnect() {
            this.targets = [];
        }
    }

    const triggerMutations = (target) => {
        observers.forEach(obs => {
            if (obs.targets.some(t => t.target === target)) {
                obs.callback([{ target }]);
            }
        });
    };

    let nextTimerId = 1;
    const intervals = new Map();
    const timeouts = new Map();

    const fakeSetInterval = (fn, ms) => {
        const id = nextTimerId++;
        intervals.set(id, { id, fn, ms });
        return id;
    };
    const fakeClearInterval = (id) => {
        intervals.delete(id);
    };
    const fakeSetTimeout = (fn, ms) => {
        const id = nextTimerId++;
        timeouts.set(id, { id, fn, ms });
        return id;
    };
    const fakeClearTimeout = (id) => {
        timeouts.delete(id);
    };

    const runAllTimeouts = () => {
        const snapshot = [...timeouts.values()];
        timeouts.clear();
        snapshot.forEach(entry => entry.fn());
    };

    const runActiveIntervalTick = () => {
        const snapshot = [...intervals.values()];
        snapshot.forEach(entry => {
            if (intervals.has(entry.id)) entry.fn();
        });
    };

    let reducedMotion = false;
    const body = createMockElement('body', []);

    const fakeDoc = {
        readyState: 'complete',
        hidden: false,
        visibilityState: 'visible',
        body,
        getElementById(id) {
            if (id === 'mainApp') return mainApp;
            if (id === 'pulseDashboardTab') return pulseDashboardTab;
            if (id === 'fogHomeSpotlightZone') return zone;
            if (id === 'fogHomeSpotlightHost') return host;
            if (id === 'fogHomeSpotlightManageBtn') return manageBtn;
            if (id === 'fogHomeSpotlightFrame') return host.innerHTML.includes('fogHomeSpotlightFrame') ? frame : null;
            if (id === 'fogHomeSpotlightTrack') return host.innerHTML.includes('fogHomeSpotlightTrack') ? track : null;
            if (id === 'spotlightManagerModal') return modal;
            return null;
        },
        querySelectorAll(selector) {
            if (selector === '#fogHomeSpotlightZone .fh-spotlight-dot') return dots;
            return [];
        },
        querySelector() {
            return null;
        },
        addEventListener(type, fn) {
            if (!docListeners.has(type)) docListeners.set(type, []);
            docListeners.get(type).push(fn);
        },
        dispatch(type, event = {}) {
            const list = docListeners.get(type) || [];
            list.forEach(fn => fn({ type, ...event }));
        }
    };

    class FakeCustomEvent {
        constructor(type, init = {}) {
            this.type = type;
            this.detail = init.detail;
        }
    }

    const sandbox = {
        document: fakeDoc,
        navigator: { onLine: true },
        koinoniaAuthStatus: initialAuthStatus,
        currentMember: initialMember,
        authReady: Promise.resolve(),
        fetch: fetchImpl,
        MutationObserver: FakeMutationObserver,
        CustomEvent: FakeCustomEvent,
        matchMedia: () => ({ matches: reducedMotion }),
        setInterval: fakeSetInterval,
        clearInterval: fakeClearInterval,
        setTimeout: fakeSetTimeout,
        clearTimeout: fakeClearTimeout,
        addEventListener(type, fn) {
            if (!winListeners.has(type)) winListeners.set(type, []);
            winListeners.get(type).push(fn);
        },
        dispatchEvent(evt) {
            const list = winListeners.get(evt.type) || [];
            list.forEach(fn => fn(evt));
        },
        Promise,
        JSON,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Math,
        Date,
        console
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;

    vm.runInNewContext(js, sandbox, { filename: 'fog-home-spotlight.js' });

    const flushMicrotasks = async () => {
        for (let i = 0; i < 8; i += 1) {
            await Promise.resolve();
        }
    };

    await flushMicrotasks();

    return {
        Spotlight: sandbox.FogHomeSpotlight,
        sandbox,
        fakeDoc,
        elements: { body, mainApp, pulseDashboardTab, zone, host, manageBtn, frame, track, modal },
        getDots: () => dots,
        intervals,
        timeouts,
        triggerMutations,
        runAllTimeouts,
        runActiveIntervalTick,
        flushMicrotasks,
        setReducedMotion(val) {
            reducedMotion = Boolean(val);
        }
    };
}

const SAMPLE_SLIDES = [
    {
        id: 'pinned-1',
        source: 'pinned',
        title: 'Youth Camp Registration',
        subtitle: 'Sign up before Friday',
        badge: 'Featured',
        image_url: '/uploads/spotlight-images/11111111-1111-1111-1111-111111111111.webp',
        target_type: 'event',
        target_value: '10',
        cta_label: 'View Event'
    },
    {
        id: 'upcoming-2',
        source: 'upcoming_event',
        title: 'Saturday GiG Worship',
        subtitle: '4:00 PM · FOG Ministry Center',
        badge: 'Upcoming Event',
        image_url: '/uploads/event-photos/22222222-2222-2222-2222-222222222222.jpg',
        target_type: 'event',
        target_value: '11',
        cta_label: 'Details'
    },
    {
        id: 'highlight-3',
        source: 'event_highlight',
        title: 'Revival Night Highlights',
        subtitle: 'Moments from last week',
        badge: 'Event Highlight',
        image_url: '/uploads/event-photos/33333333-3333-3333-3333-333333333333.webp',
        target_type: 'tab',
        target_value: 'events',
        cta_label: 'Explore'
    }
];

test('v149 (1): Immediate Post-Login Recovery after Initial 401 Boot (No Manual Refresh Required) & Zero-Flicker Dedup', async () => {
    let fetchCalls = 0;
    let shouldReturn401 = true;

    const harness = await createSpotlightHarness({
        initialAuthStatus: 'authenticated',
        initialMember: null,
        fetchImpl: async (url) => {
            assert.equal(url, '/api/home/spotlight');
            fetchCalls += 1;
            if (shouldReturn401) {
                return {
                    ok: false,
                    status: 401,
                    async json() {
                        return { error: 'Unauthorized' };
                    }
                };
            }
            return {
                ok: true,
                status: 200,
                async json() {
                    return { slides: SAMPLE_SLIDES, canManage: false };
                }
            };
        }
    });

    const { Spotlight, sandbox, elements, intervals, triggerMutations, flushMicrotasks } = harness;

    // Initial boot received 401 -> zone hidden and NOT permanently marked as loaded or cached
    assert.equal(fetchCalls, 1, 'Initial boot attempt should have received 401');
    assert.equal(elements.zone.hidden, true, 'Spotlight zone must stay hidden after 401 boot');
    assert.equal(Spotlight._getState().loadedOnce, false, '401 boot must NOT mark loadedOnce=true');
    assert.equal(elements.host.dataset.spotlightSignature, undefined, '401 boot must NOT cache an empty signature');

    // Simulate SPA login transition (without manual page reload):
    // server session is now valid, member populated, #mainApp revealed, Home tab activated
    shouldReturn401 = false;
    sandbox.koinoniaAuthStatus = 'authenticated';
    sandbox.currentMember = { id: 77, name: 'Maria Santos' };
    elements.mainApp.style.display = 'block';
    elements.pulseDashboardTab.classList.add('active');
    elements.pulseDashboardTab.style.display = 'block';
    elements.body.classList.add('fog-home-active');

    // Fire multiple login/visibility signals concurrently — in-flight fetchPromise must dedup cleanly
    triggerMutations(elements.mainApp);
    triggerMutations(elements.pulseDashboardTab);
    sandbox.dispatchEvent(new sandbox.CustomEvent('fog:auth-ready', { detail: { authenticated: true } }));
    void Spotlight.refresh({ force: false });

    await flushMicrotasks();

    assert.equal(fetchCalls, 2, 'SPA login must automatically re-fetch /api/home/spotlight once (concurrent calls deduplicated)');
    assert.equal(elements.zone.hidden, false, '#fogHomeSpotlightZone must become visible immediately after SPA login');
    assert.equal(Spotlight._getState().slides.length, 3, 'All 3 slides must be loaded immediately after login');
    assert.ok(elements.host.innerHTML.includes('Youth Camp Registration'), 'Rendered carousel must display spotlight slides');
    assert.equal(intervals.size, 1, 'Auto-advance timer must start immediately after post-login render');

    const writesAfterFirstRender = elements.host.innerHtmlWrites;
    // Refresh again with identical payload -> ZERO DOM rewrite / ZERO flicker
    await Spotlight.refresh({ force: false });
    await flushMicrotasks();
    assert.equal(fetchCalls, 3);
    assert.equal(elements.host.innerHtmlWrites, writesAfterFirstRender, 'Identical slides must perform ZERO DOM rewrites');

    Spotlight.stopAutoAdvance();
});

test('v149 (2): Tab-Switch Return Restarts Rotation, FogHome Hooks Wire Refresh, and Logout Resets Cleanly', async () => {
    let fetchCalls = 0;
    let activeSlides = SAMPLE_SLIDES.slice(0, 2);

    const harness = await createSpotlightHarness({
        initialAuthStatus: 'unauthenticated',
        initialMember: null,
        fetchImpl: async () => {
            fetchCalls += 1;
            return {
                ok: true,
                status: 200,
                async json() {
                    return { slides: activeSlides, canManage: false };
                }
            };
        }
    });

    const { Spotlight, sandbox, elements, intervals, triggerMutations, flushMicrotasks } = harness;

    // Unauthenticated boot must NOT fetch and must stay hidden
    assert.equal(fetchCalls, 0, 'Unauthenticated boot with null currentMember must skip fetch');
    assert.equal(elements.zone.hidden, true);

    // User 1 logs in and enters Home
    sandbox.koinoniaAuthStatus = 'authenticated';
    sandbox.currentMember = { id: 101, name: 'User One' };
    elements.mainApp.style.display = 'block';
    elements.pulseDashboardTab.classList.add('active');
    elements.pulseDashboardTab.style.display = 'block';
    elements.body.classList.add('fog-home-active');
    triggerMutations(elements.pulseDashboardTab);
    await flushMicrotasks();

    assert.equal(fetchCalls, 1);
    assert.equal(elements.zone.hidden, false);
    assert.equal(intervals.size, 1, 'Auto-rotation active on Home');

    // Navigate away from Home -> pauses auto-rotation immediately
    elements.pulseDashboardTab.classList.remove('active');
    elements.pulseDashboardTab.style.display = 'none';
    elements.body.classList.remove('fog-home-active');
    triggerMutations(elements.pulseDashboardTab);

    assert.equal(Spotlight.shouldAutoAdvance(), false, 'Auto-advance must pause when away from Home');
    assert.equal(intervals.size, 0, 'Active interval must be cleared when navigating away from Home');

    // Return to Home -> ensures visibility, refreshes cleanly, restarts 3500ms timer
    elements.pulseDashboardTab.classList.add('active');
    elements.pulseDashboardTab.style.display = 'block';
    elements.body.classList.add('fog-home-active');
    triggerMutations(elements.pulseDashboardTab);
    await flushMicrotasks();

    assert.equal(fetchCalls, 2, 'Returning to Home refreshes spotlight feed');
    assert.equal(elements.zone.hidden, false);
    assert.equal(intervals.size, 1, 'Returning to Home restarts auto-advance timer');
    const [activeTimer] = [...intervals.values()];
    assert.equal(activeTimer.ms, 3500, 'Restarted auto-advance timer must use 3500ms interval');

    // Logout clears cached state, signature, slides, and hides zone
    sandbox.koinoniaAuthStatus = 'unauthenticated';
    sandbox.currentMember = null;
    sandbox.dispatchEvent(new sandbox.CustomEvent('fog:auth-cleared'));

    assert.equal(intervals.size, 0, 'Logout must stop auto-advance timer');
    assert.equal(elements.zone.hidden, true, 'Logout must hide #fogHomeSpotlightZone');
    assert.equal(Spotlight._getState().slides.length, 0, 'Logout must clear state.slides');
    assert.equal(elements.host.dataset.spotlightSignature, undefined, 'Logout must clear dataset.spotlightSignature');
    assert.equal(Spotlight._getState().loadedOnce, false, 'Logout must reset loadedOnce');

    // User 2 logs in on the same device -> fetches fresh slides cleanly
    activeSlides = [SAMPLE_SLIDES[2], SAMPLE_SLIDES[0]];
    sandbox.koinoniaAuthStatus = 'authenticated';
    sandbox.currentMember = { id: 202, name: 'User Two' };
    await Spotlight.refresh({ force: true });
    await flushMicrotasks();

    assert.equal(fetchCalls, 3, 'Next user logging in on same device must fetch fresh feed');
    assert.equal(elements.zone.hidden, false);
    assert.ok(elements.host.innerHTML.includes('Revival Night Highlights'), 'Next user sees fresh spotlight slides');

    // Verify fog-home.js source wires FogHomeSpotlight.refresh across refreshAll, switchTab, and syncHomeActiveState
    const homeJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-home.js'), 'utf8');
    assert.ok(
        homeJs.includes('FogHomeSpotlight.refresh({ force: false })'),
        'fog-home.js must invoke FogHomeSpotlight.refresh({ force: false })'
    );
    assert.equal(
        /\bon(click|input|submit|change)\s*=/i.test(homeJs),
        false,
        'fog-home.js must remain free of inline event handlers'
    );

    Spotlight.stopAutoAdvance();
});

test('v149 (3): 3.5-Second Auto-Rotation, 0->1->2->0 Cycling, Width-0 Guard & Self-Healing Hover/Touch Pause', async () => {
    const harness = await createSpotlightHarness({
        initialAuthStatus: 'authenticated',
        initialMember: { id: 9, name: 'Carousel Tester' },
        fetchImpl: async () => ({
            ok: true,
            status: 200,
            async json() {
                return { slides: SAMPLE_SLIDES, canManage: true };
            }
        })
    });

    const {
        Spotlight,
        fakeDoc,
        elements,
        getDots,
        intervals,
        timeouts,
        runAllTimeouts,
        runActiveIntervalTick,
        setReducedMotion
    } = harness;

    // Verify 3.5-second constant (strictly inside 3000ms - 4000ms window)
    assert.equal(Spotlight.AUTO_ADVANCE_MS, 3500, 'AUTO_ADVANCE_MS must be 3500ms');
    assert.ok(Spotlight.AUTO_ADVANCE_MS >= 3000 && Spotlight.AUTO_ADVANCE_MS <= 4000);

    // Activate Home via #pulseDashboardTab alone (even before body class is toggled)
    elements.mainApp.style.display = 'block';
    elements.pulseDashboardTab.classList.add('active');
    elements.pulseDashboardTab.style.display = 'block';
    await Spotlight.refresh({ force: true });

    assert.equal(Spotlight.shouldAutoAdvance(), true, 'Auto-advance allowed when #pulseDashboardTab has class active');
    assert.equal(intervals.size, 1);
    assert.equal([...intervals.values()][0].ms, 3500, 'setInterval must run at 3500ms');

    // Width === 0 guard: skips advancing activeIndex while layout settles instead of sticking at scrollLeft = 0
    elements.track.clientWidth = 0;
    const movedWhenZero = Spotlight.advanceSlide();
    assert.equal(movedWhenZero, false, 'advanceSlide must skip advancing when track width is 0');
    assert.equal(Spotlight._getState().activeIndex, 0, 'activeIndex must stay 0 when layout width is 0');

    // Restore layout width -> cycles 0 -> 1 -> 2 -> 0 smoothly and updates active pagination dots
    elements.track.clientWidth = 360;
    runActiveIntervalTick();
    assert.equal(Spotlight._getState().activeIndex, 1, 'Tick 1 advances 0 -> 1');
    assert.equal(elements.track.scrollLeft, 360);
    assert.equal(getDots()[1].classList.contains('is-active'), true, 'Dot 1 marked active immediately');
    assert.equal(getDots()[0].classList.contains('is-active'), false);

    runActiveIntervalTick();
    assert.equal(Spotlight._getState().activeIndex, 2, 'Tick 2 advances 1 -> 2');
    assert.equal(elements.track.scrollLeft, 720);
    assert.equal(getDots()[2].classList.contains('is-active'), true, 'Dot 2 marked active immediately');

    runActiveIntervalTick();
    assert.equal(Spotlight._getState().activeIndex, 0, 'Tick 3 wraps cleanly 2 -> 0');
    assert.equal(elements.track.scrollLeft, 0);
    assert.equal(getDots()[0].classList.contains('is-active'), true, 'Dot 0 marked active immediately');

    // Fallback when track.scrollTo is unavailable: sets track.scrollLeft directly
    const origScrollTo = elements.track.scrollTo;
    elements.track.scrollTo = undefined;
    assert.equal(Spotlight.advanceSlide(), true);
    assert.equal(elements.track.scrollLeft, 360, 'Fallback sets track.scrollLeft directly when scrollTo missing');
    elements.track.scrollTo = origScrollTo;

    // Mobile touch pause + self-healing resume timer (never sticks off, even with synthesized mouseenter)
    elements.track.dispatch('touchstart');
    assert.equal(Spotlight.shouldAutoAdvance(), false, 'touchstart pauses auto-advance');
    assert.equal(intervals.size, 0);
    elements.track.dispatch('touchend');
    // Simulated mobile synthesized mouseenter right after tap
    elements.frame.dispatch('mouseenter');
    assert.equal(timeouts.size >= 1, true, 'touchend schedules clean resume timer');
    const resumeTimer = [...timeouts.values()].find(t => t.ms === Spotlight.TOUCH_RESUME_DELAY_MS);
    assert.ok(resumeTimer, 'touchend must schedule 2000ms self-healing resume timer');

    // Once resume timer elapses, rotation heals and restarts cleanly
    runAllTimeouts();
    assert.equal(Spotlight.shouldAutoAdvance(), true, 'Touch pause self-heals cleanly after resume delay');
    assert.equal(intervals.size, 1, 'Auto-advance restarts cleanly after touch resume delay');

    // Also test pointerdown + pointercancel self-healing
    elements.track.dispatch('pointerdown', { pointerType: 'touch' });
    assert.equal(Spotlight.shouldAutoAdvance(), false);
    elements.track.dispatch('pointercancel', { pointerType: 'touch' });
    runAllTimeouts();
    assert.equal(Spotlight.shouldAutoAdvance(), true, 'pointercancel self-heals cleanly');

    // Desktop hover (mouseenter / mouseleave) pauses & resumes immediately
    elements.frame.dispatch('mouseenter');
    assert.equal(Spotlight.shouldAutoAdvance(), false, 'Desktop mouseenter pauses auto-advance');
    assert.equal(intervals.size, 0);
    elements.frame.dispatch('mouseleave');
    assert.equal(Spotlight.shouldAutoAdvance(), true, 'Desktop mouseleave immediately resumes auto-advance');
    assert.equal(intervals.size, 1);

    // Focus (focusin / focusout) pauses & resumes immediately
    elements.frame.dispatch('focusin');
    assert.equal(Spotlight.shouldAutoAdvance(), false, 'focusin pauses auto-advance');
    elements.frame.dispatch('focusout', { relatedTarget: null });
    assert.equal(Spotlight.shouldAutoAdvance(), true, 'focusout immediately resumes auto-advance');

    // Spotlight Manager modal open pauses; closing restarts 3500ms timer
    Spotlight.openManagerModal();
    assert.equal(Spotlight.shouldAutoAdvance(), false, 'Opening manager modal pauses auto-advance');
    assert.equal(intervals.size, 0);
    Spotlight.closeManagerModal();
    assert.equal(Spotlight.shouldAutoAdvance(), true, 'Closing manager modal allows auto-advance');
    assert.equal(intervals.size, 1, 'Closing manager modal restarts 3500ms auto-advance timer');

    // prefers-reduced-motion respected cleanly
    setReducedMotion(true);
    assert.equal(Spotlight.shouldAutoAdvance(), false, 'prefers-reduced-motion pauses auto-advance');
    setReducedMotion(false);

    // Hidden zone or hidden document pauses auto-advance
    elements.zone.hidden = true;
    assert.equal(Spotlight.shouldAutoAdvance(), false, 'Hidden spotlight zone pauses auto-advance');
    elements.zone.hidden = false;
    fakeDoc.visibilityState = 'hidden';
    fakeDoc.hidden = true;
    assert.equal(Spotlight.shouldAutoAdvance(), false, 'Hidden tab pauses auto-advance');

    Spotlight.stopAutoAdvance();
});

test('v149 (4): fog-portal-v173 Cache-Busting Contract & Post-Login Auth Wiring', async () => {
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const appJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const spotlightJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-home-spotlight.js'), 'utf8');

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v173'"), 'public/sw.js must bump CACHE_NAME to fog-portal-v173');
    assert.ok(sw.includes("'/js/fog-home-spotlight.js?v=158'"), 'public/sw.js must precache /js/fog-home-spotlight.js?v=158');
    assert.ok(sw.includes("'/js/fog-home.js?v=158'"), 'public/sw.js must precache /js/fog-home.js?v=158');
    assert.ok(sw.includes("'/js/app.js?v=13.42'"), 'public/sw.js must precache /js/app.js?v=13.42');

    assert.ok(html.includes('fog_sw_reloaded_v173'), 'public/index.html must bump reload guard to fog_sw_reloaded_v173');
    assert.ok(html.includes('/js/fog-home-spotlight.js?v=158'), 'public/index.html must load /js/fog-home-spotlight.js?v=158');
    assert.ok(html.includes('/js/fog-home.js?v=158'), 'public/index.html must load /js/fog-home.js?v=158');
    assert.ok(html.includes('/js/app.js?v=13.42'), 'public/index.html must load /js/app.js?v=13.42');
    assert.ok(html.includes('FogHomeSpotlight.refresh({ force: true })'), 'Google Sign-In completion must refresh spotlight');

    assert.ok(appJs.includes("'fog:auth-ready'"), 'app.js must dispatch fog:auth-ready when authenticated identity is applied');
    assert.ok(appJs.includes("'fog:auth-cleared'"), 'app.js must dispatch fog:auth-cleared when authenticated state clears');
    assert.ok(appJs.includes('FogHomeSpotlight.refresh({ force: true })'), 'app.js post-login flow must invoke FogHomeSpotlight.refresh({ force: true })');
    assert.ok(appJs.includes('FogHomeSpotlight.clear()'), 'app.js logout flow must invoke FogHomeSpotlight.clear()');

    assert.equal(/\bon(click|input|submit|change)\s*=/i.test(spotlightJs), false, 'fog-home-spotlight.js must contain ZERO inline handlers');
});
