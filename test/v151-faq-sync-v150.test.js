'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');

const {
    FAQ_ASSET_VERSION,
    FAQ_AUDIENCE_TABS,
    FAQ_SECTIONS,
    escapeHtml,
    getFaqSectionsForAccess,
    getTotalFaqGuideCount,
    renderFaqPageHtml
} = require('../lib/help-faq');

function buildItemSearchHaystack(section, item) {
    const stepsText = Array.isArray(item.steps) ? item.steps.join(' ') : '';
    return `${section.title || ''} ${item.question || ''} ${item.answer || ''} ${stepsText} ${item.keywords || ''}`.toLowerCase();
}

function searchFaqItems(query, sections = FAQ_SECTIONS) {
    const terms = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = [];
    for (const section of sections) {
        for (const item of section.items || []) {
            const haystack = buildItemSearchHaystack(section, item);
            if (terms.every(term => haystack.includes(term))) {
                matches.push({ sectionId: section.id, item });
            }
        }
    }
    return matches;
}

test('v151 (1): All v139–v150 feature entries, release label, and required search keywords are present in /faq/', async () => {
    const renderedGuestHtml = renderFaqPageHtml({ authenticated: false });
    const renderedAuthedHtml = renderFaqPageHtml({ authenticated: true });
    const staticFaqHtml = await fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');

    // Static fallback snapshot must stay byte-for-byte synced with renderFaqPageHtml({ authenticated: false })
    assert.equal(
        staticFaqHtml,
        renderedGuestHtml,
        'public/faq/index.html must match renderFaqPageHtml({ authenticated: false }) byte-for-byte'
    );

    // Release pill updated to reflect v166 / Current Portal Features
    assert.ok(
        renderedGuestHtml.includes('v166 / Current Portal Features'),
        'Rendered /faq/ HTML must display the updated v166 / Current Portal Features release label'
    );
    assert.ok(
        renderedAuthedHtml.includes('v166 / Current Portal Features'),
        'Authenticated /faq/ HTML must display the updated v166 / Current Portal Features release label'
    );

    // Every v139–v150 feature concept and key detail must be documented in rendered /faq/ HTML
    const requiredV139ToV150Phrases = [
        // Home Page & Spotlight Carousel (v143–v146, v148–v149)
        'Welcome Identity Card',
        'circular profile photo',
        'duplicate top-right header photo',
        'My Check-In QR',
        'Featured &amp; Highlights Spotlight Carousel',
        '3.5 seconds',
        'Reduced Motion',
        'Today’s Daily Manna',
        'Up Next',
        'top 3 upcoming gatherings',
        'My Daily Rhythm',
        'Quick Strip',
        'top photo banner',
        'Manage',
        'up to 8 slides',
        'without needing to refresh',
        // Events Page: Search, Collapsible Past Events, Icon Actions (v145–v146)
        'Upcoming Events',
        'Asia/Manila',
        'Past Events',
        'collapsed by default',
        'Event Search',
        'Pencil (Edit)',
        'Trash (Delete)',
        // Calendar Rose-Pink Birthdays (v145)
        'Rose-Pink Birthday',
        'Name-Only Privacy',
        'birth years',
        'Send Blessing',
        // Executive Event Details, 5-Photo Highlights Gallery & Zoomable Viewer (v147, v150)
        'Executive Event Details',
        'pinned top action bar',
        '2×2 mobile / 4×1 desktop',
        'Date, Time, and Venue pills',
        'Smooth Mobile Touch Scrolling',
        'background page stays locked',
        'Event Poster',
        'Event Highlights (X / 5)',
        '1× / 2× zoom',
        'Prev / Next',
        'Google Photos or Google Drive',
        '+ Add Photos',
        'up to 5 photos per event',
        'resized and compressed right in your browser',
        'cleans up the stored image file',
        // Event Templates & 1-Click Duplicate Event (v147)
        'Start from Template',
        'Saturday GiG',
        'Torchbearer’s Time',
        'Jam Outs',
        'Rehearsal &amp; Soundcheck',
        'Event Setup &amp; Dry Run',
        'Save as reusable template',
        '1-Click Duplicate Event',
        'blank date',
        // Minimalist Profile, Collapsed Quick-Login Pass & Forms Responded Badges (v139–v140)
        'My Quick-Login Pass',
        'Tap to reveal',
        'shoulder-surfing',
        'Forms Responded',
        'form title and submission date'
    ];

    for (const phrase of requiredV139ToV150Phrases) {
        assert.ok(
            renderedGuestHtml.includes(phrase),
            `/faq/ HTML must include v139–v150 guidance phrase: ${phrase}`
        );
    }

    // All 18 required search keywords must produce accurate live-search hits
    const requiredSearchTerms = [
        { query: 'spotlight', expectedIds: ['home-elevated-spotlight', 'home-spotlight-manage'] },
        { query: 'carousel', expectedIds: ['home-elevated-spotlight', 'home-spotlight-manage'] },
        { query: 'banner', expectedIds: ['home-spotlight-manage'] },
        { query: 'template', expectedIds: ['events-templates-duplicate'] },
        { query: 'duplicate', expectedIds: ['events-templates-duplicate', 'events-executive-details-viewer'] },
        { query: 'gallery', expectedIds: ['events-executive-details-viewer', 'events-highlights-upload'] },
        { query: 'photos', expectedIds: ['events-executive-details-viewer', 'events-highlights-upload'] },
        { query: 'zoom', expectedIds: ['events-executive-details-viewer'] },
        { query: 'compress', expectedIds: ['events-highlights-upload', 'home-spotlight-manage'] },
        { query: 'past events', expectedIds: ['events-search-past-upcoming'] },
        { query: 'search', expectedIds: ['events-search-past-upcoming'] },
        { query: 'birthday', expectedIds: ['calendar-birthdays-rose'] },
        { query: 'rose', expectedIds: ['calendar-birthdays-rose'] },
        { query: 'pencil', expectedIds: ['events-card-icon-actions'] },
        { query: 'trash', expectedIds: ['events-card-icon-actions'] },
        { query: 'forms responded', expectedIds: ['profile-pass-forms-badges', 'forms-answering'] },
        { query: 'quick-login', expectedIds: ['quick-pass-signin', 'profile-pass-forms-badges'] },
        { query: 'scroll', expectedIds: ['events-executive-details-viewer'] }
    ];

    for (const { query, expectedIds } of requiredSearchTerms) {
        const hits = searchFaqItems(query);
        assert.ok(hits.length > 0, `Live search for "${query}" must return at least one matching FAQ guide`);
        const hitIds = new Set(hits.map(h => h.item.id));
        for (const expectedId of expectedIds) {
            assert.ok(
                hitIds.has(expectedId),
                `Live search for "${query}" must match FAQ item "${expectedId}"`
            );
        }
    }
});

test('v151 (2): Audience filter taxonomy, live search, warm minimalist styling, Contact Support & XSS safety preserved', async () => {
    const validAudiences = new Set(['members', 'facilitators', 'leaders']);

    assert.deepEqual(
        FAQ_AUDIENCE_TABS.map(tab => tab.id),
        ['all', 'members', 'facilitators', 'leaders']
    );
    assert.equal(FAQ_SECTIONS.length, 10, 'FAQ_SECTIONS must retain all 10 canonical sections');
    assert.ok(getTotalFaqGuideCount(FAQ_SECTIONS) >= 43, 'Total FAQ guides must include all Sprint 1–4 and v139–v150 entries');

    // Every section and item must declare valid audience tokens and unique IDs
    const seenSectionIds = new Set();
    const seenItemIds = new Set();
    for (const section of FAQ_SECTIONS) {
        assert.ok(!seenSectionIds.has(section.id), `Duplicate section id: ${section.id}`);
        seenSectionIds.add(section.id);
        assert.ok(Array.isArray(section.audiences) && section.audiences.length > 0);
        for (const aud of section.audiences) {
            assert.ok(validAudiences.has(aud), `Section ${section.id} has invalid audience: ${aud}`);
        }
        for (const item of section.items) {
            assert.ok(!seenItemIds.has(item.id), `Duplicate FAQ item id: ${item.id}`);
            seenItemIds.add(item.id);
            assert.ok(Array.isArray(item.audiences) && item.audiences.length > 0);
            for (const aud of item.audiences) {
                assert.ok(validAudiences.has(aud), `Item ${item.id} has invalid audience: ${aud}`);
            }
        }
    }

    // Audience scoping verification for v139–v150 items
    const itemIdsForAudience = audience => new Set(
        getFaqSectionsForAccess({ audience }).flatMap(s => s.items.map(i => i.id))
    );
    const memberIds = itemIdsForAudience('members');
    const facilitatorIds = itemIdsForAudience('facilitators');
    const leaderIds = itemIdsForAudience('leaders');

    for (const memberItem of [
        'profile-pass-forms-badges',
        'home-elevated-spotlight',
        'events-search-past-upcoming',
        'events-executive-details-viewer',
        'calendar-birthdays-rose'
    ]) {
        assert.ok(memberIds.has(memberItem), `Youth & Members tab must include ${memberItem}`);
        assert.ok(facilitatorIds.has(memberItem), `Facilitators & Servants tab must include ${memberItem}`);
        assert.ok(leaderIds.has(memberItem), `Ministry Heads & Admins tab must include ${memberItem}`);
    }

    for (const servantItem of ['events-card-icon-actions', 'events-templates-duplicate']) {
        assert.ok(!memberIds.has(servantItem), `Youth & Members tab must not clutter with servant item ${servantItem}`);
        assert.ok(facilitatorIds.has(servantItem), `Facilitators & Servants tab must include ${servantItem}`);
        assert.ok(leaderIds.has(servantItem), `Ministry Heads & Admins tab must include ${servantItem}`);
    }

    for (const adminItem of ['home-spotlight-manage', 'events-highlights-upload']) {
        assert.ok(!memberIds.has(adminItem), `Youth & Members tab must not show admin-only item ${adminItem}`);
        assert.ok(!facilitatorIds.has(adminItem), `Facilitators & Servants tab must not show admin-only item ${adminItem}`);
        assert.ok(leaderIds.has(adminItem), `Ministry Heads & Admins tab must include ${adminItem}`);
    }

    // Contact Support, XSS safety, zero inline handlers, zero legacy copy, warm minimalist CSS
    const guestHtml = renderFaqPageHtml({ authenticated: false });
    const authedHtml = renderFaqPageHtml({ authenticated: true });
    const faqJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-faq.js'), 'utf8');
    const faqCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-faq.css'), 'utf8');

    assert.ok(guestHtml.includes('id="contact-support"'));
    assert.ok(guestHtml.includes('Sign in to message Support'));
    assert.match(guestHtml, /id="faqSupportAuthed"[^>]*hidden/);
    assert.doesNotMatch(guestHtml, /id="faqSupportGuest"[^>]*hidden/);
    assert.doesNotMatch(authedHtml, /id="faqSupportAuthed"[^>]*hidden/);
    assert.match(authedHtml, /id="faqSupportGuest"[^>]*hidden/);

    // Zero inline event handlers & zero innerHTML / storage in FAQ client
    const inlineEventPattern = /\bon(?:click|input|submit|change)\s*=/i;
    assert.ok(!inlineEventPattern.test(guestHtml), 'Rendered /faq/ HTML must have ZERO inline event handlers');
    assert.ok(!inlineEventPattern.test(faqJs), 'public/js/fog-faq.js must have ZERO inline event handlers');
    assert.ok(!/\binnerHTML\b/.test(faqJs), 'public/js/fog-faq.js must not use innerHTML');
    assert.ok(!/\b(?:localStorage|sessionStorage|indexedDB|caches)\b/.test(faqJs), 'public/js/fog-faq.js must not use browser storage');
    assert.ok(faqJs.includes('function escapeHtml('), 'public/js/fog-faq.js must preserve escapeHtml()');
    assert.equal(escapeHtml('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');

    // Zero legacy dead-end copy or internal secrets
    assert.doesNotMatch(
        guestHtml,
        /What is Account Claim\?|Account Claim helps an existing FOG member|Tap “Forgot password\?” on the Sign In page/i,
        '/faq/ must never reintroduce legacy Account Claim or password-first onboarding copy'
    );
    assert.doesNotMatch(
        guestHtml,
        /GEMINI_API_KEY|EMAIL_OUTBOX_ENCRYPTION_KEY|RESEND_API_KEY|celsocreeriii|\/home\/|D:\\Projects/i,
        '/faq/ must never leak credentials, env var names, or server paths'
    );

    // Warm minimalist palette (v144 harmonization) + v129 scroll-safe modal CSS intact
    assert.ok(faqCss.includes('#FAF8F5'), 'fog-faq.css must align canvas with v144 #FAF8F5 warm canvas');
    assert.ok(faqCss.includes('#FFFFFF'), 'fog-faq.css must preserve crisp #FFFFFF card surfaces');
    assert.ok(faqCss.includes('#EAE3DA'), 'fog-faq.css must align card borders with v144 #EAE3DA');
    assert.ok(faqCss.includes('height: 92dvh;'), 'fog-faq.css must preserve v129 92dvh scroll-safe modal geometry');
    assert.ok(faqCss.includes('min-height: 0;'), 'fog-faq.css must preserve min-height: 0 scroll flex guard');
    assert.ok(faqCss.includes('-webkit-overflow-scrolling: touch;'), 'fog-faq.css must preserve touch momentum scrolling');
    assert.ok(faqCss.includes('overscroll-behavior: contain;'), 'fog-faq.css must preserve overscroll-behavior: contain');
    assert.ok(faqCss.includes('touch-action: pan-y;'), 'fog-faq.css must preserve touch-action: pan-y');
});

test('v151 (3): fog-portal-v166 Cache-Busting Contract across public/sw.js, public/index.html, and /faq/ assets', async () => {
    assert.equal(FAQ_ASSET_VERSION, '166', 'FAQ_ASSET_VERSION in lib/help-faq.js must be bumped to 160');

    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const indexHtml = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const staticFaqHtml = await fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    const legacyFaqShim = await fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8');
    const renderedFaqHtml = renderFaqPageHtml({ authenticated: false });

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v166'"), 'public/sw.js must bump CACHE_NAME to fog-portal-v166');
    assert.ok(sw.includes("'/css/fog-faq.css?v=166'"), 'public/sw.js must precache /css/fog-faq.css?v=166');
    assert.ok(sw.includes("'/js/fog-faq.js?v=166'"), 'public/sw.js must precache /js/fog-faq.js?v=166');
    assert.ok(!sw.includes('/css/fog-faq.css?v=4c1'), 'public/sw.js must not leave stale /css/fog-faq.css?v=4c1');
    assert.ok(!sw.includes('/js/fog-faq.js?v=4c1'), 'public/sw.js must not leave stale /js/fog-faq.js?v=4c1');

    assert.ok(indexHtml.includes('fog_sw_reloaded_v166'), 'public/index.html must bump reload guard to fog_sw_reloaded_v166');

    assert.ok(renderedFaqHtml.includes('/css/fog-faq.css?v=166'), 'Rendered /faq/ HTML must load /css/fog-faq.css?v=166');
    assert.ok(renderedFaqHtml.includes('/js/fog-faq.js?v=166'), 'Rendered /faq/ HTML must load /js/fog-faq.js?v=166');
    assert.ok(staticFaqHtml.includes('/css/fog-faq.css?v=166'), 'public/faq/index.html must load /css/fog-faq.css?v=166');
    assert.ok(staticFaqHtml.includes('/js/fog-faq.js?v=166'), 'public/faq/index.html must load /js/fog-faq.js?v=166');
    assert.ok(legacyFaqShim.includes('/js/fog-faq.js?v=166'), 'public/faq/faq.js comment must reflect /js/fog-faq.js?v=166');
});
