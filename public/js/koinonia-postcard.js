/* ==========================================================================
   FOG Portal v169 — Koinonia Shareable Island Postcard Composer
   public/js/koinonia-postcard.js

   Strict Privacy, Youth-Safety & Performance Contract:
   - Pure client-side offscreen 2D <canvas> composer (ZERO external npm packages,
     ZERO server uploads, strictly opt-in download / Web Share API only).
   - Supports Story (9:16, 1080x1920) and Square (1:1, 1080x1080) postcards.
   - ZERO PII: safe first name / display name only (never email, phone,
     birthday, address, pass ID, or private journal text).
   - Encouragement and community participation companion only (never a spiritual worth metric).
   - Warm minimalist tokens: #FAF8F5, #FFFFFF, #EAE3DA, #EA580C, #FFF7ED.
   - Works cleanly offline; optionally draws a local QR code if window.QRCode
     is present and gracefully renders a minimalist fogmin.site invite seal otherwise.
   ========================================================================== */

export const POSTCARD_FORMATS = Object.freeze({
    story: Object.freeze({
        id: 'story',
        width: 1080,
        height: 1920,
        label: 'Story 9:16'
    }),
    square: Object.freeze({
        id: 'square',
        width: 1080,
        height: 1080,
        label: 'Square 1:1'
    })
});

const DEFAULT_INVITE_URL = 'https://koinonia.fogmin.site/?ref=postcard';
const DEFAULT_LOGO_SRC = '/img/logo.png';

/**
 * Builds a clean zero-PII deep-link invite URL for Koinonia postcards.
 * Defaults to https://koinonia.fogmin.site/?ref=postcard and appends
 * ?join=CODE when sharing from a Co-Op squad context.
 */
export function buildPostcardInviteUrl({ baseUrl = '', joinCode = '', campfireCode = '', courseSlug = '', ref = 'postcard' } = {}) {
    const cleanBase = String(baseUrl || '').trim().replace(/\/+$/, '');
    const origin = /^https?:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/play)?$/i.test(cleanBase)
        ? cleanBase
        : 'https://koinonia.fogmin.site';
    const params = new URLSearchParams();
    const safeRef = String(ref || 'postcard').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
    if (safeRef) params.set('ref', safeRef);
    const safeJoin = String(joinCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
    if (safeJoin) params.set('join', safeJoin);
    const safeCampfire = String(campfireCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (safeCampfire) params.set('campfire', safeCampfire);
    const safeCourse = String(courseSlug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32);
    if (safeCourse) params.set('course', safeCourse);
    const qs = params.toString();
    return qs ? `${origin}/?${qs}` : `${origin}/`;
}

const TOKENS = Object.freeze({
    creamBg: '#FAF8F5',
    cardWhite: '#FFFFFF',
    borderWarm: '#EAE3DA',
    amberAccent: '#EA580C',
    amberDark: '#C2410C',
    amberTint: '#FFF7ED',
    amberBorder: '#FDBA74',
    inkPrimary: '#1C1917',
    inkSecondary: '#44403C',
    inkMuted: '#78716C'
});

function parseHexRgb(hex) {
    const clean = String(hex || '').trim().replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
    return {
        r: parseInt(clean.slice(0, 2), 16),
        g: parseInt(clean.slice(2, 4), 16),
        b: parseInt(clean.slice(4, 6), 16)
    };
}

function rgbToHex(r, g, b) {
    const toByte = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return `#${toByte(r)}${toByte(g)}${toByte(b)}`.toUpperCase();
}

function blendHex(hexA, hexB, ratioB) {
    const a = parseHexRgb(hexA);
    const b = parseHexRgb(hexB);
    if (!a || !b) return TOKENS.amberAccent;
    const t = Math.max(0, Math.min(1, Number(ratioB) || 0));
    return rgbToHex(
        a.r + (b.r - a.r) * t,
        a.g + (b.g - a.g) * t,
        a.b + (b.b - a.b) * t
    );
}

/**
 * Resolves a subtle postcard accent palette from an optional sanitized avatar.robeColor
 * using window.KoinoniaAvatar.getRobeHex (falling back cleanly to warm amber).
 * Zero PII — strictly reads the whitelisted robeColor enum token.
 */
export function resolvePostcardAccentPalette(avatar = null) {
    const fallback = {
        robeColor: 'ember-orange',
        accentHex: TOKENS.amberAccent,
        darkHex: TOKENS.amberDark,
        borderHex: TOKENS.amberBorder,
        tintHex: TOKENS.amberTint,
        cardBorderHex: TOKENS.borderWarm,
        glowRgba: 'rgba(253, 186, 116, 0.22)',
        isCustom: false
    };
    const rawRobe = typeof avatar === 'string'
        ? avatar
        : (avatar && typeof avatar === 'object' && typeof avatar.robeColor === 'string' ? avatar.robeColor : '');
    if (!rawRobe) return fallback;

    const root = typeof globalThis !== 'undefined'
        ? globalThis
        : (typeof window !== 'undefined' ? window : null);
    const avatarApi = root && root.KoinoniaAvatar && typeof root.KoinoniaAvatar === 'object'
        ? root.KoinoniaAvatar
        : null;
    if (!avatarApi || typeof avatarApi.getRobeHex !== 'function') {
        return fallback;
    }

    const sanitized = typeof avatarApi.sanitize === 'function'
        ? avatarApi.sanitize({ robeColor: rawRobe })
        : { robeColor: rawRobe };
    if (!sanitized || sanitized.robeColor !== rawRobe || sanitized.robeColor === 'ember-orange') {
        return fallback;
    }

    const accentHex = avatarApi.getRobeHex(sanitized.robeColor);
    const rgb = parseHexRgb(accentHex);
    if (!rgb) return fallback;

    // Ensure high contrast for text on light tint even for very pale robes like cream-linen
    const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
    const darkHex = luminance > 0.72
        ? '#78716C'
        : blendHex(accentHex, '#1C1917', 0.22);
    const borderHex = luminance > 0.78
        ? '#D6C7B2'
        : blendHex(accentHex, '#FFFFFF', 0.56);
    const tintHex = blendHex(accentHex, '#FFFFFF', 0.90);
    const cardBorderHex = blendHex(accentHex, '#EAE3DA', 0.68);
    const glowRgba = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.16)`;

    return {
        robeColor: sanitized.robeColor,
        accentHex,
        darkHex,
        borderHex,
        tintHex,
        cardBorderHex,
        glowRgba,
        isCustom: true
    };
}

/**
 * Strips any PII-looking tokens (emails, phone/pass digits, URLs, HTML) and
 * returns strictly a safe first name (when shareFirstNameOnly is true) or safe short display name.
 */
export function sanitizePostcardFirstName(rawName, shareFirstNameOnly = true, maxLength = 8) {
    const cleaned = String(rawName == null ? '' : rawName)
        .replace(/[<>]/g, '')
        .replace(/\S+@\S+\.\S+/g, '')
        .replace(/https?:\/\/\S+/gi, '')
        .replace(/\b\d{4,}\b/g, '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const safeCap = Math.max(2, Math.min(24, Number(maxLength) || 8));
    if (!cleaned) return 'Friend';
    if (shareFirstNameOnly) {
        const firstToken = cleaned.split(/\s+/)[0] || 'Friend';
        return firstToken.slice(0, safeCap);
    }
    return cleaned.slice(0, safeCap);
}

function sanitizePostcardLine(raw, maxLen = 72) {
    return String(raw == null ? '' : raw)
        .replace(/[<>]/g, '')
        .replace(/\S+@\S+\.\S+/g, '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);
}

function loadImageSafe(src) {
    return new Promise((resolve) => {
        if (!src || typeof Image === 'undefined') {
            resolve(null);
            return;
        }
        const img = new Image();
        let settled = false;
        const finish = (val) => {
            if (settled) return;
            settled = true;
            resolve(val);
        };
        img.crossOrigin = 'anonymous';
        img.addEventListener('load', () => finish(img), { once: true });
        img.addEventListener('error', () => finish(null), { once: true });
        try {
            img.src = src;
        } catch (_err) {
            finish(null);
        }
    });
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

function fillRoundedRect(ctx, x, y, w, h, r, fillStyle, strokeStyle = null, lineWidth = 2) {
    drawRoundedRectPath(ctx, x, y, w, h, r);
    if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill();
    }
    if (strokeStyle) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
    }
}

function truncateTextToWidth(ctx, text, maxWidth) {
    const str = String(text || '');
    if (!str) return '';
    if (ctx.measureText(str).width <= maxWidth) return str;
    const ellipsis = '…';
    let lo = 0;
    let hi = str.length;
    while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (ctx.measureText(str.slice(0, mid) + ellipsis).width <= maxWidth) {
            lo = mid;
        } else {
            hi = mid - 1;
        }
    }
    return str.slice(0, Math.max(1, lo)) + ellipsis;
}

function drawFallbackIslandArtwork(ctx, x, y, w, h) {
    const skyGrad = ctx.createLinearGradient(x, y, x, y + h);
    skyGrad.addColorStop(0, '#FFF7ED');
    skyGrad.addColorStop(0.55, '#FED7AA');
    skyGrad.addColorStop(1, '#38BDF8');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(x, y, w, h);

    // Warm sun glow
    const sunX = x + w * 0.72;
    const sunY = y + h * 0.28;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 16, sunX, sunY, w * 0.28);
    sunGrad.addColorStop(0, 'rgba(255, 247, 237, 0.96)');
    sunGrad.addColorStop(0.45, 'rgba(253, 186, 116, 0.55)');
    sunGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(x, y, w, h);

    // Stylized floating island silhouette
    ctx.fillStyle = '#0D9488';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, y + h * 0.72, w * 0.34, h * 0.085, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#15803D';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, y + h * 0.69, w * 0.30, h * 0.065, 0, 0, Math.PI * 2);
    ctx.fill();

    // Burning Bush Centerpiece silhouette (emerald foliage + glowing flames)
    ctx.fillStyle = '#78350F';
    fillRoundedRect(ctx, x + w * 0.48, y + h * 0.50, w * 0.04, h * 0.19, 10, '#78350F');
    ctx.fillStyle = '#166534';
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + h * 0.46, w * 0.11, 0, Math.PI * 2);
    ctx.arc(x + w * 0.44, y + h * 0.49, w * 0.068, 0, Math.PI * 2);
    ctx.arc(x + w * 0.56, y + h * 0.49, w * 0.064, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#EA580C';
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + h * 0.44, w * 0.075, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + h * 0.42, w * 0.042, 0, Math.PI * 2);
    ctx.fill();
}

function drawCoverImage(ctx, img, x, y, w, h) {
    const iw = img.naturalWidth || img.width || w;
    const ih = img.naturalHeight || img.height || h;
    if (iw <= 0 || ih <= 0) {
        drawFallbackIslandArtwork(ctx, x, y, w, h);
        return;
    }
    const targetAspect = w / h;
    const sourceAspect = iw / ih;
    let sx = 0;
    let sy = 0;
    let sw = iw;
    let sh = ih;
    if (sourceAspect > targetAspect) {
        sw = ih * targetAspect;
        sx = (iw - sw) / 2;
    } else {
        sh = iw / targetAspect;
        sy = (ih - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/**
 * Optionally renders a crisp local QR code when window.QRCode is already loaded
 * in the portal shell. Gracefully returns null offline or when unavailable.
 */
async function renderOptionalLocalQrCanvas(inviteUrl, size = 148) {
    if (typeof window === 'undefined' || typeof document === 'undefined' || typeof window.QRCode !== 'function') {
        return null;
    }
    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-9999px';
    host.style.top = '-9999px';
    host.style.width = `${size}px`;
    host.style.height = `${size}px`;
    document.body.appendChild(host);
    try {
        // eslint-disable-next-line no-new
        new window.QRCode(host, {
            text: inviteUrl || DEFAULT_INVITE_URL,
            width: size,
            height: size,
            colorDark: '#1C1917',
            colorLight: '#FFFFFF'
        });
        const qrCanvas = host.querySelector('canvas');
        if (qrCanvas && qrCanvas.width > 0) {
            return qrCanvas;
        }
        const qrImg = host.querySelector('img');
        if (qrImg && qrImg.src) {
            const loaded = await loadImageSafe(qrImg.src);
            return loaded;
        }
        return null;
    } catch (_err) {
        return null;
    } finally {
        if (host.parentNode) {
            host.parentNode.removeChild(host);
        }
    }
}

function dataUrlToBlob(dataUrl) {
    const parts = String(dataUrl || '').split(',');
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const binary = atob(parts[1]);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
        bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
}

function canvasToPngBlob(canvas, fallbackDataUrl) {
    return new Promise((resolve) => {
        if (canvas && typeof canvas.toBlob === 'function') {
            try {
                canvas.toBlob((blob) => {
                    resolve(blob || dataUrlToBlob(fallbackDataUrl));
                }, 'image/png');
                return;
            } catch (_err) {
                // Fallback below
            }
        }
        resolve(dataUrlToBlob(fallbackDataUrl));
    });
}

/**
 * Composes a warm minimalist 3D Island Postcard PNG on an offscreen 2D <canvas>.
 *
 * @param {object} opts
 * @param {string} opts.snapshotDataUrl - On-demand WebGL snapshot data URL
 * @param {'story'|'square'} [opts.format='story'] - Story 9:16 (1080x1920) or Square 1:1 (1080x1080)
 * @param {string} [opts.logoSrc='/img/logo.png']
 * @param {string} [opts.firstName='Guardian']
 * @param {boolean} [opts.shareFirstNameOnly=true]
 * @param {string} [opts.milestoneLabel='Phase 1 · Encounter']
 * @param {string[]} [opts.statsLines=[]]
 * @param {string[]} [opts.unlockedHighlights=[]]
 * @param {string} [opts.inviteUrl='https://fogmin.site']
 * @param {string} [opts.inviteEventTitle='']
 * @returns {Promise<{ blob: Blob|null, dataUrl: string, width: number, height: number, format: 'story'|'square', filename: string }>}
 */
export async function composeKoinoniaPostcard({
    snapshotDataUrl = '',
    format = 'story',
    logoSrc = DEFAULT_LOGO_SRC,
    firstName = 'Friend',
    shareFirstNameOnly = true,
    milestoneLabel = 'Phase 1 · Encounter',
    statsLines = [],
    unlockedHighlights = [],
    inviteUrl = DEFAULT_INVITE_URL,
    joinCode = '',
    inviteEventTitle = '',
    avatar = null
} = {}) {
    if (typeof document === 'undefined') {
        throw new Error('composeKoinoniaPostcard requires a browser DOM canvas context.');
    }

    const accent = resolvePostcardAccentPalette(avatar);
    const fmtSpec = format === 'square' ? POSTCARD_FORMATS.square : POSTCARD_FORMATS.story;
    const isStory = fmtSpec.id === 'story';
    const W = fmtSpec.width;
    const H = fmtSpec.height;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        throw new Error('Unable to acquire 2D canvas context for Koinonia Postcard.');
    }

    const safeName = sanitizePostcardFirstName(firstName, shareFirstNameOnly !== false, 8);
    const safeMilestone = sanitizePostcardLine(milestoneLabel || 'Phase 1 · Encounter', 48);
    const resolvedInvite = joinCode
        ? buildPostcardInviteUrl({ baseUrl: inviteUrl === DEFAULT_INVITE_URL ? '' : inviteUrl, joinCode, ref: 'postcard' })
        : (inviteUrl || DEFAULT_INVITE_URL);
    const safeInviteUrl = sanitizePostcardLine(resolvedInvite, 96) || DEFAULT_INVITE_URL;
    const safeInviteDisplay = safeInviteUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, '') || 'koinonia.fogmin.site';
    const safeEventTitle = sanitizePostcardLine(inviteEventTitle, 52);

    const rawHighlights = [
        ...(Array.isArray(statsLines) ? statsLines : []),
        ...(Array.isArray(unlockedHighlights) ? unlockedHighlights : [])
    ]
        .map((line) => sanitizePostcardLine(line, 44))
        .filter(Boolean);
    const chips = rawHighlights.slice(0, 3);
    if (chips.length === 0) {
        chips.push('🔥 Burning Bush Sanctuary', '🌿 Walking Together in Real Life', '🧭 Koinonia');
    }

    const [logoImg, snapImg, qrSource] = await Promise.all([
        loadImageSafe(logoSrc || DEFAULT_LOGO_SRC),
        loadImageSafe(snapshotDataUrl),
        renderOptionalLocalQrCanvas(safeInviteUrl, isStory ? 148 : 112)
    ]);

    // 1. Warm minimalist cream canvas background
    ctx.fillStyle = TOKENS.creamBg;
    ctx.fillRect(0, 0, W, H);

    // Soft ambient warm top glow (subtly tinted by optional avatar robeColor)
    const ambientGrad = ctx.createRadialGradient(W * 0.82, H * 0.08, 40, W * 0.82, H * 0.08, W * 0.72);
    ambientGrad.addColorStop(0, accent.glowRgba);
    ambientGrad.addColorStop(1, 'rgba(250, 248, 245, 0)');
    ctx.fillStyle = ambientGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. Crisp white inner postcard container with subtle accent hairline border
    const pad = isStory ? 48 : 36;
    const cardX = pad;
    const cardY = pad;
    const cardW = W - pad * 2;
    const cardH = H - pad * 2;
    const innerPad = isStory ? 44 : 34;

    ctx.save();
    ctx.shadowColor = 'rgba(28, 25, 23, 0.08)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    fillRoundedRect(ctx, cardX, cardY, cardW, cardH, 40, TOKENS.cardWhite, accent.cardBorderHex, 2.5);
    ctx.restore();

    const contentX = cardX + innerPad;
    const contentW = cardW - innerPad * 2;
    let cursorY = cardY + innerPad;

    // 3. Official FOG Brand Header + Growth Milestone Pill
    const logoSize = isStory ? 74 : 58;
    if (logoImg) {
        ctx.save();
        drawRoundedRectPath(ctx, contentX, cursorY, logoSize, logoSize, 18);
        ctx.clip();
        ctx.drawImage(logoImg, contentX, cursorY, logoSize, logoSize);
        ctx.restore();
    } else {
        fillRoundedRect(ctx, contentX, cursorY, logoSize, logoSize, 18, accent.tintHex, accent.borderHex, 2);
        ctx.fillStyle = accent.accentHex;
        ctx.font = `800 ${Math.round(logoSize * 0.52)}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🔥', contentX + logoSize / 2, cursorY + logoSize / 2 + 2);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const brandTextX = contentX + logoSize + 20;
    ctx.fillStyle = accent.darkHex;
    ctx.font = `800 ${isStory ? 20 : 17}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText('FIRE OF GOD MINISTRIES', brandTextX, cursorY + (isStory ? 27 : 22));

    ctx.fillStyle = TOKENS.inkPrimary;
    ctx.font = `800 ${isStory ? 34 : 28}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText('Koinonia', brandTextX, cursorY + (isStory ? 63 : 51));

    // Milestone pill aligned top-right
    ctx.font = `700 ${isStory ? 21 : 17}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    const pillText = truncateTextToWidth(ctx, `🌱 ${safeMilestone}`, isStory ? 360 : 310);
    const pillTextW = ctx.measureText(pillText).width;
    const pillPadX = isStory ? 22 : 18;
    const pillH = isStory ? 46 : 38;
    const pillW = pillTextW + pillPadX * 2;
    const pillX = contentX + contentW - pillW;
    const pillY = cursorY + Math.round((logoSize - pillH) / 2);
    fillRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2, accent.tintHex, accent.borderHex, 2);
    ctx.fillStyle = accent.darkHex;
    ctx.textBaseline = 'middle';
    ctx.fillText(pillText, pillX + pillPadX, pillY + pillH / 2 + 1);

    cursorY += logoSize + (isStory ? 38 : 22);

    // 4. Safe First-Name Header
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = TOKENS.inkPrimary;
    ctx.font = `800 ${isStory ? 46 : 34}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    const headline = truncateTextToWidth(ctx, `${safeName}’s Living Island`, contentW);
    ctx.fillText(headline, contentX, cursorY + (isStory ? 38 : 28));
    cursorY += isStory ? 56 : 40;

    ctx.fillStyle = TOKENS.inkMuted;
    ctx.font = `600 ${isStory ? 23 : 18}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText('Real-life community mirror · Growing together in fellowship', contentX, cursorY + (isStory ? 18 : 14));
    cursorY += isStory ? 46 : 28;

    // 5. Centered 3D Island Snapshot Frame
    const snapW = contentW;
    const snapH = isStory ? 920 : 420;
    const snapRadius = 32;

    ctx.save();
    drawRoundedRectPath(ctx, contentX, cursorY, snapW, snapH, snapRadius);
    ctx.clip();
    if (snapImg) {
        drawCoverImage(ctx, snapImg, contentX, cursorY, snapW, snapH);
    } else {
        drawFallbackIslandArtwork(ctx, contentX, cursorY, snapW, snapH);
    }

    // Subtle bottom legibility vignette inside snapshot
    const vigGrad = ctx.createLinearGradient(contentX, cursorY + snapH - 120, contentX, cursorY + snapH);
    vigGrad.addColorStop(0, 'rgba(28, 25, 23, 0)');
    vigGrad.addColorStop(1, 'rgba(28, 25, 23, 0.34)');
    ctx.fillStyle = vigGrad;
    ctx.fillRect(contentX, cursorY + snapH - 120, snapW, 120);
    ctx.restore();

    // Crisp frame stroke around snapshot (subtly tinted by avatar robeColor when customized)
    drawRoundedRectPath(ctx, contentX, cursorY, snapW, snapH, snapRadius);
    ctx.strokeStyle = accent.isCustom ? accent.borderHex : TOKENS.borderWarm;
    ctx.lineWidth = 3;
    ctx.stroke();

    cursorY += snapH + (isStory ? 36 : 22);

    // 6. Three Real-Life Participation Highlight Chips
    const chipGap = 14;
    const chipCount = Math.min(3, Math.max(1, chips.length));
    const chipW = (contentW - chipGap * (chipCount - 1)) / chipCount;
    const chipH = isStory ? 96 : 72;

    for (let i = 0; i < chipCount; i += 1) {
        const cx = contentX + i * (chipW + chipGap);
        fillRoundedRect(ctx, cx, cursorY, chipW, chipH, 22, TOKENS.creamBg, accent.cardBorderHex, 2);
        ctx.fillStyle = TOKENS.inkPrimary;
        ctx.font = `700 ${isStory ? 22 : 17}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const fitted = truncateTextToWidth(ctx, chips[i], chipW - 24);
        ctx.fillText(fitted, cx + chipW / 2, cursorY + chipH / 2 + 1);
    }

    cursorY += chipH + (isStory ? 34 : 20);

    // 7. Welcoming Invite Footer Card
    const footerH = cardY + cardH - innerPad - cursorY;
    const safeFooterH = Math.max(isStory ? 210 : 148, footerH);
    fillRoundedRect(ctx, contentX, cursorY, contentW, safeFooterH, 28, accent.tintHex, accent.borderHex, 2);

    const qrBoxSize = isStory ? 156 : 118;
    const qrPad = isStory ? 26 : 18;
    const qrX = contentX + contentW - qrBoxSize - qrPad;
    const qrY = cursorY + Math.round((safeFooterH - qrBoxSize) / 2);
    const footerTextMaxW = contentW - qrBoxSize - qrPad * 3;
    const footerTextX = contentX + qrPad;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = accent.darkHex;
    ctx.font = `800 ${isStory ? 20 : 16}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText('YOU ARE INVITED', footerTextX, cursorY + (isStory ? 54 : 38));

    ctx.fillStyle = TOKENS.inkPrimary;
    ctx.font = `800 ${isStory ? 30 : 22}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    const inviteLine1 = truncateTextToWidth(ctx, 'A living 3D world that grows', footerTextMaxW);
    const inviteLine2 = truncateTextToWidth(ctx, 'when you grow in real life.', footerTextMaxW);
    ctx.fillText(inviteLine1, footerTextX, cursorY + (isStory ? 96 : 68));
    ctx.fillText(inviteLine2, footerTextX, cursorY + (isStory ? 132 : 95));

    ctx.fillStyle = TOKENS.inkSecondary;
    ctx.font = `700 ${isStory ? 22 : 17}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    const subFooter = safeEventTitle
        ? `Join us at ${safeInviteDisplay} · Next: ${safeEventTitle}`
        : `Join us at ${safeInviteDisplay}`;
    ctx.fillText(truncateTextToWidth(ctx, subFooter, footerTextMaxW), footerTextX, cursorY + (isStory ? 178 : 128));

    // Local QR code or minimalist offline invite seal
    fillRoundedRect(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 20, TOKENS.cardWhite, accent.borderHex, 2);
    if (qrSource) {
        const inset = 10;
        ctx.drawImage(qrSource, qrX + inset, qrY + inset, qrBoxSize - inset * 2, qrBoxSize - inset * 2);
    } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = accent.accentHex;
        ctx.font = `800 ${isStory ? 44 : 34}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillText('🔥', qrX + qrBoxSize / 2, qrY + qrBoxSize * 0.38);
        ctx.fillStyle = TOKENS.inkPrimary;
        ctx.font = `800 ${isStory ? 19 : 15}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillText(truncateTextToWidth(ctx, safeInviteDisplay, qrBoxSize - 16), qrX + qrBoxSize / 2, qrY + qrBoxSize * 0.72);
    }

    const dataUrl = canvas.toDataURL('image/png');
    const blob = await canvasToPngBlob(canvas, dataUrl);
    const slugName = safeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'guardian';
    const filename = `koinonia-${slugName}-${fmtSpec.id}.png`;

    return {
        blob,
        dataUrl,
        width: W,
        height: H,
        format: fmtSpec.id,
        filename
    };
}
