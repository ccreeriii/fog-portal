/* ==========================================================================
   FOG Portal — Native FOG Forms v1 (Branching Runner, Leader Workspace,
   Live Analytics Charts, CSV Export, Form Builder)
   Sprint 1B (window.FogForms)
   Strict XSS safety: escapeHtml() + delegated data-* handlers (no inline onclick)
   ========================================================================== */
(function (window, document) {
    'use strict';

    const state = {
        formsList: [],
        activeView: 'list', // 'list' | 'analytics'
        analyticsFormId: null,
        analyticsBranch: '',
        analyticsData: null,
        responsesSearch: '',
        runner: {
            slug: null,
            form: null,
            stepIndex: 0,
            answers: {},
            errorMsg: '',
            submitting: false,
            submittedResult: null
        },
        builder: {
            mode: 'create', // 'create' | 'edit'
            formId: null,
            title: '',
            slug: '',
            description: '',
            confirmation_message: '',
            status: 'active',
            allow_public: true,
            branchQuestionId: '',
            sections: []
        }
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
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
        if (typeof opt === 'string') return { value: opt, label: opt, nextSection: null };
        if (opt && typeof opt === 'object') {
            const value = String(opt.value || opt.label || '');
            const label = String(opt.label || opt.value || '');
            return { value, label, nextSection: opt.nextSection || null };
        }
        return { value: '', label: '', nextSection: null };
    }

    function injectStyles() {
        if (document.getElementById('fogFormsStyles')) return;
        const style = document.createElement('style');
        style.id = 'fogFormsStyles';
        style.textContent = `
            .fog-form-shell { max-width: 720px; margin: 0 auto; }
            .fog-form-hero { background: linear-gradient(135deg, #EA580C 0%, #F97316 55%, #FB923C 100%); color: #FFF; border-radius: 18px; padding: 24px 22px; margin-bottom: 18px; box-shadow: 0 12px 28px rgba(234, 88, 12, 0.22); }
            .fog-form-hero h2 { margin: 0 0 8px; color: #FFF; border: none; padding: 0; font-size: 1.4rem; line-height: 1.3; }
            .fog-form-hero p { margin: 0; opacity: 0.95; font-size: 0.94rem; line-height: 1.55; }
            .fog-form-progress-wrap { background: #FFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px 16px; margin-bottom: 16px; }
            .fog-form-progress-bar { height: 8px; background: #E2E8F0; border-radius: 999px; overflow: hidden; margin-top: 8px; }
            .fog-form-progress-fill { height: 100%; background: linear-gradient(90deg, #EA580C, #F59E0B); border-radius: 999px; transition: width 0.25s ease; }
            .fog-form-card { background: #FFF; border: 1px solid #E2E8F0; border-radius: 16px; padding: 22px 20px; box-shadow: 0 6px 20px rgba(15, 23, 42, 0.05); margin-bottom: 18px; }
            .fog-form-q { margin-bottom: 20px; }
            .fog-form-q-label { display: block; font-weight: 700; font-size: 0.96rem; color: #0F172A; margin-bottom: 8px; line-height: 1.4; }
            .fog-form-req { color: #DC2626; margin-left: 3px; }
            .fog-form-choice-list { display: flex; flex-direction: column; gap: 8px; }
            .fog-form-choice-item { display: flex; align-items: flex-start; gap: 10px; padding: 11px 13px; border: 1.5px solid #E2E8F0; border-radius: 12px; cursor: pointer; background: #F8FAFC; transition: border-color 0.15s, background 0.15s; font-size: 0.92rem; color: #1E293B; line-height: 1.4; }
            .fog-form-choice-item:hover { border-color: #FDBA74; background: #FFF7ED; }
            .fog-form-choice-item.selected { border-color: #EA580C; background: #FFF7ED; font-weight: 600; }
            .fog-form-choice-item input { margin-top: 3px; accent-color: #EA580C; width: 17px; height: 17px; flex-shrink: 0; }
            .fog-form-alert { background: #FEF2F2; border: 1px solid #FECACA; color: #991B1B; padding: 11px 14px; border-radius: 10px; font-size: 0.88rem; font-weight: 600; margin-bottom: 14px; }
            .fog-form-confirm { text-align: center; padding: 34px 22px; background: linear-gradient(180deg, #FFF7ED 0%, #FFFFFF 100%); border: 2px solid #FDBA74; border-radius: 20px; }
            .fog-forms-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }
            .fog-forms-item-card { background: #FFF; border: 1px solid #E2E8F0; border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 3px 10px rgba(15, 23, 42, 0.04); }
            .fog-forms-pill { display: inline-flex; align-items: center; padding: 3px 10px; border-radius: 999px; font-size: 0.74rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.03em; }
            .fog-forms-pill.active { background: #DCFCE7; color: #166534; }
            .fog-forms-pill.draft { background: #FEF3C7; color: #92400E; }
            .fog-forms-pill.closed { background: #F1F5F9; color: #475569; }
            .fog-forms-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 18px; }
            .fog-forms-kpi { background: #FFF; border: 1px solid #E2E8F0; border-radius: 14px; padding: 16px; }
            .fog-forms-kpi-num { font-size: 1.8rem; font-weight: 900; color: #0F172A; line-height: 1.1; }
            .fog-forms-kpi-label { font-size: 0.8rem; color: #64748B; font-weight: 700; margin-top: 4px; }
            .fog-forms-chip-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
            .fog-forms-chip { padding: 7px 14px; border-radius: 999px; border: 1.5px solid #CBD5E1; background: #FFF; font-size: 0.83rem; font-weight: 700; color: #334155; cursor: pointer; }
            .fog-forms-chip.active { background: #EA580C; color: #FFF; border-color: #EA580C; }
            .fog-forms-bar-row { margin-bottom: 10px; }
            .fog-forms-bar-meta { display: flex; justify-content: space-between; font-size: 0.85rem; color: #1E293B; margin-bottom: 4px; gap: 10px; }
            .fog-forms-bar-track { height: 11px; background: #F1F5F9; border-radius: 999px; overflow: hidden; }
            .fog-forms-bar-fill { height: 100%; background: linear-gradient(90deg, #F97316, #FB923C); border-radius: 999px; min-width: 2px; transition: width 0.3s ease; }
            .fog-forms-table-wrap { overflow-x: auto; border: 1px solid #E2E8F0; border-radius: 12px; background: #FFF; }
            .fog-forms-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
            .fog-forms-table th, .fog-forms-table td { padding: 10px 12px; border-bottom: 1px solid #E2E8F0; text-align: left; vertical-align: top; }
            .fog-forms-table th { background: #F8FAFC; font-weight: 800; color: #334155; }
            .fog-forms-modal-overlay { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.68); z-index: 10030; display: none; align-items: center; justify-content: center; padding: 16px; }
            .fog-forms-modal-overlay.active { display: flex; }
            .fog-forms-modal-card { background: #FFF; border-radius: 18px; width: 100%; max-width: 760px; max-height: 92vh; overflow-y: auto; padding: 22px; box-shadow: 0 24px 60px rgba(15, 23, 42, 0.35); }
            .fog-builder-sec { background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 12px; padding: 14px; margin-bottom: 12px; }
            .fog-builder-q { background: #FFF; border: 1px solid #E2E8F0; border-radius: 10px; padding: 10px; margin-top: 8px; }
        `;
        document.head.appendChild(style);
    }

    function ensureContainers() {
        injectStyles();
        const mainContainer = document.getElementById('mainContainer');
        if (!mainContainer) return;

        if (!document.getElementById('fogFormRunnerTab')) {
            const runnerTab = document.createElement('div');
            runnerTab.id = 'fogFormRunnerTab';
            runnerTab.className = 'tab-content';
            mainContainer.appendChild(runnerTab);
            bindRunnerEvents(runnerTab);
        }

        if (!document.getElementById('fogFormsTab')) {
            const leaderTab = document.createElement('div');
            leaderTab.id = 'fogFormsTab';
            leaderTab.className = 'tab-content';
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
    // 1. MULTI-STEP BRANCHING FORM RUNNER
    // ----------------------------------------------------------------------
    function getActiveRunnerSections() {
        const form = state.runner.form;
        if (!form || !form.schema || !Array.isArray(form.schema.sections)) return [];
        const branchQ = form.schema.branchQuestionId;
        const activeBranch = branchQ ? (state.runner.answers[branchQ] || '') : '';
        return form.schema.sections.filter((sec) => !sec.branch || sec.branch === activeBranch);
    }

    function captureCurrentStepInputs(container) {
        const sections = getActiveRunnerSections();
        const sec = sections[state.runner.stepIndex];
        if (!sec) return;
        for (const q of sec.questions || []) {
            if (q.type === 'short_text' || q.type === 'paragraph') {
                const input = container.querySelector(`[data-fog-q-input="${CSS.escape(q.id)}"]`);
                if (input) state.runner.answers[q.id] = input.value;
            } else if (q.type === 'radio' || q.type === 'scale') {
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

    function validateCurrentStep() {
        const sections = getActiveRunnerSections();
        const sec = sections[state.runner.stepIndex];
        if (!sec) return null;
        for (const q of sec.questions || []) {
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
            } else if (q.required) {
                const text = String(val || '').trim();
                if (!text && !otherVal) {
                    return `Please complete "${q.label}" before continuing.`;
                }
            }
        }
        return null;
    }

    function renderRunner() {
        const container = document.getElementById('fogFormRunnerTab');
        if (!container) return;

        const { form, submittedResult, errorMsg, submitting } = state.runner;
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

        if (submittedResult) {
            container.innerHTML = `
                <div class="fog-form-shell">
                    <div class="fog-form-confirm">
                        <div style="font-size:3rem;margin-bottom:10px;">🔥🙌</div>
                        <h2 style="margin:0 0 10px;color:#9A3412;border:none;padding:0;font-size:1.5rem;">Response Submitted!</h2>
                        <p style="font-size:1rem;color:#334155;line-height:1.6;max-width:520px;margin:0 auto 18px;">
                            ${escapeHtml(submittedResult.confirmation_message || form.confirmation_message || 'Thank you for submitting your response!')}
                        </p>
                        <div style="font-size:0.8rem;color:#64748B;margin-bottom:20px;">Reference #${escapeHtml(submittedResult.responseId)}</div>
                        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
                            <button type="button" class="btn btn-primary" data-fog-runner-action="exit">🏠 Back to FOG Portal</button>
                            <button type="button" class="btn btn-outline" data-fog-runner-action="reset">Submit Another Response</button>
                        </div>
                    </div>
                </div>
            `;
            return;
        }

        const sections = getActiveRunnerSections();
        if (state.runner.stepIndex >= sections.length) {
            state.runner.stepIndex = Math.max(0, sections.length - 1);
        }
        const sec = sections[state.runner.stepIndex];
        const totalSteps = Math.max(1, sections.length);
        const pct = Math.round(((state.runner.stepIndex + 1) / totalSteps) * 100);
        const isLastStep = state.runner.stepIndex >= sections.length - 1;

        const questionsHtml = (sec.questions || []).map((q) => {
            const reqMark = q.required ? '<span class="fog-form-req">*</span>' : '';
            const currentVal = state.runner.answers[q.id];
            const otherVal = q.allowOther ? (state.runner.answers[`${q.id}__other`] || '') : '';
            let controlHtml = '';

            if (q.type === 'short_text') {
                controlHtml = `<input type="text" class="form-control" data-fog-q-input="${escapeHtml(q.id)}" value="${escapeHtml(currentVal || '')}" placeholder="${escapeHtml(q.placeholder || '')}" ${q.required ? 'required' : ''}>`;
            } else if (q.type === 'paragraph') {
                controlHtml = `<textarea class="form-control" rows="4" data-fog-q-input="${escapeHtml(q.id)}" placeholder="${escapeHtml(q.placeholder || '')}" ${q.required ? 'required' : ''}>${escapeHtml(currentVal || '')}</textarea>`;
            } else if (q.type === 'radio' || q.type === 'scale') {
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
                    ? `<div style="font-size:0.78rem;color:#EA580C;font-weight:700;margin-bottom:8px;">Check all ${Number(q.minSelected)} items to say "Count Me In!" (${selectedArr.length}/${Number(q.minSelected)})</div>`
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
            }

            const otherHtml = q.allowOther
                ? `<div style="margin-top:8px;">
                       <input type="text" class="form-control" data-fog-q-other="${escapeHtml(q.id)}" value="${escapeHtml(otherVal)}" placeholder="Other (optional — type here)...">
                   </div>`
                : '';

            return `
                <div class="fog-form-q">
                    <label class="fog-form-q-label">${escapeHtml(q.label)}${reqMark}</label>
                    ${controlHtml}
                    ${otherHtml}
                </div>
            `;
        }).join('');

        container.innerHTML = `
            <div class="fog-form-shell">
                <div class="fog-form-hero">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
                        <span style="font-size:0.76rem;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;background:rgba(255,255,255,0.2);padding:4px 10px;border-radius:999px;">📋 FOG Forms</span>
                        <button type="button" class="btn btn-sm" data-fog-runner-action="exit" style="background:rgba(255,255,255,0.2);color:#FFF;border:1px solid rgba(255,255,255,0.35);">← Back</button>
                    </div>
                    <h2>${escapeHtml(form.title)}</h2>
                    ${form.description ? `<p>${escapeHtml(form.description)}</p>` : ''}
                </div>

                <div class="fog-form-progress-wrap">
                    <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.84rem;font-weight:700;color:#334155;">
                        <span>${escapeHtml(sec.title)}</span>
                        <span style="color:#EA580C;">Step ${state.runner.stepIndex + 1} of ${totalSteps}</span>
                    </div>
                    <div class="fog-form-progress-bar">
                        <div class="fog-form-progress-fill" style="width:${pct}%;"></div>
                    </div>
                </div>

                <form class="fog-form-card" data-fog-runner-form="1" novalidate>
                    ${sec.description ? `<p style="margin:0 0 18px;font-size:0.9rem;color:#475569;line-height:1.5;">${escapeHtml(sec.description)}</p>` : ''}
                    ${errorMsg ? `<div class="fog-form-alert" role="alert">${escapeHtml(errorMsg)}</div>` : ''}
                    ${questionsHtml}
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:20px;padding-top:16px;border-top:1px solid #E2E8F0;">
                        ${state.runner.stepIndex > 0
                            ? '<button type="button" class="btn btn-outline" data-fog-runner-action="prev">← Back</button>'
                            : '<span></span>'}
                        ${isLastStep
                            ? `<button type="submit" class="btn btn-primary" ${submitting ? 'disabled' : ''}>${submitting ? 'Submitting…' : 'Submit Response 🔥'}</button>`
                            : '<button type="button" class="btn btn-primary" data-fog-runner-action="next">Next Step →</button>'}
                    </div>
                </form>
            </div>
        `;
    }

    function bindRunnerEvents(container) {
        container.addEventListener('change', (evt) => {
            const choiceInput = evt.target.closest('[data-fog-choice-q]');
            if (!choiceInput) return;
            captureCurrentStepInputs(container);
            // Re-render to reflect selected highlights & dynamic branch step count
            renderRunner();
        });

        container.addEventListener('click', async (evt) => {
            const btn = evt.target.closest('[data-fog-runner-action]');
            if (!btn) return;
            const action = btn.getAttribute('data-fog-runner-action');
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
                if (state.runner.slug) {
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
            state.runner.errorMsg = '';
            state.runner.submitting = true;
            renderRunner();

            try {
                const res = await fetch(`/api/forms/${encodeURIComponent(state.runner.slug)}/submit`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    body: JSON.stringify({
                        answers: state.runner.answers,
                        respondent_name: state.runner.answers.full_name || (window.currentMember && window.currentMember.name) || ''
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

    async function openFormRunner(slug) {
        ensureContainers();
        state.runner = {
            slug,
            form: null,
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
            renderRunner();
        } catch (err) {
            state.runner.errorMsg = 'Unable to load this form right now. Please try again.';
            renderRunner();
        }
    }

    // ----------------------------------------------------------------------
    // 2. LEADER WORKSPACE (LIST + LIVE ANALYTICS + CSV EXPORT + BUILDER)
    // ----------------------------------------------------------------------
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
                return `
                    <div class="fog-forms-item-card">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                            <span class="fog-forms-pill ${statusClass}">${escapeHtml(f.status)}</span>
                            <span style="font-size:0.76rem;color:#64748B;font-weight:700;">${f.allow_public ? '🌐 Public Link' : '🔒 Members Only'}</span>
                        </div>
                        <h3 style="margin:0;font-size:1.05rem;color:#0F172A;line-height:1.35;">${escapeHtml(f.title)}</h3>
                        <div style="font-size:0.8rem;color:#64748B;font-family:ui-monospace,SFMono-Regular,monospace;">/form/${escapeHtml(f.slug)}</div>
                        <div style="font-size:0.9rem;font-weight:800;color:#EA580C;">📥 ${Number(f.response_count || 0)} Response(s)</div>
                        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:auto;padding-top:8px;border-top:1px solid #F1F5F9;">
                            <button type="button" class="btn btn-primary btn-sm" data-fog-forms-action="analytics" data-form-id="${f.id}">📊 Analytics</button>
                            <button type="button" class="btn btn-outline btn-sm" data-fog-forms-action="copy-link" data-share-url="${escapeHtml(shareUrl)}">🔗 Copy Link</button>
                            <button type="button" class="btn btn-outline btn-sm" data-fog-forms-action="preview" data-form-slug="${escapeHtml(f.slug)}">📝 Fill / Preview</button>
                            <button type="button" class="btn btn-outline btn-sm" data-fog-forms-action="edit" data-form-id="${f.id}">✏️ Edit</button>
                        </div>
                    </div>
                `;
            }).join('') + `</div>`;

        container.innerHTML = `
            <div class="card" style="margin-bottom:16px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                    <div>
                        <h2 style="margin:0;color:var(--primary);border:none;padding:0;">📋 FOG Forms Workspace</h2>
                        <p style="margin:4px 0 0;font-size:0.86rem;color:#64748B;">Share branching sign-ups in Messenger GCs, watch live analytics, and export clean CSVs.</p>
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

    function renderAnalyticsPanel(container) {
        const data = state.analyticsData;
        const form = data.form;
        const kpiTiles = [
            `<div class="fog-forms-kpi">
                <div class="fog-forms-kpi-num">${Number(data.totalResponses || 0)}</div>
                <div class="fog-forms-kpi-label">Total Responses</div>
             </div>`
        ];
        (data.branchBreakdown || []).forEach((b) => {
            kpiTiles.push(`
                <div class="fog-forms-kpi">
                    <div class="fog-forms-kpi-num" style="color:#EA580C;">${Number(b.count || 0)} <span style="font-size:0.95rem;color:#64748B;">(${Number(b.percentage || 0)}%)</span></div>
                    <div class="fog-forms-kpi-label">${escapeHtml(b.label)}</div>
                </div>
            `);
        });

        const branchChipsHtml = (data.branchBreakdown || []).length > 1
            ? `<div class="fog-forms-chip-bar">
                   <button type="button" class="fog-forms-chip ${!state.analyticsBranch ? 'active' : ''}" data-fog-forms-action="filter-branch" data-branch="">All Responses (${Number(data.totalResponses || 0)})</button>
                   ${data.branchBreakdown.map((b) => `
                       <button type="button" class="fog-forms-chip ${state.analyticsBranch === b.key ? 'active' : ''}" data-fog-forms-action="filter-branch" data-branch="${escapeHtml(b.key)}">${escapeHtml(b.label)} (${Number(b.count || 0)})</button>
                   `).join('')}
               </div>`
            : '';

        const chartsHtml = (data.questions || []).map((q) => {
            if (q.type === 'radio' || q.type === 'checkbox' || q.type === 'scale') {
                const bars = (q.options || []).map((opt) => `
                    <div class="fog-forms-bar-row">
                        <div class="fog-forms-bar-meta">
                            <span>${escapeHtml(opt.label)}</span>
                            <strong style="white-space:nowrap;">${Number(opt.count)} (${Number(opt.percentage)}%)</strong>
                        </div>
                        <div class="fog-forms-bar-track">
                            <div class="fog-forms-bar-fill" style="width:${Math.min(100, Number(opt.percentage || 0))}%;"></div>
                        </div>
                    </div>
                `).join('');
                const othersHtml = Array.isArray(q.otherResponses) && q.otherResponses.length > 0
                    ? `<div style="margin-top:8px;padding-top:8px;border-top:1px dashed #E2E8F0;font-size:0.82rem;color:#475569;">
                           <strong>Other notes:</strong> ${q.otherResponses.map(o => `${escapeHtml(o.respondentName)}: "${escapeHtml(o.text)}"`).join(' · ')}
                       </div>`
                    : '';
                return `
                    <div class="card" style="margin-bottom:14px;">
                        <div style="font-size:0.74rem;color:#64748B;font-weight:700;text-transform:uppercase;margin-bottom:3px;">${escapeHtml(q.sectionTitle)}</div>
                        <h4 style="margin:0 0 12px;font-size:0.98rem;color:#0F172A;">${escapeHtml(q.label)}</h4>
                        ${bars || '<p style="color:#64748B;font-size:0.85rem;margin:0;">No responses yet.</p>'}
                        ${othersHtml}
                    </div>
                `;
            }
            const texts = (q.textResponses || []).slice(0, 25).map((t) => `
                <div style="padding:8px 10px;background:#F8FAFC;border-radius:8px;border:1px solid #E2E8F0;margin-bottom:6px;font-size:0.86rem;">
                    <div style="font-weight:700;color:#0F172A;font-size:0.8rem;">${escapeHtml(t.respondentName)}</div>
                    <div style="color:#334155;margin-top:2px;white-space:pre-wrap;">${escapeHtml(t.text)}</div>
                </div>
            `).join('');
            return `
                <div class="card" style="margin-bottom:14px;">
                    <div style="font-size:0.74rem;color:#64748B;font-weight:700;text-transform:uppercase;margin-bottom:3px;">${escapeHtml(q.sectionTitle)}</div>
                    <h4 style="margin:0 0 10px;font-size:0.98rem;color:#0F172A;">${escapeHtml(q.label)} (${Number(q.answeredCount || 0)})</h4>
                    ${texts || '<p style="color:#64748B;font-size:0.85rem;margin:0;">No text responses yet.</p>'}
                </div>
            `;
        }).join('');

        const searchQ = state.responsesSearch.trim().toLowerCase();
        const filteredRows = (data.responses || []).filter((r) => {
            if (!searchQ) return true;
            const hay = `${r.respondent_name || ''} ${r.branch_key || ''} ${JSON.stringify(r.answers || {})}`.toLowerCase();
            return hay.includes(searchQ);
        });

        const tableRowsHtml = filteredRows.length === 0
            ? '<tr><td colspan="4" style="text-align:center;color:#64748B;padding:20px;">No matching responses.</td></tr>'
            : filteredRows.map((r) => {
                const summary = Object.entries(r.answers || {})
                    .filter(([k]) => !k.endsWith('__other'))
                    .slice(0, 4)
                    .map(([k, v]) => `<strong>${escapeHtml(k)}:</strong> ${escapeHtml(Array.isArray(v) ? v.join(', ') : v)}`)
                    .join(' · ');
                return `
                    <tr>
                        <td><strong>${escapeHtml(r.respondent_name || 'Guest')}</strong></td>
                        <td>${escapeHtml(r.branch_key || 'General')}</td>
                        <td style="white-space:nowrap;">${escapeHtml(r.submitted_at ? new Date(r.submitted_at).toLocaleString() : '')}</td>
                        <td style="font-size:0.8rem;color:#475569;">${summary}</td>
                    </tr>
                `;
            }).join('');

        container.innerHTML = `
            <div class="card" style="margin-bottom:16px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                    <div>
                        <button type="button" class="btn btn-outline btn-sm" data-fog-forms-action="back-list" style="margin-bottom:8px;">← All Forms</button>
                        <h2 style="margin:0;color:var(--primary);border:none;padding:0;">📊 ${escapeHtml(form.title)}</h2>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <a class="btn btn-primary btn-sm" href="/api/forms/${form.id}/export.csv" download>⬇️ Export CSV</a>
                        <button type="button" class="btn btn-outline btn-sm" data-fog-forms-action="copy-link" data-share-url="${escapeHtml(`${window.location.origin}/form/${form.slug}`)}">🔗 Copy Share Link</button>
                    </div>
                </div>
            </div>

            <div class="fog-forms-kpi-grid">${kpiTiles.join('')}</div>
            ${branchChipsHtml}
            ${chartsHtml}

            <div class="card">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
                    <h3 style="margin:0;font-size:1.05rem;">Individual Responses (${filteredRows.length})</h3>
                    <input type="search" class="form-control" data-fog-forms-search="1" value="${escapeHtml(state.responsesSearch)}" placeholder="🔍 Search name, branch, answers..." style="max-width:280px;">
                </div>
                <div class="fog-forms-table-wrap">
                    <table class="fog-forms-table">
                        <thead>
                            <tr>
                                <th>Respondent</th>
                                <th>Branch</th>
                                <th>Submitted</th>
                                <th>Summary</th>
                            </tr>
                        </thead>
                        <tbody>${tableRowsHtml}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    // ----------------------------------------------------------------------
    // 3. CREATE / EDIT FORM MODAL BUILDER
    // ----------------------------------------------------------------------
    function ensureBuilderModal() {
        injectStyles();
        let overlay = document.getElementById('fogFormBuilderModal');
        if (overlay) return overlay;

        overlay = document.createElement('div');
        overlay.id = 'fogFormBuilderModal';
        overlay.className = 'fog-forms-modal-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.innerHTML = `<div class="fog-forms-modal-card" id="fogFormBuilderCard"></div>`;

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
            if (action === 'add-section') {
                const idx = state.builder.sections.length + 1;
                state.builder.sections.push({
                    id: `section_${idx}`,
                    title: `Section ${idx}`,
                    description: '',
                    branch: '',
                    questions: [{
                        id: `q_${Date.now().toString(36)}`,
                        type: 'short_text',
                        label: 'New Question',
                        required: false,
                        allowOther: false,
                        optionsText: ''
                    }]
                });
                renderBuilderModal();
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
                    sec.questions.push({
                        id: `q_${Date.now().toString(36)}_${sec.questions.length + 1}`,
                        type: 'short_text',
                        label: 'New Question',
                        required: false,
                        allowOther: false,
                        optionsText: ''
                    });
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
            const schema = existingForm.schema || { version: 1, sections: [] };
            state.builder = {
                mode: 'edit',
                formId: existingForm.id,
                title: existingForm.title || '',
                slug: existingForm.slug || '',
                description: existingForm.description || '',
                confirmation_message: existingForm.confirmation_message || '',
                status: existingForm.status || 'active',
                allow_public: existingForm.allow_public !== false,
                branchQuestionId: schema.branchQuestionId || '',
                sections: (schema.sections || []).map((sec) => ({
                    id: sec.id || '',
                    title: sec.title || '',
                    description: sec.description || '',
                    branch: sec.branch || '',
                    questions: (sec.questions || []).map((q) => ({
                        id: q.id || '',
                        type: q.type || 'short_text',
                        label: q.label || '',
                        required: Boolean(q.required),
                        allowOther: Boolean(q.allowOther),
                        minSelected: q.minSelected || null,
                        optionsText: (q.options || []).map((opt) => {
                            if (typeof opt === 'string') return opt;
                            if (opt && typeof opt === 'object') {
                                return opt.value && opt.value !== opt.label ? `${opt.value}|${opt.label}` : (opt.label || opt.value || '');
                            }
                            return '';
                        }).filter(Boolean).join('\n')
                    }))
                }))
            };
        } else {
            state.builder = {
                mode: 'create',
                formId: null,
                title: '',
                slug: '',
                description: '',
                confirmation_message: 'Thank you! We received your response.',
                status: 'active',
                allow_public: true,
                branchQuestionId: '',
                sections: [{
                    id: 'section_1',
                    title: 'Section 1: Details',
                    description: '',
                    branch: '',
                    questions: [{
                        id: 'full_name',
                        type: 'short_text',
                        label: 'Full Name',
                        required: true,
                        allowOther: false,
                        optionsText: ''
                    }]
                }]
            };
        }
        renderBuilderModal();
        overlay.classList.add('active');
    }

    function syncBuilderFromDom() {
        const card = document.getElementById('fogFormBuilderCard');
        if (!card) return;
        const val = (sel) => {
            const el = card.querySelector(sel);
            return el ? el.value : '';
        };
        const checked = (sel) => {
            const el = card.querySelector(sel);
            return Boolean(el && el.checked);
        };
        state.builder.title = val('[data-fb-field="title"]');
        state.builder.slug = val('[data-fb-field="slug"]');
        state.builder.status = val('[data-fb-field="status"]') || 'active';
        state.builder.allow_public = checked('[data-fb-field="allow_public"]');
        state.builder.description = val('[data-fb-field="description"]');
        state.builder.confirmation_message = val('[data-fb-field="confirmation_message"]');
        state.builder.branchQuestionId = val('[data-fb-field="branchQuestionId"]');

        state.builder.sections.forEach((sec, sIdx) => {
            sec.title = val(`[data-fb-sec="${sIdx}"][data-fb-prop="title"]`) || sec.title;
            sec.branch = val(`[data-fb-sec="${sIdx}"][data-fb-prop="branch"]`);
            sec.description = val(`[data-fb-sec="${sIdx}"][data-fb-prop="description"]`);
            sec.questions.forEach((q, qIdx) => {
                q.id = val(`[data-fb-q="${sIdx}:${qIdx}"][data-fb-prop="id"]`) || q.id;
                q.label = val(`[data-fb-q="${sIdx}:${qIdx}"][data-fb-prop="label"]`);
                q.type = val(`[data-fb-q="${sIdx}:${qIdx}"][data-fb-prop="type"]`) || 'short_text';
                q.required = checked(`[data-fb-q="${sIdx}:${qIdx}"][data-fb-prop="required"]`);
                q.allowOther = checked(`[data-fb-q="${sIdx}:${qIdx}"][data-fb-prop="allowOther"]`);
                q.optionsText = val(`[data-fb-q="${sIdx}:${qIdx}"][data-fb-prop="optionsText"]`);
            });
        });
    }

    function renderBuilderModal() {
        const card = document.getElementById('fogFormBuilderCard');
        if (!card) return;
        const b = state.builder;
        const sectionsHtml = b.sections.map((sec, sIdx) => `
            <div class="fog-builder-sec">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
                    <strong>Section ${sIdx + 1}</strong>
                    ${b.sections.length > 1 ? `<button type="button" class="btn btn-outline btn-sm" data-fog-builder-action="remove-section" data-sec-idx="${sIdx}" style="color:#DC2626;">Remove Section</button>` : ''}
                </div>
                <div style="display:grid;grid-template-columns:2fr 1fr;gap:8px;margin-bottom:8px;">
                    <input type="text" class="form-control" data-fb-sec="${sIdx}" data-fb-prop="title" value="${escapeHtml(sec.title)}" placeholder="Section title">
                    <input type="text" class="form-control" data-fb-sec="${sIdx}" data-fb-prop="branch" value="${escapeHtml(sec.branch || '')}" placeholder="Branch key (optional)">
                </div>
                <input type="text" class="form-control" data-fb-sec="${sIdx}" data-fb-prop="description" value="${escapeHtml(sec.description || '')}" placeholder="Section description (optional)">
                ${sec.questions.map((q, qIdx) => `
                    <div class="fog-builder-q">
                        <div style="display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:6px;align-items:center;margin-bottom:6px;">
                            <input type="text" class="form-control" data-fb-q="${sIdx}:${qIdx}" data-fb-prop="label" value="${escapeHtml(q.label)}" placeholder="Question label">
                            <input type="text" class="form-control" data-fb-q="${sIdx}:${qIdx}" data-fb-prop="id" value="${escapeHtml(q.id)}" placeholder="field_id">
                            <select class="form-control" data-fb-q="${sIdx}:${qIdx}" data-fb-prop="type">
                                <option value="short_text" ${q.type === 'short_text' ? 'selected' : ''}>Short Text</option>
                                <option value="paragraph" ${q.type === 'paragraph' ? 'selected' : ''}>Paragraph</option>
                                <option value="radio" ${q.type === 'radio' ? 'selected' : ''}>Single Choice</option>
                                <option value="checkbox" ${q.type === 'checkbox' ? 'selected' : ''}>Checkboxes</option>
                                <option value="scale" ${q.type === 'scale' ? 'selected' : ''}>Scale (1-5)</option>
                            </select>
                            <button type="button" class="btn btn-outline btn-sm" data-fog-builder-action="remove-question" data-sec-idx="${sIdx}" data-q-idx="${qIdx}" style="color:#DC2626;">✕</button>
                        </div>
                        <div style="display:flex;gap:14px;font-size:0.82rem;margin-bottom:6px;">
                            <label><input type="checkbox" data-fb-q="${sIdx}:${qIdx}" data-fb-prop="required" ${q.required ? 'checked' : ''}> Required</label>
                            <label><input type="checkbox" data-fb-q="${sIdx}:${qIdx}" data-fb-prop="allowOther" ${q.allowOther ? 'checked' : ''}> Allow "Other" text</label>
                        </div>
                        <textarea class="form-control" rows="2" data-fb-q="${sIdx}:${qIdx}" data-fb-prop="optionsText" placeholder="Options (one per line; optional value|Label for branching)">${escapeHtml(q.optionsText || '')}</textarea>
                    </div>
                `).join('')}
                <button type="button" class="btn btn-outline btn-sm" data-fog-builder-action="add-question" data-sec-idx="${sIdx}" style="margin-top:8px;">+ Add Question</button>
            </div>
        `).join('');

        card.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
                <h3 style="margin:0;">${b.mode === 'edit' ? '✏️ Edit FOG Form' : '➕ Create New FOG Form'}</h3>
                <button type="button" class="btn btn-outline btn-sm" data-fog-builder-action="close">✕</button>
            </div>
            <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px;margin-bottom:10px;">
                <div>
                    <label style="font-size:0.8rem;font-weight:700;">Form Title *</label>
                    <input type="text" class="form-control" data-fb-field="title" value="${escapeHtml(b.title)}" placeholder="e.g. 2027 Camp Registration">
                </div>
                <div>
                    <label style="font-size:0.8rem;font-weight:700;">URL Slug *</label>
                    <input type="text" class="form-control" data-fb-field="slug" value="${escapeHtml(b.slug)}" placeholder="e.g. 2027-camp-reg">
                </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:10px;align-items:end;">
                <div>
                    <label style="font-size:0.8rem;font-weight:700;">Status</label>
                    <select class="form-control" data-fb-field="status">
                        <option value="active" ${b.status === 'active' ? 'selected' : ''}>Active (Accepting Responses)</option>
                        <option value="draft" ${b.status === 'draft' ? 'selected' : ''}>Draft (Hidden)</option>
                        <option value="closed" ${b.status === 'closed' ? 'selected' : ''}>Closed</option>
                    </select>
                </div>
                <div>
                    <label style="font-size:0.8rem;font-weight:700;">Branching Question ID (optional)</label>
                    <input type="text" class="form-control" data-fb-field="branchQuestionId" value="${escapeHtml(b.branchQuestionId || '')}" placeholder="e.g. facilitator_journey">
                </div>
                <label style="display:flex;align-items:center;gap:8px;font-size:0.85rem;font-weight:700;padding-bottom:8px;">
                    <input type="checkbox" data-fb-field="allow_public" ${b.allow_public ? 'checked' : ''}> Allow Public Submissions
                </label>
            </div>
            <div style="margin-bottom:10px;">
                <label style="font-size:0.8rem;font-weight:700;">Description</label>
                <textarea class="form-control" rows="2" data-fb-field="description">${escapeHtml(b.description || '')}</textarea>
            </div>
            <div style="margin-bottom:14px;">
                <label style="font-size:0.8rem;font-weight:700;">Confirmation Message</label>
                <textarea class="form-control" rows="2" data-fb-field="confirmation_message">${escapeHtml(b.confirmation_message || '')}</textarea>
            </div>
            ${sectionsHtml}
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:14px;">
                <button type="button" class="btn btn-outline btn-sm" data-fog-builder-action="add-section">+ Add Section</button>
                <div style="display:flex;gap:8px;">
                    <button type="button" class="btn btn-outline" data-fog-builder-action="close">Cancel</button>
                    <button type="button" class="btn btn-primary" data-fog-builder-action="save">💾 Save Form</button>
                </div>
            </div>
        `;
    }

    async function saveBuilderForm(saveBtn) {
        const b = state.builder;
        const schema = {
            version: 1,
            branchQuestionId: b.branchQuestionId.trim() || null,
            sections: b.sections.map((sec, sIdx) => ({
                id: sec.id || `section_${sIdx + 1}`,
                title: sec.title.trim() || `Section ${sIdx + 1}`,
                description: (sec.description || '').trim(),
                branch: (sec.branch || '').trim() || null,
                questions: sec.questions.map((q, qIdx) => {
                    const built = {
                        id: (q.id || '').trim() || `s${sIdx + 1}_q${qIdx + 1}`,
                        type: q.type,
                        label: (q.label || '').trim(),
                        required: Boolean(q.required)
                    };
                    if (q.allowOther) built.allowOther = true;
                    if (q.minSelected) built.minSelected = q.minSelected;
                    if (q.type === 'radio' || q.type === 'checkbox' || q.type === 'scale') {
                        built.options = String(q.optionsText || '')
                            .split('\n')
                            .map((line) => line.trim())
                            .filter(Boolean)
                            .map((line) => {
                                const pipe = line.indexOf('|');
                                if (pipe > 0) {
                                    return { value: line.slice(0, pipe).trim(), label: line.slice(pipe + 1).trim() };
                                }
                                return line;
                            });
                    }
                    return built;
                })
            }))
        };

        const payload = {
            title: b.title.trim(),
            slug: b.slug.trim(),
            description: b.description.trim(),
            confirmation_message: b.confirmation_message.trim(),
            status: b.status,
            allow_public: b.allow_public,
            schema
        };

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
                    await loadFormAnalytics(id, '');
                } else if (action === 'filter-branch') {
                    const branch = btn.getAttribute('data-branch') || '';
                    if (state.analyticsFormId) {
                        await loadFormAnalytics(state.analyticsFormId, branch);
                    }
                } else if (action === 'back-list') {
                    state.activeView = 'list';
                    renderLeaderWorkspace();
                }
            } catch (err) {
                showToast(err.message || 'Action failed.', true);
            }
        });

        container.addEventListener('input', (evt) => {
            if (!evt.target.matches('[data-fog-forms-search]')) return;
            state.responsesSearch = evt.target.value || '';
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
        escapeHtml
    };

    window.FogForms = FogForms;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})(window, document);
