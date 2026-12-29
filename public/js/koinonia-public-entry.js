/* ==========================================================================
   FOG Portal v187 — Koinonia Standalone Public Entry Shell (/play)
   public/js/koinonia-public-entry.js

   Completely decoupled from public/index.html member SPA login wall!
   - Zero-login entry:
     * Signed-in FOG member -> auto-merges any leftover guest cookie -> drops into 3D world
     * Active koinonia_guest_sid -> drops straight back onto the island as that guest
     * New visitor -> 5-second Nickname (<=8 chars) & Avatar Outfit Picker -> Enter Koinonia
     * guest_mode_enabled === false -> calm pause notice with FOG Portal Sign-In link
   - Soft Upgrade Prompt ("Save Progress & Join Torchbearers") after 1st mini-game
     completion OR 2nd visit (never spammy).
   - In-app browser hint chip for FB / IG / Messenger / TikTok webviews.
   - 100% delegated data-* listeners & strict escapeHtml().
   ========================================================================== */
(function initKoinoniaPublicEntry(global) {
    'use strict';

    const VISIT_COUNT_KEY = 'koinonia_public_visits_v1';
    const UPGRADE_DISMISSED_KEY = 'koinonia_upgrade_dismissed_at_v1';
    const INAPP_DISMISSED_KEY = 'koinonia_inapp_hint_dismissed_v1';
    const INAPP_BROWSER_RE = /FBAN|FBAV|Instagram|BytedanceWebview|musical_ly|Messenger/i;

    const state = {
        config: null,
        session: null,
        submitting: false,
        errorMsg: '',
        nickname: '',
        avatar: {
            robeColor: 'ember-orange',
            hairStyle: 'short',
            hairColor: 'espresso',
            skinTone: 'tone-3',
            accessory: 'lantern'
        },
        queryParams: {}
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function readQueryParams() {
        const out = {};
        try {
            const sp = new URLSearchParams(global.location.search || '');
            ['join', 'ref', 'campfire', 'course', 'mode', 'utm_source'].forEach((k) => {
                const v = sp.get(k);
                if (v) out[k] = String(v).trim().slice(0, 64);
            });
        } catch (_err) {}
        return out;
    }

    function isInAppBrowser() {
        const ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
        return INAPP_BROWSER_RE.test(ua);
    }

    function renderInAppBrowserHint() {
        const slot = document.getElementById('kpInAppHintSlot');
        if (!slot) return;
        let dismissed = false;
        try {
            dismissed = sessionStorage.getItem(INAPP_DISMISSED_KEY) === '1';
        } catch (_err) {}
        if (!isInAppBrowser() || dismissed) {
            slot.innerHTML = '';
            return;
        }
        slot.innerHTML = `
            <div class="kp-inapp-chip" role="status">
                <span>🧭 Open in Safari / Chrome for best view</span>
                <button type="button" class="kp-inapp-chip__close" data-kp-action="dismiss-inapp" aria-label="Dismiss hint">✕</button>
            </div>
        `;
    }

    function getAvatarOptions() {
        if (state.config && state.config.avatarOptions) {
            return state.config.avatarOptions;
        }
        if (global.KoinoniaAvatar && global.KoinoniaAvatar.KOINONIA_AVATAR_OPTIONS) {
            return global.KoinoniaAvatar.KOINONIA_AVATAR_OPTIONS;
        }
        return {
            robeColor: [
                { id: 'ember-orange', label: 'Ember Orange', hex: '#EA580C' },
                { id: 'sky-blue', label: 'Sky Blue', hex: '#0284C7' },
                { id: 'forest-green', label: 'Forest Green', hex: '#15803D' },
                { id: 'royal-purple', label: 'Royal Purple', hex: '#7C3AED' },
                { id: 'sand-gold', label: 'Sand Gold', hex: '#D97706' }
            ],
            hairStyle: [
                { id: 'short', label: 'Short' },
                { id: 'curly', label: 'Curly' },
                { id: 'long', label: 'Long' },
                { id: 'ponytail', label: 'Ponytail' },
                { id: 'cap', label: 'Cap' }
            ],
            hairColor: [
                { id: 'espresso', label: 'Espresso', hex: '#3B2314' },
                { id: 'warm-black', label: 'Warm Black', hex: '#1F1B18' },
                { id: 'chestnut', label: 'Chestnut', hex: '#6B3E26' },
                { id: 'golden-brown', label: 'Golden Brown', hex: '#A16207' }
            ],
            skinTone: [
                { id: 'tone-1', label: 'Tone 1', hex: '#FDE2C8' },
                { id: 'tone-2', label: 'Tone 2', hex: '#F1C29B' },
                { id: 'tone-3', label: 'Tone 3', hex: '#D99B6C' },
                { id: 'tone-4', label: 'Tone 4', hex: '#B8764B' },
                { id: 'tone-5', label: 'Tone 5', hex: '#8D5524' },
                { id: 'tone-6', label: 'Tone 6', hex: '#5C3820' }
            ],
            accessory: [
                { id: 'none', label: 'None' },
                { id: 'lantern', label: 'Lantern' },
                { id: 'pilgrim-staff', label: 'Staff' },
                { id: 'guitar', label: 'Guitar' },
                { id: 'compass', label: 'Compass' }
            ]
        };
    }

    function renderPausedNotice() {
        const stage = document.getElementById('kpStage');
        if (!stage) return;
        stage.innerHTML = `
            <div class="kp-card">
                <div class="kp-brand-row">
                    <img src="/img/logo.png" alt="Fire Of God Ministries" class="kp-brand-logo" width="44" height="44">
                    <div>
                        <span class="kp-eyebrow">Fire Of God Ministries</span>
                        <h1 class="kp-title">Koinonia Island</h1>
                    </div>
                </div>
                <p class="kp-subtitle">
                    Guest island entry is gently paused right now. If you already have a FOG Portal account or Quick-Login Pass, sign in below to jump straight onto the island!
                </p>
                <a href="/?return=/play" class="kp-btn kp-btn--primary">🔥 Sign in with FOG Portal</a>
                <div class="kp-footer-links">
                    <a href="/faq/">Help &amp; FAQ</a>
                    <a href="/">Visit FOG Portal</a>
                </div>
            </div>
        `;
    }
    function renderClosedBetaNotice(isSignedInMember) {
        const stage = document.getElementById('kpStage');
        if (!stage) return;
        const bodyCopy = isSignedInMember
            ? 'Koinonia is currently in TorchLabs Closed Beta (invite-only for approved testers and leaders while we test new updates). Ask Torchbearers leadership if you would like to join the TorchLabs Tester Team!'
            : 'Koinonia is currently in TorchLabs Closed Beta (invite-only). Approved TorchLabs Testers and Leaders can sign in with their FOG Portal account below to enter.';
        const ctaHtml = isSignedInMember
            ? '<a href="/" class="kp-btn kp-btn--primary">← Return to FOG Portal</a>'
            : '<a href="/?return=/play" class="kp-btn kp-btn--primary">🔥 Sign in as TorchLabs Tester</a>';
        stage.innerHTML = `
            <div class="kp-card" data-kp-closed-beta="1">
                <div class="kp-brand-row">
                    <img src="/img/logo.png" alt="Fire Of God Ministries" class="kp-brand-logo" width="44" height="44">
                    <div>
                        <span class="kp-eyebrow">🔥 TorchLabs Closed Beta</span>
                        <h1 class="kp-title">Koinonia Island</h1>
                    </div>
                </div>
                <p class="kp-subtitle">${bodyCopy}</p>
                ${ctaHtml}
                <div class="kp-footer-links">
                    <a href="/faq/">Help &amp; FAQ</a>
                    <a href="/">Visit FOG Portal</a>
                </div>
            </div>
        `;
    }

    function renderGuestPicker() {
        const stage = document.getElementById('kpStage');
        if (!stage) return;
        const opts = getAvatarOptions();
        const featured = state.config && state.config.featuredEvent;
        const unlimited = !state.config || state.config.unlimitedBeta !== false;

        const robeSwatches = (opts.robeColor || []).map((item) => `
            <button type="button" class="kp-swatch ${state.avatar.robeColor === item.id ? 'is-selected' : ''}"
                style="background:${escapeHtml(item.hex || '#EA580C')}"
                title="${escapeHtml(item.label)}"
                aria-label="Robe ${escapeHtml(item.label)}"
                data-kp-avatar-field="robeColor"
                data-kp-avatar-val="${escapeHtml(item.id)}"></button>
        `).join('');

        const skinSwatches = (opts.skinTone || []).map((item) => `
            <button type="button" class="kp-swatch ${state.avatar.skinTone === item.id ? 'is-selected' : ''}"
                style="background:${escapeHtml(item.hex || '#D99B6C')}"
                title="${escapeHtml(item.label)}"
                aria-label="Skin ${escapeHtml(item.label)}"
                data-kp-avatar-field="skinTone"
                data-kp-avatar-val="${escapeHtml(item.id)}"></button>
        `).join('');

        const hairColorSwatches = (opts.hairColor || []).map((item) => `
            <button type="button" class="kp-swatch ${state.avatar.hairColor === item.id ? 'is-selected' : ''}"
                style="background:${escapeHtml(item.hex || '#3B2314')}"
                title="${escapeHtml(item.label)}"
                aria-label="Hair color ${escapeHtml(item.label)}"
                data-kp-avatar-field="hairColor"
                data-kp-avatar-val="${escapeHtml(item.id)}"></button>
        `).join('');

        const hairStyleChips = (opts.hairStyle || []).map((item) => `
            <button type="button" class="kp-chip-btn ${state.avatar.hairStyle === item.id ? 'is-selected' : ''}"
                data-kp-avatar-field="hairStyle"
                data-kp-avatar-val="${escapeHtml(item.id)}">${escapeHtml(item.label)}</button>
        `).join('');

        const propChips = (opts.accessory || []).slice(0, 6).map((item) => `
            <button type="button" class="kp-chip-btn ${state.avatar.accessory === item.id ? 'is-selected' : ''}"
                data-kp-avatar-field="accessory"
                data-kp-avatar-val="${escapeHtml(item.id)}">${escapeHtml(item.label)}</button>
        `).join('');

        const eventStripHtml = featured ? `
            <div class="kp-event-strip">
                <span>📅 <strong>${escapeHtml(featured.title)}</strong> · ${escapeHtml(featured.date || 'Upcoming')} (${escapeHtml(featured.locationLabel || 'FOG')})</span>
                <a href="${escapeHtml(featured.preregUrl || '/')}">Details →</a>
            </div>
        ` : '';

        stage.innerHTML = `
            <div class="kp-card">
                <div class="kp-brand-row">
                    <img src="/img/logo.png" alt="Fire Of God Ministries" class="kp-brand-logo" width="44" height="44">
                    <div>
                        <span class="kp-eyebrow">Torchbearers · Open-World Beta</span>
                        <h1 class="kp-title">Enter Koinonia</h1>
                    </div>
                </div>
                <p class="kp-subtitle">Pick a quick nickname and look — zero login needed to climb Summit Trials, shoot Hoops, team up in Builders Bay, and join Campfires.</p>
                ${unlimited ? '<div class="kp-beta-pill">✨ Unlimited-Time Public Beta · Free to Explore</div>' : ''}

                <form id="kpGuestForm" class="kp-form" data-kp-guest-form="1" novalidate>
                    <div class="kp-field">
                        <label for="kpNicknameInput">
                            <span>Nickname</span>
                            <span class="kp-field-hint">2–8 letters/numbers · No full names</span>
                        </label>
                        <input id="kpNicknameInput" class="kp-input" type="text" name="displayName"
                            maxlength="8" autocomplete="off" spellcheck="false"
                            placeholder="e.g. Gio, Joy, Sam"
                            value="${escapeHtml(state.nickname)}" required>
                    </div>

                    <div class="kp-picker-group">
                        <span class="kp-picker-label">Robe Color</span>
                        <div class="kp-swatches">${robeSwatches}</div>
                    </div>

                    <div class="kp-picker-group">
                        <span class="kp-picker-label">Skin Tone &amp; Hair Color</span>
                        <div class="kp-swatches">${skinSwatches}</div>
                        <div class="kp-swatches">${hairColorSwatches}</div>
                    </div>

                    <div class="kp-picker-group">
                        <span class="kp-picker-label">Hair Style</span>
                        <div class="kp-chip-row">${hairStyleChips}</div>
                    </div>

                    <div class="kp-picker-group">
                        <span class="kp-picker-label">Starter Prop</span>
                        <div class="kp-chip-row">${propChips}</div>
                    </div>

                    ${state.errorMsg ? `<div class="kp-error" role="alert">${escapeHtml(state.errorMsg)}</div>` : ''}

                    <button type="submit" class="kp-btn kp-btn--primary" ${state.submitting ? 'disabled' : ''}>
                        ${state.submitting ? 'Launching Island…' : '🏝️ Enter Koinonia'}
                    </button>
                </form>

                ${eventStripHtml}

                <div class="kp-footer-links">
                    <span>Already a FOG member? <a href="/?return=/play">Sign in</a></span>
                    <a href="/faq/">Help &amp; FAQ</a>
                </div>
            </div>
        `;
    }

    function buildPlayJoinUrl(extra = {}) {
        const params = new URLSearchParams();
        params.set('return', '/play');
        const joinCode = extra.join || state.queryParams.join || '';
        const cfCode = extra.campfire || state.queryParams.campfire || '';
        const course = extra.course || state.queryParams.course || '';
        if (joinCode) params.set('join', String(joinCode).trim().toUpperCase().slice(0, 8));
        if (cfCode) params.set('campfire', String(cfCode).trim().toUpperCase().slice(0, 8));
        if (course) params.set('course', String(course).trim().toLowerCase().slice(0, 32));
        return `/play/join?${params.toString()}`;
    }

    function openUpgradePrompt(reasonText) {
        const backdrop = document.getElementById('kpUpgradeBackdrop');
        if (!backdrop) return;
        const bodyEl = document.getElementById('kpUpgradeBody');
        if (bodyEl && reasonText) {
            bodyEl.textContent = reasonText;
        }
        const ctaLink = backdrop.querySelector('[data-kp-action="go-signin"]');
        if (ctaLink) {
            ctaLink.setAttribute('href', buildPlayJoinUrl());
        }
        backdrop.hidden = false;
    }

    function closeUpgradePrompt(rememberDismiss = true) {
        const backdrop = document.getElementById('kpUpgradeBackdrop');
        if (backdrop) backdrop.hidden = true;
        if (rememberDismiss) {
            try {
                localStorage.setItem(UPGRADE_DISMISSED_KEY, String(Date.now()));
            } catch (_err) {}
        }
    }

    function shouldShowGentleUpgradePrompt() {
        if (!state.session || state.session.mode !== 'guest') return false;
        try {
            const lastDismiss = Number(localStorage.getItem(UPGRADE_DISMISSED_KEY) || '0');
            if (lastDismiss > 0 && (Date.now() - lastDismiss) < 12 * 60 * 60 * 1000) {
                return false;
            }
        } catch (_err) {}
        return true;
    }

    function incrementVisitCount() {
        let visits = 1;
        try {
            visits = (Number(localStorage.getItem(VISIT_COUNT_KEY) || '0') || 0) + 1;
            localStorage.setItem(VISIT_COUNT_KEY, String(visits));
        } catch (_err) {}
        return visits;
    }

    function waitForKoinoniaEngine(timeoutMs = 6000) {
        return new Promise((resolve) => {
            if (global.Koinonia3D && typeof global.Koinonia3D.open === 'function') {
                return resolve(global.Koinonia3D);
            }
            const started = Date.now();
            const timer = setInterval(() => {
                if (global.Koinonia3D && typeof global.Koinonia3D.open === 'function') {
                    clearInterval(timer);
                    resolve(global.Koinonia3D);
                } else if (Date.now() - started >= timeoutMs) {
                    clearInterval(timer);
                    resolve(null);
                }
            }, 60);
        });
    }

    async function launchWorldForSession(session) {
        const engine = await waitForKoinoniaEngine();
        if (!engine) {
            state.errorMsg = 'Koinonia 3D is still loading. Please refresh in a moment.';
            renderGuestPicker();
            return;
        }
        if (typeof document !== 'undefined' && document.body) {
            document.body.classList.add('kp-world-active');
        }
        await engine.open({
            publicMode: true,
            worldMode: 'public',
            actorMode: session.mode,
            profile: session.profile,
            unlimitedBeta: session.unlimitedBeta !== false,
            publicTimeLimitEnabled: Boolean(session.publicTimeLimitEnabled),
            joinCode: state.queryParams.join || null,
            campfireCode: state.queryParams.campfire || null,
            courseSlug: state.queryParams.course || null,
            featuredEvent: state.config && state.config.featuredEvent ? state.config.featuredEvent : null,
            onRequestUpgrade: () => openUpgradePrompt(),
            onPublicGameCompleted: (summary) => {
                if (session.mode === 'guest') {
                    void syncGuestProgress(summary);
                    if (shouldShowGentleUpgradePrompt()) {
                        openUpgradePrompt('Awesome round! Sign in with Google or your FOG Pass to save your medals, outfit, and badges forever.');
                    }
                }
            }
        });

        if (session.mode === 'guest') {
            const visits = incrementVisitCount();
            if (visits >= 2 && shouldShowGentleUpgradePrompt()) {
                setTimeout(() => {
                    if (state.session && state.session.mode === 'guest') {
                        openUpgradePrompt('Welcome back to Koinonia! Sign in anytime to save your island look & scores across devices.');
                    }
                }, 4500);
            }
        }
    }

    async function syncGuestProgress(patch) {
        if (!patch || typeof patch !== 'object') return;
        try {
            await fetch('/api/koinonia/public/guest/progress', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify(patch)
            });
        } catch (_err) {}
    }

    async function submitGuestForm(formEl) {
        if (state.submitting) return;
        const input = formEl.querySelector('#kpNicknameInput');
        const nickname = input ? String(input.value || '').trim() : state.nickname;
        state.nickname = nickname;
        state.submitting = true;
        state.errorMsg = '';
        renderGuestPicker();

        try {
            const res = await fetch('/api/koinonia/public/guest', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({
                    displayName: nickname,
                    avatar: state.avatar,
                    ref: state.queryParams.ref || state.queryParams.utm_source || null
                })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data || !data.ok) {
                state.errorMsg = (data && data.error) || 'Please check your nickname and try again.';
                state.submitting = false;
                renderGuestPicker();
                return;
            }
            state.session = {
                mode: 'guest',
                profile: data.profile,
                unlimitedBeta: !state.config || state.config.unlimitedBeta !== false,
                publicTimeLimitEnabled: Boolean(state.config && state.config.publicTimeLimitEnabled)
            };
            state.submitting = false;
            await launchWorldForSession(state.session);
        } catch (_err) {
            state.errorMsg = 'Could not connect to Koinonia right now. Please try again.';
            state.submitting = false;
            renderGuestPicker();
        }
    }

    async function boot() {
        state.queryParams = readQueryParams();
        renderInAppBrowserHint();

        try {
            const [cfgRes, sessRes] = await Promise.all([
                fetch('/api/koinonia/public/config', { credentials: 'same-origin', cache: 'no-store' }),
                fetch('/api/koinonia/public/session', { credentials: 'same-origin', cache: 'no-store' })
            ]);
            state.config = cfgRes.ok ? await cfgRes.json().catch(() => null) : null;
            state.session = sessRes.ok ? await sessRes.json().catch(() => null) : null;
        } catch (_err) {
            state.config = { guestModeEnabled: true, unlimitedBeta: true, publicTimeLimitEnabled: false };
            state.session = { mode: 'none', guestModeEnabled: true, unlimitedBeta: true };
        }

        const isClosedBeta = Boolean(
            (state.session && state.session.accessMode === 'testers_only') ||
            (state.config && state.config.accessMode === 'testers_only')
        );
        if (state.session && state.session.mode === 'member') {
            if (isClosedBeta && state.session.canEnterKoinonia === false) {
                renderClosedBetaNotice(true);
                return;
            }
            if (state.session.hasPendingGuestMerge) {
                await fetch('/api/koinonia/public/merge', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    cache: 'no-store',
                    body: JSON.stringify({})
                }).catch(() => {});
            }
            await launchWorldForSession(state.session);
            return;
        }

        if (isClosedBeta) {
            renderClosedBetaNotice(false);
            return;
        }

        if (state.session && state.session.mode === 'guest' && state.session.profile) {
            await launchWorldForSession(state.session);
            return;
        }

        if (state.config && state.config.guestModeEnabled === false) {
            renderPausedNotice();
            return;
        }

        renderGuestPicker();
    }

    // 100% Delegated Event Listeners
    if (typeof document !== 'undefined') {
        document.addEventListener('click', (event) => {
            const avatarBtn = event.target && event.target.closest ? event.target.closest('[data-kp-avatar-field]') : null;
            if (avatarBtn) {
                const field = avatarBtn.getAttribute('data-kp-avatar-field');
                const val = avatarBtn.getAttribute('data-kp-avatar-val');
                const nickEl = document.getElementById('kpNicknameInput');
                if (nickEl) state.nickname = nickEl.value;
                if (field && val) {
                    state.avatar[field] = val;
                    renderGuestPicker();
                }
                return;
            }
            const actionBtn = event.target && event.target.closest ? event.target.closest('[data-kp-action]') : null;
            if (!actionBtn) return;
            const action = actionBtn.getAttribute('data-kp-action');
            if (action === 'dismiss-inapp') {
                try { sessionStorage.setItem(INAPP_DISMISSED_KEY, '1'); } catch (_err) {}
                renderInAppBrowserHint();
            } else if (action === 'close-upgrade') {
                closeUpgradePrompt(true);
            }
        });

        document.addEventListener('submit', (event) => {
            const form = event.target && event.target.matches && event.target.matches('[data-kp-guest-form]')
                ? event.target
                : null;
            if (!form) return;
            event.preventDefault();
            void submitGuestForm(form);
        });

        document.addEventListener('DOMContentLoaded', () => {
            void boot();
        });
    }

    global.KoinoniaPublicEntry = Object.freeze({
        openUpgradePrompt,
        closeUpgradePrompt,
        buildPlayJoinUrl,
        syncGuestProgress,
        isInAppBrowser,
        boot
    });
})(typeof window !== 'undefined' ? window : globalThis);
