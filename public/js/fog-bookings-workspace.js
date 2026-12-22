/* ==========================================================================
   FOG Center Booking Modal, Approver Queue, Blackouts/Milestones &
   Turnout Utilization Insights Workspace (Wave 2C-2)
   Registers extension hooks on window.FogCalendar
   ========================================================================== */
(function (window, document) {
    'use strict';

    const FogCal = window.FogCalendar;
    if (!FogCal) return;

    const escapeHtml = FogCal.escapeHtml;

    let cachedYouthDirectory = null;
    let youthLoadingPromise = null;

    const workspaceState = {
        activeTab: 'requests',
        bannerMessage: null,
        bannerType: 'success',
        pendingBookings: [],
        approvedBookings: [],
        myBookings: [],
        blackouts: [],
        milestones: [],
        insights: null,
        insightsRange: null
    };

    function pad2(n) {
        return String(n).padStart(2, '0');
    }

    function getManilaTodayYmd() {
        try {
            const parts = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Asia/Manila',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit'
            }).formatToParts(new Date());
            const map = {};
            parts.forEach(p => { map[p.type] = p.value; });
            return `${map.year}-${map.month}-${map.day}`;
        } catch (e) {
            const d = new Date();
            return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
        }
    }

    function getPresetDateRange(preset) {
        const todayYmd = getManilaTodayYmd();
        const parts = todayYmd.split('-').map(Number);
        const year = parts[0];
        const month = parts[1];
        const day = parts[2];

        if (preset === 'last90') {
            const end = new Date(year, month - 1, day);
            const start = new Date(year, month - 1, day - 89);
            return {
                start: `${start.getFullYear()}-${pad2(start.getMonth() + 1)}-${pad2(start.getDate())}`,
                end: `${end.getFullYear()}-${pad2(end.getMonth() + 1)}-${pad2(end.getDate())}`
            };
        }
        if (preset === 'year') {
            return { start: `${year}-01-01`, end: `${year}-12-31` };
        }
        const lastDay = new Date(year, month, 0).getDate();
        return {
            start: `${year}-${pad2(month)}-01`,
            end: `${year}-${pad2(month)}-${pad2(lastDay)}`
        };
    }

    function getCapabilities() {
        const feedCaps = (FogCal.state && FogCal.state.feedData && FogCal.state.feedData.capabilities) || {};
        const metaCaps = (FogCal.state && FogCal.state.metaData && FogCal.state.metaData.capabilities) || {};
        const hasPerm = typeof window.hasPerm === 'function' ? window.hasPerm : () => false;

        const canApproveBookings = feedCaps.canApproveBookings !== undefined
            ? Boolean(feedCaps.canApproveBookings)
            : (metaCaps.canApprove !== undefined ? Boolean(metaCaps.canApprove) : Boolean(hasPerm('approve_bookings')));
        const canRequestBookings = feedCaps.canRequestBookings !== undefined
            ? Boolean(feedCaps.canRequestBookings)
            : (metaCaps.canRequest !== undefined ? Boolean(metaCaps.canRequest) : Boolean(canApproveBookings || hasPerm('request_bookings')));
        const canAccessBookings = feedCaps.canAccessBookings !== undefined
            ? Boolean(feedCaps.canAccessBookings)
            : (metaCaps.canAccess !== undefined ? Boolean(metaCaps.canAccess) : Boolean(canRequestBookings || hasPerm('access_bookings')));

        return {
            canAccessBookings,
            canRequestBookings,
            canApproveBookings,
            canManageMilestones: Boolean(feedCaps.canManageMilestones || canApproveBookings || hasPerm('access_events')),
            canViewInsights: Boolean(feedCaps.canViewInsights || canApproveBookings || hasPerm('access_attendance'))
        };
    }

    const CANONICAL_MINISTRIES_FALLBACK = [
        'General/No Specific Ministry',
        'Seraphs',
        'JOY',
        'Shepherds',
        'Watchtower',
        'Levites',
        'VOW',
        'Bezalel',
        'MHYH',
        'Lighthouse',
        'Genesis',
        'Torchbearers',
        'Others/External'
    ].map(label => ({ key: label.toLowerCase().replace(/[^a-z0-9]+/g, '_'), label, ministry_id: null }));

    async function ensureMeta(forceRefresh) {
        if (!forceRefresh && FogCal.state && FogCal.state.metaData) return FogCal.state.metaData;
        if (!forceRefresh && typeof FogCal.ensureMetaLoaded === 'function') {
            const loaded = await FogCal.ensureMetaLoaded();
            if (loaded) return loaded;
        }
        try {
            const res = await fetch('/api/bookings/meta', { credentials: 'same-origin' });
            if (!res.ok) return null;
            const data = await res.json();
            if (FogCal.state) FogCal.state.metaData = data;
            return data;
        } catch (e) {
            return null;
        }
    }

    function addHoursToTime(hhmm, deltaHours) {
        const match = /^(\d{2}):(\d{2})/.exec(String(hhmm || ''));
        if (!match) return '11:00';
        const total = Math.min(23 * 60 + 30, Number(match[1]) * 60 + Number(match[2]) + deltaHours * 60);
        return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
    }

    async function ensureYouthDirectory() {
        if (cachedYouthDirectory) return cachedYouthDirectory;
        if (youthLoadingPromise) return youthLoadingPromise;

        youthLoadingPromise = fetch('/api/youth', { credentials: 'same-origin' })
            .then(async res => {
                if (!res.ok) return [];
                const rows = await res.json();
                const list = Array.isArray(rows) ? rows : (Array.isArray(rows && rows.youth) ? rows.youth : []);
                // Strictly non-PII { id, name }
                cachedYouthDirectory = list
                    .filter(r => r && r.id && r.name)
                    .map(r => ({ id: Number(r.id), name: String(r.name).trim() }))
                    .sort((a, b) => a.name.localeCompare(b.name));
                return cachedYouthDirectory;
            })
            .catch(() => [])
            .finally(() => { youthLoadingPromise = null; });

        return youthLoadingPromise;
    }

    function formatDateTimeHuman(dtStr) {
        if (!dtStr) return '';
        const str = String(dtStr).trim();
        const datePart = str.slice(0, 10);
        const timePart = str.slice(11, 16);
        if (!timePart) return datePart;
        const parts = timePart.split(':').map(Number);
        const period = parts[0] >= 12 ? 'PM' : 'AM';
        const h12 = parts[0] % 12 === 0 ? 12 : parts[0] % 12;
        return `${datePart} · ${h12}:${pad2(parts[1])} ${period}`;
    }

    function closeModalById(id) {
        const el = document.getElementById(id);
        if (el) el.remove();
    }

    /* ======================================================================
       1. Quick Review & Quick Cancel Actions
       ====================================================================== */

    async function handleQuickReview(bookingId, decision, explicitNotes) {
        const idNum = Number(bookingId);
        if (!idNum) return;
        if ((window.navigator && window.navigator.onLine === false) || window.koinoniaAuthStatus === 'offline-readonly') {
            const msg = 'Requires an internet connection — reconnect to use this feature.';
            setWorkspaceBanner(msg, 'error');
            if (typeof window.showOfflineNotice === 'function') window.showOfflineNotice(msg);
            return;
        }
        const verb = decision === 'approved' ? 'approve' : 'decline';

        let reviewNotes = typeof explicitNotes === 'string' ? explicitNotes.trim() : undefined;
        if (reviewNotes === undefined) {
            if (decision === 'rejected') {
                const entered = window.prompt('Optional reason for declining this booking:', '');
                if (entered === null) return;
                reviewNotes = entered.trim();
            } else {
                if (!window.confirm(`Approve FOG Center booking #${idNum}?`)) return;
                reviewNotes = '';
            }
        }

        try {
            const res = await fetch(`/api/bookings/${encodeURIComponent(idNum)}/review`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    decision,
                    review_notes: reviewNotes || undefined
                })
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                const msg = (data && data.error) || `Unable to ${verb} booking.`;
                setWorkspaceBanner(msg, 'error');
                if (!document.getElementById('fogWsModal')) alert(msg);
                return;
            }

            const linkedId = (data && data.booking && data.booking.event_id) || (data && data.linked_event_id) || null;
            const successMsg = decision === 'approved'
                ? (linkedId
                    ? `Booking #${idNum} approved and linked Portal Event #${linkedId} created for QR Check-In.`
                    : `Booking #${idNum} approved.`)
                : `Booking #${idNum} declined.`;

            setWorkspaceBanner(successMsg, 'success');
            if (typeof FogCal.refresh === 'function') FogCal.refresh();
            if (document.getElementById('fogWsModal')) {
                await refreshWorkspaceTab();
            } else {
                alert(successMsg);
            }
        } catch (e) {
            const msg = 'Unable to connect to the server while reviewing booking.';
            setWorkspaceBanner(msg, 'error');
            if (!document.getElementById('fogWsModal')) alert(msg);
        }
    }

    async function handleQuickCancel(bookingId) {
        const idNum = Number(bookingId);
        if (!idNum) return;
        if ((window.navigator && window.navigator.onLine === false) || window.koinoniaAuthStatus === 'offline-readonly') {
            const msg = 'Requires an internet connection — reconnect to use this feature.';
            setWorkspaceBanner(msg, 'error');
            if (typeof window.showOfflineNotice === 'function') window.showOfflineNotice(msg);
            return;
        }
        if (!window.confirm(`Cancel FOG Center booking #${idNum}? This frees up the time slot.`)) return;

        try {
            const res = await fetch(`/api/bookings/${encodeURIComponent(idNum)}/cancel`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' }
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                const msg = (data && data.error) || 'Unable to cancel booking.';
                setWorkspaceBanner(msg, 'error');
                if (!document.getElementById('fogWsModal')) alert(msg);
                return;
            }

            const msg = `Booking #${idNum} cancelled.`;
            setWorkspaceBanner(msg, 'success');
            if (typeof FogCal.refresh === 'function') FogCal.refresh();
            if (document.getElementById('fogWsModal')) {
                await refreshWorkspaceTab();
            }
        } catch (e) {
            const msg = 'Unable to connect to the server while cancelling booking.';
            setWorkspaceBanner(msg, 'error');
            if (!document.getElementById('fogWsModal')) alert(msg);
        }
    }

    function setWorkspaceBanner(message, type) {
        workspaceState.bannerMessage = message;
        workspaceState.bannerType = type || 'success';
    }

    /* ======================================================================
       2. Booking Request & Edit Modal
       ====================================================================== */

    async function openBookingModal(options) {
        const opts = options || {};
        const editingBooking = opts.booking || null;
        const preLinkedEvent = opts.linkedEvent && opts.linkedEvent.id ? opts.linkedEvent : null;
        const isEdit = Boolean(editingBooking && editingBooking.id);
        closeModalById('fogWsBookingModal');

        const [meta, youthList] = await Promise.all([ensureMeta(true), ensureYouthDirectory()]);
        const caps = getCapabilities();
        const spaces = (meta && Array.isArray(meta.spaces)) ? meta.spaces : [];
        const resources = (meta && Array.isArray(meta.resources)) ? meta.resources : [];
        const ministries = (meta && Array.isArray(meta.ministries) && meta.ministries.length > 0)
            ? meta.ministries
            : CANONICAL_MINISTRIES_FALLBACK;
        const linkableEventsRaw = (meta && Array.isArray(meta.linkableEvents)) ? meta.linkableEvents : [];

        // Build deduped list of selectable linkable events (including preLinkedEvent or currently linked event when editing)
        const linkableEventsMap = new Map();
        linkableEventsRaw.forEach(ev => {
            if (ev && ev.id) linkableEventsMap.set(Number(ev.id), ev);
        });
        if (preLinkedEvent) {
            linkableEventsMap.set(Number(preLinkedEvent.id), {
                id: Number(preLinkedEvent.id),
                name: preLinkedEvent.name || `Event #${preLinkedEvent.id}`,
                event_date: preLinkedEvent.event_date || '',
                time_start: preLinkedEvent.time_start || '',
                venue: preLinkedEvent.venue || ''
            });
        }
        if (isEdit && editingBooking.event_id && !linkableEventsMap.has(Number(editingBooking.event_id))) {
            linkableEventsMap.set(Number(editingBooking.event_id), {
                id: Number(editingBooking.event_id),
                name: `${editingBooking.title || 'Linked Event'} (Event #${editingBooking.event_id})`,
                event_date: String(editingBooking.start_at || '').slice(0, 10),
                time_start: String(editingBooking.start_at || '').slice(11, 16),
                venue: editingBooking.space_name || ''
            });
        }
        const linkableEvents = Array.from(linkableEventsMap.values());

        const defaultSpace = spaces[0] || { id: 1, name: 'FOG Ministry Center', location_label: 'FOG Center' };
        const initialTitle = isEdit
            ? (editingBooking.title || '')
            : (preLinkedEvent ? (preLinkedEvent.name || '') : '');
        const initialDate = isEdit
            ? String(editingBooking.start_at || '').slice(0, 10)
            : (preLinkedEvent && preLinkedEvent.event_date ? preLinkedEvent.event_date : (opts.date || getManilaTodayYmd()));
        const initialStartTime = isEdit && String(editingBooking.start_at || '').length >= 16
            ? String(editingBooking.start_at).slice(11, 16)
            : (preLinkedEvent && preLinkedEvent.time_start ? String(preLinkedEvent.time_start).slice(0, 5) : '09:00');
        const initialEndTime = isEdit && String(editingBooking.end_at || '').length >= 16
            ? String(editingBooking.end_at).slice(11, 16)
            : (preLinkedEvent && preLinkedEvent.time_start ? addHoursToTime(String(preLinkedEvent.time_start).slice(0, 5), 2) : '11:00');

        const selectedMinistryLabel = isEdit
            ? (editingBooking.ministry_label || editingBooking.ministry_name || 'General/No Specific Ministry')
            : 'General/No Specific Ministry';

        const initialEventMode = preLinkedEvent
            ? 'link_existing'
            : (isEdit
                ? (editingBooking.event_id ? 'link_existing' : (Number(editingBooking.create_linked_event) === 1 ? 'create_new' : 'none'))
                : 'create_new');
        const initialLinkedEventId = preLinkedEvent
            ? Number(preLinkedEvent.id)
            : (isEdit && editingBooking.event_id ? Number(editingBooking.event_id) : '');

        const selectedResourceIds = new Set(
            isEdit && Array.isArray(editingBooking.resource_ids)
                ? editingBooking.resource_ids.map(Number)
                : (isEdit && Array.isArray(editingBooking.resources)
                    ? editingBooking.resources.map(r => Number(r.resource_id || r.id))
                    : [])
        );

        const backdrop = document.createElement('div');
        backdrop.id = 'fogWsBookingModal';
        backdrop.className = 'fog-cal-modal-backdrop';
        backdrop.style.zIndex = '12100';

        const venueSectionHtml = spaces.length <= 1
            ? `
                <input type="hidden" name="space_id" value="${escapeHtml(isEdit ? editingBooking.space_id : defaultSpace.id)}">
                <div class="fog-ws-venue-banner">
                    <span aria-hidden="true" style="font-size:1.3rem;">🏢</span>
                    <div>
                        <strong>${escapeHtml(defaultSpace.name || 'FOG Ministry Center')} — FOG Center</strong>
                        <span>Primary Ministry Center Space</span>
                    </div>
                </div>
            `
            : `
                <div class="fog-ws-field">
                    <label class="fog-ws-label" for="fogWsSpaceSelect">Center Space *</label>
                    <select id="fogWsSpaceSelect" name="space_id" class="fog-ws-select" required>
                        ${spaces.map(sp => {
                            const selected = Number(isEdit ? editingBooking.space_id : defaultSpace.id) === Number(sp.id) ? 'selected' : '';
                            const label = sp.location_label ? `${sp.name} (${sp.location_label})` : sp.name;
                            return `<option value="${escapeHtml(sp.id)}" ${selected}>${escapeHtml(label)}</option>`;
                        }).join('')}
                    </select>
                </div>
            `;

        const ministryOptionsHtml = ministries.map(m => {
            const label = m.label || m.name || 'General/No Specific Ministry';
            const sel = label.toLowerCase() === String(selectedMinistryLabel).toLowerCase() ? 'selected' : '';
            const idAttr = m.ministry_id != null ? `data-ministry-id="${escapeHtml(m.ministry_id)}"` : '';
            return `<option value="${escapeHtml(label)}" ${idAttr} ${sel}>${escapeHtml(label)}</option>`;
        }).join('');

        const linkableEventsOptionsHtml = ['<option value="">— Select an existing Portal Event —</option>']
            .concat(linkableEvents.map(ev => {
                const sel = Number(initialLinkedEventId) === Number(ev.id) ? 'selected' : '';
                const dateInfo = ev.event_date ? `${ev.event_date}${ev.time_start ? ' @ ' + ev.time_start : ''}` : '';
                const optionLabel = dateInfo ? `${ev.name} (${dateInfo})` : ev.name;
                return `<option value="${escapeHtml(ev.id)}" ${sel}>${escapeHtml(optionLabel)}</option>`;
            })).join('');

        const bufferOptions = [0, 15, 30, 60];
        const renderBufferSelect = (name, id, currentVal) => `
            <select id="${escapeHtml(id)}" name="${escapeHtml(name)}" class="fog-ws-select">
                ${bufferOptions.map(mins => `<option value="${mins}" ${Number(currentVal || 0) === mins ? 'selected' : ''}>${mins === 0 ? 'None (0 min)' : `${mins} min`}</option>`).join('')}
            </select>
        `;

        const picDatalistHtml = youthList.map(y => `<option value="${escapeHtml(y.name)}"></option>`).join('');

        const resourcesHtml = resources.length > 0
            ? `
                <div class="fog-ws-field">
                    <span class="fog-ws-label">Shared Center Equipment</span>
                    <div class="fog-ws-check-grid">
                        ${resources.map(r => {
                            const checked = selectedResourceIds.has(Number(r.id)) ? 'checked' : '';
                            return `
                                <label class="fog-ws-check-item">
                                    <input type="checkbox" name="resource_ids" value="${escapeHtml(r.id)}" ${checked}>
                                    <span>${escapeHtml(r.name)}</span>
                                </label>
                            `;
                        }).join('')}
                    </div>
                </div>
            `
            : '';

        const recurringSectionHtml = !isEdit
            ? `
                <div class="fog-ws-recur-box">
                    <label class="fog-ws-toggle-row" style="padding:0; border:none; background:transparent;">
                        <input type="checkbox" id="fogWsRecurToggle" name="is_recurring">
                        <span><strong>Repeat Weekly</strong> — reserve this same slot across consecutive weeks (up to 12 weeks)</span>
                    </label>
                    <div id="fogWsRecurControls" style="display:none; flex-direction:column; gap:10px;">
                        <div class="fog-ws-form-grid fog-ws-form-grid--2" style="align-items:end;">
                            <div class="fog-ws-field">
                                <label class="fog-ws-label" for="fogWsRecurCount">Number of Weeks (1–12)</label>
                                <input id="fogWsRecurCount" name="recurrence_count" type="number" class="fog-ws-input" min="1" max="12" value="4">
                            </div>
                            <div class="fog-ws-field">
                                <button type="button" class="fog-cal-action-btn fog-cal-action-btn--accent" data-bm-action="preview-recurring">🔍 Preview Conflicts</button>
                            </div>
                        </div>
                        <div id="fogWsPreviewResults"></div>
                        <label class="fog-ws-toggle-row">
                            <input type="checkbox" id="fogWsSkipConflicts" name="skip_conflicts">
                            <span><strong>Skip conflicting dates</strong> — book all available occurrences automatically</span>
                        </label>
                    </div>
                </div>
            `
            : '';

        const autoApproveHtml = (!isEdit && caps.canApproveBookings)
            ? `
                <label class="fog-ws-toggle-row" style="background:#F0F9FF; border-color:#BAE6FD;">
                    <input type="checkbox" name="auto_approve" checked>
                    <span><strong>Auto-Approve immediately</strong> (Approver shortcut)</span>
                </label>
            `
            : '';

        const houseRulesChecked = isEdit ? true : false;

        backdrop.innerHTML = `
            <div class="fog-cal-modal-card" style="max-width:640px;" role="dialog" aria-modal="true" aria-labelledby="fogWsBookingModalTitle">
                <div class="fog-cal-modal-header">
                    <h3 id="fogWsBookingModalTitle" class="fog-cal-modal-title">${isEdit ? '✏️ Edit FOG Center Booking' : '➕ Book FOG Center'}</h3>
                    <button type="button" class="fog-cal-modal-close" data-bm-action="close" aria-label="Close">&times;</button>
                </div>
                <form id="fogWsBookingForm" class="fog-cal-modal-body" novalidate>
                    <div id="fogWsBookingAlert"></div>
                    ${venueSectionHtml}
                    <div class="fog-ws-form-grid fog-ws-form-grid--2">
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsTitle">Activity / Booking Title *</label>
                            <input id="fogWsTitle" name="title" type="text" class="fog-ws-input" maxlength="200" required placeholder="e.g., Worship Team Rehearsal" value="${escapeHtml(initialTitle)}">
                        </div>
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsMinistry">Ministry</label>
                            <select id="fogWsMinistry" name="ministry_label" class="fog-ws-select">${ministryOptionsHtml}</select>
                        </div>
                    </div>
                    <div class="fog-ws-field">
                        <label class="fog-ws-label" for="fogWsPurpose">Purpose / Notes</label>
                        <textarea id="fogWsPurpose" name="purpose" class="fog-ws-textarea" maxlength="500" placeholder="Brief description of the ministry gathering or setup needs...">${escapeHtml(isEdit ? (editingBooking.purpose || '') : '')}</textarea>
                    </div>
                    <div class="fog-ws-form-grid fog-ws-form-grid--3">
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsDate">Date *</label>
                            <input id="fogWsDate" name="date" type="date" class="fog-ws-input" required value="${escapeHtml(initialDate)}">
                        </div>
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsStartTime">Start Time *</label>
                            <input id="fogWsStartTime" name="start_time" type="time" class="fog-ws-input" required value="${escapeHtml(initialStartTime)}">
                        </div>
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsEndTime">End Time *</label>
                            <input id="fogWsEndTime" name="end_time" type="time" class="fog-ws-input" required value="${escapeHtml(initialEndTime)}">
                        </div>
                    </div>
                    <div class="fog-ws-form-grid fog-ws-form-grid--3">
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsSetup">Setup Buffer</label>
                            ${renderBufferSelect('setup_minutes', 'fogWsSetup', isEdit ? editingBooking.setup_minutes : 0)}
                        </div>
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsTeardown">Teardown Buffer</label>
                            ${renderBufferSelect('teardown_minutes', 'fogWsTeardown', isEdit ? editingBooking.teardown_minutes : 0)}
                        </div>
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsExpected">Expected Attendees</label>
                            <input id="fogWsExpected" name="expected_attendees" type="number" class="fog-ws-input" min="0" max="10000" value="${escapeHtml(isEdit ? (editingBooking.expected_attendees || 0) : 25)}">
                        </div>
                    </div>
                    <div class="fog-ws-form-grid fog-ws-form-grid--2">
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsPicInput">Person-in-Charge (PIC) *</label>
                            <input id="fogWsPicInput" name="pic_name" type="text" class="fog-ws-input" list="fogWsPicDatalist" required placeholder="Search member or type PIC name..." value="${escapeHtml(isEdit ? (editingBooking.pic_name || '') : '')}">
                            <datalist id="fogWsPicDatalist">${picDatalistHtml}</datalist>
                        </div>
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsVisibility">Calendar Visibility</label>
                            <select id="fogWsVisibility" name="visibility" class="fog-ws-select">
                                <option value="community" ${(!isEdit || editingBooking.visibility === 'community') ? 'selected' : ''}>Community Event</option>
                                <option value="internal" ${(isEdit && editingBooking.visibility === 'internal') ? 'selected' : ''}>Internal / Ministry-Only</option>
                            </select>
                        </div>
                    </div>
                    ${resourcesHtml}
                    ${recurringSectionHtml}
                    <div class="fog-ws-recur-box" style="background:#FFFFFF;">
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsEventMode">Portal Event Connection (Attendance &amp; QR Check-In)</label>
                            <select id="fogWsEventMode" name="event_connection_mode" class="fog-ws-select">
                                <option value="create_new" ${initialEventMode === 'create_new' ? 'selected' : ''}>✨ Create a new Portal Event upon approval</option>
                                <option value="link_existing" ${initialEventMode === 'link_existing' ? 'selected' : ''}>🔗 Link to an existing Portal Event</option>
                                <option value="none" ${initialEventMode === 'none' ? 'selected' : ''}>🔒 Internal Center Booking Only — no Portal Event</option>
                            </select>
                        </div>
                        <div id="fogWsLinkEventWrap" class="fog-ws-field" style="display:${initialEventMode === 'link_existing' ? 'flex' : 'none'};">
                            <label class="fog-ws-label" for="fogWsLinkedEventSelect">Select Portal Event to Link *</label>
                            <select id="fogWsLinkedEventSelect" name="event_id" class="fog-ws-select">${linkableEventsOptionsHtml}</select>
                            <p class="fog-cal-notice">Linking connects this room booking to the existing Portal Event with zero duplicate calendar cards.</p>
                        </div>
                    </div>
                    ${autoApproveHtml}
                    <label class="fog-ws-toggle-row" style="border-color:#FED7AA; background:#FFF7ED;">
                        <input type="checkbox" name="house_rules_accepted" ${houseRulesChecked ? 'checked' : ''} required>
                        <span><strong>House Rules Acknowledgement *:</strong> I agree to maintain cleanliness, return borrowed equipment, and vacate on time including teardown buffer.</span>
                    </label>
                </form>
                <div class="fog-cal-modal-footer">
                    <button type="button" class="fog-cal-action-btn" data-bm-action="close">Cancel</button>
                    <button type="submit" form="fogWsBookingForm" id="fogWsBookingSubmitBtn" class="fog-cal-action-btn fog-cal-action-btn--primary">${isEdit ? 'Save Changes' : 'Submit Booking Request'}</button>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);

        const form = backdrop.querySelector('#fogWsBookingForm');
        const alertBox = backdrop.querySelector('#fogWsBookingAlert');
        const recurToggle = backdrop.querySelector('#fogWsRecurToggle');
        const recurControls = backdrop.querySelector('#fogWsRecurControls');
        const eventModeSelect = backdrop.querySelector('#fogWsEventMode');
        const linkEventWrap = backdrop.querySelector('#fogWsLinkEventWrap');
        const linkedEventSelect = backdrop.querySelector('#fogWsLinkedEventSelect');

        if (recurToggle && recurControls) {
            recurToggle.addEventListener('change', () => {
                recurControls.style.display = recurToggle.checked ? 'flex' : 'none';
            });
        }

        if (eventModeSelect && linkEventWrap) {
            eventModeSelect.addEventListener('change', () => {
                linkEventWrap.style.display = eventModeSelect.value === 'link_existing' ? 'flex' : 'none';
            });
        }

        if (linkedEventSelect) {
            linkedEventSelect.addEventListener('change', () => {
                const chosenId = Number(linkedEventSelect.value);
                if (!chosenId) return;
                const ev = linkableEvents.find(item => Number(item.id) === chosenId);
                if (!ev) return;
                const titleInput = backdrop.querySelector('#fogWsTitle');
                const dateInput = backdrop.querySelector('#fogWsDate');
                const startInput = backdrop.querySelector('#fogWsStartTime');
                const endInput = backdrop.querySelector('#fogWsEndTime');
                if (titleInput && !titleInput.value.trim() && ev.name) titleInput.value = ev.name;
                if (dateInput && ev.event_date) dateInput.value = ev.event_date;
                if (startInput && ev.time_start) {
                    const hhmm = String(ev.time_start).slice(0, 5);
                    startInput.value = hhmm;
                    if (endInput) endInput.value = addHoursToTime(hhmm, 2);
                }
            });
        }

        function showFormError(message, conflicts) {
            let extra = '';
            if (Array.isArray(conflicts) && conflicts.length > 0) {
                const list = conflicts.map(c => {
                    const label = c.type === 'blackout' ? 'Blackout' : 'Approved Booking';
                    return `<li><strong>${escapeHtml(label)}:</strong> ${escapeHtml(c.title || 'Conflict')} (${escapeHtml(c.start_at || '')} – ${escapeHtml(c.end_at || '')})</li>`;
                }).join('');
                extra = `<ul style="margin:6px 0 0; padding-left:18px;">${list}</ul>`;
            }
            alertBox.innerHTML = `<div class="fog-ws-alert fog-ws-alert--error">${escapeHtml(message)}${extra}</div>`;
            alertBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }

        function buildPayloadFromForm() {
            const fd = new FormData(form);
            const dateVal = String(fd.get('date') || '').trim();
            const startTime = String(fd.get('start_time') || '').trim();
            const endTime = String(fd.get('end_time') || '').trim();
            const picName = String(fd.get('pic_name') || '').trim();
            const matchedYouth = picName
                ? youthList.find(y => y.name.toLowerCase() === picName.toLowerCase())
                : null;

            const resourceIds = [];
            form.querySelectorAll('input[name="resource_ids"]:checked').forEach(chk => {
                const n = Number(chk.value);
                if (n > 0) resourceIds.push(n);
            });

            const isRecurring = Boolean(recurToggle && recurToggle.checked);
            const recurCount = isRecurring ? Math.max(1, Math.min(12, Number(fd.get('recurrence_count')) || 1)) : 1;

            const ministrySelect = backdrop.querySelector('#fogWsMinistry');
            const selectedMinOpt = ministrySelect && ministrySelect.selectedOptions ? ministrySelect.selectedOptions[0] : null;
            const ministryLabel = String(fd.get('ministry_label') || 'General/No Specific Ministry').trim();
            const ministryIdAttr = selectedMinOpt ? selectedMinOpt.getAttribute('data-ministry-id') : null;
            const ministryId = ministryIdAttr ? Number(ministryIdAttr) : null;

            const eventMode = String(fd.get('event_connection_mode') || 'create_new');
            const selectedEventId = eventMode === 'link_existing' && fd.get('event_id')
                ? Number(fd.get('event_id'))
                : null;
            const createLinkedEvent = eventMode === 'create_new';

            return {
                space_id: Number(fd.get('space_id')) || defaultSpace.id,
                title: String(fd.get('title') || '').trim(),
                purpose: String(fd.get('purpose') || '').trim() || undefined,
                ministry_label: ministryLabel,
                ministry_id: ministryId,
                event_id: selectedEventId,
                start_at: dateVal && startTime ? `${dateVal} ${startTime}` : '',
                end_at: dateVal && endTime ? `${dateVal} ${endTime}` : '',
                setup_minutes: Number(fd.get('setup_minutes')) || 0,
                teardown_minutes: Number(fd.get('teardown_minutes')) || 0,
                expected_attendees: Number(fd.get('expected_attendees')) || 0,
                pic_youth_id: matchedYouth ? matchedYouth.id : null,
                pic_name: picName || undefined,
                resource_ids: resourceIds,
                visibility: String(fd.get('visibility') || 'community'),
                create_linked_event: createLinkedEvent,
                house_rules_accepted: Boolean(form.querySelector('input[name="house_rules_accepted"]')?.checked),
                recurrence_rule: isRecurring ? 'weekly' : 'none',
                recurrence_count: recurCount,
                skip_conflicts: Boolean(form.querySelector('input[name="skip_conflicts"]')?.checked),
                auto_approve: Boolean(form.querySelector('input[name="auto_approve"]')?.checked)
            };
        }

        async function runRecurringPreview() {
            const previewContainer = backdrop.querySelector('#fogWsPreviewResults');
            if (!previewContainer) return;
            const payload = buildPayloadFromForm();
            if (!payload.start_at || !payload.end_at) {
                showFormError('Please select a valid date, start time, and end time before previewing conflicts.');
                return;
            }
            alertBox.innerHTML = '';
            previewContainer.innerHTML = '<div class="fog-cal-notice">Checking availability across occurrences…</div>';

            try {
                const res = await fetch('/api/bookings/preview-recurring', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        space_id: payload.space_id,
                        start_at: payload.start_at,
                        end_at: payload.end_at,
                        setup_minutes: payload.setup_minutes,
                        teardown_minutes: payload.teardown_minutes,
                        recurrence_rule: payload.recurrence_rule,
                        recurrence_count: payload.recurrence_count
                    })
                });
                const data = await res.json().catch(() => null);
                if (!res.ok || !data) {
                    previewContainer.innerHTML = `<div class="fog-ws-alert fog-ws-alert--error">${escapeHtml((data && data.error) || 'Unable to preview conflicts.')}</div>`;
                    return;
                }

                const rowsHtml = (data.occurrences || []).map(occ => {
                    const pill = occ.available
                        ? '<span class="fog-ws-preview-pill fog-ws-preview-pill--ok">Available</span>'
                        : `<span class="fog-ws-preview-pill fog-ws-preview-pill--conflict">Conflict</span>`;
                    const conflictText = !occ.available && Array.isArray(occ.conflicts) && occ.conflicts.length > 0
                        ? `<div class="fog-cal-notice" style="width:100%; color:#B91C1C;">${occ.conflicts.map(c => `${escapeHtml(c.type === 'blackout' ? 'Blackout' : 'Booking')}: ${escapeHtml(c.title || 'Reserved')}`).join(' · ')}</div>`
                        : '';
                    return `
                        <div class="fog-ws-preview-row">
                            <span><strong>Week ${escapeHtml(occ.index + 1)}:</strong> ${escapeHtml(formatDateTimeHuman(occ.start_at))} – ${escapeHtml(String(occ.end_at || '').slice(11, 16))}</span>
                            ${pill}
                            ${conflictText}
                        </div>
                    `;
                }).join('');

                previewContainer.innerHTML = `
                    <div class="fog-cal-notice" style="margin-bottom:6px;">
                        ${escapeHtml(data.available_count)} available · ${escapeHtml(data.conflict_count)} ${data.conflict_count === 1 ? 'conflict' : 'conflicts'}
                    </div>
                    <div class="fog-ws-preview-list">${rowsHtml}</div>
                `;
            } catch (e) {
                previewContainer.innerHTML = '<div class="fog-ws-alert fog-ws-alert--error">Unable to connect to server for conflict preview.</div>';
            }
        }

        backdrop.addEventListener('click', evt => {
            if (evt.target === backdrop) {
                closeModalById('fogWsBookingModal');
                return;
            }
            const btn = evt.target.closest('[data-bm-action]');
            if (!btn) return;
            const action = btn.getAttribute('data-bm-action');
            if (action === 'close') closeModalById('fogWsBookingModal');
            if (action === 'preview-recurring') runRecurringPreview();
        });

        form.addEventListener('submit', async evt => {
            evt.preventDefault();
            alertBox.innerHTML = '';
            const payload = buildPayloadFromForm();

            if (!payload.title) return showFormError('Booking title is required.');
            if (!payload.start_at || !payload.end_at) return showFormError('Date, start time, and end time are required.');
            if (!payload.pic_name && !payload.pic_youth_id) {
                showFormError('Person-in-Charge (PIC) is required.');
                const picInput = backdrop.querySelector('#fogWsPicInput');
                if (picInput) picInput.focus();
                return;
            }
            if (eventModeSelect && eventModeSelect.value === 'link_existing' && !payload.event_id) {
                return showFormError('Please select an existing Portal Event to link.');
            }
            if (!payload.house_rules_accepted) return showFormError('You must accept the center house rules before submitting.');
            if ((window.navigator && window.navigator.onLine === false) || window.koinoniaAuthStatus === 'offline-readonly') {
                return showFormError('Requires an internet connection — reconnect to use this feature.');
            }

            const submitBtn = backdrop.querySelector('#fogWsBookingSubmitBtn');
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = isEdit ? 'Saving…' : 'Submitting…';
            }

            try {
                const url = isEdit ? `/api/bookings/${encodeURIComponent(editingBooking.id)}` : '/api/bookings';
                const method = isEdit ? 'PUT' : 'POST';
                const res = await fetch(url, {
                    method,
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                const data = await res.json().catch(() => null);
                if (!res.ok) {
                    if (submitBtn) {
                        submitBtn.disabled = false;
                        submitBtn.textContent = isEdit ? 'Save Changes' : 'Submit Booking Request';
                    }

                    // Extract structured conflict details for 409 Branded Schedule Conflict Popup
                    const rawConflicts = Array.isArray(data && data.conflicts) ? data.conflicts : [];
                    const flatConflicts = [];
                    rawConflicts.forEach(entry => {
                        if (entry && Array.isArray(entry.conflicts)) {
                            entry.conflicts.forEach(inner => flatConflicts.push(inner));
                        } else if (entry && entry.type) {
                            flatConflicts.push(entry);
                        }
                    });

                    if (res.status === 409 && flatConflicts.length > 0 && typeof FogCal.showBrandedPopup === 'function') {
                        const first = flatConflicts[0];
                        const isBlackout = first.type === 'blackout';
                        const conflictPic = first.pic_name || 'a Ministry Leader';
                        const summaryRows = isBlackout
                            ? [
                                { label: 'Blackout', value: first.title || 'Center Blackout' },
                                { label: 'Window', value: `${formatDateTimeHuman(first.start_at)} – ${formatDateTimeHuman(first.end_at)}` },
                                ...(first.reason ? [{ label: 'Reason', value: first.reason }] : [])
                            ]
                            : [
                                { label: 'Booking', value: first.title || 'Reserved Schedule' },
                                { label: 'Scheduled Time', value: `${formatDateTimeHuman(first.start_at)} – ${String(first.end_at || '').slice(11, 16)}` },
                                { label: 'Ministry', value: first.ministry_name || 'General/No Specific Ministry' },
                                { label: 'Person-in-Charge', value: conflictPic }
                            ];

                        FogCal.showBrandedPopup({
                            variant: 'conflict',
                            icon: isBlackout ? '🚫' : '📅',
                            title: isBlackout ? 'FOG Center Unavailable' : 'Schedule Already Booked',
                            message: isBlackout
                                ? 'The FOG Center is blocked during this date and time due to a scheduled center blackout. Please choose another available date and time.'
                                : `This date and time slot at the FOG Center is already reserved by ${conflictPic}. Please coordinate directly with ${conflictPic} if you need to adjust or share the schedule, or select another available date and time.`,
                            summaryRows,
                            actions: [
                                {
                                    label: '← Back & Choose Another Date/Time',
                                    primary: true,
                                    handler: ({ close }) => {
                                        close();
                                        const dateField = backdrop.querySelector('#fogWsDate');
                                        const startField = backdrop.querySelector('#fogWsStartTime');
                                        if (dateField) dateField.focus();
                                        else if (startField) startField.focus();
                                    }
                                }
                            ]
                        });
                        return;
                    }

                    showFormError((data && data.error) || 'Unable to save booking.', flatConflicts);
                    return;
                }

                closeModalById('fogWsBookingModal');
                if (typeof FogCal.refresh === 'function') FogCal.refresh();
                if (document.getElementById('fogWsModal')) {
                    setWorkspaceBanner(isEdit ? 'Booking updated successfully.' : 'Booking submitted successfully.', 'success');
                    await refreshWorkspaceTab();
                }

                // Branded Booking Confirmation Popup
                if (typeof FogCal.showBrandedPopup === 'function') {
                    const createdList = Array.isArray(data && data.bookings) ? data.bookings : (data && data.booking ? [data.booking] : []);
                    const primaryBooking = createdList[0] || {};
                    const isApproved = primaryBooking.status === 'approved';
                    const scheduleDisplay = createdList.length > 1
                        ? `${formatDateTimeHuman(primaryBooking.start_at)} (+${createdList.length - 1} more weekly dates)`
                        : `${formatDateTimeHuman(primaryBooking.start_at || payload.start_at)} – ${String(primaryBooking.end_at || payload.end_at).slice(11, 16)}`;

                    FogCal.showBrandedPopup({
                        variant: isApproved ? 'success' : 'pending',
                        icon: isApproved ? '✅' : '📨',
                        title: isEdit
                            ? 'Booking Updated'
                            : (isApproved ? 'Booking Confirmed' : 'Booking Request Submitted'),
                        message: isEdit
                            ? 'Your FOG Center booking details have been updated.'
                            : (isApproved
                                ? 'Approved and added to the FOG Center calendar.'
                                : 'Your request has been sent to the FOG Center approvers for review.'),
                        summaryRows: [
                            { label: 'Title', value: primaryBooking.title || payload.title },
                            { label: 'Venue', value: 'FOG Center' },
                            { label: 'Date & Time', value: scheduleDisplay },
                            { label: 'Ministry', value: primaryBooking.ministry_name || payload.ministry_label || 'General/No Specific Ministry' },
                            { label: 'Person-in-Charge', value: primaryBooking.pic_name || payload.pic_name || 'Assigned' }
                        ],
                        actions: [
                            {
                                label: 'Done & View Calendar',
                                primary: true,
                                handler: ({ close }) => {
                                    close();
                                    if (typeof FogCal.refresh === 'function') FogCal.refresh();
                                }
                            }
                        ]
                    });
                }
            } catch (e) {
                showFormError('Unable to connect to the server. Please try again.');
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = isEdit ? 'Save Changes' : 'Submit Booking Request';
                }
            }
        });
    }

    /* ======================================================================
       3. FOG Ministry Workspace Modal (Tabbed: Requests | Blackouts | Insights)
       ====================================================================== */

    async function loadRequestsTabData(caps) {
        if (caps.canApproveBookings) {
            const [pendingRes, approvedRes] = await Promise.all([
                fetch('/api/bookings?status=pending', { credentials: 'same-origin' }),
                fetch('/api/bookings?status=approved', { credentials: 'same-origin' })
            ]);
            const pendingJson = await pendingRes.json().catch(() => ({ bookings: [] }));
            const approvedJson = await approvedRes.json().catch(() => ({ bookings: [] }));
            workspaceState.pendingBookings = Array.isArray(pendingJson.bookings) ? pendingJson.bookings : [];
            workspaceState.approvedBookings = Array.isArray(approvedJson.bookings) ? approvedJson.bookings : [];
        } else {
            const myRes = await fetch('/api/bookings?mine=1', { credentials: 'same-origin' });
            const myJson = await myRes.json().catch(() => ({ bookings: [] }));
            workspaceState.myBookings = Array.isArray(myJson.bookings) ? myJson.bookings : [];
        }
    }

    async function loadBlackoutsTabData(caps) {
        const promises = [];
        if (caps.canAccessBookings) {
            promises.push(
                fetch('/api/bookings/blackouts', { credentials: 'same-origin' })
                    .then(r => r.json().catch(() => ({ blackouts: [] })))
                    .then(d => { workspaceState.blackouts = Array.isArray(d.blackouts) ? d.blackouts : []; })
            );
        }
        promises.push(
            fetch('/api/calendar/milestones', { credentials: 'same-origin' })
                .then(r => r.json().catch(() => ({ milestones: [] })))
                .then(d => { workspaceState.milestones = Array.isArray(d.milestones) ? d.milestones : []; })
        );
        await Promise.all(promises);
    }

    async function loadInsightsTabData() {
        if (!workspaceState.insightsRange) {
            workspaceState.insightsRange = getPresetDateRange('month');
        }
        const { start, end } = workspaceState.insightsRange;
        const res = await fetch(`/api/bookings/insights?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`, {
            credentials: 'same-origin'
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
            workspaceState.insights = { error: (data && data.error) || 'Unable to load insights.' };
            return;
        }
        workspaceState.insights = data;
    }

    function renderBookingCardForWorkspace(b, mode, caps) {
        const statusKey = b.status === 'approved'
            ? 'booking-approved'
            : (b.status === 'pending' ? 'booking-pending' : 'booking-rejected');
        const statusLabel = b.status === 'approved'
            ? 'Approved'
            : (b.status === 'pending' ? 'Pending' : (b.status === 'rejected' ? 'Rejected' : 'Cancelled'));

        const resources = Array.isArray(b.resources) ? b.resources : [];
        const badges = [];
        if (b.ministry_name) badges.push(`<span class="fog-cal-mini-chip fog-cal-mini-chip--ministry">🏛️ ${escapeHtml(b.ministry_name)}</span>`);
        if (Number(b.expected_attendees) > 0) badges.push(`<span class="fog-cal-mini-chip">👥 ${escapeHtml(b.expected_attendees)} expected</span>`);
        if (Number(b.create_linked_event) === 1 || b.event_id) {
            badges.push(`<span class="fog-cal-mini-chip">🎟️ ${b.event_id ? `Linked Event #${escapeHtml(b.event_id)}` : 'Auto-Create Event on Approval'}</span>`);
        }
        resources.forEach(r => {
            badges.push(`<span class="fog-cal-mini-chip">🎛️ ${escapeHtml(r.name || r.slug || 'Equipment')}</span>`);
        });

        let controlsHtml = '';
        if (mode === 'pending-approver') {
            controlsHtml = `
                <div class="fog-ws-review-row">
                    <input type="text" class="fog-ws-review-input" data-review-notes-for="${escapeHtml(b.id)}" placeholder="Optional review notes…">
                    <button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm fog-cal-action-btn--accent" data-ws-action="review-booking" data-booking-id="${escapeHtml(b.id)}" data-decision="approved">✓ Approve</button>
                    <button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm fog-cal-action-btn--danger" data-ws-action="review-booking" data-booking-id="${escapeHtml(b.id)}" data-decision="rejected">✕ Decline</button>
                </div>
            `;
        } else {
            const btns = [];
            const preregIds = (FogCal.state && FogCal.state.feedData && Array.isArray(FogCal.state.feedData.myPreregisteredEventIds))
                ? FogCal.state.feedData.myPreregisteredEventIds.map(Number)
                : [];
            const canManageEventDetails = typeof window.hasPerm === 'function' && (
                window.hasPerm('access_events') ||
                window.hasPerm('access_checkin') ||
                window.hasPerm('edit_entries')
            );
            if (b.event_id) {
                const isPrereg = preregIds.includes(Number(b.event_id));
                btns.push(`<button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm ${isPrereg ? 'fog-cal-action-btn--accent' : 'fog-cal-action-btn--primary'}" data-ws-action="self-preregister" data-event-id="${escapeHtml(b.event_id)}" data-event-title="${escapeHtml(b.title || 'Community Event')}">${isPrereg ? '✅ Pre-Registered' : '✨ Pre-Register'}</button>`);
                if (canManageEventDetails) {
                    btns.push(`<button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm" data-ws-action="open-event" data-event-id="${escapeHtml(b.event_id)}">⚙️ Details</button>`);
                }
            }
            if (b.status === 'pending' || (b.status === 'approved' && caps.canApproveBookings)) {
                btns.push(`<button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm" data-ws-action="edit-booking" data-booking-id="${escapeHtml(b.id)}">✏️ Edit</button>`);
            }
            if (b.status === 'pending' || b.status === 'approved') {
                btns.push(`<button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm fog-cal-action-btn--danger" data-ws-action="cancel-booking" data-booking-id="${escapeHtml(b.id)}">Cancel</button>`);
            }
            if (btns.length > 0) {
                controlsHtml = `<div class="fog-cal-item-actions">${btns.join('')}</div>`;
            }
        }

        return `
            <article class="fog-cal-item-card fog-cal-item-card--${escapeHtml(statusKey)}">
                <div class="fog-cal-item-top">
                    <h4 class="fog-cal-item-title">${escapeHtml(b.title || 'Untitled Booking')}</h4>
                    <span class="fog-cal-status-pill fog-cal-status-pill--${escapeHtml(statusKey)}">${escapeHtml(statusLabel)}</span>
                </div>
                <div class="fog-cal-item-meta">
                    <span>🕒 ${escapeHtml(formatDateTimeHuman(b.start_at))} – ${escapeHtml(String(b.end_at || '').slice(11, 16))}</span>
                    ${b.space_name ? `<span>📍 ${escapeHtml(b.space_name)}</span>` : ''}
                    ${b.pic_name ? `<span>👤 PIC: ${escapeHtml(b.pic_name)}</span>` : ''}
                </div>
                ${badges.length > 0 ? `<div class="fog-cal-badges-row">${badges.join('')}</div>` : ''}
                ${b.purpose ? `<p class="fog-cal-item-notes">${escapeHtml(b.purpose)}</p>` : ''}
                ${b.review_notes ? `<p class="fog-cal-item-notes"><strong>Reviewer Note:</strong> ${escapeHtml(b.review_notes)}</p>` : ''}
                ${controlsHtml}
            </article>
        `;
    }

    function renderRequestsTabHtml(caps) {
        if (caps.canApproveBookings) {
            const pendingHtml = workspaceState.pendingBookings.length > 0
                ? workspaceState.pendingBookings.map(b => renderBookingCardForWorkspace(b, 'pending-approver', caps)).join('')
                : '<div class="fog-cal-loading">No pending booking requests awaiting approval.</div>';

            const approvedHtml = workspaceState.approvedBookings.length > 0
                ? workspaceState.approvedBookings.map(b => renderBookingCardForWorkspace(b, 'approved-list', caps)).join('')
                : '<div class="fog-cal-loading">No approved bookings scheduled yet.</div>';

            return `
                <div class="fog-ws-section-title">
                    <span>Pending Approvals (${escapeHtml(workspaceState.pendingBookings.length)})</span>
                    <button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm fog-cal-action-btn--primary" data-ws-action="new-booking">➕ New Booking</button>
                </div>
                <div class="fog-ws-queue-list">${pendingHtml}</div>
                <div class="fog-ws-section-title" style="margin-top:16px;">
                    <span>Upcoming Approved (${escapeHtml(workspaceState.approvedBookings.length)})</span>
                </div>
                <div class="fog-ws-queue-list">${approvedHtml}</div>
            `;
        }

        const myHtml = workspaceState.myBookings.length > 0
            ? workspaceState.myBookings.map(b => renderBookingCardForWorkspace(b, 'my-list', caps)).join('')
            : '<div class="fog-cal-loading">You have not submitted any FOG Center booking requests yet.</div>';

        return `
            <div class="fog-ws-section-title">
                <span>My Booking Requests (${escapeHtml(workspaceState.myBookings.length)})</span>
                ${caps.canRequestBookings ? '<button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm fog-cal-action-btn--primary" data-ws-action="new-booking">➕ New Request</button>' : ''}
            </div>
            <div class="fog-ws-queue-list">${myHtml}</div>
        `;
    }

    function renderBlackoutsTabHtml(caps) {
        const today = getManilaTodayYmd();

        const blackoutsSection = caps.canApproveBookings
            ? `
                <div class="fog-ws-subcard">
                    <h4>🚫 Center Blackouts</h4>
                    <form id="fogWsBlackoutForm" class="fog-ws-form-grid">
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsBlkTitle">Blackout Title *</label>
                            <input id="fogWsBlkTitle" name="title" type="text" class="fog-ws-input" required placeholder="e.g., Facility Maintenance">
                        </div>
                        <div class="fog-ws-form-grid fog-ws-form-grid--2">
                            <div class="fog-ws-field">
                                <label class="fog-ws-label" for="fogWsBlkStartDate">Start Date *</label>
                                <input id="fogWsBlkStartDate" name="start_date" type="date" class="fog-ws-input" required value="${escapeHtml(today)}">
                            </div>
                            <div class="fog-ws-field">
                                <label class="fog-ws-label" for="fogWsBlkStartTime">Start Time *</label>
                                <input id="fogWsBlkStartTime" name="start_time" type="time" class="fog-ws-input" required value="08:00">
                            </div>
                        </div>
                        <div class="fog-ws-form-grid fog-ws-form-grid--2">
                            <div class="fog-ws-field">
                                <label class="fog-ws-label" for="fogWsBlkEndDate">End Date *</label>
                                <input id="fogWsBlkEndDate" name="end_date" type="date" class="fog-ws-input" required value="${escapeHtml(today)}">
                            </div>
                            <div class="fog-ws-field">
                                <label class="fog-ws-label" for="fogWsBlkEndTime">End Time *</label>
                                <input id="fogWsBlkEndTime" name="end_time" type="time" class="fog-ws-input" required value="18:00">
                            </div>
                        </div>
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsBlkReason">Reason</label>
                            <input id="fogWsBlkReason" name="reason" type="text" class="fog-ws-input" placeholder="Optional explanation">
                        </div>
                        <button type="submit" class="fog-cal-action-btn fog-cal-action-btn--danger">Add Blackout</button>
                    </form>
                    <div class="fog-ws-queue-list">
                        ${workspaceState.blackouts.length > 0
                            ? workspaceState.blackouts.map(blk => `
                                <div class="fog-ws-mini-row">
                                    <div>
                                        <strong>${escapeHtml(blk.title)}</strong>
                                        <div class="fog-cal-notice">${escapeHtml(formatDateTimeHuman(blk.start_at))} – ${escapeHtml(formatDateTimeHuman(blk.end_at))}</div>
                                        ${blk.reason ? `<div class="fog-cal-notice">${escapeHtml(blk.reason)}</div>` : ''}
                                    </div>
                                    <button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm fog-cal-action-btn--danger" data-ws-action="delete-blackout" data-id="${escapeHtml(blk.id)}">Delete</button>
                                </div>
                            `).join('')
                            : '<div class="fog-cal-notice">No center blackouts configured.</div>'}
                    </div>
                </div>
            `
            : '';

        const milestonesSection = caps.canManageMilestones
            ? `
                <div class="fog-ws-subcard">
                    <h4>✨ Liturgical &amp; Community Milestones</h4>
                    <form id="fogWsMilestoneForm" class="fog-ws-form-grid">
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsMsTitle">Milestone Title *</label>
                            <input id="fogWsMsTitle" name="title" type="text" class="fog-ws-input" required placeholder="e.g., Feast of Pentecost">
                        </div>
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsMsCat">Category *</label>
                            <select id="fogWsMsCat" name="category" class="fog-ws-select">
                                <option value="liturgical">Liturgical</option>
                                <option value="community">Community</option>
                                <option value="prayer">Prayer</option>
                                <option value="alpha">Alpha</option>
                            </select>
                        </div>
                        <div class="fog-ws-form-grid fog-ws-form-grid--2">
                            <div class="fog-ws-field">
                                <label class="fog-ws-label" for="fogWsMsStart">Start Date *</label>
                                <input id="fogWsMsStart" name="start_date" type="date" class="fog-ws-input" required value="${escapeHtml(today)}">
                            </div>
                            <div class="fog-ws-field">
                                <label class="fog-ws-label" for="fogWsMsEnd">End Date</label>
                                <input id="fogWsMsEnd" name="end_date" type="date" class="fog-ws-input" value="${escapeHtml(today)}">
                            </div>
                        </div>
                        <div class="fog-ws-field">
                            <label class="fog-ws-label" for="fogWsMsNotes">Notes</label>
                            <input id="fogWsMsNotes" name="notes" type="text" class="fog-ws-input" placeholder="Optional details">
                        </div>
                        <button type="submit" class="fog-cal-action-btn fog-cal-action-btn--primary">Add Milestone</button>
                    </form>
                    <div class="fog-ws-queue-list">
                        ${workspaceState.milestones.length > 0
                            ? workspaceState.milestones.map(m => `
                                <div class="fog-ws-mini-row">
                                    <div>
                                        <strong>${escapeHtml(m.title)}</strong> <span class="fog-cal-status-pill fog-cal-status-pill--milestone">${escapeHtml(m.category)}</span>
                                        <div class="fog-cal-notice">${escapeHtml(m.start_date)}${m.end_date && m.end_date !== m.start_date ? ` to ${escapeHtml(m.end_date)}` : ''}</div>
                                        ${m.notes ? `<div class="fog-cal-notice">${escapeHtml(m.notes)}</div>` : ''}
                                    </div>
                                    <button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm fog-cal-action-btn--danger" data-ws-action="delete-milestone" data-id="${escapeHtml(m.id)}">Delete</button>
                                </div>
                            `).join('')
                            : '<div class="fog-cal-notice">No milestones added yet.</div>'}
                    </div>
                </div>
            `
            : '';

        return `<div class="fog-ws-dual-panel">${blackoutsSection}${milestonesSection}</div>`;
    }

    function renderInsightsTabHtml() {
        const range = workspaceState.insightsRange || getPresetDateRange('month');
        const data = workspaceState.insights;

        const headerBar = `
            <div class="fog-ws-insights-bar">
                <div class="fog-cal-scope-pills">
                    <button type="button" class="fog-cal-chip" data-ws-action="insights-preset" data-preset="month">This Month</button>
                    <button type="button" class="fog-cal-chip" data-ws-action="insights-preset" data-preset="last90">Last 90 Days</button>
                    <button type="button" class="fog-cal-chip" data-ws-action="insights-preset" data-preset="year">This Year</button>
                </div>
                <form id="fogWsInsightsRangeForm" style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                    <input type="date" name="start" class="fog-ws-input" style="width:auto;" value="${escapeHtml(range.start)}" required>
                    <span class="fog-cal-notice">to</span>
                    <input type="date" name="end" class="fog-ws-input" style="width:auto;" value="${escapeHtml(range.end)}" required>
                    <button type="submit" class="fog-cal-action-btn fog-cal-action-btn--sm">Apply</button>
                </form>
            </div>
        `;

        if (!data) return `${headerBar}<div class="fog-cal-loading">Loading utilization insights…</div>`;
        if (data.error) return `${headerBar}<div class="fog-ws-alert fog-ws-alert--error">${escapeHtml(data.error)}</div>`;

        const s = data.summary || {};
        const byMinistry = Array.isArray(data.byMinistry) ? data.byMinistry : [];
        const byWeekday = Array.isArray(data.byWeekday) ? data.byWeekday : [];
        const linkedComparison = Array.isArray(data.linkedComparison) ? data.linkedComparison : [];

        const maxMinHours = Math.max(1, ...byMinistry.map(m => Number(m.bookedHours) || 0));
        const maxDayCount = Math.max(1, ...byWeekday.map(d => Number(d.bookingsCount) || 0));

        const ministryBarsHtml = byMinistry.length > 0
            ? byMinistry.map(m => {
                const pct = Math.min(100, Math.round(((Number(m.bookedHours) || 0) / maxMinHours) * 100));
                return `
                    <div class="fog-ws-bar-row">
                        <div class="fog-ws-bar-meta">
                            <strong>${escapeHtml(m.ministryName)}</strong>
                            <span>${escapeHtml(m.bookingsCount)} bookings · ${escapeHtml(m.bookedHours)} hrs</span>
                        </div>
                        <div class="fog-ws-bar-track"><div class="fog-ws-bar-fill" style="width:${escapeHtml(pct)}%;"></div></div>
                    </div>
                `;
            }).join('')
            : '<div class="fog-cal-notice">No approved ministry bookings in this date range.</div>';

        const weekdayBarsHtml = byWeekday.map(d => {
            const pct = Math.min(100, Math.round(((Number(d.bookingsCount) || 0) / maxDayCount) * 100));
            return `
                <div class="fog-ws-bar-row">
                    <div class="fog-ws-bar-meta">
                        <strong>${escapeHtml(d.day)}</strong>
                        <span>${escapeHtml(d.bookingsCount)} · ${escapeHtml(d.bookedHours)} hrs</span>
                    </div>
                    <div class="fog-ws-bar-track"><div class="fog-ws-bar-fill fog-ws-bar-fill--blue" style="width:${escapeHtml(pct)}%;"></div></div>
                </div>
            `;
        }).join('');

        const comparisonRowsHtml = linkedComparison.length > 0
            ? linkedComparison.map(row => {
                const varianceNum = Number(row.variance) || 0;
                const varClass = varianceNum >= 0 ? 'fog-ws-variance--pos' : 'fog-ws-variance--neg';
                const varLabel = varianceNum > 0 ? `+${varianceNum}` : String(varianceNum);
                return `
                    <tr>
                        <td><strong>${escapeHtml(row.title)}</strong></td>
                        <td>${escapeHtml(String(row.startAt || '').slice(0, 10))}</td>
                        <td>${escapeHtml(row.ministryName)}</td>
                        <td>${escapeHtml(row.expectedAttendees)}</td>
                        <td>${escapeHtml(row.actualCheckins)}</td>
                        <td class="${varClass}">${escapeHtml(varLabel)}</td>
                        <td><button type="button" class="fog-cal-action-btn fog-cal-action-btn--sm" data-ws-action="open-event" data-event-id="${escapeHtml(row.eventId)}">Open Event</button></td>
                    </tr>
                `;
            }).join('')
            : '<tr><td colspan="7" style="text-align:center; color:var(--fog-cal-text-muted); padding:16px;">No linked portal events in this date range.</td></tr>';

        return `
            ${headerBar}
            <div class="fog-ws-kpi-grid">
                <div class="fog-ws-kpi-card">
                    <div class="fog-ws-kpi-label">Approved Bookings</div>
                    <div class="fog-ws-kpi-value">${escapeHtml(s.totalBookings || 0)}</div>
                    <div class="fog-ws-kpi-sub">${escapeHtml(s.pendingCount || 0)} currently pending</div>
                </div>
                <div class="fog-ws-kpi-card">
                    <div class="fog-ws-kpi-label">Total Booked Hours</div>
                    <div class="fog-ws-kpi-value">${escapeHtml(s.totalBookedHours || 0)}h</div>
                    <div class="fog-ws-kpi-sub">${escapeHtml(s.linkedEventsCount || 0)} linked QR events</div>
                </div>
                <div class="fog-ws-kpi-card">
                    <div class="fog-ws-kpi-label">Expected vs. Actual</div>
                    <div class="fog-ws-kpi-value">${escapeHtml(s.totalActualCheckins || 0)} / ${escapeHtml(s.totalExpectedAttendees || 0)}</div>
                    <div class="fog-ws-kpi-sub">QR check-ins vs. expected</div>
                </div>
                <div class="fog-ws-kpi-card">
                    <div class="fog-ws-kpi-label">Turnout Rate</div>
                    <div class="fog-ws-kpi-value">${escapeHtml(s.turnoutRatePct || 0)}%</div>
                    <div class="fog-ws-kpi-sub">Linked event attendance</div>
                </div>
            </div>
            <div class="fog-ws-dual-panel">
                <div class="fog-ws-subcard">
                    <h4>🏛️ Ministry Utilization</h4>
                    <div class="fog-ws-bar-list">${ministryBarsHtml}</div>
                </div>
                <div class="fog-ws-subcard">
                    <h4>📆 Weekday Distribution</h4>
                    <div class="fog-ws-bar-list">${weekdayBarsHtml}</div>
                </div>
            </div>
            <div>
                <div class="fog-ws-section-title"><span>Booked vs. Actual QR Check-Ins</span></div>
                <div class="fog-ws-table-wrap">
                    <table class="fog-ws-table">
                        <thead>
                            <tr>
                                <th>Event / Booking</th>
                                <th>Date</th>
                                <th>Ministry</th>
                                <th>Expected</th>
                                <th>Actual</th>
                                <th>Variance</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody>${comparisonRowsHtml}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    function renderWorkspaceModalShell(backdrop, loading) {
        const caps = getCapabilities();
        const tabs = [
            { id: 'requests', label: caps.canApproveBookings ? 'Approvals & Requests' : 'My Requests' }
        ];
        if (caps.canApproveBookings || caps.canManageMilestones) {
            tabs.push({ id: 'blackouts', label: 'Blackouts & Milestones' });
        }
        if (caps.canViewInsights) {
            tabs.push({ id: 'insights', label: 'Turnout & Utilization Insights' });
        }

        const bannerHtml = workspaceState.bannerMessage
            ? `<div class="fog-ws-alert fog-ws-alert--${workspaceState.bannerType === 'error' ? 'error' : 'success'}">${escapeHtml(workspaceState.bannerMessage)}</div>`
            : '';

        let bodyHtml = '<div class="fog-cal-loading">Loading FOG Ministry Workspace…</div>';
        if (!loading) {
            if (workspaceState.activeTab === 'blackouts') {
                bodyHtml = renderBlackoutsTabHtml(caps);
            } else if (workspaceState.activeTab === 'insights') {
                bodyHtml = renderInsightsTabHtml();
            } else {
                bodyHtml = renderRequestsTabHtml(caps);
            }
        }

        backdrop.innerHTML = `
            <div class="fog-cal-modal-card fog-cal-modal-card--wide" role="dialog" aria-modal="true" aria-labelledby="fogWsModalTitle">
                <div class="fog-cal-modal-header">
                    <h3 id="fogWsModalTitle" class="fog-cal-modal-title">🏢 FOG Ministry Workspace</h3>
                    <button type="button" class="fog-cal-modal-close" data-ws-action="close" aria-label="Close">&times;</button>
                </div>
                <div class="fog-ws-tabs" role="tablist">
                    ${tabs.map(t => `<button type="button" role="tab" aria-selected="${workspaceState.activeTab === t.id}" class="fog-ws-tab-btn ${workspaceState.activeTab === t.id ? 'is-active' : ''}" data-ws-action="switch-tab" data-tab="${escapeHtml(t.id)}">${escapeHtml(t.label)}</button>`).join('')}
                </div>
                <div class="fog-cal-modal-body">
                    ${bannerHtml}
                    ${bodyHtml}
                </div>
            </div>
        `;
    }

    async function refreshWorkspaceTab() {
        const backdrop = document.getElementById('fogWsModal');
        if (!backdrop) return;
        const caps = getCapabilities();
        renderWorkspaceModalShell(backdrop, true);

        if (workspaceState.activeTab === 'blackouts') {
            await loadBlackoutsTabData(caps);
        } else if (workspaceState.activeTab === 'insights') {
            await loadInsightsTabData();
        } else {
            await loadRequestsTabData(caps);
        }

        if (document.body.contains(backdrop)) {
            renderWorkspaceModalShell(backdrop, false);
        }
    }

    async function openIecWorkspace(initialTabOrOpts) {
        closeModalById('fogWsModal');
        await ensureMeta();

        const caps = getCapabilities();
        let tab = typeof initialTabOrOpts === 'string'
            ? initialTabOrOpts
            : (initialTabOrOpts && initialTabOrOpts.tab) || 'requests';

        if (tab === 'blackouts' && !caps.canApproveBookings && !caps.canManageMilestones) tab = 'requests';
        if (tab === 'insights' && !caps.canViewInsights) tab = 'requests';

        workspaceState.activeTab = tab;
        workspaceState.bannerMessage = null;

        const backdrop = document.createElement('div');
        backdrop.id = 'fogWsModal';
        backdrop.className = 'fog-cal-modal-backdrop';
        document.body.appendChild(backdrop);

        backdrop.addEventListener('click', async evt => {
            if (evt.target === backdrop) {
                closeModalById('fogWsModal');
                return;
            }
            const btn = evt.target.closest('[data-ws-action]');
            if (!btn) return;
            const action = btn.getAttribute('data-ws-action');

            if (action === 'close') {
                closeModalById('fogWsModal');
                return;
            }
            if (action === 'switch-tab') {
                const nextTab = btn.getAttribute('data-tab') || 'requests';
                workspaceState.activeTab = nextTab;
                workspaceState.bannerMessage = null;
                await refreshWorkspaceTab();
                return;
            }
            if (action === 'new-booking') {
                openBookingModal({ date: getManilaTodayYmd() });
                return;
            }
            if (action === 'self-preregister') {
                const eventId = Number(btn.getAttribute('data-event-id'));
                const eventTitle = btn.getAttribute('data-event-title') || 'Community Event';
                if (eventId && typeof FogCal.handleSelfPreregister === 'function') {
                    await FogCal.handleSelfPreregister(eventId, eventTitle);
                }
                return;
            }
            if (action === 'open-event') {
                const eventId = Number(btn.getAttribute('data-event-id'));
                if (eventId && typeof window.openAnalyticsModal === 'function') {
                    window.openAnalyticsModal(eventId);
                }
                return;
            }
            if (action === 'review-booking') {
                const bookingId = Number(btn.getAttribute('data-booking-id'));
                const decision = btn.getAttribute('data-decision');
                const noteInput = backdrop.querySelector(`[data-review-notes-for="${bookingId}"]`);
                const notes = noteInput ? noteInput.value.trim() : '';
                await handleQuickReview(bookingId, decision, notes);
                return;
            }
            if (action === 'cancel-booking') {
                const bookingId = Number(btn.getAttribute('data-booking-id'));
                await handleQuickCancel(bookingId);
                return;
            }
            if (action === 'edit-booking') {
                const bookingId = Number(btn.getAttribute('data-booking-id'));
                const allLoaded = [
                    ...workspaceState.pendingBookings,
                    ...workspaceState.approvedBookings,
                    ...workspaceState.myBookings
                ];
                const found = allLoaded.find(b => Number(b.id) === bookingId);
                if (found) openBookingModal({ booking: found });
                return;
            }
            if (action === 'delete-blackout') {
                const id = Number(btn.getAttribute('data-id'));
                if (!id || !window.confirm('Delete this center blackout?')) return;
                const res = await fetch(`/api/bookings/blackouts/${encodeURIComponent(id)}`, {
                    method: 'DELETE',
                    credentials: 'same-origin'
                });
                const d = await res.json().catch(() => null);
                setWorkspaceBanner(res.ok ? 'Center blackout deleted.' : ((d && d.error) || 'Failed to delete blackout.'), res.ok ? 'success' : 'error');
                if (typeof FogCal.refresh === 'function') FogCal.refresh();
                await refreshWorkspaceTab();
                return;
            }
            if (action === 'delete-milestone') {
                const id = Number(btn.getAttribute('data-id'));
                if (!id || !window.confirm('Delete this calendar milestone?')) return;
                const res = await fetch(`/api/calendar/milestones/${encodeURIComponent(id)}`, {
                    method: 'DELETE',
                    credentials: 'same-origin'
                });
                const d = await res.json().catch(() => null);
                setWorkspaceBanner(res.ok ? 'Milestone deleted.' : ((d && d.error) || 'Failed to delete milestone.'), res.ok ? 'success' : 'error');
                if (typeof FogCal.refresh === 'function') FogCal.refresh();
                await refreshWorkspaceTab();
                return;
            }
            if (action === 'insights-preset') {
                const preset = btn.getAttribute('data-preset') || 'month';
                workspaceState.insightsRange = getPresetDateRange(preset);
                await refreshWorkspaceTab();
            }
        });

        backdrop.addEventListener('submit', async evt => {
            const form = evt.target;
            if (!form || !form.id) return;

            if (form.id === 'fogWsBlackoutForm') {
                evt.preventDefault();
                const fd = new FormData(form);
                const payload = {
                    title: String(fd.get('title') || '').trim(),
                    start_at: `${fd.get('start_date')} ${fd.get('start_time')}`,
                    end_at: `${fd.get('end_date')} ${fd.get('end_time')}`,
                    reason: String(fd.get('reason') || '').trim() || undefined
                };
                const res = await fetch('/api/bookings/blackouts', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                const d = await res.json().catch(() => null);
                setWorkspaceBanner(res.ok ? 'Center blackout created.' : ((d && d.error) || 'Unable to create blackout.'), res.ok ? 'success' : 'error');
                if (typeof FogCal.refresh === 'function') FogCal.refresh();
                await refreshWorkspaceTab();
                return;
            }

            if (form.id === 'fogWsMilestoneForm') {
                evt.preventDefault();
                const fd = new FormData(form);
                const payload = {
                    title: String(fd.get('title') || '').trim(),
                    category: String(fd.get('category') || 'liturgical'),
                    start_date: String(fd.get('start_date') || ''),
                    end_date: String(fd.get('end_date') || '') || undefined,
                    notes: String(fd.get('notes') || '').trim() || undefined
                };
                const res = await fetch('/api/calendar/milestones', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                const d = await res.json().catch(() => null);
                setWorkspaceBanner(res.ok ? 'Calendar milestone created.' : ((d && d.error) || 'Unable to create milestone.'), res.ok ? 'success' : 'error');
                if (typeof FogCal.refresh === 'function') FogCal.refresh();
                await refreshWorkspaceTab();
                return;
            }

            if (form.id === 'fogWsInsightsRangeForm') {
                evt.preventDefault();
                const fd = new FormData(form);
                workspaceState.insightsRange = {
                    start: String(fd.get('start') || ''),
                    end: String(fd.get('end') || '')
                };
                await refreshWorkspaceTab();
            }
        });

        await refreshWorkspaceTab();
    }

    /* ======================================================================
       Register Wave 2C-2 Extension Hooks on window.FogCalendar
       ====================================================================== */

    FogCal.registerExtension({
        openBookingModal,
        openIecWorkspace,
        handleQuickReview,
        handleQuickCancel
    });
})(window, document);
