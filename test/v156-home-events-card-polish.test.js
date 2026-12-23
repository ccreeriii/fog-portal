const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const path = require('node:path');
const vm = require('node:vm');

const repositoryRoot = path.resolve(__dirname, '..');

function extractBlock(source, startMarker, endMarker) {
    const startIdx = source.indexOf(startMarker);
    assert.notEqual(startIdx, -1, `Expected marker "${startMarker}" in source`);
    const endIdx = source.indexOf(endMarker, startIdx);
    assert.notEqual(endIdx, -1, `Expected end marker "${endMarker}" after "${startMarker}"`);
    return source.slice(startIdx, endIdx);
}

// =========================================================================
// 1. HOME "UP NEXT" — LEFT-ALIGNED DATE/TIME PILL DIRECTLY BELOW VENUE
// =========================================================================
test('v156 (1): Home Up Next .journey-event__footer aligns date pill left below venue and Details pill right', async () => {
    const homeCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-home.css'), 'utf8');
    const journeyJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'journey-dashboard.js'), 'utf8');

    const footerMatch = homeCss.match(
        /#pulseDashboardTab\s+#journeyFirstDashboard\.fh-home-shell\s+#journeyEventsCard\.fh-upnext-card\s+\.journey-event__footer\s*\{([\s\S]*?)\}/
    );
    assert.ok(footerMatch, 'fog-home.css must style .journey-event__footer');
    assert.match(footerMatch[1], /grid-column:\s*2/i, '.journey-event__footer must sit in column 2 aligned with title and venue');
    assert.match(footerMatch[1], /grid-row:\s*2/i, '.journey-event__footer must sit on row 2 directly beneath venue');
    assert.match(footerMatch[1], /justify-content:\s*space-between/i, '.journey-event__footer must use justify-content: space-between');
    assert.match(footerMatch[1], /align-items:\s*center/i, '.journey-event__footer must vertically center pills');
    assert.match(footerMatch[1], /width:\s*100%/i, '.journey-event__footer must span full column 2 width');
    assert.match(footerMatch[1], /flex-wrap:\s*nowrap/i, '.journey-event__footer must stay on a single row');
    assert.equal(/justify-content:\s*flex-end/i.test(footerMatch[1]), false, '.journey-event__footer must no longer right-pack with flex-end');

    const arrowMatch = homeCss.match(
        /#pulseDashboardTab\s+#journeyFirstDashboard\.fh-home-shell\s+#journeyEventsCard\.fh-upnext-card\s+\.journey-event__arrow\s*\{([\s\S]*?)\}/
    );
    assert.ok(arrowMatch, 'fog-home.css must style .journey-event__arrow');
    assert.match(arrowMatch[1], /margin-left:\s*auto/i, '.journey-event__arrow must stay anchored right even if date pill is absent');
    assert.match(arrowMatch[1], /flex-shrink:\s*0/i, '.journey-event__arrow must never shrink/clip on narrow 360px screens');
    assert.match(arrowMatch[1], /white-space:\s*nowrap/i, '.journey-event__arrow must stay single-line');

    const pillMatch = homeCss.match(
        /#pulseDashboardTab\s+#journeyFirstDashboard\.fh-home-shell\s+#journeyEventsCard\.fh-upnext-card\s+\.journey-event__datetime-pill\s*\{([\s\S]*?)\}/
    );
    assert.ok(pillMatch, 'fog-home.css must style .journey-event__datetime-pill');
    assert.match(pillMatch[1], /background:\s*#FAF8F5/i, '.journey-event__datetime-pill must use warm #FAF8F5 surface');
    assert.match(pillMatch[1], /border:\s*1px\s+solid\s+#EAE3DA/i, '.journey-event__datetime-pill must use warm #EAE3DA border');
    assert.match(pillMatch[1], /white-space:\s*nowrap/i, '.journey-event__datetime-pill must stay single-line');

    // Confirm mobile <= 400px keeps compact padding and single-row fit for 360px screens
    assert.match(
        homeCss,
        /@media\s*\(max-width:\s*400px\)[\s\S]*?\.journey-event__footer\s*\{[\s\S]*?gap:\s*6px/i,
        'Mobile <= 400px must tighten .journey-event__footer gap for 360px screens'
    );

    // Confirm journey-dashboard.js preserves zero-flicker signature stability and DOM order (thumb -> detail(name, meta) -> footer(pill, arrow))
    assert.ok(journeyJs.includes('buildEventsSignature'), 'journey-dashboard.js must preserve zero-flicker signature helper');
    assert.ok(journeyJs.includes('existingSignature === nextSignature'), 'journey-dashboard.js must preserve zero-flicker signature guard');
    assert.match(
        journeyJs,
        /journey-event__detail[\s\S]*?journey-event__name[\s\S]*?journey-event__meta[\s\S]*?journey-event__footer[\s\S]*?journey-event__datetime-pill[\s\S]*?journey-event__arrow/,
        'journey-dashboard.js must keep thumb -> detail(name, venue meta) -> footer(datetime pill, Details arrow) order'
    );
});

// =========================================================================
// 2. EVENTS TAB LIST VIEW — BLANK-SPACE BUG FIX & HOME-MATCHING HIERARCHY
// =========================================================================
test('v156 (2): Events list CSS removes 200px column flex-basis gap and enforces Title -> plain Venue -> Date pill stack', async () => {
    const unifiedCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-theme-unified.css'), 'utf8');

    // Root-cause blank-space fix on .fog-event-list-info
    const infoMatch = unifiedCss.match(/#eventsTab\s+\.fog-event-list-info\s*\{([\s\S]*?)\}/);
    assert.ok(infoMatch, 'fog-theme-unified.css must define #eventsTab .fog-event-list-info');
    assert.equal(
        /flex:\s*1\s+1\s+200px/i.test(infoMatch[1]),
        false,
        '#eventsTab .fog-event-list-info must NOT use flex: 1 1 200px (causes 200px tall vertical blank gap in column flex)'
    );
    assert.equal(
        /min-height:\s*[1-9]\d{2,}px/i.test(infoMatch[1]),
        false,
        '#eventsTab .fog-event-list-info must NOT set an oversized min-height'
    );
    assert.match(infoMatch[1], /flex:\s*0\s+0\s+auto/i, '#eventsTab .fog-event-list-info must shrink-wrap vertically with flex: 0 0 auto');
    assert.match(infoMatch[1], /flex-direction:\s*column/i, '#eventsTab .fog-event-list-info must stack title, venue, and date pill vertically');

    // Secondary blank-space fix on .fog-event-list-body (overrides fog-calendar.css justify-content: space-between & flex-wrap: wrap)
    const bodyMatch = unifiedCss.match(/#eventsTab\s+\.fog-event-list-body\s*\{([\s\S]*?)\}/);
    assert.ok(bodyMatch, 'fog-theme-unified.css must define #eventsTab .fog-event-list-body');
    assert.match(bodyMatch[1], /flex-direction:\s*column/i, '#eventsTab .fog-event-list-body must use column direction');
    assert.match(bodyMatch[1], /justify-content:\s*flex-start/i, '#eventsTab .fog-event-list-body must explicitly reset justify-content: flex-start');
    assert.match(bodyMatch[1], /flex-wrap:\s*nowrap/i, '#eventsTab .fog-event-list-body must explicitly reset flex-wrap: nowrap');
    const gapMatch = bodyMatch[1].match(/gap:\s*(\d+)px/i);
    assert.ok(gapMatch && Number(gapMatch[1]) >= 10 && Number(gapMatch[1]) <= 14, 'Gap between details and actions must be a tight 10px-14px');

    // Plain-text venue line (NO pill/box/border/background)
    const venueMatch = unifiedCss.match(/#eventsTab\s+\.fog-event-list-venue\s*\{([\s\S]*?)\}/);
    assert.ok(venueMatch, 'fog-theme-unified.css must style #eventsTab .fog-event-list-venue');
    assert.match(venueMatch[1], /display:\s*block/i, '.fog-event-list-venue must be display: block on its own line');
    assert.match(venueMatch[1], /color:\s*#78716C/i, '.fog-event-list-venue must use muted warm stone #78716C');
    assert.match(venueMatch[1], /background:\s*transparent/i, '.fog-event-list-venue must have transparent background (no pill box)');
    assert.match(venueMatch[1], /border:\s*none/i, '.fog-event-list-venue must have no border');
    assert.match(venueMatch[1], /border-radius:\s*0/i, '.fog-event-list-venue must have no pill border-radius');

    // Standalone rounded date/time pill matching Home Up Next
    const dtPillMatch = unifiedCss.match(/#eventsTab\s+\.fog-event-datetime-pill\s*\{([\s\S]*?)\}/);
    assert.ok(dtPillMatch, 'fog-theme-unified.css must style #eventsTab .fog-event-datetime-pill');
    assert.match(dtPillMatch[1], /display:\s*inline-flex/i, '.fog-event-datetime-pill must be inline-flex');
    assert.match(dtPillMatch[1], /width:\s*fit-content/i, '.fog-event-datetime-pill must size cleanly to its label');
    assert.match(dtPillMatch[1], /margin-top:\s*6px/i, '.fog-event-datetime-pill must sit cleanly below venue on its own line');
    assert.match(dtPillMatch[1], /border-radius:\s*999px/i, '.fog-event-datetime-pill must be a rounded pill');
    assert.match(dtPillMatch[1], /background:\s*#FAF8F5/i, '.fog-event-datetime-pill must use warm #FAF8F5 background');
    assert.match(dtPillMatch[1], /border:\s*1px\s+solid\s+#EAE3DA/i, '.fog-event-datetime-pill must use warm #EAE3DA border');

    // Old inline pills wrapper must no longer exist
    assert.equal(unifiedCss.includes('#eventsTab .fog-event-list-pills'), false, 'Legacy inline .fog-event-list-pills rule must be removed');
});

test('v156 (3): renderEventListCardHtml renders Title -> plain Venue -> 12h Date pill -> Actions in Upcoming & Past with XSS & delegation safety', async () => {
    const appSrc = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const escapeHtmlSrc = extractBlock(appSrc, 'function escapeHtml(value)', 'function bindPreregSearchResultsDelegate()');
    const eventHelpersSrc = extractBlock(appSrc, '// === P9 PHASE C EVENT EXPERIENCE HELPERS ===', 'window.loadEvents = async function()');

    const sandbox = {
        eventViewMode: 'list',
        eventsData: [],
        document: { getElementById: () => null },
        window: {
            hasPerm: perm => ['access_events', 'add_entries', 'edit_entries', 'delete_entries'].includes(perm),
            renderCalendarView: () => {}
        },
        Intl, Date, Number, String, Array, Object, Boolean, RegExp
    };
    sandbox.window.window = sandbox.window;
    vm.createContext(sandbox);
    vm.runInContext(`${escapeHtmlSrc}\n${eventHelpersSrc}`, sandbox);

    const refDate = new Date('2026-10-01T08:00:00+08:00');
    const sampleEvents = [
        {
            id: 601,
            name: 'Harvest Summit <img src=x onerror=alert(1)>',
            event_date: '2026-12-05',
            time_start: '14:00',
            site_id: 2,
            site_name: 'IEC Convention Center',
            site_area: 'Cebu City',
            has_poster: true,
            poster_url: '/api/events/601/media/poster',
            photos_url: 'https://photos.example.com/harvest'
        },
        {
            id: 602,
            name: 'Youth Retreat',
            event_date: '2026-12-12',
            time_start: '09:00',
            site_other: 'OAD Tabor Hills <b>Custom</b>',
            has_poster: false
        },
        {
            id: 603,
            name: 'Past Fellowship Night',
            event_date: '2026-09-19',
            time_start: '09:00',
            venue: 'FOG Ministry Center',
            has_poster: false
        }
    ];

    const capabilities = sandbox.window.getEventViewerCapabilities();
    const rendered = sandbox.window.renderEventsListMarkup(sampleEvents, {
        capabilities,
        searchQuery: '',
        siteFilter: 'all',
        pastExpanded: true,
        referenceDate: refDate
    });

    const html = rendered.html;

    // Must NOT use legacy inline pill row or rounded site chip box
    assert.equal(html.includes('fog-event-list-pills'), false, 'Events list cards must not wrap venue and date inline inside .fog-event-list-pills');
    assert.equal(html.includes('fog-event-site-chip'), false, 'Events list cards must not wrap venue in .fog-event-site-chip pill box');
    assert.equal(html.includes('📍'), false, 'Events list venue line must be clean plain text without pin emoji pill');

    // Verify strict vertical ordering on Upcoming card 601: Title -> plain Venue -> 12h Date pill -> Link badges -> Actions
    const card601Start = html.indexOf('data-event-id="601"');
    const card602Start = html.indexOf('data-event-id="602"');
    const card601Html = html.slice(card601Start, card602Start);

    const titleIdx = card601Html.indexOf('<strong class="fog-event-list-title"');
    const venueIdx = card601Html.indexOf('<div class="fog-event-list-venue">IEC Convention Center · Cebu City</div>');
    const pillIdx = card601Html.indexOf('<span class="fog-event-datetime-pill">Dec 5, 2026 · 2:00 PM</span>');
    const badgesIdx = card601Html.indexOf('<div class="fog-event-link-badges">');
    const actionsIdx = card601Html.indexOf('<div class="event-actions">');

    assert.ok(titleIdx !== -1, 'Card must render .fog-event-list-title');
    assert.ok(venueIdx !== -1, 'Card must render plain-text .fog-event-list-venue');
    assert.ok(pillIdx !== -1, 'Card must render standalone .fog-event-datetime-pill with 12h AM/PM time');
    assert.ok(badgesIdx !== -1, 'Card with photos_url must render optional .fog-event-link-badges');
    assert.ok(actionsIdx !== -1, 'Card must render .event-actions');
    assert.ok(
        titleIdx < venueIdx && venueIdx < pillIdx && pillIdx < badgesIdx && badgesIdx < actionsIdx,
        'Card hierarchy must strictly follow Title -> plain Venue -> Date pill -> optional Badges -> Actions'
    );

    // Verify site_other XSS escaping on card 602
    assert.ok(html.includes('<div class="fog-event-list-venue">OAD Tabor Hills &lt;b&gt;Custom&lt;/b&gt;</div>'));
    assert.equal(html.includes('<img src=x onerror=alert(1)>'), false, 'Event title must be escaped with escapeHtml()');
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'), 'Escaped event title must appear safely');

    // Verify Past Event card 603 uses exact same hierarchy (Title -> plain Venue -> 12h Date pill -> Actions)
    const card603Start = html.indexOf('data-event-id="603"');
    const card603Html = html.slice(card603Start);
    const pastTitleIdx = card603Html.indexOf('<strong class="fog-event-list-title"');
    const pastVenueIdx = card603Html.indexOf('<div class="fog-event-list-venue">FOG Ministry Center</div>');
    const pastPillIdx = card603Html.indexOf('<span class="fog-event-datetime-pill">Sep 19, 2026 · 9:00 AM</span>');
    const pastActionsIdx = card603Html.indexOf('<div class="event-actions">');
    assert.ok(
        pastTitleIdx !== -1 && pastVenueIdx !== -1 && pastPillIdx !== -1 && pastActionsIdx !== -1 &&
        pastTitleIdx < pastVenueIdx && pastVenueIdx < pastPillIdx && pastPillIdx < pastActionsIdx,
        'Past event cards must use the exact same Title -> plain Venue -> Date pill -> Actions hierarchy'
    );

    // Preserved v145 delegated actions & zero inline dynamic handlers in v156 card/venue helpers
    assert.ok(card601Html.includes('>Details</button>'));
    assert.ok(card601Html.includes('>Form</button>'));
    assert.ok(card601Html.includes('>Growth</button>'));
    assert.ok(card601Html.includes('data-event-action="edit" data-event-id="601"'));
    assert.ok(card601Html.includes('data-event-action="delete" data-event-id="601"'));
    const cardRendererSrc = extractBlock(appSrc, 'function resolveEventListVenueLabel(e)', 'window.renderEventsListMarkup = function');
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(cardRendererSrc), false, 'v156 event card/venue helpers must have ZERO inline event handlers');
    const card601InfoHtml = card601Html.slice(0, actionsIdx);
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(card601InfoHtml), false, 'Rendered card thumb/title/venue/date/badge markup must have ZERO inline event handlers');
});

// =========================================================================
// 3. CACHE-BUSTING (v156) ACROSS SW.JS & INDEX.HTML
// =========================================================================
test('v156 (4): fog-portal-v173 cache-busting is aligned across public/sw.js and public/index.html', async () => {
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v173';"), 'public/sw.js must bump CACHE_NAME to fog-portal-v173');
    assert.ok(html.includes('fog_sw_reloaded_v173'), 'public/index.html must bump reload guard to fog_sw_reloaded_v173');

    const bumpedAssets = [
        '/js/app.js?v=13.42',
        '/css/fog-home.css?v=156',
        '/css/fog-theme-unified.css?v=160'
    ];
    for (const asset of bumpedAssets) {
        assert.ok(sw.includes(`'${asset}'`), `public/sw.js must precache ${asset}`);
        assert.ok(html.includes(asset), `public/index.html must reference ${asset}`);
    }
});
