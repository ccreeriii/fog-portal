/* ==========================================================================
   FOG Unified Calendar & iCal Subscribe Modal (Wave 2C-1)
   Modular frontend controller exposed on window.FogCalendar
   ========================================================================== */
(function (window, document) {
    'use strict';

    const MONTH_NAMES = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const SHORT_MONTH_NAMES = [
        'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
        'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
    ];
    const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    const WEEK_START_HOUR = 7;  // 7:00 AM
    const WEEK_END_HOUR = 23;   // 10:00 PM slot ends at 11:00 PM
    const HOUR_HEIGHT_PX = 48;

    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function pad2(n) {
        return String(n).padStart(2, '0');
    }

    function formatDateYmd(date) {
        return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
    }

    function parseDateYmd(ymd) {
        const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ''));
        if (!match) return new Date();
        return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }

    function getManilaNowParts() {
        try {
            const parts = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Asia/Manila',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false
            }).formatToParts(new Date());
            const map = {};
            parts.forEach(p => { map[p.type] = p.value; });
            const hour = Number(map.hour) === 24 ? 0 : Number(map.hour);
            return {
                ymd: `${map.year}-${map.month}-${map.day}`,
                hour,
                minute: Number(map.minute)
            };
        } catch (e) {
            const now = new Date();
            return {
                ymd: formatDateYmd(now),
                hour: now.getHours(),
                minute: now.getMinutes()
            };
        }
    }

    function addDays(date, delta) {
        const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        d.setDate(d.getDate() + delta);
        return d;
    }

    function startOfWeek(date) {
        return addDays(date, -date.getDay());
    }

    function formatClock12(hhmm) {
        const match = /^(\d{2}):(\d{2})/.exec(String(hhmm || ''));
        if (!match) return '';
        const h = Number(match[1]);
        const m = Number(match[2]);
        const period = h >= 12 ? 'PM' : 'AM';
        const h12 = h % 12 === 0 ? 12 : h % 12;
        return `${h12}:${pad2(m)} ${period}`;
    }

    function extractDatePart(dtStr) {
        if (!dtStr) return '';
        return String(dtStr).slice(0, 10);
    }

    function extractTimePart(dtStr) {
        if (!dtStr || String(dtStr).length < 16) return '';
        return String(dtStr).slice(11, 16);
    }

    function formatTimeRange(item) {
        if (item.allDay) return 'All Day';
        const sTime = extractTimePart(item.startAt);
        const eTime = extractTimePart(item.endAt);
        if (!sTime) return 'All Day';
        if (!eTime || eTime === sTime) return formatClock12(sTime);
        return `${formatClock12(sTime)} – ${formatClock12(eTime)}`;
    }

    function formatLongDate(ymd) {
        const d = parseDateYmd(ymd);
        return `${WEEKDAY_LONG[d.getDay()]}, ${MONTH_NAMES[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
    }

    function normalizeColorKey(item) {
        const token = String(item.colorToken || item.sourceType || 'event').toLowerCase();
        if (token === 'birthday' || item.sourceType === 'birthday' || item.layer === 'birthdays') return 'birthday';
        if (token === 'preregistered' || item.sourceType === 'preregistered') return 'preregistered';
        if (token.startsWith('milestone')) return 'milestone';
        if (token === 'personal-blockout' || item.sourceType === 'personal_blockout') return 'personal-blockout';
        if (token === 'booking-approved') return 'booking-approved';
        if (token === 'booking-pending') return 'booking-pending';
        if (token === 'booking-rejected') return 'booking-rejected';
        if (token === 'blackout') return 'blackout';
        if (token === 'serving') return 'serving';
        return 'event';
    }

    function getStatusLabel(item) {
        if (item.sourceType === 'birthday' || item.layer === 'birthdays') return 'Birthday';
        if (item.sourceType === 'preregistered') return 'Pre-Registered';
        if (item.sourceType === 'event') return 'Event';
        if (item.sourceType === 'blackout') return 'Blackout';
        if (item.sourceType === 'personal_blockout') return 'Blockout';
        if (item.sourceType === 'serving') return item.status ? `Serving · ${item.status}` : 'Serving';
        if (item.sourceType === 'milestone') {
            const cat = (item.meta && item.meta.category) || item.status || 'Milestone';
            return cat.charAt(0).toUpperCase() + cat.slice(1);
        }
        if (item.sourceType === 'booking') {
            if (item.status === 'approved') return 'Approved';
            if (item.status === 'pending') return 'Pending Approval';
            if (item.status === 'rejected') return 'Declined';
            return item.status || 'Booking';
        }
        return item.status || 'Scheduled';
    }

    function itemCoversDate(item, ymd) {
        const startYmd = extractDatePart(item.startAt);
        const endYmd = extractDatePart(item.endAt) || startYmd;
        if (!startYmd) return false;
        return ymd >= startYmd && ymd <= endYmd;
    }

    const manilaInit = getManilaNowParts();

    const state = {
        viewMode: 'month',       // 'month' | 'week' | 'agenda'
        activeFilter: 'all',     // 'all' | 'events' | 'bookings' | 'my_schedule' | 'milestones' | 'birthdays' | 'pending'
        siteFilter: 'all',       // 'all' | '<siteId>' | 'other' (filters event items only; preserves birthdays & other layers)
        filtersOpen: false,      // Collapsible filter panel (closed by default)
        showBirthdays: true,     // Enabled by default; toggleable in All view
        cursorDate: parseDateYmd(manilaInit.ymd),
        selectedDate: manilaInit.ymd,
        feedData: null,
        metaData: null,
        loading: false,
        error: null,
        subscriptionData: null,
        subscriptionScope: 'all'
    };

    let mountedContainer = null;
    let activeFetchSeq = 0;
    let metaLoadingPromise = null;

    function getCapabilities() {
        const feedCaps = (state.feedData && state.feedData.capabilities) || {};
        const fallbackAccess = typeof window.hasPerm === 'function' && (
            window.hasPerm('access_bookings') ||
            window.hasPerm('request_bookings') ||
            window.hasPerm('approve_bookings')
        );
        const fallbackRequest = typeof window.hasPerm === 'function' && (
            window.hasPerm('request_bookings') ||
            window.hasPerm('approve_bookings')
        );
        const fallbackApprove = typeof window.hasPerm === 'function' && window.hasPerm('approve_bookings');

        return {
            canAccessBookings: feedCaps.canAccessBookings !== undefined ? Boolean(feedCaps.canAccessBookings) : Boolean(fallbackAccess),
            canRequestBookings: feedCaps.canRequestBookings !== undefined ? Boolean(feedCaps.canRequestBookings) : Boolean(fallbackRequest),
            canApproveBookings: feedCaps.canApproveBookings !== undefined ? Boolean(feedCaps.canApproveBookings) : Boolean(fallbackApprove),
            canManageMilestones: Boolean(feedCaps.canManageMilestones),
            canViewInsights: Boolean(feedCaps.canViewInsights)
        };
    }

    function getVisibleWindowRange() {
        const cursor = state.cursorDate;
        if (state.viewMode === 'week') {
            const start = startOfWeek(cursor);
            const end = addDays(start, 6);
            return { start: formatDateYmd(start), end: formatDateYmd(end) };
        }
        // Month & Agenda cover the full visible calendar grid (including leading/trailing week days)
        const firstOfMonth = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
        const lastOfMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
        const gridStart = addDays(firstOfMonth, -firstOfMonth.getDay());
        const gridEnd = addDays(lastOfMonth, 6 - lastOfMonth.getDay());
        return { start: formatDateYmd(gridStart), end: formatDateYmd(gridEnd) };
    }

    function mergeLinkedEventAndBookingItems(items) {
        if (!Array.isArray(items)) return [];

        const bookingByEventId = new Map();
        const bookingById = new Map();
        const eventById = new Map();

        items.forEach(item => {
            if (!item) return;
            const eId = item.linkedEventId ? Number(item.linkedEventId) : 0;
            const bId = item.linkedBookingId
                ? Number(item.linkedBookingId)
                : (item.meta && item.meta.bookingId ? Number(item.meta.bookingId) : 0);

            if (item.sourceType === 'booking') {
                if (eId && !bookingByEventId.has(eId)) bookingByEventId.set(eId, item);
                if (bId && !bookingById.has(bId)) bookingById.set(bId, item);
            } else if (item.sourceType === 'event') {
                if (eId && !eventById.has(eId)) eventById.set(eId, item);
            }
        });

        const emittedBookingIds = new Set();
        const emittedEventIds = new Set();
        const emittedCanonicalKeys = new Set();
        const result = [];

        function pushUnique(entry, canonicalKey) {
            if (canonicalKey && emittedCanonicalKeys.has(canonicalKey)) return;
            if (canonicalKey) emittedCanonicalKeys.add(canonicalKey);
            result.push(entry);
        }

        function buildMergedItem(eventItem, bookingItem) {
            const eId = Number(
                (eventItem && eventItem.linkedEventId) ||
                (bookingItem && bookingItem.linkedEventId) ||
                0
            ) || null;
            const bId = Number(
                (bookingItem && (bookingItem.linkedBookingId || (bookingItem.meta && bookingItem.meta.bookingId))) ||
                (eventItem && eventItem.linkedBookingId) ||
                0
            ) || null;
            return {
                ...bookingItem,
                id: `merged-event-${eId || 0}-booking-${bId || 0}`,
                title: bookingItem.title || (eventItem && eventItem.title) || 'Community Event',
                linkedEventId: eId,
                linkedBookingId: bId,
                location: bookingItem.location || (eventItem && eventItem.location) || bookingItem.spaceName || null,
                siteId: (eventItem && eventItem.siteId != null) ? eventItem.siteId : (bookingItem.siteId || null),
                siteName: (eventItem && eventItem.siteName) || bookingItem.siteName || null,
                siteArea: (eventItem && eventItem.siteArea) || bookingItem.siteArea || null,
                siteOther: (eventItem && eventItem.siteOther) || bookingItem.siteOther || null,
                meta: {
                    ...((eventItem && eventItem.meta) || {}),
                    ...((bookingItem && bookingItem.meta) || {}),
                    mergedLinkedEvent: true
                }
            };
        }

        items.forEach(item => {
            if (!item) return;
            const eId = item.linkedEventId ? Number(item.linkedEventId) : 0;
            const bId = item.linkedBookingId
                ? Number(item.linkedBookingId)
                : (item.meta && item.meta.bookingId ? Number(item.meta.bookingId) : 0);

            if (item.sourceType === 'booking') {
                if (bId && emittedBookingIds.has(bId)) return;
                const matchedEvent = eId ? (eventById.get(eId) || null) : null;
                if (bId) emittedBookingIds.add(bId);
                if (eId) emittedEventIds.add(eId);
                if (matchedEvent) {
                    pushUnique(buildMergedItem(matchedEvent, item), `merged-${eId}-${bId}`);
                } else {
                    pushUnique(item, bId ? `booking-${bId}` : item.id);
                }
                return;
            }

            if (item.sourceType === 'event') {
                if (eId && emittedEventIds.has(eId)) return;
                const matchedBooking = (eId && bookingByEventId.get(eId)) ||
                    (bId && bookingById.get(bId)) ||
                    null;

                if (matchedBooking) {
                    const mbId = Number(matchedBooking.linkedBookingId || (matchedBooking.meta && matchedBooking.meta.bookingId) || 0);
                    if ((mbId && emittedBookingIds.has(mbId)) || (eId && emittedEventIds.has(eId))) return;
                    if (mbId) emittedBookingIds.add(mbId);
                    if (eId) emittedEventIds.add(eId);
                    pushUnique(buildMergedItem(item, matchedBooking), `merged-${eId}-${mbId}`);
                    return;
                }
                if (eId) emittedEventIds.add(eId);
                pushUnique(item, eId ? `event-${eId}` : item.id);
                return;
            }

            // In All view, suppress duplicate preregistered card when the event/booking is already visible
            if (item.sourceType === 'preregistered' && eId && (eventById.has(eId) || bookingByEventId.has(eId) || emittedEventIds.has(eId))) {
                return;
            }

            pushUnique(item, item.id);
        });

        return result;
    }

    function dedupeItemsById(items) {
        const seen = new Set();
        const out = [];
        items.forEach(item => {
            if (!item) return;
            const key = String(item.id || `${item.sourceType}-${item.linkedBookingId || ''}-${item.linkedEventId || ''}-${item.startAt || ''}`);
            if (seen.has(key)) return;
            seen.add(key);
            out.push(item);
        });
        return out;
    }

    function getAvailableCalendarSites() {
        const feedSites = (state.feedData && Array.isArray(state.feedData.sites)) ? state.feedData.sites : [];
        if (feedSites.length > 0) return feedSites;
        if (window.FogSites && typeof window.FogSites.getActiveSites === 'function') {
            return window.FogSites.getActiveSites();
        }
        return [];
    }

    function matchesCalendarSiteFilter(item, siteFilter) {
        if (!siteFilter || siteFilter === 'all') return true;
        if (!item) return false;
        // Preserve Rose-Pink Birthdays and all non-event layers (milestones, blockouts, unlinked bookings, etc.)
        const isEventLayerItem = item.sourceType === 'event' || Boolean(item.meta && item.meta.mergedLinkedEvent);
        if (!isEventLayerItem) return true;
        const itemSiteId = item.siteId != null
            ? Number(item.siteId)
            : (item.meta && item.meta.siteId != null ? Number(item.meta.siteId) : null);
        if (siteFilter === 'other') {
            return !itemSiteId;
        }
        const targetId = Number(siteFilter);
        if (!Number.isSafeInteger(targetId) || targetId <= 0) return true;
        return itemSiteId === targetId;
    }

    function getFilteredItems() {
        const items = (state.feedData && Array.isArray(state.feedData.items)) ? state.feedData.items : [];
        const activeSite = state.siteFilter || 'all';
        let base;
        switch (state.activeFilter) {
            case 'events':
                base = dedupeItemsById(items.filter(i => i.sourceType === 'event'));
                break;
            case 'bookings':
                base = dedupeItemsById(items.filter(i => i.sourceType === 'booking' || i.sourceType === 'blackout'));
                break;
            case 'my_schedule':
                base = dedupeItemsById(items.filter(i => i.sourceType === 'serving' || i.sourceType === 'personal_blockout' || i.sourceType === 'preregistered'));
                break;
            case 'milestones':
                base = dedupeItemsById(items.filter(i => i.sourceType === 'milestone'));
                break;
            case 'birthdays':
                base = dedupeItemsById(items.filter(i => i.sourceType === 'birthday' || i.layer === 'birthdays'));
                break;
            case 'pending':
                base = dedupeItemsById(items.filter(i => i.sourceType === 'booking' && i.status === 'pending'));
                break;
            case 'all':
            default: {
                const visible = state.showBirthdays === false
                    ? items.filter(i => i.sourceType !== 'birthday' && i.layer !== 'birthdays')
                    : items;
                base = dedupeItemsById(mergeLinkedEventAndBookingItems(visible));
                break;
            }
        }
        if (activeSite === 'all') return base;
        return base.filter(item => matchesCalendarSiteFilter(item, activeSite));
    }

    function getToolbarTitle() {
        const c = state.cursorDate;
        if (state.viewMode === 'week') {
            const ws = startOfWeek(c);
            const we = addDays(ws, 6);
            if (ws.getMonth() === we.getMonth()) {
                return `${SHORT_MONTH_NAMES[ws.getMonth()]} ${ws.getDate()} – ${we.getDate()}, ${ws.getFullYear()}`;
            }
            if (ws.getFullYear() === we.getFullYear()) {
                return `${SHORT_MONTH_NAMES[ws.getMonth()]} ${ws.getDate()} – ${SHORT_MONTH_NAMES[we.getMonth()]} ${we.getDate()}, ${ws.getFullYear()}`;
            }
            return `${SHORT_MONTH_NAMES[ws.getMonth()]} ${ws.getDate()}, ${ws.getFullYear()} – ${SHORT_MONTH_NAMES[we.getMonth()]} ${we.getDate()}, ${we.getFullYear()}`;
        }
        return `${MONTH_NAMES[c.getMonth()]} ${c.getFullYear()}`;
    }

    async function ensureMetaLoaded() {
        const caps = getCapabilities();
        if (!caps.canAccessBookings || state.metaData) return state.metaData;
        if (metaLoadingPromise) return metaLoadingPromise;

        metaLoadingPromise = fetch('/api/bookings/meta', { credentials: 'same-origin' })
            .then(async res => {
                if (!res.ok) return null;
                const data = await res.json();
                state.metaData = data;
                return data;
            })
            .catch(() => null)
            .finally(() => { metaLoadingPromise = null; });

        return metaLoadingPromise;
    }

    async function fetchFeed() {
        const seq = ++activeFetchSeq;
        state.loading = true;
        state.error = null;
        render();

        const range = getVisibleWindowRange();
        const url = `/api/calendar/feed?start=${encodeURIComponent(range.start)}&end=${encodeURIComponent(range.end)}`;

        try {
            const res = await fetch(url, { credentials: 'same-origin' });
            const data = await res.json().catch(() => null);
            if (seq !== activeFetchSeq) return;

            if (!res.ok) {
                state.error = (data && data.error) ? data.error : 'Unable to load calendar feed.';
                state.loading = false;
                render();
                return;
            }

            state.feedData = data;
            state.loading = false;
            state.error = null;

            const caps = getCapabilities();
            if (!caps.canAccessBookings && state.activeFilter === 'bookings') state.activeFilter = 'all';
            if (!caps.canApproveBookings && state.activeFilter === 'pending') state.activeFilter = 'all';

            render();

            if (caps.canAccessBookings && !state.metaData) {
                ensureMetaLoaded();
            }
        } catch (err) {
            if (seq !== activeFetchSeq) return;
            state.loading = false;
            state.error = 'Unable to connect to the calendar server. Please try again.';
            render();
        }
    }

    /* ---------- Rendering Helpers ---------- */

    function renderToolbarHtml(caps) {
        const title = escapeHtml(getToolbarTitle());
        const showIecBtn = caps.canAccessBookings || caps.canApproveBookings;
        const showBookBtn = caps.canRequestBookings || caps.canApproveBookings;

        return `
            <div class="fog-cal-toolbar">
                <div class="fog-cal-toolbar-left">
                    <div class="fog-cal-nav-group">
                        <button type="button" class="fog-cal-icon-btn" data-action="nav-prev" aria-label="Previous period">&lsaquo;</button>
                        <button type="button" class="fog-cal-icon-btn" data-action="nav-next" aria-label="Next period">&rsaquo;</button>
                    </div>
                    <button type="button" class="fog-cal-today-btn" data-action="nav-today">Today</button>
                    <h3 class="fog-cal-title">${title}</h3>
                </div>
                <div class="fog-cal-toolbar-right">
                    <div class="fog-cal-segmented" role="tablist" aria-label="Calendar View">
                        <button type="button" role="tab" aria-selected="${state.viewMode === 'month'}" class="fog-cal-seg-btn ${state.viewMode === 'month' ? 'is-active' : ''}" data-action="set-view" data-view="month">Month</button>
                        <button type="button" role="tab" aria-selected="${state.viewMode === 'week'}" class="fog-cal-seg-btn ${state.viewMode === 'week' ? 'is-active' : ''}" data-action="set-view" data-view="week">Week</button>
                        <button type="button" role="tab" aria-selected="${state.viewMode === 'agenda'}" class="fog-cal-seg-btn ${state.viewMode === 'agenda' ? 'is-active' : ''}" data-action="set-view" data-view="agenda">Agenda</button>
                    </div>
                    <button type="button" class="fog-cal-action-btn" data-action="open-subscribe">📅 Subscribe</button>
                    ${showIecBtn ? '<button type="button" class="fog-cal-action-btn fog-cal-action-btn--accent" data-action="open-iec-workspace">🏢 FOG Center</button>' : ''}
                    ${showBookBtn ? '<button type="button" class="fog-cal-action-btn fog-cal-action-btn--primary" data-action="open-booking-modal">➕ Book FOG Center</button>' : ''}
                </div>
            </div>
        `;
    }

    function getCalendarFilterLabel(filterId) {
        switch (filterId) {
            case 'events': return 'Events';
            case 'bookings': return 'FOG Center';
            case 'my_schedule': return 'My Schedule';
            case 'milestones': return 'Milestones';
            case 'birthdays': return 'Birthdays';
            case 'pending': return 'Pending';
            default: return 'All';
        }
    }

    function getCalendarSiteLabel(siteFilter, sitesList) {
        const key = String(siteFilter || 'all');
        if (!key || key === 'all') return '';
        if (key === 'other') return 'Other / Custom';
        const sites = Array.isArray(sitesList) ? sitesList : [];
        const match = sites.find(s => s && String(s.id) === key);
        if (match && match.name) return match.name;
        return 'Site';
    }

    function renderFiltersHtml(caps) {
        const pendingCount = (state.feedData && Number(state.feedData.pendingApprovalCount)) || 0;
        const chips = [
            { id: 'all', label: 'All' },
            { id: 'events', label: 'Events' }
        ];
        if (caps.canAccessBookings) {
            chips.push({ id: 'bookings', label: 'FOG Center' });
        }
        chips.push({ id: 'my_schedule', label: 'My Schedule' });
        chips.push({ id: 'milestones', label: 'Milestones' });

        let layerChipsHtml = '';
        chips.forEach(ch => {
            const active = state.activeFilter === ch.id ? 'is-active' : '';
            const safeId = escapeHtml(ch.id);
            layerChipsHtml += `<button type="button" class="fog-cal-chip ${active}" data-action="set-filter" data-filter="${safeId}" data-cal-filter="${safeId}" aria-pressed="${active ? 'true' : 'false'}">${escapeHtml(ch.label)}</button>`;
        });

        const birthdaysActive = state.activeFilter === 'birthdays';
        const birthdaysEnabledInAll = state.activeFilter === 'all' && state.showBirthdays !== false;
        layerChipsHtml += `<button type="button" class="fog-cal-chip fog-cal-chip--birthdays ${birthdaysActive ? 'is-active' : (birthdaysEnabledInAll ? 'is-layer-on' : '')}" data-action="set-filter" data-filter="birthdays" data-cal-filter="birthdays" aria-pressed="${birthdaysActive ? 'true' : 'false'}"><span class="fog-cal-dot fog-cal-dot--birthday" aria-hidden="true"></span>Birthdays</button>`;

        if (caps.canApproveBookings) {
            const active = state.activeFilter === 'pending' ? 'is-active' : '';
            layerChipsHtml += `<button type="button" class="fog-cal-chip fog-cal-chip--pending ${active}" data-action="set-filter" data-filter="pending" data-cal-filter="pending" aria-pressed="${active ? 'true' : 'false'}">Pending <span class="fog-cal-chip-badge">${escapeHtml(pendingCount)}</span></button>`;
        }

        const sites = getAvailableCalendarSites();
        const currentSite = String(state.siteFilter || 'all');
        const siteOptionsHtml = [
            `<option value="all"${currentSite === 'all' ? ' selected' : ''}>📍 All Sites</option>`,
            ...sites.map(site => {
                const sid = String(site.id);
                const label = site.area ? `${site.name} · ${site.area}` : site.name;
                return `<option value="${escapeHtml(sid)}"${currentSite === sid ? ' selected' : ''}>📍 ${escapeHtml(label)}</option>`;
            }),
            `<option value="other"${currentSite === 'other' ? ' selected' : ''}>📍 Other / Custom</option>`
        ].join('');

        const activeParts = [];
        if (state.activeFilter && state.activeFilter !== 'all') {
            activeParts.push(getCalendarFilterLabel(state.activeFilter));
        }
        if (currentSite !== 'all') {
            const siteLabel = getCalendarSiteLabel(currentSite, sites);
            if (siteLabel) activeParts.push(siteLabel);
        }
        const hasActiveFilters = activeParts.length > 0;
        const canReset = hasActiveFilters || state.showBirthdays === false;
        const summaryText = activeParts.join(' · ');
        const isOpen = Boolean(state.filtersOpen);

        return `
            <div class="fog-cal-filters-wrap">
                <div class="fog-cal-filters-bar">
                    <button
                        type="button"
                        class="fog-cal-filters-toggle${isOpen ? ' is-open' : ''}${hasActiveFilters ? ' has-active' : ''}"
                        data-action="toggle-filters"
                        data-cal-filters-toggle="1"
                        aria-expanded="${isOpen ? 'true' : 'false'}"
                        aria-controls="fogCalFilterPanel"
                    >
                        <span class="fog-cal-filters-toggle__label">🎛️ Filters</span>
                        ${hasActiveFilters ? `<span class="fog-cal-filters-summary">· ${escapeHtml(summaryText)}</span>` : ''}
                        <span class="fog-cal-filters-chevron" aria-hidden="true">▾</span>
                    </button>
                    ${hasActiveFilters ? '<button type="button" class="fog-cal-filters-clear" data-action="clear-filters" data-cal-filters-clear="1" aria-label="Clear calendar filters">Clear</button>' : ''}
                </div>
                <div
                    id="fogCalFilterPanel"
                    class="fog-cal-filter-panel${isOpen ? ' is-open' : ''}"
                    role="region"
                    aria-label="Calendar Filters"
                    ${isOpen ? '' : 'hidden'}
                >
                    <div class="fog-cal-filter-section">
                        <div class="fog-cal-filter-section-label">Show Layer</div>
                        <div class="fog-cal-filters" role="group" aria-label="Calendar Layer Filters">
                            ${layerChipsHtml}
                        </div>
                    </div>
                    <div class="fog-cal-filter-section">
                        <label class="fog-cal-filter-section-label" for="fogCalSiteFilterSelect">Site / Location</label>
                        <div class="fog-cal-site-filter-wrap">
                            <select id="fogCalSiteFilterSelect" class="fog-cal-site-select${currentSite !== 'all' ? ' is-filtered' : ''}" data-cal-site-filter="1" aria-label="Filter calendar events by site">${siteOptionsHtml}</select>
                        </div>
                    </div>
                    <div class="fog-cal-filter-footer">
                        <button type="button" class="fog-cal-filter-reset-btn" data-action="clear-filters" data-cal-filters-reset="1"${canReset ? '' : ' disabled'}>Reset Filters</button>
                        <button type="button" class="fog-cal-filter-done-btn" data-action="close-filters" data-cal-filters-done="1">Done</button>
                    </div>
                </div>
            </div>
        `;
    }

    function renderLegendHtml(caps) {
        const birthdaysOn = state.showBirthdays !== false;
        return `
            <div class="fog-cal-legend" aria-label="Color Legend">
                <span class="fog-cal-legend-item"><span class="fog-cal-dot fog-cal-dot--event"></span>Event</span>
                ${caps.canAccessBookings ? '<span class="fog-cal-legend-item"><span class="fog-cal-dot fog-cal-dot--booking-approved"></span>Approved FOG Center</span>' : ''}
                ${caps.canAccessBookings ? '<span class="fog-cal-legend-item"><span class="fog-cal-dot fog-cal-dot--booking-pending"></span>Pending</span>' : ''}
                ${caps.canAccessBookings ? '<span class="fog-cal-legend-item"><span class="fog-cal-dot fog-cal-dot--blackout"></span>Blackout</span>' : ''}
                <span class="fog-cal-legend-item"><span class="fog-cal-dot fog-cal-dot--preregistered"></span>Pre-Registered</span>
                <span class="fog-cal-legend-item"><span class="fog-cal-dot fog-cal-dot--serving"></span>Serving / Milestone</span>
                <span class="fog-cal-legend-item"><span class="fog-cal-dot fog-cal-dot--personal-blockout"></span>Personal Blockout</span>
                <button type="button" class="fog-cal-legend-item fog-cal-legend-toggle ${birthdaysOn ? 'is-on' : 'is-off'}" data-action="toggle-birthdays" aria-pressed="${birthdaysOn ? 'true' : 'false'}" title="${birthdaysOn ? 'Hide Birthdays layer' : 'Show Birthdays layer'}"><span class="fog-cal-dot fog-cal-dot--birthday"></span>Birthday</button>
            </div>
        `;
    }

    function renderItemCardHtml(item, caps) {
        const colorKey = normalizeColorKey(item);
        const statusLabel = getStatusLabel(item);
        if (colorKey === 'birthday') {
            const memberName = item.member_name || (item.title ? String(item.title).replace(/'s Birthday$/i, '') : 'Community Member');
            const displayTitle = item.title || `${memberName}'s Birthday`;
            const itemDate = extractDatePart(item.date || item.startAt);
            const isBirthdayToday = Boolean(itemDate && itemDate === getManilaNowParts().ymd);
            const youthIdNum = Number(item.youth_id || (item.meta && item.meta.youthId) || 0);
            const canOpenBlessing = isBirthdayToday &&
                typeof window.BirthdayBlessingsUI === 'object' &&
                window.BirthdayBlessingsUI !== null &&
                typeof window.BirthdayBlessingsUI.open === 'function';
            const birthdayActionsHtml = canOpenBlessing
                ? `<div class="fog-cal-item-actions"><button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm fog-cal-action-btn--birthday" data-action="open-birthday-blessing" data-youth-id="${escapeHtml(youthIdNum)}">🎉 Send Blessing</button></div>`
                : '';

            return `
                <article class="fog-cal-item-card fog-cal-item-card--birthday">
                    <div class="fog-cal-item-top">
                        <h4 class="fog-cal-item-title">🎂 ${escapeHtml(displayTitle)}</h4>
                        <span class="fog-cal-status-pill fog-cal-status-pill--birthday">${escapeHtml(statusLabel)}</span>
                    </div>
                    <div class="fog-cal-item-meta">
                        <span>🎉 All Day · Community Birthday</span>
                    </div>
                    ${birthdayActionsHtml}
                </article>
            `;
        }
        const timeRange = formatTimeRange(item);
        const locationText = item.location || item.spaceName || '';
        const resources = Array.isArray(item.resources) ? item.resources : [];
        const notesText = (item.meta && (item.meta.purpose || item.meta.reason || item.meta.notes || item.meta.reviewNotes)) || '';
        const linkedEventId = item.linkedEventId ? Number(item.linkedEventId) : null;
        const bookingId = item.linkedBookingId ? Number(item.linkedBookingId) : (item.meta && item.meta.bookingId ? Number(item.meta.bookingId) : null);

        const actions = [];
        const preregIds = (state.feedData && Array.isArray(state.feedData.myPreregisteredEventIds))
            ? state.feedData.myPreregisteredEventIds.map(Number)
            : [];
        const canManageEventDetails = typeof window.hasPerm === 'function' && (
            window.hasPerm('access_events') ||
            window.hasPerm('access_checkin') ||
            window.hasPerm('edit_entries')
        );
        if (linkedEventId) {
            const isPreregistered = preregIds.includes(linkedEventId) || item.sourceType === 'preregistered';
            actions.push(`<button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm ${isPreregistered ? 'fog-cal-action-btn--accent' : 'fog-cal-action-btn--primary'}" data-action="self-preregister" data-event-id="${escapeHtml(linkedEventId)}" data-event-title="${escapeHtml(item.title || 'Community Event')}">${isPreregistered ? '✅ Pre-Registered' : '✨ Pre-Register'}</button>`);
            if (canManageEventDetails) {
                actions.push(`<button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm" data-action="open-event" data-event-id="${escapeHtml(linkedEventId)}">⚙️ Details</button>`);
            }
        }
        if (item.sourceType === 'booking' && bookingId) {
            if (caps.canApproveBookings && item.status === 'pending') {
                actions.push(`<button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm fog-cal-action-btn--accent" data-action="review-booking" data-booking-id="${escapeHtml(bookingId)}" data-decision="approved">Approve</button>`);
                actions.push(`<button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm fog-cal-action-btn--danger" data-action="review-booking" data-booking-id="${escapeHtml(bookingId)}" data-decision="rejected">Decline</button>`);
            }
            if ((item.status === 'pending' || item.status === 'approved') && (caps.canApproveBookings || caps.canRequestBookings)) {
                actions.push(`<button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm" data-action="cancel-booking" data-booking-id="${escapeHtml(bookingId)}">Cancel</button>`);
            }
        }

        let badgesHtml = '';
        const siteLabel = item.siteName
            ? (item.siteArea ? `${item.siteName} · ${item.siteArea}` : item.siteName)
            : (item.siteOther || '');
        if (siteLabel || item.ministryName || resources.length > 0) {
            const parts = [];
            if (siteLabel) {
                parts.push(`<span class="fog-cal-mini-chip fog-cal-mini-chip--site">📍 ${escapeHtml(siteLabel)}</span>`);
            }
            if (item.ministryName) {
                parts.push(`<span class="fog-cal-mini-chip fog-cal-mini-chip--ministry">🏛️ ${escapeHtml(item.ministryName)}</span>`);
            }
            resources.forEach(res => {
                const qty = Number(res.quantity) > 1 ? ` ×${Number(res.quantity)}` : '';
                parts.push(`<span class="fog-cal-mini-chip">🎛️ ${escapeHtml(res.name || res.slug || 'Resource')}${escapeHtml(qty)}</span>`);
            });
            badgesHtml = `<div class="fog-cal-badges-row">${parts.join('')}</div>`;
        }

        return `
            <article class="fog-cal-item-card fog-cal-item-card--${escapeHtml(colorKey)}">
                <div class="fog-cal-item-top">
                    <h4 class="fog-cal-item-title">${escapeHtml(item.title || 'Untitled')}</h4>
                    <span class="fog-cal-status-pill fog-cal-status-pill--${escapeHtml(colorKey)}">${escapeHtml(statusLabel)}</span>
                </div>
                <div class="fog-cal-item-meta">
                    <span>🕒 ${escapeHtml(timeRange)}</span>
                    ${locationText ? `<span>📍 ${escapeHtml(locationText)}</span>` : ''}
                    ${item.picName ? `<span>👤 PIC: ${escapeHtml(item.picName)}</span>` : ''}
                </div>
                ${badgesHtml}
                ${notesText ? `<p class="fog-cal-item-notes">${escapeHtml(notesText)}</p>` : ''}
                ${actions.length > 0 ? `<div class="fog-cal-item-actions">${actions.join('')}</div>` : ''}
            </article>
        `;
    }

    function renderMonthViewHtml(filteredItems, caps) {
        const todayYmd = getManilaNowParts().ymd;
        const cursor = state.cursorDate;
        const targetMonth = cursor.getMonth();
        const firstOfMonth = new Date(cursor.getFullYear(), targetMonth, 1);
        const lastOfMonth = new Date(cursor.getFullYear(), targetMonth + 1, 0);
        const gridStart = addDays(firstOfMonth, -firstOfMonth.getDay());
        const gridEnd = addDays(lastOfMonth, 6 - lastOfMonth.getDay());

        let weekdayHtml = '';
        WEEKDAY_SHORT.forEach(w => {
            weekdayHtml += `<div class="fog-cal-weekday">${escapeHtml(w)}</div>`;
        });

        let cellsHtml = '';
        for (let d = new Date(gridStart); d <= gridEnd; d = addDays(d, 1)) {
            const ymd = formatDateYmd(d);
            const isOutside = d.getMonth() !== targetMonth;
            const isToday = ymd === todayYmd;
            const isSelected = ymd === state.selectedDate;
            const dayItems = filteredItems.filter(item => itemCoversDate(item, ymd));

            const distinctTokens = [];
            let hasBirthday = false;
            for (let i = 0; i < dayItems.length; i += 1) {
                const tok = normalizeColorKey(dayItems[i]);
                if (tok === 'birthday') {
                    hasBirthday = true;
                    continue;
                }
                if (!distinctTokens.includes(tok)) {
                    distinctTokens.push(tok);
                }
            }
            const dotTokens = distinctTokens.slice(0, 3);
            if (hasBirthday) {
                if (dotTokens.length >= 3) {
                    dotTokens[2] = 'birthday';
                } else {
                    dotTokens.push('birthday');
                }
            }
            const extraCount = dayItems.length > 3 ? dayItems.length - 3 : 0;

            const dotsHtml = dotTokens.map(tok => `<span class="fog-cal-dot fog-cal-dot--${escapeHtml(tok)}"></span>`).join('') +
                (extraCount > 0 ? `<span class="fog-cal-day-overflow">+${escapeHtml(extraCount)}</span>` : '');

            const classes = [
                'fog-cal-day-cell',
                isOutside ? 'is-outside' : '',
                isToday ? 'is-today' : '',
                isSelected ? 'is-selected' : ''
            ].filter(Boolean).join(' ');

            cellsHtml += `
                <button type="button" class="${classes}" data-action="select-date" data-date="${escapeHtml(ymd)}" aria-label="${escapeHtml(formatLongDate(ymd))}">
                    <span class="fog-cal-day-num">${escapeHtml(d.getDate())}</span>
                    <span class="fog-cal-day-dots">${dotsHtml}</span>
                </button>
            `;
        }

        const selectedItems = filteredItems.filter(item => itemCoversDate(item, state.selectedDate));
        const canBook = caps.canRequestBookings || caps.canApproveBookings;

        let panelBodyHtml = '';
        if (selectedItems.length === 0) {
            panelBodyHtml = `
                <div class="fog-cal-empty-day">
                    <p>No scheduled items for this day.</p>
                    ${canBook ? `<button type="button" class="fog-cal-action-btn fog-cal-action-btn--primary fog-cal-action-btn--sm" data-action="open-booking-modal" data-date="${escapeHtml(state.selectedDate)}">➕ Request This Date</button>` : ''}
                </div>
            `;
        } else {
            panelBodyHtml = selectedItems.map(item => renderItemCardHtml(item, caps)).join('');
        }

        return `
            <div class="fog-cal-split">
                <section class="fog-cal-month-card" aria-label="Monthly Calendar Grid">
                    <div class="fog-cal-weekdays">${weekdayHtml}</div>
                    <div class="fog-cal-month-grid">${cellsHtml}</div>
                </section>
                <aside class="fog-cal-day-panel" aria-label="Selected Day Schedule">
                    <div class="fog-cal-day-panel-header">
                        <div>
                            <h4 class="fog-cal-day-panel-title">${escapeHtml(formatLongDate(state.selectedDate))}</h4>
                            <p class="fog-cal-day-panel-sub">${escapeHtml(selectedItems.length)} ${selectedItems.length === 1 ? 'item' : 'items'}</p>
                        </div>
                        ${canBook ? `<button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm" data-action="open-booking-modal" data-date="${escapeHtml(state.selectedDate)}">➕ Request This Date</button>` : ''}
                    </div>
                    <div class="fog-cal-day-panel-body">
                        ${panelBodyHtml}
                    </div>
                </aside>
            </div>
        `;
    }

    function renderWeekViewHtml(filteredItems) {
        const nowManila = getManilaNowParts();
        const weekStart = startOfWeek(state.cursorDate);
        const weekDays = [];
        for (let i = 0; i < 7; i += 1) {
            const d = addDays(weekStart, i);
            weekDays.push({ date: d, ymd: formatDateYmd(d) });
        }

        let headerHtml = '<div class="fog-cal-week-corner">PHT</div>';
        weekDays.forEach(wd => {
            const isToday = wd.ymd === nowManila.ymd;
            const isSelected = wd.ymd === state.selectedDate;
            headerHtml += `
                <button type="button" class="fog-cal-week-day-btn ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}" data-action="select-date" data-date="${escapeHtml(wd.ymd)}">
                    <span class="fog-cal-week-day-name">${escapeHtml(WEEKDAY_SHORT[wd.date.getDay()])}</span>
                    <span class="fog-cal-week-day-num">${escapeHtml(wd.date.getDate())}</span>
                </button>
            `;
        });

        let allDayHtml = '<div class="fog-cal-week-allday-label">All Day</div>';
        weekDays.forEach(wd => {
            const dayAllDay = filteredItems.filter(item => itemCoversDate(item, wd.ymd) && (item.allDay || !extractTimePart(item.startAt)));
            const pills = dayAllDay.map(item => {
                const colorKey = normalizeColorKey(item);
                const eventIdAttr = item.linkedEventId ? `data-event-id="${escapeHtml(item.linkedEventId)}"` : '';
                const actionAttr = item.linkedEventId ? 'data-action="open-event"' : `data-action="select-date" data-date="${escapeHtml(wd.ymd)}"`;
                const pillLabel = colorKey === 'birthday' ? `🎂 ${item.title}` : item.title;
                return `<button type="button" class="fog-cal-week-pill fog-cal-week-pill--${escapeHtml(colorKey)}" ${actionAttr} ${eventIdAttr} title="${escapeHtml(item.title)}">${escapeHtml(pillLabel)}</button>`;
            }).join('');
            allDayHtml += `<div class="fog-cal-week-allday-cell">${pills}</div>`;
        });

        let timeLabelsHtml = '';
        for (let h = WEEK_START_HOUR; h < WEEK_END_HOUR; h += 1) {
            const period = h >= 12 ? 'PM' : 'AM';
            const h12 = h % 12 === 0 ? 12 : h % 12;
            timeLabelsHtml += `<div class="fog-cal-week-time-slot">${escapeHtml(h12)} ${escapeHtml(period)}</div>`;
        }

        const totalMinutes = (WEEK_END_HOUR - WEEK_START_HOUR) * 60;
        const nowMinutes = (nowManila.hour - WEEK_START_HOUR) * 60 + nowManila.minute;
        const showNowLine = nowMinutes >= 0 && nowMinutes <= totalMinutes;
        const nowTopPx = Math.round((nowMinutes / 60) * HOUR_HEIGHT_PX);

        let colsHtml = '';
        weekDays.forEach(wd => {
            const isToday = wd.ymd === nowManila.ymd;
            const timedItems = filteredItems.filter(item => itemCoversDate(item, wd.ymd) && !item.allDay && Boolean(extractTimePart(item.startAt)));

            let blocksHtml = '';
            if (isToday && showNowLine) {
                blocksHtml += `<div class="fog-cal-now-line" style="top:${escapeHtml(nowTopPx)}px;" title="Current Manila Time"></div>`;
            }

            timedItems.forEach(item => {
                const startTime = extractTimePart(item.startAt);
                const endTime = extractTimePart(item.endAt) || startTime;
                const sParts = startTime.split(':').map(Number);
                const eParts = endTime.split(':').map(Number);
                let startMin = (sParts[0] - WEEK_START_HOUR) * 60 + (sParts[1] || 0);
                let endMin = (eParts[0] - WEEK_START_HOUR) * 60 + (eParts[1] || 0);
                if (endMin <= startMin) endMin = startMin + 60;

                const clampedStart = Math.max(0, Math.min(totalMinutes - 30, startMin));
                const clampedEnd = Math.max(clampedStart + 30, Math.min(totalMinutes, endMin));
                const topPx = Math.round((clampedStart / 60) * HOUR_HEIGHT_PX);
                const heightPx = Math.max(24, Math.round(((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT_PX) - 2);
                const colorKey = normalizeColorKey(item);
                const actionAttr = item.linkedEventId
                    ? `data-action="open-event" data-event-id="${escapeHtml(item.linkedEventId)}"`
                    : `data-action="select-date-month" data-date="${escapeHtml(wd.ymd)}"`;

                blocksHtml += `
                    <button type="button" class="fog-cal-week-block fog-cal-week-block--${escapeHtml(colorKey)}" style="top:${escapeHtml(topPx)}px; height:${escapeHtml(heightPx)}px;" ${actionAttr} title="${escapeHtml(item.title)} (${escapeHtml(formatTimeRange(item))})">
                        <span class="fog-cal-week-block-title">${escapeHtml(item.title)}</span>
                        <span class="fog-cal-week-block-time">${escapeHtml(formatTimeRange(item))}</span>
                    </button>
                `;
            });

            colsHtml += `<div class="fog-cal-week-col ${isToday ? 'is-today' : ''}">${blocksHtml}</div>`;
        });

        return `
            <section class="fog-cal-week-wrap" aria-label="Weekly Hourly Calendar">
                <div class="fog-cal-week-scroll">
                    <div class="fog-cal-week-inner">
                        <div class="fog-cal-week-header">${headerHtml}</div>
                        <div class="fog-cal-week-allday">${allDayHtml}</div>
                        <div class="fog-cal-week-grid">
                            <div class="fog-cal-week-times">${timeLabelsHtml}</div>
                            ${colsHtml}
                        </div>
                    </div>
                </div>
            </section>
        `;
    }

    function renderAgendaViewHtml(filteredItems, caps) {
        const todayYmd = getManilaNowParts().ymd;
        const grouped = new Map();

        filteredItems.forEach(item => {
            const key = extractDatePart(item.startAt);
            if (!key) return;
            if (!grouped.has(key)) grouped.set(key, []);
            grouped.get(key).push(item);
        });

        const sortedDates = Array.from(grouped.keys()).sort();
        if (sortedDates.length === 0) {
            return `<div class="fog-cal-loading">No scheduled items found in this period for the selected filter.</div>`;
        }

        let html = '<div class="fog-cal-agenda">';
        sortedDates.forEach(ymd => {
            const dayItems = grouped.get(ymd);
            const isToday = ymd === todayYmd;
            const banners = [];
            const cards = [];

            dayItems.forEach(item => {
                if (item.allDay && (item.sourceType === 'milestone' || item.sourceType === 'blackout' || item.sourceType === 'personal_blockout')) {
                    const colorKey = normalizeColorKey(item);
                    const statusLabel = getStatusLabel(item);
                    banners.push(`
                        <div class="fog-cal-banner fog-cal-banner--${escapeHtml(colorKey)}">
                            <span>${escapeHtml(item.title)}</span>
                            <span class="fog-cal-status-pill fog-cal-status-pill--${escapeHtml(colorKey)}">${escapeHtml(statusLabel)}</span>
                        </div>
                    `);
                } else {
                    cards.push(renderItemCardHtml(item, caps));
                }
            });

            html += `
                <section class="fog-cal-agenda-group">
                    <div class="fog-cal-agenda-date-hdr ${isToday ? 'is-today' : ''}">
                        <span class="fog-cal-agenda-date-label">${isToday ? 'Today · ' : ''}${escapeHtml(formatLongDate(ymd))}</span>
                        <span class="fog-cal-day-panel-sub">${escapeHtml(dayItems.length)} ${dayItems.length === 1 ? 'item' : 'items'}</span>
                    </div>
                    <div class="fog-cal-agenda-items">
                        ${banners.join('')}
                        ${cards.join('')}
                    </div>
                </section>
            `;
        });
        html += '</div>';
        return html;
    }

    function render() {
        if (!mountedContainer) return;
        const caps = getCapabilities();
        const filteredItems = getFilteredItems();

        let bodyHtml = '';
        if (state.loading && !state.feedData) {
            bodyHtml = '<div class="fog-cal-loading">Loading unified calendar…</div>';
        } else if (state.error) {
            bodyHtml = `<div class="fog-cal-error">${escapeHtml(state.error)} <button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm" data-action="retry-feed" style="margin-left:8px;">Retry</button></div>`;
        } else if (state.viewMode === 'week') {
            bodyHtml = renderWeekViewHtml(filteredItems);
        } else if (state.viewMode === 'agenda') {
            bodyHtml = renderAgendaViewHtml(filteredItems, caps);
        } else {
            bodyHtml = renderMonthViewHtml(filteredItems, caps);
        }

        mountedContainer.className = 'fog-cal-root';
        mountedContainer.innerHTML = `
            ${renderToolbarHtml(caps)}
            ${renderFiltersHtml(caps)}
            ${renderLegendHtml(caps)}
            ${bodyHtml}
        `;
    }

    /* ---------- Personal iCal (.ics) Subscribe Modal ---------- */

    function closeActiveModal() {
        const existing = document.getElementById('fogCalDynamicModal');
        if (existing) existing.remove();
    }

    function buildSubscriptionUrl() {
        if (!state.subscriptionData || !state.subscriptionData.feedPath) return '';
        const base = window.location.origin + state.subscriptionData.feedPath;
        if (state.subscriptionScope && state.subscriptionScope !== 'all') {
            return `${base}?scope=${encodeURIComponent(state.subscriptionScope)}`;
        }
        return base;
    }

    function renderSubscribeModalContent(backdrop, copyFeedback) {
        const caps = getCapabilities();
        const scopes = [
            { id: 'all', label: 'All Layers' },
            { id: 'events', label: 'Events Only' }
        ];
        if (caps.canAccessBookings) {
            scopes.push({ id: 'bookings', label: 'FOG Center' });
        }
        scopes.push({ id: 'mine', label: 'My Schedule' });

        const urlValue = buildSubscriptionUrl();
        const rotatedText = state.subscriptionData && state.subscriptionData.rotatedAt
            ? `Last rotated: ${state.subscriptionData.rotatedAt}`
            : 'Personal private feed link';

        const scopeButtonsHtml = scopes.map(s => {
            const active = state.subscriptionScope === s.id ? 'is-active' : '';
            return `<button type="button" class="fog-cal-chip ${active}" data-modal-action="set-scope" data-scope="${escapeHtml(s.id)}">${escapeHtml(s.label)}</button>`;
        }).join('');

        backdrop.innerHTML = `
            <div class="fog-cal-modal-card" role="dialog" aria-modal="true" aria-labelledby="fogCalSubModalTitle">
                <div class="fog-cal-modal-header">
                    <h3 id="fogCalSubModalTitle" class="fog-cal-modal-title">📅 Subscribe to Calendar (.ics)</h3>
                    <button type="button" class="fog-cal-modal-close" data-modal-action="close" aria-label="Close">&times;</button>
                </div>
                <div class="fog-cal-modal-body">
                    <p class="fog-cal-notice">Sync your FOG Community Calendar with Apple Calendar, Google Calendar, or Outlook using your private live feed URL.</p>
                    <div>
                        <label style="display:block; font-size:0.78rem; font-weight:700; margin-bottom:6px; color:var(--fog-cal-text-secondary);">Feed Scope</label>
                        <div class="fog-cal-scope-pills">${scopeButtonsHtml}</div>
                    </div>
                    <div>
                        <label for="fogCalSubUrlInput" style="display:block; font-size:0.78rem; font-weight:700; margin-bottom:6px; color:var(--fog-cal-text-secondary);">Your Private Subscription URL</label>
                        <div class="fog-cal-url-row">
                            <input id="fogCalSubUrlInput" type="text" class="fog-cal-url-input" readonly value="${escapeHtml(urlValue)}">
                            <button type="button" class="fog-cal-action-btn fog-cal-action-btn--primary" data-modal-action="copy-url">${copyFeedback ? '✓ Copied!' : '📋 Copy Link'}</button>
                        </div>
                        <p class="fog-cal-notice" style="margin-top:6px;">${escapeHtml(rotatedText)} · Keep this URL private.</p>
                    </div>
                    <div class="fog-cal-help-box">
                        <h4>How to Subscribe</h4>
                        <ul>
                            <li><strong>Apple Calendar (iPhone / iPad):</strong> Open <em>Calendar</em> &rarr; tap <em>Calendars</em> &rarr; <em>Add Calendar</em> &rarr; <em>Add Subscription Calendar</em> &rarr; paste the link.</li>
                            <li><strong>Apple Calendar (Mac):</strong> File &rarr; <em>New Calendar Subscription…</em> &rarr; paste the link.</li>
                            <li><strong>Google Calendar (Web):</strong> Left sidebar &rarr; <em>Other calendars (+)</em> &rarr; <em>From URL</em> &rarr; paste the link.</li>
                        </ul>
                    </div>
                </div>
                <div class="fog-cal-modal-footer">
                    <button type="button" class="fog-cal-action-btn fog-cal-action-btn--danger" data-modal-action="rotate-token">🔄 Rotate Private Link</button>
                    <button type="button" class="fog-cal-action-btn" data-modal-action="close">Done</button>
                </div>
            </div>
        `;
    }

    async function openSubscribeModal() {
        closeActiveModal();
        const backdrop = document.createElement('div');
        backdrop.id = 'fogCalDynamicModal';
        backdrop.className = 'fog-cal-modal-backdrop';
        backdrop.innerHTML = `
            <div class="fog-cal-modal-card" role="dialog" aria-modal="true" aria-labelledby="fogCalSubModalTitle">
                <div class="fog-cal-modal-header">
                    <h3 id="fogCalSubModalTitle" class="fog-cal-modal-title">📅 Subscribe to Calendar (.ics)</h3>
                    <button type="button" class="fog-cal-modal-close" data-modal-action="close" aria-label="Close">&times;</button>
                </div>
                <div class="fog-cal-modal-body">
                    <div class="fog-cal-loading">Loading your private calendar link…</div>
                </div>
            </div>
        `;
        document.body.appendChild(backdrop);

        backdrop.addEventListener('click', async function (evt) {
            if (evt.target === backdrop) {
                closeActiveModal();
                return;
            }
            const btn = evt.target.closest('[data-modal-action]');
            if (!btn) return;
            const action = btn.getAttribute('data-modal-action');

            if (action === 'close') {
                closeActiveModal();
                return;
            }
            if (action === 'set-scope') {
                state.subscriptionScope = btn.getAttribute('data-scope') || 'all';
                renderSubscribeModalContent(backdrop, false);
                return;
            }
            if (action === 'copy-url') {
                const url = buildSubscriptionUrl();
                if (!url) return;
                try {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        await navigator.clipboard.writeText(url);
                    } else {
                        const input = document.getElementById('fogCalSubUrlInput');
                        if (input) {
                            input.select();
                            document.execCommand('copy');
                        }
                    }
                    renderSubscribeModalContent(backdrop, true);
                    setTimeout(() => {
                        if (document.body.contains(backdrop)) {
                            renderSubscribeModalContent(backdrop, false);
                        }
                    }, 2200);
                } catch (e) {
                    alert('Copy failed. Please select and copy the URL manually.');
                }
                return;
            }
            if (action === 'rotate-token') {
                const confirmed = window.confirm('Rotate your private calendar link? Any devices subscribed to the old URL will stop updating until you re-subscribe with the new link.');
                if (!confirmed) return;
                btn.disabled = true;
                btn.textContent = 'Rotating…';
                try {
                    const res = await fetch('/api/calendar/subscription/rotate', {
                        method: 'POST',
                        credentials: 'same-origin',
                        headers: { 'Content-Type': 'application/json' }
                    });
                    const data = await res.json().catch(() => null);
                    if (!res.ok) {
                        alert((data && data.error) || 'Unable to rotate calendar link.');
                        renderSubscribeModalContent(backdrop, false);
                        return;
                    }
                    state.subscriptionData = data;
                    renderSubscribeModalContent(backdrop, false);
                } catch (e) {
                    alert('Unable to connect to the server to rotate link.');
                    renderSubscribeModalContent(backdrop, false);
                }
            }
        });

        try {
            const res = await fetch('/api/calendar/subscription', { credentials: 'same-origin' });
            const data = await res.json().catch(() => null);
            if (!document.body.contains(backdrop)) return;
            if (!res.ok || !data || !data.feedPath) {
                const msg = (data && data.error) || 'Unable to load calendar subscription link.';
                backdrop.querySelector('.fog-cal-modal-body').innerHTML = `<div class="fog-cal-error">${escapeHtml(msg)}</div>`;
                return;
            }
            state.subscriptionData = data;
            renderSubscribeModalContent(backdrop, false);
        } catch (e) {
            if (!document.body.contains(backdrop)) return;
            backdrop.querySelector('.fog-cal-modal-body').innerHTML = '<div class="fog-cal-error">Unable to connect to the server.</div>';
        }
    }

    /* ---------- Shared Branded FOG Portal Status Popup & 1-Tap Pre-Register ---------- */

    function closeBrandedPopup() {
        const existing = document.getElementById('fogCalStatusPopup');
        if (existing) existing.remove();
    }

    function showBrandedPopup(config) {
        closeBrandedPopup();
        const opts = config || {};
        const variant = opts.variant || 'success'; // 'conflict' | 'success' | 'pending' | 'prereg'
        const icon = opts.icon || '✨';
        const title = opts.title || 'FOG Portal';
        const message = opts.message || '';
        const summaryRows = Array.isArray(opts.summaryRows) ? opts.summaryRows : [];
        const actions = Array.isArray(opts.actions) ? opts.actions : [];

        const backdrop = document.createElement('div');
        backdrop.id = 'fogCalStatusPopup';
        backdrop.className = 'fog-status-modal-backdrop';

        const summaryHtml = summaryRows.length > 0
            ? `<div class="fog-status-summary-card">${summaryRows.map(r => `
                <div class="fog-status-summary-row">
                    <span class="fog-status-summary-label">${escapeHtml(r.label)}</span>
                    <span class="fog-status-summary-val">${escapeHtml(r.value)}</span>
                </div>
            `).join('')}</div>`
            : '';

        const actionButtonsHtml = actions.map((act, idx) => {
            const cls = act.primary
                ? 'fog-cal-action-btn fog-cal-action-btn--primary fog-status-btn-full'
                : (act.accent
                    ? 'fog-cal-action-btn fog-cal-action-btn--accent fog-status-btn-full'
                    : 'fog-cal-action-btn fog-status-btn-full');
            return `<button type="button" class="${cls}" data-popup-act-idx="${escapeHtml(idx)}">${escapeHtml(act.label)}</button>`;
        }).join('');

        backdrop.innerHTML = `
            <div class="fog-status-modal-card" role="dialog" aria-modal="true" aria-labelledby="fogStatusPopupTitle">
                <div class="fog-status-top-bar fog-status-top-bar--${escapeHtml(variant)}"></div>
                <div class="fog-status-body">
                    <div class="fog-status-icon-circle fog-status-icon-circle--${escapeHtml(variant)}" aria-hidden="true">${escapeHtml(icon)}</div>
                    <h3 id="fogStatusPopupTitle" class="fog-status-title">${escapeHtml(title)}</h3>
                    ${message ? `<p class="fog-status-message">${escapeHtml(message)}</p>` : ''}
                    ${summaryHtml}
                    <div class="fog-status-actions">${actionButtonsHtml}</div>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);

        backdrop.addEventListener('click', evt => {
            if (evt.target === backdrop) {
                closeBrandedPopup();
                if (typeof opts.onClose === 'function') opts.onClose();
                return;
            }
            const btn = evt.target.closest('[data-popup-act-idx]');
            if (!btn) return;
            const idx = Number(btn.getAttribute('data-popup-act-idx'));
            const act = actions[idx];
            if (!act) return;
            if (typeof act.handler === 'function') {
                act.handler({ close: closeBrandedPopup, button: btn });
            } else {
                closeBrandedPopup();
            }
        });
    }

    async function handleSelfPreregister(eventId, fallbackTitle) {
        const idNum = Number(eventId);
        if (!idNum) return;

        try {
            const res = await fetch(`/api/calendar/events/${encodeURIComponent(idNum)}/self-preregister`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' }
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.success) {
                showBrandedPopup({
                    variant: 'conflict',
                    icon: '⚠️',
                    title: 'Pre-Registration Unavailable',
                    message: (data && data.error) || 'Unable to complete pre-registration right now.',
                    actions: [{ label: 'Close', primary: true }]
                });
                return;
            }

            if (state.feedData) {
                const currentIds = Array.isArray(state.feedData.myPreregisteredEventIds)
                    ? state.feedData.myPreregisteredEventIds.map(Number)
                    : [];
                if (!currentIds.includes(idNum)) {
                    state.feedData.myPreregisteredEventIds = [...currentIds, idNum];
                }
            }
            fetchFeed();

            const ev = data.event || {};
            const eventTitle = ev.name || fallbackTitle || 'Community Event';
            const sharePath = data.sharePath || `/?event=${idNum}`;
            const shareUrl = `${window.location.origin}${sharePath}`;
            const shareText = `Join me at ${eventTitle}! Pre-register here:`;

            const summaryRows = [
                { label: 'Event', value: eventTitle },
                { label: 'Date', value: ev.event_date ? formatLongDate(ev.event_date) : 'Scheduled' }
            ];
            if (ev.time_start) {
                summaryRows.push({ label: 'Time', value: formatClock12(String(ev.time_start).slice(0, 5)) || ev.time_start });
            }
            if (ev.venue) {
                summaryRows.push({ label: 'Venue', value: ev.venue });
            }

            showBrandedPopup({
                variant: 'prereg',
                icon: data.alreadyRegistered ? '✅' : '🎉',
                title: data.alreadyRegistered ? 'Already Pre-Registered!' : 'Pre-Registration Confirmed!',
                message: data.alreadyRegistered
                    ? `You are already pre-registered to ${eventTitle}! It is saved in your My Schedule calendar.`
                    : `You have just been pre-registered to ${eventTitle}! It has been added to your My Schedule calendar.`,
                summaryRows,
                actions: [
                    {
                        label: '👥 Pre-Register Also',
                        primary: true,
                        handler: ({ close }) => {
                            close();
                            const opened = window.open(sharePath, '_blank', 'noopener');
                            if (!opened && typeof window.launchPublicPrereg === 'function') {
                                window.launchPublicPrereg(idNum);
                            }
                        }
                    },
                    {
                        label: '📤 Share Invite',
                        accent: true,
                        handler: async ({ button }) => {
                            if (navigator.share) {
                                try {
                                    await navigator.share({ title: eventTitle, text: shareText, url: shareUrl });
                                    return;
                                } catch (shareErr) {
                                    if (shareErr && shareErr.name === 'AbortError') return;
                                }
                            }
                            try {
                                if (navigator.clipboard && navigator.clipboard.writeText) {
                                    await navigator.clipboard.writeText(shareUrl);
                                    button.textContent = '✓ Invite Link Copied!';
                                    setTimeout(() => { button.textContent = '📤 Share Invite'; }, 2200);
                                    return;
                                }
                            } catch (e) {}
                            window.prompt('Copy this invite link to share:', shareUrl);
                        }
                    },
                    {
                        label: '📋 Copy Share Link',
                        handler: async ({ button }) => {
                            try {
                                if (navigator.clipboard && navigator.clipboard.writeText) {
                                    await navigator.clipboard.writeText(shareUrl);
                                    button.textContent = '✓ Copied!';
                                    setTimeout(() => { button.textContent = '📋 Copy Share Link'; }, 2200);
                                    return;
                                }
                            } catch (e) {}
                            window.prompt('Copy this invite link:', shareUrl);
                        }
                    },
                    { label: 'Done' }
                ]
            });
        } catch (err) {
            showBrandedPopup({
                variant: 'conflict',
                icon: '⚠️',
                title: 'Connection Error',
                message: 'Unable to connect to the server to complete pre-registration.',
                actions: [{ label: 'Close', primary: true }]
            });
        }
    }

    /* ---------- Delegated Interaction Handler ---------- */

    function handleContainerClick(evt) {
        const target = evt.target.closest('[data-action]');
        if (!target || !mountedContainer || !mountedContainer.contains(target)) return;

        const action = target.getAttribute('data-action');

        if (action === 'nav-prev' || action === 'nav-next') {
            const delta = action === 'nav-prev' ? -1 : 1;
            if (state.viewMode === 'week') {
                state.cursorDate = addDays(state.cursorDate, delta * 7);
            } else {
                state.cursorDate = new Date(state.cursorDate.getFullYear(), state.cursorDate.getMonth() + delta, 1);
            }
            state.selectedDate = formatDateYmd(state.cursorDate);
            fetchFeed();
            return;
        }

        if (action === 'nav-today') {
            const todayYmd = getManilaNowParts().ymd;
            state.cursorDate = parseDateYmd(todayYmd);
            state.selectedDate = todayYmd;
            fetchFeed();
            return;
        }

        if (action === 'set-view') {
            const view = target.getAttribute('data-view');
            if (view === 'month' || view === 'week' || view === 'agenda') {
                state.viewMode = view;
                fetchFeed();
            }
            return;
        }

        if (action === 'toggle-filters') {
            state.filtersOpen = !state.filtersOpen;
            render();
            return;
        }

        if (action === 'close-filters') {
            state.filtersOpen = false;
            render();
            return;
        }

        if (action === 'clear-filters') {
            state.activeFilter = 'all';
            state.siteFilter = 'all';
            state.showBirthdays = true;
            render();
            return;
        }

        if (action === 'set-filter') {
            const filter = target.getAttribute('data-cal-filter') || target.getAttribute('data-filter');
            if (filter) {
                if (filter === 'birthdays' && state.activeFilter === 'birthdays') {
                    state.activeFilter = 'all';
                } else {
                    state.activeFilter = filter;
                    if (filter === 'birthdays') {
                        state.showBirthdays = true;
                    }
                }
                render();
            }
            return;
        }

        if (action === 'toggle-birthdays') {
            state.showBirthdays = state.showBirthdays === false;
            if (!state.showBirthdays && state.activeFilter === 'birthdays') {
                state.activeFilter = 'all';
            }
            render();
            return;
        }

        if (action === 'open-birthday-blessing') {
            const youthId = Number(target.getAttribute('data-youth-id'));
            if (
                typeof window.BirthdayBlessingsUI === 'object' &&
                window.BirthdayBlessingsUI !== null &&
                typeof window.BirthdayBlessingsUI.open === 'function'
            ) {
                window.BirthdayBlessingsUI.open(Number.isSafeInteger(youthId) && youthId > 0 ? youthId : null);
            }
            return;
        }

        if (action === 'select-date' || action === 'select-date-month') {
            const ymd = target.getAttribute('data-date');
            if (!ymd) return;
            const parsed = parseDateYmd(ymd);
            const monthChanged = parsed.getMonth() !== state.cursorDate.getMonth() || parsed.getFullYear() !== state.cursorDate.getFullYear();
            state.selectedDate = ymd;
            if (action === 'select-date-month') {
                state.viewMode = 'month';
                state.cursorDate = parsed;
                fetchFeed();
                return;
            }
            if (state.viewMode === 'month' && monthChanged) {
                state.cursorDate = parsed;
                fetchFeed();
                return;
            }
            render();
            return;
        }

        if (action === 'retry-feed') {
            fetchFeed();
            return;
        }

        if (action === 'open-subscribe') {
            openSubscribeModal();
            return;
        }

        if (action === 'self-preregister') {
            const eventId = Number(target.getAttribute('data-event-id'));
            const eventTitle = target.getAttribute('data-event-title') || 'Community Event';
            if (eventId) {
                handleSelfPreregister(eventId, eventTitle);
            }
            return;
        }

        if (action === 'open-event') {
            const eventId = Number(target.getAttribute('data-event-id'));
            if (eventId && typeof window.openAnalyticsModal === 'function') {
                window.openAnalyticsModal(eventId);
            }
            return;
        }

        if (action === 'open-booking-modal') {
            const date = target.getAttribute('data-date') || state.selectedDate;
            FogCalendar.openBookingModal({ date });
            return;
        }

        if (action === 'open-iec-workspace') {
            FogCalendar.openIecWorkspace({ date: state.selectedDate });
            return;
        }

        if (action === 'review-booking') {
            const bookingId = Number(target.getAttribute('data-booking-id'));
            const decision = target.getAttribute('data-decision');
            if (bookingId && decision) {
                FogCalendar.handleQuickReview(bookingId, decision);
            }
            return;
        }

        if (action === 'cancel-booking') {
            const bookingId = Number(target.getAttribute('data-booking-id'));
            if (bookingId) {
                FogCalendar.handleQuickCancel(bookingId);
            }
        }
    }

    function handleContainerChange(evt) {
        const selectEl = evt.target && typeof evt.target.closest === 'function'
            ? evt.target.closest('select[data-cal-site-filter]')
            : null;
        if (!selectEl || !mountedContainer || !mountedContainer.contains(selectEl)) return;
        state.siteFilter = selectEl.value || 'all';
        render();
    }

    function bindContainerEvents(container) {
        if (container.__fogCalBound) return;
        container.addEventListener('click', handleContainerClick);
        container.addEventListener('change', handleContainerChange);
        container.__fogCalBound = true;
    }

    /* ---------- Public API & Wave 2C-2 Extension Hooks ---------- */

    const FogCalendar = {
        state,
        escapeHtml,
        mergeLinkedEventAndBookingItems,
        closeActiveModal,
        ensureMetaLoaded,
        showBrandedPopup,
        closeBrandedPopup,
        handleSelfPreregister,

        mount(container) {
            if (!container) return;
            mountedContainer = container;
            bindContainerEvents(container);

            const legacyControls = document.getElementById('calendarControls');
            if (legacyControls) legacyControls.style.display = 'none';

            render();
            fetchFeed();
            if (window.FogSites && typeof window.FogSites.ensureLoaded === 'function') {
                void window.FogSites.ensureLoaded({ includeInactive: false, force: false });
            } else if (window.FogSites && typeof window.FogSites.fetchSites === 'function') {
                const currentSites = typeof window.FogSites.getActiveSites === 'function' ? window.FogSites.getActiveSites() : [];
                if (!currentSites || currentSites.length === 0) {
                    void window.FogSites.fetchSites({ includeInactive: false, force: true });
                }
            }
        },

        refresh() {
            if (!mountedContainer) return;
            fetchFeed();
        },

        toggleBirthdaysLayer(forceValue) {
            state.showBirthdays = typeof forceValue === 'boolean' ? forceValue : state.showBirthdays === false;
            if (!state.showBirthdays && state.activeFilter === 'birthdays') {
                state.activeFilter = 'all';
            }
            render();
            return state.showBirthdays;
        },

        setSiteFilter(nextSiteFilter) {
            state.siteFilter = nextSiteFilter ? String(nextSiteFilter) : 'all';
            render();
            return state.siteFilter;
        },

        toggleFiltersPanel(forceOpen) {
            state.filtersOpen = typeof forceOpen === 'boolean' ? forceOpen : !state.filtersOpen;
            render();
            return state.filtersOpen;
        },

        resetFilters() {
            state.activeFilter = 'all';
            state.siteFilter = 'all';
            state.showBirthdays = true;
            render();
            return { activeFilter: state.activeFilter, siteFilter: state.siteFilter };
        },

        refreshSiteFilterOptions() {
            if (!mountedContainer) return;
            render();
        },

        matchesCalendarSiteFilter,

        openSubscribeModal,

        // Extension hooks populated in Wave 2C-2 (Booking Request Form & FOG Ministry Workspace)
        openBookingModal(options) {
            if (typeof FogCalendar._onOpenBookingModal === 'function') {
                return FogCalendar._onOpenBookingModal(options || {});
            }
            alert('FOG Center Booking Request form is loading.');
        },

        openIecWorkspace(options) {
            if (typeof FogCalendar._onOpenIecWorkspace === 'function') {
                return FogCalendar._onOpenIecWorkspace(options || {});
            }
            alert('FOG Ministry Workspace is loading.');
        },

        async handleQuickReview(bookingId, decision) {
            if (typeof FogCalendar._onQuickReview === 'function') {
                return FogCalendar._onQuickReview(bookingId, decision);
            }
            const verb = decision === 'approved' ? 'approve' : 'decline';
            const notes = decision === 'rejected'
                ? window.prompt('Optional reason for declining this booking:', '')
                : '';
            if (decision === 'rejected' && notes === null) return;
            if (decision === 'approved' && !window.confirm(`Approve FOG Center booking #${bookingId}?`)) return;
            try {
                const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/review`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ decision, review_notes: notes || undefined })
                });
                const data = await res.json().catch(() => null);
                if (!res.ok) {
                    alert((data && data.error) || `Unable to ${verb} booking.`);
                    return;
                }
                fetchFeed();
            } catch (e) {
                alert('Unable to connect to the server.');
            }
        },

        async handleQuickCancel(bookingId) {
            if (typeof FogCalendar._onQuickCancel === 'function') {
                return FogCalendar._onQuickCancel(bookingId);
            }
            if (!window.confirm(`Cancel FOG Center booking #${bookingId}?`)) return;
            try {
                const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' }
                });
                const data = await res.json().catch(() => null);
                if (!res.ok) {
                    alert((data && data.error) || 'Unable to cancel booking.');
                    return;
                }
                fetchFeed();
            } catch (e) {
                alert('Unable to connect to the server.');
            }
        },

        registerExtension(ext) {
            if (!ext || typeof ext !== 'object') return;
            if (typeof ext.openBookingModal === 'function') FogCalendar._onOpenBookingModal = ext.openBookingModal;
            if (typeof ext.openIecWorkspace === 'function') FogCalendar._onOpenIecWorkspace = ext.openIecWorkspace;
            if (typeof ext.handleQuickReview === 'function') FogCalendar._onQuickReview = ext.handleQuickReview;
            if (typeof ext.handleQuickCancel === 'function') FogCalendar._onQuickCancel = ext.handleQuickCancel;
        }
    };

    window.FogCalendar = FogCalendar;

    // Hook window.renderCalendarView so switching to Calendar mode in #eventsTab mounts FogCalendar
    window.renderCalendarView = function (container) {
        if (!container) return;
        const legacyControls = document.getElementById('calendarControls');
        if (legacyControls) legacyControls.style.display = 'none';
        window.FogCalendar.mount(container);
    };
})(window, document);
