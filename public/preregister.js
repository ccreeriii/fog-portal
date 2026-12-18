'use strict';

(function (window, document) {
    const AFFILIATION_CHOICES = Object.freeze([
        { value: 'fog_member', label: 'FOG Member / Regular' },
        { value: 'exploring', label: 'No Community Yet / Exploring' },
        { value: 'guest_other_community', label: 'Guest — Already Belongs to Another Community' }
    ]);

    let activeSites = [];

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getStandaloneEventId() {
        const params = new URLSearchParams(window.location.search);
        const fromQuery = params.get('event') || params.get('event_id');
        if (fromQuery && /^\d+$/.test(fromQuery)) return fromQuery;
        const fromPath = window.location.pathname.split('/').pop();
        return fromPath && /^\d+$/.test(fromPath) ? fromPath : '';
    }

    const eventId = getStandaloneEventId();

    function buildSiteOptionsHtml() {
        const options = ['<option value="">— Optional: Select Home Location / Parish / School —</option>'];
        activeSites.forEach((site) => {
            const areaPart = site.area ? ` — ${site.area}` : '';
            const hubPart = site.is_default_hub ? ' ★' : '';
            options.push(`<option value="${Number(site.id)}">${escapeHtml(`${site.name}${areaPart}${hubPart}`)}</option>`);
        });
        options.push('<option value="other">Other (Type location)</option>');
        return options.join('');
    }

    function renderAffiliationPanel(containerId, scope) {
        const container = document.getElementById(containerId);
        if (!container) return;
        const safeScope = escapeHtml(scope);
        const pillsHtml = AFFILIATION_CHOICES.map((choice) => [
            `<label class="fog-affil-pill" data-affil-pill="${safeScope}" data-affil-value="${escapeHtml(choice.value)}">`,
            `  <input type="radio" name="preregAffil_${safeScope}" value="${escapeHtml(choice.value)}" data-affil-scope="${safeScope}">`,
            `  <span>${escapeHtml(choice.label)}</span>`,
            '</label>'
        ].join('')).join('');

        container.innerHTML = [
            `<div class="fog-affil-panel" data-affil-panel="${safeScope}">`,
            '  <span class="fog-affil-label">Community Status <span class="fog-affil-required">*</span></span>',
            '  <p class="fog-affil-helper">Please choose the option that best describes you.</p>',
            '  <div class="fog-affil-group" role="radiogroup" aria-label="Community Status">',
            pillsHtml,
            '  </div>',
            `  <div class="fog-affil-conditional" data-affil-comm-wrap="${safeScope}" hidden>`,
            `    <label for="preregComm_${safeScope}">Home Community / Organization <span class="fog-affil-required">*</span></label>`,
            `    <input type="text" id="preregComm_${safeScope}" data-affil-comm-input="${safeScope}" maxlength="160" placeholder="Enter your home community or organization">`,
            '  </div>',
            '  <div class="fog-affil-home-site">',
            `    <label for="preregSite_${safeScope}">Home Location / Parish / School <span style="font-weight:500;color:#78716C;">(Optional)</span></label>`,
            `    <select id="preregSite_${safeScope}" data-affil-site-select="${safeScope}">${buildSiteOptionsHtml()}</select>`,
            `    <input type="text" id="preregSiteOther_${safeScope}" data-affil-site-other="${safeScope}" maxlength="160" placeholder="Enter your parish, school, or area..." hidden>`,
            '  </div>',
            `  <p class="fog-affil-error" data-affil-error="${safeScope}" role="alert" hidden></p>`,
            '</div>'
        ].join('');
    }

    function populateSiteSelects() {
        const html = buildSiteOptionsHtml();
        document.querySelectorAll('select[data-affil-site-select]').forEach((selectEl) => {
            const prev = selectEl.value;
            selectEl.innerHTML = html;
            if (prev) selectEl.value = prev;
        });
    }

    function getSelectedAffiliation(scope) {
        const checked = document.querySelector(`input[name="preregAffil_${scope}"]:checked`);
        return checked ? String(checked.value || '').trim() : '';
    }

    function setScopeError(scope, message) {
        const el = document.querySelector(`[data-affil-error="${scope}"]`);
        if (!el) return;
        if (!message) {
            el.hidden = true;
            el.textContent = '';
            return;
        }
        el.hidden = false;
        el.textContent = message;
    }

    function syncScopeUI(scope) {
        const selected = getSelectedAffiliation(scope);
        document.querySelectorAll(`[data-affil-pill="${scope}"]`).forEach((pill) => {
            pill.classList.toggle('is-selected', Boolean(selected && pill.getAttribute('data-affil-value') === selected));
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
        const isOther = Boolean(siteSel && siteSel.value === 'other');
        if (siteOther) {
            siteOther.hidden = !isOther;
            if (!isOther) siteOther.value = '';
        }
        setScopeError(scope, '');
    }

    function readAffiliationPayload(scope) {
        const affiliationType = getSelectedAffiliation(scope);
        if (!affiliationType) {
            const msg = 'Please select your Community Status before submitting.';
            setScopeError(scope, msg);
            return { ok: false, error: msg };
        }

        const commInput = document.querySelector(`[data-affil-comm-input="${scope}"]`);
        let homeCommunityName = null;
        if (affiliationType === 'guest_other_community') {
            const val = commInput ? commInput.value.trim() : '';
            if (!val) {
                const msg = 'Please enter your Home Community / Organization name.';
                setScopeError(scope, msg);
                if (commInput && typeof commInput.focus === 'function') commInput.focus();
                return { ok: false, error: msg };
            }
            homeCommunityName = val;
        }

        const siteSel = document.querySelector(`select[data-affil-site-select="${scope}"]`);
        const siteOther = document.querySelector(`[data-affil-site-other="${scope}"]`);
        const rawSite = siteSel ? String(siteSel.value || '').trim() : '';
        let homeSiteId = null;
        let homeSiteOther = null;
        if (rawSite === 'other') {
            homeSiteOther = siteOther ? (siteOther.value.trim() || null) : null;
        } else if (/^[1-9]\d*$/.test(rawSite)) {
            homeSiteId = Number(rawSite);
        }

        setScopeError(scope, '');
        return {
            ok: true,
            value: {
                affiliation_type: affiliationType,
                home_community_name: homeCommunityName,
                home_site_id: homeSiteId,
                home_site_other: homeSiteOther,
                affiliation_required: true
            }
        };
    }

    function showSearch() {
        document.getElementById('search-section').classList.remove('hidden');
        document.getElementById('new-user-section').classList.add('hidden');
        document.getElementById('search-results').innerHTML = '';
    }

    function showNewForm() {
        document.getElementById('new-user-section').classList.remove('hidden');
        document.getElementById('search-section').classList.add('hidden');
    }

    async function searchUser() {
        const query = document.getElementById('search-name').value.trim();
        const resultsDiv = document.getElementById('search-results');
        if (query.length < 3) {
            resultsDiv.innerHTML = '<p style="color:#6B655F; text-align:center;">Type at least 3 letters of your name to search...</p>';
            return;
        }

        try {
            const response = await fetch(
                `/api/preregister/search?event_id=${encodeURIComponent(eventId)}&q=${encodeURIComponent(query)}`
            );
            if (!response.ok) {
                resultsDiv.innerHTML = '<p style="color:#B91C1C; text-align:center;">Unable to search right now. Please try again.</p>';
                return;
            }
            const data = await response.json();
            const users = Array.isArray(data && data.results) ? data.results : [];
            resultsDiv.innerHTML = '';

            if (users.length === 0) {
                resultsDiv.innerHTML = '<p style="color:#B91C1C; text-align:center;">No records found. Please register as new.</p>';
                return;
            }

            resultsDiv.innerHTML = users.map((user) => {
                const memberId = Number(user.id);
                const safeName = escapeHtml(user.name || 'Unknown');
                const btnHtml = user.already_registered
                    ? '<button type="button" class="btn btn-secondary" disabled>Already registered</button>'
                    : `<button type="button" class="btn" data-prereg-youth-id="${memberId}">Pre-register Now</button>`;
                return `
                    <div class="search-result">
                        <span><strong>${safeName}</strong></span>
                        ${btnHtml}
                    </div>
                `;
            }).join('');
        } catch (error) {
            console.error('Search error:', error);
            resultsDiv.innerHTML = '<p style="color:#B91C1C; text-align:center;">Connection error. Please try again.</p>';
        }
    }

    async function submitPreRegistration(youthId, affilPayload, fallbackQrCode, fallbackName) {
        try {
            const response = await fetch('/api/preregister', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    youth_id: youthId,
                    event_id: eventId,
                    ...(affilPayload || {})
                })
            });

            const result = await response.json().catch(() => ({}));

            if (response.ok && result.success) {
                showSuccessScreen(result.qr_code || fallbackQrCode, result.name || fallbackName || 'Friend');
                return true;
            }
            alert(result.error || 'Unable to complete pre-registration.');
            return false;
        } catch (error) {
            console.error('Registration error:', error);
            alert('An error occurred. Please try again.');
            return false;
        }
    }

    async function registerNewUser() {
        const name = (document.getElementById('new-name').value || '').trim();
        const age = (document.getElementById('new-age').value || '').trim();
        const mobile = (document.getElementById('new-mobile').value || '').trim();

        if (!name || !age) return alert('Name and Age are required.');

        const affilCheck = readAffiliationPayload('new');
        if (!affilCheck.ok) return;

        try {
            const userRes = await fetch('/api/youth', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name,
                    age,
                    mobile,
                    ...affilCheck.value
                })
            });
            const newUser = await userRes.json().catch(() => ({}));

            if (userRes.ok && newUser.id) {
                await submitPreRegistration(newUser.id, affilCheck.value, newUser.qr_code, newUser.name || name);
            } else {
                alert(newUser.error || 'Failed to create registration.');
            }
        } catch (error) {
            console.error('Error creating user:', error);
            alert('Connection error. Please try again.');
        }
    }

    function showSuccessScreen(qrCodeString, youthName) {
        const divider = document.getElementById('divider');
        if (divider) divider.style.display = 'none';

        const regSection = document.getElementById('registration-section');
        const qrData = qrCodeString && qrCodeString !== 'null' ? String(qrCodeString) : `FOG-ID-${String(youthName || '')}`;
        const safeName = escapeHtml(youthName || 'Friend');
        const safeQrData = escapeHtml(qrData);

        regSection.innerHTML = `
            <div class="success-message">
                <h2>🎉 You are all set, ${safeName}!</h2>
                <p>Your pre-registration was successful. Please take a screenshot of your QR Pass below and present it at the entrance.</p>
                <div id="qrcode"></div>
                <p style="font-size: 12px; color: #78716C; margin-top: 10px;">ID: ${safeQrData}</p>
            </div>
        `;

        if (typeof window.QRCode === 'function') {
            new window.QRCode(document.getElementById('qrcode'), {
                text: qrData,
                width: 200,
                height: 200,
                colorDark: '#000000',
                colorLight: '#ffffff',
                correctLevel: window.QRCode.CorrectLevel.H
            });
        }
    }

    async function loadActiveSites() {
        try {
            const res = await fetch('/api/sites', { cache: 'no-store' });
            if (!res.ok) return;
            const data = await res.json();
            activeSites = Array.isArray(data && data.sites) ? data.sites : [];
            populateSiteSelects();
        } catch (_err) {
            activeSites = [];
        }
    }

    document.addEventListener('click', (event) => {
        const target = event.target;
        if (!target || typeof target.closest !== 'function') return;

        const actionBtn = target.closest('[data-prereg-action]');
        if (actionBtn) {
            const action = actionBtn.getAttribute('data-prereg-action');
            if (action === 'show-search') {
                showSearch();
                return;
            }
            if (action === 'show-new') {
                showNewForm();
                return;
            }
            if (action === 'search') {
                void searchUser();
                return;
            }
        }

        const regBtn = target.closest('button[data-prereg-youth-id]');
        if (regBtn && !regBtn.disabled) {
            const youthId = Number(regBtn.getAttribute('data-prereg-youth-id'));
            if (!Number.isInteger(youthId) || youthId <= 0) return;
            const affilCheck = readAffiliationPayload('return');
            if (!affilCheck.ok) return;
            regBtn.disabled = true;
            void submitPreRegistration(youthId, affilCheck.value).then((ok) => {
                if (!ok) regBtn.disabled = false;
            });
        }
    });

    document.addEventListener('change', (event) => {
        const target = event.target;
        if (!target || typeof target.getAttribute !== 'function') return;
        const scope = target.getAttribute('data-affil-scope') || target.getAttribute('data-affil-site-select');
        if (scope) syncScopeUI(scope);
    });

    document.addEventListener('submit', (event) => {
        const form = event.target;
        if (!form || typeof form.getAttribute !== 'function') return;
        if (form.getAttribute('data-prereg-form') === 'new') {
            event.preventDefault();
            void registerNewUser();
        }
    });

    document.addEventListener('DOMContentLoaded', async () => {
        renderAffiliationPanel('standaloneReturnAffiliationHost', 'return');
        renderAffiliationPanel('standaloneNewAffiliationHost', 'new');
        void loadActiveSites();

        if (!eventId) {
            document.getElementById('public-title').innerText = 'Event Not Found';
            return;
        }

        try {
            const response = await fetch(`/api/events/${encodeURIComponent(eventId)}`);
            if (response.ok) {
                const event = await response.json();
                document.getElementById('public-title').innerText = event.prereg_title || event.name;
                document.getElementById('public-info').innerText = event.prereg_info || event.additional_info || '';

                const bannerUrl = event.prereg_banner_url || event.poster_url;
                if (bannerUrl) {
                    const banner = document.getElementById('public-banner');
                    banner.src = bannerUrl;
                    banner.classList.remove('hidden');
                }
            } else {
                document.getElementById('public-title').innerText = 'Event Not Found';
            }
        } catch (error) {
            console.error('Error loading event:', error);
        }
    });
})(window, document);
