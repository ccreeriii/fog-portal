/* ==========================================================================
   FOG Portal — FOG Forms Studio v2 (Mobile-First Form Builder, 11 Field Types,
   Banner & Question Images, Visual Branching & Conditional Logic,
   Directory-Style Paginated Responses + Response Detail Modal)
   Sprint 1B Polish (window.FogForms)
   Strict XSS safety: escapeHtml() + delegated data-* handlers (no inline onclick)
   ========================================================================== */
(function (window, document) {
    'use strict';

    const THEME_SWATCHES = [
        { hex: '#EA580C', name: 'FOG Orange' },
        { hex: '#4F46E5', name: 'Indigo' },
        { hex: '#059669', name: 'Emerald' },
        { hex: '#DC2626', name: 'Crimson' },
        { hex: '#0284C7', name: 'Sky Blue' },
        { hex: '#7C3AED', name: 'Royal Violet' }
    ];
    const SAFE_THEME_SET = new Set(THEME_SWATCHES.map((s) => s.hex));

    const FIELD_TYPES = [
        { value: 'short_text', label: '✏️ Short Text' },
        { value: 'paragraph', label: '📝 Paragraph (Long Answer)' },
        { value: 'radio', label: '🔘 Single Choice' },
        { value: 'checkbox', label: '☑️ Checkboxes (Multiple)' },
        { value: 'dropdown', label: '🔽 Dropdown Menu' },
        { value: 'scale', label: '📊 Linear Scale' },
        { value: 'rating', label: '⭐ Star Rating (1–5)' },
        { value: 'date', label: '📅 Date' },
        { value: 'time', label: '⏰ Time' },
        { value: 'email', label: '✉️ Email Address' },
        { value: 'phone', label: '📱 Phone Number' },
        { value: 'image_block', label: '🖼️ Image Display Block' }
    ];

    const CHART_PALETTE = [
        '#EA580C',
        '#4F46E5',
        '#10B981',
        '#F59E0B',
        '#0284C7',
        '#8B5CF6',
        '#EC4899',
        '#14B8A6'
    ];

    const CONDITION_OPERATORS = [
        { value: 'equals', label: 'equals' },
        { value: 'not_equals', label: 'does not equal' },
        { value: 'contains', label: 'contains' },
        { value: 'is_answered', label: 'is answered' }
    ];

    const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
    const ALLOWED_IMAGE_MIME_RE = /^image\/(png|jpeg|jpg|webp|gif)$/i;
    const FULL_NAME_LABEL_RE = /^(full\s*name|your\s*full\s*name|your\s*name|name)$/i;
    const MEMBER_LOOKUP_DEBOUNCE_MS = 220;

    const state = {
        formsList: [],
        activeView: 'list', // 'list' | 'analytics'
        analyticsFormId: null,
        analyticsBranch: '',
        analyticsData: null,
        responsesSearch: '',
        responsesPageSize: '10', // '10' | '20' | '30' | '50' | 'all'
        responsesPage: 1,
        detailModalResponseId: null,
        selectedYouthId: null,
        selectedYouthName: '',
        memberLookup: {
            questionId: null,
            query: '',
            matches: [],
            loading: false,
            noMatches: false,
            open: false,
            requestSeq: 0,
            timer: null
        },
        runner: {
            slug: null,
            form: null,
            previewMode: false,
            stepIndex: 0,
            answers: {},
            errorMsg: '',
            submitting: false,
            submittedResult: null
        },
        builder: {
            mode: 'create', // 'create' | 'edit'
            activeTab: 'build', // 'build' | 'theme' | 'settings'
            formId: null,
            slugManuallyEdited: false,
            title: '',
            slug: '',
            description: '',
            confirmation_message: '',
            status: 'active',
            allow_public: true,
            themeColor: '#EA580C',
            bannerImageUrl: '',
            submitLabel: 'Submit Response',
            oneResponsePerUser: false,
            openAt: '',
            closeAt: '',
            branchQuestionId: '',
            sections: []
        },
        activeSitesCache: [],
        activeSitesLoaded: false
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function safeThemeColor(raw) {
        const upper = String(raw || '').trim().toUpperCase();
        return SAFE_THEME_SET.has(upper) ? upper : '#EA580C';
    }

    function safeMediaUrl(raw) {
        if (typeof raw !== 'string') return '';
        const trimmed = raw.trim();
        if (!trimmed) return '';
        if (/^\/(?:uploads|img|runtime-media)\/[A-Za-z0-9._\-/]+$/.test(trimmed) && !trimmed.includes('..')) {
            return trimmed;
        }
        try {
            const parsed = new URL(trimmed);
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href;
        } catch (e) {}
        return '';
    }

    function slugify(raw) {
        return String(raw || '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 80);
    }

    function genId(prefix) {
        return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }

    function formatCompactDateTime(isoStr) {
        if (!isoStr) return '';
        const d = new Date(isoStr);
        if (Number.isNaN(d.getTime())) return String(isoStr);
        try {
            const datePart = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
            const timePart = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
            return `${datePart} · ${timePart}`;
        } catch (e) {
            return d.toLocaleString();
        }
    }

    function renderStarsText(val) {
        const n = Math.max(0, Math.min(5, Number(val) || 0));
        if (!n) return '—';
        return `${'★'.repeat(n)}${'☆'.repeat(5 - n)} (${n}/5)`;
    }

    function canManageForms() {
        if (window.koinoniaAuthStatus !== 'authenticated') return false;
        if (window.currentUser === 'celsocreeriii@gmail.com') return true;
        if (typeof window.hasPerm !== 'function') return false;
        return Boolean(
            window.hasPerm('access_directory') ||
            window.hasPerm('access_events') ||
            window.hasPerm('access_permissions') ||
            window.hasPerm('manage_permissions')
        );
    }

    function showToast(message, isError = false) {
        let toast = document.getElementById('fogFormsToast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'fogFormsToast';
            toast.setAttribute('role', 'status');
            toast.setAttribute('aria-live', 'polite');
            toast.style.cssText = [
                'position:fixed',
                'bottom:84px',
                'left:50%',
                'transform:translateX(-50%)',
                'z-index:10060',
                'padding:11px 18px',
                'border-radius:12px',
                'font-weight:700',
                'font-size:0.9rem',
                'color:#fff',
                'box-shadow:0 12px 28px rgba(15,23,42,0.28)',
                'max-width:92vw',
                'text-align:center',
                'transition:opacity 0.25s ease'
            ].join(';');
            document.body.appendChild(toast);
        }
        toast.style.background = isError ? '#DC2626' : '#0F766E';
        toast.textContent = String(message || '');
        toast.style.opacity = '1';
        toast.style.display = 'block';
        clearTimeout(toast._hideTimer);
        toast._hideTimer = setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => { toast.style.display = 'none'; }, 260);
        }, 3000);
    }

    async function copyText(text) {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
                return true;
            }
        } catch (e) {}
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
        } catch (e) {
            return false;
        }
    }

    function normalizeOption(opt) {
        if (typeof opt === 'string') {
            return { value: opt, label: opt, nextSection: '', goToSectionId: '' };
        }
        if (opt && typeof opt === 'object') {
            const value = String(opt.value || opt.label || '');
            const label = String(opt.label || opt.value || '');
            return {
                value,
                label,
                nextSection: opt.nextSection || '',
                goToSectionId: opt.goToSectionId || opt.nextSection || ''
            };
        }
        return { value: '', label: '', nextSection: '', goToSectionId: '' };
    }

    // ----------------------------------------------------------------------
    // CONDITIONAL LOGIC & ROUTING ENGINE (MIRRORS BACKEND 1:1)
    // ----------------------------------------------------------------------
    function evaluateQuestionCondition(question, answers) {
        if (!question || !question.condition || !question.condition.enabled) return true;
        const { sourceQuestionId, operator = 'equals', value = '' } = question.condition;
        if (!sourceQuestionId) return true;
        const srcVal = answers ? answers[sourceQuestionId] : undefined;
        const target = String(value == null ? '' : value).trim().toLowerCase();

        if (operator === 'is_answered') {
            if (Array.isArray(srcVal)) return srcVal.length > 0;
            return String(srcVal == null ? '' : srcVal).trim().length > 0;
        }
        if (Array.isArray(srcVal)) {
            const norm = srcVal.map((item) => String(item == null ? '' : item).trim().toLowerCase());
            if (operator === 'equals') return norm.includes(target);
            if (operator === 'not_equals') return !norm.includes(target);
            if (operator === 'contains') return norm.some((item) => item.includes(target));
            return true;
        }
        const actual = String(srcVal == null ? '' : srcVal).trim().toLowerCase();
        if (operator === 'equals') return actual === target;
        if (operator === 'not_equals') return actual !== target;
        if (operator === 'contains') return target ? actual.includes(target) : actual.length > 0;
        return true;
    }

    function resolveOptionRouteTarget(question, answers) {
        if (!question || (question.type !== 'radio' && question.type !== 'dropdown')) return '';
        const chosen = String((answers && answers[question.id]) || '').trim();
        if (!chosen) return '';
        const opts = (Array.isArray(question.options) ? question.options : []).map(normalizeOption);
        const matched = opts.find((o) => o.value === chosen || o.label === chosen);
        if (!matched) return '';
        return matched.goToSectionId || matched.nextSection || '';
    }

    function computeVisitedSections(schema, answers) {
        const sections = Array.isArray(schema && schema.sections) ? schema.sections : [];
        if (sections.length === 0) return [];

        const branchQ = schema.branchQuestionId || null;
        const activeBranch = branchQ ? String((answers && answers[branchQ]) || '').trim() : '';

        const byId = new Map();
        sections.forEach((s, idx) => byId.set(s.id, idx));

        const findNextEligibleIndex = (fromIndex) => {
            for (let idx = fromIndex + 1; idx < sections.length; idx += 1) {
                const candidate = sections[idx];
                if (!candidate.branch || candidate.branch === activeBranch) {
                    return idx;
                }
            }
            return -1;
        };

        let currentIndex = sections.findIndex((s) => !s.branch || s.branch === activeBranch);
        if (currentIndex === -1) currentIndex = 0;

        const visitedIds = new Set();
        const path = [];

        while (currentIndex >= 0 && currentIndex < sections.length) {
            const sec = sections[currentIndex];
            if (!sec || visitedIds.has(sec.id)) break;
            visitedIds.add(sec.id);
            path.push(sec);

            let routeTarget = '';
            for (const q of sec.questions || []) {
                if (!evaluateQuestionCondition(q, answers)) continue;
                const routed = resolveOptionRouteTarget(q, answers);
                if (routed) routeTarget = routed;
            }

            if (routeTarget === '__submit__') break;
            if (routeTarget && byId.has(routeTarget)) {
                currentIndex = byId.get(routeTarget);
                continue;
            }

            if (sec.afterSectionAction === 'submit') break;
            if (sec.afterSectionAction === 'goto' && sec.afterSectionTarget && byId.has(sec.afterSectionTarget)) {
                currentIndex = byId.get(sec.afterSectionTarget);
                continue;
            }

            currentIndex = findNextEligibleIndex(currentIndex);
        }

        return path;
    }

    function ensureContainers() {
        const mainContainer = document.getElementById('mainContainer');
        if (!mainContainer) return;

        if (!document.getElementById('fogFormRunnerTab')) {
            const runnerTab = document.createElement('div');
            runnerTab.id = 'fogFormRunnerTab';
            runnerTab.className = 'tab-content fog-forms-root';
            mainContainer.appendChild(runnerTab);
            bindRunnerEvents(runnerTab);
        }

        if (!document.getElementById('fogFormsTab')) {
            const leaderTab = document.createElement('div');
            leaderTab.id = 'fogFormsTab';
            leaderTab.className = 'tab-content fog-forms-root';
            mainContainer.appendChild(leaderTab);
            bindLeaderEvents(leaderTab);
        }
    }

    function showTabDirect(tabId) {
        document.querySelectorAll('.tab-content').forEach((el) => el.classList.remove('active'));
        const target = document.getElementById(tabId);
        if (target) target.classList.add('active');
        const mainHeader = document.getElementById('mainHeader');
        const mainContainer = document.getElementById('mainContainer');
        if (mainHeader) mainHeader.style.display = 'block';
        if (mainContainer) mainContainer.style.display = 'block';
        const loader = document.getElementById('globalPreloader');
        if (loader) {
            loader.style.opacity = '0';
            loader.style.display = 'none';
        }
        window.scrollTo(0, 0);
    }

    // ----------------------------------------------------------------------
    // 1. MULTI-STEP BRANCHING & CONDITIONAL FORM RUNNER
    // ----------------------------------------------------------------------
    function normalizeMemberName(value) {
        return String(value == null ? '' : value)
            .trim()
            .toLowerCase()
            .replace(/\s+/g, ' ');
    }

    function isFullNameQuestion(q) {
        if (!q || typeof q !== 'object') return false;
        if (q.id === 'full_name' || q.id === 'respondent_name') return true;
        if (q.type === 'short_text' && FULL_NAME_LABEL_RE.test(String(q.label || '').trim())) {
            return true;
        }
        return false;
    }

    function isLoggedInPortalUser() {
        return Boolean(
            window.koinoniaAuthStatus === 'authenticated' ||
            (window.currentMember && window.currentMember.id) ||
            (window.currentUser && window.currentUser.id)
        );
    }

    function shouldEnableGuestMemberLookup(q) {
        if (!q || !isFullNameQuestion(q)) return false;
        if (state.runner.previewMode) return false;
        if (!state.runner.form || !state.runner.form.allow_public) return false;
        if (isLoggedInPortalUser()) return false;
        return true;
    }

    function findRunnerFullNameQuestion() {
        const form = state.runner.form;
        const sections = (form && form.schema && Array.isArray(form.schema.sections)) ? form.schema.sections : [];
        let fallbackMatch = null;
        for (const sec of sections) {
            for (const q of (sec && Array.isArray(sec.questions) ? sec.questions : [])) {
                if (q.id === 'full_name' || q.id === 'respondent_name') return q;
                if (!fallbackMatch && isFullNameQuestion(q)) fallbackMatch = q;
            }
        }
        return fallbackMatch;
    }

    function resetGuestMemberLookupState() {
        if (state.memberLookup.timer) {
            clearTimeout(state.memberLookup.timer);
            state.memberLookup.timer = null;
        }
        state.selectedYouthId = null;
        state.selectedYouthName = '';
        state.memberLookup.questionId = null;
        state.memberLookup.query = '';
        state.memberLookup.matches = [];
        state.memberLookup.loading = false;
        state.memberLookup.noMatches = false;
        state.memberLookup.open = false;
        state.memberLookup.requestSeq += 1;
    }

    function renderMemberLookupSlotHtml(qId) {
        const currentVal = state.runner.answers[qId] || '';
        const isLinked = Boolean(
            state.selectedYouthId &&
            state.selectedYouthName &&
            normalizeMemberName(currentVal) === normalizeMemberName(state.selectedYouthName)
        );

        if (isLinked) {
            return `
                <div class="fog-member-linked-pill" role="status" aria-live="polite">
                    <span class="fog-member-linked-text">✅ Linked to existing FOG profile</span>
                    <button type="button" class="fog-member-clear-btn" data-form-clear-member="${escapeHtml(qId)}">Change</button>
                </div>
            `;
        }

        let dropdownHtml = '';
        if (state.memberLookup.open && state.memberLookup.questionId === qId) {
            if (state.memberLookup.loading) {
                dropdownHtml = `<div class="fog-member-lookup-status">Searching FOG profiles…</div>`;
            } else if (state.memberLookup.matches.length > 0) {
                dropdownHtml = `
                    <div class="fog-member-dropdown" role="listbox" aria-label="Matching FOG member profiles">
                        ${state.memberLookup.matches.map((match) => `
                            <button type="button" class="fog-member-option" role="option" data-form-member-q="${escapeHtml(qId)}" data-form-member-id="${escapeHtml(match.id)}" data-form-member-name="${escapeHtml(match.full_name)}">
                                <span class="fog-member-option-name">${escapeHtml(match.full_name)}</span>
                                <span class="fog-member-option-cta">Select</span>
                            </button>
                        `).join('')}
                    </div>
                `;
            } else if (state.memberLookup.noMatches) {
                dropdownHtml = `<div class="fog-member-lookup-empty" role="status" aria-live="polite">No existing profile found — just finish typing your full name to submit as a new guest.</div>`;
            }
        }

        return `
            <div class="fog-member-lookup-hint">Already in FOG? Type at least 3 letters of your name to select your profile (or type your full name if you're new).</div>
            ${dropdownHtml}
        `;
    }

    function updateMemberLookupSlot(container, qId) {
        if (!container || !qId) return;
        const slot = container.querySelector(`[data-form-member-slot="${CSS.escape(qId)}"]`);
        if (slot) {
            slot.innerHTML = renderMemberLookupSlotHtml(qId);
        }
    }

    async function runGuestMemberLookup(container, qId, rawQuery) {
        const trimmed = String(rawQuery || '').trim();
        if (trimmed.length < 3 || !state.runner.slug || state.runner.previewMode || isLoggedInPortalUser()) {
            return;
        }
        if (
            state.selectedYouthId &&
            normalizeMemberName(trimmed) === normalizeMemberName(state.selectedYouthName)
        ) {
            return;
        }

        const seq = ++state.memberLookup.requestSeq;
        state.memberLookup.questionId = qId;
        state.memberLookup.query = trimmed;
        state.memberLookup.loading = true;
        state.memberLookup.noMatches = false;
        state.memberLookup.open = true;
        updateMemberLookupSlot(container, qId);

        try {
            const url = `/api/forms/public/${encodeURIComponent(state.runner.slug)}/member-lookup?q=${encodeURIComponent(trimmed)}`;
            const res = await fetch(url, {
                method: 'GET',
                credentials: 'same-origin',
                cache: 'no-store',
                headers: { Accept: 'application/json' }
            });
            if (seq !== state.memberLookup.requestSeq) return;
            const data = await res.json().catch(() => ({}));
            if (seq !== state.memberLookup.requestSeq) return;

            const latestVal = String(state.runner.answers[qId] || '').trim();
            if (latestVal.length < 3) {
                state.memberLookup.loading = false;
                state.memberLookup.open = false;
                state.memberLookup.matches = [];
                state.memberLookup.noMatches = false;
                updateMemberLookupSlot(container, qId);
                return;
            }

            if (!res.ok || !data || !data.success) {
                state.memberLookup.loading = false;
                state.memberLookup.open = false;
                state.memberLookup.matches = [];
                state.memberLookup.noMatches = false;
                updateMemberLookupSlot(container, qId);
                return;
            }

            const matches = Array.isArray(data.matches)
                ? data.matches
                    .filter((item) => item && Number.isInteger(Number(item.id)) && Number(item.id) > 0 && typeof item.full_name === 'string' && item.full_name.trim())
                    .map((item) => ({ id: Number(item.id), full_name: item.full_name.trim() }))
                : [];

            state.memberLookup.loading = false;
            state.memberLookup.matches = matches;
            state.memberLookup.noMatches = matches.length === 0;
            state.memberLookup.open = true;
            updateMemberLookupSlot(container, qId);
        } catch (_err) {
            if (seq !== state.memberLookup.requestSeq) return;
            state.memberLookup.loading = false;
            state.memberLookup.open = false;
            state.memberLookup.matches = [];
            state.memberLookup.noMatches = false;
            updateMemberLookupSlot(container, qId);
        }
    }

    function getActiveRunnerSections() {
        const form = state.runner.form;
        if (!form || !form.schema) return [];
        return computeVisitedSections(form.schema, state.runner.answers);
    }

    function captureCurrentStepInputs(container) {
        const sections = getActiveRunnerSections();
        const sec = sections[state.runner.stepIndex];
        if (!sec) return;
        for (const q of sec.questions || []) {
            if (q.type === 'image_block') continue;
            if (
                q.type === 'short_text' ||
                q.type === 'paragraph' ||
                q.type === 'email' ||
                q.type === 'phone' ||
                q.type === 'date' ||
                q.type === 'time' ||
                q.type === 'dropdown'
            ) {
                const input = container.querySelector(`[data-fog-q-input="${CSS.escape(q.id)}"]`);
                if (input) state.runner.answers[q.id] = input.value;
            } else if (q.type === 'radio') {
                const checked = container.querySelector(`input[name="fog_q_${CSS.escape(q.id)}"]:checked`);
                state.runner.answers[q.id] = checked ? checked.value : '';
            } else if (q.type === 'checkbox') {
                const boxes = container.querySelectorAll(`input[name="fog_q_${CSS.escape(q.id)}"]:checked`);
                state.runner.answers[q.id] = Array.from(boxes).map((b) => b.value);
            }
            if (q.allowOther) {
                const otherInput = container.querySelector(`[data-fog-q-other="${CSS.escape(q.id)}"]`);
                if (otherInput) state.runner.answers[`${q.id}__other`] = otherInput.value;
            }
        }
    }

    function refreshInlineRunnerConditions(container) {
        const sections = getActiveRunnerSections();
        const sec = sections[state.runner.stepIndex];
        if (!sec) return;
        for (const q of sec.questions || []) {
            const wrap = container.querySelector(`[data-fog-q-wrap="${CSS.escape(q.id)}"]`);
            if (!wrap) continue;
            const visible = evaluateQuestionCondition(q, state.runner.answers);
            wrap.style.display = visible ? '' : 'none';
        }
    }

    function validateCurrentStep() {
        const sections = getActiveRunnerSections();
        const sec = sections[state.runner.stepIndex];
        if (!sec) return null;
        for (const q of sec.questions || []) {
            if (q.type === 'image_block') continue;
            if (!evaluateQuestionCondition(q, state.runner.answers)) continue;

            const val = state.runner.answers[q.id];
            const otherVal = q.allowOther ? String(state.runner.answers[`${q.id}__other`] || '').trim() : '';

            if (q.type === 'checkbox') {
                const arr = Array.isArray(val) ? val : [];
                const effectiveCount = arr.length + (otherVal ? 1 : 0);
                const minNeeded = q.minSelected || (q.required ? 1 : 0);
                if (q.required && effectiveCount < minNeeded) {
                    return minNeeded > 1
                        ? `Please check all ${minNeeded} item(s) for "${q.label}".`
                        : `Please select at least one option for "${q.label}".`;
                }
            } else if (q.type === 'email') {
                const text = String(val || '').trim();
                if (q.required && !text) return `Please complete "${q.label}" before continuing.`;
                if (text && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
                    return `Please enter a valid email address for "${q.label}".`;
                }
            } else if (q.required) {
                const text = String(val || '').trim();
                if (!text && !otherVal) {
                    return `Please complete "${q.label}" before continuing.`;
                }
            }
        }
        return null;
    }

    function renderRunnerQuestionControl(q) {
        const currentVal = state.runner.answers[q.id];
        const otherVal = q.allowOther ? (state.runner.answers[`${q.id}__other`] || '') : '';
        let controlHtml = '';

        if (q.type === 'image_block') {
            const imgUrl = safeMediaUrl(q.imageUrl);
            return `
                <div class="fog-form-q" data-fog-q-wrap="${escapeHtml(q.id)}">
                    ${q.label ? `<div class="fog-form-q-label">${escapeHtml(q.label)}</div>` : ''}
                    ${imgUrl ? `
                        <div class="fog-form-q-img-wrap">
                            <img class="fog-form-q-img" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(q.label || 'Form image')}">
                            ${q.caption ? `<div class="fog-form-img-caption">${escapeHtml(q.caption)}</div>` : ''}
                        </div>
                    ` : (q.caption ? `<p class="fog-form-q-help">${escapeHtml(q.caption)}</p>` : '')}
                </div>
            `;
        }

        if (q.type === 'short_text') {
            if (shouldEnableGuestMemberLookup(q)) {
                controlHtml = `
                    <div class="fog-member-lookup-wrap" data-form-member-lookup-wrap="${escapeHtml(q.id)}">
                        <input type="text" class="fog-input" autocomplete="off" data-fog-q-input="${escapeHtml(q.id)}" data-form-member-input="${escapeHtml(q.id)}" value="${escapeHtml(currentVal || '')}" placeholder="${escapeHtml(q.placeholder || 'Your answer')}" ${q.required ? 'required' : ''}>
                        <div class="fog-member-lookup-slot" data-form-member-slot="${escapeHtml(q.id)}">
                            ${renderMemberLookupSlotHtml(q.id)}
                        </div>
                    </div>
                `;
            } else {
                controlHtml = `<input type="text" class="fog-input" data-fog-q-input="${escapeHtml(q.id)}" value="${escapeHtml(currentVal || '')}" placeholder="${escapeHtml(q.placeholder || 'Your answer')}" ${q.required ? 'required' : ''}>`;
            }
        } else if (q.type === 'paragraph') {
            controlHtml = `<textarea class="fog-textarea" rows="4" data-fog-q-input="${escapeHtml(q.id)}" placeholder="${escapeHtml(q.placeholder || 'Write your answer...')}" ${q.required ? 'required' : ''}>${escapeHtml(currentVal || '')}</textarea>`;
        } else if (q.type === 'email') {
            controlHtml = `<input type="email" class="fog-input" inputmode="email" autocomplete="email" data-fog-q-input="${escapeHtml(q.id)}" value="${escapeHtml(currentVal || '')}" placeholder="${escapeHtml(q.placeholder || 'name@example.com')}" ${q.required ? 'required' : ''}>`;
        } else if (q.type === 'phone') {
            controlHtml = `<input type="tel" class="fog-input" inputmode="tel" autocomplete="tel" data-fog-q-input="${escapeHtml(q.id)}" value="${escapeHtml(currentVal || '')}" placeholder="${escapeHtml(q.placeholder || 'e.g. 0917 123 4567')}" ${q.required ? 'required' : ''}>`;
        } else if (q.type === 'date') {
            controlHtml = `<input type="date" class="fog-input" data-fog-q-input="${escapeHtml(q.id)}" value="${escapeHtml(currentVal || '')}" ${q.required ? 'required' : ''}>`;
        } else if (q.type === 'time') {
            controlHtml = `<input type="time" class="fog-input" data-fog-q-input="${escapeHtml(q.id)}" value="${escapeHtml(currentVal || '')}" ${q.required ? 'required' : ''}>`;
        } else if (q.type === 'dropdown') {
            const opts = (q.options || []).map(normalizeOption);
            controlHtml = `
                <select class="fog-select" data-fog-q-input="${escapeHtml(q.id)}" data-fog-choice-q="${escapeHtml(q.id)}" ${q.required ? 'required' : ''}>
                    <option value="">Choose an option…</option>
                    ${opts.map((opt) => `
                        <option value="${escapeHtml(opt.value)}" ${currentVal === opt.value ? 'selected' : ''}>${escapeHtml(opt.label)}</option>
                    `).join('')}
                </select>
            `;
        } else if (q.type === 'radio') {
            const opts = (q.options || []).map(normalizeOption);
            controlHtml = `<div class="fog-form-choice-list">` + opts.map((opt) => {
                const checked = currentVal === opt.value;
                return `
                    <label class="fog-form-choice-item ${checked ? 'selected' : ''}">
                        <input type="radio" name="fog_q_${escapeHtml(q.id)}" value="${escapeHtml(opt.value)}" data-fog-choice-q="${escapeHtml(q.id)}" ${checked ? 'checked' : ''}>
                        <span>${escapeHtml(opt.label)}</span>
                    </label>
                `;
            }).join('') + `</div>`;
        } else if (q.type === 'checkbox') {
            const selectedArr = Array.isArray(currentVal) ? currentVal : [];
            const opts = (q.options || []).map(normalizeOption);
            const minHint = q.minSelected && q.minSelected > 1
                ? `<div class="fog-form-q-help" style="color:var(--fog-form-accent);font-weight:700;">Check all ${Number(q.minSelected)} items (${selectedArr.length}/${Number(q.minSelected)})</div>`
                : '';
            controlHtml = minHint + `<div class="fog-form-choice-list">` + opts.map((opt) => {
                const checked = selectedArr.includes(opt.value);
                return `
                    <label class="fog-form-choice-item ${checked ? 'selected' : ''}">
                        <input type="checkbox" name="fog_q_${escapeHtml(q.id)}" value="${escapeHtml(opt.value)}" data-fog-choice-q="${escapeHtml(q.id)}" ${checked ? 'checked' : ''}>
                        <span>${escapeHtml(opt.label)}</span>
                    </label>
                `;
            }).join('') + `</div>`;
        } else if (q.type === 'scale') {
            const minVal = Number.isFinite(Number(q.scaleMin)) ? Number(q.scaleMin) : 1;
            const maxVal = Number.isFinite(Number(q.scaleMax)) ? Number(q.scaleMax) : 5;
            const nums = [];
            for (let n = minVal; n <= maxVal; n += 1) nums.push(String(n));
            controlHtml = `
                <div class="fog-scale-grid" role="radiogroup" aria-label="${escapeHtml(q.label)}">
                    ${nums.map((n) => `
                        <button type="button" class="fog-scale-pill ${String(currentVal || '') === n ? 'selected' : ''}" data-fog-scale-q="${escapeHtml(q.id)}" data-fog-scale-val="${escapeHtml(n)}" aria-pressed="${String(currentVal || '') === n ? 'true' : 'false'}">${escapeHtml(n)}</button>
                    `).join('')}
                </div>
                ${(q.minLabel || q.maxLabel) ? `
                    <div class="fog-scale-labels">
                        <span>${escapeHtml(q.minLabel || '')}</span>
                        <span>${escapeHtml(q.maxLabel || '')}</span>
                    </div>
                ` : ''}
            `;
        } else if (q.type === 'rating') {
            const currentNum = Number(currentVal) || 0;
            controlHtml = `
                <div class="fog-star-row" role="radiogroup" aria-label="${escapeHtml(q.label)}">
                    ${[1, 2, 3, 4, 5].map((star) => `
                        <button type="button" class="fog-star-btn ${star <= currentNum ? 'active' : ''}" data-fog-rating-q="${escapeHtml(q.id)}" data-fog-rating-val="${star}" aria-label="${star} out of 5 stars" aria-pressed="${star === currentNum ? 'true' : 'false'}">★</button>
                    `).join('')}
                    <span class="fog-star-caption">${currentNum ? `${currentNum} / 5` : 'Tap to rate'}</span>
                </div>
            `;
        }

        const reqMark = q.required ? '<span class="fog-form-req">*</span>' : '';
        const qImgUrl = safeMediaUrl(q.imageUrl);
        const qImgHtml = qImgUrl
            ? `<div class="fog-form-q-img-wrap"><img class="fog-form-q-img" src="${escapeHtml(qImgUrl)}" alt="${escapeHtml(q.label)}"></div>`
            : '';
        const helpHtml = q.helpText ? `<p class="fog-form-q-help">${escapeHtml(q.helpText)}</p>` : '';
        const otherHtml = q.allowOther
            ? `<div style="margin-top:8px;">
                   <input type="text" class="fog-input" data-fog-q-other="${escapeHtml(q.id)}" value="${escapeHtml(otherVal)}" placeholder="Other (optional — type here)...">
               </div>`
            : '';

        const visible = evaluateQuestionCondition(q, state.runner.answers);

        return `
            <div class="fog-form-q" data-fog-q-wrap="${escapeHtml(q.id)}" style="${visible ? '' : 'display:none;'}">
                <label class="fog-form-q-label">${escapeHtml(q.label)}${reqMark}</label>
                ${helpHtml}
                ${qImgHtml}
                ${controlHtml}
                ${otherHtml}
            </div>
        `;
    }

    function renderRunner() {
        const container = document.getElementById('fogFormRunnerTab');
        if (!container) return;

        const { form, submittedResult, errorMsg, submitting, previewMode } = state.runner;
        if (!form) {
            container.innerHTML = `
                <div class="fog-form-shell">
                    <div class="fog-form-card" style="text-align:center;padding:32px 20px;">
                        <p style="color:#64748B;font-size:0.98rem;margin:0 0 12px;">${errorMsg ? escapeHtml(errorMsg) : 'Loading FOG Form…'}</p>
                        ${errorMsg ? '<button type="button" class="btn btn-primary btn-sm" data-fog-runner-action="exit">Back to Portal</button>' : ''}
                    </div>
                </div>
            `;
            return;
        }

        const schema = form.schema || { sections: [] };
        const accent = safeThemeColor(schema.themeColor);
        const bannerUrl = safeMediaUrl(schema.bannerImageUrl);
        const submitLabel = schema.submitLabel || 'Submit Response';

        const previewBarHtml = previewMode
            ? `<div class="fog-form-preview-banner">
                   <span>👁 Live Preview Mode — Responses are not saved</span>
                   <button type="button" class="btn btn-primary btn-sm" data-fog-runner-action="back-to-editor">← Back to Editor</button>
               </div>`
            : '';

        if (submittedResult) {
            container.innerHTML = `
                <div class="fog-form-shell" style="--fog-form-accent:${escapeHtml(accent)};">
                    ${previewBarHtml}
                    <div class="fog-form-confirm">
                        <div style="font-size:3rem;margin-bottom:10px;">🔥🙌</div>
                        <h2 style="margin:0 0 10px;color:#0F172A;border:none;padding:0;font-size:1.45rem;">${previewMode ? 'Preview Complete!' : 'Response Submitted!'}</h2>
                        <p style="font-size:0.98rem;color:#334155;line-height:1.6;max-width:520px;margin:0 auto 18px;">
                            ${escapeHtml(submittedResult.confirmation_message || form.confirmation_message || 'Thank you for submitting your response!')}
                        </p>
                        ${submittedResult.responseId ? `<div style="font-size:0.8rem;color:#64748B;margin-bottom:20px;">Reference #${escapeHtml(submittedResult.responseId)}</div>` : ''}
                        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
                            ${previewMode
                                ? '<button type="button" class="btn btn-primary" data-fog-runner-action="back-to-editor">← Back to Editor</button>'
                                : '<button type="button" class="btn btn-primary" data-fog-runner-action="exit">🏠 Back to FOG Portal</button>'}
                            <button type="button" class="btn btn-outline" data-fog-runner-action="reset">${previewMode ? 'Test Preview Again' : 'Submit Another Response'}</button>
                        </div>
                    </div>
                </div>
            `;
            return;
        }

        const sections = getActiveRunnerSections();
        if (sections.length === 0) {
            container.innerHTML = `<div class="fog-form-shell"><div class="fog-form-card">This form has no sections yet.</div></div>`;
            return;
        }
        if (state.runner.stepIndex >= sections.length) {
            state.runner.stepIndex = Math.max(0, sections.length - 1);
        }
        const sec = sections[state.runner.stepIndex];
        const totalSteps = Math.max(1, sections.length);
        const pct = Math.round(((state.runner.stepIndex + 1) / totalSteps) * 100);
        const isLastStep = state.runner.stepIndex >= sections.length - 1;

        const questionsHtml = (sec.questions || []).map(renderRunnerQuestionControl).join('');

        container.innerHTML = `
            <div class="fog-form-shell" style="--fog-form-accent:${escapeHtml(accent)};">
                ${previewBarHtml}
                <div class="fog-form-header-card">
                    <div class="fog-form-accent-bar"></div>
                    ${bannerUrl ? `<div class="fog-form-banner-wrap"><img class="fog-form-banner-img" src="${escapeHtml(bannerUrl)}" alt="${escapeHtml(form.title)}"></div>` : ''}
                    <div class="fog-form-header-body">
                        <div class="fog-form-header-top">
                            <span class="fog-form-badge">📋 FOG Forms</span>
                            ${previewMode
                                ? '<button type="button" class="btn btn-outline btn-sm" data-fog-runner-action="back-to-editor">← Editor</button>'
                                : '<button type="button" class="btn btn-outline btn-sm" data-fog-runner-action="exit">← Back</button>'}
                        </div>
                        <h2 class="fog-form-title">${escapeHtml(form.title)}</h2>
                        ${form.description ? `<p class="fog-form-desc">${escapeHtml(form.description)}</p>` : ''}
                    </div>
                </div>

                ${totalSteps > 1 ? `
                    <div class="fog-form-progress-wrap">
                        <div class="fog-form-progress-meta">
                            <span>${escapeHtml(sec.title)}</span>
                            <span class="fog-form-progress-step">Step ${state.runner.stepIndex + 1} of ${totalSteps}</span>
                        </div>
                        <div class="fog-form-progress-bar">
                            <div class="fog-form-progress-fill" style="width:${pct}%;"></div>
                        </div>
                    </div>
                ` : ''}

                <form class="fog-form-card" data-fog-runner-form="1" novalidate>
                    ${totalSteps === 1 && sec.title ? `<h3 style="margin:0 0 8px;font-size:1.05rem;color:#0F172A;">${escapeHtml(sec.title)}</h3>` : ''}
                    ${sec.description ? `<p class="fog-form-sec-desc">${escapeHtml(sec.description)}</p>` : ''}
                    ${form.alreadySubmitted && !previewMode ? `<div class="fog-form-alert" role="status">You have already submitted a response to this form.</div>` : ''}
                    ${errorMsg ? `<div class="fog-form-alert" role="alert">${escapeHtml(errorMsg)}</div>` : ''}
                    ${questionsHtml}
                    <div class="fog-form-nav-footer">
                        ${state.runner.stepIndex > 0
                            ? '<button type="button" class="btn btn-outline" data-fog-runner-action="prev">← Back</button>'
                            : '<span></span>'}
                        ${isLastStep
                            ? `<button type="submit" class="btn btn-primary" style="background:${escapeHtml(accent)};border-color:${escapeHtml(accent)};" ${submitting ? 'disabled' : ''}>${submitting ? 'Submitting…' : escapeHtml(submitLabel)}</button>`
                            : `<button type="button" class="btn btn-primary" style="background:${escapeHtml(accent)};border-color:${escapeHtml(accent)};" data-fog-runner-action="next">Next Step →</button>`}
                    </div>
                </form>
            </div>
        `;
    }

    function bindRunnerEvents(container) {
        container.addEventListener('input', (evt) => {
            const qInput = evt.target.closest('[data-fog-q-input]');
            if (qInput) {
                const qId = qInput.getAttribute('data-fog-q-input');
                if (qId) {
                    state.runner.answers[qId] = qInput.value;
                    refreshInlineRunnerConditions(container);

                    const memberLookupQId = qInput.getAttribute('data-form-member-input');
                    if (memberLookupQId && !isLoggedInPortalUser() && !state.runner.previewMode) {
                        const rawValue = qInput.value;
                        const trimmed = String(rawValue || '').trim();
                        if (
                            state.selectedYouthId &&
                            normalizeMemberName(rawValue) !== normalizeMemberName(state.selectedYouthName)
                        ) {
                            state.selectedYouthId = null;
                            state.selectedYouthName = '';
                        }
                        if (state.memberLookup.timer) {
                            clearTimeout(state.memberLookup.timer);
                            state.memberLookup.timer = null;
                        }
                        const lockedToSelection = Boolean(
                            state.selectedYouthId &&
                            normalizeMemberName(trimmed) === normalizeMemberName(state.selectedYouthName)
                        );
                        if (lockedToSelection || trimmed.length < 3) {
                            state.memberLookup.requestSeq += 1;
                            state.memberLookup.loading = false;
                            state.memberLookup.open = false;
                            state.memberLookup.matches = [];
                            state.memberLookup.noMatches = false;
                            updateMemberLookupSlot(container, memberLookupQId);
                        } else {
                            state.memberLookup.timer = setTimeout(() => {
                                state.memberLookup.timer = null;
                                void runGuestMemberLookup(container, memberLookupQId, trimmed);
                            }, MEMBER_LOOKUP_DEBOUNCE_MS);
                        }
                    }
                }
                return;
            }
            const otherInput = evt.target.closest('[data-fog-q-other]');
            if (otherInput) {
                const qId = otherInput.getAttribute('data-fog-q-other');
                if (qId) state.runner.answers[`${qId}__other`] = otherInput.value;
            }
        });

        container.addEventListener('change', (evt) => {
            const choiceInput = evt.target.closest('[data-fog-choice-q]');
            if (!choiceInput) return;
            captureCurrentStepInputs(container);
            renderRunner();
        });

        container.addEventListener('click', async (evt) => {
            const memberOption = evt.target.closest('[data-form-member-id]');
            if (memberOption) {
                const selectedId = Number(memberOption.getAttribute('data-form-member-id'));
                const selectedName = String(memberOption.getAttribute('data-form-member-name') || '').trim();
                const qId = memberOption.getAttribute('data-form-member-q') || 'full_name';
                if (Number.isInteger(selectedId) && selectedId > 0 && selectedName) {
                    if (state.memberLookup.timer) {
                        clearTimeout(state.memberLookup.timer);
                        state.memberLookup.timer = null;
                    }
                    state.memberLookup.requestSeq += 1;
                    state.selectedYouthId = selectedId;
                    state.selectedYouthName = selectedName;
                    state.runner.answers[qId] = selectedName;
                    state.memberLookup.open = false;
                    state.memberLookup.loading = false;
                    state.memberLookup.matches = [];
                    state.memberLookup.noMatches = false;
                    const inputEl = container.querySelector(`[data-fog-q-input="${CSS.escape(qId)}"]`);
                    if (inputEl) inputEl.value = selectedName;
                    updateMemberLookupSlot(container, qId);
                    refreshInlineRunnerConditions(container);
                }
                return;
            }

            const clearMemberBtn = evt.target.closest('[data-form-clear-member]');
            if (clearMemberBtn) {
                const qId = clearMemberBtn.getAttribute('data-form-clear-member') || 'full_name';
                resetGuestMemberLookupState();
                state.runner.answers[qId] = '';
                const inputEl = container.querySelector(`[data-fog-q-input="${CSS.escape(qId)}"]`);
                if (inputEl) {
                    inputEl.value = '';
                    inputEl.focus();
                }
                updateMemberLookupSlot(container, qId);
                refreshInlineRunnerConditions(container);
                return;
            }

            if (state.memberLookup.open && !evt.target.closest('[data-form-member-lookup-wrap]')) {
                const openQId = state.memberLookup.questionId;
                state.memberLookup.open = false;
                state.memberLookup.loading = false;
                if (openQId) updateMemberLookupSlot(container, openQId);
            }

            const scaleBtn = evt.target.closest('[data-fog-scale-q]');
            if (scaleBtn) {
                captureCurrentStepInputs(container);
                const qId = scaleBtn.getAttribute('data-fog-scale-q');
                const val = scaleBtn.getAttribute('data-fog-scale-val');
                if (qId) state.runner.answers[qId] = val;
                renderRunner();
                return;
            }

            const starBtn = evt.target.closest('[data-fog-rating-q]');
            if (starBtn) {
                captureCurrentStepInputs(container);
                const qId = starBtn.getAttribute('data-fog-rating-q');
                const val = starBtn.getAttribute('data-fog-rating-val');
                if (qId) state.runner.answers[qId] = val;
                renderRunner();
                return;
            }

            const btn = evt.target.closest('[data-fog-runner-action]');
            if (!btn) return;
            const action = btn.getAttribute('data-fog-runner-action');

            if (action === 'back-to-editor') {
                state.runner.previewMode = false;
                showTabDirect('fogFormsTab');
                const overlay = ensureBuilderModal();
                renderBuilderModal();
                overlay.classList.add('active');
                return;
            }

            if (action === 'exit') {
                const params = new URLSearchParams(window.location.search);
                if (params.has('form')) {
                    params.delete('form');
                    const nextQ = params.toString();
                    try {
                        window.history.replaceState({}, '', window.location.pathname + (nextQ ? `?${nextQ}` : ''));
                    } catch (e) {}
                }
                if (window.koinoniaAuthStatus === 'authenticated') {
                    if (canManageForms() && state.formsList.length > 0) {
                        openLeaderWorkspace();
                    } else if (typeof window.switchTab === 'function') {
                        window.switchTab('pulseDashboardTab');
                    }
                } else if (typeof window.switchTab === 'function') {
                    window.switchTab('loginTab');
                }
            } else if (action === 'prev') {
                captureCurrentStepInputs(container);
                state.runner.errorMsg = '';
                state.runner.stepIndex = Math.max(0, state.runner.stepIndex - 1);
                renderRunner();
                window.scrollTo(0, 0);
            } else if (action === 'next') {
                captureCurrentStepInputs(container);
                const err = validateCurrentStep();
                if (err) {
                    state.runner.errorMsg = err;
                    renderRunner();
                    return;
                }
                state.runner.errorMsg = '';
                state.runner.stepIndex += 1;
                renderRunner();
                window.scrollTo(0, 0);
            } else if (action === 'reset') {
                if (state.runner.previewMode && state.runner.form) {
                    openDraftPreview(state.runner.form);
                } else if (state.runner.slug) {
                    openFormRunner(state.runner.slug);
                }
            }
        });

        container.addEventListener('submit', async (evt) => {
            const formEl = evt.target.closest('[data-fog-runner-form]');
            if (!formEl) return;
            evt.preventDefault();
            captureCurrentStepInputs(container);
            const err = validateCurrentStep();
            if (err) {
                state.runner.errorMsg = err;
                renderRunner();
                return;
            }
            if (state.runner.previewMode) {
                state.runner.errorMsg = '';
                state.runner.submittedResult = {
                    confirmation_message: state.runner.form.confirmation_message || 'Thank you! Your response has been recorded.'
                };
                renderRunner();
                window.scrollTo(0, 0);
                return;
            }

            state.runner.errorMsg = '';
            state.runner.submitting = true;
            renderRunner();

            try {
                const fullNameQ = findRunnerFullNameQuestion();
                const submittedFullName =
                    (fullNameQ && state.runner.answers[fullNameQ.id]) ||
                    state.runner.answers.full_name ||
                    '';
                const selectedYouthId =
                    !isLoggedInPortalUser() &&
                    state.selectedYouthId &&
                    normalizeMemberName(submittedFullName) === normalizeMemberName(state.selectedYouthName)
                        ? state.selectedYouthId
                        : null;

                const res = await fetch(`/api/forms/${encodeURIComponent(state.runner.slug)}/submit`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    body: JSON.stringify({
                        answers: state.runner.answers,
                        respondent_name: submittedFullName || (window.currentMember && window.currentMember.name) || '',
                        selected_youth_id: selectedYouthId
                    })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok || !data.success) {
                    state.runner.submitting = false;
                    state.runner.errorMsg = data.error || 'Could not submit your response. Please check your entries.';
                    renderRunner();
                    return;
                }
                state.runner.submitting = false;
                state.runner.submittedResult = data;
                renderRunner();
                window.scrollTo(0, 0);
            } catch (error) {
                state.runner.submitting = false;
                state.runner.errorMsg = 'Network error submitting form. Please try again.';
                renderRunner();
            }
        });
    }

    function openDraftPreview(draftForm) {
        ensureContainers();
        resetGuestMemberLookupState();
        state.runner = {
            slug: draftForm.slug || 'preview',
            form: draftForm,
            previewMode: true,
            stepIndex: 0,
            answers: {},
            errorMsg: '',
            submitting: false,
            submittedResult: null
        };
        const overlay = document.getElementById('fogFormBuilderModal');
        if (overlay) overlay.classList.remove('active');
        showTabDirect('fogFormRunnerTab');
        renderRunner();
    }

    async function openFormRunner(slug) {
        ensureContainers();
        resetGuestMemberLookupState();
        state.runner = {
            slug,
            form: null,
            previewMode: false,
            stepIndex: 0,
            answers: {},
            errorMsg: '',
            submitting: false,
            submittedResult: null
        };
        if (window.currentMember && window.currentMember.name) {
            state.runner.answers.full_name = window.currentMember.name;
        }
        showTabDirect('fogFormRunnerTab');
        renderRunner();

        try {
            const res = await fetch(`/api/forms/public/${encodeURIComponent(slug)}`, {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success || !data.form) {
                state.runner.errorMsg = data.error || 'This form could not be found or is no longer active.';
                renderRunner();
                return;
            }
            state.runner.form = data.form;
            if (isLoggedInPortalUser() && window.currentMember && window.currentMember.name) {
                const fullNameQ = findRunnerFullNameQuestion();
                if (fullNameQ && !state.runner.answers[fullNameQ.id]) {
                    state.runner.answers[fullNameQ.id] = window.currentMember.name;
                }
            }
            renderRunner();
        } catch (err) {
            state.runner.errorMsg = 'Unable to load this form right now. Please try again.';
            renderRunner();
        }
    }

    // ----------------------------------------------------------------------
    // 2. LEADER WORKSPACE (LIST + ANALYTICS + DIRECTORY RESPONSES + DETAIL MODAL)
    // ----------------------------------------------------------------------
    function getFilteredResponses() {
        const data = state.analyticsData;
        if (!data || !Array.isArray(data.responses)) return [];
        const searchQ = state.responsesSearch.trim().toLowerCase();
        if (!searchQ) return data.responses;
        return data.responses.filter((r) => {
            const hay = `${r.respondent_name || ''} ${r.branch_label || ''} ${r.branch_key || ''} ${JSON.stringify(r.answers || {})}`.toLowerCase();
            return hay.includes(searchQ);
        });
    }

    function renderLeaderWorkspace() {
        const container = document.getElementById('fogFormsTab');
        if (!container) return;

        if (state.activeView === 'analytics' && state.analyticsData) {
            renderAnalyticsPanel(container);
            return;
        }

        const formsHtml = state.formsList.length === 0
            ? '<div class="card" style="text-align:center;color:#64748B;padding:28px;">No forms created yet. Click "Create New Form" to launch one!</div>'
            : `<div class="fog-forms-grid">` + state.formsList.map((f) => {
                const shareUrl = `${window.location.origin}/form/${f.slug}`;
                const statusClass = ['active', 'draft', 'closed'].includes(f.status) ? f.status : 'draft';
                const accent = safeThemeColor(f.schema && f.schema.themeColor);
                const bannerUrl = safeMediaUrl(f.schema && f.schema.bannerImageUrl);
                return `
                    <div class="fog-forms-item-card" style="--fog-form-accent:${escapeHtml(accent)};">
                        <div class="fog-forms-item-accent"></div>
                        ${bannerUrl ? `<img class="fog-forms-item-banner" src="${escapeHtml(bannerUrl)}" alt="${escapeHtml(f.title)}">` : ''}
                        <div class="fog-forms-item-body">
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                                <span class="fog-forms-pill ${statusClass}">${escapeHtml(f.status)}</span>
                                <span style="font-size:0.76rem;color:#64748B;font-weight:700;">${f.allow_public ? '🌐 Public Link' : '🔒 Members Only'}</span>
                            </div>
                            <h3 style="margin:0;font-size:1.05rem;color:#0F172A;line-height:1.35;">${escapeHtml(f.title)}</h3>
                            <div style="font-size:0.78rem;color:#64748B;font-family:ui-monospace,SFMono-Regular,monospace;word-break:break-all;">/form/${escapeHtml(f.slug)}</div>
                            <div style="font-size:0.9rem;font-weight:800;color:${escapeHtml(accent)};">📥 ${Number(f.response_count || 0)} Response(s)</div>
                            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:auto;padding-top:8px;border-top:1px solid #F1F5F9;">
                                <button type="button" class="btn btn-primary btn-sm" data-fog-forms-action="analytics" data-form-id="${f.id}">📊 Analytics</button>
                                <button type="button" class="btn btn-outline btn-sm" data-fog-forms-action="copy-link" data-share-url="${escapeHtml(shareUrl)}">🔗 Copy Link</button>
                                <button type="button" class="btn btn-outline btn-sm" data-fog-forms-action="preview" data-form-slug="${escapeHtml(f.slug)}">👁 Open</button>
                                <button type="button" class="btn btn-outline btn-sm" data-fog-forms-action="edit" data-form-id="${f.id}">✏️ Edit</button>
                            </div>
                        </div>
                    </div>
                `;
            }).join('') + `</div>`;

        container.innerHTML = `
            <div class="card" style="margin-bottom:16px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                    <div>
                        <h2 style="margin:0;color:var(--primary);border:none;padding:0;">📋 FOG Forms Studio</h2>
                        <p style="margin:4px 0 0;font-size:0.86rem;color:#64748B;">Create mobile-friendly sign-ups with banners, smart branching, live analytics, and clean CSV exports.</p>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-outline btn-sm" data-fog-forms-action="refresh">🔄 Refresh</button>
                        <button type="button" class="btn btn-primary btn-sm" data-fog-forms-action="create">➕ Create New Form</button>
                    </div>
                </div>
            </div>
            ${formsHtml}
        `;
    }

    // ----------------------------------------------------------------------
    // 2A. INLINE SVG ANALYTICS CHART RENDERERS (ZERO CDN, 100% OFFLINE)
    // ----------------------------------------------------------------------
    let chartGradCounter = 0;

    function renderSvgTrendLineChart(timeline, accent) {
        const points = Array.isArray(timeline) ? timeline : [];
        if (points.length === 0) {
            return '<p style="color:#64748B;font-size:0.85rem;margin:0;">No submission timeline data yet.</p>';
        }
        const safeAccent = safeThemeColor(accent);
        const width = 560;
        const height = 195;
        const padLeft = 36;
        const padRight = 22;
        const padTop = 26;
        const padBottom = 34;
        const plotW = width - padLeft - padRight;
        const plotH = height - padTop - padBottom;

        const maxVal = Math.max(1, ...points.map((p) => Number(p.count) || 0));
        const yMax = maxVal <= 4 ? maxVal : Math.ceil(maxVal * 1.15);
        const midVal = Math.round(yMax / 2);

        const coords = points.map((p, idx) => {
            const count = Number(p.count) || 0;
            const x = points.length === 1
                ? padLeft + plotW / 2
                : padLeft + (idx / (points.length - 1)) * plotW;
            const y = padTop + plotH - (count / yMax) * plotH;
            return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, count, label: p.label || p.date || '' };
        });

        const gradId = `fogTrendGrad_${++chartGradCounter}`;
        const baselineY = padTop + plotH;

        // Horizontal gridlines (0, mid, max)
        const gridLevels = yMax > 1 ? [0, midVal, yMax] : [0, yMax];
        const gridSvg = gridLevels.map((lv) => {
            const gy = Math.round((padTop + plotH - (lv / yMax) * plotH) * 10) / 10;
            return `
                <line x1="${padLeft}" y1="${gy}" x2="${width - padRight}" y2="${gy}" stroke="#E2E8F0" stroke-width="1" ${lv > 0 ? 'stroke-dasharray="4 4"' : ''}></line>
                <text x="${padLeft - 8}" y="${gy + 4}" text-anchor="end" font-size="11" font-weight="700" fill="#64748B">${escapeHtml(lv)}</text>
            `;
        }).join('');

        let pathAndAreaSvg = '';
        if (coords.length === 1) {
            const c = coords[0];
            pathAndAreaSvg = `
                <line x1="${padLeft}" y1="${baselineY}" x2="${width - padRight}" y2="${baselineY}" stroke="#CBD5E1" stroke-width="1.5"></line>
                <line x1="${c.x}" y1="${baselineY}" x2="${c.x}" y2="${c.y}" stroke="${escapeHtml(safeAccent)}" stroke-width="3" stroke-dasharray="4 3" opacity="0.55"></line>
            `;
        } else {
            const linePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
            const areaPath = `M ${coords[0].x},${baselineY} ` +
                coords.map((c) => `L ${c.x},${c.y}`).join(' ') +
                ` L ${coords[coords.length - 1].x},${baselineY} Z`;
            pathAndAreaSvg = `
                <path d="${areaPath}" fill="url(#${gradId})"></path>
                <polyline points="${linePoints}" fill="none" stroke="${escapeHtml(safeAccent)}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></polyline>
            `;
        }

        const labelStep = coords.length > 8 ? Math.ceil(coords.length / 7) : 1;
        const dotsAndLabelsSvg = coords.map((c, idx) => {
            const showDate = idx === 0 || idx === coords.length - 1 || idx % labelStep === 0;
            return `
                <circle cx="${c.x}" cy="${c.y}" r="5.5" fill="${escapeHtml(safeAccent)}" stroke="#FFFFFF" stroke-width="2.5"></circle>
                <text x="${c.x}" y="${Math.max(13, c.y - 11)}" text-anchor="middle" font-size="11" font-weight="800" fill="#0F172A">${escapeHtml(c.count)}</text>
                ${showDate ? `<text x="${c.x}" y="${height - 10}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#64748B">${escapeHtml(c.label)}</text>` : ''}
            `;
        }).join('');

        return `
            <div class="fog-svg-chart-wrap">
                <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Submissions over time trend chart">
                    <defs>
                        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stop-color="${escapeHtml(safeAccent)}" stop-opacity="0.26"></stop>
                            <stop offset="100%" stop-color="${escapeHtml(safeAccent)}" stop-opacity="0.02"></stop>
                        </linearGradient>
                    </defs>
                    ${gridSvg}
                    ${pathAndAreaSvg}
                    ${dotsAndLabelsSvg}
                </svg>
            </div>
        `;
    }

    function renderSvgDonutChart(items, centerTotal, centerSubLabel = 'responses') {
        const list = Array.isArray(items) ? items : [];
        const total = list.reduce((sum, it) => sum + (Number(it.count) || 0), 0);
        const radius = 66;
        const circumference = 2 * Math.PI * radius;
        const nonZeroCount = list.filter((it) => (Number(it.count) || 0) > 0).length;

        let offset = 0;
        const slicesSvg = total === 0
            ? `<circle cx="90" cy="90" r="${radius}" fill="none" stroke="#E2E8F0" stroke-width="26"></circle>`
            : list.map((item, idx) => {
                const count = Number(item.count) || 0;
                if (count <= 0) return '';
                const color = CHART_PALETTE[idx % CHART_PALETTE.length];
                const rawLen = (count / total) * circumference;
                const gap = nonZeroCount > 1 ? Math.min(2, rawLen * 0.12) : 0;
                const dashLen = Math.max(1, rawLen - gap);
                const dashOffset = -offset;
                offset += rawLen;
                return `<circle cx="90" cy="90" r="${radius}" fill="none" stroke="${color}" stroke-width="26" stroke-dasharray="${dashLen.toFixed(2)} ${circumference.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" transform="rotate(-90 90 90)"></circle>`;
            }).join('');

        const legendHtml = list.length === 0
            ? '<p style="color:#64748B;font-size:0.85rem;margin:0;">No options yet.</p>'
            : `<div class="fog-chart-legend">` + list.map((item, idx) => {
                const color = CHART_PALETTE[idx % CHART_PALETTE.length];
                const pct = item.percentage != null
                    ? Number(item.percentage)
                    : (total > 0 ? Math.round(((Number(item.count) || 0) / total) * 1000) / 10 : 0);
                return `
                    <div class="fog-chart-legend-item">
                        <div class="fog-chart-legend-left">
                            <span class="fog-chart-swatch" style="background:${color};"></span>
                            <span class="fog-chart-legend-label">${escapeHtml(item.label)}</span>
                        </div>
                        <span class="fog-chart-legend-val">${Number(item.count || 0)} (${pct}%)</span>
                    </div>
                `;
            }).join('') + `</div>`;

        return `
            <div class="fog-donut-layout">
                <div class="fog-donut-svg-wrap">
                    <svg class="fog-donut-svg" viewBox="0 0 180 180" role="img" aria-label="Distribution donut chart">
                        <circle cx="90" cy="90" r="${radius}" fill="none" stroke="#F1F5F9" stroke-width="26"></circle>
                        ${slicesSvg}
                        <text x="90" y="88" text-anchor="middle" font-size="24" font-weight="900" fill="#0F172A">${escapeHtml(centerTotal != null ? centerTotal : total)}</text>
                        <text x="90" y="106" text-anchor="middle" font-size="11" font-weight="700" fill="#64748B">${escapeHtml(centerSubLabel)}</text>
                    </svg>
                </div>
                ${legendHtml}
            </div>
        `;
    }

    function renderHorizontalBarChart(options, accent) {
        const list = Array.isArray(options) ? options : [];
        if (list.length === 0) {
            return '<p style="color:#64748B;font-size:0.85rem;margin:0;">No responses yet.</p>';
        }
        const safeAccent = safeThemeColor(accent);
        return list.map((opt) => `
            <div class="fog-forms-bar-row">
                <div class="fog-forms-bar-meta">
                    <span>${escapeHtml(opt.label)}</span>
                    <strong style="white-space:nowrap;">${Number(opt.count || 0)} (${Number(opt.percentage || 0)}%)</strong>
                </div>
                <div class="fog-forms-bar-track">
                    <div class="fog-forms-bar-fill" style="width:${Math.min(100, Number(opt.percentage || 0))}%;background:${escapeHtml(safeAccent)};"></div>
                </div>
            </div>
        `).join('');
    }

    function renderSvgVerticalColumnChart(q, accent) {
        const opts = Array.isArray(q.options) ? q.options : [];
        if (opts.length === 0) {
            return '<p style="color:#64748B;font-size:0.85rem;margin:0;">No responses yet.</p>';
        }
        const barColor = q.type === 'rating' ? '#F59E0B' : safeThemeColor(accent);
        const width = 520;
        const height = 200;
        const padLeft = 32;
        const padRight = 16;
        const padTop = 30;
        const padBottom = 34;
        const plotW = width - padLeft - padRight;
        const plotH = height - padTop - padBottom;
        const baselineY = padTop + plotH;

        const maxCount = Math.max(1, ...opts.map((o) => Number(o.count) || 0));
        const slotW = plotW / opts.length;
        const barW = Math.min(46, Math.max(16, slotW * 0.62));

        const gridSvg = [0, maxCount].map((lv) => {
            const gy = Math.round((padTop + plotH - (lv / maxCount) * plotH) * 10) / 10;
            return `
                <line x1="${padLeft}" y1="${gy}" x2="${width - padRight}" y2="${gy}" stroke="#E2E8F0" stroke-width="1" ${lv > 0 ? 'stroke-dasharray="4 4"' : ''}></line>
                <text x="${padLeft - 7}" y="${gy + 4}" text-anchor="end" font-size="10.5" font-weight="700" fill="#64748B">${escapeHtml(lv)}</text>
            `;
        }).join('');

        const columnsSvg = opts.map((opt, idx) => {
            const count = Number(opt.count) || 0;
            const pct = Number(opt.percentage) || 0;
            const barH = count > 0 ? Math.max(6, (count / maxCount) * plotH) : 2;
            const cx = padLeft + idx * slotW + slotW / 2;
            const bx = Math.round((cx - barW / 2) * 10) / 10;
            const by = Math.round((baselineY - barH) * 10) / 10;
            const topText = count > 0 ? `${count} (${pct}%)` : '0';
            return `
                <rect x="${bx}" y="${by}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="6" fill="${count > 0 ? escapeHtml(barColor) : '#E2E8F0'}"></rect>
                <text x="${cx.toFixed(1)}" y="${Math.max(13, by - 7)}" text-anchor="middle" font-size="10" font-weight="800" fill="${count > 0 ? '#0F172A' : '#94A3B8'}">${escapeHtml(topText)}</text>
                <text x="${cx.toFixed(1)}" y="${height - 11}" text-anchor="middle" font-size="11.5" font-weight="800" fill="#334155">${escapeHtml(opt.label)}</text>
            `;
        }).join('');

        const scaleEndpointsHtml = q.type === 'scale' && (q.minLabel || q.maxLabel)
            ? `<div class="fog-scale-labels" style="margin-top:4px;">
                   <span>${escapeHtml(q.minLabel || '')}</span>
                   <span>${escapeHtml(q.maxLabel || '')}</span>
               </div>`
            : '';

        return `
            <div class="fog-svg-chart-wrap">
                <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(q.label)} vertical column chart">
                    ${gridSvg}
                    ${columnsSvg}
                </svg>
            </div>
            ${scaleEndpointsHtml}
        `;
    }

    function renderAnalyticsPanel(container) {
        const data = state.analyticsData;
        const form = data.form;
        const accent = safeThemeColor(form.themeColor);

        const kpiTiles = [
            `<div class="fog-forms-kpi">
                <div class="fog-forms-kpi-num">${Number(data.totalResponses || 0)}</div>
                <div class="fog-forms-kpi-label">Total Responses</div>
             </div>`
        ];
        (data.branchBreakdown || []).forEach((b) => {
            kpiTiles.push(`
                <div class="fog-forms-kpi">
                    <div class="fog-forms-kpi-num" style="color:${escapeHtml(accent)};">${Number(b.count || 0)} <span style="font-size:0.85rem;color:#64748B;">(${Number(b.percentage || 0)}%)</span></div>
                    <div class="fog-forms-kpi-label">${escapeHtml(b.label)}</div>
                </div>
            `);
        });

        const branchChipsHtml = (data.branchBreakdown || []).length > 1
            ? `<div class="fog-forms-chip-bar">
                   <button type="button" class="fog-forms-chip ${!state.analyticsBranch ? 'active' : ''}" data-fog-forms-action="filter-branch" data-branch="">All (${Number(data.totalResponses || 0)})</button>
                   ${data.branchBreakdown.map((b) => `
                       <button type="button" class="fog-forms-chip ${state.analyticsBranch === b.key ? 'active' : ''}" data-fog-forms-action="filter-branch" data-branch="${escapeHtml(b.key)}">${escapeHtml(b.label)} (${Number(b.count || 0)})</button>
                   `).join('')}
               </div>`
            : '';

        // Top Overview Visual Charts: Submissions Over Time Trend + Track/Branch Donut
        const hasTimeline = Array.isArray(data.timeline) && data.timeline.length > 0;
        const hasBranches = Array.isArray(data.branchBreakdown) && data.branchBreakdown.length > 1;
        const topChartsParts = [];
        if (hasTimeline) {
            topChartsParts.push(`
                <div class="fog-chart-card">
                    <div class="fog-chart-kicker">Activity Trend</div>
                    <h4 class="fog-chart-title">📈 Submissions Over Time</h4>
                    ${renderSvgTrendLineChart(data.timeline, accent)}
                </div>
            `);
        }
        if (hasBranches) {
            topChartsParts.push(`
                <div class="fog-chart-card">
                    <div class="fog-chart-kicker">Track Breakdown</div>
                    <h4 class="fog-chart-title">🍩 Responses by Track / Branch</h4>
                    ${renderSvgDonutChart(data.branchBreakdown, Number(data.totalResponses || 0), 'total')}
                </div>
            `);
        }
        const topChartsHtml = topChartsParts.length > 0
            ? `<div class="fog-analytics-top-grid ${topChartsParts.length > 1 ? 'two-col' : ''}">${topChartsParts.join('')}</div>`
            : '';

        const chartsHtml = (data.questions || []).map((q) => {
            const othersHtml = Array.isArray(q.otherResponses) && q.otherResponses.length > 0
                ? `<div style="margin-top:10px;padding-top:8px;border-top:1px dashed #E2E8F0;font-size:0.82rem;color:#475569;">
                       <strong>Other notes:</strong> ${q.otherResponses.map((o) => `${escapeHtml(o.respondentName)}: "${escapeHtml(o.text)}"`).join(' · ')}
                   </div>`
                : '';

            if (q.type === 'radio' || q.type === 'dropdown') {
                return `
                    <div class="fog-chart-card">
                        <div class="fog-chart-kicker">${escapeHtml(q.sectionTitle)}</div>
                        <h4 class="fog-chart-title">${escapeHtml(q.label)}</h4>
                        ${renderSvgDonutChart(q.options, Number(q.answeredCount || 0), 'answers')}
                        ${othersHtml}
                    </div>
                `;
            }

            if (q.type === 'checkbox') {
                return `
                    <div class="fog-chart-card">
                        <div class="fog-chart-kicker">${escapeHtml(q.sectionTitle)}</div>
                        <h4 class="fog-chart-title">${escapeHtml(q.label)}</h4>
                        ${renderHorizontalBarChart(q.options, accent)}
                        ${othersHtml}
                    </div>
                `;
            }

            if (q.type === 'scale' || q.type === 'rating') {
                const avgBadge = q.average != null
                    ? `<div class="fog-avg-badge">${q.type === 'rating' ? '⭐' : '📊'} Average: ${escapeHtml(q.average)} / ${q.type === 'rating' ? 5 : escapeHtml(q.scaleMax || 5)}</div>`
                    : '';
                return `
                    <div class="fog-chart-card">
                        <div class="fog-chart-kicker">${escapeHtml(q.sectionTitle)}</div>
                        <h4 class="fog-chart-title">${escapeHtml(q.label)}</h4>
                        ${avgBadge}
                        ${renderSvgVerticalColumnChart(q, accent)}
                    </div>
                `;
            }

            const texts = (q.textResponses || []).slice(0, 15).map((t) => `
                <div style="padding:8px 10px;background:#F8FAFC;border-radius:8px;border:1px solid #E2E8F0;margin-bottom:6px;font-size:0.86rem;">
                    <div style="font-weight:700;color:#0F172A;font-size:0.8rem;">${escapeHtml(t.respondentName)}</div>
                    <div style="color:#334155;margin-top:2px;white-space:pre-wrap;word-break:break-word;">${escapeHtml(t.text)}</div>
                </div>
            `).join('');
            return `
                <div class="fog-chart-card">
                    <div class="fog-chart-kicker">${escapeHtml(q.sectionTitle)}</div>
                    <h4 class="fog-chart-title">${escapeHtml(q.label)} (${Number(q.answeredCount || 0)})</h4>
                    ${texts || '<p style="color:#64748B;font-size:0.85rem;margin:0;">No responses yet.</p>'}
                </div>
            `;
        }).join('');

        // Directory-style Paginated Responses
        const filteredRows = getFilteredResponses();
        const totalFiltered = filteredRows.length;
        const perPageNum = state.responsesPageSize === 'all' ? Math.max(1, totalFiltered) : Number(state.responsesPageSize) || 10;
        const totalPages = Math.max(1, Math.ceil(totalFiltered / perPageNum));
        if (state.responsesPage > totalPages) state.responsesPage = totalPages;
        if (state.responsesPage < 1) state.responsesPage = 1;

        const startIdx = state.responsesPageSize === 'all' ? 0 : (state.responsesPage - 1) * perPageNum;
        const endIdx = state.responsesPageSize === 'all' ? totalFiltered : Math.min(totalFiltered, startIdx + perPageNum);
        const pageRows = filteredRows.slice(startIdx, endIdx);

        const listRowsHtml = pageRows.length === 0
            ? '<div style="text-align:center;color:#64748B;padding:24px 14px;font-size:0.9rem;">No matching responses found.</div>'
            : pageRows.map((r) => {
                const branchLabel = r.branch_label || 'General';
                const ansCount = Number(r.answered_count != null ? r.answered_count : Object.keys(r.answers || {}).filter((k) => !k.endsWith('__other')).length);
                return `
                    <div class="fog-resp-row">
                        <div class="fog-resp-main" data-fog-forms-action="view-response" data-response-id="${r.id}">
                            <div class="fog-resp-line1">
                                <span class="fog-resp-name">${escapeHtml(r.respondent_name || 'Guest')}</span>
                                <span class="fog-resp-branch-pill">${escapeHtml(branchLabel)}</span>
                            </div>
                            <div class="fog-resp-line2">
                                <span>${escapeHtml(formatCompactDateTime(r.submitted_at))}</span>
                                <span class="fog-resp-count-pill">${ansCount} ${ansCount === 1 ? 'answer' : 'answers'}</span>
                            </div>
                        </div>
                        <div class="fog-resp-actions">
                            <button type="button" class="fog-icon-btn" data-fog-forms-action="view-response" data-response-id="${r.id}" aria-label="View response details">👁 View</button>
                            <button type="button" class="fog-icon-btn danger" data-fog-forms-action="delete-response" data-response-id="${r.id}" aria-label="Delete response">🗑</button>
                        </div>
                    </div>
                `;
            }).join('');

        const showingLabel = totalFiltered === 0
            ? 'Showing 0 of 0'
            : `Showing ${startIdx + 1}–${endIdx} of ${totalFiltered}`;

        container.innerHTML = `
            <div style="--fog-form-accent:${escapeHtml(accent)};">
                <div class="card" style="margin-bottom:14px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                        <div style="min-width:0;">
                            <button type="button" class="btn btn-outline btn-sm" data-fog-forms-action="back-list" style="margin-bottom:8px;">← All Forms</button>
                            <h2 style="margin:0;color:var(--primary);border:none;padding:0;word-break:break-word;">📊 ${escapeHtml(form.title)}</h2>
                        </div>
                        <div style="display:flex;gap:8px;flex-wrap:wrap;">
                            <a class="btn btn-primary btn-sm" href="/api/forms/${form.id}/export.csv" download>⬇️ Export CSV</a>
                            <button type="button" class="btn btn-outline btn-sm" data-fog-forms-action="copy-link" data-share-url="${escapeHtml(`${window.location.origin}/form/${form.slug}`)}">🔗 Copy Link</button>
                        </div>
                    </div>
                </div>

                <div class="fog-forms-kpi-grid">${kpiTiles.join('')}</div>
                ${branchChipsHtml}
                ${topChartsHtml}

                <div class="card" style="margin-bottom:16px;">
                    <div class="fog-resp-toolbar">
                        <h3 style="margin:0;font-size:1.02rem;color:#0F172A;">Individual Responses (${totalFiltered})</h3>
                        <div class="fog-resp-toolbar-row">
                            <input type="search" class="fog-input fog-resp-search" data-fog-forms-search="1" value="${escapeHtml(state.responsesSearch)}" placeholder="🔍 Search respondent, track, answers...">
                            <label class="fog-resp-per-page">
                                <span>Rows:</span>
                                <select data-fog-forms-pagesize="1" aria-label="Rows per page">
                                    <option value="10" ${state.responsesPageSize === '10' ? 'selected' : ''}>10</option>
                                    <option value="20" ${state.responsesPageSize === '20' ? 'selected' : ''}>20</option>
                                    <option value="30" ${state.responsesPageSize === '30' ? 'selected' : ''}>30</option>
                                    <option value="50" ${state.responsesPageSize === '50' ? 'selected' : ''}>50</option>
                                    <option value="all" ${state.responsesPageSize === 'all' ? 'selected' : ''}>All</option>
                                </select>
                            </label>
                        </div>
                    </div>

                    <div class="fog-resp-list">${listRowsHtml}</div>

                    <div class="fog-pagination-bar">
                        <span>${escapeHtml(showingLabel)}</span>
                        <div class="fog-pagination-btns">
                            <button type="button" class="btn btn-outline btn-sm" data-fog-forms-action="page-prev" ${state.responsesPage <= 1 || state.responsesPageSize === 'all' ? 'disabled' : ''}>‹ Prev</button>
                            <button type="button" class="btn btn-outline btn-sm" data-fog-forms-action="page-next" ${state.responsesPage >= totalPages || state.responsesPageSize === 'all' ? 'disabled' : ''}>Next ›</button>
                        </div>
                    </div>
                </div>

                <h3 style="margin:0 0 10px;font-size:1.02rem;color:#0F172A;">Summary Charts</h3>
                ${chartsHtml}
            </div>
        `;
    }

    // ----------------------------------------------------------------------
    // 2B. RESPONSE DETAILS MODAL
    // ----------------------------------------------------------------------
    function ensureResponseDetailModal() {
        let overlay = document.getElementById('fogFormResponseDetailModal');
        if (overlay) return overlay;

        overlay = document.createElement('div');
        overlay.id = 'fogFormResponseDetailModal';
        overlay.className = 'fog-resp-modal';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.innerHTML = `<div class="fog-resp-dialog" id="fogFormResponseDetailDialog"></div>`;

        overlay.addEventListener('click', async (evt) => {
            if (evt.target === overlay) {
                overlay.classList.remove('active');
                state.detailModalResponseId = null;
                return;
            }
            const btn = evt.target.closest('[data-fog-resp-modal-action]');
            if (!btn) return;
            const action = btn.getAttribute('data-fog-resp-modal-action');
            if (action === 'close') {
                overlay.classList.remove('active');
                state.detailModalResponseId = null;
            } else if (action === 'prev' || action === 'next') {
                const list = getFilteredResponses();
                const idx = list.findIndex((r) => r.id === state.detailModalResponseId);
                if (idx === -1) return;
                const nextIdx = action === 'prev' ? idx - 1 : idx + 1;
                if (nextIdx >= 0 && nextIdx < list.length) {
                    state.detailModalResponseId = list[nextIdx].id;
                    renderResponseDetailModal();
                }
            } else if (action === 'delete') {
                const respId = state.detailModalResponseId;
                if (respId) {
                    await deleteFormResponse(respId, true);
                }
            }
        });

        document.body.appendChild(overlay);
        return overlay;
    }

    function openResponseDetailModal(responseId) {
        state.detailModalResponseId = Number(responseId);
        const overlay = ensureResponseDetailModal();
        renderResponseDetailModal();
        overlay.classList.add('active');
    }

    function formatDetailAnswerHtml(q, answers) {
        const val = answers ? answers[q.id] : undefined;
        const otherVal = q.allowOther && answers ? answers[`${q.id}__other`] : '';
        const optLabels = q.optionLabels || {};

        if (Array.isArray(val)) {
            const items = val.map((v) => optLabels[v] || v);
            if (otherVal) items.push(`Other: ${otherVal}`);
            if (items.length === 0) return '<span class="fog-resp-qa-empty">—</span>';
            return `<div class="fog-resp-pills">${items.map((item) => `<span class="fog-resp-answer-pill">${escapeHtml(item)}</span>`).join('')}</div>`;
        }

        if (q.type === 'rating') {
            if (!val) return '<span class="fog-resp-qa-empty">—</span>';
            return `<span class="fog-resp-stars">${escapeHtml(renderStarsText(val))}</span>`;
        }

        if (q.type === 'scale') {
            if (val == null || String(val).trim() === '') return '<span class="fog-resp-qa-empty">—</span>';
            const max = q.scaleMax || 5;
            return `<span class="fog-resp-answer-pill">${escapeHtml(val)} / ${escapeHtml(max)}</span>`;
        }

        const primary = val != null && String(val).trim() !== '' ? (optLabels[val] || String(val)) : '';
        if (!primary && !otherVal) return '<span class="fog-resp-qa-empty">—</span>';
        if (primary && otherVal) return `${escapeHtml(primary)} <span class="fog-resp-answer-pill">Other: ${escapeHtml(otherVal)}</span>`;
        return escapeHtml(primary || `Other: ${otherVal}`);
    }

    function renderResponseDetailModal() {
        const dialog = document.getElementById('fogFormResponseDetailDialog');
        if (!dialog || !state.analyticsData) return;

        const list = getFilteredResponses();
        const idx = list.findIndex((r) => r.id === state.detailModalResponseId);
        const resp = idx >= 0 ? list[idx] : null;
        if (!resp) {
            dialog.innerHTML = `
                <div class="fog-studio-header">
                    <h3>Response Details</h3>
                    <button type="button" class="fog-icon-btn" data-fog-resp-modal-action="close">✕</button>
                </div>
                <div class="fog-studio-body fog-forms-modal-body"><p style="color:#64748B;">Response not found.</p></div>
            `;
            return;
        }

        const sections = Array.isArray(state.analyticsData.sections) ? state.analyticsData.sections : [];
        const sectionsHtml = sections
            .filter((sec) => !sec.branch || sec.branch === resp.branch_key)
            .map((sec) => {
                if (!sec.questions || sec.questions.length === 0) return '';
                const items = sec.questions.map((q) => `
                    <div class="fog-resp-qa-item">
                        <div class="fog-resp-qa-q">${escapeHtml(q.label)}</div>
                        <div class="fog-resp-qa-a">${formatDetailAnswerHtml(q, resp.answers)}</div>
                    </div>
                `).join('');
                return `
                    <div class="fog-resp-qa-section">
                        <div class="fog-resp-qa-sec-title">${escapeHtml(sec.title)}</div>
                        ${items}
                    </div>
                `;
            })
            .filter(Boolean)
            .join('');

        dialog.innerHTML = `
            <div class="fog-studio-header">
                <h3>Response #${escapeHtml(resp.id)} (${idx + 1} of ${list.length})</h3>
                <div class="fog-studio-header-actions">
                    <button type="button" class="fog-icon-btn" data-fog-resp-modal-action="prev" ${idx <= 0 ? 'disabled' : ''}>‹ Prev</button>
                    <button type="button" class="fog-icon-btn" data-fog-resp-modal-action="next" ${idx >= list.length - 1 ? 'disabled' : ''}>Next ›</button>
                    <button type="button" class="fog-icon-btn" data-fog-resp-modal-action="close" aria-label="Close">✕</button>
                </div>
            </div>
            <div class="fog-studio-body fog-forms-modal-body">
                <div class="fog-resp-meta-card">
                    <div class="fog-resp-line1">
                        <span class="fog-resp-name" style="font-size:1.08rem;">${escapeHtml(resp.respondent_name || 'Guest')}</span>
                        <span class="fog-resp-branch-pill">${escapeHtml(resp.branch_label || 'General')}</span>
                    </div>
                    <div class="fog-resp-line2">
                        <span>Submitted ${escapeHtml(formatCompactDateTime(resp.submitted_at))}</span>
                    </div>
                </div>
                ${sectionsHtml || '<div class="fog-resp-meta-card">No answers recorded.</div>'}
            </div>
            <div class="fog-studio-footer" style="justify-content:space-between;">
                <button type="button" class="btn btn-outline btn-sm" style="color:#DC2626;border-color:#FECACA;" data-fog-resp-modal-action="delete">🗑 Delete Response</button>
                <button type="button" class="btn btn-primary btn-sm" data-fog-resp-modal-action="close">Done</button>
            </div>
        `;
    }

    async function deleteFormResponse(responseId, fromDetailModal = false) {
        if (!state.analyticsFormId) return;
        const confirmed = window.confirm('Delete this response permanently? This cannot be undone.');
        if (!confirmed) return;

        const res = await fetch(`/api/forms/${encodeURIComponent(state.analyticsFormId)}/responses/${encodeURIComponent(responseId)}`, {
            method: 'DELETE',
            credentials: 'same-origin'
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
            showToast(data.error || 'Unable to delete response.', true);
            return;
        }
        showToast('Response deleted.');
        await loadFormAnalytics(state.analyticsFormId, state.analyticsBranch);
        if (fromDetailModal) {
            const overlay = document.getElementById('fogFormResponseDetailModal');
            if (overlay) overlay.classList.remove('active');
            state.detailModalResponseId = null;
        }
    }

    // ----------------------------------------------------------------------
    // 3. FOG FORMS STUDIO v2 — 3-TAB MOBILE-FIRST BUILDER MODAL
    // ----------------------------------------------------------------------
    async function uploadImageFile(file) {
        if (!file) throw new Error('No file selected.');
        if (!ALLOWED_IMAGE_MIME_RE.test(file.type || '')) {
            throw new Error('Please choose a PNG, JPG, WebP, or GIF image.');
        }
        if (file.size > MAX_IMAGE_BYTES) {
            throw new Error('Image must be 5 MB or smaller.');
        }
        const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Could not read the selected image.'));
            reader.readAsDataURL(file);
        });
        const res = await fetch('/api/forms/upload-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ dataUrl, filename: file.name })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !data.url) {
            throw new Error(data.error || 'Image upload failed.');
        }
        return data.url;
    }

    async function loadActiveSitesForBuilder() {
        try {
            const res = await fetch('/api/sites', {
                method: 'GET',
                credentials: 'same-origin',
                cache: 'no-store',
                headers: { Accept: 'application/json' }
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && Array.isArray(data.sites)) {
                state.activeSitesCache = data.sites
                    .filter((s) => s && s.is_active !== false && typeof s.name === 'string' && s.name.trim())
                    .map((s) => ({
                        name: s.name.trim(),
                        area: typeof s.area === 'string' ? s.area.trim() : ''
                    }));
                state.activeSitesLoaded = true;
                const overlay = document.getElementById('fogFormBuilderModal');
                if (overlay && overlay.classList.contains('active')) {
                    syncBuilderFromDom();
                    renderBuilderModal();
                }
            }
        } catch (_err) {
            // Non-blocking preview enrichment; server-side hydration always serves live sites
        }
    }

    function createBlankQuestion(type = 'short_text') {
        const q = {
            id: genId('q'),
            type,
            label: '',
            helpText: '',
            imageUrl: '',
            caption: '',
            required: false,
            allowOther: false,
            optionSource: 'custom',
            minSelected: null,
            routeByAnswer: false,
            scaleMin: 1,
            scaleMax: 5,
            minLabel: '',
            maxLabel: '',
            options: type === 'radio' || type === 'checkbox' || type === 'dropdown'
                ? [{ value: '', label: 'Option 1', goToSectionId: '' }, { value: '', label: 'Option 2', goToSectionId: '' }]
                : [],
            condition: {
                enabled: false,
                sourceQuestionId: '',
                operator: 'equals',
                value: ''
            },
            conditionOpen: false
        };
        return q;
    }

    function getEarlierQuestions(sIdx, qIdx) {
        const earlier = [];
        for (let si = 0; si <= sIdx; si += 1) {
            const sec = state.builder.sections[si];
            if (!sec) continue;
            const maxQi = si === sIdx ? qIdx : sec.questions.length;
            for (let qi = 0; qi < maxQi; qi += 1) {
                const q = sec.questions[qi];
                if (!q || q.type === 'image_block') continue;
                earlier.push(q);
            }
        }
        return earlier;
    }

    function getChoicesForQuestion(q) {
        if (!q) return [];
        if (q.type === 'rating') {
            return ['1', '2', '3', '4', '5'].map((n) => ({ value: n, label: `${n} Star${n === '1' ? '' : 's'}` }));
        }
        if (q.type === 'scale') {
            const min = Number.isFinite(Number(q.scaleMin)) ? Number(q.scaleMin) : 1;
            const max = Number.isFinite(Number(q.scaleMax)) ? Number(q.scaleMax) : 5;
            const out = [];
            for (let n = min; n <= max; n += 1) out.push({ value: String(n), label: String(n) });
            return out;
        }
        if (q.type === 'radio' || q.type === 'checkbox' || q.type === 'dropdown') {
            if (q.optionSource === 'active_sites') {
                const liveOpts = state.activeSitesCache.length > 0
                    ? state.activeSitesCache.map((s) => ({ value: s.name, label: s.name }))
                    : (q.options || [])
                        .filter((o) => (o.label || o.value || '').trim())
                        .map((o) => ({
                            value: (o.value || o.label).trim(),
                            label: (o.label || o.value).trim()
                        }));
                if (q.allowOther && !liveOpts.some((o) => o.value.toLowerCase() === 'other')) {
                    liveOpts.push({ value: 'Other', label: 'Other' });
                }
                return liveOpts;
            }
            return (q.options || [])
                .filter((o) => (o.label || o.value || '').trim())
                .map((o) => ({
                    value: (o.value || o.label).trim(),
                    label: (o.label || o.value).trim()
                }));
        }
        return [];
    }

    function buildPayloadFromBuilder(opts = {}) {
        const hydrateDraftSites = Boolean(opts && opts.hydrateDraftSites);
        const b = state.builder;
        const sections = b.sections.map((sec, sIdx) => {
            const builtSec = {
                id: sec.id || `section_${sIdx + 1}`,
                title: (sec.title || '').trim() || `Section ${sIdx + 1}`,
                description: (sec.description || '').trim(),
                branch: sec.branch || null,
                questions: sec.questions.map((q, qIdx) => {
                    const built = {
                        id: q.id || `s${sIdx + 1}_q${qIdx + 1}`,
                        type: q.type || 'short_text',
                        label: (q.label || '').trim() || (q.type === 'image_block' ? 'Image' : ''),
                        required: q.type === 'image_block' ? false : Boolean(q.required)
                    };
                    if ((q.helpText || '').trim()) built.helpText = q.helpText.trim();
                    if ((q.imageUrl || '').trim()) built.imageUrl = q.imageUrl.trim();
                    if (q.type === 'image_block' && (q.caption || '').trim()) built.caption = q.caption.trim();
                    if (q.allowOther && (q.type === 'radio' || q.type === 'checkbox' || q.type === 'dropdown')) {
                        built.allowOther = true;
                    }
                    if (q.routeByAnswer && q.optionSource !== 'active_sites' && (q.type === 'radio' || q.type === 'dropdown')) {
                        built.routeByAnswer = true;
                    }
                    if (q.type === 'checkbox' && Number.isInteger(q.minSelected) && q.minSelected > 0) {
                        built.minSelected = q.minSelected;
                    }
                    if (q.type === 'radio' || q.type === 'checkbox' || q.type === 'dropdown') {
                        if (q.optionSource === 'active_sites') {
                            built.optionSource = 'active_sites';
                            if (hydrateDraftSites) {
                                const liveNames = state.activeSitesCache.length > 0
                                    ? state.activeSitesCache.map((s) => s.name)
                                    : (q.options || []).map((o) => String(o.label || o.value || '').trim()).filter(Boolean);
                                const previewOpts = [...liveNames];
                                if (q.allowOther && !previewOpts.some((x) => x.toLowerCase() === 'other')) {
                                    previewOpts.push('Other');
                                }
                                built.options = previewOpts;
                            } else {
                                built.options = [];
                            }
                        } else {
                            built.options = (q.options || [])
                                .map((opt) => {
                                    const label = String(opt.label || '').trim();
                                    const value = String(opt.value || '').trim() || label;
                                    if (!label && !value) return null;
                                    const goTo = q.routeByAnswer ? String(opt.goToSectionId || '').trim() : String(opt.nextSection || '').trim();
                                    if (goTo || value !== label) {
                                        const obj = { value, label: label || value };
                                        if (opt.nextSection && !q.routeByAnswer) obj.nextSection = opt.nextSection;
                                        if (goTo) obj.goToSectionId = goTo;
                                        return obj;
                                    }
                                    return label;
                                })
                                .filter(Boolean);
                        }
                    } else if (q.type === 'scale') {
                        built.scaleMin = Number.isFinite(Number(q.scaleMin)) ? Number(q.scaleMin) : 1;
                        built.scaleMax = Number.isFinite(Number(q.scaleMax)) ? Number(q.scaleMax) : 5;
                        if ((q.minLabel || '').trim()) built.minLabel = q.minLabel.trim();
                        if ((q.maxLabel || '').trim()) built.maxLabel = q.maxLabel.trim();
                    } else if (q.type === 'rating') {
                        built.ratingMax = 5;
                    }
                    if (q.type !== 'image_block' && q.condition && q.condition.enabled && q.condition.sourceQuestionId) {
                        built.condition = {
                            enabled: true,
                            sourceQuestionId: q.condition.sourceQuestionId,
                            operator: q.condition.operator || 'equals',
                            value: String(q.condition.value || '').trim()
                        };
                    }
                    return built;
                })
            };
            if (sec.afterSectionAction && sec.afterSectionAction !== 'next') {
                builtSec.afterSectionAction = sec.afterSectionAction;
                if (sec.afterSectionAction === 'goto' && sec.afterSectionTarget) {
                    builtSec.afterSectionTarget = sec.afterSectionTarget;
                }
            }
            return builtSec;
        });

        const schema = {
            version: 2,
            branchQuestionId: b.branchQuestionId || null,
            themeColor: safeThemeColor(b.themeColor),
            submitLabel: (b.submitLabel || '').trim() || 'Submit Response',
            oneResponsePerUser: Boolean(b.oneResponsePerUser),
            sections
        };
        if ((b.bannerImageUrl || '').trim()) schema.bannerImageUrl = b.bannerImageUrl.trim();
        if ((b.openAt || '').trim()) schema.openAt = b.openAt.trim();
        if ((b.closeAt || '').trim()) schema.closeAt = b.closeAt.trim();

        return {
            title: (b.title || '').trim(),
            slug: (b.slug || '').trim() || slugify(b.title),
            description: (b.description || '').trim(),
            confirmation_message: (b.confirmation_message || '').trim() || 'Thank you! Your response has been recorded.',
            status: b.status || 'active',
            allow_public: Boolean(b.allow_public),
            schema
        };
    }

    function syncBuilderFromDom() {
        const dialog = document.getElementById('fogFormBuilderDialog');
        if (!dialog) return;
        const val = (sel) => {
            const el = dialog.querySelector(sel);
            return el ? el.value : undefined;
        };
        const checked = (sel) => {
            const el = dialog.querySelector(sel);
            return el ? Boolean(el.checked) : undefined;
        };

        const titleV = val('[data-fb-field="title"]');
        if (titleV !== undefined) {
            state.builder.title = titleV;
            if (state.builder.mode === 'create' && !state.builder.slugManuallyEdited) {
                state.builder.slug = slugify(titleV);
            }
        }
        const descV = val('[data-fb-field="description"]');
        if (descV !== undefined) state.builder.description = descV;

        const slugV = val('[data-fb-field="slug"]');
        if (slugV !== undefined) state.builder.slug = slugV;

        const statusV = val('[data-fb-field="status"]');
        if (statusV !== undefined) state.builder.status = statusV;

        const pubC = checked('[data-fb-field="allow_public"]');
        if (pubC !== undefined) state.builder.allow_public = pubC;

        const oneRespC = checked('[data-fb-field="oneResponsePerUser"]');
        if (oneRespC !== undefined) state.builder.oneResponsePerUser = oneRespC;

        const openAtV = val('[data-fb-field="openAt"]');
        if (openAtV !== undefined) state.builder.openAt = openAtV;

        const closeAtV = val('[data-fb-field="closeAt"]');
        if (closeAtV !== undefined) state.builder.closeAt = closeAtV;

        const bannerV = val('[data-fb-field="bannerImageUrl"]');
        if (bannerV !== undefined) state.builder.bannerImageUrl = bannerV;

        const submitV = val('[data-fb-field="submitLabel"]');
        if (submitV !== undefined) state.builder.submitLabel = submitV;

        const confirmV = val('[data-fb-field="confirmation_message"]');
        if (confirmV !== undefined) state.builder.confirmation_message = confirmV;

        state.builder.sections.forEach((sec, sIdx) => {
            const st = val(`[data-fb-sec="${sIdx}"][data-fb-prop="title"]`);
            if (st !== undefined) sec.title = st;
            const sd = val(`[data-fb-sec="${sIdx}"][data-fb-prop="description"]`);
            if (sd !== undefined) sec.description = sd;
            const sa = val(`[data-fb-sec="${sIdx}"][data-fb-prop="afterSectionAction"]`);
            if (sa !== undefined) sec.afterSectionAction = sa;
            const sat = val(`[data-fb-sec="${sIdx}"][data-fb-prop="afterSectionTarget"]`);
            if (sat !== undefined) sec.afterSectionTarget = sat;

            sec.questions.forEach((q, qIdx) => {
                const key = `${sIdx}:${qIdx}`;
                const ql = val(`[data-fb-q="${key}"][data-fb-prop="label"]`);
                if (ql !== undefined) q.label = ql;
                const qt = val(`[data-fb-q="${key}"][data-fb-prop="type"]`);
                if (qt !== undefined) q.type = qt;
                const qh = val(`[data-fb-q="${key}"][data-fb-prop="helpText"]`);
                if (qh !== undefined) q.helpText = qh;
                const qi = val(`[data-fb-q="${key}"][data-fb-prop="imageUrl"]`);
                if (qi !== undefined) q.imageUrl = qi;
                const qc = val(`[data-fb-q="${key}"][data-fb-prop="caption"]`);
                if (qc !== undefined) q.caption = qc;
                const qreq = checked(`[data-fb-q="${key}"][data-fb-prop="required"]`);
                if (qreq !== undefined) q.required = qreq;
                const qoth = checked(`[data-fb-q="${key}"][data-fb-prop="allowOther"]`);
                if (qoth !== undefined) q.allowOther = qoth;
                const qOptSrc = val(`[data-fb-q="${key}"][data-fb-prop="optionSource"]`);
                if (qOptSrc !== undefined) {
                    q.optionSource = qOptSrc === 'active_sites' ? 'active_sites' : 'custom';
                }
                const qrt = checked(`[data-fb-q="${key}"][data-fb-prop="routeByAnswer"]`);
                if (qrt !== undefined) q.routeByAnswer = qrt;

                const sMin = val(`[data-fb-q="${key}"][data-fb-prop="scaleMin"]`);
                if (sMin !== undefined) q.scaleMin = Number(sMin);
                const sMax = val(`[data-fb-q="${key}"][data-fb-prop="scaleMax"]`);
                if (sMax !== undefined) q.scaleMax = Number(sMax);
                const minL = val(`[data-fb-q="${key}"][data-fb-prop="minLabel"]`);
                if (minL !== undefined) q.minLabel = minL;
                const maxL = val(`[data-fb-q="${key}"][data-fb-prop="maxLabel"]`);
                if (maxL !== undefined) q.maxLabel = maxL;

                if (Array.isArray(q.options)) {
                    q.options.forEach((opt, oIdx) => {
                        const ol = val(`[data-fb-opt="${key}:${oIdx}"][data-fb-prop="label"]`);
                        if (ol !== undefined) {
                            if (!opt.value || opt.value === opt.label) opt.value = ol;
                            opt.label = ol;
                        }
                        const og = val(`[data-fb-opt="${key}:${oIdx}"][data-fb-prop="goToSectionId"]`);
                        if (og !== undefined) opt.goToSectionId = og;
                    });
                }

                const cEn = checked(`[data-fb-q="${key}"][data-fb-prop="condEnabled"]`);
                if (cEn !== undefined) {
                    q.condition = q.condition || { enabled: false, sourceQuestionId: '', operator: 'equals', value: '' };
                    q.condition.enabled = cEn;
                }
                const cSrc = val(`[data-fb-q="${key}"][data-fb-prop="condSource"]`);
                if (cSrc !== undefined) {
                    q.condition = q.condition || { enabled: false, sourceQuestionId: '', operator: 'equals', value: '' };
                    q.condition.sourceQuestionId = cSrc;
                }
                const cOp = val(`[data-fb-q="${key}"][data-fb-prop="condOp"]`);
                if (cOp !== undefined) {
                    q.condition = q.condition || { enabled: false, sourceQuestionId: '', operator: 'equals', value: '' };
                    q.condition.operator = cOp;
                }
                const cVal = val(`[data-fb-q="${key}"][data-fb-prop="condVal"]`);
                if (cVal !== undefined) {
                    q.condition = q.condition || { enabled: false, sourceQuestionId: '', operator: 'equals', value: '' };
                    q.condition.value = cVal;
                }
            });
        });
    }

    function ensureBuilderModal() {
        let overlay = document.getElementById('fogFormBuilderModal');
        if (overlay) return overlay;

        overlay = document.createElement('div');
        overlay.id = 'fogFormBuilderModal';
        overlay.className = 'fog-studio-modal';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.innerHTML = `<div class="fog-studio-dialog" id="fogFormBuilderDialog"></div>`;

        overlay.addEventListener('input', (evt) => {
            if (evt.target.matches('[data-fb-field="slug"]')) {
                state.builder.slugManuallyEdited = true;
                const previewEl = overlay.querySelector('[data-fb-slug-preview]');
                if (previewEl) {
                    const clean = slugify(evt.target.value) || 'your-form-slug';
                    previewEl.textContent = `${window.location.origin}/form/${clean}`;
                }
            } else if (evt.target.matches('[data-fb-field="title"]') && state.builder.mode === 'create' && !state.builder.slugManuallyEdited) {
                state.builder.slug = slugify(evt.target.value);
            }
        });

        overlay.addEventListener('change', async (evt) => {
            // File upload inputs (banner or per-question or image_block)
            if (evt.target.matches('[data-fb-upload-target]')) {
                const file = evt.target.files && evt.target.files[0];
                if (!file) return;
                syncBuilderFromDom();
                const target = evt.target.getAttribute('data-fb-upload-target');
                try {
                    showToast('Uploading image…');
                    const url = await uploadImageFile(file);
                    if (target === 'banner') {
                        state.builder.bannerImageUrl = url;
                    } else if (target && target.startsWith('q:')) {
                        const [, sIdxStr, qIdxStr] = target.split(':');
                        const q = state.builder.sections[Number(sIdxStr)] && state.builder.sections[Number(sIdxStr)].questions[Number(qIdxStr)];
                        if (q) q.imageUrl = url;
                    }
                    showToast('Image uploaded!');
                    renderBuilderModal();
                } catch (err) {
                    showToast(err.message || 'Image upload failed.', true);
                }
                return;
            }

            // Reactive structural selects/toggles that alter visible builder controls
            if (evt.target.matches('[data-fb-rerender="1"]')) {
                syncBuilderFromDom();
                // Ensure choice questions always have at least 2 starter options when switched to radio/checkbox/dropdown
                state.builder.sections.forEach((sec, sIdx) => {
                    sec.questions.forEach((q, qIdx) => {
                        if ((q.type === 'radio' || q.type === 'checkbox' || q.type === 'dropdown') && (!q.options || q.options.length === 0)) {
                            q.options = [
                                { value: 'Option 1', label: 'Option 1', goToSectionId: '' },
                                { value: 'Option 2', label: 'Option 2', goToSectionId: '' }
                            ];
                        }
                        if (q.condition && q.condition.enabled) {
                            q.conditionOpen = true;
                            if (!q.condition.sourceQuestionId) {
                                const earlier = getEarlierQuestions(sIdx, qIdx);
                                if (earlier.length > 0) q.condition.sourceQuestionId = earlier[0].id;
                            }
                        }
                    });
                });
                renderBuilderModal();
            }
        });

        overlay.addEventListener('click', async (evt) => {
            if (evt.target === overlay) {
                overlay.classList.remove('active');
                return;
            }
            const btn = evt.target.closest('[data-fog-builder-action]');
            if (!btn) return;
            const action = btn.getAttribute('data-fog-builder-action');
            if (action === 'close') {
                overlay.classList.remove('active');
                return;
            }

            syncBuilderFromDom();

            if (action === 'switch-tab') {
                const tab = btn.getAttribute('data-tab');
                if (tab) {
                    state.builder.activeTab = tab;
                    renderBuilderModal(true);
                }
            } else if (action === 'pick-swatch') {
                const hex = btn.getAttribute('data-hex');
                state.builder.themeColor = safeThemeColor(hex);
                renderBuilderModal();
            } else if (action === 'remove-banner') {
                state.builder.bannerImageUrl = '';
                renderBuilderModal();
            } else if (action === 'remove-q-image') {
                const sIdx = Number(btn.getAttribute('data-sec-idx'));
                const qIdx = Number(btn.getAttribute('data-q-idx'));
                const q = state.builder.sections[sIdx] && state.builder.sections[sIdx].questions[qIdx];
                if (q) {
                    q.imageUrl = '';
                    renderBuilderModal();
                }
            } else if (action === 'add-section') {
                const idx = state.builder.sections.length + 1;
                state.builder.sections.push({
                    id: genId('sec'),
                    title: `Section ${idx}`,
                    description: '',
                    branch: '',
                    afterSectionAction: 'next',
                    afterSectionTarget: '',
                    questions: [createBlankQuestion('short_text')]
                });
                renderBuilderModal();
            } else if (action === 'move-section') {
                const sIdx = Number(btn.getAttribute('data-sec-idx'));
                const dir = Number(btn.getAttribute('data-dir'));
                const targetIdx = sIdx + dir;
                if (targetIdx >= 0 && targetIdx < state.builder.sections.length) {
                    const [moved] = state.builder.sections.splice(sIdx, 1);
                    state.builder.sections.splice(targetIdx, 0, moved);
                    renderBuilderModal();
                }
            } else if (action === 'remove-section') {
                const sIdx = Number(btn.getAttribute('data-sec-idx'));
                if (state.builder.sections.length > 1) {
                    state.builder.sections.splice(sIdx, 1);
                    renderBuilderModal();
                }
            } else if (action === 'add-question') {
                const sIdx = Number(btn.getAttribute('data-sec-idx'));
                const sec = state.builder.sections[sIdx];
                if (sec) {
                    sec.questions.push(createBlankQuestion('short_text'));
                    renderBuilderModal();
                }
            } else if (action === 'move-question') {
                const sIdx = Number(btn.getAttribute('data-sec-idx'));
                const qIdx = Number(btn.getAttribute('data-q-idx'));
                const dir = Number(btn.getAttribute('data-dir'));
                const sec = state.builder.sections[sIdx];
                const targetIdx = qIdx + dir;
                if (sec && targetIdx >= 0 && targetIdx < sec.questions.length) {
                    const [moved] = sec.questions.splice(qIdx, 1);
                    sec.questions.splice(targetIdx, 0, moved);
                    renderBuilderModal();
                }
            } else if (action === 'duplicate-question') {
                const sIdx = Number(btn.getAttribute('data-sec-idx'));
                const qIdx = Number(btn.getAttribute('data-q-idx'));
                const sec = state.builder.sections[sIdx];
                if (sec && sec.questions[qIdx]) {
                    const clone = JSON.parse(JSON.stringify(sec.questions[qIdx]));
                    clone.id = genId('q');
                    clone.label = clone.label ? `${clone.label} (Copy)` : '';
                    sec.questions.splice(qIdx + 1, 0, clone);
                    renderBuilderModal();
                }
            } else if (action === 'remove-question') {
                const sIdx = Number(btn.getAttribute('data-sec-idx'));
                const qIdx = Number(btn.getAttribute('data-q-idx'));
                const sec = state.builder.sections[sIdx];
                if (sec && sec.questions.length > 0) {
                    sec.questions.splice(qIdx, 1);
                    renderBuilderModal();
                }
            } else if (action === 'add-option') {
                const sIdx = Number(btn.getAttribute('data-sec-idx'));
                const qIdx = Number(btn.getAttribute('data-q-idx'));
                const q = state.builder.sections[sIdx] && state.builder.sections[sIdx].questions[qIdx];
                if (q) {
                    q.options = q.options || [];
                    const n = q.options.length + 1;
                    q.options.push({ value: `Option ${n}`, label: `Option ${n}`, goToSectionId: '' });
                    renderBuilderModal();
                }
            } else if (action === 'remove-option') {
                const sIdx = Number(btn.getAttribute('data-sec-idx'));
                const qIdx = Number(btn.getAttribute('data-q-idx'));
                const oIdx = Number(btn.getAttribute('data-opt-idx'));
                const q = state.builder.sections[sIdx] && state.builder.sections[sIdx].questions[qIdx];
                if (q && Array.isArray(q.options) && q.options.length > 1) {
                    q.options.splice(oIdx, 1);
                    renderBuilderModal();
                }
            } else if (action === 'toggle-cond-panel') {
                const sIdx = Number(btn.getAttribute('data-sec-idx'));
                const qIdx = Number(btn.getAttribute('data-q-idx'));
                const q = state.builder.sections[sIdx] && state.builder.sections[sIdx].questions[qIdx];
                if (q) {
                    q.conditionOpen = !q.conditionOpen;
                    renderBuilderModal();
                }
            } else if (action === 'preview-draft') {
                const payload = buildPayloadFromBuilder({ hydrateDraftSites: true });
                if (!payload.title) payload.title = 'Untitled FOG Form';
                openDraftPreview(payload);
            } else if (action === 'save') {
                await saveBuilderForm(btn);
            }
        });

        document.body.appendChild(overlay);
        return overlay;
    }

    function openBuilderModal(existingForm = null) {
        const overlay = ensureBuilderModal();
        if (existingForm) {
            const schema = existingForm.schema || { version: 2, sections: [] };
            state.builder = {
                mode: 'edit',
                activeTab: 'build',
                formId: existingForm.id,
                slugManuallyEdited: true,
                title: existingForm.title || '',
                slug: existingForm.slug || '',
                description: existingForm.description || '',
                confirmation_message: existingForm.confirmation_message || '',
                status: existingForm.status || 'active',
                allow_public: existingForm.allow_public !== false,
                themeColor: safeThemeColor(schema.themeColor),
                bannerImageUrl: schema.bannerImageUrl || '',
                submitLabel: schema.submitLabel || 'Submit Response',
                oneResponsePerUser: Boolean(schema.oneResponsePerUser),
                openAt: schema.openAt || '',
                closeAt: schema.closeAt || '',
                branchQuestionId: schema.branchQuestionId || '',
                sections: (schema.sections || []).map((sec) => ({
                    id: sec.id || genId('sec'),
                    title: sec.title || '',
                    description: sec.description || '',
                    branch: sec.branch || '',
                    afterSectionAction: sec.afterSectionAction || 'next',
                    afterSectionTarget: sec.afterSectionTarget || '',
                    questions: (sec.questions || []).map((q) => {
                        const opts = (q.options || []).map(normalizeOption);
                        const hasOptionRouting = Boolean(q.routeByAnswer || opts.some((o) => o.goToSectionId || o.nextSection));
                        return {
                            id: q.id || genId('q'),
                            type: q.type || 'short_text',
                            label: q.label || '',
                            helpText: q.helpText || '',
                            imageUrl: q.imageUrl || '',
                            caption: q.caption || '',
                            required: Boolean(q.required),
                            allowOther: Boolean(q.allowOther),
                            optionSource: q.optionSource === 'active_sites' ? 'active_sites' : 'custom',
                            minSelected: q.minSelected || null,
                            routeByAnswer: hasOptionRouting,
                            scaleMin: Number.isFinite(Number(q.scaleMin)) ? Number(q.scaleMin) : 1,
                            scaleMax: Number.isFinite(Number(q.scaleMax)) ? Number(q.scaleMax) : 5,
                            minLabel: q.minLabel || '',
                            maxLabel: q.maxLabel || '',
                            options: opts,
                            condition: q.condition && q.condition.enabled
                                ? { ...q.condition, enabled: true }
                                : { enabled: false, sourceQuestionId: '', operator: 'equals', value: '' },
                            conditionOpen: Boolean(q.condition && q.condition.enabled)
                        };
                    })
                }))
            };
        } else {
            state.builder = {
                mode: 'create',
                activeTab: 'build',
                formId: null,
                slugManuallyEdited: false,
                title: '',
                slug: '',
                description: '',
                confirmation_message: 'Thank you! We received your response.',
                status: 'active',
                allow_public: true,
                themeColor: '#EA580C',
                bannerImageUrl: '',
                submitLabel: 'Submit Response',
                oneResponsePerUser: false,
                openAt: '',
                closeAt: '',
                branchQuestionId: '',
                sections: [{
                    id: 'section_1',
                    title: 'Section 1: Details',
                    description: '',
                    branch: '',
                    afterSectionAction: 'next',
                    afterSectionTarget: '',
                    questions: [{
                        ...createBlankQuestion('short_text'),
                        id: 'full_name',
                        label: 'Full Name',
                        required: true
                    }]
                }]
            };
        }
        renderBuilderModal(true);
        overlay.classList.add('active');
        void loadActiveSitesForBuilder();
    }

    function renderBuilderQuestionCard(q, sIdx, qIdx, sec) {
        const key = `${sIdx}:${qIdx}`;
        const allSections = state.builder.sections;
        const isChoice = q.type === 'radio' || q.type === 'checkbox' || q.type === 'dropdown';
        const supportsRouting = q.type === 'radio' || q.type === 'dropdown';
        const isScale = q.type === 'scale';
        const isImageBlock = q.type === 'image_block';
        const qImgUrl = safeMediaUrl(q.imageUrl);

        let typeSpecificHtml = '';
        if (isChoice) {
            const isDynamicSites = q.optionSource === 'active_sites';
            const optionSourceHtml = `
                <div class="fog-field-group">
                    <label class="fog-field-label">Option Source</label>
                    <select class="fog-select" data-fb-q="${key}" data-fb-prop="optionSource" data-fb-rerender="1">
                        <option value="custom" ${!isDynamicSites ? 'selected' : ''}>Custom Options</option>
                        <option value="active_sites" ${isDynamicSites ? 'selected' : ''}>📍 Dynamic: Active FOG Sites</option>
                    </select>
                </div>
            `;

            if (isDynamicSites) {
                const previewSites = state.activeSitesCache.length > 0
                    ? state.activeSitesCache.map((s) => s.area ? `${s.name} (${s.area})` : s.name)
                    : (q.options || []).map((o) => String(o.label || o.value || '').trim()).filter((x) => x && x.toLowerCase() !== 'other');
                const previewPillsHtml = previewSites.length > 0
                    ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">${previewSites.map((name) => `<span style="display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;background:#ECFEFF;border:1px solid #A5F3FC;color:#0F766E;font-size:0.76rem;font-weight:700;">${escapeHtml(name)}</span>`).join('')}</div>`
                    : '';

                typeSpecificHtml = `
                    ${optionSourceHtml}
                    <div class="fog-field-group">
                        <div class="fog-dynamic-sites-note" data-fb-dynamic-sites-preview="${key}" style="padding:10px 12px;border-radius:10px;background:#F0FDFA;border:1px solid #99F6E4;">
                            <div style="font-size:0.84rem;font-weight:800;color:#0F766E;">📍 Dynamic: Active FOG Sites</div>
                            <div style="font-size:0.79rem;color:#334155;margin-top:2px;line-height:1.45;">Automatically pulls all active venues from the Sites Registry.</div>
                            ${previewPillsHtml}
                        </div>
                        <label class="fog-switch-inline" style="margin-top:6px;">
                            <input type="checkbox" data-fb-q="${key}" data-fb-prop="allowOther" ${q.allowOther ? 'checked' : ''}>
                            <span>Include "Other" option</span>
                        </label>
                    </div>
                `;
            } else {
                const bulletIcon = q.type === 'checkbox' ? '☐' : (q.type === 'dropdown' ? '▾' : '○');
                const optsHtml = (q.options || []).map((opt, oIdx) => {
                    const routeHtml = supportsRouting && q.routeByAnswer
                        ? `<div class="fog-opt-route-row">
                               <span>↳ Then go to:</span>
                               <select class="fog-select" data-fb-opt="${key}:${oIdx}" data-fb-prop="goToSectionId">
                                   <option value="" ${!opt.goToSectionId ? 'selected' : ''}>Continue to next section</option>
                                   ${allSections.map((targetSec, tIdx) => `
                                       <option value="${escapeHtml(targetSec.id)}" ${opt.goToSectionId === targetSec.id ? 'selected' : ''}>Section ${tIdx + 1}: ${escapeHtml(targetSec.title || `Section ${tIdx + 1}`)}</option>
                                   `).join('')}
                                   <option value="__submit__" ${opt.goToSectionId === '__submit__' ? 'selected' : ''}>Submit form immediately</option>
                               </select>
                           </div>`
                        : '';
                    return `
                        <div class="fog-opt-row">
                            <div class="fog-opt-row-main">
                                <span class="fog-opt-bullet">${bulletIcon}</span>
                                <input type="text" class="fog-input" data-fb-opt="${key}:${oIdx}" data-fb-prop="label" value="${escapeHtml(opt.label || '')}" placeholder="Option ${oIdx + 1}">
                                ${(q.options || []).length > 1
                                    ? `<button type="button" class="fog-icon-btn danger" data-fog-builder-action="remove-option" data-sec-idx="${sIdx}" data-q-idx="${qIdx}" data-opt-idx="${oIdx}" aria-label="Remove option">✕</button>`
                                    : ''}
                            </div>
                            ${routeHtml}
                        </div>
                    `;
                }).join('');

                typeSpecificHtml = `
                    ${optionSourceHtml}
                    <div class="fog-field-group">
                        <span class="fog-field-label">Choices</span>
                        <div class="fog-opt-list">${optsHtml}</div>
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:4px;">
                            <button type="button" class="btn btn-outline btn-sm" data-fog-builder-action="add-option" data-sec-idx="${sIdx}" data-q-idx="${qIdx}">+ Add Option</button>
                            <label class="fog-switch-inline">
                                <input type="checkbox" data-fb-q="${key}" data-fb-prop="allowOther" ${q.allowOther ? 'checked' : ''}>
                                <span>Include "Other" option</span>
                            </label>
                        </div>
                        ${supportsRouting && allSections.length > 1 ? `
                            <label class="fog-switch-inline" style="margin-top:2px;">
                                <input type="checkbox" data-fb-q="${key}" data-fb-prop="routeByAnswer" data-fb-rerender="1" ${q.routeByAnswer ? 'checked' : ''}>
                                <span>🔀 Go to section based on answer</span>
                            </label>
                        ` : ''}
                    </div>
                `;
            }
        } else if (isScale) {
            typeSpecificHtml = `
                <div class="fog-scale-config-grid">
                    <div class="fog-field-group">
                        <label class="fog-field-label">Minimum</label>
                        <select class="fog-select" data-fb-q="${key}" data-fb-prop="scaleMin">
                            <option value="0" ${Number(q.scaleMin) === 0 ? 'selected' : ''}>0</option>
                            <option value="1" ${Number(q.scaleMin) !== 0 ? 'selected' : ''}>1</option>
                        </select>
                    </div>
                    <div class="fog-field-group">
                        <label class="fog-field-label">Maximum</label>
                        <select class="fog-select" data-fb-q="${key}" data-fb-prop="scaleMax">
                            ${[3, 4, 5, 6, 7, 8, 9, 10].map((n) => `
                                <option value="${n}" ${Number(q.scaleMax || 5) === n ? 'selected' : ''}>${n}</option>
                            `).join('')}
                        </select>
                    </div>
                    <div class="fog-field-group">
                        <label class="fog-field-label">Low Label (optional)</label>
                        <input type="text" class="fog-input" data-fb-q="${key}" data-fb-prop="minLabel" value="${escapeHtml(q.minLabel || '')}" placeholder="e.g. Strongly Disagree">
                    </div>
                    <div class="fog-field-group">
                        <label class="fog-field-label">High Label (optional)</label>
                        <input type="text" class="fog-input" data-fb-q="${key}" data-fb-prop="maxLabel" value="${escapeHtml(q.maxLabel || '')}" placeholder="e.g. Strongly Agree">
                    </div>
                </div>
            `;
        } else if (isImageBlock) {
            typeSpecificHtml = `
                <div class="fog-upload-box">
                    <div class="fog-upload-actions">
                        <label class="fog-upload-file-label">
                            📷 Upload Image
                            <input type="file" class="fog-upload-file-input" accept="image/png,image/jpeg,image/webp,image/gif" data-fb-upload-target="q:${sIdx}:${qIdx}">
                        </label>
                        ${qImgUrl ? `<button type="button" class="fog-icon-btn danger" data-fog-builder-action="remove-q-image" data-sec-idx="${sIdx}" data-q-idx="${qIdx}">Remove Image</button>` : ''}
                    </div>
                    <input type="url" class="fog-input" data-fb-q="${key}" data-fb-prop="imageUrl" value="${escapeHtml(q.imageUrl || '')}" placeholder="Or paste an image URL (https://...)">
                    ${qImgUrl ? `<div class="fog-thumb-preview question"><img src="${escapeHtml(qImgUrl)}" alt="Preview"></div>` : ''}
                    <div class="fog-field-group">
                        <label class="fog-field-label">Caption (optional)</label>
                        <input type="text" class="fog-input" data-fb-q="${key}" data-fb-prop="caption" value="${escapeHtml(q.caption || '')}" placeholder="Describe this image...">
                    </div>
                </div>
            `;
        }

        // Question-attached image uploader (for non-image_block questions)
        const attachImgHtml = !isImageBlock ? `
            <div class="fog-upload-actions">
                <label class="fog-upload-file-label">
                    📷 ${qImgUrl ? 'Change Image' : 'Add Image'}
                    <input type="file" class="fog-upload-file-input" accept="image/png,image/jpeg,image/webp,image/gif" data-fb-upload-target="q:${sIdx}:${qIdx}">
                </label>
                ${qImgUrl ? `<button type="button" class="fog-icon-btn danger" data-fog-builder-action="remove-q-image" data-sec-idx="${sIdx}" data-q-idx="${qIdx}">✕ Remove Image</button>` : ''}
            </div>
            ${qImgUrl ? `<div class="fog-thumb-preview question"><img src="${escapeHtml(qImgUrl)}" alt="Question image"></div>` : ''}
        ` : '';

        // Gravity Forms–style Conditional Display accordion
        const earlierQuestions = !isImageBlock ? getEarlierQuestions(sIdx, qIdx) : [];
        let condHtml = '';
        if (earlierQuestions.length > 0) {
            const cond = q.condition || { enabled: false, sourceQuestionId: '', operator: 'equals', value: '' };
            const srcQ = earlierQuestions.find((eq) => eq.id === cond.sourceQuestionId) || earlierQuestions[0];
            const srcChoices = getChoicesForQuestion(srcQ);
            const showValInput = cond.operator !== 'is_answered';

            const valControlHtml = showValInput
                ? (srcChoices.length > 0 && (cond.operator === 'equals' || cond.operator === 'not_equals')
                    ? `<select class="fog-select" data-fb-q="${key}" data-fb-prop="condVal">
                           <option value="">Choose an answer…</option>
                           ${srcChoices.map((ch) => `<option value="${escapeHtml(ch.value)}" ${cond.value === ch.value ? 'selected' : ''}>${escapeHtml(ch.label)}</option>`).join('')}
                       </select>`
                    : `<input type="text" class="fog-input" data-fb-q="${key}" data-fb-prop="condVal" value="${escapeHtml(cond.value || '')}" placeholder="Enter expected answer...">`)
                : '';

            condHtml = `
                <div class="fog-cond-box">
                    <div class="fog-cond-header" data-fog-builder-action="toggle-cond-panel" data-sec-idx="${sIdx}" data-q-idx="${qIdx}">
                        <span>⚡ Conditional Display ${cond.enabled ? '(Active)' : ''}</span>
                        <span>${q.conditionOpen ? '▾' : '▸'}</span>
                    </div>
                    ${q.conditionOpen ? `
                        <div class="fog-cond-body">
                            <label class="fog-switch-inline">
                                <input type="checkbox" data-fb-q="${key}" data-fb-prop="condEnabled" data-fb-rerender="1" ${cond.enabled ? 'checked' : ''}>
                                <span>Show this question only if a previous answer matches</span>
                            </label>
                            ${cond.enabled ? `
                                <div class="fog-field-group">
                                    <label class="fog-field-label">When this earlier question</label>
                                    <select class="fog-select" data-fb-q="${key}" data-fb-prop="condSource" data-fb-rerender="1">
                                        <option value="">Select a question…</option>
                                        ${earlierQuestions.map((eq) => `
                                            <option value="${escapeHtml(eq.id)}" ${cond.sourceQuestionId === eq.id ? 'selected' : ''}>${escapeHtml(eq.label || 'Untitled Question')}</option>
                                        `).join('')}
                                    </select>
                                </div>
                                <div class="fog-field-group">
                                    <label class="fog-field-label">Condition</label>
                                    <select class="fog-select" data-fb-q="${key}" data-fb-prop="condOp" data-fb-rerender="1">
                                        ${CONDITION_OPERATORS.map((op) => `
                                            <option value="${escapeHtml(op.value)}" ${cond.operator === op.value ? 'selected' : ''}>${escapeHtml(op.label)}</option>
                                        `).join('')}
                                    </select>
                                </div>
                                ${showValInput ? `
                                    <div class="fog-field-group">
                                        <label class="fog-field-label">Answer</label>
                                        ${valControlHtml}
                                    </div>
                                ` : ''}
                            ` : ''}
                        </div>
                    ` : ''}
                </div>
            `;
        }

        return `
            <div class="fog-q-card">
                <div class="fog-q-card-header">
                    <span>${isImageBlock ? 'Image Block' : `Question ${qIdx + 1}`}</span>
                    <span>${escapeHtml((FIELD_TYPES.find((ft) => ft.value === q.type) || FIELD_TYPES[0]).label)}</span>
                </div>
                <div class="fog-field-group">
                    <input type="text" class="fog-input" data-fb-q="${key}" data-fb-prop="label" value="${escapeHtml(q.label || '')}" placeholder="${isImageBlock ? 'Image title (optional)' : 'Type your question here...'}">
                </div>
                <div class="fog-field-group">
                    <select class="fog-select" data-fb-q="${key}" data-fb-prop="type" data-fb-rerender="1">
                        ${FIELD_TYPES.map((ft) => `
                            <option value="${escapeHtml(ft.value)}" ${q.type === ft.value ? 'selected' : ''}>${escapeHtml(ft.label)}</option>
                        `).join('')}
                    </select>
                </div>
                ${!isImageBlock ? `
                    <div class="fog-field-group">
                        <input type="text" class="fog-input" data-fb-q="${key}" data-fb-prop="helpText" value="${escapeHtml(q.helpText || '')}" placeholder="Helper text / instructions (optional)">
                    </div>
                ` : ''}
                ${attachImgHtml}
                ${typeSpecificHtml}
                ${condHtml}
                <div class="fog-q-footer">
                    ${!isImageBlock ? `
                        <label class="fog-switch-inline">
                            <input type="checkbox" data-fb-q="${key}" data-fb-prop="required" ${q.required ? 'checked' : ''}>
                            <span>Required</span>
                        </label>
                    ` : '<span></span>'}
                    <div class="fog-q-footer-tools">
                        <button type="button" class="fog-icon-btn" data-fog-builder-action="move-question" data-sec-idx="${sIdx}" data-q-idx="${qIdx}" data-dir="-1" ${qIdx === 0 ? 'disabled' : ''} aria-label="Move question up">↑</button>
                        <button type="button" class="fog-icon-btn" data-fog-builder-action="move-question" data-sec-idx="${sIdx}" data-q-idx="${qIdx}" data-dir="1" ${qIdx >= sec.questions.length - 1 ? 'disabled' : ''} aria-label="Move question down">↓</button>
                        <button type="button" class="fog-icon-btn" data-fog-builder-action="duplicate-question" data-sec-idx="${sIdx}" data-q-idx="${qIdx}" aria-label="Duplicate question">⧉</button>
                        <button type="button" class="fog-icon-btn danger" data-fog-builder-action="remove-question" data-sec-idx="${sIdx}" data-q-idx="${qIdx}" aria-label="Delete question">🗑</button>
                    </div>
                </div>
            </div>
        `;
    }

    function renderBuilderTabContent() {
        const b = state.builder;
        const accent = safeThemeColor(b.themeColor);

        if (b.activeTab === 'theme') {
            const bannerUrl = safeMediaUrl(b.bannerImageUrl);
            return `
                <div class="fog-studio-panel">
                    <div class="fog-field-group">
                        <span class="fog-field-label">Header Banner Image</span>
                        <span class="fog-field-hint">Recommended wide banner (16:5 ratio, PNG/JPG/WebP/GIF up to 5 MB).</span>
                        <div class="fog-upload-box">
                            <div class="fog-upload-actions">
                                <label class="fog-upload-file-label">
                                    📷 Upload Banner Image
                                    <input type="file" class="fog-upload-file-input" accept="image/png,image/jpeg,image/webp,image/gif" data-fb-upload-target="banner">
                                </label>
                                ${bannerUrl ? '<button type="button" class="fog-icon-btn danger" data-fog-builder-action="remove-banner">✕ Remove Banner</button>' : ''}
                            </div>
                            <input type="url" class="fog-input" data-fb-field="bannerImageUrl" value="${escapeHtml(b.bannerImageUrl || '')}" placeholder="Or paste banner image URL (https://...)">
                            ${bannerUrl ? `<div class="fog-thumb-preview banner"><img src="${escapeHtml(bannerUrl)}" alt="Banner preview"></div>` : ''}
                        </div>
                    </div>
                </div>

                <div class="fog-studio-panel">
                    <div class="fog-field-group">
                        <span class="fog-field-label">Theme Accent Color</span>
                        <div class="fog-swatch-row">
                            ${THEME_SWATCHES.map((sw) => `
                                <button type="button" class="fog-swatch-btn ${accent === sw.hex ? 'active' : ''}" style="background:${sw.hex};" data-fog-builder-action="pick-swatch" data-hex="${sw.hex}" aria-label="${escapeHtml(sw.name)}" title="${escapeHtml(sw.name)}">${accent === sw.hex ? '✓' : ''}</button>
                            `).join('')}
                        </div>
                    </div>

                    <div class="fog-field-group">
                        <label class="fog-field-label">Submit Button Text</label>
                        <input type="text" class="fog-input" data-fb-field="submitLabel" value="${escapeHtml(b.submitLabel || 'Submit Response')}" placeholder="Submit Response">
                    </div>

                    <div class="fog-field-group">
                        <label class="fog-field-label">Confirmation Message</label>
                        <textarea class="fog-textarea" rows="3" data-fb-field="confirmation_message" placeholder="Message shown after someone submits...">${escapeHtml(b.confirmation_message || '')}</textarea>
                    </div>
                </div>
            `;
        }

        if (b.activeTab === 'settings') {
            const previewSlug = slugify(b.slug || b.title) || 'your-form-slug';
            return `
                <div class="fog-studio-panel">
                    <div class="fog-field-group">
                        <label class="fog-field-label">Form Status</label>
                        <select class="fog-select" data-fb-field="status">
                            <option value="active" ${b.status === 'active' ? 'selected' : ''}>Active — Accepting Responses</option>
                            <option value="draft" ${b.status === 'draft' ? 'selected' : ''}>Draft — Hidden from Public</option>
                            <option value="closed" ${b.status === 'closed' ? 'selected' : ''}>Closed — No Longer Accepting</option>
                        </select>
                    </div>

                    <label class="fog-switch-row">
                        <div>
                            <div class="fog-field-label">Allow Public Submissions</div>
                            <div class="fog-field-hint">Anyone with the link can submit without signing in.</div>
                        </div>
                        <input type="checkbox" data-fb-field="allow_public" ${b.allow_public ? 'checked' : ''}>
                    </label>

                    <label class="fog-switch-row">
                        <div>
                            <div class="fog-field-label">Limit to 1 Response per Member</div>
                            <div class="fog-field-hint">Signed-in portal members can only submit once.</div>
                        </div>
                        <input type="checkbox" data-fb-field="oneResponsePerUser" ${b.oneResponsePerUser ? 'checked' : ''}>
                    </label>
                </div>

                <div class="fog-studio-panel">
                    <div class="fog-field-group">
                        <label class="fog-field-label">Open Date & Time (optional)</label>
                        <input type="datetime-local" class="fog-input" data-fb-field="openAt" value="${escapeHtml(b.openAt || '')}">
                    </div>
                    <div class="fog-field-group">
                        <label class="fog-field-label">Close Date & Time (optional)</label>
                        <input type="datetime-local" class="fog-input" data-fb-field="closeAt" value="${escapeHtml(b.closeAt || '')}">
                    </div>
                </div>

                <div class="fog-studio-panel">
                    <div class="fog-field-group">
                        <label class="fog-field-label">Shareable Link Name</label>
                        <input type="text" class="fog-input" data-fb-field="slug" value="${escapeHtml(b.slug || '')}" placeholder="e.g. youth-camp-2027">
                        <div class="fog-slug-preview" data-fb-slug-preview="1">${escapeHtml(`${window.location.origin}/form/${previewSlug}`)}</div>
                    </div>
                </div>
            `;
        }

        // Default Tab 1: Build
        const sectionsHtml = b.sections.map((sec, sIdx) => {
            const afterSectionHtml = b.sections.length > 1
                ? `<div class="fog-field-group" style="padding-top:6px;border-top:1px dashed #E2E8F0;">
                       <label class="fog-field-label">After this section</label>
                       <select class="fog-select" data-fb-sec="${sIdx}" data-fb-prop="afterSectionAction" data-fb-rerender="1">
                           <option value="next" ${(sec.afterSectionAction || 'next') === 'next' ? 'selected' : ''}>Continue to next section</option>
                           <option value="goto" ${sec.afterSectionAction === 'goto' ? 'selected' : ''}>Go to specific section…</option>
                           <option value="submit" ${sec.afterSectionAction === 'submit' ? 'selected' : ''}>Submit form</option>
                       </select>
                       ${sec.afterSectionAction === 'goto' ? `
                           <select class="fog-select" data-fb-sec="${sIdx}" data-fb-prop="afterSectionTarget">
                               <option value="">Choose target section…</option>
                               ${b.sections.map((targetSec, tIdx) => tIdx !== sIdx ? `
                                   <option value="${escapeHtml(targetSec.id)}" ${sec.afterSectionTarget === targetSec.id ? 'selected' : ''}>Section ${tIdx + 1}: ${escapeHtml(targetSec.title || `Section ${tIdx + 1}`)}</option>
                               ` : '').join('')}
                           </select>
                       ` : ''}
                   </div>`
                : '';

            return `
                <div class="fog-sec-card">
                    <div class="fog-sec-card-bar"></div>
                    <div class="fog-sec-card-inner">
                        <div class="fog-sec-card-top">
                            <span class="fog-sec-pill">Section ${sIdx + 1} of ${b.sections.length}</span>
                            <div class="fog-sec-controls">
                                <button type="button" class="fog-icon-btn" data-fog-builder-action="move-section" data-sec-idx="${sIdx}" data-dir="-1" ${sIdx === 0 ? 'disabled' : ''} aria-label="Move section up">↑</button>
                                <button type="button" class="fog-icon-btn" data-fog-builder-action="move-section" data-sec-idx="${sIdx}" data-dir="1" ${sIdx >= b.sections.length - 1 ? 'disabled' : ''} aria-label="Move section down">↓</button>
                                ${b.sections.length > 1 ? `<button type="button" class="fog-icon-btn danger" data-fog-builder-action="remove-section" data-sec-idx="${sIdx}" aria-label="Delete section">🗑</button>` : ''}
                            </div>
                        </div>

                        <div class="fog-field-group">
                            <input type="text" class="fog-input" data-fb-sec="${sIdx}" data-fb-prop="title" value="${escapeHtml(sec.title || '')}" placeholder="Section title">
                        </div>
                        <div class="fog-field-group">
                            <input type="text" class="fog-input" data-fb-sec="${sIdx}" data-fb-prop="description" value="${escapeHtml(sec.description || '')}" placeholder="Section description (optional)">
                        </div>

                        ${sec.questions.map((q, qIdx) => renderBuilderQuestionCard(q, sIdx, qIdx, sec)).join('')}

                        <div>
                            <button type="button" class="btn btn-outline btn-sm" style="width:100%;min-height:42px;" data-fog-builder-action="add-question" data-sec-idx="${sIdx}">+ Add Question</button>
                        </div>

                        ${afterSectionHtml}
                    </div>
                </div>
            `;
        }).join('');

        return `
            <div class="fog-studio-panel">
                <div class="fog-field-group">
                    <label class="fog-field-label">Form Title *</label>
                    <input type="text" class="fog-input" data-fb-field="title" value="${escapeHtml(b.title || '')}" placeholder="e.g. 2027 Alpha Youth Camp Registration">
                </div>
                <div class="fog-field-group">
                    <label class="fog-field-label">Description</label>
                    <textarea class="fog-textarea" rows="3" data-fb-field="description" placeholder="Welcome message or instructions for respondents...">${escapeHtml(b.description || '')}</textarea>
                </div>
            </div>
            ${sectionsHtml}
            <button type="button" class="btn btn-outline" style="width:100%;min-height:46px;font-weight:800;" data-fog-builder-action="add-section">+ Add Section</button>
        `;
    }

    function renderBuilderModal(resetScroll = false) {
        const dialog = document.getElementById('fogFormBuilderDialog');
        if (!dialog) return;
        const prevBody = dialog.querySelector('.fog-studio-body');
        const prevScrollTop = (!resetScroll && prevBody) ? prevBody.scrollTop : 0;
        const b = state.builder;
        const accent = safeThemeColor(b.themeColor);
        dialog.style.setProperty('--fog-form-accent', accent);

        dialog.innerHTML = `
            <div class="fog-studio-header">
                <h3>${b.mode === 'edit' ? 'Edit Form' : 'Create FOG Form'}</h3>
                <div class="fog-studio-header-actions">
                    <button type="button" class="fog-icon-btn" data-fog-builder-action="preview-draft">👁 Preview</button>
                    <button type="button" class="fog-icon-btn" data-fog-builder-action="close" aria-label="Close">✕</button>
                </div>
            </div>
            <div class="fog-studio-tabs" role="tablist">
                <button type="button" role="tab" class="fog-studio-tab-btn ${b.activeTab === 'build' ? 'active' : ''}" data-fog-builder-action="switch-tab" data-tab="build">📝 Build</button>
                <button type="button" role="tab" class="fog-studio-tab-btn ${b.activeTab === 'theme' ? 'active' : ''}" data-fog-builder-action="switch-tab" data-tab="theme">🎨 Theme & Banner</button>
                <button type="button" role="tab" class="fog-studio-tab-btn ${b.activeTab === 'settings' ? 'active' : ''}" data-fog-builder-action="switch-tab" data-tab="settings">⚙️ Settings</button>
            </div>
            <div class="fog-studio-body fog-forms-modal-body">
                ${renderBuilderTabContent()}
            </div>
            <div class="fog-studio-footer">
                <button type="button" class="btn btn-outline" data-fog-builder-action="close">Cancel</button>
                <button type="button" class="btn btn-primary" style="background:${escapeHtml(accent)};border-color:${escapeHtml(accent)};" data-fog-builder-action="save">💾 Save Form</button>
            </div>
        `;
        const nextBody = dialog.querySelector('.fog-studio-body');
        if (nextBody && prevScrollTop > 0) {
            nextBody.scrollTop = prevScrollTop;
        }
    }

    async function saveBuilderForm(saveBtn) {
        const b = state.builder;
        const payload = buildPayloadFromBuilder();
        if (!payload.title) {
            showToast('Please enter a Form Title before saving.', true);
            return;
        }

        saveBtn.disabled = true;
        try {
            const url = b.mode === 'edit' && b.formId ? `/api/forms/${b.formId}` : '/api/forms';
            const method = b.mode === 'edit' && b.formId ? 'PUT' : 'POST';
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Unable to save form.');
            }
            const overlay = document.getElementById('fogFormBuilderModal');
            if (overlay) overlay.classList.remove('active');
            showToast(b.mode === 'edit' ? 'Form updated!' : 'Form created!');
            await loadFormsList();
        } catch (err) {
            showToast(err.message || 'Could not save form.', true);
            saveBtn.disabled = false;
        }
    }

    async function loadFormsList() {
        const res = await fetch('/api/forms', { credentials: 'same-origin', cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
            throw new Error(data.error || 'Unable to load forms');
        }
        state.formsList = Array.isArray(data.forms) ? data.forms : [];
        state.activeView = 'list';
        renderLeaderWorkspace();
    }

    async function loadFormAnalytics(formId, branch = '') {
        const qs = branch ? `?branch=${encodeURIComponent(branch)}` : '';
        const res = await fetch(`/api/forms/${encodeURIComponent(formId)}/analytics${qs}`, {
            credentials: 'same-origin',
            cache: 'no-store'
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
            throw new Error(data.error || 'Unable to load analytics');
        }
        state.analyticsFormId = formId;
        state.analyticsBranch = branch;
        state.analyticsData = data;
        state.responsesPage = 1;
        state.activeView = 'analytics';
        renderLeaderWorkspace();
    }

    function bindLeaderEvents(container) {
        container.addEventListener('click', async (evt) => {
            const btn = evt.target.closest('[data-fog-forms-action]');
            if (!btn) return;
            const action = btn.getAttribute('data-fog-forms-action');
            try {
                if (action === 'refresh') {
                    await loadFormsList();
                } else if (action === 'create') {
                    openBuilderModal(null);
                } else if (action === 'edit') {
                    const id = Number(btn.getAttribute('data-form-id'));
                    const target = state.formsList.find((f) => f.id === id);
                    if (target) openBuilderModal(target);
                } else if (action === 'copy-link') {
                    const url = btn.getAttribute('data-share-url') || '';
                    const ok = await copyText(url);
                    showToast(ok ? 'Shareable form link copied!' : 'Could not copy link.', !ok);
                } else if (action === 'preview') {
                    const slug = btn.getAttribute('data-form-slug');
                    if (slug) openFormRunner(slug);
                } else if (action === 'analytics') {
                    const id = Number(btn.getAttribute('data-form-id'));
                    state.responsesSearch = '';
                    state.responsesPage = 1;
                    await loadFormAnalytics(id, '');
                } else if (action === 'filter-branch') {
                    const branch = btn.getAttribute('data-branch') || '';
                    if (state.analyticsFormId) {
                        await loadFormAnalytics(state.analyticsFormId, branch);
                    }
                } else if (action === 'back-list') {
                    state.activeView = 'list';
                    renderLeaderWorkspace();
                } else if (action === 'page-prev') {
                    state.responsesPage = Math.max(1, state.responsesPage - 1);
                    renderLeaderWorkspace();
                } else if (action === 'page-next') {
                    state.responsesPage += 1;
                    renderLeaderWorkspace();
                } else if (action === 'view-response') {
                    const respId = Number(btn.getAttribute('data-response-id'));
                    if (respId) openResponseDetailModal(respId);
                } else if (action === 'delete-response') {
                    const respId = Number(btn.getAttribute('data-response-id'));
                    if (respId) await deleteFormResponse(respId, false);
                }
            } catch (err) {
                showToast(err.message || 'Action failed.', true);
            }
        });

        container.addEventListener('change', (evt) => {
            if (!evt.target.matches('[data-fog-forms-pagesize]')) return;
            state.responsesPageSize = evt.target.value || '10';
            state.responsesPage = 1;
            renderLeaderWorkspace();
        });

        container.addEventListener('input', (evt) => {
            if (!evt.target.matches('[data-fog-forms-search]')) return;
            state.responsesSearch = evt.target.value || '';
            state.responsesPage = 1;
            renderLeaderWorkspace();
            const refreshed = container.querySelector('[data-fog-forms-search]');
            if (refreshed) {
                refreshed.focus();
                refreshed.setSelectionRange(refreshed.value.length, refreshed.value.length);
            }
        });
    }

    async function openLeaderWorkspace() {
        ensureContainers();
        showTabDirect('fogFormsTab');
        if (typeof window.closeSidebar === 'function') window.closeSidebar();
        const container = document.getElementById('fogFormsTab');
        if (container) {
            container.innerHTML = '<div class="card" style="text-align:center;color:#64748B;padding:28px;">Loading FOG Forms…</div>';
        }
        try {
            await loadFormsList();
        } catch (err) {
            if (container) {
                container.innerHTML = `<div class="card" style="color:#DC2626;">${escapeHtml(err.message || 'Unable to load FOG Forms workspace.')}</div>`;
            }
        }
    }

    // ----------------------------------------------------------------------
    // 4. SIDEBAR NAV INJECTION & URL ?form=<slug> BOOTSTRAP
    // ----------------------------------------------------------------------
    function injectFormsSidebarButton() {
        if (!canManageForms()) return;
        const sidebar = document.getElementById('sidebarNav');
        if (!sidebar || sidebar.querySelector('[data-fog-forms-nav="open"]')) return;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nav-btn';
        btn.setAttribute('data-target', 'fogFormsTab');
        btn.setAttribute('data-fog-forms-nav', 'open');
        btn.textContent = '📋 FOG Forms';

        const eventsBtn = sidebar.querySelector('[data-target="eventsTab"]');
        if (eventsBtn && eventsBtn.parentNode) {
            eventsBtn.insertAdjacentElement('afterend', btn);
        } else {
            const logoutBtn = sidebar.querySelector('.text-danger');
            if (logoutBtn && logoutBtn.parentNode) {
                logoutBtn.insertAdjacentElement('beforebegin', btn);
            } else {
                sidebar.appendChild(btn);
            }
        }
    }

    function wrapBuildNav() {
        if (typeof window.buildNav === 'function' && !window.buildNav._fogFormsWrapped) {
            const origBuildNav = window.buildNav;
            const wrapped = function () {
                const res = origBuildNav.apply(this, arguments);
                injectFormsSidebarButton();
                return res;
            };
            wrapped._fogFormsWrapped = true;
            window.buildNav = wrapped;
        }
    }

    function wrapSwitchTabForForms() {
        if (typeof window.switchTab === 'function' && !window.switchTab._fogFormsWrapped) {
            const origSwitch = window.switchTab;
            const wrapped = async function (tabId, subTabId) {
                if (tabId === 'fogFormsTab') {
                    await openLeaderWorkspace();
                    return true;
                }
                return origSwitch.apply(this, arguments);
            };
            wrapped._fogFormsWrapped = true;
            window.switchTab = wrapped;
        }
    }

    function bindGlobalNavClicks() {
        document.addEventListener('click', (evt) => {
            const navBtn = evt.target.closest('[data-fog-forms-nav="open"]');
            if (!navBtn) return;
            openLeaderWorkspace();
        });
    }

    function handleUrlFormBootstrap() {
        const params = new URLSearchParams(window.location.search);
        const formSlug = params.get('form');
        if (!formSlug) return;

        Promise.resolve(window.authReady).catch(() => null).then(() => {
            setTimeout(() => {
                openFormRunner(formSlug);
            }, 60);
        });
    }

    function init() {
        ensureContainers();
        bindGlobalNavClicks();
        wrapBuildNav();
        wrapSwitchTabForForms();
        injectFormsSidebarButton();
        handleUrlFormBootstrap();
        window.addEventListener('load', () => {
            wrapBuildNav();
            wrapSwitchTabForForms();
            injectFormsSidebarButton();
            const params = new URLSearchParams(window.location.search);
            const formSlug = params.get('form');
            if (formSlug) {
                setTimeout(() => openFormRunner(formSlug), 120);
            }
        });
    }

    const FogForms = {
        openFormRunner,
        openLeaderWorkspace,
        loadFormsList,
        loadFormAnalytics,
        evaluateQuestionCondition,
        computeVisitedSections,
        escapeHtml
    };

    window.FogForms = FogForms;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})(window, document);
