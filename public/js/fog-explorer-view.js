/* ==========================================================================
   FOG Portal v187 — Scoped Explorer View & Post-Auth Guest Merge Helper
   public/js/fog-explorer-view.js

   Zero impact on existing FOG members, leaders, or admins!
   Activates ONLY when:
   - Authenticated `window.currentMember.affiliation_type === 'exploring'`
   - Zero elevated permissions (`userPermissions.length === 0`)
   - Not super admin

   Also triggers automatic guest->portal merge (`POST /api/koinonia/public/merge`)
   and honors `?return=/play` after sign-in.
   100% delegated data-* listeners, strict escapeHtml().
   ========================================================================== */
(function initFogExplorerView(global) {
    'use strict';

    const INTERNAL_GATED_TABS = new Set([
        'directoryTab',
        'ministriesTab',
        'checkinTab',
        'discipleshipAdminTab',
        'worshipTab',
        'communicationsAdminTab',
        'aiAssistantTab',
        'attendanceTab',
        'activityLogsTab',
        'permissionsTab',
        'embercareTab',
        'facilitatorHubTab'
    ]);

    const INTERNAL_SUB_SELECTORS = [
        '[data-target="directoryTab"]',
        '[data-target="ministriesTab"]',
        '[data-target="checkinTab"]',
        '[data-target="discipleshipAdminTab"]',
        '[data-target="worshipTab"]',
        '[data-target="communicationsAdminTab"]',
        '[data-target="aiAssistantTab"]',
        '[data-target="attendanceTab"]',
        '[data-target="activityLogsTab"]',
        '[data-target="permissionsTab"]',
        '[data-target="embercareTab"]',
        '[data-target="facilitatorHubTab"]',
        '[data-discipleship-subtab="prayer"]',
        '[data-discipleship-subtab="groups"]',
        '#prayerWallSection',
        '#smallGroupsSection'
    ];

    let mergeCheckedThisLoad = false;

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function isScopedExplorer() {
        const member = global.currentMember;
        if (!member || typeof member !== 'object') return false;
        const affil = String(member.affiliation_type || '').trim().toLowerCase();
        if (affil !== 'exploring') return false;
        const perms = Array.isArray(global.userPermissions) ? global.userPermissions : [];
        if (perms.length > 0) return false;
        if (global.currentUser === 'celsocreeriii@gmail.com') return false;
        return true;
    }

    function renderWelcomeCard(container) {
        if (!container) return;
        let card = document.getElementById('fogExplorerWelcomeCard');
        if (!card) {
            card = document.createElement('section');
            card.id = 'fogExplorerWelcomeCard';
            card.className = 'fog-explorer-card';
            card.setAttribute('aria-label', 'Exploring Torchbearers');
            container.prepend(card);
        }
        const rawFirst = String((global.currentMember && global.currentMember.name) || 'Friend')
            .trim()
            .split(/\s+/)[0]
            .slice(0, 24);
        card.innerHTML = `
            <div style="background:linear-gradient(135deg,#FFF7ED 0%,#FFFFFF 65%,#FEF3C7 100%);border:1px solid #FDBA74;border-radius:16px;padding:18px 20px;margin:0 0 16px 0;box-shadow:0 6px 20px rgba(234,88,12,0.08);">
                <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
                    <span aria-hidden="true" style="font-size:1.35rem;">🔥</span>
                    <div>
                        <div style="font-size:0.74rem;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#C2410C;">Exploring Torchbearers</div>
                        <h3 style="margin:2px 0 0 0;font-size:1.08rem;color:#1C1917;">Welcome, ${escapeHtml(rawFirst)}!</h3>
                    </div>
                </div>
                <p style="margin:0 0 14px 0;font-size:0.9rem;line-height:1.5;color:#44403C;">
                    Your Koinonia island progress is saved. Explore upcoming Torchbearers gatherings, grab your Check-In QR Pass, or jump straight back onto the 3D island anytime.
                </p>
                <div style="display:flex;flex-wrap:wrap;gap:8px;">
                    <a href="/play" data-explorer-action="open-play" style="display:inline-flex;align-items:center;gap:6px;padding:9px 14px;border-radius:10px;background:#EA580C;color:#FFFFFF;font-weight:700;font-size:0.86rem;text-decoration:none;">🏝️ Play Koinonia 3D</a>
                    <button type="button" data-explorer-action="open-events" style="padding:9px 14px;border-radius:10px;background:#FFFFFF;border:1px solid #EAE3DA;color:#1C1917;font-weight:600;font-size:0.86rem;cursor:pointer;">📅 Public Events</button>
                    <button type="button" data-explorer-action="open-qr" style="padding:9px 14px;border-radius:10px;background:#FFFFFF;border:1px solid #EAE3DA;color:#1C1917;font-weight:600;font-size:0.86rem;cursor:pointer;">📲 My Check-In QR</button>
                    <a href="/faq/" style="display:inline-flex;align-items:center;gap:5px;padding:9px 14px;border-radius:10px;background:#FAF8F5;border:1px solid #EAE3DA;color:#44403C;font-weight:600;font-size:0.86rem;text-decoration:none;">❓ Help &amp; FAQ</a>
                </div>
            </div>
        `;
    }

    function removeExplorerUi() {
        if (document.body) {
            document.body.classList.remove('fog-explorer-scoped');
        }
        const card = document.getElementById('fogExplorerWelcomeCard');
        if (card) card.remove();
        document.querySelectorAll('[data-fog-explorer-hidden="1"]').forEach((el) => {
            const prev = el.getAttribute('data-fog-explorer-prev-display');
            el.style.display = prev === '__empty__' ? '' : (prev || '');
            el.removeAttribute('data-fog-explorer-hidden');
            el.removeAttribute('data-fog-explorer-prev-display');
        });
    }

    function applyExplorerScoping() {
        if (!isScopedExplorer()) {
            removeExplorerUi();
            return false;
        }
        if (document.body) {
            document.body.classList.add('fog-explorer-scoped');
        }
        for (let i = 0; i < INTERNAL_SUB_SELECTORS.length; i += 1) {
            document.querySelectorAll(INTERNAL_SUB_SELECTORS[i]).forEach((el) => {
                if (!el.hasAttribute('data-fog-explorer-hidden')) {
                    el.setAttribute('data-fog-explorer-hidden', '1');
                    el.setAttribute('data-fog-explorer-prev-display', el.style.display || '__empty__');
                    el.style.display = 'none';
                }
            });
        }
        const homeContainer = document.getElementById('homeTab') || document.getElementById('profileTab');
        if (homeContainer) {
            renderWelcomeCard(homeContainer);
        }
        return true;
    }

    async function maybeAutoMergeAndReturn() {
        if (mergeCheckedThisLoad) return;
        mergeCheckedThisLoad = true;
        try {
            const sessionRes = await fetch('/api/koinonia/public/session', {
                method: 'GET',
                credentials: 'same-origin',
                cache: 'no-store'
            });
            if (sessionRes.ok) {
                const sessionData = await sessionRes.json().catch(() => null);
                if (sessionData && sessionData.mode === 'member' && sessionData.hasPendingGuestMerge) {
                    await fetch('/api/koinonia/public/merge', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        cache: 'no-store',
                        body: JSON.stringify({})
                    }).catch(() => {});
                }
            }
        } catch (_err) {}

        // Honor safe relative ?return=/play after Portal login
        try {
            const params = new URLSearchParams(global.location.search || '');
            const ret = String(params.get('return') || '').trim();
            if (ret === '/play' || ret.startsWith('/play?') || ret.startsWith('/play/')) {
                global.location.replace(ret);
            }
        } catch (_err) {}
    }

    function handleDelegatedClick(event) {
        const target = event.target && event.target.closest ? event.target.closest('[data-explorer-action]') : null;
        if (!target) return;
        const action = target.getAttribute('data-explorer-action');
        if (action === 'open-events' && typeof global.switchTab === 'function') {
            event.preventDefault();
            global.switchTab('eventsTab');
        } else if (action === 'open-qr') {
            event.preventDefault();
            const qrBtn = document.querySelector('[data-profile-action="open-checkin-qr"]');
            if (qrBtn) qrBtn.click();
            else if (typeof global.switchTab === 'function') global.switchTab('profileTab');
        }
    }

    function sync() {
        applyExplorerScoping();
    }

    if (typeof document !== 'undefined') {
        document.addEventListener('click', handleDelegatedClick);
    }

    if (typeof global.addEventListener === 'function') {
        global.addEventListener('fog:auth-ready', (ev) => {
            const detail = ev && ev.detail ? ev.detail : {};
            if (detail.authenticated) {
                applyExplorerScoping();
                void maybeAutoMergeAndReturn();
            } else {
                removeExplorerUi();
            }
        });
    }

    global.FogExplorerView = Object.freeze({
        INTERNAL_GATED_TABS: Array.from(INTERNAL_GATED_TABS),
        isScopedExplorer,
        sync,
        applyExplorerScoping,
        removeExplorerUi,
        maybeAutoMergeAndReturn
    });
})(typeof window !== 'undefined' ? window : globalThis);
