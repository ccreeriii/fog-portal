/* ==========================================================================
   FOG Portal v149 — Homepage Featured Spotlight Carousel & Admin Manager
   Auto-curated Event Posters + Event Highlights + Admin-Pinned Announcements
   Strict XSS Safety: escapeHtml() on all dynamic values, delegated listeners,
   ZERO inline event attributes, signature-diff zero flicker, instant
   post-login & Home-return recovery, reliable 3.5s self-healing auto-rotation.
   ========================================================================== */
(function (root, factory) {
    'use strict';

    const api = factory(root, root && root.document ? root.document : null);

    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.FogHomeSpotlight = api;
    }
})(typeof window !== 'undefined' ? window : globalThis, function (window, document) {
    'use strict';

    const AUTO_ADVANCE_MS = 3500;
    const TOUCH_RESUME_DELAY_MS = 2000;
    const ALLOWED_PORTAL_TABS = Object.freeze([
        'events',
        'forms',
        'growth',
        'prayer',
        'groups',
        'arcade',
        'equip',
        'calendar',
        'profile',
        'inbox'
    ]);

    const state = {
        initialized: false,
        loading: false,
        fetchPromise: null,
        fetchSeq: 0,
        inFlightAuthKey: '',
        loadedOnce: false,
        slides: [],
        canManage: false,
        activeIndex: 0,
        autoTimer: null,
        touchResumeTimer: null,
        scrollSyncTimer: null,
        programmaticScrollUntil: 0,
        lastTouchAt: 0,
        wasHomeActive: false,
        isPointerHovering: false,
        isFocusWithin: false,
        isTouching: false,
        managerOpen: false,
        managerSpotlights: [],
        managerEvents: [],
        editingId: null,
        pendingImageData: '',
        pendingImageFilename: '',
        removeExistingImage: false,
        saving: false,
        observersBound: false
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatBytes(bytes) {
        if (window && window.FogEventMedia && typeof window.FogEventMedia.formatBytes === 'function') {
            return window.FogEventMedia.formatBytes(bytes);
        }
        const num = Number(bytes) || 0;
        if (num < 1024) return `${num} B`;
        if (num < 1024 * 1024) return `${Math.round(num / 1024)} KB`;
        return `${(num / (1024 * 1024)).toFixed(1)} MB`;
    }

    function isSafeSlideImageUrl(url) {
        if (typeof url !== 'string') return false;
        const trimmed = url.trim();
        if (!trimmed) return false;
        if (/^data:/i.test(trimmed)) return false;
        if (/^\/(?:uploads|api\/events|img|runtime-media)\/[A-Za-z0-9._\-/]+(?:\?[A-Za-z0-9._=&-]+)?$/i.test(trimmed)) {
            return true;
        }
        return /^https?:\/\/[^\s<>"']+$/i.test(trimmed);
    }

    function isSafeRelativePath(rawPath) {
        if (typeof rawPath !== 'string') return false;
        const trimmed = rawPath.trim();
        if (!trimmed || trimmed.length > 240) return false;
        if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) return false;
        if (/(?:https?:|javascript:|data:|vbscript:)/i.test(trimmed)) return false;
        if (/[\s<>"'`\\]/.test(trimmed) || /[\x00-\x1f\x7f]/.test(trimmed) || trimmed.includes('..')) return false;
        return true;
    }

    function isOfflineReadonlyMember(env) {
        const ctx = env || window;
        if (!ctx) return false;
        return Boolean(
            ctx.koinoniaAuthStatus === 'offline-readonly' &&
            ctx.currentMember &&
            Number.isSafeInteger(Number(ctx.currentMember.id)) &&
            Number(ctx.currentMember.id) > 0
        );
    }

    function isAuthenticated(env) {
        const ctx = env || window;
        if (!ctx) return false;
        if (
            ctx.koinoniaAuthStatus === 'guest' ||
            ctx.isGuestMode === true
        ) {
            return false;
        }
        if (ctx.koinoniaAuthStatus === 'offline-readonly') {
            return isOfflineReadonlyMember(ctx);
        }
        if (ctx.koinoniaAuthStatus === 'authenticated') return true;
        return Boolean(
            ctx.currentMember &&
            Number.isSafeInteger(Number(ctx.currentMember.id)) &&
            Number(ctx.currentMember.id) > 0
        );
    }

    function getAuthKey(env) {
        const ctx = env || window;
        if (!ctx || !isAuthenticated(ctx)) return 'unauthenticated';
        const memberId = ctx.currentMember && Number(ctx.currentMember.id);
        if (Number.isSafeInteger(memberId) && memberId > 0) {
            return `member:${memberId}`;
        }
        return `user:${String(ctx.currentUser || 'authenticated')}`;
    }

    function prefersReducedMotion(env) {
        const ctx = env || window;
        if (!ctx || typeof ctx.matchMedia !== 'function') return false;
        try {
            return Boolean(ctx.matchMedia('(prefers-reduced-motion: reduce)').matches);
        } catch (_err) {
            return false;
        }
    }

    function isManagerModalOpen(doc) {
        if (state.managerOpen) return true;
        const d = doc || document;
        if (!d) return false;
        const modal = d.getElementById('spotlightManagerModal');
        return Boolean(modal && modal.classList && modal.classList.contains('active'));
    }

    function isHomeActive(doc) {
        const d = doc || document;
        if (!d) return false;

        const mainApp = d.getElementById('mainApp');
        if (mainApp && (mainApp.hidden || (mainApp.style && mainApp.style.display === 'none'))) {
            return false;
        }
        const mainContainer = d.getElementById('mainContainer');
        if (mainContainer && (mainContainer.hidden || (mainContainer.style && mainContainer.style.display === 'none'))) {
            return false;
        }

        const homeTab = d.getElementById('pulseDashboardTab');
        const homeTabActive = Boolean(
            homeTab &&
            homeTab.classList &&
            homeTab.classList.contains('active') &&
            !homeTab.hidden &&
            (!homeTab.style || homeTab.style.display !== 'none')
        );
        const bodyHomeActive = Boolean(
            d.body &&
            d.body.classList &&
            d.body.classList.contains('fog-home-active')
        );
        return homeTabActive || bodyHomeActive;
    }

    function isHomeVisible(env, doc) {
        const d = doc || document;
        if (!d) return false;
        if (d.hidden || (d.visibilityState && d.visibilityState !== 'visible')) return false;
        if (!isHomeActive(d)) return false;
        const zone = d.getElementById('fogHomeSpotlightZone');
        if (zone && zone.hidden) return false;
        return true;
    }

    function shouldAutoAdvance(env, doc) {
        const ctx = env || window;
        const d = doc || document;
        if (state.slides.length <= 1) return false;
        if (state.isPointerHovering || state.isFocusWithin || state.isTouching || isManagerModalOpen(d)) {
            return false;
        }
        if (prefersReducedMotion(ctx)) return false;
        return isHomeVisible(ctx, d);
    }

    function buildSlidesSignature(slides, canManage) {
        const safeSlides = Array.isArray(slides) ? slides : [];
        return JSON.stringify({
            canManage: Boolean(canManage),
            slides: safeSlides.map(s => [
                String(s.id || ''),
                String(s.title || ''),
                String(s.subtitle || ''),
                String(s.badge || ''),
                String(s.image_url || ''),
                String(s.target_type || 'none'),
                String(s.target_value || ''),
                String(s.cta_label || '')
            ])
        });
    }

    function clearTouchResumeTimer() {
        if (state.touchResumeTimer !== null) {
            clearTimeout(state.touchResumeTimer);
            state.touchResumeTimer = null;
        }
    }

    function resetTransientInteractionFlags() {
        clearTouchResumeTimer();
        state.isPointerHovering = false;
        state.isFocusWithin = false;
        state.isTouching = false;
        state.lastTouchAt = 0;
    }

    function stopAutoAdvance() {
        if (state.autoTimer !== null) {
            clearInterval(state.autoTimer);
            state.autoTimer = null;
        }
    }

    function startAutoAdvance(resetExisting = false) {
        if (!shouldAutoAdvance()) {
            stopAutoAdvance();
            return false;
        }
        if (resetExisting) {
            stopAutoAdvance();
        }
        if (state.autoTimer !== null) return true;
        state.autoTimer = setInterval(() => {
            if (!shouldAutoAdvance()) {
                stopAutoAdvance();
                return;
            }
            advanceToNextSlide();
        }, AUTO_ADVANCE_MS);
        return true;
    }

    function restartAutoAdvance() {
        return startAutoAdvance(true);
    }

    function syncAutoAdvanceTimer() {
        return startAutoAdvance(false);
    }

    function clearSpotlightState() {
        stopAutoAdvance();
        resetTransientInteractionFlags();
        if (state.scrollSyncTimer !== null) {
            clearTimeout(state.scrollSyncTimer);
            state.scrollSyncTimer = null;
        }
        state.programmaticScrollUntil = 0;
        state.fetchSeq += 1;
        state.fetchPromise = null;
        state.loading = false;
        state.inFlightAuthKey = '';
        state.loadedOnce = false;
        state.wasHomeActive = false;
        state.slides = [];
        state.canManage = false;
        state.activeIndex = 0;
        state.managerSpotlights = [];
        state.managerEvents = [];
        state.editingId = null;

        if (document) {
            const zone = document.getElementById('fogHomeSpotlightZone');
            const host = document.getElementById('fogHomeSpotlightHost');
            const manageBtn = document.getElementById('fogHomeSpotlightManageBtn');
            if (zone) zone.hidden = true;
            if (manageBtn) manageBtn.hidden = true;
            if (host) {
                host.innerHTML = '';
                if (host.dataset) {
                    delete host.dataset.spotlightSignature;
                }
            }
        }
    }

    function updatePaginationDots() {
        if (!document) return;
        const dots = document.querySelectorAll('#fogHomeSpotlightZone .fh-spotlight-dot');
        dots.forEach((dot, idx) => {
            const active = idx === state.activeIndex;
            dot.classList.toggle('is-active', active);
            dot.setAttribute('aria-current', active ? 'true' : 'false');
        });
    }

    function getTrackSlideWidth(track) {
        if (!track) return 0;
        const clientWidth = Number(track.clientWidth) || 0;
        if (clientWidth > 0) return clientWidth;
        if (typeof track.getBoundingClientRect === 'function') {
            try {
                const rect = track.getBoundingClientRect();
                const rectWidth = rect ? Number(rect.width) || 0 : 0;
                if (rectWidth > 0) return rectWidth;
            } catch (_err) {
                return 0;
            }
        }
        return 0;
    }

    function goToSlide(index, smooth = true) {
        if (!document || state.slides.length === 0) return false;
        const count = state.slides.length;
        const normalized = ((Number(index) || 0) % count + count) % count;

        const track = document.getElementById('fogHomeSpotlightTrack');
        if (track) {
            const width = getTrackSlideWidth(track);
            if (width <= 0) {
                // Layout still settling — retry cleanly on next tick instead of sticking at scrollLeft = 0
                return false;
            }

            state.activeIndex = normalized;
            updatePaginationDots();

            const targetLeft = normalized * width;
            const useSmooth = Boolean(smooth && !prefersReducedMotion());
            state.programmaticScrollUntil = useSmooth ? Date.now() + 550 : 0;

            if (typeof track.scrollTo === 'function') {
                try {
                    track.scrollTo({
                        left: targetLeft,
                        behavior: useSmooth ? 'smooth' : 'auto'
                    });
                } catch (_err) {
                    track.scrollLeft = targetLeft;
                }
            } else {
                track.scrollLeft = targetLeft;
            }
            return true;
        }

        state.activeIndex = normalized;
        updatePaginationDots();
        return true;
    }

    function advanceToNextSlide() {
        if (state.slides.length <= 1) return false;
        const nextIndex = (state.activeIndex + 1) % state.slides.length;
        return goToSlide(nextIndex, true);
    }

    function stepCarousel(delta) {
        if (state.slides.length <= 1) return false;
        const moved = goToSlide(state.activeIndex + delta, true);
        if (moved && state.autoTimer !== null) {
            restartAutoAdvance();
        }
        return moved;
    }

    function pauseForTouchInteraction(isTouchEvent) {
        if (isTouchEvent) {
            state.lastTouchAt = Date.now();
            state.isPointerHovering = false;
        }
        clearTouchResumeTimer();
        state.programmaticScrollUntil = 0;
        state.isTouching = true;
        stopAutoAdvance();
    }

    function scheduleTouchResume(isTouchEvent) {
        if (isTouchEvent) {
            state.lastTouchAt = Date.now();
        }
        clearTouchResumeTimer();
        state.touchResumeTimer = setTimeout(() => {
            state.touchResumeTimer = null;
            state.isTouching = false;
            if (isTouchEvent) {
                state.isPointerHovering = false;
                state.isFocusWithin = false;
                state.lastTouchAt = 0;
            }
            restartAutoAdvance();
        }, TOUCH_RESUME_DELAY_MS);
    }

    function bindTrackListeners() {
        if (!document) return;
        const track = document.getElementById('fogHomeSpotlightTrack');
        if (!track) return;
        const container = document.getElementById('fogHomeSpotlightFrame') || track;

        if (!container.dataset || container.dataset.spotlightHoverBound !== '1') {
            if (container.dataset) container.dataset.spotlightHoverBound = '1';

            if (typeof container.addEventListener === 'function') {
                container.addEventListener('mouseenter', () => {
                    if (state.lastTouchAt && (Date.now() - state.lastTouchAt) < 1000) return;
                    state.isPointerHovering = true;
                    stopAutoAdvance();
                });

                container.addEventListener('mouseleave', () => {
                    state.isPointerHovering = false;
                    syncAutoAdvanceTimer();
                });

                container.addEventListener('focusin', () => {
                    if (state.lastTouchAt && (Date.now() - state.lastTouchAt) < 1000) return;
                    state.isFocusWithin = true;
                    stopAutoAdvance();
                });

                container.addEventListener('focusout', (evt) => {
                    const nextTarget = evt && evt.relatedTarget ? evt.relatedTarget : null;
                    if (nextTarget && typeof container.contains === 'function' && container.contains(nextTarget)) {
                        return;
                    }
                    state.isFocusWithin = false;
                    syncAutoAdvanceTimer();
                });
            }
        }

        if (!track.dataset || track.dataset.spotlightBound !== '1') {
            if (track.dataset) track.dataset.spotlightBound = '1';

            if (typeof track.addEventListener === 'function') {
                track.addEventListener('scroll', () => {
                    if (state.scrollSyncTimer !== null) clearTimeout(state.scrollSyncTimer);
                    state.scrollSyncTimer = setTimeout(() => {
                        state.scrollSyncTimer = null;
                        if (state.programmaticScrollUntil && Date.now() < state.programmaticScrollUntil) {
                            return;
                        }
                        const width = getTrackSlideWidth(track);
                        if (width <= 0 || state.slides.length === 0) return;
                        const nextIdx = Math.max(
                            0,
                            Math.min(state.slides.length - 1, Math.round((Number(track.scrollLeft) || 0) / width))
                        );
                        if (nextIdx !== state.activeIndex) {
                            state.activeIndex = nextIdx;
                            updatePaginationDots();
                        }
                    }, 120);
                }, { passive: true });

                const onTouchPause = (evt) => {
                    const isTouch = !evt || evt.type === 'touchstart' || !evt.pointerType || evt.pointerType === 'touch' || evt.pointerType === 'pen';
                    pauseForTouchInteraction(isTouch);
                };

                const onTouchEnd = (evt) => {
                    const isTouch = !evt || evt.type === 'touchend' || evt.type === 'touchcancel' || !evt.pointerType || evt.pointerType === 'touch' || evt.pointerType === 'pen';
                    scheduleTouchResume(isTouch);
                };

                track.addEventListener('touchstart', onTouchPause, { passive: true });
                track.addEventListener('touchend', onTouchEnd, { passive: true });
                track.addEventListener('touchcancel', onTouchEnd, { passive: true });
                track.addEventListener('pointerdown', onTouchPause, { passive: true });
                track.addEventListener('pointerup', onTouchEnd, { passive: true });
                track.addEventListener('pointercancel', onTouchEnd, { passive: true });
            }
        }
    }

    function renderSpotlightCarousel(slides, canManage) {
        if (!document) return false;
        const zone = document.getElementById('fogHomeSpotlightZone');
        const host = document.getElementById('fogHomeSpotlightHost');
        const manageBtn = document.getElementById('fogHomeSpotlightManageBtn');
        if (!zone || !host) return false;

        const safeSlides = Array.isArray(slides) ? slides.slice(0, 8) : [];
        const manageable = Boolean(canManage);
        state.slides = safeSlides;
        state.canManage = manageable;

        if (manageBtn) {
            manageBtn.hidden = !manageable;
        }

        const nextSignature = buildSlidesSignature(safeSlides, manageable);
        if (host.dataset && host.dataset.spotlightSignature === nextSignature) {
            zone.hidden = safeSlides.length === 0 && !manageable;
            syncAutoAdvanceTimer();
            return false;
        }

        if (safeSlides.length === 0) {
            stopAutoAdvance();
            state.activeIndex = 0;
            if (!manageable) {
                zone.hidden = true;
                host.innerHTML = '';
            } else {
                zone.hidden = false;
                host.innerHTML = [
                    '<div class="fh-spotlight-empty-cta">',
                    '  <span class="fh-spotlight-empty-text">Feature an announcement or event banner</span>',
                    '  <button type="button" class="fh-spotlight-empty-btn" data-spotlight-action="open-manager">+ Add Spotlight</button>',
                    '</div>'
                ].join('');
            }
            if (host.dataset) {
                host.dataset.spotlightSignature = nextSignature;
            }
            return true;
        }

        zone.hidden = false;
        if (state.activeIndex >= safeSlides.length) {
            state.activeIndex = 0;
        }

        const slidesHtml = safeSlides.map((slide, idx) => {
            const hasImage = isSafeSlideImageUrl(slide.image_url);
            const targetType = String(slide.target_type || 'none');
            const targetValue = String(slide.target_value || '');
            const isClickable = targetType !== 'none' && targetValue !== '';
            const badgeText = String(slide.badge || 'Featured');
            const isAmberBadge = slide.source === 'pinned' || slide.source === 'upcoming_event';
            const titleText = String(slide.title || 'Featured');
            const subtitleText = String(slide.subtitle || '');
            const ctaText = isClickable
                ? (slide.cta_label || (targetType === 'tab' ? 'Explore' : 'View'))
                : '';

            const tagName = isClickable ? 'button' : 'article';
            const typeAttr = isClickable ? ' type="button"' : '';
            const clickAttrs = isClickable
                ? ` data-spotlight-slide-index="${idx}" data-spotlight-target-type="${escapeHtml(targetType)}" data-spotlight-target-value="${escapeHtml(targetValue)}" aria-label="${escapeHtml(titleText)}${subtitleText ? ' — ' + escapeHtml(subtitleText) : ''}"`
                : ` data-spotlight-slide-index="${idx}"`;
            const slideClasses = [
                'fh-spotlight-slide',
                hasImage ? '' : 'fh-spotlight-slide--gradient',
                isClickable ? 'fh-spotlight-slide--clickable' : ''
            ].filter(Boolean).join(' ');

            const loadingAttr = idx === 0 ? 'eager' : 'lazy';
            const imageHtml = hasImage
                ? `<img class="fh-spotlight-img" src="${escapeHtml(slide.image_url)}" alt="${escapeHtml(titleText)}" loading="${loadingAttr}" decoding="async">`
                : '';

            return [
                `<${tagName}${typeAttr} class="${slideClasses}"${clickAttrs}>`,
                imageHtml,
                '  <div class="fh-spotlight-scrim" aria-hidden="true"></div>',
                '  <div class="fh-spotlight-overlay">',
                '    <div class="fh-spotlight-top">',
                `      <span class="fh-spotlight-badge${isAmberBadge ? ' fh-spotlight-badge--amber' : ''}">${escapeHtml(badgeText)}</span>`,
                '    </div>',
                '    <div class="fh-spotlight-bottom">',
                '      <div class="fh-spotlight-copy">',
                `        <p class="fh-spotlight-title">${escapeHtml(titleText)}</p>`,
                subtitleText ? `        <p class="fh-spotlight-subtitle">${escapeHtml(subtitleText)}</p>` : '',
                '      </div>',
                ctaText ? `      <span class="fh-spotlight-cta" aria-hidden="true">${escapeHtml(ctaText)} →</span>` : '',
                '    </div>',
                '  </div>',
                `</${tagName}>`
            ].join('');
        }).join('');

        const navHtml = safeSlides.length > 1
            ? [
                '<button type="button" class="fh-spotlight-nav fh-spotlight-nav--prev" data-spotlight-action="prev" aria-label="Previous spotlight">&#8249;</button>',
                '<button type="button" class="fh-spotlight-nav fh-spotlight-nav--next" data-spotlight-action="next" aria-label="Next spotlight">&#8250;</button>'
            ].join('')
            : '';

        const dotsHtml = safeSlides.length > 1
            ? `<div class="fh-spotlight-dots" role="tablist" aria-label="Spotlight slides">${safeSlides.map((s, idx) =>
                `<button type="button" class="fh-spotlight-dot${idx === state.activeIndex ? ' is-active' : ''}" data-spotlight-dot="${idx}" aria-label="Go to slide ${idx + 1}: ${escapeHtml(s.title || 'Spotlight')}" aria-current="${idx === state.activeIndex ? 'true' : 'false'}"></button>`
            ).join('')}</div>`
            : '';

        host.innerHTML = [
            '<div id="fogHomeSpotlightFrame" class="fh-spotlight-frame">',
            `  <div id="fogHomeSpotlightTrack" class="fh-spotlight-track" role="region" aria-roledescription="carousel" aria-label="Featured and Highlights">${slidesHtml}</div>`,
            navHtml,
            '</div>',
            dotsHtml
        ].join('');

        if (host.dataset) {
            host.dataset.spotlightSignature = nextSignature;
        }

        bindTrackListeners();
        if (state.activeIndex > 0) {
            goToSlide(state.activeIndex, false);
        }
        restartAutoAdvance();
        return true;
    }

    function executeSlideTarget(slide) {
        if (!slide || !window) return false;
        const targetType = String(slide.target_type || 'none').toLowerCase();
        const targetValue = String(slide.target_value || '').trim();

        if (targetType === 'none' || !targetValue) return false;

        if (targetType === 'event') {
            if (!/^[1-9]\d*$/.test(targetValue)) return false;
            const eventId = Number(targetValue);
            if (typeof window.switchTab === 'function') {
                window.switchTab('eventsTab');
            } else if (typeof window.hubNavTo === 'function') {
                window.hubNavTo('events');
            }

            setTimeout(() => {
                if (typeof window.openEventDetails === 'function') {
                    window.openEventDetails(eventId);
                    return;
                }
                if (typeof window.viewEventDetails === 'function') {
                    window.viewEventDetails(eventId);
                    return;
                }
                if (typeof window.openAnalyticsModal === 'function') {
                    const caps = typeof window.getEventViewerCapabilities === 'function'
                        ? window.getEventViewerCapabilities()
                        : null;
                    if (!caps || caps.canViewDetails) {
                        window.openAnalyticsModal(eventId);
                        return;
                    }
                }
                if (
                    slide.source === 'event_highlight' &&
                    isSafeSlideImageUrl(slide.image_url) &&
                    window.FogEventMedia &&
                    typeof window.FogEventMedia.openLightbox === 'function'
                ) {
                    window.FogEventMedia.openLightbox(
                        [{ url: slide.image_url, caption: slide.subtitle || slide.title || 'Event Highlight' }],
                        0
                    );
                    return;
                }
                if (typeof window.launchPublicPrereg === 'function' && slide.source !== 'event_highlight') {
                    window.launchPublicPrereg(eventId);
                }
            }, 90);
            return true;
        }

        if (targetType === 'tab') {
            if (!ALLOWED_PORTAL_TABS.includes(targetValue)) return false;
            navigateToPortalTab(targetValue);
            return true;
        }

        if (targetType === 'path') {
            if (!isSafeRelativePath(targetValue)) return false;
            if (window.location && typeof window.location.assign === 'function') {
                window.location.assign(targetValue);
            } else if (window.location) {
                window.location.href = targetValue;
            }
            return true;
        }

        return false;
    }

    function navigateToPortalTab(tabKey) {
        if (!window) return;
        if (tabKey === 'events') {
            if (typeof window.switchTab === 'function') window.switchTab('eventsTab');
            else if (typeof window.hubNavTo === 'function') window.hubNavTo('events');
            return;
        }
        if (tabKey === 'calendar') {
            if (typeof window.switchTab === 'function') window.switchTab('eventsTab');
            setTimeout(() => {
                if (typeof window.setEventViewMode === 'function') {
                    window.setEventViewMode('calendar');
                }
            }, 90);
            return;
        }
        if (tabKey === 'forms') {
            const hasManageForms = Boolean(
                window.currentUser === 'celsocreeriii@gmail.com' ||
                (typeof window.hasPerm === 'function' && (
                    window.hasPerm('access_forms') ||
                    window.hasPerm('access_events') ||
                    window.hasPerm('access_directory') ||
                    window.hasPerm('access_permissions')
                ))
            );
            if (hasManageForms && window.FogForms && typeof window.FogForms.openLeaderWorkspace === 'function') {
                window.FogForms.openLeaderWorkspace();
                return;
            }
            if (typeof window.switchTab === 'function') {
                window.switchTab('profileTab');
                setTimeout(() => {
                    const card = document && document.getElementById('myFormsRespondedCard');
                    if (card && typeof card.scrollIntoView === 'function') {
                        try { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_e) {}
                    }
                }, 140);
            }
            return;
        }
        if (tabKey === 'growth') {
            if (typeof window.switchTab === 'function') window.switchTab('discipleshipTab');
            return;
        }
        if (tabKey === 'prayer') {
            if (typeof window.switchTab === 'function') window.switchTab('discipleshipTab');
            setTimeout(() => {
                if (typeof window.switchGrowthSubTab === 'function') {
                    window.switchGrowthSubTab('Prayer');
                }
                const wallBtn = document && document.getElementById('prayerWallTabButton');
                if (wallBtn && typeof wallBtn.click === 'function') wallBtn.click();
            }, 90);
            return;
        }
        if (tabKey === 'groups') {
            if (typeof window.hubNavTo === 'function') {
                window.hubNavTo('groups');
                return;
            }
            if (typeof window.switchTab === 'function') window.switchTab('discipleshipTab');
            setTimeout(() => {
                if (typeof window.switchGrowthSubTab === 'function') {
                    window.switchGrowthSubTab('Groups');
                }
            }, 90);
            return;
        }
        if (tabKey === 'arcade') {
            if (typeof window.hubNavTo === 'function') window.hubNavTo('arcade');
            else if (typeof window.switchTab === 'function') window.switchTab('arcadeTab');
            return;
        }
        if (tabKey === 'equip') {
            if (window.FogEquip && typeof window.FogEquip.openWorkspace === 'function') {
                window.FogEquip.openWorkspace();
            } else if (typeof window.switchTab === 'function') {
                window.switchTab('fogEquipTab');
            }
            return;
        }
        if (tabKey === 'profile') {
            if (typeof window.switchTab === 'function') window.switchTab('profileTab');
            return;
        }
        if (tabKey === 'inbox') {
            if (typeof window.switchTab === 'function') window.switchTab('inboxTab');
        }
    }

    function normalizeLoadOptions(arg) {
        if (typeof arg === 'boolean') {
            return { force: arg, bypassInFlight: arg };
        }
        if (arg && typeof arg === 'object') {
            return {
                force: Boolean(arg.force),
                bypassInFlight: Boolean(arg.bypassInFlight)
            };
        }
        return { force: false, bypassInFlight: false };
    }

    function loadSpotlightFeed(options = false) {
        if (!document || !document.getElementById('fogHomeSpotlightZone')) {
            return Promise.resolve(null);
        }

        if (!isAuthenticated()) {
            clearSpotlightState();
            return Promise.resolve(null);
        }

        const isOfflineRead = window.koinoniaAuthStatus === 'offline-readonly' || (window.navigator && window.navigator.onLine === false);
        if (isOfflineRead) {
            if (window.FogOfflineCache && typeof window.FogOfflineCache.get === 'function') {
                const memberId = window.currentMember && Number(window.currentMember.id);
                return window.FogOfflineCache.get('/api/home/spotlight', { memberId })
                    .then((entry) => {
                        if (entry && entry.data && Array.isArray(entry.data.slides)) {
                            state.loadedOnce = true;
                            renderSpotlightCarousel(entry.data.slides, false);
                            return entry.data;
                        }
                        return null;
                    })
                    .catch(() => null);
            }
            return Promise.resolve(null);
        }

        const fetchFn = (window && typeof window.fetch === 'function')
            ? window.fetch.bind(window)
            : (typeof fetch === 'function' ? fetch : null);
        if (!fetchFn) {
            return Promise.resolve(null);
        }

        const { force, bypassInFlight } = normalizeLoadOptions(options);
        const authKey = getAuthKey();

        if (state.fetchPromise) {
            if (!bypassInFlight && (!force || state.inFlightAuthKey === authKey)) {
                return state.fetchPromise;
            }
        }

        const seq = ++state.fetchSeq;
        state.loading = true;
        state.inFlightAuthKey = authKey;

        const promise = (async () => {
            try {
                const res = await fetchFn('/api/home/spotlight', {
                    credentials: 'same-origin',
                    cache: 'no-store'
                });
                if (seq !== state.fetchSeq) return null;

                if (res && res.status === 401) {
                    clearSpotlightState();
                    return null;
                }
                if (!res || !res.ok) return null;

                const data = await res.json();
                if (seq !== state.fetchSeq) return null;
                if (!isAuthenticated()) {
                    clearSpotlightState();
                    return null;
                }
                if (!data || !Array.isArray(data.slides)) return null;

                state.loadedOnce = true;
                renderSpotlightCarousel(data.slides, Boolean(data.canManage));
                return data;
            } catch (_err) {
                // Keep existing rendered slides on transient network failure; never mark failed boot as loaded
                return null;
            } finally {
                if (seq === state.fetchSeq) {
                    state.loading = false;
                    state.fetchPromise = null;
                    state.inFlightAuthKey = '';
                }
            }
        })();

        state.fetchPromise = promise;
        return promise;
    }

    function refresh(options) {
        const opts = normalizeLoadOptions(options);
        if (!isAuthenticated()) {
            clearSpotlightState();
            return Promise.resolve(null);
        }
        const promise = loadSpotlightFeed({ force: opts.force, bypassInFlight: opts.bypassInFlight });
        if (isHomeActive()) {
            state.wasHomeActive = true;
            if (state.slides.length > 1) {
                restartAutoAdvance();
            } else {
                syncAutoAdvanceTimer();
            }
        }
        return promise;
    }

    // ----------------------------------------------------------------------
    // ADMIN SPOTLIGHT MANAGER MODAL
    // ----------------------------------------------------------------------
    function setManagerStatus(message, tone = 'neutral') {
        if (!document) return;
        const el = document.getElementById('spotlightManagerStatus');
        if (!el) return;
        if (!message) {
            el.hidden = true;
            el.textContent = '';
            el.className = 'fh-sm-status';
            return;
        }
        el.hidden = false;
        el.textContent = message;
        el.className = `fh-sm-status${tone === 'success' ? ' fh-sm-status--success' : tone === 'error' ? ' fh-sm-status--error' : ''}`;
    }

    function syncTargetInputVisibility() {
        if (!document) return;
        const typeSelect = document.getElementById('spotlightTargetTypeSelect');
        const eventWrap = document.getElementById('spotlightTargetEventWrap');
        const tabWrap = document.getElementById('spotlightTargetTabWrap');
        const pathWrap = document.getElementById('spotlightTargetPathWrap');
        if (!typeSelect) return;

        const val = String(typeSelect.value || 'none');
        if (eventWrap) eventWrap.hidden = val !== 'event';
        if (tabWrap) tabWrap.hidden = val !== 'tab';
        if (pathWrap) pathWrap.hidden = val !== 'path';
    }

    function updateImagePreviewUi(src, metaText) {
        if (!document) return;
        const wrap = document.getElementById('spotlightImagePreviewWrap');
        const img = document.getElementById('spotlightImagePreviewImg');
        const meta = document.getElementById('spotlightImageMeta');
        if (!wrap || !img) return;
        if (!src) {
            wrap.hidden = true;
            img.src = '';
            if (meta) meta.textContent = '';
            return;
        }
        wrap.hidden = false;
        img.src = src;
        if (meta) meta.textContent = metaText || '';
    }

    function resetManagerForm() {
        if (!document) return;
        state.editingId = null;
        state.pendingImageData = '';
        state.pendingImageFilename = '';
        state.removeExistingImage = false;

        const form = document.getElementById('spotlightManagerForm');
        if (form && typeof form.reset === 'function') form.reset();

        const editId = document.getElementById('spotlightEditId');
        const badgeInput = document.getElementById('spotlightBadgeInput');
        const sortInput = document.getElementById('spotlightSortOrderInput');
        const activeInput = document.getElementById('spotlightIsActiveInput');
        const saveBtn = document.getElementById('spotlightSaveBtn');
        const cancelBtn = document.getElementById('spotlightCancelEditBtn');
        const formHeading = document.getElementById('spotlightFormHeading');

        if (editId) editId.value = '';
        if (badgeInput) badgeInput.value = 'Featured';
        if (sortInput) sortInput.value = '0';
        if (activeInput) activeInput.checked = true;
        if (saveBtn) saveBtn.textContent = 'Save Spotlight';
        if (cancelBtn) cancelBtn.hidden = true;
        if (formHeading) formHeading.textContent = 'Add Featured Announcement';

        updateImagePreviewUi('', '');
        syncTargetInputVisibility();
    }

    function populateEventSelect(events) {
        if (!document) return;
        const select = document.getElementById('spotlightTargetEventSelect');
        if (!select) return;
        const list = Array.isArray(events) ? events : [];
        const options = ['<option value="">Choose an event…</option>'].concat(
            list.map(ev => {
                const label = ev.event_date ? `${ev.name} (${ev.event_date})` : ev.name;
                return `<option value="${escapeHtml(String(ev.id))}">${escapeHtml(label)}</option>`;
            })
        );
        select.innerHTML = options.join('');
    }

    function describeTarget(item) {
        if (!item || item.target_type === 'none' || !item.target_value) return 'No link';
        if (item.target_type === 'event') {
            const match = state.managerEvents.find(e => String(e.id) === String(item.target_value));
            return match ? `Event: ${match.name}` : `Event #${item.target_value}`;
        }
        if (item.target_type === 'tab') return `Section: ${item.target_value}`;
        if (item.target_type === 'path') return `Path: ${item.target_value}`;
        return 'No link';
    }

    function renderManagerList() {
        if (!document) return;
        const listEl = document.getElementById('spotlightManagerList');
        if (!listEl) return;

        if (!Array.isArray(state.managerSpotlights) || state.managerSpotlights.length === 0) {
            listEl.innerHTML = '<p class="fh-sm-empty">No pinned announcements yet. Upcoming event posters and photo highlights are auto-curated below.</p>';
            return;
        }

        listEl.innerHTML = state.managerSpotlights.map(item => {
            const hasImg = isSafeSlideImageUrl(item.image_url);
            const scheduleParts = [];
            if (item.starts_at) scheduleParts.push(`From ${item.starts_at}`);
            if (item.ends_at) scheduleParts.push(`Until ${item.ends_at}`);
            const metaPieces = [
                `Order ${item.sort_order}`,
                describeTarget(item),
                scheduleParts.join(' · ')
            ].filter(Boolean);

            return [
                `<div class="fh-sm-item${item.is_active ? '' : ' fh-sm-item--inactive'}" data-spotlight-row-id="${escapeHtml(String(item.id))}">`,
                `  <div class="fh-sm-item-thumb">${hasImg ? `<img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async">` : '<span>Text</span>'}</div>`,
                '  <div class="fh-sm-item-body">',
                '    <div class="fh-sm-item-top">',
                `      <span class="fh-sm-item-badge">${escapeHtml(item.badge || 'Featured')}</span>`,
                `      <span class="fh-sm-item-state ${item.is_active ? 'fh-sm-item-state--on' : 'fh-sm-item-state--off'}">${item.is_active ? 'Active' : 'Hidden'}</span>`,
                '    </div>',
                `    <p class="fh-sm-item-title">${escapeHtml(item.title)}</p>`,
                item.subtitle ? `    <p class="fh-sm-item-meta">${escapeHtml(item.subtitle)}</p>` : '',
                `    <p class="fh-sm-item-meta">${escapeHtml(metaPieces.join(' · '))}</p>`,
                '    <div class="fh-sm-item-actions">',
                `      <button type="button" class="fh-sm-btn fh-sm-btn--sm" data-spotlight-action="edit-spotlight" data-spotlight-id="${escapeHtml(String(item.id))}">Edit</button>`,
                `      <button type="button" class="fh-sm-btn fh-sm-btn--sm fh-sm-btn--subtle" data-spotlight-action="toggle-active" data-spotlight-id="${escapeHtml(String(item.id))}">${item.is_active ? 'Hide' : 'Activate'}</button>`,
                `      <button type="button" class="fh-sm-btn fh-sm-btn--sm fh-sm-btn--danger" data-spotlight-action="delete-spotlight" data-spotlight-id="${escapeHtml(String(item.id))}">Delete</button>`,
                '    </div>',
                '  </div>',
                '</div>'
            ].join('');
        }).join('');
    }

    async function loadManagerData() {
        try {
            const res = await fetch('/api/home/spotlights/manage', {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                setManagerStatus(errData.error || 'Unable to load spotlights.', 'error');
                return;
            }
            const data = await res.json();
            state.managerSpotlights = Array.isArray(data.spotlights) ? data.spotlights : [];
            state.managerEvents = Array.isArray(data.events) ? data.events : [];
            populateEventSelect(state.managerEvents);
            renderManagerList();
        } catch (_err) {
            setManagerStatus('Network error loading spotlights.', 'error');
        }
    }

    function openManagerModal() {
        if (!document) return;
        if ((window.navigator && window.navigator.onLine === false) || window.koinoniaAuthStatus === 'offline-readonly') {
            if (typeof window.showOfflineNotice === 'function') {
                window.showOfflineNotice('Requires an internet connection — reconnect to use this feature.');
            }
            return;
        }
        const modal = document.getElementById('spotlightManagerModal');
        if (!modal) return;
        state.managerOpen = true;
        stopAutoAdvance();
        resetManagerForm();
        setManagerStatus('');
        modal.classList.add('active');
        modal.setAttribute('aria-hidden', 'false');
        if (document.body) {
            document.body.style.overflow = 'hidden';
        }
        void loadManagerData();
    }

    function closeManagerModal() {
        if (!document) return;
        const modal = document.getElementById('spotlightManagerModal');
        if (modal) {
            modal.classList.remove('active');
            modal.setAttribute('aria-hidden', 'true');
        }
        state.managerOpen = false;
        if (document.body) {
            const otherOpen = Boolean(document.querySelector('.modal.active, .fh-sheet-overlay.active, #myCheckinQrModal.active'));
            if (!otherOpen) {
                document.body.style.overflow = '';
            }
        }
        restartAutoAdvance();
    }

    function startEditingSpotlight(id) {
        const item = state.managerSpotlights.find(s => String(s.id) === String(id));
        if (!item || !document) return;

        state.editingId = Number(item.id);
        state.pendingImageData = '';
        state.pendingImageFilename = '';
        state.removeExistingImage = false;

        const setVal = (elId, val) => {
            const el = document.getElementById(elId);
            if (el) el.value = val == null ? '' : String(val);
        };

        setVal('spotlightEditId', item.id);
        setVal('spotlightTitleInput', item.title || '');
        setVal('spotlightSubtitleInput', item.subtitle || '');
        setVal('spotlightBadgeInput', item.badge || 'Featured');
        setVal('spotlightTargetTypeSelect', item.target_type || 'none');
        setVal('spotlightStartsAtInput', item.starts_at || '');
        setVal('spotlightEndsAtInput', item.ends_at || '');
        setVal('spotlightSortOrderInput', item.sort_order != null ? item.sort_order : 0);

        const activeInput = document.getElementById('spotlightIsActiveInput');
        if (activeInput) activeInput.checked = Boolean(item.is_active);

        syncTargetInputVisibility();
        if (item.target_type === 'event') setVal('spotlightTargetEventSelect', item.target_value || '');
        if (item.target_type === 'tab') setVal('spotlightTargetTabSelect', item.target_value || 'events');
        if (item.target_type === 'path') setVal('spotlightTargetPathInput', item.target_value || '');

        if (isSafeSlideImageUrl(item.image_url)) {
            updateImagePreviewUi(item.image_url, 'Current spotlight image (choose a new file to replace)');
        } else {
            updateImagePreviewUi('', '');
        }

        const saveBtn = document.getElementById('spotlightSaveBtn');
        const cancelBtn = document.getElementById('spotlightCancelEditBtn');
        const formHeading = document.getElementById('spotlightFormHeading');
        if (saveBtn) saveBtn.textContent = 'Update Spotlight';
        if (cancelBtn) cancelBtn.hidden = false;
        if (formHeading) formHeading.textContent = `Edit Spotlight #${item.id}`;

        const scrollBody = document.querySelector('#spotlightManagerModal .fh-sm-body');
        if (scrollBody) scrollBody.scrollTop = 0;
        setManagerStatus('');
    }

    function blobToDataUrl(blob) {
        return new Promise((resolve, reject) => {
            const reader = new window.FileReader();
            reader.onload = ev => resolve(String(ev.target.result || ''));
            reader.onerror = () => reject(new Error('Failed to encode compressed image.'));
            reader.readAsDataURL(blob);
        });
    }

    async function handleImageFileSelected(file) {
        if (!file) return;
        setManagerStatus('Compressing image for fast mobile loading…', 'neutral');

        try {
            let compressedResult = null;
            let dataUrl = '';

            if (window.FogEventMedia && typeof window.FogEventMedia.compressImageFile === 'function') {
                compressedResult = await window.FogEventMedia.compressImageFile(file, {
                    maxEdge: 1600,
                    quality: 0.80,
                    preferWebp: true
                });
                dataUrl = await blobToDataUrl(compressedResult.blob);
            } else {
                dataUrl = await blobToDataUrl(file);
                compressedResult = {
                    filename: file.name || 'spotlight.jpg',
                    originalBytes: Number(file.size) || 0,
                    compressedBytes: Number(file.size) || 0,
                    mimeType: file.type || 'image/jpeg'
                };
            }

            state.pendingImageData = dataUrl;
            state.pendingImageFilename = compressedResult.filename || file.name || 'spotlight.webp';
            state.removeExistingImage = false;

            const orig = Number(compressedResult.originalBytes) || 0;
            const comp = Number(compressedResult.compressedBytes) || 0;
            const savedPct = orig > 0 && comp < orig ? Math.round(((orig - comp) / orig) * 100) : 0;
            const fmtLabel = compressedResult.mimeType === 'image/webp' ? 'WebP' : 'JPEG';
            const summary = orig > 0 && savedPct > 0
                ? `Compressed ${formatBytes(orig)} → ${formatBytes(comp)} (${fmtLabel} · ${savedPct}% smaller)`
                : `Ready to upload (${formatBytes(comp)} ${fmtLabel})`;

            updateImagePreviewUi(dataUrl, summary);
            setManagerStatus(summary, 'success');
        } catch (err) {
            state.pendingImageData = '';
            state.pendingImageFilename = '';
            setManagerStatus((err && err.message) || 'Could not process image file.', 'error');
        }
    }

    async function handleManagerFormSubmit(evt) {
        if (evt && typeof evt.preventDefault === 'function') evt.preventDefault();
        if (state.saving || !document) return;
        if ((window.navigator && window.navigator.onLine === false) || window.koinoniaAuthStatus === 'offline-readonly') {
            setManagerStatus('Requires an internet connection — reconnect to use this feature.', 'error');
            return;
        }

        const getVal = (id) => {
            const el = document.getElementById(id);
            return el ? String(el.value || '').trim() : '';
        };

        const title = getVal('spotlightTitleInput');
        if (!title) {
            setManagerStatus('Please enter a spotlight title.', 'error');
            return;
        }

        const targetType = getVal('spotlightTargetTypeSelect') || 'none';
        let targetValue = '';
        if (targetType === 'event') targetValue = getVal('spotlightTargetEventSelect');
        else if (targetType === 'tab') targetValue = getVal('spotlightTargetTabSelect');
        else if (targetType === 'path') {
            targetValue = getVal('spotlightTargetPathInput');
            if (!isSafeRelativePath(targetValue)) {
                setManagerStatus('Internal path must start with a single "/" (e.g., /faq/). External URLs are blocked.', 'error');
                return;
            }
        }

        const activeEl = document.getElementById('spotlightIsActiveInput');
        const payload = {
            title,
            subtitle: getVal('spotlightSubtitleInput'),
            badge: getVal('spotlightBadgeInput') || 'Featured',
            target_type: targetType,
            target_value: targetValue,
            starts_at: getVal('spotlightStartsAtInput'),
            ends_at: getVal('spotlightEndsAtInput'),
            sort_order: Number(getVal('spotlightSortOrderInput') || 0),
            is_active: activeEl ? Boolean(activeEl.checked) : true
        };

        if (state.pendingImageData) {
            payload.image_data = state.pendingImageData;
            payload.image_filename = state.pendingImageFilename;
        } else if (state.removeExistingImage) {
            payload.remove_image = true;
        }

        const isEdit = Number.isSafeInteger(state.editingId) && state.editingId > 0;
        const url = isEdit ? `/api/home/spotlights/${state.editingId}` : '/api/home/spotlights';
        const method = isEdit ? 'PUT' : 'POST';

        state.saving = true;
        const saveBtn = document.getElementById('spotlightSaveBtn');
        if (saveBtn) saveBtn.disabled = true;

        try {
            const res = await fetch(url, {
                method,
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setManagerStatus(data.error || 'Could not save spotlight.', 'error');
                return;
            }

            resetManagerForm();
            setManagerStatus(isEdit ? 'Spotlight updated.' : 'Spotlight created and live on Home.', 'success');
            await Promise.all([loadManagerData(), loadSpotlightFeed(true)]);
        } catch (_err) {
            setManagerStatus('Network error while saving spotlight.', 'error');
        } finally {
            state.saving = false;
            if (saveBtn) saveBtn.disabled = false;
        }
    }

    async function toggleSpotlightActive(id) {
        const item = state.managerSpotlights.find(s => String(s.id) === String(id));
        if (!item) return;
        try {
            const res = await fetch(`/api/home/spotlights/${Number(item.id)}`, {
                method: 'PUT',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ is_active: !item.is_active })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setManagerStatus(data.error || 'Could not update spotlight visibility.', 'error');
                return;
            }
            setManagerStatus(item.is_active ? 'Spotlight hidden from Home.' : 'Spotlight activated on Home.', 'success');
            await Promise.all([loadManagerData(), loadSpotlightFeed(true)]);
        } catch (_err) {
            setManagerStatus('Network error updating spotlight.', 'error');
        }
    }

    async function deleteSpotlight(id) {
        const item = state.managerSpotlights.find(s => String(s.id) === String(id));
        if (!item) return;
        if (typeof window.confirm === 'function' && !window.confirm(`Delete spotlight "${item.title}"?`)) {
            return;
        }
        try {
            const res = await fetch(`/api/home/spotlights/${Number(item.id)}`, {
                method: 'DELETE',
                credentials: 'same-origin'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setManagerStatus(data.error || 'Could not delete spotlight.', 'error');
                return;
            }
            if (state.editingId === Number(item.id)) {
                resetManagerForm();
            }
            setManagerStatus('Spotlight deleted.', 'success');
            await Promise.all([loadManagerData(), loadSpotlightFeed(true)]);
        } catch (_err) {
            setManagerStatus('Network error deleting spotlight.', 'error');
        }
    }

    // ----------------------------------------------------------------------
    // DELEGATED EVENTS & HOME LIFECYCLE INTEGRATION
    // ----------------------------------------------------------------------
    function bindDelegatedEvents() {
        if (!document) return;

        document.addEventListener('click', (evt) => {
            const target = evt.target;
            if (!target || typeof target.closest !== 'function') return;

            // Backdrop click closes Spotlight Manager Modal
            if (target.id === 'spotlightManagerModal') {
                closeManagerModal();
                return;
            }

            const dotBtn = target.closest('[data-spotlight-dot]');
            if (dotBtn) {
                evt.preventDefault();
                const idx = Number(dotBtn.getAttribute('data-spotlight-dot'));
                if (goToSlide(idx, true) && state.autoTimer !== null) {
                    restartAutoAdvance();
                }
                return;
            }

            const actionEl = target.closest('[data-spotlight-action]');
            if (actionEl) {
                evt.preventDefault();
                const action = actionEl.getAttribute('data-spotlight-action');
                if (action === 'prev') {
                    stepCarousel(-1);
                } else if (action === 'next') {
                    stepCarousel(1);
                } else if (action === 'open-manager') {
                    openManagerModal();
                } else if (action === 'close-manager') {
                    closeManagerModal();
                } else if (action === 'cancel-edit') {
                    resetManagerForm();
                    setManagerStatus('');
                } else if (action === 'clear-image') {
                    state.pendingImageData = '';
                    state.pendingImageFilename = '';
                    state.removeExistingImage = true;
                    const fileInput = document.getElementById('spotlightImageFileInput');
                    if (fileInput) fileInput.value = '';
                    updateImagePreviewUi('', '');
                } else if (action === 'preset-badge') {
                    const val = actionEl.getAttribute('data-badge-value') || 'Featured';
                    const badgeInput = document.getElementById('spotlightBadgeInput');
                    if (badgeInput) badgeInput.value = val;
                } else if (action === 'edit-spotlight') {
                    startEditingSpotlight(actionEl.getAttribute('data-spotlight-id'));
                } else if (action === 'toggle-active') {
                    void toggleSpotlightActive(actionEl.getAttribute('data-spotlight-id'));
                } else if (action === 'delete-spotlight') {
                    void deleteSpotlight(actionEl.getAttribute('data-spotlight-id'));
                }
                return;
            }

            const slideBtn = target.closest('[data-spotlight-slide-index]');
            if (slideBtn) {
                const idx = Number(slideBtn.getAttribute('data-spotlight-slide-index'));
                const slide = state.slides[idx];
                if (slide && slide.target_type && slide.target_type !== 'none') {
                    evt.preventDefault();
                    executeSlideTarget(slide);
                }
            }
        });

        document.addEventListener('change', (evt) => {
            const target = evt.target;
            if (!target) return;
            if (target.id === 'spotlightTargetTypeSelect') {
                syncTargetInputVisibility();
            } else if (target.id === 'spotlightImageFileInput') {
                const file = target.files && target.files[0];
                if (file) {
                    void handleImageFileSelected(file);
                }
            }
        });

        document.addEventListener('submit', (evt) => {
            const target = evt.target;
            if (target && target.id === 'spotlightManagerForm') {
                void handleManagerFormSubmit(evt);
            }
        });

        document.addEventListener('keydown', (evt) => {
            if (evt.key === 'Escape' && state.managerOpen) {
                evt.preventDefault();
                closeManagerModal();
            }
        });

        document.addEventListener('visibilitychange', () => {
            if (document.hidden || (document.visibilityState && document.visibilityState !== 'visible')) {
                stopAutoAdvance();
                return;
            }
            if (!isAuthenticated()) {
                if (state.slides.length > 0 || state.loadedOnce) {
                    clearSpotlightState();
                }
                return;
            }
            resetTransientInteractionFlags();
            if (isHomeActive()) {
                state.wasHomeActive = true;
                if (!state.loadedOnce) {
                    void loadSpotlightFeed({ force: false });
                }
                restartAutoAdvance();
            }
        });
    }

    function handleHomeStateTransition() {
        if (!isAuthenticated()) {
            state.wasHomeActive = false;
            if (state.slides.length > 0 || state.loadedOnce || state.autoTimer !== null) {
                clearSpotlightState();
            }
            return;
        }

        const active = isHomeActive();
        if (active) {
            const becameActive = !state.wasHomeActive;
            state.wasHomeActive = true;
            if (becameActive) {
                resetTransientInteractionFlags();
            }
            if (!state.loadedOnce || becameActive) {
                void loadSpotlightFeed({ force: false });
            }
            if (becameActive) {
                restartAutoAdvance();
            } else {
                syncAutoAdvanceTimer();
            }
        } else {
            state.wasHomeActive = false;
            resetTransientInteractionFlags();
            stopAutoAdvance();
        }
    }

    function hookHomeLifecycle() {
        if (window && window.FogHome && typeof window.FogHome.refreshAll === 'function' && !window.FogHome.refreshAll._spotlightWrapped) {
            const origRefresh = window.FogHome.refreshAll;
            const wrapped = function () {
                const res = origRefresh.apply(this, arguments);
                void refresh({ force: false });
                return res;
            };
            wrapped._spotlightWrapped = true;
            window.FogHome.refreshAll = wrapped;
        }

        if (state.observersBound || !document || typeof MutationObserver !== 'function') return;
        state.observersBound = true;

        const observer = new MutationObserver(() => {
            handleHomeStateTransition();
        });

        if (document.body) {
            observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
        }

        const homeTab = document.getElementById('pulseDashboardTab');
        if (homeTab) {
            observer.observe(homeTab, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
        }

        const mainApp = document.getElementById('mainApp');
        if (mainApp) {
            observer.observe(mainApp, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
        }

        const mainContainer = document.getElementById('mainContainer');
        if (mainContainer && mainContainer !== mainApp) {
            observer.observe(mainContainer, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
        }
    }

    function init() {
        if (!document || state.initialized) return;
        state.initialized = true;

        bindDelegatedEvents();
        hookHomeLifecycle();

        Promise.resolve(window && window.authReady)
            .catch(() => null)
            .finally(() => {
                hookHomeLifecycle();
                if (isAuthenticated()) {
                    void loadSpotlightFeed({ force: false });
                } else {
                    clearSpotlightState();
                }
            });

        if (window && typeof window.addEventListener === 'function') {
            window.addEventListener('fog:auth-ready', (evt) => {
                if (evt && evt.detail && evt.detail.authenticated === false) {
                    clearSpotlightState();
                    return;
                }
                if (isAuthenticated()) {
                    void refresh({ force: true });
                }
            });

            window.addEventListener('fog:auth-cleared', () => {
                clearSpotlightState();
            });

            window.addEventListener('pageshow', () => {
                if (!isAuthenticated()) {
                    clearSpotlightState();
                    return;
                }
                resetTransientInteractionFlags();
                if (isHomeActive()) {
                    state.wasHomeActive = true;
                    void loadSpotlightFeed({ force: false });
                    restartAutoAdvance();
                }
            });

            window.addEventListener('online', () => {
                if (isAuthenticated()) {
                    void loadSpotlightFeed({ force: true, bypassInFlight: true });
                }
            });
        }
    }

    const publicApi = {
        AUTO_ADVANCE_MS,
        TOUCH_RESUME_DELAY_MS,
        ALLOWED_PORTAL_TABS,
        escapeHtml,
        isSafeSlideImageUrl,
        isSafeRelativePath,
        isAuthenticated,
        isHomeActive,
        isHomeVisible,
        prefersReducedMotion,
        shouldAutoAdvance,
        buildSlidesSignature,
        renderSpotlightCarousel,
        loadSpotlightFeed,
        loadSpotlight: loadSpotlightFeed,
        refresh,
        clear: clearSpotlightState,
        reset: clearSpotlightState,
        goToSlide,
        advanceToNextSlide,
        advanceSlide: advanceToNextSlide,
        stepCarousel,
        startAutoAdvance,
        restartAutoAdvance,
        syncAutoAdvanceTimer,
        stopAutoAdvance,
        executeSlideTarget,
        openManagerModal,
        closeManagerModal,
        init,
        _getState: () => state
    };

    if (document) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', init, { once: true });
        } else {
            init();
        }
    }

    return publicApi;
});
