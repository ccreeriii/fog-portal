/* ==========================================================================
   FOG Portal v185 — Koinonia Pro-Grade Mobile Controls Helper
   public/js/koinonia-mobile-controls.js

   Lightweight zero-dependency ES module (also attaching
   window.KoinoniaMobileControls) shared across:
   - Alpha Youth Sessions 1 & 2 Mini-Islands (koinonia-alpha-hub.js)
   - Main Koinonia Island Free-Roam & Rescue (ember-haven-3d.js)
   - All-Season Story Rescue (koinonia-story-rescue.js)
   - Parked Obby Core (koinonia-obby-core.js)

   Provides:
   1. triggerControlFeedback(kind, audioEnabled):
      - Safe throttled Android haptics via navigator.vibrate(...)
      - Crisp Web Audio micro-click / soft air-whoosh fallback for iPhone Safari
        (where Apple blocks navigator.vibrate) — zero external audio files
   2. updateJoystickVisuals(padEl, knobEl, dx, dy, active, opts):
      - Drives CSS custom properties (--joy-angle, --joy-mag) and .is-active /
        .is-edge classes for the glowing directional steering arc & knob glow
   3. renderProActionButtonsHtml(opts) & updateDashCooldownRing(rootEl, ratio):
      - Production-grade circular glass-and-metallic-rim SVG JUMP & DASH
        buttons with animated SVG stroke-dashoffset cooldown ring
   ========================================================================== */

const HAPTIC_PATTERNS = Object.freeze({
    stick_engage: 10,
    stick_edge: 8,
    jump: 16,
    dash: 22,
    interact: 12
});

const HAPTIC_COOLDOWN_MS = Object.freeze({
    stick_engage: 140,
    stick_edge: 240,
    jump: 90,
    dash: 150,
    interact: 100
});

const DASH_RING_RADIUS = 45;
const DASH_RING_CIRCUMFERENCE = Number((2 * Math.PI * DASH_RING_RADIUS).toFixed(2)); // ~282.74

let _sharedAudioCtx = null;
const _lastFeedbackAt = Object.create(null);

function nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
        return performance.now();
    }
    return Date.now();
}

function getUnlockedAudioCtx() {
    if (typeof window === 'undefined') return null;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (typeof AudioCtor !== 'function') return null;
    if (!_sharedAudioCtx) {
        try {
            _sharedAudioCtx = new AudioCtor();
        } catch (_err) {
            return null;
        }
    }
    if (_sharedAudioCtx && _sharedAudioCtx.state === 'suspended' && typeof _sharedAudioCtx.resume === 'function') {
        try {
            const p = _sharedAudioCtx.resume();
            if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_err) {}
    }
    return _sharedAudioCtx;
}

function playTactileMicroSound(kind) {
    const ctx = getUnlockedAudioCtx();
    if (!ctx || typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') {
        return false;
    }
    try {
        const t = Number(ctx.currentTime) || 0;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        if (kind === 'stick_engage') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(220, t);
            osc.frequency.exponentialRampToValueAtTime(310, t + 0.028);
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(0.032, t + 0.005);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.036);
            return true;
        }

        if (kind === 'stick_edge') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(420, t);
            osc.frequency.exponentialRampToValueAtTime(520, t + 0.02);
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(0.02, t + 0.004);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.024);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.028);
            return true;
        }

        if (kind === 'jump') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(320, t);
            osc.frequency.exponentialRampToValueAtTime(580, t + 0.068);
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(0.045, t + 0.008);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.08);
            return true;
        }

        if (kind === 'dash') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(640, t);
            osc.frequency.exponentialRampToValueAtTime(260, t + 0.085);
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.linearRampToValueAtTime(0.048, t + 0.008);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.095);
            return true;
        }

        // 'interact' or fallback subtle tactile tap
        osc.type = 'sine';
        osc.frequency.setValueAtTime(480, t);
        osc.frequency.exponentialRampToValueAtTime(620, t + 0.038);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.036, t + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.046);
        return true;
    } catch (_err) {
        return false;
    }
}

/**
 * Trigger throttled haptic vibration (Android) + optional tactile Web Audio
 * micro-click/whoosh (iOS Safari + desktop) for mobile game controls.
 *
 * @param {'stick_engage'|'stick_edge'|'jump'|'dash'|'interact'} kind
 * @param {boolean} [audioEnabled=true]
 * @returns {{ vibrated: boolean, sounded: boolean, throttled: boolean }}
 */
export function triggerControlFeedback(kind = 'interact', audioEnabled = true) {
    const k = Object.prototype.hasOwnProperty.call(HAPTIC_PATTERNS, kind) ? kind : 'interact';
    const t = nowMs();
    const minGap = HAPTIC_COOLDOWN_MS[k] || 100;
    const prev = Number(_lastFeedbackAt[k]) || 0;
    if (prev > 0 && (t - prev) < minGap) {
        return { vibrated: false, sounded: false, throttled: true };
    }
    _lastFeedbackAt[k] = t;

    let vibrated = false;
    try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            vibrated = Boolean(navigator.vibrate(HAPTIC_PATTERNS[k]));
        }
    } catch (_err) {
        vibrated = false;
    }

    let sounded = false;
    if (audioEnabled !== false) {
        sounded = playTactileMicroSound(k);
    }

    return { vibrated, sounded, throttled: false };
}

function setCssVar(el, name, value) {
    if (!el || !el.style) return;
    if (typeof el.style.setProperty === 'function') {
        el.style.setProperty(name, value);
    } else {
        el.style[name] = value;
    }
}

function setClassFlag(el, className, enabled) {
    if (!el || !el.classList) return;
    if (typeof el.classList.toggle === 'function') {
        el.classList.toggle(className, Boolean(enabled));
    } else if (enabled && typeof el.classList.add === 'function') {
        el.classList.add(className);
    } else if (!enabled && typeof el.classList.remove === 'function') {
        el.classList.remove(className);
    }
}

/**
 * Update joystick visual CSS variables (--joy-angle, --joy-mag), active/edge
 * classes, and knob translation cleanly across all Koinonia 3D experiences.
 *
 * @param {HTMLElement|null} padEl - Outer joystick ring element
 * @param {HTMLElement|null} knobEl - Inner thumb knob element
 * @param {number} dx - Horizontal vector (normalized -1..1, or pixels if > 1.5 / opts.isPixels)
 * @param {number} dy - Vertical vector (normalized -1..1, or pixels if > 1.5 / opts.isPixels)
 * @param {boolean} active - Whether the thumb is actively engaging the stick
 * @param {object} [opts]
 * @returns {{ nx: number, ny: number, mag: number, angleDeg: number, isActive: boolean, isEdge: boolean }}
 */
export function updateJoystickVisuals(padEl, knobEl, dx = 0, dy = 0, active = false, opts = {}) {
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const maxTravel = Number.isFinite(Number(cfg.maxTravel)) ? Number(cfg.maxTravel) : 38;
    const rawX = Number(dx) || 0;
    const rawY = Number(dy) || 0;
    const rawDist = Math.hypot(rawX, rawY);
    const treatAsPixels = Boolean(cfg.isPixels) || rawDist > 1.5;

    let nx = 0;
    let ny = 0;
    let mag = 0;

    if (active && rawDist > 0.0001) {
        const normDiv = treatAsPixels ? Math.max(1, Number(cfg.maxRadius) || maxTravel) : 1;
        const ux = rawX / normDiv;
        const uy = rawY / normDiv;
        const uMag = Math.hypot(ux, uy);
        mag = Math.min(1, uMag);
        if (uMag > 1) {
            nx = ux / uMag;
            ny = uy / uMag;
        } else {
            nx = ux;
            ny = uy;
        }
    }

    const isActive = Boolean(active);
    const isEdge = isActive && mag >= 0.88;
    // Rotate steering arc so 0deg points UP (CSS conic/arc alignment: atan2(y,x) + 90deg)
    const angleDeg = (isActive && mag > 0.04)
        ? Number(((Math.atan2(ny, nx) * 180) / Math.PI + 90).toFixed(1))
        : 0;

    if (padEl) {
        setCssVar(padEl, '--joy-angle', `${angleDeg}deg`);
        setCssVar(padEl, '--joy-mag', mag.toFixed(3));
        setClassFlag(padEl, 'is-active', isActive);
        setClassFlag(padEl, 'is-edge', isEdge);
        if (cfg.floatingOffsetX !== undefined || cfg.floatingOffsetY !== undefined) {
            const fx = isActive ? Math.round(Number(cfg.floatingOffsetX) || 0) : 0;
            const fy = isActive ? Math.round(Number(cfg.floatingOffsetY) || 0) : 0;
            setCssVar(padEl, '--joy-float-x', `${fx}px`);
            setCssVar(padEl, '--joy-float-y', `${fy}px`);
        }
    }

    if (knobEl) {
        setClassFlag(knobEl, 'is-active', isActive);
        setClassFlag(knobEl, 'is-edge', isEdge);
        if (knobEl.style) {
            const px = isActive ? (nx * maxTravel) : 0;
            const py = isActive ? (ny * maxTravel) : 0;
            if (cfg.centerTransform) {
                knobEl.style.transform = isActive
                    ? `translate(calc(-50% + ${px.toFixed(1)}px), calc(-50% + ${py.toFixed(1)}px))`
                    : 'translate(-50%, -50%)';
            } else {
                knobEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
            }
        }
    }

    return { nx, ny, mag, angleDeg, isActive, isEdge };
}

function escapeAttrText(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Render production-grade circular glass & metallic-rim SVG JUMP / DASH action
 * buttons arranged in an ergonomic right-thumb arc.
 * Zero free-text inputs; preserves all delegated data-* attributes.
 *
 * @param {object} [opts]
 * @returns {string} HTML markup string
 */
export function renderProActionButtonsHtml(opts = {}) {
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const includeDash = cfg.includeDash !== false;
    const includeJump = cfg.includeJump !== false;
    const wrapperClass = String(cfg.wrapperClass || 'kmc-action-arc');

    const jumpAttr = String(cfg.jumpAttr || 'data-kah-jump="1"');
    const dashAttr = String(cfg.dashAttr || 'data-kah-dash="1"');
    const jumpExtraClass = String(cfg.jumpClass || 'kah-action-btn kah-action-btn--jump');
    const dashExtraClass = String(cfg.dashClass || 'kah-action-btn kah-action-btn--dash');
    const jumpLabel = escapeAttrText(cfg.jumpLabel || 'JUMP');
    const dashLabel = escapeAttrText(cfg.dashLabel || 'DASH');
    const jumpAria = escapeAttrText(cfg.jumpAriaLabel || 'Jump');
    const dashAria = escapeAttrText(cfg.dashAriaLabel || 'Air Dash');
    const dashRingAttr = String(cfg.dashRingAttr || 'data-kmc-dash-ring="1"');
    const dashFillBarAttr = cfg.dashFillBarAttr ? String(cfg.dashFillBarAttr) : '';

    const dashButtonHtml = includeDash ? `
        <button type="button" class="kmc-btn kmc-btn--dash is-ready ${dashExtraClass}" ${dashAttr} style="touch-action:none;" aria-label="${dashAria}">
            <svg class="kmc-cooldown-svg" viewBox="0 0 100 100" aria-hidden="true">
                <circle class="kmc-cooldown-svg__track" cx="50" cy="50" r="${DASH_RING_RADIUS}"></circle>
                <circle class="kmc-cooldown-svg__arc" ${dashRingAttr} cx="50" cy="50" r="${DASH_RING_RADIUS}" stroke-dasharray="${DASH_RING_CIRCUMFERENCE}" stroke-dashoffset="0"></circle>
            </svg>
            <svg class="kmc-icon kmc-icon--dash" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                <path d="M5 12.5H19.5M3 18.5H24.5M7 24.5H17.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" opacity="0.72"></path>
                <path d="M18.5 8.5L31 18.5L18.5 28.5L22.2 18.5L18.5 8.5Z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"></path>
            </svg>
            <span class="kmc-btn__caption">${dashLabel}</span>
            ${dashFillBarAttr ? `<span class="kmc-sr-bar" aria-hidden="true"><span ${dashFillBarAttr} style="width:100%"></span></span>` : ''}
        </button>` : '';

    const jumpButtonHtml = includeJump ? `
        <button type="button" class="kmc-btn kmc-btn--jump ${jumpExtraClass}" ${jumpAttr} style="touch-action:none;" aria-label="${jumpAria}">
            <svg class="kmc-icon kmc-icon--jump" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                <path d="M10.5 17.5L18 9.5L25.5 17.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"></path>
                <path d="M12.5 24.5L18 18.5L23.5 24.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.82"></path>
                <path d="M13 28.5H23" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity="0.55"></path>
            </svg>
            <span class="kmc-btn__caption">${jumpLabel}</span>
        </button>` : '';

    return `<div class="${wrapperClass}" data-kmc-action-arc="1" style="touch-action:none;">${dashButtonHtml}${jumpButtonHtml}</div>`;
}

/**
 * Update the circular SVG dash cooldown ring (stroke-dashoffset) cleanly with
 * zero per-frame object allocations.
 *
 * @param {HTMLElement|null} rootEl - Container holding the dash button
 * @param {number} readyRatio - 0 (just used) to 1 (fully ready)
 */
export function updateDashCooldownRing(rootEl, readyRatio = 1) {
    if (!rootEl || typeof rootEl.querySelector !== 'function') return;
    const ratio = Math.max(0, Math.min(1, Number.isFinite(Number(readyRatio)) ? Number(readyRatio) : 1));
    const arcEl = rootEl.querySelector('[data-kmc-dash-ring]');
    if (arcEl) {
        const dashOffset = ((1 - ratio) * DASH_RING_CIRCUMFERENCE).toFixed(2);
        if (typeof arcEl.setAttribute === 'function') {
            arcEl.setAttribute('stroke-dashoffset', dashOffset);
        } else if (arcEl.style) {
            arcEl.style.strokeDashoffset = dashOffset;
        }
    }
    const dashBtn = rootEl.querySelector('.kmc-btn--dash');
    if (dashBtn) {
        const isReady = ratio >= 0.995;
        setClassFlag(dashBtn, 'is-ready', isReady);
        setClassFlag(dashBtn, 'is-cooling', !isReady);
    }
}

export function resetControlFeedbackStateForTest() {
    for (const k of Object.keys(_lastFeedbackAt)) {
        delete _lastFeedbackAt[k];
    }
}

/**
 * Aspect-compensated vertical FOV & camera pullback for portrait/landscape
 * Three.js cameras (v187):
 * - Holds baseline vertical FOV (~54 deg) in landscape (aspect >= 1.15)
 * - Smoothly widens vertical FOV (capped at 70 deg) + gentle pullback in narrow portrait
 * Zero object allocations when caller reads returned numbers directly.
 */
export function computeAspectCompensatedCamera(width, height, opts = {}) {
    const w = Math.max(1, Number(width) || 1);
    const h = Math.max(1, Number(height) || 1);
    const aspect = w / h;
    const baseFov = Number.isFinite(Number(opts.baseFov)) ? Number(opts.baseFov) : 54;
    const maxPortraitFov = Number.isFinite(Number(opts.maxPortraitFov)) ? Number(opts.maxPortraitFov) : 70;
    const refAspect = Number.isFinite(Number(opts.referenceAspect)) ? Number(opts.referenceAspect) : 1.15;

    let fov = baseFov;
    let pullbackScale = 1;
    if (aspect < refAspect) {
        const deficit = Math.min(1, (refAspect - aspect) / 0.65);
        fov = Number(Math.min(maxPortraitFov, baseFov + deficit * (maxPortraitFov - baseFov)).toFixed(2));
        pullbackScale = Number((1 + deficit * 0.16).toFixed(3));
    }
    return {
        aspect,
        fov,
        pullbackScale,
        isPortrait: aspect < 1
    };
}

/**
 * Safely zeroes active joystick visual & input state on orientationchange
 * so avatars never get stuck walking sideways during rotation.
 */
export function bindOrientationJoystickReset(onReset) {
    if (typeof window === 'undefined' || typeof onReset !== 'function') {
        return () => {};
    }
    const handler = () => {
        try {
            onReset();
        } catch (_err) {}
    };
    window.addEventListener('orientationchange', handler);
    return () => {
        window.removeEventListener('orientationchange', handler);
    };
}

export const KoinoniaMobileControls = Object.freeze({
    DASH_RING_CIRCUMFERENCE,
    triggerControlFeedback,
    updateJoystickVisuals,
    renderProActionButtonsHtml,
    updateDashCooldownRing,
    computeAspectCompensatedCamera,
    bindOrientationJoystickReset,
    resetControlFeedbackStateForTest
});

if (typeof window !== 'undefined') {
    window.KoinoniaMobileControls = KoinoniaMobileControls;
}
