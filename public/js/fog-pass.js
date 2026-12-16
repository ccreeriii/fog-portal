/* ==========================================================================
   FOG Portal — Tiered Frictionless Pass Login & 4-Digit Quick PIN Gate
   Sprint 1B (window.FogPass)
   Strict XSS safety: escapeHtml() + delegated data-* handlers (no inline onclick)
   ========================================================================== */
(function (window, document) {
    'use strict';

    const SENSITIVE_TAB_MAP = Object.freeze({
        directoryTab: { key: 'directory', label: 'Member Directory' },
        journalTab: { key: 'journal', label: 'Private Journal' },
        permissionsTab: { key: 'admin', label: 'Permissions & Admin' },
        activityLogsTab: { key: 'admin', label: 'Audit Logs' },
        membershipAdminTab: { key: 'admin', label: 'Membership Logs' }
    });

    const state = {
        myPass: null,
        myPassExpanded: false,
        myPassQrRenderedForUrl: '',
        pinStatus: null,
        pinStatusFetchedAt: 0,
        activePinResolve: null,
        pinMode: 'verify', // 'verify' | 'setup-first' | 'setup-confirm'
        pinBuffer: '',
        pinFirstEntry: '',
        pinSectionLabel: '',
        pinBusy: false,
        memberModalYouthId: null,
        memberModalName: '',
        memberPassData: null
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function canManageMemberPasses() {
        if (window.koinoniaAuthStatus !== 'authenticated') return false;
        if (window.currentUser === 'celsocreeriii@gmail.com') return true;
        if (typeof window.hasPerm !== 'function') return false;
        return Boolean(
            window.hasPerm('access_directory') ||
            window.hasPerm('access_permissions') ||
            window.hasPerm('manage_permissions')
        );
    }

    function canResetMemberPin() {
        if (window.koinoniaAuthStatus !== 'authenticated') return false;
        if (window.currentUser === 'celsocreeriii@gmail.com') return true;
        if (typeof window.hasPerm !== 'function') return false;
        return Boolean(
            window.hasPerm('access_permissions') ||
            window.hasPerm('manage_permissions')
        );
    }

    function showToast(message, isError = false) {
        let toast = document.getElementById('fogPassToast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'fogPassToast';
            toast.setAttribute('role', 'status');
            toast.setAttribute('aria-live', 'polite');
            toast.style.cssText = [
                'position:fixed',
                'bottom:84px',
                'left:50%',
                'transform:translateX(-50%)',
                'z-index:10050',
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

    async function copyToClipboard(text) {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
                return true;
            }
        } catch (err) {
            // fallback below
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

    function renderQrIntoContainer(containerEl, url, downloadAnchorEl, filename) {
        if (!containerEl || !url) return;
        containerEl.innerHTML = '';

        const renderNow = () => {
            if (window.QRCode && typeof window.QRCode.toCanvas === 'function') {
                const canvas = document.createElement('canvas');
                window.QRCode.toCanvas(canvas, url, {
                    width: 196,
                    margin: 2,
                    color: { dark: '#0F172A', light: '#FFFFFF' }
                }, (err) => {
                    if (err) {
                        containerEl.innerHTML = `<div style="font-size:0.8rem;color:#64748B;padding:12px;">QR unavailable — use Copy Link below.</div>`;
                        return;
                    }
                    containerEl.innerHTML = '';
                    containerEl.appendChild(canvas);
                    if (downloadAnchorEl) {
                        try {
                            downloadAnchorEl.href = canvas.toDataURL('image/png');
                            downloadAnchorEl.download = filename || 'FOG-Quick-Login-Pass.png';
                        } catch (e) {}
                    }
                });
                return true;
            }
            return false;
        };

        if (!renderNow()) {
            containerEl.innerHTML = '<div style="font-size:0.8rem;color:#64748B;padding:24px 12px;">Generating QR…</div>';
            let tries = 0;
            const timer = setInterval(() => {
                tries += 1;
                if (renderNow() || tries > 20) {
                    clearInterval(timer);
                    if (tries > 20 && !containerEl.querySelector('canvas')) {
                        containerEl.innerHTML = '<div style="font-size:0.8rem;color:#64748B;padding:12px;">Use Copy Login Link below.</div>';
                    }
                }
            }, 200);
        }
    }

    function injectStyles() {
        if (document.getElementById('fogPassStyles')) return;
        const style = document.createElement('style');
        style.id = 'fogPassStyles';
        style.textContent = `
            .fog-pass-card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 18px; padding: 0; margin-bottom: 16px; box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04); overflow: hidden; }
            .fog-pass-card-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 16px 18px; }
            .fog-pass-card-title { margin: 0; font-size: 0.98rem; color: #0F172A; font-weight: 800; letter-spacing: -0.01em; }
            .fog-pass-badge { display: inline-flex; align-items: center; gap: 4px; font-size: 0.74rem; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: #ECFDF5; color: #047857; border: 1px solid #A7F3D0; }
            .fog-pass-pill-pin { display: inline-flex; align-items: center; gap: 4px; font-size: 0.74rem; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: #F1F5F9; color: #334155; border: 1px solid #E2E8F0; }
            .fog-pass-toggle-btn { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 18px; background: transparent; border: none; text-align: left; cursor: pointer; color: #0F172A; transition: background 0.15s ease; }
            .fog-pass-toggle-btn:hover, .fog-pass-toggle-btn:focus-visible { background: #F8FAFC; outline: none; }
            .fog-pass-toggle-main { display: flex; flex-direction: column; gap: 7px; min-width: 0; flex: 1 1 auto; }
            .fog-pass-status-pills { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
            .fog-pass-chevron-hint { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; font-size: 0.75rem; font-weight: 700; color: #64748B; padding: 5px 10px; border-radius: 999px; background: #F8FAFC; border: 1px solid #E2E8F0; }
            .fog-pass-chevron { display: inline-block; transition: transform 0.2s ease; }
            .fog-pass-toggle-btn[aria-expanded="true"] .fog-pass-chevron { transform: rotate(180deg); }
            .fog-pass-collapsible-body { padding: 14px 18px 18px; border-top: 1px solid #EEF2F6; }
            .fog-pass-collapsible-body[hidden] { display: none !important; }
            .fog-pass-body { display: flex; gap: 20px; align-items: center; flex-wrap: wrap; }
            .fog-pass-qr-box { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 10px; display: flex; align-items: center; justify-content: center; min-width: 196px; min-height: 196px; }
            .fog-pass-info { flex: 1; min-width: 220px; }
            .fog-pass-hint { font-size: 0.86rem; color: #475569; margin: 0 0 12px; line-height: 1.5; }
            .fog-pass-url-box { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.78rem; background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px; padding: 8px 10px; word-break: break-all; color: #0F172A; margin-bottom: 12px; }
            .fog-pass-actions { display: flex; flex-wrap: wrap; gap: 8px; }
            .fog-pass-meta { font-size: 0.76rem; color: #64748B; margin-top: 10px; }
            .fog-pass-modal-overlay { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.68); z-index: 10020; display: none; align-items: center; justify-content: center; padding: 16px; backdrop-filter: blur(3px); overscroll-behavior: contain; touch-action: pan-y; }
            .fog-pass-modal-overlay.active { display: flex; }
            .fog-pass-modal-card { background: #FFFFFF; border-radius: 20px; width: 100%; max-width: 420px; padding: 24px 22px; box-shadow: 0 24px 60px rgba(15, 23, 42, 0.35); position: relative; max-height: 92vh; max-height: 92dvh; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; touch-action: pan-y; }
            .fog-pin-dots { display: flex; justify-content: center; gap: 16px; margin: 18px 0 14px; }
            .fog-pin-dot { width: 18px; height: 18px; border-radius: 50%; border: 2px solid #CBD5E1; background: #F8FAFC; transition: all 0.15s ease; }
            .fog-pin-dot.filled { background: #F97316; border-color: #EA580C; transform: scale(1.1); }
            .fog-pin-pad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; max-width: 270px; margin: 14px auto 8px; }
            .fog-pin-key { height: 54px; border-radius: 14px; border: 1px solid #E2E8F0; background: #F8FAFC; font-size: 1.3rem; font-weight: 800; color: #0F172A; cursor: pointer; transition: background 0.12s, transform 0.08s; }
            .fog-pin-key:hover { background: #FFF7ED; border-color: #FDBA74; }
            .fog-pin-key:active { transform: scale(0.95); }
            .fog-pin-key.muted { font-size: 0.95rem; font-weight: 700; color: #475569; }
            .fog-pin-error { min-height: 20px; text-align: center; color: #DC2626; font-size: 0.85rem; font-weight: 600; margin-bottom: 6px; }
        `;
        document.head.appendChild(style);
    }

    // ----------------------------------------------------------------------
    // 1. 4-DIGIT QUICK PIN GATE
    // ----------------------------------------------------------------------
    async function fetchPinStatus(force = false) {
        const now = Date.now();
        if (!force && state.pinStatus && now - state.pinStatusFetchedAt < 15000 && state.pinStatus.pinUnlocked) {
            return state.pinStatus;
        }
        try {
            const res = await fetch('/api/pin/status', { credentials: 'same-origin', cache: 'no-store' });
            if (!res.ok) return { hasPin: false, pinUnlocked: false, lockedUntil: null };
            const data = await res.json();
            state.pinStatus = {
                hasPin: Boolean(data.hasPin),
                pinUnlocked: Boolean(data.pinUnlocked),
                lockedUntil: data.lockedUntil || null
            };
            state.pinStatusFetchedAt = Date.now();
            return state.pinStatus;
        } catch (err) {
            return { hasPin: false, pinUnlocked: false, lockedUntil: null };
        }
    }

    function ensurePinModal() {
        injectStyles();
        let overlay = document.getElementById('fogPinGateModal');
        if (overlay) return overlay;

        overlay = document.createElement('div');
        overlay.id = 'fogPinGateModal';
        overlay.className = 'fog-pass-modal-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'fogPinGateTitle');
        overlay.innerHTML = `
            <div class="fog-pass-modal-card">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                    <span style="font-size:0.78rem;font-weight:800;color:#EA580C;text-transform:uppercase;letter-spacing:0.05em;">🔒 Quick Security PIN</span>
                    <button type="button" class="btn btn-outline btn-sm" data-fog-pin-action="cancel" style="padding:4px 10px;">✕</button>
                </div>
                <h3 id="fogPinGateTitle" style="margin:4px 0 6px;text-align:center;font-size:1.25rem;color:#0F172A;">Enter Your 4-Digit Quick PIN</h3>
                <p id="fogPinGateSubtitle" style="margin:0;text-align:center;font-size:0.86rem;color:#64748B;line-height:1.45;"></p>
                <div id="fogPinDots" class="fog-pin-dots" aria-hidden="true">
                    <span class="fog-pin-dot"></span>
                    <span class="fog-pin-dot"></span>
                    <span class="fog-pin-dot"></span>
                    <span class="fog-pin-dot"></span>
                </div>
                <div id="fogPinError" class="fog-pin-error" role="alert"></div>
                <div class="fog-pin-pad">
                    <button type="button" class="fog-pin-key" data-fog-pin-digit="1">1</button>
                    <button type="button" class="fog-pin-key" data-fog-pin-digit="2">2</button>
                    <button type="button" class="fog-pin-key" data-fog-pin-digit="3">3</button>
                    <button type="button" class="fog-pin-key" data-fog-pin-digit="4">4</button>
                    <button type="button" class="fog-pin-key" data-fog-pin-digit="5">5</button>
                    <button type="button" class="fog-pin-key" data-fog-pin-digit="6">6</button>
                    <button type="button" class="fog-pin-key" data-fog-pin-digit="7">7</button>
                    <button type="button" class="fog-pin-key" data-fog-pin-digit="8">8</button>
                    <button type="button" class="fog-pin-key" data-fog-pin-digit="9">9</button>
                    <button type="button" class="fog-pin-key muted" data-fog-pin-action="clear">Clear</button>
                    <button type="button" class="fog-pin-key" data-fog-pin-digit="0">0</button>
                    <button type="button" class="fog-pin-key muted" data-fog-pin-action="backspace">⌫</button>
                </div>
                <p style="text-align:center;font-size:0.76rem;color:#94A3B8;margin:10px 0 0;">Forgot your PIN? Ask a FOG leader with Permissions access to reset it.</p>
            </div>
        `;

        overlay.addEventListener('click', (evt) => {
            if (evt.target === overlay) {
                closePinModal(false);
                return;
            }
            const digitBtn = evt.target.closest('[data-fog-pin-digit]');
            if (digitBtn) {
                handlePinDigit(digitBtn.getAttribute('data-fog-pin-digit'));
                return;
            }
            const actionBtn = evt.target.closest('[data-fog-pin-action]');
            if (actionBtn) {
                const action = actionBtn.getAttribute('data-fog-pin-action');
                if (action === 'cancel') closePinModal(false);
                else if (action === 'clear') { state.pinBuffer = ''; updatePinDots(); }
                else if (action === 'backspace') { state.pinBuffer = state.pinBuffer.slice(0, -1); updatePinDots(); }
            }
        });

        document.addEventListener('keydown', (evt) => {
            const modal = document.getElementById('fogPinGateModal');
            if (!modal || !modal.classList.contains('active')) return;
            if (evt.key >= '0' && evt.key <= '9') {
                evt.preventDefault();
                handlePinDigit(evt.key);
            } else if (evt.key === 'Backspace') {
                evt.preventDefault();
                state.pinBuffer = state.pinBuffer.slice(0, -1);
                updatePinDots();
            } else if (evt.key === 'Escape') {
                evt.preventDefault();
                closePinModal(false);
            }
        });

        document.body.appendChild(overlay);
        return overlay;
    }

    function updatePinDots() {
        const dots = document.querySelectorAll('#fogPinDots .fog-pin-dot');
        dots.forEach((dot, idx) => {
            dot.classList.toggle('filled', idx < state.pinBuffer.length);
        });
    }

    function setPinError(msg) {
        const el = document.getElementById('fogPinError');
        if (el) el.textContent = msg || '';
    }

    function updatePinHeader() {
        const titleEl = document.getElementById('fogPinGateTitle');
        const subEl = document.getElementById('fogPinGateSubtitle');
        const sectionDesc = state.pinSectionLabel ? `to open ${state.pinSectionLabel}` : 'to continue';
        if (state.pinMode === 'setup-first') {
            if (titleEl) titleEl.textContent = 'Create Your 4-Digit Quick PIN';
            if (subEl) subEl.textContent = `Set a fast 4-digit PIN (takes 10 seconds) to protect sensitive views like ${state.pinSectionLabel || 'Directory & Journal'}.`;
        } else if (state.pinMode === 'setup-confirm') {
            if (titleEl) titleEl.textContent = 'Confirm Your 4-Digit Quick PIN';
            if (subEl) subEl.textContent = 'Enter the same 4 digits one more time to confirm.';
        } else {
            if (titleEl) titleEl.textContent = 'Enter Your 4-Digit Quick PIN';
            if (subEl) subEl.textContent = `Verify your 4-digit PIN ${sectionDesc}. Unlocked for 30 minutes.`;
        }
    }

    function closePinModal(unlocked) {
        const overlay = document.getElementById('fogPinGateModal');
        if (overlay) overlay.classList.remove('active');
        state.pinBuffer = '';
        state.pinFirstEntry = '';
        state.pinBusy = false;
        const resolver = state.activePinResolve;
        state.activePinResolve = null;
        if (typeof resolver === 'function') {
            resolver(Boolean(unlocked));
        }
    }

    async function handlePinDigit(digit) {
        if (state.pinBusy || !/^\d$/.test(String(digit))) return;
        if (state.pinBuffer.length >= 4) return;
        setPinError('');
        state.pinBuffer += String(digit);
        updatePinDots();
        if (state.pinBuffer.length < 4) return;

        const entered = state.pinBuffer;
        if (state.pinMode === 'setup-first') {
            state.pinFirstEntry = entered;
            state.pinBuffer = '';
            state.pinMode = 'setup-confirm';
            updatePinHeader();
            updatePinDots();
            return;
        }

        if (state.pinMode === 'setup-confirm') {
            if (entered !== state.pinFirstEntry) {
                state.pinBuffer = '';
                state.pinFirstEntry = '';
                state.pinMode = 'setup-first';
                updatePinHeader();
                updatePinDots();
                setPinError('PINs did not match. Please enter your 4 digits again.');
                return;
            }
            state.pinBusy = true;
            try {
                const res = await fetch('/api/pin/setup', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    body: JSON.stringify({ pin: entered })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok || !data.success) {
                    setPinError(data.error || 'Could not save PIN. Try again.');
                    state.pinBuffer = '';
                    state.pinBusy = false;
                    updatePinDots();
                    return;
                }
                state.pinStatus = { hasPin: true, pinUnlocked: true, lockedUntil: null };
                state.pinStatusFetchedAt = Date.now();
                showToast('4-Digit Quick PIN saved & unlocked!');
                closePinModal(true);
                refreshMyPassCardPinBadge();
            } catch (err) {
                setPinError('Network error saving PIN. Try again.');
                state.pinBuffer = '';
                state.pinBusy = false;
                updatePinDots();
            }
            return;
        }

        // Verify mode
        state.pinBusy = true;
        try {
            const res = await fetch('/api/pin/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ pin: entered })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                setPinError(data.error || 'Incorrect PIN.');
                state.pinBuffer = '';
                state.pinBusy = false;
                updatePinDots();
                return;
            }
            state.pinStatus = { hasPin: true, pinUnlocked: true, lockedUntil: null };
            state.pinStatusFetchedAt = Date.now();
            closePinModal(true);
            refreshMyPassCardPinBadge();
        } catch (err) {
            setPinError('Unable to verify PIN right now.');
            state.pinBuffer = '';
            state.pinBusy = false;
            updatePinDots();
        }
    }

    async function requireSensitivePin(sectionKey, onUnlocked) {
        if (window.koinoniaAuthStatus !== 'authenticated') {
            return false;
        }
        const status = await fetchPinStatus(false);
        if (status.pinUnlocked) {
            if (typeof onUnlocked === 'function') onUnlocked();
            return true;
        }

        const labelMap = {
            directory: 'Member Directory',
            journal: 'Private Journal',
            admin: 'Admin & Permissions',
            shepherd: 'Shepherd Care Dashboard',
            embercare: 'EmberCare Pastoral Care'
        };
        state.pinSectionLabel = labelMap[sectionKey] || String(sectionKey || 'Sensitive Area');
        state.pinBuffer = '';
        state.pinFirstEntry = '';
        state.pinBusy = false;
        state.pinMode = status.hasPin ? 'verify' : 'setup-first';

        const overlay = ensurePinModal();
        updatePinHeader();
        updatePinDots();
        setPinError(status.lockedUntil ? 'PIN temporarily locked due to too many attempts. Please wait a few minutes.' : '');
        overlay.classList.add('active');

        const unlocked = await new Promise((resolve) => {
            state.activePinResolve = resolve;
        });
        if (unlocked && typeof onUnlocked === 'function') {
            onUnlocked();
        }
        return unlocked;
    }

    // ----------------------------------------------------------------------
    // 2. MY QUICK-LOGIN PASS CARD (IN PROFILE)
    // ----------------------------------------------------------------------
    function refreshMyPassCardPinBadge() {
        const badge = document.getElementById('fogMyPassPinStatus');
        if (!badge || !state.pinStatus) return;
        badge.textContent = state.pinStatus.hasPin
            ? '🔒 4-Digit PIN Active'
            : '✨ Set PIN';
    }

    function setMyPassExpanded(card, expanded) {
        if (!card) return;
        state.myPassExpanded = Boolean(expanded);
        const toggleBtn = card.querySelector('[data-fog-pass-action="toggle-my-pass"]');
        const bodyEl = card.querySelector('#fogMyPassCollapsibleBody');
        const labelEl = card.querySelector('.fog-pass-reveal-label');
        if (toggleBtn) {
            toggleBtn.setAttribute('aria-expanded', state.myPassExpanded ? 'true' : 'false');
        }
        if (bodyEl) {
            if (state.myPassExpanded) bodyEl.removeAttribute('hidden');
            else bodyEl.setAttribute('hidden', '');
        }
        if (labelEl) {
            labelEl.textContent = state.myPassExpanded ? 'Hide pass' : 'Tap to reveal';
        }
        if (
            state.myPassExpanded &&
            state.myPass &&
            state.myPass.passUrl &&
            state.myPassQrRenderedForUrl !== state.myPass.passUrl
        ) {
            state.myPassQrRenderedForUrl = state.myPass.passUrl;
            renderQrIntoContainer(
                card.querySelector('#fogMyPassQrBox'),
                state.myPass.passUrl,
                card.querySelector('#fogMyPassDownloadBtn'),
                'My-FOG-Quick-Login-Pass.png'
            );
        }
    }

    async function loadMyPassCard() {
        if (window.koinoniaAuthStatus !== 'authenticated') return;
        const profileTab = document.getElementById('profileTab');
        if (!profileTab) return;
        injectStyles();

        let card = document.getElementById('fogQuickLoginPassCard');
        if (!card) {
            card = document.createElement('section');
            card.id = 'fogQuickLoginPassCard';
            card.className = 'fog-pass-card';
            card.setAttribute('aria-labelledby', 'fogMyPassHeading');
            const headerCard = profileTab.querySelector('.profile-header-card');
            if (headerCard && headerCard.parentNode) {
                headerCard.insertAdjacentElement('afterend', card);
            } else {
                profileTab.prepend(card);
            }

            card.addEventListener('click', async (evt) => {
                const btn = evt.target.closest('[data-fog-pass-action]');
                if (!btn) return;
                const action = btn.getAttribute('data-fog-pass-action');
                if (action === 'toggle-my-pass') {
                    setMyPassExpanded(card, !state.myPassExpanded);
                } else if (action === 'copy-my-pass' && state.myPass && state.myPass.passUrl) {
                    const ok = await copyToClipboard(state.myPass.passUrl);
                    showToast(ok ? 'Quick-Login Pass link copied!' : 'Could not copy link.', !ok);
                } else if (action === 'rotate-my-pass') {
                    const confirmed = window.confirm(
                        'Reset & revoke your current Quick-Login Pass? Your old QR & link will stop working immediately and a brand-new one will be generated.'
                    );
                    if (!confirmed) return;
                    btn.disabled = true;
                    try {
                        const res = await fetch('/api/pass/me/rotate', {
                            method: 'POST',
                            credentials: 'same-origin'
                        });
                        const data = await res.json();
                        if (!res.ok || !data.success) throw new Error(data.error || 'Failed to rotate pass');
                        state.myPass = { ...state.myPass, ...data };
                        state.myPassQrRenderedForUrl = '';
                        renderMyPassCardContents(card, state.myPass, { expanded: true });
                        showToast('New Quick-Login Pass created! Old link revoked.');
                    } catch (err) {
                        showToast(err.message || 'Unable to reset pass.', true);
                        btn.disabled = false;
                    }
                } else if (action === 'setup-my-pin') {
                    await requireSensitivePin('journal', () => {
                        refreshMyPassCardPinBadge();
                    });
                }
            });
        }

        state.myPassExpanded = false;
        state.myPassQrRenderedForUrl = '';

        card.innerHTML = `
            <div class="fog-pass-card-head">
                <h3 id="fogMyPassHeading" class="fog-pass-card-title">⚡ My Quick-Login Pass</h3>
                <span class="fog-pass-badge">Loading…</span>
            </div>
        `;

        try {
            const res = await fetch('/api/pass/me', { credentials: 'same-origin', cache: 'no-store' });
            if (!res.ok) throw new Error('Unable to load Quick-Login Pass');
            const data = await res.json();
            state.myPass = data;
            state.pinStatus = {
                hasPin: Boolean(data.hasPin),
                pinUnlocked: Boolean(data.pinUnlocked),
                lockedUntil: null
            };
            state.pinStatusFetchedAt = Date.now();
            renderMyPassCardContents(card, data, { expanded: false });
        } catch (err) {
            card.innerHTML = `
                <div class="fog-pass-card-head">
                    <h3 id="fogMyPassHeading" class="fog-pass-card-title">⚡ My Quick-Login Pass</h3>
                    <span class="fog-pass-pill-pin" style="color:#B91C1C;">Unavailable offline</span>
                </div>
            `;
        }
    }

    function renderMyPassCardContents(card, data, options = {}) {
        const isExpanded = Boolean(options.expanded);
        state.myPassExpanded = isExpanded;
        state.myPassQrRenderedForUrl = '';

        const expandedAttr = isExpanded ? 'aria-expanded="true"' : 'aria-expanded="false"';
        const pinLabel = data.hasPin ? '🔒 4-Digit PIN Active' : '✨ Set PIN';
        const usedMeta = data.lastUsedAt
            ? `Used ${Number(data.useCount || 0)} time(s) · Last used ${escapeHtml(new Date(data.lastUsedAt).toLocaleString())}`
            : 'Not used yet — scan or open your personal link anytime for 1-tap login.';

        card.innerHTML = `
            <button type="button"
                    class="fog-pass-toggle-btn"
                    data-fog-pass-action="toggle-my-pass"
                    ${expandedAttr}
                    aria-controls="fogMyPassCollapsibleBody">
                <div class="fog-pass-toggle-main">
                    <h3 id="fogMyPassHeading" class="fog-pass-card-title">⚡ My Quick-Login Pass</h3>
                    <div class="fog-pass-status-pills">
                        <span class="fog-pass-badge">✓ 365-Day Session</span>
                        <span id="fogMyPassPinStatus" class="fog-pass-pill-pin">${escapeHtml(pinLabel)}</span>
                    </div>
                </div>
                <span class="fog-pass-chevron-hint">
                    <span class="fog-pass-reveal-label">${isExpanded ? 'Hide pass' : 'Tap to reveal'}</span>
                    <span class="fog-pass-chevron" aria-hidden="true">▾</span>
                </span>
            </button>
            <div id="fogMyPassCollapsibleBody" class="fog-pass-collapsible-body"${isExpanded ? '' : ' hidden'}>
                <div class="fog-pass-body">
                    <div id="fogMyPassQrBox" class="fog-pass-qr-box"></div>
                    <div class="fog-pass-info">
                        <p class="fog-pass-hint"><strong>Keep your pass private — tap Reset anytime if accidentally shared.</strong> Scanning this QR or opening your link logs you straight into the FOG Portal without typing a password.</p>
                        <div class="fog-pass-url-box">${escapeHtml(data.passUrl || '')}</div>
                        <div class="fog-pass-actions">
                            <button type="button" class="btn btn-primary btn-sm" data-fog-pass-action="copy-my-pass">📋 Copy Login Link</button>
                            <a id="fogMyPassDownloadBtn" class="btn btn-outline btn-sm" download="My-FOG-Quick-Login-Pass.png" href="#">📥 Download QR Pass</a>
                            <button type="button" class="btn btn-outline btn-sm" data-fog-pass-action="rotate-my-pass" style="color:#DC2626;border-color:#FCA5A5;">🔄 Reset / Revoke Pass</button>
                            ${!data.hasPin ? '<button type="button" class="btn btn-outline btn-sm" data-fog-pass-action="setup-my-pin">🔒 Set 4-Digit PIN</button>' : ''}
                        </div>
                        <div class="fog-pass-meta">${usedMeta}</div>
                    </div>
                </div>
            </div>
        `;

        if (isExpanded && data.passUrl) {
            state.myPassQrRenderedForUrl = data.passUrl;
            renderQrIntoContainer(
                card.querySelector('#fogMyPassQrBox'),
                data.passUrl,
                card.querySelector('#fogMyPassDownloadBtn'),
                'My-FOG-Quick-Login-Pass.png'
            );
        }
    }

    // ----------------------------------------------------------------------
    // 3. ADMIN DIRECTORY QUICK ACTION: MEMBER PASS MODAL
    // ----------------------------------------------------------------------
    function ensureMemberPassModal() {
        injectStyles();
        let overlay = document.getElementById('fogMemberPassModal');
        if (overlay) return overlay;

        overlay = document.createElement('div');
        overlay.id = 'fogMemberPassModal';
        overlay.className = 'fog-pass-modal-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'fogMemberPassModalTitle');
        overlay.innerHTML = `
            <div class="fog-pass-modal-card">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
                    <h3 id="fogMemberPassModalTitle" style="margin:0;font-size:1.15rem;color:#0F172A;">⚡ Member Quick-Login Pass</h3>
                    <button type="button" class="btn btn-outline btn-sm" data-fog-mp-action="close" style="padding:4px 10px;">✕</button>
                </div>
                <div id="fogMemberPassModalBody"></div>
            </div>
        `;

        overlay.addEventListener('click', async (evt) => {
            if (evt.target === overlay) {
                overlay.classList.remove('active');
                return;
            }
            const btn = evt.target.closest('[data-fog-mp-action]');
            if (!btn) return;
            const action = btn.getAttribute('data-fog-mp-action');
            if (action === 'close') {
                overlay.classList.remove('active');
            } else if (action === 'copy' && state.memberPassData && state.memberPassData.passUrl) {
                const ok = await copyToClipboard(state.memberPassData.passUrl);
                showToast(ok ? 'Member Pass Link copied! Ready to paste in Messenger DM.' : 'Could not copy link.', !ok);
            } else if (action === 'rotate' && state.memberModalYouthId) {
                const ok = window.confirm(
                    `Revoke and reset Quick-Login Pass for ${state.memberModalName || 'this member'}? Their previous link/QR will stop working immediately.`
                );
                if (!ok) return;
                btn.disabled = true;
                try {
                    const res = await fetch(`/api/pass/user/${encodeURIComponent(state.memberModalYouthId)}/rotate`, {
                        method: 'POST',
                        credentials: 'same-origin'
                    });
                    const data = await res.json();
                    if (!res.ok || !data.success) throw new Error(data.error || 'Rotate failed');
                    state.memberPassData = data;
                    renderMemberPassModalBody(data);
                    showToast('Member pass link revoked & rotated!');
                } catch (err) {
                    showToast(err.message || 'Unable to reset member pass.', true);
                    btn.disabled = false;
                }
            } else if (action === 'reset-pin' && state.memberModalYouthId) {
                const ok = window.confirm(
                    `Reset the 4-digit security PIN for ${state.memberModalName || 'this member'}? They will be prompted to create a fresh PIN next time.`
                );
                if (!ok) return;
                btn.disabled = true;
                try {
                    const res = await fetch(`/api/pin/reset/${encodeURIComponent(state.memberModalYouthId)}`, {
                        method: 'POST',
                        credentials: 'same-origin'
                    });
                    const data = await res.json();
                    if (!res.ok || !data.success) throw new Error(data.error || 'PIN reset failed');
                    if (state.memberPassData) state.memberPassData.hasPin = false;
                    renderMemberPassModalBody(state.memberPassData);
                    showToast('Member 4-digit PIN cleared!');
                } catch (err) {
                    showToast(err.message || 'Unable to reset member PIN.', true);
                    btn.disabled = false;
                }
            }
        });

        document.body.appendChild(overlay);
        return overlay;
    }

    function renderMemberPassModalBody(data) {
        const body = document.getElementById('fogMemberPassModalBody');
        if (!body || !data) return;

        const usedText = data.lastUsedAt
            ? `Used ${Number(data.useCount || 0)} time(s) · Last used ${escapeHtml(new Date(data.lastUsedAt).toLocaleString())}`
            : 'Not used yet';

        body.innerHTML = `
            <p style="margin:0 0 12px;font-size:0.88rem;color:#475569;line-height:1.45;">
                Send this private login link to <strong>${escapeHtml(data.memberName || state.memberModalName)}</strong> via Messenger DM so they can log in with 1 tap.
            </p>
            <div style="display:flex;justify-content:center;margin-bottom:12px;">
                <div id="fogMemberPassQrBox" class="fog-pass-qr-box"></div>
            </div>
            <div class="fog-pass-url-box">${escapeHtml(data.passUrl || '')}</div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                <button type="button" class="btn btn-primary btn-sm" data-fog-mp-action="copy" style="flex:1;">📋 Copy Link</button>
                <a id="fogMemberPassDownloadBtn" class="btn btn-outline btn-sm" download="FOG-Pass.png" href="#">📥 Download QR</a>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                <button type="button" class="btn btn-outline btn-sm" data-fog-mp-action="rotate" style="flex:1;color:#DC2626;border-color:#FCA5A5;">🔄 Revoke &amp; Reset Pass</button>
                ${canResetMemberPin() && data.hasPin ? '<button type="button" class="btn btn-outline btn-sm" data-fog-mp-action="reset-pin" style="color:#B45309;border-color:#FCD34D;">🔓 Reset 4-Digit PIN</button>' : ''}
            </div>
            <div class="fog-pass-meta">${usedText}</div>
        `;

        const safeFile = `FOG-Pass-${String(data.memberName || 'Member').replace(/[^a-z0-9]+/gi, '-')}.png`;
        renderQrIntoContainer(
            body.querySelector('#fogMemberPassQrBox'),
            data.passUrl,
            body.querySelector('#fogMemberPassDownloadBtn'),
            safeFile
        );
    }

    async function openMemberPassModal(youthId, memberName) {
        if (!canManageMemberPasses()) {
            showToast('You do not have permission to view member pass links.', true);
            return;
        }
        const overlay = ensureMemberPassModal();
        state.memberModalYouthId = youthId;
        state.memberModalName = memberName || '';
        state.memberPassData = null;

        const titleEl = document.getElementById('fogMemberPassModalTitle');
        if (titleEl) titleEl.textContent = `⚡ Pass Link — ${memberName || 'Member'}`;
        const body = document.getElementById('fogMemberPassModalBody');
        if (body) body.innerHTML = '<p style="text-align:center;color:#64748B;padding:24px 0;">Loading Quick-Login Pass…</p>';
        overlay.classList.add('active');

        try {
            const res = await fetch(`/api/pass/user/${encodeURIComponent(youthId)}`, {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Unable to load pass');
            state.memberPassData = data;
            renderMemberPassModalBody(data);
        } catch (err) {
            if (body) {
                body.innerHTML = `<p style="color:#DC2626;font-size:0.9rem;">${escapeHtml(err.message || 'Unable to load pass link.')}</p>`;
            }
        }
    }

    // ----------------------------------------------------------------------
    // 4. DIRECTORY ACTION BUTTONS + TAB PIN HOOKS + PASS_LOGIN BOOTSTRAP
    // ----------------------------------------------------------------------
    function injectDirectoryPassButtons() {
        if (!canManageMemberPasses()) return;
        const container = document.getElementById('directoryTableContainer');
        if (!container) return;

        const items = container.querySelectorAll('.directory-list-item');
        items.forEach((item) => {
            const actions = item.querySelector('.directory-list-actions');
            if (!actions || actions.querySelector('[data-fog-pass-member-id]')) return;
            const viewBtn = actions.querySelector('button[onclick*="openViewProfileModal"]');
            if (!viewBtn) return;
            const match = String(viewBtn.getAttribute('onclick') || '').match(/openViewProfileModal\((\d+)\)/);
            if (!match) return;
            const youthId = match[1];
            const nameEl = item.querySelector('.directory-list-name');
            const memberName = nameEl ? nameEl.textContent.trim() : '';

            const passBtn = document.createElement('button');
            passBtn.type = 'button';
            passBtn.className = 'btn btn-outline btn-sm';
            passBtn.style.cssText = 'padding:4px 8px;font-size:0.75rem;border-color:#FDBA74;color:#C2410C;background:#FFF7ED;font-weight:700;';
            passBtn.setAttribute('data-fog-pass-member-id', youthId);
            passBtn.setAttribute('data-fog-pass-member-name', memberName);
            passBtn.textContent = '⚡ Pass Link';
            actions.insertBefore(passBtn, actions.firstChild);
        });
    }

    function bindDelegatedDirectoryClicks() {
        document.addEventListener('click', (evt) => {
            const btn = evt.target.closest('[data-fog-pass-member-id]');
            if (!btn) return;
            const youthId = btn.getAttribute('data-fog-pass-member-id');
            const memberName = btn.getAttribute('data-fog-pass-member-name') || '';
            if (youthId) openMemberPassModal(youthId, memberName);
        });
    }

    function wrapDirectoryRenderer() {
        if (typeof window.renderDirectoryList === 'function' && !window.renderDirectoryList._fogPassWrapped) {
            const origRender = window.renderDirectoryList;
            const wrapped = function () {
                const res = origRender.apply(this, arguments);
                injectDirectoryPassButtons();
                return res;
            };
            wrapped._fogPassWrapped = true;
            window.renderDirectoryList = wrapped;
        }
    }

    function wrapSwitchTabForPinGate() {
        if (typeof window.switchTab !== 'function' || window.switchTab._fogPassPinWrapped) return;
        const origSwitchTab = window.switchTab;

        const wrappedSwitchTab = async function (tabId, subTabId) {
            const isSensitiveJournalSubtab =
                tabId === 'discipleshipTab' &&
                typeof subTabId === 'string' &&
                subTabId.toLowerCase() === 'journal';
            const sensitiveMeta = isSensitiveJournalSubtab
                ? { key: 'journal', label: 'Private Journal' }
                : SENSITIVE_TAB_MAP[tabId];

            if (sensitiveMeta && window.koinoniaAuthStatus === 'authenticated') {
                const unlocked = await requireSensitivePin(sensitiveMeta.key);
                if (!unlocked) return false;
            }

            const result = await origSwitchTab.apply(this, arguments);

            if (tabId === 'profileTab' && window.koinoniaAuthStatus === 'authenticated') {
                setTimeout(() => { loadMyPassCard(); }, 60);
            }
            return result;
        };
        wrappedSwitchTab._fogPassPinWrapped = true;
        window.switchTab = wrappedSwitchTab;
    }

    function wrapGrowthJournalSubTab() {
        if (typeof window.switchGrowthSubTab === 'function' && !window.switchGrowthSubTab._fogPassPinWrapped) {
            const origGrowthSub = window.switchGrowthSubTab;
            const wrapped = async function (subName) {
                if (typeof subName === 'string' && subName.toLowerCase() === 'journal' && window.koinoniaAuthStatus === 'authenticated') {
                    const unlocked = await requireSensitivePin('journal');
                    if (!unlocked) return false;
                }
                return origGrowthSub.apply(this, arguments);
            };
            wrapped._fogPassPinWrapped = true;
            window.switchGrowthSubTab = wrapped;
        }
    }

    function handlePassLoginBootstrap() {
        const params = new URLSearchParams(window.location.search);
        const isPassLogin = params.get('pass_login') === '1';

        Promise.resolve(window.authReady).catch(() => null).then(() => {
            wrapSwitchTabForPinGate();
            wrapDirectoryRenderer();
            wrapGrowthJournalSubTab();

            if (isPassLogin && window.koinoniaAuthStatus === 'authenticated') {
                params.delete('pass_login');
                const nextSearch = params.toString();
                const cleanUrl = window.location.pathname + (nextSearch ? `?${nextSearch}` : '') + window.location.hash;
                try {
                    window.history.replaceState({}, '', cleanUrl);
                } catch (e) {}

                const formParam = params.get('form');
                const eventParam = params.get('event');
                if (!formParam && !eventParam) {
                    setTimeout(() => {
                        if (typeof window.switchTab === 'function') {
                            window.switchTab('pulseDashboardTab');
                        }
                        showToast('Welcome back! Signed in with your Quick-Login Pass.');
                    }, 120);
                }
            }
        });
    }

    function init() {
        injectStyles();
        bindDelegatedDirectoryClicks();
        wrapSwitchTabForPinGate();
        wrapDirectoryRenderer();
        wrapGrowthJournalSubTab();
        handlePassLoginBootstrap();
        window.addEventListener('load', () => {
            wrapSwitchTabForPinGate();
            wrapDirectoryRenderer();
            wrapGrowthJournalSubTab();
            injectDirectoryPassButtons();
        });
    }

    const FogPass = {
        requireSensitivePin,
        openMemberPassModal,
        loadMyPassCard,
        fetchPinStatus,
        injectDirectoryPassButtons,
        escapeHtml
    };

    window.FogPass = FogPass;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})(window, document);
