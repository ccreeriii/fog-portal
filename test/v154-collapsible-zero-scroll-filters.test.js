'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');

function extractBlock(source, startMarker, endMarker) {
    const startIdx = source.indexOf(startMarker);
    assert.ok(startIdx >= 0, `Could not find start marker: ${startMarker}`);
    const endIdx = source.indexOf(endMarker, startIdx);
    assert.ok(endIdx > startIdx, `Could not find end marker: ${endMarker}`);
    return source.slice(startIdx, endIdx);
}

function createMockElement(id, attrs = {}) {
    const listeners = new Map();
    const classSet = new Set();
    const el = {
        id,
        dataset: {},
        style: {},
        hidden: false,
        value: '',
        innerHTML: '',
        innerText: '',
        className: '',
        attributes: { ...attrs },
        childrenMap: new Map(),
        classList: {
            add(cls) { classSet.add(cls); },
            remove(cls) { classSet.delete(cls); },
            toggle(cls, force) {
                if (force === undefined) {
                    if (classSet.has(cls)) classSet.delete(cls);
                    else classSet.add(cls);
                    return classSet.has(cls);
                }
                if (force) classSet.add(cls);
                else classSet.delete(cls);
                return Boolean(force);
            },
            contains(cls) { return classSet.has(cls); }
        },
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(fn);
        },
        dispatch(type, evt) {
            const fns = listeners.get(type) || [];
            for (const fn of fns) fn(evt);
        },
        getAttribute(name) {
            return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
        },
        setAttribute(name, val) {
            this.attributes[name] = String(val);
        },
        contains(node) {
            return Boolean(node);
        },
        querySelector(selector) {
            return this.childrenMap.get(selector) || null;
        }
    };
    return el;
}

// =========================================================================
// 1. EVENTS LIST — COMPACT SITE DROPDOWN (ZERO HORIZONTAL OVERFLOW)
// =========================================================================
test('v154 (1): Events tab replaces horizontal site chips with compact zero-scroll dropdown, amber active highlight & conditional Reset', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const appSrc = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const sitesCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-sites.css'), 'utf8');

    // 1A. Markup contract inside #eventsTab
    const eventsStart = html.indexOf('<div id="eventsTab"');
    const eventsEnd = html.indexOf('<div id="attendanceTab"', eventsStart);
    assert.ok(eventsStart >= 0 && eventsEnd > eventsStart, '#eventsTab must exist');
    const eventsSlice = html.slice(eventsStart, eventsEnd);

    assert.ok(eventsSlice.includes('id="eventFilterToolbar"'), '#eventsTab must wrap search + site filter in #eventFilterToolbar');
    assert.ok(eventsSlice.includes('id="eventSiteFilterBar"'), '#eventsTab must contain #eventSiteFilterBar');
    assert.ok(eventsSlice.includes('id="eventsSiteFilterSelect"'), '#eventsTab must include #eventsSiteFilterSelect');
    assert.ok(eventsSlice.includes('data-events-site-select="1"'), 'Events site select must expose delegated data-events-site-select');
    assert.ok(eventsSlice.includes('id="eventsSiteFilterResetBtn"'), '#eventsTab must include #eventsSiteFilterResetBtn');
    assert.ok(eventsSlice.includes('data-events-site-reset="1"'), 'Reset button must expose delegated data-events-site-reset');

    const toolbarStart = eventsSlice.indexOf('id="eventFilterToolbar"');
    const listContainerIdx = eventsSlice.indexOf('id="eventsListContainer"');
    assert.ok(toolbarStart > 0 && listContainerIdx > toolbarStart, '#eventFilterToolbar must sit directly above #eventsListContainer');
    const toolbarSnippet = eventsSlice.slice(toolbarStart, listContainerIdx);
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(toolbarSnippet), false, 'Events search + site filter toolbar must have ZERO inline handlers');

    const eventsIds = [...eventsSlice.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(eventsIds).size, eventsIds.length, '#eventsTab must have zero duplicate DOM IDs');

    // 1B. CSS zero-scroll + warm amber tokens contract in public/css/fog-sites.css
    assert.equal(sitesCss.includes('.fog-event-site-filter-chip'), false, 'Legacy horizontal .fog-event-site-filter-chip strip must be removed');
    const siteFilterBarBlockMatch = sitesCss.match(/\.fog-event-site-filter-bar\s*\{[^}]*\}/);
    assert.ok(siteFilterBarBlockMatch, 'fog-sites.css must style .fog-event-site-filter-bar');
    assert.equal(/overflow-x\s*:\s*auto/i.test(siteFilterBarBlockMatch[0]), false, '.fog-event-site-filter-bar must NOT use overflow-x: auto');
    assert.match(sitesCss, /\.fog-event-site-select\.is-filtered[\s\S]*?#FDBA74/i, 'Active Events site select must highlight border in warm amber #FDBA74');
    assert.match(sitesCss, /\.fog-event-site-select\.is-filtered[\s\S]*?#FFF7ED/i, 'Active Events site select must highlight background in warm amber #FFF7ED');
    assert.match(sitesCss, /@media\s*\(min-width:\s*640px\)[\s\S]*?\.fog-events-toolbar/i, 'Desktop viewport (>=640px) must lay out search & site dropdown in a responsive flex row');

    // 1C. Real runtime execution of app.js Events site dropdown helpers in vm
    const escapeHtmlSrc = extractBlock(appSrc, 'function escapeHtml(value)', 'function bindPreregSearchResultsDelegate()');
    const eventHelpersSrc = extractBlock(appSrc, '// === P9 PHASE C EVENT EXPERIENCE HELPERS ===', 'window.loadEvents = async function()');
    const v146PlusEventHelpersSrc = extractBlock(appSrc, '// === V146 EVENTS LIST SORTING, COLLAPSIBLE PAST EVENTS & LIVE SEARCH ===', '// === END V146 EVENTS LIST HELPERS ===');
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(v146PlusEventHelpersSrc), false, 'v146-v154 Events site filter & search helpers in app.js must have ZERO inline dynamic handlers');

    const selectMock = createMockElement('eventsSiteFilterSelect', { 'data-events-site-select': '1' });
    const resetMock = createMockElement('eventsSiteFilterResetBtn', { 'data-events-site-reset': '1' });
    resetMock.hidden = true;

    const barMock = createMockElement('eventSiteFilterBar');
    barMock.childrenMap.set('select[data-events-site-select]', selectMock);
    barMock.childrenMap.set('button[data-events-site-reset]', resetMock);

    const fakeElements = {
        viewBtnList: createMockElement('viewBtnList'),
        viewBtnCal: createMockElement('viewBtnCal'),
        calendarControls: createMockElement('calendarControls'),
        eventFilterToolbar: createMockElement('eventFilterToolbar'),
        eventSearchBar: createMockElement('eventSearchBar'),
        eventSearchInput: createMockElement('eventSearchInput'),
        eventSearchClearBtn: createMockElement('eventSearchClearBtn'),
        eventSiteFilterBar: barMock,
        eventListTitle: createMockElement('eventListTitle'),
        eventsListContainer: createMockElement('eventsListContainer')
    };

    const sampleSites = [
        { id: 1, name: 'IEC Convention Center', area: 'Cebu City' },
        { id: 2, name: 'Tabok <script>xss</script>', area: 'Mandaue' }
    ];

    const sandbox = {
        eventViewMode: 'list',
        eventsData: [
            { id: 101, name: 'Cebu Gathering', event_date: '2099-05-10', time_start: '18:00', venue: 'IEC', site_id: 1, site_name: 'IEC Convention Center', site_area: 'Cebu City' },
            { id: 102, name: 'Tabok Outreach', event_date: '2099-05-10', time_start: '18:00', venue: 'Tabok Parish', site_id: 2, site_name: 'Tabok <script>xss</script>', site_area: 'Mandaue' },
            { id: 103, name: 'Custom Court Night', event_date: '2099-05-10', time_start: '18:00', venue: 'Covered Court', site_id: null, site_other: 'Covered Court' }
        ],
        document: {
            getElementById: id => fakeElements[id] || null
        },
        window: {
            FogSites: {
                getActiveSites: () => sampleSites
            },
            hasPerm: () => false,
            renderCalendarView: () => {}
        },
        console,
        Date,
        Number,
        String,
        Array,
        Set,
        Map,
        Boolean,
        RegExp
    };
    sandbox.window.document = sandbox.document;
    vm.createContext(sandbox);
    vm.runInContext(`${escapeHtmlSrc}\n${eventHelpersSrc}`, sandbox);

    // Render full markup helper & verify XSS escaping + hidden Reset on All Sites
    const defaultControlHtml = sandbox.window.renderEventSiteFilterControl(sampleSites, 'all');
    assert.ok(defaultControlHtml.includes('id="eventsSiteFilterSelect"'), 'Control must render #eventsSiteFilterSelect');
    assert.ok(defaultControlHtml.includes('data-events-site-select="1"'), 'Control must render data-events-site-select');
    assert.ok(defaultControlHtml.includes('📍 All Sites'), 'Control must include All Sites option');
    assert.ok(defaultControlHtml.includes('📍 Tabok &lt;script&gt;xss&lt;/script&gt; · Mandaue'), 'Site name must be escaped with escapeHtml()');
    assert.equal(defaultControlHtml.includes('<script>xss</script>'), false, 'Raw script tag must never appear unescaped');
    assert.ok(defaultControlHtml.includes('📍 Other / Custom'), 'Control must include Other / Custom option');
    assert.ok(/id="eventsSiteFilterResetBtn"[\s\S]*?\bhidden\b/.test(defaultControlHtml), 'Reset button must be hidden when on All Sites');

    // Initial list render shows all 3 events & Reset hidden
    sandbox.window.setEventViewMode('list');
    assert.equal(fakeElements.eventFilterToolbar.hidden, false);
    assert.equal(resetMock.hidden, true, 'Reset button stays hidden when filter is all');
    assert.equal(selectMock.classList.contains('is-filtered'), false);
    assert.ok(fakeElements.eventsListContainer.innerHTML.includes('Cebu Gathering'));
    assert.ok(fakeElements.eventsListContainer.innerHTML.includes('Tabok Outreach'));
    assert.ok(fakeElements.eventsListContainer.innerHTML.includes('Custom Court Night'));

    // Trigger delegated change event selecting Site #2
    selectMock.value = '2';
    barMock.dispatch('change', {
        target: {
            closest: sel => (sel === 'select[data-events-site-select]' ? selectMock : null)
        }
    });
    assert.equal(selectMock.classList.contains('is-filtered'), true, 'Selecting a site must apply warm-amber is-filtered class');
    assert.equal(resetMock.hidden, false, 'Selecting a site must reveal 1-tap Reset button');
    assert.ok(fakeElements.eventsListContainer.innerHTML.includes('Tabok Outreach'));
    assert.equal(fakeElements.eventsListContainer.innerHTML.includes('Cebu Gathering'), false, 'Non-matching site events must be filtered out');

    // Trigger delegated click on 1-tap Reset button -> restores All Sites & hides Reset
    barMock.dispatch('click', {
        target: {
            closest: sel => (sel === 'button[data-events-site-reset]' ? resetMock : null)
        }
    });
    assert.equal(selectMock.value, 'all');
    assert.equal(selectMock.classList.contains('is-filtered'), false);
    assert.equal(resetMock.hidden, true, 'Reset button must hide again once back on All Sites');
    assert.ok(fakeElements.eventsListContainer.innerHTML.includes('Cebu Gathering'));
    assert.ok(fakeElements.eventsListContainer.innerHTML.includes('Tabok Outreach'));

    // Switching to Calendar view hides the Events toolbar cleanly
    sandbox.window.setEventViewMode('calendar');
    assert.equal(fakeElements.eventFilterToolbar.hidden, true);
    assert.equal(fakeElements.eventSearchBar.hidden, true);
    assert.equal(fakeElements.eventSiteFilterBar.hidden, true);
});

// =========================================================================
// 2. UNIFIED CALENDAR — COLLAPSIBLE ZERO-SCROLL FILTER PANEL
// =========================================================================
test('v154 (2): Unified Calendar uses closed-by-default collapsible Filters panel with flex-wrap pills, embedded Site dropdown & 1-tap Clear', async () => {
    const calJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-calendar.js'), 'utf8');
    const calCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-calendar.css'), 'utf8');

    // 2A. CSS zero-scroll + collapsible card styling + preserved v145 Rose-Pink Birthdays
    const calFiltersRule = calCss.match(/\.fog-cal-filters\s*\{[^}]*\}/);
    assert.ok(calFiltersRule, 'fog-calendar.css must define .fog-cal-filters');
    assert.match(calFiltersRule[0], /flex-wrap\s*:\s*wrap/i, '.fog-cal-filters MUST use flex-wrap: wrap');
    assert.equal(/overflow-x\s*:\s*auto/i.test(calFiltersRule[0]), false, '.fog-cal-filters must NOT use overflow-x: auto');
    assert.equal(calCss.includes('.fog-cal-filters::-webkit-scrollbar'), false, 'Legacy horizontal filter scrollbar rule must be removed');
    assert.ok(calCss.includes('.fog-cal-filter-panel'), 'fog-calendar.css must style .fog-cal-filter-panel');
    assert.match(calCss, /\.fog-cal-filter-panel\s*\{[\s\S]*?#FFFFFF[\s\S]*?#EAE3DA[\s\S]*?border-radius:\s*14px/i, 'Filter panel card must use #FFFFFF surface, #EAE3DA border, and 14px radius');
    assert.ok(calCss.includes('.fog-cal-filter-panel[hidden]'), 'Hidden filter panel must enforce display: none');
    assert.ok(calCss.includes('.fog-cal-filters-toggle'), 'fog-calendar.css must style .fog-cal-filters-toggle');
    assert.ok(calCss.includes('.fog-cal-filters-clear'), 'fog-calendar.css must style .fog-cal-filters-clear');
    assert.match(calCss, /--fog-cal-birthday:\s*#EC4899/i, 'v145 Rose-Pink Birthdays token must stay intact');

    // 2B. Execute real fog-calendar.js in vm with delegated click & change listeners
    const listeners = new Map();
    const fakeContainer = {
        className: '',
        innerHTML: '',
        __fogCalBound: false,
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(fn);
        },
        dispatch(type, evt) {
            const fns = listeners.get(type) || [];
            for (const fn of fns) fn(evt);
        },
        contains() { return true; }
    };

    const feedData = {
        capabilities: {
            canAccessBookings: true,
            canRequestBookings: true,
            canApproveBookings: true
        },
        pendingApprovalCount: 2,
        sites: [
            { id: 1, name: 'IEC Convention Center', area: 'Cebu City' },
            { id: 2, name: 'Tabok <img src=x onerror=alert(1)>', area: 'Mandaue' }
        ],
        items: [
            {
                id: 'event-1',
                sourceType: 'event',
                title: 'Cebu Worship Night',
                siteId: 1,
                siteName: 'IEC Convention Center',
                startAt: '2026-05-14 18:00',
                endAt: '2026-05-14 20:00',
                allDay: false,
                colorToken: 'event'
            },
            {
                id: 'event-2',
                sourceType: 'event',
                title: 'Tabok Fellowship',
                siteId: 2,
                siteName: 'Tabok <img src=x onerror=alert(1)>',
                startAt: '2026-05-14 18:00',
                endAt: '2026-05-14 20:00',
                allDay: false,
                colorToken: 'event'
            },
            {
                id: 'birthday-9',
                layer: 'birthdays',
                type: 'birthday',
                category: 'birthday',
                sourceType: 'birthday',
                title: "Grace's Birthday",
                member_name: 'Grace',
                date: '2026-05-14',
                startAt: '2026-05-14',
                endAt: '2026-05-14',
                allDay: true,
                status: 'birthday',
                colorToken: 'birthday'
            }
        ]
    };

    const sandbox = {
        window: {
            location: { origin: 'https://portal.test' },
            hasPerm: () => true,
            addEventListener: () => {}
        },
        document: {
            getElementById: () => null,
            createElement: () => ({ style: {}, setAttribute() {}, remove() {} }),
            body: { appendChild() {} },
            addEventListener: () => {}
        },
        fetch: async () => ({
            ok: true,
            json: async () => feedData
        }),
        Intl,
        Date,
        URLSearchParams,
        console,
        setTimeout,
        clearTimeout,
        encodeURIComponent,
        Number,
        String,
        Array,
        Set,
        Map,
        Boolean,
        RegExp
    };
    sandbox.window.document = sandbox.document;
    vm.createContext(sandbox);
    vm.runInContext(calJs, sandbox);

    const FogCalendar = sandbox.window.FogCalendar;
    assert.ok(FogCalendar, 'window.FogCalendar must be initialized');
    FogCalendar.mount(fakeContainer);
    await new Promise(resolve => setImmediate(resolve));

    // Default collapsed state assertions
    assert.equal(FogCalendar.state.filtersOpen, false, 'Calendar filter panel MUST be closed by default');
    const defaultHtml = fakeContainer.innerHTML;
    assert.ok(defaultHtml.includes('data-cal-filters-toggle="1"'), 'Trigger button must include data-cal-filters-toggle');
    assert.ok(defaultHtml.includes('aria-expanded="false"'), 'Collapsed trigger button must expose aria-expanded="false"');
    assert.ok(defaultHtml.includes('aria-controls="fogCalFilterPanel"'), 'Trigger button must control #fogCalFilterPanel');
    assert.ok(defaultHtml.includes('🎛️ Filters'), 'Trigger button must show 🎛️ Filters label');
    assert.equal(defaultHtml.includes('data-cal-filters-clear="1"'), false, 'Clear button must be hidden when no non-default filter is active');
    assert.match(defaultHtml, /id="fogCalFilterPanel"[\s\S]*?\bhidden\b/, '#fogCalFilterPanel must carry hidden attribute when closed by default');
    assert.ok(defaultHtml.includes('fog-cal-legend'), 'Color legend must stay rendered below filter bar');
    assert.ok(defaultHtml.includes('data-action="toggle-birthdays"'), 'Legend Birthdays toggle must stay intact');

    // Helper to dispatch delegated click on an element with attributes
    const makeActionTarget = (attrs) => ({
        closest(sel) {
            if (sel === '[data-action]' && attrs['data-action']) return this;
            return null;
        },
        getAttribute(name) {
            return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null;
        }
    });

    // Click Filters trigger -> expands #fogCalFilterPanel
    fakeContainer.dispatch('click', {
        target: makeActionTarget({ 'data-action': 'toggle-filters', 'data-cal-filters-toggle': '1' })
    });
    assert.equal(FogCalendar.state.filtersOpen, true, 'Clicking Filters toggle must open panel');
    const openHtml = fakeContainer.innerHTML;
    assert.ok(openHtml.includes('aria-expanded="true"'), 'Open trigger button must expose aria-expanded="true"');
    assert.equal(/id="fogCalFilterPanel"[^>]*\bhidden\b/.test(openHtml), false, 'Open #fogCalFilterPanel must not have hidden attribute');
    assert.ok(openHtml.includes('Show Layer'), 'Expanded panel must include Show Layer section');
    assert.ok(openHtml.includes('Site / Location'), 'Expanded panel must include Site / Location section');
    for (const layerId of ['all', 'events', 'bookings', 'my_schedule', 'milestones', 'birthdays', 'pending']) {
        assert.ok(openHtml.includes(`data-cal-filter="${layerId}"`), `Expanded panel must preserve data-cal-filter="${layerId}"`);
    }
    assert.ok(openHtml.includes('data-cal-site-filter="1"'), 'Expanded panel must house full-width data-cal-site-filter select');
    assert.ok(openHtml.includes('Tabok &lt;img src=x onerror=alert(1)&gt;'), 'Site dropdown options must escape HTML via escapeHtml()');
    assert.equal(openHtml.includes('<img src=x onerror=alert(1)>'), false, 'Raw XSS payload must never appear unescaped');
    assert.ok(openHtml.includes('data-cal-filters-reset="1"'), 'Panel footer must include Reset Filters button');
    assert.ok(openHtml.includes('data-cal-filters-done="1"'), 'Panel footer must include Done button');

    // Select Site #2 while in 'all' layer -> filters events, preserves Rose-Pink Birthday, updates summary badge & shows Clear
    const siteSelectTarget = {
        value: '2',
        closest: sel => (sel === 'select[data-cal-site-filter]' ? siteSelectTarget : null)
    };
    fakeContainer.dispatch('change', { target: siteSelectTarget });
    assert.equal(FogCalendar.state.siteFilter, '2');
    FogCalendar.state.selectedDate = '2026-05-14';
    FogCalendar.state.cursorDate = new Date(2026, 4, 14);
    FogCalendar.toggleFiltersPanel(false); // collapse via helper / Done
    const filteredCollapsedHtml = fakeContainer.innerHTML;
    assert.ok(filteredCollapsedHtml.includes('aria-expanded="false"'));
    assert.ok(filteredCollapsedHtml.includes('fog-cal-filters-summary'), 'Active site filter must show compact summary badge on collapsed trigger');
    assert.ok(filteredCollapsedHtml.includes('Tabok &lt;img src=x onerror=alert(1)&gt;'), 'Active summary badge must escape site name with escapeHtml()');
    assert.ok(filteredCollapsedHtml.includes('data-cal-filters-clear="1"'), 'Active filter must reveal 1-tap Clear button beside trigger');
    assert.ok(filteredCollapsedHtml.includes('Tabok Fellowship'), 'Matching site event must render');
    assert.equal(filteredCollapsedHtml.includes('Cebu Worship Night'), false, 'Non-matching site event must be filtered out');
    assert.ok(filteredCollapsedHtml.includes("Grace&#39;s Birthday") || filteredCollapsedHtml.includes("Grace's Birthday"), 'Rose-Pink Birthday must be preserved when filtering by site');

    // Also combine Events layer filter -> summary shows Events · Site
    fakeContainer.dispatch('click', {
        target: makeActionTarget({ 'data-action': 'set-filter', 'data-cal-filter': 'events', 'data-filter': 'events' })
    });
    assert.equal(FogCalendar.state.activeFilter, 'events');
    assert.ok(fakeContainer.innerHTML.includes('· Events · Tabok &lt;img src=x onerror=alert(1)&gt;'), 'Active summary must combine active layer and site');

    // Click Done button -> collapses panel cleanly
    FogCalendar.toggleFiltersPanel(true);
    assert.equal(FogCalendar.state.filtersOpen, true);
    fakeContainer.dispatch('click', {
        target: makeActionTarget({ 'data-action': 'close-filters', 'data-cal-filters-done': '1' })
    });
    assert.equal(FogCalendar.state.filtersOpen, false, 'Clicking Done must collapse filter panel');

    // Click 1-tap Clear button -> resets layer to all, site to all, and hides Clear
    fakeContainer.dispatch('click', {
        target: makeActionTarget({ 'data-action': 'clear-filters', 'data-cal-filters-clear': '1' })
    });
    assert.equal(FogCalendar.state.activeFilter, 'all');
    assert.equal(FogCalendar.state.siteFilter, 'all');
    assert.equal(FogCalendar.state.showBirthdays, true);
    assert.equal(fakeContainer.innerHTML.includes('data-cal-filters-clear="1"'), false, 'Clear button must disappear after resetting to defaults');
    assert.ok(fakeContainer.innerHTML.includes('Cebu Worship Night'), 'All events must reappear after clearing filters');
});

// =========================================================================
// 3. CACHE-BUSTING (v154) & SECURITY CONTRACT
// =========================================================================
test('v154 (3): fog-portal-v154 Cache-Busting, escapeHtml() & zero inline dynamic handlers contract', async () => {
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const indexHtml = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const calJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-calendar.js'), 'utf8');
    const sitesJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-sites.js'), 'utf8');

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v154'"), 'public/sw.js must bump CACHE_NAME to fog-portal-v154');
    assert.ok(indexHtml.includes('fog_sw_reloaded_v154'), 'public/index.html must bump reload guard to fog_sw_reloaded_v154');

    const bumpedAssets = [
        '/js/app.js?v=13.34',
        '/css/fog-sites.css?v=154',
        '/js/fog-sites.js?v=154',
        '/css/fog-calendar.css?v=154',
        '/js/fog-calendar.js?v=154'
    ];
    for (const asset of bumpedAssets) {
        assert.ok(sw.includes(`'${asset}'`), `public/sw.js must precache ${asset}`);
        assert.ok(indexHtml.includes(asset), `public/index.html must load ${asset}`);
    }

    const inlineHandlerRe = /\bon(?:click|change|input|submit)\s*=/i;
    for (const [label, src] of [
        ['fog-calendar.js', calJs],
        ['fog-sites.js', sitesJs]
    ]) {
        assert.ok(src.includes('function escapeHtml('), `${label} must define escapeHtml()`);
        assert.equal(inlineHandlerRe.test(src), false, `${label} must have ZERO inline event handlers`);
    }
});
