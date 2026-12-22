/* ==========================================================================
   FOG Portal v147 / v150 — Client-Compressed Event Gallery, Zoomable Lightbox,
   Event Templates, 1-Click Duplicate Event & iOS-Safe Modal Scroll Lock
   Strict XSS Safety: escapeHtml() on all dynamic values, delegated listeners,
   ZERO inline dynamic onclick/oninput/onsubmit attributes.
   ========================================================================== */
(function (window, document) {
    'use strict';

    const MAX_PHOTOS = 5;
    const DEFAULT_MAX_EDGE = 1400;
    const DEFAULT_QUALITY = 0.78;
    const MAX_UPLOAD_BYTES = Math.floor(1.5 * 1024 * 1024);
    const SCROLL_LOCK_CLASS = 'fog-modal-scroll-lock';
    const TRACKED_SCROLL_LOCK_MODAL_IDS = Object.freeze([
        'eventAnalyticsModal',
        'eventDetailsModal',
        'memberEventModal',
        'fogEventLightbox',
        'fogSitesManagerModal'
    ]);

    const state = {
        activeEventId: null,
        activeEvent: null,
        photos: [],
        photosLoading: false,
        photosUploading: false,
        statusMessage: '',
        statusTone: 'neutral', // 'neutral' | 'success' | 'error'
        templates: [],
        templatesLoaded: false,
        templateQuery: '',
        activeTemplateId: null,
        duplicatingSourceName: '',
        prefillPosterUrl: '',
        lightbox: {
            open: false,
            items: [],
            index: 0,
            zoomed: false,
            lastFocused: null
        },
        scrollLock: {
            locked: false,
            savedScrollY: 0,
            observer: null,
            observedNodes: []
        },
        initialized: false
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
        const num = Number(bytes) || 0;
        if (num < 1024) return `${num} B`;
        if (num < 1024 * 1024) return `${Math.round(num / 1024)} KB`;
        return `${(num / (1024 * 1024)).toFixed(1)} MB`;
    }

    function isSafeExternalUrl(url) {
        if (typeof url !== 'string') return false;
        const trimmed = url.trim();
        if (!trimmed) return false;
        return /^https?:\/\/[^\s<>"']+$/i.test(trimmed);
    }

    function isSafeMediaUrl(url) {
        if (typeof url !== 'string') return false;
        const trimmed = url.trim();
        if (!trimmed) return false;
        if (/^\/(?:uploads|api\/events|img|runtime-media)\/[A-Za-z0-9._\-/]+(?:\?[A-Za-z0-9._=&-]+)?$/.test(trimmed)) {
            return true;
        }
        if (/^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
            return true;
        }
        return /^https?:\/\/[^\s<>"']+$/i.test(trimmed);
    }

    function canManageEventMedia() {
        if (window.currentUser === 'celsocreeriii@gmail.com') return true;
        if (typeof window.hasPerm !== 'function') return false;
        return Boolean(
            window.hasPerm('add_entries') ||
            window.hasPerm('edit_entries')
        );
    }

    function canCreateEvent() {
        if (window.currentUser === 'celsocreeriii@gmail.com') return true;
        if (typeof window.hasPerm !== 'function') return false;
        return Boolean(window.hasPerm('add_entries'));
    }

    function formatDisplayTime(timeStr) {
        if (!timeStr || typeof timeStr !== 'string') return '';
        const match = /^(\d{1,2}):(\d{2})/.exec(timeStr.trim());
        if (!match) return timeStr.trim();
        let hours = parseInt(match[1], 10);
        const mins = match[2];
        if (isNaN(hours)) return timeStr.trim();
        const suffix = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;
        return `${hours}:${mins} ${suffix}`;
    }

    function formatDisplayDate(dateStr) {
        if (!dateStr || typeof dateStr !== 'string') return '';
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
        if (!match) return dateStr.trim();
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const mIdx = parseInt(match[2], 10) - 1;
        const day = parseInt(match[3], 10);
        if (mIdx < 0 || mIdx > 11 || isNaN(day)) return dateStr.trim();
        return `${months[mIdx]} ${day}, ${match[1]}`;
    }

    // ----------------------------------------------------------------------
    // 1. CLIENT-SIDE IMAGE COMPRESSION (EXIF-aware createImageBitmap + canvas)
    // ----------------------------------------------------------------------
    function loadImageElementFromFile(file) {
        return new Promise((resolve, reject) => {
            const URLApi = window.URL || window.webkitURL;
            const objectUrl = URLApi && typeof URLApi.createObjectURL === 'function'
                ? URLApi.createObjectURL(file)
                : null;

            const cleanup = () => {
                if (objectUrl && URLApi && typeof URLApi.revokeObjectURL === 'function') {
                    try { URLApi.revokeObjectURL(objectUrl); } catch (_e) {}
                }
            };

            const attachHandlers = (src) => {
                const img = new window.Image();
                img.onload = () => {
                    cleanup();
                    resolve({
                        source: img,
                        width: img.naturalWidth || img.width || 1,
                        height: img.naturalHeight || img.height || 1,
                        release: () => {}
                    });
                };
                img.onerror = () => {
                    cleanup();
                    reject(new Error('Could not decode selected image.'));
                };
                img.src = src;
            };

            if (objectUrl) {
                attachHandlers(objectUrl);
                return;
            }

            if (typeof window.FileReader === 'function') {
                const reader = new window.FileReader();
                reader.onload = (ev) => attachHandlers(ev.target.result);
                reader.onerror = () => reject(new Error('Could not read selected image file.'));
                reader.readAsDataURL(file);
                return;
            }

            reject(new Error('Image decoding is not supported in this browser.'));
        });
    }

    async function decodeImageSource(file) {
        if (typeof window.createImageBitmap === 'function') {
            try {
                const bitmap = await window.createImageBitmap(file);
                if (bitmap && bitmap.width > 0 && bitmap.height > 0) {
                    return {
                        source: bitmap,
                        width: bitmap.width,
                        height: bitmap.height,
                        release: () => {
                            if (typeof bitmap.close === 'function') {
                                try { bitmap.close(); } catch (_e) {}
                            }
                        }
                    };
                }
                if (bitmap && typeof bitmap.close === 'function') bitmap.close();
            } catch (_bitmapErr) {
                // Fall back to Image + ObjectURL seamlessly
            }
        }
        return loadImageElementFromFile(file);
    }

    function dataUrlToBlob(dataUrl) {
        const parts = String(dataUrl || '').split(',');
        const mimeMatch = /^data:([^;]+);base64$/i.exec(parts[0] || '');
        const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
        const binary = window.atob(parts[1] || '');
        const len = binary.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return new window.Blob([bytes], { type: mime });
    }

    function canvasToBlob(canvas, mimeType, quality) {
        return new Promise((resolve) => {
            if (typeof canvas.toBlob === 'function') {
                try {
                    canvas.toBlob((blob) => resolve(blob || null), mimeType, quality);
                    return;
                } catch (_e) {}
            }
            try {
                const dataUrl = canvas.toDataURL(mimeType, quality);
                if (dataUrl && dataUrl.startsWith(`data:${mimeType}`)) {
                    resolve(dataUrlToBlob(dataUrl));
                    return;
                }
            } catch (_e2) {}
            resolve(null);
        });
    }

    function blobToDataUrl(blob) {
        return new Promise((resolve, reject) => {
            const reader = new window.FileReader();
            reader.onload = (ev) => resolve(String(ev.target.result || ''));
            reader.onerror = () => reject(new Error('Failed to encode compressed image.'));
            reader.readAsDataURL(blob);
        });
    }

    function buildCompressedFilename(originalName, mimeType) {
        const ext = mimeType === 'image/webp' ? 'webp' : 'jpg';
        const raw = typeof originalName === 'string' && originalName.trim()
            ? originalName.trim()
            : 'event-photo';
        const base = raw.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 60) || 'event-photo';
        return `${base}.${ext}`;
    }

    async function compressImageFile(file, opts = {}) {
        if (!file) throw new Error('Image file is required.');
        const maxEdge = Math.max(200, Number(opts.maxEdge) || DEFAULT_MAX_EDGE);
        const quality = typeof opts.quality === 'number' && opts.quality > 0.1 && opts.quality <= 1
            ? opts.quality
            : DEFAULT_QUALITY;
        const preferWebp = opts.preferWebp !== false;
        const originalBytes = Number(file.size) || 0;

        const decoded = await decodeImageSource(file);
        try {
            const srcWidth = Math.max(1, Number(decoded.width) || 1);
            const srcHeight = Math.max(1, Number(decoded.height) || 1);
            const longest = Math.max(srcWidth, srcHeight);
            const scale = longest > maxEdge ? maxEdge / longest : 1;
            const width = Math.max(1, Math.round(srcWidth * scale));
            const height = Math.max(1, Math.round(srcHeight * scale));

            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Canvas 2D context is unavailable.');

            ctx.imageSmoothingEnabled = true;
            if ('imageSmoothingQuality' in ctx) {
                ctx.imageSmoothingQuality = 'high';
            }
            ctx.drawImage(decoded.source, 0, 0, width, height);

            let blob = null;
            let mimeType = 'image/webp';

            if (preferWebp) {
                const webpBlob = await canvasToBlob(canvas, 'image/webp', quality);
                if (webpBlob && webpBlob.type === 'image/webp' && webpBlob.size > 0) {
                    blob = webpBlob;
                    mimeType = 'image/webp';
                }
            }

            if (!blob) {
                // Paint warm-white backing before JPEG encode to avoid dark alpha matte
                ctx.save();
                ctx.globalCompositeOperation = 'destination-over';
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, width, height);
                ctx.restore();

                const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
                if (!jpegBlob || jpegBlob.size === 0) {
                    throw new Error('Failed to compress image.');
                }
                blob = jpegBlob;
                mimeType = 'image/jpeg';
            }

            // If still > 1.5 MB on very dense images, step down quality once
            if (blob.size > MAX_UPLOAD_BYTES && quality > 0.6) {
                const retryBlob = await canvasToBlob(canvas, mimeType, 0.62);
                if (retryBlob && retryBlob.size > 0 && retryBlob.size < blob.size) {
                    blob = retryBlob;
                }
            }

            const filename = buildCompressedFilename(file.name, mimeType);
            let compressedFile = blob;
            if (typeof window.File === 'function') {
                try {
                    compressedFile = new window.File([blob], filename, { type: mimeType });
                } catch (_fileErr) {
                    compressedFile = blob;
                }
            }

            return {
                blob,
                file: compressedFile,
                filename,
                originalBytes,
                compressedBytes: Number(blob.size) || 0,
                width,
                height,
                mimeType
            };
        } finally {
            decoded.release();
        }
    }

    async function compressImageToDataUrl(file, opts = {}) {
        const result = await compressImageFile(file, opts);
        const dataUrl = await blobToDataUrl(result.blob);
        return { ...result, dataUrl };
    }

    // ----------------------------------------------------------------------
    // 1A. CUSTOM EVENT SLIDESHOW / SPOTLIGHT THUMBNAIL (v155)
    //     Compresses client-side via compressImageFile (<= 1400px, WebP/JPEG 0.78)
    //     and persists as a disk-backed URL under uploads/spotlight-images/.
    // ----------------------------------------------------------------------
    function sanitizeEventSpotlightUrl(url) {
        if (typeof url !== 'string') return '';
        const trimmed = url.trim();
        if (!trimmed || /^data:/i.test(trimmed)) return '';
        if (/^\/(?:uploads|api\/events|img|runtime-media)\/[A-Za-z0-9._\-/]+(?:\?[A-Za-z0-9._=&-]+)?$/i.test(trimmed)) {
            return trimmed;
        }
        return '';
    }

    function renderEditEventSpotlightPreview(eventObj) {
        const host = document.getElementById('editEvtSpotlightPreview');
        if (!host) return;
        const eventId = eventObj && Number(eventObj.id);
        const hasSafeId = Number.isSafeInteger(eventId) && eventId > 0;
        const customUrl = sanitizeEventSpotlightUrl(eventObj && eventObj.spotlight_image_url);
        if (customUrl && hasSafeId) {
            host.innerHTML = [
                '<div class="fog-edit-spotlight-card">',
                `  <img src="${escapeHtml(customUrl)}" class="fog-edit-spotlight-thumb" alt="Custom slideshow image preview" loading="lazy" decoding="async">`,
                '  <div class="fog-edit-spotlight-info">',
                '    <span class="fog-edit-spotlight-label">Custom slideshow image active</span>',
                `    <button type="button" class="btn btn-outline btn-sm fog-spotlight-remove-btn" data-event-spotlight-remove="${eventId}">Remove Custom Image</button>`,
                '  </div>',
                '</div>'
            ].join('');
            return;
        }
        host.innerHTML = '<div class="fog-edit-spotlight-fallback">Using Event Poster (default)</div>';
    }

    async function uploadEventSpotlightThumbnail(eventId, file) {
        const numId = Number(eventId);
        if (!Number.isSafeInteger(numId) || numId <= 0) {
            return { ok: false, error: 'Invalid event ID.' };
        }
        if (!file) {
            return { ok: true, skipped: true };
        }
        if ((window.navigator && window.navigator.onLine === false) || window.koinoniaAuthStatus === 'offline-readonly') {
            return { ok: false, error: 'Requires an internet connection — reconnect to use this feature.' };
        }
        try {
            const compressed = await compressImageToDataUrl(file, {
                maxEdge: DEFAULT_MAX_EDGE,
                quality: DEFAULT_QUALITY
            });
            const res = await fetch(`/api/events/${numId}/media/spotlight`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    dataUrl: compressed.dataUrl,
                    filename: compressed.filename || (file && file.name) || 'spotlight.webp'
                })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                return { ok: false, error: (data && data.error) || 'Unable to upload slideshow image.' };
            }
            if (window.FogHomeSpotlight && typeof window.FogHomeSpotlight.refresh === 'function') {
                void window.FogHomeSpotlight.refresh({ force: true });
            }
            return {
                ok: true,
                spotlight_image_url: data && data.spotlight_image_url ? data.spotlight_image_url : null
            };
        } catch (err) {
            return {
                ok: false,
                error: (err && err.message) || 'Unable to compress or upload slideshow image.'
            };
        }
    }

    async function removeEventSpotlightThumbnail(eventId) {
        const numId = Number(eventId);
        if (!Number.isSafeInteger(numId) || numId <= 0) {
            return { ok: false, error: 'Invalid event ID.' };
        }
        if ((window.navigator && window.navigator.onLine === false) || window.koinoniaAuthStatus === 'offline-readonly') {
            return { ok: false, error: 'Requires an internet connection — reconnect to use this feature.' };
        }
        try {
            const res = await fetch(`/api/events/${numId}/media/spotlight`, {
                method: 'DELETE',
                credentials: 'same-origin'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                return { ok: false, error: (data && data.error) || 'Unable to remove custom slideshow image.' };
            }
            renderEditEventSpotlightPreview({ id: numId, spotlight_image_url: null });
            const fileInput = document.getElementById('editEvtSpotlightThumb');
            if (fileInput) fileInput.value = '';
            if (window.FogHomeSpotlight && typeof window.FogHomeSpotlight.refresh === 'function') {
                void window.FogHomeSpotlight.refresh({ force: true });
            }
            if (typeof window.loadEvents === 'function') {
                void window.loadEvents();
            }
            return { ok: true, spotlight_image_url: null };
        } catch (err) {
            return { ok: false, error: 'Unable to connect to the server.' };
        }
    }

    // ----------------------------------------------------------------------
    // 1B. iOS-SAFE BACKGROUND PAGE SCROLL LOCK (v150)
    // Pins body at -scrollY while Event Details or Lightbox is open; restores
    // exact scrollY with zero jump once all tracked modals close.
    // ----------------------------------------------------------------------
    function isTrackedModalOpen(el) {
        if (!el) return false;
        if (el.hidden === true) return false;
        const inlineDisplay = el.style && typeof el.style.display === 'string'
            ? el.style.display.trim().toLowerCase()
            : '';
        if (inlineDisplay === 'none') return false;

        const hasOpenClass = Boolean(
            el.classList &&
            (el.classList.contains('active') || el.classList.contains('show'))
        );
        const hasVisibleDisplay = Boolean(inlineDisplay && inlineDisplay !== 'none');
        if (!hasOpenClass && !hasVisibleDisplay) return false;

        if (typeof window.getComputedStyle === 'function') {
            try {
                const computed = window.getComputedStyle(el);
                if (computed && computed.display === 'none') return false;
            } catch (_e) {}
        }
        return true;
    }

    function hasAnyTrackedModalOpen() {
        let sawLightboxEl = false;
        for (let i = 0; i < TRACKED_SCROLL_LOCK_MODAL_IDS.length; i++) {
            const id = TRACKED_SCROLL_LOCK_MODAL_IDS[i];
            const el = document.getElementById(id);
            if (id === 'fogEventLightbox' && el) sawLightboxEl = true;
            if (isTrackedModalOpen(el)) return true;
        }
        if (!sawLightboxEl && state.lightbox && state.lightbox.open) return true;
        return false;
    }

    function readWindowScrollY() {
        if (typeof window.scrollY === 'number' && Number.isFinite(window.scrollY)) {
            return Math.max(0, window.scrollY);
        }
        if (typeof window.pageYOffset === 'number' && Number.isFinite(window.pageYOffset)) {
            return Math.max(0, window.pageYOffset);
        }
        if (document.documentElement && typeof document.documentElement.scrollTop === 'number') {
            return Math.max(0, document.documentElement.scrollTop);
        }
        if (document.body && typeof document.body.scrollTop === 'number') {
            return Math.max(0, document.body.scrollTop);
        }
        return 0;
    }

    function observeTrackedModals() {
        if (typeof window.MutationObserver !== 'function') return;
        if (!state.scrollLock.observer) {
            state.scrollLock.observer = new window.MutationObserver(() => {
                syncModalScrollLock();
            });
        }
        for (let i = 0; i < TRACKED_SCROLL_LOCK_MODAL_IDS.length; i++) {
            const el = document.getElementById(TRACKED_SCROLL_LOCK_MODAL_IDS[i]);
            if (el && state.scrollLock.observedNodes.indexOf(el) === -1) {
                state.scrollLock.observedNodes.push(el);
                try {
                    state.scrollLock.observer.observe(el, {
                        attributes: true,
                        attributeFilter: ['class', 'style', 'hidden', 'aria-hidden']
                    });
                } catch (_e) {}
            }
        }
    }

    function syncModalScrollLock() {
        observeTrackedModals();
        const shouldLock = hasAnyTrackedModalOpen();
        const html = document.documentElement;
        const body = document.body;

        if (shouldLock) {
            if (!state.scrollLock.locked) {
                state.scrollLock.savedScrollY = readWindowScrollY();
                state.scrollLock.locked = true;
            }
            if (html && html.classList) {
                html.classList.add(SCROLL_LOCK_CLASS);
            }
            if (body && body.classList) {
                body.classList.add(SCROLL_LOCK_CLASS);
            }
            if (body && body.style) {
                body.style.top = state.scrollLock.savedScrollY > 0
                    ? `-${state.scrollLock.savedScrollY}px`
                    : '0px';
            }
            return true;
        }

        const wasLocked = state.scrollLock.locked ||
            Boolean(html && html.classList && html.classList.contains(SCROLL_LOCK_CLASS)) ||
            Boolean(body && body.classList && body.classList.contains(SCROLL_LOCK_CLASS));

        if (!wasLocked) {
            return false;
        }

        const restoreY = state.scrollLock.savedScrollY;
        state.scrollLock.locked = false;
        state.scrollLock.savedScrollY = 0;

        if (html && html.classList) {
            html.classList.remove(SCROLL_LOCK_CLASS);
        }
        if (body && body.classList) {
            body.classList.remove(SCROLL_LOCK_CLASS);
        }
        if (body && body.style) {
            body.style.top = '';
        }
        if (typeof window.scrollTo === 'function') {
            try {
                window.scrollTo(0, restoreY);
            } catch (_e) {}
        }
        return false;
    }

    // ----------------------------------------------------------------------
    // 2. ZOOMABLE FULL-SCREEN LIGHTBOX (#fogEventLightbox)
    // ----------------------------------------------------------------------
    function ensureLightboxElement() {
        let el = document.getElementById('fogEventLightbox');
        if (el) return el;

        el = document.createElement('div');
        el.id = 'fogEventLightbox';
        el.className = 'fed-lightbox';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-label', 'Event photo viewer');
        el.setAttribute('aria-hidden', 'true');
        el.innerHTML = [
            '<div class="fed-lightbox__topbar">',
            '  <span id="fogLightboxCounter" class="fed-lightbox__counter" hidden>1 / 1</span>',
            '  <div class="fed-lightbox__controls">',
            '    <button type="button" id="fogLightboxZoomBtn" class="fed-lightbox__btn" aria-label="Toggle zoom">🔍 2×</button>',
            '    <button type="button" id="fogLightboxCloseBtn" class="fed-lightbox__btn fed-lightbox__btn--close" aria-label="Close image viewer">&times;</button>',
            '  </div>',
            '</div>',
            '<div id="fogLightboxStage" class="fed-lightbox__stage">',
            '  <button type="button" id="fogLightboxPrevBtn" class="fed-lightbox__nav fed-lightbox__nav--prev" aria-label="Previous photo" hidden>&#8249;</button>',
            '  <div id="fogLightboxViewport" class="fed-lightbox__viewport">',
            '    <img id="fogLightboxImage" class="fed-lightbox__img" src="" alt="">',
            '  </div>',
            '  <button type="button" id="fogLightboxNextBtn" class="fed-lightbox__nav fed-lightbox__nav--next" aria-label="Next photo" hidden>&#8250;</button>',
            '</div>',
            '<div id="fogLightboxCaption" class="fed-lightbox__caption" hidden></div>'
        ].join('');
        document.body.appendChild(el);
        return el;
    }

    function renderLightboxState() {
        const overlay = ensureLightboxElement();
        const lb = state.lightbox;
        const imgEl = document.getElementById('fogLightboxImage');
        const counterEl = document.getElementById('fogLightboxCounter');
        const captionEl = document.getElementById('fogLightboxCaption');
        const prevBtn = document.getElementById('fogLightboxPrevBtn');
        const nextBtn = document.getElementById('fogLightboxNextBtn');
        const zoomBtn = document.getElementById('fogLightboxZoomBtn');
        const viewport = document.getElementById('fogLightboxViewport');

        if (!lb.open || lb.items.length === 0) {
            overlay.classList.remove('active');
            overlay.setAttribute('aria-hidden', 'true');
            if (imgEl) imgEl.removeAttribute('src');
            return;
        }

        const safeIdx = ((lb.index % lb.items.length) + lb.items.length) % lb.items.length;
        lb.index = safeIdx;
        const current = lb.items[safeIdx];

        if (imgEl) {
            imgEl.src = current.url;
            imgEl.alt = current.alt || current.caption || 'Event photo';
            imgEl.classList.toggle('is-zoomed', lb.zoomed);
            imgEl.setAttribute('data-zoom', lb.zoomed ? '2' : '1');
        }
        if (viewport) {
            viewport.classList.toggle('is-zoomed', lb.zoomed);
            if (!lb.zoomed) {
                viewport.scrollTop = 0;
                viewport.scrollLeft = 0;
            }
        }
        if (zoomBtn) {
            zoomBtn.textContent = lb.zoomed ? '🔍 1×' : '🔍 2×';
            zoomBtn.setAttribute('aria-pressed', lb.zoomed ? 'true' : 'false');
        }

        const multi = lb.items.length > 1;
        if (counterEl) {
            counterEl.hidden = !multi;
            counterEl.textContent = multi ? `${safeIdx + 1} / ${lb.items.length}` : '';
        }
        if (prevBtn) prevBtn.hidden = !multi;
        if (nextBtn) nextBtn.hidden = !multi;

        if (captionEl) {
            const cap = current.caption || '';
            captionEl.hidden = !cap;
            captionEl.textContent = cap;
        }

        overlay.classList.add('active');
        overlay.setAttribute('aria-hidden', 'false');
    }

    function openLightbox(items, startIndex = 0) {
        const list = Array.isArray(items)
            ? items
            : (typeof items === 'string' && items ? [{ url: items, caption: '', alt: 'Event Poster' }] : []);
        const valid = list
            .map((item) => {
                if (typeof item === 'string') return { url: item, caption: '', alt: 'Event photo' };
                if (item && typeof item.url === 'string' && isSafeMediaUrl(item.url)) {
                    return {
                        url: item.url,
                        caption: typeof item.caption === 'string' ? item.caption : '',
                        alt: typeof item.alt === 'string' ? item.alt : 'Event photo'
                    };
                }
                return null;
            })
            .filter(Boolean);

        if (valid.length === 0) return;

        state.lightbox.lastFocused = document.activeElement || null;
        state.lightbox.items = valid;
        state.lightbox.index = Math.max(0, Math.min(valid.length - 1, Number(startIndex) || 0));
        state.lightbox.zoomed = false;
        state.lightbox.open = true;

        renderLightboxState();
        syncModalScrollLock();
        const closeBtn = document.getElementById('fogLightboxCloseBtn');
        if (closeBtn && typeof closeBtn.focus === 'function') {
            closeBtn.focus();
        }
    }

    function closeLightbox() {
        if (!state.lightbox.open) return;
        state.lightbox.open = false;
        state.lightbox.zoomed = false;
        renderLightboxState();
        syncModalScrollLock();
        const prevFocus = state.lightbox.lastFocused;
        state.lightbox.lastFocused = null;
        if (prevFocus && typeof prevFocus.focus === 'function') {
            try { prevFocus.focus(); } catch (_e) {}
        }
    }

    function toggleLightboxZoom() {
        if (!state.lightbox.open) return;
        state.lightbox.zoomed = !state.lightbox.zoomed;
        renderLightboxState();
    }

    function stepLightbox(delta) {
        if (!state.lightbox.open || state.lightbox.items.length <= 1) return;
        state.lightbox.index =
            (state.lightbox.index + delta + state.lightbox.items.length) % state.lightbox.items.length;
        state.lightbox.zoomed = false;
        renderLightboxState();
    }

    // ----------------------------------------------------------------------
    // 3. EVENT DETAILS HERO META PILLS & PHOTO GALLERY STRIP (MAX 5 PHOTOS)
    // ----------------------------------------------------------------------
    function formatEventMetaPills(eventObj) {
        const ev = eventObj || {};
        const pills = [];
        const dateLabel = formatDisplayDate(ev.event_date || '');
        const timeLabel = formatDisplayTime(ev.time_start || '');
        const venueLabel = (ev.venue || '').trim();

        if (dateLabel) {
            pills.push(
                `<span class="fed-meta-pill"><span class="fed-meta-pill__icon" aria-hidden="true">📅</span><span>${escapeHtml(dateLabel)}</span></span>`
            );
        }
        if (timeLabel) {
            pills.push(
                `<span class="fed-meta-pill"><span class="fed-meta-pill__icon" aria-hidden="true">🕒</span><span>${escapeHtml(timeLabel)}</span></span>`
            );
        }
        if (venueLabel) {
            pills.push(
                `<span class="fed-meta-pill fed-meta-pill--venue"><span class="fed-meta-pill__icon" aria-hidden="true">📍</span><span>${escapeHtml(venueLabel)}</span></span>`
            );
        }
        if (pills.length === 0) {
            return '<span class="fed-meta-pill">Details TBD</span>';
        }
        return pills.join('');
    }

    function renderEventHighlightsSection() {
        const section = document.getElementById('eventHighlightsSection');
        if (!section) return;

        const canManage = canManageEventMedia();
        const photos = state.photos || [];
        const count = photos.length;
        const ev = state.activeEvent || {};
        const albumUrl = isSafeExternalUrl(ev.photos_url) ? ev.photos_url.trim() : '';

        // Regular members see a sleek Event Details view without an empty Highlights box
        if (!state.photosLoading && count === 0 && !canManage && !albumUrl) {
            section.hidden = true;
            section.innerHTML = '';
            return;
        }

        section.hidden = false;

        const albumBtnHtml = albumUrl
            ? `<a href="${escapeHtml(albumUrl)}" target="_blank" rel="noopener noreferrer" class="fed-pill-link">📷 Album</a>`
            : '';

        const atCap = count >= MAX_PHOTOS;
        const addBtnHtml = canManage && !atCap
            ? `<button type="button" class="fed-add-photos-btn" data-gallery-action="trigger-upload"${state.photosUploading ? ' disabled' : ''}>${state.photosUploading ? 'Uploading…' : '+ Add Photos'}</button>`
            : '';

        const statusHtml = state.statusMessage
            ? `<div id="eventHighlightsStatus" class="fed-highlights-status fed-highlights-status--${escapeHtml(state.statusTone)}" role="status" aria-live="polite">${escapeHtml(state.statusMessage)}</div>`
            : '';

        let bodyHtml = '';
        if (state.photosLoading) {
            bodyHtml = '<div class="fed-highlights-empty">Loading highlights…</div>';
        } else if (count === 0) {
            bodyHtml = canManage
                ? '<div class="fed-highlights-empty">Add up to 5 event highlight photos. Images are auto-compressed on your device before upload.</div>'
                : '<div class="fed-highlights-empty">No highlight photos uploaded yet.</div>';
        } else {
            const eventTitle = ev.name || 'Event';
            const thumbs = photos.map((photo, idx) => {
                const safeUrl = escapeHtml(photo.url || '');
                const safeAlt = escapeHtml(photo.caption || `${eventTitle} highlight ${idx + 1}`);
                const removeBtn = canManage
                    ? `<button type="button" class="fed-photo-remove-btn" data-photo-delete-id="${Number(photo.id)}" aria-label="Remove photo ${idx + 1}" title="Remove photo">&times;</button>`
                    : '';
                return [
                    '<div class="fed-photo-thumb-wrap">',
                    `  <button type="button" class="fed-photo-thumb-btn" data-photo-open-index="${idx}" aria-label="View ${safeAlt}">`,
                    `    <img src="${safeUrl}" alt="${safeAlt}" loading="lazy" decoding="async">`,
                    '  </button>',
                    removeBtn,
                    '</div>'
                ].join('');
            }).join('');
            bodyHtml = `<div class="fed-photo-strip" role="list">${thumbs}</div>`;
        }

        section.innerHTML = [
            '<div class="fed-highlights-header">',
            `  <div class="fed-highlights-title-wrap"><span class="fed-highlights-eyebrow">EVENT HIGHLIGHTS (${count} / ${MAX_PHOTOS})</span></div>`,
            `  <div class="fed-highlights-actions">${albumBtnHtml}${addBtnHtml}</div>`,
            '</div>',
            statusHtml,
            bodyHtml,
            '<input type="file" id="eventPhotoUploadInput" accept="image/jpeg,image/png,image/webp,image/*" multiple hidden>'
        ].join('');
    }

    async function loadEventGallery(eventId, eventObj = null) {
        const numericId = Number(eventId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) return;

        state.activeEventId = numericId;
        state.activeEvent = eventObj || state.activeEvent || { id: numericId };
        state.photos = [];
        state.photosLoading = true;
        state.statusMessage = '';
        state.statusTone = 'neutral';
        renderEventHighlightsSection();

        try {
            const res = await fetch(`/api/events/${numericId}/photos`, { credentials: 'same-origin' });
            if (state.activeEventId !== numericId) return; // Modal switched to another event
            if (!res.ok) {
                state.photos = [];
                state.photosLoading = false;
                renderEventHighlightsSection();
                return;
            }
            const data = await res.json();
            state.photos = Array.isArray(data && data.photos) ? data.photos : [];
            state.photosLoading = false;
            renderEventHighlightsSection();
        } catch (_err) {
            if (state.activeEventId !== numericId) return;
            state.photos = [];
            state.photosLoading = false;
            renderEventHighlightsSection();
        }
    }

    function resetEventGallery() {
        state.activeEventId = null;
        state.activeEvent = null;
        state.photos = [];
        state.photosLoading = false;
        state.photosUploading = false;
        state.statusMessage = '';
        const section = document.getElementById('eventHighlightsSection');
        if (section) {
            section.hidden = true;
            section.innerHTML = '';
        }
    }

    async function handleGalleryFileSelection(fileList) {
        if (!fileList || fileList.length === 0 || !state.activeEventId || state.photosUploading) return;
        if ((window.navigator && window.navigator.onLine === false) || window.koinoniaAuthStatus === 'offline-readonly') {
            state.statusMessage = 'Requires an internet connection — reconnect to use this feature.';
            state.statusTone = 'error';
            renderEventHighlightsSection();
            return;
        }
        const eventId = state.activeEventId;
        const remaining = Math.max(0, MAX_PHOTOS - state.photos.length);
        if (remaining <= 0) {
            state.statusMessage = `Maximum of ${MAX_PHOTOS} photos per event reached.`;
            state.statusTone = 'error';
            renderEventHighlightsSection();
            return;
        }

        const allFiles = Array.from(fileList);
        const batch = allFiles.slice(0, remaining);
        const skippedCount = allFiles.length - batch.length;

        state.photosUploading = true;
        let uploadedCount = 0;
        let totalOriginal = 0;
        let totalCompressed = 0;
        let lastError = '';

        for (let i = 0; i < batch.length; i++) {
            const rawFile = batch[i];
            state.statusMessage = `Compressing photo ${i + 1} of ${batch.length}…`;
            state.statusTone = 'neutral';
            renderEventHighlightsSection();

            try {
                const compressed = await compressImageFile(rawFile, {
                    maxEdge: DEFAULT_MAX_EDGE,
                    quality: DEFAULT_QUALITY
                });
                totalOriginal += compressed.originalBytes;
                totalCompressed += compressed.compressedBytes;

                state.statusMessage = `Compressed ${formatBytes(compressed.originalBytes)} → ${formatBytes(compressed.compressedBytes)} · Uploading…`;
                renderEventHighlightsSection();

                const formData = new window.FormData();
                formData.append('photo', compressed.file, compressed.filename);

                const res = await fetch(`/api/events/${eventId}/photos`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    body: formData
                });
                const payload = await res.json().catch(() => ({}));
                if (!res.ok) {
                    lastError = payload.error || `Upload failed (HTTP ${res.status}).`;
                    continue;
                }
                if (payload && payload.photo && state.activeEventId === eventId) {
                    state.photos.push(payload.photo);
                    uploadedCount += 1;
                }
            } catch (err) {
                lastError = (err && err.message) || 'Could not compress or upload image.';
            }
        }

        state.photosUploading = false;
        if (uploadedCount > 0) {
            const summary = `Compressed ${formatBytes(totalOriginal)} → ${formatBytes(totalCompressed)}`;
            const skippedNote = skippedCount > 0 ? ` (${skippedCount} skipped — max ${MAX_PHOTOS})` : '';
            state.statusMessage = `${summary}${skippedNote}`;
            state.statusTone = 'success';
        } else if (lastError) {
            state.statusMessage = lastError;
            state.statusTone = 'error';
        }
        renderEventHighlightsSection();
    }

    async function deleteGalleryPhoto(photoId) {
        const eventId = state.activeEventId;
        const numericPhotoId = Number(photoId);
        if (!eventId || !Number.isSafeInteger(numericPhotoId) || numericPhotoId <= 0) return;

        const doDelete = async () => {
            try {
                const res = await fetch(`/api/events/${eventId}/photos/${numericPhotoId}`, {
                    method: 'DELETE',
                    credentials: 'same-origin'
                });
                if (!res.ok) {
                    const errBody = await res.json().catch(() => ({}));
                    state.statusMessage = errBody.error || 'Could not remove photo.';
                    state.statusTone = 'error';
                    renderEventHighlightsSection();
                    return;
                }
                state.photos = state.photos.filter((p) => Number(p.id) !== numericPhotoId);
                state.statusMessage = 'Photo removed.';
                state.statusTone = 'neutral';
                renderEventHighlightsSection();
            } catch (_err) {
                state.statusMessage = 'Connection error while removing photo.';
                state.statusTone = 'error';
                renderEventHighlightsSection();
            }
        };

        if (typeof window.triggerActionConfirmation === 'function') {
            window.triggerActionConfirmation('Remove this photo from Event Highlights?', doDelete);
        } else {
            await doDelete();
        }
    }

    function openGalleryLightboxAt(index) {
        const evName = (state.activeEvent && state.activeEvent.name) || 'Event';
        const items = (state.photos || []).map((p, i) => ({
            url: p.url,
            caption: p.caption || `${evName} — Photo ${i + 1}`,
            alt: p.caption || `${evName} highlight ${i + 1}`
        }));
        openLightbox(items, index);
    }

    // ----------------------------------------------------------------------
    // 4. EVENT TEMPLATES BAR & 1-CLICK DUPLICATE EVENT
    // ----------------------------------------------------------------------
    function syncVenueFields(venueValue) {
        const venue = String(venueValue || '').trim();
        const modeEl = document.getElementById('evtVenueMode');
        const venueEl = document.getElementById('evtVenue');
        if (!venueEl) return;

        const isFogCenter = /^FOG Ministry Center/i.test(venue) || /^FOG Center$/i.test(venue);
        if (modeEl) {
            modeEl.value = isFogCenter ? 'fog_center' : 'other';
            if (typeof window.handleEventVenueModeChange === 'function') {
                window.handleEventVenueModeChange();
            }
        }
        if (!isFogCenter) {
            venueEl.value = venue;
        }
    }

    function updatePrefillPosterNotice() {
        const noticeEl = document.getElementById('evtPrefillPosterNotice');
        const hiddenEl = document.getElementById('evtPrefillPosterUrl');
        if (hiddenEl) hiddenEl.value = state.prefillPosterUrl || '';
        if (!noticeEl) return;

        if (!state.prefillPosterUrl) {
            noticeEl.hidden = true;
            noticeEl.innerHTML = '';
            return;
        }
        noticeEl.hidden = false;
        noticeEl.innerHTML = [
            '<span class="fed-prefill-poster-label">🖼️ Reusing existing event poster (upload a new file above to replace)</span>',
            '<button type="button" class="fed-prefill-poster-clear" data-prefill-action="clear-poster" aria-label="Clear reused poster">Clear</button>'
        ].join('');
    }

    function updateDuplicateBanner() {
        const bannerEl = document.getElementById('eventDuplicateBanner');
        if (!bannerEl) return;

        if (!state.duplicatingSourceName) {
            bannerEl.hidden = true;
            bannerEl.innerHTML = '';
            return;
        }
        bannerEl.hidden = false;
        bannerEl.innerHTML = [
            `<span class="fed-duplicate-banner__text">Duplicating <strong>${escapeHtml(state.duplicatingSourceName)}</strong> — choose a new date</span>`,
            '<button type="button" class="fed-duplicate-banner__clear" data-prefill-action="clear-duplicate">Reset</button>'
        ].join('');
    }

    function clearPrefillState() {
        state.activeTemplateId = null;
        state.duplicatingSourceName = '';
        state.prefillPosterUrl = '';
        updatePrefillPosterNotice();
        updateDuplicateBanner();
        const saveChk = document.getElementById('evtSaveAsTemplateCheckbox');
        const saveFields = document.getElementById('evtSaveAsTemplateFields');
        const tplName = document.getElementById('evtTemplateNameInput');
        const siteSel = document.getElementById('evtSiteSelect');
        if (saveChk) saveChk.checked = false;
        if (saveFields) saveFields.hidden = true;
        if (tplName) tplName.value = '';
        if (siteSel) siteSel.value = '';
        renderTemplateChips();
    }

    function applyTemplate(templateOrId) {
        const tpl = typeof templateOrId === 'object' && templateOrId !== null
            ? templateOrId
            : state.templates.find((t) => Number(t.id) === Number(templateOrId));
        if (!tpl) return;

        state.activeTemplateId = Number(tpl.id) || null;
        state.duplicatingSourceName = '';
        updateDuplicateBanner();

        const nameEl = document.getElementById('evtName');
        const dateEl = document.getElementById('evtDate');
        const timeEl = document.getElementById('evtTime');
        const descEl = document.getElementById('evtDescription');
        const posterInput = document.getElementById('evtPoster');

        if (nameEl) nameEl.value = tpl.title_pattern || tpl.name || '';
        if (timeEl) timeEl.value = tpl.time_start || '';
        if (
            (tpl.default_site_id != null || (tpl.default_site_other && String(tpl.default_site_other).trim())) &&
            window.FogSites &&
            typeof window.FogSites.applyEventSiteSelection === 'function'
        ) {
            window.FogSites.applyEventSiteSelection('create', tpl);
        } else {
            const siteSel = document.getElementById('evtSiteSelect');
            if (siteSel) siteSel.value = '';
            syncVenueFields(tpl.venue || '');
        }
        if (descEl) descEl.value = tpl.description || '';
        if (posterInput) posterInput.value = '';

        state.prefillPosterUrl = isSafeMediaUrl(tpl.poster_url) ? tpl.poster_url.trim() : '';
        updatePrefillPosterNotice();

        // Always leave Event Date empty and focused so the leader simply picks the new date
        if (dateEl) {
            dateEl.value = '';
            if (typeof dateEl.focus === 'function') {
                dateEl.focus();
            }
        }

        renderTemplateChips();
    }

    function duplicateEvent(eventObj) {
        const ev = eventObj || (window.currentAnalyticsData && window.currentAnalyticsData.event) || state.activeEvent;
        if (!ev) return;

        if (typeof window.closeAnalyticsModal === 'function') {
            window.closeAnalyticsModal();
        }
        syncModalScrollLock();
        if (typeof window.switchTab === 'function') {
            window.switchTab('eventsTab');
        }
        if (typeof window.switchEventSubTab === 'function') {
            window.switchEventSubTab('create');
        }

        state.activeTemplateId = null;
        state.duplicatingSourceName = ev.name || 'Event';
        updateDuplicateBanner();

        const nameEl = document.getElementById('evtName');
        const dateEl = document.getElementById('evtDate');
        const timeEl = document.getElementById('evtTime');
        const pointsEl = document.getElementById('evtPoints');
        const photosUrlEl = document.getElementById('evtPhotosUrl');
        const materialsUrlEl = document.getElementById('evtMaterialsUrl');
        const descEl = document.getElementById('evtDescription');
        const posterInput = document.getElementById('evtPoster');

        if (nameEl) nameEl.value = ev.name || '';
        if (timeEl) timeEl.value = ev.time_start || '';
        if (
            (ev.site_id != null || (ev.site_other && String(ev.site_other).trim())) &&
            window.FogSites &&
            typeof window.FogSites.applyEventSiteSelection === 'function'
        ) {
            window.FogSites.applyEventSiteSelection('create', ev);
        } else {
            const siteSel = document.getElementById('evtSiteSelect');
            if (siteSel) siteSel.value = '';
            syncVenueFields(ev.venue || '');
        }
        if (pointsEl) pointsEl.value = ev.event_points != null ? String(ev.event_points) : '10';
        if (photosUrlEl) photosUrlEl.value = ev.photos_url || '';
        if (materialsUrlEl) materialsUrlEl.value = ev.materials_url || '';
        if (descEl) descEl.value = ev.additional_info || ev.prereg_info || ev.description || '';
        if (posterInput) posterInput.value = '';

        state.prefillPosterUrl = isSafeMediaUrl(ev.poster_url) ? ev.poster_url.trim() : '';
        updatePrefillPosterNotice();

        // Leave Event Date strictly blank & focused so leader chooses the new date
        if (dateEl) {
            dateEl.value = '';
            if (typeof dateEl.focus === 'function') {
                dateEl.focus();
            }
        }

        const createPanel = document.getElementById('subTabEventCreate');
        if (createPanel && typeof createPanel.scrollIntoView === 'function') {
            createPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        loadEventTemplates(false);
    }

    function renderTemplateChips() {
        const listEl = document.getElementById('eventTemplatesChipList');
        if (!listEl) return;

        const q = state.templateQuery.trim().toLowerCase();
        const filtered = (state.templates || []).filter((tpl) => {
            if (!q) return true;
            const hay = `${tpl.name || ''} ${tpl.title_pattern || ''} ${tpl.category || ''} ${tpl.venue || ''}`.toLowerCase();
            return hay.includes(q);
        });

        if (filtered.length === 0) {
            listEl.innerHTML = `<div class="fed-templates-empty">No matching templates${q ? ` for &ldquo;${escapeHtml(state.templateQuery.trim())}&rdquo;` : ''}.</div>`;
            return;
        }

        const canDeleteCustom = canManageEventMedia();
        listEl.innerHTML = filtered.map((tpl) => {
            const isSelected = Number(state.activeTemplateId) === Number(tpl.id);
            const metaParts = [];
            if (tpl.category) metaParts.push(tpl.category);
            if (tpl.time_start) metaParts.push(formatDisplayTime(tpl.time_start));
            const metaText = metaParts.join(' · ');

            const deleteBtn = !tpl.is_seeded && canDeleteCustom
                ? `<button type="button" class="fed-template-chip__del" data-template-delete-id="${Number(tpl.id)}" aria-label="Delete template ${escapeHtml(tpl.name)}" title="Delete template">&times;</button>`
                : '';

            return [
                `<div class="fed-template-chip${isSelected ? ' is-selected' : ''}">`,
                `  <button type="button" class="fed-template-chip__apply" data-template-apply-id="${Number(tpl.id)}">`,
                `    <span class="fed-template-chip__name">${escapeHtml(tpl.name)}</span>`,
                metaText ? `    <span class="fed-template-chip__meta">${escapeHtml(metaText)}</span>` : '',
                '  </button>',
                deleteBtn,
                '</div>'
            ].join('');
        }).join('');
    }

    async function loadEventTemplates(force = false) {
        if (state.templatesLoaded && !force) {
            renderTemplateChips();
            return state.templates;
        }
        try {
            const res = await fetch('/api/event-templates', { credentials: 'same-origin' });
            if (!res.ok) return state.templates;
            const data = await res.json();
            state.templates = Array.isArray(data && data.templates) ? data.templates : [];
            state.templatesLoaded = true;
            renderTemplateChips();
            return state.templates;
        } catch (_err) {
            return state.templates;
        }
    }

    async function saveTemplateFromCreateForm(overrides = {}) {
        const nameInput = document.getElementById('evtTemplateNameInput');
        const evtNameInput = document.getElementById('evtName');
        const evtTimeInput = document.getElementById('evtTime');
        const evtVenueMode = document.getElementById('evtVenueMode');
        const evtVenueInput = document.getElementById('evtVenue');
        const evtDescInput = document.getElementById('evtDescription');
        const categoryInput = document.getElementById('evtTemplateCategoryInput');
        const statusEl = document.getElementById('evtSaveTemplateStatus');

        const titlePattern = (overrides.title_pattern || (evtNameInput && evtNameInput.value) || '').trim();
        const templateName = (overrides.name || (nameInput && nameInput.value) || titlePattern).trim();
        const siteSelection = (window.FogSites && typeof window.FogSites.readEventSiteSelection === 'function')
            ? window.FogSites.readEventSiteSelection('create')
            : null;
        const venue = overrides.venue !== undefined
            ? overrides.venue
            : (siteSelection && siteSelection.venue
                ? siteSelection.venue
                : (evtVenueMode && evtVenueMode.value === 'fog_center'
                    ? 'FOG Ministry Center'
                    : ((evtVenueInput && evtVenueInput.value) || '').trim()));
        const defaultSiteId = overrides.default_site_id !== undefined
            ? overrides.default_site_id
            : (siteSelection ? siteSelection.site_id : null);
        const defaultSiteOther = overrides.default_site_other !== undefined
            ? overrides.default_site_other
            : (siteSelection ? siteSelection.site_other : null);
        const timeStart = overrides.time_start !== undefined
            ? overrides.time_start
            : ((evtTimeInput && evtTimeInput.value) || '').trim();
        const description = overrides.description !== undefined
            ? overrides.description
            : ((evtDescInput && evtDescInput.value) || '').trim();
        const category = (overrides.category || (categoryInput && categoryInput.value) || 'Recurring').trim();
        const posterUrl = overrides.poster_url !== undefined
            ? overrides.poster_url
            : (state.prefillPosterUrl || '');

        if (!templateName || !titlePattern) {
            if (statusEl) {
                statusEl.textContent = 'Enter an event or template name first.';
                statusEl.hidden = false;
            }
            return null;
        }

        try {
            const res = await fetch('/api/event-templates', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: templateName,
                    title_pattern: titlePattern,
                    venue,
                    default_site_id: defaultSiteId,
                    default_site_other: defaultSiteOther,
                    time_start: timeStart,
                    description,
                    poster_url: posterUrl,
                    category
                })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                if (statusEl) {
                    statusEl.textContent = data.error || 'Could not save template.';
                    statusEl.hidden = false;
                }
                return null;
            }
            if (data && data.template) {
                state.templates.push(data.template);
                state.templatesLoaded = true;
                renderTemplateChips();
                if (statusEl) {
                    statusEl.textContent = `Saved template "${data.template.name}".`;
                    statusEl.hidden = false;
                }
                return data.template;
            }
            return null;
        } catch (_err) {
            if (statusEl) {
                statusEl.textContent = 'Connection error while saving template.';
                statusEl.hidden = false;
            }
            return null;
        }
    }

    async function deleteTemplate(templateId) {
        const numericId = Number(templateId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) return;

        const doDelete = async () => {
            try {
                const res = await fetch(`/api/event-templates/${numericId}`, {
                    method: 'DELETE',
                    credentials: 'same-origin'
                });
                if (!res.ok) return;
                state.templates = state.templates.filter((t) => Number(t.id) !== numericId);
                if (state.activeTemplateId === numericId) state.activeTemplateId = null;
                renderTemplateChips();
            } catch (_err) {}
        };

        if (typeof window.triggerActionConfirmation === 'function') {
            window.triggerActionConfirmation('Delete this custom event template?', doDelete);
        } else {
            await doDelete();
        }
    }

    async function resolvePrefillPosterDataUrl() {
        const url = state.prefillPosterUrl;
        if (!url || !isSafeMediaUrl(url)) return null;
        if (url.startsWith('data:image/')) return url;
        try {
            const res = await fetch(url, { credentials: 'same-origin' });
            if (!res.ok) return null;
            const blob = await res.blob();
            if (!blob || blob.size === 0) return null;
            return await blobToDataUrl(blob);
        } catch (_err) {
            return null;
        }
    }

    // ----------------------------------------------------------------------
    // 5. EVENT DELEGATION & INITIALIZATION (ZERO INLINE HANDLERS)
    // ----------------------------------------------------------------------
    function bindGlobalListeners() {
        if (state.initialized) return;
        state.initialized = true;

        ensureLightboxElement();
        observeTrackedModals();
        syncModalScrollLock();

        // Delegated click handlers across lightbox, gallery, poster frame, templates, and duplicate button
        document.addEventListener('click', (e) => {
            const target = e.target;
            if (!target || typeof target.closest !== 'function') return;

            // 1. Lightbox controls & backdrop click
            const lbOverlay = document.getElementById('fogEventLightbox');
            if (state.lightbox.open && lbOverlay && lbOverlay.contains(target)) {
                if (target.closest('#fogLightboxCloseBtn')) {
                    closeLightbox();
                    return;
                }
                if (target.closest('#fogLightboxZoomBtn')) {
                    toggleLightboxZoom();
                    return;
                }
                if (target.closest('#fogLightboxPrevBtn')) {
                    stepLightbox(-1);
                    return;
                }
                if (target.closest('#fogLightboxNextBtn')) {
                    stepLightbox(1);
                    return;
                }
                if (target.id === 'fogLightboxImage') {
                    toggleLightboxZoom();
                    return;
                }
                if (target === lbOverlay || target.id === 'fogLightboxStage' || target.id === 'fogLightboxViewport') {
                    closeLightbox();
                    return;
                }
                return;
            }

            // 2. Clickable Event Poster inside #analyticsModalPoster
            const posterBtn = target.closest('[data-poster-lightbox-url]');
            if (posterBtn) {
                const url = posterBtn.getAttribute('data-poster-lightbox-url');
                const title = posterBtn.getAttribute('data-poster-lightbox-title') || 'Event Poster';
                if (url) openLightbox([{ url, caption: title, alt: title }], 0);
                return;
            }

            // 3. 1-Click Duplicate Event button in Event Details
            if (target.closest('#analyticsDuplicateEventBtn')) {
                duplicateEvent(state.activeEvent);
                return;
            }

            // 4. Event Highlights Gallery actions
            const triggerUploadBtn = target.closest('[data-gallery-action="trigger-upload"]');
            if (triggerUploadBtn) {
                const fileInput = document.getElementById('eventPhotoUploadInput');
                if (fileInput) {
                    fileInput.value = '';
                    fileInput.click();
                }
                return;
            }

            const openThumbBtn = target.closest('[data-photo-open-index]');
            if (openThumbBtn) {
                const idx = parseInt(openThumbBtn.getAttribute('data-photo-open-index'), 10);
                if (!isNaN(idx)) openGalleryLightboxAt(idx);
                return;
            }

            const deletePhotoBtn = target.closest('[data-photo-delete-id]');
            if (deletePhotoBtn) {
                e.stopPropagation();
                const photoId = parseInt(deletePhotoBtn.getAttribute('data-photo-delete-id'), 10);
                if (!isNaN(photoId)) deleteGalleryPhoto(photoId);
                return;
            }

            // 5. Event Templates chips & quick save / clear actions
            const applyTplBtn = target.closest('[data-template-apply-id]');
            if (applyTplBtn) {
                const tplId = parseInt(applyTplBtn.getAttribute('data-template-apply-id'), 10);
                if (!isNaN(tplId)) applyTemplate(tplId);
                return;
            }

            const deleteTplBtn = target.closest('[data-template-delete-id]');
            if (deleteTplBtn) {
                e.stopPropagation();
                const tplId = parseInt(deleteTplBtn.getAttribute('data-template-delete-id'), 10);
                if (!isNaN(tplId)) deleteTemplate(tplId);
                return;
            }

            const clearPosterBtn = target.closest('[data-prefill-action="clear-poster"]');
            if (clearPosterBtn) {
                state.prefillPosterUrl = '';
                updatePrefillPosterNotice();
                return;
            }

            const clearDupBtn = target.closest('[data-prefill-action="clear-duplicate"]');
            if (clearDupBtn) {
                const form = document.getElementById('createEventForm');
                if (form && typeof form.reset === 'function') form.reset();
                syncVenueFields('');
                clearPrefillState();
                return;
            }

            if (target.closest('#evtSaveTemplateQuickBtn')) {
                saveTemplateFromCreateForm();
                return;
            }

            const removeSpotlightBtn = target.closest('[data-event-spotlight-remove]');
            if (removeSpotlightBtn) {
                e.preventDefault();
                const eventId = parseInt(removeSpotlightBtn.getAttribute('data-event-spotlight-remove'), 10);
                if (!isNaN(eventId) && eventId > 0) {
                    removeSpotlightBtn.disabled = true;
                    removeSpotlightBtn.textContent = 'Removing...';
                    void removeEventSpotlightThumbnail(eventId).then((res) => {
                        if (!res || !res.ok) {
                            removeSpotlightBtn.disabled = false;
                            removeSpotlightBtn.textContent = 'Remove Custom Image';
                            if (typeof window.alert === 'function') {
                                window.alert((res && res.error) || 'Unable to remove custom slideshow image.');
                            }
                        }
                    });
                }
                return;
            }
        });

        // Delegated change listeners (photo upload input + save-as-template toggle + poster clear)
        document.addEventListener('change', (e) => {
            const target = e.target;
            if (!target) return;

            if (target.id === 'eventPhotoUploadInput') {
                handleGalleryFileSelection(target.files);
                return;
            }

            if (target.id === 'evtSaveAsTemplateCheckbox') {
                const fields = document.getElementById('evtSaveAsTemplateFields');
                const statusEl = document.getElementById('evtSaveTemplateStatus');
                if (fields) fields.hidden = !target.checked;
                if (statusEl) statusEl.hidden = true;
                if (target.checked) {
                    const tplNameInput = document.getElementById('evtTemplateNameInput');
                    const evtNameInput = document.getElementById('evtName');
                    if (tplNameInput && !tplNameInput.value && evtNameInput && evtNameInput.value) {
                        tplNameInput.value = evtNameInput.value.trim();
                    }
                }
                return;
            }

            if (target.id === 'evtPoster' && target.files && target.files.length > 0) {
                state.prefillPosterUrl = '';
                updatePrefillPosterNotice();
                return;
            }
        });

        // Delegated input listener for template quick-search filter
        document.addEventListener('input', (e) => {
            const target = e.target;
            if (!target) return;
            if (target.id === 'eventTemplateSearchInput') {
                state.templateQuery = target.value || '';
                renderTemplateChips();
            }
        });

        // Keyboard navigation for Lightbox
        document.addEventListener('keydown', (e) => {
            if (!state.lightbox.open) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                if (typeof e.stopPropagation === 'function') e.stopPropagation();
                closeLightbox();
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                stepLightbox(-1);
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                stepLightbox(1);
            }
        });
    }

    const FogEventMedia = {
        MAX_PHOTOS,
        DEFAULT_MAX_EDGE,
        DEFAULT_QUALITY,
        SCROLL_LOCK_CLASS,
        TRACKED_SCROLL_LOCK_MODAL_IDS,
        escapeHtml,
        formatBytes,
        compressImageFile,
        compressImageToDataUrl,
        renderEditEventSpotlightPreview,
        uploadEventSpotlightThumbnail,
        removeEventSpotlightThumbnail,
        syncModalScrollLock,
        openLightbox,
        closeLightbox,
        toggleLightboxZoom,
        stepLightbox,
        formatEventMetaPills,
        loadEventGallery,
        resetEventGallery,
        loadEventTemplates,
        applyTemplate,
        duplicateEvent,
        saveTemplateFromCreateForm,
        deleteTemplate,
        clearPrefillState,
        resolvePrefillPosterDataUrl,
        canCreateEvent,
        canManageEventMedia,
        init: bindGlobalListeners,
        _getState: () => state
    };

    window.FogEventMedia = FogEventMedia;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindGlobalListeners);
    } else {
        bindGlobalListeners();
    }
})(window, document);
