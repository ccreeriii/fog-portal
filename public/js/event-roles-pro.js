/* ==========================================================================
   FOG Portal Sprint 2 (v130) — Easy Event Roles Pro
   Templates · Copy-From-Event · Bulk CSV Import · Fast Multi-Assign
   Strict XSS Safety (escapeHtml + delegated data-* handlers, zero inline onclick)
   ========================================================================== */
(function (window, document) {
    'use strict';

    const COMMON_ROLES = Object.freeze([
        'Worship Lead',
        'Music / Seraphs',
        'Sound & Tech / Levites',
        'Media & Slides',
        'Ushering & Welcome',
        'Check-In Station',
        'Food & Hospitality',
        'Intercession / Watchtower',
        'Session Host / MC',
        'Fire Circle Facilitator',
        'Co-Facilitator',
        'Event Coordinator',
        'Games & Icebreakers',
        'Documentation & Photos'
    ]);

    const state = {
        activeEventId: null,
        activeEventName: '',
        activeEventDate: '',
        youthCache: [],
        eventsCache: [],
        templates: [],
        modalMode: null, // 'template' | 'copy' | 'csv' | 'multi'
        busy: false,
        // Template mode
        selectedTemplateId: null,
        templateSlots: [],
        saveTplName: '',
        saveTplDesc: '',
        // Copy mode
        copySourceEventId: '',
        copyPreview: null,
        // CSV mode
        csvText: '',
        csvPreview: null, // { rows: [...], summary: {...} }
        // Multi-assign mode
        multiRows: []
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function canManageEventRoles() {
        if (window.koinoniaAuthStatus !== 'authenticated') return false;
        if (window.currentUser === 'celsocreeriii@gmail.com') return true;
        if (typeof window.hasPerm !== 'function') return false;
        return Boolean(
            window.hasPerm('add_entries') ||
            window.hasPerm('edit_entries') ||
            window.hasPerm('access_events')
        );
    }

    function showToast(message, isError) {
        let toast = document.getElementById('erpToast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'erpToast';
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
        }, 3400);
    }

    async function ensureYouthCache() {
        if (state.youthCache.length > 0) return state.youthCache;
        try {
            const res = await fetch('/api/youth', { credentials: 'same-origin' });
            if (res.ok) {
                const rows = await res.json();
                if (Array.isArray(rows)) {
                    state.youthCache = rows
                        .filter(y => y && y.id)
                        .map(y => ({ id: Number(y.id), name: String(y.name || 'Unknown') }))
                        .sort((a, b) => a.name.localeCompare(b.name));
                    return state.youthCache;
                }
            }
        } catch (err) {
            // fallback
        }
        return state.youthCache;
    }

    async function ensureEventsCache() {
        try {
            const res = await fetch('/api/events', { credentials: 'same-origin' });
            if (res.ok) {
                const rows = await res.json();
                if (Array.isArray(rows)) {
                    state.eventsCache = rows;
                    return state.eventsCache;
                }
            }
        } catch (err) {
            // fallback
        }
        return state.eventsCache;
    }

    async function fetchTemplates() {
        const res = await fetch('/api/event-roles/templates', {
            credentials: 'same-origin',
            cache: 'no-store'
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
            throw new Error(data.error || 'Unable to load role templates.');
        }
        state.templates = Array.isArray(data.templates) ? data.templates : [];
        return state.templates;
    }

    function getYouthNameById(id) {
        const num = Number(id);
        const found = state.youthCache.find(y => y.id === num);
        return found ? found.name : (num ? `Member #${num}` : '');
    }

    // ----------------------------------------------------------------------
    // 1. QUICK FILL TOOLBAR MOUNTING INSIDE #analyticsTabRoles
    // ----------------------------------------------------------------------
    function mountQuickFillToolbar() {
        const assignmentHost =
            document.getElementById('roleTabAssignmentContent') ||
            document.querySelector('#analyticsTabRoles > div');
        if (!assignmentHost) return;

        let toolbar = document.getElementById('eventRolesProToolbar');
        if (!canManageEventRoles()) {
            if (toolbar) toolbar.style.display = 'none';
            return;
        }

        if (!toolbar) {
            toolbar = document.createElement('section');
            toolbar.id = 'eventRolesProToolbar';
            toolbar.className = 'erp-toolbar';
            toolbar.innerHTML = `
                <div class="erp-toolbar-head">
                    <h4 class="erp-toolbar-title">⚡ Quick Fill Team</h4>
                    <span style="font-size:0.75rem;color:#9A3412;font-weight:700;">Templates · Copy · CSV · Batch</span>
                </div>
                <div class="erp-toolbar-grid">
                    <button type="button" class="erp-toolbar-btn" data-erp-action="open-template-modal">📋 Use Template</button>
                    <button type="button" class="erp-toolbar-btn" data-erp-action="open-copy-modal">📑 Copy Event</button>
                    <button type="button" class="erp-toolbar-btn" data-erp-action="open-csv-modal">📤 Import CSV</button>
                    <button type="button" class="erp-toolbar-btn" data-erp-action="open-multi-modal">➕ Multi-Assign</button>
                </div>
            `;
            toolbar.addEventListener('click', (evt) => {
                const btn = evt.target.closest('[data-erp-action]');
                if (!btn) return;
                const action = btn.getAttribute('data-erp-action');
                if (action === 'open-template-modal') openModal('template');
                else if (action === 'open-copy-modal') openModal('copy');
                else if (action === 'open-csv-modal') openModal('csv');
                else if (action === 'open-multi-modal') openModal('multi');
            });

            const assignControls = document.getElementById('eventRoleAssignControls');
            if (assignControls && assignControls.parentNode === assignmentHost) {
                assignmentHost.insertBefore(toolbar, assignControls);
            } else {
                assignmentHost.prepend(toolbar);
            }
        }

        toolbar.style.display = 'block';
    }

    function ensureModalOverlay() {
        let overlay = document.getElementById('eventRolesProModal');
        if (overlay) return overlay;

        overlay = document.createElement('div');
        overlay.id = 'eventRolesProModal';
        overlay.className = 'erp-modal-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'erpModalTitle');
        document.body.appendChild(overlay);
        bindModalEvents(overlay);
        return overlay;
    }

    function refreshEventRolesList() {
        if (state.activeEventId && typeof window.loadEventRoles === 'function') {
            window.loadEventRoles(state.activeEventId);
        }
    }

    // ----------------------------------------------------------------------
    // 2. OPEN / CLOSE MODAL
    // ----------------------------------------------------------------------
    async function openModal(mode) {
        if (!state.activeEventId) {
            showToast('Open an event first to assign roles.', true);
            return;
        }
        const overlay = ensureModalOverlay();
        state.modalMode = mode;
        state.busy = false;
        overlay.classList.add('active');

        renderModalLoading();

        try {
            await ensureYouthCache();
            if (mode === 'template') {
                await fetchTemplates();
                if (!state.selectedTemplateId && state.templates.length > 0) {
                    selectTemplate(state.templates[0].id);
                } else if (state.selectedTemplateId) {
                    const exists = state.templates.some(t => t.id === state.selectedTemplateId);
                    if (exists) selectTemplate(state.selectedTemplateId);
                    else if (state.templates.length > 0) selectTemplate(state.templates[0].id);
                }
            } else if (mode === 'copy') {
                await ensureEventsCache();
                state.copySourceEventId = '';
                state.copyPreview = null;
            } else if (mode === 'csv') {
                state.csvPreview = null;
            } else if (mode === 'multi') {
                if (state.multiRows.length === 0) {
                    state.multiRows = createEmptyMultiRows(5);
                }
            }
        } catch (err) {
            showToast(err.message || 'Unable to load Event Roles helper.', true);
        }

        renderModal();
    }

    function closeModal() {
        const overlay = document.getElementById('eventRolesProModal');
        if (overlay) overlay.classList.remove('active');
        state.modalMode = null;
        state.busy = false;
    }

    function selectTemplate(templateId) {
        const tpl = state.templates.find(t => Number(t.id) === Number(templateId));
        if (!tpl) {
            state.selectedTemplateId = null;
            state.templateSlots = [];
            return;
        }
        state.selectedTemplateId = tpl.id;
        state.templateSlots = (tpl.roles || []).map((r, idx) => {
            const defId = r.default_youth_id ? Number(r.default_youth_id) : null;
            return {
                idx,
                role_name: r.role_name || '',
                sub_role: r.sub_role || '',
                youth_id: defId,
                youth_name: defId ? getYouthNameById(defId) : '',
                query: ''
            };
        });
    }

    function createEmptyMultiRows(count) {
        const rows = [];
        for (let i = 0; i < count; i += 1) {
            rows.push({
                role_name: '',
                sub_role: '',
                youth_id: null,
                youth_name: '',
                query: ''
            });
        }
        return rows;
    }

    // ----------------------------------------------------------------------
    // 3. RENDERERS
    // ----------------------------------------------------------------------
    function renderModalLoading() {
        const overlay = document.getElementById('eventRolesProModal');
        if (!overlay) return;
        overlay.innerHTML = `
            <div class="erp-modal-dialog">
                <div class="erp-modal-header">
                    <div class="erp-modal-title-wrap">
                        <h3 id="erpModalTitle" class="erp-modal-title">Loading Event Roles…</h3>
                    </div>
                    <button type="button" class="erp-modal-close" data-erp-modal="close" aria-label="Close">✕</button>
                </div>
                <div class="erp-modal-body">
                    <div class="ec-empty">Preparing team tools…</div>
                </div>
            </div>
        `;
    }

    function renderMemberPickerHtml(prefix, rowIndex, youthId, youthName, query) {
        if (youthId) {
            return `
                <div class="erp-selected-chip">
                    <span>👤 ${escapeHtml(youthName || getYouthNameById(youthId))}</span>
                    <button type="button" class="erp-chip-clear" data-erp-clear-member="${escapeHtml(prefix)}:${escapeHtml(rowIndex)}" aria-label="Clear member">×</button>
                </div>
            `;
        }
        const q = String(query || '').trim().toLowerCase();
        let dropdownHtml = '';
        if (q.length >= 1) {
            const matches = state.youthCache
                .filter(y => y.name.toLowerCase().includes(q))
                .slice(0, 8);
            dropdownHtml = `
                <div class="erp-member-dropdown">
                    ${matches.length === 0
                        ? '<div style="padding:9px 12px;font-size:0.84rem;color:#64748B;">No member matches</div>'
                        : matches.map(m => `
                            <button type="button" class="erp-member-opt"
                                data-erp-pick-member="${escapeHtml(prefix)}:${escapeHtml(rowIndex)}"
                                data-erp-youth-id="${escapeHtml(m.id)}"
                                data-erp-youth-name="${escapeHtml(m.name)}">
                                ${escapeHtml(m.name)}
                            </button>
                        `).join('')}
                </div>
            `;
        }
        return `
            <div class="erp-member-picker">
                <input type="text" class="erp-input"
                    data-erp-member-search="${escapeHtml(prefix)}:${escapeHtml(rowIndex)}"
                    placeholder="Type member name to assign…"
                    value="${escapeHtml(query || '')}"
                    autocomplete="off">
                ${dropdownHtml}
            </div>
        `;
    }

    function renderModal() {
        const overlay = document.getElementById('eventRolesProModal');
        if (!overlay || !state.modalMode) return;

        let title = '';
        let subtitle = `${state.activeEventName || 'Event'}${state.activeEventDate ? ` · ${state.activeEventDate}` : ''}`;
        let bodyHtml = '';
        let footerHtml = '';

        if (state.modalMode === 'template') {
            title = '📋 Crew Role Templates';
            const filledCount = state.templateSlots.filter(s => s.youth_id && s.role_name.trim()).length;
            bodyHtml = renderTemplateModeBody();
            footerHtml = `
                <button type="button" class="erp-btn" data-erp-modal="close">Cancel</button>
                <button type="button" class="erp-btn erp-btn-primary" data-erp-modal="assign-template" ${state.busy || filledCount === 0 ? 'disabled' : ''}>
                    ${state.busy ? 'Assigning…' : `✅ Assign All Filled Slots (${filledCount})`}
                </button>
            `;
        } else if (state.modalMode === 'copy') {
            title = '📑 Copy Team From Previous Event';
            const eligibleCount = state.copyPreview && Array.isArray(state.copyPreview.to_import)
                ? state.copyPreview.to_import.length
                : 0;
            bodyHtml = renderCopyModeBody();
            footerHtml = `
                <button type="button" class="erp-btn" data-erp-modal="close">Cancel</button>
                <button type="button" class="erp-btn erp-btn-primary" data-erp-modal="commit-copy" ${state.busy || !state.copySourceEventId || eligibleCount === 0 ? 'disabled' : ''}>
                    ${state.busy ? 'Copying…' : `📑 Copy Team (${eligibleCount})`}
                </button>
            `;
        } else if (state.modalMode === 'csv') {
            title = '📤 Bulk Import Event Roles (CSV)';
            const readyCount = state.csvPreview && Array.isArray(state.csvPreview.rows)
                ? state.csvPreview.rows.filter(r => r.matched_youth_id && r.role_name && r.status !== 'blocked' && r.status !== 'duplicate').length
                : 0;
            bodyHtml = renderCsvModeBody();
            footerHtml = `
                <button type="button" class="erp-btn" data-erp-modal="close">Cancel</button>
                <button type="button" class="erp-btn erp-btn-primary" data-erp-modal="commit-csv" ${state.busy || readyCount === 0 ? 'disabled' : ''}>
                    ${state.busy ? 'Importing…' : `📤 Import Matched Roles (${readyCount})`}
                </button>
            `;
        } else if (state.modalMode === 'multi') {
            title = '➕ Multi-Assign Crew Builder';
            const filledCount = state.multiRows.filter(r => r.youth_id && r.role_name.trim()).length;
            bodyHtml = renderMultiModeBody();
            footerHtml = `
                <button type="button" class="erp-btn" data-erp-modal="close">Cancel</button>
                <button type="button" class="erp-btn erp-btn-primary" data-erp-modal="commit-multi" ${state.busy || filledCount === 0 ? 'disabled' : ''}>
                    ${state.busy ? 'Saving…' : `💾 Save All Filled Roles (${filledCount})`}
                </button>
            `;
        }

        overlay.innerHTML = `
            <div class="erp-modal-dialog">
                <div class="erp-modal-header">
                    <div class="erp-modal-title-wrap">
                        <h3 id="erpModalTitle" class="erp-modal-title">${escapeHtml(title)}</h3>
                        <div class="erp-modal-subtitle">${escapeHtml(subtitle)}</div>
                    </div>
                    <button type="button" class="erp-modal-close" data-erp-modal="close" aria-label="Close">✕</button>
                </div>
                <div class="erp-modal-body">
                    ${bodyHtml}
                </div>
                <div class="erp-modal-footer">
                    ${footerHtml}
                </div>
            </div>
        `;
    }

    function renderTemplateModeBody() {
        const templatesListHtml = state.templates.length === 0
            ? '<div class="ec-empty">No templates found yet.</div>'
            : `<div class="erp-template-pills">${state.templates.map(tpl => {
                const isSelected = Number(tpl.id) === Number(state.selectedTemplateId);
                return `
                    <div class="erp-template-item ${isSelected ? 'active' : ''}">
                        <button type="button" style="flex:1;text-align:left;background:none;border:none;cursor:pointer;padding:0;" data-erp-select-template="${escapeHtml(tpl.id)}">
                            <div style="font-weight:800;font-size:0.9rem;color:#0F172A;">${escapeHtml(tpl.name)}</div>
                            <div style="font-size:0.78rem;color:#64748B;">${escapeHtml((tpl.roles || []).length)} role slots${tpl.description ? ` · ${escapeHtml(tpl.description)}` : ''}</div>
                        </button>
                        ${tpl.created_by !== 'System' ? `
                            <button type="button" class="erp-btn erp-btn-danger" style="min-height:32px;padding:4px 8px;font-size:0.74rem;" data-erp-delete-template="${escapeHtml(tpl.id)}" aria-label="Delete template">🗑️</button>
                        ` : ''}
                    </div>
                `;
            }).join('')}</div>`;

        const slotsHtml = state.templateSlots.length === 0
            ? ''
            : `
                <section class="erp-modal-card">
                    <h4 style="margin:0 0 10px;font-size:0.92rem;color:#0F172A;">Fill Crew Slots (leave unused slots blank)</h4>
                    <div class="ec-list">
                        ${state.templateSlots.map((slot, idx) => `
                            <div class="erp-slot-card">
                                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
                                    <strong style="font-size:0.9rem;color:#0F172A;">${escapeHtml(slot.role_name)}</strong>
                                    ${slot.sub_role ? `<span class="ec-badge ec-badge-purple">${escapeHtml(slot.sub_role)}</span>` : ''}
                                </div>
                                ${renderMemberPickerHtml('tpl', idx, slot.youth_id, slot.youth_name, slot.query)}
                            </div>
                        `).join('')}
                    </div>
                </section>
            `;

        const saveCurrentHtml = `
            <section class="erp-modal-card">
                <h4 style="margin:0 0 8px;font-size:0.9rem;color:#9A3412;">💾 Save Current Event Team as New Template</h4>
                <div class="erp-form-grid">
                    <input type="text" class="erp-input" data-erp-tpl-field="name" placeholder="Template name (e.g. Easter Concert Crew)" value="${escapeHtml(state.saveTplName)}">
                    <input type="text" class="erp-input" data-erp-tpl-field="desc" placeholder="Short description (optional)" value="${escapeHtml(state.saveTplDesc)}">
                </div>
                <div style="display:flex;justify-content:flex-end;margin-top:8px;">
                    <button type="button" class="erp-btn erp-btn-soft" data-erp-modal="save-current-template" ${state.busy ? 'disabled' : ''}>💾 Save Current Team</button>
                </div>
            </section>
        `;

        return `
            <section class="erp-modal-card">
                <h4 style="margin:0 0 10px;font-size:0.92rem;color:#0F172A;">Choose a Template</h4>
                ${templatesListHtml}
            </section>
            ${slotsHtml}
            ${saveCurrentHtml}
        `;
    }

    function renderCopyModeBody() {
        const otherEvents = state.eventsCache
            .filter(e => Number(e.id) !== Number(state.activeEventId))
            .sort((a, b) => String(b.event_date || '').localeCompare(String(a.event_date || '')));

        let previewHtml = '';
        if (state.copyPreview) {
            const p = state.copyPreview;
            const toImport = Array.isArray(p.to_import) ? p.to_import : [];
            const conflicts = Array.isArray(p.blockout_conflicts) ? p.blockout_conflicts : [];
            previewHtml = `
                <section class="erp-modal-card">
                    <div class="ec-badge-row" style="margin-bottom:10px;">
                        <span class="ec-badge ec-badge-green">✅ Ready to copy: ${escapeHtml(toImport.length)}</span>
                        <span class="ec-badge ec-badge-slate">Skipped duplicates: ${escapeHtml(p.skipped_duplicates || 0)}</span>
                        ${conflicts.length > 0 ? `<span class="ec-badge ec-badge-red">⚠️ Blockout conflicts: ${escapeHtml(conflicts.length)}</span>` : ''}
                    </div>
                    ${conflicts.length > 0 ? `
                        <div class="erp-conflict-box" style="margin-bottom:10px;">
                            <strong>Blocked out on ${escapeHtml(state.activeEventDate || 'target date')} (will be skipped cleanly):</strong>
                            ${conflicts.map(c => `<div style="margin-top:4px;">• ${escapeHtml(c.name)} (${escapeHtml(c.role_name)}) — ${escapeHtml(c.reason)}</div>`).join('')}
                        </div>
                    ` : ''}
                    ${toImport.length === 0
                        ? '<div class="ec-empty">No new eligible roles to copy from this event.</div>'
                        : `<div class="ec-list">${toImport.map(item => `
                            <div class="erp-slot-card" style="padding:10px 12px;">
                                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                                    <strong style="font-size:0.9rem;">${escapeHtml(item.name)}</strong>
                                    <span class="ec-badge ec-badge-purple">${escapeHtml(item.role_name)}${item.sub_role ? ` | ${escapeHtml(item.sub_role)}` : ''}</span>
                                </div>
                            </div>
                        `).join('')}</div>`}
                </section>
            `;
        }

        return `
            <section class="erp-modal-card">
                <label style="display:block;font-size:0.84rem;font-weight:800;color:#0F172A;margin-bottom:6px;">Select Previous Event to Copy From</label>
                <select class="erp-select" data-erp-copy-source>
                    <option value="">— Choose an event —</option>
                    ${otherEvents.map(ev => `
                        <option value="${escapeHtml(ev.id)}" ${String(state.copySourceEventId) === String(ev.id) ? 'selected' : ''}>
                            ${escapeHtml(ev.name)} (${escapeHtml(ev.event_date || 'No date')})
                        </option>
                    `).join('')}
                </select>
                <p style="margin:8px 0 0;font-size:0.8rem;color:#64748B;">
                    Automatically skips anyone already assigned and flags any member with a blockout date on ${escapeHtml(state.activeEventDate || 'this event date')}.
                </p>
            </section>
            ${previewHtml}
        `;
    }

    function renderCsvModeBody() {
        let previewHtml = '';
        if (state.csvPreview && Array.isArray(state.csvPreview.rows)) {
            const rows = state.csvPreview.rows;
            const s = state.csvPreview.summary || {};
            previewHtml = `
                <section class="erp-modal-card">
                    <h4 style="margin:0 0 8px;font-size:0.92rem;color:#0F172A;">Match Preview (${escapeHtml(rows.length)} rows)</h4>
                    <div class="ec-badge-row" style="margin-bottom:10px;">
                        <span class="ec-badge ec-badge-green">✅ Matched: ${escapeHtml(s.matched || 0)}</span>
                        <span class="ec-badge ec-badge-yellow">⚠️ Needs Pick: ${escapeHtml((s.ambiguous || 0) + (s.unmatched || 0))}</span>
                        <span class="ec-badge ec-badge-red">🚫 Blocked: ${escapeHtml(s.blocked || 0)}</span>
                        <span class="ec-badge ec-badge-slate">Duplicate: ${escapeHtml(s.duplicate || 0)}</span>
                    </div>
                    <div class="ec-list">
                        ${rows.map((row, idx) => {
                            let badge = '<span class="ec-badge ec-badge-green">✅ Matched</span>';
                            if (row.status === 'blocked') badge = `<span class="ec-badge ec-badge-red">🚫 Blocked: ${escapeHtml(row.blockout_reason || 'Unavailable')}</span>`;
                            else if (row.status === 'duplicate') badge = '<span class="ec-badge ec-badge-slate">Duplicate (Skipped)</span>';
                            else if (row.status === 'ambiguous') badge = '<span class="ec-badge ec-badge-yellow">⚠️ Ambiguous — Pick Member</span>';
                            else if (row.status === 'unmatched') badge = '<span class="ec-badge ec-badge-yellow">⚠️ Unmatched — Pick Member</span>';

                            const needsInlinePicker = row.status === 'ambiguous' || row.status === 'unmatched';
                            const suggestions = Array.isArray(row.suggestions) ? row.suggestions : [];

                            return `
                                <div class="erp-csv-card">
                                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                                        <div>
                                            <strong style="font-size:0.9rem;color:#0F172A;">${escapeHtml(row.role_name || '(Missing Role)')}</strong>
                                            ${row.sub_role ? `<span style="font-size:0.8rem;color:#64748B;"> · ${escapeHtml(row.sub_role)}</span>` : ''}
                                            <div style="font-size:0.78rem;color:#475569;">CSV Name: <strong>${escapeHtml(row.input_name || '—')}</strong>${row.matched_name ? ` → ${escapeHtml(row.matched_name)}` : ''}</div>
                                        </div>
                                        ${badge}
                                    </div>
                                    ${needsInlinePicker ? `
                                        <div style="margin-top:6px;">
                                            <select class="erp-select" data-erp-csv-fix="${escapeHtml(idx)}">
                                                <option value="">— Fix typo: select member (or leave skipped) —</option>
                                                ${suggestions.length > 0 ? `<optgroup label="Closest Suggestions">${suggestions.map(sg => `<option value="${escapeHtml(sg.youth_id)}" ${String(row.matched_youth_id || '') === String(sg.youth_id) ? 'selected' : ''}>${escapeHtml(sg.name)}</option>`).join('')}</optgroup>` : ''}
                                                <optgroup label="All Members">
                                                    ${state.youthCache.map(y => `<option value="${escapeHtml(y.id)}" ${String(row.matched_youth_id || '') === String(y.id) ? 'selected' : ''}>${escapeHtml(y.name)}</option>`).join('')}
                                                </optgroup>
                                            </select>
                                        </div>
                                    ` : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>
                </section>
            `;
        }

        return `
            <section class="erp-modal-card">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                    <span style="font-size:0.86rem;font-weight:700;color:#334155;">Columns: <code>role_name,sub_role,member_name</code></span>
                    <a class="erp-btn erp-btn-soft" href="/api/event-roles/csv-template" download="fog-event-roles-template.csv">📥 Download CSV Template</a>
                </div>
                <div style="margin-bottom:10px;">
                    <label style="display:block;font-size:0.8rem;font-weight:700;color:#475569;margin-bottom:4px;">Upload .csv File</label>
                    <input type="file" accept=".csv,text/csv" class="erp-input" data-erp-csv-file>
                </div>
                <div>
                    <label style="display:block;font-size:0.8rem;font-weight:700;color:#475569;margin-bottom:4px;">Or Paste CSV Rows</label>
                    <textarea class="erp-textarea" data-erp-csv-text placeholder="role_name,sub_role,member_name&#10;Worship Lead,Seraphs,Juan Dela Cruz">${escapeHtml(state.csvText)}</textarea>
                </div>
                <div style="display:flex;justify-content:flex-end;margin-top:10px;">
                    <button type="button" class="erp-btn erp-btn-primary" data-erp-modal="preview-csv" ${state.busy ? 'disabled' : ''}>🔍 Preview Matches</button>
                </div>
            </section>
            ${previewHtml}
        `;
    }

    function renderMultiModeBody() {
        const datalistHtml = `
            <datalist id="erpCommonRolesList">
                ${COMMON_ROLES.map(r => `<option value="${escapeHtml(r)}"></option>`).join('')}
            </datalist>
        `;

        return `
            ${datalistHtml}
            <section class="erp-modal-card">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                    <span style="font-size:0.86rem;font-weight:700;color:#334155;">Add multiple roles quickly and save them in one atomic batch.</span>
                    <button type="button" class="erp-btn erp-btn-soft" data-erp-modal="add-multi-row">➕ Add Row</button>
                </div>
                <div class="ec-list">
                    ${state.multiRows.map((row, idx) => `
                        <div class="erp-slot-card">
                            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                                <span style="font-size:0.78rem;font-weight:800;color:#64748B;">Slot #${escapeHtml(idx + 1)}</span>
                                ${state.multiRows.length > 1 ? `<button type="button" class="erp-btn erp-btn-danger" style="min-height:28px;padding:2px 8px;font-size:0.74rem;" data-erp-remove-multi="${escapeHtml(idx)}">Remove</button>` : ''}
                            </div>
                            <div class="erp-form-grid" style="margin-bottom:8px;">
                                <input type="text" list="erpCommonRolesList" class="erp-input" data-erp-multi-role="${escapeHtml(idx)}" placeholder="Primary Role *" value="${escapeHtml(row.role_name)}">
                                <input type="text" class="erp-input" data-erp-multi-sub="${escapeHtml(idx)}" placeholder="Sub-Role / Team (optional)" value="${escapeHtml(row.sub_role)}">
                            </div>
                            ${renderMemberPickerHtml('multi', idx, row.youth_id, row.youth_name, row.query)}
                        </div>
                    `).join('')}
                </div>
            </section>
        `;
    }

    // ----------------------------------------------------------------------
    // 4. MODAL DELEGATED EVENT HANDLERS
    // ----------------------------------------------------------------------
    function bindModalEvents(overlay) {
        overlay.addEventListener('click', async (evt) => {
            if (evt.target === overlay) {
                closeModal();
                return;
            }

            const selectTplBtn = evt.target.closest('[data-erp-select-template]');
            if (selectTplBtn) {
                selectTemplate(selectTplBtn.getAttribute('data-erp-select-template'));
                renderModal();
                return;
            }

            const delTplBtn = evt.target.closest('[data-erp-delete-template]');
            if (delTplBtn) {
                const tplId = Number(delTplBtn.getAttribute('data-erp-delete-template'));
                const doDelete = async () => {
                    try {
                        const res = await fetch(`/api/event-roles/templates/${tplId}`, {
                            method: 'DELETE',
                            credentials: 'same-origin'
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok || !data.success) throw new Error(data.error || 'Could not delete template.');
                        showToast('Template deleted.');
                        await fetchTemplates();
                        if (state.templates.length > 0) selectTemplate(state.templates[0].id);
                        else selectTemplate(null);
                        renderModal();
                    } catch (err) {
                        showToast(err.message || 'Delete failed.', true);
                    }
                };
                if (typeof window.triggerActionConfirmation === 'function') {
                    window.triggerActionConfirmation('Delete this reusable event role template?', doDelete);
                } else {
                    await doDelete();
                }
                return;
            }

            const pickBtn = evt.target.closest('[data-erp-pick-member]');
            if (pickBtn) {
                const [prefix, idxStr] = (pickBtn.getAttribute('data-erp-pick-member') || '').split(':');
                const idx = Number(idxStr);
                const yid = Number(pickBtn.getAttribute('data-erp-youth-id'));
                const yname = pickBtn.getAttribute('data-erp-youth-name') || '';
                const targetList = prefix === 'tpl' ? state.templateSlots : state.multiRows;
                if (targetList[idx]) {
                    targetList[idx].youth_id = yid;
                    targetList[idx].youth_name = yname;
                    targetList[idx].query = '';
                    renderModal();
                }
                return;
            }

            const clearBtn = evt.target.closest('[data-erp-clear-member]');
            if (clearBtn) {
                const [prefix, idxStr] = (clearBtn.getAttribute('data-erp-clear-member') || '').split(':');
                const idx = Number(idxStr);
                const targetList = prefix === 'tpl' ? state.templateSlots : state.multiRows;
                if (targetList[idx]) {
                    targetList[idx].youth_id = null;
                    targetList[idx].youth_name = '';
                    targetList[idx].query = '';
                    renderModal();
                }
                return;
            }

            const removeMultiBtn = evt.target.closest('[data-erp-remove-multi]');
            if (removeMultiBtn) {
                const idx = Number(removeMultiBtn.getAttribute('data-erp-remove-multi'));
                state.multiRows.splice(idx, 1);
                renderModal();
                return;
            }

            const actionBtn = evt.target.closest('[data-erp-modal]');
            if (!actionBtn) return;
            const action = actionBtn.getAttribute('data-erp-modal');

            if (action === 'close') {
                closeModal();
                return;
            }

            if (action === 'add-multi-row') {
                state.multiRows.push(...createEmptyMultiRows(1));
                renderModal();
                return;
            }

            if (action === 'save-current-template') {
                const name = state.saveTplName.trim();
                if (name.length < 2) {
                    showToast('Enter a template name first.', true);
                    return;
                }
                state.busy = true;
                renderModal();
                try {
                    const res = await fetch('/api/event-roles/templates', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify({
                            name,
                            description: state.saveTplDesc.trim(),
                            source_event_id: state.activeEventId
                        })
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Could not save template.');
                    state.saveTplName = '';
                    state.saveTplDesc = '';
                    await fetchTemplates();
                    if (data.template && data.template.id) selectTemplate(data.template.id);
                    showToast(`Saved template "${data.template.name}"!`);
                } catch (err) {
                    showToast(err.message || 'Unable to save template.', true);
                } finally {
                    state.busy = false;
                    renderModal();
                }
                return;
            }

            if (action === 'assign-template') {
                const assignments = state.templateSlots
                    .filter(s => s.youth_id && s.role_name.trim())
                    .map(s => ({
                        youth_id: s.youth_id,
                        role_name: s.role_name.trim(),
                        sub_role: s.sub_role.trim()
                    }));
                await runBulkAssign(assignments);
                return;
            }

            if (action === 'commit-copy') {
                if (!state.copySourceEventId) return;
                state.busy = true;
                renderModal();
                try {
                    const res = await fetch(`/api/events/${state.activeEventId}/roles/copy-from`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify({ source_event_id: Number(state.copySourceEventId) })
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Unable to copy team.');
                    const conflictCount = (data.blockout_conflicts || []).length;
                    showToast(`Copied ${data.imported} role(s)! Skipped ${data.skipped_duplicates} dup(s), ${conflictCount} blockout(s).`);
                    refreshEventRolesList();
                    closeModal();
                } catch (err) {
                    showToast(err.message || 'Copy failed.', true);
                    state.busy = false;
                    renderModal();
                }
                return;
            }

            if (action === 'preview-csv') {
                if (!state.csvText.trim()) {
                    showToast('Upload a CSV file or paste CSV rows first.', true);
                    return;
                }
                state.busy = true;
                renderModal();
                try {
                    const res = await fetch(`/api/events/${state.activeEventId}/roles/import-preview`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify({ csvText: state.csvText })
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data.success) throw new Error(data.error || 'Could not parse CSV.');
                    state.csvPreview = data;
                } catch (err) {
                    showToast(err.message || 'CSV preview failed.', true);
                } finally {
                    state.busy = false;
                    renderModal();
                }
                return;
            }

            if (action === 'commit-csv') {
                const rows = state.csvPreview && Array.isArray(state.csvPreview.rows) ? state.csvPreview.rows : [];
                const assignments = rows
                    .filter(r => r.matched_youth_id && r.role_name && r.status !== 'blocked' && r.status !== 'duplicate')
                    .map(r => ({
                        youth_id: Number(r.matched_youth_id),
                        role_name: String(r.role_name).trim(),
                        sub_role: String(r.sub_role || '').trim()
                    }));
                await runBulkAssign(assignments);
                return;
            }

            if (action === 'commit-multi') {
                const assignments = state.multiRows
                    .filter(r => r.youth_id && r.role_name.trim())
                    .map(r => ({
                        youth_id: r.youth_id,
                        role_name: r.role_name.trim(),
                        sub_role: r.sub_role.trim()
                    }));
                const ok = await runBulkAssign(assignments);
                if (ok) state.multiRows = createEmptyMultiRows(5);
            }
        });

        overlay.addEventListener('input', (evt) => {
            const memberSearch = evt.target.closest('[data-erp-member-search]');
            if (memberSearch) {
                const [prefix, idxStr] = (memberSearch.getAttribute('data-erp-member-search') || '').split(':');
                const idx = Number(idxStr);
                const targetList = prefix === 'tpl' ? state.templateSlots : state.multiRows;
                if (targetList[idx]) {
                    targetList[idx].query = memberSearch.value;
                    // Update only the dropdown without losing input focus
                    const picker = memberSearch.closest('.erp-member-picker');
                    if (picker) {
                        const existingDrop = picker.querySelector('.erp-member-dropdown');
                        if (existingDrop) existingDrop.remove();
                        const q = memberSearch.value.trim().toLowerCase();
                        if (q.length >= 1) {
                            const matches = state.youthCache
                                .filter(y => y.name.toLowerCase().includes(q))
                                .slice(0, 8);
                            const drop = document.createElement('div');
                            drop.className = 'erp-member-dropdown';
                            drop.innerHTML = matches.length === 0
                                ? '<div style="padding:9px 12px;font-size:0.84rem;color:#64748B;">No member matches</div>'
                                : matches.map(m => `
                                    <button type="button" class="erp-member-opt"
                                        data-erp-pick-member="${escapeHtml(prefix)}:${escapeHtml(idx)}"
                                        data-erp-youth-id="${escapeHtml(m.id)}"
                                        data-erp-youth-name="${escapeHtml(m.name)}">
                                        ${escapeHtml(m.name)}
                                    </button>
                                `).join('');
                            picker.appendChild(drop);
                        }
                    }
                }
                return;
            }

            const tplField = evt.target.closest('[data-erp-tpl-field]');
            if (tplField) {
                const key = tplField.getAttribute('data-erp-tpl-field');
                if (key === 'name') state.saveTplName = tplField.value;
                else if (key === 'desc') state.saveTplDesc = tplField.value;
                return;
            }

            const csvTa = evt.target.closest('[data-erp-csv-text]');
            if (csvTa) {
                state.csvText = csvTa.value;
                return;
            }

            const multiRole = evt.target.closest('[data-erp-multi-role]');
            if (multiRole) {
                const idx = Number(multiRole.getAttribute('data-erp-multi-role'));
                if (state.multiRows[idx]) state.multiRows[idx].role_name = multiRole.value;
                updateFooterCountOnly(overlay);
                return;
            }

            const multiSub = evt.target.closest('[data-erp-multi-sub]');
            if (multiSub) {
                const idx = Number(multiSub.getAttribute('data-erp-multi-sub'));
                if (state.multiRows[idx]) state.multiRows[idx].sub_role = multiSub.value;
            }
        });

        overlay.addEventListener('change', async (evt) => {
            const copySel = evt.target.closest('[data-erp-copy-source]');
            if (copySel) {
                state.copySourceEventId = copySel.value;
                state.copyPreview = null;
                if (state.copySourceEventId) {
                    state.busy = true;
                    renderModal();
                    try {
                        const res = await fetch(`/api/events/${state.activeEventId}/roles/copy-from`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            credentials: 'same-origin',
                            body: JSON.stringify({
                                source_event_id: Number(state.copySourceEventId),
                                preview_only: true
                            })
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok || !data.success) throw new Error(data.error || 'Preview failed.');
                        state.copyPreview = data;
                    } catch (err) {
                        showToast(err.message || 'Unable to preview event team.', true);
                    } finally {
                        state.busy = false;
                        renderModal();
                    }
                } else {
                    renderModal();
                }
                return;
            }

            const csvFile = evt.target.closest('[data-erp-csv-file]');
            if (csvFile && csvFile.files && csvFile.files[0]) {
                try {
                    const text = await csvFile.files[0].text();
                    state.csvText = text;
                    renderModal();
                } catch (err) {
                    showToast('Could not read CSV file.', true);
                }
                return;
            }

            const csvFix = evt.target.closest('[data-erp-csv-fix]');
            if (csvFix && state.csvPreview && Array.isArray(state.csvPreview.rows)) {
                const idx = Number(csvFix.getAttribute('data-erp-csv-fix'));
                const row = state.csvPreview.rows[idx];
                if (row) {
                    const yid = csvFix.value ? Number(csvFix.value) : null;
                    row.matched_youth_id = yid;
                    row.matched_name = yid ? getYouthNameById(yid) : null;
                    renderModal();
                }
            }
        });
    }

    function updateFooterCountOnly(overlay) {
        if (state.modalMode !== 'multi') return;
        const btn = overlay.querySelector('[data-erp-modal="commit-multi"]');
        if (!btn) return;
        const filledCount = state.multiRows.filter(r => r.youth_id && r.role_name.trim()).length;
        btn.disabled = state.busy || filledCount === 0;
        btn.textContent = state.busy ? 'Saving…' : `💾 Save All Filled Roles (${filledCount})`;
    }

    async function runBulkAssign(assignments) {
        if (!Array.isArray(assignments) || assignments.length === 0) {
            showToast('Select at least one member & role to assign.', true);
            return false;
        }
        state.busy = true;
        renderModal();
        try {
            const res = await fetch(`/api/events/${state.activeEventId}/roles/bulk-assign`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ assignments, skip_blocked: true })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) throw new Error(data.error || 'Bulk assign failed.');
            showToast(`Assigned ${data.added} role(s)! Skipped ${data.skipped_duplicates} dup(s), ${data.skipped_blocked} blocked.`);
            refreshEventRolesList();
            closeModal();
            return true;
        } catch (err) {
            showToast(err.message || 'Unable to bulk-assign roles.', true);
            state.busy = false;
            renderModal();
            return false;
        }
    }

    // ----------------------------------------------------------------------
    // 5. HOOK INTO EXISTING EVENT ANALYTICS MODAL
    // ----------------------------------------------------------------------
    function syncEventMetaFromDom(eventId) {
        state.activeEventId = Number(eventId) || state.activeEventId;
        const titleEl = document.getElementById('analyticsEventTitle');
        const metaEl = document.getElementById('analyticsEventMeta');
        if (titleEl && titleEl.textContent) state.activeEventName = titleEl.textContent.trim();
        if (metaEl && metaEl.textContent) {
            const m = metaEl.textContent.match(/(\d{4}-\d{2}-\d{2})/);
            if (m) state.activeEventDate = m[1];
        }
    }

    function wrapAnalyticsHooks() {
        if (typeof window.openAnalyticsModal === 'function' && !window.openAnalyticsModal._erpWrapped) {
            const origOpen = window.openAnalyticsModal;
            const wrapped = async function (eventId) {
                const res = await origOpen.apply(this, arguments);
                syncEventMetaFromDom(eventId);
                mountQuickFillToolbar();
                return res;
            };
            wrapped._erpWrapped = true;
            window.openAnalyticsModal = wrapped;
        }

        if (typeof window.loadEventRoles === 'function' && !window.loadEventRoles._erpWrapped) {
            const origLoad = window.loadEventRoles;
            const wrapped = async function (eventId) {
                syncEventMetaFromDom(eventId);
                const res = await origLoad.apply(this, arguments);
                mountQuickFillToolbar();
                return res;
            };
            wrapped._erpWrapped = true;
            window.loadEventRoles = wrapped;
        }

        if (typeof window.openEditEventRoleModal === 'function' && !window.openEditEventRoleModal._erpZWrapped) {
            const origEditRole = window.openEditEventRoleModal;
            const wrapped = function () {
                const res = origEditRole.apply(this, arguments);
                const modal = document.getElementById('editEventRoleModal');
                if (modal) modal.style.setProperty('z-index', '10200', 'important');
                return res;
            };
            wrapped._erpZWrapped = true;
            window.openEditEventRoleModal = wrapped;
        }

        if (typeof window.triggerActionConfirmation === 'function' && !window.triggerActionConfirmation._erpZWrapped) {
            const origConfirm = window.triggerActionConfirmation;
            const wrapped = function () {
                const res = origConfirm.apply(this, arguments);
                const modal = document.getElementById('confirmModal');
                if (modal) modal.style.setProperty('z-index', '110000', 'important');
                return res;
            };
            wrapped._erpZWrapped = true;
            window.triggerActionConfirmation = wrapped;
        }
    }

    function init() {
        wrapAnalyticsHooks();
        window.addEventListener('load', () => {
            wrapAnalyticsHooks();
        });
        setTimeout(wrapAnalyticsHooks, 300);
    }

    const EventRolesPro = {
        openModal,
        closeModal,
        refreshToolbar: mountQuickFillToolbar,
        escapeHtml
    };

    window.EventRolesPro = EventRolesPro;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})(window, document);
