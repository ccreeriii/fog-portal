/* ==========================================================================
   FOG Portal v190 — Dedicated Koinonia Guest Registration Page (/play/join)
   public/js/koinonia-public-join.js

   Warm, mobile-first guest-to-Explorer onboarding experience:
   - Fetches Google OAuth Client ID dynamically from GET /api/config/public
     (NEVER hardcodes GOOGLE_OAUTH_CLIENT_ID in client HTML/JS).
   - Reads active guest/member state from GET /api/koinonia/public/session.
   - Enforces canonical Terms of Service & Privacy Policy acceptance gate
     BEFORE enabling 1-tap Google Sign-In.
   - Posts { token, legalAccepted: true, legal_accepted: true, koinoniaJoin: true,
     from_koinonia_public: true } to POST /api/auth/google so new users are
     provisioned as affiliation_type='exploring', canonical legal_acceptances
     is recorded immediately, and guest progress is merged atomically in SQLite.
   - 100% International English, 100% delegated data-* listeners, strict escapeHtml().
   ========================================================================== */
(function initKoinoniaPublicJoin(global) {
    'use strict';

    const state = {
        loading: true,
        publicConfig: null,
        session: null,
        legalAccepted: false,
        submitting: false,
        errorMsg: '',
        hintMsg: '',
        completed: false,
        completedProfile: null,
        selectedEvent: null,
        rsvpDone: false,
        query: {},
        gsiInitialized: false
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function readSafeQuery() {
        const out = { returnUrl: '/play', join: '', campfire: '', course: '', event: '' };
        try {
            const sp = new URLSearchParams(global.location.search || '');
            const ret = String(sp.get('return') || '').trim();
            if (ret.startsWith('/') && !ret.startsWith('//')) {
                out.returnUrl = ret;
            }
            const join = String(sp.get('join') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
            if (join) out.join = join;
            const cf = String(sp.get('campfire') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
            if (cf) out.campfire = cf;
            const course = String(sp.get('course') || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32);
            if (course) out.course = course;
            const ev = String(sp.get('event') || '').trim().replace(/[^0-9]/g, '').slice(0, 10);
            if (ev) out.event = ev;
        } catch (_err) {}
        return out;
    }

    function buildReturnToKoinoniaUrl() {
        const base = state.query.returnUrl && state.query.returnUrl.startsWith('/play')
            ? state.query.returnUrl.split('?')[0]
            : '/play';
        const params = new URLSearchParams();
        if (state.query.join) params.set('join', state.query.join);
        if (state.query.campfire) params.set('campfire', state.query.campfire);
        if (state.query.course) params.set('course', state.query.course);
        if (state.query.event) params.set('event', state.query.event);
        const qs = params.toString();
        return qs ? `${base}?${qs}` : base;
    }

    function renderSelectedEventBanner() {
        if (!state.query.event && !state.selectedEvent) return '';
        const ev = state.selectedEvent;
        const title = ev && ev.title ? ev.title : 'Upcoming Torchbearers Gathering';
        const meta = ev ? [ev.eventDate, ev.eventTime, ev.locationLabel].filter(Boolean).join(' · ') : 'VIP Check-In Pass';
        return `
            <div class="kp-join-preview-chip" role="status" data-kp-join-event-banner="1">
                <span>🎟️ Saving your Koinonia progress + unlocking your VIP Check-In Pass for <strong>${escapeHtml(title)}</strong>${meta ? ` (${escapeHtml(meta)})` : ''}</span>
            </div>
        `;
    }

    function renderGuestPreviewChip() {
        if (!state.session || state.session.mode !== 'guest' || !state.session.profile) {
            return '';
        }
        const name = escapeHtml(state.session.profile.displayName || 'Guest');
        const prog = state.session.profile.progress || {};
        const badgesCount = Array.isArray(prog.badges) ? prog.badges.length : 0;
        const extras = [];
        if (Number(prog.hoopsBestScore) > 0) extras.push(`Hoops Best: ${Number(prog.hoopsBestScore)}`);
        if (badgesCount > 0) extras.push(`${badgesCount} badge${badgesCount === 1 ? '' : 's'}`);
        const detail = extras.length > 0 ? ` (${extras.join(' · ')})` : '';
        return `
            <div class="kp-join-preview-chip" role="status">
                <span>🏝️ Ready to save <strong>${name}</strong>’s avatar &amp; progress${escapeHtml(detail)}</span>
            </div>
        `;
    }

    function renderAlreadySignedInCard() {
        const stage = document.getElementById('kpJoinStage');
        if (!stage) return;
        const name = escapeHtml((state.session && state.session.profile && state.session.profile.displayName) || 'Friend');
        const backUrl = escapeHtml(buildReturnToKoinoniaUrl());
        stage.innerHTML = `
            <div class="kp-card kp-join-card">
                <div class="kp-brand-row">
                    <img src="/img/logo.png" alt="Fire Of God Ministries" class="kp-brand-logo" width="44" height="44">
                    <div>
                        <span class="kp-eyebrow">Fire Of God Ministries · Community Portal</span>
                        <h1 class="kp-title">You’re already signed in!</h1>
                    </div>
                </div>
                <p class="kp-subtitle">Welcome back, <strong>${name}</strong>! Your Koinonia avatar, medals, Campfires, and Torchbearers progress are already saved to your account.</p>
                <div class="kp-modal-actions">
                    <a href="${backUrl}" class="kp-btn kp-btn--primary">🏝️ Return to Koinonia (/play)</a>
                    <a href="/" class="kp-btn kp-btn--ghost">🌱 Open Fire Of God Community Portal (/)</a>
                </div>
            </div>
        `;
    }

    function renderWelcomeSuccessCard() {
        const stage = document.getElementById('kpJoinStage');
        if (!stage) return;
        const memberName = escapeHtml(
            (state.completedProfile && (state.completedProfile.name || state.completedProfile.displayName)) || 'Friend'
        );
        const backUrl = escapeHtml(buildReturnToKoinoniaUrl());
        const eventRsvpHtml = state.query.event
            ? (state.rsvpDone
                ? `<a href="/?event=${encodeURIComponent(state.query.event)}" class="kp-btn kp-btn--primary">✓ RSVP Confirmed — View Check-In QR Pass</a>`
                : `<button type="button" class="kp-btn kp-btn--primary" data-kp-join-action="rsvp-event">🎟️ Complete Event RSVP &amp; View Check-In QR</button>`)
            : '';
        stage.innerHTML = `
            <div class="kp-card kp-join-card" data-kp-join-complete="1">
                <div class="kp-brand-row">
                    <img src="/img/logo.png" alt="Fire Of God Ministries" class="kp-brand-logo" width="44" height="44">
                    <div>
                        <span class="kp-eyebrow">Fire Of God Ministries · Torchbearers</span>
                        <h1 class="kp-title">🎉 Progress Saved — Welcome to Fire of God Ministries!</h1>
                    </div>
                </div>
                <p class="kp-subtitle">
                    Welcome, <strong>${memberName}</strong>! Your Koinonia island avatar, Summit Trials &amp; Sports Fest medals, Builders Bay co-op stats, and Campfires are now safely linked to your account.
                </p>
                ${renderSelectedEventBanner()}
                <div class="kp-join-preview-chip">
                    <span>🌱 Explorer space unlocked · Check-In QR Pass &amp; open gatherings ready anytime!</span>
                </div>
                <div class="kp-modal-actions">
                    ${eventRsvpHtml}
                    <a href="${backUrl}" class="kp-btn ${eventRsvpHtml ? 'kp-btn--ghost' : 'kp-btn--primary'}">🏝️ Return to Koinonia (/play)</a>
                    <a href="/" class="kp-btn kp-btn--ghost">🌱 Open Fire of God Community Portal (/)</a>
                </div>
            </div>
        `;
    }

    function renderJoinForm() {
        const stage = document.getElementById('kpJoinStage');
        if (!stage) return;

        const googleEnabled = Boolean(
            state.publicConfig &&
            state.publicConfig.googleSignInEnabled &&
            state.publicConfig.googleOauthClientId
        );
        const backUrl = escapeHtml(buildReturnToKoinoniaUrl());
        const previewHtml = renderGuestPreviewChip();

        const googleSectionHtml = googleEnabled
            ? `
                <div class="kp-join-auth-box">
                    <p class="kp-join-rec-note">
                        <strong>Recommended</strong> — 1 tap with your Google account so you never have to remember a pass ID, password, or request a login QR code.
                    </p>
                    <div class="kp-join-gsi-wrap ${state.legalAccepted && !state.submitting ? 'is-enabled' : 'is-locked'}" data-kp-join-gsi-wrap="1">
                        <div id="kpJoinGoogleBtn" class="kp-join-gsi-slot" aria-label="Continue with Google"></div>
                        ${!state.legalAccepted ? `
                            <button type="button" class="kp-join-gsi-shield" data-kp-join-action="need-legal" aria-label="Accept Terms and Privacy Policy first">
                                <span>🔒 Check the Terms &amp; Privacy box above to unlock 1-Tap Google Sign-In</span>
                            </button>
                        ` : ''}
                    </div>
                    ${state.submitting ? '<p class="kp-join-status-note">Saving your Koinonia progress and setting up your account…</p>' : ''}
                </div>
            `
            : `
                <div class="kp-join-fallback-box" role="status">
                    <p><strong>Google Sign-In is currently unavailable in this environment.</strong></p>
                    <p>You can keep exploring Koinonia as a guest, or sign in through the Fire Of God Ministries Community Portal.</p>
                    <div class="kp-modal-actions">
                        <a href="${backUrl}" class="kp-btn kp-btn--primary">🏝️ Back to Koinonia (/play)</a>
                        <a href="/" class="kp-btn kp-btn--ghost">Open FOG Portal Support &amp; Sign-In</a>
                    </div>
                </div>
            `;

        stage.innerHTML = `
            <div class="kp-card kp-join-card">
                <div class="kp-brand-row">
                    <img src="/img/logo.png" alt="Fire Of God Ministries" class="kp-brand-logo" width="44" height="44">
                    <div>
                        <span class="kp-eyebrow">Fire Of God Ministries · Torchbearers Youth</span>
                        <h1 class="kp-title">Save Your Koinonia Progress</h1>
                    </div>
                </div>

                <p class="kp-subtitle">
                    Create your free Explorer account in the <strong>Fire of God Ministries Community Portal</strong> — warm, welcoming, and always at your own pace.
                </p>

                ${renderSelectedEventBanner()}
                ${previewHtml}

                <ul class="kp-join-benefits" aria-label="Why join Fire Of God Ministries Community Portal">
                    <li>
                        <span class="kp-join-benefits__icon" aria-hidden="true">💾</span>
                        <div>
                            <strong>Save Your Koinonia Progress Forever</strong>
                            <small>Keep your 3D avatar, Summit Trials &amp; Hoops medals, Builders Bay co-op stats, and Campfires across any phone.</small>
                        </div>
                    </li>
                    <li>
                        <span class="kp-join-benefits__icon" aria-hidden="true">🌱</span>
                        <div>
                            <strong>Explore at Your Own Pace</strong>
                            <small>Unlock your personal Explorer space in the Fire of God Ministries Community Portal (upcoming open events, quick Check-In QR Pass, Daily Manna).</small>
                        </div>
                    </li>
                    <li>
                        <span class="kp-join-benefits__icon" aria-hidden="true">🤝</span>
                        <div>
                            <strong>Meet Real People</strong>
                            <small>Connect beyond the screen with real Torchbearers friends and gatherings in Cebu &amp; outreach communities.</small>
                        </div>
                    </li>
                </ul>

                <div class="kp-join-legal-box">
                    <div class="kp-join-legal-previews">
                        <details class="kp-join-details">
                            <summary>📄 Preview Terms of Service (Effective Sept 11, 2026)</summary>
                            <div class="kp-join-details__body">
                                <p>The Fire Of God Ministries Community Portal supports a safe, respectful Christian community through events, fellowship, formation, and games. Use your own sign-in method, respect fellow members, and play fairly without harassment or score manipulation. Young people may involve a parent, guardian, or authorized ministry leader.</p>
                                <a href="/terms/" target="_blank" rel="noopener">Read full Terms of Service →</a>
                            </div>
                        </details>
                        <details class="kp-join-details">
                            <summary>🛡️ Preview Privacy Policy (Effective Sept 11, 2026)</summary>
                            <div class="kp-join-details__body">
                                <p>Google Sign-In uses only standard OpenID, email, and profile authentication scopes — never Gmail, Drive, Calendar, or Contacts. We never sell or rent personal information, protect youth privacy, and keep Koinonia public displays free of emails or personal details.</p>
                                <a href="/privacy/" target="_blank" rel="noopener">Read full Privacy Policy →</a>
                            </div>
                        </details>
                    </div>

                    <label class="kp-join-check-row" for="kpJoinLegalCheck">
                        <input id="kpJoinLegalCheck" type="checkbox" data-kp-join-legal="1" ${state.legalAccepted ? 'checked' : ''}>
                        <span>I have read and agree to the Fire of God Ministries Community Portal <a href="/terms/" target="_blank" rel="noopener">Terms of Service</a> and <a href="/privacy/" target="_blank" rel="noopener">Privacy Policy</a>, and I commit to respectful, youth-safe community play.</span>
                    </label>
                </div>

                ${state.hintMsg ? `<div class="kp-join-hint" role="status">${escapeHtml(state.hintMsg)}</div>` : ''}
                ${state.errorMsg ? `<div class="kp-error" role="alert">${escapeHtml(state.errorMsg)}</div>` : ''}

                ${googleSectionHtml}

                <div class="kp-footer-links kp-join-footer">
                    <span>Already a registered FOG member? <a href="/">Sign in to Portal →</a></span>
                    <a href="${backUrl}">← Back to Koinonia (/play)</a>
                </div>
            </div>
        `;

        if (googleEnabled) {
            mountGoogleButton();
        }
    }

    function mountGoogleButton(attempt = 0) {
        const slot = document.getElementById('kpJoinGoogleBtn');
        const clientId = state.publicConfig && state.publicConfig.googleOauthClientId;
        if (!slot || !clientId) return;

        const gsi = global.google && global.google.accounts && global.google.accounts.id;
        if (!gsi) {
            if (attempt < 25) {
                setTimeout(() => mountGoogleButton(attempt + 1), 160);
            } else {
                slot.innerHTML = '<div class="kp-join-status-note">Google Sign-In script is still loading — please check your connection or refresh.</div>';
            }
            return;
        }

        if (!state.gsiInitialized) {
            try {
                gsi.initialize({
                    client_id: clientId,
                    callback: handleGoogleCredentialResponse,
                    auto_select: false,
                    cancel_on_tap_outside: true
                });
                state.gsiInitialized = true;
            } catch (_err) {
                state.errorMsg = 'Could not initialize Google Sign-In right now. Please refresh and try again.';
                renderJoinForm();
                return;
            }
        }

        slot.innerHTML = '';
        try {
            gsi.renderButton(slot, {
                theme: 'filled_blue',
                size: 'large',
                shape: 'pill',
                text: 'continue_with',
                width: Math.min(340, Math.max(240, (slot.clientWidth || 300)))
            });
        } catch (_err) {}
    }

    async function handleGoogleCredentialResponse(response) {
        const token = response && response.credential;
        if (!token) {
            state.errorMsg = 'Google sign-in did not return a credential. Please try again.';
            renderJoinForm();
            return;
        }
        if (!state.legalAccepted) {
            state.hintMsg = 'Please check the Terms of Service & Privacy Policy box first to continue.';
            renderJoinForm();
            return;
        }

        state.submitting = true;
        state.errorMsg = '';
        state.hintMsg = '';
        renderJoinForm();

        try {
            const res = await fetch('/api/auth/google', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({
                    token,
                    legalAccepted: true,
                    legal_accepted: true,
                    koinoniaJoin: true,
                    from_koinonia_public: true
                })
            });
            const data = await res.json().catch(() => ({}));

            if (res.status === 202 && data && data.legal_acceptance_required) {
                // Graceful fallback in case pending-signup completion endpoint is required
                const completeRes = await fetch('/api/auth/google/complete-signup', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    cache: 'no-store',
                    body: JSON.stringify({
                        legal_accepted: true,
                        from_koinonia_public: true
                    })
                });
                const completeData = await completeRes.json().catch(() => ({}));
                if (completeRes.ok && completeData && completeData.success) {
                    state.submitting = false;
                    state.completed = true;
                    state.completedProfile = completeData.member || { name: completeData.username };
                    renderWelcomeSuccessCard();
                    return;
                }
                state.submitting = false;
                state.errorMsg = (completeData && completeData.error) || 'Could not finish account setup. Please try again.';
                renderJoinForm();
                return;
            }

            if (res.ok && data && data.success) {
                state.submitting = false;
                state.completed = true;
                state.completedProfile = data.member || { name: data.username };
                renderWelcomeSuccessCard();
                return;
            }

            state.submitting = false;
            state.errorMsg = (data && data.error) || 'Could not complete Google Sign-In. Please try again.';
            renderJoinForm();
        } catch (_err) {
            state.submitting = false;
            state.errorMsg = 'Network error while connecting to Fire Of God Ministries. Please try again.';
            renderJoinForm();
        }
    }

    async function completeSelectedEventRsvp() {
        const eventId = Number(state.query.event);
        if (!Number.isInteger(eventId) || eventId <= 0) return;
        try {
            const res = await fetch(`/api/koinonia/public/live-stage/${eventId}/preregister`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({})
            });
            if (res.ok) {
                state.rsvpDone = true;
                if (state.completed) renderWelcomeSuccessCard();
                else renderAlreadySignedInCard();
            }
        } catch (_err) {}
    }

    async function boot() {
        state.query = readSafeQuery();
        try {
            const reqs = [
                fetch('/api/config/public', { credentials: 'same-origin', cache: 'no-store' }),
                fetch('/api/koinonia/public/session', { credentials: 'same-origin', cache: 'no-store' })
            ];
            if (state.query.event) {
                reqs.push(fetch('/api/koinonia/public/live-stage', { credentials: 'same-origin', cache: 'no-store' }));
            }
            const [cfgRes, sessRes, stageRes] = await Promise.all(reqs);
            state.publicConfig = cfgRes.ok ? await cfgRes.json().catch(() => null) : null;
            state.session = sessRes.ok ? await sessRes.json().catch(() => null) : null;
            if (stageRes && stageRes.ok) {
                const stageData = await stageRes.json().catch(() => null);
                const list = stageData && Array.isArray(stageData.events) ? stageData.events : [];
                const targetId = Number(state.query.event);
                state.selectedEvent = list.find((e) => Number(e.id) === targetId) || (stageData && stageData.featuredEvent) || null;
            }
        } catch (_err) {
            state.publicConfig = { googleSignInEnabled: false, googleOauthClientId: null };
            state.session = { mode: 'none' };
        }
        state.loading = false;

        if (state.session && state.session.mode === 'member') {
            if (state.session.hasPendingGuestMerge) {
                await fetch('/api/koinonia/public/merge', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    cache: 'no-store',
                    body: JSON.stringify({})
                }).catch(() => {});
            }
            renderAlreadySignedInCard();
            return;
        }

        renderJoinForm();
    }

    if (typeof document !== 'undefined') {
        document.addEventListener('change', (event) => {
            const target = event.target;
            if (!target || !target.matches || !target.matches('[data-kp-join-legal]')) return;
            state.legalAccepted = Boolean(target.checked);
            if (state.legalAccepted) {
                state.hintMsg = '';
            }
            renderJoinForm();
        });

        document.addEventListener('click', (event) => {
            const btn = event.target && event.target.closest ? event.target.closest('[data-kp-join-action]') : null;
            if (!btn) return;
            const action = btn.getAttribute('data-kp-join-action');
            if (action === 'need-legal') {
                state.hintMsg = 'Please check the Terms of Service & Privacy Policy box above first to enable 1-Tap Google Sign-In.';
                renderJoinForm();
                const chk = document.getElementById('kpJoinLegalCheck');
                if (chk && typeof chk.focus === 'function') chk.focus();
            } else if (action === 'rsvp-event') {
                void completeSelectedEventRsvp();
            }
        });

        document.addEventListener('DOMContentLoaded', () => {
            void boot();
        });
    }

    global.KoinoniaPublicJoin = Object.freeze({
        boot,
        buildReturnToKoinoniaUrl,
        handleGoogleCredentialResponse
    });
})(typeof window !== 'undefined' ? window : globalThis);
