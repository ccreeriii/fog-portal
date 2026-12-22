/* ==========================================================================
   FOG Portal v140 — Minimalist Profile Helper & Metadata-Only Form Badges
   Zero inline onclick · Strict escapeHtml() · Delegated data-* handlers
   ========================================================================== */
(function (window, document) {
    'use strict';

    const state = {
        myFormsRequestSeq: 0,
        dirFormsRequestSeq: 0
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatShortDate(isoValue) {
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

    function renderFormBadgesHtml(forms) {
        if (!Array.isArray(forms) || forms.length === 0) {
            return '<p class="fp-empty-muted">No form submissions recorded yet.</p>';
        }
        return forms.map((item) => {
            const title = item && item.title ? String(item.title) : 'Form';
            const dateLabel = formatShortDate(item && item.submitted_at);
            const count = Number(item && item.submission_count ? item.submission_count : 1);
            return `
                <span class="fp-form-badge">
                    <span aria-hidden="true">✓</span>
                    <span class="fp-form-badge-title">${escapeHtml(title)}</span>
                    ${dateLabel ? `<span class="fp-form-badge-date">· ${escapeHtml(dateLabel)}</span>` : ''}
                    ${count > 1 ? `<span class="fp-form-badge-count">×${escapeHtml(count)}</span>` : ''}
                </span>
            `;
        }).join('');
    }

    function renderQrIntoBox(containerEl, codeValue, downloadBtnEl, filename) {
        if (!containerEl) return;
        const text = String(codeValue || '').trim();
        if (!text) {
            containerEl.innerHTML = '<span class="fp-empty-muted">No Check-In QR assigned yet.</span>';
            if (downloadBtnEl) downloadBtnEl.style.display = 'none';
            return;
        }

        if (window.QRCode && typeof window.QRCode.toCanvas === 'function') {
            const canvas = document.createElement('canvas');
            window.QRCode.toCanvas(
                canvas,
                text,
                {
                    width: 210,
                    margin: 2,
                    color: { dark: '#0F172A', light: '#FFFFFF' }
                },
                (err) => {
                    if (!err) {
                        containerEl.innerHTML = '';
                        containerEl.appendChild(canvas);
                        if (downloadBtnEl) {
                            try {
                                downloadBtnEl.href = canvas.toDataURL('image/png');
                                downloadBtnEl.download = filename || 'My-FOG-CheckIn-QR.png';
                                downloadBtnEl.style.display = 'inline-flex';
                            } catch (e) {}
                        }
                        return;
                    }
                    renderFallbackQrImg(containerEl, text, downloadBtnEl, filename);
                }
            );
            return;
        }

        renderFallbackQrImg(containerEl, text, downloadBtnEl, filename);
    }

    function renderFallbackQrImg(containerEl, text, downloadBtnEl, filename) {
        const member = window.currentMember || null;
        const offlineDataUrl = member && typeof member._offlineQrDataUrl === 'string' && member._offlineQrDataUrl.startsWith('data:image/')
            ? member._offlineQrDataUrl
            : '';
        if (offlineDataUrl) {
            containerEl.innerHTML = `<img src="${escapeHtml(offlineDataUrl)}" alt="Event Check-In QR">`;
            if (downloadBtnEl) {
                downloadBtnEl.href = offlineDataUrl;
                downloadBtnEl.download = filename || 'My-FOG-CheckIn-QR.png';
                downloadBtnEl.style.display = 'inline-flex';
            }
            return;
        }
        if ((window.navigator && window.navigator.onLine === false) || window.koinoniaAuthStatus === 'offline-readonly') {
            containerEl.innerHTML = [
                '<div class="fog-offline-guard-card" style="margin:0;padding:16px 14px;">',
                '  <div style="font-size:0.78rem;font-weight:700;color:#9A3412;margin-bottom:4px;">OFFLINE CHECK-IN PASS ID</div>',
                `  <div style="font-size:1.1rem;font-weight:800;color:#1C1917;letter-spacing:0.04em;">${escapeHtml(text)}</div>`,
                '  <p class="fog-offline-guard-copy" style="margin-top:6px;font-size:0.78rem;">Show this Pass ID at the welcome desk while offline.</p>',
                '</div>'
            ].join('');
            if (downloadBtnEl) downloadBtnEl.style.display = 'none';
            return;
        }
        const qrUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=' + encodeURIComponent(text);
        containerEl.innerHTML = `<img src="${escapeHtml(qrUrl)}" alt="Event Check-In QR">`;
        if (downloadBtnEl) {
            downloadBtnEl.href = qrUrl;
            downloadBtnEl.download = filename || 'My-FOG-CheckIn-QR.png';
            downloadBtnEl.style.display = 'inline-flex';
        }
    }

    async function fetchMemberFormParticipations(youthId) {
        const normalizedId = Number(youthId);
        if (!Number.isSafeInteger(normalizedId) || normalizedId <= 0) {
            return { ok: false, forms: [] };
        }
        try {
            const res = await fetch(`/api/forms/member/${encodeURIComponent(normalizedId)}/participations`, {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            if (!res.ok) return { ok: false, status: res.status, forms: [] };
            const data = await res.json();
            if (!data || !data.success || !Array.isArray(data.forms)) {
                return { ok: false, forms: [] };
            }
            return { ok: true, forms: data.forms };
        } catch (err) {
            return { ok: false, forms: [] };
        }
    }

    async function loadMyFormsResponded(youthId) {
        const container = document.getElementById('myFormsRespondedList');
        if (!container) return;

        const normalizedId = Number(youthId);
        if (!Number.isSafeInteger(normalizedId) || normalizedId <= 0) {
            container.innerHTML = '<p class="fp-empty-muted">No form submissions recorded yet.</p>';
            return;
        }

        const seq = ++state.myFormsRequestSeq;
        container.innerHTML = '<p class="fp-empty-muted">Loading form badges…</p>';

        const result = await fetchMemberFormParticipations(normalizedId);
        if (seq !== state.myFormsRequestSeq) return;

        if (!result.ok) {
            container.innerHTML = '<p class="fp-empty-muted">No form submissions recorded yet.</p>';
            return;
        }
        container.innerHTML = renderFormBadgesHtml(result.forms);
    }

    async function loadDirectoryModalForms(youthId, requestGeneration) {
        const modal = document.getElementById('viewProfileModal');
        const container = document.getElementById('dirModalFormsRespondedList');
        if (!modal || !container) return;

        const normalizedId = Number(youthId);
        if (!Number.isSafeInteger(normalizedId) || normalizedId <= 0) {
            container.innerHTML = '<p class="fp-empty-muted">No form submissions recorded yet.</p>';
            return;
        }

        const seq = ++state.dirFormsRequestSeq;
        container.innerHTML = '<p class="fp-empty-muted">Loading form badges…</p>';

        const result = await fetchMemberFormParticipations(normalizedId);
        if (seq !== state.dirFormsRequestSeq) return;

        const currentModal = document.getElementById('viewProfileModal');
        if (
            !currentModal ||
            !currentModal.classList.contains('active') ||
            currentModal.dataset.profileYouthId !== String(normalizedId) ||
            (requestGeneration != null && currentModal.dataset.profileRequestGeneration !== String(requestGeneration))
        ) {
            return;
        }

        const liveContainer = document.getElementById('dirModalFormsRespondedList');
        if (!liveContainer) return;

        if (!result.ok) {
            liveContainer.innerHTML = '<p class="fp-empty-muted">No form submissions recorded yet.</p>';
            return;
        }
        liveContainer.innerHTML = renderFormBadgesHtml(result.forms);
    }

    function openMyCheckinQrModal() {
        const modal = document.getElementById('myCheckinQrModal');
        if (!modal) return;
        const member = window.currentMember || null;
        const nameEl = document.getElementById('myCheckinQrMemberName');
        const codeEl = document.getElementById('myCheckinQrMemberCode');
        const qrBox = document.getElementById('myQrContainer');
        const dlBtn = document.getElementById('myDownloadQrBtn');

        const displayName = (member && member.name)
            || (document.getElementById('myProfileName') && document.getElementById('myProfileName').textContent)
            || 'Community Member';
        const qrCode = member && member.qr_code ? String(member.qr_code).trim() : '';

        if (nameEl) nameEl.textContent = displayName;
        if (codeEl) codeEl.textContent = qrCode ? `🔑 ${qrCode}` : 'No Pass ID Assigned';

        if (qrCode) {
            const safeFile = `FOG-CheckIn-${displayName.replace(/[^a-z0-9]+/gi, '-')}.png`;
            renderQrIntoBox(qrBox, qrCode, dlBtn, safeFile);
        }

        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function closeMyCheckinQrModal() {
        const modal = document.getElementById('myCheckinQrModal');
        if (!modal) return;
        modal.classList.remove('active');
        const viewModal = document.getElementById('viewProfileModal');
        if (!viewModal || !viewModal.classList.contains('active')) {
            document.body.style.overflow = '';
        }
    }

    function toggleDirectoryModalQr(btn) {
        const drawer = document.getElementById('dirModalQrDrawer');
        if (!drawer) return;
        const isHidden = drawer.hasAttribute('hidden');
        if (isHidden) {
            drawer.removeAttribute('hidden');
            btn.setAttribute('aria-expanded', 'true');
            const code = drawer.getAttribute('data-qr-code') || '';
            const memberName = drawer.getAttribute('data-member-name') || 'Member';
            const box = document.getElementById('dirModalQrBox');
            const dlBtn = document.getElementById('dirModalDownloadQrBtn');
            const safeFile = `FOG-CheckIn-${memberName.replace(/[^a-z0-9]+/gi, '-')}.png`;
            renderQrIntoBox(box, code, dlBtn, safeFile);
        } else {
            drawer.setAttribute('hidden', '');
            btn.setAttribute('aria-expanded', 'false');
        }
    }

    function switchProfileDetailTab(mode) {
        const isEdit = mode === 'edit';
        const bioEl = document.getElementById('myBioSummaryArchitect') || document.getElementById('myBioSummary');
        const bWrap = document.getElementById('myPersonalDetailsCard')
            || (bioEl && bioEl.parentElement && bioEl.parentElement.id !== 'profileTab' ? bioEl.parentElement : bioEl);
        const fWrap = document.getElementById('myEditProfileCard')
            || (document.querySelector('#profileTab form[onsubmit*="handleSelfProfileUpdate"]')?.closest('.card'));
        const btnV = document.getElementById('btnArchView');
        const btnE = document.getElementById('btnArchEdit');

        if (bWrap) bWrap.style.display = isEdit ? 'none' : 'block';
        if (fWrap) fWrap.style.display = isEdit ? 'block' : 'none';
        if (btnV) {
            btnV.classList.toggle('is-active', !isEdit);
            btnV.setAttribute('aria-selected', isEdit ? 'false' : 'true');
        }
        if (btnE) {
            btnE.classList.toggle('is-active', isEdit);
            btnE.setAttribute('aria-selected', isEdit ? 'true' : 'false');
        }
    }

    function toggleProfileAccordion(btn) {
        if (!btn) return;
        const panelId = btn.getAttribute('aria-controls');
        if (!panelId) return;
        const panel = document.getElementById(panelId);
        if (!panel) return;
        const nextExpanded = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
        if (nextExpanded) {
            panel.removeAttribute('hidden');
        } else {
            panel.setAttribute('hidden', '');
        }
    }

    function ensureProfileSectionOrder() {
        const profileTab = document.getElementById('profileTab');
        if (!profileTab) return;

        const orderedSelectors = [
            '.profile-header-card',
            '#fogQuickLoginPassCard',
            '#architectProfileTabs',
            '#myPersonalDetailsCard',
            '#myEditProfileCard',
            '#myProfileActivityTabs',
            '#myProfileTabRoles',
            '#myProfileTabSchedule',
            '#myProfileTabAttendance',
            '#myFormsRespondedCard',
            '#myLegalPrivacySection',
            '#birthdayProfilePreferences',
            '#notificationPreferencesCard',
            '#adminSettingsCard',
            '#adminBackupCard'
        ];

        let anchor = null;
        for (const selector of orderedSelectors) {
            const node = profileTab.querySelector(`:scope > ${selector}`) || document.querySelector(`#profileTab ${selector}`);
            if (!node || node.parentNode !== profileTab) continue;
            if (!anchor) {
                anchor = node;
                continue;
            }
            if (anchor.nextElementSibling !== node) {
                profileTab.insertBefore(node, anchor.nextSibling);
            }
            anchor = node;
        }
    }

    function onProfilePopulated(member) {
        if (!member || !member.id) return;
        const qrBtn = document.getElementById('myCheckinQrBtn');
        if (qrBtn) {
            qrBtn.hidden = !member.qr_code;
        }
        ensureProfileSectionOrder();
        void loadMyFormsResponded(member.id);
    }

    let delegatedBound = false;

    function bindDelegatedEvents() {
        if (delegatedBound) return;
        delegatedBound = true;

        document.addEventListener('click', (evt) => {
            const checkinOverlay = document.getElementById('myCheckinQrModal');
            if (checkinOverlay && evt.target === checkinOverlay) {
                closeMyCheckinQrModal();
                return;
            }

            const accBtn = evt.target.closest('[data-profile-accordion-toggle]');
            if (accBtn) {
                evt.preventDefault();
                toggleProfileAccordion(accBtn);
                return;
            }

            const detailTabBtn = evt.target.closest('[data-profile-detail-tab]');
            if (detailTabBtn) {
                evt.preventDefault();
                switchProfileDetailTab(detailTabBtn.getAttribute('data-profile-detail-tab'));
                return;
            }

            const actionEl = evt.target.closest('[data-profile-action]');
            if (!actionEl) return;

            const action = actionEl.getAttribute('data-profile-action');
            if (action === 'open-checkin-qr') {
                evt.preventDefault();
                openMyCheckinQrModal();
            } else if (action === 'close-checkin-qr') {
                evt.preventDefault();
                closeMyCheckinQrModal();
            } else if (action === 'edit-avatar') {
                evt.preventDefault();
                switchProfileDetailTab('edit');
                const fileInput = document.getElementById('myEditProfilePic');
                if (fileInput) {
                    try {
                        fileInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        fileInput.focus();
                    } catch (e) {}
                }
            } else if (action === 'close-dir-modal') {
                evt.preventDefault();
                if (typeof window.closeViewProfileModal === 'function') {
                    window.closeViewProfileModal();
                }
            } else if (action === 'toggle-dir-qr') {
                evt.preventDefault();
                toggleDirectoryModalQr(actionEl);
            } else if (action === 'open-dir-pass') {
                evt.preventDefault();
                const yid = actionEl.getAttribute('data-youth-id');
                const name = actionEl.getAttribute('data-member-name') || '';
                if (yid && window.FogPass && typeof window.FogPass.openMemberPassModal === 'function') {
                    window.FogPass.openMemberPassModal(yid, name);
                }
            } else if (action === 'edit-dir-member') {
                evt.preventDefault();
                const yid = Number(actionEl.getAttribute('data-youth-id'));
                if (typeof window.closeViewProfileModal === 'function') {
                    window.closeViewProfileModal();
                }
                if (yid && typeof window.openEditMemberModal === 'function') {
                    window.openEditMemberModal(yid);
                }
            } else if (action === 'switch-dir-tab') {
                evt.preventDefault();
                const targetTab = actionEl.getAttribute('data-tab-target');
                if (targetTab && typeof window.switchModalViewTab === 'function') {
                    window.switchModalViewTab(actionEl, targetTab);
                }
            }
        });

        document.addEventListener('keydown', (evt) => {
            if (evt.key !== 'Escape') return;
            const checkinModal = document.getElementById('myCheckinQrModal');
            if (checkinModal && checkinModal.classList.contains('active')) {
                evt.preventDefault();
                closeMyCheckinQrModal();
            }
        });
    }

    function init() {
        bindDelegatedEvents();
        ensureProfileSectionOrder();
        if (typeof window.currentMember === 'object' && window.currentMember && window.currentMember.id) {
            onProfilePopulated(window.currentMember);
        }
    }

    window.FogProfileForms = {
        escapeHtml,
        formatShortDate,
        renderFormBadgesHtml,
        loadMyFormsResponded,
        loadDirectoryModalForms,
        onProfilePopulated,
        openMyCheckinQrModal,
        closeMyCheckinQrModal,
        switchProfileDetailTab,
        toggleProfileAccordion,
        ensureProfileSectionOrder
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})(window, document);
