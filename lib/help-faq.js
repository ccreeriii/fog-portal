'use strict';

/**
 * Fire Of God Ministries Community Portal — Help Center & FAQ Knowledge Base
 * Synced with Sprints 1–4 & Portal Releases v139–v173 (v173).
 *
 * Security & Privacy Rules:
 * - Zero admin credentials, internal server paths, .env variable names, or private operational URLs.
 * - All dynamic/template strings rendered into HTML MUST pass through escapeHtml().
 * - Zero inline onclick/oninput/onsubmit/onchange handlers in rendered markup (delegated data-faq-* only).
 */

const FAQ_ASSET_VERSION = '243';

const FAQ_AUDIENCE_TABS = Object.freeze([
    Object.freeze({ id: 'all', icon: '✨', label: 'All' }),
    Object.freeze({ id: 'members', icon: '🙌', label: 'Youth & Members' }),
    Object.freeze({ id: 'facilitators', icon: '🔥', label: 'Facilitators & Servants' }),
    Object.freeze({ id: 'leaders', icon: '🛡️', label: 'Ministry Heads & Admins' })
]);

const FAQ_PREVIEW_PROFILES = Object.freeze(new Set(['guest', 'member', 'leader', 'administrator']));

const CONTACT_SUPPORT_CATEGORIES = Object.freeze([
    'Account & Sign-in',
    'Profile & Member Record',
    'Events & Attendance',
    'Ministry & Community',
    'Technical Problem',
    'Other'
]);

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

const RAW_FAQ_SECTIONS = [
    {
        id: 'quick-pass',
        audience: 'public',
        primaryAudience: 'members',
        audiences: ['members', 'facilitators', 'leaders'],
        icon: '🔑',
        shortLabel: 'Home, Profile & Pass',
        badge: 'Everyone · v160',
        title: 'Home Dashboard, Profile, Quick-Login Pass & 4-Digit Quick PIN',
        summary: 'Sign in with 1 tap, explore the elevated Home & Spotlight Carousel, use Offline Mode & Automatic Sync Queue when signal drops, keep your Quick-Login Pass collapsed for calm clarity, and know which spaces use a 4-Digit Quick PIN.',
        permissionAny: [],
        permissionAll: [],
        items: [
            {
                id: 'quick-pass-signin',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do I sign in with 1 tap using my Quick-Login Pass?',
                answer: 'Open your personal Quick-Login Pass link (which starts with /pass/...) sent by your ministry leader or tucked inside your Profile under My Quick-Login Pass (collapsed by default — tap to reveal). One tap signs you straight into the Community Portal with no password to type and keeps you signed in with a 365-Day Persistent Session.',
                steps: [
                    'Tap your personal Quick-Login Pass link from Messenger, Viber, or SMS.',
                    'The Portal automatically verifies your encrypted pass token and opens your Home Dashboard right away.',
                    'Your session stays active for up to 365 days on that phone or browser so you will not have to log in again every week.',
                    'Prefer a backup method? Google Sign-In and your Unique Pass ID remain fully supported on the Sign In screen.'
                ],
                keywords: 'quick-login pass 1-tap instant login pass token 365-day persistent session passwordless google sign-in unique pass id collapsed tap to reveal'
            },
            {
                id: 'quick-pass-homescreen',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do I Add to Home Screen on iPhone or Android for 365-day app access?',
                answer: 'Adding the Portal to your phone Home Screen turns it into a fast, full-screen app icon that keeps your 365-Day Persistent Session ready whenever you arrive at church or fellowship.',
                steps: [
                    'iPhone (Safari): Sign in via your Quick-Login Pass first, tap the Share button (square with arrow), scroll down, and tap "Add to Home Screen".',
                    'Android (Chrome): Sign in via your Quick-Login Pass, tap the three-dot menu (⋮) in the top right, and tap "Install app" or "Add to Home screen".',
                    'Open the Portal from your new Home Screen icon — it launches smoothly and also enables Push notifications on supported devices.'
                ],
                keywords: 'add to home screen iphone safari android chrome pwa install phone 365-day login offline'
            },
            {
                id: 'quick-pass-revoke',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What should I do if I accidentally shared my Quick-Login Pass link?',
                answer: 'Treat your Quick-Login Pass link like your personal house key. If you ever forward it by mistake or switch phones, use 1-Click Reset / Revoke Pass right away.',
                steps: [
                    'Open your Profile inside the Portal, tap to reveal your collapsed "My Quick-Login Pass" card, and tap "Reset / Revoke Pass".',
                    'Your old pass link stops working immediately and a brand-new encrypted Quick-Login Pass link is generated for you.',
                    'If you cannot access your phone, message a Shepherd Lead or Admin — they can revoke your old pass immediately from Member Directory.'
                ],
                keywords: 'reset revoke pass shared link mistake security stolen phone invalidate collapsed tap to reveal'
            },
            {
                id: 'quick-pass-zero-vs-pin',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'Which Portal spaces are Zero-PIN and which use a 4-Digit Quick PIN?',
                answer: 'Everyday ministry and growth spaces open instantly with Zero-PIN friction, while private pastoral and personal data spaces add a fast 4-Digit Quick PIN shield with 5-attempt lockout protection.',
                steps: [
                    'Zero-PIN Spaces (instant 1-tap access): Home, Daily Manna, Calendar & Bookings, Events, FOG Forms, FOG Equip Training, Facilitator Hub, Arcade, Prayer Wall, and Campfires.',
                    '4-Digit Quick PIN Spaces (extra privacy lock): FlameKeep, Member Directory, Private Journal, and Admin Settings.',
                    'Security protection: After 5 wrong PIN guesses, PIN entry automatically pauses with a temporary 5-minute lockout to keep member information safe. Once unlocked, your PIN stays unlocked for 30 minutes of active use.'
                ],
                keywords: 'zero-pin 4-digit quick pin lockout 5-attempt flamekeep member directory private journal admin settings facilitator hub fog equip'
            },
            {
                id: 'quick-pass-leader-manage',
                audiences: ['facilitators', 'leaders'],
                question: 'How do leaders send or reset a member’s Quick-Login Pass link or 4-Digit PIN?',
                answer: 'Authorized leaders can help members get back into the Portal in seconds right inside Member Directory — no complicated password resets required.',
                steps: [
                    'Open Member Directory (enter your own 4-Digit Quick PIN when prompted) and search for the member.',
                    'Tap "Copy Quick-Login Pass" to send their 1-tap /pass/... link privately via Messenger, Viber, or SMS.',
                    'Need to invalidate a leaked link or clear a forgotten PIN? Tap "Reset / Revoke Pass" or "Reset 4-Digit PIN" on the member card so they can set a fresh PIN on their next visit.'
                ],
                keywords: 'leader send pass link reset pin member directory onboarding help locked out'
            },
            {
                id: 'profile-pass-forms-badges',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How does the minimalist Profile organize sections, protect my Quick-Login Pass, and keep mobile navigation uncluttered?',
                answer: 'Your redesigned Profile puts everyday details and serving info first while keeping your Quick-Login Pass and lower settings neatly collapsed — and the streamlined mobile bottom bar leaves comfortable side clearance on curved phone screens.',
                steps: [
                    'Collapsed Quick-Login Pass: "My Quick-Login Pass" starts collapsed by default ("Tap to reveal") so nobody glancing at your screen sees your private login link (shoulder-surfing protection), while your Check-In QR stays 1-tap accessible for fast Saturday check-in.',
                    'Executive Profile Hierarchy & Collapsible Lower Sections: Roles, Participation & Schedule appear right below Personal Details and Edit Profile Details, followed by your "Forms Responded" badges (metadata only: form title and submission date — never your private answers). Lower preferences — Legal & Privacy, Birthday Blessings, Notification Preferences, and admin branding settings — stay neatly collapsed until tapped.',
                    'Streamlined Curved-Screen Bottom Nav & Private Journal Access: The mobile bottom bar gives extra horizontal clearance away from curved screen edges and keeps everyday tabs easy to tap. Open your Private Journal anytime from the Sidebar Menu or inside Spiritual Growth (protected by your 4-Digit Quick PIN and end-to-end encryption).'
                ],
                keywords: 'minimalist profile collapsed quick-login pass tap to reveal shoulder-surfing privacy check-in qr forms responded badges metadata form title submission date roles participation schedule collapsible accordions legal privacy birthday blessings notification preferences admin branding curved screen bottom nav navigation sidebar menu spiritual growth private journal'
            },
            {
                id: 'home-elevated-spotlight',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What is on the elevated Home Dashboard and Featured & Highlights Spotlight Carousel?',
                answer: 'Your Home page brings together your Check-In QR, community highlights, today’s Scripture, and upcoming gatherings in one calm, warm minimalist layout.',
                steps: [
                    'Welcome Identity Card & 1-Tap Check-In QR: Tap your larger circular profile photo on the Welcome Card to open your Profile (the duplicate top-right header photo stays hidden while you are on Home), and tap the warm-amber "My Check-In QR" bar anytime at the welcome desk.',
                    'Featured & Highlights Spotlight Carousel: Automatically rotates featured community slides every ~3.5 seconds and gently pauses whenever you touch, hover, or enable Reduced Motion on your device.',
                    'Daily Manna, Unified 12-Hour Up Next Cards & My Daily Rhythm: Read Today’s Daily Manna, check "Up Next" showing the top 3 upcoming gatherings placed right above "My Daily Rhythm" (each card displaying its poster thumbnail, Title, plain-text Venue, and clean 12-hour AM/PM Date & Time pill), and jump anywhere quickly via the compact Quick Strip.',
                    'Consistent Warm Design Across Tabs: Growth, Prayer, Journal, Groups, Events, and Games share the same warm minimalist canvas, crisp cards, and warm-amber accents while preserving each section’s signature top photo banner.'
                ],
                keywords: 'home dashboard welcome identity card circular profile photo duplicate header hidden warm-amber my check-in qr featured highlights spotlight carousel banner 3.5 seconds pause touch hover reduced motion today daily manna up next top 3 12-hour am pm date time pill venue poster thumbnail my daily rhythm quick strip warm design growth prayer journal groups events games top photo banners'
            },
            {
                id: 'home-spotlight-manage',
                audiences: ['leaders'],
                question: 'How do Ministry Heads & Admins manage the Home Spotlight Carousel?',
                answer: 'Authorized Ministry Heads and Admins can curate Featured & Highlights slides right from the Home page so announcements and event photos stay fresh automatically.',
                steps: [
                    'Tap "Manage" on the Spotlight Carousel to create featured announcements, set optional start and end schedule dates, toggle slides active or inactive, or delete old announcements.',
                    'Upload compressed banner images right from your phone or computer — banners are resized and compressed in the browser before upload so Home loads quickly.',
                    'Link each slide to an upcoming Event, a Portal Tab (like Events, Calendar, or FOG Forms), or a safe internal path (such as /faq/).',
                    'Auto-Curated Up to 8 Slides: The carousel automatically blends up to 8 slides from pinned announcements, upcoming event posters, and recent Event Highlights photos — loading immediately right after login without needing to refresh.'
                ],
                keywords: 'manage spotlight carousel banner featured announcements schedule start end dates toggle active upload compress link event portal tab internal path delete 8 slides auto-curated pinned upcoming posters event highlights login refresh ministry head admin'
            },
            {
                id: 'offline-mode-overview',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'Using the Portal Offline: What works without internet?',
                answer: 'The Community Portal keeps everyday screens working smoothly even when phone signal drops at parishes, campuses, or barrio outreach venues — while keeping live and sensitive privacy tools strictly online-only.',
                steps: [
                    'Offline-Ready Screens: Home, Daily Manna, Check-In QR, Events, Unified Calendar, Sites, Worship Hub, Weekly Prep, FOG Arcade, and /faq/ (Help Center) remain accessible without internet using saved non-PII snapshots.',
                    'Online-Only Live & Privacy Tools: Silas AI, FlameKeep, Member Directory PII, FOG Center Bookings, Cover Board, and System Backups pause with a calm reconnect notice so private pastoral records and contact details are never stored loosely on shared devices.',
                    'Calm Offline Banner & Auto-Refresh: A warm amber offline banner confirms when saved data is displayed, and the Portal automatically refreshes once internet returns.'
                ],
                keywords: 'offline mode without internet no signal what works offline home daily manna check-in qr events unified calendar sites worship hub weekly prep fog arcade faq online-only silas ai flamekeep member directory pii bookings cover board backups'
            },
            {
                id: 'offline-sync-queue',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do Offline Actions and the Automatic Sync Queue (View Queue) work?',
                answer: 'Everyday ministry and community actions save safely to your device’s offline queue when signal drops and sync automatically without duplicates once you reconnect.',
                steps: [
                    'Actions That Queue Safely Offline: Prayer Wall requests & intercessions, 21-Day Prayer Covenant messages, FOG Arcade & Faith Quest scores, Facilitator 30-Second Debriefs & Weekly Prep check-ins, FOG Forms, end-to-end encrypted Private Journal entries, and Check-Ins.',
                    'Automatic Duplicate-Free Sync: Every queued action carries a unique duplicate-protection key so reconnecting never double-posts attendance, prayers, or Life Points.',
                    'Inspect Anytime with "View Queue": Tap "View Queue" (or "Review") on the offline banner to see saved items, tap "Sync All Now" when back online, or tap "Retry" or "Discard" on any item that needs attention.'
                ],
                keywords: 'offline actions automatic sync queue view queue outbox retry discard sync all now prayers arcade scores facilitator debriefs prep check-ins fog forms encrypted journal check-ins duplicate protection idempotency'
            }
        ]
    },
    {
        id: 'events-attendance',
        audience: 'public',
        primaryAudience: 'members',
        audiences: ['members', 'facilitators', 'leaders'],
        icon: '🎟️',
        shortLabel: 'Events, Gallery & Templates',
        badge: 'Events · Sprint 1A & v160',
        title: 'Events, Multi-Site Filters, Photo Gallery, Templates & Attendance Stats',
        summary: 'Filter simultaneous events with a zero-scroll Site dropdown, view unified 12-hour AM/PM event cards, upload optional custom Slideshow / Spotlight thumbnails, track visiting guests cleanly alongside 4-box attendance stats, explore 5-photo Event Highlights, and use recurring templates.',
        permissionAny: ['access_events', 'access_attendance', 'access_checkin'],
        permissionAll: [],
        items: [
            {
                id: 'events-prereg-clean',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do returning members and first-time guests pre-register without duplicates?',
                answer: 'Open any Event invite link and tap whether you have joined FOG before. Returning members pick their existing record cleanly (preventing duplicate profiles), while first-time guests enter their details once and get a Quick Check-In QR Pass.',
                steps: [
                    'Tap the shared Event link (or open Events inside the Portal) and choose "Yes, I have" if you attended before, or "No, I’m new" if this is your first time.',
                    'Returning members type at least 3 letters of their first or last name and tap Register next to their name.',
                    'First-time guests fill out their name, age, and optional contact details, then save their Quick Check-In QR Pass to their gallery (or simply give their name at the welcome desk).'
                ],
                keywords: 'pre-registration prereg returning member first-time guest duplicate qr pass share invite'
            },
            {
                id: 'events-search-past-upcoming',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do Upcoming Events, collapsible Past Events, and live Event Search work?',
                answer: 'The Events page keeps upcoming gatherings at the top in Asia/Manila time while tucking Past Events away neatly until you need them.',
                steps: [
                    'Upcoming Events: Automatically sorted nearest-first (Asia/Manila time) so this week’s gatherings are always first in view.',
                    'Collapsible Past Events: Past Events start collapsed by default to keep scrolling uncluttered. Tap Past Events anytime to expand them sorted most recent first.',
                    'Live Event Search: Type a title, venue, date, or description keyword into the search bar to filter instantly. Matching Past Events automatically expand while you search and collapse back again when you clear the search box.'
                ],
                keywords: 'upcoming events nearest-first asia/manila past events collapsed expand most recent first live event search title venue date description clear filter'
            },
            {
                id: 'events-card-icon-actions',
                audiences: ['facilitators', 'leaders'],
                question: 'What do the streamlined Event card actions (Details, Form, Growth, Pencil, and Trash) do?',
                answer: 'Event cards keep everyday controls crystal-clear while switching Edit and Delete to compact icons matching Member Directory.',
                steps: [
                    'Labeled Action Buttons: Tap "Details" to open the Event Details popup, "Form" to jump to a linked FOG Form, or "Growth" to view or link Growth Journey steps.',
                    'Compact Icon Buttons: Authorized leaders see a Pencil (Edit) icon button and a Trash (Delete) icon button matching Member Directory so mobile cards stay tidy and easy to tap.'
                ],
                keywords: 'event card actions details form growth pencil edit trash delete icon buttons member directory streamlined'
            },
            {
                id: 'events-executive-details-viewer',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do I view Executive Event Details, Event Highlights (X / 5), and the zoomable photo viewer?',
                answer: 'Tap any event to open the redesigned Executive Event Details popup with crisp KPI stats, smooth mobile touch scrolling, and a full-screen zoomable photo gallery.',
                steps: [
                    'Executive Event Details Popup: Features a pinned top action bar (Duplicate / Edit / Close for authorized leaders, Close for members), 2×2 mobile / 4×1 desktop attendance KPI boxes, and structured Date, Time, and Venue pills.',
                    'Smooth Mobile Touch Scrolling: Scroll comfortably through event details and photos on iPhone and Android while the background page stays locked behind the modal.',
                    'Zoomable Full-Screen Viewer: Tap the Event Poster or any photo in Event Highlights (X / 5) to open the full-screen lightbox with 1× / 2× zoom, Prev / Next arrows, and Escape key or backdrop tap to close.',
                    'External Album Links: Whenever a Google Photos or Google Drive album link is provided for the event, it appears right alongside the highlights gallery.'
                ],
                keywords: 'executive event details popup pinned top action bar duplicate edit close 2x2 4x1 attendance kpi boxes date time venue pills smooth mobile touch scroll background locked event poster event highlights 5 photos gallery lightbox viewer 1x 2x zoom prev next arrows keyboard backdrop google photos drive album'
            },
            {
                id: 'events-highlights-upload',
                audiences: ['leaders'],
                question: 'How do Ministry Heads & Admins add or remove Event Highlights photos (up to 5 per event)?',
                answer: 'Showcase up to 5 favorite photos per event right inside Event Details — with automatic in-browser compression so pages stay fast.',
                steps: [
                    'Open an event’s Details popup and tap "+ Add Photos" inside Event Highlights (X / 5) to upload up to 5 photos per event.',
                    'Automatic In-Browser Compression: Phone photos are automatically resized and compressed right in your browser before upload so pages load quickly without overloading the server.',
                    'Automatic File Cleanup: Removing an individual highlight photo or deleting the event automatically cleans up the stored image file.'
                ],
                keywords: 'add photos event highlights gallery up to 5 photos upload resize compress browser fast server cleanup remove delete photo ministry head admin'
            },
            {
                id: 'events-templates-duplicate',
                audiences: ['facilitators', 'leaders'],
                question: 'How do Event Templates and 1-Click Duplicate Event speed up scheduling gatherings?',
                answer: 'Stop retyping weekly event descriptions — start from a built-in recurring preset, save your own custom templates, or duplicate any past event in one click.',
                steps: [
                    'Searchable "Start from Template" Picker: Inside Create Event, search and select from 5 recurring presets — Saturday GiG, Torchbearer’s Time, Jam Outs, Rehearsal & Soundcheck, and Event Setup & Dry Run.',
                    'Save Custom Templates: Check "Save as reusable template" when setting up a recurring format to add it to your team’s picker (and delete custom templates anytime you no longer need them).',
                    '1-Click Duplicate Event: Tap "Duplicate" in the pinned top bar of any Event Details popup to open Create Event pre-filled with the same details and poster — with a blank date ready for you to pick.'
                ],
                keywords: 'event templates start from template searchable picker create event saturday gig torchbearers time jam outs rehearsal soundcheck event setup dry run save as reusable template delete custom template 1-click duplicate event pre-fill poster blank date'
            },
            {
                id: 'events-additive-4box',
                audiences: ['facilitators', 'leaders'],
                question: 'How does the Additive 4-Box Attendance Math work (and why is Turnout % capped at 100%)?',
                answer: 'Every event report uses clear, additive 4-box math so your headcount boxes always add up cleanly without confusing overlap:',
                steps: [
                    'Exact formula: Arrived = Pre-Reg’d Arrived + Walk-Ins + New Walk-Ins.',
                    'Pre-Reg’d Arrived counts people who pre-registered beforehand and checked in at the venue.',
                    'Walk-Ins counts returning members who arrived without pre-registering; New Walk-Ins counts brand-new guests who registered on-site.',
                    'Turnout % is strictly capped between 0–100% (Pre-Reg’d Arrived ÷ Total Pre-Registered), so unexpected walk-ins never skew turnout above 100%.',
                    'First-Timers Overlap Note: The First-Timers badge highlights total first-time attendees (combining pre-registered first-timers and New Walk-Ins). It is an informational overlap metric and is already included inside Arrived — never add it on top of Arrived.',
                    'Visiting-Guest Footnote: Whenever visiting guests from other communities check in to an event, Check-In Station and Event Details show a subtle secondary footnote ("Includes X visiting guest(s) from other communities") without changing any of the 4-box totals or Turnout %.'
                ],
                keywords: 'additive 4-box attendance stats arrived pre-reg walk-ins new walk-ins turnout 0-100 first-timers overlap math visiting guests footnote'
            },
            {
                id: 'events-checkin-station',
                audiences: ['facilitators', 'leaders'],
                question: 'How do Check-In volunteers use the Live Check-In Station tabs?',
                answer: 'At the welcome table, the Live Check-In Station splits check-in into fast mobile tabs so queues move quickly even during peak Saturday arrivals.',
                steps: [
                    'Pre-Registered tab: Search a name or scan their Member/Event QR Pass for a 1-tap arrival check-in.',
                    'Member Walk-In tab: Quickly check in returning members who forgot to pre-register.',
                    'New Guest tab: Register first-time visitors on the spot — optionally capturing their Community Status so they count under New Walk-Ins and route accurately into FlameKeep’s First-Timers welcome queue.'
                ],
                keywords: 'live check-in station tabs qr check-in welcome desk attendance volunteers community status flamekeep'
            },
            {
                id: 'events-offline-checkin-pack',
                audiences: ['facilitators', 'leaders'],
                question: 'How do Leaders & Ushers use the Outreach Offline Check-In Pack in low-signal venues?',
                answer: 'Before visiting a parish, school, chapel, or barrio with weak signal, authorized Check-In leaders can download a lightweight, privacy-first Offline Check-In Pack so QR scanning and name search keep moving smoothly with zero internet.',
                steps: [
                    'Download Before Outreach: Open Check-In Station while online, select your Event, and tap "Download for Offline Check-In".',
                    'Names & QR Codes Only (Zero Contact Info): The pack saves member names and QR codes only — phone numbers, emails, birthdays, addresses, and pastoral notes are never downloaded.',
                    'Offline QR & 3-Letter Search: Scan QR passes (or type at least 3 letters in Search) to check returning members in offline. Already-checked-in warnings prevent duplicate scans, and saved check-ins sync automatically once signal returns.',
                    '24-Hour Auto-Expiry & 1-Tap Purge: Packs automatically expire and delete after 24 hours, wipe immediately on Sign Out, and can be cleared anytime in 1 tap with the "Purge" button when outreach ends.'
                ],
                keywords: 'outreach offline check-in pack download for offline check-in leaders ushers parish school barrio weak signal names qr codes only zero contact info 24 hours auto-expire purge 1-tap search sync'
            },
            {
                id: 'events-12h-cards-spotlight-thumb',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do the unified 12-hour Event cards and optional Slideshow / Spotlight Image work?',
                answer: 'Home Up Next and the Events list share one crisp card layout with friendly 12-hour AM/PM times, and leaders can optionally upload a custom widescreen thumbnail for the Home Spotlight Carousel.',
                steps: [
                    'Unified Event Card Layout: Every card on Home Up Next and Events shows the poster thumbnail, bold Title, plain-text Venue, and a clear 12-hour AM/PM Date & Time pill so times are effortless to scan on any phone.',
                    'Optional Slideshow / Spotlight Image (Event Leaders & Admins): Inside Create or Edit Event, upload an optional Slideshow / Spotlight Image tailored for the wide Home Carousel. Photos are auto-compressed right in your browser before upload.',
                    'Automatic Poster Fallback & 1-Tap Removal: If no custom Slideshow / Spotlight Image is uploaded, the carousel automatically falls back to the Event Poster. Tap "Remove Custom Image" anytime inside Edit Event to revert back to the poster.'
                ],
                keywords: '12-hour am pm event cards unified layout home up next events list poster thumbnail title venue date time pill slideshow spotlight image custom thumbnail auto-compressed fallback remove custom image create edit event'
            },
            {
                id: 'events-multisite-registry',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do the Sites Registry, zero-scroll Events Site Dropdown, and collapsible Calendar Filters work?',
                answer: 'As FOG outreach expands across Cebu City, parishes, schools, barrios, and regional hubs, the Sites Registry and zero-scroll Site controls keep simultaneous Saturday gatherings effortless to filter on any phone.',
                steps: [
                    'Sites Registry (Event Planners & Admins): Tap "📍 Sites" inside Events to manage active gathering locations (defaulting to IEC Convention Center plus parishes, chapels, schools, and outreach sites) and link any event to its site.',
                    'Zero-Scroll Events Site Dropdown: Use the compact Site dropdown (All Sites, IEC Convention Center, active outreach sites, and Other / Custom) with a 1-tap "Reset" button right above the Events list to narrow simultaneous gatherings with zero horizontal scrolling — working seamlessly alongside live Event Search and collapsible Past Events.',
                    'Collapsible Unified Calendar Filters: Tap the closed-by-default "Filters" button on Unified Calendar to open a wrapping filter panel covering all layers (including Rose-Pink Birthdays) with zero side-scrolling, plus the Unified Calendar Site Filter dropdown and a 1-tap "Clear" button.'
                ],
                keywords: 'sites registry multi-site outreach zero-scroll events site dropdown reset iec convention center other custom simultaneous events unified calendar site filter collapsible filters button clear wrapping rose-pink birthdays'
            },
            {
                id: 'community-status-visiting-guests',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do Community Status and Visiting Guests work across Pre-Registration, Check-In, Profile, and Member Directory?',
                answer: 'Members and guests can share their community connection in one tap so shepherds follow up warmly with people looking for a spiritual home without over-messaging visiting friends from other communities.',
                steps: [
                    'Three Clear Choices: Select "FOG Member / Regular", "No Community Yet / Exploring", or "Guest — Another Community" (which lets visiting guests enter their home community name) during public Pre-Registration, on-site New Guest Check-In, or in your Profile.',
                    'Optional Home Site: Members and explorers can pick their Home Site (parish, school, or outreach hub) on their Profile or Member Directory card.',
                    'Member Directory Site & Affiliation Filters: Authorized leaders can filter the Directory by Community Status, Home Site, and Attended Event Site (and export safe CSV rosters) to plan local outreach and follow-ups cleanly.'
                ],
                keywords: 'community status visiting guests fog member exploring guest another community home site pre-registration check-in profile member directory filters csv'
            }
        ]
    },
    {
        id: 'calendar-bookings',
        audience: 'public',
        primaryAudience: 'members',
        audiences: ['members', 'facilitators', 'leaders'],
        icon: '📅',
        shortLabel: 'Calendar & Bookings',
        badge: 'Calendar · Wave 2 & v154',
        title: 'Unified Calendar, Birthdays & IEC Center Bookings',
        summary: 'Browse all 5 community calendar layers plus Rose-Pink Birthdays inside a zero-scroll collapsible Filters panel, subscribe via iCal (.ics), request IEC Center rooms, and link bookings to Events.',
        permissionAny: ['access_events', 'access_ministries'],
        permissionAll: [],
        items: [
            {
                id: 'calendar-5-layers',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do I browse the 5-layer Unified Calendar, use collapsible Filters, and subscribe via iCal (.ics)?',
                answer: 'The Unified Calendar brings together every gathering in one clean view with a closed-by-default Filters button that wraps all color-coded layers without side-scrolling, plus an iCal (.ics) feed for your phone calendar.',
                steps: [
                    'Open Calendar & Bookings (Zero-PIN access) and switch between Month, Week, or Agenda view.',
                    'Tap the "Filters" button to expand the zero-scroll wrapping filter panel, toggle any of the 5 layers (Community Events, IEC Center Room Bookings, Ministry Schedules, Liturgical & Feast Days, and My Serving Schedule) plus Rose-Pink Birthdays, pick a Site from the Site dropdown, or tap "Clear" to reset all filters in 1 tap.',
                    'Tap "Subscribe (.ics)" to copy or open the iCal feed in Apple Calendar, Google Calendar, or Outlook so updates appear automatically.'
                ],
                keywords: '5-layer unified calendar collapsible filters button zero-scroll wrapping clear site dropdown ical .ics subscribe google calendar apple calendar layers schedule'
            },
            {
                id: 'calendar-birthdays-rose',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How does the Rose-Pink Birthdays dot layer work on the Unified Calendar?',
                answer: 'Celebrate community members right on the Unified Calendar through the toggleable Rose-Pink Birthday dot layer — designed with strict name-only privacy.',
                steps: [
                    'Name-Only Privacy: Birthday markers display member names only — birth years, ages, and personal contact info are never exposed on the calendar.',
                    'Toggleable Layer Chip: Show or hide Rose-Pink Birthday dots anytime via the calendar legend / filter chip.',
                    'Send Blessing: When a brother or sister is celebrating a birthday today, tap "Send Blessing" right from the calendar to send warm encouragement.'
                ],
                keywords: 'rose-pink birthday birthdays dot layer unified calendar name-only privacy no birth years contact info toggleable legend filter chip send blessing'
            },
            {
                id: 'calendar-iec-rooms',
                audiences: ['facilitators', 'leaders'],
                question: 'How do I request an IEC Center room using the 13-ministry dropdown?',
                answer: 'Ministry servants and leaders can request rooms at the IEC Center directly from the Bookings workspace with automatic conflict checking.',
                steps: [
                    'Open Calendar & Bookings → "Request Room" and pick the date, start/end time, and IEC Center room.',
                    'Select your ministry from the standardized 13-ministry dropdown so requests route cleanly and stay consistent across reports.',
                    'Review any time-conflict alerts, enter your event purpose and expected headcount, and submit for approval.'
                ],
                keywords: 'iec center room bookings 13-ministry dropdown request room approval conflict'
            },
            {
                id: 'calendar-link-event',
                audiences: ['facilitators', 'leaders'],
                question: 'How do I link an IEC Center room booking to a Portal Event without duplicate calendar cards?',
                answer: 'When a gathering already has a Portal Event (for pre-registration and check-in), link the room booking directly to that Event so the calendar shows one clean unified entry instead of two duplicate cards.',
                steps: [
                    'While creating or editing an IEC Center room booking, open the "Linked Portal Event" selector.',
                    'Choose the matching Portal Event and save.',
                    'The Unified Calendar automatically merges the room badge onto the Event card and keeps venue and time details aligned.'
                ],
                keywords: 'link booking portal event avoid duplicate calendar cards merged venue'
            }
        ]
    },
    {
        id: 'fog-forms',
        audience: 'public',
        primaryAudience: 'members',
        audiences: ['members', 'facilitators', 'leaders'],
        icon: '📝',
        shortLabel: 'FOG Forms Studio',
        badge: 'Forms · Sprint 1B',
        title: 'FOG Forms Studio v2',
        summary: 'Answer smart branching forms like 2027-facilitator-signup, or build mobile-first forms with offline SVG charts and CSV export.',
        permissionAny: ['access_events', 'access_ministries'],
        permissionAll: [],
        items: [
            {
                id: 'forms-answering',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do I answer a branching FOG Form (like 2027-facilitator-signup)?',
                answer: 'FOG Forms adapt automatically to your answers so you only see the questions that apply to you — with Zero-PIN access right on your phone.',
                steps: [
                    'Open the form from the FOG Forms tab or tap a direct form link (for example, 2027-facilitator-signup).',
                    'Answer each step — choosing options like "Brand-New Facilitator" or "Returning Facilitator" automatically routes you to the matching follow-up section.',
                    'Tap Submit to save your response and see an instant confirmation screen.',
                    'Your submitted form also appears on your Profile as a clean "Forms Responded" badge (metadata only: form title and submission date, never your private answers).'
                ],
                keywords: 'fog forms branching 2027-facilitator-signup submit answer form mobile forms responded badges metadata'
            },
            {
                id: 'forms-studio-builder',
                audiences: ['facilitators', 'leaders'],
                question: 'How do leaders build forms in FOG Forms Studio v2 (Build | Theme & Banner | Settings) with Dynamic Active FOG Sites?',
                answer: 'Authorized form creators get a mobile-first 3-tab Forms Studio designed for fast editing on both phone and desktop, including live Sites Registry dropdowns.',
                steps: [
                    'Build tab: Add and reorder questions across 11 field types (Short Text, Paragraph, Multiple Choice, Checkboxes, Dropdown, Linear Scale, Date, Time, Email, Phone, and Section Breaks), plus set section routing and conditional logic rules.',
                    'Dynamic Active FOG Sites (v229): On any Dropdown, Single Choice, or Checkboxes field, switch "Option Source" from Custom Options to "📍 Dynamic: Active FOG Sites" so the field automatically pulls all live active venues from the Sites Registry (with optional "Other" support and server-side validation).',
                    'Theme & Banner tab: Customize the accent color and upload an event or ministry banner image.',
                    'Settings tab: Set the form slug, open/close dates, member-only vs. public access, and custom confirmation message.'
                ],
                keywords: 'fog forms studio v2 build theme banner settings 11 field types section routing conditional logic dynamic active fog sites option source sites registry'
            },
            {
                id: 'forms-analytics-csv',
                audiences: ['facilitators', 'leaders'],
                question: 'How do I view Offline SVG Charts, paginated responses, and CSV exports?',
                answer: 'Open any form’s Responses modal to see visual summaries and individual answers without relying on external charting scripts.',
                steps: [
                    'Summary view renders crisp offline SVG charts (Pie, Column, Bar, and Submission Trend charts) directly in the app.',
                    'Individual Responses table supports fast page sizes (10, 20, 30, 50, or All) with search filtering.',
                    'Tap "Export CSV" anytime to download a clean spreadsheet-ready file of all submissions.'
                ],
                keywords: 'offline svg charts pie column bar trend paginated responses 10 20 30 50 all csv export'
            }
        ]
    },
    {
        id: 'event-roles',
        audience: 'leader',
        primaryAudience: 'facilitators',
        audiences: ['facilitators', 'leaders'],
        icon: '🧩',
        shortLabel: 'Easy Event Roles',
        badge: 'Servants & Leaders · Sprint 2',
        title: 'Easy Event Roles & Crew Scheduling',
        summary: 'Build serving lineups in seconds using Reusable Templates, 1-Click Copy with Blockout conflict warnings, CSV import, and Multi-Assign.',
        permissionAny: ['access_events', 'access_ministries'],
        permissionAll: [],
        items: [
            {
                id: 'event-roles-templates',
                audiences: ['facilitators', 'leaders'],
                question: 'How do Reusable Crew Templates speed up event scheduling?',
                answer: 'Instead of retyping every serving role before each gathering, apply a built-in Reusable Template to generate all standard crew slots in one tap.',
                steps: [
                    'Open an event’s Event Roles panel and tap "Apply Template".',
                    'Pick a preset lineup such as Saturday GIG, Alpha Youth, or Youth Hangout (or any custom ministry template).',
                    'Every role slot appears immediately, ready to assign servants with Multi-Assign.'
                ],
                keywords: 'easy event roles reusable templates saturday gig alpha youth youth hangout crew scheduling'
            },
            {
                id: 'event-roles-copy-blockout',
                audiences: ['facilitators', 'leaders'],
                question: 'How does 1-Click Copy From Previous Event handle Blockout Date conflicts?',
                answer: 'You can clone an entire serving team from a previous event in one tap while the Portal automatically checks every member’s submitted Blockout Dates.',
                steps: [
                    'Inside Event Roles, tap "Copy From Previous Event" and pick the prior gathering you want to mirror.',
                    'Before finalizing, the Portal automatically highlights any Blockout Date conflict warnings for servants who marked themselves unavailable on the new event date.',
                    'Swap out conflicted slots right away so no one gets scheduled on a family trip or exam weekend.'
                ],
                keywords: '1-click copy from previous event blockout date conflict warning availability scheduling'
            },
            {
                id: 'event-roles-csv-multi',
                audiences: ['facilitators', 'leaders'],
                question: 'How do CSV Template Import Preview and Multi-Assign work?',
                answer: 'For large conferences or multi-week rosters, batch-assign servants cleanly with either Multi-Assign checkboxes or CSV import with full preview.',
                steps: [
                    'Multi-Assign: Select multiple servants at once to fill a role (like Check-In Team or Ushers) in a single save.',
                    'CSV Import: Tap "Download CSV Template", fill in roles and member names, and upload it to see a row-by-row Import Preview (showing matched members and any warnings) before committing.',
                    'Every assigned role automatically appears inside each servant’s "My Schedule" view.'
                ],
                keywords: 'csv template import preview multi-assign bulk event roles my schedule'
            }
        ]
    },
    {
        id: 'embercare',
        audience: 'leader',
        primaryAudience: 'leaders',
        audiences: ['members', 'facilitators', 'leaders'],
        icon: '❤️‍🔥',
        shortLabel: 'FlameKeep',
        badge: 'Pastoral Care · Sprints 2–3 & v153',
        title: 'FlameKeep Pastoral Care, Guest Isolation & Multi-Scope Privacy',
        summary: '4-tier least-privilege visibility, Drift Radar, First-Timers queue with Visiting-Guest isolation, Home & Event Site filtering, 15-second Log Campfire, Leader Health Pulse, and strict Private Journal E2EE.',
        permissionAny: ['access_discipleship', 'access_shepherd_lead'],
        permissionAll: [],
        items: [
            {
                id: 'embercare-4-tiers',
                audiences: ['facilitators', 'leaders'],
                question: 'Who can see what in FlameKeep? (4-Tier Least-Privilege Visibility)',
                answer: 'FlameKeep is protected by your 4-Digit Quick PIN and strict server-enforced 4-tier least-privilege scoping so every leader only sees the flock entrusted to their care:',
                steps: [
                    'Tier 1 — Shepherd Lead: Community-wide pastoral overview, Drift Radar, First-Timers welcome queue, Leader Health Pulse, and FOG Equip Training approvals.',
                    'Tier 2 — Ministry Head: Scoped specifically to members within their assigned ministry roster.',
                    'Tier 3 — Facilitator / Co-Facilitator: Scoped strictly to their own Fire Circles, facilitated Campfires, and follow-ups explicitly assigned to them.',
                    'Tier 4 — Facilitator Trainee: Training-only scope (cannot open pastoral Care Drawers, member follow-ups, or restricted notes).'
                ],
                keywords: 'flamekeep 4-tier least-privilege visibility shepherd lead ministry head facilitator co-facilitator trainee scoping fire circles campfires'
            },
            {
                id: 'embercare-drift-firsttimers',
                audiences: ['facilitators', 'leaders'],
                question: 'How do Drift Radar and the First-Timers 14-day welcome queue work?',
                answer: 'FlameKeep turns attendance patterns into gentle, proactive reminders so nobody quietly slips through the cracks.',
                steps: [
                    'Drift Radar groups inactive members by days since last fellowship: 14–27d (Yellow — gentle check-in), 28–59d (Orange — intentional reach-out), and 60d+ (Red — warm pastoral reconnect).',
                    'First-Timers Queue automatically lists recent first-time guests (highlighting the hot 14-day welcome window) so welcome servants and facilitators can send a warm message and invite them back.',
                    'Tap any name to open their Care Drawer, log a touchpoint (Call, Message, Coffee, Prayer), or check upcoming Birthdays to celebrate them.'
                ],
                keywords: 'drift radar 14-27d yellow 28-59d orange 60d+ red first-timers 14-day welcome queue care drawer touchpoints birthdays flamekeep'
            },
            {
                id: 'flamekeep-guest-isolation-sites',
                audiences: ['facilitators', 'leaders'],
                question: 'How do FlameKeep Guest Isolation, Exploring badges, and Site Filtering work?',
                answer: 'FlameKeep keeps pastoral queues focused on FOG members and unchurched explorers while giving leaders 1-tap visibility into visiting guests and outreach sites whenever needed.',
                steps: [
                    'Visiting Guests Isolated by Default: Attendees marked "Guest — Another Community" are automatically hidden from Drift Radar and the First-Timers queue by default so visiting friends from partner communities do not trigger false pastoral drift alerts.',
                    '1-Tap "Show Visiting Guests" Toggle: Tap "Show Visiting Guests" in Drift Radar or First-Timers anytime you want to view visiting guests alongside their home community badge.',
                    'Exploring Members Stay Included: Guests who chose "No Community Yet / Exploring" remain included in both First-Timers and Drift Radar with a subtle "🧭 Exploring" badge so leaders can warmly welcome them into fellowship.',
                    'Home Site & Event Site Filters: Narrow Drift Radar and First-Timers by Home Site or Attended Event Site to coordinate multi-site pastoral care cleanly across every outreach location.'
                ],
                keywords: 'flamekeep guest isolation visiting guests show visiting guests toggle exploring badge home site event site filter multi-site pastoral care'
            },
            {
                id: 'embercare-campfire-pulse',
                audiences: ['facilitators', 'leaders'],
                question: 'How do I use the 15-second Log Campfire and Leader Health Pulse?',
                answer: 'Built for busy Saturday nights: record your small group session in 15 seconds and check in on your own energy level honestly.',
                steps: [
                    'Tap "Log Campfire" to pick your Fire Circle or Campfire, tap who attended, add a brief topic/prayer highlight, and save in about 15 seconds.',
                    'Leader Health Pulse lets facilitators and ministry heads share a quick status (Thriving, Steady, Stretched, or Need Rest) so Shepherd Leads can step in with prayer and rest before burnout happens.'
                ],
                keywords: '15-second log campfire care drawer leader health pulse stretched need rest burnout flamekeep'
            },
            {
                id: 'embercare-journal-privacy',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'Can FlameKeep, pastors, leaders, or Silas AI ever read my Private Spiritual Journal?',
                answer: 'Never. Private Spiritual Journals are protected by strict end-to-end encryption (E2EE) on your own device and are completely unreachable by FlameKeep, Shepherd Leads, Ministry Heads, Facilitators, Administrators, and Silas AI.',
                steps: [
                    'Your journal entries are encrypted before leaving your device using keys controlled by your account — the server never stores readable plaintext.',
                    'FlameKeep pastoral touchpoints are kept completely separate from Private Spiritual Journals and are strictly scoped by role.',
                    'Silas AI has zero database tools or permissions to access Private Spiritual Journals.'
                ],
                keywords: 'private spiritual journal e2ee end-to-end encrypted unreachable flamekeep leaders silas ai privacy guarantee'
            }
        ]
    },
    {
        id: 'fog-equip',
        audience: 'member',
        primaryAudience: 'facilitators',
        audiences: ['members', 'facilitators', 'leaders'],
        icon: '🎓',
        shortLabel: 'FOG Equip Training',
        badge: 'LMS · Sprint 3',
        title: 'FOG Equip Online Facilitator Training',
        summary: 'Self-paced 2027 Brand-New & Returning training tracks with anti-skip watch verification, Growth XP, certification badges, and 1-tap approval.',
        permissionAny: ['access_discipleship', 'access_shepherd_lead'],
        permissionAll: [],
        items: [
            {
                id: 'fog-equip-pathways',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What are the 2027 Brand-New and Returning Facilitator pathways in FOG Equip?',
                answer: 'FOG Equip is our Zero-PIN mobile training workspace built to prepare confident, caring small-group facilitators before launch.',
                steps: [
                    '2027 Brand-New Facilitator Pathway: 5 bite-sized micro-modules covering FOG’s heart for discipleship, creating safe Campfires, handling silence and tough questions, co-facilitating, and safeguarding.',
                    'Returning Facilitator Pathway: 3 focused refresher micro-modules highlighting 2027 updates, FlameKeep rhythms, and mentoring new co-facilitators.',
                    'Watch right from your phone anytime — progress saves automatically across sessions.'
                ],
                keywords: 'fog equip online facilitator training 2027 brand-new 5 micro-modules returning 3 micro-modules pathways'
            },
            {
                id: 'fog-equip-antiskip-badge',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do anti-skip watch verification (>= 85%), scenario checks, and the 2027 Certified Facilitator badge work?',
                answer: 'Each micro-module pairs a real training video with a practical facilitation scenario so certification reflects genuine readiness.',
                steps: [
                    'Anti-Skip Watch Verification: The player syncs against the real video duration and tracks active viewing — you need at least 85% watched (>= 85%) to unlock completion.',
                    'Scenario Checks: Answer a short real-life small-group question at the end of each lesson to lock in your takeaway.',
                    'Rewards: Every completed module awards Growth XP, and finishing your full pathway unlocks your official 2027 Certified Facilitator badge.'
                ],
                keywords: 'anti-skip watch verification 85% real video duration sync scenario checks growth xp 2027 certified facilitator badge'
            },
            {
                id: 'fog-equip-sync-approve',
                audiences: ['leaders'],
                question: 'How do Shepherd Leads sync 2027-facilitator-signup applicants and approve certified facilitators?',
                answer: 'Training management lives right inside FlameKeep’s unified Training tab — no manual spreadsheets required.',
                steps: [
                    'Open FlameKeep → Training tab and tap "1-Click Sync from 2027-facilitator-signup" to enroll newly signed-up applicants into their matching Brand-New or Returning pathway.',
                    'Track watch progress, module completions, and scenario readiness across your entire cohort at a glance.',
                    'Once a trainee finishes their track, tap the "1-Tap Approve Facilitator" button to promote them cleanly to active Facilitator status.'
                ],
                keywords: '1-click sync 2027-facilitator-signup 1-tap approve facilitator flamekeep training tab cohort'
            }
        ]
    },
    {
        id: 'silas-ai',
        audience: 'leader',
        primaryAudience: 'leaders',
        audiences: ['members', 'facilitators', 'leaders'],
        icon: '🤖',
        shortLabel: 'Silas AI v2',
        badge: 'AI Analyst · Sprint 4A',
        title: 'Silas AI v2 — Smart Ministry Analyst',
        summary: 'Switch between ⚡ Fast (3.5 Flash-Lite) and 🧠 Deep (4 Hydrogen), verify live "🔎 Sources:" badges, and rely on strict role scoping & Offline Safe Mode.',
        permissionAny: ['access_ai'],
        permissionAll: [],
        items: [
            {
                id: 'silas-models',
                audiences: ['facilitators', 'leaders'],
                question: 'When should I choose ⚡ Fast (3.5 Flash-Lite) vs. 🧠 Deep (4 Hydrogen)?',
                answer: 'Silas AI v2 includes a built-in dual-model switcher so you can balance instant speed and deep ministry reasoning on every question.',
                steps: [
                    '⚡ Fast (3.5 Flash-Lite): Best default for everyday lookups — e.g. "What was last Saturday’s event turnout?", "How many responses are in 2027-facilitator-signup?", or "What rooms are booked this weekend?"',
                    '🧠 Deep (4 Hydrogen): Best for multi-tool pastoral summaries and cross-ministry synthesis — e.g. comparing recent event trends with Drift Radar follow-ups and FOG Equip training progress.',
                    'You can switch between ⚡ Fast and 🧠 Deep right in the Silas chat header before any message.'
                ],
                keywords: 'silas ai v2 smart ministry analyst fast 3.5 flash-lite deep 4 hydrogen dual-model switcher'
            },
            {
                id: 'silas-sources-rbac',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What is the "🔎 Sources:" badge, and how does Silas protect privacy and role permissions?',
                answer: 'Silas never guesses numbers or bypasses permissions — every factual answer is grounded in live, read-only Portal tools filtered to your exact account.',
                steps: [
                    '"🔎 Sources:" Badge: Every time Silas queries portal modules (such as Events, Calendar, FOG Forms, FlameKeep, or FOG Equip), it displays a "🔎 Sources:" badge listing the exact tools checked.',
                    'Strict Per-User Role Scoping: Silas enforces your server-verified role on every tool call. If your role does not have access to a space, Silas clearly explains that instead of exposing restricted records.',
                    'Zero Private Journal Access: Private Spiritual Journals are end-to-end encrypted and completely invisible to Silas AI. Silas also never replaces real prayer, pastoral guidance, or conversations with a shepherd or priest.'
                ],
                keywords: 'sources badge role scoping rbac privacy zero private journal access grounded read-only tools'
            },
            {
                id: 'silas-multisite-analytics',
                audiences: ['facilitators', 'leaders'],
                question: 'How does Silas AI v2 analyze Multi-Site & Community Affiliation data?',
                answer: 'Authorized Events, Directory, and FlameKeep leaders can ask Silas AI for read-only multi-site summaries across every active FOG hub and outreach site — online or in Offline Safe Mode.',
                steps: [
                    'Tap the "📍 Multi-Site & Affiliation Breakdown" quick-prompt chip (or ask "Show site breakdown" / "How many visiting guests or exploring members per site?") to see active sites, member headcounts by affiliation (FOG Member, Exploring, Visiting Guest, Unassigned), and event turnout per site.',
                    'Filter Event Turnout or FlameKeep Drift summaries by site name or site ID while preserving FlameKeep’s default exclusion of Visiting Guests from other communities (and always keeping Exploring members included).',
                    'Multi-Site summaries return aggregate counts and non-PII metadata by default, strictly respecting per-user RBAC permissions and never accessing Private Spiritual Journals.'
                ],
                keywords: 'silas ai v2 multi-site multisite community affiliation visiting guests exploring members site breakdown offline safe mode rbac'
            },
            {
                id: 'silas-voice-commands',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'Can I speak my question to Silas AI or have replies read aloud?',
                answer: 'Yes. On supported mobile and desktop browsers, Silas AI v2 supports tap-to-speak voice input and optional Read Aloud playback.',
                steps: [
                    'Tap the 🎙️ microphone button next to the Silas chat box to speak your question; live interim text appears as you speak and submits automatically when you finish (tap again or tap Cancel to stop early).',
                    'Toggle the 🔇 / 🔊 Read Aloud pill in the Silas header (off by default, saved on your device) to hear new replies spoken automatically, or tap 🔊 on any Silas bubble to replay that answer.',
                    'If your browser does not support voice input, the mic button stays hidden automatically and typing works as usual. Leaving Silas, switching tabs, or signing out stops the mic and audio immediately.'
                ],
                keywords: 'silas ai v2 voice commands microphone tap to speak speech recognition read aloud tts spoken replies audio'
            },
            {
                id: 'silas-offline-safe-mode',
                audiences: ['facilitators', 'leaders'],
                question: 'What is Silas AI’s Automatic Offline Safe Mode?',
                answer: 'To keep stewardship predictable and ensure leaders are never stranded during ministry prep, Silas watches a monthly AI credit soft cap automatically.',
                steps: [
                    'If the monthly credit soft cap is reached (or external AI connectivity dips), Silas automatically switches into Offline Safe Mode.',
                    'In Offline Safe Mode, you can still run instant, zero-cost local read-only lookups against your authorized ministry data with zero surprise charges.',
                    'Administrators can review monthly usage and soft-cap status cleanly inside Silas settings.'
                ],
                keywords: 'offline safe mode monthly credit soft cap budget cap fallback local lookup'
            }
        ]
    },
    {
        id: 'facilitator-hub',
        audience: 'leader',
        primaryAudience: 'facilitators',
        audiences: ['facilitators', 'leaders'],
        icon: '🤝',
        shortLabel: 'Facilitator Hub',
        badge: 'Facilitators · Sprint 4B',
        title: 'Facilitator Collaboration Hub',
        summary: 'Zero-PIN Saturday workspace with Weekly Prep briefs, 30-Sec Debrief + FlameKeep auto-sync, and 1-Tap Cover Board.',
        permissionAny: ['access_discipleship', 'access_shepherd_lead'],
        permissionAll: [],
        items: [
            {
                id: 'fhub-weekly-prep',
                audiences: ['facilitators', 'leaders'],
                question: 'How does the Zero-PIN Weekly Prep tab work (Copy Prep Brief & I’m Prepped)?',
                answer: 'The Facilitator Collaboration Hub opens with Zero-PIN friction so facilitators, co-facilitators, and trainees can prepare fast before Saturday gatherings.',
                steps: [
                    'Open Facilitator Hub → Weekly Prep to read this week’s session theme, Scripture anchor, icebreaker, and discussion prompts.',
                    '3D Game Bridge (Ember Haven): Each Weekly Prep Card automatically matches Week 1–10 to the corresponding Alpha Youth 10-Session 3D Companion chapter, displaying a warm-amber Game Bridge box with the matching session title, 1-line host icebreaker, and quick discussion spark.',
                    'Tap "Copy Prep Brief" to copy a cleanly formatted brief (automatically including the 1-line 3D Game Bridge) ready to paste straight into your Messenger or Viber facilitator group chat.',
                    'Tap the "I’m Prepped" toggle so your Shepherd Lead and co-facilitator know you have reviewed the material and are ready to host.'
                ],
                keywords: 'facilitator hub collaboration zero-pin saturday workspace weekly prep messenger viber copy prep brief prepped toggle 3d game bridge ember haven alpha youth icebreaker'
            },
            {
                id: 'fhub-debrief-embercare',
                audiences: ['facilitators', 'leaders'],
                question: 'How does 30-Sec Debrief auto-sync with FlameKeep Follow-Ups?',
                answer: 'Capture fresh small-group insights before you even leave the venue — in about 30 seconds.',
                steps: [
                    'Open the 30-Sec Debrief tab, pick your group and vibe rating (1–5), and note a highlight or prayer/support need.',
                    'Authorized Facilitators and Shepherd Leads can check "Sync Follow-Up to FlameKeep" to automatically create a scoped follow-up inside FlameKeep without retyping.',
                    'Trainee privacy guardrail: Facilitator Trainees can still submit debrief reflections and support notes for Shepherd Leads to review, without directly creating or viewing restricted FlameKeep records.'
                ],
                keywords: '30-sec debrief scoped flamekeep follow-up auto-sync vibe score highlight support note'
            },
            {
                id: 'fhub-cover-board',
                audiences: ['facilitators', 'leaders'],
                question: 'How does the 1-Tap Cover Board handle Blockout Date warnings and Trainee role guardrails?',
                answer: 'If an emergency or illness comes up before Saturday, the 1-Tap Cover Board helps your team find a sub quickly and safely.',
                steps: [
                    'Post a cover request specifying your group, date, needed role (Lead Facilitator, Co-Facilitator, Host, or Tech Support), and short reason.',
                    'Before someone claims a shift, the Cover Board checks their Blockout Dates and displays an automatic conflict warning if they previously marked that date unavailable.',
                    'Trainee Role Guardrail: Facilitator Trainees can gladly claim Co-Facilitator, Host, or Tech Support shifts, while Lead Facilitator slots require an active certified Facilitator or Shepherd Lead.'
                ],
                keywords: '1-tap cover board sub shift blockout date conflict warning trainee role guardrail lead co-facilitator host tech support'
            }
        ]
    },
    {
        id: 'daily-growth',
        audience: 'member',
        primaryAudience: 'members',
        audiences: ['members', 'facilitators', 'leaders'],
        icon: '🌿',
        shortLabel: 'Growth, Prayer & Safety',
        badge: 'Community · v171',
        title: 'Daily Growth, Prayer & Safeguarding',
        summary: 'Daily Manna, Daily Prayer Covenant, Campfires & Fire Circles, Faith Quest Arcade, Koinonia (Burning Bush Centerpiece & 12-Seat Apostles Circle, Sports Fest Grounds & Playable 3D Free-Throw Hoops with Safe Friend Challenges, Settings Gear Hub for Incognito & Eco Graphics, Free-Roam Movement & Seat Picking, Proximity Safe Greetings, 40+ Smart Crowd Scaling, Live Online Circle Seating, Animated Walk-to-Landmark Exploration, Minimal vs. Full HUD View Toggle & Collapsible Dock, Real-Life Community Mirror, Shareable Island Postcards, Incognito Privacy, Youth-Safe Preset Fellowship, Alpha Youth 10-Session Companion, Starry Rest Mode & 2–4P Co-Op), Life Points, E2EE Journal, and contacting support safely.',
        permissionAny: [],
        permissionAll: [],
        items: [
            {
                id: 'growth-manna-stages',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do Daily Manna and the Seven Growth Journey stages work?',
                answer: 'Daily Manna & Daily Gospel help you meet God in Scripture during ordinary weekdays, while the seven Growth Journey stages (Encounter → Belong → Commit → Discern → Form → Serve → Be Sent) offer a clear, gentle map for discipleship.',
                steps: [
                    'Open Daily Manna anytime (Zero-PIN) for today’s Scripture reading and reflection.',
                    'Check My Journey to see meaningful next steps and join a flexible Campfire (prayer & sharing group) or a stable, long-term Fire Circle.',
                    'Remember: Growth stages and points are pastoral encouragement tools — never a score of your holiness, worth, or God’s love.'
                ],
                keywords: 'daily manna daily gospel seven growth journey stages encounter belong commit discern form serve be sent campfire fire circle'
            },
            {
                id: 'growth-prayer-covenant',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do Prayer Wall, Daily Prayer Covenant, and Prayer Partner work?',
                answer: 'Our prayer spaces anchor the entire community in faithful intercession while respecting every person’s dignity and privacy.',
                steps: [
                    'Prayer Wall: Share community intentions and tap to pray with brothers and sisters. Avoid naming or identifying another person without their permission, and keep deeply private situations for a direct talk with a Shepherd, leader, or priest.',
                    'Daily Prayer Covenant: Tap to complete your daily prayer commitment and stay faithful to our shared rhythm of prayer.',
                    'Prayer Partner: Intentionally remember and lift up your assigned brother or sister in prayer.'
                ],
                keywords: 'prayer wall daily prayer covenant prayer partner anonymous guidelines'
            },
            {
                id: 'growth-arcade-points',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do Faith Quest Challenge, Sports & Fitness, FOG Arcade, and Life Points work?',
                answer: 'Growing together should also be joyful! Explore faith quizzes, movement challenges, and friendly digital games that award Life Points.',
                steps: [
                    'Faith Quest Challenge: Fun Bible, Scripture, and Christian faith-learning quizzes.',
                    'Sports & Fitness: Wellness, movement, and community sports activities.',
                    'FOG Arcade: Interactive mini-games, cooperative challenges (like Carry the Flame), and Koinonia (formerly Ember Haven 3D) with the Burning Bush centerpiece, Real-Life Community Mirroring, friendly leaderboards, and Life Points.'
                ],
                keywords: 'faith quest challenge arcade sports fitness life points carry the flame koinonia ember haven leaderboard weekly challenges'
            },
            {
                id: 'growth-ember-haven-3d',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How does Koinonia work — Burning Bush 12-Seat Circle, Sports Fest Grounds & Free-Throw Hoops, Settings Gear Hub, Free-Roam & Seat Picking, Proximity Safe Greetings, 40+ Online Circle, Animated Walk-to-Landmark Exploration, Real-Life Mirror, Shareable Postcards, Incognito Mode, Alpha Youth 10-Session Companion & 2–4P Co-Op?',
                answer: 'Koinonia is FOG Arcade’s Living Community Archipelago — a 3D world that grows when you grow in real life, anchored by the stylized Burning Bush centerpiece and 12-seat Apostles live online campfire circle (plus an outer meadow crowd ring for 40+ online teammates), with free-roam walking (virtual thumbstick, WASD / Arrow keys, tap-to-walk & camp bench seat picking), proximity & tap-to-greet youth-safe preset fellowship, a dedicated ⚙️ Settings Gear Hub for Matthew 6 Incognito privacy and Eco graphics, animated walk-to-landmark navigation across 9 tappable districts (including the outdoor Sports Fest Grounds basketball court with real-life Portal event sync and playable 3D Free-Throw Hoops), a minimalist collapsible HUD with Minimal vs. Full view toggle, your Real-Life Community Mirror, 1-tap Shareable 3D Island Postcards, the 10-session Alpha Youth 3D Companion, healthy Starry Rest Mode screen-time guardrails, and 2–4P Co-Op Rescue.',
                steps: [
                    'Launch & Pre-Game Guide: Open 🎮 Games (FOG Arcade) and tap "Enter Koinonia". First launch opens the Pre-Game Mission Briefing & Controls Guide automatically, and you can reopen it anytime via the "❓" Guide button in the top HUD bar or inside the Co-Op Lobby.',
                    'Burning Bush Centerpiece, 12-Seat Apostles Circle & 40+ Online Crowd Scaling (Live Online Circle Seating): At the heart of your island stands the Burning Bush (Exodus 3 / Fire of God emblem — lush emerald-and-gold foliage ablaze with animated flames yet never consumed, growing across Stages 1–7). Twelve evenly spaced carved wooden camp seats (indices 0–11, 30° apart) honor the 12 Apostles around the hearth — seating you plus up to 11 visible online teammates with compact 8-character first-name pills (zero PII, strictly omitting Incognito members). When more than 12 members are online, teammates 13–48 gather smoothly in the outer meadow crowd ring (rendered via InstancedMesh for 60 FPS mobile performance), and tapping "Koinonia ▾" shows the true live online count plus a scrollable zero-PII online roster.',
                    'Expanded Scenic Island (Living Animated Ocean, Distant Mountains, Drifting Clouds) & Responsive Mobile Controls: Explore a spacious 1.48x expanded island framed by a living animated ocean with rolling waves, organic shoreline foam, swimming & leaping coastal fish schools, rocking wooden sailboats with glowing bow lanterns, distant low-poly mountains, drifting sunset-to-starry clouds, and open meadow space around the 12-seat Apostles circle. Walk freely using the responsive ergonomic mobile thumbstick (with directional steering arc, haptic/audio micro-feedback, and circular Jump/Dash buttons inside Alpha Mini-Islands), WASD / Arrow keys on desktop, or Tap-to-Walk on open ground — staying safely inside island and bridge bounds. Tap any open camp seat (0–11) to sit by the Burning Bush, or tap any of the 9 districts (Burning Bush · Home, Alpha Youth Pier, Alpha Youth Day Amphitheater, Saturday GiG Plaza, Fire Circle Ridge, Youth Hangout Cove, Ministry & Service Harbor, Outreach Lighthouse, and Sports Fest Grounds) or a "🗺️ Map" chip to watch your Pilgrim Avatar visibly stride along paths and wooden footbridges with smooth camera follow and golden footstep rings before the Landmark Inspector opens (tapping again mid-walk skips straight to arrival; "🗺️ Overview" walks you back to the Burning Bush).',
                    'Sports Fest Grounds, Real-Life Portal Event Sync & 3D Free-Throw Hoops (Solo + Safe Friend Challenges): Walk to the outdoor Sports Fest Grounds basketball court on the south meadow to play 10-shot rounds of 3D Free-Throw Hoops! Shoot with a natural upward touch swipe on mobile or use the left/right Aim Slider + Hold-to-Shoot power meter (or Arrow keys + Space on desktop), earning points for clean swishes, bank shots, and consecutive streaks. Challenge friends using strictly whitelisted preset phrases only ("Beat my score!", "Friendly match!", "Let’s shoot hoops!", "Good game!" — zero custom free text for youth safety), and track your Personal Best privately even if Matthew 6 Incognito Mode is enabled (incognito members remain hidden from the Top-15 leaderboard and public opponent picker). Fun participation bonuses are capped at 5 rewarded rounds per day and stay completely separate from Faith Quest and Growth Journey (never a holiness score). Whenever a real-life FOG Sports Fest, basketball, volleyball, badminton, or tournament event is upcoming in Portal Events, the pavilion banners light up warmly and link straight to event pre-registration — reminding everyone that attending a real-life Sports Fest earns a richer Real-Life Activity Bonus!',
                    'Dedicated ⚙️ Settings Gear Hub, Minimal vs. Full HUD View Toggle & Collapsible Dock: Koinonia opens in clean Minimal View (~80%+ unobstructed 3D canvas) with 5 portrait-safe top icons ("📸" Postcard, "⚙️" Settings Gear Hub with an amber indicator dot whenever Incognito is active, "❓" Guide, "🔊" Audio, and always-visible "✕" Close). Open "⚙️" Settings anytime for Matthew 6 Incognito Mode, Virtual Joystick ON/OFF, Tap-to-Walk ON/OFF, Minimal vs. Full HUD View Toggle, Sound ON/OFF, Standard vs. Eco Graphics Mode (lighter embers & shadows for older phones), and a Leader Controls shortcut for authorized leaders. Tap "Koinonia ▾" on the left for Stage progress, Streak, Sparks, Lantern level, Screen-Time, "Hidden (Incognito)" status when active, live online roster & "🏆 Guardians", and use the bottom "▴ / ▾" handle to toggle between the 4-button slim bar and expanded dock.',
                    'Real-Life Community Mirror (My Journey — Never a Holiness Score): Tap "🌿 Journey" to see your 7-phase Growth Milestone, real QR attendance lushness (Tiers 1–5 blooming flowers on your island), golden Early Bird / Ready Seal pennant for consistent pre-registrations, and 1-tap Portal jump buttons. Everything is strictly encouragement and accompaniment — never a holiness score.',
                    'Fire Circle Hearth, Retired Campfire Memory Stones & Optional Ministries with 3D Service Props: Belonging to a Fire Circle ignites your permanent island hearth (with a warm, pressure-free invitation honoring every season). Completed Campfires gently retire into glowing shoreline Commemorative Memory Ember Stones. Serving in a Ministry or event crew committee (Host, Facilitator, Welcoming & Hospitality, Food, Worship, Tech) is always an optional calling that adds 3D harbor booths and committee props (such as Welcome Arches, Banquet Tables, Acoustic Stages, and Tech Rigs) alongside your FOG Equip badges.',
                    'Dynamic 12+ Activity Categories & External Activity Log: Attended National Youth Congress or served with a partner community? Open "🌿 Journey" → "+ Log External Activity" to record inter-community gatherings or outreach service (earning +10 Living Water & +10 Ember Sparks without inflating daily Life Points caps, with optional leader verification and dynamic leader-added categories).',
                    '1-Tap Shareable 3D Island Postcards (Story 9:16 & Square 1:1 — Strictly Opt-In): Tap "📸" in the top HUD or inside "🌿 Journey" to capture a live 3D snapshot of your island framed in warm minimalist FOG branding (with a subtle matching border & badge accent tint from your chosen avatar robe color) with your safe first name, Growth Milestone, 3 real-life participation highlights, and an inviting fogmin.site footer. Toggle Story (9:16) or Square (1:1), save the PNG, or share directly on mobile — strictly opt-in, generated privately on your device, never auto-posted anywhere, and zero PII (no email, phone, birthday, address, pass ID, or private journal).',,
                    'Matthew 6 Incognito & Privacy Controls (Inside ⚙️ Settings): Prefer to grow quietly? Tap the "⚙️" Settings gear button beside "📸" Camera in the top bar and toggle "🔒 Incognito Mode" anytime to hide your 3D avatar and display name from live campfire circle presence, online counts, and community leaderboards — with an unmistakable amber dot on "⚙️" and a "Hidden (Incognito)" status tag inside "Koinonia ▾" for your own clarity.',
                    'Proximity & Tap-to-Greet Youth-Safe Structured Preset Fellowship (Zero Free Text) & Spark Blessings: Walk near any online teammate (inner 12 seats or outer meadow crowd) to see a warm ring highlight and floating "👋 Greet" cue pill — or tap any online avatar directly (or open "✨ Encourage") — to send 1-tap whitelisted reactions (👏 🙏 🔥 🌱 ❤️) and safe preset phrases ("Hi!", "God bless!", "Great job!", "Let’s go!", "Praying for you.", "See you at GiG!") with zero free-text messaging for youth safety (up to 10/day, awarding +5 Living Water to your teammate, +5 Community Sanctuary water, and +1 Fellowship spark with anti-spam cooldown — zero Life Points inflation). Classic daily Spark Blessings (up to 3/day) remain right alongside.',
                    'Daily Burning Bush Tending (+15 Life Points/day): Tend the shared 7-Stage Burning Bush once per Asia/Manila day via "💧 Tend & Water" to grow our shared sanctuary and keep your streak alive while gathering around the 12-seat campfire circle with visible online teammates.',
                    'Alpha Youth 10-Session 3D Companion (Unique Story-Driven Worlds for Sessions 1 & 2 + Sessions 3–10 · Interactive Camera Zoom/Orbit · Private Table Card · Anonymous Leader Prep Insights): Tap "🧭 Alpha" to enter two unmistakable story-driven 3D worlds where every stage’s playable mechanic connects directly to its questions — Session 1 ("Sunset Festival Plaza": "Welcome to the Conversation" Pre-Session & "Life to the Full" Post-Session around the Center Welcome Table featuring Decision Crosswalks, the Leaking Bucket & Living Flame Fountain, Fit-In Mask Spotlights & "Be Yourself" Arch, and the sweeping 24-Hour Clock Hand Bridge) AND Session 2 ("Sea of Galilee Crescent Harbor": "Who Is He?" Pre-Session & "More Than a Man" Post-Session around the Center Galilean Harbor Table featuring the BC | AD Milestone Arch, Eyewitness Scrolls & Overlooked Villager Lantern, rotating coastal Lighthouse Fact-Check Planks, Jeremy Lin’s Unconditional Court, wave-riding Storm Boats with the "Be Still!" Wave Calmer, and the Stone Judge Pillar down to Kenya’s Beach Campfire Cove, plus Romans 8:28 & the Still-Waters Boat Relic). Enjoy Jump (Space + coyote time), Air-Dash (Shift), pinch/wheel/HUD camera zoom & orbit (− / + / 🔭 overview), auto-pausing gate timers with Story-Link cue banners, private FOG-Forms-style "Other (My Own Answer)" responses (never shown to peers), Stage 1–4 Checkpoint Save/Resume, your private "📋 My Table Card" for Saturday’s Fire Circle, leader-only anonymous "📊 Leader Prep Insights" (aggregate percentages + anonymous youth expectations with zero names or PII), Bronze/Silver/Gold medals, Zero-Fall Crown, Hidden Ember Sprite, and Top 15 Time-Attack Standings (Matthew 6 Incognito honored) — alongside all original 3D chapters for Sessions 3–10 in Before Session and After Session modes (including Alpha Youth Day Sessions 6–7, Session 8 Co-Op Armor, compassionate twilight healing in Session 9, and the sky-lantern finale in Session 10) plus +15 Life Points strictly once per chapter.',
                    'Leader Controls (Pacing, Screen-Time Policy, Categories & Island Places) & Facilitator Hub Game Bridge: Shepherd Leads and Portal Admins can manage Alpha Youth pacing ("Open All Sessions" or "Unlock up to Session N"), customize daily weekday/weekend screen-time limits and special occasion boosts, add new community activity categories, and add or toggle custom 3D Archipelago landmarks directly inside Koinonia (accessible quickly from "⚙️" Settings or "🧭 Alpha"), while Facilitator Hub Weekly Prep Cards automatically display a matching "🎮 3D Game Bridge (Ember Haven)" icebreaker.',
                    'Healthy Screen-Time Guardrails & Starry Rest Mode: To keep real-life community first, Koinonia gently tracks daily active play (default 60m weekday / 75m weekend, configurable by leaders). When today’s limit is reached, the island shifts peacefully into Starry Rest Mode — mini-games rest until tomorrow’s Asia/Manila reset while My Journey, Shareable Postcards, External Activity Log, Upcoming Events, Check-In QR, and island orbiting stay 100% open.',
                    '3D Lantern Rescue & Co-Op Rooms (2–4 Players · +20% Teamwork Bonus & Session 8 Co-Op Armor Stage): Tap the glowing Campfire Gate (or "📖 Story & Rescue" inside Actions) to choose between the new 3D Story Rescue (~3–4 min Bible & Catechism adventures) or the classic 90-second Quick Rescue (Solo & 2–4P Co-Op). In Quick Rescue, move with the left joystick or WASD / Arrow Keys, tap "✨ Flame Pulse" (or Space), light all 3 Campfire Beacons, escort all 7 Lost Travelers back to the Center Campfire, and upgrade your Lantern from Level 1 to Level 5. Tap "🤝 Co-Op (2–4P)" to host or join a shareable 4-letter Fire Circle Room Code for +20% Teamwork Bonus in Lantern Rescue OR launch Session 8 ("Stand Strong") in Co-Op Armor Mode where teammates’ Shield Pulses combine visually to deflect flaming arrows.',
                    'Offline Support, Safeguarding & Fair Rewards: Solo Sanctuary tending, Preset Encouragements, Spark Blessings, Privacy Preferences, 3D Postcard rendering, Story Rescue Wave 1 adventures, solo Daily Rescue, solo Alpha Youth chapters, and External Activity logs work offline and auto-sync when internet returns; live 2–4P Co-Op rooms and leader settings require an internet connection. Every chapter and story honors zero-pressure hospitality (including Session 7’s open "Come, Holy Spirit" reminder and Session 9’s compassionate unanswered-prayer guidance encouraging teens to talk with a trusted leader or mentor). Daily FOG Life Points apply once per Asia/Manila day across solo and Co-Op runs.'
                ],
                keywords: 'koinonia story rescue story treasury all-season good samaritan 5 unique worlds diorama jerusalem market herbalist shop jericho rocky ravine briar forest broken bridge crossroads courtyard roadside inn physical echo gates 3 lantern charges combo multiplier bonus relics lost sheep loaves and fishes bronze silver gold stamps hidden ember sprite catechism echo avatar customization customize look robe hair skin tone participation prop lantern pilgrim staff guitar service apron compass alpha pin burning bush centerpiece exodus 3 online campfire circle seating 12 seats twelve apostles seat picking free roam thumbstick virtual joystick wasd arrow keys tap to walk proximity greet safe greetings 40+ online smart crowd outer meadow ring instancedmesh settings gear hub eco mode graphics pilgrim avatar walk to landmark animated navigation minimal view full view toggle collapsible dock status popover online roster ember haven open-map 3d archipelago 8 landmarks 9 landmarks sports fest grounds basketball court free-throw hoops swipe power meter aim slider safe friend challenges preset phrases daily bonus cap real-life sports fest event sync tappable districts district chips committee props real-life community mirror shareable 3d island postcard story 9:16 square 1:1 png fogmin.site incognito mode matthew 6 privacy first name only youth-safe preset fellowship zero free text encourage reactions clap pray fire growth heart sanctuary water tend streak +15 life points bless teammate 3d lantern rescue flame pulse 3 beacons 7 lost travelers center campfire lantern level 1-5 co-op room code 4-letter fire circle hearth campfire memory ember stones optional ministry early bird seal national youth congress external activity log starry rest mode screen-time guardrails 2-4 players teamwork bonus 20% offline auto-sync pre-game guide alpha youth 10-session 3d companion before after mode 10 sanctuary relics hidden ember sprites leader pacing control custom island places session 8 co-op armor stage shield pulse facilitator hub game bridge'
            },
            {
                id: 'growth-koinonia-story-rescue',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do Koinonia Story Rescue & Story Treasury work (All-Season 35 Unique 3D Diorama Worlds across 7 Playable Stories, Physical Echo Gates, 3 Lantern Charges & Standings)?',
                answer: 'All-Season Story Rescue works year-round across every liturgical season and lets you walk inside playable 3D Bible stories with your customized Koinonia avatar — featuring all 7 playable 5-level adventures (Wave 1 & Wave 2 complete: The Good Samaritan, The Lost Sheep, Loaves & Fishes, Road to Emmaus, Parable of the Sower, Daniel’s Steady Light & David & the Smooth Stones — 35 unique environments total) with Physical Non-Teleport Echo Gates, 3 Lantern Charges, ×1–×4 Combo scoring, Bonus Relics, Save/Resume checkpoints, and Top Players Standings Pop-ups, alongside the untouched 90-second Quick Rescue (Solo & 2–4P Co-Op).',
                steps: [
                    'How to Launch Story Rescue or 90s Quick Rescue: Inside Koinonia, tap the glowing Campfire Gate (or open "🔥 Actions" → "📖 Story & Rescue") to choose between 📖 All-Season Story Rescue (35 Unique Worlds & Story Treasury) and ⚡ 90s Quick Rescue (Solo & 2–4P Co-Op).',
                    '7 Playable 5-World Stories (35 Unique 3D Diorama Environments — Wave 1 & Wave 2 Complete): Explore 5 distinct ~3.5–4.5 minute worlds per story — The Good Samaritan (Luke 10:25–37: Jerusalem Market & Herbalist Shop to Roadside Inn), The Lost Sheep (Luke 15:1–7: Morning Sheepfold & Gatehouse to Village Celebration Hall with golden bleat rings & companion lamb), Loaves & Fishes (John 6:1–14: Galilean Shore & Fishing Pier to Sunset Meadow & Storehouse gathering 12 leftover baskets), Road to Emmaus (Luke 24:13–35: Jerusalem Outer Gate to Emmaus Hearth & Table with companion traveler & blooming lantern glow), Parable of the Sower (Matthew 13:1–23: The Lakeside Field Shed to Good Soil Harvest Barn with seed-to-wheat growth indicators), Daniel’s Steady Light (Daniel 6: Royal Scroll Courtroom, Upper Window Prayer Chamber, Palace Courtyard, Stone-Sealed Den & Dawn Watch with non-violent Prayer Pulse golden peace rings and rolling stone seal), and David & the Smooth Stones (1 Samuel 17: Shepherd’s Pasture, Ridge Camp & Armor Tent, Valley Brook with 5 Virtue Stones — Trust, Calm, Truth, Brave, Humble — Valley Echo Ridge & Elah Sunrise Clearing with golden Courage Pulse shattering the fear-shadow barrier).',
                    'Physical Non-Teleport Echo Gates, 3 Lantern Charges & ×1–×4 Combo: Answering an Echo Gate correctly triggers a golden burst and physically swings, rolls, or lowers the 3D door/seal-stone/drawbridge open so you walk through naturally. Clean pickups, levers, care/brazier/basket/growth/pulse stations, gates, and high-risk Bonus Relics (◆) build your ×1–×4 Combo Multiplier. A wrong gate or hazard hit gently pushes you back, costs -1 🔥 Lantern Charge and -5s (-10s on Hard-Mode gates), and resets Combo to ×1 (brief shimmer prevents double-drain; reaching 0 🔥 relights cleanly at your latest in-level checkpoint).',
                    'Hard-Mode Story Challenge (All 7 Playable Stories · 35 Dioramas — expanded from the Hard-Mode Story Challenge Pilot): Every single one of all 7 playable Bible Story Rescue adventures (35 unique 3D dioramas across The Good Samaritan, The Lost Sheep, Loaves & Fishes, Road to Emmaus, Parable of the Sower, Daniel’s Steady Light, and David & the Smooth Stones) now carries the 🧠 Hard Challenge badge with 3 interactive zero-free-text Gate Locks — 4-Choice Locks (reshuffled on wrong picks), 8-Word Fill-in-the-Blank Word Banks, and tappable Letter-Tile Scripture Ciphers — plus a Study-to-Unlock 📖 Story Scroll (-10s to read the plain-English passage without answer highlighting), 2 💡 Lifelines per level (50/50 narrowing or 2 gold locked letters), 2 Hidden 🔍 Clue Stones tucked off-path near brisker 1.28× hazards (+35 pts & free gate hints), a 4-second anti-spam seal lockout on wrong attempts, and a 📜 Scholar Bonus (+150 pts) for clearing every gate on the first try with zero lifelines and zero Story Scroll peeks!',
                    '✅/◯ Stamps, Hidden Ember Sprites & Top Players Standings (Fun & Focus Only): Every finish, Save, Stop, or Time-Up opens a Story Standings Pop-up showing your full score breakdown (Base, Time, Echo Gates, Max Combo, Bonus Relics, Zero-Hit Bonus & Sprite), ✅/◯ Bronze/Silver/Gold checkmarks (up to 21 stamps across all 7 stories), and Top 10 Players (max 8-char first names, zero PII, respecting Matthew 6 Incognito). Story scores and stamps celebrate fun, focus & participation — never a holiness score.',
                    'Fair Rewards & Optional Story Cards: First-time 5-level clears award +10 Living Water & +10 Ember Sparks per level (and strictly once-per-story +15 FOG Life Points upon completing Level 5), with up to 3 rewarded replays per day and zero LP inflation. Every Story Card includes an optional plain-English Catholic Catechism echo and expandable "📖 Read the Full Story" drawer — accessible anytime in Story Treasury, even during Starry Rest Mode or offline.'
                ],
                keywords: 'koinonia story rescue story treasury all-season 35 unique environments 7 playable stories wave 1 wave 2 complete 5 unique worlds diorama hard challenge hard mode pilot 4-choice lock 8-word fill in the blank letter tile scripture cipher study to unlock story scroll 2 lifelines hidden clue stones scholar bonus 4s lockout good samaritan jerusalem market herbalist shop jericho rocky ravine briar forest broken bridge crossroads courtyard roadside inn lost sheep morning sheepfold gatehouse windy ridge stone trails misty thicket bramble maze bleat beacon echo caves ledge bridges village celebration hall companion lamb loaves and fishes galilean shore fishing pier terrace supply camp grassy amphitheater seating rings stewardship lanes serving plaza sunset meadow storehouse twelve baskets road to emmaus jerusalem outer gate dusty waystone road prophets terrace scroll garden evening crossroad forked lanterns emmaus hearth table companion traveler parable of the sower lakeside field shed hard-packed footpath rocky quarry terrace thorn patch overgrown garden good soil harvest barn growth stages daniel steady light royal scroll courtroom upper window prayer chamber palace courtyard stone-sealed den dawn watch stone roll-back prayer pulse peace rings david smooth stones shepherd pasture provision cart ridge camp armor tent valley brook five smooth stones trust calm truth brave humble valley echo ridge elah sunrise clearing courage pulse fear-shadow barrier physical echo gates 3 lantern charges combo multiplier bonus relics save resume checkpoint top players standings ranking popup checkmarks bronze silver gold 21 stamps hidden ember sprite story card catholic catechism echo read the full story 90s quick rescue offline sync incognito'
            },
            {
                id: 'growth-koinonia-avatar-customization',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do I customize my 3D Koinonia avatar (Robe, Hair, Skin Tone & Optional Participation Props)?',
                answer: 'Personalize your low-poly island avatar directly inside Koinonia using the live 3D island camera — with whitelisted robe colors, hair styles & colors, natural skin tones, and optional participation props that celebrate fellowship (never a holiness score), syncing immediately with teammates while fully honoring Matthew 6 Incognito privacy.',
                steps: [
                    'How to Open Customize Look: Inside Koinonia, open the "⚙️" Settings Gear Hub in the top bar (or tap the "Koinonia ▾" status popover on the top-left) and tap "👕 Customize Look". The live 3D island camera smoothly zooms in on your avatar in the upper half of the screen and auto-hides the virtual thumbstick while you customize.',
                    '4 Safe Whitelisted Categories (Zero Custom Uploads or Free Text): Switch between Robe (10 warm color swatches), Hair (6 styles — Short, Curly, Long, Ponytail, Cap, Headband — plus 6 hair colors), Skin (6 natural skin tones), and Prop (7 optional participation items — None, Lantern, Pilgrim Staff, Guitar, Service Apron, Compass, Alpha Pin). Props are strictly fun fellowship and participation gear — never a holiness score or spiritual ranking.',
                    'Live Preview, Turntable Rotation & Save: Tap any swatch or chip to preview immediately on your live 3D avatar, use "↺" / "↻" (or swipe the upper 3D canvas) to turn your avatar, tap "Reset" to preview the default look, "Cancel" to revert unsaved changes and restore your camera, or "Save Look" to save your outfit.',
                    'Instant Teammate Sync & Postcard Accent: Once saved, your look syncs immediately across the 12-seat Burning Bush campfire circle and outer meadow crowd ring (teammates see your robe, hair, skin tone, and prop in real time), and your shared 3D Island Postcards pick up a subtle matching robe color accent border and badge tint.',
                    'Matthew 6 Incognito Privacy Still Honored: Enabling "🔒 Incognito Mode" inside "⚙️" Settings continues to hide your avatar and name from teammates and leaderboards — you can still customize and enjoy your own avatar privately whenever you explore the island.'
                ],
                keywords: 'koinonia avatar customize look robe hair skin tone prop lantern pilgrim staff guitar service apron compass alpha pin settings gear popover teammate sync incognito privacy matthew 6 postcard accent tint'
            },
            {
                id: 'growth-koinonia-real-life-unlocks-and-showcase',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do Real-Life Unlocks, Claimable Badges, the 5-Tier Wardrobe, and Avatar Showcase Cards work?',
                answer: 'Koinonia celebrates real-life faithfulness, attendance, and serving alongside friends with a 5-Tier Claimable Wardrobe and Tappable Avatar Showcase Cards — where real-life FOG Portal participation always outranks digital game keepsakes, and badges never measure spiritual worth or act as a holiness score.',
                steps: [
                    '5-Tier Value Ladder (Real-Life Always Outranks Digital Keepsakes): Starter gear (10 pts) is free from Day 1 for everyone. Digital Keepsakes (25–40 pts) celebrate island activities like Story Rescue, Dawnbreak, Sports Fest, and Summit Trials. Real-life tiers strictly outrank digital keepsakes: Gatherer (75–120 pts) honors attending, pre-registering, and checking in on time to real-life FOG gatherings; Steward (160–220 pts) honors serving on event crews, ministries, and Fire Circles; and Torchbearer Legend (300–350 pts) honors longtime faithfulness and founding testers.',
                    'Claimable Rewards & Try-On Preview: Open "👕 Customize Look" to browse Outfits, Hair, Skin, Gear, Headwear, Back, Aura, and Badges. Whenever you earn a new milestone from real-life attendance or serving, tap the glowing "🎁 Claim Reward" banner to unlock your gear and badges. Curious how a locked outfit, cape, or aura looks? Tap it anytime to preview it live on your island character ("👀 Try On") with your live progress counter and a 1-tap Upcoming Events shortcut.',
                    'Pin Up to 3 Badges & Tappable Avatar Showcase Cards: On the Badges tab, pin up to 3 claimed badges to your showcase card. When friends walk near or tap your avatar on the island, they see your nickname (IGN), highest community title, pinned badges (tap any badge to read how it was earned), and real-life gathering & serving counts above the safe preset greetings.',
                    'Humility & Matthew 6 Privacy Controls: Want to keep your titles, badges, and counts private? Toggle "🛡️ Hide My Badges & Counts" anytime in the Badges tab or in "⚙️" Settings — and Matthew 6 Incognito Mode continues to hide your avatar completely whenever you prefer quiet exploration.'
                ],
                keywords: 'koinonia unlocks claimable rewards 5-tier value ladder starter digital keepsake gatherer steward torchbearer legend outfits headwear back gear aura try on preview pinned badges avatar showcase card hide my badges humility matthew 6 real-life attendance serving'
            },
            {
                id: 'growth-koinonia-v232-ember-gallery',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What is the Ember Gallery, Wall of Faith, and Digital Keepsake Shelf in Koinonia?',
                answer: 'Ember Gallery is your warm personal photo wall inside Koinonia that celebrates every real-life FOG gathering you attend and every event where you serve — paired with a compact lower shelf for fun island keepsakes and strict opt-in privacy controls.',
                steps: [
                    'Wall of Faith Framed Memories: Open Ember Gallery from the Burning Bush Home landmark, the FOG menu, or My Community Journey. Every real-life event you checked into hangs in a Warm Oak Gatherer Frame, and events where you served in an event role shine in a Gold-Trimmed Steward Frame.',
                    'Pick Event Photo & Commemorative Stamp Fallback: Tap any frame to zoom in. Whenever leaders uploaded multiple highlight photos for that gathering, tap "Pick Event Photo" to choose your favorite memory for that frame — and if a gathering has no photos yet, a clean FOG Commemorative Stamp Card honors your presence.',
                    'Welcoming Curiosity Frames & Digital Keepsake Shelf: Guests or explorers with zero attended gatherings yet see glowing Empty Curiosity Frames with a 1-tap Upcoming Events button (zero pressure or guilt). Below the Wall of Faith, a compact Digital Keepsake Shelf displays fun island game trophies from Story Rescue, Season 1: Dawnbreak, Sports Fest, and Summit Trials.',
                    'Private by Default & Opt-In Community Visiting: Your Ember Gallery starts Private. Switch your Room Privacy toggle to "Community Visible" anytime if you want friends to tap "Visit Gallery" when greeting you (Matthew 6 Incognito Mode always keeps your gallery private, and personal contact details are never shared).'
                ],
                keywords: 'ember gallery wall of faith framed photos gold steward frame warm oak gatherer frame pick event photo commemorative stamp empty curiosity frames digital keepsake shelf room privacy private community visible visit gallery'
            },
            {
                id: 'growth-koinonia-v232-grace-report',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How does the Welcome-Back Grace Report work (and why does it never spam refreshes)?',
                answer: 'The Welcome-Back Grace Report greets you warmly with a quick celebration of recent real-life gatherings, island play keepsakes, and what is coming up next week — smartly timed so it never interrupts games or spams rapid refreshes.',
                steps: [
                    'Three Clear Sections: (1) Real-Life Highlights & Unlocks celebrates your recent gatherings attended or served, new Wall of Faith frames, Life Points earned, and real-life gear unlocked (with warm grace-filled encouragement if you have not attended yet — never a holiness score); (2) Koinonia Play Recap highlights recent mini-games and sparks with a 1-tap "Claim Rewards" shortcut when items are waiting; and (3) Next Week in Real Life spotlights the nearest upcoming gathering with 12-hour date/time, venue, unlock teaser, and a 1-tap Pre-Register button.',
                    'Smart Anti-Spam Timing: Tap "Continue to Island" to dismiss the pop-up. It will not reopen on rapid refreshes — it only returns automatically when you attend or serve at a new real-life gathering, unlock a fresh claimable reward, or visit on a new day (20+ hours later).',
                    'Reopen Anytime: Want to review your highlights or next week’s event again? Tap "Grace Report" inside Ember Gallery or My Community Journey anytime.'
                ],
                keywords: 'welcome back grace report real-life highlights unlocks play recap claim rewards next week spotlight pre-register continue to island dismiss smart frequency no spam'
            },
            {
                id: 'growth-koinonia-v233-coop-communication',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do Tactical Co-Op Callouts and Face-to-Face Verified Squad Chat work in multiplayer rooms?',
                answer: 'Koinonia multiplayer rooms (Dawnbreak Co-Op & 2v2 Clash, Sports Fest Pickleball/Volley/Beach Tennis/3v3 Showdowns, and Summit Trials Live Races) use a safe Two-Layer Co-Op Communication system: instant 1-tap Tactical Callouts for everyone, plus optional ephemeral room-only Squad Chat unlocked by real-life face-to-face gathering check-ins.',
                steps: [
                    'Layer 1 — Instant Tactical Callouts (Available to All Players): Tap the megaphone icon (📣) in any multiplayer room to send mode-specific 1-tap callouts like "Step on your pad!", "Grab your color ring!", "Mine!", "Lob it!", or "Watch that jump!". Callouts appear as crisp floating pills with zero keyboard lag and never block your thumbstick.',
                    'Layer 2 — Ephemeral Room-Only Squad Chat (In-Person Verified): Tap the compact "💬 Squad" toggle in an active co-op, sports, or race lobby to open the collapsible room drawer. Messages stay strictly inside that 2–6 player room, live in memory only (never saved to the database, zero 1-on-1 DMs, zero global world chat), vanish when the room closes, enforce a 100-character limit and 2.5-second slow mode, and pass through our English/Tagalog/Cebuano family-friendly shield.',
                    'Dynamic Face-to-Face Verification & Curiosity Prompt: Guests and members who have not yet met the leader-configured real-life check-in count never see a text box — instead, they see their friendly progress prompt (for example, "Progress: 1 / 2 — Join our next gathering in person to unlock!") and can keep using Tactical Callouts right away.',
                    '1-Tap Mute & Leader Controls: Anyone inside a room can tap "🔇 Mute Room Chat" to hide incoming room messages for that session. Ministry leaders can open Leader Controls → Policy anytime to switch Squad Chat between OFF, 18+ Only, or All In-Person Verified and adjust the face-to-face check-in threshold (1–10 events) for each season or outreach.'
                ],
                keywords: 'tactical callouts squad chat face-to-face verified check-in attendance ephemeral room chat mute room chat slow mode leader controls policy off adults only verified all dawnbreak sports fest summit trials'
            },
            {
                id: 'growth-koinonia-v235-sunlit-avatar-studio-and-spark-shop',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do the Sunlit Avatar Studio, Dual Wardrobe Shortcuts, Daily Visit Sparks, and Everyday Spark Shop work?',
                answer: 'Koinonia features a bright sunlit Avatar Studio with dual 1-tap Wardrobe shortcuts, Daily Visit Sparks, an Everyday Spark Shop for fun coastal outfits and props, and an always-visible How-to-Get-It inspector — celebrating everyday community fellowship without ever acting as a holiness score.',
                steps: [
                    'Dual 1-Tap Wardrobe Shortcuts: Open the Sunlit Avatar Studio anytime from either the compact "👕" icon in the top utility bar OR the bright "👕 Look" button on the right-side thumb stack (both display a warm sunrise dot whenever Daily Visit Sparks or unclaimed rewards are ready).',
                    'Sunlit Storybook Studio & Diamond Category Tabs: Your character stands on a sunlit mossy stone pedestal while you browse Outfits, Hair, Skin, Headwear, Gear, Back, Aura, Badges, and Shop using tactile diamond category tabs, quick ↺ / ↻ Turn controls, and inline IGN editing.',
                    'Daily Visit Sparks (+20/Day · 0 Life Points): Tap "✨ Claim +20 Daily Sparks" once each Asia/Manila calendar day (with gentle +10 Day 3 and +25 Day 7 rhythm bonuses). Daily Visit Sparks never inflate real-life Life Points.',
                    'Everyday Spark Shop & Live Hover/Tap Inspector: Spend Sparks on 8 fun everyday coastal items (Mint Breeze, Lavender Dusk, Straw Sunhat, Bucket Hat, Acoustic Ukulele, Wooden Canteen, Canvas Daypack, and Ribbon Streamer). Hover on desktop or tap on mobile over any item or badge to read its tier, points or Spark price, and exact unlock steps in the info strip.'
                ],
                keywords: 'sunlit avatar studio wardrobe shortcut look button diamond category tabs daily visit sparks everyday spark shop mint breeze lavender dusk straw sunhat bucket hat acoustic ukulele wooden canteen canvas daypack ribbon streamer hover tap how to get it'
            },
            {
                id: 'growth-koinonia-v235-unbuyable-real-life-perks',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'Why can Real-Life Gatherer, Steward, and Torchbearer Legend perks never be bought with Sparks?',
                answer: 'Real-Life Gatherer, Steward, and Torchbearer Legend outfits, capes, torches, auras, and badges celebrate showing up in person for FOG gatherings, serving on crews, and walking with friends — so the server strictly blocks purchasing them with Sparks.',
                steps: [
                    'Clear Separation of Value: Everyday Spark Shop items sit below real-life tiers (20–35 pts), while Gatherer (75–120 pts), Steward (160–220 pts), and Torchbearer Legend (300–350 pts) perks carry a "Real-Life Only" badge and can only be unlocked through verified real-life attendance, serving, ministries, and Fire Circles.',
                    'Try On & See How to Earn: Curious how Sunburst Gold, Ceremonial Cape, Golden Torch, or Sunrise Halo looks? Hover or tap any locked perk in the studio to try it on live and read its exact real-life progress counter plus a 1-tap Upcoming Events button.',
                    'Celebration, Never a Holiness Score: Every real-life perk honors faithfulness, hospitality, and community fellowship — never spiritual worth or a holiness score.'
                ],
                keywords: 'unbuyable real-life perks gatherer steward torchbearer legend sunburst gold ceremonial cape golden torch sunrise halo cannot be bought with sparks real-life only faithfulness'
            },
            {
                id: 'growth-koinonia-v235-character-spotlight-and-pinned-badges',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do Visible Floating Pinned Badges and Tap-to-Zoom Character Spotlight work?',
                answer: 'Non-incognito players display their pinned community badge pips right above their island nickname and as a chest crest pin, and tapping your own avatar or any teammate smoothly zooms the camera into a bright Character Spotlight.',
                steps: [
                    'Visible Floating Badge Pips & Chest Crest: Pin up to 3 earned badges in the Badges tab to display crisp tier-colored badge pips above your head and a matching chest crest on your tunic (toggling pins updates your character live before you even save).',
                    'Tap Any Avatar to Zoom In: Tap your own avatar or any teammate on the island to smoothly zoom the shared camera onto them standing on a sunlit mossy stone pedestal with ↺ / ↻ Turn controls.',
                    'Detailed Showcase Cards & Smart Actions: The lower sunlit panel shows their IGN, highest community title, real-life gathering and serving counts, and full cards for every pinned badge and active real-life perk (including exact how-to-earn steps). Inspecting a teammate lets you send safe preset cheers or visit their community Ember Gallery; inspecting yourself gives quick shortcuts to Customize Look, Ember Gallery, and Grace Report.'
                ],
                keywords: 'character spotlight tap to zoom pinned badges floating badge pips chest crest pedestal turn avatar teammate showcase cards preset cheers visit gallery'
            },
            {
                id: 'growth-koinonia-v235-leader-badge-visibility-policy',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How does the Leader Badge Visibility Policy work alongside Matthew 6 Incognito Mode?',
                answer: 'By default, Koinonia keeps community titles, pinned badges, and gathering counts visible for non-incognito members so real-life faithfulness sparks joyful conversations across the island, while giving ministry leaders a policy toggle and keeping Matthew 6 Incognito Mode available to everyone.',
                steps: [
                    'Default OFF for Hide-Badges Toggle: Out of the box, "Allow Members to Hide Badges & Counts" is OFF in Leader Controls, so non-incognito players naturally display their community milestones and the hide-badges switch stays tucked away in member Settings and Customize Look.',
                    'Leader Controls Toggle: Authorized ministry leaders can open Leader Controls → Policy and toggle "🏅 Allow Members to Hide Badges & Counts" ON or OFF anytime — changes take effect immediately across presence and showcases.',
                    'Matthew 6 Incognito Mode Always Intact: Regardless of the badge visibility policy, every member can always turn on Matthew 6 Incognito Mode in Settings to hide their avatar, name, and leaderboard presence completely whenever they prefer quiet exploration.'
                ],
                keywords: 'leader badge visibility policy allow hide badges default off leader controls matthew 6 incognito mode showcase visibility'
            },
            {
                id: 'growth-koinonia-v236-hero-user-dashboard-and-milestone-stepper',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What is inside the Hero User Dashboard and Real-Life Milestone Stepper?',
                answer: 'Tap the top-left Koinonia pill or open My Journey anytime to view your sunlit Hero User Dashboard — bringing together your identity badge, Daily Sparks balance, Real-Life Gathering progress, and 1-tap shortcuts in one bright daylight view.',
                steps: [
                    'Hero Identity Card & Dual-Economy Pills: Shows your circular avatar emblem, short IGN (zero personal contact info), highest community title, and side-by-side pills for Daily Sparks and Real-Life Gatherings.',
                    'Daily Visit Bonus Banner: Displays a warm sunrise-gold "Claim +20 Daily Sparks" card whenever your daily visit bonus is ready, or a calm streak summary once already claimed for the day.',
                    'Real-Life Milestone Stepper (1 → 3 → 5 → 10 → 20 Gatherings): Tracks every real-life FOG gathering milestone from First Spark (1) through Harbor Regular (3), Faithful Flame (5), Community Pillar (10), and Torchbearer Veteran (20), highlighting the exact next unbuyable reward waiting at your next gathering.',
                    '4-Tile Quick Action Grid: Jump in one tap to Wardrobe & Shop, Wall of Faith, Top Podiums, or Grace Report (Guests see welcoming exploration shortcuts plus 1-tap Upcoming Events). Always celebrates participation and fellowship — never a holiness score.'
                ],
                keywords: 'hero user dashboard journey hub identity card dual economy daily sparks real-life gatherings milestone stepper 1 3 5 10 20 unbuyable reward wardrobe shop wall of faith top podiums grace report'
            },
            {
                id: 'growth-koinonia-v236-diamond-top3-podium-standings',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do the Diamond Top-3 Podium Standings work across Koinonia games?',
                answer: 'Standings across Sports Fest, Summit Trials, Story Rescue, Family Feud Community Pulse, and Sanctuary Guardians feature sunlit Diamond Top-3 Podiums paired with crisp warm-ivory rank rows underneath.',
                steps: [
                    'Sunlit Diamond Top-3 Pedestals: The top 3 non-incognito players stand on bright coastal pedestals — #1 elevated center in sunrise gold with a crown emblem, #2 on the left in sky teal, and #3 on the right in warm sand-coral — displaying each player’s avatar color crest, short IGN (8 characters or fewer, zero personal info), and score or time.',
                    'Warm-Ivory Pill Rows (#4+): Ranks #4 and onward appear in clean, rounded warm-ivory rows below the podium with a gentle highlight on your own row so it is easy to spot.',
                    'Matthew 6 Incognito & Non-Holiness Framing: Turning on Matthew 6 Incognito Mode keeps you 100% excluded from every public podium while preserving your private personal bests, and every board celebrates fun, teamwork, and participation — never a holiness score.'
                ],
                keywords: 'diamond top 3 podium standings leaderboard sports fest summit trials story rescue family feud community pulse sanctuary guardians incognito non-holiness'
            },
            {
                id: 'growth-koinonia-v237-icon-first-avatar-wardrobe',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How does the Icon-First Avatar Wardrobe work in Customize Look?',
                answer: 'Customize Look uses clean, rounded visual icon tiles so you can immediately see the shape and color of every outfit, hat, hairstyle, skin tone, prop, back gear, aura, Spark Shop item, and real-life regalia piece at a glance.',
                steps: [
                    'Visual Icon Tiles: Every wardrobe tab displays crisp vector illustrations inside bright frosted coastal tiles with a short label underneath, keeping the grid uncluttered while the guide strip above shows full details, value points, and unlock steps whenever you hover or tap a tile.',
                    'Sunrise Gold Active Selection: Your equipped choice stands out with a glowing sunrise-gold border and top-right checkmark.',
                    'Try On Locked Gear: Locked items still show their full artwork with a subtle corner badge (🔥 for Real-Life Only milestones, ✨ for Everyday Spark Shop prices, or 🔒 for digital keepsakes) so you can preview any look on your character before earning or unlocking it.'
                ],
                keywords: 'icon-first avatar wardrobe customize look tiles svg thumbnails try on sunrise gold checkmark spark shop real-life milestones'
            },
            {
                id: 'growth-koinonia-v237-real-life-role-and-lifetime-regalia',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What are Real-Life Role & Lifetime Body Regalia on my Koinonia character?',
                answer: 'Real-Life Role & Lifetime Regalia are layered wearables worn directly on your character to warmly celebrate your community calling, ministry service, and gathering milestones — never a holiness score or spiritual ranking.',
                steps: [
                    'Calling & Service Regalia (Real-Life Only): Serving in real life automatically unlocks distinct wearables such as the Fire Circle Stole (Fire Circle Facilitators), Ministry Shoulder Crest (Ministry Leaders), Crew Lanyard & Satchel (Event Crew), Shepherd Medallion (Shepherds & Stewards), Worship Harmony Strap (Worship & Music Team), and TorchLabs Pioneer Pin (TorchLabs Beta Crew).',
                    'Lifetime Gathering Wearables (Real-Life Only): Real-life FOG gatherings layer visible keepsakes onto your character at 3+ Gatherings (Beaded Wrist Cuffs), 5+ Gatherings (Crafted Waist Belt & Emblem), 10+ Gatherings or 3+ Events Served (Steward Shoulder Mantle), and 20+ Gatherings (Golden Torchbearer Crest).',
                    'Strictly Unbuyable & Optional Toggle: None of these real-life regalia can ever be bought with Sparks. Earned pieces are worn automatically to spark joyful community conversation, and you can inspect or tuck away any individual piece anytime from the Regalia tab in Customize Look. Tapping any teammate opens Character Spotlight to celebrate their earned calling and lifetime regalia.'
                ],
                keywords: 'real-life role lifetime body regalia fire circle stole ministry shoulder crest crew lanyard satchel shepherd medallion worship harmony strap torchlabs pioneer beaded wrist cuffs waist belt shoulder mantle golden torchbearer crest unbuyable'
            },
            {
                id: 'growth-koinonia-v237-custom-avatar-portrait-podiums',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'Why do player avatars now appear on Diamond Top-3 Podiums and the Hero Dashboard?',
                answer: 'Your custom Koinonia look — including your skin tone, hairstyle, hair color, outfit, headwear, and worn regalia accents — now renders as a crisp bust portrait across your Hero User Dashboard and all Diamond Top-3 Podium leaderboards.',
                steps: [
                    'Custom Avatar Bust Portraits on Podiums: On Sports Fest, Summit Trials, Story Rescue, Family Feud Community Pulse, and Sanctuary Guardians standings, the top 3 non-incognito players stand above sunlit diamond pedestals with their live avatar bust portraits, and ranks #4 and onward display circular avatar portraits inside warm-ivory pill rows.',
                    'Live Portrait on Hero Dashboard: Opening the top-left Koinonia pill or My Journey shows your own custom avatar portrait right beside your short IGN and Dual-Economy pills.',
                    'Privacy First: Portraits use only your sanitized wardrobe settings (zero personal photos, zero contact info), fall back gracefully to a friendly coastal explorer portrait if you have not customized yet, and honor Matthew 6 Incognito Mode completely.'
                ],
                keywords: 'custom avatar bust portraits diamond top 3 podiums hero dashboard leaderboard sports fest summit trials story rescue family feud sanctuary guardians incognito privacy'
            },
            {
                id: 'growth-koinonia-v243-party-sync-campfires-backnav-and-quick-prereg',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What is new in Koinonia for Campfire Party sync, Campfire limits, Back navigation, and Quick Event Pre-Registration?',
                answer: 'Koinonia now syncs every joined teammate cleanly into the same live match with zero modal flicker, adds a Campfire explainer and fair creation/membership limits, supports Back navigation between modals, and lets both members and guests pre-register for real-life gatherings without leaving Koinonia.',
                steps: [
                    'Guaranteed Campfire Party Launch & Zero-Flicker Countdown: Both the Host and every invited teammate receive the synchronized 3-2-1 countdown over live events plus a fast 1.2s fallback poll, and load straight into the exact multiplayer room together with smooth in-place updates.',
                    'Campfire ? Explainer & Fair Caps (Create 3 / Join 15): Tap the ? button beside Campfires to learn how informal Campfires grow into permanent official Fire Circles. Each member can lead up to 3 active Campfires (with Delete Campfire available to free a slot; promoted Fire Circles do not count against the 3-Campfire limit) and belong to up to 15 active Campfires.',
                    'Modal ← Back Navigation Stack: Moving between Koinonia hubs (such as Trophy Hub, Player Inspect, Ember Gallery, or Place Hubs) shows a crisp ← Back button in the modal header while ✕ closes straight to the Main Map.',
                    'Stay in Koinonia for Event Pre-Registration & Floating Portal Back Pill: Signed-in members pre-register in 1 tap right inside Koinonia, and guests can save a seat via the Quick Event Pre-Register popup (name, community status, optional contact — no password required). Opening the main Portal from Koinonia shows a floating ← Back to Koinonia button.'
                ],
                keywords: 'v243 campfire party sync countdown zero flicker campfire explainer create limit 3 join limit 15 delete campfire modal back navigation stack quick guest event pre-registration floating back to koinonia pill'
            },
            {
                id: 'growth-koinonia-v242-game-specific-party-rooms-and-synced-launch',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do Game-Specific Live Party Rooms work with zero room codes and synchronized launch?',
                answer: 'Every multiplayer game on Koinonia Island now gives you a clean Play Solo button and a Play with Friends (Party Room) button — zero room codes to copy or type! Invite online friends in one tap, minimize the party room to keep exploring the island while everyone joins, and launch straight into the match together on the Host\'s 3-2-1 countdown.',
                steps: [
                    'Start from Any Game: Open Dawnbreak Co-Op Quest, Dawnbreak 2v2 Clash, Builders Bay Co-Op, Coastal Pickleball, Beach Volley Rally, Beach Tennis, Hoops Showdown, Penalty Showdown, Summit Trials Race, or Lantern Co-Op and tap Play with Friends (Party Room).',
                    '1-Tap Glowing Invite & Verified Party Chat: Online non-incognito friends receive a sunlit glowing banner at the top of their screen with 1-tap Accept and Decline. Accepting opens the Party Room immediately with everyone\'s custom avatar portraits and Verified Party Chat (strictly protected by leader check-in settings and the Christian youth safety shield).',
                    'Minimize & Roam Freely: Tap Minimize anytime to collapse the Party Room into a compact glowing Party pill while you walk around the island or customize your look — tap the pill anytime to jump back into party chat.',
                    'Synchronized 3-2-1 Host Launch & Automatic Host Handover: Once 2 or more friends have joined, the Host taps Start Game and every joined member — even if minimized and exploring — is pulled smoothly into a 3-2-1 countdown and launched straight into the exact multiplayer room together. If the Host leaves, host controls automatically hand over to the next joined teammate.'
                ],
                keywords: 'v242 game-specific live party rooms zero room codes play with friends minimize roam floating party pill synchronized host launch 3-2-1 countdown automatic host handover verified party chat dawnbreak builders bay sports fest summit race'
            },
            {
                id: 'growth-koinonia-v242-community-trophy-rankings-hub',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How does the Main Map Trophy Rankings Hub work and what do rankings celebrate?',
                answer: 'Tap the sunlit Trophy button right on the Main Map to browse visual Diamond Top-3 Podiums and community standings across Real-Life Gatherings, Service & Event Crew, Island Sparks, and Game Champions — framed strictly around fun, fellowship, participation, and celebrating showing up together, never as a measurement of holiness or spiritual worth.',
                steps: [
                    'Visual Icon Tabs & Live Avatar Podiums: Switch effortlessly between Gatherings, Service Crew, Island Sparks, and Games (Sports, Summit Trials, Story Rescue, Dawnbreak & Pulse, and Builders Bay) with every player shown using their custom avatar bust portrait.',
                    'Tap Any Player to Inspect Badges & Regalia: Tap any player on the podium or rankings list to view their Character Spotlight, pinned badges, and real-life service regalia.',
                    'Matthew 6 Incognito Privacy Honored: Members with Incognito Mode ON are automatically excluded from every public ranking and see a calm private standing note instead.'
                ],
                keywords: 'v242 community trophy rankings hub main map trophy button diamond top 3 podium avatar portraits real-life gatherings service crew island sparks game champions incognito privacy fun fellowship participation never holiness'
            },
            {
                id: 'growth-koinonia-v241-torchbearer-town-extension-island',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do I visit Torchbearer Town and walk across the new eastern footbridge?',
                answer: 'Torchbearer Town is a sunlit coastal extension island off the eastern shoreline of the Main Island, connected by a walkable timber-and-stone footbridge and dedicated to celebrating Torchbearer\'s Time youth rallies and worship nights.',
                steps: [
                    'Walk or Tap Across the Bridge: Stroll east from the Burning Bush plaza past the curbed walkways onto the lantern-lit timber-and-stone footbridge, or tap "Torchbearer" on the bottom Map strip (or the floating Torchbearer Town sign) to walk straight across.',
                    'Explore Torchbearer Town: Visit the Torchbearer\'s Time Pavilion, coastal welcome cottages, and shoreline palms set around a sunlit cobblestone gathering square — with every tree, palm, Nipa hut, and walkway cleanly spaced with zero overlapping structures.',
                    'Open to Members and Public Guests: Both signed-in FOG Portal members and /play guests can cross the bridge freely to preview Torchbearer\'s Time and see how welcoming our in-person gatherings are.'
                ],
                keywords: 'v241 torchbearer town extension island eastern footbridge torchbearers time pavilion youth rally worship night bridge walk map strip nipa hut clearance'
            },
            {
                id: 'growth-koinonia-v241-real-life-event-place-hubs',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do Real-Life FOG Event Place Hubs (Explainer Video, Upcoming Gatherings & Event Photo Gallery) work?',
                answer: 'Tapping or walking to any real-life FOG gathering spot on the island — including Torchbearer Town, Saturday GiG Plaza, Fire Circle Ridge, Youth Hangout Cove, Service Harbor, Outreach Lighthouse, Sports Fest Grounds, and Alpha Youth locations — opens an interactive Welcome Hub designed to help first-timers and members feel excited to attend in person.',
                steps: [
                    'About This Gathering & Explainer Video: Read a warm plain-English overview of who the gathering is for and what to expect on your first visit, then watch the gathering\'s explainer video right inside the hub (or see the sunlit Coming Soon video card while a walkthrough clip is being prepared).',
                    'Upcoming Real-Life Gatherings & 1-Tap Pre-Register: See upcoming Portal events matched to that gathering in clear 12-hour AM/PM time with venue details and tap once to pre-register without duplicating registrations (public guests see a welcoming link to join and pre-register).',
                    'Recent Event Gallery (Latest to Oldest) & Zoomable Lightbox: Browse official highlight photos from recent gatherings sorted newest first and tap any photo to open the zoomable Lightbox viewer with Previous/Next controls.',
                    'Leader Video & Keyword Controls: Authorized leaders can open Leader Controls → Island Places (or tap Edit Video Link inside any hub) to attach a safe https:// YouTube, Vimeo, or local /uploads/ MP4/WebM explainer video and customize event-matching keywords.'
                ],
                keywords: 'v241 real-life fog event place hubs explainer video placeholder upcoming events 1-tap pre-register recent event gallery latest to oldest zoomable lightbox torchbearer town saturday gig sports fest leader controls'
            },
            {
                id: 'growth-koinonia-v240-live-online-party-and-coop-invite-lobby',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How does the Live Online Party & Co-Op Invite Lobby work without leaving the app?',
                answer: 'You no longer need to switch to Messenger or Viber to paste 4-letter room codes! Open Live Lobby / Invite Friends from the Actions menu, Play Hub, or any Co-Op, Sports, or Summit pre-game lobby to see online non-incognito friends with their custom avatar portraits and invite up to 5 players in one tap.',
                steps: [
                    '1-Tap Instant In-Game Invites: Pick a mode (Dawnbreak Co-Op Quest, Dawnbreak 2v2 Clash, Builders Bay Co-Op, Coastal Pickleball, Beach Volley Rally, Beach Tennis, Hoops Showdown, Penalty Showdown, or Summit Trials Race), tap 1–5 online non-incognito friends, and press Send Instant Invite. Classic 4-letter room codes remain intact as an optional fallback.',
                    'Instant Top-Banner Invite Toast: Invited friends immediately receive a sunlit top-banner toast with 1-tap Join Now and Decline buttons so they jump straight into your exact room without switching apps.',
                    'Matthew 6 Privacy & Verified Lobby Chat: Members with Incognito Mode ON never appear in the online list and cannot be targeted by invites. Inside the lobby, players who meet the leader-configured face-to-face check-in policy can coordinate in ephemeral Verified Lobby Chat; when chat is off or locked, zero text box is shown and an encouraging check-in progress note appears instead.'
                ],
                keywords: 'v240 live online party coop duel invite lobby instant invite banner join now decline no app switching avatar portraits dawnbreak builders bay pickleball beach volley beach tennis hoops penalty summit race verified lobby chat incognito privacy'
            },
            {
                id: 'growth-koinonia-v240-sparks-and-life-points-guide',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'Where can I check my Sparks balance and learn how Sparks, Real-Life Perks, and Life Points work?',
                answer: 'Tap the sunlit Sparks counter pill right below the top-left Koinonia pill (beside the live online count) anytime to see your live Sparks balance, claim Daily Visit Sparks, open the Spark Shop, and review the clear 3-track guide.',
                steps: [
                    'Track 1 — Daily Sparks (Everyday Fun & Shop): Earned from daily visits (+20/day plus 7-day rhythm bonuses), friendly greetings, Sports Fest, Story Rescue, Summit Trials, and Dawnbreak — spendable on fun everyday outfits, hats, and casual props in the Spark Shop.',
                    'Track 2 — Real-Life Gatherings & Service (Unbuyable Rare & Legendary Perks): Showing up face-to-face at FOG gatherings, pre-registering and checking in, arriving early, joining a Fire Circle or Ministry, or serving on event crews unlocks exclusive Gatherer, Steward, and Legend gear, Marshal Chest Medal Pins, Body Regalia, and Wall of Faith frames that can never be bought with Sparks.',
                    'Track 3 — FOG Life Points (Portal Growth): Earned through real-life FOG Portal attendance, daily devotions, FOG Equip, and core community milestones — strictly capped and protected from game farming. Everything celebrates participation, fellowship, and real-life community presence, never a holiness score.'
                ],
                keywords: 'v240 clickable sparks counter pill how sparks and points work explainer modal daily sparks claim 20 spark shop real-life gatherings unbuyable perks marshal chest medal pins body regalia wall of faith fog life points participation fellowship'
            },
            {
                id: 'growth-koinonia-v240-leader-chat-safety-audit-log-and-profanity-shield',
                audiences: ['leaders'],
                question: 'How do the Universal Christian Youth Profanity Shield and Leader-Only Chat Safety Audit Log work?',
                answer: 'Every Verified Squad Chat and Live Lobby Chat message passes through a shared English, Tagalog, and Cebuano/Bisaya profanity and harassment shield that blocks restricted words (including spaced, punctuated, repeated-letter, and leetspeak evasions) from reaching players while automatically alerting authorized ministry leaders privately.',
                steps: [
                    'Universal Profanity & Evasion Shield: Blocks English profanity, vulgarisms, slurs, harassment, and self-harm triggers alongside common Tagalog and Cebuano/Bisaya profanity and insults — catching tricks like spaced letters, leetspeak, and stretched repeats while allowing harmless everyday and faith words such as class, bless, and fellowship.',
                    'Private Leader-Only Audit Log & Alerts: Every clean and blocked message across Dawnbreak, Sports, Summit, and Live Lobby chat is recorded in a dedicated safeguarding audit log accessible strictly to Superadmins and leaders granted the Koinonia Chat Safety Audit Log permission (ordinary members and guests always receive access denied).',
                    'Review & Follow Up in Leader Controls: Open Leader Controls → Chat & Badges to view the Private Chat Safety Audit Log & Alerts panel, toggle between All Chats and Flagged Alerts Only, search by IGN or room, inspect masked or raw text alongside the member’s real Portal name, and tap Mark Reviewed once addressed.'
                ],
                keywords: 'v240 leader chat safety audit log private alerts universal christian youth profanity filter shield english tagalog cebuano bisaya leetspeak evasion view_koinonia_chat_logs mark reviewed leader controls chat badges safeguarding'
            },
            {
                id: 'growth-koinonia-v239-preloader-anti-flicker-hud-polish-and-marshal-badges',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What is new in the Faster Loading, Anti-Flicker Polish, Mobile HUD Upgrades, and Marshal Chest Medal Pins update?',
                answer: 'Koinonia now boots faster with a sunlit preloader and cached procedural surface textures, eliminates mobile ground flickering and shadow shimmer, upgrades mobile HUD readability across Dawnbreak, Builders Bay, and the Main Map, promotes Squad Chat & Badge Policy in Leader Controls, and refreshes avatar regalia with crisp Marshal-style Star and Circle chest medal pins.',
                steps: [
                    'Sunlit Preloader, Faster Loading & Anti-Flicker Rendering: Launching Koinonia shows a warm coastal-teal preloader that fades away cleanly on the first rendered frame. Cached procedural textures and mobile-sized canvas caps speed up repeat visits, while refined camera depth bounds, polygon offsets on plaza and walkway surfaces, and tuned shadow bias stop mobile navigation flickering.',
                    'Clearer Mobile HUDs & Survey Focus: Dawnbreak status pills now use crisp dark ink on sunlit amber, sky, and emerald badges, Survey prompts highlight the question boldly inside a sunlit focus box above the 1–4 choices, Builders Bay keeps a non-clipped Lobby exit button and clears camera zoom buttons while Teamwork Callouts are open, and Main Map greeting badges stay strictly clear of the bottom-left virtual joystick.',
                    'One-Tap Leader Controls & Marshal Chest Medal Pins: Authorized leaders can jump directly to the featured Chat & Badges tab in Leader Controls to manage Co-Op Squad Chat and Badge visibility policies. On avatars, face-crossing neck rings and cloth ribbons have been replaced with sleek metallic Star and Circle Marshal-style chest medal pins arranged neatly across up to two chest rows.'
                ],
                keywords: 'v239 preloader faster loading anti flicker rendering mobile hud dawnbreak survey question hierarchy builders bay lobby callouts joystick clearance leader controls chat badges squad chat policy avatar marshal chest medal pins star circle'
            },
            {
                id: 'growth-koinonia-v238-crisp-stylized-island-world-and-expressive-avatars',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What is new in the Crisp Stylized Main Island World and Expressive Avatars update?',
                answer: 'Koinonia Island has received a sunlit storybook world overhaul featuring crisp directional shadows, shallow-to-deep turquoise coastal waters, a cobblestone central plaza with miniature street lamps and flower planters, expressive avatar faces, and playful cartoon running dust puffs — all tuned for smooth 60 FPS mobile play.',
                steps: [
                    'Crisp Sunlit Clarity & Grounded Shadows: Balanced color tone mapping and focused directional shadows keep sunlit meadows, golden beaches, cobblestone curbs, street lamps, palm trees, and characters crisp and grounded during daylight, sunset, and Starry Rest Mode.',
                    'Turquoise Bay, Painterly Cliffs & Cobblestone Plaza: Luminous shallow turquoise waters fade naturally into deep coastal azure with animated white shoreline foam, warm layered ochre cliffs frame the coastline, and the Burning Bush 12-seat circle rests on a sandstone-curbed cobblestone plaza accented by glowing evening street lamps and potted flowers.',
                    'Expressive Avatars & Playful Running Dust Puffs: Characters feature rounded proportions, bright eye catchlights, warm cheek blush, friendly smiles, and neat shoes that stay compatible with every outfit, hat, prop, and earned Regalia piece — while soft white cartoon dust puffs trail gently behind your footsteps as you explore (automatically paused in Eco Graphics Mode to save battery).'
                ],
                keywords: 'crisp stylized main island world expressive avatars sunlit shadows turquoise bay water shoreline foam painterly cliffs cobblestone plaza sandstone curb street lamps potted flowers catchlight eyes cartoon running dust puffs eco graphics mode'
            },
            {
                id: 'growth-koinonia-public-play',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How does Public Koinonia (/play), Guest Progress Saving, Explorer View, and Portrait/Landscape play work?',
                answer: 'Anyone can try Koinonia right away at /play (or koinonia.fogmin.site) with zero login required during our Unlimited-Time Public Beta — pick an 8-character nickname and look, explore in Portrait or Landscape, and sign in anytime to save your progress cleanly into a FOG Portal account.',
                steps: [
                    'Zero-Login Public Entry (/play): Open /play or tap a shared Koinonia Island Postcard invite link (koinonia.fogmin.site/?ref=postcard). Choose a friendly 2–8 character nickname and preset avatar outfit — no email, phone, or password is required to explore, shoot Free-Throw Hoops, or play Bible stories.',
                    'Privacy Firewall & Zero Free-Text Chat: Public guests only see safe 8-character nicknames and preset cheers/emotes — never member contact details, internal directories, prayer walls, or private ministry rosters. Matthew 6 Incognito Mode continues to hide members who prefer quiet exploration.',
                    'Save Progress via /play/join & Scoped Explorer View: Tap "Save Progress & Register" anytime (or after a mini-game) to visit our dedicated /play/join welcome page, review and accept the Fire Of God Ministries Community Portal Terms of Service & Privacy Policy, and continue in 1 tap with Google Sign-In. Your guest outfit, Summit Trials & Hoops medals, Builders Bay co-op stats, Campfires, and badges merge atomically without inflating real-life Life Points. New visitors receive a warm "Exploring Torchbearers" view with Home, Public Events, Koinonia, Check-In QR Pass, and Help & FAQ until they join a gathering.',
                    'Full Portrait & Landscape Mobile Support: Rotate your phone freely between Portrait and Landscape — Koinonia smoothly adapts its HUD, thumbstick sizing, modals, and camera field of view while resetting active thumbstick input on rotation so your character never drifts.'
                ],
                keywords: 'koinonia public play guest zero login koinonia.fogmin.site save progress merge explorer view portrait landscape rotation unlimited beta postcard invite'
            },
            {
                id: 'growth-koinonia-general-open-world',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What is Public Open-World Mode, Summit Trials, the Daily Values Theme, and the Shared Community Goal Bar?',
                answer: 'On /play (and for Guests or Exploring visitors), Koinonia presents a dedicated, wholesome General Open-World Game across 6 districts with playable 3D Summit Trials, Free-Throw Hoops, 2–4P Builders Bay Co-Op, a 7-day universal Values Theme, and a live island-wide Shared Community Goal Bar.',
                steps: [
                    'Consistent 🗺️ Map Navigation & 6 General Open-World Locations: Tap "🗺️ Map" in either Public /play or Member Portal mode (with tappable ‹ / › scroll indicators on mobile) to jump across Campfire Commons, Sports Fest Stadium (playable 3D Free-Throw Hoops), Summit Trials, Builders Bay, Adventure & Values Cove, and Torchbearers Live Stage — keeping Alpha Youth and Bible Story courses inside the verified FOG Member Portal.',
                    'Playable 3D Builders Bay 2–4P Co-Op Teamwork Games: Team up with 2–4 friends (Guests & FOG Members together via ?join=CODE) or play Solo + Friendly Harbor Bot "Pip" across 3 cooperative harbor missions — Dual-Switch Bridge Crossing (3 drawbridges & lock levers to the Lighthouse Pier), Rising-Tide Lantern Relay (5 Storm Beacons with relay pass speed bursts), and Village Supply Rescue (6 supply crates including 2 heavy golden double-carry crates & Splash Bubble teammate revives) — using 6 strictly whitelisted preset teamwork callouts (zero free text) and contributing +15 lanterns to today’s Shared Community Goal Bar.',
                    'Playable 3D Summit Trials: Race across 3 rotating courses (Sky Ridge Run, Harbor Crane Gauntlet, Starlight Spire Climb) in Bronze (Casual), Silver (Skilled), or Gold (Master) tiers. Clearing Gold Master with 0 falls awards the Gold Master Crown!',
                    '7-Day Values Theme & Shared Community Goal Bar: Every Asia/Manila day highlights a universal value (Courage, Kindness, Teamwork, Gratitude, Perseverance, Real-Life Fellowship, Rest & Hope). Completing Summit runs, Builders Bay co-op missions, Hoops rounds, or Campfire cheers fills the Shared Community Goal Bar and unlocks golden Sunset Celebration Lanterns across the island at 100%.'
                ],
                keywords: 'koinonia public open world map 6 locations summit trials builders bay 2-4p coop bridge crossing lantern relay supply rescue friendly harbor bot pip splash bubble revive preset callouts play join google sign in terms privacy sky ridge harbor crane starlight spire bronze silver gold master crown hoops daily values theme shared community goal bar'
            },
            {
                id: 'growth-koinonia-v201-dawnbreak-overworld-biomes',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What is new in v201 Koinonia — Interactive 30-Day Archipelago Overworld Map, 5 Diverse 3D Biomes & Mobile Joystick/HUD Fixes?',
                answer: 'v201 upgrades Season 1: Dawnbreak ("Harbor Crew") with an interactive 30-day archipelago overworld map, 5 distinct non-circular 3D biomes (including playable boat sailing!), a lighter teamwork-focused tone with an optional Moment of Peace lantern, and rock-solid mobile joystick & portrait HUD fixes.',
                steps: [
                    'Interactive 30-Day Archipelago Overworld Map: Tap Season 1: Dawnbreak in the Play Hub to explore 5 illustrated regions connected by dotted sea routes and trails, tap any day node (1–30) to preview its character focus and mode in the Mission Drawer, or toggle List View anytime.',
                    '5 Distinct 3D Biomes: Play across Harbor Port & Docks (L-shaped quay & pier), Open Sea & Lighthouse Channel (steerable coastal sailboat with your custom avatar at the helm!), Highland Switchback Ridge (3-tier zigzag climb, suspension bridge & waterfall), Crystal Coral Reef Lagoon (coral arches, kelp & gliding fish), and Sunspire Terraced Town.',
                    'Light, Wholesome Teamwork Tone & Optional Peace Lantern: Focuses on friendship, trustworthiness, responsibility, teamwork, and servant leadership — stopping at the Peace Lantern gives a warm speed/clarity boost without ever blocking progress.',
                    'Bulletproof Mobile Joystick & Portrait HUD: Dead-center idle thumbstick with full pointer lifecycle cleanup (zero drift on release/cancel/blur) and a compact mobile-safe top-left HUD card that never overflows on narrow portrait phones.'
                ],
                keywords: 'v201 season 1 dawnbreak harbor crew overworld map 5 biomes harbor port open sea sailboat mountain ridge coral lagoon sunspire terraces joystick fix portrait hud teamwork optional peace lantern'
            },
            {
                id: 'growth-koinonia-v199-season1-dawnbreak',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What is Season 1: "Dawnbreak: Abide & Rebuild" (January 2027 · 30-Day Saga) in Koinonia?',
                answer: 'Season 1: Dawnbreak is Koinonia’s flagship 30-day solo + weekend co-op Christian/Catholic open-world saga inspired by John 15:5 and Psalm 127:1 — putting God at the center before we build anything.',
                steps: [
                    'Pause & Seek the Lord (Quiet Anchor): Before tackling harbor mist, crosswinds, or broken piers, walk to the glowing Quiet Anchor in front of the Harbor Chapel and tap a warm 1-tap prayer. A calm 2.5-second golden ripple stills the wind, illuminates hidden stepping stones, restores Lantern Resolve, and links teammates’ lanterns — never an auto-win, so you still run, build, and serve actively.',
                    '4 Weekly Acts & 4 Unlockable Servant Roles: Week 1 (First Things First, Ps 127:1) unlocks Navigator; Week 2 (Steady Hands, Luke 16:10) unlocks Builder; Week 3 (Calm in the Squall, Mark 4:39) unlocks Light-Bearer; Week 4 (Built Together, John 15:5) unlocks Peacemaker — with Weekend Co-Op Operations on Days 7, 14, 21 & 30 (with Pip the Bot solo fallback).',
                    'Dynamic 30-Day Sky & Day-30 Keepsake Card: Watch the Harbor Chapel island shift from Stormy Indigo (Days 1–7) to Soft Rose Dawn (Days 8–15), Clear Morning (Days 16–23), and Radiant Golden Sunrise (Days 24–30), unlocking the printable January 2027 Dawnbreak Keepsake Card on Day 30. Progress celebrates faithfulness, teamwork, and participation — never a holiness score.'
                ],
                keywords: 'v199 season 1 dawnbreak abide rebuild january 2027 30 day saga quiet anchor prayer john 15 5 psalm 127 1 navigator builder light bearer peacemaker harbor chapel keepsake card coop'
            },
            {
                id: 'growth-koinonia-v194-mobile-camera-zoom-avatar-play-grid',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What is new in v199 Koinonia — Mobile Portrait Camera & Zoom Fix, Custom Avatar Across Sports & Builders Bay, and Symmetrical 2×3 Play Hub?',
                answer: 'v199 fixes mobile portrait framing and interactive zoom (− / + / 🔭 + 2-finger pinch + mouse wheel) across Sports Fest, Hoops, Builders Bay, Summit Trials & Campaigns, carries your customized 3D avatar (robe, hair, skin tone & prop) into every sport and Builders Bay mission for both Guests and Members, and upgrades the Play Hub into a crisp symmetrical 2×3 equal-card grid!',
                steps: [
                    'Mobile Portrait Framing & Working Zoom Everywhere: Fixed high-DPR mobile canvas clipping and added aspect-aware camera framing plus non-passive 2-finger pinch zoom and responsive − / + / 🔭 zoom buttons (with instant zoom % feedback) across Futsal Penalty Kick, Beach Volley, Sprint Relay, Free-Throw Hoops, Builders Bay, Summit Trials, and Campaigns.',
                    'Carry Your Custom Avatar Into Every Game: Your customized 3D avatar (robe color, hair style/color, skin tone, and prop) now carries straight into Futsal Penalty Kick, Beach Volley Rally, Sprint Relay Dash, Free-Throw Hoops, Builders Bay (local player & synced teammates), Summit Trials, and Campaigns for both Guests and FOG Members.',
                    'Symmetrical 2×3 Play Hub Grid: All 6 Play Hub cards (Play Sports, Builders Bay, Summit Trials, Campaigns, Everyday Hero Quests, Torchbearers Live Stage) now share equal width and height in a clean 2×3 grid with zero empty slot.'
                ],
                keywords: 'v199 mobile portrait camera framing zoom pinch wheel futsal penalty kick sports fest hoops builders bay summit trials campaigns custom avatar guest member symmetrical 2x3 play hub grid'
            },
            {
                id: 'growth-koinonia-v193-campaigns-peers-camera-guides',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What is new in v193 Koinonia — 4-Chapter Campaigns, Tap-a-Friend Greetings & Co-Op Invites, Camera Zoom, Universal ❓ Guides & Builders Bay Drop-In?',
                answer: 'v193 adds the 4-chapter "Harbor Crew Chronicles" Campaign, Tap-a-Friend 3D greetings & 1-tap Builders Bay Co-Op invites with a Hide-Popups inbox badge, interactive camera zoom (− / + / 🔭 + pinch/wheel) and universal ❓ Goal & How-to-Play guides in every game, sleek collapsible dark-glass Builders Bay callouts, plus mid-mission Builders Bay drop-in join and Host Back-to-Lobby reset!',
                steps: [
                    'The Harbor Crew Chronicles (4-Chapter Campaign): Tap "📖 Campaigns" inside the Play Hub to play 4 distinct 3D story chapters — The Newcomer\'s Pier (plaza), Across the Choppy Strait (sailboat), The Lantern Library (rooftop courtyard), and One Harbor, One Light (switchback lighthouse) — unlocking chapter-by-chapter and adding +15 🏮 per completion to today\'s Shared Community Goal.',
                    'Tap-a-Friend 3D Actions & Live Greetings Inbox: Tap any online friend\'s 3D avatar to send safe preset greetings (zero free text) or 1-tap Builders Bay Co-Op / Campfire invites. Prefer quiet play? Toggle "🔕 Hide Greeting Pop-ups" from any banner or ⚙️ Settings and check the bottom 💌 counter badge anytime.',
                    'Universal ❓ Guides & Interactive Camera Zoom: Every mini-game (Builders Bay, all 4 Sports Fest games, Summit Trials, and Campaigns) now features a ❓ Goal & How-to-Play pause guide plus − / + / 🔭 zoom controls and 2-finger pinch/wheel zoom, alongside recalibrated portrait framing for Penalty Kick and Builders Bay.',
                    'Builders Bay Mid-Mission Join & Host Lobby Reset: Friends with your 4-letter squad code can drop straight into an active mission, hosts can return the squad to the Lobby anytime via ⏹ Back to Lobby, and quick teamwork callouts now sit neatly inside a collapsible dark-glass 💬 popover.'
                ],
                keywords: 'v193 campaigns harbor crew chronicles tap a friend greetings coop invite hide popups badge camera zoom pinch goal guide builders bay mid mission join cancel lobby dark glass callouts torchbearers catholic charismatic facebook'
            },
            {
                id: 'growth-koinonia-v192-variety-polish',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What is new in v192 Koinonia — Unified Play Sports Hub, Parent-Friendly Live Stage, and 3 Distinct Summit Trial Worlds?',
                answer: 'v192 fixes all 4 Sports Fest & Builders Bay Play Hub launches, consolidates all 4 sports into one clean Play Sports Hub card, introduces a warm parent-friendly About Torchbearers Live Stage flow, and rebuilds all 3 Summit Trials into genuinely distinct 3D worlds — including playable sailboat sailing in Harbor Wave Regatta!',
                steps: [
                    'Unified Play Sports Hub: Tap "🏅 Play Sports" inside the Play Hub (or tap Sports Fest Stadium on the Map) to browse Free-Throw Hoops, Futsal Penalty Kick, Beach Volley Rally, and Sprint Relay Dash with personal bests, Bronze/Silver/Gold medals, and live Top-15 standings.',
                    'Warm, Parent-Friendly Torchbearers Live Stage: Curious about the real-life community behind Koinonia? Read the "🌱 About Torchbearers & Parent Info" guide at your own pace — covering Who We Are, What Happens at Gatherings, and safe youth-first standards for parents & guardians — with calm, clearly optional next steps.',
                    '3 Distinct Playable Summit Trial Worlds: Climb ascending alpine switchbacks with Wind Gust Corridors & Geyser Bounce Pads in Sky Ridge Run; steer a wooden sailboat over live rolling ocean swells through 6 Coastal Buoy Gates in Harbor Wave Regatta; and roam a wide Mediterranean twilight plaza in any order to light 3 Sky Lantern Switches in Starlight Courtyard.'
                ],
                keywords: 'v192 play sports hub hoops futsal penalty kick beach volley sprint relay builders bay parent friendly about torchbearers live stage summit trials alpine cliff climb harbor wave regatta playable sailboat starlight courtyard lantern explorer'
            },
            {
                id: 'growth-koinonia-v191-stadium-live-stage',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'What is new in v191 Koinonia — 4 Sports Fest Stadium games, Torchbearers Live Stage VIP Pass, Live Presence, and Builders Bay 3D Co-Op?',
                answer: 'v191 expands Sports Fest Stadium to 4 playable 3D coastal games, adds the Torchbearers Live Stage real-life VIP Pass bridge, unifies live Guest + Member 3D presence across devices, and launches every Builders Bay squad directly into the full-screen 3D harbor arena.',
                steps: [
                    '4 Playable 3D Sports Fest Stadium Events: Compete in Free-Throw Hoops, Futsal Penalty Kick (10 coastal penalties against a diving goalkeeper), Beach Volley Rally (seaside sand court with golden landing rings), and Sprint Relay Dash (3-lane coastal track with hurdles, turbo boost pads & 2 baton handoffs) — earning Bronze, Silver & Gold medals, Top-15 standings, and +10 lanterns for today’s Shared Community Goal.',
                    'Torchbearers Live Stage & Real-Life VIP Pass: Open Live Stage to view upcoming real-life Torchbearers gatherings with a live countdown. Guests tap once to save progress via /play/join and unlock their VIP Check-In Pass, while signed-in Explorers and Members can Pre-Register in 1 tap.',
                    'Live Guest + Member 3D Presence: Guests and non-incognito FOG Members now see each other live in 3D around the Burning Bush benches and walking across the island (4-second sync, zero PII, Matthew 6 incognito honored).',
                    'Direct Builders Bay 3D Launch: Play Solo + Bot (Pip) or start a 2–4P squad room to launch every connected teammate directly into the playable 3D Builders Bay harbor arena simultaneously.'
                ],
                keywords: 'v191 sports fest stadium penalty kick volley rally sprint relay hoops torchbearers live stage vip pass countdown preregister live presence guest member burning bush builders bay 3d coop launch'
            },
            {
                id: 'growth-koinonia-campfires',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do Community-Stewarded Campfires, the Companion Queue, and graduation into official Fire Circles work?',
                answer: 'Campfires are safe, preset-only friend groups (zero free-text chat, zero PII) guided by approved Torchbearers Companions that can later graduate into official FOG Fire Circles.',
                steps: [
                    'Starting & Joining a Campfire: Pick a preset name and emblem to get a 6-character invite code (shareable via koinonia.fogmin.site/?campfire=CODE). Non-steward founders start with up to 4 founding seats and instant Builders Bay Co-Op access.',
                    'Companion Queue & Activation: Approved Torchbearers Companions (Stewards, Facilitators, Small Group Leaders, Shepherd Leads, or Admins) claim pending Campfires from the Companion Queue. Once a Companion joins, the founder remains Founder, the Campfire unlocks up to 12 seats, preset cheers (boosting the Community Goal Bar), and real-life event invite cards.',
                    'Safe Continuity & Shepherd Oversight: If the last Companion leaves while friends remain, the Campfire gently shifts to Needs Companion instead of deleting the group. Shepherd Leads and Admins can oversee all Campfires and promote ready Campfires into official FOG Fire Circles in one tap.'
                ],
                keywords: 'koinonia campfires companion queue steward oversight promote fire circle small groups preset cheers invite code safety'
            },
            {
                id: 'growth-koinonia-v227-torchlabs-glb-assets',
                audiences: ['facilitators', 'leaders'],
                question: 'How does the TorchLabs Sandboxed .glb 3D Asset Pipeline & Leader Inspector work?',
                answer: 'TorchLabs lets volunteer 3D artists contribute lightweight Blender .glb landmarks for Koinonia Island while strictly protecting 60 FPS mobile performance with automatic procedural fallback.',
                steps: [
                    'Strict Mobile 60 FPS Budgets: Every .glb model must stay self-contained (zero external texture/bin URLs), <= 350 KB, <= 8,000 triangles, <= 6 materials, and <= 512px embedded textures.',
                    'Bulletproof Automatic Procedural Fallback: If a landmark slot is disabled, offline, missing, over budget, or running in Eco Graphics Mode, Koinonia automatically and silently renders the built-in Storybook 3D procedural landmark with zero crashes.',
                    'Leader Controls 🎨 3D Assets Inspector: Authorized leaders can open Leader Controls → 🎨 3D Assets to check live mobile budgets, inspect all 7 whitelisted landmark slots, review validated .glb KB/triangle counts, and copy the local validator command.'
                ],
                keywords: 'v227 torchlabs 3d assets glb blender landmark pipeline mobile budget fallback leader controls inspector'
            },
            {
                id: 'growth-journal-support',
                audiences: ['members', 'facilitators', 'leaders'],
                question: 'How do I protect my privacy and contact leadership or Portal Support safely?',
                answer: 'Your Private Spiritual Journal is end-to-end encrypted (E2EE) on your device and locked with your 4-Digit Quick PIN so it remains strictly between you and God.',
                steps: [
                    'For urgent or sensitive pastoral, family, health, or personal matters, reach out directly in person to a Shepherd, ministry leader, or priest.',
                    'For technical help, account questions, or Portal feedback, sign in to the Community Portal and use the Contact Support section at the bottom of this page.',
                    'Every support request sent while signed in uses your verified Portal account identity and is transmitted through our encrypted support outbox.'
                ],
                keywords: 'safeguarding private e2ee spiritual journal contact support leadership help safety'
            }
        ]
    }
];

const FAQ_SECTIONS = Object.freeze(
    RAW_FAQ_SECTIONS.map(section => Object.freeze({
        ...section,
        audiences: Object.freeze([...section.audiences]),
        permissionAny: Object.freeze([...section.permissionAny]),
        permissionAll: Object.freeze([...section.permissionAll]),
        items: Object.freeze(
            section.items.map(item => Object.freeze({
                ...item,
                audiences: Object.freeze([...(item.audiences || section.audiences)]),
                steps: Object.freeze([...(item.steps || [])])
            }))
        )
    }))
);

function isFaqSectionAllowed(section, access = {}) {
    if (!section) return false;
    const preview = access.preview || null;
    if (preview === 'administrator') return true;
    if (preview === 'leader') return section.audience !== 'admin';
    if (preview === 'member') return section.audience === 'public' || section.audience === 'member';
    if (preview === 'guest') return section.audience === 'public';

    if (access.includeKnowledgeBase !== false) {
        return true;
    }

    if (section.audience === 'public') return true;
    if (!access.authenticated) return false;
    if (section.audience === 'member') return true;
    if (access.isAdministrator) return true;

    const hasPermission = typeof access.hasPermission === 'function'
        ? access.hasPermission
        : () => false;
    if (section.permissionAny.length === 0 && section.permissionAll.length === 0) return false;
    const anySatisfied = section.permissionAny.length === 0 ||
        section.permissionAny.some(permission => hasPermission(permission));
    const allSatisfied = section.permissionAll.every(permission => hasPermission(permission));
    return anySatisfied && allSatisfied;
}

function getFaqSectionsForAccess(access = {}) {
    if (access.preview && !FAQ_PREVIEW_PROFILES.has(access.preview)) {
        throw new TypeError('Unknown FAQ preview profile');
    }
    const audienceFilter = typeof access.audience === 'string'
        ? access.audience.trim().toLowerCase()
        : 'all';

    return FAQ_SECTIONS
        .filter(section => isFaqSectionAllowed(section, access))
        .map(section => {
            const matchingItems = audienceFilter && audienceFilter !== 'all'
                ? section.items.filter(item => item.audiences.includes(audienceFilter))
                : section.items;
            if (matchingItems.length === 0) return null;
            return {
                id: section.id,
                audience: section.audience,
                primaryAudience: section.primaryAudience,
                audiences: [...section.audiences],
                icon: section.icon,
                shortLabel: section.shortLabel,
                badge: section.badge,
                title: section.title,
                summary: section.summary,
                items: matchingItems.map(item => ({
                    id: item.id,
                    audiences: [...item.audiences],
                    question: item.question,
                    answer: item.answer,
                    steps: [...item.steps],
                    keywords: item.keywords || ''
                }))
            };
        })
        .filter(Boolean);
}

function getTotalFaqGuideCount(sections = FAQ_SECTIONS) {
    return sections.reduce((sum, section) => sum + (Array.isArray(section.items) ? section.items.length : 0), 0);
}

function renderFaqItemHtml(section, item) {
    const answerId = `faq-answer-${item.id}`;
    const audienceTokens = ['all', ...(item.audiences || section.audiences || [])].join(' ');
    const stepsHtml = Array.isArray(item.steps) && item.steps.length > 0
        ? `<ul class="faq-steps">${item.steps.map(step => `<li>${escapeHtml(step)}</li>`).join('')}</ul>`
        : '';

    return [
        `<article class="faq-item" id="${escapeHtml(item.id)}" data-faq-item="${escapeHtml(item.id)}" data-faq-section-id="${escapeHtml(section.id)}" data-faq-audiences="${escapeHtml(audienceTokens)}" data-faq-keywords="${escapeHtml(item.keywords || '')}">`,
        `<button type="button" class="faq-question" data-faq-toggle="${escapeHtml(item.id)}" aria-expanded="false" aria-controls="${escapeHtml(answerId)}">`,
        `<span class="faq-question-text">${escapeHtml(item.question)}</span>`,
        `<span class="faq-chev" aria-hidden="true">⌄</span>`,
        `</button>`,
        `<div class="faq-answer" id="${escapeHtml(answerId)}" hidden>`,
        `<p>${escapeHtml(item.answer)}</p>`,
        stepsHtml,
        `</div>`,
        `</article>`
    ].join('');
}

function renderFaqSectionHtml(section) {
    const audienceTokens = ['all', ...(section.audiences || [])].join(' ');
    const badgeClass = `faq-badge faq-badge--${escapeHtml(section.primaryAudience || 'members')}`;
    const itemsHtml = section.items.map(item => renderFaqItemHtml(section, item)).join('');

    return [
        `<section class="faq-section" id="${escapeHtml(section.id)}" data-faq-section="${escapeHtml(section.id)}" data-faq-title="${escapeHtml(section.title)}" data-faq-audiences="${escapeHtml(audienceTokens)}">`,
        `<div class="faq-section-head">`,
        `<span class="faq-section-icon" aria-hidden="true">${escapeHtml(section.icon)}</span>`,
        `<div class="faq-section-meta">`,
        `<div class="faq-section-title-row">`,
        `<h2>${escapeHtml(section.title)}</h2>`,
        `<span class="${badgeClass}">${escapeHtml(section.badge)}</span>`,
        `</div>`,
        `<p class="faq-section-summary">${escapeHtml(section.summary)}</p>`,
        `</div>`,
        `</div>`,
        `<div class="faq-items">${itemsHtml}</div>`,
        `</section>`
    ].join('');
}

function renderSupportSectionHtml(authenticated) {
    const categoryOptionsHtml = CONTACT_SUPPORT_CATEGORIES
        .map(cat => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`)
        .join('');

    const signedInBlock = [
        `<div id="faqSupportAuthed" class="faq-support-panel"${authenticated ? '' : ' hidden'}>`,
        `<p class="faq-support-copy">Need help with your Quick-Login Pass, PIN, events, FlameKeep, or any Portal feature? Send a secure message straight to our Fire Of God Ministries Support team.</p>`,
        `<div class="faq-support-cta-row">`,
        `<button type="button" id="openSupportModal" class="faq-btn-primary" data-faq-action="open-support">💬 Contact Support</button>`,
        `<a href="/" class="faq-btn-secondary">← Back to Portal</a>`,
        `</div>`,
        `</div>`
    ].join('');

    const signedOutBlock = [
        `<div id="faqSupportGuest" class="faq-support-panel faq-support-guest"${authenticated ? ' hidden' : ''}>`,
        `<div class="faq-support-lock-pill">🔒 Signed-in member messaging</div>`,
        `<h3>Sign in to message Support</h3>`,
        `<p class="faq-support-copy">To protect our community and connect your request to your member account, please sign in to the Community Portal first before sending an in-app support message.</p>`,
        `<div class="faq-support-cta-row">`,
        `<a href="/" class="faq-btn-primary">Sign in to Portal →</a>`,
        `<a href="mailto:support@fogmin.site" class="faq-btn-secondary">Email support@fogmin.site</a>`,
        `</div>`,
        `</div>`
    ].join('');

    const modalHtml = [
        `<div class="faq-modal-overlay" id="supportModal" data-faq-modal="support" hidden>`,
        `<section class="faq-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="supportDialogTitle" aria-describedby="supportDialogDescription">`,
        `<header class="faq-modal-header">`,
        `<div class="faq-modal-title-wrap">`,
        `<h2 id="supportDialogTitle">Contact Support</h2>`,
        `<p id="supportDialogDescription">Tell us what happened and how our team can help you.</p>`,
        `</div>`,
        `<button type="button" class="faq-modal-close" id="closeSupportModal" data-faq-action="close-support" aria-label="Close Contact Support">✕</button>`,
        `</header>`,
        `<form id="supportForm" class="faq-modal-form" data-faq-form="support" novalidate>`,
        `<div class="faq-modal-body">`,
        `<div class="faq-field">`,
        `<label for="supportName">Your Name</label>`,
        `<input id="supportName" name="name" type="text" minlength="2" maxlength="100" autocomplete="name" required placeholder="Full name">`,
        `</div>`,
        `<div class="faq-field">`,
        `<label for="supportEmail">Reply Email</label>`,
        `<input id="supportEmail" name="email" type="email" maxlength="320" autocomplete="email" required placeholder="you@example.com">`,
        `</div>`,
        `<div class="faq-field">`,
        `<label for="supportCategory">Topic Category</label>`,
        `<select id="supportCategory" name="category" required>`,
        `<option value="">Choose a category</option>`,
        categoryOptionsHtml,
        `</select>`,
        `</div>`,
        `<div class="faq-field">`,
        `<label for="supportMessage">How can we help?</label>`,
        `<textarea id="supportMessage" name="message" minlength="20" maxlength="4000" required placeholder="Share what happened, which feature you were using, and any helpful details (at least 20 characters)..."></textarea>`,
        `</div>`,
        `<p class="faq-support-status" id="supportStatus" role="status" aria-live="polite"></p>`,
        `</div>`,
        `<footer class="faq-modal-footer">`,
        `<button type="button" class="faq-btn-secondary" id="cancelSupportModal" data-faq-action="close-support">Cancel</button>`,
        `<button type="submit" class="faq-btn-primary" id="supportSubmit">Send Message</button>`,
        `</footer>`,
        `</form>`,
        `</section>`,
        `</div>`
    ].join('');

    return [
        `<section class="faq-support" id="contact-support" aria-labelledby="contactSupportHeading">`,
        `<div class="faq-support-head">`,
        `<span class="faq-support-icon" aria-hidden="true">🙏</span>`,
        `<div>`,
        `<h2 id="contactSupportHeading">Still need help?</h2>`,
        `<p class="faq-support-sub">Our Fire Of God Ministries support team is happy to walk with you.</p>`,
        `</div>`,
        `</div>`,
        signedInBlock,
        signedOutBlock,
        `</section>`,
        modalHtml
    ].join('');
}

function renderFaqPageHtml({ authenticated = false, sections = FAQ_SECTIONS } = {}) {
    const safeSections = Array.isArray(sections) && sections.length > 0 ? sections : FAQ_SECTIONS;
    const totalGuides = getTotalFaqGuideCount(safeSections);
    const audienceTabsHtml = FAQ_AUDIENCE_TABS.map((tab, index) => (
        `<button type="button" class="faq-audience-tab${index === 0 ? ' is-active' : ''}" role="tab" aria-selected="${index === 0 ? 'true' : 'false'}" data-faq-audience="${escapeHtml(tab.id)}">` +
        `<span aria-hidden="true">${escapeHtml(tab.icon)}</span> ` +
        `<span>${escapeHtml(tab.label)}</span>` +
        `</button>`
    )).join('');

    const jumpPillsHtml = safeSections.map(section => (
        `<a href="#${escapeHtml(section.id)}" class="faq-jump-pill" data-faq-jump="${escapeHtml(section.id)}" data-faq-audiences="${escapeHtml(['all', ...(section.audiences || [])].join(' '))}">` +
        `<span aria-hidden="true">${escapeHtml(section.icon)}</span> ` +
        `<span>${escapeHtml(section.shortLabel || section.title)}</span>` +
        `</a>`
    )).join('');

    const sectionsHtml = safeSections.map(renderFaqSectionHtml).join('');
    const supportHtml = renderSupportSectionHtml(Boolean(authenticated));

    return [
        '<!DOCTYPE html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
        '<title>Help Center &amp; FAQ — Fire Of God Ministries Community Portal</title>',
        `<link rel="stylesheet" href="/css/fog-faq.css?v=${FAQ_ASSET_VERSION}">`,
        '</head>',
        `<body class="faq-page" data-faq-authenticated="${authenticated ? 'true' : 'false'}" data-faq-total="${totalGuides}">`,
        '<div class="faq-topbar">',
        '<div class="faq-wrap faq-topbar-inner">',
        '<a href="/" class="faq-back-link">← Back to Portal</a>',
        '<span class="faq-version-pill">Synced · v243 / Current Portal Features</span>',
        '</div>',
        '</div>',
        '<header class="faq-hero">',
        '<div class="faq-wrap">',
        '<div class="faq-brand">🔥 Fire Of God Ministries · Community Portal</div>',
        '<h1>Help Center &amp; FAQ</h1>',
        '<p class="faq-lead">Warm, step-by-step guides for every part of the Community Portal — from Home &amp; Spotlight Carousel, 1-Tap Quick-Login Passes, Offline Mode &amp; Sync Queue, and Outreach Offline Check-In Packs to Multi-Site Events, Photo Highlights, Templates, Calendar Birthdays, FOG Forms, FlameKeep, FOG Equip, Silas AI v2, Facilitator Hub Game Bridge, and Koinonia (Story Rescue &amp; Story Treasury 3D Bible Stories, 3D Avatar Customization, Burning Bush 12-Seat Apostles Circle, Sports Fest Grounds &amp; 3D Free-Throw Hoops, Settings Gear Hub, Free-Roam &amp; Seat Picking, Proximity Safe Greetings, 40+ Smart Crowd, Walk-to-Landmark Exploration, Minimal vs. Full HUD Toggle, Real-Life Community Mirror, Shareable 3D Postcards, Incognito Privacy, Youth-Safe Preset Fellowship, Alpha Youth 10-Session 3D Companion, Starry Rest Mode &amp; 2–4P Co-Op).</p>',
        '</div>',
        '</header>',
        '<main class="faq-wrap faq-main" id="faqApp">',
        '<section class="faq-controls" aria-label="Search and filter guides">',
        '<div class="faq-search-box">',
        '<span class="faq-search-icon" aria-hidden="true">🔎</span>',
        '<input type="search" id="faqSearch" class="faq-search-input" data-faq-input="search" autocomplete="off" spellcheck="false" placeholder="Search guides (e.g. Koinonia, Story Rescue, Story Treasury, Avatar, Customize Look, Sports Fest, Free-Throw Hoops, Burning Bush, Minimal View, Postcard, Incognito, Encourage, Archipelago, Alpha Youth, Starry Rest Mode, Fire Circle, Co-Op, Offline, Sites, FlameKeep, Pass, Silas AI)..." aria-label="Search Help Center and FAQ">',
        '<button type="button" id="faqSearchClear" class="faq-search-clear" data-faq-action="clear-search" aria-label="Clear search" hidden>✕</button>',
        '</div>',
        '<div class="faq-audience-tabs" role="tablist" aria-label="Filter guides by audience">',
        audienceTabsHtml,
        '</div>',
        '<div class="faq-utility-row">',
        `<p id="faqMatchCount" class="faq-match-count" role="status" aria-live="polite">Showing ${totalGuides} of ${totalGuides} guides</p>`,
        '<button type="button" id="faqExpandAllBtn" class="faq-expand-btn" data-faq-action="toggle-expand-all" aria-pressed="false">Expand All</button>',
        '</div>',
        '</section>',
        '<nav aria-label="Category quick jump" class="faq-jump-nav" id="faqJumpNav">',
        jumpPillsHtml,
        '</nav>',
        `<div id="faqRoot" class="faq-sections">${sectionsHtml}</div>`,
        '<div id="faqEmptyState" class="faq-empty" role="status" aria-live="polite" hidden>',
        '<div class="faq-empty-emoji" aria-hidden="true">🔍</div>',
        '<h2 id="faqEmptyTitle">No matching guides found</h2>',
        '<p id="faqEmptyText">Try a simpler keyword (like Sites, FlameKeep, Visiting Guests, Spotlight, Pass, PIN, Gallery, Template, Birthday, Forms, Silas, or Cover Board) or ask our team directly.</p>',
        '<div class="faq-empty-actions">',
        '<button type="button" class="faq-btn-secondary" data-faq-action="reset-filters">Reset Search &amp; Filters</button>',
        '<a href="#contact-support" class="faq-btn-primary" data-faq-action="jump-support">Jump to Contact Support ↓</a>',
        '</div>',
        '</div>',
        supportHtml,
        '</main>',
        '<footer class="faq-footer faq-wrap">',
        '<p>Fire Of God Ministries Community Portal — Help Center &amp; FAQ</p>',
        '<p class="faq-footer-links"><a href="/privacy/">Privacy Policy</a> · <a href="/terms/">Terms of Service</a> · <a href="/">← Back to Portal</a></p>',
        '</footer>',
        `<script src="/js/fog-faq.js?v=${FAQ_ASSET_VERSION}" defer></script>`,
        '</body>',
        '</html>'
    ].join('\n');
}

module.exports = {
    CONTACT_SUPPORT_CATEGORIES,
    FAQ_ASSET_VERSION,
    FAQ_AUDIENCE_TABS,
    FAQ_PREVIEW_PROFILES,
    FAQ_SECTIONS,
    escapeHtml,
    getFaqSectionsForAccess,
    getTotalFaqGuideCount,
    isFaqSectionAllowed,
    renderFaqPageHtml
};
