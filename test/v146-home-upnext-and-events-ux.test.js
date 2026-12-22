'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const path = require('node:path');
const vm = require('node:vm');

const repositoryRoot = path.resolve(__dirname, '..');

function extractBlock(source, startMarker, endMarker) {
    const startIdx = source.indexOf(startMarker);
    assert.ok(startIdx >= 0, `Could not find start marker: ${startMarker}`);
    const endIdx = source.indexOf(endMarker, startIdx);
    assert.ok(endIdx > startIdx, `Could not find end marker: ${endMarker}`);
    return source.slice(startIdx, endIdx);
}

function createFakeElement(id = '') {
    const attrs = {};
    const listeners = {};
    const classes = new Set();
    const el = {
        id,
        value: '',
        innerHTML: '',
        innerText: '',
        textContent: '',
        hidden: false,
        className: '',
        style: {},
        dataset: {},
        attributes: attrs,
        childrenMap: {},
        classList: {
            add: (...names) => names.forEach(n => classes.add(n)),
            remove: (...names) => names.forEach(n => classes.delete(n)),
            contains: name => classes.has(name),
            toggle: (name, force) => {
                if (typeof force === 'boolean') {
                    if (force) classes.add(name);
                    else classes.delete(name);
                    return force;
                }
                if (classes.has(name)) {
                    classes.delete(name);
                    return false;
                }
                classes.add(name);
                return true;
            }
        },
        setAttribute(name, val) {
            attrs[name] = String(val);
        },
        getAttribute(name) {
            return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null;
        },
        addEventListener(type, fn) {
            if (!listeners[type]) listeners[type] = [];
            listeners[type].push(fn);
        },
        dispatchEvent(type, eventObj = {}) {
            (listeners[type] || []).forEach(fn => fn(eventObj));
        },
        contains(node) {
            return Boolean(node && (node === el || Object.values(el.childrenMap).includes(node)));
        },
        querySelector(selector) {
            if (selector.startsWith('#')) {
                return el.childrenMap[selector.slice(1)] || null;
            }
            return null;
        },
        focus() {
            el._focused = true;
        }
    };
    return el;
}

test('v146 (1): Home Up Next Full-Width Titles, Uniform Typography, Poster Thumb & Inline Date/Time + "Details →" CSS Contract', async () => {
    const homeCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-home.css'), 'utf8');
    const journeyJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'journey-dashboard.js'), 'utf8');

    // 1. 2-column grid layout for .journey-event (58px poster thumb + full remaining width)
    const eventRuleMatch = homeCss.match(
        /#pulseDashboardTab\s+#journeyFirstDashboard\.fh-home-shell\s+#journeyEventsCard\.fh-upnext-card\s+\.journey-event\s*\{([\s\S]*?)\}/
    );
    assert.ok(eventRuleMatch, 'fog-home.css must style #journeyEventsCard.fh-upnext-card .journey-event');
    const eventRule = eventRuleMatch[1];
    assert.match(eventRule, /grid-template-columns:\s*58px\s+minmax\(0,\s*1fr\)\s*!important/i, 'Up Next .journey-event must use 2-column grid (58px minmax(0, 1fr))');
    assert.match(eventRule, /column-gap:\s*12px/i, 'Up Next .journey-event must apply 12px column-gap');
    assert.match(eventRule, /row-gap:\s*8px/i, 'Up Next .journey-event must apply 8px row-gap');
    assert.match(eventRule, /align-items:\s*start/i, 'Up Next .journey-event must align-items: start');
    assert.equal(/grid-template-columns:\s*\d+px\s+minmax\(0,\s*1fr\)\s+auto/i.test(homeCss), false, 'fog-home.css must NOT revert .journey-event to 3-column grid at any breakpoint');

    // 2. Column 1 (Poster Thumbnail container spans rows 1-2 with warm minimalist fallback tile)
    const thumbRuleMatch = homeCss.match(
        /#pulseDashboardTab\s+#journeyFirstDashboard\.fh-home-shell\s+#journeyEventsCard\.fh-upnext-card\s+\.journey-event__thumb\s*\{([\s\S]*?)\}/
    );
    assert.ok(thumbRuleMatch, 'fog-home.css must style .journey-event__thumb');
    assert.match(thumbRuleMatch[1], /grid-column:\s*1/i, '.journey-event__thumb must sit in column 1');
    assert.match(thumbRuleMatch[1], /grid-row:\s*1\s*\/\s*span\s*2/i, '.journey-event__thumb must span rows 1-2');
    assert.match(thumbRuleMatch[1], /#FAF6F0/i, '.journey-event__thumb must use warm-ivory surface #FAF6F0');
    assert.match(thumbRuleMatch[1], /#EAE3DA/i, '.journey-event__thumb must use warm border #EAE3DA');

    // 3. Column 2, Row 1 (Detail wrapper uses full remaining width)
    const detailRuleMatch = homeCss.match(
        /\.journey-event__detail\s*\{([\s\S]*?)\}/
    );
    assert.ok(detailRuleMatch, 'fog-home.css must place .journey-event__detail in column 2 row 1');
    assert.match(detailRuleMatch[1], /grid-column:\s*2/i);
    assert.match(detailRuleMatch[1], /grid-row:\s*1/i);
    assert.match(detailRuleMatch[1], /min-width:\s*0/i);

    // 4. Uniform .journey-event__name typography across ALL 3 rows (NO :nth-child(n + 2) override)
    const nameRuleMatch = homeCss.match(
        /#pulseDashboardTab\s+#journeyFirstDashboard\.fh-home-shell\s+#journeyEventsCard\.fh-upnext-card\s+\.journey-event__name\s*\{([\s\S]*?)\}/
    );
    assert.ok(nameRuleMatch, 'fog-home.css must style .journey-event__name');
    assert.match(nameRuleMatch[1], /font-size:\s*0\.95rem/i, '.journey-event__name must use uniform 0.95rem font-size');
    assert.match(nameRuleMatch[1], /font-weight:\s*(700|800)/i, '.journey-event__name must use consistent bold weight');
    assert.match(nameRuleMatch[1], /line-height:\s*1\.32/i, '.journey-event__name must use 1.32 line-height');
    assert.match(nameRuleMatch[1], /color:\s*var\(--fh-ink\)/i, '.journey-event__name must use var(--fh-ink)');
    assert.equal(
        /\.journey-event:nth-child\(n\s*\+\s*2\)\s+\.journey-event__name\s*\{/i.test(homeCss),
        false,
        'fog-home.css must NOT shrink or fade .journey-event__name on rows 2-3'
    );

    // 5. Column 2, Row 2 inline footer bar with .journey-event__datetime-pill + consistent warm-amber .journey-event__arrow
    const footerRuleMatch = homeCss.match(
        /#pulseDashboardTab\s+#journeyFirstDashboard\.fh-home-shell\s+#journeyEventsCard\.fh-upnext-card\s+\.journey-event__footer\s*\{([\s\S]*?)\}/
    );
    assert.ok(footerRuleMatch, 'fog-home.css must style .journey-event__footer');
    assert.match(footerRuleMatch[1], /grid-column:\s*2/i, '.journey-event__footer must sit in column 2');
    assert.match(footerRuleMatch[1], /grid-row:\s*2/i, '.journey-event__footer must sit on row 2 beneath meta');
    assert.match(footerRuleMatch[1], /justify-content:\s*space-between/i, '.journey-event__footer must align date pill left and Details pill right');
    assert.match(footerRuleMatch[1], /flex-wrap:\s*nowrap/i, '.journey-event__footer must stay single-line');

    const dtPillRuleMatch = homeCss.match(
        /#pulseDashboardTab\s+#journeyFirstDashboard\.fh-home-shell\s+#journeyEventsCard\.fh-upnext-card\s+\.journey-event__datetime-pill\s*\{([\s\S]*?)\}/
    );
    assert.ok(dtPillRuleMatch, 'fog-home.css must style .journey-event__datetime-pill');
    assert.match(dtPillRuleMatch[1], /#FAF8F5/i, '.journey-event__datetime-pill must use subtle warm-ivory surface #FAF8F5');
    assert.match(dtPillRuleMatch[1], /#EAE3DA/i, '.journey-event__datetime-pill must use warm border #EAE3DA');

    const arrowRuleMatch = homeCss.match(
        /#pulseDashboardTab\s+#journeyFirstDashboard\.fh-home-shell\s+#journeyEventsCard\.fh-upnext-card\s+\.journey-event__arrow\s*\{([\s\S]*?)\}/
    );
    assert.ok(arrowRuleMatch, 'fog-home.css must style .journey-event__arrow');
    assert.match(arrowRuleMatch[1], /padding:\s*5px\s+12px/i, '.journey-event__arrow must use compact 5px 12px padding');
    assert.match(arrowRuleMatch[1], /font-size:\s*0\.78rem/i, '.journey-event__arrow must use 0.78rem font-size');
    assert.match(arrowRuleMatch[1], /background:\s*var\(--fh-amber-soft\)/i, '.journey-event__arrow must use warm-amber soft pill background');
    assert.equal(
        /\.journey-event:nth-child\(n\s*\+\s*2\)\s+\.journey-event__arrow\s*\{/i.test(homeCss),
        false,
        'fog-home.css must NOT override .journey-event__arrow to gray on rows 2-3'
    );

    // 6. Preserves v142/v143 zero-flicker contract in fog-home.css & journey-dashboard.js
    assert.match(homeCss, /min-height:\s*82px/i, 'Up Next card must preserve stable min-height: 82px');
    assert.match(homeCss, /\.journey-event:nth-child\(n\s*\+\s*4\)\s*\{\s*display:\s*none\s*!important;/i, 'Up Next card must preserve Top 3 visibility rule');
    assert.ok(journeyJs.includes('buildEventsSignature'), 'journey-dashboard.js must preserve buildEventsSignature');
    assert.ok(journeyJs.includes("inHomeShell && index < 3 ? 'Details →' : '›'"), 'journey-dashboard.js must preserve frame-1 Details → on top 3 rows');
});

test('v146 (2): Home Priority Reorder — Up Next appears strictly AFTER Daily Manna and strictly BEFORE My Daily Rhythm (#fogHomeDoorsZone)', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const homeStart = html.indexOf('<div id="pulseDashboardTab"');
    const homeEnd = html.indexOf('<div id="profileTab"', homeStart);
    assert.ok(homeStart >= 0 && homeEnd > homeStart, '#pulseDashboardTab must exist');
    const homeSlice = html.slice(homeStart, homeEnd);

    const greetingIdx = homeSlice.indexOf('id="fogHomeHeroZone"');
    const mannaIdx = homeSlice.indexOf('id="fogHomeDailyManna"');
    const upNextHeadingIdx = homeSlice.indexOf('id="fogHomeUpNextHeading"');
    const upNextCardIdx = homeSlice.indexOf('id="journeyEventsCard"');
    const rhythmZoneIdx = homeSlice.indexOf('id="fogHomeRhythmZone"');
    const doorsZoneIdx = homeSlice.indexOf('id="fogHomeDoorsZone"');
    const prayerCardIdx = homeSlice.indexOf('id="journeyPrayerCard"');
    const growthCardIdx = homeSlice.indexOf('id="journeyGrowthCard"');
    const communityZoneIdx = homeSlice.indexOf('id="fogHomeCommunityZone"');
    const quickStripIdx = homeSlice.indexOf('id="fogHomeQuickStrip"');
    const leaderStripIdx = homeSlice.indexOf('id="fogHomeLeaderStrip"');

    assert.ok(greetingIdx > 0, 'Zone 1 (#fogHomeHeroZone) must exist');
    assert.ok(mannaIdx > greetingIdx, 'Zone 2 (#fogHomeDailyManna) must follow Greeting');
    assert.ok(upNextHeadingIdx > mannaIdx, '#fogHomeUpNextHeading must follow Daily Manna');
    assert.ok(upNextCardIdx > upNextHeadingIdx, '#journeyEventsCard must follow #fogHomeUpNextHeading');
    assert.ok(rhythmZoneIdx > upNextCardIdx, '#fogHomeRhythmZone (My Daily Rhythm) must follow #journeyEventsCard (Up Next)');
    assert.ok(doorsZoneIdx > rhythmZoneIdx, '#fogHomeDoorsZone must sit inside My Daily Rhythm after Up Next');
    assert.ok(prayerCardIdx > doorsZoneIdx && growthCardIdx > prayerCardIdx, 'Prayer Covenant & Growth Journey doors must remain intact inside My Daily Rhythm');
    assert.ok(communityZoneIdx > growthCardIdx && quickStripIdx > communityZoneIdx, 'Community Quick Strip must follow My Daily Rhythm');
    assert.ok(leaderStripIdx > quickStripIdx, 'Leader Tools strip must follow Community Quick Strip');

    // Zero duplicate IDs & zero inline event handlers in Home
    const homeIds = [...homeSlice.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(homeIds).size, homeIds.length, '#pulseDashboardTab must contain zero duplicate DOM IDs');
    assert.equal(/\bon(click|input|submit|change)\s*=/i.test(homeSlice), false, '#pulseDashboardTab must contain zero inline handlers');
});

test('v146 (3): Events Nearest-First Sorting, Collapsible Past Events (Closed by Default), Live Search & Auto-Expand + v145 Preserved', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const appSrc = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const unifiedCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-theme-unified.css'), 'utf8');

    // 1. Markup & accessibility check inside #eventsTab
    const eventsTabStart = html.indexOf('<div id="eventsTab"');
    const eventsTabEnd = html.indexOf('<div id="attendanceTab"', eventsTabStart);
    assert.ok(eventsTabStart >= 0 && eventsTabEnd > eventsTabStart, '#eventsTab must exist');
    const eventsSlice = html.slice(eventsTabStart, eventsTabEnd);

    const searchBarIdx = eventsSlice.indexOf('id="eventSearchBar"');
    const searchInputIdx = eventsSlice.indexOf('id="eventSearchInput"');
    const searchClearIdx = eventsSlice.indexOf('id="eventSearchClearBtn"');
    const listContainerIdx = eventsSlice.indexOf('id="eventsListContainer"');
    assert.ok(searchBarIdx > 0 && searchInputIdx > searchBarIdx && searchClearIdx > searchInputIdx && listContainerIdx > searchClearIdx,
        '#eventSearchBar (#eventSearchInput + #eventSearchClearBtn) must sit directly above #eventsListContainer');

    // Search bar markup uses ZERO inline handlers
    const searchBarSnippet = eventsSlice.slice(searchBarIdx, listContainerIdx);
    assert.equal(/\bon(click|input|submit|change)\s*=/i.test(searchBarSnippet), false, 'Event search bar must use addEventListener with ZERO inline handlers');

    // Zero duplicate IDs inside #eventsTab
    const eventsIds = [...eventsSlice.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(eventsIds).size, eventsIds.length, '#eventsTab must have zero duplicate DOM IDs');

    // 2. CSS check in fog-theme-unified.css
    assert.ok(unifiedCss.includes('#eventsTab .fog-event-search-bar'), 'fog-theme-unified.css must style #eventsTab .fog-event-search-bar');
    assert.ok(unifiedCss.includes('#eventsTab #pastEventsSection'), 'fog-theme-unified.css must style #eventsTab #pastEventsSection');
    assert.ok(unifiedCss.includes('#eventsTab #pastEventsToggleBtn'), 'fog-theme-unified.css must style #eventsTab #pastEventsToggleBtn');
    assert.ok(unifiedCss.includes('#eventsTab #pastEventsList[hidden]'), 'fog-theme-unified.css must hide collapsed #pastEventsList[hidden]');
    assert.ok(unifiedCss.includes('#eventsTab .event-icon-action-btn'), 'fog-theme-unified.css must preserve v145 icon-only button styling');

    // 3. Extract real runtime helpers + setEventViewMode from public/js/app.js and execute in vm
    const escapeHtmlSrc = extractBlock(appSrc, 'function escapeHtml(value)', 'function bindPreregSearchResultsDelegate()');
    const eventHelpersSrc = extractBlock(appSrc, '// === P9 PHASE C EVENT EXPERIENCE HELPERS ===', 'window.loadEvents = async function()');

    const fakeElements = {
        viewBtnList: createFakeElement('viewBtnList'),
        viewBtnCal: createFakeElement('viewBtnCal'),
        calendarControls: createFakeElement('calendarControls'),
        eventSearchBar: createFakeElement('eventSearchBar'),
        eventSearchInput: createFakeElement('eventSearchInput'),
        eventSearchClearBtn: createFakeElement('eventSearchClearBtn'),
        eventListTitle: createFakeElement('eventListTitle'),
        eventsListContainer: createFakeElement('eventsListContainer')
    };

    let calendarRenderCount = 0;
    const editedIds = [];
    const deletedCalls = [];

    const sandbox = {
        eventViewMode: 'list',
        eventsData: [],
        document: {
            getElementById: id => fakeElements[id] || null
        },
        window: {
            hasPerm: perm => ['access_events', 'add_entries', 'edit_entries', 'delete_entries'].includes(perm),
            renderCalendarView: () => { calendarRenderCount += 1; },
            openEditEventModal: id => editedIds.push(id),
            triggerDeleteEvent: (id, name) => deletedCalls.push({ id, name })
        },
        Intl,
        Date,
        Number,
        String,
        Array,
        Object,
        Boolean
    };
    sandbox.window.window = sandbox.window;
    vm.createContext(sandbox);
    vm.runInContext(`${escapeHtmlSrc}\n${eventHelpersSrc}`, sandbox);

    // 3A. Manila date boundary (UTC 2026-12-17T16:30:00Z -> Manila 2026-12-18 00:30)
    const refDate = new Date('2026-12-17T16:30:00Z');
    assert.equal(sandbox.window.getManilaDateKey(refDate), '2026-12-18', 'getManilaDateKey must resolve Asia/Manila YYYY-MM-DD across UTC midnight');

    // 3B. Partition & chronological sorting (Upcoming ASC nearest-first; Past DESC most-recent-first)
    const sampleEvents = [
        { id: 10, name: 'Year-End 2027 Gala', event_date: '2027-12-09', time_start: '18:00', venue: 'Main Hall' },
        { id: 11, name: 'Summer Camp 2026', event_date: '2026-08-01', time_start: '08:00', venue: 'Cebu Retreat' },
        { id: 12, name: "Torchbearer's Time | 01-09-27", event_date: '2027-01-09', time_start: '17:00', venue: 'FOG Center' },
        { id: 13, name: 'Christmas Fellowship Evening', event_date: '2026-12-20', time_start: '18:30', venue: 'FOG Center' },
        { id: 14, name: 'Christmas Morning Prayer', event_date: '2026-12-20', time_start: '9:00', venue: 'Chapel', description: 'Early dawn devotion' },
        { id: 15, name: 'December Advent Night', event_date: '2026-12-05', time_start: '19:00', venue: 'Sanctuary' },
        { id: 16, name: 'Harvest Gala <img src=x onerror=alert(1)>', event_date: '2026-11-15', time_start: '16:00', venue: 'IC3 Pavilion', description: 'Thanksgiving banquet' },
        { id: 17, name: 'TBA Community Workshop', event_date: '', time_start: '', venue: 'Room 2' }
    ];

    const partitioned = sandbox.window.partitionAndSortEvents(sampleEvents, refDate);
    assert.equal(partitioned.today, '2026-12-18');
    assert.deepEqual(
        Array.from(partitioned.upcoming, e => e.id),
        [14, 13, 12, 10, 17],
        'Upcoming events must sort ASCENDING (nearest date & padded time first, undated fallback safe at end)'
    );
    assert.deepEqual(
        Array.from(partitioned.past, e => e.id),
        [15, 16, 11],
        'Past events must sort DESCENDING (most recently finished event first: 2026-12-05 -> 2026-11-15 -> 2026-08-01)'
    );

    // 3C. Initial render (no search): Upcoming on top, Past Events collapsed by default, v145 buttons & XSS escaping intact
    const capabilities = sandbox.window.getEventViewerCapabilities();
    const initial = sandbox.window.renderEventsListMarkup(sampleEvents, {
        capabilities,
        searchQuery: '',
        pastExpanded: false,
        referenceDate: refDate
    });
    assert.equal(initial.pastExpanded, false, 'Past Events must be collapsed by default');
    assert.ok(initial.html.includes('id="upcomingEventsSection"'), 'Must render Upcoming Events section');
    assert.ok(initial.html.includes('id="pastEventsSection"'), 'Must render Past Events section when past events exist');
    assert.match(initial.html, /id="pastEventsToggleBtn"[^>]*aria-expanded="false"/, 'Past Events toggle must start with aria-expanded="false"');
    assert.match(initial.html, /id="pastEventsToggleBtn"[^>]*aria-controls="pastEventsList"/, 'Past Events toggle must control #pastEventsList');
    assert.match(initial.html, /id="pastEventsList"[^>]*\bhidden\b/, '#pastEventsList must carry hidden attribute by default');

    // Nearest upcoming card appears before farthest upcoming card in rendered HTML
    const idxMorning = initial.html.indexOf('Christmas Morning Prayer');
    const idxTorch = initial.html.indexOf("Torchbearer&#39;s Time | 01-09-27");
    const idxGala2027 = initial.html.indexOf('Year-End 2027 Gala');
    assert.ok(idxMorning > 0 && idxTorch > idxMorning && idxGala2027 > idxTorch, 'Rendered HTML must list nearest upcoming events first');

    // Most recent past card appears before older past cards in rendered HTML
    const idxAdvent = initial.html.indexOf('December Advent Night');
    const idxHarvest = initial.html.indexOf('Harvest Gala');
    const idxSummer = initial.html.indexOf('Summer Camp 2026');
    assert.ok(idxAdvent > 0 && idxHarvest > idxAdvent && idxSummer > idxHarvest, 'Rendered Past Events HTML must list most recent past events first');

    // XSS safety + preserved v145 action buttons in BOTH Upcoming & Past sections
    assert.equal(initial.html.includes('<img src=x onerror=alert(1)>'), false, 'Dynamic event names must be HTML-escaped (zero XSS)');
    assert.ok(initial.html.includes('&lt;img src=x onerror=alert(1)&gt;'), 'Malicious markup must be safely escaped');
    assert.ok(initial.html.includes('data-event-action="edit" data-event-id="16"'), 'Past event card must retain v145 delegated Edit icon button');
    assert.ok(initial.html.includes('data-event-action="delete" data-event-id="16"'), 'Past event card must retain v145 delegated Delete icon button');
    assert.ok(initial.html.includes('>Details</button>') && initial.html.includes('>Form</button>') && initial.html.includes('>Growth</button>'), 'Event cards must retain Details, Form, and Growth buttons');
    assert.equal(/id="pastEventsToggleBtn"[^>]*onclick=/i.test(initial.html), false, 'Past Events toggle must NOT use inline onclick');

    // 3D. Search auto-expands Past Events on past match (by venue, date, or description) & escapes query
    const pastSearch = sandbox.window.renderEventsListMarkup(sampleEvents, {
        capabilities,
        searchQuery: 'Thanksgiving banquet',
        pastExpanded: false,
        referenceDate: refDate
    });
    assert.equal(pastSearch.upcoming.length, 0);
    assert.deepEqual(Array.from(pastSearch.past, e => e.id), [16]);
    assert.equal(pastSearch.pastExpanded, true, 'Active search matching a past event must auto-expand Past Events');
    assert.match(pastSearch.html, /id="pastEventsToggleBtn"[^>]*aria-expanded="true"/, 'Auto-expanded Past Events toggle must set aria-expanded="true"');
    assert.equal(/id="pastEventsList"[^>]*\bhidden\b/.test(pastSearch.html), false, 'Auto-expanded #pastEventsList must remove hidden attribute');
    assert.ok(pastSearch.html.includes('(1 match)'), 'Past Events badge must reflect search match count');

    const xssQueryRes = sandbox.window.renderEventsListMarkup(sampleEvents, {
        capabilities,
        searchQuery: '<script>alert(9)</script>',
        pastExpanded: false,
        referenceDate: refDate
    });
    assert.equal(xssQueryRes.html.includes('<script>'), false, 'Empty search state must HTML-escape search query');
    assert.ok(xssQueryRes.html.includes('&lt;script&gt;alert(9)&lt;/script&gt;'));

    // 3E. Interactive live search, clear-to-collapse restoration, manual toggle & calendar mode hiding
    sandbox.eventsData = sampleEvents;
    sandbox.window.setEventViewMode('list');
    assert.equal(fakeElements.eventSearchBar.hidden, false, 'Search bar must be visible in List mode');
    assert.match(fakeElements.eventsListContainer.innerHTML, /id="pastEventsToggleBtn"[^>]*aria-expanded="false"/);

    // Type into #eventSearchInput matching a past event -> auto-expands Past Events & reveals Clear button
    fakeElements.eventSearchInput.value = 'IC3 Pavilion';
    fakeElements.eventSearchInput.dispatchEvent('input');
    assert.equal(fakeElements.eventSearchClearBtn.hidden, false, 'Clear button must appear when search input is non-empty');
    assert.match(fakeElements.eventsListContainer.innerHTML, /id="pastEventsToggleBtn"[^>]*aria-expanded="true"/);

    // Click #eventSearchClearBtn -> resets query and restores collapsed default
    fakeElements.eventSearchClearBtn.dispatchEvent('click');
    assert.equal(fakeElements.eventSearchInput.value, '');
    assert.equal(fakeElements.eventSearchClearBtn.hidden, true);
    assert.match(fakeElements.eventsListContainer.innerHTML, /id="pastEventsToggleBtn"[^>]*aria-expanded="false"/);

    // Manual delegated toggle on #pastEventsToggleBtn flips aria-expanded & hidden state
    const toggleBtn = createFakeElement('pastEventsToggleBtn');
    toggleBtn.setAttribute('aria-expanded', 'false');
    const pastList = createFakeElement('pastEventsList');
    pastList.hidden = true;
    const pastSection = createFakeElement('pastEventsSection');
    toggleBtn.closest = sel => (sel === '#pastEventsToggleBtn' ? toggleBtn : (sel === '#pastEventsSection' ? pastSection : null));
    fakeElements.eventsListContainer.childrenMap.pastEventsToggleBtn = toggleBtn;
    fakeElements.eventsListContainer.childrenMap.pastEventsList = pastList;
    fakeElements.eventsListContainer.dispatchEvent('click', { target: toggleBtn });
    assert.equal(toggleBtn.getAttribute('aria-expanded'), 'true', 'Clicking #pastEventsToggleBtn must expand Past Events');
    assert.equal(pastList.hidden, false, 'Clicking #pastEventsToggleBtn must unhide #pastEventsList');
    assert.equal(pastSection.classList.contains('is-expanded'), true);

    // Delegated v145 Edit & Delete icon clicks inside #eventsListContainer still fire cleanly
    const editBtn = createFakeElement();
    editBtn.setAttribute('data-event-action', 'edit');
    editBtn.setAttribute('data-event-id', '16');
    editBtn.closest = sel => (sel === 'button[data-event-action]' ? editBtn : null);
    fakeElements.eventsListContainer.childrenMap.edit16 = editBtn;
    fakeElements.eventsListContainer.dispatchEvent('click', { target: editBtn });
    assert.deepEqual(editedIds, [16], 'Delegated v145 Edit icon click must invoke openEditEventModal(16)');

    const deleteBtn = createFakeElement();
    deleteBtn.setAttribute('data-event-action', 'delete');
    deleteBtn.setAttribute('data-event-id', '16');
    deleteBtn.setAttribute('data-event-name', 'Harvest Gala');
    deleteBtn.closest = sel => (sel === 'button[data-event-action]' ? deleteBtn : null);
    fakeElements.eventsListContainer.childrenMap.del16 = deleteBtn;
    fakeElements.eventsListContainer.dispatchEvent('click', { target: deleteBtn });
    assert.deepEqual(deletedCalls, [{ id: 16, name: 'Harvest Gala' }], 'Delegated v145 Delete icon click must invoke triggerDeleteEvent(16, name)');

    // Switching to calendar mode hides #eventSearchBar cleanly
    sandbox.window.setEventViewMode('calendar');
    assert.equal(fakeElements.eventSearchBar.hidden, true, 'Calendar view must hide #eventSearchBar');
    assert.equal(calendarRenderCount, 1);
});

test('v146 (4): fog-portal-v163 Cache-Busting Contract across public/sw.js and public/index.html', async () => {
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v163'"), 'public/sw.js must bump CACHE_NAME to fog-portal-v163');
    assert.ok(sw.includes('/css/fog-home.css?v=156'), 'public/sw.js must precache /css/fog-home.css?v=156');
    assert.ok(sw.includes('/css/fog-theme-unified.css?v=160'), 'public/sw.js must precache /css/fog-theme-unified.css?v=160');
    assert.ok(sw.includes('/js/app.js?v=13.42'), 'public/sw.js must precache /js/app.js?v=13.42');

    assert.ok(html.includes('fog_sw_reloaded_v163'), 'public/index.html must bump reload guard to fog_sw_reloaded_v163');
    assert.ok(html.includes('/css/fog-home.css?v=156'), 'public/index.html must link /css/fog-home.css?v=156');
    assert.ok(html.includes('/css/fog-theme-unified.css?v=160'), 'public/index.html must link /css/fog-theme-unified.css?v=160');
    assert.ok(html.includes('/js/app.js?v=13.42'), 'public/index.html must load /js/app.js?v=13.42');
});
