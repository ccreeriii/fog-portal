/* ==========================================================================
   FOG Portal Sprint 3 (v131) — FOG Equip Online Facilitator Training Mini-LMS
   Zero PIN Friction · Anti-Skip Watch Verification · Visual Quiz Builder
   Strict XSS Safety: escapeHtml() + delegated data-eq-* handlers (zero inline onclick)
   ========================================================================== */
(function (window, document) {
    'use strict';

    const TRACK_META = Object.freeze({
        new_facilitator: { label: '🌱 Brand-New Track', badgeClass: 'eq-badge-green' },
        returning_facilitator: { label: '🔥 Returning Track', badgeClass: 'eq-badge-orange' },
        ministry: { label: '⛪ Ministry Track', badgeClass: 'eq-badge-indigo' },
        general: { label: '📘 General Track', badgeClass: 'eq-badge-blue' }
    });

    const CONTENT_TYPE_META = Object.freeze({
        reading: { label: '📖 Reading Guide' },
        youtube: { label: '▶️ YouTube Video' },
        video_file: { label: '🎬 Private Video' }
    });

    const state = {
        lastUserKey: null,
        activeSubTab: 'learner', // learner | matrix | manage
        loadingCourses: false,
        courses: [],
        canManage: false,
        viewer: null,

        // Player Modal State
        playerOpen: false,
        playerLoading: false,
        activeCourseDetail: null,
        activeModuleIndex: 0,
        quizSelections: {}, // { [moduleId]: { [qIndex]: optionIndex } }
        quizResults: {},    // { [moduleId]: lastSubmissionResponse }
        quizSubmitting: false,
        readingBusy: false,

        // Playback tracking runtime
        ytPlayer: null,
        ytPollTimer: null,
        pendingDeltaSec: 0,
        lastVideoPos: null,
        heartbeatInFlight: false,
        activePlayerModuleId: null,
        durationSyncedForModId: null,
        queuedEndedFlush: null,
        embeddedHostEl: null,
        embeddedSubTab: 'matrix',

        // Admin Matrix State
        matrixLoading: false,
        matrixData: null,
        matrixCourseFilter: '',
        matrixStatusFilter: 'all',
        matrixSearch: '',
        matrixPage: 1,
        matrixPageSize: '10',
        syncingForm: false,
        promotingId: null,

        // Enroll Modal State
        enrollCourseId: '',
        enrollSearch: '',
        enrollSelectedIds: new Set(),
        enrollSaving: false,

        // Course Editor Modal State
        courseEditorId: null,
        courseForm: null,
        courseSaving: false,

        // Modules Manager & Builder Modal State
        modulesCourseId: null,
        modulesCourseTitle: '',
        modulesList: [],
        modulesLoading: false,
        moduleEditorMode: 'list', // list | edit
        moduleEditorId: null,
        moduleForm: null,
        moduleSaving: false,
        videoUploading: false,
        videoUploadStatus: ''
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

    function isAuthenticated() {
        return window.koinoniaAuthStatus === 'authenticated';
    }

    function isEquipAdmin() {
        if (!isAuthenticated()) return false;
        if (isSuperadmin()) return true;
        if (typeof window.hasPerm !== 'function') return false;
        return Boolean(
            window.hasPerm('access_shepherd_lead') ||
            window.hasPerm('manage_permissions') ||
            window.hasPerm('access_permissions')
        );
    }

    function getTrackMeta(trackType) {
        return TRACK_META[trackType] || TRACK_META.general;
    }

    function extractYoutubeId(rawUrl) {
        if (typeof rawUrl !== 'string') return '';
        const trimmed = rawUrl.trim();
        if (!trimmed) return '';
        if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
        try {
            const url = new URL(trimmed);
            const host = url.hostname.toLowerCase();
            if (host === 'youtu.be') {
                const seg = url.pathname.replace(/^\/+/, '').split('/')[0];
                return /^[a-zA-Z0-9_-]{11}$/.test(seg) ? seg : '';
            }
            if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
                const v = url.searchParams.get('v');
                if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
                const parts = url.pathname.split('/').filter(Boolean);
                if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && /^[a-zA-Z0-9_-]{11}$/.test(parts[1] || '')) {
                    return parts[1];
                }
            }
        } catch (err) {
            return '';
        }
        return '';
    }

    function renderSafeMarkdown(rawText) {
        const text = String(rawText || '').trim();
        if (!text) return '';
        const lines = text.split(/\r?\n/);
        const htmlParts = [];
        let inList = false;

        const formatInline = (line) => {
            const escaped = escapeHtml(line);
            return escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        };

        for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) {
                if (inList) {
                    htmlParts.push('</ul>');
                    inList = false;
                }
                continue;
            }
            if (line.startsWith('- ') || line.startsWith('* ')) {
                if (!inList) {
                    htmlParts.push('<ul>');
                    inList = true;
                }
                htmlParts.push(`<li>${formatInline(line.slice(2).trim())}</li>`);
                continue;
            }
            if (inList) {
                htmlParts.push('</ul>');
                inList = false;
            }
            if (line.startsWith('## ')) {
                htmlParts.push(`<h4>${formatInline(line.slice(3).trim())}</h4>`);
            } else if (line.startsWith('# ')) {
                htmlParts.push(`<h3>${formatInline(line.slice(2).trim())}</h3>`);
            } else if (line.startsWith('> ')) {
                htmlParts.push(`<div class="eq-guide-callout">${formatInline(line.slice(2).trim())}</div>`);
            } else {
                htmlParts.push(`<p>${formatInline(line)}</p>`);
            }
        }
        if (inList) htmlParts.push('</ul>');
        return htmlParts.join('');
    }

    function showToast(message, isError) {
        let toast = document.getElementById('fogEquipToast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'fogEquipToast';
            toast.className = 'eq-toast';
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
        }, 3400);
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
    // 1. CONTAINERS & SIDEBAR INJECTION (ZERO PIN GATE)
    // ----------------------------------------------------------------------
    function ensureContainers() {
        const mainContainer = document.getElementById('mainContainer');
        if (mainContainer && !document.getElementById('fogEquipTab')) {
            const tab = document.createElement('div');
            tab.id = 'fogEquipTab';
            tab.className = 'tab-content eq-root';
            mainContainer.appendChild(tab);
            bindWorkspaceEvents(tab);
        }

        if (!document.getElementById('fogEquipPlayerModal')) {
            const overlay = document.createElement('div');
            overlay.id = 'fogEquipPlayerModal';
            overlay.className = 'eq-modal-overlay';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            overlay.setAttribute('aria-labelledby', 'eqPlayerModalTitle');
            document.body.appendChild(overlay);
            bindPlayerModalEvents(overlay);
        }

        if (!document.getElementById('fogEquipCourseModal')) {
            const overlay = document.createElement('div');
            overlay.id = 'fogEquipCourseModal';
            overlay.className = 'eq-modal-overlay eq-modal-overlay--top';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            document.body.appendChild(overlay);
            bindCourseModalEvents(overlay);
        }

        if (!document.getElementById('fogEquipModulesModal')) {
            const overlay = document.createElement('div');
            overlay.id = 'fogEquipModulesModal';
            overlay.className = 'eq-modal-overlay eq-modal-overlay--top';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            document.body.appendChild(overlay);
            bindModulesModalEvents(overlay);
        }

        if (!document.getElementById('fogEquipEnrollModal')) {
            const overlay = document.createElement('div');
            overlay.id = 'fogEquipEnrollModal';
            overlay.className = 'eq-modal-overlay eq-modal-overlay--top';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            document.body.appendChild(overlay);
            bindEnrollModalEvents(overlay);
        }
    }

    function injectSidebarButton() {
        const sidebar = document.getElementById('sidebarNav');
        if (!sidebar) return;
        const existing = sidebar.querySelector('[data-eq-nav="open"]');
        if (!isAuthenticated()) {
            if (existing) existing.remove();
            return;
        }
        if (existing) return;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nav-btn';
        btn.setAttribute('data-target', 'fogEquipTab');
        btn.setAttribute('data-eq-nav', 'open');
        btn.textContent = '🎓 FOG Equip';

        const emberBtn = sidebar.querySelector('[data-target="embercareTab"]');
        const discipleshipBtn = sidebar.querySelector('[data-target="discipleshipTab"]');
        const profileBtn = sidebar.querySelector('[data-target="profileTab"]');
        const anchor = emberBtn || discipleshipBtn || profileBtn;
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

    function showEquipTabDirect() {
        ensureContainers();
        document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
        const tab = document.getElementById('fogEquipTab');
        if (tab) tab.classList.add('active');
        document.querySelectorAll('#sidebarNav .nav-btn').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-target') === 'fogEquipTab');
        });
        if (typeof window.closeSidebar === 'function') window.closeSidebar();
    }

    async function openWorkspace() {
        if (!isAuthenticated()) {
            showToast('Please sign in to access FOG Equip.', true);
            return false;
        }

        const userKey = String(window.currentUser || '');
        if (state.lastUserKey !== userKey) {
            state.lastUserKey = userKey;
            state.activeSubTab = 'learner';
            state.courses = [];
            state.matrixData = null;
            state.quizSelections = {};
            state.quizResults = {};
            closePlayerModal();
            closeCourseModal();
            closeModulesModal();
            closeEnrollModal();
        }

        showEquipTabDirect();
        await loadCourses();
        if (state.canManage && state.activeSubTab === 'matrix') {
            await loadAdminMatrix();
        }
        return true;
    }

    // ----------------------------------------------------------------------
    // 2. DATA LOADING
    // ----------------------------------------------------------------------
    async function loadCourses() {
        ensureContainers();
        state.loadingCourses = true;
        renderWorkspace();

        try {
            const res = await fetch('/api/equip/courses', {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || `Unable to load courses (${res.status})`);
            }
            state.courses = Array.isArray(data.courses) ? data.courses : [];
            state.canManage = Boolean(data.can_manage || isEquipAdmin());
            state.viewer = data.viewer || null;
            if (!state.canManage && state.activeSubTab !== 'learner') {
                state.activeSubTab = 'learner';
            }
        } catch (err) {
            showToast(err.message || 'Unable to load FOG Equip courses.', true);
        } finally {
            state.loadingCourses = false;
            renderWorkspace();
        }
    }

    async function loadAdminMatrix() {
        if (!state.canManage) return;
        if ((window.navigator && window.navigator.onLine === false) || window.koinoniaAuthStatus === 'offline-readonly') {
            showToast('Requires an internet connection — reconnect to use this feature.', true);
            return;
        }
        state.matrixLoading = true;
        renderWorkspace();

        const params = new URLSearchParams();
        if (state.matrixCourseFilter) params.set('course_id', state.matrixCourseFilter);
        if (state.matrixStatusFilter && state.matrixStatusFilter !== 'all') {
            params.set('status', state.matrixStatusFilter);
        }
        if (state.matrixSearch.trim()) params.set('search', state.matrixSearch.trim());

        try {
            const res = await fetch(`/api/equip/admin/matrix?${params.toString()}`, {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || `Unable to load completion matrix (${res.status})`);
            }
            state.matrixData = data;
        } catch (err) {
            showToast(err.message || 'Unable to load completion matrix.', true);
        } finally {
            state.matrixLoading = false;
            renderWorkspace();
        }
    }

    async function enrollInCourse(courseId, openAfter = true) {
        if ((window.navigator && window.navigator.onLine === false) || window.koinoniaAuthStatus === 'offline-readonly') {
            showToast('Requires an internet connection — reconnect to use this feature.', true);
            return;
        }
        try {
            const res = await fetch(`/api/equip/courses/${Number(courseId)}/enroll`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({})
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Could not enroll in track.');
            }
            showToast(data.already_enrolled ? 'Welcome back to your track!' : 'Enrolled! Let’s spark the fire 🔥');
            await loadCourses();
            if (openAfter) {
                await openCoursePlayer(courseId);
            }
        } catch (err) {
            showToast(err.message || 'Unable to enroll.', true);
        }
    }

    function renderEmbeddedTracker() {
        const host = state.embeddedHostEl;
        if (!host || !document.contains(host)) return;

        const isManage = state.embeddedSubTab === 'manage';
        const bodyHtml = isManage ? renderManageCoursesView() : renderAdminMatrixView();
        host.innerHTML = `
            <div class="eq-embedded-wrap">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
                    <div class="eq-subnav" role="tablist" style="margin:0;padding:0;">
                        <button type="button" class="eq-subnav-btn ${!isManage ? 'active' : ''}" data-eq-embedded-tab="matrix">
                            📊 Completion Matrix
                        </button>
                        <button type="button" class="eq-subnav-btn ${isManage ? 'active' : ''}" data-eq-embedded-tab="manage">
                            🛠 Manage Courses
                        </button>
                    </div>
                    <button type="button" class="eq-btn eq-btn-sm" data-eq-action="open-full-equip">
                        🎓 Open Full FOG Equip
                    </button>
                </div>
                ${bodyHtml}
            </div>
        `;
    }

    async function renderAdminTrackerInto(containerEl) {
        if (!containerEl) return;
        ensureContainers();
        containerEl.classList.add('eq-root');
        state.embeddedHostEl = containerEl;
        bindWorkspaceEvents(containerEl);

        if (!isEquipAdmin()) {
            containerEl.innerHTML = `<div class="eq-empty">Facilitator Training Tracker is available to Shepherd Leads and Admins.</div>`;
            return;
        }

        state.canManage = true;
        renderEmbeddedTracker();

        if (!Array.isArray(state.courses) || state.courses.length === 0) {
            await loadCourses();
        }
        await loadAdminMatrix();
        renderEmbeddedTracker();
    }

    // ----------------------------------------------------------------------
    // 3. WORKSPACE RENDERING
    // ----------------------------------------------------------------------
    function renderWorkspace() {
        renderEmbeddedTracker();
        const container = document.getElementById('fogEquipTab');
        if (!container) return;

        const enrolledCourses = state.courses.filter(c => c.is_enrolled);
        const totalCompletedMods = state.courses.reduce((sum, c) => sum + Number(c.completed_modules || 0), 0);
        const certifiedCount = state.courses.filter(c => c.is_certified).length;

        const adminSubNav = state.canManage ? `
            <button type="button" class="eq-subnav-btn ${state.activeSubTab === 'matrix' ? 'active' : ''}" data-eq-tab="matrix">
                📊 Completion Matrix
            </button>
            <button type="button" class="eq-subnav-btn ${state.activeSubTab === 'manage' ? 'active' : ''}" data-eq-tab="manage">
                🛠 Manage Courses
            </button>
        ` : '';

        let bodyHtml = '';
        if (state.activeSubTab === 'matrix' && state.canManage) {
            bodyHtml = renderAdminMatrixView();
        } else if (state.activeSubTab === 'manage' && state.canManage) {
            bodyHtml = renderManageCoursesView();
        } else {
            bodyHtml = renderLearnerHubView(enrolledCourses.length, totalCompletedMods, certifiedCount);
        }

        container.innerHTML = `
            <div class="eq-shell">
                <section class="eq-hero">
                    <div>
                        <h2 class="eq-hero-title">🎓 FOG Equip</h2>
                        <p class="eq-hero-sub">
                            Online Facilitator Training &amp; Leadership Tracks — learn at your pace, verify lessons, complete scenario checks, and earn Growth XP.
                        </p>
                    </div>
                    <div class="eq-hero-badges">
                        <span class="eq-badge eq-badge-orange">🌱 Brand-New &amp; 🔥 Returning Tracks</span>
                        ${certifiedCount > 0 ? `<span class="eq-badge eq-badge-green">🏆 ${escapeHtml(certifiedCount)} Certified</span>` : ''}
                        ${window.FacilitatorHub && window.FacilitatorHub.canAccessHub() ? `<button type="button" class="eq-btn eq-btn-soft" data-fhub-nav="open">🤝 Facilitator Hub</button>` : ''}
                    </div>
                </section>

                <div class="eq-subnav" role="tablist">
                    <button type="button" class="eq-subnav-btn ${state.activeSubTab === 'learner' ? 'active' : ''}" data-eq-tab="learner">
                        📚 My Training
                    </button>
                    ${adminSubNav}
                </div>

                ${bodyHtml}
            </div>
        `;
    }

    function renderLearnerHubView(enrolledCount, completedMods, certifiedCount) {
        if (state.loadingCourses && state.courses.length === 0) {
            return `<div class="eq-empty">Loading FOG Equip training pathways…</div>`;
        }

        const publishedCourses = state.courses.filter(c => c.status === 'published');
        if (publishedCourses.length === 0) {
            return `<div class="eq-empty">No training tracks are published yet. Check back soon!</div>`;
        }

        const cardsHtml = publishedCourses.map(course => {
            const track = getTrackMeta(course.track_type);
            const pct = Number(course.completion_pct || 0);
            const done = Number(course.completed_modules || 0);
            const total = Number(course.module_count || 0);

            let statusPill = '<span class="eq-badge eq-badge-slate">✨ Open Track</span>';
            if (course.is_certified) {
                statusPill = `<span class="eq-badge eq-badge-green">🏆 ${escapeHtml(course.badge_label || 'Certified')}</span>`;
            } else if (course.enrollment && course.enrollment.status === 'in_progress') {
                statusPill = '<span class="eq-badge eq-badge-blue">⚡ In Progress</span>';
            } else if (course.is_enrolled) {
                statusPill = '<span class="eq-badge eq-badge-amber">📌 Enrolled</span>';
            }

            let actionBtn = '';
            if (course.is_certified) {
                actionBtn = `<button type="button" class="eq-btn eq-btn-success" data-eq-action="open-course" data-course-id="${escapeHtml(course.id)}">🏆 Review Certified Track</button>`;
            } else if (course.is_enrolled) {
                actionBtn = `<button type="button" class="eq-btn eq-btn-primary" data-eq-action="open-course" data-course-id="${escapeHtml(course.id)}">${done > 0 ? 'Continue Training →' : 'Start Training →'}</button>`;
            } else {
                actionBtn = `
                    <button type="button" class="eq-btn eq-btn-primary" data-eq-action="enroll-course" data-course-id="${escapeHtml(course.id)}">+ Enroll &amp; Start</button>
                    <button type="button" class="eq-btn" data-eq-action="open-course" data-course-id="${escapeHtml(course.id)}">Preview</button>
                `;
            }

            return `
                <article class="eq-course-card ${course.is_certified ? 'is-certified' : ''}">
                    <div class="eq-course-top">
                        <span class="eq-badge ${track.badgeClass}">${escapeHtml(track.label)}</span>
                        ${statusPill}
                    </div>
                    <div>
                        <h3 class="eq-course-title">${escapeHtml(course.title)}</h3>
                        <p class="eq-course-sub">${escapeHtml(course.subtitle || '')}</p>
                    </div>
                    <div class="eq-progress-wrap">
                        <div class="eq-progress-meta">
                            <span>${escapeHtml(done)} of ${escapeHtml(total)} modules (${escapeHtml(pct)}%)</span>
                            <span>✨ +${escapeHtml(course.total_xp || 0)} Growth XP</span>
                        </div>
                        <div class="eq-progress-track">
                            <div class="eq-progress-fill ${course.is_certified ? 'is-complete' : ''}" style="width:${Math.max(0, Math.min(100, pct))}%;"></div>
                        </div>
                    </div>
                    <div class="eq-card-actions">${actionBtn}</div>
                </article>
            `;
        }).join('');

        return `
            <div class="eq-kpi-grid">
                <div class="eq-kpi-card tone-orange">
                    <span class="eq-kpi-val">${escapeHtml(enrolledCount)}</span>
                    <span class="eq-kpi-label">Enrolled Tracks</span>
                </div>
                <div class="eq-kpi-card tone-blue">
                    <span class="eq-kpi-val">${escapeHtml(completedMods)}</span>
                    <span class="eq-kpi-label">Modules Completed</span>
                </div>
                <div class="eq-kpi-card tone-green">
                    <span class="eq-kpi-val">${escapeHtml(certifiedCount)}</span>
                    <span class="eq-kpi-label">Certifications Earned</span>
                </div>
                <div class="eq-kpi-card tone-slate">
                    <span class="eq-kpi-val">${escapeHtml(publishedCourses.length)}</span>
                    <span class="eq-kpi-label">Available Tracks</span>
                </div>
            </div>
            <div class="eq-course-grid">${cardsHtml}</div>
        `;
    }

    function renderAdminMatrixView() {
        const data = state.matrixData;
        const kpis = (data && data.kpis) || {
            total_enrolled: 0,
            completed_count: 0,
            in_progress_count: 0,
            not_started_count: 0
        };
        const allRows = (data && Array.isArray(data.rows)) ? data.rows : [];
        const courseOptions = (data && Array.isArray(data.courses)) ? data.courses : state.courses;

        const totalRows = allRows.length;
        const pageSizeNum = state.matrixPageSize === 'all' ? Math.max(1, totalRows) : Number(state.matrixPageSize || 10);
        const totalPages = Math.max(1, Math.ceil(totalRows / pageSizeNum));
        if (state.matrixPage > totalPages) state.matrixPage = totalPages;
        const startIdx = (state.matrixPage - 1) * pageSizeNum;
        const pageRows = allRows.slice(startIdx, startIdx + pageSizeNum);

        const courseOptsHtml = [
            `<option value="">All Courses</option>`,
            ...courseOptions.map(c =>
                `<option value="${escapeHtml(c.id)}" ${String(state.matrixCourseFilter) === String(c.id) ? 'selected' : ''}>${escapeHtml(c.title)}</option>`
            )
        ].join('');

        const statusChips = [
            { value: 'all', label: 'All' },
            { value: 'completed', label: '🏆 Completed' },
            { value: 'in_progress', label: '⚡ In Progress' },
            { value: 'not_started', label: '📌 Not Started' }
        ].map(chip => `
            <button type="button" class="eq-chip ${state.matrixStatusFilter === chip.value ? 'active' : ''}" data-eq-matrix-status="${escapeHtml(chip.value)}">
                ${escapeHtml(chip.label)}
            </button>
        `).join('');

        const rowsHtml = state.matrixLoading && !data
            ? `<div class="eq-empty">Loading completion matrix…</div>`
            : pageRows.length === 0
                ? `<div class="eq-empty">No enrolled learners match this filter yet. Click <strong>🔄 Sync 2027 Sign-Up Form</strong> or <strong>+ Enroll Member</strong> above.</div>`
                : `<div class="eq-matrix-list">${pageRows.map(row => {
                    const track = getTrackMeta(row.track_type);
                    const isComplete = row.status === 'completed';
                    const isPromoted = Boolean(row.promoted_to_care_at || row.has_facilitator_care);
                    const statusBadge = isComplete
                        ? '<span class="eq-badge eq-badge-green">🏆 Certified</span>'
                        : row.status === 'in_progress'
                            ? '<span class="eq-badge eq-badge-blue">⚡ In Progress</span>'
                            : '<span class="eq-badge eq-badge-slate">📌 Enrolled</span>';

                    return `
                        <div class="eq-matrix-card">
                            <div class="eq-matrix-head">
                                <div>
                                    <div class="eq-matrix-name">${escapeHtml(row.name)}</div>
                                    <div class="eq-matrix-meta">${escapeHtml(row.course_title)} · Via ${escapeHtml(row.enrolled_via || 'manual')}</div>
                                </div>
                                <div style="display:flex;gap:5px;flex-wrap:wrap;">
                                    <span class="eq-badge ${track.badgeClass}">${escapeHtml(track.label)}</span>
                                    ${statusBadge}
                                    ${isPromoted ? '<span class="eq-badge eq-badge-indigo">✅ Active Facilitator</span>' : ''}
                                </div>
                            </div>
                            <div class="eq-progress-wrap" style="margin-bottom:10px;">
                                <div class="eq-progress-meta">
                                    <span>${escapeHtml(row.modules_completed)}/${escapeHtml(row.total_modules)} modules (${escapeHtml(row.completion_pct)}%)</span>
                                    <span>Avg Watch: ${escapeHtml(row.avg_watch_pct)}%${row.last_activity_at ? ` · Last: ${escapeHtml(row.last_activity_at)}` : ''}</span>
                                </div>
                                <div class="eq-progress-track">
                                    <div class="eq-progress-fill ${isComplete ? 'is-complete' : ''}" style="width:${Math.max(0, Math.min(100, Number(row.completion_pct || 0)))}%;"></div>
                                </div>
                            </div>
                            <div class="eq-card-actions">
                                <button type="button" class="eq-btn eq-btn-sm" data-eq-action="copy-reminder" data-name="${escapeHtml(row.name)}" data-course="${escapeHtml(row.course_title)}" data-done="${escapeHtml(row.modules_completed)}" data-total="${escapeHtml(row.total_modules)}">
                                    📋 Copy Reminder
                                </button>
                                ${isPromoted
                                    ? `<span class="eq-badge eq-badge-green" style="align-self:center;">🔥 FlameKeep Enabled</span>`
                                    : `<button type="button" class="eq-btn eq-btn-sm eq-btn-success" data-eq-action="promote-facilitator" data-enrollment-id="${escapeHtml(row.enrollment_id)}" ${state.promotingId === row.enrollment_id ? 'disabled' : ''}>
                                        ${state.promotingId === row.enrollment_id ? 'Approving…' : '✅ Approve Facilitator'}
                                       </button>`
                                }
                            </div>
                        </div>
                    `;
                }).join('')}</div>`;

        const pageSizes = ['10', '20', '30', '50', 'all'].map(sz =>
            `<option value="${sz}" ${state.matrixPageSize === sz ? 'selected' : ''}>${sz === 'all' ? 'All' : `${sz} / page`}</option>`
        ).join('');

        return `
            <div class="eq-kpi-grid">
                <div class="eq-kpi-card tone-orange">
                    <span class="eq-kpi-val">${escapeHtml(kpis.total_enrolled)}</span>
                    <span class="eq-kpi-label">Total Enrolled</span>
                </div>
                <div class="eq-kpi-card tone-green">
                    <span class="eq-kpi-val">${escapeHtml(kpis.completed_count)}</span>
                    <span class="eq-kpi-label">Completed &amp; Certified</span>
                </div>
                <div class="eq-kpi-card tone-blue">
                    <span class="eq-kpi-val">${escapeHtml(kpis.in_progress_count)}</span>
                    <span class="eq-kpi-label">In Progress</span>
                </div>
                <div class="eq-kpi-card tone-slate">
                    <span class="eq-kpi-val">${escapeHtml(kpis.not_started_count)}</span>
                    <span class="eq-kpi-label">Not Started</span>
                </div>
            </div>

            <div class="eq-toolbar">
                <button type="button" class="eq-btn eq-btn-primary" data-eq-action="sync-form" ${state.syncingForm ? 'disabled' : ''}>
                    ${state.syncingForm ? '⏳ Syncing Form…' : '🔄 Sync 2027 Sign-Up Form'}
                </button>
                <button type="button" class="eq-btn eq-btn-indigo" data-eq-action="open-enroll-modal">
                    + Enroll Member
                </button>
                <button type="button" class="eq-btn" data-eq-action="export-csv">
                    ⬇ Export CSV
                </button>
            </div>

            <div class="eq-filter-bar">
                <div class="eq-grid-2">
                    <select class="eq-select" data-eq-matrix-course="1" aria-label="Filter by course">${courseOptsHtml}</select>
                    <input type="search" class="eq-input" data-eq-matrix-search="1" value="${escapeHtml(state.matrixSearch)}" placeholder="Search learner name or course…">
                </div>
                <div class="eq-chip-row">${statusChips}</div>
            </div>

            ${rowsHtml}

            <div class="eq-pager">
                <span>Showing ${totalRows === 0 ? 0 : startIdx + 1}–${Math.min(totalRows, startIdx + pageSizeNum)} of ${escapeHtml(totalRows)}</span>
                <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                    <select class="eq-select" style="width:auto;min-height:34px;padding:4px 8px;font-size:0.78rem;" data-eq-matrix-pagesize="1" aria-label="Page size">${pageSizes}</select>
                    <button type="button" class="eq-btn eq-btn-sm" data-eq-matrix-page="prev" ${state.matrixPage <= 1 ? 'disabled' : ''}>← Prev</button>
                    <span>Page ${escapeHtml(state.matrixPage)} / ${escapeHtml(totalPages)}</span>
                    <button type="button" class="eq-btn eq-btn-sm" data-eq-matrix-page="next" ${state.matrixPage >= totalPages ? 'disabled' : ''}>Next →</button>
                </div>
            </div>
        `;
    }

    function renderManageCoursesView() {
        const cardsHtml = state.courses.length === 0
            ? `<div class="eq-empty">No courses yet. Create your first training track!</div>`
            : `<div class="eq-course-grid">${state.courses.map(course => {
                const track = getTrackMeta(course.track_type);
                const statusBadge = course.status === 'published'
                    ? '<span class="eq-badge eq-badge-green">Published</span>'
                    : course.status === 'draft'
                        ? '<span class="eq-badge eq-badge-amber">Draft</span>'
                        : '<span class="eq-badge eq-badge-slate">Archived</span>';
                return `
                    <article class="eq-course-card">
                        <div class="eq-course-top">
                            <span class="eq-badge ${track.badgeClass}">${escapeHtml(track.label)}</span>
                            ${statusBadge}
                        </div>
                        <div>
                            <h3 class="eq-course-title">${escapeHtml(course.title)}</h3>
                            <p class="eq-course-sub">${escapeHtml(course.subtitle || '')}</p>
                            <div class="eq-matrix-meta" style="margin-top:6px;">
                                Slug: <code>${escapeHtml(course.slug)}</code> · ${escapeHtml(course.module_count)} module(s) · Badge: ${escapeHtml(course.badge_label)}
                            </div>
                        </div>
                        <div class="eq-card-actions">
                            <button type="button" class="eq-btn eq-btn-sm eq-btn-primary" data-eq-action="manage-modules" data-course-id="${escapeHtml(course.id)}">
                                🧩 Modules (${escapeHtml(course.module_count)})
                            </button>
                            <button type="button" class="eq-btn eq-btn-sm" data-eq-action="edit-course" data-course-id="${escapeHtml(course.id)}">
                                ✏️ Edit Course
                            </button>
                            <button type="button" class="eq-btn eq-btn-sm eq-btn-danger" data-eq-action="delete-course" data-course-id="${escapeHtml(course.id)}" data-course-title="${escapeHtml(course.title)}">
                                🗑 Delete
                            </button>
                        </div>
                    </article>
                `;
            }).join('')}</div>`;

        return `
            <div class="eq-toolbar">
                <button type="button" class="eq-btn eq-btn-primary" data-eq-action="new-course">
                    + New Training Track
                </button>
                <button type="button" class="eq-btn" data-eq-action="refresh-courses">
                    🔄 Refresh
                </button>
            </div>
            ${cardsHtml}
        `;
    }

    // ----------------------------------------------------------------------
    // 4. INTERACTIVE MODULE PLAYER & ANTI-SKIP PLAYBACK TRACKING
    // ----------------------------------------------------------------------
    function teardownPlaybackTrackers(flushRemaining = true) {
        if (flushRemaining && state.activePlayerModuleId && state.pendingDeltaSec >= 1) {
            const dur = state.ytPlayer && typeof state.ytPlayer.getDuration === 'function'
                ? state.ytPlayer.getDuration()
                : undefined;
            void flushWatchHeartbeat(state.activePlayerModuleId, state.lastVideoPos || 0, {
                duration_seconds: dur
            });
        }
        if (state.ytPollTimer) {
            clearInterval(state.ytPollTimer);
            state.ytPollTimer = null;
        }
        if (state.ytPlayer) {
            try { state.ytPlayer.destroy(); } catch (err) {}
            state.ytPlayer = null;
        }
        state.pendingDeltaSec = 0;
        state.lastVideoPos = null;
        state.activePlayerModuleId = null;
        state.durationSyncedForModId = null;
        state.queuedEndedFlush = null;
    }

    async function openCoursePlayer(courseId, preferredModuleIndex = null) {
        ensureContainers();
        teardownPlaybackTrackers(false);

        const overlay = document.getElementById('fogEquipPlayerModal');
        if (!overlay) return;

        state.playerOpen = true;
        state.playerLoading = true;
        state.activeCourseDetail = null;
        overlay.classList.add('active');
        renderPlayerModal();

        try {
            const res = await fetch(`/api/equip/courses/${Number(courseId)}`, {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || `Unable to open course (${res.status})`);
            }
            state.activeCourseDetail = data;
            const mods = Array.isArray(data.modules) ? data.modules : [];
            if (preferredModuleIndex !== null && preferredModuleIndex >= 0 && preferredModuleIndex < mods.length) {
                state.activeModuleIndex = preferredModuleIndex;
            } else {
                const firstIncomplete = mods.findIndex(m => !m.progress || !m.progress.completed_at);
                state.activeModuleIndex = firstIncomplete >= 0 ? firstIncomplete : 0;
            }
        } catch (err) {
            showToast(err.message || 'Unable to load training track.', true);
            closePlayerModal();
            return;
        } finally {
            state.playerLoading = false;
            renderPlayerModal();
        }
    }

    function closePlayerModal() {
        teardownPlaybackTrackers(true);
        state.playerOpen = false;
        const overlay = document.getElementById('fogEquipPlayerModal');
        if (overlay) {
            overlay.classList.remove('active');
            overlay.innerHTML = '';
        }
    }

    function getActiveModule() {
        const detail = state.activeCourseDetail;
        if (!detail || !Array.isArray(detail.modules) || detail.modules.length === 0) return null;
        const idx = Math.max(0, Math.min(detail.modules.length - 1, state.activeModuleIndex));
        return detail.modules[idx] || null;
    }

    async function flushWatchHeartbeat(moduleId, currentPosition, extra = {}) {
        if (!moduleId) return;
        const isVideoEnded = extra.video_ended === true;
        const isSyncDuration = extra.sync_duration === true;
        const rawDur = Number(extra.duration_seconds);
        const validDur = Number.isFinite(rawDur) && rawDur >= 10 && rawDur <= 14400
            ? Math.round(rawDur)
            : undefined;

        if (state.heartbeatInFlight) {
            if (isVideoEnded) {
                state.queuedEndedFlush = {
                    moduleId,
                    currentPosition,
                    extra: Object.assign({}, extra, { video_ended: true })
                };
            }
            return;
        }

        const delta = isVideoEnded
            ? Math.max(0, Math.round(state.pendingDeltaSec))
            : Math.floor(state.pendingDeltaSec);

        if (!extra.reading_acknowledged && !isVideoEnded && !isSyncDuration && delta < 1) return;
        if (isSyncDuration && !validDur && delta < 1) return;

        state.heartbeatInFlight = true;
        if (!extra.reading_acknowledged && delta > 0) {
            state.pendingDeltaSec = Math.max(0, state.pendingDeltaSec - delta);
        }

        try {
            const posSec = Math.max(
                0,
                Math.floor(
                    isVideoEnded && validDur && (!Number.isFinite(Number(currentPosition)) || Number(currentPosition) < validDur - 2)
                        ? validDur
                        : (Number(currentPosition) || 0)
                )
            );
            const payload = extra.reading_acknowledged
                ? { reading_acknowledged: true }
                : {
                    delta_seconds: delta,
                    current_position: posSec,
                    duration_seconds: validDur,
                    video_ended: isVideoEnded ? true : undefined
                };

            const res = await fetch(`/api/equip/modules/${Number(moduleId)}/progress`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.success && data.progress && state.activeCourseDetail) {
                const targetMod = (state.activeCourseDetail.modules || []).find(m => Number(m.id) === Number(moduleId));
                if (targetMod) {
                    const wasVerified = Number(targetMod.progress && targetMod.progress.watch_verified) === 1;
                    targetMod.progress = Object.assign({}, targetMod.progress, data.progress);
                    if (Number.isFinite(Number(data.progress.duration_seconds)) && Number(data.progress.duration_seconds) >= 10) {
                        targetMod.duration_seconds = Math.round(Number(data.progress.duration_seconds));
                    }
                    updateWatchProgressUi(targetMod, !wasVerified && Number(data.progress.watch_verified) === 1);
                }
            }
        } catch (err) {
            // Non-blocking network retry on next tick
        } finally {
            state.heartbeatInFlight = false;
            if (state.queuedEndedFlush) {
                const queued = state.queuedEndedFlush;
                state.queuedEndedFlush = null;
                void flushWatchHeartbeat(queued.moduleId, queued.currentPosition, queued.extra);
            }
        }
    }

    function updateWatchProgressUi(mod, justUnlockedQuiz) {
        const panel = document.getElementById('eqWatchPanel');
        const label = document.getElementById('eqWatchLabel');
        const fill = document.getElementById('eqWatchFill');
        const pct = Number(mod.progress && mod.progress.watch_pct) || 0;
        const verified = Number(mod.progress && mod.progress.watch_verified) === 1;
        const minPct = Number(mod.min_watch_pct || 85);

        if (panel) panel.classList.toggle('verified', verified);
        if (label) {
            label.textContent = verified
                ? `Watched: ${pct}% · Quiz Unlocked ✅`
                : `Watched: ${pct}% · Watch ${minPct}% to unlock Scenario Check`;
        }
        if (fill) {
            fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
            fill.classList.toggle('is-complete', verified);
        }

        if (justUnlockedQuiz) {
            showToast('Lesson verified! Scenario Check unlocked ✅');
            const quizSlot = document.getElementById('eqQuizSlot');
            if (quizSlot) {
                quizSlot.innerHTML = renderScenarioQuizHtml(mod);
            }
        }
    }

    function ensureYoutubeApiLoaded(callback) {
        if (window.YT && typeof window.YT.Player === 'function') {
            callback();
            return;
        }
        if (!window._fogEquipYtCallbacks) window._fogEquipYtCallbacks = [];
        window._fogEquipYtCallbacks.push(callback);

        if (!document.getElementById('fogEquipYtApiScript')) {
            const prevReady = window.onYouTubeIframeAPIReady;
            window.onYouTubeIframeAPIReady = function () {
                if (typeof prevReady === 'function') {
                    try { prevReady(); } catch (err) {}
                }
                const cbs = window._fogEquipYtCallbacks || [];
                window._fogEquipYtCallbacks = [];
                cbs.forEach(fn => {
                    try { fn(); } catch (err) {}
                });
            };
            const script = document.createElement('script');
            script.id = 'fogEquipYtApiScript';
            script.src = 'https://www.youtube.com/iframe_api';
            script.async = true;
            document.head.appendChild(script);
        }
    }

    function attachPlaybackTrackers(mod) {
        teardownPlaybackTrackers(false);
        if (!mod || mod.content_type === 'reading') return;
        state.activePlayerModuleId = Number(mod.id);

        if (mod.content_type === 'video_file') {
            const videoEl = document.getElementById('eqHtml5Video');
            if (!videoEl) return;

            const syncHtml5DurationOnce = () => {
                if (state.durationSyncedForModId === Number(mod.id)) return;
                const dur = Number(videoEl.duration);
                if (Number.isFinite(dur) && dur >= 10 && dur <= 14400) {
                    state.durationSyncedForModId = Number(mod.id);
                    void flushWatchHeartbeat(mod.id, videoEl.currentTime || 0, {
                        duration_seconds: Math.round(dur),
                        sync_duration: true
                    });
                }
            };

            videoEl.addEventListener('loadedmetadata', syncHtml5DurationOnce);
            videoEl.addEventListener('play', syncHtml5DurationOnce);
            if (videoEl.readyState >= 1) {
                syncHtml5DurationOnce();
            }

            videoEl.addEventListener('timeupdate', () => {
                if (videoEl.paused || videoEl.ended) {
                    state.lastVideoPos = videoEl.currentTime;
                    return;
                }
                const cur = videoEl.currentTime;
                if (state.lastVideoPos !== null) {
                    const diff = cur - state.lastVideoPos;
                    // Count only real continuous forward playback (ignore manual seeks/scrubs)
                    if (diff > 0 && diff <= 2.5) {
                        state.pendingDeltaSec += diff;
                    }
                }
                state.lastVideoPos = cur;
                if (state.pendingDeltaSec >= 10) {
                    void flushWatchHeartbeat(mod.id, cur, { duration_seconds: Math.round(videoEl.duration || 0) });
                }
            });

            videoEl.addEventListener('seeking', () => {
                state.lastVideoPos = videoEl.currentTime;
            });

            videoEl.addEventListener('pause', () => {
                if (state.pendingDeltaSec >= 1) {
                    void flushWatchHeartbeat(mod.id, videoEl.currentTime, { duration_seconds: Math.round(videoEl.duration || 0) });
                }
            });

            videoEl.addEventListener('ended', () => {
                const dur = Number.isFinite(videoEl.duration) && videoEl.duration >= 10
                    ? Math.round(videoEl.duration)
                    : undefined;
                const endPos = dur || Math.round(videoEl.currentTime || 0);
                void flushWatchHeartbeat(mod.id, endPos, {
                    duration_seconds: dur,
                    video_ended: true
                });
            });
            return;
        }

        if (mod.content_type === 'youtube') {
            const videoId = extractYoutubeId(mod.video_url);
            if (!videoId) return;
            ensureYoutubeApiLoaded(() => {
                const host = document.getElementById('eqYtPlayerHost');
                if (!host || !state.playerOpen || state.activePlayerModuleId !== Number(mod.id)) return;
                const getYtDurationRounded = () => {
                    if (!state.ytPlayer || typeof state.ytPlayer.getDuration !== 'function') return undefined;
                    const d = Number(state.ytPlayer.getDuration());
                    return Number.isFinite(d) && d >= 10 && d <= 14400 ? Math.round(d) : undefined;
                };
                const syncYtDurationOnce = () => {
                    if (state.durationSyncedForModId === Number(mod.id)) return;
                    const dur = getYtDurationRounded();
                    if (dur) {
                        state.durationSyncedForModId = Number(mod.id);
                        const pos = state.ytPlayer && typeof state.ytPlayer.getCurrentTime === 'function'
                            ? state.ytPlayer.getCurrentTime()
                            : 0;
                        void flushWatchHeartbeat(mod.id, pos, {
                            duration_seconds: dur,
                            sync_duration: true
                        });
                    }
                };
                try {
                    state.ytPlayer = new window.YT.Player('eqYtPlayerHost', {
                        videoId,
                        playerVars: {
                            playsinline: 1,
                            rel: 0,
                            modestbranding: 1
                        },
                        events: {
                            onReady: () => {
                                syncYtDurationOnce();
                            },
                            onStateChange: (event) => {
                                if (!window.YT || !window.YT.PlayerState) return;
                                if (event.data === window.YT.PlayerState.PLAYING) {
                                    syncYtDurationOnce();
                                    return;
                                }
                                if (event.data === window.YT.PlayerState.PAUSED) {
                                    const pos = state.ytPlayer && typeof state.ytPlayer.getCurrentTime === 'function'
                                        ? state.ytPlayer.getCurrentTime()
                                        : 0;
                                    const dur = getYtDurationRounded();
                                    void flushWatchHeartbeat(mod.id, pos, { duration_seconds: dur });
                                    return;
                                }
                                if (event.data === window.YT.PlayerState.ENDED) {
                                    const dur = getYtDurationRounded();
                                    const rawPos = state.ytPlayer && typeof state.ytPlayer.getCurrentTime === 'function'
                                        ? state.ytPlayer.getCurrentTime()
                                        : 0;
                                    const endPos = dur || rawPos;
                                    void flushWatchHeartbeat(mod.id, endPos, {
                                        duration_seconds: dur,
                                        video_ended: true
                                    });
                                }
                            }
                        }
                    });
                    state.ytPollTimer = setInterval(() => {
                        if (!state.ytPlayer || typeof state.ytPlayer.getPlayerState !== 'function') return;
                        if (window.YT && state.ytPlayer.getPlayerState() === window.YT.PlayerState.PLAYING) {
                            syncYtDurationOnce();
                            state.pendingDeltaSec += 1;
                            const pos = typeof state.ytPlayer.getCurrentTime === 'function'
                                ? state.ytPlayer.getCurrentTime()
                                : 0;
                            state.lastVideoPos = pos;
                            if (state.pendingDeltaSec >= 10) {
                                const dur = getYtDurationRounded();
                                void flushWatchHeartbeat(mod.id, pos, { duration_seconds: dur });
                            }
                        }
                    }, 1000);
                } catch (err) {
                    // Fallback link remains visible below player
                }
            });
        }
    }

    function renderScenarioQuizHtml(mod) {
        const prog = mod.progress || {};
        const verified = Number(prog.watch_verified) === 1;
        const questions = Array.isArray(mod.quiz) ? mod.quiz : [];
        const selections = state.quizSelections[mod.id] || {};
        const lastResult = state.quizResults[mod.id] || null;
        const alreadyPassed = Number(prog.quiz_passed) === 1;

        if (!verified) {
            const hint = mod.content_type === 'reading'
                ? 'Read the facilitator guide above and tap "✓ I’ve Read & Understood This Guide" to unlock the Scenario Check.'
                : `Watch at least ${escapeHtml(mod.min_watch_pct || 85)}% of the training video above to unlock the Scenario Check.`;
            return `
                <div class="eq-quiz-locked">
                    <div style="font-size:1.5rem;margin-bottom:6px;">🔒</div>
                    <strong>Scenario Check Locked</strong>
                    <p style="margin:6px 0 0;">${hint}</p>
                </div>
            `;
        }

        if (questions.length === 0) {
            return `
                <div class="eq-quiz-feedback ok">
                    ✅ Lesson verified! No scenario quiz is attached to this module.
                    ${!alreadyPassed ? `<div style="margin-top:8px;"><button type="button" class="eq-btn eq-btn-success" data-eq-action="submit-quiz" data-module-id="${escapeHtml(mod.id)}">Mark Module Complete (+${escapeHtml(mod.xp_reward)} XP)</button></div>` : ''}
                </div>
            `;
        }

        const qHtml = questions.map((q, qIdx) => {
            const chosen = selections[qIdx];
            const graded = lastResult && Array.isArray(lastResult.results) ? lastResult.results[qIdx] : null;
            const optsHtml = (q.options || []).map((opt, oIdx) => {
                let cls = 'eq-quiz-opt';
                if (chosen === oIdx) cls += ' selected';
                if (graded && graded.selectedIndex === oIdx) {
                    cls += graded.correct ? ' is-correct' : ' is-wrong';
                }
                return `
                    <button type="button" class="${cls}" data-eq-quiz-opt="1" data-module-id="${escapeHtml(mod.id)}" data-q-idx="${escapeHtml(qIdx)}" data-o-idx="${escapeHtml(oIdx)}">
                        <span>${chosen === oIdx ? '●' : '○'}</span>
                        <span>${escapeHtml(opt)}</span>
                    </button>
                `;
            }).join('');

            const feedbackHtml = graded && graded.feedback
                ? `<div class="eq-quiz-feedback ${graded.correct ? 'ok' : 'retry'}">
                    <strong>${graded.correct ? '✅ Spot on!' : '💡 Coach Tip:'}</strong> ${escapeHtml(graded.feedback)}
                   </div>`
                : '';

            return `
                <div class="eq-quiz-question">
                    <p class="eq-quiz-prompt">${escapeHtml(qIdx + 1)}. ${escapeHtml(q.prompt)}</p>
                    <div class="eq-quiz-options">${optsHtml}</div>
                    ${feedbackHtml}
                </div>
            `;
        }).join('');

        let resultBanner = '';
        if (lastResult) {
            if (lastResult.passed) {
                resultBanner = `
                    <div class="eq-quiz-feedback ok" style="margin-top:10px;">
                        <strong>🎉 Module Passed (${escapeHtml(lastResult.score_pct)}%)!</strong>
                        ${lastResult.xp_awarded_now > 0 ? `You earned <strong>+${escapeHtml(lastResult.xp_awarded_now)} Growth XP</strong>! ` : ''}
                        ${lastResult.course_completed ? `🏆 You completed the entire track and earned <strong>${escapeHtml(lastResult.badge_label)}</strong>!` : ''}
                    </div>
                `;
            } else {
                resultBanner = `
                    <div class="eq-quiz-feedback retry" style="margin-top:10px;">
                        <strong>Score: ${escapeHtml(lastResult.score_pct)}%</strong> — Review the coaching tips above and try again to pass this module!
                    </div>
                `;
            }
        } else if (alreadyPassed) {
            resultBanner = `
                <div class="eq-quiz-feedback ok" style="margin-top:10px;">
                    ✅ You already passed this Scenario Check (Best score: ${escapeHtml(prog.quiz_best_score || 100)}%). You can review anytime!
                </div>
            `;
        }

        return `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                <h4 style="margin:0;font-size:0.96rem;color:#0F172A;">📝 Scenario Check (${escapeHtml(questions.length)} question${questions.length === 1 ? '' : 's'})</h4>
                <span class="eq-badge eq-badge-orange">✨ +${escapeHtml(mod.xp_reward || 25)} Growth XP</span>
            </div>
            ${qHtml}
            ${resultBanner}
            <div class="eq-card-actions" style="margin-top:12px;">
                <button type="button" class="eq-btn eq-btn-primary" data-eq-action="submit-quiz" data-module-id="${escapeHtml(mod.id)}" ${state.quizSubmitting ? 'disabled' : ''}>
                    ${state.quizSubmitting ? 'Grading…' : (alreadyPassed ? 'Retake Scenario Check' : 'Submit Scenario Check')}
                </button>
            </div>
        `;
    }

    function renderPlayerModal() {
        const overlay = document.getElementById('fogEquipPlayerModal');
        if (!overlay || !state.playerOpen) return;

        if (state.playerLoading || !state.activeCourseDetail) {
            overlay.innerHTML = `
                <div class="eq-modal-dialog">
                    <div class="eq-modal-header">
                        <div class="eq-modal-title-wrap"><h3 id="eqPlayerModalTitle" class="eq-modal-title">Loading Training Track…</h3></div>
                        <button type="button" class="eq-modal-close" data-eq-action="close-player" aria-label="Close">&times;</button>
                    </div>
                    <div class="eq-modal-body"><div class="eq-empty">Preparing your lesson…</div></div>
                </div>
            `;
            return;
        }

        const { course, enrollment, modules } = state.activeCourseDetail;
        const mod = getActiveModule();
        const isCertified = Boolean(enrollment && enrollment.certified_at);
        const track = getTrackMeta(course.track_type);

        const stepperHtml = (modules || []).map((m, idx) => {
            const done = Boolean(m.progress && m.progress.completed_at);
            const active = idx === state.activeModuleIndex;
            return `
                <button type="button" class="eq-step-pill ${active ? 'active' : ''} ${done ? 'done' : ''}" data-eq-select-mod="${escapeHtml(idx)}">
                    <span>${done ? '✓' : escapeHtml(idx + 1)}</span>
                    <span>${escapeHtml(m.title.slice(0, 26))}${m.title.length > 26 ? '…' : ''}</span>
                </button>
            `;
        }).join('');

        let lessonContentHtml = '<div class="eq-empty">This track has no modules yet.</div>';
        if (mod) {
            const prog = mod.progress || {};
            const pct = Number(prog.watch_pct || 0);
            const verified = Number(prog.watch_verified) === 1;
            const minPct = Number(mod.min_watch_pct || 85);

            let mediaHtml = '';
            if (mod.content_type === 'youtube') {
                const ytId = extractYoutubeId(mod.video_url);
                mediaHtml = `
                    <div class="eq-video-stage">
                        ${ytId
                            ? `<div id="eqYtPlayerHost"></div>`
                            : `<div style="color:#E2E8F0;padding:24px;text-align:center;">Video link is not configured yet.</div>`
                        }
                    </div>
                    <div id="eqWatchPanel" class="eq-watch-panel ${verified ? 'verified' : ''}">
                        <div class="eq-progress-meta">
                            <span id="eqWatchLabel">${verified ? `Watched: ${escapeHtml(pct)}% · Quiz Unlocked ✅` : `Watched: ${escapeHtml(pct)}% · Watch ${escapeHtml(minPct)}% to unlock Scenario Check`}</span>
                            ${mod.video_url ? `<a href="${escapeHtml(mod.video_url)}" target="_blank" rel="noopener noreferrer" style="color:#EA580C;font-weight:700;text-decoration:none;">Open on YouTube ↗</a>` : ''}
                        </div>
                        <div class="eq-progress-track">
                            <div id="eqWatchFill" class="eq-progress-fill ${verified ? 'is-complete' : ''}" style="width:${Math.max(0, Math.min(100, pct))}%;"></div>
                        </div>
                    </div>
                `;
            } else if (mod.content_type === 'video_file') {
                mediaHtml = `
                    <div class="eq-video-stage">
                        <video id="eqHtml5Video" controls playsinline preload="metadata" src="${escapeHtml(mod.video_url)}"></video>
                    </div>
                    <div id="eqWatchPanel" class="eq-watch-panel ${verified ? 'verified' : ''}">
                        <div class="eq-progress-meta">
                            <span id="eqWatchLabel">${verified ? `Watched: ${escapeHtml(pct)}% · Quiz Unlocked ✅` : `Watched: ${escapeHtml(pct)}% · Watch ${escapeHtml(minPct)}% to unlock Scenario Check`}</span>
                            <span style="color:#64748B;font-size:0.74rem;">Private FOG Equip Stream</span>
                        </div>
                        <div class="eq-progress-track">
                            <div id="eqWatchFill" class="eq-progress-fill ${verified ? 'is-complete' : ''}" style="width:${Math.max(0, Math.min(100, pct))}%;"></div>
                        </div>
                    </div>
                `;
            }

            const guideHtml = mod.guide_markdown
                ? `<div class="eq-guide-prose">${renderSafeMarkdown(mod.guide_markdown)}</div>`
                : '';

            const readingAckHtml = mod.content_type === 'reading'
                ? `<div style="margin-top:14px;">
                    ${verified
                        ? `<span class="eq-badge eq-badge-green">✅ Guide Read &amp; Verified — Scenario Check Unlocked</span>`
                        : `<button type="button" class="eq-btn eq-btn-success" data-eq-action="ack-reading" data-module-id="${escapeHtml(mod.id)}" ${state.readingBusy ? 'disabled' : ''}>
                            ${state.readingBusy ? 'Saving…' : '✓ I’ve Read & Understood This Guide'}
                           </button>`
                    }
                   </div>`
                : '';

            lessonContentHtml = `
                <div class="eq-lesson-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                        <span class="eq-badge eq-badge-slate">Module ${escapeHtml(state.activeModuleIndex + 1)} of ${escapeHtml(modules.length)} · ${escapeHtml((CONTENT_TYPE_META[mod.content_type] || CONTENT_TYPE_META.reading).label)}</span>
                        ${prog.completed_at ? '<span class="eq-badge eq-badge-green">✅ Completed</span>' : ''}
                    </div>
                    <h3 style="margin:0 0 6px;font-size:1.05rem;color:#0F172A;">${escapeHtml(mod.title)}</h3>
                    ${mod.summary ? `<p style="margin:0 0 12px;font-size:0.85rem;color:#475569;">${escapeHtml(mod.summary)}</p>` : ''}
                    ${mediaHtml}
                    ${guideHtml ? `<div style="margin-top:12px;">${guideHtml}</div>` : ''}
                    ${readingAckHtml}
                </div>

                <div id="eqQuizSlot" class="eq-quiz-card">
                    ${renderScenarioQuizHtml(mod)}
                </div>
            `;
        }

        const hasPrev = state.activeModuleIndex > 0;
        const hasNext = modules && state.activeModuleIndex < modules.length - 1;

        overlay.innerHTML = `
            <div class="eq-modal-dialog">
                <div class="eq-modal-header">
                    <div class="eq-modal-title-wrap">
                        <h3 id="eqPlayerModalTitle" class="eq-modal-title">${escapeHtml(course.title)}</h3>
                        <div class="eq-modal-subtitle">
                            <span class="eq-badge ${track.badgeClass}">${escapeHtml(track.label)}</span>
                            ${isCertified ? `<span class="eq-badge eq-badge-green">🏆 ${escapeHtml(course.badge_label)}</span>` : ''}
                        </div>
                    </div>
                    <button type="button" class="eq-modal-close" data-eq-action="close-player" aria-label="Close">&times;</button>
                </div>

                <div class="eq-modal-body">
                    ${isCertified ? `
                        <div class="eq-certified-banner">
                            <div style="font-size:1.9rem;">🏆</div>
                            <div>
                                <strong style="color:#065F46;font-size:0.96rem;">${escapeHtml(course.badge_label || 'Certified Facilitator')}!</strong>
                                <div style="font-size:0.82rem;color:#047857;margin-top:2px;">
                                    Completed on ${escapeHtml(enrollment.certified_at)} — thank you for stepping up to spark the fire!
                                </div>
                            </div>
                        </div>
                    ` : ''}

                    <div class="eq-stepper">${stepperHtml}</div>
                    ${lessonContentHtml}
                </div>

                <div class="eq-modal-footer">
                    <button type="button" class="eq-btn" data-eq-action="prev-mod" ${hasPrev ? '' : 'disabled'}>← Previous</button>
                    <button type="button" class="eq-btn eq-btn-primary" data-eq-action="${hasNext ? 'next-mod' : 'close-player'}">
                        ${hasNext ? 'Next Module →' : 'Done'}
                    </button>
                </div>
            </div>
        `;

        if (mod) {
            attachPlaybackTrackers(mod);
        }
    }

    // ----------------------------------------------------------------------
    // 5. ADMIN MODALS: COURSE EDITOR, VISUAL MODULE & QUIZ BUILDER, ENROLL
    // ----------------------------------------------------------------------
    function openCourseEditor(courseId = null) {
        ensureContainers();
        const existing = courseId ? state.courses.find(c => Number(c.id) === Number(courseId)) : null;
        state.courseEditorId = existing ? Number(existing.id) : null;
        state.courseForm = existing
            ? {
                title: existing.title || '',
                slug: existing.slug || '',
                subtitle: existing.subtitle || '',
                track_type: existing.track_type || 'general',
                badge_label: existing.badge_label || 'Certified Facilitator',
                status: existing.status || 'published',
                open_enrollment: Number(existing.open_enrollment) === 1,
                sort_order: Number(existing.sort_order || 10)
            }
            : {
                title: '',
                slug: '',
                subtitle: '',
                track_type: 'general',
                badge_label: 'Certified Facilitator',
                status: 'published',
                open_enrollment: true,
                sort_order: state.courses.length + 1
            };
        state.courseSaving = false;
        const overlay = document.getElementById('fogEquipCourseModal');
        if (overlay) {
            overlay.classList.add('active');
            renderCourseModal();
        }
    }

    function closeCourseModal() {
        const overlay = document.getElementById('fogEquipCourseModal');
        if (overlay) {
            overlay.classList.remove('active');
            overlay.innerHTML = '';
        }
    }

    function renderCourseModal() {
        const overlay = document.getElementById('fogEquipCourseModal');
        const f = state.courseForm;
        if (!overlay || !f) return;

        overlay.innerHTML = `
            <div class="eq-modal-dialog" style="max-width:640px;">
                <div class="eq-modal-header">
                    <div class="eq-modal-title-wrap">
                        <h3 class="eq-modal-title">${state.courseEditorId ? '✏️ Edit Training Track' : '✨ New Training Track'}</h3>
                    </div>
                    <button type="button" class="eq-modal-close" data-eq-action="close-course-modal" aria-label="Close">&times;</button>
                </div>
                <div class="eq-modal-body">
                    <div class="eq-modal-card">
                        <div class="eq-field">
                            <label class="eq-label" for="eqCourseTitle">Course Title *</label>
                            <input id="eqCourseTitle" type="text" class="eq-input" value="${escapeHtml(f.title)}" placeholder="e.g. 2027 Worship &amp; Tech Foundations">
                        </div>
                        <div class="eq-grid-2" style="margin-top:10px;">
                            <div class="eq-field">
                                <label class="eq-label" for="eqCourseSlug">URL Slug (optional)</label>
                                <input id="eqCourseSlug" type="text" class="eq-input" value="${escapeHtml(f.slug)}" placeholder="auto-generated-from-title">
                            </div>
                            <div class="eq-field">
                                <label class="eq-label" for="eqCourseTrack">Track Type</label>
                                <select id="eqCourseTrack" class="eq-select">
                                    <option value="new_facilitator" ${f.track_type === 'new_facilitator' ? 'selected' : ''}>🌱 Brand-New Facilitator</option>
                                    <option value="returning_facilitator" ${f.track_type === 'returning_facilitator' ? 'selected' : ''}>🔥 Returning Facilitator</option>
                                    <option value="ministry" ${f.track_type === 'ministry' ? 'selected' : ''}>⛪ Ministry Track</option>
                                    <option value="general" ${f.track_type === 'general' ? 'selected' : ''}>📘 General Track</option>
                                </select>
                            </div>
                        </div>
                        <div class="eq-field" style="margin-top:10px;">
                            <label class="eq-label" for="eqCourseSubtitle">Subtitle / Description</label>
                            <textarea id="eqCourseSubtitle" class="eq-textarea" rows="3" placeholder="Short encouraging summary of this track…">${escapeHtml(f.subtitle)}</textarea>
                        </div>
                        <div class="eq-grid-2" style="margin-top:10px;">
                            <div class="eq-field">
                                <label class="eq-label" for="eqCourseBadge">Completion Badge Label</label>
                                <input id="eqCourseBadge" type="text" class="eq-input" value="${escapeHtml(f.badge_label)}" placeholder="2027 Certified Facilitator">
                            </div>
                            <div class="eq-field">
                                <label class="eq-label" for="eqCourseStatus">Status</label>
                                <select id="eqCourseStatus" class="eq-select">
                                    <option value="published" ${f.status === 'published' ? 'selected' : ''}>Published</option>
                                    <option value="draft" ${f.status === 'draft' ? 'selected' : ''}>Draft (Admin Only)</option>
                                    <option value="archived" ${f.status === 'archived' ? 'selected' : ''}>Archived</option>
                                </select>
                            </div>
                        </div>
                        <div class="eq-grid-2" style="margin-top:10px;">
                            <div class="eq-field">
                                <label class="eq-label" for="eqCourseSort">Sort Order</label>
                                <input id="eqCourseSort" type="number" min="0" class="eq-input" value="${escapeHtml(f.sort_order)}">
                            </div>
                            <label class="eq-member-check-row" style="align-self:end;margin-top:0;">
                                <input id="eqCourseOpen" type="checkbox" ${f.open_enrollment ? 'checked' : ''}>
                                <span>Open Self-Enrollment</span>
                            </label>
                        </div>
                    </div>
                </div>
                <div class="eq-modal-footer">
                    <button type="button" class="eq-btn" data-eq-action="close-course-modal">Cancel</button>
                    <button type="button" class="eq-btn eq-btn-primary" data-eq-action="save-course" ${state.courseSaving ? 'disabled' : ''}>
                        ${state.courseSaving ? 'Saving…' : '💾 Save Course'}
                    </button>
                </div>
            </div>
        `;
    }

    async function openModulesManager(courseId) {
        ensureContainers();
        state.modulesCourseId = Number(courseId);
        state.moduleEditorMode = 'list';
        state.moduleEditorId = null;
        state.moduleForm = null;
        state.modulesLoading = true;
        const overlay = document.getElementById('fogEquipModulesModal');
        if (overlay) {
            overlay.classList.add('active');
            renderModulesModal();
        }

        try {
            const res = await fetch(`/api/equip/courses/${Number(courseId)}?include_answers=1`, {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) throw new Error(data.error || 'Could not load modules.');
            state.modulesCourseTitle = data.course ? data.course.title : 'Course Modules';
            state.modulesList = Array.isArray(data.modules) ? data.modules : [];
        } catch (err) {
            showToast(err.message || 'Unable to load course modules.', true);
            closeModulesModal();
            return;
        } finally {
            state.modulesLoading = false;
            renderModulesModal();
        }
    }

    function closeModulesModal() {
        const overlay = document.getElementById('fogEquipModulesModal');
        if (overlay) {
            overlay.classList.remove('active');
            overlay.innerHTML = '';
        }
    }

    function startModuleBuilder(moduleId = null) {
        const existing = moduleId ? state.modulesList.find(m => Number(m.id) === Number(moduleId)) : null;
        state.moduleEditorMode = 'edit';
        state.moduleEditorId = existing ? Number(existing.id) : null;
        state.videoUploading = false;
        state.videoUploadStatus = '';
        state.moduleForm = existing
            ? {
                title: existing.title || '',
                summary: existing.summary || '',
                content_type: existing.content_type || 'reading',
                video_url: existing.video_url || '',
                duration_seconds: Number(existing.duration_seconds || 300),
                min_watch_pct: Number(existing.min_watch_pct || 85),
                guide_markdown: existing.guide_markdown || '',
                xp_reward: Number(existing.xp_reward || 25),
                sort_order: Number(existing.sort_order || 1),
                quiz: Array.isArray(existing.quiz)
                    ? existing.quiz.map((q, idx) => ({
                        id: q.id || `q_${idx + 1}`,
                        prompt: q.prompt || '',
                        options: Array.isArray(q.options) && q.options.length >= 2 ? q.options.slice() : ['', ''],
                        correctIndex: Number.isInteger(Number(q.correctIndex)) ? Number(q.correctIndex) : 0,
                        feedback: q.feedback || ''
                    }))
                    : []
            }
            : {
                title: '',
                summary: '',
                content_type: 'reading',
                video_url: '',
                duration_seconds: 240,
                min_watch_pct: 85,
                guide_markdown: '',
                xp_reward: 25,
                sort_order: state.modulesList.length + 1,
                quiz: [
                    {
                        id: 'q_1',
                        prompt: '',
                        options: ['', ''],
                        correctIndex: 0,
                        feedback: ''
                    }
                ]
            };
        renderModulesModal();
    }

    function captureModuleFormFromDom(overlay) {
        const f = state.moduleForm;
        if (!f || !overlay) return;
        const val = (id) => {
            const el = overlay.querySelector(`#${id}`);
            return el ? el.value : undefined;
        };
        if (val('eqModTitle') !== undefined) f.title = val('eqModTitle');
        if (val('eqModSummary') !== undefined) f.summary = val('eqModSummary');
        if (val('eqModType') !== undefined) f.content_type = val('eqModType');
        if (val('eqModVideoUrl') !== undefined) f.video_url = val('eqModVideoUrl');
        if (val('eqModDuration') !== undefined) f.duration_seconds = Number(val('eqModDuration') || 300);
        if (val('eqModMinWatch') !== undefined) f.min_watch_pct = Number(val('eqModMinWatch') || 85);
        if (val('eqModXp') !== undefined) f.xp_reward = Number(val('eqModXp') || 25);
        if (val('eqModSort') !== undefined) f.sort_order = Number(val('eqModSort') || 1);
        if (val('eqModGuide') !== undefined) f.guide_markdown = val('eqModGuide');

        f.quiz.forEach((q, qIdx) => {
            const pEl = overlay.querySelector(`[data-eq-q-prompt="${qIdx}"]`);
            const fbEl = overlay.querySelector(`[data-eq-q-feedback="${qIdx}"]`);
            if (pEl) q.prompt = pEl.value;
            if (fbEl) q.feedback = fbEl.value;
            q.options = q.options.map((opt, oIdx) => {
                const oEl = overlay.querySelector(`[data-eq-q-opt="${qIdx}:${oIdx}"]`);
                return oEl ? oEl.value : opt;
            });
            const checkedRadio = overlay.querySelector(`input[name="eqQCorrect_${qIdx}"]:checked`);
            if (checkedRadio) q.correctIndex = Number(checkedRadio.value || 0);
        });
    }

    function renderModulesModal() {
        const overlay = document.getElementById('fogEquipModulesModal');
        if (!overlay) return;

        if (state.modulesLoading) {
            overlay.innerHTML = `
                <div class="eq-modal-dialog">
                    <div class="eq-modal-header">
                        <div class="eq-modal-title-wrap"><h3 class="eq-modal-title">Loading Modules…</h3></div>
                        <button type="button" class="eq-modal-close" data-eq-action="close-modules-modal">&times;</button>
                    </div>
                    <div class="eq-modal-body"><div class="eq-empty">Loading course modules…</div></div>
                </div>
            `;
            return;
        }

        if (state.moduleEditorMode === 'edit' && state.moduleForm) {
            const f = state.moduleForm;
            const quizEditorsHtml = f.quiz.map((q, qIdx) => `
                <div class="eq-quiz-q-editor" style="margin-top:10px;background:#F8FAFC;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
                        <strong style="font-size:0.86rem;">Question ${escapeHtml(qIdx + 1)}</strong>
                        <button type="button" class="eq-btn eq-btn-sm eq-btn-danger" data-eq-action="remove-quiz-q" data-q-idx="${escapeHtml(qIdx)}">Remove</button>
                    </div>
                    <div class="eq-field">
                        <label class="eq-label">Scenario Prompt</label>
                        <textarea class="eq-textarea" rows="2" data-eq-q-prompt="${escapeHtml(qIdx)}" placeholder="Describe a real small-group situation…">${escapeHtml(q.prompt)}</textarea>
                    </div>
                    <div class="eq-field" style="margin-top:8px;">
                        <label class="eq-label">Answer Options (select the correct answer)</label>
                        ${q.options.map((opt, oIdx) => `
                            <div style="display:flex;align-items:center;gap:6px;margin-top:5px;">
                                <input type="radio" name="eqQCorrect_${escapeHtml(qIdx)}" value="${escapeHtml(oIdx)}" ${Number(q.correctIndex) === oIdx ? 'checked' : ''} aria-label="Mark option ${escapeHtml(oIdx + 1)} correct">
                                <input type="text" class="eq-input" style="min-height:36px;" data-eq-q-opt="${escapeHtml(qIdx)}:${escapeHtml(oIdx)}" value="${escapeHtml(opt)}" placeholder="Option ${escapeHtml(oIdx + 1)}">
                                ${q.options.length > 2 ? `<button type="button" class="eq-btn eq-btn-sm eq-btn-danger" data-eq-action="remove-quiz-opt" data-q-idx="${escapeHtml(qIdx)}" data-o-idx="${escapeHtml(oIdx)}">&times;</button>` : ''}
                            </div>
                        `).join('')}
                        ${q.options.length < 6 ? `<button type="button" class="eq-btn eq-btn-sm" style="margin-top:6px;align-self:flex-start;" data-eq-action="add-quiz-opt" data-q-idx="${escapeHtml(qIdx)}">+ Add Option</button>` : ''}
                    </div>
                    <div class="eq-field" style="margin-top:8px;">
                        <label class="eq-label">Coaching Feedback (shown after grading)</label>
                        <input type="text" class="eq-input" data-eq-q-feedback="${escapeHtml(qIdx)}" value="${escapeHtml(q.feedback)}" placeholder="Warm explanation why this approach builds trust…">
                    </div>
                </div>
            `).join('');

            const videoSectionHtml = f.content_type === 'youtube'
                ? `
                    <div class="eq-field" style="margin-top:10px;">
                        <label class="eq-label" for="eqModVideoUrl">YouTube Video URL *</label>
                        <input id="eqModVideoUrl" type="url" class="eq-input" value="${escapeHtml(f.video_url)}" placeholder="https://www.youtube.com/watch?v=...">
                    </div>
                  `
                : f.content_type === 'video_file'
                    ? `
                        <div class="eq-field" style="margin-top:10px;">
                            <label class="eq-label" for="eqModVideoFile">Upload Private MP4 / WebM (max 150 MB)</label>
                            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                                <input id="eqModVideoFile" type="file" accept="video/mp4,video/webm,.mp4,.webm" class="eq-input" style="flex:1 1 200px;">
                                <button type="button" class="eq-btn eq-btn-indigo" data-eq-action="upload-private-video" ${state.videoUploading ? 'disabled' : ''}>
                                    ${state.videoUploading ? 'Uploading…' : '⬆️ Upload Private Video'}
                                </button>
                            </div>
                            ${state.videoUploadStatus ? `<div style="font-size:0.78rem;color:#059669;font-weight:700;">${escapeHtml(state.videoUploadStatus)}</div>` : ''}
                            <input id="eqModVideoUrl" type="text" class="eq-input" value="${escapeHtml(f.video_url)}" placeholder="/api/equip/media/equip-....mp4" readonly>
                        </div>
                      `
                    : '';

            overlay.innerHTML = `
                <div class="eq-modal-dialog">
                    <div class="eq-modal-header">
                        <div class="eq-modal-title-wrap">
                            <h3 class="eq-modal-title">${state.moduleEditorId ? '✏️ Edit Module' : '➕ Add Module'}</h3>
                            <div class="eq-modal-subtitle">${escapeHtml(state.modulesCourseTitle)}</div>
                        </div>
                        <button type="button" class="eq-modal-close" data-eq-action="close-modules-modal">&times;</button>
                    </div>
                    <div class="eq-modal-body">
                        <div class="eq-modal-card">
                            <div class="eq-field">
                                <label class="eq-label" for="eqModTitle">Module Title *</label>
                                <input id="eqModTitle" type="text" class="eq-input" value="${escapeHtml(f.title)}" placeholder="e.g. Hosting a Warm Fire Circle">
                            </div>
                            <div class="eq-field">
                                <label class="eq-label" for="eqModSummary">Short Summary</label>
                                <input id="eqModSummary" type="text" class="eq-input" value="${escapeHtml(f.summary)}" placeholder="1-line overview shown above the lesson">
                            </div>
                            <div class="eq-grid-2" style="margin-top:10px;">
                                <div class="eq-field">
                                    <label class="eq-label" for="eqModType">Lesson Format</label>
                                    <select id="eqModType" class="eq-select" data-eq-mod-type-change="1">
                                        <option value="reading" ${f.content_type === 'reading' ? 'selected' : ''}>📖 Reading Guide</option>
                                        <option value="youtube" ${f.content_type === 'youtube' ? 'selected' : ''}>▶️ YouTube Video</option>
                                        <option value="video_file" ${f.content_type === 'video_file' ? 'selected' : ''}>🎬 Private MP4/WebM Upload</option>
                                    </select>
                                </div>
                                <div class="eq-field">
                                    <label class="eq-label" for="eqModXp">Growth XP Reward</label>
                                    <input id="eqModXp" type="number" min="0" max="500" class="eq-input" value="${escapeHtml(f.xp_reward)}">
                                </div>
                            </div>
                            ${videoSectionHtml}
                            <div class="eq-grid-2" style="margin-top:10px;">
                                <div class="eq-field">
                                    <label class="eq-label" for="eqModDuration">Duration (seconds)</label>
                                    <input id="eqModDuration" type="number" min="10" max="14400" class="eq-input" value="${escapeHtml(f.duration_seconds)}">
                                </div>
                                <div class="eq-field">
                                    <label class="eq-label" for="eqModMinWatch">Min Watch % to Unlock Quiz</label>
                                    <input id="eqModMinWatch" type="number" min="10" max="100" class="eq-input" value="${escapeHtml(f.min_watch_pct)}">
                                </div>
                            </div>
                            <div class="eq-field" style="margin-top:10px;">
                                <label class="eq-label" for="eqModSort">Sort Order</label>
                                <input id="eqModSort" type="number" min="1" class="eq-input" value="${escapeHtml(f.sort_order)}">
                            </div>
                            <div class="eq-field" style="margin-top:10px;">
                                <label class="eq-label" for="eqModGuide">Facilitator Guide Notes (supports # headings, - bullets, **bold**)</label>
                                <textarea id="eqModGuide" class="eq-textarea" rows="6" placeholder="Write encouraging takeaways for facilitators…">${escapeHtml(f.guide_markdown)}</textarea>
                            </div>
                        </div>

                        <div class="eq-modal-card">
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                                <strong style="font-size:0.95rem;">📝 Scenario Check Quiz Builder</strong>
                                <button type="button" class="eq-btn eq-btn-sm eq-btn-primary" data-eq-action="add-quiz-q">+ Add Question</button>
                            </div>
                            ${f.quiz.length === 0 ? '<p style="margin:8px 0 0;font-size:0.82rem;color:#64748B;">No questions yet — add 1–3 practical scenario questions.</p>' : quizEditorsHtml}
                        </div>
                    </div>
                    <div class="eq-modal-footer">
                        <button type="button" class="eq-btn" data-eq-action="back-to-mod-list">← Back to List</button>
                        <button type="button" class="eq-btn eq-btn-primary" data-eq-action="save-module" ${state.moduleSaving ? 'disabled' : ''}>
                            ${state.moduleSaving ? 'Saving…' : '💾 Save Module'}
                        </button>
                    </div>
                </div>
            `;
            return;
        }

        const listHtml = state.modulesList.length === 0
            ? `<div class="eq-empty">No modules in this course yet. Tap <strong>+ Add Module</strong> below!</div>`
            : state.modulesList.map((m, idx) => `
                <div class="eq-modal-card">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
                        <div>
                            <div style="font-weight:800;color:#0F172A;">${escapeHtml(idx + 1)}. ${escapeHtml(m.title)}</div>
                            <div class="eq-matrix-meta">
                                ${escapeHtml((CONTENT_TYPE_META[m.content_type] || CONTENT_TYPE_META.reading).label)} ·
                                ${escapeHtml((m.quiz || []).length)} quiz Qs · +${escapeHtml(m.xp_reward)} XP
                            </div>
                        </div>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" class="eq-btn eq-btn-sm" data-eq-action="edit-module" data-module-id="${escapeHtml(m.id)}">✏️ Edit</button>
                            <button type="button" class="eq-btn eq-btn-sm eq-btn-danger" data-eq-action="delete-module" data-module-id="${escapeHtml(m.id)}" data-module-title="${escapeHtml(m.title)}">🗑</button>
                        </div>
                    </div>
                </div>
            `).join('');

        overlay.innerHTML = `
            <div class="eq-modal-dialog">
                <div class="eq-modal-header">
                    <div class="eq-modal-title-wrap">
                        <h3 class="eq-modal-title">🧩 Course Modules</h3>
                        <div class="eq-modal-subtitle">${escapeHtml(state.modulesCourseTitle)}</div>
                    </div>
                    <button type="button" class="eq-modal-close" data-eq-action="close-modules-modal">&times;</button>
                </div>
                <div class="eq-modal-body">${listHtml}</div>
                <div class="eq-modal-footer">
                    <button type="button" class="eq-btn" data-eq-action="close-modules-modal">Close</button>
                    <button type="button" class="eq-btn eq-btn-primary" data-eq-action="new-module">+ Add Module</button>
                </div>
            </div>
        `;
    }

    function openEnrollModal() {
        ensureContainers();
        const courses = (state.matrixData && state.matrixData.courses) || state.courses;
        state.enrollCourseId = state.matrixCourseFilter || (courses[0] ? String(courses[0].id) : '');
        state.enrollSearch = '';
        state.enrollSelectedIds = new Set();
        state.enrollSaving = false;
        const overlay = document.getElementById('fogEquipEnrollModal');
        if (overlay) {
            overlay.classList.add('active');
            renderEnrollModal();
        }
    }

    function closeEnrollModal() {
        const overlay = document.getElementById('fogEquipEnrollModal');
        if (overlay) {
            overlay.classList.remove('active');
            overlay.innerHTML = '';
        }
    }

    function renderEnrollModal() {
        const overlay = document.getElementById('fogEquipEnrollModal');
        if (!overlay) return;
        const courses = (state.matrixData && state.matrixData.courses) || state.courses;
        const members = (state.matrixData && state.matrixData.members) || [];
        const q = state.enrollSearch.trim().toLowerCase();
        const filteredMembers = members.filter(m => !q || String(m.name || '').toLowerCase().includes(q)).slice(0, 60);

        overlay.innerHTML = `
            <div class="eq-modal-dialog" style="max-width:600px;">
                <div class="eq-modal-header">
                    <div class="eq-modal-title-wrap">
                        <h3 class="eq-modal-title">+ Enroll Members in Training</h3>
                    </div>
                    <button type="button" class="eq-modal-close" data-eq-action="close-enroll-modal">&times;</button>
                </div>
                <div class="eq-modal-body">
                    <div class="eq-modal-card">
                        <div class="eq-field">
                            <label class="eq-label" for="eqEnrollCourse">Training Track</label>
                            <select id="eqEnrollCourse" class="eq-select" data-eq-enroll-course="1">
                                ${courses.map(c => `<option value="${escapeHtml(c.id)}" ${String(state.enrollCourseId) === String(c.id) ? 'selected' : ''}>${escapeHtml(c.title)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="eq-field" style="margin-top:10px;">
                            <label class="eq-label" for="eqEnrollSearch">Find Members (${escapeHtml(state.enrollSelectedIds.size)} selected)</label>
                            <input id="eqEnrollSearch" type="search" class="eq-input" data-eq-enroll-search="1" value="${escapeHtml(state.enrollSearch)}" placeholder="Type a member name…">
                        </div>
                        <div class="eq-member-checklist">
                            ${filteredMembers.length === 0
                                ? '<div style="font-size:0.84rem;color:#64748B;padding:8px;">No matching members found.</div>'
                                : filteredMembers.map(m => `
                                    <label class="eq-member-check-row">
                                        <input type="checkbox" data-eq-enroll-member="${escapeHtml(m.id)}" ${state.enrollSelectedIds.has(Number(m.id)) ? 'checked' : ''}>
                                        <span>${escapeHtml(m.name)}</span>
                                    </label>
                                `).join('')
                            }
                        </div>
                    </div>
                </div>
                <div class="eq-modal-footer">
                    <button type="button" class="eq-btn" data-eq-action="close-enroll-modal">Cancel</button>
                    <button type="button" class="eq-btn eq-btn-primary" data-eq-action="submit-enroll" ${state.enrollSaving || state.enrollSelectedIds.size === 0 ? 'disabled' : ''}>
                        ${state.enrollSaving ? 'Enrolling…' : `Enroll (${escapeHtml(state.enrollSelectedIds.size)})`}
                    </button>
                </div>
            </div>
        `;
    }

    // ----------------------------------------------------------------------
    // 6. DELEGATED EVENT LISTENERS (ZERO INLINE ONCLICK)
    // ----------------------------------------------------------------------
    function bindWorkspaceEvents(tab) {
        if (!tab || tab._fogEquipEventsBound) return;
        tab._fogEquipEventsBound = true;

        tab.addEventListener('click', async (evt) => {
            const embeddedTabBtn = evt.target.closest('[data-eq-embedded-tab]');
            if (embeddedTabBtn) {
                const nextEmbedded = embeddedTabBtn.getAttribute('data-eq-embedded-tab') || 'matrix';
                state.embeddedSubTab = nextEmbedded;
                renderEmbeddedTracker();
                if (nextEmbedded === 'matrix') {
                    await loadAdminMatrix();
                } else if (nextEmbedded === 'manage') {
                    await loadCourses();
                }
                return;
            }

            const subTabBtn = evt.target.closest('[data-eq-tab]');
            if (subTabBtn) {
                const nextTab = subTabBtn.getAttribute('data-eq-tab');
                if (nextTab === 'matrix' && !state.canManage) return;
                if (nextTab === 'manage' && !state.canManage) return;
                state.activeSubTab = nextTab;
                renderWorkspace();
                if (nextTab === 'matrix') {
                    await loadAdminMatrix();
                } else if (nextTab === 'manage') {
                    await loadCourses();
                }
                return;
            }

            const statusChip = evt.target.closest('[data-eq-matrix-status]');
            if (statusChip) {
                state.matrixStatusFilter = statusChip.getAttribute('data-eq-matrix-status') || 'all';
                state.matrixPage = 1;
                await loadAdminMatrix();
                return;
            }

            const pagerBtn = evt.target.closest('[data-eq-matrix-page]');
            if (pagerBtn) {
                const dir = pagerBtn.getAttribute('data-eq-matrix-page');
                state.matrixPage = dir === 'prev' ? Math.max(1, state.matrixPage - 1) : state.matrixPage + 1;
                renderWorkspace();
                return;
            }

            const actionEl = evt.target.closest('[data-eq-action]');
            if (!actionEl) return;
            const action = actionEl.getAttribute('data-eq-action');

            if (action === 'open-course') {
                const courseId = actionEl.getAttribute('data-course-id');
                if (courseId) await openCoursePlayer(courseId);
                return;
            }
            if (action === 'enroll-course') {
                const courseId = actionEl.getAttribute('data-course-id');
                if (courseId) await enrollInCourse(courseId, true);
                return;
            }
            if (action === 'sync-form') {
                state.syncingForm = true;
                renderWorkspace();
                try {
                    const res = await fetch('/api/equip/admin/sync-facilitator-form', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify({})
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Sync failed.');
                    const unmatchedNote = data.unmatched_names && data.unmatched_names.length > 0
                        ? ` (${data.unmatched_names.length} unmatched: ${data.unmatched_names.slice(0, 3).join(', ')})`
                        : '';
                    showToast(`Synced ${data.synced} new · ${data.already_enrolled} already enrolled${unmatchedNote}`);
                    await loadAdminMatrix();
                } catch (err) {
                    showToast(err.message || 'Unable to sync 2027 sign-up form.', true);
                } finally {
                    state.syncingForm = false;
                    renderWorkspace();
                }
                return;
            }
            if (action === 'open-enroll-modal') {
                openEnrollModal();
                return;
            }
            if (action === 'export-csv') {
                const params = new URLSearchParams();
                if (state.matrixCourseFilter) params.set('course_id', state.matrixCourseFilter);
                if (state.matrixStatusFilter && state.matrixStatusFilter !== 'all') params.set('status', state.matrixStatusFilter);
                if (state.matrixSearch.trim()) params.set('search', state.matrixSearch.trim());
                window.location.href = `/api/equip/admin/export.csv?${params.toString()}`;
                return;
            }
            if (action === 'copy-reminder') {
                const name = actionEl.getAttribute('data-name') || 'friend';
                const firstName = name.split(/\s+/)[0] || 'friend';
                const course = actionEl.getAttribute('data-course') || 'FOG Equip training';
                const done = actionEl.getAttribute('data-done') || '0';
                const total = actionEl.getAttribute('data-total') || '0';
                const msg = `Hey ${firstName}! 🔥 Cheering for you as you prepare to facilitate! You're at ${done}/${total} modules on "${course}" in FOG Equip on Koinonia. Take a few minutes this week to finish your next quick lesson — we're praying for you! 🙏`;
                const ok = await copyToClipboard(msg);
                showToast(ok ? 'Warm Messenger reminder copied!' : 'Could not access clipboard.', !ok);
                return;
            }
            if (action === 'promote-facilitator') {
                const enrollmentId = Number(actionEl.getAttribute('data-enrollment-id'));
                if (!enrollmentId) return;
                state.promotingId = enrollmentId;
                renderWorkspace();
                try {
                    const res = await fetch(`/api/equip/enrollments/${enrollmentId}/promote`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify({})
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Could not promote facilitator.');
                    showToast(`✅ ${data.youth_name} is now approved as an Active Facilitator!`);
                    await loadAdminMatrix();
                } catch (err) {
                    showToast(err.message || 'Unable to promote facilitator.', true);
                } finally {
                    state.promotingId = null;
                    renderWorkspace();
                }
                return;
            }
            if (action === 'new-course') {
                openCourseEditor(null);
                return;
            }
            if (action === 'edit-course') {
                openCourseEditor(Number(actionEl.getAttribute('data-course-id')));
                return;
            }
            if (action === 'manage-modules') {
                await openModulesManager(Number(actionEl.getAttribute('data-course-id')));
                return;
            }
            if (action === 'delete-course') {
                const cid = Number(actionEl.getAttribute('data-course-id'));
                const title = actionEl.getAttribute('data-course-title') || 'this course';
                if (!cid || !window.confirm(`Delete "${title}" and all its modules/progress?`)) return;
                try {
                    const res = await fetch(`/api/equip/courses/${cid}`, {
                        method: 'DELETE',
                        credentials: 'same-origin'
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Could not delete course.');
                    showToast('Course deleted.');
                    await loadCourses();
                } catch (err) {
                    showToast(err.message || 'Unable to delete course.', true);
                }
                return;
            }
            if (action === 'open-full-equip') {
                await openWorkspace();
                return;
            }
            if (action === 'refresh-courses') {
                await loadCourses();
            }
        });

        let searchTimer = null;
        tab.addEventListener('change', async (evt) => {
            if (evt.target.matches('[data-eq-matrix-course]')) {
                state.matrixCourseFilter = evt.target.value || '';
                state.matrixPage = 1;
                await loadAdminMatrix();
                return;
            }
            if (evt.target.matches('[data-eq-matrix-pagesize]')) {
                state.matrixPageSize = evt.target.value || '10';
                state.matrixPage = 1;
                renderWorkspace();
            }
        });

        tab.addEventListener('input', (evt) => {
            if (evt.target.matches('[data-eq-matrix-search]')) {
                state.matrixSearch = evt.target.value || '';
                state.matrixPage = 1;
                clearTimeout(searchTimer);
                searchTimer = setTimeout(() => { void loadAdminMatrix(); }, 280);
            }
        });
    }

    function bindPlayerModalEvents(overlay) {
        overlay.addEventListener('click', async (evt) => {
            if (evt.target === overlay) {
                closePlayerModal();
                return;
            }

            const optBtn = evt.target.closest('[data-eq-quiz-opt]');
            if (optBtn) {
                const modId = Number(optBtn.getAttribute('data-module-id'));
                const qIdx = Number(optBtn.getAttribute('data-q-idx'));
                const oIdx = Number(optBtn.getAttribute('data-o-idx'));
                if (!state.quizSelections[modId]) state.quizSelections[modId] = {};
                state.quizSelections[modId][qIdx] = oIdx;
                const mod = getActiveModule();
                const quizSlot = document.getElementById('eqQuizSlot');
                if (mod && Number(mod.id) === modId && quizSlot) {
                    quizSlot.innerHTML = renderScenarioQuizHtml(mod);
                }
                return;
            }

            const stepBtn = evt.target.closest('[data-eq-select-mod]');
            if (stepBtn) {
                const idx = Number(stepBtn.getAttribute('data-eq-select-mod'));
                if (Number.isInteger(idx) && idx !== state.activeModuleIndex) {
                    teardownPlaybackTrackers(true);
                    state.activeModuleIndex = idx;
                    renderPlayerModal();
                }
                return;
            }

            const actionEl = evt.target.closest('[data-eq-action]');
            if (!actionEl) return;
            const action = actionEl.getAttribute('data-eq-action');

            if (action === 'close-player') {
                closePlayerModal();
                return;
            }
            if (action === 'prev-mod') {
                if (state.activeModuleIndex > 0) {
                    teardownPlaybackTrackers(true);
                    state.activeModuleIndex -= 1;
                    renderPlayerModal();
                }
                return;
            }
            if (action === 'next-mod') {
                const total = state.activeCourseDetail && state.activeCourseDetail.modules ? state.activeCourseDetail.modules.length : 0;
                if (state.activeModuleIndex < total - 1) {
                    teardownPlaybackTrackers(true);
                    state.activeModuleIndex += 1;
                    renderPlayerModal();
                }
                return;
            }
            if (action === 'ack-reading') {
                const modId = Number(actionEl.getAttribute('data-module-id'));
                if (!modId) return;
                state.readingBusy = true;
                renderPlayerModal();
                try {
                    const res = await fetch(`/api/equip/modules/${modId}/progress`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify({ reading_acknowledged: true })
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Unable to verify reading.');
                    const mod = getActiveModule();
                    if (mod && Number(mod.id) === modId) {
                        mod.progress = Object.assign({}, mod.progress, data.progress);
                    }
                    showToast('Guide verified! Scenario Check unlocked ✅');
                } catch (err) {
                    showToast(err.message || 'Could not verify guide.', true);
                } finally {
                    state.readingBusy = false;
                    renderPlayerModal();
                }
                return;
            }
            if (action === 'submit-quiz') {
                const modId = Number(actionEl.getAttribute('data-module-id'));
                const mod = getActiveModule();
                if (!mod || Number(mod.id) !== modId) return;

                const questions = Array.isArray(mod.quiz) ? mod.quiz : [];
                const selMap = state.quizSelections[modId] || {};
                const answers = questions.map((_, idx) => (selMap[idx] === undefined ? -1 : selMap[idx]));
                if (questions.length > 0 && answers.some(a => a < 0)) {
                    showToast('Please pick an answer for every scenario question first.', true);
                    return;
                }

                state.quizSubmitting = true;
                const quizSlot = document.getElementById('eqQuizSlot');
                if (quizSlot) quizSlot.innerHTML = renderScenarioQuizHtml(mod);

                try {
                    const res = await fetch(`/api/equip/modules/${modId}/quiz`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify({ answers })
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) {
                        throw new Error(data.error || 'Could not grade quiz.');
                    }
                    state.quizResults[modId] = data;
                    if (data.passed) {
                        mod.progress = Object.assign({}, mod.progress, {
                            quiz_passed: 1,
                            quiz_best_score: Math.max(Number(mod.progress.quiz_best_score || 0), Number(data.score_pct || 0)),
                            completed_at: data.completed_at || mod.progress.completed_at || 'Completed'
                        });
                        if (data.course_completed && state.activeCourseDetail) {
                            state.activeCourseDetail.enrollment = Object.assign(
                                {},
                                state.activeCourseDetail.enrollment || {},
                                { status: 'completed', certified_at: data.certified_at || 'Certified' }
                            );
                            showToast(`🏆 Certified! You earned "${data.badge_label}"!`);
                        } else if (data.xp_awarded_now > 0) {
                            showToast(`🎉 Passed! +${data.xp_awarded_now} Growth XP awarded!`);
                        } else {
                            showToast(`✅ Passed (${data.score_pct}%)!`);
                        }
                        void loadCourses();
                    } else {
                        showToast(`Scored ${data.score_pct}%. Review the coaching tips and try again!`, true);
                    }
                } catch (err) {
                    showToast(err.message || 'Unable to submit quiz.', true);
                } finally {
                    state.quizSubmitting = false;
                    // Re-render modal if course completed (to display certified banner) or just quiz slot so video stays intact
                    if (state.quizResults[modId] && state.quizResults[modId].course_completed) {
                        renderPlayerModal();
                    } else {
                        const slot = document.getElementById('eqQuizSlot');
                        if (slot) slot.innerHTML = renderScenarioQuizHtml(mod);
                    }
                }
            }
        });
    }

    function bindCourseModalEvents(overlay) {
        overlay.addEventListener('click', async (evt) => {
            if (evt.target === overlay) {
                closeCourseModal();
                return;
            }
            const actionEl = evt.target.closest('[data-eq-action]');
            if (!actionEl) return;
            const action = actionEl.getAttribute('data-eq-action');
            if (action === 'close-course-modal') {
                closeCourseModal();
                return;
            }
            if (action === 'save-course') {
                const payload = {
                    title: (overlay.querySelector('#eqCourseTitle')?.value || '').trim(),
                    slug: (overlay.querySelector('#eqCourseSlug')?.value || '').trim(),
                    subtitle: (overlay.querySelector('#eqCourseSubtitle')?.value || '').trim(),
                    track_type: overlay.querySelector('#eqCourseTrack')?.value || 'general',
                    badge_label: (overlay.querySelector('#eqCourseBadge')?.value || '').trim(),
                    status: overlay.querySelector('#eqCourseStatus')?.value || 'published',
                    sort_order: Number(overlay.querySelector('#eqCourseSort')?.value || 10),
                    open_enrollment: Boolean(overlay.querySelector('#eqCourseOpen')?.checked) ? 1 : 0
                };
                if (!payload.title) {
                    showToast('Course title is required.', true);
                    return;
                }
                state.courseForm = Object.assign({}, payload, { open_enrollment: payload.open_enrollment === 1 });
                state.courseSaving = true;
                renderCourseModal();
                try {
                    const url = state.courseEditorId
                        ? `/api/equip/courses/${state.courseEditorId}`
                        : '/api/equip/courses';
                    const res = await fetch(url, {
                        method: state.courseEditorId ? 'PUT' : 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify(payload)
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Could not save course.');
                    showToast(state.courseEditorId ? 'Course updated!' : 'Course created!');
                    closeCourseModal();
                    await loadCourses();
                } catch (err) {
                    showToast(err.message || 'Unable to save course.', true);
                    state.courseSaving = false;
                    renderCourseModal();
                }
            }
        });
    }

    function bindModulesModalEvents(overlay) {
        overlay.addEventListener('change', (evt) => {
            if (evt.target.matches('[data-eq-mod-type-change]')) {
                captureModuleFormFromDom(overlay);
                state.moduleForm.content_type = evt.target.value || 'reading';
                renderModulesModal();
            }
        });

        overlay.addEventListener('click', async (evt) => {
            if (evt.target === overlay) {
                closeModulesModal();
                return;
            }
            const actionEl = evt.target.closest('[data-eq-action]');
            if (!actionEl) return;
            const action = actionEl.getAttribute('data-eq-action');

            if (action === 'close-modules-modal') {
                closeModulesModal();
                return;
            }
            if (action === 'new-module') {
                startModuleBuilder(null);
                return;
            }
            if (action === 'edit-module') {
                startModuleBuilder(Number(actionEl.getAttribute('data-module-id')));
                return;
            }
            if (action === 'back-to-mod-list') {
                state.moduleEditorMode = 'list';
                renderModulesModal();
                return;
            }
            if (action === 'delete-module') {
                const modId = Number(actionEl.getAttribute('data-module-id'));
                const title = actionEl.getAttribute('data-module-title') || 'this module';
                if (!modId || !window.confirm(`Delete module "${title}"?`)) return;
                try {
                    const res = await fetch(`/api/equip/modules/${modId}`, {
                        method: 'DELETE',
                        credentials: 'same-origin'
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Could not delete module.');
                    showToast('Module deleted.');
                    await openModulesManager(state.modulesCourseId);
                    void loadCourses();
                } catch (err) {
                    showToast(err.message || 'Unable to delete module.', true);
                }
                return;
            }
            if (action === 'add-quiz-q') {
                captureModuleFormFromDom(overlay);
                state.moduleForm.quiz.push({
                    id: `q_${state.moduleForm.quiz.length + 1}`,
                    prompt: '',
                    options: ['', ''],
                    correctIndex: 0,
                    feedback: ''
                });
                renderModulesModal();
                return;
            }
            if (action === 'remove-quiz-q') {
                captureModuleFormFromDom(overlay);
                const qIdx = Number(actionEl.getAttribute('data-q-idx'));
                state.moduleForm.quiz.splice(qIdx, 1);
                renderModulesModal();
                return;
            }
            if (action === 'add-quiz-opt') {
                captureModuleFormFromDom(overlay);
                const qIdx = Number(actionEl.getAttribute('data-q-idx'));
                if (state.moduleForm.quiz[qIdx] && state.moduleForm.quiz[qIdx].options.length < 6) {
                    state.moduleForm.quiz[qIdx].options.push('');
                    renderModulesModal();
                }
                return;
            }
            if (action === 'remove-quiz-opt') {
                captureModuleFormFromDom(overlay);
                const qIdx = Number(actionEl.getAttribute('data-q-idx'));
                const oIdx = Number(actionEl.getAttribute('data-o-idx'));
                const q = state.moduleForm.quiz[qIdx];
                if (q && q.options.length > 2) {
                    q.options.splice(oIdx, 1);
                    if (q.correctIndex >= q.options.length) q.correctIndex = 0;
                    renderModulesModal();
                }
                return;
            }
            if (action === 'upload-private-video') {
                captureModuleFormFromDom(overlay);
                const fileInput = overlay.querySelector('#eqModVideoFile');
                const file = fileInput && fileInput.files ? fileInput.files[0] : null;
                if (!file) {
                    showToast('Please select an MP4 or WebM video file first.', true);
                    return;
                }
                if ((window.navigator && window.navigator.onLine === false) || window.koinoniaAuthStatus === 'offline-readonly') {
                    state.videoUploadStatus = 'Requires an internet connection — reconnect to use this feature.';
                    showToast('Requires an internet connection — reconnect to use this feature.', true);
                    renderModulesModal();
                    return;
                }
                state.videoUploading = true;
                state.videoUploadStatus = 'Uploading private video…';
                renderModulesModal();

                // Try detecting local video duration cleanly in browser
                let detectedDuration = null;
                try {
                    detectedDuration = await new Promise((resolve) => {
                        const tmp = document.createElement('video');
                        const objUrl = URL.createObjectURL(file);
                        tmp.preload = 'metadata';
                        tmp.onloadedmetadata = () => {
                            const d = Number.isFinite(tmp.duration) ? Math.round(tmp.duration) : null;
                            URL.revokeObjectURL(objUrl);
                            resolve(d);
                        };
                        tmp.onerror = () => {
                            URL.revokeObjectURL(objUrl);
                            resolve(null);
                        };
                        tmp.src = objUrl;
                    });
                } catch (err) {
                    detectedDuration = null;
                }

                try {
                    const formData = new FormData();
                    formData.append('video', file, file.name);
                    const res = await fetch('/api/equip/upload-video', {
                        method: 'POST',
                        credentials: 'same-origin',
                        body: formData
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Upload failed.');
                    state.moduleForm.video_url = data.url;
                    if (detectedDuration && detectedDuration >= 10) {
                        state.moduleForm.duration_seconds = detectedDuration;
                    }
                    state.videoUploadStatus = `✅ Uploaded privately (${data.filename})`;
                    showToast('Private training video uploaded!');
                } catch (err) {
                    state.videoUploadStatus = '';
                    showToast(err.message || 'Unable to upload video.', true);
                } finally {
                    state.videoUploading = false;
                    renderModulesModal();
                }
                return;
            }
            if (action === 'save-module') {
                captureModuleFormFromDom(overlay);
                const f = state.moduleForm;
                if (!f || !String(f.title || '').trim()) {
                    showToast('Module title is required.', true);
                    return;
                }
                state.moduleSaving = true;
                renderModulesModal();
                try {
                    const url = state.moduleEditorId
                        ? `/api/equip/modules/${state.moduleEditorId}`
                        : `/api/equip/courses/${state.modulesCourseId}/modules`;
                    const res = await fetch(url, {
                        method: state.moduleEditorId ? 'PUT' : 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify(f)
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Could not save module.');
                    showToast(state.moduleEditorId ? 'Module updated!' : 'Module added!');
                    await openModulesManager(state.modulesCourseId);
                    void loadCourses();
                } catch (err) {
                    showToast(err.message || 'Unable to save module.', true);
                    state.moduleSaving = false;
                    renderModulesModal();
                }
            }
        });
    }

    function bindEnrollModalEvents(overlay) {
        overlay.addEventListener('change', (evt) => {
            if (evt.target.matches('[data-eq-enroll-course]')) {
                state.enrollCourseId = evt.target.value || '';
                return;
            }
            const cb = evt.target.closest('[data-eq-enroll-member]');
            if (cb) {
                const yid = Number(cb.getAttribute('data-eq-enroll-member'));
                if (cb.checked) state.enrollSelectedIds.add(yid);
                else state.enrollSelectedIds.delete(yid);
                renderEnrollModal();
            }
        });

        overlay.addEventListener('input', (evt) => {
            if (evt.target.matches('[data-eq-enroll-search]')) {
                state.enrollSearch = evt.target.value || '';
                renderEnrollModal();
                const input = overlay.querySelector('#eqEnrollSearch');
                if (input) {
                    input.focus();
                    input.setSelectionRange(input.value.length, input.value.length);
                }
            }
        });

        overlay.addEventListener('click', async (evt) => {
            if (evt.target === overlay) {
                closeEnrollModal();
                return;
            }
            const actionEl = evt.target.closest('[data-eq-action]');
            if (!actionEl) return;
            const action = actionEl.getAttribute('data-eq-action');
            if (action === 'close-enroll-modal') {
                closeEnrollModal();
                return;
            }
            if (action === 'submit-enroll') {
                if (!state.enrollCourseId || state.enrollSelectedIds.size === 0) return;
                state.enrollSaving = true;
                renderEnrollModal();
                try {
                    const res = await fetch('/api/equip/admin/enroll', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify({
                            course_id: Number(state.enrollCourseId),
                            youth_ids: Array.from(state.enrollSelectedIds)
                        })
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Could not enroll members.');
                    showToast(`Enrolled ${data.enrolled_count} member(s)!`);
                    closeEnrollModal();
                    await loadAdminMatrix();
                } catch (err) {
                    showToast(err.message || 'Unable to enroll members.', true);
                    state.enrollSaving = false;
                    renderEnrollModal();
                }
            }
        });
    }

    // ----------------------------------------------------------------------
    // 7. BOOTSTRAP WRAPPERS (ZERO PIN GATE)
    // ----------------------------------------------------------------------
    function wrapBuildNav() {
        if (typeof window.buildNav === 'function' && !window.buildNav._fogEquipWrapped) {
            const orig = window.buildNav;
            const wrapped = function () {
                const res = orig.apply(this, arguments);
                injectSidebarButton();
                return res;
            };
            wrapped._fogEquipWrapped = true;
            window.buildNav = wrapped;
        }
    }

    function wrapSwitchTab() {
        if (typeof window.switchTab === 'function' && !window.switchTab._fogEquipWrapped) {
            const orig = window.switchTab;
            const wrapped = async function (tabId) {
                if (tabId === 'fogEquipTab') {
                    return openWorkspace();
                }
                return orig.apply(this, arguments);
            };
            wrapped._fogEquipWrapped = true;
            window.switchTab = wrapped;
        }
    }

    function bindGlobalNav() {
        document.addEventListener('click', (evt) => {
            const btn = evt.target.closest('[data-eq-nav="open"]');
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
        });
        window.addEventListener('load', () => {
            wrapBuildNav();
            wrapSwitchTab();
            injectSidebarButton();
        });
    }

    const FogEquip = {
        openWorkspace,
        loadCourses,
        openCoursePlayer,
        closePlayerModal,
        renderAdminTrackerInto,
        isEquipAdmin,
        escapeHtml
    };

    window.FogEquip = FogEquip;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})(window, document);
