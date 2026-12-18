'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');

const MAX_EVENT_PHOTOS = 5;
const MAX_EVENT_PHOTO_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB (1,572,864 bytes)
const MAX_MULTIPART_OVERHEAD_BYTES = 256 * 1024;
const MAX_CAPTION_LENGTH = 200;

const ALLOWED_PHOTO_MIMES = new Map([
    ['image/jpeg', 'jpg'],
    ['image/jpg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp']
]);

const ALLOWED_PHOTO_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

const EXT_TO_CONTENT_TYPE = Object.freeze({
    jpg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp'
});

const SAFE_UUID_PHOTO_FILENAME_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

const SEEDED_EVENT_TEMPLATES = Object.freeze([
    {
        name: 'Saturday GiG',
        title_pattern: 'Saturday GiG',
        venue: 'FOG Ministry Center',
        time_start: '16:00',
        description: 'Weekly Saturday Youth Gathering for worship, Word, and fellowship.',
        poster_url: '',
        category: 'Fellowship'
    },
    {
        name: "Torchbearer's Time",
        title_pattern: "Torchbearer's Time",
        venue: 'FOG Ministry Center',
        time_start: '14:00',
        description: 'Dedicated formation and discipleship session for FOG Torchbearers.',
        poster_url: '',
        category: 'Formation'
    },
    {
        name: 'Jam Outs',
        title_pattern: 'Jam Outs',
        venue: 'FOG Ministry Center',
        time_start: '15:00',
        description: 'Open worship jam, music fellowship, and creative collaboration.',
        poster_url: '',
        category: 'Worship & Music'
    },
    {
        name: 'Rehearsal & Soundcheck',
        title_pattern: 'Rehearsal & Soundcheck',
        venue: 'FOG Ministry Center',
        time_start: '13:00',
        description: 'Worship team rehearsal, soundcheck, and technical run-through.',
        poster_url: '',
        category: 'Preparation'
    },
    {
        name: 'Event Setup & Dry Run',
        title_pattern: 'Event Setup & Dry Run',
        venue: 'FOG Ministry Center',
        time_start: '10:00',
        description: 'Venue preparation, logistics check, and program dry run.',
        poster_url: '',
        category: 'Operations'
    }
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
    return /^[1-9]\d*$/.test(String(value || ''));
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
    return ALLOWED_PHOTO_EXTENSIONS.has(ext);
}

function sanitizeTemplatePosterUrl(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed) return '';
    if (trimmed.length > 500) return '';
    if (/^\/(?:api\/events\/\d+\/media\/poster|uploads\/[A-Za-z0-9._\-/]+|img\/[A-Za-z0-9._\-/]+|runtime-media\/[A-Za-z0-9._\-/]+)$/.test(trimmed)) {
        return trimmed;
    }
    if (/^https?:\/\/[^\s<>"']+$/i.test(trimmed)) {
        return trimmed;
    }
    return '';
}

function sanitizeText(value, maxLen) {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, maxLen);
}

function parseMultipartForm(rawBuffer, boundary) {
    const boundaryBuf = Buffer.from(`--${boundary}`);
    let cursor = rawBuffer.indexOf(boundaryBuf);
    if (cursor === -1) return { file: null, fields: {} };

    let file = null;
    const fields = {};

    while (cursor !== -1) {
        const partStart = cursor + boundaryBuf.length;
        if (rawBuffer[partStart] === 0x2D && rawBuffer[partStart + 1] === 0x2D) break;

        const headerStart =
            rawBuffer[partStart] === 0x0D && rawBuffer[partStart + 1] === 0x0A
                ? partStart + 2
                : partStart;
        const headerEnd = rawBuffer.indexOf(Buffer.from('\r\n\r\n'), headerStart);
        if (headerEnd === -1) break;
        const nextBoundary = rawBuffer.indexOf(boundaryBuf, headerEnd + 4);
        if (nextBoundary === -1) break;

        const headerText = rawBuffer.slice(headerStart, headerEnd).toString('utf8');
        let bodyEnd = nextBoundary;
        if (bodyEnd >= 2 && rawBuffer[bodyEnd - 2] === 0x0D && rawBuffer[bodyEnd - 1] === 0x0A) {
            bodyEnd -= 2;
        }

        const nameMatch = /name="([^"]*)"/i.exec(headerText);
        const filenameMatch = /filename="([^"]*)"/i.exec(headerText);
        const partBody = rawBuffer.slice(headerEnd + 4, bodyEnd);

        if (filenameMatch) {
            const contentTypeMatch = /content-type:\s*([^\r\n;]+)/i.exec(headerText);
            if (!file) {
                file = {
                    fieldName: nameMatch ? nameMatch[1] : 'photo',
                    filename: filenameMatch[1] || '',
                    mime: contentTypeMatch ? contentTypeMatch[1].trim().toLowerCase() : '',
                    buffer: partBody
                };
            }
        } else if (nameMatch) {
            fields[nameMatch[1]] = partBody.toString('utf8');
        }

        cursor = nextBoundary;
    }

    return { file, fields };
}

function readRawRequestBody(req, maxBytes) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let total = 0;
        let tooLarge = false;

        req.on('data', (chunk) => {
            if (tooLarge) return;
            total += chunk.length;
            if (total > maxBytes) {
                tooLarge = true;
                const err = new Error('Photo exceeds the 1.5 MB upload limit.');
                err.statusCode = 400;
                reject(err);
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            if (!tooLarge) resolve(Buffer.concat(chunks));
        });
        req.on('error', (err) => {
            if (!tooLarge) reject(err);
        });
    });
}

function resolveContainedPhotoPath(filePath, eventPhotosDir) {
    if (!filePath || typeof filePath !== 'string') return null;
    const baseName = path.basename(filePath);
    if (!SAFE_UUID_PHOTO_FILENAME_RE.test(baseName)) return null;
    const resolvedDir = path.resolve(eventPhotosDir);
    const resolvedFile = path.resolve(resolvedDir, baseName);
    if (!resolvedFile.startsWith(resolvedDir + path.sep)) return null;
    return resolvedFile;
}

async function unlinkEventPhotoFiles(filePaths, eventPhotosDir) {
    if (!Array.isArray(filePaths) || filePaths.length === 0) return 0;
    let removed = 0;
    for (const rawPath of filePaths) {
        const target = resolveContainedPhotoPath(rawPath, eventPhotosDir);
        if (!target) continue;
        try {
            await fsp.unlink(target);
            removed += 1;
        } catch (err) {
            if (err && err.code !== 'ENOENT') {
                console.error('[EventMedia] Failed to unlink photo file:', err.message);
            }
        }
    }
    return removed;
}

async function collectEventPhotoPaths(db, eventId) {
    if (!isPositiveIntParam(eventId)) return [];
    try {
        const rows = await dbAll(
            db,
            `SELECT file_path FROM event_photos WHERE event_id = ?`,
            [Number(eventId)]
        );
        return rows.map(r => r.file_path).filter(Boolean);
    } catch (_err) {
        return [];
    }
}

async function initEventMediaAndTemplatesSchema(db, options = {}) {
    const getManilaTime = typeof options.getManilaTime === 'function'
        ? options.getManilaTime
        : () => new Date().toISOString();

    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS event_photos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            file_path TEXT NOT NULL,
            url TEXT NOT NULL,
            caption TEXT DEFAULT '',
            mime_type TEXT NOT NULL,
            size_bytes INTEGER NOT NULL,
            sort_order INTEGER DEFAULT 0,
            uploaded_by TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_event_photos_event_sort
         ON event_photos (event_id, sort_order)`
    );

    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS event_templates (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            title_pattern TEXT NOT NULL,
            venue TEXT DEFAULT '',
            time_start TEXT DEFAULT '',
            description TEXT DEFAULT '',
            poster_url TEXT DEFAULT '',
            category TEXT DEFAULT 'Recurring',
            is_seeded INTEGER DEFAULT 0,
            created_by TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`
    );

    const seededCountRow = await dbGet(
        db,
        `SELECT COUNT(*) AS count FROM event_templates WHERE is_seeded = 1`
    );
    const seededCount = seededCountRow ? Number(seededCountRow.count) : 0;

    if (seededCount === 0) {
        const createdAt = getManilaTime();
        for (const tpl of SEEDED_EVENT_TEMPLATES) {
            await dbRun(
                db,
                `INSERT OR IGNORE INTO event_templates
                    (name, title_pattern, venue, time_start, description, poster_url, category, is_seeded, created_by, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'system', ?)`,
                [
                    tpl.name,
                    tpl.title_pattern,
                    tpl.venue,
                    tpl.time_start,
                    tpl.description,
                    tpl.poster_url,
                    tpl.category,
                    createdAt
                ]
            );
        }
    }
}

function serializePhotoRow(row) {
    if (!row) return null;
    return {
        id: Number(row.id),
        event_id: Number(row.event_id),
        url: row.url,
        caption: row.caption || '',
        mime_type: row.mime_type,
        size_bytes: Number(row.size_bytes || 0),
        sort_order: Number(row.sort_order || 0),
        uploaded_by: row.uploaded_by || '',
        created_at: row.created_at || ''
    };
}

function serializeTemplateRow(row) {
    if (!row) return null;
    return {
        id: Number(row.id),
        name: row.name,
        title_pattern: row.title_pattern,
        venue: row.venue || '',
        default_site_id: row.default_site_id == null ? null : Number(row.default_site_id),
        default_site_other: row.default_site_other || '',
        default_site_name: row.default_site_name || '',
        default_site_area: row.default_site_area || '',
        time_start: row.time_start || '',
        description: row.description || '',
        poster_url: row.poster_url || '',
        category: row.category || 'Recurring',
        is_seeded: Boolean(row.is_seeded),
        created_by: row.created_by || '',
        created_at: row.created_at || ''
    };
}

function loadSitesSchemaHelpers() {
    const schemaPath = path.join(__dirname, '..', 'lib', 'sites-schema.js');
    if (!fs.existsSync(schemaPath)) return null;
    return require(schemaPath);
}

function mountEventMediaAndTemplatesRoutes(app, deps) {
    const {
        db,
        requireAuth,
        authorizeRequest,
        authorizationHasPermission,
        isStrongAdmin,
        getCanonicalAuditActor,
        getManilaTime,
        logActivity,
        eventPhotosDir
    } = deps;

    const resolvedPhotosDir = path.resolve(
        eventPhotosDir || path.join(__dirname, '..', 'uploads', 'event-photos')
    );

    const hasEventManagePermission = (auth) => {
        if (!auth) return false;
        if (typeof isStrongAdmin === 'function' && isStrongAdmin(auth)) return true;
        return Boolean(
            authorizationHasPermission(auth, 'access_events') &&
            (authorizationHasPermission(auth, 'add_entries') ||
                authorizationHasPermission(auth, 'edit_entries'))
        );
    };

    const requireEventManage = (req, res, next) =>
        authorizeRequest(req, res, next, hasEventManagePermission);

    // ------------------------------------------------------------------
    // 1. Static / Dedicated Immutable Photo Serving Route
    // ------------------------------------------------------------------
    app.get('/uploads/event-photos/:filename', async (req, res) => {
        const filename = String(req.params.filename || '');
        const match = SAFE_UUID_PHOTO_FILENAME_RE.exec(filename);
        if (!match) {
            return res.status(404).send('Photo not found');
        }
        const targetPath = resolveContainedPhotoPath(filename, resolvedPhotosDir);
        if (!targetPath) {
            return res.status(404).send('Photo not found');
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
                return res.status(404).send('Photo not found');
            }
            console.error('[EventMedia] GET /uploads/event-photos error:', err);
            return res.status(500).send('Unable to read photo');
        }
    });

    // ------------------------------------------------------------------
    // 2. Event Gallery Photos API (Lazy loaded, max 5 photos per event)
    // ------------------------------------------------------------------
    app.get('/api/events/:id/photos', requireAuth, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        if (!isPositiveIntParam(req.params.id)) {
            return res.status(404).json({ error: 'Event not found.' });
        }
        const eventId = Number(req.params.id);
        try {
            const eventRow = await dbGet(db, `SELECT id FROM events WHERE id = ?`, [eventId]);
            if (!eventRow) {
                return res.status(404).json({ error: 'Event not found.' });
            }
            const rows = await dbAll(
                db,
                `SELECT id, event_id, url, caption, mime_type, size_bytes, sort_order, uploaded_by, created_at
                 FROM event_photos
                 WHERE event_id = ?
                 ORDER BY sort_order ASC, id ASC
                 LIMIT ?`,
                [eventId, MAX_EVENT_PHOTOS]
            );
            const photos = rows.map(serializePhotoRow);
            return res.status(200).json({
                photos,
                count: photos.length,
                max: MAX_EVENT_PHOTOS
            });
        } catch (err) {
            console.error('[EventMedia] GET /api/events/:id/photos error:', err);
            return res.status(500).json({ error: 'Unable to load event photos.' });
        }
    });

    app.post('/api/events/:id/photos', requireEventManage, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        if (!isPositiveIntParam(req.params.id)) {
            return res.status(404).json({ error: 'Event not found.' });
        }
        const eventId = Number(req.params.id);

        try {
            const eventRow = await dbGet(db, `SELECT id, name FROM events WHERE id = ?`, [eventId]);
            if (!eventRow) {
                return res.status(404).json({ error: 'Event not found.' });
            }

            const existingRow = await dbGet(
                db,
                `SELECT COUNT(*) AS cnt, COALESCE(MAX(sort_order), -1) AS max_sort
                 FROM event_photos
                 WHERE event_id = ?`,
                [eventId]
            );
            const currentCount = existingRow ? Number(existingRow.cnt) : 0;
            if (currentCount >= MAX_EVENT_PHOTOS) {
                return res.status(400).json({
                    error: `Maximum of ${MAX_EVENT_PHOTOS} photos per event reached.`,
                    count: currentCount,
                    max: MAX_EVENT_PHOTOS
                });
            }

            const contentType = String(req.headers['content-type'] || '').toLowerCase();
            let mime = '';
            let filename = '';
            let caption = '';
            let buffer = null;

            if (contentType.startsWith('multipart/form-data')) {
                const boundaryMatch = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(
                    req.headers['content-type'] || ''
                );
                const boundary = boundaryMatch ? (boundaryMatch[1] || boundaryMatch[2]) : '';
                if (!boundary) {
                    return res.status(400).json({ error: 'Invalid multipart upload boundary.' });
                }
                const rawBody = await readRawRequestBody(
                    req,
                    MAX_EVENT_PHOTO_BYTES + MAX_MULTIPART_OVERHEAD_BYTES
                );
                const parsed = parseMultipartForm(rawBody, boundary);
                if (!parsed.file || !parsed.file.buffer || parsed.file.buffer.length === 0) {
                    return res.status(400).json({ error: 'Photo file is required.' });
                }
                mime = normalizeMime(parsed.file.mime);
                filename = parsed.file.filename || '';
                caption = sanitizeText(parsed.fields.caption || '', MAX_CAPTION_LENGTH);
                buffer = parsed.file.buffer;
            } else {
                const body = req.body || {};
                filename = typeof body.filename === 'string' ? body.filename : '';
                caption = sanitizeText(body.caption || '', MAX_CAPTION_LENGTH);
                const dataUrl =
                    typeof body.dataUrl === 'string'
                        ? body.dataUrl
                        : typeof body.image === 'string'
                            ? body.image
                            : '';
                const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
                if (!match) {
                    return res.status(400).json({
                        error: 'Invalid image payload. Only JPEG, PNG, and WebP photos are allowed.'
                    });
                }
                mime = normalizeMime(match[1]);
                buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
            }

            if (filename && !validateFilenameExtension(filename)) {
                return res.status(400).json({
                    error: 'Unsupported file type. Only JPEG, PNG, and WebP photos are allowed.'
                });
            }

            const ext = ALLOWED_PHOTO_MIMES.get(mime);
            if (!ext) {
                return res.status(400).json({
                    error: 'Unsupported image MIME type. Only JPEG, PNG, and WebP photos are allowed.'
                });
            }

            if (!buffer || buffer.length === 0) {
                return res.status(400).json({ error: 'Photo file is empty.' });
            }

            if (buffer.length > MAX_EVENT_PHOTO_BYTES) {
                return res.status(400).json({
                    error: 'Photo exceeds the 1.5 MB size limit after compression.'
                });
            }

            if (!verifyStrictImageMagicBytes(buffer, mime)) {
                return res.status(400).json({
                    error: 'File contents failed magic-byte validation. Only valid JPEG, PNG, or WebP images are allowed.'
                });
            }

            // Re-check max 5 right before writing to prevent concurrent overshoot
            const recheckRow = await dbGet(
                db,
                `SELECT COUNT(*) AS cnt, COALESCE(MAX(sort_order), -1) AS max_sort
                 FROM event_photos
                 WHERE event_id = ?`,
                [eventId]
            );
            const latestCount = recheckRow ? Number(recheckRow.cnt) : 0;
            if (latestCount >= MAX_EVENT_PHOTOS) {
                return res.status(400).json({
                    error: `Maximum of ${MAX_EVENT_PHOTOS} photos per event reached.`,
                    count: latestCount,
                    max: MAX_EVENT_PHOTOS
                });
            }

            await fsp.mkdir(resolvedPhotosDir, { recursive: true });
            const safeFilename = `${crypto.randomUUID()}.${ext}`;
            const targetPath = path.join(resolvedPhotosDir, safeFilename);
            await fsp.writeFile(targetPath, buffer);

            const publicUrl = `/uploads/event-photos/${safeFilename}`;
            const nextSort = (recheckRow ? Number(recheckRow.max_sort) : -1) + 1;
            const uploadedBy = typeof getCanonicalAuditActor === 'function'
                ? getCanonicalAuditActor(req.auth)
                : (req.auth && req.auth.username) || 'leader';
            const createdAt = typeof getManilaTime === 'function'
                ? getManilaTime()
                : new Date().toISOString();

            let insertedId = null;
            try {
                const insertRes = await dbRun(
                    db,
                    `INSERT INTO event_photos
                        (event_id, file_path, url, caption, mime_type, size_bytes, sort_order, uploaded_by, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        eventId,
                        targetPath,
                        publicUrl,
                        caption,
                        mime,
                        buffer.length,
                        nextSort,
                        uploadedBy,
                        createdAt
                    ]
                );
                insertedId = insertRes.lastID;
            } catch (dbErr) {
                await unlinkEventPhotoFiles([targetPath], resolvedPhotosDir);
                throw dbErr;
            }

            const photoRow = await dbGet(
                db,
                `SELECT id, event_id, url, caption, mime_type, size_bytes, sort_order, uploaded_by, created_at
                 FROM event_photos
                 WHERE id = ?`,
                [insertedId]
            );

            if (typeof logActivity === 'function') {
                logActivity(
                    uploadedBy,
                    'EVENT_PHOTO_UPLOADED',
                    `Uploaded photo ${safeFilename} (${buffer.length} bytes) for event #${eventId}`
                );
            }

            return res.status(201).json({
                photo: serializePhotoRow(photoRow),
                count: latestCount + 1,
                max: MAX_EVENT_PHOTOS
            });
        } catch (err) {
            if (err && err.statusCode === 400) {
                return res.status(400).json({ error: err.message });
            }
            console.error('[EventMedia] POST /api/events/:id/photos error:', err);
            return res.status(500).json({ error: 'Unable to upload event photo.' });
        }
    });

    app.delete('/api/events/:id/photos/:photoId', requireEventManage, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        if (!isPositiveIntParam(req.params.id) || !isPositiveIntParam(req.params.photoId)) {
            return res.status(404).json({ error: 'Photo not found.' });
        }
        const eventId = Number(req.params.id);
        const photoId = Number(req.params.photoId);

        try {
            const existing = await dbGet(
                db,
                `SELECT id, file_path, url FROM event_photos WHERE id = ? AND event_id = ?`,
                [photoId, eventId]
            );
            if (!existing) {
                return res.status(404).json({ error: 'Photo not found.' });
            }

            await dbRun(db, `DELETE FROM event_photos WHERE id = ? AND event_id = ?`, [photoId, eventId]);
            await unlinkEventPhotoFiles([existing.file_path], resolvedPhotosDir);

            const countRow = await dbGet(
                db,
                `SELECT COUNT(*) AS cnt FROM event_photos WHERE event_id = ?`,
                [eventId]
            );
            const remaining = countRow ? Number(countRow.cnt) : 0;

            if (typeof logActivity === 'function') {
                const actor = typeof getCanonicalAuditActor === 'function'
                    ? getCanonicalAuditActor(req.auth)
                    : (req.auth && req.auth.username) || 'leader';
                logActivity(
                    actor,
                    'EVENT_PHOTO_DELETED',
                    `Deleted photo #${photoId} from event #${eventId}`
                );
            }

            return res.status(200).json({
                deleted: true,
                id: photoId,
                count: remaining,
                max: MAX_EVENT_PHOTOS
            });
        } catch (err) {
            console.error('[EventMedia] DELETE /api/events/:id/photos/:photoId error:', err);
            return res.status(500).json({ error: 'Unable to delete event photo.' });
        }
    });

    // ------------------------------------------------------------------
    // 3. Event Templates API (Pre-seeded + Custom Reusable Templates)
    // ------------------------------------------------------------------
    const TEMPLATE_SELECT_SQL = `
        SELECT t.id, t.name, t.title_pattern, t.venue,
               t.default_site_id, t.default_site_other,
               s.name AS default_site_name, s.area AS default_site_area,
               t.time_start, t.description, t.poster_url, t.category,
               t.is_seeded, t.created_by, t.created_at
        FROM event_templates t
        LEFT JOIN sites s ON s.id = t.default_site_id
    `;

    app.get('/api/event-templates', requireAuth, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const rows = await dbAll(
                db,
                `${TEMPLATE_SELECT_SQL}
                 ORDER BY t.is_seeded DESC, t.name ASC`
            );
            return res.status(200).json({
                templates: rows.map(serializeTemplateRow)
            });
        } catch (err) {
            console.error('[EventTemplates] GET /api/event-templates error:', err);
            return res.status(500).json({ error: 'Unable to load event templates.' });
        }
    });

    app.post('/api/event-templates', requireEventManage, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const body = req.body || {};
            const name = sanitizeText(body.name, 120);
            const titlePattern = sanitizeText(body.title_pattern || body.name, 160);
            const rawVenue = sanitizeText(body.venue || '', 200);
            const timeStart = sanitizeText(body.time_start || '', 20);
            const description = sanitizeText(body.description || '', 1000);
            const posterUrl = sanitizeTemplatePosterUrl(body.poster_url || '');
            const category = sanitizeText(body.category || 'Recurring', 60) || 'Recurring';

            if (!name) {
                return res.status(400).json({ error: 'Template name is required.' });
            }
            if (!titlePattern) {
                return res.status(400).json({ error: 'Template title pattern is required.' });
            }

            let defaultSiteId = null;
            let defaultSiteOther = null;
            let venue = rawVenue;
            const sitesHelpers = loadSitesSchemaHelpers();
            if (sitesHelpers && typeof sitesHelpers.resolveSiteAndVenue === 'function') {
                const resolved = await sitesHelpers.resolveSiteAndVenue(db, {
                    site_id: body.default_site_id !== undefined ? body.default_site_id : body.site_id,
                    site_other: body.default_site_other !== undefined ? body.default_site_other : body.site_other,
                    venue: rawVenue
                });
                if (!resolved.ok) {
                    return res.status(400).json({ error: resolved.error });
                }
                defaultSiteId = resolved.site_id;
                defaultSiteOther = resolved.site_other;
                venue = resolved.venue;
            }

            const createdBy = typeof getCanonicalAuditActor === 'function'
                ? (getCanonicalAuditActor(req) || (req.auth && req.auth.username) || 'leader')
                : (req.auth && req.auth.username) || 'leader';
            const createdAt = typeof getManilaTime === 'function'
                ? getManilaTime()
                : new Date().toISOString();

            const insertRes = await dbRun(
                db,
                `INSERT INTO event_templates
                    (name, title_pattern, venue, default_site_id, default_site_other, time_start, description, poster_url, category, is_seeded, created_by, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
                [name, titlePattern, venue, defaultSiteId, defaultSiteOther, timeStart, description, posterUrl, category, createdBy, createdAt]
            );

            const row = await dbGet(
                db,
                `${TEMPLATE_SELECT_SQL}
                 WHERE t.id = ?`,
                [insertRes.lastID]
            );

            if (typeof logActivity === 'function') {
                logActivity(createdBy, 'EVENT_TEMPLATE_CREATED', `Created event template "${name}"`);
            }

            return res.status(201).json({
                template: serializeTemplateRow(row)
            });
        } catch (err) {
            if (err && /UNIQUE constraint failed/i.test(String(err.message || ''))) {
                return res.status(409).json({ error: 'An event template with that name already exists.' });
            }
            console.error('[EventTemplates] POST /api/event-templates error:', err);
            return res.status(500).json({ error: 'Unable to save event template.' });
        }
    });

    app.put('/api/event-templates/:id', requireEventManage, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        if (!isPositiveIntParam(req.params.id)) {
            return res.status(404).json({ error: 'Event template not found.' });
        }
        const templateId = Number(req.params.id);

        try {
            const existing = await dbGet(
                db,
                `${TEMPLATE_SELECT_SQL} WHERE t.id = ?`,
                [templateId]
            );
            if (!existing) {
                return res.status(404).json({ error: 'Event template not found.' });
            }

            const body = req.body || {};
            const name = Object.prototype.hasOwnProperty.call(body, 'name')
                ? sanitizeText(body.name, 120)
                : existing.name;
            const titlePattern = Object.prototype.hasOwnProperty.call(body, 'title_pattern')
                ? sanitizeText(body.title_pattern, 160)
                : existing.title_pattern;
            const timeStart = Object.prototype.hasOwnProperty.call(body, 'time_start')
                ? sanitizeText(body.time_start || '', 20)
                : (existing.time_start || '');
            const description = Object.prototype.hasOwnProperty.call(body, 'description')
                ? sanitizeText(body.description || '', 1000)
                : (existing.description || '');
            const posterUrl = Object.prototype.hasOwnProperty.call(body, 'poster_url')
                ? sanitizeTemplatePosterUrl(body.poster_url || '')
                : (existing.poster_url || '');
            const category = Object.prototype.hasOwnProperty.call(body, 'category')
                ? (sanitizeText(body.category || 'Recurring', 60) || 'Recurring')
                : (existing.category || 'Recurring');

            if (!name) {
                return res.status(400).json({ error: 'Template name is required.' });
            }
            if (!titlePattern) {
                return res.status(400).json({ error: 'Template title pattern is required.' });
            }

            let defaultSiteId = existing.default_site_id == null ? null : Number(existing.default_site_id);
            let defaultSiteOther = existing.default_site_other || null;
            let venue = Object.prototype.hasOwnProperty.call(body, 'venue')
                ? sanitizeText(body.venue || '', 200)
                : (existing.venue || '');

            const hasSiteChange =
                Object.prototype.hasOwnProperty.call(body, 'default_site_id') ||
                Object.prototype.hasOwnProperty.call(body, 'default_site_other') ||
                Object.prototype.hasOwnProperty.call(body, 'site_id') ||
                Object.prototype.hasOwnProperty.call(body, 'site_other');

            const sitesHelpers = loadSitesSchemaHelpers();
            if (hasSiteChange && sitesHelpers && typeof sitesHelpers.resolveSiteAndVenue === 'function') {
                const resolved = await sitesHelpers.resolveSiteAndVenue(db, {
                    site_id: body.default_site_id !== undefined ? body.default_site_id : body.site_id,
                    site_other: body.default_site_other !== undefined ? body.default_site_other : body.site_other,
                    venue
                });
                if (!resolved.ok) {
                    return res.status(400).json({ error: resolved.error });
                }
                defaultSiteId = resolved.site_id;
                defaultSiteOther = resolved.site_other;
                venue = resolved.venue;
            }

            await dbRun(
                db,
                `UPDATE event_templates
                 SET name = ?, title_pattern = ?, venue = ?, default_site_id = ?, default_site_other = ?,
                     time_start = ?, description = ?, poster_url = ?, category = ?
                 WHERE id = ?`,
                [name, titlePattern, venue, defaultSiteId, defaultSiteOther, timeStart, description, posterUrl, category, templateId]
            );

            const updated = await dbGet(
                db,
                `${TEMPLATE_SELECT_SQL} WHERE t.id = ?`,
                [templateId]
            );

            if (typeof logActivity === 'function') {
                const actor = typeof getCanonicalAuditActor === 'function'
                    ? (getCanonicalAuditActor(req) || (req.auth && req.auth.username) || 'leader')
                    : (req.auth && req.auth.username) || 'leader';
                logActivity(actor, 'EVENT_TEMPLATE_UPDATED', `Updated event template "${name}" (#${templateId})`);
            }

            return res.status(200).json({
                template: serializeTemplateRow(updated)
            });
        } catch (err) {
            if (err && /UNIQUE constraint failed/i.test(String(err.message || ''))) {
                return res.status(409).json({ error: 'An event template with that name already exists.' });
            }
            console.error('[EventTemplates] PUT /api/event-templates/:id error:', err);
            return res.status(500).json({ error: 'Unable to update event template.' });
        }
    });

    app.delete('/api/event-templates/:id', requireEventManage, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        if (!isPositiveIntParam(req.params.id)) {
            return res.status(404).json({ error: 'Event template not found.' });
        }
        const templateId = Number(req.params.id);

        try {
            const existing = await dbGet(
                db,
                `SELECT id, name FROM event_templates WHERE id = ?`,
                [templateId]
            );
            if (!existing) {
                return res.status(404).json({ error: 'Event template not found.' });
            }

            await dbRun(db, `DELETE FROM event_templates WHERE id = ?`, [templateId]);

            if (typeof logActivity === 'function') {
                const actor = typeof getCanonicalAuditActor === 'function'
                    ? (getCanonicalAuditActor(req) || (req.auth && req.auth.username) || 'leader')
                    : (req.auth && req.auth.username) || 'leader';
                logActivity(actor, 'EVENT_TEMPLATE_DELETED', `Deleted event template "${existing.name}" (#${templateId})`);
            }

            return res.status(200).json({
                deleted: true,
                id: templateId
            });
        } catch (err) {
            console.error('[EventTemplates] DELETE /api/event-templates/:id error:', err);
            return res.status(500).json({ error: 'Unable to delete event template.' });
        }
    });

    // ------------------------------------------------------------------
    // 4. Event Duplicate API (preserves/overrides site_id, site_other, venue)
    // ------------------------------------------------------------------
    app.post('/api/events/:id/duplicate', requireEventManage, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        if (!isPositiveIntParam(req.params.id)) {
            return res.status(404).json({ error: 'Event not found.' });
        }
        const sourceEventId = Number(req.params.id);

        try {
            const source = await dbGet(
                db,
                `SELECT id, name, event_date, time_start, venue, site_id, site_other,
                        poster, spotlight_image_url, photos_url, materials_url, event_points,
                        additional_info, prereg_info, prereg_title
                 FROM events WHERE id = ?`,
                [sourceEventId]
            );
            if (!source) {
                return res.status(404).json({ error: 'Event not found.' });
            }

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const name = sanitizeText(body.name !== undefined ? body.name : source.name, 200) || source.name;
            const eventDate = sanitizeText(
                body.event_date !== undefined ? body.event_date : (source.event_date || ''),
                40
            );
            const timeStart = sanitizeText(
                body.time_start !== undefined ? body.time_start : (source.time_start || ''),
                20
            );
            const additionalInfo = body.additional_info !== undefined
                ? sanitizeText(body.additional_info || '', 2000)
                : (body.description !== undefined ? sanitizeText(body.description || '', 2000) : source.additional_info);
            const eventPoints = body.event_points !== undefined && body.event_points !== null && body.event_points !== ''
                ? Number(body.event_points)
                : (source.event_points == null ? 10 : Number(source.event_points));

            const hasSiteOverride =
                Object.prototype.hasOwnProperty.call(body, 'site_id') ||
                Object.prototype.hasOwnProperty.call(body, 'site_other') ||
                Object.prototype.hasOwnProperty.call(body, 'venue');

            let siteId = source.site_id == null ? null : Number(source.site_id);
            let siteOther = source.site_other || null;
            let venue = source.venue || '';

            const sitesHelpers = loadSitesSchemaHelpers();
            if (sitesHelpers && typeof sitesHelpers.resolveSiteAndVenue === 'function') {
                const resolved = await sitesHelpers.resolveSiteAndVenue(db, hasSiteOverride
                    ? { site_id: body.site_id, site_other: body.site_other, venue: body.venue }
                    : { site_id: source.site_id, site_other: source.site_other, venue: source.venue }
                );
                if (!resolved.ok) {
                    return res.status(400).json({ error: resolved.error });
                }
                siteId = resolved.site_id;
                siteOther = resolved.site_other;
                venue = resolved.venue;
            }

            const createdAt = typeof getManilaTime === 'function'
                ? getManilaTime()
                : new Date().toISOString();

            const insertRes = await dbRun(
                db,
                `INSERT INTO events
                    (name, event_date, time_start, venue, site_id, site_other, poster, spotlight_image_url, photos_url, materials_url, event_points, additional_info, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name,
                    eventDate,
                    timeStart,
                    venue,
                    siteId,
                    siteOther,
                    source.poster || null,
                    source.spotlight_image_url || null,
                    body.photos_url !== undefined ? body.photos_url : (source.photos_url || null),
                    body.materials_url !== undefined ? body.materials_url : (source.materials_url || null),
                    Number.isFinite(eventPoints) ? eventPoints : 10,
                    additionalInfo || null,
                    createdAt
                ]
            );

            const created = await dbGet(
                db,
                `SELECT e.id, e.name, e.event_date, e.time_start, e.venue,
                        e.site_id, e.site_other,
                        s.name AS site_name, s.category AS site_category, s.area AS site_area,
                        e.spotlight_image_url, e.photos_url, e.materials_url, e.event_points, e.additional_info
                 FROM events e
                 LEFT JOIN sites s ON s.id = e.site_id
                 WHERE e.id = ?`,
                [insertRes.lastID]
            );

            if (typeof logActivity === 'function') {
                const actor = typeof getCanonicalAuditActor === 'function'
                    ? (getCanonicalAuditActor(req) || (req.auth && req.auth.username) || 'leader')
                    : (req.auth && req.auth.username) || 'leader';
                logActivity(actor, 'EVENT_DUPLICATED', `Duplicated event #${sourceEventId} into #${insertRes.lastID}`);
            }

            return res.status(201).json({
                id: insertRes.lastID,
                event: created
            });
        } catch (err) {
            console.error('[EventTemplates] POST /api/events/:id/duplicate error:', err);
            return res.status(500).json({ error: 'Unable to duplicate event.' });
        }
    });
}

module.exports = {
    MAX_EVENT_PHOTOS,
    MAX_EVENT_PHOTO_BYTES,
    SEEDED_EVENT_TEMPLATES,
    verifyStrictImageMagicBytes,
    initEventMediaAndTemplatesSchema,
    mountEventMediaAndTemplatesRoutes,
    collectEventPhotoPaths,
    unlinkEventPhotoFiles
};
