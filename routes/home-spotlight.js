'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');

const MAX_CAROUSEL_SLIDES = 8;
const MAX_PINNED_SLIDES = 4;
const MAX_HIGHLIGHTS_PER_EVENT = 2;
const MAX_SPOTLIGHT_IMAGE_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB (1,572,864 bytes)

const MAX_TITLE_LENGTH = 100;
const MAX_SUBTITLE_LENGTH = 160;
const MAX_BADGE_LENGTH = 24;
const MAX_PATH_LENGTH = 240;

const ALLOWED_IMAGE_MIMES = new Map([
    ['image/jpeg', 'jpg'],
    ['image/jpg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp']
]);

const ALLOWED_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

const EXT_TO_CONTENT_TYPE = Object.freeze({
    jpg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp'
});

const SAFE_UUID_IMAGE_FILENAME_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

const ALLOWED_TARGET_TYPES = new Set(['none', 'event', 'tab', 'path']);

const ALLOWED_PORTAL_TABS = new Set([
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

function dbRun(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function dbGet(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) return reject(err);
            resolve(row || null);
        });
    });
}

function dbAll(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) return reject(err);
            resolve(rows || []);
        });
    });
}

function isPositiveIntParam(value) {
    return /^[1-9]\d*$/.test(String(value == null ? '' : value).trim());
}

function normalizeMime(rawMime) {
    const lower = String(rawMime || '').trim().toLowerCase();
    if (lower === 'image/jpg') return 'image/jpeg';
    return lower;
}

function verifyStrictImageMagicBytes(buffer, mime) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 3) return false;
    const normalized = normalizeMime(mime);

    const isJpeg =
        buffer.length >= 3 &&
        buffer[0] === 0xFF &&
        buffer[1] === 0xD8 &&
        buffer[2] === 0xFF;

    const isPng =
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4E &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0D &&
        buffer[5] === 0x0A &&
        buffer[6] === 0x1A &&
        buffer[7] === 0x0A;

    const isWebp =
        buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP';

    if (normalized === 'image/jpeg') return isJpeg;
    if (normalized === 'image/png') return isPng;
    if (normalized === 'image/webp') return isWebp;
    return false;
}

function validateFilenameExtension(filename) {
    if (!filename || typeof filename !== 'string') return true;
    const base = path.basename(filename.trim());
    const dotIdx = base.lastIndexOf('.');
    if (dotIdx <= 0 || dotIdx === base.length - 1) return false;
    const ext = base.slice(dotIdx + 1).toLowerCase();
    return ALLOWED_IMAGE_EXTENSIONS.has(ext);
}

function sanitizeText(value, maxLen) {
    if (typeof value !== 'string') return '';
    return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim().slice(0, maxLen);
}

function getTodayManilaDate(getManilaTime) {
    if (typeof getManilaTime === 'function') {
        const raw = String(getManilaTime() || '').trim();
        const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
        if (match) return match[1];
    }
    try {
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Manila',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(new Date());
        const y = parts.find(p => p.type === 'year');
        const m = parts.find(p => p.type === 'month');
        const d = parts.find(p => p.type === 'day');
        if (y && m && d) return `${y.value}-${m.value}-${d.value}`;
    } catch (_err) {
        // fallback to UTC+8
    }
    const shifted = new Date(Date.now() + 8 * 60 * 60 * 1000);
    const y = shifted.getUTCFullYear();
    const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const d = String(shifted.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatDisplayDate(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return '';
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
    if (!match) return '';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mIdx = parseInt(match[2], 10) - 1;
    const day = parseInt(match[3], 10);
    if (mIdx < 0 || mIdx > 11 || isNaN(day)) return '';
    return `${months[mIdx]} ${day}, ${match[1]}`;
}

function formatDisplayTime(timeStr) {
    if (!timeStr || typeof timeStr !== 'string') return '';
    const match = /^(\d{1,2}):(\d{2})/.exec(timeStr.trim());
    if (!match) return '';
    let hours = parseInt(match[1], 10);
    const mins = match[2];
    if (isNaN(hours) || hours < 0 || hours > 23) return '';
    const suffix = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${hours}:${mins} ${suffix}`;
}

function buildEventSubtitle(row, fallbackCaption = '') {
    const parts = [];
    const dateLabel = formatDisplayDate(row && row.event_date);
    const timeLabel = formatDisplayTime(row && row.time_start);
    const venueLabel = sanitizeText((row && row.venue) || '', 80);

    if (dateLabel) {
        parts.push(timeLabel ? `${dateLabel} · ${timeLabel}` : dateLabel);
    } else if (timeLabel) {
        parts.push(timeLabel);
    }
    if (venueLabel) {
        parts.push(venueLabel);
    }
    if (parts.length > 0) {
        return parts.join(' · ').slice(0, MAX_SUBTITLE_LENGTH);
    }
    return sanitizeText(fallbackCaption, MAX_SUBTITLE_LENGTH);
}

function validateOptionalIsoDate(rawValue, fieldLabel) {
    if (rawValue === undefined || rawValue === null) {
        return { ok: true, value: '' };
    }
    const trimmed = String(rawValue).trim();
    if (!trimmed) {
        return { ok: true, value: '' };
    }
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (!match) {
        return { ok: false, error: `${fieldLabel} must use YYYY-MM-DD format.` };
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() + 1 !== month ||
        date.getUTCDate() !== day
    ) {
        return { ok: false, error: `${fieldLabel} is not a valid calendar date.` };
    }
    return { ok: true, value: trimmed };
}

function validateSpotlightTarget(rawType, rawValue) {
    const targetType = String(rawType == null || rawType === '' ? 'none' : rawType)
        .trim()
        .toLowerCase();

    if (!ALLOWED_TARGET_TYPES.has(targetType)) {
        return {
            ok: false,
            error: 'Invalid target_type. Allowed values are none, event, tab, or path.'
        };
    }

    if (targetType === 'none') {
        return { ok: true, target_type: 'none', target_value: '' };
    }

    const trimmedValue = String(rawValue == null ? '' : rawValue).trim();
    if (!trimmedValue) {
        return {
            ok: false,
            error: `A target_value is required when target_type is "${targetType}".`
        };
    }

    if (targetType === 'event') {
        if (!isPositiveIntParam(trimmedValue)) {
            return {
                ok: false,
                error: 'Event destination must reference a valid positive event ID.'
            };
        }
        return {
            ok: true,
            target_type: 'event',
            target_value: String(Number(trimmedValue))
        };
    }

    if (targetType === 'tab') {
        const tabKey = trimmedValue.toLowerCase();
        if (!ALLOWED_PORTAL_TABS.has(tabKey)) {
            return {
                ok: false,
                error: 'Invalid portal section target. Choose a supported portal tab.'
            };
        }
        return {
            ok: true,
            target_type: 'tab',
            target_value: tabKey
        };
    }

    // targetType === 'path' — strictly relative same-origin path starting with '/' and NOT '//'
    if (trimmedValue.length > MAX_PATH_LENGTH) {
        return { ok: false, error: 'Internal path target is too long.' };
    }
    if (!trimmedValue.startsWith('/') || trimmedValue.startsWith('//') || trimmedValue.startsWith('/\\')) {
        return {
            ok: false,
            error: 'Path targets must be relative same-origin paths starting with a single "/".'
        };
    }
    if (/(?:https?:|javascript:|data:|vbscript:)/i.test(trimmedValue)) {
        return {
            ok: false,
            error: 'External URLs and script schemes are not allowed in spotlight targets.'
        };
    }
    if (/[\s<>"'`\\]/.test(trimmedValue) || /[\x00-\x1f\x7f]/.test(trimmedValue) || trimmedValue.includes('..')) {
        return {
            ok: false,
            error: 'Internal path target contains unsafe characters.'
        };
    }

    return {
        ok: true,
        target_type: 'path',
        target_value: trimmedValue
    };
}

function decodeAndValidateSpotlightImage(imageData, imageFilename = '') {
    if (typeof imageData !== 'string' || !imageData.trim()) {
        return { ok: false, error: 'Invalid image payload.' };
    }
    const trimmed = imageData.trim();
    const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(trimmed);
    if (!match) {
        return {
            ok: false,
            error: 'Invalid image data format. Only JPEG, PNG, and WebP images are allowed.'
        };
    }

    if (imageFilename && !validateFilenameExtension(imageFilename)) {
        return {
            ok: false,
            error: 'Unsupported file extension. Only JPEG, PNG, and WebP images are allowed.'
        };
    }

    const mime = normalizeMime(match[1]);
    const ext = ALLOWED_IMAGE_MIMES.get(mime);
    if (!ext) {
        return {
            ok: false,
            error: 'Unsupported image MIME type. Only JPEG, PNG, and WebP images are allowed.'
        };
    }

    const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    if (!buffer || buffer.length === 0) {
        return { ok: false, error: 'Uploaded image is empty.' };
    }
    if (buffer.length > MAX_SPOTLIGHT_IMAGE_BYTES) {
        return {
            ok: false,
            error: 'Spotlight image exceeds the 1.5 MB size limit after compression.'
        };
    }
    if (!verifyStrictImageMagicBytes(buffer, mime)) {
        return {
            ok: false,
            error: 'Image failed magic-byte validation. Only valid JPEG, PNG, or WebP files are accepted.'
        };
    }

    return { ok: true, buffer, ext, mime };
}

function resolveSafeEventPosterUrl(eventId, rawPoster) {
    if (typeof rawPoster !== 'string') return '';
    const trimmed = rawPoster.trim();
    if (!trimmed) return '';
    if (/^\/(?:uploads|api\/events|img|runtime-media)\/[A-Za-z0-9._\-/]+$/i.test(trimmed)) {
        return trimmed;
    }
    if (/^https?:\/\/[^\s<>"']+$/i.test(trimmed) && trimmed.length <= 500) {
        return trimmed;
    }
    // Serve stored legacy Base64 event posters through the existing binary media endpoint
    // so zero Base64 blobs ever appear in GET /api/home/spotlight JSON.
    if (/^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
        if (isPositiveIntParam(eventId)) {
            return `/api/events/${Number(eventId)}/media/poster`;
        }
    }
    return '';
}

function resolveSafeSlideImageUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    if (/^data:/i.test(trimmed)) return '';
    if (/^\/(?:uploads|api\/events|img|runtime-media)\/[A-Za-z0-9._\-/]+$/i.test(trimmed)) {
        return trimmed;
    }
    if (/^https?:\/\/[^\s<>"']+$/i.test(trimmed) && trimmed.length <= 500) {
        return trimmed;
    }
    return '';
}

function resolveContainedImagePath(filePath, spotlightImagesDir) {
    if (!filePath || typeof filePath !== 'string') return null;
    const baseName = path.basename(filePath);
    if (!SAFE_UUID_IMAGE_FILENAME_RE.test(baseName)) return null;
    const resolvedDir = path.resolve(spotlightImagesDir);
    const resolvedFile = path.resolve(resolvedDir, baseName);
    if (!resolvedFile.startsWith(resolvedDir + path.sep)) return null;
    return resolvedFile;
}

async function unlinkSpotlightImageFile(filePath, spotlightImagesDir) {
    const target = resolveContainedImagePath(filePath, spotlightImagesDir);
    if (!target) return false;
    try {
        await fsp.unlink(target);
        return true;
    } catch (err) {
        if (err && err.code !== 'ENOENT') {
            console.error('[HomeSpotlight] Failed to unlink image file:', err.message);
        }
        return false;
    }
}

function computeCtaLabel(targetType) {
    if (targetType === 'event') return 'View Event';
    if (targetType === 'tab') return 'Explore';
    if (targetType === 'path') return 'Open';
    return '';
}

function serializeSpotlightRow(row) {
    if (!row) return null;
    return {
        id: Number(row.id),
        title: row.title || '',
        subtitle: row.subtitle || '',
        badge: row.badge || 'Featured',
        image_url: resolveSafeSlideImageUrl(row.image_url || ''),
        target_type: row.target_type || 'none',
        target_value: row.target_value || '',
        sort_order: Number(row.sort_order || 0),
        is_active: Boolean(row.is_active),
        starts_at: row.starts_at || '',
        ends_at: row.ends_at || '',
        created_at: row.created_at || '',
        updated_at: row.updated_at || ''
    };
}

function parseSortOrder(raw, fallback = 0) {
    if (raw === undefined || raw === null || raw === '') return fallback;
    const num = Number(raw);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(-999, Math.min(999, Math.trunc(num)));
}

function parseIsActive(raw, fallback = 1) {
    if (raw === undefined || raw === null) return fallback;
    if (typeof raw === 'boolean') return raw ? 1 : 0;
    if (raw === 1 || raw === '1' || raw === 'true') return 1;
    if (raw === 0 || raw === '0' || raw === 'false') return 0;
    return fallback;
}

async function unlinkEventSpotlightImageIfUnreferenced(db, imageUrl, spotlightImagesDir) {
    if (!imageUrl || typeof imageUrl !== 'string') return false;
    const trimmed = imageUrl.trim();
    if (!trimmed.startsWith('/uploads/spotlight-images/')) return false;
    const baseName = path.basename(trimmed);
    if (!SAFE_UUID_IMAGE_FILENAME_RE.test(baseName)) return false;

    try {
        const eventRef = await dbGet(
            db,
            `SELECT COUNT(*) AS count FROM events WHERE spotlight_image_url = ?`,
            [trimmed]
        );
        if (eventRef && Number(eventRef.count) > 0) {
            return false;
        }
    } catch (_err) {
        return false;
    }

    try {
        const pinnedRef = await dbGet(
            db,
            `SELECT COUNT(*) AS count FROM home_spotlights WHERE image_url = ?`,
            [trimmed]
        );
        if (pinnedRef && Number(pinnedRef.count) > 0) {
            return false;
        }
    } catch (_err) {
        // home_spotlights may not exist in minimal unit fixtures; safe to continue
    }

    return unlinkSpotlightImageFile(baseName, spotlightImagesDir);
}

async function initHomeSpotlightSchema(db) {
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS home_spotlights (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            subtitle TEXT DEFAULT '',
            badge TEXT DEFAULT 'Featured',
            image_url TEXT DEFAULT '',
            file_path TEXT DEFAULT '',
            target_type TEXT DEFAULT 'none',
            target_value TEXT DEFAULT '',
            sort_order INTEGER DEFAULT 0,
            is_active INTEGER DEFAULT 1,
            starts_at TEXT DEFAULT '',
            ends_at TEXT DEFAULT '',
            created_by TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_home_spotlights_active_sort
         ON home_spotlights (is_active, sort_order, id DESC)`
    );

    // v155: Additive-only migration for optional custom Event slideshow thumbnail
    const eventColumns = await dbAll(db, `PRAGMA table_info('events')`);
    if (Array.isArray(eventColumns) && eventColumns.length > 0) {
        const hasSpotlightCol = eventColumns.some(col => col && col.name === 'spotlight_image_url');
        if (!hasSpotlightCol) {
            await dbRun(db, `ALTER TABLE events ADD COLUMN spotlight_image_url TEXT`);
        }
    }
}

function mountHomeSpotlightRoutes(app, deps) {
    const {
        db,
        requireAuth,
        authorizeRequest,
        authorizationHasPermission,
        isStrongAdmin,
        getCanonicalAuditActor,
        getManilaTime,
        logActivity,
        spotlightImagesDir
    } = deps;

    const resolvedImagesDir = path.resolve(
        spotlightImagesDir || path.join(__dirname, '..', 'uploads', 'spotlight-images')
    );

    const hasSpotlightManagePermission = (auth) => {
        if (!auth) return false;
        if (typeof isStrongAdmin === 'function' && isStrongAdmin(auth)) return true;
        return Boolean(
            authorizationHasPermission(auth, 'access_events') &&
            (authorizationHasPermission(auth, 'add_entries') ||
                authorizationHasPermission(auth, 'edit_entries'))
        );
    };

    const requireSpotlightManage = (req, res, next) =>
        authorizeRequest(req, res, next, hasSpotlightManagePermission);

    // ------------------------------------------------------------------
    // 1. Immutable Spotlight Image Static Serving Route
    // ------------------------------------------------------------------
    app.get('/uploads/spotlight-images/:filename', async (req, res) => {
        const filename = String(req.params.filename || '');
        const match = SAFE_UUID_IMAGE_FILENAME_RE.exec(filename);
        if (!match) {
            return res.status(404).send('Spotlight image not found');
        }
        const targetPath = resolveContainedImagePath(filename, resolvedImagesDir);
        if (!targetPath) {
            return res.status(404).send('Spotlight image not found');
        }

        try {
            const buffer = await fsp.readFile(targetPath);
            const ext = match[1].toLowerCase();
            res.setHeader('Content-Type', EXT_TO_CONTENT_TYPE[ext] || 'application/octet-stream');
            res.setHeader('Content-Length', String(buffer.length));
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
            return res.status(200).send(buffer);
        } catch (err) {
            if (err && err.code === 'ENOENT') {
                return res.status(404).send('Spotlight image not found');
            }
            console.error('[HomeSpotlight] GET /uploads/spotlight-images error:', err);
            return res.status(500).send('Unable to read spotlight image');
        }
    });

    // ------------------------------------------------------------------
    // 2. Curated Homepage Spotlight Feed (Authenticated, Non-PII, <= 8 slides)
    // ------------------------------------------------------------------
    app.get('/api/home/spotlight', requireAuth, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const todayManila = getTodayManilaDate(getManilaTime);
            const slides = [];
            const pinnedEventIds = new Set();
            const seenImageUrls = new Set();

            // Priority 1: Active Admin-Pinned Spotlights (up to 4)
            const pinnedRows = await dbAll(
                db,
                `SELECT id, title, subtitle, badge, image_url, target_type, target_value, sort_order
                 FROM home_spotlights
                 WHERE is_active = 1
                   AND (starts_at IS NULL OR starts_at = '' OR starts_at <= ?)
                   AND (ends_at IS NULL OR ends_at = '' OR ends_at >= ?)
                 ORDER BY sort_order ASC, id DESC
                 LIMIT ?`,
                [todayManila, todayManila, MAX_PINNED_SLIDES]
            );

            for (const row of pinnedRows) {
                if (slides.length >= MAX_CAROUSEL_SLIDES) break;
                const safeImage = resolveSafeSlideImageUrl(row.image_url || '');
                const validatedTarget = validateSpotlightTarget(row.target_type, row.target_value);
                const targetType = validatedTarget.ok ? validatedTarget.target_type : 'none';
                const targetValue = validatedTarget.ok ? validatedTarget.target_value : '';

                if (targetType === 'event' && isPositiveIntParam(targetValue)) {
                    pinnedEventIds.add(Number(targetValue));
                }
                if (safeImage) {
                    seenImageUrls.add(safeImage);
                }

                slides.push({
                    id: `pinned-${Number(row.id)}`,
                    source: 'pinned',
                    spotlight_id: Number(row.id),
                    title: sanitizeText(row.title || 'Featured', MAX_TITLE_LENGTH),
                    subtitle: sanitizeText(row.subtitle || '', MAX_SUBTITLE_LENGTH),
                    badge: sanitizeText(row.badge || 'Featured', MAX_BADGE_LENGTH) || 'Featured',
                    image_url: safeImage,
                    target_type: targetType,
                    target_value: targetValue,
                    cta_label: computeCtaLabel(targetType)
                });
            }

            // Priority 2: Auto-Curated Upcoming Events (Custom Slideshow Image -> Event Poster Fallback)
            if (slides.length < MAX_CAROUSEL_SLIDES) {
                const upcomingRows = await dbAll(
                    db,
                    `SELECT id, name, event_date, time_start, venue, poster, spotlight_image_url
                     FROM events
                     WHERE event_date >= ?
                       AND (
                           (spotlight_image_url IS NOT NULL AND TRIM(spotlight_image_url) <> '')
                           OR (poster IS NOT NULL AND TRIM(poster) <> '')
                       )
                     ORDER BY event_date ASC, COALESCE(time_start, '') ASC, id ASC
                     LIMIT 20`,
                    [todayManila]
                );

                for (const ev of upcomingRows) {
                    if (slides.length >= MAX_CAROUSEL_SLIDES) break;
                    const eventId = Number(ev.id);
                    if (!Number.isSafeInteger(eventId) || eventId <= 0) continue;
                    if (pinnedEventIds.has(eventId)) continue;

                    const customSpotlightUrl = resolveSafeSlideImageUrl(ev.spotlight_image_url || '');
                    const posterUrl = resolveSafeEventPosterUrl(eventId, ev.poster);
                    const slideImageUrl = customSpotlightUrl || posterUrl;
                    if (!slideImageUrl) continue;
                    if (seenImageUrls.has(slideImageUrl)) continue;
                    seenImageUrls.add(slideImageUrl);

                    slides.push({
                        id: `event-${eventId}`,
                        source: 'upcoming_event',
                        event_id: eventId,
                        title: sanitizeText(ev.name || 'Upcoming Event', MAX_TITLE_LENGTH),
                        subtitle: buildEventSubtitle(ev),
                        badge: 'Upcoming Event',
                        image_url: slideImageUrl,
                        target_type: 'event',
                        target_value: String(eventId),
                        cta_label: 'View Event'
                    });
                }
            }

            // Priority 3: Auto-Curated Recent Event Highlights (max 2 photos per event)
            if (slides.length < MAX_CAROUSEL_SLIDES) {
                let highlightRows = [];
                try {
                    highlightRows = await dbAll(
                        db,
                        `SELECT ep.id AS photo_id, ep.event_id, ep.url, ep.caption,
                                e.name AS event_name, e.event_date, e.time_start, e.venue
                         FROM event_photos ep
                         INNER JOIN events e ON e.id = ep.event_id
                         WHERE ep.url IS NOT NULL AND TRIM(ep.url) <> ''
                         ORDER BY ep.id DESC
                         LIMIT 32`
                    );
                } catch (_err) {
                    highlightRows = [];
                }

                const perEventCounts = new Map();
                for (const row of highlightRows) {
                    if (slides.length >= MAX_CAROUSEL_SLIDES) break;
                    const eventId = Number(row.event_id);
                    const photoId = Number(row.photo_id);
                    if (!Number.isSafeInteger(eventId) || eventId <= 0) continue;

                    const usedCount = perEventCounts.get(eventId) || 0;
                    if (usedCount >= MAX_HIGHLIGHTS_PER_EVENT) continue;

                    const photoUrl = resolveSafeSlideImageUrl(row.url || '');
                    if (!photoUrl) continue;
                    if (seenImageUrls.has(photoUrl)) continue;

                    seenImageUrls.add(photoUrl);
                    perEventCounts.set(eventId, usedCount + 1);

                    slides.push({
                        id: `highlight-${photoId}`,
                        source: 'event_highlight',
                        event_id: eventId,
                        photo_id: photoId,
                        title: sanitizeText(row.event_name || 'Event Highlight', MAX_TITLE_LENGTH),
                        subtitle: buildEventSubtitle(row, row.caption || ''),
                        badge: 'Event Highlight',
                        image_url: photoUrl,
                        target_type: 'event',
                        target_value: String(eventId),
                        cta_label: 'View Event'
                    });
                }
            }

            return res.status(200).json({
                slides,
                canManage: hasSpotlightManagePermission(req.auth),
                total: slides.length
            });
        } catch (err) {
            console.error('[HomeSpotlight] GET /api/home/spotlight error:', err);
            return res.status(500).json({ error: 'Unable to load featured spotlights.' });
        }
    });

    // ------------------------------------------------------------------
    // 3. Admin Management Endpoints (Event-Manage / Admin RBAC)
    // ------------------------------------------------------------------
    app.get('/api/home/spotlights/manage', requireSpotlightManage, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const rows = await dbAll(
                db,
                `SELECT id, title, subtitle, badge, image_url, target_type, target_value,
                        sort_order, is_active, starts_at, ends_at, created_at, updated_at
                 FROM home_spotlights
                 ORDER BY is_active DESC, sort_order ASC, id DESC`
            );

            const eventRows = await dbAll(
                db,
                `SELECT id, name, event_date, venue
                 FROM events
                 ORDER BY event_date DESC, id DESC
                 LIMIT 40`
            );

            return res.status(200).json({
                spotlights: rows.map(serializeSpotlightRow),
                events: (eventRows || []).map(ev => ({
                    id: Number(ev.id),
                    name: sanitizeText(ev.name || 'Event', MAX_TITLE_LENGTH),
                    event_date: sanitizeText(ev.event_date || '', 20),
                    venue: sanitizeText(ev.venue || '', 100)
                }))
            });
        } catch (err) {
            console.error('[HomeSpotlight] GET /api/home/spotlights/manage error:', err);
            return res.status(500).json({ error: 'Unable to load spotlight manager data.' });
        }
    });

    app.post('/api/home/spotlights', requireSpotlightManage, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        let writtenFilePath = null;

        try {
            const body = req.body || {};
            const title = sanitizeText(body.title, MAX_TITLE_LENGTH);
            if (!title) {
                return res.status(400).json({ error: 'Spotlight title is required.' });
            }

            const subtitle = sanitizeText(body.subtitle || '', MAX_SUBTITLE_LENGTH);
            const badge = sanitizeText(body.badge || 'Featured', MAX_BADGE_LENGTH) || 'Featured';

            const targetResult = validateSpotlightTarget(body.target_type, body.target_value);
            if (!targetResult.ok) {
                return res.status(400).json({ error: targetResult.error });
            }

            const startsResult = validateOptionalIsoDate(body.starts_at, 'Start date');
            if (!startsResult.ok) {
                return res.status(400).json({ error: startsResult.error });
            }
            const endsResult = validateOptionalIsoDate(body.ends_at, 'End date');
            if (!endsResult.ok) {
                return res.status(400).json({ error: endsResult.error });
            }
            if (startsResult.value && endsResult.value && endsResult.value < startsResult.value) {
                return res.status(400).json({ error: 'End date cannot be earlier than start date.' });
            }

            if (typeof body.image_url === 'string' && /^data:/i.test(body.image_url.trim())) {
                return res.status(400).json({ error: 'Inline Base64 image URLs are not permitted.' });
            }

            const sortOrder = parseSortOrder(body.sort_order, 0);
            const isActive = parseIsActive(body.is_active, 1);

            let imageUrl = '';
            let filePath = '';
            const rawImageData =
                typeof body.image_data === 'string' && body.image_data.trim()
                    ? body.image_data
                    : (typeof body.dataUrl === 'string' && body.dataUrl.trim() ? body.dataUrl : '');

            if (rawImageData) {
                const decoded = decodeAndValidateSpotlightImage(
                    rawImageData,
                    typeof body.image_filename === 'string' ? body.image_filename : ''
                );
                if (!decoded.ok) {
                    return res.status(400).json({ error: decoded.error });
                }

                await fsp.mkdir(resolvedImagesDir, { recursive: true });
                const safeFilename = `${crypto.randomUUID()}.${decoded.ext}`;
                const targetPath = path.join(resolvedImagesDir, safeFilename);
                await fsp.writeFile(targetPath, decoded.buffer);
                writtenFilePath = targetPath;
                filePath = targetPath;
                imageUrl = `/uploads/spotlight-images/${safeFilename}`;
            }

            const actor = typeof getCanonicalAuditActor === 'function'
                ? getCanonicalAuditActor(req.auth)
                : (req.auth && req.auth.username) || 'leader';
            const now = typeof getManilaTime === 'function'
                ? getManilaTime()
                : new Date().toISOString();

            const insertRes = await dbRun(
                db,
                `INSERT INTO home_spotlights
                    (title, subtitle, badge, image_url, file_path, target_type, target_value,
                     sort_order, is_active, starts_at, ends_at, created_by, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    title,
                    subtitle,
                    badge,
                    imageUrl,
                    filePath,
                    targetResult.target_type,
                    targetResult.target_value,
                    sortOrder,
                    isActive,
                    startsResult.value,
                    endsResult.value,
                    actor,
                    now,
                    now
                ]
            );

            writtenFilePath = null; // committed safely

            const row = await dbGet(
                db,
                `SELECT id, title, subtitle, badge, image_url, target_type, target_value,
                        sort_order, is_active, starts_at, ends_at, created_at, updated_at
                 FROM home_spotlights
                 WHERE id = ?`,
                [insertRes.lastID]
            );

            if (typeof logActivity === 'function') {
                logActivity(actor, 'HOME_SPOTLIGHT_CREATED', `Created spotlight #${insertRes.lastID}: "${title}"`);
            }

            return res.status(201).json({
                spotlight: serializeSpotlightRow(row)
            });
        } catch (err) {
            if (writtenFilePath) {
                await unlinkSpotlightImageFile(writtenFilePath, resolvedImagesDir);
            }
            console.error('[HomeSpotlight] POST /api/home/spotlights error:', err);
            return res.status(500).json({ error: 'Unable to create featured spotlight.' });
        }
    });

    app.put('/api/home/spotlights/:id', requireSpotlightManage, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        if (!isPositiveIntParam(req.params.id)) {
            return res.status(404).json({ error: 'Spotlight not found.' });
        }
        const spotlightId = Number(req.params.id);
        let newlyWrittenPath = null;

        try {
            const existing = await dbGet(
                db,
                `SELECT id, title, subtitle, badge, image_url, file_path, target_type, target_value,
                        sort_order, is_active, starts_at, ends_at
                 FROM home_spotlights
                 WHERE id = ?`,
                [spotlightId]
            );
            if (!existing) {
                return res.status(404).json({ error: 'Spotlight not found.' });
            }

            const body = req.body || {};

            const title = Object.prototype.hasOwnProperty.call(body, 'title')
                ? sanitizeText(body.title, MAX_TITLE_LENGTH)
                : existing.title;
            if (!title) {
                return res.status(400).json({ error: 'Spotlight title is required.' });
            }

            const subtitle = Object.prototype.hasOwnProperty.call(body, 'subtitle')
                ? sanitizeText(body.subtitle || '', MAX_SUBTITLE_LENGTH)
                : (existing.subtitle || '');

            const badge = Object.prototype.hasOwnProperty.call(body, 'badge')
                ? (sanitizeText(body.badge || 'Featured', MAX_BADGE_LENGTH) || 'Featured')
                : (existing.badge || 'Featured');

            const nextTargetType = Object.prototype.hasOwnProperty.call(body, 'target_type')
                ? body.target_type
                : existing.target_type;
            const nextTargetValue = Object.prototype.hasOwnProperty.call(body, 'target_value')
                ? body.target_value
                : existing.target_value;
            const targetResult = validateSpotlightTarget(nextTargetType, nextTargetValue);
            if (!targetResult.ok) {
                return res.status(400).json({ error: targetResult.error });
            }

            const startsResult = Object.prototype.hasOwnProperty.call(body, 'starts_at')
                ? validateOptionalIsoDate(body.starts_at, 'Start date')
                : { ok: true, value: existing.starts_at || '' };
            if (!startsResult.ok) {
                return res.status(400).json({ error: startsResult.error });
            }

            const endsResult = Object.prototype.hasOwnProperty.call(body, 'ends_at')
                ? validateOptionalIsoDate(body.ends_at, 'End date')
                : { ok: true, value: existing.ends_at || '' };
            if (!endsResult.ok) {
                return res.status(400).json({ error: endsResult.error });
            }

            if (startsResult.value && endsResult.value && endsResult.value < startsResult.value) {
                return res.status(400).json({ error: 'End date cannot be earlier than start date.' });
            }

            if (typeof body.image_url === 'string' && /^data:/i.test(body.image_url.trim())) {
                return res.status(400).json({ error: 'Inline Base64 image URLs are not permitted.' });
            }

            const sortOrder = Object.prototype.hasOwnProperty.call(body, 'sort_order')
                ? parseSortOrder(body.sort_order, Number(existing.sort_order || 0))
                : Number(existing.sort_order || 0);
            const isActive = Object.prototype.hasOwnProperty.call(body, 'is_active')
                ? parseIsActive(body.is_active, Number(existing.is_active ? 1 : 0))
                : Number(existing.is_active ? 1 : 0);

            let imageUrl = existing.image_url || '';
            let filePath = existing.file_path || '';
            let oldFileToUnlink = null;

            const rawImageData =
                typeof body.image_data === 'string' && body.image_data.trim()
                    ? body.image_data
                    : (typeof body.dataUrl === 'string' && body.dataUrl.trim() ? body.dataUrl : '');

            if (rawImageData) {
                const decoded = decodeAndValidateSpotlightImage(
                    rawImageData,
                    typeof body.image_filename === 'string' ? body.image_filename : ''
                );
                if (!decoded.ok) {
                    return res.status(400).json({ error: decoded.error });
                }

                await fsp.mkdir(resolvedImagesDir, { recursive: true });
                const safeFilename = `${crypto.randomUUID()}.${decoded.ext}`;
                const targetPath = path.join(resolvedImagesDir, safeFilename);
                await fsp.writeFile(targetPath, decoded.buffer);
                newlyWrittenPath = targetPath;
                if (existing.file_path) {
                    oldFileToUnlink = existing.file_path;
                }
                filePath = targetPath;
                imageUrl = `/uploads/spotlight-images/${safeFilename}`;
            } else if (body.remove_image === true || body.remove_image === '1') {
                if (existing.file_path) {
                    oldFileToUnlink = existing.file_path;
                }
                imageUrl = '';
                filePath = '';
            }

            const now = typeof getManilaTime === 'function'
                ? getManilaTime()
                : new Date().toISOString();

            await dbRun(
                db,
                `UPDATE home_spotlights
                 SET title = ?,
                     subtitle = ?,
                     badge = ?,
                     image_url = ?,
                     file_path = ?,
                     target_type = ?,
                     target_value = ?,
                     sort_order = ?,
                     is_active = ?,
                     starts_at = ?,
                     ends_at = ?,
                     updated_at = ?
                 WHERE id = ?`,
                [
                    title,
                    subtitle,
                    badge,
                    imageUrl,
                    filePath,
                    targetResult.target_type,
                    targetResult.target_value,
                    sortOrder,
                    isActive,
                    startsResult.value,
                    endsResult.value,
                    now,
                    spotlightId
                ]
            );

            newlyWrittenPath = null; // committed safely

            if (oldFileToUnlink && oldFileToUnlink !== filePath) {
                await unlinkSpotlightImageFile(oldFileToUnlink, resolvedImagesDir);
            }

            const updated = await dbGet(
                db,
                `SELECT id, title, subtitle, badge, image_url, target_type, target_value,
                        sort_order, is_active, starts_at, ends_at, created_at, updated_at
                 FROM home_spotlights
                 WHERE id = ?`,
                [spotlightId]
            );

            if (typeof logActivity === 'function') {
                const actor = typeof getCanonicalAuditActor === 'function'
                    ? getCanonicalAuditActor(req.auth)
                    : (req.auth && req.auth.username) || 'leader';
                logActivity(actor, 'HOME_SPOTLIGHT_UPDATED', `Updated spotlight #${spotlightId}: "${title}"`);
            }

            return res.status(200).json({
                spotlight: serializeSpotlightRow(updated)
            });
        } catch (err) {
            if (newlyWrittenPath) {
                await unlinkSpotlightImageFile(newlyWrittenPath, resolvedImagesDir);
            }
            console.error('[HomeSpotlight] PUT /api/home/spotlights/:id error:', err);
            return res.status(500).json({ error: 'Unable to update featured spotlight.' });
        }
    });

    app.delete('/api/home/spotlights/:id', requireSpotlightManage, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        if (!isPositiveIntParam(req.params.id)) {
            return res.status(404).json({ error: 'Spotlight not found.' });
        }
        const spotlightId = Number(req.params.id);

        try {
            const existing = await dbGet(
                db,
                `SELECT id, title, file_path FROM home_spotlights WHERE id = ?`,
                [spotlightId]
            );
            if (!existing) {
                return res.status(404).json({ error: 'Spotlight not found.' });
            }

            await dbRun(db, `DELETE FROM home_spotlights WHERE id = ?`, [spotlightId]);
            if (existing.file_path) {
                await unlinkSpotlightImageFile(existing.file_path, resolvedImagesDir);
            }

            if (typeof logActivity === 'function') {
                const actor = typeof getCanonicalAuditActor === 'function'
                    ? getCanonicalAuditActor(req.auth)
                    : (req.auth && req.auth.username) || 'leader';
                logActivity(actor, 'HOME_SPOTLIGHT_DELETED', `Deleted spotlight #${spotlightId}: "${existing.title}"`);
            }

            return res.status(200).json({
                deleted: true,
                id: spotlightId
            });
        } catch (err) {
            console.error('[HomeSpotlight] DELETE /api/home/spotlights/:id error:', err);
            return res.status(500).json({ error: 'Unable to delete featured spotlight.' });
        }
    });

    // ------------------------------------------------------------------
    // 4. Custom Event Slideshow / Spotlight Thumbnail Upload & Remove (v155)
    //    Saves compressed UUID file to uploads/spotlight-images/ (never Base64 in DB);
    //    falls back cleanly to /api/events/:id/media/poster when unset/removed.
    // ------------------------------------------------------------------
    app.post('/api/events/:id/media/spotlight', requireSpotlightManage, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        if (!isPositiveIntParam(req.params.id)) {
            return res.status(404).json({ error: 'Event not found.' });
        }
        const eventId = Number(req.params.id);
        let writtenFilePath = null;

        try {
            const existing = await dbGet(
                db,
                `SELECT id, name, spotlight_image_url FROM events WHERE id = ?`,
                [eventId]
            );
            if (!existing) {
                return res.status(404).json({ error: 'Event not found.' });
            }

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const rawImageData =
                (typeof body.dataUrl === 'string' && body.dataUrl.trim()) ||
                (typeof body.imageBase64 === 'string' && body.imageBase64.trim()) ||
                (typeof body.image_data === 'string' && body.image_data.trim()) ||
                '';
            if (!rawImageData) {
                return res.status(400).json({ error: 'Image payload is required.' });
            }

            const filename =
                (typeof body.filename === 'string' && body.filename.trim()) ||
                (typeof body.image_filename === 'string' && body.image_filename.trim()) ||
                '';

            const decoded = decodeAndValidateSpotlightImage(rawImageData, filename);
            if (!decoded.ok) {
                return res.status(400).json({ error: decoded.error });
            }

            await fsp.mkdir(resolvedImagesDir, { recursive: true });
            const safeFilename = `${crypto.randomUUID()}.${decoded.ext}`;
            const targetPath = path.join(resolvedImagesDir, safeFilename);
            await fsp.writeFile(targetPath, decoded.buffer);
            writtenFilePath = targetPath;

            const nextUrl = `/uploads/spotlight-images/${safeFilename}`;
            await dbRun(
                db,
                `UPDATE events SET spotlight_image_url = ? WHERE id = ?`,
                [nextUrl, eventId]
            );
            writtenFilePath = null; // committed safely

            if (existing.spotlight_image_url && existing.spotlight_image_url !== nextUrl) {
                await unlinkEventSpotlightImageIfUnreferenced(db, existing.spotlight_image_url, resolvedImagesDir);
            }

            if (typeof logActivity === 'function') {
                const actor = typeof getCanonicalAuditActor === 'function'
                    ? (getCanonicalAuditActor(req) || getCanonicalAuditActor(req.auth) || (req.auth && req.auth.username) || 'leader')
                    : (req.auth && req.auth.username) || 'leader';
                logActivity(actor, 'EVENT_SPOTLIGHT_IMAGE_UPDATED', `Updated slideshow thumbnail for event #${eventId} ("${existing.name || 'Event'}")`);
            }

            return res.status(200).json({
                ok: true,
                event_id: eventId,
                spotlight_image_url: nextUrl
            });
        } catch (err) {
            if (writtenFilePath) {
                await unlinkSpotlightImageFile(writtenFilePath, resolvedImagesDir);
            }
            console.error('[HomeSpotlight] POST /api/events/:id/media/spotlight error:', err);
            return res.status(500).json({ error: 'Unable to save event slideshow thumbnail.' });
        }
    });

    app.delete('/api/events/:id/media/spotlight', requireSpotlightManage, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        if (!isPositiveIntParam(req.params.id)) {
            return res.status(404).json({ error: 'Event not found.' });
        }
        const eventId = Number(req.params.id);

        try {
            const existing = await dbGet(
                db,
                `SELECT id, name, spotlight_image_url FROM events WHERE id = ?`,
                [eventId]
            );
            if (!existing) {
                return res.status(404).json({ error: 'Event not found.' });
            }

            await dbRun(
                db,
                `UPDATE events SET spotlight_image_url = NULL WHERE id = ?`,
                [eventId]
            );

            if (existing.spotlight_image_url) {
                await unlinkEventSpotlightImageIfUnreferenced(db, existing.spotlight_image_url, resolvedImagesDir);
            }

            if (typeof logActivity === 'function') {
                const actor = typeof getCanonicalAuditActor === 'function'
                    ? (getCanonicalAuditActor(req) || getCanonicalAuditActor(req.auth) || (req.auth && req.auth.username) || 'leader')
                    : (req.auth && req.auth.username) || 'leader';
                logActivity(actor, 'EVENT_SPOTLIGHT_IMAGE_REMOVED', `Removed custom slideshow thumbnail for event #${eventId} ("${existing.name || 'Event'}")`);
            }

            return res.status(200).json({
                ok: true,
                event_id: eventId,
                spotlight_image_url: null
            });
        } catch (err) {
            console.error('[HomeSpotlight] DELETE /api/events/:id/media/spotlight error:', err);
            return res.status(500).json({ error: 'Unable to remove event slideshow thumbnail.' });
        }
    });
}

module.exports = {
    MAX_CAROUSEL_SLIDES,
    MAX_PINNED_SLIDES,
    MAX_HIGHLIGHTS_PER_EVENT,
    MAX_SPOTLIGHT_IMAGE_BYTES,
    ALLOWED_PORTAL_TABS,
    verifyStrictImageMagicBytes,
    validateSpotlightTarget,
    decodeAndValidateSpotlightImage,
    initHomeSpotlightSchema,
    mountHomeSpotlightRoutes,
    unlinkSpotlightImageFile,
    unlinkEventSpotlightImageIfUnreferenced
};
