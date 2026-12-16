'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const {
    VALID_TRACK_TYPES,
    VALID_COURSE_STATUSES,
    VALID_CONTENT_TYPES,
    NEW_FACILITATOR_COURSE_SLUG,
    RETURNING_FACILITATOR_COURSE_SLUG,
    getManilaTimestampString
} = require('../lib/fog-equip-schema');

const fsp = fs.promises;

const TRACK_TYPE_SET = new Set(VALID_TRACK_TYPES);
const COURSE_STATUS_SET = new Set(VALID_COURSE_STATUSES);
const CONTENT_TYPE_SET = new Set(VALID_CONTENT_TYPES);

const MAX_VIDEO_UPLOAD_BYTES = 150 * 1024 * 1024; // 150 MB
const ALLOWED_VIDEO_MIMES = new Map([
    ['video/mp4', 'mp4'],
    ['video/webm', 'webm']
]);
const ALLOWED_VIDEO_EXTENSIONS = new Set(['mp4', 'webm']);
const SAFE_MEDIA_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;

function dbRun(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function (error) {
            if (error) return reject(error);
            return resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function dbGet(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => {
            if (error) return reject(error);
            return resolve(row || null);
        });
    });
}

function dbAll(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => {
            if (error) return reject(error);
            return resolve(rows || []);
        });
    });
}

function createTransactionRunner(database) {
    let queue = Promise.resolve();
    return function withImmediateTransaction(work) {
        const task = async () => {
            await dbRun(database, 'BEGIN IMMEDIATE');
            try {
                const result = await work();
                await dbRun(database, 'COMMIT');
                return result;
            } catch (error) {
                await dbRun(database, 'ROLLBACK').catch(() => {});
                throw error;
            }
        };
        const resultPromise = queue.then(task, task);
        queue = resultPromise.catch(() => {});
        return resultPromise;
    };
}

function parsePositiveInt(value) {
    if (typeof value === 'number') {
        return Number.isSafeInteger(value) && value > 0 ? value : null;
    }
    if (typeof value === 'string' && /^[1-9]\d*$/.test(value.trim())) {
        const parsed = Number(value.trim());
        return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
    }
    return null;
}

function parseNonNegativeInt(value, fallback = 0) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return fallback;
    return Math.floor(n);
}

function safeParseJson(raw, fallback = null) {
    if (typeof raw !== 'string') return fallback;
    try {
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
}

function sanitizeSlug(raw, fallbackTitle = '') {
    const source = (typeof raw === 'string' && raw.trim()) ? raw.trim() : String(fallbackTitle || '');
    const cleaned = source
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);
    return cleaned || `course-${Date.now()}`;
}

function sanitizeVideoUrl(raw, contentType) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim().slice(0, 500);
    if (!trimmed) return '';
    if (/[\r\n\t\0]/.test(trimmed)) return '';

    if (contentType === 'video_file') {
        if (trimmed.startsWith('/api/equip/media/')) {
            const filename = trimmed.slice('/api/equip/media/'.length);
            if (isSafeMediaFilename(filename)) return `/api/equip/media/${filename}`;
        }
        return '';
    }

    if (contentType === 'youtube') {
        // Accept 11-char YouTube ID directly
        if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
            return `https://www.youtube.com/watch?v=${trimmed}`;
        }
        try {
            const parsed = new URL(trimmed);
            if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
            const host = parsed.hostname.toLowerCase();
            if (
                host === 'youtube.com' ||
                host === 'www.youtube.com' ||
                host === 'm.youtube.com' ||
                host === 'youtu.be' ||
                host === 'www.youtube-nocookie.com'
            ) {
                return parsed.toString();
            }
        } catch {
            return '';
        }
        return '';
    }

    return '';
}

function isSafeMediaFilename(filename) {
    if (typeof filename !== 'string' || !filename) return false;
    if (filename.length > 160) return false;
    if (filename.startsWith('.') || filename.includes('..')) return false;
    if (!SAFE_MEDIA_FILENAME_RE.test(filename)) return false;
    const dotIdx = filename.lastIndexOf('.');
    if (dotIdx <= 0 || dotIdx === filename.length - 1) return false;
    const ext = filename.slice(dotIdx + 1).toLowerCase();
    return ALLOWED_VIDEO_EXTENSIONS.has(ext);
}

function getMimeForFilename(filename) {
    const ext = path.extname(filename).toLowerCase();
    if (ext === '.webm') return 'video/webm';
    return 'video/mp4';
}

function normalizeQuizArray(rawQuiz) {
    let arr = rawQuiz;
    if (typeof rawQuiz === 'string') {
        arr = safeParseJson(rawQuiz, []);
    }
    if (!Array.isArray(arr)) return [];

    const normalized = [];
    for (let i = 0; i < arr.length && normalized.length < 20; i++) {
        const q = arr[i];
        if (!q || typeof q !== 'object') continue;
        const prompt = typeof q.prompt === 'string' ? q.prompt.trim().slice(0, 500) : '';
        if (!prompt) continue;

        const rawOptions = Array.isArray(q.options) ? q.options : [];
        const options = rawOptions
            .map(opt => (typeof opt === 'string' ? opt.trim().slice(0, 300) : ''))
            .filter(Boolean)
            .slice(0, 6);
        if (options.length < 2) continue;

        let correctIndex = Number(q.correctIndex);
        if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
            correctIndex = 0;
        }

        const idRaw = typeof q.id === 'string' ? q.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) : '';
        const feedback = typeof q.feedback === 'string' ? q.feedback.trim().slice(0, 500) : '';

        normalized.push({
            id: idRaw || `q_${i + 1}`,
            prompt,
            options,
            correctIndex,
            feedback
        });
    }
    return normalized;
}

function stripQuizAnswers(questions) {
    return questions.map(q => ({
        id: q.id,
        prompt: q.prompt,
        options: q.options
    }));
}

function isQuizScorePassing(correctCount, totalQuestions) {
    if (totalQuestions <= 0) return true;
    if (totalQuestions === 3) return correctCount >= 2;
    const scorePct = (correctCount / totalQuestions) * 100;
    return scorePct >= 75;
}

function neutralizeCsvCell(value) {
    let str = value == null ? '' : String(value);
    if (/^[\s]*[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
    }
    if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

function validateVideoMagicBytes(headerBuf, ext) {
    if (!Buffer.isBuffer(headerBuf) || headerBuf.length < 8) return false;
    if (ext === 'mp4') {
        return headerBuf.length >= 8 && headerBuf.toString('ascii', 4, 8) === 'ftyp';
    }
    if (ext === 'webm') {
        // EBML header magic: 0x1A 0x45 0xDF 0xA3
        return (
            headerBuf[0] === 0x1A &&
            headerBuf[1] === 0x45 &&
            headerBuf[2] === 0xDF &&
            headerBuf[3] === 0xA3
        );
    }
    return false;
}

function extractExtensionFromFilename(filename) {
    if (typeof filename !== 'string' || !filename.trim()) return '';
    const base = path.basename(filename.trim());
    const dotIdx = base.lastIndexOf('.');
    if (dotIdx <= 0 || dotIdx === base.length - 1) return '';
    return base.slice(dotIdx + 1).toLowerCase();
}

function parseMultipartHeaderBlock(headerText) {
    const filenameMatch = /filename="([^"]*)"/i.exec(headerText);
    const contentTypeMatch = /content-type:\s*([^\r\n;]+)/i.exec(headerText);
    return {
        hasFile: Boolean(filenameMatch),
        filename: filenameMatch ? filenameMatch[1] : '',
        mime: contentTypeMatch ? contentTypeMatch[1].trim().toLowerCase() : ''
    };
}

/**
 * Streams either multipart/form-data or raw video/mp4 / video/webm directly to
 * a temp file on disk in `targetDir`, enforcing strict size, MIME, extension,
 * and container magic-byte checks without buffering 150 MB in RAM.
 */
function streamVideoUploadToDisk(req, targetDir, maxBytes = MAX_VIDEO_UPLOAD_BYTES) {
    return new Promise((resolve, reject) => {
        const contentTypeHeader = String(req.headers['content-type'] || '');
        const lowerContentType = contentTypeHeader.toLowerCase();
        const isMultipart = lowerContentType.startsWith('multipart/form-data');
        const rawMime = lowerContentType.split(';')[0].trim();

        let boundary = '';
        if (isMultipart) {
            const match = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentTypeHeader);
            boundary = match ? (match[1] || match[2]) : '';
            if (!boundary) {
                const err = new Error('Invalid multipart upload boundary.');
                err.statusCode = 400;
                return reject(err);
            }
        } else if (!ALLOWED_VIDEO_MIMES.has(rawMime)) {
            const err = new Error('Unsupported upload Content-Type. Upload an MP4 or WebM video.');
            err.statusCode = 400;
            return reject(err);
        }

        fs.mkdirSync(targetDir, { recursive: true });
        const tempPath = path.join(
            targetDir,
            `.equip-upload-${process.pid}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.tmp`
        );

        let writeStream = null;
        let settled = false;
        let bytesWritten = 0;
        let magicBuffer = Buffer.alloc(0);
        let detectedExt = '';
        let detectedMime = '';
        let originalFilename = '';

        const cleanupAndReject = (err) => {
            if (settled) return;
            settled = true;
            const doUnlink = () => {
                fs.unlink(tempPath, () => {});
                reject(err);
            };
            if (writeStream) {
                const ws = writeStream;
                writeStream = null;
                ws.destroy();
                doUnlink();
            } else {
                doUnlink();
            }
        };

        const openWriteStream = () => {
            if (!writeStream) {
                writeStream = fs.createWriteStream(tempPath, { mode: 0o640 });
                writeStream.on('error', (err) => cleanupAndReject(err));
            }
        };

        const appendFileBytes = (buf) => {
            if (!buf || buf.length === 0 || settled) return;
            bytesWritten += buf.length;
            if (bytesWritten > maxBytes) {
                const err = new Error('Video exceeds the 150 MB upload limit.');
                err.statusCode = 413;
                cleanupAndReject(err);
                return;
            }
            if (magicBuffer.length < 16) {
                const needed = 16 - magicBuffer.length;
                magicBuffer = Buffer.concat([magicBuffer, buf.subarray(0, needed)]);
            }
            openWriteStream();
            writeStream.write(buf);
        };

        const finalizeFile = () => {
            if (settled) return;
            if (!writeStream || bytesWritten === 0) {
                const err = new Error('A valid MP4 or WebM video file is required.');
                err.statusCode = 400;
                return cleanupAndReject(err);
            }
            const ws = writeStream;
            ws.end(() => {
                if (settled) return;
                if (!validateVideoMagicBytes(magicBuffer, detectedExt)) {
                    const err = new Error(
                        detectedExt === 'webm'
                            ? 'Uploaded file is not a valid WebM video container.'
                            : 'Uploaded file is not a valid MP4 video container.'
                    );
                    err.statusCode = 400;
                    return cleanupAndReject(err);
                }
                settled = true;
                resolve({
                    tempPath,
                    ext: detectedExt,
                    mime: detectedMime,
                    originalFilename,
                    sizeBytes: bytesWritten
                });
            });
        };

        if (!isMultipart) {
            detectedMime = rawMime;
            detectedExt = ALLOWED_VIDEO_MIMES.get(rawMime);
            const rawHeaderName = String(req.headers['x-file-name'] || '').trim();
            originalFilename = rawHeaderName;
            if (rawHeaderName) {
                const headerExt = extractExtensionFromFilename(rawHeaderName);
                if (!headerExt || !ALLOWED_VIDEO_EXTENSIONS.has(headerExt) || headerExt !== detectedExt) {
                    const err = new Error('Video filename extension must match .mp4 or .webm.');
                    err.statusCode = 400;
                    return cleanupAndReject(err);
                }
            }

            req.on('data', (chunk) => {
                if (settled) return;
                appendFileBytes(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            });
            req.on('end', () => finalizeFile());
            req.on('error', (err) => cleanupAndReject(err));
            return;
        }

        // Streaming multipart/form-data single-file parser
        const startBoundaryBuf = Buffer.from(`--${boundary}`);
        const endMarkerBuf = Buffer.from(`\r\n--${boundary}`);
        const headerSepBuf = Buffer.from('\r\n\r\n');
        const MAX_HEADER_SCAN_BYTES = 128 * 1024;

        let phase = 'SEARCH_PART'; // SEARCH_PART | STREAM_BODY | DONE
        let pending = Buffer.alloc(0);

        const processPending = () => {
            while (!settled && phase !== 'DONE') {
                if (phase === 'SEARCH_PART') {
                    const bIdx = pending.indexOf(startBoundaryBuf);
                    if (bIdx === -1) {
                        if (pending.length > MAX_HEADER_SCAN_BYTES) {
                            const err = new Error('Malformed multipart video upload.');
                            err.statusCode = 400;
                            cleanupAndReject(err);
                        }
                        return;
                    }
                    const afterBoundary = bIdx + startBoundaryBuf.length;
                    if (pending.length < afterBoundary + 2) return;
                    // Check closing `--`
                    if (pending[afterBoundary] === 0x2D && pending[afterBoundary + 1] === 0x2D) {
                        phase = 'DONE';
                        return;
                    }
                    const headerStart =
                        pending[afterBoundary] === 0x0D && pending[afterBoundary + 1] === 0x0A
                            ? afterBoundary + 2
                            : afterBoundary;
                    const headerEnd = pending.indexOf(headerSepBuf, headerStart);
                    if (headerEnd === -1) {
                        if (pending.length > MAX_HEADER_SCAN_BYTES) {
                            const err = new Error('Multipart header exceeds size limit.');
                            err.statusCode = 400;
                            cleanupAndReject(err);
                        }
                        return;
                    }

                    const headerText = pending.subarray(headerStart, headerEnd).toString('utf8');
                    const partInfo = parseMultipartHeaderBlock(headerText);
                    pending = pending.subarray(headerEnd + headerSepBuf.length);

                    if (!partInfo.hasFile) {
                        // Skip non-file form field until next boundary
                        const nextIdx = pending.indexOf(startBoundaryBuf);
                        if (nextIdx === -1) {
                            // Keep tail in case boundary is split
                            if (pending.length > startBoundaryBuf.length) {
                                pending = pending.subarray(pending.length - startBoundaryBuf.length);
                            }
                            return;
                        }
                        pending = pending.subarray(nextIdx);
                        continue;
                    }

                    originalFilename = partInfo.filename || '';
                    const extFromName = extractExtensionFromFilename(originalFilename);
                    const extFromMime = ALLOWED_VIDEO_MIMES.get(partInfo.mime) || '';

                    if (!extFromName || !ALLOWED_VIDEO_EXTENSIONS.has(extFromName)) {
                        const err = new Error('Only .mp4 and .webm video files are allowed.');
                        err.statusCode = 400;
                        return cleanupAndReject(err);
                    }
                    if (!extFromMime || extFromMime !== extFromName) {
                        const err = new Error('Invalid video MIME type. Only video/mp4 and video/webm are allowed.');
                        err.statusCode = 400;
                        return cleanupAndReject(err);
                    }

                    detectedExt = extFromName;
                    detectedMime = partInfo.mime;
                    phase = 'STREAM_BODY';
                }

                if (phase === 'STREAM_BODY') {
                    const endIdx = pending.indexOf(endMarkerBuf);
                    if (endIdx !== -1) {
                        if (endIdx > 0) {
                            appendFileBytes(pending.subarray(0, endIdx));
                        }
                        pending = Buffer.alloc(0);
                        phase = 'DONE';
                        return;
                    }
                    // Safe flush keeping tail window of endMarkerBuf.length bytes
                    const keepLen = endMarkerBuf.length;
                    if (pending.length > keepLen) {
                        const flushChunk = pending.subarray(0, pending.length - keepLen);
                        pending = pending.subarray(pending.length - keepLen);
                        appendFileBytes(flushChunk);
                    }
                    return;
                }
            }
        };

        req.on('data', (chunk) => {
            if (settled || phase === 'DONE') return;
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            pending = pending.length > 0 ? Buffer.concat([pending, buf]) : buf;
            processPending();
        });

        req.on('end', () => {
            if (settled) return;
            if (phase === 'STREAM_BODY' && pending.length > 0) {
                const endIdx = pending.indexOf(endMarkerBuf);
                if (endIdx !== -1) {
                    if (endIdx > 0) appendFileBytes(pending.subarray(0, endIdx));
                    phase = 'DONE';
                }
            }
            if (phase !== 'DONE') {
                const err = new Error('Incomplete multipart video upload.');
                err.statusCode = 400;
                return cleanupAndReject(err);
            }
            finalizeFile();
        });

        req.on('error', (err) => cleanupAndReject(err));
    });
}

function mountFogEquipRoutes(app, deps) {
    const {
        db,
        authorizeRequest,
        authorizationHasPermission,
        isStrongAdmin,
        getCanonicalAuditActor,
        getManilaTime,
        logActivity,
        privateUploadsDir,
        getNow
    } = deps;

    const withImmediateTransaction = createTransactionRunner(db);
    const nowDateFn = typeof getNow === 'function' ? getNow : () => new Date();
    const manilaTimestampFn = typeof getManilaTime === 'function'
        ? getManilaTime
        : () => getManilaTimestampString(nowDateFn());
    const resolvedPrivateEquipDir = path.resolve(
        privateUploadsDir || path.join(__dirname, '..', 'private_uploads', 'equip')
    );

    function isEquipAdmin(auth) {
        return Boolean(
            isStrongAdmin(auth) ||
            authorizationHasPermission(auth, 'access_shepherd_lead') ||
            authorizationHasPermission(auth, 'manage_permissions') ||
            authorizationHasPermission(auth, 'access_permissions')
        );
    }

    function isFacilitatorTier(auth) {
        return Boolean(
            isEquipAdmin(auth) ||
            authorizationHasPermission(auth, 'access_facilitator_care') ||
            authorizationHasPermission(auth, 'access_facilitator_trainee')
        );
    }

    async function resolveViewerYouthId(auth) {
        const direct = parsePositiveInt(auth && auth.youthId);
        if (direct) return direct;
        const userId = parsePositiveInt(auth && auth.userId);
        if (!userId) return null;
        const row = await dbGet(db, `SELECT youth_id FROM users WHERE id = ?`, [userId]);
        return row ? parsePositiveInt(row.youth_id) : null;
    }

    async function hasTable(tableName) {
        const row = await dbGet(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
            [tableName]
        );
        return Boolean(row);
    }

    async function awardGrowthXpInsideTx(youthId, amount, moduleTitle, actor) {
        const amt = parseNonNegativeInt(amount, 0);
        if (!youthId || amt <= 0) return 0;

        const hasTxTable = await hasTable('point_transactions');
        const hasGpTable = await hasTable('gamification_points');
        if (!hasTxTable || !hasGpTable) return 0;

        const nowTs = manilaTimestampFn();
        const gameName = `FOG Equip: ${String(moduleTitle || 'Module').trim().slice(0, 80)}`;

        await dbRun(
            db,
            `INSERT INTO point_transactions (youth_id, type, game_name, amount, created_at)
             VALUES (?, 'growth', ?, ?, ?)`,
            [youthId, gameName, amt, nowTs]
        );

        const sums = await dbGet(
            db,
            `SELECT
                SUM(CASE WHEN type = 'arcade' THEN amount ELSE 0 END) AS arc,
                SUM(CASE WHEN type = 'growth' THEN amount ELSE 0 END) AS gro,
                SUM(CASE WHEN type = 'event' THEN amount ELSE 0 END) AS eve
             FROM point_transactions
             WHERE youth_id = ?`,
            [youthId]
        );

        const arcade = sums ? Number(sums.arc || 0) : 0;
        const growth = sums ? Number(sums.gro || 0) : 0;
        const eventXp = sums ? Number(sums.eve || 0) : 0;
        const overall = arcade + growth + eventXp;

        await dbRun(
            db,
            `INSERT INTO gamification_points (youth_id, arcade_xp, growth_xp, event_xp, points, created_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(youth_id) DO UPDATE SET
                arcade_xp = excluded.arcade_xp,
                growth_xp = excluded.growth_xp,
                event_xp = excluded.event_xp,
                points = excluded.points`,
            [youthId, arcade, growth, eventXp, overall, nowTs]
        );

        if (typeof logActivity === 'function' && actor) {
            logActivity(actor, 'EQUIP_XP_AWARDED', `Awarded ${amt} growth XP to Youth ID ${youthId} (${gameName})`);
        }
        return amt;
    }

    async function ensureCourseEnrollment(course, youthId, userId, auth, enrolledVia = 'self') {
        const existing = await dbGet(
            db,
            `SELECT * FROM equip_enrollments WHERE course_id = ? AND youth_id = ?`,
            [course.id, youthId]
        );
        if (existing) return { enrollment: existing, created: false };

        const canOpenEnroll = Boolean(
            Number(course.open_enrollment) === 1 ||
            isFacilitatorTier(auth)
        );
        if (course.status !== 'published' && !isEquipAdmin(auth)) {
            return { errorStatus: 403, error: 'This training track is not currently open for enrollment.' };
        }
        if (!canOpenEnroll) {
            return { errorStatus: 403, error: 'This course requires leader enrollment.' };
        }

        const nowTs = manilaTimestampFn();
        await dbRun(
            db,
            `INSERT OR IGNORE INTO equip_enrollments (
                course_id, youth_id, user_id, status, enrolled_via, enrolled_at, updated_at
             ) VALUES (?, ?, ?, 'enrolled', ?, ?, ?)`,
            [course.id, youthId, userId || null, enrolledVia, nowTs, nowTs]
        );
        const createdRow = await dbGet(
            db,
            `SELECT * FROM equip_enrollments WHERE course_id = ? AND youth_id = ?`,
            [course.id, youthId]
        );
        return { enrollment: createdRow, created: true };
    }

    async function buildAdminMatrixDataset(query = {}) {
        const courseIdFilter = parsePositiveInt(query.course_id);
        const statusFilter = typeof query.status === 'string' ? query.status.trim().toLowerCase() : '';
        const searchFilter = typeof query.search === 'string' ? query.search.trim().toLowerCase() : '';

        const courses = await dbAll(
            db,
            `SELECT id, slug, title, track_type, badge_label, status, open_enrollment, sort_order
             FROM equip_courses
             ORDER BY sort_order ASC, id ASC`
        );

        const moduleCounts = await dbAll(
            db,
            `SELECT course_id, COUNT(*) AS total_modules
             FROM equip_modules
             GROUP BY course_id`
        );
        const totalModulesByCourse = new Map(
            moduleCounts.map(r => [Number(r.course_id), Number(r.total_modules || 0)])
        );

        const rawEnrollments = await dbAll(
            db,
            `SELECT
                e.id AS enrollment_id,
                e.course_id,
                e.youth_id,
                e.user_id,
                e.status,
                e.enrolled_via,
                e.certified_at,
                e.promoted_to_care_at,
                e.enrolled_at,
                e.updated_at,
                c.title AS course_title,
                c.slug AS course_slug,
                c.track_type,
                c.badge_label,
                y.name AS youth_name,
                y.qr_code AS youth_qr_code,
                u.permissions AS user_permissions
             FROM equip_enrollments e
             JOIN equip_courses c ON c.id = e.course_id
             JOIN youth y ON y.id = e.youth_id
             LEFT JOIN users u ON u.youth_id = e.youth_id
             ORDER BY e.updated_at DESC, e.id DESC`
        );

        const progressAggRows = await dbAll(
            db,
            `SELECT
                course_id,
                youth_id,
                SUM(CASE WHEN completed_at IS NOT NULL THEN 1 ELSE 0 END) AS modules_completed,
                AVG(COALESCE(watch_pct, 0)) AS avg_watch_pct,
                MAX(updated_at) AS last_activity_at
             FROM equip_module_progress
             GROUP BY course_id, youth_id`
        );
        const progressMap = new Map();
        for (const r of progressAggRows) {
            progressMap.set(`${r.course_id}:${r.youth_id}`, {
                modules_completed: Number(r.modules_completed || 0),
                avg_watch_pct: Math.round(Number(r.avg_watch_pct || 0) * 10) / 10,
                last_activity_at: r.last_activity_at || null
            });
        }

        // Deduplicate enrollments in case multiple users rows ever linked to same youth_id
        const seenEnrollmentIds = new Set();
        const allRows = [];
        for (const row of rawEnrollments) {
            if (seenEnrollmentIds.has(row.enrollment_id)) continue;
            seenEnrollmentIds.add(row.enrollment_id);

            const totalModules = totalModulesByCourse.get(Number(row.course_id)) || 0;
            const prog = progressMap.get(`${row.course_id}:${row.youth_id}`) || {
                modules_completed: 0,
                avg_watch_pct: 0,
                last_activity_at: null
            };
            const completionPct = totalModules > 0
                ? Math.min(100, Math.round((prog.modules_completed / totalModules) * 100))
                : (row.status === 'completed' ? 100 : 0);

            const perms = safeParseJson(row.user_permissions, []);
            const hasFacilitatorCare = Array.isArray(perms) && perms.includes('access_facilitator_care');

            allRows.push({
                enrollment_id: Number(row.enrollment_id),
                youth_id: Number(row.youth_id),
                name: row.youth_name || 'Member',
                qr_code: row.youth_qr_code || '',
                course_id: Number(row.course_id),
                course_slug: row.course_slug,
                course_title: row.course_title,
                track_type: row.track_type || 'general',
                badge_label: row.badge_label || 'Certified Facilitator',
                status: row.status || 'enrolled',
                enrolled_via: row.enrolled_via || 'manual',
                modules_completed: prog.modules_completed,
                total_modules: totalModules,
                completion_pct: completionPct,
                avg_watch_pct: prog.avg_watch_pct,
                certified_at: row.certified_at || null,
                promoted_to_care_at: row.promoted_to_care_at || null,
                enrolled_at: row.enrolled_at || null,
                last_activity_at: prog.last_activity_at || row.updated_at || row.enrolled_at || null,
                has_facilitator_care: hasFacilitatorCare
            });
        }

        const filtered = allRows.filter(item => {
            if (courseIdFilter && item.course_id !== courseIdFilter) return false;
            if (statusFilter && statusFilter !== 'all') {
                if (statusFilter === 'not_started') {
                    if (item.status !== 'enrolled') return false;
                } else if (item.status !== statusFilter) {
                    return false;
                }
            }
            if (searchFilter) {
                const hay = `${item.name} ${item.course_title} ${item.track_type}`.toLowerCase();
                if (!hay.includes(searchFilter)) return false;
            }
            return true;
        });

        // Compute KPIs across course-filtered scope (so status filter chips still show clear totals)
        const kpiBase = courseIdFilter ? allRows.filter(r => r.course_id === courseIdFilter) : allRows;
        const kpis = {
            total_enrolled: kpiBase.length,
            completed_count: kpiBase.filter(r => r.status === 'completed').length,
            in_progress_count: kpiBase.filter(r => r.status === 'in_progress').length,
            not_started_count: kpiBase.filter(r => r.status === 'enrolled').length,
            certified_count: kpiBase.filter(r => Boolean(r.certified_at)).length,
            promoted_count: kpiBase.filter(r => Boolean(r.promoted_to_care_at || r.has_facilitator_care)).length
        };

        const members = await dbAll(
            db,
            `SELECT id, name, qr_code
             FROM youth
             WHERE lower(trim(COALESCE(name, ''))) <> 'fire of god ministries'
             ORDER BY name ASC`
        );

        return {
            kpis,
            rows: filtered,
            courses,
            members
        };
    }

    // =========================================================================
    // 1. LEARNER ENDPOINTS (Authenticated — Zero 4-Digit PIN Friction)
    // =========================================================================

    app.get('/api/equip/courses', (req, res, next) => authorizeRequest(req, res, next), async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const auth = req.auth;
            const adminView = isEquipAdmin(auth);
            const facilitatorTier = isFacilitatorTier(auth);
            const youthId = await resolveViewerYouthId(auth);

            const allCourses = await dbAll(
                db,
                `SELECT * FROM equip_courses ORDER BY sort_order ASC, id ASC`
            );

            const moduleStats = await dbAll(
                db,
                `SELECT course_id, COUNT(*) AS module_count, SUM(COALESCE(xp_reward, 0)) AS total_xp
                 FROM equip_modules
                 GROUP BY course_id`
            );
            const moduleStatsMap = new Map(
                moduleStats.map(r => [Number(r.course_id), {
                    module_count: Number(r.module_count || 0),
                    total_xp: Number(r.total_xp || 0)
                }])
            );

            const enrollmentMap = new Map();
            const completedMap = new Map();

            if (youthId) {
                const enrollments = await dbAll(
                    db,
                    `SELECT * FROM equip_enrollments WHERE youth_id = ?`,
                    [youthId]
                );
                for (const e of enrollments) {
                    enrollmentMap.set(Number(e.course_id), e);
                }

                const completedRows = await dbAll(
                    db,
                    `SELECT course_id, COUNT(*) AS completed_modules
                     FROM equip_module_progress
                     WHERE youth_id = ? AND completed_at IS NOT NULL
                     GROUP BY course_id`,
                    [youthId]
                );
                for (const c of completedRows) {
                    completedMap.set(Number(c.course_id), Number(c.completed_modules || 0));
                }
            }

            const visibleCourses = [];
            for (const c of allCourses) {
                const enrollment = enrollmentMap.get(Number(c.id)) || null;
                if (!adminView) {
                    if (c.status !== 'published') continue;
                    const canBrowse = Boolean(
                        Number(c.open_enrollment) === 1 ||
                        enrollment ||
                        facilitatorTier
                    );
                    if (!canBrowse) continue;
                }

                const stats = moduleStatsMap.get(Number(c.id)) || { module_count: 0, total_xp: 0 };
                const completedModules = completedMap.get(Number(c.id)) || 0;
                const completionPct = stats.module_count > 0
                    ? Math.min(100, Math.round((completedModules / stats.module_count) * 100))
                    : (enrollment && enrollment.status === 'completed' ? 100 : 0);

                visibleCourses.push({
                    id: Number(c.id),
                    slug: c.slug,
                    title: c.title,
                    subtitle: c.subtitle || '',
                    track_type: c.track_type || 'general',
                    badge_label: c.badge_label || 'Certified Facilitator',
                    status: c.status,
                    open_enrollment: Number(c.open_enrollment) === 1 ? 1 : 0,
                    sort_order: Number(c.sort_order || 0),
                    module_count: stats.module_count,
                    total_xp: stats.total_xp,
                    completed_modules: completedModules,
                    completion_pct: completionPct,
                    is_enrolled: Boolean(enrollment),
                    is_certified: Boolean(enrollment && enrollment.certified_at),
                    enrollment: enrollment
                        ? {
                            id: Number(enrollment.id),
                            status: enrollment.status,
                            enrolled_via: enrollment.enrolled_via,
                            certified_at: enrollment.certified_at || null,
                            promoted_to_care_at: enrollment.promoted_to_care_at || null,
                            enrolled_at: enrollment.enrolled_at
                        }
                        : null
                });
            }

            return res.json({
                success: true,
                can_manage: adminView,
                viewer: {
                    youth_id: youthId,
                    is_admin: adminView,
                    is_trainee: authorizationHasPermission(auth, 'access_facilitator_trainee'),
                    is_facilitator_care: authorizationHasPermission(auth, 'access_facilitator_care')
                },
                courses: visibleCourses
            });
        } catch (error) {
            console.error('[FOG Equip] GET /api/equip/courses error:', error);
            return res.status(500).json({ success: false, error: 'Unable to load training courses.' });
        }
    });

    app.post('/api/equip/courses/:id/enroll', (req, res, next) => authorizeRequest(req, res, next), async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const courseId = parsePositiveInt(req.params.id);
            if (!courseId) {
                return res.status(400).json({ success: false, error: 'Invalid course ID.' });
            }

            const youthId = await resolveViewerYouthId(req.auth);
            if (!youthId) {
                return res.status(400).json({ success: false, error: 'Your account is not linked to a member profile.' });
            }

            const course = await dbGet(db, `SELECT * FROM equip_courses WHERE id = ?`, [courseId]);
            if (!course) {
                return res.status(404).json({ success: false, error: 'Course not found.' });
            }

            const result = await ensureCourseEnrollment(course, youthId, req.auth.userId, req.auth, 'self');
            if (result.errorStatus) {
                return res.status(result.errorStatus).json({ success: false, error: result.error });
            }

            return res.status(result.created ? 201 : 200).json({
                success: true,
                already_enrolled: !result.created,
                enrollment: result.enrollment
            });
        } catch (error) {
            console.error('[FOG Equip] POST /api/equip/courses/:id/enroll error:', error);
            return res.status(500).json({ success: false, error: 'Unable to enroll in course.' });
        }
    });

    app.get('/api/equip/courses/:id', (req, res, next) => authorizeRequest(req, res, next), async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const courseId = parsePositiveInt(req.params.id);
            if (!courseId) {
                return res.status(400).json({ success: false, error: 'Invalid course ID.' });
            }

            const auth = req.auth;
            const adminView = isEquipAdmin(auth);
            const includeAnswers = adminView && String(req.query.include_answers || '') === '1';
            const youthId = await resolveViewerYouthId(auth);

            const course = await dbGet(db, `SELECT * FROM equip_courses WHERE id = ?`, [courseId]);
            if (!course) {
                return res.status(404).json({ success: false, error: 'Course not found.' });
            }

            const enrollment = youthId
                ? await dbGet(
                    db,
                    `SELECT * FROM equip_enrollments WHERE course_id = ? AND youth_id = ?`,
                    [courseId, youthId]
                )
                : null;

            if (!adminView) {
                if (course.status !== 'published') {
                    return res.status(404).json({ success: false, error: 'Course not found.' });
                }
                const allowed = Boolean(
                    Number(course.open_enrollment) === 1 ||
                    enrollment ||
                    isFacilitatorTier(auth)
                );
                if (!allowed) {
                    return res.status(403).json({ success: false, error: 'Enrollment is required to access this course.' });
                }
            }

            const rawModules = await dbAll(
                db,
                `SELECT * FROM equip_modules WHERE course_id = ? ORDER BY sort_order ASC, id ASC`,
                [courseId]
            );

            const progressMap = new Map();
            if (youthId) {
                const progRows = await dbAll(
                    db,
                    `SELECT * FROM equip_module_progress WHERE course_id = ? AND youth_id = ?`,
                    [courseId, youthId]
                );
                for (const p of progRows) {
                    progressMap.set(Number(p.module_id), p);
                }
            }

            const modules = rawModules.map(m => {
                const parsedQuiz = normalizeQuizArray(m.quiz_json);
                const prog = progressMap.get(Number(m.id)) || null;
                return {
                    id: Number(m.id),
                    course_id: Number(m.course_id),
                    sort_order: Number(m.sort_order || 0),
                    title: m.title,
                    summary: m.summary || '',
                    content_type: m.content_type,
                    video_url: m.video_url || '',
                    duration_seconds: Number(m.duration_seconds || 300),
                    min_watch_pct: Number(m.min_watch_pct || 85),
                    guide_markdown: m.guide_markdown || '',
                    xp_reward: Number(m.xp_reward || 25),
                    quiz: includeAnswers ? parsedQuiz : stripQuizAnswers(parsedQuiz),
                    progress: prog
                        ? {
                            watched_seconds: Number(prog.watched_seconds || 0),
                            max_position_seconds: Number(prog.max_position_seconds || 0),
                            watch_pct: Number(prog.watch_pct || 0),
                            watch_verified: Number(prog.watch_verified) === 1 ? 1 : 0,
                            quiz_attempts: Number(prog.quiz_attempts || 0),
                            quiz_best_score: Number(prog.quiz_best_score || 0),
                            quiz_passed: Number(prog.quiz_passed) === 1 ? 1 : 0,
                            completed_at: prog.completed_at || null,
                            xp_awarded: Number(prog.xp_awarded) === 1 ? 1 : 0
                        }
                        : {
                            watched_seconds: 0,
                            max_position_seconds: 0,
                            watch_pct: 0,
                            watch_verified: 0,
                            quiz_attempts: 0,
                            quiz_best_score: 0,
                            quiz_passed: 0,
                            completed_at: null,
                            xp_awarded: 0
                        }
                };
            });

            return res.json({
                success: true,
                is_admin: adminView,
                course: {
                    id: Number(course.id),
                    slug: course.slug,
                    title: course.title,
                    subtitle: course.subtitle || '',
                    track_type: course.track_type || 'general',
                    badge_label: course.badge_label || 'Certified Facilitator',
                    status: course.status,
                    open_enrollment: Number(course.open_enrollment) === 1 ? 1 : 0,
                    sort_order: Number(course.sort_order || 0)
                },
                enrollment: enrollment || null,
                modules
            });
        } catch (error) {
            console.error('[FOG Equip] GET /api/equip/courses/:id error:', error);
            return res.status(500).json({ success: false, error: 'Unable to load course details.' });
        }
    });

    app.post('/api/equip/modules/:id/progress', (req, res, next) => authorizeRequest(req, res, next), async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const moduleId = parsePositiveInt(req.params.id);
            if (!moduleId) {
                return res.status(400).json({ success: false, error: 'Invalid module ID.' });
            }

            const youthId = await resolveViewerYouthId(req.auth);
            if (!youthId) {
                return res.status(400).json({ success: false, error: 'Your account is not linked to a member profile.' });
            }

            const mod = await dbGet(db, `SELECT * FROM equip_modules WHERE id = ?`, [moduleId]);
            if (!mod) {
                return res.status(404).json({ success: false, error: 'Module not found.' });
            }

            const course = await dbGet(db, `SELECT * FROM equip_courses WHERE id = ?`, [mod.course_id]);
            if (!course) {
                return res.status(404).json({ success: false, error: 'Course not found.' });
            }

            const enrollCheck = await ensureCourseEnrollment(course, youthId, req.auth.userId, req.auth, 'self');
            if (enrollCheck.errorStatus) {
                return res.status(enrollCheck.errorStatus).json({ success: false, error: enrollCheck.error });
            }

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const nowDate = nowDateFn();
            const nowMs = nowDate.getTime();
            const nowIso = nowDate.toISOString();
            const nowTs = manilaTimestampFn();

            const result = await withImmediateTransaction(async () => {
                const existing = await dbGet(
                    db,
                    `SELECT * FROM equip_module_progress WHERE module_id = ? AND youth_id = ?`,
                    [moduleId, youthId]
                );

                const storedDuration = Math.max(10, Number(mod.duration_seconds) || 300);
                const reportedDur = Number(body.duration_seconds);
                const hasValidReportedDur =
                    Number.isFinite(reportedDur) && reportedDur >= 10 && reportedDur <= 14400;
                const roundedReportedDur = hasValidReportedDur ? Math.round(reportedDur) : null;
                let effectiveDuration = storedDuration;
                const minWatchPct = Math.max(10, Math.min(100, Number(mod.min_watch_pct) || 85));

                let watchedSeconds = existing ? Number(existing.watched_seconds || 0) : 0;
                let maxPositionSeconds = existing ? Number(existing.max_position_seconds || 0) : 0;
                let watchPct = existing ? Number(existing.watch_pct || 0) : 0;
                let watchVerified = existing && Number(existing.watch_verified) === 1 ? 1 : 0;
                let clamped = false;
                let acceptedDelta = 0;
                let nextHeartbeatAt = existing ? existing.last_heartbeat_at : null;

                if (mod.content_type === 'reading') {
                    if (body.reading_acknowledged === true) {
                        watchedSeconds = Math.max(watchedSeconds, effectiveDuration);
                        maxPositionSeconds = Math.max(maxPositionSeconds, effectiveDuration);
                        watchPct = 100;
                        watchVerified = 1;
                        nextHeartbeatAt = nowIso;
                    }
                } else {
                    const rawDelta = Math.max(0, Number(body.delta_seconds) || 0);
                    let maxAllowed = 20; // First heartbeat strictly capped <= 20s

                    if (existing && existing.last_heartbeat_at) {
                        const lastMs = Date.parse(existing.last_heartbeat_at);
                        if (Number.isFinite(lastMs)) {
                            const elapsedSec = Math.max(0, (nowMs - lastMs) / 1000);
                            maxAllowed = Math.min(30, Math.floor(elapsedSec + 5));
                        }
                    }

                    acceptedDelta = Math.max(0, Math.min(Math.round(rawDelta), maxAllowed));
                    if (rawDelta > acceptedDelta) clamped = true;

                    const rawPos = Number.isFinite(Number(body.current_position))
                        ? Math.max(0, Number(body.current_position))
                        : 0;

                    // Sync real player-reported duration (e.g. 163s for a 2:43 clip replacing a 300s placeholder),
                    // while still rejecting spoofed/inconsistent jumps where delta was clamped or position exceeds duration.
                    if (roundedReportedDur !== null) {
                        const isCoherentDurationReport = !clamped && rawPos <= roundedReportedDur + 2;
                        if (isCoherentDurationReport) {
                            effectiveDuration = roundedReportedDur;
                            if (roundedReportedDur !== storedDuration) {
                                await dbRun(
                                    db,
                                    `UPDATE equip_modules
                                     SET duration_seconds = ?,
                                         updated_at = ?
                                     WHERE id = ?`,
                                    [roundedReportedDur, nowTs, moduleId]
                                );
                            }
                        } else if (roundedReportedDur > storedDuration) {
                            effectiveDuration = roundedReportedDur;
                        }
                    }

                    if (acceptedDelta > 0 || body.video_ended === true) {
                        nextHeartbeatAt = nowIso;
                    }

                    watchedSeconds = Math.min(effectiveDuration, watchedSeconds + acceptedDelta);

                    const reportedPos = Math.max(0, Math.min(effectiveDuration, Math.floor(rawPos)));
                    maxPositionSeconds = Math.max(maxPositionSeconds, reportedPos);

                    const isVideoEnded = body.video_ended === true;
                    if (
                        isVideoEnded &&
                        watchedSeconds >= effectiveDuration * 0.80 &&
                        reportedPos >= effectiveDuration - 2
                    ) {
                        watchedSeconds = Math.max(watchedSeconds, effectiveDuration);
                        maxPositionSeconds = Math.max(maxPositionSeconds, effectiveDuration);
                        watchPct = 100;
                        watchVerified = 1;
                    } else {
                        watchPct = Math.min(100, Math.round((watchedSeconds / effectiveDuration) * 1000) / 10);
                        if (watchPct >= minWatchPct) {
                            watchVerified = 1;
                        }
                    }
                }

                if (existing) {
                    await dbRun(
                        db,
                        `UPDATE equip_module_progress
                         SET watched_seconds = ?,
                             max_position_seconds = ?,
                             watch_pct = ?,
                             watch_verified = ?,
                             last_heartbeat_at = ?,
                             updated_at = ?
                         WHERE id = ?`,
                        [watchedSeconds, maxPositionSeconds, watchPct, watchVerified, nextHeartbeatAt, nowTs, existing.id]
                    );
                } else {
                    await dbRun(
                        db,
                        `INSERT INTO equip_module_progress (
                            module_id, course_id, youth_id,
                            watched_seconds, max_position_seconds, watch_pct, watch_verified,
                            last_heartbeat_at, updated_at
                         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            moduleId,
                            mod.course_id,
                            youthId,
                            watchedSeconds,
                            maxPositionSeconds,
                            watchPct,
                            watchVerified,
                            nextHeartbeatAt,
                            nowTs
                        ]
                    );
                }

                // Transition enrollment from enrolled -> in_progress automatically
                await dbRun(
                    db,
                    `UPDATE equip_enrollments
                     SET status = CASE WHEN status = 'enrolled' THEN 'in_progress' ELSE status END,
                         updated_at = ?
                     WHERE course_id = ? AND youth_id = ?`,
                    [nowTs, mod.course_id, youthId]
                );

                return {
                    watched_seconds: watchedSeconds,
                    max_position_seconds: maxPositionSeconds,
                    duration_seconds: effectiveDuration,
                    watch_pct: watchPct,
                    watch_verified: watchVerified,
                    min_watch_pct: minWatchPct,
                    accepted_delta: acceptedDelta,
                    clamped
                };
            });

            return res.json({
                success: true,
                progress: result
            });
        } catch (error) {
            console.error('[FOG Equip] POST /api/equip/modules/:id/progress error:', error);
            return res.status(500).json({ success: false, error: 'Unable to save watch progress.' });
        }
    });

    app.post('/api/equip/modules/:id/quiz', (req, res, next) => authorizeRequest(req, res, next), async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const moduleId = parsePositiveInt(req.params.id);
            if (!moduleId) {
                return res.status(400).json({ success: false, error: 'Invalid module ID.' });
            }

            const youthId = await resolveViewerYouthId(req.auth);
            if (!youthId) {
                return res.status(400).json({ success: false, error: 'Your account is not linked to a member profile.' });
            }

            const mod = await dbGet(db, `SELECT * FROM equip_modules WHERE id = ?`, [moduleId]);
            if (!mod) {
                return res.status(404).json({ success: false, error: 'Module not found.' });
            }

            const course = await dbGet(db, `SELECT * FROM equip_courses WHERE id = ?`, [mod.course_id]);
            if (!course) {
                return res.status(404).json({ success: false, error: 'Course not found.' });
            }

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const questions = normalizeQuizArray(mod.quiz_json);
            const submittedAnswers = Array.isArray(body.answers) ? body.answers : [];

            if (questions.length > 0 && submittedAnswers.length !== questions.length) {
                return res.status(400).json({
                    success: false,
                    error: `Please answer all ${questions.length} scenario questions before submitting.`
                });
            }

            const actor = typeof getCanonicalAuditActor === 'function' ? getCanonicalAuditActor(req.auth) : 'Member';
            const nowTs = manilaTimestampFn();

            const outcome = await withImmediateTransaction(async () => {
                const progress = await dbGet(
                    db,
                    `SELECT * FROM equip_module_progress WHERE module_id = ? AND youth_id = ?`,
                    [moduleId, youthId]
                );

                if (!progress || Number(progress.watch_verified) !== 1) {
                    return {
                        errorStatus: 400,
                        error: 'Please finish watching/reading the lesson before taking the check-in quiz.'
                    };
                }

                let correctCount = 0;
                const graded = questions.map((q, idx) => {
                    const selected = Number(submittedAnswers[idx]);
                    const isCorrect = Number.isInteger(selected) && selected === Number(q.correctIndex);
                    if (isCorrect) correctCount += 1;
                    return {
                        id: q.id,
                        selectedIndex: Number.isInteger(selected) ? selected : -1,
                        correct: isCorrect,
                        feedback: q.feedback || ''
                    };
                });

                const scorePct = questions.length > 0
                    ? Math.round((correctCount / questions.length) * 100)
                    : 100;
                const passed = isQuizScorePassing(correctCount, questions.length);

                const newAttempts = Number(progress.quiz_attempts || 0) + 1;
                const newBestScore = Math.max(Number(progress.quiz_best_score || 0), scorePct);
                const newQuizPassed = Number(progress.quiz_passed) === 1 || passed ? 1 : 0;
                const completedAt = progress.completed_at || (passed ? nowTs : null);

                let xpAwardedFlag = Number(progress.xp_awarded) === 1 ? 1 : 0;
                let xpAwardedNow = 0;

                if (passed && xpAwardedFlag === 0) {
                    const rewardAmount = parseNonNegativeInt(mod.xp_reward, 25);
                    xpAwardedNow = await awardGrowthXpInsideTx(youthId, rewardAmount, mod.title, actor);
                    xpAwardedFlag = 1;
                }

                await dbRun(
                    db,
                    `UPDATE equip_module_progress
                     SET quiz_attempts = ?,
                         quiz_best_score = ?,
                         quiz_passed = ?,
                         completed_at = ?,
                         xp_awarded = ?,
                         updated_at = ?
                     WHERE id = ?`,
                    [newAttempts, newBestScore, newQuizPassed, completedAt, xpAwardedFlag, nowTs, progress.id]
                );

                let courseCompleted = false;
                let certifiedAt = null;

                if (passed) {
                    const totalModRow = await dbGet(
                        db,
                        `SELECT COUNT(*) AS cnt FROM equip_modules WHERE course_id = ?`,
                        [mod.course_id]
                    );
                    const doneModRow = await dbGet(
                        db,
                        `SELECT COUNT(*) AS cnt
                         FROM equip_module_progress
                         WHERE course_id = ? AND youth_id = ? AND completed_at IS NOT NULL`,
                        [mod.course_id, youthId]
                    );
                    const totalMods = totalModRow ? Number(totalModRow.cnt || 0) : 0;
                    const doneMods = doneModRow ? Number(doneModRow.cnt || 0) : 0;

                    const enrollment = await dbGet(
                        db,
                        `SELECT * FROM equip_enrollments WHERE course_id = ? AND youth_id = ?`,
                        [mod.course_id, youthId]
                    );

                    if (totalMods > 0 && doneMods >= totalMods) {
                        courseCompleted = true;
                        const wasAlreadyCertified = Boolean(enrollment && enrollment.certified_at);
                        certifiedAt = (enrollment && enrollment.certified_at) || nowTs;

                        if (enrollment) {
                            await dbRun(
                                db,
                                `UPDATE equip_enrollments
                                 SET status = 'completed',
                                     certified_at = COALESCE(certified_at, ?),
                                     updated_at = ?
                                 WHERE id = ?`,
                                [certifiedAt, nowTs, enrollment.id]
                            );
                        } else {
                            await dbRun(
                                db,
                                `INSERT OR IGNORE INTO equip_enrollments (
                                    course_id, youth_id, user_id, status, enrolled_via, certified_at, enrolled_at, updated_at
                                 ) VALUES (?, ?, ?, 'completed', 'self', ?, ?, ?)`,
                                [mod.course_id, youthId, req.auth.userId || null, certifiedAt, nowTs, nowTs]
                            );
                        }

                        if (!wasAlreadyCertified && typeof logActivity === 'function') {
                            logActivity(
                                actor,
                                'EQUIP_COURSE_CERTIFIED',
                                `Youth ID ${youthId} completed "${course.title}" and earned "${course.badge_label || 'Certified Facilitator'}"`
                            );
                        }
                    } else if (enrollment && enrollment.status === 'enrolled') {
                        await dbRun(
                            db,
                            `UPDATE equip_enrollments SET status = 'in_progress', updated_at = ? WHERE id = ?`,
                            [nowTs, enrollment.id]
                        );
                    }
                }

                return {
                    passed,
                    score_pct: scorePct,
                    correct_count: correctCount,
                    total_questions: questions.length,
                    results: graded,
                    xp_awarded_now: xpAwardedNow,
                    total_xp_reward: parseNonNegativeInt(mod.xp_reward, 25),
                    completed_at: completedAt,
                    course_completed: courseCompleted,
                    certified_at: certifiedAt,
                    badge_label: course.badge_label || 'Certified Facilitator'
                };
            });

            if (outcome.errorStatus) {
                return res.status(outcome.errorStatus).json({ success: false, error: outcome.error });
            }

            return res.json({
                success: true,
                ...outcome
            });
        } catch (error) {
            console.error('[FOG Equip] POST /api/equip/modules/:id/quiz error:', error);
            return res.status(500).json({ success: false, error: 'Unable to submit quiz.' });
        }
    });

    // =========================================================================
    // 2. PRIVATE AUTHENTICATED VIDEO STREAMING (206 Partial Content Range)
    // =========================================================================

    app.use('/api/equip/media', (req, res, next) => authorizeRequest(req, res, next), async (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
            return res.status(405).json({ success: false, error: 'Method not allowed.' });
        }
        try {
            const rawSegment = String(req.path || '').replace(/^\/+/, '');
            let decoded = '';
            try {
                decoded = decodeURIComponent(rawSegment);
            } catch {
                return res.status(400).json({ success: false, error: 'Invalid media filename.' });
            }

            if (
                !decoded ||
                decoded.includes('/') ||
                decoded.includes('\\') ||
                decoded.includes('..') ||
                !isSafeMediaFilename(decoded)
            ) {
                return res.status(400).json({ success: false, error: 'Invalid media filename.' });
            }

            const filePath = path.resolve(resolvedPrivateEquipDir, decoded);
            const expectedPrefix = resolvedPrivateEquipDir.endsWith(path.sep)
                ? resolvedPrivateEquipDir
                : `${resolvedPrivateEquipDir}${path.sep}`;
            if (!filePath.startsWith(expectedPrefix)) {
                return res.status(400).json({ success: false, error: 'Invalid media path.' });
            }

            let stat;
            try {
                stat = await fsp.stat(filePath);
            } catch {
                return res.status(404).json({ success: false, error: 'Training video not found.' });
            }
            if (!stat.isFile()) {
                return res.status(404).json({ success: false, error: 'Training video not found.' });
            }

            const fileSize = stat.size;
            const mime = getMimeForFilename(decoded);

            res.setHeader('Content-Type', mime);
            res.setHeader('Accept-Ranges', 'bytes');
            res.setHeader('Cache-Control', 'private, no-store');
            res.setHeader('X-Content-Type-Options', 'nosniff');

            const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
            if (rangeHeader) {
                const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader);
                if (!match) {
                    res.setHeader('Content-Range', `bytes */${fileSize}`);
                    return res.status(416).end();
                }

                let start;
                let end;
                if (match[1] === '' && match[2] === '') {
                    res.setHeader('Content-Range', `bytes */${fileSize}`);
                    return res.status(416).end();
                } else if (match[1] === '') {
                    const suffixLen = Number(match[2]);
                    if (!Number.isFinite(suffixLen) || suffixLen <= 0) {
                        res.setHeader('Content-Range', `bytes */${fileSize}`);
                        return res.status(416).end();
                    }
                    start = Math.max(0, fileSize - suffixLen);
                    end = fileSize - 1;
                } else {
                    start = Number(match[1]);
                    end = match[2] !== '' ? Math.min(fileSize - 1, Number(match[2])) : fileSize - 1;
                }

                if (
                    !Number.isFinite(start) ||
                    !Number.isFinite(end) ||
                    start < 0 ||
                    start >= fileSize ||
                    end < start
                ) {
                    res.setHeader('Content-Range', `bytes */${fileSize}`);
                    return res.status(416).end();
                }

                const chunkSize = end - start + 1;
                res.status(206);
                res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
                res.setHeader('Content-Length', String(chunkSize));

                if (req.method === 'HEAD') {
                    return res.end();
                }

                const stream = fs.createReadStream(filePath, { start, end });
                res.on('close', () => stream.destroy());
                stream.on('error', () => {
                    if (!res.headersSent) res.status(500).end();
                    else res.end();
                });
                return stream.pipe(res);
            }

            res.status(200);
            res.setHeader('Content-Length', String(fileSize));
            if (req.method === 'HEAD') {
                return res.end();
            }

            const stream = fs.createReadStream(filePath);
            res.on('close', () => stream.destroy());
            stream.on('error', () => {
                if (!res.headersSent) res.status(500).end();
                else res.end();
            });
            return stream.pipe(res);
        } catch (error) {
            console.error('[FOG Equip] GET /api/equip/media error:', error);
            if (!res.headersSent) {
                return res.status(500).json({ success: false, error: 'Unable to stream training video.' });
            }
            return res.end();
        }
    });

    // =========================================================================
    // 3. ADMIN / SHEPHERD LEAD ENDPOINTS (Strict RBAC -> 403 otherwise)
    // =========================================================================

    const requireEquipAdmin = (req, res, next) => authorizeRequest(req, res, next, isEquipAdmin);

    app.post('/api/equip/courses', requireEquipAdmin, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
            if (!title) {
                return res.status(400).json({ success: false, error: 'Course title is required.' });
            }

            const slug = sanitizeSlug(body.slug, title);
            const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 400) : '';
            const trackType = TRACK_TYPE_SET.has(body.track_type) ? body.track_type : 'general';
            const badgeLabel = typeof body.badge_label === 'string' && body.badge_label.trim()
                ? body.badge_label.trim().slice(0, 80)
                : 'Certified Facilitator';
            const status = COURSE_STATUS_SET.has(body.status) ? body.status : 'published';
            const openEnrollment = body.open_enrollment === 0 || body.open_enrollment === false ? 0 : 1;
            const sortOrder = parseNonNegativeInt(body.sort_order, 10);
            const actor = typeof getCanonicalAuditActor === 'function' ? getCanonicalAuditActor(req.auth) : 'Admin';
            const nowTs = manilaTimestampFn();

            const existingSlug = await dbGet(db, `SELECT id FROM equip_courses WHERE slug = ?`, [slug]);
            if (existingSlug) {
                return res.status(409).json({ success: false, error: 'A course with that slug already exists.' });
            }

            const inserted = await dbRun(
                db,
                `INSERT INTO equip_courses (
                    slug, title, subtitle, track_type, badge_label, status,
                    open_enrollment, sort_order, created_by, created_at, updated_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [slug, title, subtitle, trackType, badgeLabel, status, openEnrollment, sortOrder, actor, nowTs, nowTs]
            );

            const course = await dbGet(db, `SELECT * FROM equip_courses WHERE id = ?`, [inserted.lastID]);
            if (typeof logActivity === 'function') {
                logActivity(actor, 'EQUIP_COURSE_CREATED', `Created FOG Equip course "${title}" (${slug})`);
            }

            return res.status(201).json({ success: true, course });
        } catch (error) {
            console.error('[FOG Equip] POST /api/equip/courses error:', error);
            return res.status(500).json({ success: false, error: 'Unable to create course.' });
        }
    });

    app.put('/api/equip/courses/:id', requireEquipAdmin, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const courseId = parsePositiveInt(req.params.id);
            if (!courseId) return res.status(400).json({ success: false, error: 'Invalid course ID.' });

            const existing = await dbGet(db, `SELECT * FROM equip_courses WHERE id = ?`, [courseId]);
            if (!existing) return res.status(404).json({ success: false, error: 'Course not found.' });

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const title = typeof body.title === 'string' && body.title.trim()
                ? body.title.trim().slice(0, 140)
                : existing.title;
            const slug = typeof body.slug === 'string' && body.slug.trim()
                ? sanitizeSlug(body.slug, title)
                : existing.slug;
            const subtitle = typeof body.subtitle === 'string'
                ? body.subtitle.trim().slice(0, 400)
                : (existing.subtitle || '');
            const trackType = TRACK_TYPE_SET.has(body.track_type) ? body.track_type : existing.track_type;
            const badgeLabel = typeof body.badge_label === 'string' && body.badge_label.trim()
                ? body.badge_label.trim().slice(0, 80)
                : existing.badge_label;
            const status = COURSE_STATUS_SET.has(body.status) ? body.status : existing.status;
            const openEnrollment = body.open_enrollment === undefined
                ? Number(existing.open_enrollment)
                : (body.open_enrollment === 0 || body.open_enrollment === false ? 0 : 1);
            const sortOrder = body.sort_order === undefined
                ? Number(existing.sort_order || 0)
                : parseNonNegativeInt(body.sort_order, Number(existing.sort_order || 0));

            if (slug !== existing.slug) {
                const collision = await dbGet(
                    db,
                    `SELECT id FROM equip_courses WHERE slug = ? AND id <> ?`,
                    [slug, courseId]
                );
                if (collision) {
                    return res.status(409).json({ success: false, error: 'Another course already uses that slug.' });
                }
            }

            const nowTs = manilaTimestampFn();
            await dbRun(
                db,
                `UPDATE equip_courses
                 SET slug = ?, title = ?, subtitle = ?, track_type = ?, badge_label = ?,
                     status = ?, open_enrollment = ?, sort_order = ?, updated_at = ?
                 WHERE id = ?`,
                [slug, title, subtitle, trackType, badgeLabel, status, openEnrollment, sortOrder, nowTs, courseId]
            );

            const updated = await dbGet(db, `SELECT * FROM equip_courses WHERE id = ?`, [courseId]);
            return res.json({ success: true, course: updated });
        } catch (error) {
            console.error('[FOG Equip] PUT /api/equip/courses/:id error:', error);
            return res.status(500).json({ success: false, error: 'Unable to update course.' });
        }
    });

    app.delete('/api/equip/courses/:id', requireEquipAdmin, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const courseId = parsePositiveInt(req.params.id);
            if (!courseId) return res.status(400).json({ success: false, error: 'Invalid course ID.' });

            const existing = await dbGet(db, `SELECT * FROM equip_courses WHERE id = ?`, [courseId]);
            if (!existing) return res.status(404).json({ success: false, error: 'Course not found.' });

            await withImmediateTransaction(async () => {
                await dbRun(db, `DELETE FROM equip_module_progress WHERE course_id = ?`, [courseId]);
                await dbRun(db, `DELETE FROM equip_enrollments WHERE course_id = ?`, [courseId]);
                await dbRun(db, `DELETE FROM equip_modules WHERE course_id = ?`, [courseId]);
                await dbRun(db, `DELETE FROM equip_courses WHERE id = ?`, [courseId]);
            });

            const actor = typeof getCanonicalAuditActor === 'function' ? getCanonicalAuditActor(req.auth) : 'Admin';
            if (typeof logActivity === 'function') {
                logActivity(actor, 'EQUIP_COURSE_DELETED', `Deleted FOG Equip course "${existing.title}" (ID ${courseId})`);
            }
            return res.json({ success: true, deleted_id: courseId });
        } catch (error) {
            console.error('[FOG Equip] DELETE /api/equip/courses/:id error:', error);
            return res.status(500).json({ success: false, error: 'Unable to delete course.' });
        }
    });

    app.post('/api/equip/courses/:id/modules', requireEquipAdmin, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const courseId = parsePositiveInt(req.params.id);
            if (!courseId) return res.status(400).json({ success: false, error: 'Invalid course ID.' });

            const course = await dbGet(db, `SELECT id FROM equip_courses WHERE id = ?`, [courseId]);
            if (!course) return res.status(404).json({ success: false, error: 'Course not found.' });

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const title = typeof body.title === 'string' ? body.title.trim().slice(0, 160) : '';
            if (!title) return res.status(400).json({ success: false, error: 'Module title is required.' });

            const contentType = CONTENT_TYPE_SET.has(body.content_type) ? body.content_type : 'reading';
            const videoUrl = sanitizeVideoUrl(body.video_url || '', contentType);
            if ((contentType === 'youtube' || contentType === 'video_file') && !videoUrl) {
                return res.status(400).json({
                    success: false,
                    error: contentType === 'youtube'
                        ? 'Please provide a valid YouTube video URL.'
                        : 'Please upload a private MP4/WebM video first.'
                });
            }

            const summary = typeof body.summary === 'string' ? body.summary.trim().slice(0, 400) : '';
            const guideMarkdown = typeof body.guide_markdown === 'string' ? body.guide_markdown.slice(0, 20000) : '';
            const durationSeconds = Math.max(10, Math.min(14400, parseNonNegativeInt(body.duration_seconds, 300)));
            const minWatchPct = Math.max(10, Math.min(100, parseNonNegativeInt(body.min_watch_pct, 85)));
            const xpReward = Math.max(0, Math.min(500, parseNonNegativeInt(body.xp_reward, 25)));
            const quizArr = normalizeQuizArray(body.quiz !== undefined ? body.quiz : body.quiz_json);

            let sortOrder = parseNonNegativeInt(body.sort_order, 0);
            if (!sortOrder) {
                const maxRow = await dbGet(
                    db,
                    `SELECT MAX(sort_order) AS max_sort FROM equip_modules WHERE course_id = ?`,
                    [courseId]
                );
                sortOrder = (maxRow && maxRow.max_sort ? Number(maxRow.max_sort) : 0) + 1;
            }

            const nowTs = manilaTimestampFn();
            const inserted = await dbRun(
                db,
                `INSERT INTO equip_modules (
                    course_id, sort_order, title, summary, content_type, video_url,
                    duration_seconds, min_watch_pct, guide_markdown, quiz_json, xp_reward,
                    created_at, updated_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    courseId,
                    sortOrder,
                    title,
                    summary,
                    contentType,
                    videoUrl,
                    durationSeconds,
                    minWatchPct,
                    guideMarkdown,
                    JSON.stringify(quizArr),
                    xpReward,
                    nowTs,
                    nowTs
                ]
            );

            const mod = await dbGet(db, `SELECT * FROM equip_modules WHERE id = ?`, [inserted.lastID]);
            return res.status(201).json({
                success: true,
                module: { ...mod, quiz: quizArr }
            });
        } catch (error) {
            console.error('[FOG Equip] POST /api/equip/courses/:id/modules error:', error);
            return res.status(500).json({ success: false, error: 'Unable to create module.' });
        }
    });

    app.put('/api/equip/modules/:id', requireEquipAdmin, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const moduleId = parsePositiveInt(req.params.id);
            if (!moduleId) return res.status(400).json({ success: false, error: 'Invalid module ID.' });

            const existing = await dbGet(db, `SELECT * FROM equip_modules WHERE id = ?`, [moduleId]);
            if (!existing) return res.status(404).json({ success: false, error: 'Module not found.' });

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const title = typeof body.title === 'string' && body.title.trim()
                ? body.title.trim().slice(0, 160)
                : existing.title;
            const summary = typeof body.summary === 'string'
                ? body.summary.trim().slice(0, 400)
                : (existing.summary || '');
            const contentType = CONTENT_TYPE_SET.has(body.content_type)
                ? body.content_type
                : existing.content_type;

            const rawVideoUrl = body.video_url !== undefined ? body.video_url : (existing.video_url || '');
            const videoUrl = sanitizeVideoUrl(rawVideoUrl, contentType);
            if ((contentType === 'youtube' || contentType === 'video_file') && !videoUrl) {
                return res.status(400).json({
                    success: false,
                    error: contentType === 'youtube'
                        ? 'Please provide a valid YouTube video URL.'
                        : 'Please upload a private MP4/WebM video first.'
                });
            }

            const durationSeconds = body.duration_seconds === undefined
                ? Number(existing.duration_seconds || 300)
                : Math.max(10, Math.min(14400, parseNonNegativeInt(body.duration_seconds, 300)));
            const minWatchPct = body.min_watch_pct === undefined
                ? Number(existing.min_watch_pct || 85)
                : Math.max(10, Math.min(100, parseNonNegativeInt(body.min_watch_pct, 85)));
            const guideMarkdown = typeof body.guide_markdown === 'string'
                ? body.guide_markdown.slice(0, 20000)
                : (existing.guide_markdown || '');
            const xpReward = body.xp_reward === undefined
                ? Number(existing.xp_reward || 25)
                : Math.max(0, Math.min(500, parseNonNegativeInt(body.xp_reward, 25)));
            const sortOrder = body.sort_order === undefined
                ? Number(existing.sort_order || 0)
                : parseNonNegativeInt(body.sort_order, Number(existing.sort_order || 0));

            const quizArr = (body.quiz !== undefined || body.quiz_json !== undefined)
                ? normalizeQuizArray(body.quiz !== undefined ? body.quiz : body.quiz_json)
                : normalizeQuizArray(existing.quiz_json);

            const nowTs = manilaTimestampFn();
            await dbRun(
                db,
                `UPDATE equip_modules
                 SET sort_order = ?, title = ?, summary = ?, content_type = ?, video_url = ?,
                     duration_seconds = ?, min_watch_pct = ?, guide_markdown = ?, quiz_json = ?,
                     xp_reward = ?, updated_at = ?
                 WHERE id = ?`,
                [
                    sortOrder,
                    title,
                    summary,
                    contentType,
                    videoUrl,
                    durationSeconds,
                    minWatchPct,
                    guideMarkdown,
                    JSON.stringify(quizArr),
                    xpReward,
                    nowTs,
                    moduleId
                ]
            );

            const updated = await dbGet(db, `SELECT * FROM equip_modules WHERE id = ?`, [moduleId]);
            return res.json({
                success: true,
                module: { ...updated, quiz: quizArr }
            });
        } catch (error) {
            console.error('[FOG Equip] PUT /api/equip/modules/:id error:', error);
            return res.status(500).json({ success: false, error: 'Unable to update module.' });
        }
    });

    app.delete('/api/equip/modules/:id', requireEquipAdmin, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const moduleId = parsePositiveInt(req.params.id);
            if (!moduleId) return res.status(400).json({ success: false, error: 'Invalid module ID.' });

            const existing = await dbGet(db, `SELECT * FROM equip_modules WHERE id = ?`, [moduleId]);
            if (!existing) return res.status(404).json({ success: false, error: 'Module not found.' });

            await withImmediateTransaction(async () => {
                await dbRun(db, `DELETE FROM equip_module_progress WHERE module_id = ?`, [moduleId]);
                await dbRun(db, `DELETE FROM equip_modules WHERE id = ?`, [moduleId]);
            });

            return res.json({ success: true, deleted_id: moduleId });
        } catch (error) {
            console.error('[FOG Equip] DELETE /api/equip/modules/:id error:', error);
            return res.status(500).json({ success: false, error: 'Unable to delete module.' });
        }
    });

    app.post('/api/equip/upload-video', requireEquipAdmin, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        let uploadedTempPath = null;
        try {
            const result = await streamVideoUploadToDisk(req, resolvedPrivateEquipDir, MAX_VIDEO_UPLOAD_BYTES);
            uploadedTempPath = result.tempPath;

            const safeFilename = `equip-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${result.ext}`;
            const finalPath = path.join(resolvedPrivateEquipDir, safeFilename);
            await fsp.rename(result.tempPath, finalPath);
            uploadedTempPath = null;

            const actor = typeof getCanonicalAuditActor === 'function' ? getCanonicalAuditActor(req.auth) : 'Admin';
            if (typeof logActivity === 'function') {
                logActivity(
                    actor,
                    'EQUIP_VIDEO_UPLOADED',
                    `Uploaded private training video ${safeFilename} (${result.sizeBytes} bytes)`
                );
            }

            return res.status(200).json({
                success: true,
                url: `/api/equip/media/${safeFilename}`,
                filename: safeFilename,
                size_bytes: result.sizeBytes,
                content_type: result.mime
            });
        } catch (error) {
            if (uploadedTempPath) {
                fs.unlink(uploadedTempPath, () => {});
            }
            const status = error && Number.isInteger(error.statusCode) ? error.statusCode : 500;
            if (status >= 500) {
                console.error('[FOG Equip] POST /api/equip/upload-video error:', error);
            }
            return res.status(status).json({
                success: false,
                error: status < 500 ? error.message : 'Unable to upload private training video.'
            });
        }
    });

    app.get('/api/equip/admin/matrix', requireEquipAdmin, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const dataset = await buildAdminMatrixDataset(req.query || {});
            return res.json({
                success: true,
                ...dataset
            });
        } catch (error) {
            console.error('[FOG Equip] GET /api/equip/admin/matrix error:', error);
            return res.status(500).json({ success: false, error: 'Unable to load completion matrix.' });
        }
    });

    app.post('/api/equip/admin/enroll', requireEquipAdmin, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const courseId = parsePositiveInt(body.course_id);
            if (!courseId) {
                return res.status(400).json({ success: false, error: 'Valid course_id is required.' });
            }

            const course = await dbGet(db, `SELECT id, title FROM equip_courses WHERE id = ?`, [courseId]);
            if (!course) {
                return res.status(404).json({ success: false, error: 'Course not found.' });
            }

            const rawIds = Array.isArray(body.youth_ids)
                ? body.youth_ids
                : (body.youth_id !== undefined ? [body.youth_id] : []);
            const youthIds = Array.from(new Set(rawIds.map(parsePositiveInt).filter(Boolean)));
            if (youthIds.length === 0) {
                return res.status(400).json({ success: false, error: 'Select at least one member to enroll.' });
            }

            const nowTs = manilaTimestampFn();
            let enrolledCount = 0;
            let alreadyEnrolledCount = 0;

            await withImmediateTransaction(async () => {
                for (const youthId of youthIds) {
                    const youthRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
                    if (!youthRow) continue;
                    const userRow = await dbGet(db, `SELECT id FROM users WHERE youth_id = ?`, [youthId]);
                    const insertRes = await dbRun(
                        db,
                        `INSERT OR IGNORE INTO equip_enrollments (
                            course_id, youth_id, user_id, status, enrolled_via, enrolled_at, updated_at
                         ) VALUES (?, ?, ?, 'enrolled', 'manual', ?, ?)`,
                        [courseId, youthId, userRow ? userRow.id : null, nowTs, nowTs]
                    );
                    if (insertRes && insertRes.changes > 0) enrolledCount += 1;
                    else alreadyEnrolledCount += 1;
                }
            });

            const actor = typeof getCanonicalAuditActor === 'function' ? getCanonicalAuditActor(req.auth) : 'Admin';
            if (typeof logActivity === 'function' && enrolledCount > 0) {
                logActivity(actor, 'EQUIP_ADMIN_ENROLL', `Enrolled ${enrolledCount} member(s) into "${course.title}"`);
            }

            return res.json({
                success: true,
                enrolled_count: enrolledCount,
                already_enrolled_count: alreadyEnrolledCount
            });
        } catch (error) {
            console.error('[FOG Equip] POST /api/equip/admin/enroll error:', error);
            return res.status(500).json({ success: false, error: 'Unable to enroll members.' });
        }
    });

    app.post('/api/equip/admin/sync-facilitator-form', requireEquipAdmin, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const hasFormsTable = await hasTable('fog_forms');
            const hasResponsesTable = await hasTable('fog_form_responses');
            if (!hasFormsTable || !hasResponsesTable) {
                return res.json({
                    success: true,
                    synced: 0,
                    already_enrolled: 0,
                    unmatched_names: []
                });
            }

            const formRow = await dbGet(
                db,
                `SELECT id FROM fog_forms WHERE slug = ?`,
                ['2027-facilitator-signup']
            );
            if (!formRow) {
                return res.status(404).json({
                    success: false,
                    error: '2027 Facilitator Sign-Up form not found.'
                });
            }

            const newTrack = await dbGet(
                db,
                `SELECT id FROM equip_courses WHERE slug = ?`,
                [NEW_FACILITATOR_COURSE_SLUG]
            );
            const returningTrack = await dbGet(
                db,
                `SELECT id FROM equip_courses WHERE slug = ?`,
                [RETURNING_FACILITATOR_COURSE_SLUG]
            );
            if (!newTrack && !returningTrack) {
                return res.status(404).json({
                    success: false,
                    error: '2027 Facilitator training tracks are not seeded.'
                });
            }

            const responses = await dbAll(
                db,
                `SELECT id, youth_id, respondent_name, branch_key, answers_json
                 FROM fog_form_responses
                 WHERE form_id = ?
                 ORDER BY id ASC`,
                [formRow.id]
            );

            const youthRows = await dbAll(db, `SELECT id, name FROM youth`);
            const youthById = new Map();
            const youthByLowerName = new Map();
            for (const y of youthRows) {
                const yid = Number(y.id);
                youthById.set(yid, y);
                const norm = String(y.name || '').trim().toLowerCase();
                if (norm && !youthByLowerName.has(norm)) {
                    youthByLowerName.set(norm, y);
                }
            }

            const nowTs = manilaTimestampFn();
            let synced = 0;
            let alreadyEnrolled = 0;
            const unmatchedSet = new Set();

            await withImmediateTransaction(async () => {
                for (const resp of responses) {
                    const answers = safeParseJson(resp.answers_json, {}) || {};
                    const branchRaw = String(resp.branch_key || answers.facilitator_journey || '').trim().toLowerCase();

                    let targetCourse = null;
                    if (branchRaw === 'returning_facilitator') {
                        targetCourse = returningTrack;
                    } else if (branchRaw === 'new_facilitator') {
                        targetCourse = newTrack;
                    } else {
                        // Default to brand-new track if response omitted branch_key
                        targetCourse = newTrack || returningTrack;
                    }
                    if (!targetCourse) continue;

                    const directYouthId = parsePositiveInt(resp.youth_id);
                    const candidateName = String(resp.respondent_name || answers.full_name || '').trim();

                    let matchedYouth = null;
                    if (directYouthId && youthById.has(directYouthId)) {
                        matchedYouth = youthById.get(directYouthId);
                    } else if (candidateName) {
                        matchedYouth = youthByLowerName.get(candidateName.toLowerCase()) || null;
                    }

                    if (!matchedYouth) {
                        if (candidateName) unmatchedSet.add(candidateName);
                        continue;
                    }

                    const userRow = await dbGet(db, `SELECT id FROM users WHERE youth_id = ?`, [matchedYouth.id]);
                    const insertRes = await dbRun(
                        db,
                        `INSERT OR IGNORE INTO equip_enrollments (
                            course_id, youth_id, user_id, status, enrolled_via, enrolled_at, updated_at
                         ) VALUES (?, ?, ?, 'enrolled', 'form_sync', ?, ?)`,
                        [targetCourse.id, matchedYouth.id, userRow ? userRow.id : null, nowTs, nowTs]
                    );
                    if (insertRes && insertRes.changes > 0) synced += 1;
                    else alreadyEnrolled += 1;
                }
            });

            const unmatchedNames = Array.from(unmatchedSet);
            const actor = typeof getCanonicalAuditActor === 'function' ? getCanonicalAuditActor(req.auth) : 'Admin';
            if (typeof logActivity === 'function') {
                logActivity(
                    actor,
                    'EQUIP_FORM_SYNC',
                    `Synced 2027-facilitator-signup: ${synced} enrolled, ${alreadyEnrolled} already enrolled, ${unmatchedNames.length} unmatched`
                );
            }

            return res.json({
                success: true,
                synced,
                already_enrolled: alreadyEnrolled,
                unmatched_names: unmatchedNames
            });
        } catch (error) {
            console.error('[FOG Equip] POST /api/equip/admin/sync-facilitator-form error:', error);
            return res.status(500).json({ success: false, error: 'Unable to sync 2027 Facilitator Sign-Up form.' });
        }
    });

    app.post('/api/equip/enrollments/:id/promote', requireEquipAdmin, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const enrollmentId = parsePositiveInt(req.params.id);
            if (!enrollmentId) {
                return res.status(400).json({ success: false, error: 'Invalid enrollment ID.' });
            }

            const enrollment = await dbGet(
                db,
                `SELECT e.*, y.name AS youth_name, y.qr_code AS youth_qr_code, c.title AS course_title
                 FROM equip_enrollments e
                 JOIN youth y ON y.id = e.youth_id
                 JOIN equip_courses c ON c.id = e.course_id
                 WHERE e.id = ?`,
                [enrollmentId]
            );
            if (!enrollment) {
                return res.status(404).json({ success: false, error: 'Enrollment not found.' });
            }

            const nowTs = manilaTimestampFn();
            const actor = typeof getCanonicalAuditActor === 'function' ? getCanonicalAuditActor(req.auth) : 'Admin';

            const promoted = await withImmediateTransaction(async () => {
                let userRow = await dbGet(
                    db,
                    `SELECT id, username, permissions, youth_id FROM users WHERE youth_id = ?`,
                    [enrollment.youth_id]
                );
                if (!userRow && enrollment.user_id) {
                    userRow = await dbGet(
                        db,
                        `SELECT id, username, permissions, youth_id FROM users WHERE id = ?`,
                        [enrollment.user_id]
                    );
                }

                if (!userRow) {
                    if (enrollment.youth_qr_code) {
                        const created = await dbRun(
                            db,
                            `INSERT INTO users (username, permissions, youth_id, created_at)
                             VALUES (?, ?, ?, ?)`,
                            [
                                enrollment.youth_qr_code,
                                JSON.stringify(['access_facilitator_care']),
                                enrollment.youth_id,
                                nowTs
                            ]
                        );
                        userRow = {
                            id: created.lastID,
                            username: enrollment.youth_qr_code,
                            permissions: JSON.stringify(['access_facilitator_care']),
                            youth_id: enrollment.youth_id
                        };
                    } else {
                        return {
                            errorStatus: 400,
                            error: 'This member does not have a linked portal account yet.'
                        };
                    }
                } else {
                    const existingPerms = safeParseJson(userRow.permissions, []);
                    const nextPerms = Array.isArray(existingPerms) ? existingPerms.slice() : [];
                    if (!nextPerms.includes('access_facilitator_care')) {
                        nextPerms.push('access_facilitator_care');
                    }
                    await dbRun(
                        db,
                        `UPDATE users SET permissions = ? WHERE id = ?`,
                        [JSON.stringify(nextPerms), userRow.id]
                    );
                    userRow.permissions = JSON.stringify(nextPerms);
                }

                await dbRun(
                    db,
                    `UPDATE equip_enrollments
                     SET promoted_to_care_at = ?,
                         user_id = COALESCE(user_id, ?),
                         updated_at = ?
                     WHERE id = ?`,
                    [nowTs, userRow.id, nowTs, enrollmentId]
                );

                return {
                    enrollment_id: enrollmentId,
                    youth_id: Number(enrollment.youth_id),
                    youth_name: enrollment.youth_name,
                    user_id: Number(userRow.id),
                    promoted_to_care_at: nowTs,
                    permissions: safeParseJson(userRow.permissions, [])
                };
            });

            if (promoted.errorStatus) {
                return res.status(promoted.errorStatus).json({ success: false, error: promoted.error });
            }

            if (typeof logActivity === 'function') {
                logActivity(
                    actor,
                    'EQUIP_FACILITATOR_PROMOTED',
                    `Promoted ${enrollment.youth_name} (Youth ID ${enrollment.youth_id}) to Active Facilitator (access_facilitator_care) via "${enrollment.course_title}"`
                );
            }

            return res.json({
                success: true,
                ...promoted
            });
        } catch (error) {
            console.error('[FOG Equip] POST /api/equip/enrollments/:id/promote error:', error);
            return res.status(500).json({ success: false, error: 'Unable to promote facilitator.' });
        }
    });

    app.get('/api/equip/admin/export.csv', requireEquipAdmin, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const dataset = await buildAdminMatrixDataset(req.query || {});
            const headers = [
                'Name',
                'Course',
                'Track',
                'Status',
                'Modules Completed',
                'Total Modules',
                'Completion %',
                'Avg Watch %',
                'Enrolled Via',
                'Certified At',
                'Promoted To Care At',
                'Last Activity'
            ];

            const lines = [headers.map(neutralizeCsvCell).join(',')];
            for (const row of dataset.rows) {
                lines.push([
                    row.name,
                    row.course_title,
                    row.track_type,
                    row.status,
                    row.modules_completed,
                    row.total_modules,
                    `${row.completion_pct}%`,
                    `${row.avg_watch_pct}%`,
                    row.enrolled_via,
                    row.certified_at || '',
                    row.promoted_to_care_at || '',
                    row.last_activity_at || ''
                ].map(neutralizeCsvCell).join(','));
            }

            res.setHeader('Content-Type', 'text/csv; charset=utf-8');
            res.setHeader('Content-Disposition', 'attachment; filename="fog-equip-completion-matrix.csv"');
            return res.status(200).send(`\uFEFF${lines.join('\r\n')}`);
        } catch (error) {
            console.error('[FOG Equip] GET /api/equip/admin/export.csv error:', error);
            return res.status(500).json({ success: false, error: 'Unable to export completion matrix CSV.' });
        }
    });
}

module.exports = {
    mountFogEquipRoutes,
    neutralizeCsvCell,
    isSafeMediaFilename,
    validateVideoMagicBytes,
    stripQuizAnswers,
    isQuizScorePassing
};
