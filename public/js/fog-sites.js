/* ==========================================================================
   FOG Portal v152 — 2027 Multi-Site Outreach Registry & Affiliation Controller
   Strict XSS Safety: escapeHtml() on all dynamic values, 100% delegated
   data-site-* / data-affil-* listeners, ZERO inline dynamic handlers.
   iOS-Safe Modal Scroll Lock (v150): fixed header + .fed-modal-scroll-body
   + fog-modal-scroll-lock with exact scrollY save & restore.
   ========================================================================== */
(function (window, document) {
    'use strict';

    const SCROLL_LOCK_CLASS = 'fog-modal-scroll-lock';

    const SITE_CATEGORY_OPTIONS = Object.freeze([
        { value: 'fog_center', label: 'FOG Center' },
        { value: 'parish', label: 'Parish' },
        { value: 'chapel', label: 'Chapel' },
        { value: 'school', label: 'School' },
        { value: 'public_venue', label: 'Public Venue' },
        { value: 'outreach_site', label: 'Outreach Site' },
        { value: 'other', label: 'Other' }
    ]);

    const SITE_CATEGORY_LABELS = Object.freeze({
        fog_center: 'FOG Center',
        parish: 'Parish',
        chapel: 'Chapel',
        school: 'School',
        public_venue: 'Public Venue',
        outreach_site: 'Outreach Site',
        other: 'Other'
    });

    const AFFILIATION_CHOICES = Object.freeze([
        {
            value: 'fog_member',
            label: 'FOG Member / Regular',
            compactLabel: 'FOG Member'
        },
        {
            value: 'exploring',
            label: 'No Community Yet / Exploring',
            compactLabel: 'Exploring'
        },
        {
            value: 'guest_other_community',
            label: 'Guest — Already Belongs to Another Community',
            compactLabel: 'Visiting Guest'
        }
    ]);

    const state = {
        activeSites: [],
        allSites: [],
        loadedActive: false,
        loadedAll: false,
        inFlightActive: null,
        inFlightAll: null,
        fetchSeq: 0,
        editingSiteId: null,
        statusMessage: '',
        statusTone: 'neutral',
        modalOpen: false,
        scrollLock: {
            locked: false,
            savedScrollY: 0
        },
        initialized: false
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function neutralizeCsvValue(value) {
        if (value == null) return '';
        const str = String(value);
        if (!str) return '';
        if (/^[\s\uFEFF]*[=+\-@\t\r]/.test(str)) {
            return `'${str}`;
        }
        return str;
    }

    function canManageSites() {
        if (window.currentUser === 'celsocreeriii@gmail.com') return true;
        if (typeof window.hasPerm !== 'function') return false;
        return Boolean(window.hasPerm('access_events') && window.hasPerm('edit_entries'));
    }

    function readWindowScrollY() {
        if (typeof window.scrollY === 'number' && Number.isFinite(window.scrollY)) {
            return Math.max(0, window.scrollY);
        }
        if (typeof window.pageYOffset === 'number' && Number.isFinite(window.pageYOffset)) {
            return Math.max(0, window.pageYOffset);
        }
        if (document.documentElement && typeof document.documentElement.scrollTop === 'number') {
            return Math.max(0, document.documentElement.scrollTop);
        }
        if (document.body && typeof document.body.scrollTop === 'number') {
            return Math.max(0, document.body.scrollTop);
        }
        return 0;
    }

    function lockPageScroll() {
        if (window.FogEventMedia && typeof window.FogEventMedia.syncModalScrollLock === 'function') {
            window.FogEventMedia.syncModalScrollLock();
            return;
        }
        const html = document.documentElement;
        const body = document.body;
        if (!state.scrollLock.locked) {
            state.scrollLock.savedScrollY = readWindowScrollY();
            state.scrollLock.locked = true;
        }
        if (html && html.classList) html.classList.add(SCROLL_LOCK_CLASS);
        if (body && body.classList) body.classList.add(SCROLL_LOCK_CLASS);
        if (body && body.style) {
            body.style.top = state.scrollLock.savedScrollY > 0
                ? `-${state.scrollLock.savedScrollY}px`
                : '0px';
        }
    }

    function unlockPageScroll() {
        if (window.FogEventMedia && typeof window.FogEventMedia.syncModalScrollLock === 'function') {
            window.FogEventMedia.syncModalScrollLock();
            return;
        }
        const html = document.documentElement;
        const body = document.body;
        if (!state.scrollLock.locked) return;
        const restoreY = state.scrollLock.savedScrollY;
        state.scrollLock.locked = false;
        state.scrollLock.savedScrollY = 0;
        if (html && html.classList) html.classList.remove(SCROLL_LOCK_CLASS);
        if (body && body.classList) body.classList.remove(SCROLL_LOCK_CLASS);
        if (body && body.style) body.style.top = '';
        if (typeof window.scrollTo === 'function') {
            try {
                window.scrollTo(0, restoreY);
            } catch (_e) {}
        }
    }

    // ------------------------------------------------------------------
    // 1. SITES FETCH & CACHE (v155: idempotent, in-flight shared, never locks on empty/failed)
    // ------------------------------------------------------------------
    function notifySitesHydrated() {
        populateAllSiteSelects();
        if (typeof window.refreshEventSiteFilterBar === 'function') {
            window.refreshEventSiteFilterBar();
        }
        if (window.FogCalendar && typeof window.FogCalendar.refreshSiteFilterOptions === 'function') {
            window.FogCalendar.refreshSiteFilterOptions();
        }
        try {
            if (typeof CustomEvent === 'function' && document && typeof document.dispatchEvent === 'function') {
                document.dispatchEvent(new CustomEvent('fog:sites-updated', {
                    detail: { sites: state.activeSites.slice() }
                }));
            }
        } catch (_evtErr) {
            // Ignore in minimal environments without CustomEvent
        }
    }

    async function loadSites(options = {}) {
        const includeInactive = Boolean(options && options.includeInactive);
        const force = Boolean(options && options.force);

        if (!force) {
            if (includeInactive && state.loadedAll && state.allSites.length > 0) {
                return state.allSites.slice();
            }
            if (!includeInactive && state.loadedActive && state.activeSites.length > 0) {
                return state.activeSites.slice();
            }
            if (includeInactive && state.inFlightAll) {
                return state.inFlightAll;
            }
            if (!includeInactive && state.inFlightActive) {
                return state.inFlightActive;
            }
        }

        const seq = ++state.fetchSeq;
        const url = includeInactive ? '/api/sites?include_inactive=1' : '/api/sites';

        const requestPromise = (async () => {
            try {
                const res = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
                if (!res || !res.ok) {
                    return includeInactive ? state.allSites.slice() : state.activeSites.slice();
                }
                const data = await res.json();
                const list = Array.isArray(data && data.sites) ? data.sites : [];

                // Ignore stale responses if a newer forced request has already completed
                if (seq < state.fetchSeq && list.length === 0 && state.activeSites.length > 0) {
                    return includeInactive ? state.allSites.slice() : state.activeSites.slice();
                }

                if (includeInactive) {
                    state.allSites = list;
                    state.loadedAll = list.length > 0;
                    state.activeSites = list.filter(s => Boolean(s.is_active));
                    state.loadedActive = state.activeSites.length > 0;
                } else {
                    state.activeSites = list;
                    state.loadedActive = list.length > 0;
                }
                notifySitesHydrated();
                return list.slice();
            } catch (_err) {
                return includeInactive ? state.allSites.slice() : state.activeSites.slice();
            } finally {
                if (includeInactive) {
                    if (state.inFlightAll === requestPromise) state.inFlightAll = null;
                } else if (state.inFlightActive === requestPromise) {
                    state.inFlightActive = null;
                }
            }
        })();

        if (includeInactive) {
            state.inFlightAll = requestPromise;
        } else {
            state.inFlightActive = requestPromise;
        }
        return requestPromise;
    }

    function ensureLoaded(options = {}) {
        const includeInactive = Boolean(options && options.includeInactive);
        const force = Boolean(options && options.force);
        const needsFetch = force || (
            includeInactive
                ? (!state.loadedAll || state.allSites.length === 0)
                : (!state.loadedActive || state.activeSites.length === 0)
        );
        if (!needsFetch) {
            return Promise.resolve(includeInactive ? state.allSites.slice() : state.activeSites.slice());
        }
        return loadSites({ includeInactive, force });
    }

    function fetchSites(options = {}) {
        return loadSites(options);
    }

    function getActiveSites() {
        return state.activeSites.slice();
    }

    function findSiteById(id) {
        const num = Number(id);
        if (!Number.isInteger(num) || num <= 0) return null;
        return state.allSites.find(s => Number(s.id) === num)
            || state.activeSites.find(s => Number(s.id) === num)
            || null;
    }

    function formatSiteOptionLabel(site) {
        if (!site) return '';
        const areaPart = site.area ? ` — ${site.area}` : '';
        const hubPart = site.is_default_hub ? ' ★' : '';
        return `${site.name}${areaPart}${hubPart}`;
    }

    function populateSelectElement(selectEl, mode) {
        if (!selectEl) return;
        const previousVal = selectEl.value;
        const sites = state.activeSites || [];
        const options = [];

        if (mode === 'event') {
            options.push('<option value="">— Select registered site or Other —</option>');
            sites.forEach(s => {
                options.push(`<option value="${Number(s.id)}">${escapeHtml(formatSiteOptionLabel(s))}</option>`);
            });
            options.push('<option value="other">📍 Other (Custom Venue)</option>');
        } else if (mode === 'home-site') {
            options.push('<option value="">— Optional: Select Home Location / Parish / School —</option>');
            sites.forEach(s => {
                options.push(`<option value="${Number(s.id)}">${escapeHtml(formatSiteOptionLabel(s))}</option>`);
            });
            options.push('<option value="other">Other (Type location)</option>');
        } else if (mode === 'dir-home-site') {
            options.push('<option value="all">All Home Sites</option>');
            sites.forEach(s => {
                options.push(`<option value="${Number(s.id)}">${escapeHtml(formatSiteOptionLabel(s))}</option>`);
            });
            options.push('<option value="other">Other (Custom Location)</option>');
            options.push('<option value="unspecified">Unspecified Home Site</option>');
        } else if (mode === 'dir-attended-site') {
            options.push('<option value="all">All Attended Event Sites</option>');
            sites.forEach(s => {
                options.push(`<option value="${Number(s.id)}">${escapeHtml(formatSiteOptionLabel(s))}</option>`);
            });
        }

        selectEl.innerHTML = options.join('');
        if (previousVal) {
            const exists = Array.from(selectEl.options || []).some(opt => opt.value === previousVal);
            if (exists) selectEl.value = previousVal;
        }
    }

    function populateAllSiteSelects() {
        document.querySelectorAll('select[data-site-select]').forEach(el => {
            populateSelectElement(el, 'event');
        });
        document.querySelectorAll('select[data-affil-site-select]').forEach(el => {
            populateSelectElement(el, 'home-site');
        });
        const dirHome = document.getElementById('filterDirectoryHomeSite');
        if (dirHome) populateSelectElement(dirHome, 'dir-home-site');
        const dirAttended = document.getElementById('filterDirectoryAttendedSite');
        if (dirAttended) populateSelectElement(dirAttended, 'dir-attended-site');
    }

    // ------------------------------------------------------------------
    // 2. AFFILIATION & HOME SITE FORM CONTROLS
    // ------------------------------------------------------------------
    function renderAffiliationControlHtml(scope, options = {}) {
        const safeScope = escapeHtml(scope);
        const required = Boolean(options.required);
        const compact = Boolean(options.compact);
        const showClear = Boolean(options.allowClear);
        const label = options.label || 'Community Status';
        const helper = options.helper || '';

        const pillsHtml = AFFILIATION_CHOICES.map(choice => {
            const text = compact ? choice.compactLabel : choice.label;
            return [
                `<label class="fog-affil-pill" data-affil-pill="${safeScope}" data-affil-value="${escapeHtml(choice.value)}">`,
                `  <input type="radio" name="fogAffil_${safeScope}" value="${escapeHtml(choice.value)}" data-affil-scope="${safeScope}" data-affil-choice="${escapeHtml(choice.value)}">`,
                `  <span>${escapeHtml(text)}</span>`,
                '</label>'
            ].join('');
        }).join('');

        const clearBtnHtml = showClear
            ? `<button type="button" class="fog-site-action-btn" data-affil-clear="${safeScope}" style="margin-top:6px;">Clear status (Unspecified)</button>`
            : '';

        return [
            `<div class="fog-affil-panel${compact ? ' fog-affil-panel--compact' : ''}" data-affil-panel="${safeScope}">`,
            `  <span class="fog-affil-label">${escapeHtml(label)}${required ? '<span class="fog-affil-required" aria-hidden="true">*</span>' : ''}</span>`,
            helper ? `  <p class="fog-affil-helper">${escapeHtml(helper)}</p>` : '',
            `  <div class="fog-affil-group${compact ? ' fog-affil-group--compact' : ''}" role="radiogroup" aria-label="${escapeHtml(label)}">`,
            pillsHtml,
            '  </div>',
            clearBtnHtml,
            `  <div class="fog-affil-conditional" data-affil-comm-wrap="${safeScope}" hidden>`,
            `    <label for="fogAffilComm_${safeScope}">Home Community / Organization <span class="fog-affil-required">*</span></label>`,
            `    <input type="text" id="fogAffilComm_${safeScope}" data-affil-comm-input="${safeScope}" maxlength="160" placeholder="e.g. Singles for Christ, Campus Ministry, Parish Youth...">`,
            '  </div>',
            `  <div class="fog-affil-home-site">`,
            `    <label for="fogAffilSite_${safeScope}">Home Location / Parish / School <span style="font-weight:500;color:#78716C;">(Optional)</span></label>`,
            `    <select id="fogAffilSite_${safeScope}" data-affil-site-select="${safeScope}"></select>`,
            `    <input type="text" id="fogAffilSiteOther_${safeScope}" data-affil-site-other="${safeScope}" maxlength="160" placeholder="Enter your parish, school, or neighborhood..." hidden>`,
            '  </div>',
            `  <p class="fog-affil-error" data-affil-error="${safeScope}" role="alert" hidden></p>`,
            '</div>'
        ].join('');
    }

    function mountAffiliationPanel(containerId, scope, options = {}) {
        const container = document.getElementById(containerId);
        if (!container) return;
        container.innerHTML = renderAffiliationControlHtml(scope, options);
        const siteSel = container.querySelector(`select[data-affil-site-select="${scope}"]`);
        if (siteSel) populateSelectElement(siteSel, 'home-site');
        syncAffiliationScopeUI(scope);
    }

    function getSelectedAffiliationValue(scope) {
        const checked = document.querySelector(`input[name="fogAffil_${scope}"]:checked`);
        return checked ? String(checked.value || '').trim() : '';
    }

    function setScopeError(scope, message) {
        const errEl = document.querySelector(`[data-affil-error="${scope}"]`);
        if (!errEl) return;
        if (!message) {
            errEl.hidden = true;
            errEl.textContent = '';
            return;
        }
        errEl.hidden = false;
        errEl.textContent = message;
    }

    function syncAffiliationScopeUI(scope) {
        const selected = getSelectedAffiliationValue(scope);
        document.querySelectorAll(`[data-affil-pill="${scope}"]`).forEach(pill => {
            const val = pill.getAttribute('data-affil-value') || '';
            pill.classList.toggle('is-selected', Boolean(selected && val === selected));
        });

        const commWrap = document.querySelector(`[data-affil-comm-wrap="${scope}"]`);
        const commInput = document.querySelector(`[data-affil-comm-input="${scope}"]`);
        const isGuest = selected === 'guest_other_community';
        if (commWrap) commWrap.hidden = !isGuest;
        if (commInput) {
            commInput.required = isGuest;
            if (!isGuest) commInput.value = '';
        }

        const siteSel = document.querySelector(`select[data-affil-site-select="${scope}"]`);
        const siteOther = document.querySelector(`[data-affil-site-other="${scope}"]`);
        const isOtherSite = Boolean(siteSel && siteSel.value === 'other');
        if (siteOther) {
            siteOther.hidden = !isOtherSite;
            if (!isOtherSite) siteOther.value = '';
        }

        setScopeError(scope, '');
    }

    function setAffiliationScopeValue(scope, values = {}) {
        const v = values && typeof values === 'object' ? values : {};
        const affil = v.affiliation_type ? String(v.affiliation_type).trim() : '';

        document.querySelectorAll(`input[name="fogAffil_${scope}"]`).forEach(radio => {
            radio.checked = Boolean(affil && radio.value === affil);
        });

        const commInput = document.querySelector(`[data-affil-comm-input="${scope}"]`);
        if (commInput) {
            commInput.value = affil === 'guest_other_community' ? String(v.home_community_name || '') : '';
        }

        const siteSel = document.querySelector(`select[data-affil-site-select="${scope}"]`);
        const siteOther = document.querySelector(`[data-affil-site-other="${scope}"]`);
        if (siteSel) {
            if (v.home_site_id != null && String(v.home_site_id).trim() !== '') {
                const idStr = String(v.home_site_id);
                const exists = Array.from(siteSel.options || []).some(opt => opt.value === idStr);
                if (!exists && v.home_site_name) {
                    const opt = document.createElement('option');
                    opt.value = idStr;
                    opt.textContent = `${v.home_site_name} (Archived)`;
                    siteSel.insertBefore(opt, siteSel.lastElementChild || null);
                }
                siteSel.value = idStr;
            } else if (v.home_site_other && String(v.home_site_other).trim()) {
                siteSel.value = 'other';
            } else {
                siteSel.value = '';
            }
        }
        if (siteOther) {
            siteOther.value = (!v.home_site_id && v.home_site_other) ? String(v.home_site_other) : '';
        }

        syncAffiliationScopeUI(scope);
    }

    function readAffiliationScope(scope, options = {}) {
        const requireAffiliation = Boolean(options.requireAffiliation);
        const affiliationType = getSelectedAffiliationValue(scope) || null;
        const commInput = document.querySelector(`[data-affil-comm-input="${scope}"]`);
        const siteSel = document.querySelector(`select[data-affil-site-select="${scope}"]`);
        const siteOther = document.querySelector(`[data-affil-site-other="${scope}"]`);

        if (requireAffiliation && !affiliationType) {
            const msg = 'Please select your Community Status before continuing.';
            setScopeError(scope, msg);
            return { ok: false, error: msg };
        }

        let homeCommunityName = null;
        if (affiliationType === 'guest_other_community') {
            const rawComm = commInput ? commInput.value.trim() : '';
            if (!rawComm) {
                const msg = 'Please enter your Home Community / Organization name.';
                setScopeError(scope, msg);
                if (commInput && typeof commInput.focus === 'function') commInput.focus();
                return { ok: false, error: msg };
            }
            homeCommunityName = rawComm;
        }

        const rawSiteVal = siteSel ? String(siteSel.value || '').trim() : '';
        let homeSiteId = null;
        let homeSiteOther = null;
        if (rawSiteVal === 'other') {
            homeSiteId = null;
            homeSiteOther = siteOther ? (siteOther.value.trim() || null) : null;
        } else if (/^[1-9]\d*$/.test(rawSiteVal)) {
            homeSiteId = Number(rawSiteVal);
            homeSiteOther = null;
        }

        setScopeError(scope, '');
        return {
            ok: true,
            value: {
                affiliation_type: affiliationType,
                home_community_name: homeCommunityName,
                home_site_id: homeSiteId,
                home_site_other: homeSiteOther
            }
        };
    }

    // ------------------------------------------------------------------
    // 3. BADGES & CHIPS FOR PROFILE & DIRECTORY
    // ------------------------------------------------------------------
    function formatAffiliationBadge(member) {
        const m = member && typeof member === 'object' ? member : {};
        const type = m.affiliation_type ? String(m.affiliation_type).trim() : '';
        if (type === 'fog_member') {
            return '<span class="fog-affil-badge fog-affil-badge--fog">🔥 FOG Member</span>';
        }
        if (type === 'exploring') {
            return '<span class="fog-affil-badge fog-affil-badge--exploring">🌱 Exploring</span>';
        }
        if (type === 'guest_other_community') {
            const org = m.home_community_name ? ` · ${escapeHtml(m.home_community_name)}` : '';
            return `<span class="fog-affil-badge fog-affil-badge--guest">🤝 Visiting Guest${org}</span>`;
        }
        return '<span class="fog-affil-badge fog-affil-badge--unspecified">Unspecified</span>';
    }

    function resolveMemberHomeSiteText(member) {
        const m = member && typeof member === 'object' ? member : {};
        if (m.home_site_name && String(m.home_site_name).trim()) {
            const area = m.home_site_area ? ` (${m.home_site_area})` : '';
            return `${String(m.home_site_name).trim()}${area}`;
        }
        if (m.home_site_id != null) {
            const cached = findSiteById(m.home_site_id);
            if (cached) return cached.area ? `${cached.name} (${cached.area})` : cached.name;
        }
        if (m.home_site_other && String(m.home_site_other).trim()) {
            return String(m.home_site_other).trim();
        }
        return '';
    }

    function formatHomeSiteChip(member, options = {}) {
        const text = resolveMemberHomeSiteText(member);
        if (!text) {
            return options.showUnspecified
                ? '<span class="fog-affil-badge fog-affil-badge--unspecified">Home Site: Unspecified</span>'
                : '';
        }
        return `<span class="fog-site-chip">📍 ${escapeHtml(text)}</span>`;
    }

    // ------------------------------------------------------------------
    // 4. EVENT CREATE / EDIT SITE PICKER SYNC
    // ------------------------------------------------------------------
    function syncEventSitePicker(target) {
        const isCreate = target === 'create-event';
        const siteEl = document.getElementById(isCreate ? 'evtSiteSelect' : 'editEvtSiteSelect');
        const venueEl = document.getElementById(isCreate ? 'evtVenue' : 'editEvtVenue');
        const otherWrap = document.getElementById(isCreate ? 'evtSiteOtherWrap' : 'editEvtSiteOtherWrap');
        const modeEl = isCreate ? document.getElementById('evtVenueMode') : null;
        if (!siteEl || !venueEl) return;

        const val = String(siteEl.value || '').trim();
        if (val === 'other') {
            if (modeEl) {
                modeEl.value = 'other';
                if (typeof window.handleEventVenueModeChange === 'function') {
                    window.handleEventVenueModeChange();
                }
            }
            if (otherWrap) otherWrap.hidden = false;
            venueEl.readOnly = false;
            venueEl.style.display = '';
            return;
        }

        if (/^[1-9]\d*$/.test(val)) {
            const site = findSiteById(val);
            if (site) {
                if (modeEl) {
                    modeEl.value = 'other';
                    if (typeof window.handleEventVenueModeChange === 'function') {
                        window.handleEventVenueModeChange();
                    }
                }
                venueEl.value = site.name;
                venueEl.readOnly = true;
                if (otherWrap) otherWrap.hidden = true;
                return;
            }
        }

        // Empty selection — leave legacy venue/mode editable
        venueEl.readOnly = false;
        if (otherWrap) otherWrap.hidden = false;
    }

    function readEventSiteSelection(prefix) {
        const isCreate = prefix === 'create';
        const siteEl = document.getElementById(isCreate ? 'evtSiteSelect' : 'editEvtSiteSelect');
        const venueEl = document.getElementById(isCreate ? 'evtVenue' : 'editEvtVenue');
        const modeEl = isCreate ? document.getElementById('evtVenueMode') : null;

        const rawSiteVal = siteEl ? String(siteEl.value || '').trim() : '';
        const rawVenue = venueEl ? String(venueEl.value || '').trim() : '';

        if (/^[1-9]\d*$/.test(rawSiteVal)) {
            const site = findSiteById(rawSiteVal);
            return {
                site_id: Number(rawSiteVal),
                site_other: null,
                venue: site ? site.name : rawVenue
            };
        }

        if (rawSiteVal === 'other') {
            return {
                site_id: 'other',
                site_other: rawVenue,
                venue: rawVenue
            };
        }

        if (isCreate && modeEl && modeEl.value === 'fog_center') {
            return {
                site_id: null,
                site_other: null,
                venue: 'FOG Ministry Center'
            };
        }

        return {
            site_id: null,
            site_other: null,
            venue: rawVenue
        };
    }

    function applyEventSiteSelection(prefix, eventLike = {}) {
        const isCreate = prefix === 'create';
        const siteEl = document.getElementById(isCreate ? 'evtSiteSelect' : 'editEvtSiteSelect');
        const venueEl = document.getElementById(isCreate ? 'evtVenue' : 'editEvtVenue');
        if (!siteEl || !venueEl) return;

        const siteId = eventLike.site_id != null ? eventLike.site_id : eventLike.default_site_id;
        const siteOther = eventLike.site_other != null ? eventLike.site_other : eventLike.default_site_other;
        const siteName = eventLike.site_name || eventLike.default_site_name || '';
        const venue = eventLike.venue || '';

        if (siteId != null && /^[1-9]\d*$/.test(String(siteId))) {
            const idStr = String(siteId);
            const hasOpt = Array.from(siteEl.options || []).some(o => o.value === idStr);
            if (!hasOpt && siteName) {
                const opt = document.createElement('option');
                opt.value = idStr;
                opt.textContent = `${siteName} (Archived)`;
                siteEl.insertBefore(opt, siteEl.lastElementChild || null);
            }
            siteEl.value = idStr;
            venueEl.value = siteName || venue;
            syncEventSitePicker(isCreate ? 'create-event' : 'edit-event');
            return;
        }

        if (siteOther && String(siteOther).trim()) {
            siteEl.value = 'other';
            venueEl.value = String(siteOther).trim();
            syncEventSitePicker(isCreate ? 'create-event' : 'edit-event');
            return;
        }

        siteEl.value = '';
        venueEl.value = venue;
        venueEl.readOnly = false;
    }

    // ------------------------------------------------------------------
    // 5. DIRECTORY MULTI-SITE FILTER HELPERS
    // ------------------------------------------------------------------
    function getDirectoryFilterParams() {
        const affilEl = document.getElementById('filterDirectoryAffiliation');
        const homeEl = document.getElementById('filterDirectoryHomeSite');
        const attendedEl = document.getElementById('filterDirectoryAttendedSite');
        const params = new URLSearchParams();

        const affil = affilEl ? String(affilEl.value || '').trim() : '';
        const home = homeEl ? String(homeEl.value || '').trim() : '';
        const attended = attendedEl ? String(attendedEl.value || '').trim() : '';

        if (affil && affil !== 'all') params.set('affiliation_type', affil);
        if (home && home !== 'all') params.set('home_site_id', home);
        if (attended && attended !== 'all') params.set('attended_site_id', attended);
        return params;
    }

    function buildDirectoryQueryUrl() {
        const params = getDirectoryFilterParams();
        const qs = params.toString();
        return qs ? `/api/youth?${qs}` : '/api/youth';
    }

    function buildDirectoryExportUrl(extra = {}) {
        const params = getDirectoryFilterParams();
        if (extra.ageCategory && extra.ageCategory !== 'all') {
            params.set('age_category', extra.ageCategory);
        }
        if (extra.q && String(extra.q).trim()) {
            params.set('q', String(extra.q).trim());
        }
        const qs = params.toString();
        return qs ? `/api/youth/export.csv?${qs}` : '/api/youth/export.csv';
    }

    // ------------------------------------------------------------------
    // 6. SITES MANAGER MODAL (iOS-Safe v150 Shell)
    // ------------------------------------------------------------------
    function ensureSitesManagerModal() {
        let modal = document.getElementById('fogSitesManagerModal');
        if (modal) return modal;

        modal = document.createElement('div');
        modal.id = 'fogSitesManagerModal';
        modal.className = 'modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-labelledby', 'fogSitesManagerTitle');
        modal.hidden = true;

        const categoryOptionsHtml = SITE_CATEGORY_OPTIONS.map(opt =>
            `<option value="${escapeHtml(opt.value)}">${escapeHtml(opt.label)}</option>`
        ).join('');

        modal.innerHTML = [
            '<div class="modal-content fed-modal-dialog">',
            '  <div class="fed-modal-header">',
            '    <div class="fog-sites-modal-title-wrap">',
            '      <h2 id="fogSitesManagerTitle" class="fog-sites-modal-title">📍 Predetermined Sites Registry</h2>',
            '      <p class="fog-sites-modal-subtitle">Manage FOG hubs, parishes, schools, chapels &amp; 2027 outreach sites</p>',
            '    </div>',
            '    <button type="button" class="fog-sites-modal-close" data-site-action="close-manager" aria-label="Close Sites Manager">&times;</button>',
            '  </div>',
            '  <div class="fed-modal-scroll-body">',
            '    <p id="fogSitesStatusBanner" class="fog-sites-status-banner" role="status" aria-live="polite" hidden></p>',
            '    <form id="fogSiteEditorForm" class="fog-sites-form-card" data-site-form="manager">',
            '      <div class="fog-sites-form-head">',
            '        <h3 id="fogSiteFormHeading">Add New Site</h3>',
            '        <button type="button" id="fogSiteCancelEditBtn" class="fog-site-action-btn" data-site-action="cancel-edit" hidden>Cancel Edit</button>',
            '      </div>',
            '      <div class="fog-sites-form-grid">',
            '        <div class="fog-sites-field fog-sites-field--full">',
            '          <label for="fogSiteNameInput">Site Name *</label>',
            '          <input type="text" id="fogSiteNameInput" maxlength="140" placeholder="e.g. St. Joseph Parish Hall, Tabuk Outreach..." required>',
            '        </div>',
            '        <div class="fog-sites-field">',
            '          <label for="fogSiteCategoryInput">Category</label>',
            `          <select id="fogSiteCategoryInput">${categoryOptionsHtml}</select>`,
            '        </div>',
            '        <div class="fog-sites-field">',
            '          <label for="fogSiteAreaInput">Area / City</label>',
            '          <input type="text" id="fogSiteAreaInput" maxlength="120" placeholder="e.g. Cebu City, Tabuk, Kalinga">',
            '        </div>',
            '        <div class="fog-sites-field">',
            '          <label for="fogSiteAddressInput">Address (Optional)</label>',
            '          <input type="text" id="fogSiteAddressInput" maxlength="300" placeholder="Street, barangay, landmark...">',
            '        </div>',
            '        <div class="fog-sites-field">',
            '          <label for="fogSiteSortInput">Sort Order</label>',
            '          <input type="number" id="fogSiteSortInput" min="0" max="99999" value="100">',
            '        </div>',
            '      </div>',
            '      <div class="fog-sites-form-actions">',
            '        <button type="submit" id="fogSiteSubmitBtn" class="btn btn-primary btn-sm">➕ Add Site</button>',
            '      </div>',
            '    </form>',
            '    <div id="fogSitesListContainer" class="fog-sites-list-section"></div>',
            '  </div>',
            '</div>'
        ].join('');

        document.body.appendChild(modal);
        return modal;
    }

    function setManagerStatus(message, tone = 'neutral') {
        state.statusMessage = message || '';
        state.statusTone = tone;
        const el = document.getElementById('fogSitesStatusBanner');
        if (!el) return;
        if (!message) {
            el.hidden = true;
            el.textContent = '';
            el.className = 'fog-sites-status-banner';
            return;
        }
        el.hidden = false;
        el.textContent = message;
        el.className = `fog-sites-status-banner${tone === 'success' ? ' is-success' : tone === 'error' ? ' is-error' : ''}`;
    }

    function resetSiteForm() {
        state.editingSiteId = null;
        const form = document.getElementById('fogSiteEditorForm');
        const heading = document.getElementById('fogSiteFormHeading');
        const submitBtn = document.getElementById('fogSiteSubmitBtn');
        const cancelBtn = document.getElementById('fogSiteCancelEditBtn');
        const catEl = document.getElementById('fogSiteCategoryInput');
        const sortEl = document.getElementById('fogSiteSortInput');
        if (form) form.reset();
        if (catEl) catEl.value = 'outreach_site';
        if (sortEl) sortEl.value = '100';
        if (heading) heading.textContent = 'Add New Site';
        if (submitBtn) submitBtn.textContent = '➕ Add Site';
        if (cancelBtn) cancelBtn.hidden = true;
    }

    function startEditSite(siteId) {
        const site = findSiteById(siteId);
        if (!site) return;
        state.editingSiteId = Number(site.id);
        const nameEl = document.getElementById('fogSiteNameInput');
        const catEl = document.getElementById('fogSiteCategoryInput');
        const areaEl = document.getElementById('fogSiteAreaInput');
        const addrEl = document.getElementById('fogSiteAddressInput');
        const sortEl = document.getElementById('fogSiteSortInput');
        const heading = document.getElementById('fogSiteFormHeading');
        const submitBtn = document.getElementById('fogSiteSubmitBtn');
        const cancelBtn = document.getElementById('fogSiteCancelEditBtn');

        if (nameEl) nameEl.value = site.name || '';
        if (catEl) catEl.value = site.category || 'outreach_site';
        if (areaEl) areaEl.value = site.area || '';
        if (addrEl) addrEl.value = site.address || '';
        if (sortEl) sortEl.value = String(site.sort_order == null ? 100 : site.sort_order);
        if (heading) heading.textContent = `Edit Site — ${site.name}`;
        if (submitBtn) submitBtn.textContent = '💾 Save Site';
        if (cancelBtn) cancelBtn.hidden = false;
        setManagerStatus('');
        if (nameEl && typeof nameEl.focus === 'function') nameEl.focus();
    }

    function renderSiteCardHtml(site) {
        const catLabel = SITE_CATEGORY_LABELS[site.category] || site.category_label || 'Outreach Site';
        const isActive = Boolean(site.is_active);
        const isHub = Boolean(site.is_default_hub);
        const toggleBtn = isHub
            ? ''
            : isActive
                ? `<button type="button" class="fog-site-action-btn fog-site-action-btn--warn" data-site-toggle-id="${Number(site.id)}" data-site-next-active="0">Deactivate</button>`
                : `<button type="button" class="fog-site-action-btn fog-site-action-btn--restore" data-site-toggle-id="${Number(site.id)}" data-site-next-active="1">Reactivate</button>`;

        return [
            `<div class="fog-site-row${isActive ? '' : ' is-inactive'}">`,
            '  <div class="fog-site-row__main">',
            '    <div class="fog-site-row__title-line">',
            `      <span class="fog-site-row__name">${escapeHtml(site.name)}</span>`,
            isHub ? '      <span class="fog-site-pill fog-site-pill--hub">★ Default Hub</span>' : '',
            !isActive ? '      <span class="fog-site-pill fog-site-pill--inactive">Inactive</span>' : '',
            '    </div>',
            '    <div class="fog-site-row__pills">',
            `      <span class="fog-site-pill">${escapeHtml(catLabel)}</span>`,
            site.area ? `      <span class="fog-site-pill">📍 ${escapeHtml(site.area)}</span>` : '',
            `      <span class="fog-site-pill">#${Number(site.sort_order == null ? 100 : site.sort_order)}</span>`,
            '    </div>',
            site.address ? `    <p class="fog-site-row__address">${escapeHtml(site.address)}</p>` : '',
            '  </div>',
            '  <div class="fog-site-row__actions">',
            `    <button type="button" class="fog-site-action-btn" data-site-edit-id="${Number(site.id)}">Edit</button>`,
            toggleBtn,
            '  </div>',
            '</div>'
        ].join('');
    }

    function renderSitesManagerList() {
        const container = document.getElementById('fogSitesListContainer');
        if (!container) return;

        const all = state.allSites || [];
        const active = all.filter(s => Boolean(s.is_active));
        const inactive = all.filter(s => !s.is_active);

        if (all.length === 0) {
            container.innerHTML = '<p class="fog-sites-modal-subtitle">No sites registered yet.</p>';
            return;
        }

        const parts = [];
        parts.push(`<div class="fog-sites-list-heading">Active Sites (${active.length})</div>`);
        parts.push(active.length > 0 ? active.map(renderSiteCardHtml).join('') : '<p class="fog-sites-modal-subtitle">No active sites.</p>');

        if (inactive.length > 0) {
            parts.push(`<div class="fog-sites-list-heading" style="margin-top:8px;">Inactive / Archived Sites (${inactive.length})</div>`);
            parts.push(inactive.map(renderSiteCardHtml).join(''));
        }

        container.innerHTML = parts.join('');
    }

    async function openSitesManager() {
        if (!canManageSites()) return;
        const modal = ensureSitesManagerModal();
        resetSiteForm();
        setManagerStatus('');
        modal.hidden = false;
        modal.classList.add('active');
        state.modalOpen = true;
        lockPageScroll();
        await fetchSites({ includeInactive: true, force: true });
        renderSitesManagerList();
    }

    function closeSitesManager() {
        const modal = document.getElementById('fogSitesManagerModal');
        if (modal) {
            modal.classList.remove('active');
            modal.hidden = true;
        }
        state.modalOpen = false;
        unlockPageScroll();
    }

    async function handleSiteFormSubmit(form) {
        const name = (document.getElementById('fogSiteNameInput')?.value || '').trim();
        const category = document.getElementById('fogSiteCategoryInput')?.value || 'outreach_site';
        const area = (document.getElementById('fogSiteAreaInput')?.value || '').trim();
        const address = (document.getElementById('fogSiteAddressInput')?.value || '').trim();
        const sortOrderRaw = document.getElementById('fogSiteSortInput')?.value;
        const sortOrder = sortOrderRaw === '' || sortOrderRaw == null ? 100 : Number(sortOrderRaw);

        if (!name) {
            setManagerStatus('Site name is required.', 'error');
            return;
        }

        const isEditing = Number.isInteger(state.editingSiteId) && state.editingSiteId > 0;
        const url = isEditing ? `/api/sites/${state.editingSiteId}` : '/api/sites';
        const method = isEditing ? 'PUT' : 'POST';

        try {
            const res = await fetch(url, {
                method,
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name,
                    category,
                    area,
                    address,
                    sort_order: Number.isFinite(sortOrder) ? sortOrder : 100
                })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setManagerStatus(data.error || 'Unable to save site.', 'error');
                return;
            }
            resetSiteForm();
            await fetchSites({ includeInactive: true, force: true });
            renderSitesManagerList();
            setManagerStatus(isEditing ? 'Site updated.' : 'Site added to registry.', 'success');
        } catch (_err) {
            setManagerStatus('Connection error while saving site.', 'error');
        }
    }

    async function handleSiteStatusToggle(siteId, nextActive) {
        try {
            const res = await fetch(`/api/sites/${Number(siteId)}/status`, {
                method: 'PATCH',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ is_active: nextActive ? 1 : 0 })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setManagerStatus(data.error || 'Unable to update site status.', 'error');
                return;
            }
            await fetchSites({ includeInactive: true, force: true });
            renderSitesManagerList();
            setManagerStatus(nextActive ? 'Site reactivated.' : 'Site deactivated (historical records preserved).', 'success');
        } catch (_err) {
            setManagerStatus('Connection error while updating site status.', 'error');
        }
    }

    function syncPermissionsUI() {
        const btn = document.getElementById('btnOpenSitesManager');
        if (btn) {
            btn.style.display = canManageSites() ? 'inline-flex' : 'none';
        }
    }

    // ------------------------------------------------------------------
    // 7. DELEGATED EVENT LISTENERS (ZERO INLINE HANDLERS)
    // ------------------------------------------------------------------
    function bindDelegatedEvents() {
        document.addEventListener('click', (event) => {
            const target = event.target;
            if (!target || typeof target.closest !== 'function') return;

            const actionBtn = target.closest('[data-site-action]');
            if (actionBtn) {
                const action = actionBtn.getAttribute('data-site-action');
                if (action === 'open-manager') {
                    event.preventDefault();
                    void openSitesManager();
                    return;
                }
                if (action === 'close-manager') {
                    event.preventDefault();
                    closeSitesManager();
                    return;
                }
                if (action === 'cancel-edit') {
                    event.preventDefault();
                    resetSiteForm();
                    setManagerStatus('');
                    return;
                }
            }

            if (target.id === 'fogSitesManagerModal') {
                closeSitesManager();
                return;
            }

            const editBtn = target.closest('[data-site-edit-id]');
            if (editBtn) {
                event.preventDefault();
                startEditSite(Number(editBtn.getAttribute('data-site-edit-id')));
                return;
            }

            const toggleBtn = target.closest('[data-site-toggle-id]');
            if (toggleBtn) {
                event.preventDefault();
                const id = Number(toggleBtn.getAttribute('data-site-toggle-id'));
                const nextActive = toggleBtn.getAttribute('data-site-next-active') === '1';
                void handleSiteStatusToggle(id, nextActive);
                return;
            }

            const clearAffilBtn = target.closest('[data-affil-clear]');
            if (clearAffilBtn) {
                event.preventDefault();
                const scope = clearAffilBtn.getAttribute('data-affil-clear');
                if (scope) {
                    setAffiliationScopeValue(scope, {
                        affiliation_type: null,
                        home_community_name: null,
                        home_site_id: null,
                        home_site_other: null
                    });
                }
            }
        });

        document.addEventListener('change', (event) => {
            const target = event.target;
            if (!target || typeof target.getAttribute !== 'function') return;

            const affilScope = target.getAttribute('data-affil-scope');
            if (affilScope) {
                syncAffiliationScopeUI(affilScope);
                return;
            }

            const siteScope = target.getAttribute('data-affil-site-select');
            if (siteScope) {
                syncAffiliationScopeUI(siteScope);
                return;
            }

            const eventSiteTarget = target.getAttribute('data-site-select');
            if (eventSiteTarget) {
                syncEventSitePicker(eventSiteTarget);
                return;
            }

            const dirFilter = target.getAttribute('data-site-dir-filter');
            if (dirFilter) {
                if (typeof window.loadDirectory === 'function') {
                    void window.loadDirectory(true);
                }
            }
        });

        document.addEventListener('submit', (event) => {
            const form = event.target;
            if (!form || typeof form.getAttribute !== 'function') return;
            if (form.getAttribute('data-site-form') === 'manager') {
                event.preventDefault();
                void handleSiteFormSubmit(form);
            }
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && state.modalOpen) {
                closeSitesManager();
            }
        });
    }

    function init() {
        if (state.initialized) return;
        state.initialized = true;
        bindDelegatedEvents();

        // Mount reusable affiliation panels across portal surfaces if host containers exist
        mountAffiliationPanel('walkinAffiliationHost', 'walkin', {
            required: false,
            compact: true,
            label: 'Community Status (Optional)',
            helper: 'Tap once so leaders know how to follow up.'
        });
        mountAffiliationPanel('preregReturnAffiliationHost', 'prereg-return', {
            required: true,
            compact: false,
            label: 'Community Status',
            helper: 'Please select the option that best describes you before confirming.'
        });
        mountAffiliationPanel('preregNewAffiliationHost', 'prereg-new', {
            required: true,
            compact: false,
            label: 'Community Status',
            helper: 'Please select the option that best describes you.'
        });
        mountAffiliationPanel('myProfileAffiliationHost', 'my-profile', {
            required: false,
            compact: false,
            allowClear: true,
            label: 'Community Status & Home Site'
        });
        mountAffiliationPanel('editMemberAffiliationHost', 'edit-member', {
            required: false,
            compact: false,
            allowClear: true,
            label: 'Community Status & Home Site'
        });
        mountAffiliationPanel('fastEditAffiliationHost', 'fast-edit', {
            required: false,
            compact: true,
            allowClear: true,
            label: 'Community Status & Home Site'
        });

        syncPermissionsUI();
        void loadSites({ includeInactive: false, force: false });

        if (typeof window.addEventListener === 'function') {
            window.addEventListener('fog:auth-ready', (evt) => {
                if (evt && evt.detail && evt.detail.authenticated === false) return;
                syncPermissionsUI();
                void loadSites({ includeInactive: false, force: true });
            });
            window.addEventListener('fog:auth-cleared', () => {
                state.loadedAll = false;
                syncPermissionsUI();
            });
            window.addEventListener('online', () => {
                void ensureLoaded({ includeInactive: false, force: false });
            });
        }

        Promise.resolve(window.authReady)
            .catch(() => null)
            .finally(() => {
                syncPermissionsUI();
                void loadSites({ includeInactive: false, force: true });
            });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    window.FogSites = {
        SITE_CATEGORY_OPTIONS,
        SITE_CATEGORY_LABELS,
        AFFILIATION_CHOICES,
        escapeHtml,
        neutralizeCsvValue,
        canManageSites,
        loadSites,
        ensureLoaded,
        fetchSites,
        getActiveSites,
        findSiteById,
        populateAllSiteSelects,
        renderAffiliationControlHtml,
        mountAffiliationPanel,
        syncAffiliationScopeUI,
        setAffiliationScopeValue,
        readAffiliationScope,
        formatAffiliationBadge,
        formatHomeSiteChip,
        resolveMemberHomeSiteText,
        syncEventSitePicker,
        readEventSiteSelection,
        applyEventSiteSelection,
        getDirectoryFilterParams,
        buildDirectoryQueryUrl,
        buildDirectoryExportUrl,
        openSitesManager,
        closeSitesManager,
        syncPermissionsUI
    };
})(window, document);
