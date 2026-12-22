/* ==========================================================================
   FOG Portal Sprint 4B (v134) — Facilitator Collaboration Hub
   Frictionless Saturday Access (Zero PIN) · Weekly Prep · 30-Sec Debrief · Cover Board
   Strict XSS Safety: escapeHtml() + delegated data-fhub-* handlers (zero inline onclick)
   ========================================================================== */
(function (window, document) {
    'use strict';

    const VIBE_OPTIONS = Object.freeze([
        { score: 1, emoji: '😓', label: 'Tough' },
        { score: 2, emoji: '😐', label: 'Quiet' },
        { score: 3, emoji: '🙂', label: 'Steady' },
        { score: 4, emoji: '😊', label: 'Warm' },
        { score: 5, emoji: '🔥', label: 'On Fire' }
    ]);

    const COVER_ROLE_META = Object.freeze({
        lead_facilitator: { label: '👑 Lead Facilitator', badgeClass: 'fhub-badge-orange' },
        co_facilitator: { label: '🤝 Co-Facilitator', badgeClass: 'fhub-badge-indigo' },
        host: { label: '🎤 Host', badgeClass: 'fhub-badge-amber' },
        tech_support: { label: '🎛️ Tech Support', badgeClass: 'fhub-badge-slate' }
    });

    const state = {
        lastUserKey: null,
        dynamicAccess: false,
        dynamicAccessUserKey: null,
        loading: false,
        overview: null,
        activeSubTab: 'prep', // prep | debrief | covers
        selectedPrepId: null,
        busyAction: false,

        // Debrief form state
        debriefGroupSelect: '',
        debriefCustomGroup: '',
        debriefDate: '',
        debriefVibe: 4,
        debriefAttendeeCount: '',
        debriefHighlight: '',
        debriefSupportNote: '',
        debriefFlagSelectedYouthId: '',
        debriefFlagReason: '',
        debriefFlags: [], // [{ youth_id, name, reason }]
        debriefSearchFilter: '',
        debriefSubmitting: false,

        // Prep modal state (Leads only)
        prepModalOpen: false,
        prepEditId: null,
        prepForm: null,
        prepSaving: false,

        // Cover modal state
        coverModalOpen: false,
        coverForm: null,
        coverSaving: false,

        // Blockout conflict confirm modal state
        confirmModalOpen: false,
        confirmCoverId: null,
        confirmCoverLabel: '',
        confirmCoverDate: '',
        confirmBlockoutReason: ''
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function showToast(message, isError = false) {
        if (typeof window.showToast === 'function') {
            window.showToast(message, isError ? 'error' : 'success');
            return;
        }
        const existing = document.getElementById('fhubInlineToast');
        if (existing) existing.remove();
        const toast = document.createElement('div');
        toast.id = 'fhubInlineToast';
        toast.style.cssText = [
            'position:fixed',
            'bottom:84px',
            'left:50%',
            'transform:translateX(-50%)',
            'z-index:10500',
            'padding:10px 16px',
            'border-radius:12px',
            'font-size:0.86rem',
            'font-weight:700',
            'color:#FFFFFF',
            `background:${isError ? '#B91C1C' : '#0F172A'}`,
            'box-shadow:0 10px 26px rgba(15,23,42,0.35)',
            'max-width:92vw',
            'text-align:center'
        ].join(';');
        toast.textContent = String(message || '');
        document.body.appendChild(toast);
        setTimeout(() => {
            if (toast.parentNode) toast.remove();
        }, 3200);
    }

    async function copyPlainText(text) {
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(text);
                return true;
            }
        } catch (err) {
            // Fallback below
        }
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
        } catch (err) {
            return false;
        }
    }

    function isSuperadmin() {
        return window.currentUser === 'celsocreeriii@gmail.com';
    }

    function isAuthenticated() {
        return window.koinoniaAuthStatus === 'authenticated';
    }

    function hasStaticHubPerm() {
        if (!isAuthenticated()) return false;
        if (isSuperadmin()) return true;
        if (typeof window.hasPerm !== 'function') return false;
        return Boolean(
            window.hasPerm('access_shepherd_lead') ||
            window.hasPerm('access_facilitator_care') ||
            window.hasPerm('access_facilitator_trainee')
        );
    }

    function canAccessHub() {
        if (!isAuthenticated()) return false;
        return Boolean(hasStaticHubPerm() || state.dynamicAccess);
    }

    async function probeDynamicAccess() {
        if (!isAuthenticated()) {
            state.dynamicAccess = false;
            state.dynamicAccessUserKey = null;
            injectSidebarButton();
            return false;
        }
        const userKey = String(window.currentUser || '');
        if (hasStaticHubPerm()) {
            state.dynamicAccess = true;
            state.dynamicAccessUserKey = userKey;
            injectSidebarButton();
            return true;
        }
        if (state.dynamicAccessUserKey === userKey) {
            injectSidebarButton();
            return state.dynamicAccess;
        }
        state.dynamicAccessUserKey = userKey;
        try {
            const res = await fetch('/api/facilitator-hub/overview', {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.success) {
                state.dynamicAccess = true;
                state.overview = data;
                applyOverviewDefaults(data);
            } else {
                state.dynamicAccess = false;
            }
        } catch (err) {
            state.dynamicAccess = false;
        }
        injectSidebarButton();
        return state.dynamicAccess;
    }

    function isSafeHttpUrl(rawUrl) {
        if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
        try {
            const u = new URL(rawUrl.trim());
            return u.protocol === 'http:' || u.protocol === 'https:';
        } catch (err) {
            return false;
        }
    }

    function getRoleMeta(roleKey) {
        return COVER_ROLE_META[roleKey] || { label: String(roleKey || 'Role'), badgeClass: 'fhub-badge-slate' };
    }

    function getVibeMeta(score) {
        const num = Number(score);
        return VIBE_OPTIONS.find(v => v.score === num) || VIBE_OPTIONS[2];
    }

    function computeUrgencyLabel(sessionDate, todayYmd) {
        if (!sessionDate || !todayYmd) return { text: sessionDate || '', badgeClass: 'fhub-badge-slate' };
        const sMatch = String(sessionDate).match(/^(\d{4})-(\d{2})-(\d{2})$/);
        const tMatch = String(todayYmd).match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!sMatch || !tMatch) return { text: sessionDate, badgeClass: 'fhub-badge-slate' };
        const sMs = Date.UTC(Number(sMatch[1]), Number(sMatch[2]) - 1, Number(sMatch[3]));
        const tMs = Date.UTC(Number(tMatch[1]), Number(tMatch[2]) - 1, Number(tMatch[3]));
        const diffDays = Math.round((sMs - tMs) / 86400000);
        if (diffDays < 0) return { text: `${sessionDate} (Past)`, badgeClass: 'fhub-badge-slate' };
        if (diffDays === 0) return { text: `🔥 Today · ${sessionDate}`, badgeClass: 'fhub-badge-red' };
        if (diffDays === 1) return { text: `⏰ Tomorrow · ${sessionDate}`, badgeClass: 'fhub-badge-red' };
        if (diffDays <= 3) return { text: `⚡ In ${diffDays}d · ${sessionDate}`, badgeClass: 'fhub-badge-amber' };
        return { text: `📅 ${sessionDate}`, badgeClass: 'fhub-badge-indigo' };
    }

    function pickDefaultPrepSession(sessions, todayYmd) {
        if (!Array.isArray(sessions) || sessions.length === 0) return null;
        const published = sessions.filter(s => s.status === 'published');
        const pool = published.length > 0 ? published : sessions;
        if (todayYmd) {
            const upcoming = pool.find(s => s.session_date >= todayYmd);
            if (upcoming) return upcoming;
        }
        return pool[pool.length - 1];
    }

    function buildPrepCopyText(prep) {
        if (!prep) return '';
        const lines = [];
        lines.push(`🔥 ${prep.series_name || 'Alpha Youth 2027'} · Week ${prep.week_number || 1}`);
        lines.push(`📖 ${prep.title}`);
        lines.push(`📅 Date: ${prep.session_date}`);
        if (isSafeHttpUrl(prep.episode_link)) {
            lines.push(`🎬 Episode Link: ${prep.episode_link}`);
        }
        if (prep.icebreaker) {
            lines.push('');
            lines.push(`❄️ Icebreaker:`);
            lines.push(prep.icebreaker);
        }
        if (Array.isArray(prep.discussion_questions) && prep.discussion_questions.length > 0) {
            lines.push('');
            lines.push('💬 Discussion Questions:');
            prep.discussion_questions.forEach((q, idx) => {
                lines.push(`${idx + 1}. ${q}`);
            });
        }
        if (Array.isArray(prep.facilitator_pairings) && prep.facilitator_pairings.length > 0) {
            lines.push('');
            lines.push('🤝 Facilitator Pairings:');
            prep.facilitator_pairings.forEach(p => {
                const pairStr = p.co_lead_name ? `${p.lead_name} + ${p.co_lead_name}` : p.lead_name;
                lines.push(`• ${p.group_name}: ${pairStr}`);
            });
        }
        if (prep.host_notes) {
            lines.push('');
            lines.push(`📝 Host Notes: ${prep.host_notes}`);
        }
        if (prep.gameBridge && prep.gameBridge.facilitatorBridge) {
            lines.push('');
            lines.push(`🎮 3D Game Bridge (Ember Haven · Session ${prep.gameBridge.sessionNumber} — ${prep.gameBridge.sessionTitle}): ${prep.gameBridge.facilitatorBridge}`);
        }
        return lines.join('\n');
    }

    function applyOverviewDefaults(data) {
        if (!data) return;
        const today = data.today_manila || '';
        if (!state.debriefDate && today) {
            state.debriefDate = today;
        }
        if (!state.debriefGroupSelect && Array.isArray(data.groups) && data.groups.length > 0) {
            state.debriefGroupSelect = String(data.groups[0].id);
        }
        const sessions = Array.isArray(data.prep_sessions) ? data.prep_sessions : [];
        if (
            !state.selectedPrepId ||
            !sessions.some(s => Number(s.id) === Number(state.selectedPrepId))
        ) {
            const def = pickDefaultPrepSession(sessions, today);
            state.selectedPrepId = def ? def.id : null;
        }
    }

    // ----------------------------------------------------------------------
    // 1. CONTAINERS & SIDEBAR INJECTION (ZERO PIN GATE)
    // ----------------------------------------------------------------------
    function ensureContainers() {
        const mainContainer = document.getElementById('mainContainer');
        if (mainContainer && !document.getElementById('facilitatorHubTab')) {
            const tab = document.createElement('div');
            tab.id = 'facilitatorHubTab';
            tab.className = 'tab-content fhub-root';
            mainContainer.appendChild(tab);
            bindWorkspaceEvents(tab);
        }

        if (!document.getElementById('fhubPrepModal')) {
            const overlay = document.createElement('div');
            overlay.id = 'fhubPrepModal';
            overlay.className = 'fhub-modal-overlay';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            overlay.setAttribute('aria-labelledby', 'fhubPrepModalTitle');
            document.body.appendChild(overlay);
            bindPrepModalEvents(overlay);
        }

        if (!document.getElementById('fhubCoverModal')) {
            const overlay = document.createElement('div');
            overlay.id = 'fhubCoverModal';
            overlay.className = 'fhub-modal-overlay';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            overlay.setAttribute('aria-labelledby', 'fhubCoverModalTitle');
            document.body.appendChild(overlay);
            bindCoverModalEvents(overlay);
        }

        if (!document.getElementById('fhubConfirmModal')) {
            const overlay = document.createElement('div');
            overlay.id = 'fhubConfirmModal';
            overlay.className = 'fhub-modal-overlay fhub-modal-overlay--top';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            overlay.setAttribute('aria-labelledby', 'fhubConfirmModalTitle');
            document.body.appendChild(overlay);
            bindConfirmModalEvents(overlay);
        }
    }

    function injectSidebarButton() {
        const sidebar = document.getElementById('sidebarNav');
        if (!sidebar) return;
        const existing = sidebar.querySelector('[data-fhub-nav="open"]');
        if (!canAccessHub()) {
            if (existing) existing.remove();
            return;
        }
        if (existing) return;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nav-btn';
        btn.setAttribute('data-target', 'facilitatorHubTab');
        btn.setAttribute('data-fhub-nav', 'open');
        btn.textContent = '🤝 Facilitator Hub';

        const emberBtn = sidebar.querySelector('[data-target="embercareTab"]');
        const equipBtn = sidebar.querySelector('[data-target="fogEquipTab"]');
        const discipleshipBtn = sidebar.querySelector('[data-target="discipleshipTab"]');
        const anchor = equipBtn || emberBtn || discipleshipBtn;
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

    function showHubTabDirect() {
        ensureContainers();
        document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
        const tab = document.getElementById('facilitatorHubTab');
        if (tab) tab.classList.add('active');
        document.querySelectorAll('#sidebarNav .nav-btn').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-target') === 'facilitatorHubTab');
        });
        if (typeof window.closeSidebar === 'function') window.closeSidebar();
    }

    async function openWorkspace(initialSubTab) {
        if (!canAccessHub()) {
            await probeDynamicAccess();
        }
        if (!canAccessHub()) {
            showToast('Facilitator Hub is restricted to Shepherd Leads, Facilitators, Trainees, and Fire Circle / Campfire Leaders.', true);
            return false;
        }

        const userKey = String(window.currentUser || '');
        if (state.lastUserKey !== userKey) {
            state.lastUserKey = userKey;
            state.overview = null;
            state.selectedPrepId = null;
            state.activeSubTab = 'prep';
            state.debriefGroupSelect = '';
            state.debriefCustomGroup = '';
            state.debriefDate = '';
            state.debriefVibe = 4;
            state.debriefAttendeeCount = '';
            state.debriefHighlight = '';
            state.debriefSupportNote = '';
            state.debriefFlags = [];
            closePrepModal();
            closeCoverModal();
            closeConfirmModal();
        }

        if (initialSubTab && ['prep', 'debrief', 'covers'].includes(initialSubTab)) {
            state.activeSubTab = initialSubTab;
        }

        // Frictionless Saturday access: ZERO PIN gate!
        showHubTabDirect();
        await loadOverview();
        return true;
    }

    // ----------------------------------------------------------------------
    // 2. DATA LOADING
    // ----------------------------------------------------------------------
    function isOfflineNow() {
        return Boolean(
            (window.navigator && window.navigator.onLine === false) ||
            window.koinoniaAuthStatus === 'offline-readonly'
        );
    }

    function renderOnlineOnlySubtabNotice(featureTitle) {
        if (window.FogOfflineCache && typeof window.FogOfflineCache.renderOfflineGuardHtml === 'function') {
            return window.FogOfflineCache.renderOfflineGuardHtml(
                `${featureTitle} is online-only`,
                'Requires an internet connection — reconnect to use this feature.'
            );
        }
        return `<div class="fog-offline-guard-card" role="status"><div class="fog-offline-guard-icon" aria-hidden="true">📡</div><h3 class="fog-offline-guard-title">${escapeHtml(featureTitle)} is online-only</h3><p class="fog-offline-guard-copy">Requires an internet connection — reconnect to use this feature.</p></div>`;
    }

    async function loadOverview() {
        state.loading = true;
        renderWorkspace();
        if (isOfflineNow()) {
            try {
                const memberId = window.currentMember && Number(window.currentMember.id);
                const cachedPrep = (window.FogOfflineCache && typeof window.FogOfflineCache.get === 'function')
                    ? await window.FogOfflineCache.get('/api/facilitator-hub/prep', { memberId })
                    : null;
                if (cachedPrep && cachedPrep.data) {
                    const prepData = cachedPrep.data;
                    state.overview = {
                        success: true,
                        offline_cached: true,
                        today_manila: prepData.today_manila || '',
                        prep_sessions: Array.isArray(prepData.prep_sessions) ? prepData.prep_sessions : [],
                        debriefs: [],
                        cover_requests: [],
                        access: { isLead: false, hasCareScope: false, isTraineeOnly: false, offlineReadOnly: true }
                    };
                    applyOverviewDefaults(state.overview);
                }
            } catch (_err) {} finally {
                state.loading = false;
                renderWorkspace();
            }
            return;
        }
        try {
            const res = await fetch('/api/facilitator-hub/overview', {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Unable to load Facilitator Hub.');
            }
            state.dynamicAccess = true;
            state.overview = data;
            applyOverviewDefaults(data);
            // Persist non-PII Weekly Prep cards ONLY for offline Saturday study
            if (window.FogOfflineCache && typeof window.FogOfflineCache.put === 'function') {
                const memberId = window.currentMember && Number(window.currentMember.id);
                const safePrepSnapshot = {
                    success: true,
                    today_manila: data.today_manila || '',
                    prep_sessions: Array.isArray(data.prep_sessions) ? data.prep_sessions : []
                };
                void window.FogOfflineCache.put('/api/facilitator-hub/prep', safePrepSnapshot, {
                    memberId,
                    status: 200
                }).catch(() => null);
            }
        } catch (err) {
            showToast(err.message || 'Failed to load Facilitator Hub.', true);
        } finally {
            state.loading = false;
            renderWorkspace();
        }
    }

    // ----------------------------------------------------------------------
    // 3. RENDERERS
    // ----------------------------------------------------------------------
    function renderWorkspace() {
        const container = document.getElementById('facilitatorHubTab');
        if (!container) return;

        if (state.loading && !state.overview) {
            container.innerHTML = `
                <div class="fhub-shell">
                    <div class="fhub-empty">🤝 Loading Facilitator Collaboration Hub…</div>
                </div>
            `;
            return;
        }

        const data = state.overview;
        if (!data) {
            container.innerHTML = `
                <div class="fhub-shell">
                    <div class="fhub-empty">
                        Unable to load Facilitator Hub right now.
                        <div style="margin-top:12px;">
                            <button type="button" class="fhub-btn fhub-btn-primary" data-fhub-action="reload">Retry</button>
                        </div>
                    </div>
                </div>
            `;
            return;
        }

        const access = data.access || {};
        const openCoversCount = (data.cover_requests || []).filter(c => c.status === 'open').length;
        const roleLabel = access.isLead
            ? '👑 Shepherd Lead'
            : (access.hasCareScope ? '🔥 Active Facilitator' : '🌱 Facilitator Trainee');

        let bodyHtml = '';
        if (state.activeSubTab === 'debrief') {
            bodyHtml = renderDebriefTab(data);
        } else if (state.activeSubTab === 'covers') {
            bodyHtml = isOfflineNow() ? renderOnlineOnlySubtabNotice('Cover Board') : renderCoversTab(data);
        } else {
            bodyHtml = renderPrepTab(data);
        }

        container.innerHTML = `
            <div class="fhub-shell">
                <section class="fhub-hero">
                    <div>
                        <h2 class="fhub-hero-title">🤝 Facilitator Hub</h2>
                        <p class="fhub-hero-sub">
                            Saturday Fire Circle prep cards, 30-second post-session debriefs, and 1-tap substitute cover coordination.
                        </p>
                    </div>
                    <div class="fhub-hero-actions">
                        <span class="fhub-role-pill">${escapeHtml(roleLabel)}</span>
                        ${access.hasCareScope ? `<button type="button" class="fhub-btn fhub-btn-ghost-dark fhub-btn-sm" data-embercare-nav="open">🔥 FlameKeep</button>` : ''}
                        <button type="button" class="fhub-btn fhub-btn-ghost-dark fhub-btn-sm" data-fhub-action="reload">🔄 Refresh</button>
                    </div>
                </section>

                <div class="fhub-subnav" role="tablist" aria-label="Facilitator Hub sections">
                    <button type="button" role="tab" aria-selected="${state.activeSubTab === 'prep' ? 'true' : 'false'}" class="fhub-subnav-btn ${state.activeSubTab === 'prep' ? 'active' : ''}" data-fhub-tab="prep">
                        📖 Weekly Prep
                    </button>
                    <button type="button" role="tab" aria-selected="${state.activeSubTab === 'debrief' ? 'true' : 'false'}" class="fhub-subnav-btn ${state.activeSubTab === 'debrief' ? 'active' : ''}" data-fhub-tab="debrief">
                        ⚡ 30-Sec Debrief
                    </button>
                    <button type="button" role="tab" aria-selected="${state.activeSubTab === 'covers' ? 'true' : 'false'}" class="fhub-subnav-btn ${state.activeSubTab === 'covers' ? 'active' : ''}" data-fhub-tab="covers">
                        🤝 Cover Board ${openCoversCount > 0 ? `<span class="fhub-count-pill">${escapeHtml(openCoversCount)}</span>` : ''}
                    </button>
                </div>

                ${bodyHtml}
            </div>
        `;
    }

    function renderPrepTab(data) {
        const access = data.access || {};
        const sessions = Array.isArray(data.prep_sessions) ? data.prep_sessions : [];
        const activePrep = sessions.find(s => Number(s.id) === Number(state.selectedPrepId))
            || pickDefaultPrepSession(sessions, data.today_manila);

        const leadToolbar = access.isLead ? `
            <div class="fhub-section-bar">
                <h3 class="fhub-section-title">📖 Weekly Fire Circle Prep Cards</h3>
                <button type="button" class="fhub-btn fhub-btn-primary fhub-btn-sm" data-fhub-action="open-prep-modal">
                    ➕ New Prep Card
                </button>
            </div>
        ` : `
            <div class="fhub-section-bar">
                <h3 class="fhub-section-title">📖 Next Session Prep Card</h3>
            </div>
        `;

        if (!activePrep) {
            return `
                ${leadToolbar}
                <div class="fhub-empty">
                    No published Weekly Prep Cards yet. ${access.isLead ? 'Tap "New Prep Card" to publish your first Saturday session brief.' : 'Check back before Saturday!'}
                </div>
            `;
        }

        const statusBadge = activePrep.status === 'draft'
            ? '<span class="fhub-badge fhub-badge-amber">📝 Draft</span>'
            : (activePrep.status === 'archived'
                ? '<span class="fhub-badge fhub-badge-slate">📦 Archived</span>'
                : '<span class="fhub-badge fhub-badge-green">✅ Published</span>');

        const episodeLinkBtn = isSafeHttpUrl(activePrep.episode_link)
            ? `<a class="fhub-btn fhub-btn-sm" href="${escapeHtml(activePrep.episode_link)}" target="_blank" rel="noopener noreferrer">🎬 Watch Episode Link</a>`
            : '';

        const questionsHtml = Array.isArray(activePrep.discussion_questions) && activePrep.discussion_questions.length > 0
            ? `
                <div>
                    <div class="fhub-label" style="margin-bottom:4px;">💬 Discussion Questions</div>
                    <ol class="fhub-questions-list">
                        ${activePrep.discussion_questions.map(q => `<li>${escapeHtml(q)}</li>`).join('')}
                    </ol>
                </div>
            `
            : '';

        const pairingsHtml = Array.isArray(activePrep.facilitator_pairings) && activePrep.facilitator_pairings.length > 0
            ? `
                <div>
                    <div class="fhub-label" style="margin-bottom:6px;">🤝 Facilitator Pairings</div>
                    <div class="fhub-pairings-grid">
                        ${activePrep.facilitator_pairings.map(p => `
                            <div class="fhub-pairing-chip">
                                <span class="fhub-pairing-group">${escapeHtml(p.group_name || 'Fire Circle')}</span>
                                <span> · ${escapeHtml(p.lead_name || 'TBA')}${p.co_lead_name ? ` + ${escapeHtml(p.co_lead_name)}` : ''}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `
            : '';

        const isReady = activePrep.my_ready_status === 'ready';
        const needsHelp = activePrep.my_ready_status === 'need_help';

        const readyChipsHtml = (activePrep.ready_names || []).length > 0
            ? `<span class="fhub-badge fhub-badge-green">✅ ${escapeHtml(activePrep.ready_count)} Prepped: ${escapeHtml(activePrep.ready_names.join(', '))}</span>`
            : `<span class="fhub-badge fhub-badge-slate">✅ 0 Prepped yet</span>`;

        const helpChipsHtml = (activePrep.need_help_names || []).length > 0
            ? `<span class="fhub-badge fhub-badge-amber">🙋 ${escapeHtml(activePrep.need_help_count)} Need Help: ${escapeHtml(activePrep.need_help_names.join(', '))}</span>`
            : '';

        const otherSessionsHtml = sessions.length > 1 ? `
            <section class="fhub-card">
                <div class="fhub-label">📚 All Series Sessions (${escapeHtml(sessions.length)})</div>
                <div class="fhub-session-pills">
                    ${sessions.map(s => `
                        <button type="button" class="fhub-session-pill ${Number(s.id) === Number(activePrep.id) ? 'active' : ''}" data-fhub-select-prep="${escapeHtml(s.id)}">
                            <span style="font-size:0.74rem;font-weight:800;color:#C2410C;">
                                ${escapeHtml(s.series_name)} · Week ${escapeHtml(s.week_number)} ${s.status !== 'published' ? `(${escapeHtml(s.status)})` : ''}
                            </span>
                            <span style="font-size:0.88rem;font-weight:800;color:#0F172A;">${escapeHtml(s.title)}</span>
                            <span style="font-size:0.75rem;color:#64748B;">📅 ${escapeHtml(s.session_date)} · ✅ ${escapeHtml(s.ready_count)} Prepped</span>
                        </button>
                    `).join('')}
                </div>
            </section>
        ` : '';

        const gameBridgeHtml = (activePrep.gameBridge && activePrep.gameBridge.facilitatorBridge)
            ? `
                <div class="fhub-callout fhub-callout-icebreaker fhub-callout-game-bridge" data-fhub-game-bridge="1" style="background:linear-gradient(135deg,#FFF7ED 0%,#FFFBEB 100%);border:1px solid #FDBA74;color:#78350F;">
                    <span class="fhub-callout-label" style="color:#C2410C;">🎮 3D Game Bridge (Ember Haven)</span>
                    <div style="font-weight:800;color:#9A3412;margin-bottom:4px;">
                        Session ${escapeHtml(activePrep.gameBridge.sessionNumber)}: ${escapeHtml(activePrep.gameBridge.sessionTitle)}${activePrep.gameBridge.stageSubtitle ? ` · ${escapeHtml(activePrep.gameBridge.stageSubtitle)}` : ''}${activePrep.gameBridge.coopSupported ? ' · 🤝 Co-Op Ready' : ''}
                    </div>
                    <div style="margin-bottom:${activePrep.gameBridge.discussionSpark ? '5px' : '0'};">
                        <strong>Host Icebreaker:</strong> ${escapeHtml(activePrep.gameBridge.facilitatorBridge)}
                    </div>
                    ${activePrep.gameBridge.discussionSpark ? `<div style="font-size:0.83rem;color:#92400E;"><strong>Quick Discussion Spark:</strong> ${escapeHtml(activePrep.gameBridge.discussionSpark)}</div>` : ''}
                </div>
            `
            : '';

        return `
            ${leadToolbar}
            <article class="fhub-card fhub-card--highlight">
                <div class="fhub-prep-meta">
                    <span class="fhub-badge fhub-badge-orange">🔥 ${escapeHtml(activePrep.series_name)} · Week ${escapeHtml(activePrep.week_number)}</span>
                    <span class="fhub-badge fhub-badge-indigo">📅 ${escapeHtml(activePrep.session_date)}</span>
                    ${statusBadge}
                </div>

                <h3 class="fhub-prep-title">${escapeHtml(activePrep.title)}</h3>

                ${episodeLinkBtn ? `<div style="margin-bottom:10px;">${episodeLinkBtn}</div>` : ''}

                ${activePrep.icebreaker ? `
                    <div class="fhub-callout fhub-callout-icebreaker">
                        <span class="fhub-callout-label">❄️ Icebreaker</span>
                        ${escapeHtml(activePrep.icebreaker)}
                    </div>
                ` : ''}

                ${gameBridgeHtml}
                ${questionsHtml}
                ${pairingsHtml}

                ${activePrep.host_notes ? `
                    <div class="fhub-callout fhub-callout-host">
                        <span class="fhub-callout-label">📝 Host &amp; Facilitator Notes</span>
                        ${escapeHtml(activePrep.host_notes)}
                    </div>
                ` : ''}

                <div class="fhub-action-row">
                    <button type="button" class="fhub-btn ${isReady ? 'fhub-btn-emerald' : ''}" data-fhub-action="checkin-prep" data-prep-id="${escapeHtml(activePrep.id)}" data-status="ready">
                        ${isReady ? '✅ Prepped!' : '✅ I\'m Prepped'}
                    </button>
                    <button type="button" class="fhub-btn ${needsHelp ? 'fhub-btn-amber' : ''}" data-fhub-action="checkin-prep" data-prep-id="${escapeHtml(activePrep.id)}" data-status="need_help">
                        ${needsHelp ? '🙋 Help Requested' : '🙋 Need Prep Help'}
                    </button>
                    <button type="button" class="fhub-btn" data-fhub-action="copy-prep" data-prep-id="${escapeHtml(activePrep.id)}">
                        📋 Copy Prep Brief
                    </button>
                    ${access.isLead ? `
                        <button type="button" class="fhub-btn fhub-btn-sm" data-fhub-action="edit-prep" data-prep-id="${escapeHtml(activePrep.id)}">✏️ Edit</button>
                        <button type="button" class="fhub-btn fhub-btn-danger fhub-btn-sm" data-fhub-action="delete-prep" data-prep-id="${escapeHtml(activePrep.id)}">🗑️ Delete</button>
                    ` : ''}
                </div>

                <div class="fhub-ready-strip">
                    ${readyChipsHtml}
                    ${helpChipsHtml}
                </div>
            </article>

            ${otherSessionsHtml}
        `;
    }

    function renderDebriefTab(data) {
        const access = data.access || {};
        const groups = Array.isArray(data.groups) ? data.groups : [];
        const selectableYouth = Array.isArray(data.selectable_youth) ? data.selectable_youth : [];
        const debriefs = Array.isArray(data.debriefs) ? data.debriefs : [];
        const summary = data.debrief_summary || { total_count: 0, avg_vibe: null, flagged_youth_count: 0 };

        const showCustomGroupInput = groups.length === 0 || state.debriefGroupSelect === '__custom__';

        const groupSelectorHtml = groups.length > 0 ? `
            <div class="fhub-field">
                <label class="fhub-label" for="fhubDebriefGroupSelect">Fire Circle / Group</label>
                <select id="fhubDebriefGroupSelect" class="fhub-select" data-fhub-field="debriefGroupSelect">
                    ${groups.map(g => `<option value="${escapeHtml(g.id)}" ${String(state.debriefGroupSelect) === String(g.id) ? 'selected' : ''}>${escapeHtml(g.name)}</option>`).join('')}
                    <option value="__custom__" ${state.debriefGroupSelect === '__custom__' ? 'selected' : ''}>Other / Campfire Table…</option>
                </select>
            </div>
        ` : '';

        const customGroupInputHtml = showCustomGroupInput ? `
            <div class="fhub-field">
                <label class="fhub-label" for="fhubDebriefCustomGroup">Group / Table Name</label>
                <input id="fhubDebriefCustomGroup" type="text" class="fhub-input" maxlength="120" placeholder="e.g., Campfire Table 3 or SHS Fire Circle" value="${escapeHtml(state.debriefCustomGroup)}" data-fhub-field="debriefCustomGroup">
            </div>
        ` : '';

        const emberBridgeHtml = access.hasCareScope ? `
            <div class="fhub-ember-bridge-box">
                <div class="fhub-ember-bridge-head">
                    <span class="fhub-label" style="color:#9A3412;">🔥 Flag Youth for FlameKeep Follow-Up (Optional · Max 5)</span>
                    <span class="fhub-badge fhub-badge-orange">Auto-syncs to FlameKeep Follow-Ups</span>
                </div>
                ${selectableYouth.length > 0 ? `
                    <div class="fhub-flag-picker-row">
                        <select class="fhub-select" data-fhub-field="debriefFlagSelectedYouthId" aria-label="Select youth to flag">
                            <option value="">Select youth in your care scope…</option>
                            ${selectableYouth.map(y => `
                                <option value="${escapeHtml(y.youth_id)}" ${String(state.debriefFlagSelectedYouthId) === String(y.youth_id) ? 'selected' : ''}>
                                    ${escapeHtml(y.name)}
                                </option>
                            `).join('')}
                        </select>
                        <input type="text" class="fhub-input" maxlength="240" placeholder="Brief follow-up note (e.g., Quiet today, check in)" value="${escapeHtml(state.debriefFlagReason)}" data-fhub-field="debriefFlagReason">
                        <button type="button" class="fhub-btn fhub-btn-primary fhub-btn-sm" data-fhub-action="add-debrief-flag" ${state.debriefFlags.length >= 5 ? 'disabled' : ''}>
                            ➕ Flag
                        </button>
                    </div>
                ` : `
                    <div style="font-size:0.8rem;color:#7C2D12;">
                        No youth are currently assigned to your Fire Circle or Campfire scope. You can still write a support note above for Shepherd Leads.
                    </div>
                `}
                ${state.debriefFlags.length > 0 ? `
                    <div class="fhub-chip-list">
                        ${state.debriefFlags.map(f => `
                            <span class="fhub-flag-chip">
                                🔥 ${escapeHtml(f.name)} — ${escapeHtml(f.reason)}
                                <button type="button" class="fhub-flag-chip-remove" data-fhub-remove-flag="${escapeHtml(f.youth_id)}" aria-label="Remove flag">&times;</button>
                            </span>
                        `).join('')}
                    </div>
                ` : ''}
            </div>
        ` : `
            <div style="font-size:0.8rem;color:#475569;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:9px 11px;">
                🌱 <strong>Trainee Note:</strong> Use the Support / Prayer Note box above to alert Shepherd Leads if anyone needs pastoral follow-up.
            </div>
        `;

        const filterQuery = state.debriefSearchFilter.trim().toLowerCase();
        const filteredDebriefs = filterQuery
            ? debriefs.filter(d =>
                String(d.group_label || '').toLowerCase().includes(filterQuery) ||
                String(d.author_name || '').toLowerCase().includes(filterQuery) ||
                String(d.highlight_text || '').toLowerCase().includes(filterQuery)
            )
            : debriefs;

        const leadSummaryHtml = access.isLead ? `
            <div class="fhub-kpi-grid">
                <div class="fhub-kpi-box">
                    <span class="fhub-kpi-val">${summary.avg_vibe !== null ? `${escapeHtml(summary.avg_vibe)} / 5` : '—'}</span>
                    <span class="fhub-kpi-label">🔥 Avg Vibe</span>
                </div>
                <div class="fhub-kpi-box">
                    <span class="fhub-kpi-val">${escapeHtml(summary.total_count || 0)}</span>
                    <span class="fhub-kpi-label">⚡ Total Debriefs</span>
                </div>
                <div class="fhub-kpi-box">
                    <span class="fhub-kpi-val">${escapeHtml(summary.flagged_youth_count || 0)}</span>
                    <span class="fhub-kpi-label">🚨 Flagged Youth</span>
                </div>
            </div>
        ` : '';

        const feedCardsHtml = filteredDebriefs.length === 0
            ? `<div class="fhub-empty">No debrief pulses yet. Submit your first 30-second check-in right after Fire Circle!</div>`
            : filteredDebriefs.map(d => {
                const vibe = getVibeMeta(d.vibe_score);
                const flaggedList = Array.isArray(d.flagged_youth) ? d.flagged_youth : [];
                return `
                    <article class="fhub-debrief-card">
                        <div class="fhub-debrief-head">
                            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
                                <span class="fhub-badge fhub-badge-orange">${vibe.emoji} ${escapeHtml(d.vibe_score)}/5 ${escapeHtml(vibe.label)}</span>
                                <strong style="font-size:0.9rem;color:#0F172A;">${escapeHtml(d.group_label)}</strong>
                                ${d.attendee_count !== null && d.attendee_count !== undefined ? `<span class="fhub-badge fhub-badge-slate">👥 ${escapeHtml(d.attendee_count)}</span>` : ''}
                            </div>
                            <span style="font-size:0.75rem;color:#64748B;">${escapeHtml(d.session_date)} · ${escapeHtml(d.author_name)}</span>
                        </div>
                        <p class="fhub-debrief-text">${escapeHtml(d.highlight_text)}</p>
                        ${d.prayer_or_support_note ? `
                            <div class="fhub-callout fhub-callout-host" style="margin:8px 0 0;padding:8px 10px;font-size:0.82rem;">
                                <strong>🙏 Support / Prayer:</strong> ${escapeHtml(d.prayer_or_support_note)}
                            </div>
                        ` : ''}
                        ${flaggedList.length > 0 ? `
                            <div class="fhub-chip-list">
                                ${flaggedList.map(fy => `
                                    <span class="fhub-badge fhub-badge-red">
                                        🔥 ${escapeHtml(fy.name || `Youth #${fy.youth_id}`)}: ${escapeHtml(fy.reason || 'Follow-up')} ${fy.synced_to_embercare ? '· FlameKeep' : ''}
                                    </span>
                                `).join('')}
                            </div>
                        ` : ''}
                    </article>
                `;
            }).join('');

        const offlineDebriefNote = isOfflineNow()
            ? `<div class="fog-offline-inline-banner" role="status">📡 Offline Mode — Your 30-Sec Debrief will be saved offline and synced automatically when back online.</div>`
            : '';

        return `
            <section class="fhub-card">
                <div class="fhub-section-bar">
                    <h3 class="fhub-section-title">⚡ 30-Second Post-Session Debrief</h3>
                </div>
                ${offlineDebriefNote}
                <form class="fhub-form-grid" data-fhub-form="debrief">
                    <div class="fhub-form-grid-2">
                        ${groupSelectorHtml}
                        ${customGroupInputHtml}
                        <div class="fhub-field">
                            <label class="fhub-label" for="fhubDebriefDate">Session Date</label>
                            <input id="fhubDebriefDate" type="date" class="fhub-input" value="${escapeHtml(state.debriefDate || data.today_manila || '')}" data-fhub-field="debriefDate" required>
                        </div>
                        <div class="fhub-field">
                            <label class="fhub-label" for="fhubDebriefCount">Headcount (Optional)</label>
                            <input id="fhubDebriefCount" type="number" min="0" max="500" class="fhub-input" placeholder="e.g., 9" value="${escapeHtml(state.debriefAttendeeCount)}" data-fhub-field="debriefAttendeeCount">
                        </div>
                    </div>

                    <div class="fhub-field">
                        <span class="fhub-label">How was the group vibe?</span>
                        <div class="fhub-vibe-grid" role="group" aria-label="Session vibe score 1 to 5">
                            ${VIBE_OPTIONS.map(v => `
                                <button type="button" class="fhub-vibe-btn ${Number(state.debriefVibe) === v.score ? 'active' : ''}" data-fhub-vibe="${escapeHtml(v.score)}" aria-pressed="${Number(state.debriefVibe) === v.score ? 'true' : 'false'}">
                                    <span class="fhub-vibe-emoji">${v.emoji}</span>
                                    <span class="fhub-vibe-num">${escapeHtml(v.score)} ${escapeHtml(v.label)}</span>
                                </button>
                            `).join('')}
                        </div>
                    </div>

                    <div class="fhub-field">
                        <label class="fhub-label" for="fhubDebriefHighlight">Key Highlight or Moment (Required · Max 600 chars)</label>
                        <textarea id="fhubDebriefHighlight" class="fhub-textarea" maxlength="600" placeholder="What sparked great conversation, honesty, or encouragement today?" data-fhub-field="debriefHighlight" required>${escapeHtml(state.debriefHighlight)}</textarea>
                    </div>

                    <div class="fhub-field">
                        <label class="fhub-label" for="fhubDebriefSupport">
                            ${access.isTraineeOnly ? 'Support / Follow-Up Note for Shepherd Leads (Optional)' : 'Prayer or Support Note (Optional · Max 500 chars)'}
                        </label>
                        <textarea id="fhubDebriefSupport" class="fhub-textarea" style="min-height:60px;" maxlength="500" placeholder="Any prayer requests, tough questions, or help needed for next week?" data-fhub-field="debriefSupportNote">${escapeHtml(state.debriefSupportNote)}</textarea>
                    </div>

                    ${emberBridgeHtml}

                    <div style="display:flex;justify-content:flex-end;">
                        <button type="submit" class="fhub-btn fhub-btn-primary" ${state.debriefSubmitting ? 'disabled' : ''}>
                            ${state.debriefSubmitting ? 'Saving…' : '⚡ Submit 30-Sec Debrief'}
                        </button>
                    </div>
                </form>
            </section>

            <section class="fhub-card">
                <div class="fhub-section-bar">
                    <h3 class="fhub-section-title">${access.isLead ? '📊 Team Debrief Pulse Feed' : '📝 My Recent Debriefs'}</h3>
                    ${access.isLead ? `
                        <input type="search" class="fhub-input" style="max-width:220px;padding:6px 10px;font-size:0.82rem;" placeholder="Filter group or leader…" value="${escapeHtml(state.debriefSearchFilter)}" data-fhub-field="debriefSearchFilter">
                    ` : ''}
                </div>
                ${leadSummaryHtml}
                ${feedCardsHtml}
            </section>
        `;
    }

    function renderCoversTab(data) {
        const access = data.access || {};
        const covers = Array.isArray(data.cover_requests) ? data.cover_requests : [];
        const openCovers = covers.filter(c => c.status === 'open');
        const historyCovers = covers.filter(c => c.status !== 'open');

        const openCardsHtml = openCovers.length === 0
            ? `<div class="fhub-empty">🎉 All Fire Circles and Saturday roles are covered right now!</div>`
            : openCovers.map(c => {
                const role = getRoleMeta(c.role_needed);
                const urgency = computeUrgencyLabel(c.session_date, data.today_manila);
                const traineeBlocked = c.role_needed === 'lead_facilitator' && access.isTraineeOnly;

                let actionBtnHtml = '';
                if (c.is_mine) {
                    actionBtnHtml = `
                        <button type="button" class="fhub-btn fhub-btn-danger fhub-btn-sm" data-fhub-action="cancel-cover" data-cover-id="${escapeHtml(c.id)}">
                            ✕ Cancel Request
                        </button>
                    `;
                } else if (traineeBlocked) {
                    actionBtnHtml = `
                        <button type="button" class="fhub-btn fhub-btn-sm" disabled title="Lead Facilitator slots require an active Facilitator or Shepherd Lead">
                            🔒 Lead Slot (Facilitators Only)
                        </button>
                    `;
                } else {
                    actionBtnHtml = `
                        <button type="button" class="fhub-btn fhub-btn-emerald fhub-btn-sm" data-fhub-action="claim-cover" data-cover-id="${escapeHtml(c.id)}">
                            ✋ I Can Cover
                        </button>
                    `;
                }

                const leadCancelHtml = access.isLead && !c.is_mine
                    ? `<button type="button" class="fhub-btn fhub-btn-danger fhub-btn-sm" data-fhub-action="cancel-cover" data-cover-id="${escapeHtml(c.id)}">✕ Cancel</button>`
                    : '';

                return `
                    <article class="fhub-cover-card fhub-cover-card--open">
                        <div class="fhub-cover-head">
                            <span class="fhub-cover-group">${escapeHtml(c.group_label)}</span>
                            <div style="display:flex;flex-wrap:wrap;gap:6px;">
                                <span class="fhub-badge ${urgency.badgeClass}">${escapeHtml(urgency.text)}</span>
                                <span class="fhub-badge ${role.badgeClass}">${escapeHtml(role.label)}</span>
                            </div>
                        </div>
                        <div class="fhub-cover-meta">
                            Requested by <strong>${escapeHtml(c.requester_name)}</strong>${c.reason ? ` · "${escapeHtml(c.reason)}"` : ''}
                        </div>
                        ${c.has_blockout_conflict ? `
                            <div style="margin:6px 0;">
                                <span class="fhub-badge fhub-badge-amber">
                                    ⚠️ You have a blockout date on ${escapeHtml(c.session_date)}${c.blockout_reason ? ` (${escapeHtml(c.blockout_reason)})` : ''}
                                </span>
                            </div>
                        ` : ''}
                        <div class="fhub-action-row" style="margin-top:8px;padding-top:8px;">
                            ${actionBtnHtml}
                            ${leadCancelHtml}
                        </div>
                    </article>
                `;
            }).join('');

        const historyCardsHtml = historyCovers.length === 0
            ? `<div class="fhub-empty">No covered or closed requests yet.</div>`
            : historyCovers.map(c => {
                const role = getRoleMeta(c.role_needed);
                const canReopen = c.status === 'covered' && (c.claimed_by_me || c.is_mine || access.isLead);
                return `
                    <article class="fhub-cover-card ${c.status === 'covered' ? 'fhub-cover-card--covered' : 'fhub-cover-card--cancelled'}">
                        <div class="fhub-cover-head">
                            <span class="fhub-cover-group">${escapeHtml(c.group_label)}</span>
                            <div style="display:flex;flex-wrap:wrap;gap:6px;">
                                <span class="fhub-badge fhub-badge-slate">📅 ${escapeHtml(c.session_date)}</span>
                                <span class="fhub-badge ${role.badgeClass}">${escapeHtml(role.label)}</span>
                                ${c.status === 'covered'
                                    ? `<span class="fhub-badge fhub-badge-green">✅ Covered by ${escapeHtml(c.cover_name || 'Facilitator')}</span>`
                                    : `<span class="fhub-badge fhub-badge-slate">Cancelled</span>`}
                            </div>
                        </div>
                        <div class="fhub-cover-meta">
                            Requested by <strong>${escapeHtml(c.requester_name)}</strong>${c.reason ? ` · "${escapeHtml(c.reason)}"` : ''}
                        </div>
                        ${canReopen ? `
                            <div class="fhub-action-row" style="margin-top:8px;padding-top:8px;">
                                <button type="button" class="fhub-btn fhub-btn-amber fhub-btn-sm" data-fhub-action="reopen-cover" data-cover-id="${escapeHtml(c.id)}">
                                    ↩️ Release Cover
                                </button>
                            </div>
                        ` : ''}
                    </article>
                `;
            }).join('');

        return `
            <section class="fhub-card">
                <div class="fhub-section-bar">
                    <h3 class="fhub-section-title">🚨 Open Cover Requests (${escapeHtml(openCovers.length)})</h3>
                    <button type="button" class="fhub-btn fhub-btn-primary fhub-btn-sm" data-fhub-action="open-cover-modal">
                        ➕ Request Cover
                    </button>
                </div>
                ${openCardsHtml}
            </section>

            <section class="fhub-card">
                <div class="fhub-section-bar">
                    <h3 class="fhub-section-title">✅ Covered &amp; Recent History</h3>
                </div>
                ${historyCardsHtml}
            </section>
        `;
    }

    // ----------------------------------------------------------------------
    // 4. SCROLL-SAFE MODALS (PREP EDITOR, COVER REQUEST, BLOCKOUT CONFIRM)
    // ----------------------------------------------------------------------
    function openPrepModal(prepToEdit = null) {
        ensureContainers();
        const today = (state.overview && state.overview.today_manila) || '';
        const sessions = (state.overview && state.overview.prep_sessions) || [];
        const nextWeek = sessions.reduce((max, s) => Math.max(max, Number(s.week_number || 0)), 0) + 1;

        if (prepToEdit) {
            state.prepEditId = prepToEdit.id;
            state.prepForm = {
                series_name: prepToEdit.series_name || 'Alpha Youth 2027',
                week_number: String(prepToEdit.week_number || 1),
                status: prepToEdit.status || 'published',
                title: prepToEdit.title || '',
                session_date: prepToEdit.session_date || today,
                episode_link: prepToEdit.episode_link || '',
                icebreaker: prepToEdit.icebreaker || '',
                discussion_questions_text: Array.isArray(prepToEdit.discussion_questions)
                    ? prepToEdit.discussion_questions.join('\n')
                    : '',
                facilitator_pairings: Array.isArray(prepToEdit.facilitator_pairings) && prepToEdit.facilitator_pairings.length > 0
                    ? prepToEdit.facilitator_pairings.map(p => ({
                        group_name: p.group_name || '',
                        lead_name: p.lead_name || '',
                        co_lead_name: p.co_lead_name || ''
                    }))
                    : [{ group_name: '', lead_name: '', co_lead_name: '' }],
                host_notes: prepToEdit.host_notes || ''
            };
        } else {
            state.prepEditId = null;
            state.prepForm = {
                series_name: 'Alpha Youth 2027',
                week_number: String(nextWeek || 1),
                status: 'published',
                title: '',
                session_date: today,
                episode_link: 'https://alphayouth.org',
                icebreaker: '',
                discussion_questions_text: '',
                facilitator_pairings: [{ group_name: '', lead_name: '', co_lead_name: '' }],
                host_notes: ''
            };
        }

        state.prepModalOpen = true;
        renderPrepModal();
    }

    function closePrepModal() {
        state.prepModalOpen = false;
        state.prepEditId = null;
        state.prepForm = null;
        const overlay = document.getElementById('fhubPrepModal');
        if (overlay) {
            overlay.classList.remove('active');
            overlay.innerHTML = '';
        }
    }

    function renderPrepModal() {
        const overlay = document.getElementById('fhubPrepModal');
        if (!overlay || !state.prepModalOpen || !state.prepForm) return;
        const f = state.prepForm;
        overlay.classList.add('active');

        const pairingsRowsHtml = (f.facilitator_pairings || []).map((p, idx) => `
            <div class="fhub-pairing-edit-row">
                <input type="text" class="fhub-input" placeholder="Group Name" value="${escapeHtml(p.group_name)}" data-fhub-pairing-idx="${idx}" data-fhub-pairing-key="group_name">
                <input type="text" class="fhub-input" placeholder="Lead Facilitator" value="${escapeHtml(p.lead_name)}" data-fhub-pairing-idx="${idx}" data-fhub-pairing-key="lead_name">
                <input type="text" class="fhub-input" placeholder="Co-Facilitator (optional)" value="${escapeHtml(p.co_lead_name)}" data-fhub-pairing-idx="${idx}" data-fhub-pairing-key="co_lead_name">
                <button type="button" class="fhub-btn fhub-btn-danger fhub-btn-sm" data-fhub-remove-pairing="${idx}" aria-label="Remove pairing">✕</button>
            </div>
        `).join('');

        overlay.innerHTML = `
            <div class="fhub-modal-dialog">
                <div class="fhub-modal-header">
                    <div class="fhub-modal-title-wrap">
                        <h3 id="fhubPrepModalTitle" class="fhub-modal-title">${state.prepEditId ? '✏️ Edit Weekly Prep Card' : '➕ New Weekly Prep Card'}</h3>
                        <p class="fhub-modal-subtitle">Publish icebreakers, discussion questions, and Saturday pairings for facilitators.</p>
                    </div>
                    <button type="button" class="fhub-modal-close" data-fhub-action="close-prep-modal" aria-label="Close">&times;</button>
                </div>
                <form class="fhub-modal-body" id="fhubPrepEditorForm" data-fhub-form="prep">
                    <div class="fhub-form-grid-3">
                        <div class="fhub-field">
                            <label class="fhub-label">Series Name</label>
                            <input type="text" class="fhub-input" maxlength="100" value="${escapeHtml(f.series_name)}" data-fhub-prep-field="series_name" required>
                        </div>
                        <div class="fhub-field">
                            <label class="fhub-label">Week #</label>
                            <input type="number" min="1" max="100" class="fhub-input" value="${escapeHtml(f.week_number)}" data-fhub-prep-field="week_number" required>
                        </div>
                        <div class="fhub-field">
                            <label class="fhub-label">Status</label>
                            <select class="fhub-select" data-fhub-prep-field="status">
                                <option value="published" ${f.status === 'published' ? 'selected' : ''}>Published</option>
                                <option value="draft" ${f.status === 'draft' ? 'selected' : ''}>Draft</option>
                                <option value="archived" ${f.status === 'archived' ? 'selected' : ''}>Archived</option>
                            </select>
                        </div>
                    </div>

                    <div class="fhub-form-grid-2">
                        <div class="fhub-field">
                            <label class="fhub-label">Session Title *</label>
                            <input type="text" class="fhub-input" maxlength="160" placeholder="e.g., Life: Is This It?" value="${escapeHtml(f.title)}" data-fhub-prep-field="title" required>
                        </div>
                        <div class="fhub-field">
                            <label class="fhub-label">Session Date *</label>
                            <input type="date" class="fhub-input" value="${escapeHtml(f.session_date)}" data-fhub-prep-field="session_date" required>
                        </div>
                    </div>

                    <div class="fhub-field">
                        <label class="fhub-label">Episode Link (https://...)</label>
                        <input type="url" class="fhub-input" maxlength="500" placeholder="https://alphayouth.org/..." value="${escapeHtml(f.episode_link)}" data-fhub-prep-field="episode_link">
                    </div>

                    <div class="fhub-field">
                        <label class="fhub-label">Icebreaker</label>
                        <textarea class="fhub-textarea" maxlength="1000" placeholder="Quick 5-minute warm-up game or question..." data-fhub-prep-field="icebreaker">${escapeHtml(f.icebreaker)}</textarea>
                    </div>

                    <div class="fhub-field">
                        <label class="fhub-label">Discussion Questions (one question per line)</label>
                        <textarea class="fhub-textarea" style="min-height:110px;" placeholder="Enter each discussion question on a new line..." data-fhub-prep-field="discussion_questions_text">${escapeHtml(f.discussion_questions_text)}</textarea>
                    </div>

                    <div class="fhub-field">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                            <label class="fhub-label">Facilitator Pairings</label>
                            <button type="button" class="fhub-btn fhub-btn-sm" data-fhub-action="add-pairing-row">➕ Add Group Pairing</button>
                        </div>
                        ${pairingsRowsHtml}
                    </div>

                    <div class="fhub-field">
                        <label class="fhub-label">Host &amp; Facilitator Notes</label>
                        <textarea class="fhub-textarea" maxlength="2000" placeholder="Timing reminders, prayer focus, hospitality cues..." data-fhub-prep-field="host_notes">${escapeHtml(f.host_notes)}</textarea>
                    </div>
                </form>
                <div class="fhub-modal-footer">
                    <button type="button" class="fhub-btn" data-fhub-action="close-prep-modal">Cancel</button>
                    <button type="submit" form="fhubPrepEditorForm" class="fhub-btn fhub-btn-primary" ${state.prepSaving ? 'disabled' : ''}>
                        ${state.prepSaving ? 'Saving…' : (state.prepEditId ? '💾 Save Changes' : '🚀 Publish Prep Card')}
                    </button>
                </div>
            </div>
        `;
    }

    function openCoverModal() {
        ensureContainers();
        const data = state.overview || {};
        const groups = Array.isArray(data.groups) ? data.groups : [];
        const nextPrep = pickDefaultPrepSession(data.prep_sessions || [], data.today_manila);

        state.coverForm = {
            group_select: groups.length > 0 ? String(groups[0].id) : '__custom__',
            custom_group: '',
            session_date: (nextPrep && nextPrep.session_date) || data.today_manila || '',
            role_needed: (data.access && data.access.isTraineeOnly) ? 'co_facilitator' : 'lead_facilitator',
            reason: ''
        };
        state.coverModalOpen = true;
        renderCoverModal();
    }

    function closeCoverModal() {
        state.coverModalOpen = false;
        state.coverForm = null;
        const overlay = document.getElementById('fhubCoverModal');
        if (overlay) {
            overlay.classList.remove('active');
            overlay.innerHTML = '';
        }
    }

    function renderCoverModal() {
        const overlay = document.getElementById('fhubCoverModal');
        if (!overlay || !state.coverModalOpen || !state.coverForm) return;
        const groups = (state.overview && state.overview.groups) || [];
        const f = state.coverForm;
        const showCustom = groups.length === 0 || f.group_select === '__custom__';
        overlay.classList.add('active');

        overlay.innerHTML = `
            <div class="fhub-modal-dialog" style="max-width:540px;">
                <div class="fhub-modal-header">
                    <div class="fhub-modal-title-wrap">
                        <h3 id="fhubCoverModalTitle" class="fhub-modal-title">🤝 Request a Substitute / Cover</h3>
                        <p class="fhub-modal-subtitle">Post an open slot so another facilitator can step in with 1 tap.</p>
                    </div>
                    <button type="button" class="fhub-modal-close" data-fhub-action="close-cover-modal" aria-label="Close">&times;</button>
                </div>
                <form class="fhub-modal-body" id="fhubCoverRequestForm" data-fhub-form="cover">
                    ${groups.length > 0 ? `
                        <div class="fhub-field">
                            <label class="fhub-label">Fire Circle / Group</label>
                            <select class="fhub-select" data-fhub-cover-field="group_select">
                                ${groups.map(g => `<option value="${escapeHtml(g.id)}" ${String(f.group_select) === String(g.id) ? 'selected' : ''}>${escapeHtml(g.name)}</option>`).join('')}
                                <option value="__custom__" ${f.group_select === '__custom__' ? 'selected' : ''}>Other Group / Session…</option>
                            </select>
                        </div>
                    ` : ''}
                    ${showCustom ? `
                        <div class="fhub-field">
                            <label class="fhub-label">Group / Session Name *</label>
                            <input type="text" class="fhub-input" maxlength="120" placeholder="e.g., Fire Circle B or Main Host" value="${escapeHtml(f.custom_group)}" data-fhub-cover-field="custom_group" required>
                        </div>
                    ` : ''}
                    <div class="fhub-form-grid-2">
                        <div class="fhub-field">
                            <label class="fhub-label">Session Date *</label>
                            <input type="date" class="fhub-input" value="${escapeHtml(f.session_date)}" data-fhub-cover-field="session_date" required>
                        </div>
                        <div class="fhub-field">
                            <label class="fhub-label">Role Needed *</label>
                            <select class="fhub-select" data-fhub-cover-field="role_needed">
                                <option value="lead_facilitator" ${f.role_needed === 'lead_facilitator' ? 'selected' : ''}>👑 Lead Facilitator</option>
                                <option value="co_facilitator" ${f.role_needed === 'co_facilitator' ? 'selected' : ''}>🤝 Co-Facilitator</option>
                                <option value="host" ${f.role_needed === 'host' ? 'selected' : ''}>🎤 Host</option>
                                <option value="tech_support" ${f.role_needed === 'tech_support' ? 'selected' : ''}>🎛️ Tech Support</option>
                            </select>
                        </div>
                    </div>
                    <div class="fhub-field">
                        <label class="fhub-label">Short Reason (Optional · Max 300 chars)</label>
                        <textarea class="fhub-textarea" style="min-height:68px;" maxlength="300" placeholder="e.g., Family commitment, exams, out of town..." data-fhub-cover-field="reason">${escapeHtml(f.reason)}</textarea>
                    </div>
                </form>
                <div class="fhub-modal-footer">
                    <button type="button" class="fhub-btn" data-fhub-action="close-cover-modal">Cancel</button>
                    <button type="submit" form="fhubCoverRequestForm" class="fhub-btn fhub-btn-primary" ${state.coverSaving ? 'disabled' : ''}>
                        ${state.coverSaving ? 'Posting…' : '📣 Post Cover Request'}
                    </button>
                </div>
            </div>
        `;
    }

    function openConfirmModal(coverId, groupLabel, sessionDate, blockoutReason) {
        ensureContainers();
        state.confirmModalOpen = true;
        state.confirmCoverId = coverId;
        state.confirmCoverLabel = groupLabel || 'this session';
        state.confirmCoverDate = sessionDate || '';
        state.confirmBlockoutReason = blockoutReason || '';
        renderConfirmModal();
    }

    function closeConfirmModal() {
        state.confirmModalOpen = false;
        state.confirmCoverId = null;
        const overlay = document.getElementById('fhubConfirmModal');
        if (overlay) {
            overlay.classList.remove('active');
            overlay.innerHTML = '';
        }
    }

    function renderConfirmModal() {
        const overlay = document.getElementById('fhubConfirmModal');
        if (!overlay || !state.confirmModalOpen) return;
        overlay.classList.add('active');
        overlay.innerHTML = `
            <div class="fhub-modal-dialog" style="max-width:460px;">
                <div class="fhub-modal-header">
                    <div class="fhub-modal-title-wrap">
                        <h3 id="fhubConfirmModalTitle" class="fhub-modal-title">⚠️ Blockout Date Conflict</h3>
                        <p class="fhub-modal-subtitle">Please confirm you want to override your blockout date.</p>
                    </div>
                    <button type="button" class="fhub-modal-close" data-fhub-action="close-confirm-modal" aria-label="Close">&times;</button>
                </div>
                <div class="fhub-modal-body">
                    <div class="fhub-callout fhub-callout-icebreaker">
                        You marked <strong>${escapeHtml(state.confirmCoverDate)}</strong> as a blockout date${state.confirmBlockoutReason ? ` ("${escapeHtml(state.confirmBlockoutReason)}")` : ''}.
                    </div>
                    <p style="margin:0;font-size:0.88rem;color:#334155;line-height:1.5;">
                        Are you sure you can step in to cover <strong>${escapeHtml(state.confirmCoverLabel)}</strong> on this date?
                    </p>
                </div>
                <div class="fhub-modal-footer">
                    <button type="button" class="fhub-btn" data-fhub-action="close-confirm-modal">Keep My Blockout</button>
                    <button type="button" class="fhub-btn fhub-btn-emerald" data-fhub-action="confirm-claim-override">
                        ✋ Yes, Override &amp; Cover
                    </button>
                </div>
            </div>
        `;
    }

    // ----------------------------------------------------------------------
    // 5. API ACTIONS
    // ----------------------------------------------------------------------
    async function handlePrepCheckin(prepId, status) {
        if (state.busyAction) return;
        state.busyAction = true;
        try {
            const res = await fetch(`/api/facilitator-hub/prep/${encodeURIComponent(prepId)}/ready`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Unable to update readiness.');
            }
            if (data.queuedOffline || data.offlineQueued) {
                if (state.overview && Array.isArray(state.overview.prep_sessions)) {
                    const target = state.overview.prep_sessions.find(s => Number(s.id) === Number(prepId));
                    if (target) {
                        target.my_ready_status = status;
                    }
                }
                showToast('📡 Readiness saved offline — will sync automatically when back online.');
                renderWorkspace();
                return;
            }
            if (state.overview && Array.isArray(state.overview.prep_sessions)) {
                const target = state.overview.prep_sessions.find(s => Number(s.id) === Number(prepId));
                if (target) {
                    target.my_ready_status = data.my_ready_status;
                    target.ready_count = data.ready_count;
                    target.need_help_count = data.need_help_count;
                    target.ready_names = data.ready_names;
                    target.need_help_names = data.need_help_names;
                    target.checkins = data.checkins;
                }
            }
            showToast(status === 'ready' ? '✅ Marked as Prepped!' : '🙋 Marked as Need Prep Help.');
            renderWorkspace();
        } catch (err) {
            showToast(err.message || 'Check-in failed.', true);
        } finally {
            state.busyAction = false;
        }
    }

    async function handleSavePrepForm() {
        if (state.prepSaving || !state.prepForm) return;
        const f = state.prepForm;
        const questions = String(f.discussion_questions_text || '')
            .split(/\r?\n/)
            .map(s => s.trim())
            .filter(Boolean);
        const pairings = (f.facilitator_pairings || [])
            .map(p => ({
                group_name: String(p.group_name || '').trim(),
                lead_name: String(p.lead_name || '').trim(),
                co_lead_name: String(p.co_lead_name || '').trim()
            }))
            .filter(p => p.group_name || p.lead_name);

        const payload = {
            series_name: String(f.series_name || '').trim() || 'Alpha Youth 2027',
            week_number: Number(f.week_number || 1),
            status: f.status || 'published',
            title: String(f.title || '').trim(),
            session_date: String(f.session_date || '').trim(),
            episode_link: String(f.episode_link || '').trim(),
            icebreaker: String(f.icebreaker || '').trim(),
            discussion_questions: questions,
            facilitator_pairings: pairings,
            host_notes: String(f.host_notes || '').trim()
        };

        state.prepSaving = true;
        renderPrepModal();
        try {
            const url = state.prepEditId
                ? `/api/facilitator-hub/prep/${encodeURIComponent(state.prepEditId)}`
                : '/api/facilitator-hub/prep';
            const res = await fetch(url, {
                method: state.prepEditId ? 'PUT' : 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Unable to save Prep Card.');
            }
            const savedId = data.prep_session && data.prep_session.id;
            closePrepModal();
            if (savedId) state.selectedPrepId = savedId;
            showToast(state.prepEditId ? 'Prep Card updated!' : 'Prep Card created!');
            await loadOverview();
        } catch (err) {
            showToast(err.message || 'Failed to save Prep Card.', true);
        } finally {
            state.prepSaving = false;
            if (state.prepModalOpen) renderPrepModal();
        }
    }

    async function handleDeletePrep(prepId) {
        if (!window.confirm('Delete this Weekly Prep Card and its check-ins?')) return;
        try {
            const res = await fetch(`/api/facilitator-hub/prep/${encodeURIComponent(prepId)}`, {
                method: 'DELETE',
                credentials: 'same-origin'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Failed to delete Prep Card.');
            }
            if (Number(state.selectedPrepId) === Number(prepId)) {
                state.selectedPrepId = null;
            }
            showToast('Prep Card deleted.');
            await loadOverview();
        } catch (err) {
            showToast(err.message || 'Delete failed.', true);
        }
    }

    async function handleSubmitDebrief() {
        if (state.debriefSubmitting || !state.overview) return;
        const groups = Array.isArray(state.overview.groups) ? state.overview.groups : [];
        let groupLabel = '';
        let smallGroupId = null;

        if (groups.length > 0 && state.debriefGroupSelect && state.debriefGroupSelect !== '__custom__') {
            const matched = groups.find(g => String(g.id) === String(state.debriefGroupSelect));
            if (matched) {
                groupLabel = matched.name;
                smallGroupId = matched.id;
            }
        }
        if (!groupLabel) {
            groupLabel = String(state.debriefCustomGroup || '').trim();
        }
        if (!groupLabel) {
            showToast('Please choose or enter a Group / Fire Circle name.', true);
            return;
        }

        const payload = {
            prep_session_id: state.selectedPrepId || null,
            small_group_id: smallGroupId,
            group_label: groupLabel,
            session_date: String(state.debriefDate || state.overview.today_manila || '').trim(),
            vibe_score: Number(state.debriefVibe || 4),
            attendee_count: state.debriefAttendeeCount === '' ? null : Number(state.debriefAttendeeCount),
            highlight_text: String(state.debriefHighlight || '').trim(),
            prayer_or_support_note: String(state.debriefSupportNote || '').trim(),
            flagged_youth: state.debriefFlags.map(f => ({
                youth_id: f.youth_id,
                reason: f.reason
            }))
        };

        state.debriefSubmitting = true;
        renderWorkspace();
        try {
            const res = await fetch('/api/facilitator-hub/debriefs', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Unable to submit Debrief Pulse.');
            }
            state.debriefHighlight = '';
            state.debriefSupportNote = '';
            state.debriefAttendeeCount = '';
            state.debriefFlags = [];
            state.debriefFlagSelectedYouthId = '';
            state.debriefFlagReason = '';
            if (data.queuedOffline || data.offlineQueued) {
                showToast('📡 30-Sec Debrief saved offline — will sync automatically when back online.');
                renderWorkspace();
                return;
            }
            showToast(
                payload.flagged_youth.length > 0
                    ? `⚡ Debrief saved & ${payload.flagged_youth.length} youth synced to FlameKeep!`
                    : '⚡ 30-Sec Debrief submitted!'
            );
            await loadOverview();
        } catch (err) {
            showToast(err.message || 'Debrief submission failed.', true);
        } finally {
            state.debriefSubmitting = false;
            renderWorkspace();
        }
    }

    async function handleCreateCoverRequest() {
        if (state.coverSaving || !state.coverForm || !state.overview) return;
        const groups = Array.isArray(state.overview.groups) ? state.overview.groups : [];
        const f = state.coverForm;
        let groupLabel = '';
        let smallGroupId = null;

        if (groups.length > 0 && f.group_select && f.group_select !== '__custom__') {
            const matched = groups.find(g => String(g.id) === String(f.group_select));
            if (matched) {
                groupLabel = matched.name;
                smallGroupId = matched.id;
            }
        }
        if (!groupLabel) {
            groupLabel = String(f.custom_group || '').trim();
        }
        if (!groupLabel) {
            showToast('Please choose or enter a Group / Session name.', true);
            return;
        }

        if (isOfflineNow()) {
            showToast('Requires an internet connection — reconnect to use this feature.', true);
            return;
        }
        state.coverSaving = true;
        renderCoverModal();
        try {
            const res = await fetch('/api/facilitator-hub/covers', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prep_session_id: state.selectedPrepId || null,
                    small_group_id: smallGroupId,
                    group_label: groupLabel,
                    session_date: String(f.session_date || '').trim(),
                    role_needed: f.role_needed,
                    reason: String(f.reason || '').trim()
                })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Unable to post Cover Request.');
            }
            closeCoverModal();
            showToast('📣 Cover request posted to the board!');
            await loadOverview();
        } catch (err) {
            showToast(err.message || 'Cover request failed.', true);
        } finally {
            state.coverSaving = false;
            if (state.coverModalOpen) renderCoverModal();
        }
    }

    async function handleClaimCover(coverId, confirmOverride = false) {
        if (isOfflineNow()) {
            showToast('Requires an internet connection — reconnect to use this feature.', true);
            return;
        }
        const covers = (state.overview && state.overview.cover_requests) || [];
        const item = covers.find(c => Number(c.id) === Number(coverId));

        if (!confirmOverride && item && item.has_blockout_conflict) {
            openConfirmModal(coverId, item.group_label, item.session_date, item.blockout_reason);
            return;
        }

        try {
            const res = await fetch(`/api/facilitator-hub/covers/${encodeURIComponent(coverId)}/claim`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ confirm_blockout_override: Boolean(confirmOverride) })
            });
            const data = await res.json().catch(() => ({}));
            if (res.status === 409 && data && data.blockout_conflict && !confirmOverride) {
                openConfirmModal(
                    coverId,
                    item ? item.group_label : 'this session',
                    item ? item.session_date : '',
                    data.blockout_reason || ''
                );
                return;
            }
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Unable to claim cover request.');
            }
            closeConfirmModal();
            showToast('🤝 Thank you for stepping in! Cover slot claimed.');
            await loadOverview();
        } catch (err) {
            showToast(err.message || 'Claim failed.', true);
        }
    }

    async function handleCancelCover(coverId) {
        if (isOfflineNow()) {
            showToast('Requires an internet connection — reconnect to use this feature.', true);
            return;
        }
        try {
            const res = await fetch(`/api/facilitator-hub/covers/${encodeURIComponent(coverId)}/cancel`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({})
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Unable to cancel cover request.');
            }
            showToast('Cover request cancelled.');
            await loadOverview();
        } catch (err) {
            showToast(err.message || 'Cancel failed.', true);
        }
    }

    async function handleReopenCover(coverId) {
        try {
            const res = await fetch(`/api/facilitator-hub/covers/${encodeURIComponent(coverId)}/reopen`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({})
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Unable to release cover slot.');
            }
            showToast('↩️ Cover slot reopened on the board.');
            await loadOverview();
        } catch (err) {
            showToast(err.message || 'Reopen failed.', true);
        }
    }

    // ----------------------------------------------------------------------
    // 6. DELEGATED EVENT LISTENERS (ZERO INLINE ONCLICK / ONSUBMIT)
    // ----------------------------------------------------------------------
    function bindWorkspaceEvents(container) {
        container.addEventListener('click', async (evt) => {
            const tabBtn = evt.target.closest('[data-fhub-tab]');
            if (tabBtn) {
                state.activeSubTab = tabBtn.getAttribute('data-fhub-tab');
                renderWorkspace();
                return;
            }

            const selectPrepBtn = evt.target.closest('[data-fhub-select-prep]');
            if (selectPrepBtn) {
                state.selectedPrepId = Number(selectPrepBtn.getAttribute('data-fhub-select-prep'));
                renderWorkspace();
                return;
            }

            const vibeBtn = evt.target.closest('[data-fhub-vibe]');
            if (vibeBtn) {
                state.debriefVibe = Number(vibeBtn.getAttribute('data-fhub-vibe')) || 4;
                renderWorkspace();
                return;
            }

            const removeFlagBtn = evt.target.closest('[data-fhub-remove-flag]');
            if (removeFlagBtn) {
                const yid = Number(removeFlagBtn.getAttribute('data-fhub-remove-flag'));
                state.debriefFlags = state.debriefFlags.filter(f => Number(f.youth_id) !== yid);
                renderWorkspace();
                return;
            }

            const actionBtn = evt.target.closest('[data-fhub-action]');
            if (!actionBtn) return;
            const action = actionBtn.getAttribute('data-fhub-action');

            if (action === 'reload') {
                await loadOverview();
            } else if (action === 'open-prep-modal') {
                openPrepModal(null);
            } else if (action === 'edit-prep') {
                const prepId = Number(actionBtn.getAttribute('data-prep-id'));
                const prep = (state.overview && state.overview.prep_sessions || []).find(s => Number(s.id) === prepId);
                if (prep) openPrepModal(prep);
            } else if (action === 'delete-prep') {
                const prepId = Number(actionBtn.getAttribute('data-prep-id'));
                await handleDeletePrep(prepId);
            } else if (action === 'checkin-prep') {
                const prepId = Number(actionBtn.getAttribute('data-prep-id'));
                const status = actionBtn.getAttribute('data-status') || 'ready';
                await handlePrepCheckin(prepId, status);
            } else if (action === 'copy-prep') {
                const prepId = Number(actionBtn.getAttribute('data-prep-id'));
                const prep = (state.overview && state.overview.prep_sessions || []).find(s => Number(s.id) === prepId);
                if (prep) {
                    const ok = await copyPlainText(buildPrepCopyText(prep));
                    showToast(ok ? '📋 Prep brief copied for Messenger/Viber!' : 'Unable to copy to clipboard.', !ok);
                }
            } else if (action === 'add-debrief-flag') {
                const yid = Number(state.debriefFlagSelectedYouthId);
                if (!yid) {
                    showToast('Select a youth from the list first.', true);
                    return;
                }
                if (state.debriefFlags.length >= 5) {
                    showToast('Maximum of 5 youth per debrief.', true);
                    return;
                }
                if (state.debriefFlags.some(f => Number(f.youth_id) === yid)) {
                    showToast('That youth is already flagged in this debrief.', true);
                    return;
                }
                const list = (state.overview && state.overview.selectable_youth) || [];
                const match = list.find(y => Number(y.youth_id) === yid);
                state.debriefFlags.push({
                    youth_id: yid,
                    name: match ? match.name : `Youth #${yid}`,
                    reason: String(state.debriefFlagReason || '').trim() || 'Follow-up after Fire Circle'
                });
                state.debriefFlagSelectedYouthId = '';
                state.debriefFlagReason = '';
                renderWorkspace();
            } else if (action === 'open-cover-modal') {
                openCoverModal();
            } else if (action === 'claim-cover') {
                const coverId = Number(actionBtn.getAttribute('data-cover-id'));
                await handleClaimCover(coverId, false);
            } else if (action === 'cancel-cover') {
                const coverId = Number(actionBtn.getAttribute('data-cover-id'));
                await handleCancelCover(coverId);
            } else if (action === 'reopen-cover') {
                const coverId = Number(actionBtn.getAttribute('data-cover-id'));
                await handleReopenCover(coverId);
            }
        });

        container.addEventListener('input', (evt) => {
            const el = evt.target.closest('[data-fhub-field]');
            if (!el) return;
            const field = el.getAttribute('data-fhub-field');
            state[field] = el.value;
            if (field === 'debriefSearchFilter') {
                renderWorkspace();
                const restored = container.querySelector('[data-fhub-field="debriefSearchFilter"]');
                if (restored) {
                    restored.focus();
                    restored.setSelectionRange(restored.value.length, restored.value.length);
                }
            }
        });

        container.addEventListener('change', (evt) => {
            const el = evt.target.closest('[data-fhub-field]');
            if (!el) return;
            const field = el.getAttribute('data-fhub-field');
            state[field] = el.value;
            if (field === 'debriefGroupSelect') {
                renderWorkspace();
            }
        });

        container.addEventListener('submit', async (evt) => {
            const form = evt.target.closest('[data-fhub-form="debrief"]');
            if (!form) return;
            evt.preventDefault();
            await handleSubmitDebrief();
        });
    }

    function bindPrepModalEvents(overlay) {
        overlay.addEventListener('click', (evt) => {
            if (evt.target === overlay) {
                closePrepModal();
                return;
            }
            const removePairing = evt.target.closest('[data-fhub-remove-pairing]');
            if (removePairing && state.prepForm) {
                const idx = Number(removePairing.getAttribute('data-fhub-remove-pairing'));
                state.prepForm.facilitator_pairings.splice(idx, 1);
                if (state.prepForm.facilitator_pairings.length === 0) {
                    state.prepForm.facilitator_pairings.push({ group_name: '', lead_name: '', co_lead_name: '' });
                }
                renderPrepModal();
                return;
            }
            const btn = evt.target.closest('[data-fhub-action]');
            if (!btn) return;
            const action = btn.getAttribute('data-fhub-action');
            if (action === 'close-prep-modal') {
                closePrepModal();
            } else if (action === 'add-pairing-row' && state.prepForm) {
                state.prepForm.facilitator_pairings.push({ group_name: '', lead_name: '', co_lead_name: '' });
                renderPrepModal();
            }
        });

        overlay.addEventListener('input', (evt) => {
            if (!state.prepForm) return;
            const fieldEl = evt.target.closest('[data-fhub-prep-field]');
            if (fieldEl) {
                state.prepForm[fieldEl.getAttribute('data-fhub-prep-field')] = fieldEl.value;
                return;
            }
            const pairEl = evt.target.closest('[data-fhub-pairing-idx]');
            if (pairEl) {
                const idx = Number(pairEl.getAttribute('data-fhub-pairing-idx'));
                const key = pairEl.getAttribute('data-fhub-pairing-key');
                if (state.prepForm.facilitator_pairings[idx]) {
                    state.prepForm.facilitator_pairings[idx][key] = pairEl.value;
                }
            }
        });

        overlay.addEventListener('change', (evt) => {
            if (!state.prepForm) return;
            const fieldEl = evt.target.closest('[data-fhub-prep-field]');
            if (fieldEl) {
                state.prepForm[fieldEl.getAttribute('data-fhub-prep-field')] = fieldEl.value;
            }
        });

        overlay.addEventListener('submit', async (evt) => {
            const form = evt.target.closest('[data-fhub-form="prep"]');
            if (!form) return;
            evt.preventDefault();
            await handleSavePrepForm();
        });
    }

    function bindCoverModalEvents(overlay) {
        overlay.addEventListener('click', (evt) => {
            if (evt.target === overlay) {
                closeCoverModal();
                return;
            }
            const btn = evt.target.closest('[data-fhub-action]');
            if (btn && btn.getAttribute('data-fhub-action') === 'close-cover-modal') {
                closeCoverModal();
            }
        });

        overlay.addEventListener('input', (evt) => {
            if (!state.coverForm) return;
            const el = evt.target.closest('[data-fhub-cover-field]');
            if (el) {
                state.coverForm[el.getAttribute('data-fhub-cover-field')] = el.value;
            }
        });

        overlay.addEventListener('change', (evt) => {
            if (!state.coverForm) return;
            const el = evt.target.closest('[data-fhub-cover-field]');
            if (el) {
                const key = el.getAttribute('data-fhub-cover-field');
                state.coverForm[key] = el.value;
                if (key === 'group_select') renderCoverModal();
            }
        });

        overlay.addEventListener('submit', async (evt) => {
            const form = evt.target.closest('[data-fhub-form="cover"]');
            if (!form) return;
            evt.preventDefault();
            await handleCreateCoverRequest();
        });
    }

    function bindConfirmModalEvents(overlay) {
        overlay.addEventListener('click', async (evt) => {
            if (evt.target === overlay) {
                closeConfirmModal();
                return;
            }
            const btn = evt.target.closest('[data-fhub-action]');
            if (!btn) return;
            const action = btn.getAttribute('data-fhub-action');
            if (action === 'close-confirm-modal') {
                closeConfirmModal();
            } else if (action === 'confirm-claim-override' && state.confirmCoverId) {
                await handleClaimCover(state.confirmCoverId, true);
            }
        });
    }

    // ----------------------------------------------------------------------
    // 7. BOOTSTRAP WRAPPERS
    // ----------------------------------------------------------------------
    function wrapBuildNav() {
        if (typeof window.buildNav === 'function' && !window.buildNav._fhubWrapped) {
            const orig = window.buildNav;
            const wrapped = function () {
                const res = orig.apply(this, arguments);
                injectSidebarButton();
                void probeDynamicAccess();
                return res;
            };
            wrapped._fhubWrapped = true;
            window.buildNav = wrapped;
        }
    }

    function wrapSwitchTab() {
        if (typeof window.switchTab === 'function' && !window.switchTab._fhubWrapped) {
            const orig = window.switchTab;
            const wrapped = async function (tabId) {
                if (tabId === 'facilitatorHubTab') {
                    return openWorkspace();
                }
                return orig.apply(this, arguments);
            };
            wrapped._fhubWrapped = true;
            window.switchTab = wrapped;
        }
    }

    function bindGlobalNav() {
        document.addEventListener('click', (evt) => {
            const btn = evt.target.closest('[data-fhub-nav="open"]');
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

    const FacilitatorHub = {
        openWorkspace,
        loadOverview,
        canAccessHub,
        probeDynamicAccess,
        escapeHtml,
        buildPrepCopyText
    };

    window.FacilitatorHub = FacilitatorHub;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})(window, document);
