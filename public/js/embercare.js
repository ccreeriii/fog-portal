/* ==========================================================================
   FOG Portal — FlameKeep Pastoral Care Suite (v153)
   4-Tier RBAC · 4-Digit PIN Protected · Guest Isolation · Site Filtering
   Zero-Downtime under /api/embercare/* · Strict XSS Safety (Zero inline onclick)
   ========================================================================== */
(function (window, document) {
    'use strict';

    const CARE_STATUS_OPTIONS = Object.freeze([
        { value: 'active', label: 'Active', badgeClass: 'ec-badge-green' },
        { value: 'needs_checkin', label: 'Needs Check-In', badgeClass: 'ec-badge-red' },
        { value: 'contacted', label: 'Contacted', badgeClass: 'ec-badge-blue' },
        { value: 'busy_school_work', label: 'Busy (School/Work)', badgeClass: 'ec-badge-yellow' },
        { value: 'praying', label: 'Praying', badgeClass: 'ec-badge-purple' },
        { value: 'back_active', label: 'Back Active', badgeClass: 'ec-badge-green' },
        { value: 'inactive_moved', label: 'Inactive / Moved', badgeClass: 'ec-badge-slate' }
    ]);

    const TOUCHPOINT_CHANNELS = Object.freeze([
        { value: 'messenger', label: '💬 Messenger' },
        { value: 'in_person', label: '🤝 In-Person' },
        { value: 'call_text', label: '📞 Call / Text' },
        { value: 'home_visit', label: '🏠 Home Visit' },
        { value: 'prayed', label: '🙏 Prayed' },
        { value: 'other', label: '📝 Other' }
    ]);

    const ENERGY_OPTIONS = Object.freeze([
        { value: 'energized', icon: '🔥', label: 'Energized' },
        { value: 'steady', icon: '🌿', label: 'Steady' },
        { value: 'stretched', icon: '😓', label: 'Stretched' },
        { value: 'need_rest', icon: '🛌', label: 'Need Rest' }
    ]);

    const state = {
        lastUserKey: null,
        dynamicAccess: false,
        dynamicAccessUserKey: null,
        pinUnlocked: false,
        loading: false,
        activeSubTab: 'drift', // drift | first_timers | follow_ups | birthdays | pulse | training
        windowFilter: '14', // 14 | 28 | 60
        sourceFilter: 'all', // all | fire_circle | campfire | ministry
        searchQuery: '',
        statusFilter: 'all',
        groupFilter: '',
        homeSiteFilter: '',
        attendedSiteFilter: '',
        includeVisitingGuests: false,
        driftPage: 1,
        driftPageSize: '10', // '10' | '20' | '30' | '50' | 'all'
        dashboard: null,
        pulses: null,
        selectedEnergy: 'steady',
        pulseNote: '',
        pulseSaving: false,
        drawerYouthId: null,
        drawerData: null,
        drawerLoading: false,
        noteChannel: 'messenger',
        noteText: '',
        noteStatusAfter: '',
        noteNextCheckin: '',
        noteRestricted: false,
        drawerBusy: false,
        campfireModalOpen: false,
        campfireLoading: false,
        campfireSaving: false,
        campfireData: null,
        campfireForm: null,
        campfireSearch: '',
        campfireSelectedIds: new Set()
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function isSuperadmin() {
        return window.currentUser === 'celsocreeriii@gmail.com';
    }

    function hasStaticEmberCarePerm() {
        if (window.koinoniaAuthStatus !== 'authenticated') return false;
        if (isSuperadmin()) return true;
        if (typeof window.hasPerm !== 'function') return false;
        return Boolean(
            window.hasPerm('access_shepherd_lead') ||
            window.hasPerm('access_ministry_care') ||
            window.hasPerm('access_facilitator_care')
        );
    }

    function canAccessEmberCare() {
        if (window.koinoniaAuthStatus !== 'authenticated') return false;
        return Boolean(hasStaticEmberCarePerm() || state.dynamicAccess);
    }

    async function probeDynamicAccess() {
        if (window.koinoniaAuthStatus !== 'authenticated') {
            state.dynamicAccess = false;
            state.dynamicAccessUserKey = null;
            return;
        }
        const userKey = String(window.currentUser || '');
        if (hasStaticEmberCarePerm()) {
            state.dynamicAccess = true;
            state.dynamicAccessUserKey = userKey;
            injectSidebarButton();
            return;
        }
        if (state.dynamicAccessUserKey === userKey) return;
        state.dynamicAccessUserKey = userKey;
        try {
            const res = await fetch('/api/embercare/access', {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => ({}));
            state.dynamicAccess = Boolean(res.ok && data && data.success && data.can_access);
        } catch (err) {
            state.dynamicAccess = false;
        }
        injectSidebarButton();
    }

    function renderScopeSourcesHtml(scopeSources) {
        if (!Array.isArray(scopeSources) || scopeSources.length === 0) return '';
        return scopeSources.map(src => {
            if (!src || !src.type) return '';
            if (src.type === 'fire_circle') {
                return `<span class="ec-badge ec-badge-orange">🔥 Fire Circle: ${escapeHtml(src.label)}</span>`;
            }
            if (src.type === 'campfire') {
                const suffix = src.date ? ` (${escapeHtml(src.date)})` : '';
                return `<span class="ec-badge ec-badge-amber">🏕️ Campfire: ${escapeHtml(src.label)}${suffix}</span>`;
            }
            if (src.type === 'ministry') {
                return `<span class="ec-badge ec-badge-indigo">⛪ Ministry: ${escapeHtml(src.label)}</span>`;
            }
            if (src.type === 'assigned') {
                return `<span class="ec-badge ec-badge-slate">📌 ${escapeHtml(src.label || 'Assigned')}</span>`;
            }
            return '';
        }).join('');
    }

    function formatShortFormDate(isoValue) {
        if (!isoValue) return '';
        const raw = String(isoValue).trim();
        if (!raw) return '';
        const parsed = new Date(raw);
        if (!Number.isNaN(parsed.getTime())) {
            try {
                return parsed.toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                });
            } catch (e) {
                return raw.slice(0, 10);
            }
        }
        return raw.slice(0, 10);
    }

    function renderFormsRespondedCardHtml(formsResponded) {
        const list = Array.isArray(formsResponded) ? formsResponded : [];
        return `
            <section class="ec-modal-card ec-forms-responded-card" data-ec-forms-strip="true">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                    <h4 style="margin:0;font-size:0.9rem;color:#0F172A;">📋 Forms Responded</h4>
                    <span style="font-size:0.72rem;color:#64748B;font-weight:600;">Completion badges</span>
                </div>
                ${list.length === 0
                    ? '<div style="font-size:0.82rem;color:#64748B;">No form submissions recorded yet.</div>'
                    : `<div class="ec-badge-row">${list.map((item) => {
                        const title = item && item.title ? String(item.title) : 'Form';
                        const dateStr = formatShortFormDate(item && item.submitted_at);
                        const count = Number(item && item.submission_count ? item.submission_count : 1);
                        const countSuffix = count > 1 ? ` (×${count})` : '';
                        return `<span class="ec-badge ec-badge-green">✓ ${escapeHtml(title)}${dateStr ? ` · ${escapeHtml(dateStr)}` : ''}${escapeHtml(countSuffix)}</span>`;
                    }).join('')}</div>`}
            </section>
        `;
    }

    function renderAffiliationAndSiteBadgesHtml(member) {
        if (!member) return '';
        const parts = [];
        if (member.affiliation_type === 'exploring') {
            parts.push('<span class="ec-badge ec-badge-exploring" data-ec-badge="exploring">🧭 Exploring</span>');
        } else if (member.affiliation_type === 'guest_other_community') {
            const commSuffix = member.home_community_name ? ` · ${escapeHtml(member.home_community_name)}` : '';
            parts.push(`<span class="ec-badge ec-badge-guest" data-ec-badge="visiting-guest">🤝 Visiting Guest${commSuffix}</span>`);
        }
        if (member.home_site_name) {
            parts.push(`<span class="ec-badge ec-badge-site">📍 ${escapeHtml(member.home_site_name)}</span>`);
        }
        return parts.join('');
    }

    function renderEquipTrainingBadgeHtml(equipTraining) {
        if (!equipTraining || !equipTraining.enrolled) return '';
        if (equipTraining.status === 'completed' || equipTraining.certified_at) {
            return '<span class="ec-badge ec-badge-green">🏆 Certified Facilitator</span>';
        }
        const done = Number(equipTraining.modules_completed || 0);
        const total = Number(equipTraining.total_modules || 0);
        const pct = Number(equipTraining.completion_pct || 0);
        return `<span class="ec-badge ec-badge-indigo">🎓 Training: ${escapeHtml(done)}/${escapeHtml(total)} (${escapeHtml(pct)}%)</span>`;
    }

    function getScopeBannerLabel(roleScope) {
        if (roleScope === 'lead') return '🛡️ Shepherd Lead · Full Flock';
        if (roleScope === 'ministry') return '⛪ Ministry Head · Own Ministry';
        if (roleScope === 'multi') return '🔥 Multi-Scope Care · Ministry & Circles';
        return '🔥 Facilitator Care · Fire Circles & Campfires';
    }

    function getStatusMeta(statusKey) {
        return CARE_STATUS_OPTIONS.find(s => s.value === statusKey) || CARE_STATUS_OPTIONS[0];
    }

    function getChannelLabel(channelKey) {
        const found = TOUCHPOINT_CHANNELS.find(c => c.value === channelKey);
        return found ? found.label : '📝 Touchpoint';
    }

    function getDriftBadgeHtml(daysAbsent, tier) {
        if (daysAbsent == null) return '<span class="ec-badge ec-badge-slate">No attendance yet</span>';
        if (tier === 'red' || daysAbsent >= 60) {
            return `<span class="ec-badge ec-badge-red">🔴 ${escapeHtml(daysAbsent)}d absent (60d+)</span>`;
        }
        if (tier === 'orange' || daysAbsent >= 28) {
            return `<span class="ec-badge ec-badge-orange">🟠 ${escapeHtml(daysAbsent)}d absent (28–59d)</span>`;
        }
        if (tier === 'yellow' || daysAbsent >= 14) {
            return `<span class="ec-badge ec-badge-yellow">🟡 ${escapeHtml(daysAbsent)}d absent (14–27d)</span>`;
        }
        return `<span class="ec-badge ec-badge-green">🟢 Active (${escapeHtml(daysAbsent)}d ago)</span>`;
    }

    function showToast(message, isError) {
        let toast = document.getElementById('ecToast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'ecToast';
            toast.className = 'erp-toast';
            toast.setAttribute('role', 'status');
            toast.setAttribute('aria-live', 'polite');
            document.body.appendChild(toast);
        }
        toast.style.background = isError ? '#DC2626' : '#0F766E';
        toast.textContent = String(message || '');
        toast.style.display = 'block';
        clearTimeout(toast._timer);
        toast._timer = setTimeout(() => {
            toast.style.display = 'none';
        }, 3200);
    }

    async function copyToClipboard(text) {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
                return true;
            }
        } catch (err) {
            // fallback
        }
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
        } catch (err) {
            return false;
        }
    }

    // ----------------------------------------------------------------------
    // 1. CONTAINER & SIDEBAR INJECTION
    // ----------------------------------------------------------------------
    function ensureContainers() {
        const mainContainer = document.getElementById('mainContainer');
        if (mainContainer && !document.getElementById('embercareTab')) {
            const tab = document.createElement('div');
            tab.id = 'embercareTab';
            tab.className = 'tab-content ec-root';
            mainContainer.appendChild(tab);
            bindWorkspaceEvents(tab);
        }

        if (!document.getElementById('emberCareMemberModal')) {
            const overlay = document.createElement('div');
            overlay.id = 'emberCareMemberModal';
            overlay.className = 'ec-modal-overlay';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            overlay.setAttribute('aria-labelledby', 'ecDrawerTitle');
            document.body.appendChild(overlay);
            bindDrawerEvents(overlay);
        }

        if (!document.getElementById('emberCareCampfireModal')) {
            const overlay = document.createElement('div');
            overlay.id = 'emberCareCampfireModal';
            overlay.className = 'ec-modal-overlay';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            overlay.setAttribute('aria-labelledby', 'ecCampfireModalTitle');
            document.body.appendChild(overlay);
            bindCampfireModalEvents(overlay);
        }
    }

    function injectSidebarButton() {
        const sidebar = document.getElementById('sidebarNav');
        if (!sidebar) return;
        const existing = sidebar.querySelector('[data-embercare-nav="open"]');
        if (!canAccessEmberCare()) {
            if (existing) existing.remove();
            return;
        }
        if (existing) return;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nav-btn';
        btn.setAttribute('data-target', 'embercareTab');
        btn.setAttribute('data-embercare-nav', 'open');
        btn.textContent = '🔥 FlameKeep';

        const discipleshipAdminBtn = sidebar.querySelector('[data-target="discipleshipAdminTab"]');
        const directoryBtn = sidebar.querySelector('[data-target="directoryTab"]');
        const anchor = discipleshipAdminBtn || directoryBtn;
        if (anchor && anchor.parentNode) {
            anchor.insertAdjacentElement('afterend', btn);
        } else {
            const logoutBtn = sidebar.querySelector('.text-danger');
            if (logoutBtn && logoutBtn.parentNode) {
                logoutBtn.insertAdjacentElement('beforebegin', btn);
            } else {
                sidebar.appendChild(btn);
            }
        }
    }

    function showEmberCareTabDirect() {
        ensureContainers();
        document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
        const tab = document.getElementById('embercareTab');
        if (tab) tab.classList.add('active');
        document.querySelectorAll('#sidebarNav .nav-btn').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-target') === 'embercareTab');
        });
        if (typeof window.closeSidebar === 'function') window.closeSidebar();
    }

    function renderPinLockedView() {
        const container = document.getElementById('embercareTab');
        if (!container) return;
        container.innerHTML = `
            <div class="ec-shell">
                <div class="ec-locked-card">
                    <div style="font-size:2.2rem;margin-bottom:8px;">🔥🔒</div>
                    <h2 style="margin:0 0 8px;color:#9A3412;border:none;padding:0;">FlameKeep Pastoral Care</h2>
                    <p style="margin:0 0 18px;color:#475569;font-size:0.9rem;line-height:1.5;">
                        Pastoral check-ins and shepherd notes are protected by your 4-Digit Quick PIN.
                    </p>
                    <button type="button" class="ec-btn ec-btn-primary" data-ec-action="unlock-pin">
                        🔓 Unlock with 4-Digit PIN
                    </button>
                </div>
            </div>
        `;
    }

    function isOfflineNow() {
        return Boolean(
            (window.navigator && window.navigator.onLine === false) ||
            window.koinoniaAuthStatus === 'offline-readonly'
        );
    }

    function renderOfflineGuardView() {
        const container = document.getElementById('embercareTab');
        if (!container) return;
        const guardHtml = (window.FogOfflineCache && typeof window.FogOfflineCache.renderOfflineGuardHtml === 'function')
            ? window.FogOfflineCache.renderOfflineGuardHtml(
                'FlameKeep is online-only',
                'Requires an internet connection — reconnect to use this feature.'
            )
            : '<div class="fog-offline-guard-card" role="status"><div class="fog-offline-guard-icon" aria-hidden="true">📡</div><h3 class="fog-offline-guard-title">FlameKeep is online-only</h3><p class="fog-offline-guard-copy">Requires an internet connection — reconnect to use this feature.</p></div>';
        container.innerHTML = `<div class="ec-shell">${guardHtml}</div>`;
    }

    async function openWorkspace() {
        if (isOfflineNow()) {
            showEmberCareTabDirect();
            renderOfflineGuardView();
            return false;
        }
        if (!canAccessEmberCare()) {
            await probeDynamicAccess();
        }
        if (!canAccessEmberCare()) {
            showToast('FlameKeep is limited to Shepherd Leads, Ministry Heads, and Fire Circle / Campfire Facilitators.', true);
            return false;
        }
        const userKey = String(window.currentUser || '');
        if (state.lastUserKey !== userKey) {
            state.lastUserKey = userKey;
            state.pinUnlocked = false;
            state.dashboard = null;
            state.pulses = null;
            state.sourceFilter = 'all';
            state.homeSiteFilter = '';
            state.attendedSiteFilter = '';
            state.includeVisitingGuests = false;
            state.activeSubTab = 'drift';
            closeMemberDrawer();
            closeCampfireModal();
        }
        showEmberCareTabDirect();

        if (window.FogPass && typeof window.FogPass.requireSensitivePin === 'function') {
            renderPinLockedView();
            const unlocked = await window.FogPass.requireSensitivePin('embercare', () => window.EmberCare.loadDashboard());
            state.pinUnlocked = Boolean(unlocked);
            if (!unlocked) {
                renderPinLockedView();
            }
            return state.pinUnlocked;
        }

        state.pinUnlocked = true;
        await loadDashboard();
        return true;
    }

    // ----------------------------------------------------------------------
    // 2. DATA LOADING
    // ----------------------------------------------------------------------
    function buildDashboardQueryParams() {
        const params = new URLSearchParams();
        if (state.windowFilter) params.set('window', state.windowFilter);
        if (state.sourceFilter && state.sourceFilter !== 'all') params.set('source', state.sourceFilter);
        if (state.searchQuery.trim()) params.set('search', state.searchQuery.trim());
        if (state.statusFilter && state.statusFilter !== 'all') params.set('status', state.statusFilter);
        if (state.groupFilter) params.set('group_id', state.groupFilter);
        if (state.homeSiteFilter) params.set('home_site_id', state.homeSiteFilter);
        if (state.attendedSiteFilter) params.set('attended_site_id', state.attendedSiteFilter);
        if (state.includeVisitingGuests) params.set('include_visiting_guests', '1');
        return params;
    }

    async function loadDashboard() {
        ensureContainers();
        if (isOfflineNow()) {
            renderOfflineGuardView();
            return;
        }
        state.pinUnlocked = true;
        state.loading = true;
        renderWorkspace();

        const params = buildDashboardQueryParams();

        try {
            const res = await fetch(`/api/embercare/dashboard?${params.toString()}`, {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || `Request failed (${res.status})`);
            }
            state.dashboard = data;
            if (data.role_scope === 'lead' && state.activeSubTab === 'pulse') {
                await loadPulses();
            }
        } catch (err) {
            showToast(err.message || 'Unable to load FlameKeep dashboard.', true);
        } finally {
            state.loading = false;
            renderWorkspace();
        }
    }

    async function loadPulses() {
        try {
            const res = await fetch('/api/embercare/pulses', {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.success) {
                state.pulses = data;
            }
        } catch (err) {
            // non-blocking
        }
    }

    async function openMemberDrawer(youthId, options = {}) {
        if (isOfflineNow()) {
            showToast('Requires an internet connection — reconnect to use this feature.', true);
            return;
        }
        ensureContainers();
        const overlay = document.getElementById('emberCareMemberModal');
        if (!overlay) return;

        state.drawerYouthId = Number(youthId);
        state.drawerData = null;
        state.drawerLoading = true;
        state.noteChannel = options.defaultChannel || 'messenger';
        state.noteText = '';
        state.noteStatusAfter = '';
        state.noteNextCheckin = '';
        state.noteRestricted = false;
        state.drawerBusy = false;

        overlay.classList.add('active');
        renderDrawer();

        try {
            const res = await fetch(`/api/embercare/member/${state.drawerYouthId}`, {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || `Unable to load member (${res.status})`);
            }
            state.drawerData = data;
        } catch (err) {
            showToast(err.message || 'Unable to open care profile.', true);
            closeMemberDrawer();
            return;
        } finally {
            state.drawerLoading = false;
            renderDrawer();
        }
    }

    function closeMemberDrawer() {
        const overlay = document.getElementById('emberCareMemberModal');
        if (overlay) overlay.classList.remove('active');
        state.drawerYouthId = null;
        state.drawerData = null;
    }

    async function openCampfireModal() {
        if (isOfflineNow()) {
            showToast('Requires an internet connection — reconnect to use this feature.', true);
            return;
        }
        ensureContainers();
        const overlay = document.getElementById('emberCareCampfireModal');
        if (!overlay) return;

        state.campfireModalOpen = true;
        state.campfireLoading = true;
        state.campfireSaving = false;
        state.campfireSearch = '';
        state.campfireSelectedIds = new Set();
        state.campfireForm = {
            title: '',
            session_date: (state.dashboard && state.dashboard.as_of_date) || '',
            event_id: '',
            facilitator_youth_id: '',
            co_facilitator_youth_id: '',
            notes: ''
        };

        overlay.classList.add('active');
        renderCampfireModal();

        try {
            const res = await fetch('/api/embercare/campfires', {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || `Unable to load Campfires (${res.status})`);
            }
            state.campfireData = data;
            if (!state.campfireForm.session_date && data.today_date) {
                state.campfireForm.session_date = data.today_date;
            }
            if (data.caller_youth_id && !state.campfireForm.facilitator_youth_id) {
                state.campfireForm.facilitator_youth_id = String(data.caller_youth_id);
            }
        } catch (err) {
            showToast(err.message || 'Unable to load Campfire session data.', true);
            closeCampfireModal();
            return;
        } finally {
            state.campfireLoading = false;
            renderCampfireModal();
        }
    }

    function closeCampfireModal() {
        state.campfireModalOpen = false;
        const overlay = document.getElementById('emberCareCampfireModal');
        if (overlay) {
            overlay.classList.remove('active');
            overlay.innerHTML = '';
        }
    }

    function captureCampfireFormFromDom(overlay) {
        if (!overlay || !state.campfireForm) return;
        const val = (id) => {
            const el = overlay.querySelector(`#${id}`);
            return el ? el.value : undefined;
        };
        if (val('ecCampfireTitle') !== undefined) state.campfireForm.title = val('ecCampfireTitle');
        if (val('ecCampfireDate') !== undefined) state.campfireForm.session_date = val('ecCampfireDate');
        if (val('ecCampfireEvent') !== undefined) state.campfireForm.event_id = val('ecCampfireEvent');
        if (val('ecCampfireFacilitator') !== undefined) state.campfireForm.facilitator_youth_id = val('ecCampfireFacilitator');
        if (val('ecCampfireCoFacilitator') !== undefined) state.campfireForm.co_facilitator_youth_id = val('ecCampfireCoFacilitator');
        if (val('ecCampfireNotes') !== undefined) state.campfireForm.notes = val('ecCampfireNotes');
    }

    function renderCampfireModal() {
        const overlay = document.getElementById('emberCareCampfireModal');
        if (!overlay || !state.campfireModalOpen) return;

        if (state.campfireLoading || !state.campfireData || !state.campfireForm) {
            overlay.innerHTML = `
                <div class="ec-modal-dialog">
                    <div class="ec-modal-header">
                        <div class="ec-modal-title-wrap">
                            <h3 id="ecCampfireModalTitle" class="ec-modal-title">🏕️ Log Campfire Session</h3>
                        </div>
                        <button type="button" class="ec-modal-close" data-ec-campfire-action="close" aria-label="Close">✕</button>
                    </div>
                    <div class="ec-modal-body">
                        <div class="ec-empty">Loading Campfire roster &amp; recent sessions…</div>
                    </div>
                </div>
            `;
            return;
        }

        const data = state.campfireData;
        const f = state.campfireForm;
        const isLead = data.role_scope === 'lead';
        const members = Array.isArray(data.members) ? data.members : [];
        const recentEvents = Array.isArray(data.recent_events) ? data.recent_events : [];
        const sessions = Array.isArray(data.sessions) ? data.sessions : [];
        const searchTerm = state.campfireSearch.trim().toLowerCase();
        const filteredMembers = members
            .filter(m => !searchTerm || String(m.name || '').toLowerCase().includes(searchTerm))
            .slice(0, 60);

        const recentSessionsHtml = sessions.length === 0
            ? '<div style="font-size:0.82rem;color:#64748B;">No Campfire sessions logged yet.</div>'
            : `<div class="ec-list">${sessions.slice(0, 8).map(s => `
                <div class="ec-campfire-session-item">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
                        <div>
                            <strong style="font-size:0.88rem;color:#0F172A;">${escapeHtml(s.title)}</strong>
                            <div style="font-size:0.78rem;color:#64748B;">
                                ${escapeHtml(s.session_date)} · Facilitator: ${escapeHtml(s.facilitator_name || 'Leader')}${s.co_facilitator_name ? ` &amp; ${escapeHtml(s.co_facilitator_name)}` : ''}
                            </div>
                        </div>
                        <span class="ec-badge ec-badge-amber">🏕️ ${escapeHtml(s.participant_count)} participant(s)</span>
                    </div>
                </div>
            `).join('')}</div>`;

        overlay.innerHTML = `
            <div class="ec-modal-dialog">
                <div class="ec-modal-header">
                    <div class="ec-modal-title-wrap">
                        <h3 id="ecCampfireModalTitle" class="ec-modal-title">🏕️ Log Campfire Session</h3>
                        <div class="ec-modal-subtitle">
                            Record your dynamic Campfire circle in 15 seconds — participants appear right on your Drift Radar.
                        </div>
                    </div>
                    <button type="button" class="ec-modal-close" data-ec-campfire-action="close" aria-label="Close">✕</button>
                </div>

                <div class="ec-modal-body">
                    <section class="ec-modal-card">
                        <div style="margin-bottom:10px;">
                            <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;" for="ecCampfireTitle">Campfire Title *</label>
                            <input type="text" id="ecCampfireTitle" class="ec-input" maxlength="160" placeholder="e.g. Youth Hangout - Campfire Circle 1" value="${escapeHtml(f.title)}">
                        </div>
                        <div class="erp-form-grid">
                            <div>
                                <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;" for="ecCampfireDate">Session Date *</label>
                                <input type="date" id="ecCampfireDate" class="ec-input" value="${escapeHtml(f.session_date)}">
                            </div>
                            <div>
                                <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;" for="ecCampfireEvent">Linked Event (optional)</label>
                                <select id="ecCampfireEvent" class="ec-select">
                                    <option value="">— None —</option>
                                    ${recentEvents.map(ev => `<option value="${escapeHtml(ev.id)}" ${String(f.event_id) === String(ev.id) ? 'selected' : ''}>${escapeHtml(ev.name)}${ev.event_date ? ` (${escapeHtml(ev.event_date)})` : ''}</option>`).join('')}
                                </select>
                            </div>
                        </div>
                        <div class="erp-form-grid" style="margin-top:8px;">
                            ${isLead ? `
                                <div>
                                    <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;" for="ecCampfireFacilitator">Facilitator *</label>
                                    <select id="ecCampfireFacilitator" class="ec-select">
                                        <option value="">— Select Facilitator —</option>
                                        ${members.map(m => `<option value="${escapeHtml(m.id)}" ${String(f.facilitator_youth_id) === String(m.id) ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('')}
                                    </select>
                                </div>
                            ` : `
                                <div>
                                    <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;">Facilitator</label>
                                    <div class="ec-input" style="background:#F8FAFC;color:#475569;display:flex;align-items:center;">You (auto-assigned)</div>
                                </div>
                            `}
                            <div>
                                <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;" for="ecCampfireCoFacilitator">Co-Facilitator (optional)</label>
                                <select id="ecCampfireCoFacilitator" class="ec-select">
                                    <option value="">— None —</option>
                                    ${members.map(m => `<option value="${escapeHtml(m.id)}" ${String(f.co_facilitator_youth_id) === String(m.id) ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('')}
                                </select>
                            </div>
                        </div>
                        <div style="margin-top:10px;">
                            <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;" for="ecCampfireSearch">
                                Circle Participants (${escapeHtml(state.campfireSelectedIds.size)} selected) *
                            </label>
                            <input type="search" id="ecCampfireSearch" class="ec-input" data-ec-campfire-search="1" placeholder="Type member name to add to this Campfire…" value="${escapeHtml(state.campfireSearch)}">
                            <div class="ec-campfire-checklist">
                                ${filteredMembers.length === 0
                                    ? '<div style="padding:8px;font-size:0.82rem;color:#64748B;">No matching members found.</div>'
                                    : filteredMembers.map(m => `
                                        <label class="ec-campfire-check-row">
                                            <input type="checkbox" data-ec-campfire-member="${escapeHtml(m.id)}" ${state.campfireSelectedIds.has(Number(m.id)) ? 'checked' : ''}>
                                            <span>${escapeHtml(m.name)}</span>
                                        </label>
                                    `).join('')}
                            </div>
                        </div>
                        <div style="margin-top:10px;">
                            <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;" for="ecCampfireNotes">Quick Notes (optional)</label>
                            <textarea id="ecCampfireNotes" class="ec-textarea" maxlength="1000" placeholder="Highlights, prayer themes, or follow-up reminders…">${escapeHtml(f.notes)}</textarea>
                        </div>
                    </section>

                    <section class="ec-modal-card">
                        <h4 style="margin:0 0 8px;font-size:0.92rem;color:#0F172A;">🔥 Recent Campfire Sessions (${escapeHtml(sessions.length)})</h4>
                        ${recentSessionsHtml}
                    </section>
                </div>

                <div class="ec-modal-footer">
                    <button type="button" class="ec-btn" data-ec-campfire-action="close">Cancel</button>
                    <button type="button" class="ec-btn ec-btn-primary" data-ec-campfire-action="submit" ${state.campfireSaving ? 'disabled' : ''}>
                        ${state.campfireSaving ? 'Saving…' : `🏕️ Save Campfire (${escapeHtml(state.campfireSelectedIds.size)})`}
                    </button>
                </div>
            </div>
        `;
    }

    // ----------------------------------------------------------------------
    // 3. RENDERERS
    // ----------------------------------------------------------------------
    function renderWorkspace() {
        const container = document.getElementById('embercareTab');
        if (!container) return;

        if (!state.pinUnlocked) {
            renderPinLockedView();
            return;
        }

        if (state.loading && !state.dashboard) {
            container.innerHTML = `
                <div class="ec-shell">
                    <div class="ec-empty">🔥 Loading FlameKeep Pastoral Care Dashboard…</div>
                </div>
            `;
            return;
        }

        const data = state.dashboard;
        if (!data) {
            container.innerHTML = `
                <div class="ec-shell">
                    <div class="ec-empty">
                        Unable to load FlameKeep data.
                        <div style="margin-top:12px;">
                            <button type="button" class="ec-btn ec-btn-primary" data-ec-action="reload">Retry</button>
                        </div>
                    </div>
                </div>
            `;
            return;
        }

        const kpis = data.kpis || {};
        const isLead = data.role_scope === 'lead';
        const canLogCampfire = Boolean(isLead || data.can_log_campfire);
        const scopeLabel = getScopeBannerLabel(data.role_scope);
        const exportQuery = buildDashboardQueryParams().toString();
        const exportHref = exportQuery ? `/api/embercare/export.csv?${exportQuery}` : '/api/embercare/export.csv';

        if (state.activeSubTab === 'training' && !isLead) {
            state.activeSubTab = 'drift';
        }

        let bodyHtml = '';
        if (state.activeSubTab === 'drift') bodyHtml = renderDriftRadarSection(data);
        else if (state.activeSubTab === 'first_timers') bodyHtml = renderFirstTimersSection(data);
        else if (state.activeSubTab === 'follow_ups') bodyHtml = renderFollowUpsSection(data);
        else if (state.activeSubTab === 'birthdays') bodyHtml = renderBirthdaysSection(data);
        else if (state.activeSubTab === 'pulse') bodyHtml = renderLeaderPulseSection(data);
        else if (state.activeSubTab === 'training' && isLead) {
            bodyHtml = `<section class="ec-card ec-training-host"><div id="ecEmbeddedTrainingHost"></div></section>`;
        }

        container.innerHTML = `
            <div class="ec-shell">
                <section class="ec-hero">
                    <div>
                        <h2 class="ec-hero-title">🔥 FlameKeep Pastoral Care</h2>
                        <p class="ec-hero-sub">Spot quiet attendance drift early, welcome first-timers back, and shepherd every soul with grace.</p>
                    </div>
                    <div class="ec-hero-actions">
                        <span class="ec-scope-pill">${escapeHtml(scopeLabel)}</span>
                        ${(!window.FacilitatorHub || window.FacilitatorHub.canAccessHub()) ? `<button type="button" class="ec-btn ec-btn-soft" data-fhub-nav="open">🤝 Facilitator Hub</button>` : ''}
                        ${canLogCampfire ? `<button type="button" class="ec-btn ec-btn-primary" data-ec-action="open-campfire-modal">🏕️ Log Campfire</button>` : ''}
                        ${isLead ? `<a class="ec-btn ec-btn-soft" href="${escapeHtml(exportHref)}" download="flamekeep-drift-radar.csv">📥 Export CSV</a>` : ''}
                        <button type="button" class="ec-btn" data-ec-action="reload">🔄 Refresh</button>
                    </div>
                </section>

                <section class="ec-kpi-grid" aria-label="FlameKeep summary KPIs">
                    <button type="button" class="ec-kpi-card tier-yellow" data-ec-kpi="14">
                        <span class="ec-kpi-val">${escapeHtml(kpis.drift_14_27 || 0)}</span>
                        <span class="ec-kpi-label">🟡 14–27d Drift</span>
                    </button>
                    <button type="button" class="ec-kpi-card tier-orange" data-ec-kpi="28">
                        <span class="ec-kpi-val">${escapeHtml(kpis.drift_28_59 || 0)}</span>
                        <span class="ec-kpi-label">🟠 28–59d Drift</span>
                    </button>
                    <button type="button" class="ec-kpi-card tier-red" data-ec-kpi="60">
                        <span class="ec-kpi-val">${escapeHtml(kpis.drift_60_plus || 0)}</span>
                        <span class="ec-kpi-label">🔴 60d+ Drift</span>
                    </button>
                    <button type="button" class="ec-kpi-card tier-green" data-ec-kpi="first_timers">
                        <span class="ec-kpi-val">${escapeHtml(kpis.first_timers_30d || 0)}</span>
                        <span class="ec-kpi-label">🌱 First-Timers (30d)</span>
                    </button>
                    <button type="button" class="ec-kpi-card tier-blue" data-ec-kpi="follow_ups">
                        <span class="ec-kpi-val">${escapeHtml(kpis.overdue_followups || 0)}</span>
                        <span class="ec-kpi-label">📌 Due Follow-Ups</span>
                    </button>
                    <button type="button" class="ec-kpi-card tier-purple" data-ec-kpi="birthdays">
                        <span class="ec-kpi-val">${escapeHtml(kpis.upcoming_birthdays || 0)}</span>
                        <span class="ec-kpi-label">🎂 Birthdays (14d)</span>
                    </button>
                </section>

                <nav class="ec-subnav" aria-label="FlameKeep views">
                    <button type="button" class="ec-subnav-btn ${state.activeSubTab === 'drift' ? 'active' : ''}" data-ec-subtab="drift">
                        🎯 Drift Radar <span class="ec-subnav-count">${escapeHtml((data.drift_radar || []).length)}</span>
                    </button>
                    <button type="button" class="ec-subnav-btn ${state.activeSubTab === 'first_timers' ? 'active' : ''}" data-ec-subtab="first_timers">
                        🌱 First-Timers <span class="ec-subnav-count">${escapeHtml((data.first_timers || []).length)}</span>
                    </button>
                    <button type="button" class="ec-subnav-btn ${state.activeSubTab === 'follow_ups' ? 'active' : ''}" data-ec-subtab="follow_ups">
                        📌 Follow-Ups <span class="ec-subnav-count">${escapeHtml((data.follow_ups || []).length)}</span>
                    </button>
                    <button type="button" class="ec-subnav-btn ${state.activeSubTab === 'birthdays' ? 'active' : ''}" data-ec-subtab="birthdays">
                        🎂 Birthdays <span class="ec-subnav-count">${escapeHtml((data.upcoming_birthdays || []).length)}</span>
                    </button>
                    <button type="button" class="ec-subnav-btn ${state.activeSubTab === 'pulse' ? 'active' : ''}" data-ec-subtab="pulse">
                        💚 Leader Pulse
                    </button>
                    ${isLead ? `
                        <button type="button" class="ec-subnav-btn ${state.activeSubTab === 'training' ? 'active' : ''}" data-ec-subtab="training">
                            🎓 Training
                        </button>
                    ` : ''}
                </nav>

                ${bodyHtml}
            </div>
        `;

        if (state.activeSubTab === 'training' && isLead) {
            const host = document.getElementById('ecEmbeddedTrainingHost');
            if (host) {
                if (window.FogEquip && typeof window.FogEquip.renderAdminTrackerInto === 'function') {
                    void window.FogEquip.renderAdminTrackerInto(host);
                } else {
                    host.innerHTML = `<div class="ec-empty">FOG Equip training tracker is loading…</div>`;
                }
            }
        }
    }

    function renderSiteAndGuestControlsHtml(data, contextKey) {
        const sites = Array.isArray(data && data.sites) && data.sites.length > 0
            ? data.sites
            : ((window.FogSites && typeof window.FogSites.getActiveSites === 'function') ? window.FogSites.getActiveSites() : []);
        const hiddenCount = contextKey === 'first_timers'
            ? Number((data && data.excluded_visiting_guests_first_timers) || 0)
            : Number((data && data.excluded_visiting_guests_drift) || 0);
        const totalHidden = Number((data && data.excluded_visiting_guests_count) || 0);
        const displayHidden = hiddenCount > 0 ? hiddenCount : totalHidden;
        const isShowingGuests = Boolean(state.includeVisitingGuests);
        const toggleLabel = isShowingGuests
            ? '🤝 Showing Visiting Guests'
            : (displayHidden > 0 ? `🤝 Show Visiting Guests (${displayHidden} hidden)` : '🤝 Show Visiting Guests');

        return `
            <div class="ec-filter-inputs" style="margin-top:8px;">
                <select class="ec-select" data-ec-filter="home_site" aria-label="Filter by Home Site">
                    <option value="" ${!state.homeSiteFilter ? 'selected' : ''}>All Home Sites</option>
                    ${sites.map(s => `<option value="${escapeHtml(s.id)}" ${String(state.homeSiteFilter) === String(s.id) ? 'selected' : ''}>📍 ${escapeHtml(s.name)}${s.area ? ` · ${escapeHtml(s.area)}` : ''}</option>`).join('')}
                    <option value="other" ${state.homeSiteFilter === 'other' ? 'selected' : ''}>Other (Custom Home Site)</option>
                    <option value="unspecified" ${state.homeSiteFilter === 'unspecified' ? 'selected' : ''}>Unspecified Home Site</option>
                </select>
                <select class="ec-select" data-ec-filter="attended_site" aria-label="Filter by Event Site">
                    <option value="" ${!state.attendedSiteFilter ? 'selected' : ''}>All Event Sites</option>
                    ${sites.map(s => `<option value="${escapeHtml(s.id)}" ${String(state.attendedSiteFilter) === String(s.id) ? 'selected' : ''}>📅 ${escapeHtml(s.name)}${s.area ? ` · ${escapeHtml(s.area)}` : ''}</option>`).join('')}
                    <option value="other" ${state.attendedSiteFilter === 'other' ? 'selected' : ''}>Other / Custom Venue</option>
                </select>
            </div>
            <div class="ec-guest-toggle-row">
                <button type="button" class="ec-guest-toggle-btn ${isShowingGuests ? 'is-on' : ''}" data-ec-action="toggle-visiting-guests" aria-pressed="${isShowingGuests ? 'true' : 'false'}">
                    ${escapeHtml(toggleLabel)}
                </button>
                <span class="ec-guest-toggle-hint">${isShowingGuests
                    ? 'Visiting guests from other communities are included.'
                    : 'Visiting guests from other communities are hidden by default; Exploring members stay included.'}</span>
            </div>
        `;
    }

    function renderDriftRadarSection(data) {
        const list = Array.isArray(data.drift_radar) ? data.drift_radar : [];
        const groups = Array.isArray(data.groups) ? data.groups : [];

        const pageSizeNum = state.driftPageSize === 'all' ? list.length || 1 : Number(state.driftPageSize) || 10;
        const totalPages = Math.max(1, Math.ceil(list.length / pageSizeNum));
        if (state.driftPage > totalPages) state.driftPage = totalPages;
        const startIdx = state.driftPageSize === 'all' ? 0 : (state.driftPage - 1) * pageSizeNum;
        const visibleRows = state.driftPageSize === 'all' ? list : list.slice(startIdx, startIdx + pageSizeNum);

        const filterHtml = `
            <div class="ec-filter-bar">
                <div class="ec-pill-row" role="group" aria-label="Drift absence window">
                    <button type="button" class="ec-pill ${state.windowFilter === '14' ? 'active' : ''}" data-ec-window="14">14d+ All Drift</button>
                    <button type="button" class="ec-pill ${state.windowFilter === '28' ? 'active' : ''}" data-ec-window="28">28d+ Orange/Red</button>
                    <button type="button" class="ec-pill ${state.windowFilter === '60' ? 'active' : ''}" data-ec-window="60">60d+ Red Priority</button>
                </div>
                <div class="ec-pill-row" role="group" aria-label="Relationship scope source filter">
                    <button type="button" class="ec-pill ${state.sourceFilter === 'all' ? 'active' : ''}" data-ec-source="all">All Sources</button>
                    <button type="button" class="ec-pill ${state.sourceFilter === 'fire_circle' ? 'active' : ''}" data-ec-source="fire_circle">🔥 Fire Circles</button>
                    <button type="button" class="ec-pill ${state.sourceFilter === 'campfire' ? 'active' : ''}" data-ec-source="campfire">🏕️ Campfires</button>
                    <button type="button" class="ec-pill ${state.sourceFilter === 'ministry' ? 'active' : ''}" data-ec-source="ministry">⛪ Ministries</button>
                </div>
                <div class="ec-filter-inputs">
                    <input type="search" class="ec-input" data-ec-filter="search" placeholder="Search member, shepherd, circle, or ministry…" value="${escapeHtml(state.searchQuery)}">
                    <select class="ec-select" data-ec-filter="status" aria-label="Care status filter">
                        <option value="all" ${state.statusFilter === 'all' ? 'selected' : ''}>All Care Statuses</option>
                        ${CARE_STATUS_OPTIONS.map(opt => `<option value="${escapeHtml(opt.value)}" ${state.statusFilter === opt.value ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`).join('')}
                    </select>
                    <select class="ec-select" data-ec-filter="group" aria-label="Fire Circle filter">
                        <option value="" ${!state.groupFilter ? 'selected' : ''}>All Fire Circles</option>
                        ${groups.map(g => `<option value="${escapeHtml(g.id)}" ${String(state.groupFilter) === String(g.id) ? 'selected' : ''}>${escapeHtml(g.name)}</option>`).join('')}
                    </select>
                </div>
                ${renderSiteAndGuestControlsHtml(data, 'drift')}
            </div>
        `;

        if (list.length === 0) {
            return `${filterHtml}<div class="ec-empty">🎉 No returning members match this drift window right now.</div>`;
        }

        const cardsHtml = visibleRows.map(m => {
            const statusMeta = getStatusMeta(m.care_status);
            const scopeBadgesHtml = renderScopeSourcesHtml(m.scope_sources);
            const fallbackGroupNames = !scopeBadgesHtml ? (m.groups || []).map(g => g.name).join(', ') : '';
            const trainingBadgeHtml = renderEquipTrainingBadgeHtml(m.equip_training);
            const affilSiteBadgesHtml = renderAffiliationAndSiteBadgesHtml(m);
            return `
                <article class="ec-member-card">
                    <div class="ec-member-top">
                        <div style="min-width:0;">
                            <h3 class="ec-member-name">${escapeHtml(m.name)}</h3>
                            <div class="ec-member-meta">
                                ${escapeHtml(m.age_bracket)} · ${escapeHtml(m.total_attendance)} visits · Last: ${escapeHtml(m.last_event_name || 'Event')} (${escapeHtml(m.last_event_date || '—')})
                            </div>
                        </div>
                        <button type="button" class="ec-btn ec-btn-primary" data-ec-open-member="${escapeHtml(m.youth_id)}">
                            💬 Care
                        </button>
                    </div>
                    <div class="ec-badge-row">
                        ${getDriftBadgeHtml(m.days_absent, m.drift_tier)}
                        <span class="ec-badge ${statusMeta.badgeClass}">${escapeHtml(statusMeta.label)}</span>
                        ${affilSiteBadgesHtml}
                        ${trainingBadgeHtml}
                        ${scopeBadgesHtml}
                        ${fallbackGroupNames ? `<span class="ec-badge ec-badge-slate">🔥 ${escapeHtml(fallbackGroupNames)}</span>` : ''}
                        ${m.assigned_shepherd_name ? `<span class="ec-badge ec-badge-slate">👤 ${escapeHtml(m.assigned_shepherd_name)}</span>` : '<span class="ec-badge ec-badge-slate">Unassigned</span>'}
                        ${m.next_checkin_date ? `<span class="ec-badge ec-badge-blue">📅 Due ${escapeHtml(m.next_checkin_date)}</span>` : ''}
                        ${m.note_count > 0 ? `<span class="ec-badge ec-badge-slate">📝 ${escapeHtml(m.note_count)}</span>` : ''}
                    </div>
                </article>
            `;
        }).join('');

        const paginationHtml = `
            <div class="ec-pagination">
                <span>Showing ${escapeHtml(startIdx + 1)}–${escapeHtml(Math.min(startIdx + visibleRows.length, list.length))} of ${escapeHtml(list.length)}</span>
                <div class="ec-pagination-controls">
                    <label style="display:inline-flex;align-items:center;gap:6px;">
                        <span>Rows:</span>
                        <select class="ec-select" style="width:auto;min-height:36px;padding:4px 8px;font-size:0.84rem;" data-ec-page-size="drift">
                            <option value="10" ${state.driftPageSize === '10' ? 'selected' : ''}>10</option>
                            <option value="20" ${state.driftPageSize === '20' ? 'selected' : ''}>20</option>
                            <option value="30" ${state.driftPageSize === '30' ? 'selected' : ''}>30</option>
                            <option value="50" ${state.driftPageSize === '50' ? 'selected' : ''}>50</option>
                            <option value="all" ${state.driftPageSize === 'all' ? 'selected' : ''}>All</option>
                        </select>
                    </label>
                    ${state.driftPageSize !== 'all' ? `
                        <button type="button" class="ec-btn" data-ec-page="prev" ${state.driftPage <= 1 ? 'disabled' : ''}>◀ Prev</button>
                        <span>${escapeHtml(state.driftPage)} / ${escapeHtml(totalPages)}</span>
                        <button type="button" class="ec-btn" data-ec-page="next" ${state.driftPage >= totalPages ? 'disabled' : ''}>Next ▶</button>
                    ` : ''}
                </div>
            </div>
        `;

        return `${filterHtml}<div class="ec-list">${cardsHtml}</div>${paginationHtml}`;
    }

    function renderFirstTimersSection(data) {
        const list = Array.isArray(data.first_timers) ? data.first_timers : [];
        const controlsHtml = `<div class="ec-filter-bar">${renderSiteAndGuestControlsHtml(data, 'first_timers')}</div>`;
        if (list.length === 0) {
            return `${controlsHtml}<div class="ec-empty">🌱 No first-time visitors from the last 30 days match these filters yet.</div>`;
        }

        return `
            ${controlsHtml}
            <div class="ec-list">
                ${list.map(m => {
                    const statusMeta = getStatusMeta(m.care_status);
                    const affilSiteBadgesHtml = renderAffiliationAndSiteBadgesHtml(m);
                    return `
                        <article class="ec-member-card">
                            <div class="ec-member-top">
                                <div style="min-width:0;">
                                    <h3 class="ec-member-name">${escapeHtml(m.name)}</h3>
                                    <div class="ec-member-meta">
                                        First visited: ${escapeHtml(m.last_event_name || 'Event')} (${escapeHtml(m.last_event_date || '—')}) · ${escapeHtml(m.days_absent)}d ago
                                    </div>
                                </div>
                                <button type="button" class="ec-btn ec-btn-primary" data-ec-open-member="${escapeHtml(m.youth_id)}" data-ec-default-channel="messenger">
                                    💬 Welcome Note
                                </button>
                            </div>
                            <div class="ec-badge-row">
                                ${m.hot_welcome ? '<span class="ec-badge ec-badge-orange">🔥 Hot 14d Window</span>' : '<span class="ec-badge ec-badge-slate">15–30d Window</span>'}
                                <span class="ec-badge ${statusMeta.badgeClass}">${escapeHtml(statusMeta.label)}</span>
                                ${affilSiteBadgesHtml}
                                ${renderEquipTrainingBadgeHtml(m.equip_training)}
                                ${renderScopeSourcesHtml(m.scope_sources)}
                                <span class="ec-badge ec-badge-slate">${escapeHtml(m.age_bracket)}</span>
                                ${m.note_count > 0 ? `<span class="ec-badge ec-badge-green">📝 ${escapeHtml(m.note_count)} touchpoint(s)</span>` : '<span class="ec-badge ec-badge-yellow">No welcome note yet</span>'}
                            </div>
                        </article>
                    `;
                }).join('')}
            </div>
        `;
    }

    function renderFollowUpsSection(data) {
        const list = Array.isArray(data.follow_ups) ? data.follow_ups : [];
        if (list.length === 0) {
            return `<div class="ec-empty">✅ All caught up! No overdue or upcoming follow-ups right now.</div>`;
        }

        return `
            <div class="ec-list">
                ${list.map(m => {
                    const statusMeta = getStatusMeta(m.care_status);
                    const dueBadge = m.is_overdue
                        ? `<span class="ec-badge ec-badge-red">⏰ Overdue (${escapeHtml(m.next_checkin_date)})</span>`
                        : m.is_due_today
                            ? `<span class="ec-badge ec-badge-orange">📌 Due Today</span>`
                            : m.next_checkin_date
                                ? `<span class="ec-badge ec-badge-blue">📅 Due ${escapeHtml(m.next_checkin_date)}</span>`
                                : `<span class="ec-badge ec-badge-yellow">Needs Check-In</span>`;

                    return `
                        <article class="ec-member-card">
                            <div class="ec-member-top">
                                <div style="min-width:0;">
                                    <h3 class="ec-member-name">${escapeHtml(m.name)}</h3>
                                    <div class="ec-member-meta">
                                        ${m.assigned_shepherd_name ? `Owner: ${escapeHtml(m.assigned_shepherd_name)}` : 'Unassigned'} · Last seen: ${escapeHtml(m.last_event_date || '—')}
                                    </div>
                                </div>
                            </div>
                            <div class="ec-badge-row">
                                ${dueBadge}
                                <span class="ec-badge ${statusMeta.badgeClass}">${escapeHtml(statusMeta.label)}</span>
                                ${renderEquipTrainingBadgeHtml(m.equip_training)}
                                ${renderScopeSourcesHtml(m.scope_sources)}
                                ${m.days_absent != null && m.days_absent >= 14 ? getDriftBadgeHtml(m.days_absent, m.drift_tier) : ''}
                            </div>
                            <div class="ec-card-actions">
                                <button type="button" class="ec-btn ec-btn-success" data-ec-mark-contacted="${escapeHtml(m.youth_id)}">✅ Mark Contacted</button>
                                <button type="button" class="ec-btn ec-btn-primary" data-ec-open-member="${escapeHtml(m.youth_id)}">💬 Care Drawer</button>
                            </div>
                        </article>
                    `;
                }).join('')}
            </div>
        `;
    }

    function renderBirthdaysSection(data) {
        const list = Array.isArray(data.upcoming_birthdays) ? data.upcoming_birthdays : [];
        if (list.length === 0) {
            return `<div class="ec-empty">🎂 No upcoming birthdays in the next 14 days for this scope.</div>`;
        }

        return `
            <div class="ec-list">
                ${list.map(b => {
                    const whenText = b.days_until === 0
                        ? '🎉 Today!'
                        : b.days_until === 1
                            ? '🎈 Tomorrow'
                            : `🎂 In ${b.days_until} days`;
                    return `
                        <article class="ec-member-card">
                            <div class="ec-member-top">
                                <div style="min-width:0;">
                                    <h3 class="ec-member-name">${escapeHtml(b.name)}</h3>
                                    <div class="ec-member-meta">
                                        Birthday: ${escapeHtml(b.birthday_mmdd)}${b.turning_age ? ` · Turning ${escapeHtml(b.turning_age)}` : ''}
                                    </div>
                                </div>
                                <span class="ec-badge ${b.days_until === 0 ? 'ec-badge-orange' : 'ec-badge-purple'}">${escapeHtml(whenText)}</span>
                            </div>
                            <div class="ec-card-actions">
                                <button type="button" class="ec-btn ec-btn-soft" data-ec-copy-bday-name="${escapeHtml(b.name)}">📋 Copy Greeting</button>
                                <button type="button" class="ec-btn ec-btn-primary" data-ec-open-member="${escapeHtml(b.youth_id)}" data-ec-default-channel="messenger">💬 Log Check-In</button>
                            </div>
                        </article>
                    `;
                }).join('')}
            </div>
        `;
    }

    function renderLeaderPulseSection(data) {
        const isLead = data.role_scope === 'lead';
        const pulsesData = state.pulses || { latest_by_leader: [], pulses: [], needs_support_count: 0 };

        const myPulseCard = `
            <section class="ec-card" style="margin-bottom:14px;">
                <h3 style="margin:0 0 4px;font-size:1.02rem;color:#0F172A;">💚 How is your soul &amp; energy this week?</h3>
                <p style="margin:0 0 10px;font-size:0.84rem;color:#64748B;">
                    Quick 1-tap check-in shared privately with the Shepherd Lead so nobody burns out alone.
                </p>
                <div class="ec-energy-grid">
                    ${ENERGY_OPTIONS.map(opt => `
                        <button type="button" class="ec-energy-btn ${state.selectedEnergy === opt.value ? 'active' : ''}" data-ec-energy="${escapeHtml(opt.value)}">
                            <span style="font-size:1.2rem;">${opt.icon}</span>
                            <span>${escapeHtml(opt.label)}</span>
                        </button>
                    `).join('')}
                </div>
                <textarea class="ec-textarea" data-ec-pulse-note placeholder="Optional private note for the Shepherd Lead (prayer request, schedule crunch, or praise)…" maxlength="500">${escapeHtml(state.pulseNote)}</textarea>
                <div style="display:flex;justify-content:flex-end;margin-top:10px;">
                    <button type="button" class="ec-btn ec-btn-primary" data-ec-action="submit-pulse" ${state.pulseSaving ? 'disabled' : ''}>
                        ${state.pulseSaving ? 'Saving…' : '💚 Save My Pulse'}
                    </button>
                </div>
            </section>
        `;

        if (!isLead) {
            return myPulseCard;
        }

        const latest = Array.isArray(pulsesData.latest_by_leader) ? pulsesData.latest_by_leader : [];
        const sortedLatest = [...latest].sort((a, b) => {
            const rank = (lvl) => (lvl === 'need_rest' ? 0 : lvl === 'stretched' ? 1 : lvl === 'steady' ? 2 : 3);
            return rank(a.energy_level) - rank(b.energy_level);
        });

        const feedHtml = sortedLatest.length === 0
            ? `<div class="ec-empty">No leader energy pulses logged yet.</div>`
            : `<div class="ec-list">${sortedLatest.map(p => {
                const energyMeta = ENERGY_OPTIONS.find(e => e.value === p.energy_level) || ENERGY_OPTIONS[1];
                const extraClass = p.energy_level === 'need_rest'
                    ? 'ec-pulse-alert'
                    : p.energy_level === 'stretched'
                        ? 'ec-pulse-warn'
                        : '';
                const badgeClass = p.energy_level === 'need_rest'
                    ? 'ec-badge-red'
                    : p.energy_level === 'stretched'
                        ? 'ec-badge-yellow'
                        : p.energy_level === 'energized'
                            ? 'ec-badge-green'
                            : 'ec-badge-blue';

                return `
                    <article class="ec-member-card ${extraClass}">
                        <div class="ec-member-top">
                            <div>
                                <h4 class="ec-member-name">${escapeHtml(p.leader_name)}</h4>
                                <div class="ec-member-meta">${escapeHtml(p.created_at)}</div>
                            </div>
                            <span class="ec-badge ${badgeClass}">${energyMeta.icon} ${escapeHtml(energyMeta.label)}</span>
                        </div>
                        ${p.note ? `<p class="ec-note-text">${escapeHtml(p.note)}</p>` : ''}
                    </article>
                `;
            }).join('')}</div>`;

        return `
            ${myPulseCard}
            <section class="ec-card">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                    <h3 style="margin:0;font-size:1rem;color:#0F172A;">🛡️ Team Wellness Feed (Shepherd Lead)</h3>
                    ${pulsesData.needs_support_count > 0
                        ? `<span class="ec-badge ec-badge-red">${escapeHtml(pulsesData.needs_support_count)} leader(s) stretched / need rest</span>`
                        : `<span class="ec-badge ec-badge-green">Team steady</span>`}
                </div>
                ${feedHtml}
            </section>
        `;
    }

    function renderDrawer() {
        const overlay = document.getElementById('emberCareMemberModal');
        if (!overlay) return;

        if (state.drawerLoading || !state.drawerData) {
            overlay.innerHTML = `
                <div class="ec-modal-dialog">
                    <div class="ec-modal-header">
                        <div class="ec-modal-title-wrap">
                            <h3 id="ecDrawerTitle" class="ec-modal-title">Loading Member Care Profile…</h3>
                        </div>
                        <button type="button" class="ec-modal-close" data-ec-drawer-action="close" aria-label="Close">✕</button>
                    </div>
                    <div class="ec-modal-body">
                        <div class="ec-empty">Loading attendance, prayers, and care timeline…</div>
                    </div>
                </div>
            `;
            return;
        }

        const d = state.drawerData;
        const m = d.member || {};
        const p = d.profile || {};
        const statusMeta = getStatusMeta(p.care_status);
        const shepherds = (state.dashboard && Array.isArray(state.dashboard.shepherds)) ? state.dashboard.shepherds : [];
        const notes = Array.isArray(d.notes) ? d.notes : [];
        const recentEvents = Array.isArray(d.recent_attendance) ? d.recent_attendance : [];
        const prayers = Array.isArray(d.prayer_requests) ? d.prayer_requests : [];
        const groups = Array.isArray(d.groups) ? d.groups : [];
        const campfires = Array.isArray(d.campfires) ? d.campfires : [];
        const ministries = Array.isArray(d.ministries) ? d.ministries : [];
        const scopeSources = Array.isArray(d.scope_sources) ? d.scope_sources : (Array.isArray(m.scope_sources) ? m.scope_sources : []);
        const equipTraining = d.equip_training || m.equip_training || null;
        const formsResponded = Array.isArray(d.forms_responded)
            ? d.forms_responded
            : (Array.isArray(m.forms_responded) ? m.forms_responded : []);
        const formsRespondedCardHtml = renderFormsRespondedCardHtml(formsResponded);
        const trainingBadgeHtml = renderEquipTrainingBadgeHtml(equipTraining);
        const trainingCardHtml = equipTraining && equipTraining.enrolled
            ? `
                <section class="ec-modal-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                        <h4 style="margin:0;font-size:0.92rem;color:#0F172A;">🎓 Facilitator Training (FOG Equip)</h4>
                        ${trainingBadgeHtml}
                    </div>
                    <div style="font-size:0.84rem;color:#334155;margin-bottom:6px;">
                        <strong>${escapeHtml(equipTraining.course_title)}</strong> · ${escapeHtml(equipTraining.modules_completed)}/${escapeHtml(equipTraining.total_modules)} modules (${escapeHtml(equipTraining.completion_pct)}%)
                        ${equipTraining.certified_at ? ` · Certified ${escapeHtml(equipTraining.certified_at)}` : ''}
                    </div>
                    ${equipTraining.status !== 'completed' ? `
                        <div style="display:flex;justify-content:flex-end;margin-top:8px;">
                            <button type="button" class="ec-btn ec-btn-soft" data-ec-drawer-action="copy-training-reminder">
                                📋 Copy Training Reminder
                            </button>
                        </div>
                    ` : ''}
                </section>
            `
            : '';

        overlay.innerHTML = `
            <div class="ec-modal-dialog">
                <div class="ec-modal-header">
                    <div class="ec-modal-title-wrap">
                        <h3 id="ecDrawerTitle" class="ec-modal-title">${escapeHtml(m.name || 'Member')}</h3>
                        <div class="ec-modal-subtitle">
                            ${getDriftBadgeHtml(m.days_absent, m.drift_tier)}
                            <span class="ec-badge ${statusMeta.badgeClass}">${escapeHtml(statusMeta.label)}</span>
                            ${renderAffiliationAndSiteBadgesHtml(m)}
                            ${trainingBadgeHtml}
                        </div>
                    </div>
                    <button type="button" class="ec-modal-close" data-ec-drawer-action="close" aria-label="Close">✕</button>
                </div>

                <div class="ec-modal-body">
                    ${trainingCardHtml}
                    ${formsRespondedCardHtml}
                    <section class="ec-modal-card">
                        <h4 style="margin:0 0 10px;font-size:0.92rem;color:#0F172A;">🧭 Care Plan &amp; Follow-Up</h4>
                        <div class="erp-form-grid">
                            <div>
                                <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;">Care Status</label>
                                <select id="ecPlanStatus" class="ec-select">
                                    ${CARE_STATUS_OPTIONS.map(opt => `<option value="${escapeHtml(opt.value)}" ${p.care_status === opt.value ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`).join('')}
                                </select>
                            </div>
                            <div>
                                <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;">Next Check-In Date</label>
                                <input type="date" id="ecPlanNextDate" class="ec-input" value="${escapeHtml(p.next_checkin_date || '')}">
                            </div>
                        </div>
                        ${d.can_assign_shepherd ? `
                            <div style="margin-top:8px;">
                                <label style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:4px;">Assigned Shepherd / Facilitator</label>
                                <select id="ecPlanShepherd" class="ec-select">
                                    <option value="">— Unassigned —</option>
                                    ${shepherds.map(s => `<option value="${escapeHtml(s.youth_id)}" ${String(p.assigned_shepherd_youth_id || '') === String(s.youth_id) ? 'selected' : ''}>${escapeHtml(s.name)} (${escapeHtml(s.role_label)})</option>`).join('')}
                                </select>
                            </div>
                        ` : `
                            <div style="margin-top:8px;font-size:0.82rem;color:#475569;">
                                <strong>Assigned Shepherd:</strong> ${escapeHtml(p.assigned_shepherd_name || 'Unassigned')}
                            </div>
                        `}
                        <div style="display:flex;justify-content:flex-end;margin-top:10px;">
                            <button type="button" class="ec-btn ec-btn-soft" data-ec-drawer-action="save-profile" ${state.drawerBusy ? 'disabled' : ''}>💾 Save Care Plan</button>
                        </div>
                    </section>

                    <section class="ec-modal-card">
                        <h4 style="margin:0 0 8px;font-size:0.92rem;color:#0F172A;">📋 Context &amp; Community Prayers</h4>
                        <div class="ec-badge-row" style="margin-bottom:8px;">
                            <span class="ec-badge ec-badge-slate">${escapeHtml(m.age_bracket || 'Unspecified')}</span>
                            <span class="ec-badge ec-badge-slate">${escapeHtml(m.total_attendance || 0)} total visits</span>
                            ${m.birthday_mmdd ? `<span class="ec-badge ec-badge-purple">🎂 ${escapeHtml(m.birthday_mmdd)}</span>` : ''}
                            ${m.social_media ? `<span class="ec-badge ec-badge-blue">💬 ${escapeHtml(m.social_media)}</span>` : ''}
                            ${m.mobile ? `<span class="ec-badge ec-badge-slate">📞 ${escapeHtml(m.mobile)}</span>` : ''}
                            ${renderScopeSourcesHtml(scopeSources)}
                        </div>
                        ${groups.length > 0 ? `<div style="font-size:0.82rem;color:#334155;margin-bottom:4px;"><strong>Fire Circles:</strong> ${escapeHtml(groups.map(g => g.name).join(', '))}</div>` : ''}
                        ${campfires.length > 0 ? `<div style="font-size:0.82rem;color:#334155;margin-bottom:4px;"><strong>Campfires:</strong> ${escapeHtml(campfires.map(cf => `${cf.title}${cf.session_date ? ` (${cf.session_date})` : ''}`).join(', '))}</div>` : ''}
                        ${ministries.length > 0 ? `<div style="font-size:0.82rem;color:#334155;margin-bottom:6px;"><strong>Ministries:</strong> ${escapeHtml(ministries.map(mi => `${mi.name} (${mi.role || 'Member'})`).join(', '))}</div>` : ''}
                        <div style="margin-top:8px;">
                            <div style="font-size:0.78rem;font-weight:800;color:#475569;margin-bottom:4px;">Recent Attendance (Last 5)</div>
                            ${recentEvents.length === 0
                                ? '<div style="font-size:0.82rem;color:#64748B;">No attendance history recorded.</div>'
                                : recentEvents.map(ev => `<div style="font-size:0.82rem;color:#334155;padding:3px 0;">• ${escapeHtml(ev.event_name || 'Event')} <span style="color:#64748B;">(${escapeHtml(ev.event_date || ev.checked_in_at || '')})</span></div>`).join('')}
                        </div>
                        <div style="margin-top:10px;padding-top:8px;border-top:1px solid #F1F5F9;">
                            <div style="font-size:0.78rem;font-weight:800;color:#475569;margin-bottom:4px;">🙏 Public / Group Prayer Requests</div>
                            ${prayers.length === 0
                                ? '<div style="font-size:0.8rem;color:#64748B;">No non-anonymous community or group prayers on record.</div>'
                                : prayers.map(pr => `<div style="font-size:0.82rem;color:#334155;padding:4px 0;">• <strong>${escapeHtml(pr.title || 'Prayer')}</strong>: ${escapeHtml(pr.request || '')}</div>`).join('')}
                            <div style="font-size:0.74rem;color:#94A3B8;margin-top:4px;">Private encrypted journals are never accessible to FlameKeep.</div>
                        </div>
                    </section>

                    <section class="ec-modal-card">
                        <h4 style="margin:0 0 8px;font-size:0.92rem;color:#0F172A;">✍️ Log Care Touchpoint</h4>
                        <div class="ec-channel-grid" style="margin-bottom:10px;">
                            ${TOUCHPOINT_CHANNELS.map(ch => `
                                <button type="button" class="ec-channel-pill ${state.noteChannel === ch.value ? 'active' : ''}" data-ec-channel="${escapeHtml(ch.value)}">
                                    ${escapeHtml(ch.label)}
                                </button>
                            `).join('')}
                        </div>
                        <textarea id="ecNoteTextarea" class="ec-textarea" maxlength="2000" placeholder="Write a brief, encouraging pastoral check-in note…">${escapeHtml(state.noteText)}</textarea>
                        <div class="erp-form-grid" style="margin-top:8px;">
                            <div>
                                <label style="display:block;font-size:0.76rem;font-weight:700;color:#475569;margin-bottom:3px;">Update Status After (optional)</label>
                                <select id="ecNoteStatusAfter" class="ec-select">
                                    <option value="">Keep Current Status</option>
                                    ${CARE_STATUS_OPTIONS.map(opt => `<option value="${escapeHtml(opt.value)}" ${state.noteStatusAfter === opt.value ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`).join('')}
                                </select>
                            </div>
                            <div>
                                <label style="display:block;font-size:0.76rem;font-weight:700;color:#475569;margin-bottom:3px;">Next Check-In Date (optional)</label>
                                <input type="date" id="ecNoteNextDate" class="ec-input" value="${escapeHtml(state.noteNextCheckin)}">
                            </div>
                        </div>
                        ${d.can_create_restricted ? `
                            <label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:0.84rem;font-weight:700;color:#6D28D9;cursor:pointer;">
                                <input type="checkbox" id="ecNoteRestricted" ${state.noteRestricted ? 'checked' : ''} style="width:18px;height:18px;">
                                <span>🔒 Restricted Pastoral Note (Shepherd Lead Only)</span>
                            </label>
                        ` : ''}
                        <div style="display:flex;justify-content:flex-end;margin-top:10px;">
                            <button type="button" class="ec-btn ec-btn-primary" data-ec-drawer-action="submit-note" ${state.drawerBusy ? 'disabled' : ''}>
                                ${state.drawerBusy ? 'Saving…' : '💾 Save Touchpoint'}
                            </button>
                        </div>
                    </section>

                    <section class="ec-modal-card">
                        <h4 style="margin:0 0 10px;font-size:0.92rem;color:#0F172A;">📜 Care Timeline (${escapeHtml(notes.length)})</h4>
                        ${notes.length === 0
                            ? '<div style="font-size:0.84rem;color:#64748B;">No care touchpoints recorded yet.</div>'
                            : `<div class="ec-list">${notes.map(n => `
                                <div class="ec-note-item ${n.is_restricted ? 'is-restricted' : ''}">
                                    <div class="ec-note-head">
                                        <span><strong>${escapeHtml(n.author_name)}</strong> · ${escapeHtml(getChannelLabel(n.channel))}</span>
                                        <span>
                                            ${n.is_restricted ? '<span class="ec-badge ec-badge-purple" style="margin-right:4px;">🔒 Restricted</span>' : ''}
                                            ${n.status_after ? `<span class="ec-badge ec-badge-slate" style="margin-right:4px;">→ ${escapeHtml(getStatusMeta(n.status_after).label)}</span>` : ''}
                                            ${escapeHtml(n.created_at)}
                                        </span>
                                    </div>
                                    <p class="ec-note-text">${escapeHtml(n.note_text)}</p>
                                </div>
                            `).join('')}</div>`}
                    </section>
                </div>

                <div class="ec-modal-footer">
                    <span style="font-size:0.78rem;color:#64748B;">FlameKeep · Pastoral Care Log</span>
                    <button type="button" class="ec-btn" data-ec-drawer-action="close">Close</button>
                </div>
            </div>
        `;
    }

    // ----------------------------------------------------------------------
    // 4. EVENT HANDLERS (100% DELEGATED)
    // ----------------------------------------------------------------------
    let searchDebounceTimer = null;

    function bindWorkspaceEvents(container) {
        container.addEventListener('click', async (evt) => {
            const unlockBtn = evt.target.closest('[data-ec-action="unlock-pin"]');
            if (unlockBtn) {
                openWorkspace();
                return;
            }

            const reloadBtn = evt.target.closest('[data-ec-action="reload"]');
            if (reloadBtn) {
                loadDashboard();
                return;
            }

            const toggleGuestsBtn = evt.target.closest('[data-ec-action="toggle-visiting-guests"]');
            if (toggleGuestsBtn) {
                state.includeVisitingGuests = !state.includeVisitingGuests;
                state.driftPage = 1;
                loadDashboard();
                return;
            }

            const campfireOpenBtn = evt.target.closest('[data-ec-action="open-campfire-modal"]');
            if (campfireOpenBtn) {
                openCampfireModal();
                return;
            }

            const kpiBtn = evt.target.closest('[data-ec-kpi]');
            if (kpiBtn) {
                const target = kpiBtn.getAttribute('data-ec-kpi');
                if (target === '14' || target === '28' || target === '60') {
                    state.activeSubTab = 'drift';
                    state.windowFilter = target;
                    state.driftPage = 1;
                    loadDashboard();
                } else {
                    state.activeSubTab = target;
                    renderWorkspace();
                }
                return;
            }

            const subTabBtn = evt.target.closest('[data-ec-subtab]');
            if (subTabBtn) {
                const nextSub = subTabBtn.getAttribute('data-ec-subtab');
                state.activeSubTab = nextSub;
                if (nextSub === 'pulse' && state.dashboard && state.dashboard.role_scope === 'lead' && !state.pulses) {
                    await loadPulses();
                }
                renderWorkspace();
                return;
            }

            const windowBtn = evt.target.closest('[data-ec-window]');
            if (windowBtn) {
                state.windowFilter = windowBtn.getAttribute('data-ec-window') || '14';
                state.driftPage = 1;
                loadDashboard();
                return;
            }

            const sourceBtn = evt.target.closest('[data-ec-source]');
            if (sourceBtn) {
                state.sourceFilter = sourceBtn.getAttribute('data-ec-source') || 'all';
                state.driftPage = 1;
                loadDashboard();
                return;
            }

            const pageBtn = evt.target.closest('[data-ec-page]');
            if (pageBtn) {
                const dir = pageBtn.getAttribute('data-ec-page');
                if (dir === 'prev' && state.driftPage > 1) state.driftPage -= 1;
                else if (dir === 'next') state.driftPage += 1;
                renderWorkspace();
                return;
            }

            const openMemberBtn = evt.target.closest('[data-ec-open-member]');
            if (openMemberBtn) {
                const yid = openMemberBtn.getAttribute('data-ec-open-member');
                const defaultChannel = openMemberBtn.getAttribute('data-ec-default-channel') || 'messenger';
                openMemberDrawer(yid, { defaultChannel });
                return;
            }

            const markBtn = evt.target.closest('[data-ec-mark-contacted]');
            if (markBtn) {
                const yid = Number(markBtn.getAttribute('data-ec-mark-contacted'));
                markBtn.disabled = true;
                try {
                    const res = await fetch(`/api/embercare/member/${yid}/profile`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify({ care_status: 'contacted' })
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Could not update status.');
                    showToast('Marked as Contacted!');
                    await loadDashboard();
                } catch (err) {
                    showToast(err.message || 'Unable to update status.', true);
                    markBtn.disabled = false;
                }
                return;
            }

            const bdayBtn = evt.target.closest('[data-ec-copy-bday-name]');
            if (bdayBtn) {
                const memberName = bdayBtn.getAttribute('data-ec-copy-bday-name') || 'friend';
                const firstName = memberName.split(/\s+/)[0] || memberName;
                const greeting = `Happy Birthday, ${firstName}! 🎉🔥 Praying God's abundant joy, peace, and blessings over your new year! We love having you in the FOG family — hope to see you soon!`;
                const ok = await copyToClipboard(greeting);
                showToast(ok ? `Copied birthday greeting for ${firstName}!` : 'Unable to copy greeting.', !ok);
                return;
            }

            const energyBtn = evt.target.closest('[data-ec-energy]');
            if (energyBtn) {
                state.selectedEnergy = energyBtn.getAttribute('data-ec-energy') || 'steady';
                renderWorkspace();
                return;
            }

            const pulseSubmitBtn = evt.target.closest('[data-ec-action="submit-pulse"]');
            if (pulseSubmitBtn) {
                state.pulseSaving = true;
                renderWorkspace();
                try {
                    const res = await fetch('/api/embercare/pulse', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify({
                            energy_level: state.selectedEnergy,
                            note: state.pulseNote
                        })
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Could not save pulse.');
                    state.pulseNote = '';
                    showToast('Thank you for checking in! Pulse saved.');
                    if (state.dashboard && state.dashboard.role_scope === 'lead') {
                        await loadPulses();
                    }
                } catch (err) {
                    showToast(err.message || 'Unable to save pulse.', true);
                } finally {
                    state.pulseSaving = false;
                    renderWorkspace();
                }
            }
        });

        container.addEventListener('input', (evt) => {
            const searchEl = evt.target.closest('[data-ec-filter="search"]');
            if (searchEl) {
                state.searchQuery = searchEl.value;
                state.driftPage = 1;
                clearTimeout(searchDebounceTimer);
                searchDebounceTimer = setTimeout(() => loadDashboard(), 260);
                return;
            }
            const pulseNoteEl = evt.target.closest('[data-ec-pulse-note]');
            if (pulseNoteEl) {
                state.pulseNote = pulseNoteEl.value;
            }
        });

        container.addEventListener('change', (evt) => {
            const statusEl = evt.target.closest('[data-ec-filter="status"]');
            if (statusEl) {
                state.statusFilter = statusEl.value || 'all';
                state.driftPage = 1;
                loadDashboard();
                return;
            }
            const groupEl = evt.target.closest('[data-ec-filter="group"]');
            if (groupEl) {
                state.groupFilter = groupEl.value || '';
                state.driftPage = 1;
                loadDashboard();
                return;
            }
            const homeSiteEl = evt.target.closest('[data-ec-filter="home_site"]');
            if (homeSiteEl) {
                state.homeSiteFilter = homeSiteEl.value || '';
                state.driftPage = 1;
                loadDashboard();
                return;
            }
            const attendedSiteEl = evt.target.closest('[data-ec-filter="attended_site"]');
            if (attendedSiteEl) {
                state.attendedSiteFilter = attendedSiteEl.value || '';
                state.driftPage = 1;
                loadDashboard();
                return;
            }
            const pageSizeEl = evt.target.closest('[data-ec-page-size="drift"]');
            if (pageSizeEl) {
                state.driftPageSize = pageSizeEl.value || '10';
                state.driftPage = 1;
                renderWorkspace();
            }
        });
    }

    function bindDrawerEvents(overlay) {
        overlay.addEventListener('click', async (evt) => {
            if (evt.target === overlay) {
                closeMemberDrawer();
                return;
            }

            const channelBtn = evt.target.closest('[data-ec-channel]');
            if (channelBtn) {
                state.noteChannel = channelBtn.getAttribute('data-ec-channel') || 'messenger';
                const ta = overlay.querySelector('#ecNoteTextarea');
                if (ta) state.noteText = ta.value;
                const st = overlay.querySelector('#ecNoteStatusAfter');
                if (st) state.noteStatusAfter = st.value;
                const nd = overlay.querySelector('#ecNoteNextDate');
                if (nd) state.noteNextCheckin = nd.value;
                const nr = overlay.querySelector('#ecNoteRestricted');
                if (nr) state.noteRestricted = nr.checked;
                renderDrawer();
                return;
            }

            const actionBtn = evt.target.closest('[data-ec-drawer-action]');
            if (!actionBtn) return;
            const action = actionBtn.getAttribute('data-ec-drawer-action');

            if (action === 'close') {
                closeMemberDrawer();
                return;
            }

            if (action === 'copy-training-reminder' && state.drawerData) {
                const memberName = (state.drawerData.member && state.drawerData.member.name) || 'friend';
                const firstName = memberName.split(/\s+/)[0] || 'friend';
                const tr = state.drawerData.equip_training || (state.drawerData.member && state.drawerData.member.equip_training);
                const courseTitle = (tr && tr.course_title) || 'FOG Equip training';
                const done = tr ? Number(tr.modules_completed || 0) : 0;
                const total = tr ? Number(tr.total_modules || 0) : 0;
                const reminder = `Hey ${firstName}! 🔥 Cheering for you as you prepare to facilitate! You're at ${done}/${total} modules on "${courseTitle}" in FOG Equip on Koinonia. Take a few minutes this week to finish your next quick lesson — we're praying for you! 🙏`;
                const ok = await copyToClipboard(reminder);
                showToast(ok ? `Copied training reminder for ${firstName}!` : 'Unable to copy training reminder.', !ok);
                return;
            }

            if (action === 'save-profile' && state.drawerYouthId) {
                const statusVal = overlay.querySelector('#ecPlanStatus')?.value || 'active';
                const nextDateVal = overlay.querySelector('#ecPlanNextDate')?.value || '';
                const shepherdEl = overlay.querySelector('#ecPlanShepherd');

                const payload = {
                    care_status: statusVal,
                    next_checkin_date: nextDateVal || null
                };
                if (shepherdEl) {
                    payload.assigned_shepherd_youth_id = shepherdEl.value ? Number(shepherdEl.value) : null;
                }

                state.drawerBusy = true;
                renderDrawer();
                try {
                    const res = await fetch(`/api/embercare/member/${state.drawerYouthId}/profile`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify(payload)
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Could not save care plan.');
                    showToast('Care plan updated!');
                    await Promise.all([openMemberDrawer(state.drawerYouthId), loadDashboard()]);
                } catch (err) {
                    showToast(err.message || 'Unable to update care plan.', true);
                    state.drawerBusy = false;
                    renderDrawer();
                }
                return;
            }

            if (action === 'submit-note' && state.drawerYouthId) {
                const ta = overlay.querySelector('#ecNoteTextarea');
                const noteText = ta ? ta.value.trim() : '';
                if (!noteText) {
                    showToast('Please write a short note before saving.', true);
                    return;
                }
                const statusAfter = overlay.querySelector('#ecNoteStatusAfter')?.value || '';
                const nextDate = overlay.querySelector('#ecNoteNextDate')?.value || '';
                const isRestricted = Boolean(overlay.querySelector('#ecNoteRestricted')?.checked);

                const payload = {
                    channel: state.noteChannel,
                    note_text: noteText,
                    is_restricted: isRestricted
                };
                if (statusAfter) payload.status_after = statusAfter;
                if (nextDate) payload.next_checkin_date = nextDate;

                state.drawerBusy = true;
                renderDrawer();
                try {
                    const res = await fetch(`/api/embercare/member/${state.drawerYouthId}/notes`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify(payload)
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Could not save touchpoint.');
                    showToast('Touchpoint logged!');
                    state.noteText = '';
                    state.noteStatusAfter = '';
                    state.noteNextCheckin = '';
                    state.noteRestricted = false;
                    await Promise.all([openMemberDrawer(state.drawerYouthId), loadDashboard()]);
                } catch (err) {
                    showToast(err.message || 'Unable to save touchpoint.', true);
                    state.drawerBusy = false;
                    renderDrawer();
                }
            }
        });
    }

    function bindCampfireModalEvents(overlay) {
        overlay.addEventListener('change', (evt) => {
            const cb = evt.target.closest('[data-ec-campfire-member]');
            if (cb) {
                captureCampfireFormFromDom(overlay);
                const yid = Number(cb.getAttribute('data-ec-campfire-member'));
                if (cb.checked) state.campfireSelectedIds.add(yid);
                else state.campfireSelectedIds.delete(yid);
                renderCampfireModal();
            }
        });

        overlay.addEventListener('input', (evt) => {
            if (evt.target.matches('[data-ec-campfire-search]')) {
                captureCampfireFormFromDom(overlay);
                state.campfireSearch = evt.target.value || '';
                renderCampfireModal();
                const input = overlay.querySelector('#ecCampfireSearch');
                if (input) {
                    input.focus();
                    input.setSelectionRange(input.value.length, input.value.length);
                }
            }
        });

        overlay.addEventListener('click', async (evt) => {
            if (evt.target === overlay) {
                closeCampfireModal();
                return;
            }
            const actionBtn = evt.target.closest('[data-ec-campfire-action]');
            if (!actionBtn) return;
            const action = actionBtn.getAttribute('data-ec-campfire-action');

            if (action === 'close') {
                closeCampfireModal();
                return;
            }

            if (action === 'submit') {
                captureCampfireFormFromDom(overlay);
                const f = state.campfireForm || {};
                const title = String(f.title || '').trim();
                if (!title) {
                    showToast('Please enter a Campfire title first.', true);
                    return;
                }
                if (state.campfireSelectedIds.size === 0) {
                    showToast('Select at least one participant for this Campfire circle.', true);
                    return;
                }

                const payload = {
                    title,
                    session_date: f.session_date || undefined,
                    event_id: f.event_id ? Number(f.event_id) : undefined,
                    facilitator_youth_id: f.facilitator_youth_id ? Number(f.facilitator_youth_id) : undefined,
                    co_facilitator_youth_id: f.co_facilitator_youth_id ? Number(f.co_facilitator_youth_id) : undefined,
                    notes: String(f.notes || '').trim(),
                    participant_youth_ids: Array.from(state.campfireSelectedIds)
                };

                state.campfireSaving = true;
                renderCampfireModal();
                try {
                    const res = await fetch('/api/embercare/campfires', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify(payload)
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Could not log Campfire session.');
                    showToast('🏕️ Campfire logged! Participants added to your Drift Radar.');
                    closeCampfireModal();
                    await loadDashboard();
                } catch (err) {
                    showToast(err.message || 'Unable to log Campfire session.', true);
                    state.campfireSaving = false;
                    renderCampfireModal();
                }
            }
        });
    }

    // ----------------------------------------------------------------------
    // 5. BOOTSTRAP WRAPPERS
    // ----------------------------------------------------------------------
    function wrapBuildNav() {
        if (typeof window.buildNav === 'function' && !window.buildNav._emberCareWrapped) {
            const orig = window.buildNav;
            const wrapped = function () {
                const res = orig.apply(this, arguments);
                injectSidebarButton();
                void probeDynamicAccess();
                return res;
            };
            wrapped._emberCareWrapped = true;
            window.buildNav = wrapped;
        }
    }

    function wrapSwitchTab() {
        if (typeof window.switchTab === 'function' && !window.switchTab._emberCareWrapped) {
            const orig = window.switchTab;
            const wrapped = async function (tabId) {
                if (tabId === 'embercareTab') {
                    return openWorkspace();
                }
                return orig.apply(this, arguments);
            };
            wrapped._emberCareWrapped = true;
            window.switchTab = wrapped;
        }
    }

    function bindGlobalNav() {
        document.addEventListener('click', (evt) => {
            const btn = evt.target.closest('[data-embercare-nav="open"]');
            if (!btn) return;
            evt.preventDefault();
            openWorkspace();
        });
    }

    function init() {
        ensureContainers();
        bindGlobalNav();
        wrapBuildNav();
        wrapSwitchTab();
        injectSidebarButton();
        Promise.resolve(window.authReady).catch(() => null).then(() => {
            wrapBuildNav();
            wrapSwitchTab();
            injectSidebarButton();
            void probeDynamicAccess();
        });
        window.addEventListener('load', () => {
            wrapBuildNav();
            wrapSwitchTab();
            injectSidebarButton();
            void probeDynamicAccess();
        });
    }

    const EmberCare = {
        openWorkspace,
        loadDashboard,
        openMemberDrawer,
        closeMemberDrawer,
        openCampfireModal,
        closeCampfireModal,
        canAccessEmberCare,
        escapeHtml
    };

    window.EmberCare = EmberCare;
    window.FlameKeep = EmberCare;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})(window, document);
